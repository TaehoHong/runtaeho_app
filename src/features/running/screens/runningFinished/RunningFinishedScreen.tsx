import {
  getSessionSnapshot,
  isSessionCurrent,
  type SessionSnapshot,
} from '~/features/auth/stores/authStore';
import { PushOptInSheet } from '~/features/notifications/components/PushOptInSheet';
import {
  canOfferPushOptIn,
  markPushOptInOffered,
} from '~/features/notifications/services/pushOptIn';
import { t, useAppTranslation } from '~/i18n';
import { Text } from '~/shared/components/typography';
import { useScreenLifetime } from '~/shared/hooks/useScreenLifetime';
import { SessionSupersededError } from '~/utils/storage/errors';
import { useEffect, useState, useMemo, useRef } from 'react';
import { View, StyleSheet, ScrollView, Alert, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useUserStore } from '~/stores/user/userStore';
import { ShoeSnapCarousel } from '../../components/ShoeSnapCarousel';
import { CompleteButton } from './CompleteButton';
import { ShareButton } from './ShareButton';
import { AddShoeCard } from './AddShoeCard';
import { useRunning } from '../../contexts/RunningContext';
import { buildFinishedRunSummary } from '../../models/finishedRunSummary';
import { confirmFinishedRun } from '../../services/confirmFinishedRun';
import { useActiveShoeChoices } from '~/features/shoes/hooks/useActiveShoeChoices';
import { GREY, UI } from '~/shared/styles';
import { RunningFinishedSummary } from './RunningFinishedSummary';
import { useFinishedRunShare } from './useFinishedRunShare';

/**
 * 러닝 완료 화면
 * 결과 데이터와 저장 버튼 표시
 */
export function RunningFinishedScreen() {
  const translate = useAppTranslation();
  const captureScreen = useScreenLifetime();
  const insets = useSafeAreaInsets();
  const {
    currentRecord,
    wasRunTooShort,
    resetRunning,
    distance,
    stats,
    elapsedTime,
    locations,
    currentSegmentItems,
  } = useRunning();

  // 신발 데이터 가져오기
  const { shoes, mainShoe, isLoadingShoes, hasError: hasShoeError, retry } = useActiveShoeChoices();
  const awaitingWatchId =
    currentRecord?.watchSessionId && currentRecord.acceptanceStatus === 'PENDING';
  const canSelectShoe =
    !awaitingWatchId && !wasRunTooShort && currentRecord?.acceptanceStatus !== 'DUPLICATE';
  const isWaitingForShoeChoices = isLoadingShoes && canSelectShoe;
  const [shoeSelection, setShoeSelection] = useState<{
    recordId: number | undefined;
    shoeId: number;
  } | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);
  const confirmationRef = useRef(false);
  const [pushOfferSession, setPushOfferSession] = useState<SessionSnapshot | null>(null);
  const canOfferPush = useRef(false);

  // Checked ahead of time so a slow response never delays leaving the screen.
  useEffect(() => {
    let isActive = true;
    void canOfferPushOptIn()
      .then((canOffer) => {
        if (isActive) canOfferPush.current = canOffer;
      })
      .catch(() => {
        /* Without a known setting the runner simply continues. */
      });
    return () => {
      isActive = false;
    };
  }, []);

  const { shareRun, cancelShare } = useFinishedRunShare({
    recordId: awaitingWatchId ? undefined : currentRecord?.id,
    locations,
    currentSegmentItems,
  });

  // 사용자 포인트 (Single Source of Truth: userStore)
  const totalPoints = useUserStore((state) => state.totalPoint);

  const availableShoes = useMemo(() => shoes.filter((shoe) => shoe.isEnabled), [shoes]);
  const recordId = currentRecord?.id;
  const explicitShoeId = shoeSelection?.recordId === recordId ? shoeSelection?.shoeId : undefined;
  const selectedShoeId =
    !canSelectShoe || hasShoeError
      ? null
      : (availableShoes.find((shoe) => shoe.id === explicitShoeId)?.id ??
        mainShoe?.id ??
        availableShoes.find((shoe) => shoe.id === currentRecord?.shoeId)?.id ??
        null);

  const finalSummary = useMemo(
    () =>
      buildFinishedRunSummary({
        record: currentRecord,
        liveDistanceMeters: distance,
        elapsedSec: elapsedTime,
        liveHeartRate: stats.bpm ?? null,
        nowMs: Date.now(),
      }),
    [currentRecord, distance, elapsedTime, stats.bpm],
  );

  function handleShoeSelect(shoeId: number) {
    setShoeSelection({ recordId, shoeId });
  }

  const handleShare = async () => {
    if (confirmationRef.current) return;
    await shareRun({
      distance: finalSummary.distanceMeters,
      durationSec: finalSummary.durationSec,
      pace: finalSummary.pace,
      startTimestamp: finalSummary.startTimestamp,
      earnedPoints: finalSummary.earnedPoints,
    });
  };

  function leave(shouldNavigate: boolean) {
    resetRunning();
    if (shouldNavigate) router.replace('/(tabs)/league');
  }

  function handlePushOfferClose() {
    const session = pushOfferSession;
    setPushOfferSession(null);
    if (session && isSessionCurrent(session)) leave(captureScreen()());
  }

  async function handleComplete() {
    if (confirmationRef.current || isWaitingForShoeChoices) return;
    cancelShare();
    const session = getSessionSnapshot();
    const isFocused = captureScreen();

    confirmationRef.current = true;
    setIsUpdating(true);
    try {
      const result = await confirmFinishedRun({
        record: currentRecord,
        distanceMeters: finalSummary.distanceMeters,
        wasRunTooShort,
        shoeId: selectedShoeId,
        session,
      });
      if (!isSessionCurrent(session)) return;
      if (result === 'missing-record') {
        if (isFocused()) Alert.alert(t('오류'), t('러닝 기록을 찾을 수 없습니다.'));
        return;
      }
      if (canOfferPush.current && !wasRunTooShort && isFocused()) {
        canOfferPush.current = false;
        void markPushOptInOffered().catch(() =>
          console.warn('[RunningFinishedScreen] Push offer state unavailable'),
        );
        setPushOfferSession(session);
        return;
      }
      leave(isFocused());
    } catch (error) {
      if (error instanceof SessionSupersededError || !isFocused() || !isSessionCurrent(session))
        return;
      console.error('[RunningFinishedScreen] 러닝 완료 처리 실패:', error);
      Alert.alert(t('오류'), t('러닝 데이터 저장에 실패했습니다.'));
    } finally {
      confirmationRef.current = false;
      if (isSessionCurrent(session)) setIsUpdating(false);
    }
  }

  return (
    <View style={styles.container}>
      <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
        <RunningFinishedSummary
          distanceMeters={finalSummary.distanceMeters}
          durationSec={finalSummary.durationSec}
          heartRate={finalSummary.heartRate}
          earnedPoints={finalSummary.earnedPoints}
          isSettlementPending={currentRecord?.acceptanceStatus === 'PENDING'}
          totalPoints={totalPoints}
        />

        {!canSelectShoe ? null : isLoadingShoes ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="small" color={GREY[800]} />
          </View>
        ) : hasShoeError ? (
          <View style={styles.loadingContainer}>
            <Text>{translate('신발 목록을 불러오지 못했어요.')}</Text>
            <Text
              accessibilityRole="button"
              onPress={() => {
                void retry();
              }}
            >
              {translate('다시 시도')}
            </Text>
          </View>
        ) : availableShoes.length > 0 ? (
          <View style={styles.shoeCarousel}>
            <ShoeSnapCarousel
              shoes={availableShoes}
              selectedShoeId={selectedShoeId}
              mainShoeId={mainShoe?.id ?? null}
              onShoeSelect={handleShoeSelect}
              disabled={isUpdating}
            />
          </View>
        ) : (
          <AddShoeCard />
        )}
      </ScrollView>
      <View style={[styles.buttonRow, { paddingBottom: insets.bottom + 12 }]}>
        {!wasRunTooShort && <ShareButton onPress={handleShare} disabled={isUpdating} />}
        <View style={styles.confirmAction}>
          <CompleteButton
            onPress={handleComplete}
            disabled={isUpdating || isWaitingForShoeChoices}
          />
        </View>
      </View>
      {pushOfferSession && (
        <PushOptInSheet session={pushOfferSession} onClose={handlePushOfferClose} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'flex-start',
  },
  scrollView: {
    flex: 1,
    width: '100%',
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 16,
  },
  shoeCarousel: {
    marginTop: 'auto',
    marginHorizontal: -16,
  },
  loadingContainer: {
    paddingVertical: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 12,
    paddingHorizontal: UI.margin,
    paddingTop: 12,
  },
  confirmAction: {
    flex: 2,
    justifyContent: 'center',
  },
});
