import { useState } from 'react';
import { Modal, StyleSheet } from 'react-native';
import { getSessionSnapshot, isSessionCurrent } from '~/features/auth/stores/authStore';
import { t, useAppLanguage } from '~/i18n';
import { Text } from '~/shared/components/typography';
import { ActionButton } from '~/shared/components/ui/ActionButton';
import { DialogPanel, DialogScrollBody } from '~/shared/components/ui/DialogPanel';
import { useScreenLifetime } from '~/shared/hooks/useScreenLifetime';
import { dialogTitleStyle, GREY, UI } from '~/shared/styles';
import { SessionSupersededError } from '~/utils/storage/errors';
import { useRunning } from '../../contexts/RunningContext';
import {
  getRunningRejectionMessage,
  RunningValidationError,
} from '../../services/runningRejection';
import { RunningState, useAppStore } from '~/stores/app/appStore';
import { RunningFinishedScreen } from '../runningFinished/RunningFinishedScreen';
import { RunningStartPanel } from './RunningStartPanel';
import { RunningTrackingPanel } from './RunningTrackingPanel';
import { RunningSaveErrorModal } from './RunningSaveErrorModal';
import { StopButton } from './StopButton';

export function RunningControlPanel() {
  useAppLanguage();
  const runningState = useAppStore((state) => state.runningState);
  const { endRunning, finishRestoredRun, dismissRestoredRun, isEnding } = useRunning();
  const restore = runningState === RunningState.Stopped ? finishRestoredRun : undefined;
  const captureScreen = useScreenLifetime();
  const [saveError, setSaveError] = useState<string | null>(null);

  async function handleStop() {
    const session = getSessionSnapshot();
    const isFocused = captureScreen();
    try {
      await (restore ?? endRunning)();
    } catch (error) {
      if (
        error instanceof RunningValidationError ||
        error instanceof SessionSupersededError ||
        !isFocused() ||
        !isSessionCurrent(session)
      )
        return;
      console.error('[RunningControlPanel] 러닝 기록 저장 실패');
      setSaveError(
        getRunningRejectionMessage(error) ??
          t(
            '러닝 기록을 저장하지 못했어요. 앱을 닫지 말고 종료 버튼을 3초간 눌러 다시 시도해주세요.',
          ),
      );
    }
  }

  const errorDialog = saveError && (
    <RunningSaveErrorModal message={saveError} onConfirm={() => setSaveError(null)} />
  );

  if (restore && dismissRestoredRun) {
    if (errorDialog) return errorDialog;
    return (
      <Modal
        transparent
        visible
        animationType="fade"
        onRequestClose={isEnding ? undefined : dismissRestoredRun}
      >
        <DialogPanel radius={20} style={styles.recovery} accessibilityViewIsModal>
          <DialogScrollBody bounces={false}>
            <Text accessibilityRole="header" style={dialogTitleStyle}>
              {t('이전 러닝을 종료할까요?')}
            </Text>
            <Text style={styles.hint}>{t('3초간 길게 누르면 러닝이 종료돼요.')}</Text>
          </DialogScrollBody>
          <StopButton onStop={handleStop} disabled={isEnding} />
          <ActionButton
            label={t('취소')}
            variant="neutral"
            onPress={dismissRestoredRun}
            disabled={isEnding}
          />
        </DialogPanel>
      </Modal>
    );
  }
  switch (runningState) {
    case RunningState.Running:
    case RunningState.Paused: {
      const phase = runningState === RunningState.Running ? 'active' : 'paused';
      return (
        <>
          <RunningTrackingPanel key={phase} phase={phase} onStop={handleStop} />
          {errorDialog}
        </>
      );
    }
    case RunningState.Finished:
      return <RunningFinishedScreen />;
    default:
      return <RunningStartPanel />;
  }
}

const styles = StyleSheet.create({
  recovery: { maxHeight: '82%', alignItems: 'center', gap: UI.gap },
  hint: { marginTop: UI.space, color: GREY[700], fontSize: UI.dialogBody, textAlign: 'center' },
});
