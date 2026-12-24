import { useUserStore } from '~/stores/user/userStore';
import { queryClient } from '~/services/queryClient';
import { getSessionSnapshot } from '~/features/auth/stores/authStore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook } from '@testing-library/react-native';
import { useOfflineSync } from '../hooks/useOfflineSync';
import type { RunningRecord } from '../models/RunningRecord';
import type { RunningRecordItem } from '../models/RunningRecordItem';
import { offlineStorageService } from '../services/OfflineStorageService';

const mockSaveItems = jest.fn();
const mockEndRunning = jest.fn();
const mockPatch = jest.fn();
const mockCheck = jest.fn();
jest.mock('~/features/achievements/api/achievementApi', () => ({
  achievementApi: {
    mine: async () => ({ achievedCount: 0, categories: [] }),
    check: (...args: unknown[]) => mockCheck(...args),
  },
}));

// Execute the original hook with dynamic imports compiled for Jest's CommonJS runtime.
jest.mock('../hooks/useOfflineSync', () => {
  const fs = jest.requireActual<typeof import('fs')>('fs');
  const ts = jest.requireActual<typeof import('typescript')>('typescript');
  const source = fs.readFileSync(require.resolve('../hooks/useOfflineSync'), 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  const hookModule = { exports: {} };
  new Function('require', 'exports', 'module', compiled.outputText)(require, hookModule.exports, hookModule);
  return hookModule.exports;
});

jest.mock('../api/runningApi', () => ({
  runningService: {
    saveRunningRecordItems: (...args: unknown[]) => mockSaveItems(...args),
    endRunning: (...args: unknown[]) => mockEndRunning(...args),
    updateRunningRecordShoe: (...args: unknown[]) => mockPatch(...args),
  },
}));

const segment: RunningRecordItem = {
  id: 1,
  distance: 80,
  cadence: 170,
  heartRate: 150,
  calories: 15,
  orderIndex: 0,
  durationSec: 120,
  startTimestamp: 1735689600,
  locations: [{
    latitude: 37.5,
    longitude: 127,
    timestamp: new Date('2025-01-01T09:00:00.123+09:00'),
    speed: 3.2,
    altitude: 20,
    accuracy: 5,
  }, {
    latitude: 37.501,
    longitude: 127.001,
    timestamp: new Date('2025-01-01T00:00:01.456Z'),
    speed: 3.3,
    altitude: 21,
  }],
  isUploaded: false,
};

describe('offline GPS segment synchronization', () => {
  afterEach(() => queryClient.clear());

  beforeEach(async () => {
    await AsyncStorage.clear();
    useUserStore.setState({ currentUser: { id: 7, nickname: 'runner', userAccounts: [], level: 1, createdAt: new Date(0) } });
    mockSaveItems.mockReset().mockResolvedValue(undefined);
    mockPatch.mockReset().mockResolvedValue({});
    mockCheck.mockReset().mockResolvedValue({ achievements: [], titles: [], rewardPoint: 0, totalPoint: 0 });
    mockEndRunning.mockReset().mockResolvedValue({ id: 404, point: 0, acceptanceStatus: 'ACCEPTED' });
  });

  it('checks once per shoe-only batch after success and only retries the failed patch', async () => {
    const { result } = renderHook(() => useOfflineSync());
    for (const id of [10, 11, 12]) await offlineStorageService.addPendingShoePatch(id, 20);
    mockPatch.mockRejectedValueOnce(new Error('offline'));
    await act(async () => { await result.current.syncOfflineData(); });
    expect(mockCheck).toHaveBeenCalledTimes(1);
    expect(mockCheck.mock.invocationCallOrder[0]).toBeGreaterThan(mockPatch.mock.invocationCallOrder[2]!);
    await act(async () => { await result.current.syncOfflineData(); });
    await act(async () => { await result.current.syncOfflineData(); });
    expect(mockPatch.mock.calls.map(([params]) => params.runningRecordId)).toEqual([10, 11, 12, 10]);
    expect(mockCheck).toHaveBeenCalledTimes(2);
  });

  it('retains GPS without uploading it while its end request is still failing', async () => {
    await offlineStorageService.addPendingUpload(404, {
      id: 404, distance: 80, steps: null, cadence: null, heartRate: null,
      calorie: 15, durationSec: 120, startTimestamp: 1735689600, endTimestamp: 1735689720,
    });
    await offlineStorageService.addPendingSegmentUpload(404, [segment]);
    mockEndRunning.mockRejectedValue(new Error('network-unavailable'));
    const { result } = renderHook(() => useOfflineSync());
    await act(async () => { await result.current.syncOfflineData(); });
    expect(mockSaveItems).not.toHaveBeenCalled();
    expect(await offlineStorageService.getPendingSegmentUploads()).toMatchObject([{ segments: [segment] }]);
  });

  it('discards GPS for a duplicate end response without posting its items', async () => {
    await offlineStorageService.addPendingUpload(404, {
      id: 404, distance: 80, steps: null, cadence: null, heartRate: null,
      calorie: 15, durationSec: 120, startTimestamp: 1735689600, endTimestamp: 1735689720,
    });
    await offlineStorageService.addPendingSegmentUpload(404, [segment]);
    mockEndRunning.mockResolvedValue({ id: 404, point: 0, acceptanceStatus: 'DUPLICATE' });
    const { result } = renderHook(() => useOfflineSync());
    await act(async () => { await result.current.syncOfflineData(); });
    expect(mockSaveItems).not.toHaveBeenCalled();
    expect(await offlineStorageService.getPendingSegmentCount()).toBe(0);
    expect(await offlineStorageService.getPendingCount()).toBe(0);
  });

  it('restores GPS dates from persisted JSON without changing queue timestamps', async () => {
    await offlineStorageService.addPendingSegmentUpload(404, [segment]);
    const stored = await AsyncStorage.getItem('@pending_segment_uploads');
    expect(stored).toContain('2025-01-01T00:00:00.123Z');

    const pending = await offlineStorageService.getPendingSegmentUploads();
    expect(pending[0]?.timestamp).toEqual(expect.any(Number));
    const locations = pending[0]?.segments[0]?.locations;
    expect(locations?.[0]?.timestamp).toBeInstanceOf(Date);
    expect(locations?.[0]?.timestamp.getTime()).toBe(1735689600123);
    expect(locations?.[1]?.timestamp.getTime()).toBe(1735689601456);
  });

  it('uploads persisted GPS coordinates and millisecond timestamps, then removes the queue entry', async () => {
    await offlineStorageService.addPendingSegmentUpload(404, [segment]);
    const { result } = renderHook(() => useOfflineSync());

    await act(async () => {
      expect(await result.current.syncOfflineData()).toEqual({
        records: { success: 0, failed: 0 },
        segments: { success: 1, failed: 0 },
      });
    });

    expect(mockSaveItems).toHaveBeenCalledWith({
      runningRecordId: 404,
      items: [{
        distance: 80,
        durationSec: 120,
        cadence: 170,
        heartRate: 150,
        minHeartRate: 150,
        maxHeartRate: 150,
        orderIndex: 0,
        startTimeStamp: 1735689600,
        endTimeStamp: 1735689720,
        gpsPoints: [{
          latitude: 37.5, longitude: 127, timestampMs: 1735689600123,
          speed: 3.2, altitude: 20, accuracy: 5,
        }, {
          latitude: 37.501, longitude: 127.001, timestampMs: 1735689601456,
          speed: 3.3, altitude: 21, accuracy: undefined,
        }],
      }],
    }, getSessionSnapshot());
    expect(await offlineStorageService.getPendingSegmentCount()).toBe(0);
    expect(mockEndRunning).not.toHaveBeenCalled();
  });

  it('retains GPS data after an API failure and uploads it on the next retry', async () => {
    await offlineStorageService.addPendingSegmentUpload(404, [segment]);
    const storedBefore = await AsyncStorage.getItem('@pending_segment_uploads');
    mockSaveItems.mockRejectedValueOnce(new Error('network-unavailable'));
    const { result } = renderHook(() => useOfflineSync());

    await act(async () => {
      expect((await result.current.syncOfflineData())?.segments).toEqual({ success: 0, failed: 1 });
    });
    expect(mockSaveItems).toHaveBeenCalledTimes(1);
    expect(await AsyncStorage.getItem('@pending_segment_uploads')).toBe(storedBefore);

    await act(async () => {
      expect((await result.current.syncOfflineData())?.segments).toEqual({ success: 1, failed: 0 });
    });
    expect(mockSaveItems).toHaveBeenCalledTimes(2);
    expect(await offlineStorageService.getPendingSegmentCount()).toBe(0);
  });

  it('keeps segments with missing or empty GPS locations uploadable', async () => {
    const { locations: _locations, ...withoutLocations } = segment;
    await offlineStorageService.addPendingSegmentUpload(404, [
      withoutLocations, { ...segment, locations: [], orderIndex: 1 },
    ]);
    const { result } = renderHook(() => useOfflineSync());

    await act(async () => {
      expect((await result.current.syncOfflineData())?.segments).toEqual({ success: 1, failed: 0 });
    });
    expect(mockSaveItems).toHaveBeenCalledWith({
      runningRecordId: 404,
      items: [
        expect.objectContaining({ orderIndex: 0, gpsPoints: [] }),
        expect.objectContaining({ orderIndex: 1, gpsPoints: [] }),
      ],
    }, getSessionSnapshot());
  });

  it('does not call the API when no uploads are pending', async () => {
    const { result } = renderHook(() => useOfflineSync());
    await act(async () => { expect(await result.current.syncOfflineData()).toBeNull(); });
    expect(mockSaveItems).not.toHaveBeenCalled();
    expect(mockEndRunning).not.toHaveBeenCalled();
  });

  it('keeps another account\'s GPS queue untouched until its owner returns', async () => {
    await offlineStorageService.addPendingSegmentUpload(404, [segment]);
    const stored = await AsyncStorage.getItem('@pending_segment_uploads');
    useUserStore.setState({ currentUser: { id: 8, nickname: 'other runner', userAccounts: [], level: 1, createdAt: new Date(0) } });
    const { result } = renderHook(() => useOfflineSync());
    await act(async () => { await result.current.syncOfflineData(); });
    expect(mockSaveItems).not.toHaveBeenCalled();
    expect(await AsyncStorage.getItem('@pending_segment_uploads')).toBe(stored);
    useUserStore.setState({ currentUser: { id: 7, nickname: 'runner', userAccounts: [], level: 1, createdAt: new Date(0) } });
    await act(async () => { await result.current.syncOfflineData(); });
    expect(mockSaveItems).toHaveBeenCalledTimes(1);
    expect(await offlineStorageService.getPendingSegmentCount()).toBe(0);
  });

  it('preserves the original end timestamp when a summary is retried the next day', async () => {
    const goal = ['weeklyGoal', 7, getSessionSnapshot().generation];
    const medals = ['achievements', 7, getSessionSnapshot().generation, 'mine'];
    queryClient.setQueryData(goal, {});
    queryClient.setQueryData(medals, {});
    const record: RunningRecord = {
      id: 404, distance: 80, steps: null, cadence: null, heartRate: null,
      calorie: 15, durationSec: 1800, startTimestamp: 1736087400, endTimestamp: 1736091000,
    };
    const dateNowSpy = jest.spyOn(Date, 'now').mockReturnValue(1736091000000);
    try {
      await offlineStorageService.addPendingUpload(404, record, getSessionSnapshot(), [segment]);
      dateNowSpy.mockReturnValue(1736177400000);
      mockEndRunning.mockRejectedValueOnce(new Error('network-unavailable'));
      const { result } = renderHook(() => useOfflineSync());

      await act(async () => {
        expect((await result.current.syncOfflineData())?.records).toEqual({ success: 0, failed: 1 });
      });
      expect((await offlineStorageService.getPendingUploads())[0]?.data).toEqual(record);
      expect(queryClient.getQueryState(goal)?.isInvalidated).toBe(false);
      expect(mockSaveItems).not.toHaveBeenCalled();
      await act(async () => {
        expect((await result.current.syncOfflineData())?.records).toEqual({ success: 1, failed: 0 });
      });
      expect(mockEndRunning).toHaveBeenNthCalledWith(1, record, getSessionSnapshot());
      expect(mockEndRunning).toHaveBeenNthCalledWith(2, record, getSessionSnapshot());
      expect(queryClient.getQueryState(goal)?.isInvalidated).toBe(true);
      expect(queryClient.getQueryState(medals)?.isInvalidated).toBe(true);
      expect(await offlineStorageService.getPendingCount()).toBe(0);
      expect(mockSaveItems).toHaveBeenCalledWith({
        runningRecordId: 404, items: [expect.objectContaining({ orderIndex: 0, distance: 80 })],
      }, getSessionSnapshot());
      expect(await offlineStorageService.getPendingSegmentCount()).toBe(0);
    } finally {
      dateNowSpy.mockRestore();
    }
  });
});
