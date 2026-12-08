import { runWatchSyncTask, runScheduledWatchSyncTask } from '../background';
import { useAuthStore } from '~/features/auth/stores/authStore';
import { waitFor } from '@testing-library/react-native';
import { createPersistHydration } from '~/utils/storage/PersistHydration';
import { syncWatchRecords, watchSyncBridge } from '../watchSyncService';
const mockAuthHydration = createPersistHydration('AuthStore');
const mockUserHydration = createPersistHydration('UserStore');
let mockAuthHydrated: boolean;
let mockUserHydrated: boolean;
let mockNavigationSession: { generation: number; userId: number } | null;
let mockStopListener: ((event: { jobRunId: string }) => void) | undefined;
const mockRemove = jest.fn();
jest.mock('react-native', () => ({ NativeEventEmitter: jest.fn().mockImplementation(() => ({
  addListener: (_name: string, listener: typeof mockStopListener) => { mockStopListener = listener; return { remove: mockRemove }; },
})) }));
jest.mock('../watchSyncService', () => ({ syncWatchRecords: jest.fn(), watchSyncBridge: {
  isWatchSyncJobActive: jest.fn(), finishWatchSyncJob: jest.fn(),
} }));
jest.mock('~/features/auth/stores/authStore', () => {
  const state = { isLoggedIn: true, tokensRevoked: false, sessionGeneration: 1, accessToken: 'available', initializeTokens: jest.fn() };
  return {
    useAuthStore: { getState: () => state, persist: { hasHydrated: () => mockAuthHydrated, onFinishHydration: jest.fn(() => () => {}), rehydrate: jest.fn() } },
    waitForAuthStoreHydration: () => mockAuthHydration.wait(),
    getSessionSnapshot: () => ({ generation: state.sessionGeneration, userId: 7 }),
    isSessionCurrent: (snapshot: { generation: number; userId: number }) => snapshot.generation === state.sessionGeneration && snapshot.userId === 7,
  };
});
jest.mock('~/stores/user/userStore', () => ({
  useUserStore: { persist: { hasHydrated: () => mockUserHydrated, onFinishHydration: jest.fn(() => () => {}), rehydrate: jest.fn() } },
  userStoreHydration: { wait: () => mockUserHydration.wait() },
}));
jest.mock('~/stores/app/appStore', () => ({
  useAppStore: { getState: () => ({ authenticatedNavigationSession: mockNavigationSession }) },
}));
beforeEach(() => { jest.clearAllMocks(); mockStopListener = undefined;
  mockAuthHydration.onRehydrateStorage()();
  mockUserHydration.onRehydrateStorage()();
  mockAuthHydrated = true;
  mockUserHydrated = true;
  mockNavigationSession = null;
  (watchSyncBridge!.isWatchSyncJobActive as jest.Mock).mockResolvedValue(true);
  (watchSyncBridge!.finishWatchSyncJob as jest.Mock).mockResolvedValue(true);
  (useAuthStore.getState().initializeTokens as jest.Mock).mockReset(); (syncWatchRecords as jest.Mock).mockResolvedValue("success"); useAuthStore.getState().sessionGeneration = 1; useAuthStore.getState().isLoggedIn = true; useAuthStore.getState().tokensRevoked = false; useAuthStore.getState().accessToken = "available"; });
it('uses hydrated session without rehydrating live state', async () => {
  await runWatchSyncTask();
  expect(useAuthStore.persist.rehydrate).not.toHaveBeenCalled();
  expect(syncWatchRecords).toHaveBeenCalledTimes(1);
});

function beginRestoration(store: 'auth' | 'user') {
  if (store === 'auth') {
    mockAuthHydrated = false;
    return mockAuthHydration.onRehydrateStorage();
  }
  mockUserHydrated = false;
  return mockUserHydration.onRehydrateStorage();
}

it.each(['auth', 'user'] as const)('finishes an Android job when %s restoration fails', async store => {
  const complete = beginRestoration(store);
  const task = runScheduledWatchSyncTask({ jobRunId: 'attempt-1' });
  await waitFor(() => expect(watchSyncBridge!.isWatchSyncJobActive).toHaveBeenCalled());
  complete(undefined, new Error('storage unavailable'));

  await waitFor(() => expect(watchSyncBridge!.finishWatchSyncJob).toHaveBeenCalledWith('attempt-1', 'blocked-auth'), { timeout: 300 });
  await task;
  expect(useAuthStore.getState().initializeTokens).not.toHaveBeenCalled();
  expect(syncWatchRecords).not.toHaveBeenCalled();
  expect(mockRemove).toHaveBeenCalledTimes(1);
});

it('finishes when restoration failed before the job started', async () => {
  beginRestoration('auth')(undefined, new Error('storage unavailable'));
  const settled = jest.fn();
  const task = runWatchSyncTask().then(settled);
  await waitFor(() => expect(settled).toHaveBeenCalledWith('blocked-auth'), { timeout: 300 });
  await task;
  expect(syncWatchRecords).not.toHaveBeenCalled();
});

it('can upload with the newly completed current session after a stored-state failure', async () => {
  beginRestoration('user')(undefined, new Error('storage unavailable'));
  mockNavigationSession = { generation: 1, userId: 7 };
  const settled = jest.fn();
  const task = runWatchSyncTask().then(settled);
  await waitFor(() => expect(settled).toHaveBeenCalledWith('success'), { timeout: 300 });
  await task;
  expect(useAuthStore.getState().initializeTokens).not.toHaveBeenCalled();
  expect(syncWatchRecords).toHaveBeenCalledTimes(1);
});

it.each([{ generation: 0, userId: 7 }, { generation: 1, userId: 8 }])(
  'does not use an out-of-session navigation result after restoration fails (%j)',
  async navigationSession => {
    beginRestoration('user')(undefined, new Error('storage unavailable'));
    mockNavigationSession = navigationSession;
    await expect(runWatchSyncTask()).resolves.toBe('blocked-auth');
    expect(syncWatchRecords).not.toHaveBeenCalled();
  },
);

it('does not upload when the session changes while restoration is pending', async () => {
  const complete = beginRestoration('user');
  const task = runWatchSyncTask();
  useAuthStore.getState().sessionGeneration = 2;
  mockNavigationSession = { generation: 2, userId: 7 };
  complete();
  await expect(task).resolves.toBe('blocked-auth');
  expect(useAuthStore.getState().initializeTokens).not.toHaveBeenCalled();
  expect(syncWatchRecords).not.toHaveBeenCalled();
});

it('stops promptly while restoration is pending and releases its abort listener', async () => {
  const complete = beginRestoration('user');
  const controller = new AbortController();
  const add = jest.spyOn(controller.signal, 'addEventListener');
  const remove = jest.spyOn(controller.signal, 'removeEventListener');
  const task = runWatchSyncTask({ signal: controller.signal });
  controller.abort();
  await expect(task).resolves.toBe('blocked-auth');
  complete(undefined, new Error('storage unavailable'));
  expect(add).toHaveBeenCalledWith('abort', expect.any(Function), { once: true });
  expect(remove).toHaveBeenCalledWith('abort', add.mock.calls[0]?.[1]);
  expect(syncWatchRecords).not.toHaveBeenCalled();
});

it('does not finish a stopped Android job if restoration fails in the same turn', async () => {
  const complete = beginRestoration('auth');
  const task = runScheduledWatchSyncTask({ jobRunId: 'attempt-1' });
  await waitFor(() => expect(watchSyncBridge!.isWatchSyncJobActive).toHaveBeenCalled());
  complete(undefined, new Error('storage unavailable'));
  mockStopListener!({ jobRunId: 'attempt-1' });
  await task;
  expect(watchSyncBridge!.finishWatchSyncJob).not.toHaveBeenCalled();
  expect(syncWatchRecords).not.toHaveBeenCalled();
  expect(mockRemove).toHaveBeenCalledTimes(1);
});

it('does not finish an Android job stopped while its final activity check is pending', async () => {
  let finishCheck!: (active: boolean) => void;
  jest.mocked(watchSyncBridge!.isWatchSyncJobActive!).mockResolvedValueOnce(true).mockReturnValueOnce(
    new Promise(resolve => { finishCheck = resolve; }),
  );
  const task = runScheduledWatchSyncTask({ jobRunId: 'attempt-1' });
  await waitFor(() => expect(watchSyncBridge!.isWatchSyncJobActive).toHaveBeenCalledTimes(2));
  mockStopListener!({ jobRunId: 'attempt-1' });
  finishCheck(true);
  await task;
  expect(watchSyncBridge!.finishWatchSyncJob).not.toHaveBeenCalled();
  expect(mockRemove).toHaveBeenCalledTimes(1);
});
it('does not upload when logout happens while native tokens initialize', async () => {
  (useAuthStore.getState().initializeTokens as jest.Mock).mockImplementationOnce(async () => { useAuthStore.getState().sessionGeneration += 1; });
  await runWatchSyncTask();
  expect(syncWatchRecords).not.toHaveBeenCalled();
});

it('keeps a logged-in session retryable when native token storage is temporarily unavailable', async () => {
  useAuthStore.getState().accessToken = null;
  await expect(runWatchSyncTask()).resolves.toBe('retry');
  expect(syncWatchRecords).not.toHaveBeenCalled();
});

it('reports transient upload failure to the Android job for OS retry', async () => {
  (syncWatchRecords as jest.Mock).mockRejectedValueOnce(new Error('offline'));
  await runScheduledWatchSyncTask({ jobRunId: 'attempt-1' });
  expect(watchSyncBridge!.finishWatchSyncJob).toHaveBeenCalledWith('attempt-1', 'retry');
  expect(mockRemove).toHaveBeenCalledTimes(1);
});
it('reports final HTTP authentication failure without an automatic retry loop', async () => {
  (syncWatchRecords as jest.Mock).mockRejectedValueOnce({ isAxiosError: true, response: { status: 401 } });
  await runScheduledWatchSyncTask({ jobRunId: 'attempt-1' });
  expect(watchSyncBridge!.finishWatchSyncJob).toHaveBeenCalledWith('attempt-1', 'blocked-auth');
});
it('does not invoke Android job methods for foreground or iOS execution', async () => {
  await runWatchSyncTask();
  expect(watchSyncBridge!.isWatchSyncJobActive).not.toHaveBeenCalled();
  expect(watchSyncBridge!.finishWatchSyncJob).not.toHaveBeenCalled();
});
it('does not upload or finish a stale Android job token', async () => {
  (watchSyncBridge!.isWatchSyncJobActive as jest.Mock).mockResolvedValueOnce(false);
  await runScheduledWatchSyncTask({ jobRunId: 'old-attempt' });
  expect(syncWatchRecords).not.toHaveBeenCalled();
  expect(watchSyncBridge!.finishWatchSyncJob).not.toHaveBeenCalled();
  expect(mockRemove).toHaveBeenCalledTimes(1);
});
it('aborts only the matching stopped attempt and ignores its late result', async () => {
  let release!: (value: string) => void;
  let attemptSignal!: AbortSignal;
  let started!: () => void;
  const ready = new Promise<void>(resolve => { started = resolve; });
  (syncWatchRecords as jest.Mock).mockImplementationOnce(({ signal }: { signal: AbortSignal }) => {
    attemptSignal = signal;
    started();
    return new Promise<string>(resolve => { release = resolve; }).then(value => { expect(signal.aborted).toBe(true); return value; });
  });
  const running = runScheduledWatchSyncTask({ jobRunId: 'attempt-1' });
  await ready;
  mockStopListener!({ jobRunId: 'another-attempt' });
  expect(attemptSignal.aborted).toBe(false);
  mockStopListener!({ jobRunId: 'attempt-1' });
  expect(attemptSignal.aborted).toBe(true);
  release('success');
  await running;
  expect(watchSyncBridge!.finishWatchSyncJob).not.toHaveBeenCalled();
  expect(mockRemove).toHaveBeenCalledTimes(1);
});
it('native bridges without optional Android methods retain the original foreground path', async () => {
  const active = watchSyncBridge!.isWatchSyncJobActive;
  const finish = watchSyncBridge!.finishWatchSyncJob;
  delete watchSyncBridge!.isWatchSyncJobActive;
  delete watchSyncBridge!.finishWatchSyncJob;
  try {
    await runScheduledWatchSyncTask();
    expect(syncWatchRecords).toHaveBeenCalledTimes(1);
  } finally {
    if (active) watchSyncBridge!.isWatchSyncJobActive = active;
    if (finish) watchSyncBridge!.finishWatchSyncJob = finish;
  }
});

it('does not retry token storage after the current session explicitly revoked its tokens', async () => {
  useAuthStore.getState().tokensRevoked = true;
  await expect(runWatchSyncTask()).resolves.toBe('blocked-auth');
  expect(useAuthStore.getState().initializeTokens).not.toHaveBeenCalled();
  expect(syncWatchRecords).not.toHaveBeenCalled();
});
