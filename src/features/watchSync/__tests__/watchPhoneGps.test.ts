import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';
import { mergeWatchCompletion } from '../watchHandoff';
import {
  clearWatchPhoneGps,
  isWatchPhoneGpsPage,
  purgeWatchPhoneGps,
  readWatchPhoneGps,
  startWatchPhoneGps,
  stopActiveWatchPhoneGps,
  stopWatchPhoneGps,
  type GpsKey,
  type PhoneSample,
} from '../watchPhoneGps';

jest.mock('expo-task-manager', () => ({
  defineTask: jest.fn(),
  isTaskRegisteredAsync: jest.fn(),
}));
jest.mock('expo-location', () => ({
  ActivityType: { Fitness: 'fitness' },
  Accuracy: { BestForNavigation: 'navigation' },
  getForegroundPermissionsAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(),
  requestBackgroundPermissionsAsync: jest.fn(),
  startLocationUpdatesAsync: jest.fn(),
  stopLocationUpdatesAsync: jest.fn(),
}));
jest.mock('~/features/auth/stores/authStore', () => ({
  getSessionSnapshot: () => ({ userId: mockOwner, generation: 1 }),
  isSessionCurrent: (snapshot: { userId: number }) => snapshot.userId === mockOwner,
  useAuthStore: { getState: () => ({ isLoggedIn: !!mockOwner, tokensRevoked: false }) },
}));
jest.mock('~/services/authSessionHydration', () => ({
  waitForAuthSessionHydration: async () => true,
}));

let mockOwner: number | null = 7;
const [task, execute] = (TaskManager.defineTask as jest.Mock).mock.calls[0];
const start = 1_700_000_000_000;
const fix = (sec: number, metres: number, accuracy = 5) => ({
  timestamp: start + sec * 1000,
  coords: { latitude: 37 + metres / 111111, longitude: 127, accuracy, altitude: 13, speed: 4 },
});
const deliver = (...locations: ReturnType<typeof fix>[]) =>
  execute({ data: { locations }, error: null });
const begin = jest.mocked(Location.startLocationUpdatesAsync);
const registered = jest.mocked(TaskManager.isTaskRegisteredAsync);
const permission = jest.mocked(Location.getForegroundPermissionsAsync);
const originalOS = Platform.OS;

describe.each(['ios', 'android'] as const)('%s backup GPS', (os) => {
  const key: GpsKey = {
    source: os === 'ios' ? 'APPLE_WATCH' : 'WEAR_OS',
    ownerUserId: 7,
    sessionId: '912cae86-2d49-4713-9d8e-881783f2fc94',
  };
  const seen = jest.fn<void, [PhoneSample[]]>();

  beforeEach(async () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: os });
    mockOwner = 7;
    await AsyncStorage.clear();
    permission.mockResolvedValue({ status: 'granted' } as Location.LocationPermissionResponse);
    registered.mockResolvedValue(false);
    begin.mockImplementation(async () => {
      registered.mockResolvedValue(true);
    });
    jest.mocked(Location.stopLocationUpdatesAsync).mockImplementation(async () => {
      registered.mockResolvedValue(false);
    });
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await stopWatchPhoneGps(key);
    Object.defineProperty(Platform, 'OS', { configurable: true, value: originalOS });
  });

  it('excludes points collected after the pause tap while its reply was pending', async () => {
    await startWatchPhoneGps(key, start, seen);
    await deliver(fix(1, 4), fix(2, 8), fix(3, 12), fix(4, 16));
    await stopWatchPhoneGps(key, start + 2000);
    expect((await readWatchPhoneGps(key)).map((p) => p.timestampMs)).toEqual([
      start + 1000,
      start + 2000,
    ]);
  });

  it('keeps a sorted filtered batch across lock, noise, retransmission and reattachment', async () => {
    await AsyncStorage.setItem('@running_session', 'phone-only');
    expect(await startWatchPhoneGps(key, start, seen)).toBe(true);
    expect(task).not.toBe('background-location-task');
    expect(begin).toHaveBeenCalledWith(
      task,
      expect.objectContaining(
        os === 'ios'
          ? { pausesUpdatesAutomatically: false }
          : {
              foregroundService: expect.any(Object),
              mayShowUserSettingsDialog: false,
            },
      ),
    );
    await deliver(fix(1, 4), fix(-1, -4), fix(0, 0), fix(1, 4));
    await deliver(fix(2, 900), fix(3, 12), fix(0, 0));
    const points = await readWatchPhoneGps(key);
    expect(points.map((p) => p.timestampMs)).toEqual([start, start + 1000, start + 3000]);
    expect(points.reduce((d, p) => d + p.deltaMeters, 0)).toBeCloseTo(12, 0);
    expect(seen.mock.calls.flat(2)).toEqual(points);
    const reattached = jest.fn();
    expect(await startWatchPhoneGps(key, start + 4000, reattached)).toBe(true);
    expect(reattached).toHaveBeenCalledWith(points);
    expect(begin).toHaveBeenCalledTimes(1);
    await deliver(fix(4, 16));
    expect(reattached).toHaveBeenLastCalledWith([
      expect.objectContaining({ timestampMs: start + 4000, activeSinceMs: start }),
    ]);
    expect(await AsyncStorage.getItem('@running_session')).toBe('phone-only');
  });

  it('excludes pause time and ignores stale queued samples after stop and resume', async () => {
    await startWatchPhoneGps(key, start, seen);
    const inFlight = deliver(fix(0, 0), fix(1, 4));
    await stopWatchPhoneGps(key);
    await inFlight;
    await deliver(fix(2, 8));
    await startWatchPhoneGps(key, start + 11000, seen);
    await deliver(fix(8, 32), fix(11, 44), fix(12, 48));
    const points = await readWatchPhoneGps(key);
    expect(points.map((p) => p.timestampMs)).toEqual([
      start,
      start + 1000,
      start + 11000,
      start + 12000,
    ]);
    expect(points.map((p) => p.activeSinceMs)).toEqual([
      start,
      start,
      start + 11000,
      start + 11000,
    ]);
    expect(points[2]?.deltaMeters).toBe(0);
    expect(points.reduce((d, p) => d + p.deltaMeters, 0)).toBeCloseTo(8, 0);
  });

  it('preserves the whole sparse leg but restores only the second after the watch died', async () => {
    await startWatchPhoneGps(key, start, seen);
    await deliver(fix(0, 0), fix(2, 6), fix(4, 12), fix(5, 15), fix(11, 33));
    await stopWatchPhoneGps(key);
    const last = (await readWatchPhoneGps(key)).at(-1);
    expect(last?.deltaMeters).toBeCloseTo(18, 1);
    expect(last?.deltaStartMs).toBe(start + 5000);
    const merged = await mergeWatchCompletion({
      ...key,
      schemaVersion: 1,
      distance: 30,
      durationSec: 10,
      startTimestamp: start / 1000,
      endTimestamp: start / 1000 + 10,
      interruptedAtMs: start + 10_000,
      interruptedFinishMs: start + 11_000,
      cadence: 0,
      calorie: 0,
      heartRate: 0,
      gpsPoints: [],
    });
    expect(merged).toMatchObject({ distance: 33, durationSec: 11 });
    expect(merged.gpsPoints[0]).not.toHaveProperty('deltaStartMs');
  });

  it('reports the actual distance anchor for a weak GPS recovery after signal loss', async () => {
    await startWatchPhoneGps(key, start, seen);
    await deliver(fix(0, 0), ...[16, 17, 18, 19, 20].map((s) => fix(s, 4 * s, 35)));
    const last = (await readWatchPhoneGps(key)).at(-1);
    // iOS confirms four consecutive weak legs together. Android accepts these fixes directly.
    expect(last?.deltaStartMs).toBe(start + (os === 'ios' ? 16_000 : 19_000));
    expect(last?.deltaMeters).toBeCloseTo(os === 'ios' ? 16 : 4, 1);
  });

  it('never leaks into a second account, and late cleanup cannot stop its active run', async () => {
    await startWatchPhoneGps(key, start, seen);
    await deliver(fix(0, 0));
    mockOwner = 8;
    await deliver(fix(1, 4));
    expect(await readWatchPhoneGps(key)).toEqual([]);
    expect(await startWatchPhoneGps(key, start, seen)).toBe(false);
    const second = { ...key, ownerUserId: 8 };
    await startWatchPhoneGps(second, start + 2000, jest.fn());
    await deliver(fix(2, 50));
    await clearWatchPhoneGps(key);
    await deliver(fix(3, 54));
    expect(await readWatchPhoneGps(second)).toHaveLength(2);
    expect(seen).toHaveBeenCalledTimes(1);
    await purgeWatchPhoneGps(8);
    expect(await readWatchPhoneGps(second)).toEqual([]);
    expect(await AsyncStorage.getAllKeys()).toEqual([]);
  });

  it('retains a long run after stop, until its own acknowledgement', async () => {
    await startWatchPhoneGps(key, start, seen);
    const samples = Array.from({ length: 710 }, (_, i) => fix(i, i * 4));
    await deliver(...samples);
    await stopWatchPhoneGps(key);
    await clearWatchPhoneGps({ ...key, sessionId: 'other' });
    const saved = await readWatchPhoneGps(key);
    expect(saved).toHaveLength(710);
    expect(saved.at(-1)?.timestampMs).toBe(start + 709000);
    await clearWatchPhoneGps(key);
    expect(await readWatchPhoneGps(key)).toEqual([]);
  });

  it('stops once when logout and screen cleanup race and only retains route pages', async () => {
    await startWatchPhoneGps(key, start, seen);
    await deliver(fix(0, 0), fix(1, 4));
    const beforeLogout = await AsyncStorage.getAllKeys();
    const retained = beforeLogout.filter(isWatchPhoneGpsPage);
    expect(retained).toHaveLength(1);
    expect(isWatchPhoneGpsPage('@running_session')).toBe(false);
    mockOwner = null;
    await Promise.all([stopActiveWatchPhoneGps(), stopWatchPhoneGps(key)]);
    expect(Location.stopLocationUpdatesAsync).toHaveBeenCalledTimes(1);
    expect(await AsyncStorage.getAllKeys()).toEqual(retained);
    mockOwner = 7;
    await deliver(fix(3, 12));
    expect(await readWatchPhoneGps(key)).toHaveLength(2);
  });

  it('recovers the persisted anchor in a fresh headless task without a mounted screen', async () => {
    await startWatchPhoneGps(key, start, seen);
    await deliver(fix(0, 0), fix(1, 4));
    jest.isolateModules(() => {
      jest.requireActual('../watchPhoneGps');
    });
    const [, coldExecute] = (TaskManager.defineTask as jest.Mock).mock.calls[0];
    await coldExecute({ data: { locations: [fix(1, 4), fix(2, 8)] } });
    const points = await readWatchPhoneGps(key);
    expect(points).toHaveLength(3);
    expect(points[2]?.activeSinceMs).toBe(start);
    expect(points[2]?.deltaMeters).toBeCloseTo(4, 1);
    expect(seen).toHaveBeenCalledTimes(1);
  });

  it('stops a native registration left behind by process death during logout', async () => {
    registered.mockResolvedValue(true);
    await stopActiveWatchPhoneGps();
    expect(Location.stopLocationUpdatesAsync).toHaveBeenCalledWith(task);
  });

  it('retries an orphaned registration after a failed native stop before a different workout', async () => {
    await startWatchPhoneGps(key, start, seen);
    await deliver(fix(0, 0));
    jest.mocked(Location.stopLocationUpdatesAsync).mockRejectedValueOnce(new Error('native busy'));
    await expect(stopWatchPhoneGps(key)).rejects.toThrow('native busy');
    await deliver(fix(1, 4));
    const next = { ...key, sessionId: 'new' };
    await startWatchPhoneGps(next, start + 2000, jest.fn());
    expect(Location.stopLocationUpdatesAsync).toHaveBeenCalledTimes(2);
    expect(begin).toHaveBeenCalledTimes(2);
    await deliver(fix(1, 4), fix(2, 40));
    expect(await readWatchPhoneGps(key)).toHaveLength(1);
    expect(await readWatchPhoneGps(next)).toEqual([
      expect.objectContaining({ timestampMs: start + 2000, deltaMeters: 0 }),
    ]);
    await stopWatchPhoneGps(next);
  });

  it('begins a new leg after the OS dropped registration even with an old checkpoint', async () => {
    await startWatchPhoneGps(key, start, seen);
    await deliver(fix(0, 0), fix(1, 4));
    registered.mockResolvedValue(false);
    jest.spyOn(Date, 'now').mockReturnValue(start + 9000);
    await startWatchPhoneGps(key, start, seen);
    await deliver(fix(8, 32), fix(9, 36));
    expect(await readWatchPhoneGps(key)).toHaveLength(3);
    expect((await readWatchPhoneGps(key)).at(-1)).toMatchObject({
      activeSinceMs: start + 9000,
      deltaMeters: 0,
    });
  });

  it('rejects a batch when the user logs out before the route write', async () => {
    await startWatchPhoneGps(key, start, seen);
    const get = jest.mocked(AsyncStorage.getItem);
    const fetch = get.getMockImplementation()!;
    get.mockImplementationOnce(fetch).mockImplementationOnce(async (name) => {
      mockOwner = null;
      return fetch(name);
    });
    await deliver(fix(1, 4));
    expect(seen).not.toHaveBeenCalled();
    mockOwner = 7;
    expect(await readWatchPhoneGps(key)).toEqual([]);
  });

  it('never publishes an uncommitted sample after a failed write and permits a retried batch', async () => {
    await startWatchPhoneGps(key, start, seen);
    jest.mocked(AsyncStorage.multiSet).mockRejectedValueOnce(new Error('storage full'));
    await deliver(fix(0, 0));
    expect(seen).not.toHaveBeenCalled();
    expect(await readWatchPhoneGps(key)).toEqual([]);
    await deliver(fix(0, 0), fix(1, 4));
    expect(await readWatchPhoneGps(key)).toHaveLength(2);
  });

  it('does not request additional permissions or invoke location services after denial', async () => {
    permission.mockResolvedValue({ status: 'denied' } as Location.LocationPermissionResponse);
    expect(await startWatchPhoneGps(key, start, seen)).toBe(false);
    expect(begin).not.toHaveBeenCalled();
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
    expect(Location.requestBackgroundPermissionsAsync).not.toHaveBeenCalled();
  });

  it('recovers after native start failure and transient task errors without reviving rejected samples', async () => {
    begin.mockRejectedValueOnce(new Error('foreground service unavailable'));
    expect(await startWatchPhoneGps(key, start, seen)).toBe(false);
    await deliver(fix(0, 0));
    expect(seen).not.toHaveBeenCalled();
    expect(await startWatchPhoneGps(key, start + 1000, seen)).toBe(true);
    await execute({ error: { code: 0 }, data: { locations: [fix(1, 4)] } });
    await deliver(fix(2, 8));
    expect(await readWatchPhoneGps(key)).toEqual([
      expect.objectContaining({ timestampMs: start + 2000, deltaMeters: 0 }),
    ]);
  });
});
