import * as Location from 'expo-location';
import { AppState, Platform } from 'react-native';
import { locationService } from '../services/LocationService';

jest.mock('expo-location', () => ({
  Accuracy: { BestForNavigation: 6 },
  getForegroundPermissionsAsync: jest.fn(),
  hasServicesEnabledAsync: jest.fn(),
  watchPositionAsync: jest.fn(),
}));

const watch = jest.mocked(Location.watchPositionAsync);
const permissions = jest.mocked(Location.getForegroundPermissionsAsync);
const services = jest.mocked(Location.hasServicesEnabledAsync);
const platform = Platform.OS;
const appState = AppState.currentState;

function point(meters: number, accuracy = 5, speed = 2): Location.LocationObject {
  return {
    timestamp: Date.now(),
    coords: {
      latitude: 37 + meters / 111195,
      longitude: 127,
      altitude: null,
      altitudeAccuracy: null,
      accuracy,
      heading: null,
      speed,
    },
  };
}

function nativePoint(meters: number, { accuracy = 35, speed = 2, speedAccuracy = 0.2 } = {}) {
  const position = point(meters, accuracy, speed);
  return {
    ...position,
    coords: { ...position.coords, hasSpeed: true, speedAccuracy },
  };
}

describe.each(['ios', 'android'] as const)('%s foreground location recovery', (os) => {
  beforeEach(() => {
    jest.useFakeTimers();
    Object.defineProperty(Platform, 'OS', { configurable: true, value: os });
    AppState.currentState = 'active';
    permissions.mockReset().mockResolvedValue({ granted: true } as Location.PermissionResponse);
    services.mockReset().mockResolvedValue(true);
    watch.mockReset().mockImplementation(async () => ({ remove: jest.fn() }));
  });

  afterEach(() => {
    locationService.stopTracking();
    AppState.currentState = appState;
    Object.defineProperty(Platform, 'OS', { configurable: true, value: platform });
    jest.useRealTimers();
  });

  it('hands a silent warm location stream to the countdown without recording earlier fixes', async () => {
    const release = locationService.warmUp();
    await jest.advanceTimersByTimeAsync(100);
    const [options, receive] = watch.mock.calls[0]!;
    if (os === 'android') expect(options.mayShowUserSettingsDialog).toBe(false);
    receive(point(10));
    await locationService.startTracking({ startPaused: true });
    release();
    await jest.advanceTimersByTimeAsync(11_000);
    const before = point(50);
    await jest.advanceTimersByTimeAsync(1);
    locationService.resumeTracking();
    receive(before);
    receive(point(90));
    expect(watch).toHaveBeenCalledTimes(1);
    expect(locationService.allLocations).toHaveLength(1);
    expect(locationService.totalDistanceMeters).toBe(0);
  });

  it('releases an unused warmup after ten seconds and ignores late callbacks', async () => {
    const remove = jest.fn();
    watch.mockResolvedValueOnce({ remove });
    locationService.warmUp();
    await jest.advanceTimersByTimeAsync(10001);
    expect(remove).toHaveBeenCalledTimes(1);
    expect(locationService.isCurrentlyPaused).toBe(false);
    watch.mock.calls[0]![1](point(0));
    expect(locationService.allLocations).toHaveLength(0);
  });

  it('waits for an accurate first fix even with consistent native speed', async () => {
    await locationService.startTracking();
    const [, receive] = watch.mock.calls[0]!;
    for (let second = 0; second < 6; second++) {
      receive(nativePoint(second * 2));
      await jest.advanceTimersByTimeAsync(1000);
    }
    expect(locationService.allLocations).toHaveLength(0);
    receive(point(12));
    expect(locationService.allLocations).toHaveLength(1);
    expect(locationService.totalDistanceMeters).toBe(0);
  });

  // Core Location can report speed=2 and speedAccuracy=-1 on a simulated 2 m/s route.
  it.each([0.2, -1])(
    'reports 120 m in a minute after accuracy drops to 35 m with speedAccuracy=%s',
    async (speedAccuracy) => {
      const listener = jest.fn();
      await locationService.startTracking();
      const unsubscribe = locationService.subscribeToTrackingData(listener);
      const [, receive] = watch.mock.calls[0]!;
      receive(nativePoint(0, { accuracy: 5, speedAccuracy }));
      for (let second = 1; second <= 60; second++) {
        await jest.advanceTimersByTimeAsync(1000);
        receive(nativePoint(second * 2, { speedAccuracy }));
      }
      unsubscribe();
      const distance = locationService.totalDistanceMeters;
      expect(Math.abs(distance - 120)).toBeLessThanOrEqual(4);
      expect(listener).toHaveBeenLastCalledWith(
        expect.objectContaining({ totalDistance: distance }),
      );
      expect(watch).toHaveBeenCalledTimes(1);
    },
  );

  it('does not count a single coarse jump or stationary drift', async () => {
    await locationService.startTracking();
    const [, receive] = watch.mock.calls[0]!;
    receive(point(0));
    await jest.advanceTimersByTimeAsync(1000);
    receive(nativePoint(80));
    for (const meters of [0, 5, -4, 1, -6, 0]) {
      await jest.advanceTimersByTimeAsync(1000);
      receive(nativePoint(meters, { speed: 0 }));
    }
    expect(locationService.totalDistanceMeters).toBe(0);
  });

  it('keeps the distance offset without bridging a 16 s gap on return to foreground', async () => {
    await locationService.startTracking();
    const [, firstWatch] = watch.mock.calls[0]!;
    firstWatch(point(0));
    await jest.advanceTimersByTimeAsync(2000);
    firstWatch(point(4));
    const seed = {
      filterState: locationService.getGpsFilterState(),
      paceState: locationService.getPaceState(),
      distanceOffsetMeters: locationService.totalDistanceMeters,
    };
    AppState.currentState = 'background';
    locationService.stopTracking();
    await jest.advanceTimersByTimeAsync(16000);
    AppState.currentState = 'active';
    await locationService.startTracking(seed);
    const [, receive] = watch.mock.calls[1]!;
    firstWatch(point(8));
    receive(point(36));
    expect(locationService.totalDistanceMeters).toBe(0);
    for (let second = 1; second <= 6; second++) {
      await jest.advanceTimersByTimeAsync(1000);
      receive(nativePoint(36 + second * 2));
    }
    const distance = locationService.totalDistanceMeters;
    expect(Math.abs(distance - 12)).toBeLessThanOrEqual(4);
    const pace = locationService.getPaceState();
    expect(pace.distanceSnapshots.at(-1)?.distance).toBeCloseTo(4 + distance, 2);
  });

  it('ignores paused fixes and waits for a new accurate fix on resume', async () => {
    await locationService.startTracking();
    const [, receive] = watch.mock.calls[0]!;
    receive(point(0));
    await jest.advanceTimersByTimeAsync(2000);
    receive(point(4));
    locationService.pauseTracking();
    await jest.advanceTimersByTimeAsync(2000);
    const cached = point(40);
    receive(cached);
    await jest.advanceTimersByTimeAsync(2000);
    locationService.resumeTracking();
    receive(cached);
    receive(nativePoint(44));
    await jest.advanceTimersByTimeAsync(1000);
    receive(point(46));
    expect(locationService.totalDistanceMeters).toBeCloseTo(4, 2);
    await jest.advanceTimersByTimeAsync(2000);
    receive(point(50));
    expect(locationService.totalDistanceMeters).toBeCloseTo(8, 2);
  });

  it('replaces a silent watcher and continues from the last measured distance', async () => {
    const remove = jest.fn();
    watch.mockResolvedValueOnce({ remove });
    await locationService.startTracking();
    const [, receive] = watch.mock.calls[0]!;
    receive(point(0));
    await jest.advanceTimersByTimeAsync(2000);
    receive(point(4));
    await jest.advanceTimersByTimeAsync(9999);
    expect(remove).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(1);
    expect(remove).toHaveBeenCalledTimes(1);
    expect(watch).toHaveBeenCalledTimes(2);
    expect(watch.mock.calls[1]![0].mayShowUserSettingsDialog).toBe(
      os === 'android' ? false : undefined,
    );
    receive(point(8));
    watch.mock.calls[1]![1](point(24));
    expect(locationService.totalDistanceMeters).toBeCloseTo(24, 2);
    expect(locationService.allLocations).toHaveLength(3);
  });

  it('keeps a live stream through stationary and rejected samples', async () => {
    await locationService.startTracking();
    const [, receive] = watch.mock.calls[0]!;
    receive(point(0));
    await jest.advanceTimersByTimeAsync(6000);
    receive(point(0, 5, 0));
    await jest.advanceTimersByTimeAsync(6000);
    receive(point(1, 100));
    await jest.advanceTimersByTimeAsync(6000);
    expect(watch).toHaveBeenCalledTimes(1);
    expect(locationService.totalDistanceMeters).toBe(0);
  });

  it('keeps backing off when a new subscription replays only its cached fix', async () => {
    await locationService.startTracking();
    const cached = point(0);
    watch.mock.calls[0]![1](cached);
    await jest.advanceTimersByTimeAsync(10000);
    watch.mock.calls[1]![1](cached);
    await jest.advanceTimersByTimeAsync(10000);
    expect(watch).toHaveBeenCalledTimes(2);
    await jest.advanceTimersByTimeAsync(10000);
    expect(watch).toHaveBeenCalledTimes(3);
    expect(locationService.totalDistanceMeters).toBe(0);
  });

  it('backs off after repeated stream failures and resets after a position arrives', async () => {
    await locationService.startTracking();
    const [, , fail] = watch.mock.calls[0]!;
    watch.mockRejectedValueOnce(new Error('unavailable'));
    fail?.('stream stopped');
    fail?.('duplicate error');
    await jest.advanceTimersByTimeAsync(2999);
    expect(watch).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(6000);
    expect(watch).toHaveBeenCalledTimes(2);
    await jest.advanceTimersByTimeAsync(1);
    expect(watch).toHaveBeenCalledTimes(3);
    watch.mock.calls[2]![1](point(0));
    expect(locationService.allLocations).toHaveLength(1);
    watch.mock.calls[2]![2]?.('another failure');
    await jest.advanceTimersByTimeAsync(3000);
    expect(watch).toHaveBeenCalledTimes(4);
  });

  it('caps consecutive registration failures at one retry per minute', async () => {
    await locationService.startTracking();
    watch.mockRejectedValue(new Error('unavailable'));
    // Attempts at 10, 13, 19, 31, 55 and 103 seconds, then once per minute.
    await jest.advanceTimersByTimeAsync(162999);
    expect(watch).toHaveBeenCalledTimes(7);
    await jest.advanceTimersByTimeAsync(1);
    expect(watch).toHaveBeenCalledTimes(8);
  });

  it('allows more time for a cold fix until the stream delivers positions', async () => {
    await locationService.startTracking();
    // Replacements at 10, 30 and 70 seconds.
    await jest.advanceTimersByTimeAsync(129999);
    expect(watch).toHaveBeenCalledTimes(4);
    await jest.advanceTimersByTimeAsync(1);
    expect(watch).toHaveBeenCalledTimes(5);
    watch.mock.calls[4]![1](point(0));
    await jest.advanceTimersByTimeAsync(10000);
    expect(watch).toHaveBeenCalledTimes(6);
  });

  it('waits for permission and location services without replacing the original watch', async () => {
    const remove = jest.fn();
    watch.mockResolvedValueOnce({ remove });
    await locationService.startTracking();
    permissions.mockResolvedValueOnce({ granted: false } as Location.PermissionResponse);
    await jest.advanceTimersByTimeAsync(10000);
    services.mockResolvedValueOnce(false).mockRejectedValueOnce(new Error('unavailable'));
    await jest.advanceTimersByTimeAsync(20000);
    expect(remove).not.toHaveBeenCalled();
    expect(watch).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(10000);
    expect(watch).toHaveBeenCalledTimes(2);
  });

  it('ignores a recovery check that completes after pause and resume', async () => {
    let resolve!: (enabled: boolean) => void;
    services.mockReturnValueOnce(new Promise((done) => (resolve = done)));
    await locationService.startTracking();
    await jest.advanceTimersByTimeAsync(10000);
    locationService.pauseTracking();
    locationService.resumeTracking();
    resolve(true);
    await jest.advanceTimersByTimeAsync(9999);
    expect(watch).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(1);
    expect(watch).toHaveBeenCalledTimes(2);
  });

  it('waits for foreground tracking and cancels retries on stop', async () => {
    await locationService.startTracking();
    locationService.pauseTracking();
    await jest.advanceTimersByTimeAsync(20000);
    expect(watch).toHaveBeenCalledTimes(1);
    locationService.resumeTracking();
    AppState.currentState = 'background';
    await jest.advanceTimersByTimeAsync(20000);
    expect(watch).toHaveBeenCalledTimes(1);
    AppState.currentState = 'active';
    await jest.advanceTimersByTimeAsync(10000);
    expect(watch).toHaveBeenCalledTimes(2);
    locationService.stopTracking();
    await jest.advanceTimersByTimeAsync(20000);
    expect(watch).toHaveBeenCalledTimes(2);
  });

  it('disposes a late replacement without touching a new run', async () => {
    let resolve!: (subscription: Location.LocationSubscription) => void;
    const pending = new Promise<Location.LocationSubscription>((done) => (resolve = done));
    const remove = jest.fn();
    await locationService.startTracking();
    watch.mockReturnValueOnce(pending);
    await jest.advanceTimersByTimeAsync(30000);
    expect(watch).toHaveBeenCalledTimes(2);
    locationService.stopTracking();
    await locationService.startTracking();
    resolve({ remove });
    await pending;
    expect(remove).toHaveBeenCalledTimes(1);
    watch.mock.calls[1]![1](point(0));
    watch.mock.calls[1]![2]?.('stale error');
    await jest.advanceTimersByTimeAsync(4000);
    expect(watch).toHaveBeenCalledTimes(3);
    expect(locationService.allLocations).toHaveLength(0);
    watch.mock.calls[2]![1](point(10));
    expect(locationService.allLocations).toHaveLength(1);
  });

  it('ignores delayed registration after stop, including its tracking notification', async () => {
    let resolve!: (subscription: Location.LocationSubscription) => void;
    watch.mockReturnValueOnce(new Promise((done) => (resolve = done)));
    const starting = locationService.startTracking();
    await jest.advanceTimersByTimeAsync(0);
    locationService.stopTracking();
    const listener = jest.fn();
    const unsubscribe = locationService.subscribeToTrackingData(listener);
    resolve({ remove: jest.fn() });
    await starting;
    unsubscribe();
    expect(listener).not.toHaveBeenCalled();
  });

  it('propagates initial registration failure and leaves tracking stopped', async () => {
    watch.mockRejectedValueOnce(new Error('initial registration failed'));
    await expect(locationService.startTracking()).rejects.toThrow('initial registration failed');
    await jest.advanceTimersByTimeAsync(20000);
    expect(locationService.isCurrentlyTracking).toBe(false);
    expect(watch).toHaveBeenCalledTimes(1);
  });
});
