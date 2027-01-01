import { UI } from '~/shared/styles';
import {
  getSessionSnapshot,
  isSessionCurrent,
  useAuthStore,
} from '~/features/auth/stores/authStore';
import { t } from '~/i18n';
import { AdBanner } from '~/features/ads/AdBanner';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect, useNavigation } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Alert, AppState, ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
import { permissionManager } from '~/services/PermissionManager';
import { locationService } from '../../services/LocationService';
import { RunningTrackingPanel } from './RunningTrackingPanel';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getMainTabBarScrollContentPaddingBottom } from '~/shared/utils/safeAreaPolicy';
import { useScreenLifetime } from '~/shared/hooks/useScreenLifetime';
import { SessionSupersededError } from '~/utils/storage/errors';
import { useUserStore } from '~/stores/user/userStore';
import { StartButton } from './StartButton';
import { RunningCountdown } from './RunningCountdown';
import { useRunningCountdown } from '../../hooks/tracking/useRunningCountdown';
import { useRunning } from '../../contexts/RunningContext';
import { RunningStartError } from '../../models/RunningStartError';
import { PermissionRequestModal } from '~/features/permissions/components/PermissionRequestModal';

/**
 * 러닝 시작 화면
 */
export function RunningStartPanel() {
  const haveRunningRecord = useUserStore((state) => state.haveRunningRecord);
  const generation = useAuthStore((state) => state.sessionGeneration);

  const { startRunning, isStarting, previewWatch } = useRunning();
  const navigation = useNavigation<{
    addListener(event: 'tabPress', action: () => void): () => void;
  }>();
  const [visit, setVisit] = useState(0);
  const [showPermissionModal, setShowPermissionModal] = useState(false);
  const startRequested = useRef(false);
  const cancelled = useRef(false);
  const captureScreen = useScreenLifetime();
  const { startedAt, completed, startCountdown, cancelCountdown } = useRunningCountdown();
  useFocusEffect(useCallback(() => cancelCountdown, [cancelCountdown]));
  useEffect(
    () =>
      navigation.addListener('tabPress', () => {
        if (!startRequested.current) setVisit((v) => v + 1);
      }),
    [navigation],
  );
  const lastVisit = useRef(0);
  useFocusEffect(
    useCallback(() => {
      const explicit = visit !== lastVisit.current;
      lastVisit.current = visit;
      const session = getSessionSnapshot();
      let active = true;
      let release: (() => void) | undefined;
      const stop = () => {
        active = false;
        release?.();
      };
      const background = AppState.addEventListener('change', (state) => {
        if (state === 'background') stop();
      });
      void previewWatch()
        .then(async (paired) => {
          if (!active || paired !== false || startRequested.current) return;
          const permissions = await permissionManager.checkRequiredPermissions();
          if (
            explicit &&
            active &&
            permissions.canStartRunning &&
            isSessionCurrent(session) &&
            !startRequested.current
          ) {
            release = locationService.warmUp();
          }
        })
        .catch(() => {});
      return () => {
        background.remove();
        stop();
      };
    }, [generation, previewWatch, visit]),
  );
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();

  async function handleStartRunning() {
    if (startRequested.current) return;
    const isFocused = captureScreen();
    if (!isFocused()) return;
    const session = getSessionSnapshot();
    startRequested.current = true;
    cancelled.current = false;

    try {
      // Count once per tap, even if the watch repeats its ready response.
      let countdown: Promise<void> | undefined;
      const record = await startRunning(
        () => isFocused() && !cancelled.current,
        () => (countdown ??= startCountdown()),
      );
      if (record && isSessionCurrent(session) && !cancelled.current) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }
    } catch (error) {
      if (error instanceof SessionSupersededError || !isFocused() || !isSessionCurrent(session))
        return;
      if (error instanceof RunningStartError) {
        if (error.reason === 'permission') setShowPermissionModal(true);
        return;
      }
      console.error('[RunningStartPanel] 러닝 시작 실패:', error);
      Alert.alert(t('오류'), t('연결 상태를 확인하고 다시 시도해 주세요.'));
    } finally {
      cancelCountdown();
      startRequested.current = false;
    }
  }

  const handlePermissionModalClose = useCallback(() => {
    setShowPermissionModal(false);
  }, []);

  if (completed) {
    return (
      <RunningTrackingPanel
        phase="starting"
        onStop={() => {
          cancelled.current = true;
        }}
      />
    );
  }

  return (
    <>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.container,
          { paddingBottom: getMainTabBarScrollContentPaddingBottom(insets.bottom, fontScale) },
        ]}
      >
        <AdBanner visible={!isStarting && !showPermissionModal} />
        <StartButton
          disabled={isStarting}
          onPress={handleStartRunning}
          haveRunningRecord={haveRunningRecord}
        />
      </ScrollView>
      {startedAt !== null && <RunningCountdown startedAt={startedAt} onCancel={cancelCountdown} />}
      {showPermissionModal && (
        <PermissionRequestModal visible onClose={handlePermissionModalClose} />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  scrollView: {
    flex: 1,
  },
  container: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: UI.gap,
    paddingTop: 16,
  },
});
