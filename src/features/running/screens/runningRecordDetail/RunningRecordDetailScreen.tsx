import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AdBanner } from '~/features/ads/AdBanner';
import { getSessionSnapshot, isSessionCurrent } from '~/features/auth/stores/authStore';
import { useShareEntryTransitionStore } from '~/features/share/stores/shareEntryTransitionStore';
import { useShareStore } from '~/features/share/stores/shareStore';
import { useActiveShoeChoices } from '~/features/shoes/hooks/useActiveShoeChoices';
import { useAppTranslation } from '~/i18n';
import { ActionButton } from '~/shared/components/ui/ActionButton';
import { Text } from '~/shared/components/typography';
import { useScreenLifetime } from '~/shared/hooks/useScreenLifetime';
import { cardStyle, GREY, headerTitleStyle, UI } from '~/shared/styles';
import { formatRecordDate } from '~/shared/utils/dateUtils';
import { RunningStatusFormat } from '~/shared/utils/formatters';
import { calculateAveragePace } from '../../models/RunningRecord';
import { buildKilometerSplits } from '../../models/kilometerSplits';
import {
  useGetRunningRecord,
  useGetRunningRecordItems,
  useUpdateRunningRecordShoe,
} from '../../queries/runningQueries';
import { runningRecordItemsToLocations } from '../../utils/routeLocations';
import { ConnectedShoeCard } from './ConnectedShoeCard';
import { KilometerSplitsList } from './KilometerSplitsList';
import { RouteMapHero } from './RouteMapHero';
import { ShoeChangeBottomSheet } from './ShoeChangeBottomSheet';
import { RunningRecordSummary } from './RunningRecordSummary';

export function RunningRecordDetailScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const recordId = Number(params.id);
  return <RunningRecordDetailContent key={recordId} recordId={recordId} />;
}

function RunningRecordDetailContent({ recordId }: { recordId: number }) {
  const t = useAppTranslation();
  const insets = useSafeAreaInsets();
  const isValidRecordId = Number.isInteger(recordId) && recordId > 0;
  const [mapRenderFailed, setMapRenderFailed] = useState(false);
  const [isShoeSheetVisible, setIsShoeSheetVisible] = useState(false);
  const [selectedSheetShoeId, setSelectedSheetShoeId] = useState<number | null>(null);
  const isShoeSaveInFlight = useRef(false);
  const captureScreen = useScreenLifetime();
  const shareRequestRef = useRef<(() => boolean) | null>(null);
  const [isWaitingForRoute, setIsWaitingForRoute] = useState(false);
  const cancelShare = useCallback(() => {
    shareRequestRef.current = null;
    setIsWaitingForRoute(false);
  }, []);
  useFocusEffect(useCallback(() => cancelShare, [cancelShare]));

  const recordQuery = useGetRunningRecord(recordId, { enabled: isValidRecordId });
  const itemsQuery = useGetRunningRecordItems(recordId, { enabled: isValidRecordId });
  const { shoes, isLoadingShoes, hasError: hasShoeError, retry } = useActiveShoeChoices();
  const {
    mutateAsync: updateRunningRecordShoe,
    isPending: isUpdatingRecordShoe,
    isError: isUpdateShoeError,
    reset: resetUpdateShoe,
  } = useUpdateRunningRecordShoe();

  const routeLocations = useMemo(() => {
    if (!itemsQuery.isSuccess) {
      return [];
    }

    return runningRecordItemsToLocations(itemsQuery.data);
  }, [itemsQuery.data, itemsQuery.isSuccess]);

  const kilometerSplits = useMemo(() => {
    if (!itemsQuery.isSuccess) {
      return [];
    }

    const items = itemsQuery.data;
    const summaryOnly =
      ['HEALTH', 'GARMIN', 'APPLE_WATCH', 'WEAR_OS'].includes(recordQuery.data?.source ?? '') &&
      items.length === 1 &&
      (items[0]?.distance ?? 0) > 1000;
    return buildKilometerSplits(
      summaryOnly ? items.map((item) => ({ ...item, heartRate: 0, cadence: 0 })) : items,
    );
  }, [itemsQuery.data, itemsQuery.isSuccess, recordQuery.data?.source]);

  const showFailure = !isValidRecordId || recordQuery.isError;
  const record = recordQuery.data;
  const showMap = itemsQuery.isSuccess && routeLocations.length >= 2 && !mapRenderFailed;
  const currentShoeId = record?.shoeId ?? record?.connectedShoe?.id ?? null;
  const activeShoes = useMemo(() => {
    return shoes.filter((shoe) => shoe.isEnabled);
  }, [shoes]);

  const selectedActiveShoeId =
    isLoadingShoes || hasShoeError
      ? null
      : (activeShoes.find((shoe) => shoe.id === selectedSheetShoeId)?.id ?? null);

  const handleOpenShoeSheet = useCallback(() => {
    if (!record || isShoeSaveInFlight.current || isUpdatingRecordShoe) {
      return;
    }

    cancelShare();
    resetUpdateShoe();
    setSelectedSheetShoeId(record.shoeId ?? record.connectedShoe?.id ?? null);
    setIsShoeSheetVisible(true);
  }, [cancelShare, isUpdatingRecordShoe, record, resetUpdateShoe]);

  const handleCloseShoeSheet = useCallback(() => {
    if (isShoeSaveInFlight.current || isUpdatingRecordShoe) {
      return;
    }

    setIsShoeSheetVisible(false);
  }, [isUpdatingRecordShoe]);

  const handleSelectSheetShoe = useCallback(
    (shoeId: number) => {
      if (!isShoeSheetVisible || isShoeSaveInFlight.current || isUpdatingRecordShoe) {
        return;
      }

      resetUpdateShoe();
      setSelectedSheetShoeId(shoeId);
    },
    [isShoeSheetVisible, isUpdatingRecordShoe, resetUpdateShoe],
  );

  const handleSaveShoeChange = useCallback(async () => {
    if (
      !isShoeSheetVisible ||
      !record ||
      record.id !== recordId ||
      selectedActiveShoeId === null ||
      selectedActiveShoeId === currentShoeId ||
      isShoeSaveInFlight.current ||
      isUpdatingRecordShoe
    ) {
      return;
    }

    isShoeSaveInFlight.current = true;
    try {
      await updateRunningRecordShoe({
        runningRecordId: record.id,
        shoeId: selectedActiveShoeId,
        session: getSessionSnapshot(),
      });
      setIsShoeSheetVisible(false);
    } catch {
      // mutation state renders the failure message in the bottom sheet
    } finally {
      isShoeSaveInFlight.current = false;
    }
  }, [
    currentShoeId,
    isShoeSheetVisible,
    isUpdatingRecordShoe,
    record,
    recordId,
    selectedActiveShoeId,
    updateRunningRecordShoe,
  ]);

  const { isLoading: isLoadingItems, refetch: refetchItems } = itemsQuery;
  const handleShare = useCallback(async () => {
    if (!record || isShoeSheetVisible || shareRequestRef.current?.()) return;

    const isFocused = captureScreen();
    const session = getSessionSnapshot();
    const isCurrent = () => isFocused() && isSessionCurrent(session);
    if (!isCurrent()) return;
    shareRequestRef.current = isCurrent;

    let locations = routeLocations;
    if (isLoadingItems) {
      setIsWaitingForRoute(true);
      const { data } = await refetchItems({ cancelRefetch: false });
      if (shareRequestRef.current !== isCurrent) return;
      setIsWaitingForRoute(false);
      if (!isCurrent()) return;
      locations = runningRecordItemsToLocations(data ?? []);
    }

    const { setShareData } = useShareStore.getState();
    const { beginEntryTransition } = useShareEntryTransitionStore.getState();

    setShareData({
      distance: record.distance,
      durationSec: record.durationSec,
      pace: RunningStatusFormat.pace(calculateAveragePace(record)),
      startTimestamp: new Date(record.startTimestamp * 1000).toISOString(),
      earnedPoints: Math.floor(record.distance / 100),
      locations,
    });

    beginEntryTransition();
    router.push('/share/editor');
  }, [captureScreen, isLoadingItems, isShoeSheetVisible, record, refetchItems, routeLocations]);

  if (recordQuery.isLoading && !record) {
    return (
      <View style={styles.screen}>
        <Header title={t('러닝 기록')} topInset={insets.top} onBack={() => router.back()} />
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color={UI.accent} />
        </View>
      </View>
    );
  }

  if (showFailure || !record) {
    return (
      <View style={styles.screen}>
        <Header title={t('러닝 기록')} topInset={insets.top} onBack={() => router.back()} />
        <View style={styles.failureCard}>
          <View style={styles.failureIcon}>
            <Text style={styles.failureIconText}>!</Text>
          </View>
          <Text style={styles.failureTitle}>{t('기록을 불러오지 못했어요')}</Text>
        </View>
        <View style={[styles.failureButton, { bottom: insets.bottom + 12 }]}>
          <ActionButton label={t('이전 화면으로')} onPress={() => router.back()} />
        </View>
      </View>
    );
  }

  const recordContent = (
    <>
      <Text style={styles.dateText}>{formatRecordDate(record.startTimestamp, t)}</Text>
      <RunningRecordSummary record={record} />
      <ConnectedShoeCard record={record} onPress={handleOpenShoeSheet} />
      <KilometerSplitsList
        splits={kilometerSplits}
        isLoading={Boolean(itemsQuery.isLoading)}
        isError={Boolean(itemsQuery.isError)}
      />
    </>
  );

  return (
    <SafeAreaView style={styles.screen} edges={['bottom']}>
      <Header
        title={t('러닝 기록')}
        topInset={insets.top}
        onBack={() => router.back()}
        onShare={handleShare}
        isWaitingForRoute={isWaitingForRoute}
      />
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={showMap ? styles.routeScrollContent : styles.noMapScrollContent}
        showsVerticalScrollIndicator={false}
      >
        {showMap ? (
          <>
            <RouteMapHero locations={routeLocations} onError={() => setMapRenderFailed(true)} />
            <View style={styles.routeContent}>{recordContent}</View>
          </>
        ) : (
          recordContent
        )}
      </ScrollView>
      <AdBanner visible={!isShoeSheetVisible} />
      <ShoeChangeBottomSheet
        visible={isShoeSheetVisible}
        currentShoeId={currentShoeId}
        selectedShoeId={selectedActiveShoeId}
        shoes={activeShoes}
        isLoading={isLoadingShoes}
        isError={hasShoeError}
        isSaving={isUpdatingRecordShoe}
        hasSaveError={isUpdateShoeError}
        bottomInset={insets.bottom}
        onClose={handleCloseShoeSheet}
        onSelectShoe={handleSelectSheetShoe}
        onSave={handleSaveShoeChange}
        onRetry={() => {
          void retry();
        }}
      />
    </SafeAreaView>
  );
}

interface HeaderProps {
  title: string;
  topInset: number;
  onBack: () => void;
  onShare?: () => void;
  isWaitingForRoute?: boolean;
}

function Header({ title, topInset, onBack, onShare, isWaitingForRoute = false }: HeaderProps) {
  const t = useAppTranslation();
  return (
    <View style={[styles.header, { minHeight: topInset + UI.headerHeight, paddingTop: topInset }]}>
      <TouchableOpacity
        onPress={onBack}
        style={[styles.headerButton, styles.backButton]}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={t('이전 화면으로')}
      >
        <Ionicons name="chevron-back" size={24} color={GREY[900]} />
      </TouchableOpacity>
      <Text
        style={styles.headerTitle}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
      >
        {title}
      </Text>
      {onShare ? (
        <TouchableOpacity
          onPress={onShare}
          disabled={isWaitingForRoute}
          accessibilityState={{ busy: isWaitingForRoute, disabled: isWaitingForRoute }}
          style={styles.headerButton}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={t('공유')}
        >
          {isWaitingForRoute ? (
            <ActivityIndicator size="small" color={GREY[900]} />
          ) : (
            <Ionicons name="share-social-outline" size={24} color={GREY[900]} />
          )}
        </TouchableOpacity>
      ) : (
        <View style={styles.headerButton} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: UI.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: UI.padding,
    backgroundColor: UI.background,
  },
  headerButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backButton: { alignItems: 'flex-start' },
  headerTitle: { ...headerTitleStyle, flexShrink: 1 },
  scrollView: {
    flex: 1,
  },
  routeScrollContent: {
    paddingBottom: 40,
  },
  routeContent: {
    paddingTop: UI.gap,
  },
  noMapScrollContent: {
    paddingTop: UI.gap,
    paddingBottom: 40,
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: UI.margin,
  },
  failureCard: {
    ...cardStyle,
    minHeight: 95,
    marginHorizontal: UI.margin,
    marginTop: UI.gap,
    flexDirection: 'row',
    alignItems: 'center',
  },
  failureIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F0F2EF',
  },
  failureIconText: {
    fontSize: 24,
    lineHeight: 28,
    fontWeight: '800',
    color: '#202020',
  },
  failureTitle: {
    marginLeft: 16,
    flexShrink: 1,
    fontSize: UI.title,
    lineHeight: 24,
    fontWeight: '600',
    color: '#202020',
  },
  failureButton: {
    position: 'absolute',
    left: UI.margin,
    right: UI.margin,
  },
  dateText: {
    marginHorizontal: UI.margin,
    fontSize: UI.label,
    fontWeight: '400',
    color: '#657067',
  },
});
