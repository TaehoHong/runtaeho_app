import { useCallback, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';
import { getSessionSnapshot, useAuthStore } from '~/features/auth/stores/authStore';
import { createUser } from '~/features/user/models/User';
import { useUserStore } from '~/stores/user/userStore';
import { RunningState, useAppStore } from '~/stores/app/appStore';
import { backgroundTaskService } from '../services/BackgroundTaskService';
import { locationService } from '../services/LocationService';
import { offlineStorageService } from '../services/OfflineStorageService';
import { createInitialGpsFilterState } from '../services/gps/GpsFilter';
import { createInitialPaceAccumulatorState } from '../services/gps/PaceFusion';
import { useGpsTracking } from '../hooks/tracking/useGpsTracking';
import { useRunningSegments } from '../hooks/tracking/useRunningSegments';
import { useRunningLifecycle } from '../hooks/tracking/useRunningLifecycle';
import { createRunningRecord } from '../models/RunningRecord';
import { runningService } from '../api/runningApi';
import { pedometerService } from '../services/sensors/PedometerService';
import { DEFAULT_RUNNING_STATS, type PaceSnapshot } from '../models/RunningStats';

const mockEndRunning = jest.fn();
jest.mock('~/features/auth/services/activityLog', () => ({ reportActivityLog: jest.fn() }));

jest.mock('~/features/running/queries/runningQueries', () => ({
  useStartRunning: () => ({ mutateAsync: async () => ({ id: 404, startTimestamp: 1735689600 }) }),
  useEndRunning: () => ({ mutateAsync: mockEndRunning }),
  useUpdateRunningRecord: () => ({ mutateAsync: jest.fn() }),
}));
jest.mock('~/services/PermissionManager', () => ({
  permissionManager: { requestForRunning: async () => ({ canStartRunning: true }) },
}));
jest.mock('~/features/league/api/leagueApi', () => ({
  leagueService: { getCurrentLeague: async () => null },
}));
jest.mock('~/features/running/api/runningApi', () => ({
  runningService: { saveRunningRecordItems: jest.fn() },
}));
jest.mock('~/features/running/services/sensors/PedometerService', () => ({
  pedometerService: {
    startTracking: async () => undefined,
    stopTracking: jest.fn(), pauseTracking: jest.fn(), resumeTracking: jest.fn(),
    getCurrentSteps: () => 0, getFinalCadence: () => 0,
    getCadenceSnapshot: () => ({ isMeasured: false }),
  },
}));
jest.mock('~/features/running/services/BackgroundTaskService', () => ({
  backgroundTaskService: {
    isTaskRegistered: jest.fn(async () => true),
    startBackgroundTracking: jest.fn(), stopBackgroundTracking: jest.fn(),
    persistBackgroundTrackingState: jest.fn(), activateBackgroundSession: jest.fn(),
    deactivateBackgroundSession: jest.fn(), clearBackgroundData: jest.fn(async () => undefined),
    takeBackgroundTrackingState: jest.fn(),
  },
}));
jest.mock('~/features/running/services/LocationService', () => ({
  locationService: {
    subscribeToLocation: jest.fn(() => jest.fn()),
    subscribeToTrackingData: jest.fn(() => jest.fn()),
    subscribeToPaceSignal: jest.fn(() => jest.fn()),
    startTracking: jest.fn(), stopTracking: jest.fn(), pauseTracking: jest.fn(), resumeTracking: jest.fn(),
    getCurrentTrackingData: () => ({ totalDistance: 0, currentLocation: null }),
    getLatestPaceSignal: () => null,
    getPaceState: jest.fn(), getGpsFilterState: jest.fn(), allLocations: [],
  },
}));

function useTrackingRun() {
  const statsRef = useRef(DEFAULT_RUNNING_STATS);
  const paceSnapshotsRef = useRef<PaceSnapshot[]>([]);
  const activeElapsedRef = useRef<(at?: number) => number>(() => 0);
  const readActiveElapsedMs = useCallback((at?: number) => activeElapsedRef.current(at), []);
  const segments = useRunningSegments({ statsRef, getActiveElapsedMs: readActiveElapsedMs, getStepCount: () => 0 });
  const autoPause = useRef<(at?: number) => void>(() => undefined);
  const gps = useGpsTracking({
    onAutoPause: at => autoPause.current(at),
    onDistanceUpdate: segments.processDistanceUpdate,
  });
  const lifecycle = useRunningLifecycle({
    ...gps, ...segments, statsRef, paceSnapshotsRef,
    stats: DEFAULT_RUNNING_STATS, elapsedTime: 120,
    resetStats: jest.fn(), setStats: jest.fn(),
  });
  activeElapsedRef.current = lifecycle.getActiveElapsedMs;
  autoPause.current = lifecycle.applyAutoPause;
  return { ...lifecycle, useBackgroundMode: gps.useBackgroundMode };
}

const backgroundLocation = {
  latitude: 37.5, longitude: 127, timestamp: 1735689700000,
  altitude: 20, speed: 3, accuracy: 5,
};
const firstFix = { ...backgroundLocation, latitude: 37.4991, timestamp: 1735689600000 };
const backgroundState = (totalDistance: number) => ({
  totalDistance, locations: [firstFix, backgroundLocation], latestPaceSignal: null,
  filterState: createInitialGpsFilterState(), paceState: createInitialPaceAccumulatorState(),
});
const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
};

describe('tracking completion snapshot', () => {
  let appStateChange: (state: AppStateStatus) => void;
  let now: jest.SpyInstance;

  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    locationService.allLocations.length = 0;
    useAppStore.getState().resetAppState();
    useUserStore.setState({ currentUser: createUser({ id: 1, nickname: 'Runner' }) });
    Object.defineProperty(AppState, 'currentState', { configurable: true, value: 'background' });
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, handler) => {
      appStateChange = handler;
      return { remove: jest.fn() };
    });
    now = jest.spyOn(Date, 'now').mockReturnValue(firstFix.timestamp);
    jest.mocked(locationService.startTracking).mockReset()
      .mockImplementationOnce(async () => {
        locationService.allLocations.push({ ...firstFix, timestamp: new Date(firstFix.timestamp) });
        // Registration returns after the first measurement has already arrived.
        now.mockReturnValue(firstFix.timestamp + 2000);
      })
      .mockImplementation(async () => { locationService.allLocations.length = 0; });
    jest.mocked(locationService.getPaceState).mockReturnValue(createInitialPaceAccumulatorState());
    jest.mocked(backgroundTaskService.takeBackgroundTrackingState).mockResolvedValue(backgroundState(100));
    mockEndRunning.mockRejectedValue(new Error('offline'));
  });

  afterEach(() => jest.restoreAllMocks());

  async function startAndEnterBackground() {
    Object.defineProperty(AppState, 'currentState', { configurable: true, value: 'active' });
    const { result } = renderHook(useTrackingRun);
    await act(async () => { await result.current.startRunning(); });
    await act(async () => { appStateChange('background'); });
    await waitFor(() => expect(result.current.useBackgroundMode).toBe(true));
    expect(backgroundTaskService.persistBackgroundTrackingState).toHaveBeenCalledWith(
      404, expect.objectContaining({ locations: [firstFix] }), { shouldProcessLocations: true },
    );
    return result;
  }

  it('sends delayed points in measurement order, including the initial fix and paused tail', async () => {
    Object.defineProperty(AppState, 'currentState', { configurable: true, value: 'active' });
    mockEndRunning.mockResolvedValueOnce({ id: 404, acceptanceStatus: 'ACCEPTED' });
    const { result } = renderHook(useTrackingRun);
    await act(async () => { await result.current.startRunning(); });
    const started = firstFix.timestamp;
    expect(locationService.startTracking).toHaveBeenCalledTimes(1);
    now.mockReturnValue(started + 15000);
    act(() => {
      for (const [second, totalDistance] of [[9, 11], [13, 15]] as const) {
        const point = { ...backgroundLocation, timestamp: new Date(started + second * 1000) };
        jest.mocked(locationService.subscribeToLocation).mock.calls[0]![0](point);
        jest.mocked(locationService.subscribeToTrackingData).mock.calls[0]![0]({
          currentLocation: point, totalDistance, currentSpeed: 3, averageSpeed: 3, accuracy: 5, isTracking: true,
        });
      }
    });
    now.mockReturnValue(started + 16000);
    await act(async () => { result.current.pauseRunning(); });
    now.mockReturnValue(started + 26000);
    await act(async () => { result.current.resumeRunning(); });
    now.mockReturnValue(started + 30000);
    await act(async () => { await result.current.endRunning(); });
    expect(result.current.currentRecord).toMatchObject({ distance: 15, durationSec: 20 });
    await waitFor(() => expect(runningService.saveRunningRecordItems).toHaveBeenCalled());
    expect(jest.mocked(runningService.saveRunningRecordItems).mock.calls[0]![0].items).toMatchObject([
      { distance: 11, startTimeStamp: 1735689600, endTimeStamp: 1735689609, durationSec: 9,
        gpsPoints: [{ timestampMs: started }, { timestampMs: started + 9000 }] },
      { distance: 4, startTimeStamp: 1735689609, endTimeStamp: 1735689630, durationSec: 11,
        gpsPoints: [{ timestampMs: started + 13000 }] },
    ]);
  });

  it('recovers the original route when the lock screen stops a freshly mounted tracker', async () => {
    jest.mocked(backgroundTaskService.takeBackgroundTrackingState).mockResolvedValueOnce({
      ...backgroundState(100), locations: [backgroundLocation],
    });
    jest.spyOn(pedometerService, 'getCurrentSteps').mockReturnValue(180);
    jest.spyOn(pedometerService, 'getFinalCadence').mockReturnValue(95);
    const { result } = renderHook(useTrackingRun);
    const currentRecord = createRunningRecord(404);
    now.mockReturnValue(1735689720000);
    await act(async () => {
      await result.current.endRunning({ currentRecord, session: getSessionSnapshot(), distance: 5, elapsedTime: 120 });
    });
    const [saved] = await offlineStorageService.getPendingUploads();
    expect(saved?.data).toMatchObject({ id: 404, distance: 100, durationSec: 120, steps: null, cadence: null });
    expect(saved?.segments).toMatchObject([{
      distance: 100, orderIndex: 0, startTimestamp: 1735689600, endTimestamp: 1735689720, durationSec: 120,
      locations: [{ latitude: 37.5, timestamp: '2025-01-01T00:01:40.000Z' }],
    }]);
    expect(backgroundTaskService.clearBackgroundData).not.toHaveBeenCalled();
  });

  it('does not stop another record or show a paused runner if restoration fails', async () => {
    jest.mocked(backgroundTaskService.takeBackgroundTrackingState).mockRejectedValueOnce(new Error('wrong record'));
    const { result, unmount } = renderHook(useTrackingRun);
    const currentRecord = createRunningRecord(404);
    await act(async () => {
      await expect(result.current.endRunning({
        currentRecord, session: getSessionSnapshot(), distance: 5, elapsedTime: 120,
      })).rejects.toThrow('wrong record');
    });
    expect(result.current.runningState).toBe(RunningState.Stopped);
    unmount();
    expect(await offlineStorageService.getPendingUploads()).toEqual([]);
    expect(backgroundTaskService.stopBackgroundTracking).not.toHaveBeenCalled();
    expect(backgroundTaskService.clearBackgroundData).not.toHaveBeenCalled();
  });

  it('pauses on failed background resume and keeps the route through successful resume', async () => {
    const result = await startAndEnterBackground();
    now.mockReturnValue(1735689700000);
    await act(async () => { result.current.pauseRunning(); });
    jest.mocked(backgroundTaskService.activateBackgroundSession).mockImplementationOnce(async () => {
      now.mockReturnValue(1735689715000);
      throw new Error('offline storage');
    });
    now.mockReturnValue(1735689710000);
    await act(async () => { result.current.resumeRunning(); });
    expect(result.current.runningState).toBe(RunningState.Paused);
    expect(backgroundTaskService.clearBackgroundData).not.toHaveBeenCalled();
    now.mockReturnValue(1735689730000);
    await act(async () => { result.current.resumeRunning(); });
    expect(result.current.runningState).toBe(RunningState.Running);
    now.mockReturnValue(1735689750000);
    await act(async () => { await result.current.endRunning(); });
    const [saved] = await offlineStorageService.getPendingUploads();
    expect(saved?.data).toMatchObject({ distance: 100, durationSec: 120 });
    expect(saved?.segments).toMatchObject([{
      locations: [{ timestamp: '2025-01-01T00:00:00.000Z' }, { latitude: 37.5 }],
    }]);
  });

  it('persists the drained GPS segment when stop supersedes an active handoff', async () => {
    const handoff = deferred<ReturnType<typeof backgroundState>>();
    jest.mocked(backgroundTaskService.takeBackgroundTrackingState).mockReturnValueOnce(handoff.promise);
    const result = await startAndEnterBackground();
    now.mockReturnValue(1735689720000);
    act(() => { appStateChange('active'); });
    await waitFor(() => expect(backgroundTaskService.takeBackgroundTrackingState).toHaveBeenCalled());

    let ending!: ReturnType<typeof result.current.endRunning>;
    await act(async () => { ending = result.current.endRunning(); });
    now.mockReturnValue(1735689780000);
    await act(async () => { handoff.resolve(backgroundState(100)); await ending; });

    const [saved] = await offlineStorageService.getPendingUploads();
    expect(saved?.data).toMatchObject({ distance: 100, durationSec: 120 });
    expect(saved?.segments).toMatchObject([{
      distance: 100, durationSec: 120, orderIndex: 0, endTimestamp: 1735689720,
      locations: [
        { timestamp: '2025-01-01T00:00:00.000Z' },
        { latitude: 37.5, longitude: 127, timestamp: '2025-01-01T00:01:40.000Z' },
      ],
    }]);
    expect(locationService.startTracking).toHaveBeenCalledTimes(1);
  });

  it('finalizes the below-threshold tail after a completed handoff and persists it once on retry', async () => {
    const result = await startAndEnterBackground();
    now.mockReturnValue(1735689700000);
    await act(async () => { appStateChange('active'); });
    await waitFor(() => expect(result.current.useBackgroundMode).toBe(false));
    await act(async () => { appStateChange('background'); });
    await waitFor(() => expect(result.current.useBackgroundMode).toBe(true));
    now.mockReturnValue(1735689720000);
    const tail = { ...backgroundLocation, latitude: 37.5001, timestamp: new Date(1735689720000) };
    jest.mocked(backgroundTaskService.takeBackgroundTrackingState).mockResolvedValue({
      ...backgroundState(105), locations: [firstFix, backgroundLocation, { ...tail, timestamp: 1735689720000 }],
    });
    act(() => { result.current.pauseRunning(); });
    const setItem = jest.mocked(AsyncStorage.setItem).getMockImplementation()!;
    jest.spyOn(AsyncStorage, 'setItem').mockImplementation(async (key, value) => {
      if (key === '@pending_running_uploads') throw new Error('disk-full');
      return setItem(key, value);
    });
    await act(async () => { await expect(result.current.endRunning()).rejects.toThrow('disk-full'); });
    jest.mocked(AsyncStorage.setItem).mockImplementation(setItem);
    now.mockReturnValue(1735689780000);
    await act(async () => { await result.current.endRunning(); });

    const [saved] = await offlineStorageService.getPendingUploads();
    expect(saved?.data).toMatchObject({ distance: 105, durationSec: 120, endTimestamp: 1735689720 });
    expect(saved?.segments).toMatchObject([
      { distance: 100, durationSec: 100, orderIndex: 0 },
      { distance: 5, durationSec: 20, orderIndex: 1, locations: [{ ...tail, timestamp: '2025-01-01T00:02:00.000Z' }] },
    ]);
  });

  it('retries a failed background drain without discarding its remaining GPS data', async () => {
    jest.mocked(backgroundTaskService.takeBackgroundTrackingState)
      .mockRejectedValueOnce(new Error('background-read-failed'));
    const result = await startAndEnterBackground();
    now.mockReturnValue(1735689720000);
    await act(async () => {
      await expect(result.current.endRunning()).rejects.toThrow('background-read-failed');
    });
    expect(await offlineStorageService.getPendingUploads()).toEqual([]);
    now.mockReturnValue(1735689780000);
    await act(async () => { await result.current.endRunning(); });

    const [saved] = await offlineStorageService.getPendingUploads();
    expect(saved?.data).toMatchObject({ distance: 100, durationSec: 120, endTimestamp: 1735689720 });
    expect(saved?.segments).toMatchObject([{ distance: 100, durationSec: 120, endTimestamp: 1735689720 }]);
  });

  it('does not persist a stale completion after the session is replaced during the drain', async () => {
    const drain = deferred<ReturnType<typeof backgroundState>>();
    jest.mocked(backgroundTaskService.takeBackgroundTrackingState).mockReturnValueOnce(drain.promise);
    const result = await startAndEnterBackground();
    let ending!: ReturnType<typeof result.current.endRunning>;
    await act(async () => { ending = result.current.endRunning(); });
    await waitFor(() => expect(backgroundTaskService.takeBackgroundTrackingState).toHaveBeenCalled());
    await act(async () => {
      useAuthStore.getState().invalidateSession();
      drain.resolve(backgroundState(100));
      await expect(ending).rejects.toThrow();
    });
    expect(await offlineStorageService.getPendingUploads()).toEqual([]);
    expect(mockEndRunning).not.toHaveBeenCalled();
    expect(useAppStore.getState().runningState).toBe(RunningState.Stopped);
  });
});
