import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook } from '@testing-library/react-native';
import { Alert, DeviceEventEmitter, Platform } from 'react-native';
import { RunningState, useAppStore } from '~/stores/app/appStore';
import { watchSyncBridge } from '~/features/watchSync/watchSyncService';
import type { PhoneSample } from '~/features/watchSync/watchPhoneGps';
import { useWatchRun } from '../hooks/tracking/useWatchRun';
import { useRunningCountdown } from '../hooks/tracking/useRunningCountdown';

const mockSend = jest.fn();
const mockHasWatch = jest.fn();
const mockTraceStart = jest.fn();
const mockStartGps = jest.fn();
const mockStopGps = jest.fn();
const mockFinishOnPhone = jest.fn();
const mockWasFinishedOnPhone = jest.fn();
let mockPhoneSamples: PhoneSample[];
let mockActiveSinceMs: number;
let mockReceiveGps: ((samples: PhoneSample[]) => void) | undefined;
const originalPlatform = Platform.OS;
let mockAuthChange: (state: object, prev: object) => void;
let mockComplete: (record: unknown, serverId?: number) => void;
let mockSession: { userId: number; generation: number };
jest.mock('../api/runningApi', () => ({
  runningService: {
    getRunningRecord: jest.fn().mockResolvedValue({ id: 91, acceptanceStatus: 'PERSONAL_ONLY' }),
  },
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'bfd0a8cb-c20d-4118-bf92-c632dc85634d' }));
jest.mock('~/features/auth/stores/authStore', () => ({
  getSessionSnapshot: () => mockSession,
  isSessionCurrent: (snapshot: typeof mockSession) =>
    snapshot.userId === mockSession.userId && snapshot.generation === mockSession.generation,
  useAuthStore: {
    subscribe: (listener: typeof mockAuthChange) => {
      mockAuthChange = listener;
      return () => {};
    },
  },
}));
jest.mock('~/features/watchSync/watchSyncService', () => ({
  reservePhoneFinish: () => () => {},
  finishOnPhone: (...args: unknown[]) => mockFinishOnPhone(...args),
  wasFinishedOnPhone: (...args: unknown[]) => mockWasFinishedOnPhone(...args),
  watchSyncBridge: {
    addListener: jest.fn(),
    removeListeners: jest.fn(),
    hasWatch: () => mockHasWatch(),
    traceRunStart: (...args: unknown[]) => mockTraceStart(...args),
    sendRunCommand: (...args: unknown[]) => mockSend(...args),
  },
  onWatchCompletion: (listener: typeof mockComplete) => {
    mockComplete = listener;
    return () => {};
  },
}));

jest.mock('~/features/watchSync/watchPhoneGps', () => ({
  startWatchPhoneGps: (...args: unknown[]) => mockStartGps(...args),
  stopWatchPhoneGps: (...args: unknown[]) => mockStopGps(...args),
  readWatchPhoneGps: async () => mockPhoneSamples,
  clearWatchPhoneGps: jest.fn().mockResolvedValue(undefined),
  purgeWatchPhoneGps: jest.fn().mockResolvedValue(undefined),
}));

const phone = () => ({
  currentRecord: null,
  isStarting: false,
  runningState: RunningState.Stopped,
  startRunning: jest.fn().mockResolvedValue({ id: 47 }),
  pauseRunning: jest.fn(),
  resumeRunning: jest.fn(),
  endRunning: jest.fn().mockResolvedValue(null),
  resetRunning: jest.fn(),
});

const phoneStartAfterCountdown = async (_: unknown, count?: () => Promise<void>) => {
  await count?.();
  return { id: 47 };
};

const data = {
  sessionId: 'bfd0a8cb-c20d-4118-bf92-c632dc85634d',
  ownerUserId: '7',
  startTimestamp: 1700000000,
  state: 'running',
  source: 'APPLE_WATCH',
  elapsedSec: 300,
  distanceMeters: 1000,
  speed: 4,
  heartRate: 148,
  cadence: 172,
  calories: 55,
};
const target = { sessionId: data.sessionId, ownerUserId: data.ownerUserId };
const ready = { ...target, state: 'ready' };
const pairedWatches = [
  { os: 'ios', source: 'APPLE_WATCH' },
  { os: 'android', source: 'WEAR_OS' },
];
function send(fields: object) {
  DeviceEventEmitter.emit('watchRunLive', { updatedAtMs: Date.now(), ...fields });
}

function switchAccount() {
  mockSession = { userId: 8, generation: 2 };
  mockAuthChange({ sessionGeneration: 2 }, { sessionGeneration: 1 });
}

async function runWithPhoneGps(seconds: number) {
  await act(async () => {
    for (let i = 0; i < seconds; i++) {
      await jest.advanceTimersByTimeAsync(1000);
      const sample = {
        latitude: 37 + mockPhoneSamples.length * 0.000027,
        longitude: 127,
        timestampMs: Date.now(),
        activeSinceMs: mockActiveSinceMs,
        accuracy: 4,
        speed: 3,
        altitude: 20,
        deltaMeters: 3,
      };
      mockPhoneSamples.push(sample);
      mockReceiveGps?.([sample]);
    }
  });
}

describe('connected watch runs', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.useFakeTimers();
    mockSession = { userId: 7, generation: 1 };
    jest.setSystemTime((data.startTimestamp + data.elapsedSec) * 1000);
    mockPhoneSamples = [];
    mockActiveSinceMs = Date.now();
    mockReceiveGps = undefined;
    mockStartGps.mockReset().mockImplementation(async (_, sinceMs, receive) => {
      mockActiveSinceMs = sinceMs;
      mockReceiveGps = receive;
      if (mockPhoneSamples.length) receive([...mockPhoneSamples]);
      return true;
    });
    mockStopGps.mockReset().mockResolvedValue(undefined);
    mockFinishOnPhone.mockReset().mockImplementation(async (record) => {
      mockComplete(record);
    });
    mockWasFinishedOnPhone.mockReset().mockResolvedValue(false);
    mockSend.mockReset().mockResolvedValue(true);
    mockHasWatch.mockReset().mockResolvedValue(true);
    mockTraceStart.mockClear();
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    useAppStore.getState().setRunningState(RunningState.Stopped);
  });
  afterEach(() => {
    jest.restoreAllMocks();
    Object.defineProperty(Platform, 'OS', { configurable: true, value: originalPlatform });
    jest.useRealTimers();
  });

  it.each(pairedWatches)(
    '$os prepares $source while counting down and starts exactly once at 3s',
    async ({ os, source }) => {
      Object.defineProperty(Platform, 'OS', { configurable: true, value: os });
      const local = phone();
      const { result } = renderHook(() => ({ ...useWatchRun(local), ...useRunningCountdown() }));
      const countdown = jest.fn(result.current.startCountdown);
      await act(async () => {
        const starting = result.current.start(() => true, countdown);
        await jest.advanceTimersByTimeAsync(2250);
        expect(mockSend).toHaveBeenCalledWith(
          expect.objectContaining({ ...target, action: 'prepare', launch: true }),
        );
        await expect(result.current.start(() => true, countdown)).rejects.toMatchObject({
          reason: 'cancelled',
        });
        send(ready);
        send(ready);
        await jest.advanceTimersByTimeAsync(749);
        expect(mockSend.mock.calls.every(([msg]) => msg.action === 'prepare')).toBe(true);
        await jest.advanceTimersByTimeAsync(1);
        const starts = mockSend.mock.calls.filter(([msg]) => msg.action === 'start');
        send({ ...data, source });
        await expect(starting).resolves.toMatchObject({ source, watchSessionId: data.sessionId });
        expect(starts).toEqual([[expect.objectContaining({ ...target, action: 'start' })]]);
      });
      expect(countdown).toHaveBeenCalledTimes(1);
      expect(local.startRunning).not.toHaveBeenCalled();
    },
  );

  it.each(pairedWatches)(
    '$os retries preparation when the first send never settles after pairing',
    async ({ os, source }) => {
      Object.defineProperty(Platform, 'OS', { configurable: true, value: os });
      mockSend.mockReturnValueOnce(new Promise(() => {}));
      const local = phone();
      const { result } = renderHook(() => ({ ...useWatchRun(local), ...useRunningCountdown() }));
      await act(async () => {
        const tapped = Date.now();
        const starting = result.current.start(() => true, result.current.startCountdown);
        if (os === 'ios') expect(mockTraceStart).toHaveBeenCalledWith(data.sessionId, tapped);
        await jest.advanceTimersByTimeAsync(900);
        send(ready);
        await jest.advanceTimersByTimeAsync(2100);
        send({ ...data, source });
        await expect(starting).resolves.toMatchObject({ source });
        expect(mockTraceStart).toHaveBeenCalledTimes(os === 'ios' ? 1 : 0);
        expect(mockSend.mock.calls.map(([msg]) => msg)).toEqual([
          expect.objectContaining({ ...target, action: 'prepare', updatedAtMs: tapped }),
          expect.objectContaining({ ...target, action: 'prepare', updatedAtMs: tapped + 900 }),
          expect.objectContaining({ ...target, action: 'start', updatedAtMs: tapped + 3000 }),
        ]);
      });
      expect(mockHasWatch).toHaveBeenCalledTimes(1);
      expect(local.startRunning).not.toHaveBeenCalled();
    },
  );

  it.each(['APPLE_WATCH', 'WEAR_OS'])(
    'starts %s immediately when its ready response arrives just before the 5s deadline',
    async (source) => {
      const local = phone();
      const { result } = renderHook(() => ({ ...useWatchRun(local), ...useRunningCountdown() }));
      await act(async () => {
        const starting = result.current.start(() => true, result.current.startCountdown);
        await jest.advanceTimersByTimeAsync(4999);
        expect(mockSend.mock.calls.every(([msg]) => msg.action === 'prepare')).toBe(true);
        send(ready);
        await jest.advanceTimersByTimeAsync(50);
        send({ ...data, source });
        await expect(starting).resolves.toMatchObject({ source });
        expect(mockSend).toHaveBeenLastCalledWith(
          expect.objectContaining({ ...target, action: 'start' }),
        );
      });
      expect(Alert.alert).not.toHaveBeenCalled();
      expect(local.startRunning).not.toHaveBeenCalled();
    },
  );

  it('keeps starting on Apple Watch if the diagnostic bridge fails', async () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'ios' });
    mockTraceStart.mockImplementationOnce(() => {
      throw new Error('Logger unavailable');
    });
    const local = phone();
    const { result } = renderHook(() => useWatchRun(local));
    await act(async () => {
      const starting = result.current.start();
      await jest.advanceTimersByTimeAsync(0);
      send(ready);
      send(data);
      await expect(starting).resolves.toMatchObject({ source: 'APPLE_WATCH' });
    });
    expect(local.startRunning).not.toHaveBeenCalled();
  });

  it('uses a recent pairing to begin preparing immediately but never caches absence', async () => {
    const local = phone();
    const { result } = renderHook(() => useWatchRun(local));
    await act(async () => {
      mockHasWatch.mockResolvedValueOnce(false);
      expect(await result.current.previewWatch()).toBe(false);
      expect(mockSend).not.toHaveBeenCalled();
      expect(await result.current.previewWatch()).toBe(true);
      mockHasWatch.mockReturnValueOnce(new Promise(() => {}));
      const countdown = jest.fn().mockResolvedValue(undefined);
      const starting = result.current.start(undefined, countdown);
      expect(countdown).toHaveBeenCalledTimes(1);
      expect(mockSend).toHaveBeenCalledWith(expect.objectContaining({ action: 'prepare' }));
      send(ready);
      await Promise.resolve();
      send(data);
      await starting;
    });
    expect(local.startRunning).not.toHaveBeenCalled();
  });

  it('retries a failed start once immediately, then waits for recovery or the next interval', async () => {
    const { result } = renderHook(() => useWatchRun(phone()));
    await act(async () => {
      mockSend.mockResolvedValue(false);
      const starting = result.current.start();
      await jest.advanceTimersByTimeAsync(1);
      send(ready);
      await jest.advanceTimersByTimeAsync(20);
      const starts = () => mockSend.mock.calls.filter(([msg]) => msg.action === 'start');
      expect(starts()).toHaveLength(2);
      DeviceEventEmitter.emit('watchRunStartSendFailure', 'other-session');
      expect(starts()).toHaveLength(2);
      DeviceEventEmitter.emit('watchRunReachable');
      expect(starts()).toHaveLength(3);
      send(data);
      await starting;
      DeviceEventEmitter.emit('watchRunReachable');
      expect(starts()).toHaveLength(3);
    });
  });

  it('waits for fresh readiness after a watch restart without repeating the countdown', async () => {
    const local = phone();
    const { result } = renderHook(() => ({ ...useWatchRun(local), ...useRunningCountdown() }));
    const countdown = jest.fn(result.current.startCountdown);
    await act(async () => {
      const starting = result.current.start(() => true, countdown);
      await jest.advanceTimersByTimeAsync(100);
      const initialReady = { ...ready, updatedAtMs: Date.now() };
      send(initialReady);
      await jest.advanceTimersByTimeAsync(3000);
      send({ ...target, state: 'needsPrepare', sessionId: 'stale' });
      const first = mockSend.mock.lastCall;
      send({ ...target, state: 'needsPrepare' });
      send(initialReady);
      await jest.advanceTimersByTimeAsync(1000);
      const retry = mockSend.mock.lastCall;
      send(ready);
      await jest.advanceTimersByTimeAsync(50);
      send(data);
      await expect(starting).resolves.toMatchObject({ watchSessionId: data.sessionId });
      expect(first).toEqual([expect.objectContaining({ ...target, action: 'start' })]);
      expect(retry).toEqual([expect.objectContaining({ ...target, action: 'prepare' })]);
      expect(mockSend).toHaveBeenLastCalledWith(
        expect.objectContaining({ ...target, action: 'start' }),
      );
    });
    expect(countdown).toHaveBeenCalledTimes(1);
    expect(local.startRunning).not.toHaveBeenCalled();
  });

  it('keeps the same watch ID and original start deadline after lost preparation', async () => {
    const local = phone();
    const { result } = renderHook(() => useWatchRun(local));
    await act(async () => {
      const check = expect(result.current.start()).resolves.toMatchObject({
        watchSessionId: target.sessionId,
      });
      await Promise.resolve();
      send(ready);
      await jest.advanceTimersByTimeAsync(6500);
      send({ ...target, state: 'needsPrepare' });
      await jest.advanceTimersByTimeAsync(1000);
      expect(mockSend).toHaveBeenLastCalledWith(
        expect.objectContaining({ ...target, action: 'prepare' }),
      );
      send(ready);
      await jest.advanceTimersByTimeAsync(500);
      expect(Alert.alert).not.toHaveBeenCalled();
      await check;
    });
    expect(local.startRunning).not.toHaveBeenCalled();
  });

  it.each(['stale', target.sessionId])(
    'cancels the pending watch on countdown dismissal after ready for session %s',
    async (sessionId) => {
      const local = phone();
      const { result } = renderHook(() => ({ ...useWatchRun(local), ...useRunningCountdown() }));
      await act(async () => {
        const pending = result.current.start(() => true, result.current.startCountdown);
        const check = expect(pending).rejects.toMatchObject({ reason: 'cancelled' });
        await jest.advanceTimersByTimeAsync(500);
        send({ ...ready, sessionId });
        result.current.cancelCountdown();
        send(ready);
        await jest.advanceTimersByTimeAsync(12000);
        await check;
      });
      expect(mockSend).toHaveBeenLastCalledWith(
        expect.objectContaining({ ...target, action: 'cancel' }),
      );
      expect(mockSend).not.toHaveBeenCalledWith(expect.objectContaining({ action: 'start' }));
      expect(local.startRunning).not.toHaveBeenCalled();
    },
  );

  it.each(['APPLE_WATCH', 'WEAR_OS'])(
    'starts only %s, keeps its readings and sends controls without phone uploads',
    async (source) => {
      const local = phone();
      const { result } = renderHook(() => useWatchRun(local));
      await act(async () => {
        const starting = result.current.start();
        await Promise.resolve();
        expect(mockSend).toHaveBeenCalledWith(
          expect.objectContaining({ action: 'prepare', launch: true }),
        );
        send({ state: 'ready', sessionId: data.sessionId, ownerUserId: '7' });
        expect(mockSend).toHaveBeenCalledWith(expect.objectContaining({ action: 'start' }));
        send({ ...data, source });
        await expect(starting).resolves.toMatchObject({ source });
      });
      expect(local.startRunning).not.toHaveBeenCalled();
      expect(result.current.values).toMatchObject({
        distance: 1000,
        elapsedTime: 300,
        stats: {
          bpm: 148,
          cadence: 172,
          calories: 55,
          instantPace: { totalSeconds: 250 },
          pace: { totalSeconds: 300 },
        },
      });
      await act(async () => {
        result.current.pause();
        send({ ...data, source, state: 'paused' });
        send({ ...data, source, updatedAtMs: Date.now() - 1000 });
      });
      expect(useAppStore.getState().runningState).toBe(RunningState.Paused);
      await act(async () => {
        result.current.resume();
        send({ ...data, source });
        await result.current.end();
      });
      expect(mockSend.mock.calls.map(([message]) => message.action)).toEqual([
        'prepare',
        'start',
        'pause',
        'resume',
        'stop',
      ]);
      expect(local.endRunning).not.toHaveBeenCalled();
      await act(async () => send({ ...data, source, state: 'finished' }));
      expect(result.current.values?.currentRecord.acceptanceStatus).toBe('PENDING');
      await act(async () =>
        mockComplete(
          {
            ...data,
            source,
            ownerUserId: 7,
            distance: 1010,
            durationSec: 304,
            endTimestamp: 1700000304,
            calorie: 56,
            gpsPoints: [{ latitude: 37, longitude: 127, timestampMs: 1700000000000 }],
          },
          91,
        ),
      );
      expect(result.current.values?.locations).toHaveLength(1);
      expect(result.current.values?.currentRecord.acceptanceStatus).toBe('PERSONAL_ONLY');
      expect(result.current.values?.currentRecord).toMatchObject({ id: 91, distance: 1010 });
      expect(useAppStore.getState().runningState).toBe(RunningState.Finished);
    },
  );

  it('keeps the watch in control if phone location is denied and a pause reply is lost', async () => {
    mockStartGps.mockResolvedValue(false);
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const { result } = renderHook(() => useWatchRun(phone()));
    await act(async () => send(data));
    await act(async () => {
      result.current.pause();
      result.current.pause();
    });
    expect(mockSend).toHaveBeenCalledTimes(1);
    expect(useAppStore.getState().runningState).toBe(RunningState.Running);
    act(() => {
      jest.advanceTimersByTime(5100);
    });
    expect(alert).toHaveBeenCalledTimes(1);
    await act(async () => {
      result.current.pause();
      send({ ...data, state: 'paused' });
      jest.advanceTimersByTime(5100);
    });
    expect(mockSend).toHaveBeenCalledTimes(2);
    expect(alert).toHaveBeenCalledTimes(1);
    expect(useAppStore.getState().runningState).toBe(RunningState.Paused);
  });

  it('cancels negotiation on account change before a late ready can start a workout', async () => {
    const local = phone();
    const { result } = renderHook(() => ({ ...useWatchRun(local), ...useRunningCountdown() }));
    await act(async () => {
      const start = result.current.start(() => true, result.current.startCountdown);
      await jest.advanceTimersByTimeAsync(1200);
      switchAccount();
      send(ready);
      await expect(start).rejects.toMatchObject({ reason: 'cancelled' });
      await jest.advanceTimersByTimeAsync(4000);
    });
    expect(mockSend).not.toHaveBeenCalledWith(expect.objectContaining({ action: 'start' }));
    expect(local.startRunning).not.toHaveBeenCalled();
  });

  it.each(['ios', 'android'])('%s starts only the phone when no watch is present', async (os) => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: os });
    mockHasWatch.mockResolvedValue(false);
    const local = phone();
    const requested = () => true;
    const countdown = jest.fn();
    const { result } = renderHook(() => useWatchRun(local));
    await act(async () => {
      await expect(result.current.start(requested, countdown)).resolves.toEqual({ id: 47 });
    });
    expect(mockSend).not.toHaveBeenCalled();
    expect(countdown).not.toHaveBeenCalled();
    expect(local.startRunning).toHaveBeenCalledTimes(1);
    expect(local.startRunning).toHaveBeenCalledWith(requested, countdown);
  });

  it.each([null, undefined])(
    'ios retries an inactive session (%s) until unpaired',
    async (value) => {
      Object.defineProperty(Platform, 'OS', { configurable: true, value: 'ios' });
      mockHasWatch
        .mockResolvedValueOnce(value)
        .mockResolvedValueOnce(value)
        .mockResolvedValue(false);
      mockSend.mockResolvedValue(false);
      const local = phone();
      const { result } = renderHook(() => useWatchRun(local));
      await act(async () => {
        const start = result.current.start();
        await jest.advanceTimersByTimeAsync(1000);
        expect(local.startRunning).not.toHaveBeenCalled();
        await jest.advanceTimersByTimeAsync(1000);
        expect(local.startRunning).toHaveBeenCalledTimes(1);
        await expect(start).resolves.toEqual({ id: 47 });
        await jest.advanceTimersByTimeAsync(5000);
      });
      expect(mockHasWatch).toHaveBeenCalledTimes(3);
      expect(Alert.alert).not.toHaveBeenCalled();
    },
  );

  it.each(['paired', 'sent'])('waits for the watch deadline after %s evidence', async (event) => {
    mockHasWatch.mockResolvedValueOnce(null);
    if (event === 'paired') mockHasWatch.mockResolvedValueOnce(true);
    mockHasWatch.mockResolvedValue(false);
    mockSend.mockResolvedValue(event === 'sent');
    const local = phone();
    const { result } = renderHook(() => useWatchRun(local));
    await act(async () => {
      const start = result.current.start();
      await jest.advanceTimersByTimeAsync(4999);
      expect(local.startRunning).not.toHaveBeenCalled();
      await jest.advanceTimersByTimeAsync(1);
      await expect(start).resolves.toEqual({ id: 47 });
    });
    expect(mockHasWatch).toHaveBeenCalledTimes(event === 'paired' ? 2 : 1);
    expect(local.startRunning).toHaveBeenCalledTimes(1);
  });

  it('ignores a delayed absence result after ready and never overlaps checks', async () => {
    let resolve!: (paired: boolean) => void;
    mockHasWatch
      .mockResolvedValueOnce(null)
      .mockReturnValueOnce(new Promise<boolean>((done) => (resolve = done)));
    mockSend.mockResolvedValue(false);
    const local = phone();
    const { result } = renderHook(() => useWatchRun(local));
    await act(async () => {
      const start = result.current.start();
      await jest.advanceTimersByTimeAsync(2500);
      expect(mockHasWatch).toHaveBeenCalledTimes(2);
      send({ state: 'ready', sessionId: data.sessionId, ownerUserId: '7' });
      resolve(false);
      await Promise.resolve();
      send(data);
      await expect(start).resolves.toMatchObject({ source: data.source });
    });
    expect(local.startRunning).not.toHaveBeenCalled();
    expect(mockSend.mock.calls.map(([message]) => message.action)).toEqual(['prepare', 'start']);
  });

  it('keeps phone recording available on builds without remote watch commands', async () => {
    const local = phone();
    const command = watchSyncBridge!.sendRunCommand;
    delete watchSyncBridge!.sendRunCommand;
    try {
      const { result } = renderHook(() => useWatchRun(local));
      await act(async () => {
        await expect(result.current.start()).resolves.toEqual({ id: 47 });
      });
      expect(mockHasWatch).not.toHaveBeenCalled();
      expect(local.startRunning).toHaveBeenCalledTimes(1);
    } finally {
      watchSyncBridge!.sendRunCommand = command!;
    }
  });

  it.each(pairedWatches)(
    '$os starts on the phone after a silent paired watch without counting down twice',
    async ({ os, source }) => {
      Object.defineProperty(Platform, 'OS', { configurable: true, value: os });
      const local = phone();
      local.startRunning.mockImplementation(phoneStartAfterCountdown);
      const { result } = renderHook(() => ({ ...useWatchRun(local), ...useRunningCountdown() }));
      const countdown = jest.fn(result.current.startCountdown);
      await act(async () => {
        const check = expect(result.current.start(() => true, countdown)).resolves.toEqual({
          id: 47,
        });
        send({ ...data, source, ownerUserId: '8' });
        await jest.advanceTimersByTimeAsync(4999);
        expect(local.startRunning).not.toHaveBeenCalled();
        await jest.advanceTimersByTimeAsync(1);
        send(ready);
        await jest.advanceTimersByTimeAsync(3000);
        await check;
      });
      expect(countdown).toHaveBeenCalledTimes(1);
      expect(local.startRunning).toHaveBeenCalledTimes(1);
      expect(mockSend).not.toHaveBeenCalledWith(expect.objectContaining({ action: 'start' }));
      expect(Alert.alert).not.toHaveBeenCalled();
      expect(result.current.values).toBeNull();
    },
  );

  it.each(['unavailable', 'cancelled'])(
    'falls back to the phone when the watch reports %s without a workout',
    async (state) => {
      const local = phone();
      const { result } = renderHook(() => useWatchRun(local));
      await act(async () => {
        const start = result.current.start();
        await Promise.resolve();
        if (state === 'cancelled') send(ready);
        send({ ...target, state });
        await expect(start).resolves.toEqual({ id: 47 });
      });
      expect(local.startRunning).toHaveBeenCalledTimes(1);
      expect(Alert.alert).not.toHaveBeenCalled();
    },
  );

  it('cancels a phone fallback when the user dismisses an in-progress countdown', async () => {
    const local = phone();
    local.startRunning.mockImplementation(phoneStartAfterCountdown);
    const { result } = renderHook(() => ({ ...useWatchRun(local), ...useRunningCountdown() }));
    const countdown = jest.fn(result.current.startCountdown);
    await act(async () => {
      const check = expect(result.current.start(() => true, countdown)).rejects.toMatchObject({
        reason: 'cancelled',
      });
      await jest.advanceTimersByTimeAsync(1000);
      send({ ...target, state: 'unavailable' });
      await jest.advanceTimersByTimeAsync(100);
      result.current.cancelCountdown();
      await jest.advanceTimersByTimeAsync(6000);
      await check;
    });
    expect(countdown).toHaveBeenCalledTimes(1);
    expect(mockSend).not.toHaveBeenCalledWith(expect.objectContaining({ action: 'start' }));
    expect(useAppStore.getState().runningState).toBe(RunningState.Stopped);
  });

  it.each([
    'offline',
    'send failed',
    'send threw',
    'unknown',
    'check failed',
    'check threw',
    'check hung',
    'old bridge',
  ])('can run on the phone when watch discovery fails (%s)', async (failure) => {
    if (failure === 'check hung') mockHasWatch.mockReturnValueOnce(new Promise(() => {}));
    if (failure === 'check failed') mockHasWatch.mockRejectedValueOnce(new Error('lookup'));
    if (failure === 'check threw')
      mockHasWatch.mockImplementationOnce(() => {
        throw new Error('lookup');
      });
    if (failure === 'unknown') mockHasWatch.mockResolvedValueOnce(null);
    if (failure === 'send failed') mockSend.mockRejectedValue(new Error('transport'));
    else if (failure === 'send threw')
      mockSend.mockImplementation(() => {
        throw new Error('transport');
      });
    else mockSend.mockResolvedValue(false);
    const presence = watchSyncBridge!.hasWatch;
    if (failure === 'old bridge') delete watchSyncBridge!.hasWatch;
    const local = phone();
    const { result } = renderHook(() => useWatchRun(local));
    try {
      await act(async () => {
        const check = expect(result.current.start()).resolves.toEqual({ id: 47 });
        await jest.advanceTimersByTimeAsync(5100);
        await check;
      });
      expect(local.startRunning).toHaveBeenCalledTimes(1);
      expect(Alert.alert).not.toHaveBeenCalled();
      expect(result.current.waiting).toBe(false);
    } finally {
      watchSyncBridge!.hasWatch = presence!;
    }
  });

  it('discards a negative presence result if the watch is already recording', async () => {
    const local = phone();
    mockHasWatch.mockResolvedValue(false);
    const { result } = renderHook(() => useWatchRun(local));
    await act(async () => {
      const start = result.current.start();
      // The native lookup has replied, but the phone recorder has not begun yet.
      await Promise.resolve();
      send({ ...data, sessionId: 'independent' });
      await expect(start).resolves.toMatchObject({ watchSessionId: 'independent' });
    });
    expect(local.startRunning).not.toHaveBeenCalled();
    expect(mockSend).not.toHaveBeenCalled();
  });

  it('cancels after leaving the screen during discovery without showing an alert', async () => {
    const local = phone();
    let focused = true;
    mockHasWatch.mockResolvedValue(false);
    const { result } = renderHook(() => useWatchRun(local));
    await act(async () => {
      const start = result.current.start(() => focused);
      focused = false;
      await expect(start).rejects.toMatchObject({ reason: 'cancelled' });
    });
    expect(local.startRunning).not.toHaveBeenCalled();
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('ignores a late negative presence check after an account change', async () => {
    let resolve!: (present: boolean) => void;
    mockHasWatch.mockReturnValueOnce(new Promise<boolean>((done) => (resolve = done)));
    const local = phone();
    const { result } = renderHook(() => useWatchRun(local));
    await act(async () => {
      const start = result.current.start();
      switchAccount();
      resolve(false);
      await expect(start).rejects.toMatchObject({ reason: 'cancelled' });
      await jest.advanceTimersByTimeAsync(6000);
    });
    expect(mockSend).not.toHaveBeenCalled();
    expect(local.startRunning).not.toHaveBeenCalled();
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it.each(pairedWatches)(
    '$os carries on under the same ID after a lost start response and accepts late $source totals',
    async ({ os, source }) => {
      Object.defineProperty(Platform, 'OS', { configurable: true, value: os });
      const local = phone();
      const { result } = renderHook(() => useWatchRun(local));
      const startTimestamp = Date.now() / 1000;
      await act(async () => {
        const starting = result.current.start();
        await Promise.resolve();
        send(ready);
        send({ ...target, state: 'unavailable' });
        await jest.advanceTimersByTimeAsync(8000);
        await expect(starting).resolves.toMatchObject({ source, watchSessionId: data.sessionId });
      });
      expect(mockSend).not.toHaveBeenCalledWith(expect.objectContaining({ action: 'stop' }));
      expect(local.startRunning).not.toHaveBeenCalled();
      await runWithPhoneGps(6);
      expect(result.current.values?.distance).toBe(18);
      await act(async () =>
        send({ ...data, source, startTimestamp, elapsedSec: 14, distanceMeters: 38 }),
      );
      expect(result.current.values).toMatchObject({ distance: 38, elapsedTime: 14 });
    },
  );

  it('adopts an independent watch start, ignores other sessions and catches up after reconnect', async () => {
    const { result } = renderHook(() => useWatchRun(phone()));
    await act(async () => send(data));
    await act(async () => {
      await jest.advanceTimersByTimeAsync(70000);
      send({ ...data, sessionId: 'other', distanceMeters: 10 });
    });
    expect(result.current.values?.distance).toBe(1000);
    await act(async () => send({ ...data, distanceMeters: 1300, elapsedSec: 370 }));
    expect(result.current.values?.distance).toBe(1300);
  });

  describe.each(pairedWatches)('$os and $source handoff', ({ os, source }) => {
    const running = { ...data, source };
    const key = { sessionId: target.sessionId, source, ownerUserId: 7 };

    beforeEach(() => {
      Object.defineProperty(Platform, 'OS', { configurable: true, value: os });
    });

    it('measures silence from receipt when the watch clock is six seconds behind', async () => {
      const { result } = renderHook(() => useWatchRun(phone()));
      await act(async () => send({ ...running, updatedAtMs: Date.now() - 6000 }));
      await runWithPhoneGps(4);
      expect(result.current.values).toMatchObject({ distance: 1000, elapsedTime: 300 });
      await runWithPhoneGps(2);
      expect(result.current.values).toMatchObject({ distance: 1018, elapsedTime: 306 });
    });

    it('keeps watch totals during a short dropout, then replaces overlapping phone distance', async () => {
      const local = phone();
      const { result } = renderHook(() => useWatchRun(local));
      await act(async () => send(running));
      await runWithPhoneGps(4);
      expect(result.current.values?.distance).toBe(1000);
      await runWithPhoneGps(2);
      expect(result.current.values).toMatchObject({ distance: 1018, elapsedTime: 306 });
      await act(async () => {
        send({ ...running, distanceMeters: 1015, elapsedSec: 306 });
        send({ ...running, updatedAtMs: Date.now() - 3000, distanceMeters: 1009, elapsedSec: 303 });
      });
      expect(result.current.values).toMatchObject({ distance: 1015, elapsedTime: 306 });
      await runWithPhoneGps(6);
      expect(result.current.values).toMatchObject({ distance: 1033, elapsedTime: 312 });
      expect(local.startRunning).not.toHaveBeenCalled();
    });

    it('retains only the phone-only part when a rebooted watch resumes under the same ID', async () => {
      const { result } = renderHook(() => useWatchRun(phone()));
      const startMs = Date.now();
      await act(async () => send(running));
      await runWithPhoneGps(12);
      const recoveryGaps = [{ startMs: startMs + 2000, endMs: startMs + 8000 }];
      await act(async () => {
        send({ ...running, distanceMeters: 1016, elapsedSec: 306, recoveryGaps });
      });
      expect(result.current.values).toMatchObject({ distance: 1034, elapsedTime: 312 });
      await runWithPhoneGps(1);
      await act(async () =>
        send({ ...running, distanceMeters: 1019, elapsedSec: 307, recoveryGaps }),
      );
      expect(result.current.values).toMatchObject({ distance: 1037, elapsedTime: 313 });
    });

    it('keeps the watch pause authoritative if connectivity is lost while paused', async () => {
      const { result } = renderHook(() => useWatchRun(phone()));
      await act(async () => send(running));
      await act(async () => send({ ...running, state: 'paused' }));
      await act(async () => {
        await jest.advanceTimersByTimeAsync(15000);
      });
      expect(useAppStore.getState().runningState).toBe(RunningState.Paused);
      expect(result.current.values).toMatchObject({ distance: 1000, elapsedTime: 300 });
    });

    it('continues on the phone if a rebooted watch reports an interrupted workout', async () => {
      const { result } = renderHook(() => useWatchRun(phone()));
      const interruptedAtMs = Date.now();
      await act(async () => send(running));
      await runWithPhoneGps(7);
      await act(async () => send({ ...running, state: 'paused', interruptedAtMs }));
      await runWithPhoneGps(2);
      await act(async () => send({ ...running, state: 'paused', interruptedAtMs }));
      expect(mockSend.mock.calls.map(([command]) => command.action)).toEqual(['resume']);
      expect(useAppStore.getState().runningState).toBe(RunningState.Running);
      expect(result.current.values).toMatchObject({ distance: 1027, elapsedTime: 309 });
    });

    it('does not restart an interrupted watch without an ongoing phone backup', async () => {
      renderHook(() => useWatchRun(phone()));
      await act(async () =>
        send({ ...running, state: 'paused', interruptedAtMs: Date.now() - 7000 }),
      );
      expect(useAppStore.getState().runningState).toBe(RunningState.Paused);
      expect(mockSend).not.toHaveBeenCalled();
    });

    it('excludes a phone pause from a watch reboot gap even after GPS history is replayed', async () => {
      const { result } = renderHook(() => useWatchRun(phone()));
      const startMs = Date.now();
      await act(async () => send(running));
      await runWithPhoneGps(6);
      mockSend.mockResolvedValue(false);
      await act(async () => {
        result.current.pause();
      });
      expect(useAppStore.getState().runningState).toBe(RunningState.Paused);
      await act(async () => {
        await jest.advanceTimersByTimeAsync(20000);
        result.current.resume();
      });
      await runWithPhoneGps(6);
      const recoveryGaps = [{ startMs, endMs: Date.now() }];
      await runWithPhoneGps(1);
      await act(async () => {
        send({ ...running, distanceMeters: 1003, elapsedSec: 301, recoveryGaps });
      });
      // Six seconds on either side of a 20-second rest, plus one second back on the watch.
      expect(result.current.values).toMatchObject({ distance: 1039, elapsedTime: 313 });
    });

    it('preserves a phone pause when a late interrupted watch reports after resume and the phone finishes', async () => {
      const { result } = renderHook(() => useWatchRun(phone()));
      const interruptedAtMs = Date.now();
      await act(async () => send(running));
      await runWithPhoneGps(6);
      mockSend.mockResolvedValue(false);
      await act(async () => {
        result.current.pause();
      });
      await act(async () => {
        await jest.advanceTimersByTimeAsync(3000);
        result.current.resume();
      });
      await runWithPhoneGps(3);
      expect(result.current.values).toMatchObject({ distance: 1027, elapsedTime: 309 });
      await act(async () => send({ ...running, state: 'paused', interruptedAtMs }));
      await runWithPhoneGps(1);
      const beforeEnd = result.current.values?.elapsedTime;
      await act(async () => {
        await result.current.end();
      });
      expect(beforeEnd).toBe(310);
      expect(result.current.values).toMatchObject({ distance: 1030, elapsedTime: 310 });
      expect(mockFinishOnPhone).toHaveBeenCalledWith(
        expect.objectContaining({ ...key, distance: 1030, durationSec: 310 }),
      );
    });

    it('can pause and resume locally when a control reply never arrives', async () => {
      const { result } = renderHook(() => useWatchRun(phone()));
      await act(async () => send(running));
      await act(async () => {
        result.current.pause();
        await jest.advanceTimersByTimeAsync(5000);
      });
      expect(useAppStore.getState().runningState).toBe(RunningState.Paused);
      const pausedAt = result.current.values!.elapsedTime;
      await act(async () => {
        await jest.advanceTimersByTimeAsync(20000);
      });
      expect(result.current.values?.elapsedTime).toBe(pausedAt);
      mockSend.mockResolvedValue(false);
      await act(async () => {
        result.current.resume();
      });
      expect(useAppStore.getState().runningState).toBe(RunningState.Running);
      await runWithPhoneGps(6);
      expect(result.current.values).toMatchObject({ distance: 1018, elapsedTime: pausedAt + 6 });
    });

    it('does not count a late watch snapshot twice if a pause command times out', async () => {
      const { result } = renderHook(() => useWatchRun(phone()));
      await act(async () => send(running));
      await runWithPhoneGps(1);
      await act(async () => {
        result.current.pause();
        send({ ...running, distanceMeters: 1003, elapsedSec: 301 });
        await jest.advanceTimersByTimeAsync(5000);
      });
      expect(useAppStore.getState().runningState).toBe(RunningState.Paused);
      expect(result.current.values).toMatchObject({ distance: 1003, elapsedTime: 301 });
    });

    it('prefers a watch reading from the finish instant when the stop reply is lost', async () => {
      const { result } = renderHook(() => useWatchRun(phone()));
      await act(async () => send(running));
      await runWithPhoneGps(1);
      await act(async () => {
        const ending = result.current.end();
        send({ ...running, distanceMeters: 1002, elapsedSec: 301 });
        await jest.advanceTimersByTimeAsync(5000);
        await ending;
      });
      expect(mockFinishOnPhone).toHaveBeenCalledWith(
        expect.objectContaining({ ...key, distance: 1002, durationSec: 301 }),
      );
    });

    it('stops accepting old GPS callbacks after account changes', async () => {
      const { result } = renderHook(() => useWatchRun(phone()));
      await act(async () => send(running));
      await runWithPhoneGps(6);
      await act(async () => switchAccount());
      await runWithPhoneGps(6);
      expect(result.current.values).toBeNull();
      expect(mockStopGps).toHaveBeenCalledWith(expect.objectContaining(key), undefined);
      expect(mockFinishOnPhone).not.toHaveBeenCalled();
    });

    it('ignores a cached receipt lookup that resolves after an account switch', async () => {
      let resolve!: (finished: boolean) => void;
      mockWasFinishedOnPhone.mockReturnValueOnce(new Promise<boolean>((done) => (resolve = done)));
      const { result } = renderHook(() => useWatchRun(phone()));
      await act(async () => {
        send(running);
        await jest.advanceTimersByTimeAsync(0);
        expect(mockWasFinishedOnPhone).toHaveBeenCalledWith(expect.objectContaining(key));
        switchAccount();
        resolve(false);
      });
      expect(result.current.values).toBeNull();
      expect(mockStartGps).not.toHaveBeenCalled();
    });

    it('clips a local interval to a later watch checkpoint while paused', async () => {
      const { result } = renderHook(() => useWatchRun(phone()));
      const interruptedAtMs = Date.now() + 5000;
      await act(async () => send(running));
      await runWithPhoneGps(8);
      mockSend.mockResolvedValue(false);
      await act(async () => result.current.pause());
      await act(async () => {
        send({
          ...running,
          state: 'paused',
          interruptedAtMs,
          elapsedSec: 305,
          distanceMeters: 1015,
        });
      });
      expect(result.current.values).toMatchObject({ distance: 1024, elapsedTime: 308 });
      await act(async () => {
        await result.current.end();
      });
      expect(mockFinishOnPhone).toHaveBeenCalledWith(
        expect.objectContaining({ distance: 1024, durationSec: 308 }),
      );
    });

    it('does not restore five seconds of phone rest when a pause reply times out', async () => {
      const { result } = renderHook(() => useWatchRun(phone()));
      const startMs = Date.now();
      await act(async () => send(running));
      await runWithPhoneGps(3);
      await act(async () => result.current.pause());
      await runWithPhoneGps(4);
      await act(async () => {
        await jest.advanceTimersByTimeAsync(1000);
      });
      const recoveryGaps = [{ startMs, endMs: Date.now() }];
      await act(async () => send({ ...running, recoveryGaps, state: 'paused' }));
      expect(result.current.values).toMatchObject({ distance: 1009, elapsedTime: 303 });
    });

    it('commits an accepted stop even if the screen closes while loading GPS', async () => {
      const { result, unmount } = renderHook(() => useWatchRun(phone()));
      await act(async () => send(running));
      await runWithPhoneGps(6);
      mockFinishOnPhone.mockResolvedValueOnce(undefined);
      const ended = result.current.end();
      unmount();
      await ended;
      expect(mockFinishOnPhone).toHaveBeenCalledWith(
        expect.objectContaining({ ...key, distance: 1018, durationSec: 306 }),
      );
      expect(mockSend).toHaveBeenCalledWith(expect.objectContaining({ action: 'stop' }));
    });

    it('does not send a stop after the original account leaves during GPS loading', async () => {
      const { result } = renderHook(() => useWatchRun(phone()));
      await act(async () => send(running));
      await runWithPhoneGps(6);
      await act(async () => {
        const ended = result.current.end();
        switchAccount();
        await ended;
      });
      expect(mockFinishOnPhone).not.toHaveBeenCalled();
      expect(mockSend).not.toHaveBeenCalledWith(expect.objectContaining({ action: 'stop' }));
    });

    it('finishes once while a pause response is missing after disconnect', async () => {
      const { result } = renderHook(() => useWatchRun(phone()));
      await act(async () => send(running));
      await runWithPhoneGps(3);
      await act(async () => result.current.pause());
      await runWithPhoneGps(3);
      await act(async () => {
        await result.current.end();
        await jest.advanceTimersByTimeAsync(5000);
      });
      expect(mockFinishOnPhone).toHaveBeenCalledTimes(1);
      expect(useAppStore.getState().runningState).toBe(RunningState.Finished);
    });

    it('displays the saved phone finish time even if the watch clock is ahead', async () => {
      const { result } = renderHook(() => useWatchRun(phone()));
      await act(async () => send({ ...running, updatedAtMs: Date.now() + 9000 }));
      await runWithPhoneGps(6);
      await act(async () => {
        await result.current.end();
      });
      expect(result.current.values?.currentRecord.endTimestamp).toBe(data.startTimestamp + 306);
    });

    it('keeps a recoverable run if writing a disconnected finish fails', async () => {
      const { result } = renderHook(() => useWatchRun(phone()));
      await act(async () => send(running));
      await runWithPhoneGps(6);
      mockSend.mockResolvedValue(false);
      mockFinishOnPhone.mockRejectedValueOnce(new Error('disk full'));
      await act(async () => {
        await expect(result.current.end()).rejects.toThrow();
      });
      expect(useAppStore.getState().runningState).not.toBe(RunningState.Finished);
      expect(result.current.values?.distance).toBe(1018);
      await act(async () => {
        await result.current.end();
      });
      expect(useAppStore.getState().runningState).toBe(RunningState.Finished);
      expect(mockFinishOnPhone).toHaveBeenCalledTimes(2);
    });

    it('keeps active time without inventing distance if both the watch and GPS signal disappear', async () => {
      const { result } = renderHook(() => useWatchRun(phone()));
      await act(async () => send(running));
      await act(async () => {
        await jest.advanceTimersByTimeAsync(6000);
      });
      expect(result.current.values).toMatchObject({ distance: 1000, elapsedTime: 306 });
      mockSend.mockResolvedValue(false);
      await act(async () => {
        await result.current.end();
      });
      expect(mockFinishOnPhone).toHaveBeenCalledWith(
        expect.objectContaining({ ...key, distance: 1000, durationSec: 306 }),
      );
      expect(result.current.values).toMatchObject({ distance: 1000, elapsedTime: 306 });
    });

    it('commits on the phone without waiting for a disconnected watch or accepting its late totals', async () => {
      const local = phone();
      const { result } = renderHook(() => useWatchRun(local));
      await act(async () => send(running));
      await runWithPhoneGps(6);
      mockSend.mockResolvedValue(false);
      await act(async () => {
        await Promise.all([result.current.end(), result.current.end()]);
      });
      expect(mockFinishOnPhone).toHaveBeenCalledTimes(1);
      expect(mockFinishOnPhone).toHaveBeenCalledWith(
        expect.objectContaining({
          ...key,
          startTimestamp: data.startTimestamp,
          endTimestamp: data.startTimestamp + 306,
          distance: 1018,
          durationSec: 306,
        }),
      );
      expect(local.endRunning).not.toHaveBeenCalled();
      expect(useAppStore.getState().runningState).toBe(RunningState.Finished);
      await act(async () => {
        await jest.advanceTimersByTimeAsync(15000);
        send({ ...running, distanceMeters: 1040, elapsedSec: 321 });
      });
      expect(result.current.values).toMatchObject({ distance: 1018, elapsedTime: 306 });
      expect(useAppStore.getState().runningState).toBe(RunningState.Finished);
    });

    it('does not reopen a phone-finalized run when the watch reconnects after app restart', async () => {
      mockWasFinishedOnPhone.mockResolvedValue(true);
      const { result } = renderHook(() => useWatchRun(phone()));
      await act(async () => send(running));
      expect(result.current.values).toBeNull();
      expect(useAppStore.getState().runningState).toBe(RunningState.Stopped);
      expect(mockStartGps).not.toHaveBeenCalled();
      expect(mockSend).toHaveBeenCalledWith(expect.objectContaining({ ...target, action: 'stop' }));
    });
  });

  it('executes a phone-owned watch command only once on the matching record', () => {
    const local = {
      ...phone(),
      runningState: RunningState.Running,
      currentRecord: {
        id: 1,
        startTimestamp: 10,
        distance: 5,
        durationSec: 1,
        steps: null,
        heartRate: null,
        cadence: null,
        calorie: 0,
      },
    };
    renderHook(() => useWatchRun(local));
    const command = { state: 'control', sessionId: '1-10', ownerUserId: '7', action: 'pause' };
    act(() => {
      send({ ...command, sessionId: 'other' });
      send(command);
      send(command);
    });
    expect(local.pauseRunning).toHaveBeenCalledTimes(1);
  });
});
