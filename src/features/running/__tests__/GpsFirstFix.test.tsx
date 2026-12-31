import { act, renderHook } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { useRef } from 'react';
import { AppState, Platform } from 'react-native';
import { useAuthStore } from '~/features/auth/stores/authStore';
import { SessionSupersededError } from '~/utils/storage/errors';
import { RunningState, useAppStore } from '~/stores/app/appStore';
import { useGpsTracking } from '../hooks/tracking/useGpsTracking';
import { useRunningCountdown } from '../hooks/tracking/useRunningCountdown';
import { useRunningLifecycle } from '../hooks/tracking/useRunningLifecycle';
import { useRunningSegments } from '../hooks/tracking/useRunningSegments';
import { DEFAULT_RUNNING_STATS, type PaceSnapshot } from '../models/RunningStats';
import { backgroundTaskService } from '../services/BackgroundTaskService';

const mockStart = jest.fn();
jest.mock('../queries/runningQueries', () => ({
  useStartRunning: () => ({ mutateAsync: mockStart }),
  useEndRunning: () => ({ mutateAsync: jest.fn() }),
  useUpdateRunningRecord: () => ({ mutateAsync: jest.fn() }),
}));
jest.mock('~/services/PermissionManager', () => ({
  permissionManager: { requestForRunning: async () => ({ canStartRunning: true }) },
}));
jest.mock('expo-location', () => ({
  Accuracy: { BestForNavigation: 6 },
  getForegroundPermissionsAsync: async () => ({ granted: true }),
  hasServicesEnabledAsync: async () => true,
  watchPositionAsync: jest.fn(),
}));
jest.mock('../services/sensors/PedometerService', () => ({
  pedometerService: { startTracking: jest.fn(), stopTracking: jest.fn() },
}));
jest.mock('../services/BackgroundTaskService', () => ({
  backgroundTaskService: {
    startBackgroundTracking: jest.fn(),
    stopBackgroundTracking: jest.fn(),
    clearBackgroundData: jest.fn(),
  },
}));

const watch = jest.mocked(Location.watchPositionAsync);
const platform = Platform.OS;
const appState = AppState.currentState;
const remove = jest.fn();
const point = (meters: number, timestamp = Date.now(), accuracy: number | null = 5) => ({
  timestamp,
  coords: {
    latitude: 37 + meters / 111195,
    longitude: 127,
    speed: 2,
    accuracy,
    altitude: 0,
    altitudeAccuracy: null,
    heading: null,
  },
});

function useRun() {
  const countdown = useRunningCountdown();
  const statsRef = useRef(DEFAULT_RUNNING_STATS);
  const paceSnapshotsRef = useRef<PaceSnapshot[]>([]);
  const segments = useRunningSegments({ statsRef, getStepCount: () => 0 });
  const gps = useGpsTracking({ onDistanceUpdate: segments.processDistanceUpdate });
  const lifecycle = useRunningLifecycle({
    ...gps,
    ...segments,
    statsRef,
    paceSnapshotsRef,
    stats: DEFAULT_RUNNING_STATS,
    elapsedTime: 0,
    resetStats: jest.fn(),
    setStats: jest.fn(),
  });
  return { ...lifecycle, ...countdown, distance: gps.distance, points: segments.segmentLocations };
}

describe.each(['android', 'ios'])('%s phone start', (os) => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    useAppStore.getState().resetAppState();
    Object.defineProperty(Platform, 'OS', { configurable: true, value: os });
    Object.defineProperty(AppState, 'currentState', { configurable: true, value: 'active' });
    watch.mockResolvedValue({ remove });
    mockStart.mockImplementation(async ({ startedAt }) => ({
      id: 5,
      startTimestamp: startedAt / 1000,
    }));
  });

  afterEach(() => {
    jest.restoreAllMocks();
    Object.defineProperty(Platform, 'OS', { configurable: true, value: platform });
    Object.defineProperty(AppState, 'currentState', { configurable: true, value: appState });
    jest.useRealTimers();
  });

  it('warms up GPS but excludes all movement before the 3-second countdown ends', async () => {
    const { result } = renderHook(useRun);
    let pending!: Promise<unknown>;
    const tapped = Date.now();
    await act(async () => {
      pending = result.current.startRunning(() => true, result.current.startCountdown);
    });
    const receive = watch.mock.calls[0]![1];
    expect(result.current.startedAt).toBe(tapped);
    await act(async () => {
      receive(point(-10));
      await jest.advanceTimersByTimeAsync(2999);
      receive(point(-4));
    });
    expect(result.current.startedAt).toBe(tapped);
    expect(mockStart).not.toHaveBeenCalled();
    expect(result.current.getActiveElapsedMs()).toBe(0);
    expect(result.current.points).toHaveLength(0);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(1);
      receive(point(-1, tapped + 2999));
      receive(point(0, Date.now(), 55));
    });
    expect(result.current.startedAt).toBeNull();
    expect(result.current.startTime).toBeNull();
    expect(mockStart).not.toHaveBeenCalled();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(1000);
      receive(point(0));
      await pending;
    });
    expect(result.current.startTime).toBe(tapped + 4000);
    expect(result.current.distance).toBe(0);
    expect(result.current.points.map((p) => p.timestamp.getTime())).toEqual([tapped + 4000]);
    expect(watch).toHaveBeenCalledTimes(1);
    expect(mockStart).toHaveBeenCalledTimes(1);
  });

  it('waits for the native location settings dialog before counting down', async () => {
    let register!: (subscription: Location.LocationSubscription) => void;
    watch.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          register = resolve;
        }),
    );
    const { result } = renderHook(useRun);
    let pending!: Promise<unknown>;
    await act(async () => {
      pending = result.current.startRunning(() => true, result.current.startCountdown);
      await jest.advanceTimersByTimeAsync(5000);
      watch.mock.calls[0]![1](point(-10));
    });
    expect(result.current.startedAt).toBeNull();
    await act(async () => {
      register({ remove });
    });
    expect(result.current.startedAt).toBe(Date.now());
    expect(mockStart).not.toHaveBeenCalled();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(3000);
      watch.mock.calls[0]![1](point(0));
      await pending;
    });
    expect(result.current.startTime).toBe(Date.now());
    expect(result.current.distance).toBe(0);
  });

  it('cancels on screen lock during the countdown before any location arrives', async () => {
    const events = jest.spyOn(AppState, 'addEventListener');
    const { result } = renderHook(useRun);
    let pending!: Promise<unknown>;
    await act(async () => {
      pending = result.current.startRunning(() => true, result.current.startCountdown);
      await jest.advanceTimersByTimeAsync(1000);
    });
    await act(async () => {
      for (const [event, handler] of events.mock.calls) {
        if (event === 'change') handler('background');
      }
      await expect(pending).rejects.toMatchObject({ reason: 'cancelled' });
      await jest.advanceTimersByTimeAsync(3000);
      watch.mock.calls[0]![1](point(0));
    });
    expect(result.current.startedAt).toBeNull();
    expect(result.current.isStarting).toBe(false);
    expect(mockStart).not.toHaveBeenCalled();
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('cancels a countdown without leaving a live GPS subscription or a delayed start', async () => {
    const { result } = renderHook(useRun);
    let pending!: Promise<unknown>;
    await act(async () => {
      pending = result.current.startRunning(() => true, result.current.startCountdown);
    });
    await act(async () => {
      result.current.cancelCountdown();
      await expect(pending).rejects.toMatchObject({ reason: 'cancelled' });
      await jest.advanceTimersByTimeAsync(3100);
      watch.mock.calls[0]![1](point(0));
    });
    expect(remove).toHaveBeenCalledTimes(1);
    expect(mockStart).not.toHaveBeenCalled();
    expect(result.current.startedAt).toBeNull();
    expect(result.current.isStarting).toBe(false);
  });

  it('starts at the first fresh route point and preserves movement during a slow POST', async () => {
    let respond!: () => void;
    mockStart.mockImplementationOnce(
      ({ startedAt }) =>
        new Promise((resolve) => {
          respond = () => resolve({ id: 5, startTimestamp: startedAt / 1000 });
        }),
    );
    const { result } = renderHook(useRun);
    let pending!: Promise<unknown>;
    const tapped = Date.now();
    await act(async () => {
      pending = result.current.startRunning();
    });
    expect(mockStart).not.toHaveBeenCalled();
    const receive = watch.mock.calls[0]![1];
    await act(async () => {
      await jest.advanceTimersByTimeAsync(4000);
      receive(point(-80, tapped - 1));
      receive(point(-60, Date.now(), 55));
      await jest.advanceTimersByTimeAsync(3000);
      receive(point(-50, Date.now(), null));
      receive(point(-40, tapped + 1000));
      await jest.advanceTimersByTimeAsync(1000);
    });
    expect(result.current.getActiveElapsedMs()).toBe(0);
    expect(result.current.startTime).toBeNull();
    expect(result.current.runningState).toBe(RunningState.Stopped);
    expect(result.current.isStarting).toBe(true);
    expect(mockStart).not.toHaveBeenCalled();
    const first = Date.now() - 120;
    await act(async () => {
      receive(point(0, first));
    });
    expect(mockStart).toHaveBeenCalledWith(expect.objectContaining({ startedAt: first }));
    await act(async () => {
      await jest.advanceTimersByTimeAsync(2000);
      receive(point(4));
      respond();
      await pending;
    });
    expect(result.current.runningState).toBe(RunningState.Running);
    expect(result.current.startTime).toBe(first);
    expect(result.current.getActiveElapsedMs()).toBe(2120);
    expect(result.current.distance).toBeCloseTo(4);
    expect(result.current.points.map((p) => p.timestamp.getTime())).toEqual([first, first + 2120]);
    expect(watch).toHaveBeenCalledTimes(1);
    expect(backgroundTaskService.startBackgroundTracking).toHaveBeenCalledTimes(1);
  });

  it('cancels a silent start on blur, ignores its late callback and allows another start', async () => {
    let focused = true;
    const { result } = renderHook(useRun);
    let pending!: Promise<unknown>;
    await act(async () => {
      pending = result.current.startRunning(() => focused);
      void pending.catch(() => undefined);
    });
    const old = watch.mock.calls[0]![1];
    focused = false;
    await act(async () => {
      await jest.advanceTimersByTimeAsync(1000);
      await expect(pending).rejects.toMatchObject({ reason: 'cancelled' });
    });
    expect(remove).toHaveBeenCalledTimes(1);
    expect(result.current.isStarting).toBe(false);
    await act(async () => {
      pending = result.current.startRunning();
    });
    await act(async () => {
      old(point(-100));
    });
    expect(mockStart).not.toHaveBeenCalled();
    await act(async () => {
      watch.mock.calls[1]![1](point(0));
      await pending;
    });
    expect(mockStart).toHaveBeenCalledTimes(1);
    expect(result.current.distance).toBe(0);
  });

  it('ignores a cached fix after recovery and starts on a new stationary fix', async () => {
    const { result } = renderHook(useRun);
    const tapped = Date.now();
    let start!: Promise<unknown>;
    await act(async () => {
      start = result.current.startRunning();
      await jest.advanceTimersByTimeAsync(23000);
      watch.mock.calls[1]![1](point(-50, tapped + 1000));
    });
    expect(mockStart).not.toHaveBeenCalled();
    expect(result.current.getActiveElapsedMs()).toBe(0);
    await act(async () => {
      const fresh = point(0);
      fresh.coords.speed = 0;
      watch.mock.calls[1]![1](fresh);
      await start;
    });
    expect(result.current.startTime).toBe(tapped + 23000);
    expect(result.current.distance).toBe(0);
    expect(result.current.points).toHaveLength(1);
  });

  it('cancels when the phone locks before the first fix', async () => {
    let lock!: () => void;
    jest.spyOn(AppState, 'addEventListener').mockImplementationOnce((_, handler) => {
      lock = () => handler('background');
      return { remove: jest.fn() };
    });
    const { result } = renderHook(useRun);
    let start!: Promise<unknown>;
    await act(async () => {
      start = result.current.startRunning();
      void start.catch(() => undefined);
    });
    await act(async () => {
      lock();
      watch.mock.calls[0]![1](point(0));
      await expect(start).rejects.toMatchObject({ reason: 'cancelled' });
    });
    expect(mockStart).not.toHaveBeenCalled();
    expect(result.current.startTime).toBeNull();
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('discards the first fix after an account change during acquisition', async () => {
    const { result } = renderHook(useRun);
    let start!: Promise<unknown>;
    await act(async () => {
      start = result.current.startRunning();
      void start.catch(() => undefined);
    });
    await act(async () => {
      useAuthStore.getState().invalidateSession();
      await expect(start).rejects.toBeInstanceOf(SessionSupersededError);
      watch.mock.calls[0]![1](point(0));
    });
    expect(remove).toHaveBeenCalledTimes(1);
    expect(mockStart).not.toHaveBeenCalled();
    expect(result.current.isStarting).toBe(false);
    expect(result.current.startTime).toBeNull();
  });

  it('rolls back the clock and the watcher when the start request fails', async () => {
    mockStart.mockRejectedValueOnce(new Error('offline'));
    const { result } = renderHook(useRun);
    let start!: Promise<unknown>;
    await act(async () => {
      start = result.current.startRunning();
    });
    await act(async () => {
      watch.mock.calls[0]![1](point(0));
      await expect(start).rejects.toThrow('offline');
    });
    expect(result.current.startTime).toBeNull();
    expect(result.current.getActiveElapsedMs(Date.now() + 2000)).toBe(0);
    expect(result.current.runningState).toBe(RunningState.Stopped);
    expect(remove).toHaveBeenCalledTimes(1);
    expect(backgroundTaskService.startBackgroundTracking).not.toHaveBeenCalled();
  });

  it('releases a pending registration at timeout without creating a record', async () => {
    let register!: (subscription: Location.LocationSubscription) => void;
    watch.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          register = resolve;
        }),
    );
    const { result } = renderHook(useRun);
    await act(async () => {
      const start = result.current.startRunning();
      void start.catch(() => undefined);
      await jest.advanceTimersByTimeAsync(60000);
      await expect(start).rejects.toMatchObject({ reason: 'cancelled' });
      register({ remove });
    });
    expect(remove).toHaveBeenCalledTimes(1);
    expect(result.current.isStarting).toBe(false);
    expect(mockStart).not.toHaveBeenCalled();
  });
});
