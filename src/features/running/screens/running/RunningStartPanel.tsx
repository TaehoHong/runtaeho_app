import { UI } from '~/shared/styles';
import { getSessionSnapshot, isSessionCurrent } from '~/features/auth/stores/authStore';
import { AdBanner } from '~/features/ads/AdBanner';
import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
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

  const { startRunning, isStarting } = useRunning();
  const [showPermissionModal, setShowPermissionModal] = useState(false);
  const startRequested = useRef(false);
  const captureScreen = useScreenLifetime();
  const { startedAt, startCountdown, cancelCountdown } = useRunningCountdown();
  useFocusEffect(useCallback(() => cancelCountdown, [cancelCountdown]));
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();

  async function handleStartRunning() {
    if (startRequested.current) return;
    const isFocused = captureScreen();
    if (!isFocused()) return;
    const session = getSessionSnapshot();
    startRequested.current = true;

    try {
      // Count once per tap, even if the watch repeats its ready response.
      let countdown: Promise<void> | undefined;
      await startRunning(isFocused, () => (countdown ??= startCountdown()));
    } catch (error) {
      if (error instanceof SessionSupersededError || !isFocused() || !isSessionCurrent(session))
        return;
      if (error instanceof RunningStartError) {
        if (error.reason === 'permission') setShowPermissionModal(true);
        return;
      }
      console.error('[RunningStartPanel] 러닝 시작 실패:', error);
    } finally {
      cancelCountdown();
      startRequested.current = false;
    }
  }

  const handlePermissionModalClose = useCallback(() => {
    setShowPermissionModal(false);
  }, []);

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
