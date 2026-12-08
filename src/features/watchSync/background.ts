import { isAxiosError } from 'axios';
import { NativeEventEmitter } from 'react-native';
import {
  useAuthStore,
  getSessionSnapshot,
  isSessionCurrent,
} from '~/features/auth/stores/authStore';
import { waitForAuthSessionHydration } from '~/services/authSessionHydration';
import { useAppStore } from '~/stores/app/appStore';
import { syncWatchRecords, watchSyncBridge } from './watchSyncService';
import type { WatchSyncAttempt, WatchSyncOutcome } from './types';

async function waitForWatchAuthHydration(signal?: AbortSignal): Promise<boolean> {
  if (!signal) return waitForAuthSessionHydration();
  if (signal.aborted) return false;

  let abort!: () => void;
  const aborted = new Promise<boolean>((resolve) => {
    abort = () => resolve(false);
    signal.addEventListener('abort', abort, { once: true });
  });
  try {
    return await Promise.race([waitForAuthSessionHydration(), aborted]);
  } finally {
    signal.removeEventListener('abort', abort);
  }
}

export const runWatchSyncTask = async (
  attempt: WatchSyncAttempt = {},
): Promise<WatchSyncOutcome> => {
  const generation = useAuthStore.getState().sessionGeneration;
  const restored = await waitForWatchAuthHydration(attempt.signal);
  if (
    attempt.signal?.aborted ||
    useAuthStore.getState().sessionGeneration !== generation ||
    !useAuthStore.getState().isLoggedIn ||
    useAuthStore.getState().tokensRevoked
  )
    return 'blocked-auth';
  const session = getSessionSnapshot();
  try {
    if (restored) {
      await useAuthStore.getState().initializeTokens();
    } else {
      // A completed login can own the live session even if cold restoration failed.
      const readySession = useAppStore.getState().authenticatedNavigationSession;
      if (
        !readySession ||
        readySession.userId === null ||
        !isSessionCurrent(readySession) ||
        !useAuthStore.getState().accessToken
      )
        return 'blocked-auth';
    }
    if (
      attempt.signal?.aborted ||
      !isSessionCurrent(session) ||
      !useAuthStore.getState().isLoggedIn ||
      useAuthStore.getState().tokensRevoked
    )
      return 'blocked-auth';
    // initializeTokens may return without a token while secure storage is temporarily locked.
    if (!useAuthStore.getState().accessToken) return 'retry';
    return await syncWatchRecords(attempt);
  } catch (error) {
    if (
      attempt.signal?.aborted ||
      !isSessionCurrent(session) ||
      !useAuthStore.getState().isLoggedIn ||
      useAuthStore.getState().tokensRevoked
    )
      return 'blocked-auth';
    if (isAxiosError(error) && [401, 403].includes(error.response?.status ?? 0))
      return 'blocked-auth';
    return 'retry';
  }
};

// Only scheduled Android jobs use this handshake; iOS and foreground calls keep the existing path.
export const runScheduledWatchSyncTask = async (input?: { jobRunId?: string }): Promise<void> => {
  const runId = input?.jobRunId;
  const bridge = watchSyncBridge;
  if (!runId || !bridge?.isWatchSyncJobActive || !bridge.finishWatchSyncJob) {
    await runWatchSyncTask();
    return;
  }
  const controller = new AbortController();
  const subscription = new NativeEventEmitter(bridge).addListener(
    'watchSyncJobStopped',
    (event: { jobRunId?: string }) => {
      if (event?.jobRunId === runId) controller.abort();
    },
  );
  const active = () => bridge.isWatchSyncJobActive!(runId);
  try {
    if (!(await active())) return;
    const outcome = await runWatchSyncTask({ signal: controller.signal, isActive: active });
    if (!controller.signal.aborted && (await active()) && !controller.signal.aborted) {
      await bridge.finishWatchSyncJob(runId, outcome);
    }
  } finally {
    subscription.remove();
  }
};
