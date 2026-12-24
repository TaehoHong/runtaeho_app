import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import { useEndRunning, useUpdateRunningRecordShoe } from '../queries/runningQueries';
import { runningService } from '../api/runningApi';
import { offlineStorageService } from '../services/OfflineStorageService';
import { createRunningRecord, type RunningRecord } from '../models/RunningRecord';
import { useUserStore } from '~/stores/user/userStore';
import { isSessionCurrent } from '~/features/auth/stores/authStore';
import { queryKeys } from '~/services/queryClient';
import { createTestQueryClient } from '~/test-utils/queryClient';
import { achievementApi } from '~/features/achievements/api/achievementApi';

jest.mock('~/features/achievements/api/achievementApi', () => ({
  achievementApi: { check: jest.fn(), mine: async () => ({ achievedCount: 0, categories: [] }) },
}));
jest.mock('../api/runningApi', () => ({
  runningService: { endRunning: jest.fn(), updateRunningRecordShoe: jest.fn() },
}));
jest.mock('~/features/auth/stores/authStore', () => ({
  getSessionSnapshot: () => ({ generation: 1, userId: 7 }),
  isSessionCurrent: jest.fn(() => true),
}));

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  jest.mocked(isSessionCurrent).mockReturnValue(true);
  jest.mocked(achievementApi.check).mockResolvedValue({ achievements: [], titles: [], rewardPoint: 0, totalPoint: 350 });
  useUserStore.setState({ totalPoint: 350 });
});

it('replays other records without overwriting a successful detail selection', async () => {
  const session = { generation: 1, userId: 7 };
  const patch = jest.mocked(runningService.updateRunningRecordShoe);
  patch.mockImplementation(async ({ runningRecordId, shoeId }) => ({ ...createRunningRecord(runningRecordId), shoeId }));
  patch.mockRejectedValueOnce(new Error('offline'));
  await offlineStorageService.addPendingShoePatch(10, 20, session);
  await offlineStorageService.retryPendingShoePatches(session);
  await offlineStorageService.addPendingShoePatch(11, 30, session);
  const { result } = setupShoeMutation();

  await act(async () => { await result.current.mutateAsync({ runningRecordId: 10, shoeId: 21, session }); });
  await offlineStorageService.retryPendingShoePatches(session);

  expect(patch.mock.calls.map(([{ runningRecordId, shoeId }]) => [runningRecordId, shoeId])).toEqual([
    [10, 20], [10, 21], [11, 30],
  ]);
});

it('waits for an in-flight replay and retains a selection queued after the detail request', async () => {
  const session = { generation: 1, userId: 7 };
  const patch = jest.mocked(runningService.updateRunningRecordShoe);
  let finishReplay!: (record: RunningRecord) => void;
  patch.mockImplementation(async ({ runningRecordId, shoeId }) => ({ ...createRunningRecord(runningRecordId), shoeId }));
  patch.mockReturnValueOnce(new Promise(resolve => { finishReplay = resolve; }));
  await offlineStorageService.addPendingShoePatch(10, 20, session);
  const replay = offlineStorageService.retryPendingShoePatches(session);
  await waitFor(() => expect(patch).toHaveBeenCalledWith({ runningRecordId: 10, shoeId: 20, onlyIfUnlinked: true }, session));

  const detail = offlineStorageService.updateRunningRecordShoe({ runningRecordId: 10, shoeId: 21 }, session);
  await offlineStorageService.addPendingShoePatch(10, 22, session);
  expect(patch).toHaveBeenCalledTimes(1);

  finishReplay({ ...createRunningRecord(10), shoeId: 20 });
  await Promise.all([replay, detail]);
  await offlineStorageService.retryPendingShoePatches(session);
  expect(patch.mock.calls.map(([{ shoeId }]) => shoeId)).toEqual([20, 21, 22]);
});

it('keeps an older queued selection available after a detail PATCH fails', async () => {
  const session = { generation: 1, userId: 7 };
  const patch = jest.mocked(runningService.updateRunningRecordShoe);
  patch.mockImplementation(async ({ runningRecordId, shoeId }) => ({ ...createRunningRecord(runningRecordId), shoeId }));
  patch.mockRejectedValueOnce(new Error('offline'));
  await offlineStorageService.addPendingShoePatch(10, 20, session);
  await expect(offlineStorageService.updateRunningRecordShoe({ runningRecordId: 10, shoeId: 21 }, session)).rejects.toThrow('offline');
  await offlineStorageService.retryPendingShoePatches(session);
  expect(patch.mock.calls.map(([{ shoeId }]) => shoeId)).toEqual([21, 20]);
});

it('observes an early queue read failure while waiting for an earlier shoe PATCH', async () => {
  const session = { generation: 1, userId: 7 };
  const patch = jest.mocked(runningService.updateRunningRecordShoe);
  let finishFirstPatch!: (record: RunningRecord) => void;
  patch.mockImplementation(async ({ runningRecordId, shoeId }) => ({
    ...createRunningRecord(runningRecordId),
    shoeId,
  }));
  patch.mockReturnValueOnce(new Promise(resolve => { finishFirstPatch = resolve; }));
  const first = offlineStorageService.updateRunningRecordShoe({ runningRecordId: 10, shoeId: 20 }, session);
  await waitFor(() => expect(patch).toHaveBeenCalledTimes(1));

  const readError = new Error('shoe queue unavailable');
  jest.mocked(AsyncStorage.getItem).mockRejectedValueOnce(readError);
  const onFailed = jest.fn();
  const failed = offlineStorageService.updateRunningRecordShoe({ runningRecordId: 10, shoeId: 21 }, session);
  const observed = failed.catch(onFailed);
  const next = offlineStorageService.updateRunningRecordShoe({ runningRecordId: 10, shoeId: 22 }, session);

  // Flush the storage lane without releasing the first PATCH, then let Node observe any unhandled rejection.
  await offlineStorageService.addPendingShoePatch(11, 23, session);
  await new Promise<void>(resolve => setImmediate(resolve));
  expect(onFailed).not.toHaveBeenCalled();
  expect(patch).toHaveBeenCalledTimes(1);

  finishFirstPatch({ ...createRunningRecord(10), shoeId: 20 });
  await Promise.all([first, observed, next]);
  expect(onFailed).toHaveBeenCalledWith(readError);
  expect(patch.mock.calls.map(([{ shoeId }]) => shoeId)).toEqual([20, 22]);
});

function setupShoeMutation() {
  const client = createTestQueryClient();
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, ...renderHook(() => useUpdateRunningRecordShoe(), { wrapper }) };
}

it('passes the supplied session and updates caches for the same session', async () => {
  const updatedRecord = { ...createRunningRecord(10), shoeId: 20 };
  const params = { runningRecordId: 10, shoeId: 20 };
  const session = { generation: 1, userId: 7 };
  jest.mocked(runningService.updateRunningRecordShoe).mockResolvedValueOnce(updatedRecord);
  const { client, result } = setupShoeMutation();
  client.setQueryData(queryKeys.shoe.all, []);
  const mine = ['achievements', 7, 1, 'mine'];
  client.setQueryData(mine, { achievedCount: 0, categories: [] });

  await act(async () => { await result.current.mutateAsync({ ...params, session }); });

  expect(runningService.updateRunningRecordShoe).toHaveBeenCalledWith(params, { generation: 1, userId: 7 });
  expect(client.getQueryData(queryKeys.running.detail(10))).toEqual(updatedRecord);
  expect(client.getQueryState(queryKeys.running.detail(10))?.isInvalidated).toBe(true);
  expect(client.getQueryState(queryKeys.shoe.all)?.isInvalidated).toBe(true);
  expect(achievementApi.check).toHaveBeenCalledWith(session);
  expect(client.getQueryState(mine)?.isInvalidated).toBe(true);
});

it('keeps a successful detail edit when the achievement check fails', async () => {
  const session = { generation: 1, userId: 7 };
  const updated = { ...createRunningRecord(10), shoeId: 20 };
  jest.mocked(runningService.updateRunningRecordShoe).mockResolvedValueOnce(updated);
  jest.mocked(achievementApi.check).mockRejectedValueOnce(new Error('offline'));
  const { client, result } = setupShoeMutation();
  client.setQueryData(['achievements', 7, 1, 'mine'], { achievedCount: 0, categories: [] });
  await act(async () => {
    await expect(result.current.mutateAsync({ runningRecordId: 10, shoeId: 20, session })).resolves.toEqual(updated);
  });
  expect(achievementApi.check).toHaveBeenCalledTimes(1);
  expect(client.getQueryState(['achievements', 7, 1, 'mine'])?.isInvalidated).toBe(true);
  expect(await offlineStorageService.retryPendingShoePatches(session)).toBe(false);
});

it('does not reinsert old running detail or invalidate new caches after logout and account switch', async () => {
  const updatedRecord = { ...createRunningRecord(10), shoeId: 20 };
  let resolveUpdate!: (record: RunningRecord) => void;
  jest.mocked(runningService.updateRunningRecordShoe).mockReturnValueOnce(new Promise(resolve => {
    resolveUpdate = resolve;
  }));
  const { client, result } = setupShoeMutation();
  const detailKey = queryKeys.running.detail(10);
  client.setQueryData(detailKey, createRunningRecord(10));

  let update!: Promise<RunningRecord>;
  act(() => {
    update = result.current.mutateAsync({ runningRecordId: 10, shoeId: 20, session: { generation: 1, userId: 7 } });
  });
  await waitFor(() => expect(runningService.updateRunningRecordShoe).toHaveBeenCalledTimes(1));

  jest.mocked(isSessionCurrent).mockImplementation(snapshot => snapshot.generation === 2 && snapshot.userId === 8);
  client.clear();
  client.setQueryData(queryKeys.running.all, []);
  client.setQueryData(queryKeys.shoe.all, []);
  await act(async () => { resolveUpdate(updatedRecord); await update; });

  expect(client.getQueryData(detailKey)).toBeUndefined();
  expect(achievementApi.check).not.toHaveBeenCalled();
  expect(client.getQueryState(queryKeys.running.all)?.isInvalidated).toBe(false);
  expect(client.getQueryState(queryKeys.shoe.all)?.isInvalidated).toBe(false);
});

it('keeps the server total balance for a duplicate and refreshes history and league queries', async () => {
  jest.mocked(runningService.endRunning).mockResolvedValue({
    id: 10, distance: 1000, durationSec: 300, cadence: 0, heartRate: 0, calorie: 0,
    point: 350, acceptanceStatus: 'DUPLICATE',
  });
  const client = createTestQueryClient();
  const invalidate = jest.spyOn(client, 'invalidateQueries');
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const { result } = renderHook(() => useEndRunning(), { wrapper });

  await act(async () => { await result.current.mutateAsync(createRunningRecord(10)); });

  expect(useUserStore.getState().totalPoint).toBe(350);
  expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.running.all });
  expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.statistics.all });
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['runningRecords'] });
  expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.league.current });
  expect(invalidate).not.toHaveBeenCalledWith({ queryKey: queryKeys.point.all });
  expect(invalidate).not.toHaveBeenCalledWith({ queryKey: queryKeys.user.all });
});

it('refreshes reward history and user queries after an accepted completion', async () => {
  jest.mocked(runningService.endRunning).mockResolvedValue({
    id: 10, distance: 1000, durationSec: 300, cadence: 0, heartRate: 0, calorie: 0,
    point: 360, acceptanceStatus: 'ACCEPTED',
  });
  const client = createTestQueryClient();
  const invalidate = jest.spyOn(client, 'invalidateQueries');
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const { result } = renderHook(() => useEndRunning(), { wrapper });

  await act(async () => { await result.current.mutateAsync(createRunningRecord(10)); });

  expect(useUserStore.getState().totalPoint).toBe(360);
  expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.point.all });
  expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.user.all });
});

it('does not apply an old account completion balance or invalidate the new account queries', async () => {
  jest.mocked(runningService.endRunning).mockImplementationOnce(async () => {
    jest.mocked(isSessionCurrent).mockReturnValue(false);
    return { id: 10, distance: 1000, durationSec: 300, cadence: 0, heartRate: 0, calorie: 0, point: 400 };
  });
  const client = createTestQueryClient();
  const invalidate = jest.spyOn(client, 'invalidateQueries');
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const { result } = renderHook(() => useEndRunning(), { wrapper });

  await act(async () => { await result.current.mutateAsync(createRunningRecord(10)); });

  expect(useUserStore.getState().totalPoint).toBe(350);
  expect(invalidate).not.toHaveBeenCalled();
});
