import { useState } from 'react';
import { getSessionSnapshot, isSessionCurrent } from '~/features/auth/stores/authStore';
import { t } from '~/i18n';
import { useScreenLifetime } from '~/shared/hooks/useScreenLifetime';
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

export function RunningControlPanel() {
  const runningState = useAppStore((state) => state.runningState);
  const { endRunning } = useRunning();
  const captureScreen = useScreenLifetime();
  const [saveError, setSaveError] = useState<string | null>(null);

  async function handleStop() {
    const session = getSessionSnapshot();
    const isFocused = captureScreen();
    try {
      await endRunning();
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
          t('러닝 기록을 저장하지 못했어요. 앱을 닫지 말고 종료 버튼을 눌러 다시 시도해주세요.'),
      );
    }
  }

  switch (runningState) {
    case RunningState.Running:
    case RunningState.Paused: {
      const phase = runningState === RunningState.Running ? 'active' : 'paused';
      return (
        <>
          <RunningTrackingPanel key={phase} phase={phase} onStop={handleStop} />
          {saveError && (
            <RunningSaveErrorModal message={saveError} onConfirm={() => setSaveError(null)} />
          )}
        </>
      );
    }
    case RunningState.Finished:
      return <RunningFinishedScreen />;
    default:
      return <RunningStartPanel />;
  }
}
