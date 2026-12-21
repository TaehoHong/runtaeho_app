import React, {
  ReactNode,
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react';
import { Platform } from 'react-native';
import { useForceUpdateCheck } from '../hooks/useForceUpdateCheck';
import { ForceUpdateModal } from '../components/ForceUpdateModal';
import { ForceUpdateStatus } from '../models/ForceUpdateState';
import { useAppStore, RunningState } from '~/stores/app/appStore';

interface ForceUpdateContextValue {
  /** 업데이트 필요 여부 */
  isUpdateRequired: boolean;
  /** 체크 중 여부 */
  isChecking: boolean;
  /** 에러 발생 여부 */
  isError: boolean;
  /** 최소 요구 버전 */
  minimumVersion: string | null;
  /** 메시지 */
  message: string | null;
  /** 수동 버전 체크 */
  checkForUpdate: (force?: boolean) => Promise<void>;
  setModalDeferred: (deferred: boolean) => void;
}

const ForceUpdateContext = createContext<ForceUpdateContextValue | null>(null);

interface ForceUpdateProviderProps {
  children: ReactNode;
  /** 앱 시작 시 버전 체크 (기본값: true) */
  checkOnLaunch?: boolean;
  /** 포그라운드 복귀 시 버전 체크 (기본값: true) */
  checkOnForeground?: boolean;
}

/**
 * 강제 업데이트 Provider
 * - 앱 시작 시 및 포그라운드 복귀 시 버전 체크
 * - 업데이트 필요 시 모달로 앱 진입 차단
 * - 네트워크 에러 시 재시도 버튼만 표시
 */
export function ForceUpdateProvider({
  children,
  checkOnLaunch = true,
  checkOnForeground = true,
}: ForceUpdateProviderProps) {
  const {
    status,
    checkSource,
    minimumVersion,
    message,
    error,
    isChecking,
    isUpdateRequired,
    isError,
    checkForUpdate,
  } = useForceUpdateCheck({
    checkOnLaunch,
    checkOnForeground,
  });

  const [modalDeferred, setModalDeferred] = useState(false);
  const contextValue = useMemo<ForceUpdateContextValue>(
    () => ({
      isUpdateRequired,
      isChecking,
      isError,
      minimumVersion,
      message,
      checkForUpdate,
      setModalDeferred,
    }),
    [isUpdateRequired, isChecking, isError, minimumVersion, message, checkForUpdate],
  );

  const isRunning = useAppStore((state) => state.runningState !== RunningState.Stopped);

  // 포그라운드 복귀 체크는 조용히 실행하고, 결과가 필요할 때만 모달을 표시한다.
  const showModal =
    !(checkSource === 'foreground' && isRunning) &&
    ((status === ForceUpdateStatus.CHECKING && checkSource !== 'foreground') ||
      status === ForceUpdateStatus.UPDATE_REQUIRED ||
      status === ForceUpdateStatus.ERROR);

  const handleRetry = () => {
    checkForUpdate(true); // force 체크
  };

  return (
    <ForceUpdateContext.Provider value={contextValue}>
      {children}
      <ForceUpdateModal
        visible={showModal && !modalDeferred}
        status={status}
        minimumVersion={minimumVersion}
        message={message}
        error={error}
        onRetry={handleRetry}
      />
    </ForceUpdateContext.Provider>
  );
}

/**
 * ForceUpdateProvider의 context에 접근하는 훅
 */
export function useForceUpdate(): ForceUpdateContextValue {
  const context = useContext(ForceUpdateContext);

  if (!context) {
    throw new Error('useForceUpdate must be used within a ForceUpdateProvider');
  }

  return context;
}

// iOS에서는 기존 창의 visible이 false가 된 뒤에도 onDismiss까지 새 창을 띄울 수 없다.
export function useForceUpdateModalDismissal(visible: boolean, onClose: () => void) {
  const context = useContext(ForceUpdateContext);
  const defer = Platform.OS === 'ios' ? context?.setModalDeferred : undefined;
  const blocked = context?.isUpdateRequired || context?.isError;

  useLayoutEffect(() => {
    if (visible) defer?.(true);
  }, [defer, visible]);

  useLayoutEffect(() => () => defer?.(false), [defer]);

  // 구매 확인 중 앱 복귀 검사에서 차단된 경우에도 구매창을 먼저 닫는다.
  useEffect(() => {
    if (defer && visible && blocked) onClose();
  }, [blocked, defer, onClose, visible]);

  return () => {
    if (!visible) defer?.(false);
  };
}
