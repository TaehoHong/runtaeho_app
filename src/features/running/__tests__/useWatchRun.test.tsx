import { act, renderHook } from '@testing-library/react-native';
import { Alert, DeviceEventEmitter, Platform } from 'react-native';
import { RunningState, useAppStore } from '~/stores/app/appStore';
import { watchSyncBridge } from '~/features/watchSync/watchSyncService';
import { useWatchRun } from '../hooks/tracking/useWatchRun';
import { useRunningCountdown } from '../hooks/tracking/useRunningCountdown';

const mockSend = jest.fn();
const mockHasWatch = jest.fn();
const mockTraceStart = jest.fn();
const originalPlatform = Platform.OS;
let mockAuthChange: (state: object, prev: object) => void;
let mockComplete: (record: unknown, serverId?: number) => void;
const mockSession = { userId: 7, generation: 1 };
jest.mock('../api/runningApi', () => ({
  runningService: {
    getRunningRecord: jest.fn().mockResolvedValue({ id: 91, acceptanceStatus: 'PERSONAL_ONLY' }),
  },
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'bfd0a8cb-c20d-4118-bf92-c632dc85634d' }));
jest.mock('~/features/auth/stores/authStore', () => ({
  getSessionSnapshot: () => mockSession,
  isSessionCurrent: () => true,
  useAuthStore: {
    subscribe: (listener: typeof mockAuthChange) => {
      mockAuthChange = listener;
      return () => {};
    },
  },
}));
jest.mock('~/features/watchSync/watchSyncService', () => ({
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

describe('connected watch runs', () => {
  beforeEach(() => {
    jest.useFakeTimers();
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

  it('keeps the original start deadline when preparation is lost on reconnect', async () => {
    const local = phone();
    const { result } = renderHook(() => useWatchRun(local));
    await act(async () => {
      const check = expect(result.current.start()).rejects.toMatchObject({ reason: 'cancelled' });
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
      expect(Alert.alert).toHaveBeenCalledTimes(1);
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
      act(() => send({ ...data, source, state: 'finished' }));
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

  it('waits for a real pause, suppresses double taps and allows retry after connection loss', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const { result } = renderHook(() => useWatchRun(phone()));
    act(() => send(data));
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
      mockAuthChange({ sessionGeneration: 2 }, { sessionGeneration: 1 });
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

  it.each(['paired', 'sent'])('stops checking absence after %s evidence', async (event) => {
    mockHasWatch.mockResolvedValueOnce(null);
    if (event === 'paired') mockHasWatch.mockResolvedValueOnce(true);
    mockHasWatch.mockResolvedValue(false);
    mockSend.mockResolvedValue(event === 'sent');
    const local = phone();
    const { result } = renderHook(() => useWatchRun(local));
    await act(async () => {
      const check = expect(result.current.start()).rejects.toMatchObject({ reason: 'cancelled' });
      await jest.advanceTimersByTimeAsync(5100);
      await check;
    });
    expect(mockHasWatch).toHaveBeenCalledTimes(event === 'paired' ? 2 : 1);
    expect(local.startRunning).not.toHaveBeenCalled();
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

  it('does not switch to the phone on timeout, a wrong account or late readiness', async () => {
    const local = phone();
    const { result } = renderHook(() => ({ ...useWatchRun(local), ...useRunningCountdown() }));
    await act(async () => {
      const starting = result.current.start(() => true, result.current.startCountdown);
      send({ ...data, ownerUserId: '8' });
      const check = expect(starting).rejects.toMatchObject({ reason: 'cancelled' });
      await jest.advanceTimersByTimeAsync(5000);
      await check;
      send(ready);
    });
    expect(mockSend).not.toHaveBeenCalledWith(expect.objectContaining({ action: 'start' }));
    expect(local.startRunning).not.toHaveBeenCalled();
    expect(Alert.alert).toHaveBeenCalledTimes(1);
    expect(result.current.values).toBeNull();
  });

  it.each(['APPLE_WATCH', 'WEAR_OS'])(
    '%s keeps the phone off when preparation or workout creation fails',
    async (source) => {
      Object.defineProperty(Platform, 'OS', {
        configurable: true,
        value: source === 'APPLE_WATCH' ? 'ios' : 'android',
      });
      const local = phone();
      const { result } = renderHook(() => useWatchRun(local));
      const reply = { ownerUserId: data.ownerUserId, sessionId: data.sessionId };
      await act(async () => {
        const denied = result.current.start();
        await Promise.resolve();
        send({ ...reply, state: 'unavailable' });
        await expect(denied).rejects.toMatchObject({ reason: 'cancelled' });
        const failed = result.current.start();
        await Promise.resolve();
        send({ ...reply, state: 'ready' });
        send({ ...reply, state: 'cancelled' });
        await expect(failed).rejects.toMatchObject({ reason: 'cancelled' });
        const retry = result.current.start();
        await Promise.resolve();
        send({ ...reply, state: 'ready' });
        send({ ...data, source });
        await expect(retry).resolves.toMatchObject({ source });
      });
      expect(local.startRunning).not.toHaveBeenCalled();
      expect(Alert.alert).toHaveBeenCalledTimes(2);
    },
  );

  it.each([
    'offline',
    'send failed',
    'send threw',
    'unknown',
    'check failed',
    'check threw',
    'check hung',
    'old bridge',
  ])('does not infer absence when %s and rechecks on the next tap', async (failure) => {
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
        const check = expect(result.current.start()).rejects.toMatchObject({ reason: 'cancelled' });
        await jest.advanceTimersByTimeAsync(5100);
        await check;
      });
      expect(local.startRunning).not.toHaveBeenCalled();
      expect(Alert.alert).toHaveBeenCalledTimes(1);
      expect(result.current.waiting).toBe(false);
    } finally {
      watchSyncBridge!.hasWatch = presence!;
    }
    mockHasWatch.mockResolvedValue(false);
    await act(async () => {
      await expect(result.current.start()).resolves.toEqual({ id: 47 });
    });
    expect(local.startRunning).toHaveBeenCalledTimes(1);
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
      mockAuthChange({ sessionGeneration: 2 }, { sessionGeneration: 1 });
      resolve(false);
      await expect(start).rejects.toMatchObject({ reason: 'cancelled' });
      await jest.advanceTimersByTimeAsync(6000);
    });
    expect(mockSend).not.toHaveBeenCalled();
    expect(local.startRunning).not.toHaveBeenCalled();
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('never starts a second recording after a lost start acknowledgement', async () => {
    const local = phone();
    const { result } = renderHook(() => useWatchRun(local));
    await act(async () => {
      const starting = result.current.start();
      await Promise.resolve();
      send({ state: 'ready', sessionId: data.sessionId, ownerUserId: '7' });
      send({ state: 'unavailable', sessionId: data.sessionId, ownerUserId: '7' });
      jest.advanceTimersByTime(8100);
      await expect(starting).rejects.toMatchObject({ reason: 'cancelled' });
    });
    // Release an unconsumed preparation, but never stop a workout whose reply was lost.
    expect(mockSend).toHaveBeenLastCalledWith(
      expect.objectContaining({ ...target, action: 'cancel' }),
    );
    expect(mockSend).not.toHaveBeenCalledWith(expect.objectContaining({ action: 'stop' }));
    expect(local.startRunning).not.toHaveBeenCalled();
    act(() => send(data));
    expect(result.current.values?.distance).toBe(1000);
  });

  it('adopts an independent watch start, ignores other sessions and catches up after reconnect', () => {
    const { result } = renderHook(() => useWatchRun(phone()));
    act(() => send(data));
    act(() => {
      jest.advanceTimersByTime(70000);
      send({ ...data, sessionId: 'other', distanceMeters: 10 });
    });
    expect(result.current.values?.distance).toBe(1000);
    act(() => send({ ...data, distanceMeters: 1300, elapsedSec: 370 }));
    expect(result.current.values?.distance).toBe(1300);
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
