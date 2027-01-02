import { act, renderHook } from '@testing-library/react-native';
import { router } from 'expo-router';
import { RunningState } from '~/stores/app/appStore';
import type { RunningRecord } from '../models';
import { useRunningLiveStatus } from '../hooks/tracking/useRunningLiveStatus';
import { DEFAULT_RUNNING_STATS } from '../models/RunningStats';
import { runningLiveStatusService } from '../services/RunningLiveStatusService';

const mockSessionCurrent = jest.fn(() => true);
const mockCommand = jest.fn().mockResolvedValue(true);
const mockShowPhoneRun = jest.fn().mockResolvedValue(undefined);
jest.mock('expo-router', () => ({ router: { navigate: jest.fn() } }));
jest.mock('~/features/watchSync/watchSyncService', () => ({
  watchSyncBridge: { sendRunCommand: (...args: unknown[]) => mockCommand(...args), showPhoneRun: (...args: unknown[]) => mockShowPhoneRun(...args) },
}));

jest.mock('~/features/auth/stores/authStore', () => ({
  getSessionSnapshot: () => ({ userId: 1, generation: 0 }),
  isSessionCurrent: () => mockSessionCurrent(),
}));

jest.mock('../services/RunningLiveStatusService', () => ({
  runningLiveStatusService: {
    createSnapshot: jest.fn((params) => ({
      recordId: params.record.id,
      state: params.runningState === 'Paused' ? 'paused' : 'running',
      distanceMeters: Math.round(params.distanceMeters),
      elapsedSec: Math.round(params.elapsedSec),
      paceSecPerKm: params.stats.pace.totalSeconds || null,
      startedAtMs: params.startTime ?? params.record.startTimestamp * 1000,
      updatedAtMs: Date.now(),
    })),
    startLiveStatus: jest.fn().mockResolvedValue(true),
    updateLiveStatus: jest.fn().mockResolvedValue(true),
    endLiveStatus: jest.fn().mockResolvedValue(true),
    getPendingCommand: jest.fn().mockResolvedValue(null),
    clearPendingCommand: jest.fn().mockResolvedValue(true),
    addCommandListener: jest.fn(() => ({ remove: jest.fn() })),
    persistSession: jest.fn().mockResolvedValue(undefined),
    loadSession: jest.fn().mockResolvedValue(null),
    clearSession: jest.fn().mockResolvedValue(undefined),
    isLiveState: jest.fn(
      (state) => state === 'Running' || state === 'Paused'
    ),
  },
}));

const mockService = runningLiveStatusService as jest.Mocked<typeof runningLiveStatusService>;

const createRecord = (id: number = 42): RunningRecord => ({
  id,
  distance: 0,
  steps: null,
  cadence: null,
  heartRate: null,
  calorie: 0,
  durationSec: 0,
  startTimestamp: 1735689600,
});

const buildProps = (overrides?: Partial<Parameters<typeof useRunningLiveStatus>[0]>) => ({
  runningState: RunningState.Stopped,
  currentRecord: null,
  startTime: null,
  pausedDuration: 0,
  distance: 0,
  elapsedTime: 0,
  stats: DEFAULT_RUNNING_STATS,
  startRunning: jest.fn().mockResolvedValue(createRecord()),
  pauseRunning: jest.fn(),
  resumeRunning: jest.fn(),
  endRunning: jest.fn().mockResolvedValue(null),
  resetRunning: jest.fn(),
  ...overrides,
});

describe('useRunningLiveStatus', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSessionCurrent.mockReturnValue(true);
    jest.spyOn(Date, 'now').mockReturnValue(1000);
    mockService.getPendingCommand.mockResolvedValue(null);
    mockService.loadSession.mockResolvedValue(null);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('never echoes a watch workout back as a second phone session', () => {
    renderHook(useRunningLiveStatus, { initialProps: buildProps({
      runningState: RunningState.Running, currentRecord: { ...createRecord(), source: 'APPLE_WATCH' },
    }) });
    expect(mockShowPhoneRun).not.toHaveBeenCalled();
  });

  it('mirrors accepted states and final totals on the watch without starting a second workout', () => {
    const record = createRecord();
    const props = buildProps({
      runningState: RunningState.Running, currentRecord: record, distance: 1234, elapsedTime: 345,
    });
    const { rerender } = renderHook(useRunningLiveStatus, { initialProps: props });
    expect(mockShowPhoneRun).toHaveBeenCalledWith(expect.objectContaining({
      ownerUserId: '1', state: 'running', distanceMeters: 1234, elapsedSec: 345,
    }), true);
    rerender({ ...props, runningState: RunningState.Paused });
    expect(mockShowPhoneRun).toHaveBeenLastCalledWith(expect.objectContaining({ state: 'paused' }), false);
    rerender({ ...props, runningState: RunningState.Finished,
      currentRecord: { ...record, distance: 1300, durationSec: 360, endTimestamp: 1735689960 } });
    expect(mockShowPhoneRun).toHaveBeenLastCalledWith(expect.objectContaining({
      state: 'finished', distanceMeters: 1300, elapsedSec: 360,
    }), false);
    rerender(buildProps());
    expect(mockShowPhoneRun).toHaveBeenCalledTimes(3);
  });

  it('refreshes watch totals without relaunching and stops sending on account change', () => {
    jest.useFakeTimers();
    try {
      const props = buildProps({ runningState: RunningState.Running, currentRecord: createRecord() });
      const { rerender, unmount } = renderHook(useRunningLiveStatus, { initialProps: props });
      rerender({ ...props, distance: 200, elapsedTime: 75 });
      act(() => { jest.advanceTimersByTime(5000); });
      expect(mockShowPhoneRun).toHaveBeenLastCalledWith(
        expect.objectContaining({ distanceMeters: 200, elapsedSec: 75 }), false
      );
      mockSessionCurrent.mockReturnValue(false);
      act(() => { jest.advanceTimersByTime(5000); });
      expect(mockShowPhoneRun).toHaveBeenCalledTimes(6);
      unmount();
    } finally {
      mockSessionCurrent.mockReturnValue(true);
      jest.useRealTimers();
    }
  });

  it.each(['pause', 'resume'] as const)('routes restored %s to the watch without closing a phone record', async action => {
    const props = buildProps();
    mockService.loadSession.mockResolvedValue({
      record: { ...createRecord(), watchSessionId: 'watch-id', source: 'WEAR_OS' }, ownerUserId: 1,
      state: 'running', startTime: 0, elapsedSec: 1, pausedDuration: 0, distanceMeters: 10,
      paceSecPerKm: null, updatedAtMs: 950,
    });
    mockService.getPendingCommand.mockResolvedValue({ action, id: 'abc', createdAtMs: 990, recordId: 42 });
    renderHook(() => useRunningLiveStatus(props));
    await act(async () => {});
    expect(mockCommand).toHaveBeenCalledWith(expect.objectContaining({ action, sessionId: 'watch-id' }));
    expect(props.endRunning).not.toHaveBeenCalled();
  });

  it('starts native live status after startRunning succeeds', async () => {
    jest.mocked(Date.now).mockReturnValue(1735689600000);
    const props = buildProps();
    const countdown = jest.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useRunningLiveStatus(props));

    await act(async () => {
      const record = await result.current.startRunning(undefined, countdown);
      expect(record.id).toBe(42);
    });

    expect(props.startRunning).toHaveBeenCalledTimes(1);
    expect(props.startRunning).toHaveBeenCalledWith(undefined, countdown);
    expect(mockService.startLiveStatus).toHaveBeenCalledWith(
      expect.objectContaining({
        recordId: 42,
        state: 'running',
        startedAtMs: 1735689600000,
        elapsedSec: 0,
      })
    );
    expect(mockService.persistSession).toHaveBeenCalledTimes(1);
  });

  it.each([
    { currentId: 42, expectedMeters: 12 },
    { currentId: 41, expectedMeters: 0 },
  ])(
    'keeps GPS start time across a delayed response with record $currentId on screen',
    async ({ currentId, expectedMeters }) => {
      const record = { ...createRecord(), startTimestamp: 1735689600.125 };
      jest.mocked(Date.now).mockReturnValue(1735689605825);
      const props = buildProps({
        currentRecord: { ...record, id: currentId },
        distance: 12,
        startRunning: jest.fn().mockResolvedValue(record),
      });
      const { result } = renderHook(() => useRunningLiveStatus(props));

      await act(async () => {
        await result.current.startRunning();
      });

      const metrics = { elapsedSec: 5, distanceMeters: expectedMeters };
      expect(mockService.startLiveStatus).toHaveBeenCalledWith(
        expect.objectContaining({ ...metrics, startedAtMs: 1735689600125 }),
      );
      expect(mockService.persistSession).toHaveBeenCalledWith(
        expect.objectContaining({ ...metrics, startTime: 1735689600125 }),
      );
    },
  );

  it('throttles metric updates but sends state changes immediately', async () => {
    const record = createRecord();
    const { rerender } = renderHook((props: Parameters<typeof useRunningLiveStatus>[0]) => useRunningLiveStatus(props), {
      initialProps: buildProps({
        runningState: RunningState.Running,
        currentRecord: record,
        startTime: 1000,
        distance: 100,
        elapsedTime: 30,
      }),
    });

    await act(async () => undefined);
    expect(mockService.startLiveStatus).toHaveBeenCalledTimes(1);

    jest.spyOn(Date, 'now').mockReturnValue(2000);
    rerender(
      buildProps({
        runningState: RunningState.Running,
        currentRecord: record,
        startTime: 1000,
        distance: 120,
        elapsedTime: 32,
      })
    );
    await act(async () => undefined);
    expect(mockService.updateLiveStatus).not.toHaveBeenCalled();

    jest.spyOn(Date, 'now').mockReturnValue(2500);
    rerender(
      buildProps({
        runningState: RunningState.Paused,
        currentRecord: record,
        startTime: 1000,
        distance: 120,
        elapsedTime: 32,
      })
    );
    await act(async () => undefined);
    expect(mockService.updateLiveStatus).toHaveBeenCalledWith(
      expect.objectContaining({ state: 'paused' })
    );
  });

  it.each(['pause', 'resume', 'stop'] as const)('ignores an earlier run’s %s command', async (action) => {
    const props = buildProps({
      runningState: action === 'resume' ? RunningState.Paused : RunningState.Running,
      currentRecord: createRecord(42),
    });
    const { result } = renderHook(() => useRunningLiveStatus(props));
    await act(async () => undefined);
    await act(async () => {
      await result.current.drainPendingCommand({ id: 'old', recordId: 41, action, createdAtMs: 1000 });
    });
    expect(props.endRunning).not.toHaveBeenCalled();
    expect(props.pauseRunning).not.toHaveBeenCalled();
    expect(props.resumeRunning).not.toHaveBeenCalled();
    expect(mockService.clearPendingCommand).toHaveBeenCalledWith('old');
  });

  it('discards an untargeted legacy stop without ending the current run', async () => {
    const props = buildProps({
      runningState: RunningState.Running,
      currentRecord: createRecord(),
    });
    const { result } = renderHook(() => useRunningLiveStatus(props));
    await act(async () => undefined);
    await act(async () => {
      await result.current.drainPendingCommand({ id: 'legacy', action: 'stop', createdAtMs: 1000 });
    });
    expect(props.endRunning).not.toHaveBeenCalled();
    expect(mockService.clearPendingCommand).toHaveBeenCalledWith('legacy');
  });

  it('deduplicates repeated native pause commands', async () => {
    const props = buildProps({
      runningState: RunningState.Running,
      currentRecord: createRecord(),
    });
    const { result } = renderHook(() => useRunningLiveStatus(props));
    const command = { id: 'command-1', recordId: 42, action: 'pause' as const, createdAtMs: 1000 };

    await act(async () => {
      await result.current.drainPendingCommand(command);
      await result.current.drainPendingCommand(command);
    });

    expect(props.pauseRunning).toHaveBeenCalledTimes(1);
    expect(mockService.clearPendingCommand).toHaveBeenCalledWith('command-1');
  });

  it.each(['phone', 'lock screen'] as const)(
    'does not publish or persist a rejected resume from the %s',
    async (source) => {
      const props = buildProps({
        runningState: RunningState.Paused,
        currentRecord: { ...createRecord(), endTimestamp: 1735689720 },
        resumeRunning: jest.fn().mockReturnValue(false),
      });
      const { result } = renderHook(() => useRunningLiveStatus(props));
      await act(async () => undefined);
      mockService.updateLiveStatus.mockClear();
      mockService.persistSession.mockClear();

      await act(async () => {
        if (source === 'phone') {
          result.current.resumeRunning();
        } else {
          await result.current.drainPendingCommand({
            id: 'retry-resume',
            recordId: 42,
            action: 'resume',
            createdAtMs: 1000,
          });
        }
      });

      expect(props.resumeRunning).toHaveBeenCalledTimes(1);
      expect(mockService.updateLiveStatus).not.toHaveBeenCalled();
      expect(mockService.persistSession).not.toHaveBeenCalled();
      if (source === 'lock screen') {
        expect(mockService.clearPendingCommand).toHaveBeenCalledWith('retry-resume');
      }
    },
  );

  it('publishes and persists a successful lock screen resume', async () => {
    const { result } = renderHook(() =>
      useRunningLiveStatus(
        buildProps({
          runningState: RunningState.Paused,
          currentRecord: createRecord(),
          resumeRunning: jest.fn().mockReturnValue(true),
        }),
      ),
    );
    await act(async () => undefined);
    mockService.updateLiveStatus.mockClear();
    mockService.persistSession.mockClear();

    await act(async () => {
      await result.current.drainPendingCommand({
        id: 'resume-success',
        recordId: 42,
        action: 'resume',
        createdAtMs: 1000,
      });
    });

    expect(mockService.updateLiveStatus).toHaveBeenCalledWith(
      expect.objectContaining({ state: 'running' }),
    );
    expect(mockService.persistSession).toHaveBeenCalledWith(
      expect.objectContaining({ state: 'running' }),
    );
  });

  const pausedSnapshot = (recordId: number) => ({
    record: createRecord(recordId),
    ownerUserId: 1,
    state: 'paused' as const,
    startTime: 1735689600000,
    elapsedSec: 480,
    pausedDuration: 0,
    distanceMeters: 1500,
    paceSecPerKm: 320,
    updatedAtMs: 1735690080000,
  });

  it.each(['stop', 'open'] as const)('never ends a current phone or watch run on a native %s', async (action) => {
    const props = buildProps({ runningState: RunningState.Running, currentRecord: createRecord() });
    const { result, rerender } = renderHook(useRunningLiveStatus, { initialProps: props });
    const issue = (id: string) => result.current.drainPendingCommand({ id, action, recordId: 42, createdAtMs: 990 });
    await act(async () => undefined);
    await act(async () => { await issue('phone'); });
    rerender({ ...props, currentRecord: { ...createRecord(), source: 'APPLE_WATCH', watchSessionId: 'watch' } });
    await act(async () => { await issue('watch'); });
    expect(props.endRunning).not.toHaveBeenCalled();
    expect(mockCommand).not.toHaveBeenCalled();
    expect(mockService.clearPendingCommand).toHaveBeenCalledWith('watch');
    expect(result.current.finishRestoredRun).toBeUndefined();
  });

  it.each(['open', 'stop'] as const)('does not forward a restored %s to a watch', async (action) => {
    const props = buildProps();
    mockService.loadSession.mockResolvedValue({
      ...pausedSnapshot(42),
      record: { ...createRecord(), watchSessionId: 'watch-id', source: 'WEAR_OS' },
    });
    mockService.getPendingCommand.mockResolvedValue({ action, id: 'watch', createdAtMs: 990, recordId: 42 });
    const { result } = renderHook(() => useRunningLiveStatus(props));
    await act(async () => undefined);
    expect(mockCommand).not.toHaveBeenCalled();
    expect(props.endRunning).not.toHaveBeenCalled();
    expect(result.current.finishRestoredRun).toBeUndefined();
    expect(mockService.clearPendingCommand).toHaveBeenCalledWith('watch');
  });

  it.each([['running', 600], ['paused', 480]] as const)('finishes a restored %s run only at explicit confirmation', async (state, elapsedTime) => {
    const restoredRecord = createRecord(77);
    jest.mocked(Date.now).mockReturnValue(1735690200000);
    mockService.loadSession.mockResolvedValue({
      record: restoredRecord,
      ownerUserId: 1,
      state,
      startTime: 1735689600000,
      pausedDuration: 0,
      distanceMeters: 1500,
      elapsedSec: 480,
      paceSecPerKm: 320,
      updatedAtMs: 1735690080000,
    });
    const props = buildProps({
      runningState: RunningState.Stopped,
      currentRecord: null,
    });
    const { result } = renderHook(() => useRunningLiveStatus(props));

    await act(async () => undefined);
    await act(async () => {
      await result.current.drainPendingCommand({
        id: 'open-1',
        recordId: 77,
        action: 'open',
        createdAtMs: 1735690110000,
      });
    });

    expect(router.navigate).toHaveBeenCalledWith('/(tabs)/running');
    expect(props.endRunning).not.toHaveBeenCalled();
    expect(mockService.clearSession).not.toHaveBeenCalled();
    await act(async () => { await result.current.finishRestoredRun?.(); });
    expect(props.endRunning).toHaveBeenCalledWith({
      currentRecord: restoredRecord,
      elapsedTime,
      distance: 1500,
      session: { userId: 1, generation: 0 },
    });
    expect(mockService.endLiveStatus).toHaveBeenCalled();
    expect(mockService.clearSession).toHaveBeenCalled();
    expect(result.current.finishRestoredRun).toBeUndefined();
  });

  const showRecovery = async () => {
    const props = buildProps();
    mockService.loadSession.mockResolvedValue(pausedSnapshot(77));
    mockService.getPendingCommand.mockResolvedValue({
      id: 'open',
      action: 'open',
      recordId: 77,
      createdAtMs: 990,
    });
    const { result } = renderHook(() => useRunningLiveStatus(props));
    await act(async () => undefined);
    const confirm = result.current.finishRestoredRun;
    if (!confirm) throw new Error('Expected a confirmation action');
    return { result, props, confirm };
  };

  it('preserves the snapshot and invalidates an already captured callback on dismissal', async () => {
    const { result, props, confirm } = await showRecovery();
    act(() => result.current.dismissRestoredRun?.());
    await act(async () => {
      await confirm();
    });
    expect(props.endRunning).not.toHaveBeenCalled();
    expect(mockService.clearSession).not.toHaveBeenCalled();
    expect(result.current.finishRestoredRun).toBeUndefined();
  });

  it('invalidates a confirmation when a new workout starts', async () => {
    const { result, props, confirm } = await showRecovery();
    await act(async () => {
      await result.current.startRunning();
      await confirm();
    });
    expect(props.endRunning).not.toHaveBeenCalled();
    expect(mockService.clearSession).not.toHaveBeenCalled();
    expect(result.current.finishRestoredRun).toBeUndefined();
  });

  it('does not close a recovered run after a session change', async () => {
    const { props, confirm } = await showRecovery();
    mockSessionCurrent.mockReturnValue(false);
    await act(async () => {
      await confirm();
    });
    expect(props.endRunning).not.toHaveBeenCalled();
    expect(mockService.clearSession).not.toHaveBeenCalled();
  });

  it('rechecks the saved workout before a delayed confirmation', async () => {
    const { props, confirm } = await showRecovery();
    mockService.loadSession.mockResolvedValue(pausedSnapshot(78));
    await act(async () => {
      await confirm();
    });
    expect(props.endRunning).not.toHaveBeenCalled();
    expect(mockService.clearSession).not.toHaveBeenCalled();
  });

  it('keeps the recovered workout available after a storage failure', async () => {
    const { result, props, confirm } = await showRecovery();
    jest.mocked(props.endRunning).mockRejectedValueOnce(new Error('No space'));
    await act(async () => {
      await expect(confirm()).rejects.toThrow('No space');
    });
    expect(mockService.clearSession).not.toHaveBeenCalled();
    await act(async () => {
      await result.current.finishRestoredRun?.();
    });
    expect(mockService.clearSession).toHaveBeenCalledTimes(1);
  });

  it.each([
    { ownerUserId: 2, recordId: 77 },
    { ownerUserId: 1, recordId: 78 },
  ])('ignores an open for a different persisted owner or run ($ownerUserId, $recordId)', async ({ ownerUserId, recordId }) => {
    mockService.loadSession.mockResolvedValue({
      record: createRecord(77),
      ownerUserId,
      state: 'running',
      startTime: 1735689600000,
      pausedDuration: 0,
      distanceMeters: 1500,
      elapsedSec: 480,
      paceSecPerKm: 320,
      updatedAtMs: 1735690080000,
    });
    const props = buildProps();
    const { result } = renderHook(() => useRunningLiveStatus(props));

    await act(async () => undefined);
    await act(async () => {
      await result.current.drainPendingCommand({
        id: 'other-user-open',
        recordId,
        action: 'open',
        createdAtMs: 1000,
      });
    });

    expect(props.endRunning).not.toHaveBeenCalled();
    expect(result.current.finishRestoredRun).toBeUndefined();
    expect(mockService.clearPendingCommand).toHaveBeenCalledWith('other-user-open');
  });
});
