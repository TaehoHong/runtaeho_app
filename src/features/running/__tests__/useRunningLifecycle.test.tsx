import AsyncStorage from '@react-native-async-storage/async-storage';
import { offlineStorageService } from '../services/OfflineStorageService';
import { act, renderHook } from '@testing-library/react-native';
import type { MutableRefObject } from 'react';
import { RunningState, useAppStore } from '~/stores/app/appStore';
import { resetAllStores } from '~/test-utils/resetState';
import { useRunningLifecycle } from '~/features/running/hooks/tracking/useRunningLifecycle';
import { DEFAULT_RUNNING_STATS, type RunningStats } from '../models/RunningStats';
import type { UseRunningLifecycleProps } from '~/features/running/hooks/tracking/types';
import type { RunningRecord, RunningRecordItem } from '~/features/running/models';
import { useUserStore } from '~/stores/user/userStore';

const mockCheckRequiredPermissions = jest.fn();
const mockStartRunningMutation = jest.fn();
const mockEndRunningMutation = jest.fn();
const mockUpdateRecordMutation = jest.fn();
const mockPedometerStartTracking = jest.fn();
const mockPedometerStopTracking = jest.fn();
const mockPedometerGetCurrentSteps = jest.fn();
const mockPedometerGetCurrentCadence = jest.fn();
const mockPedometerGetCadenceSnapshot = jest.fn();
const mockPedometerGetFinalCadence = jest.fn();
const mockBackgroundClearData = jest.fn();
const mockBackgroundStopTracking = jest.fn();
const mockBackgroundPauseTracking = jest.fn();
const mockBackgroundResumeTracking = jest.fn();
const mockLocationStopTracking = jest.fn();
const mockLocationPauseTracking = jest.fn();
const mockLocationResumeTracking = jest.fn();
const mockSaveRunningRecordItems = jest.fn();

jest.mock('~/services/PermissionManager', () => ({
  permissionManager: {
    requestForRunning: (...args: unknown[]) => mockCheckRequiredPermissions(...args),
    getMissingPermissionsMessage: () => 'Required permissions missing',
  },
}));

jest.mock('~/features/auth/services/activityLog', () => ({ reportActivityLog: jest.fn() }));

jest.mock('~/features/running/queries/runningQueries', () => ({
  useStartRunning: () => ({
    mutateAsync: (...args: unknown[]) => mockStartRunningMutation(...args),
    isPending: false,
  }),
  useEndRunning: () => ({
    mutateAsync: (...args: unknown[]) => mockEndRunningMutation(...args),
    isPending: false,
  }),
  useUpdateRunningRecord: () => ({
    mutateAsync: (...args: unknown[]) => mockUpdateRecordMutation(...args),
    isPending: false,
  }),
}));

jest.mock('~/features/running/api/runningApi', () => ({
  runningService: {
    saveRunningRecordItems: (...args: unknown[]) => mockSaveRunningRecordItems(...args),
  },
}));

jest.mock('~/features/running/services/sensors/PedometerService', () => ({
  pedometerService: {
    startTracking: (...args: unknown[]) => mockPedometerStartTracking(...args),
    stopTracking: (...args: unknown[]) => mockPedometerStopTracking(...args),
    pauseTracking: jest.fn(),
    resumeTracking: jest.fn(),
    getCurrentSteps: (...args: unknown[]) => mockPedometerGetCurrentSteps(...args),
    getCurrentCadence: (...args: unknown[]) => mockPedometerGetCurrentCadence(...args),
    getCadenceSnapshot: (...args: unknown[]) => mockPedometerGetCadenceSnapshot(...args),
    getFinalCadence: (...args: unknown[]) => mockPedometerGetFinalCadence(...args),
  },
}));

jest.mock('~/features/running/services/BackgroundTaskService', () => ({
  backgroundTaskService: {
    clearBackgroundData: (...args: unknown[]) => mockBackgroundClearData(...args),
    stopBackgroundTracking: (...args: unknown[]) => mockBackgroundStopTracking(...args),
    pauseBackgroundTracking: (...args: unknown[]) => mockBackgroundPauseTracking(...args),
    resumeBackgroundTracking: (...args: unknown[]) => mockBackgroundResumeTracking(...args),
  },
}));

jest.mock('~/features/running/services/LocationService', () => ({
  locationService: {
    stopTracking: (...args: unknown[]) => mockLocationStopTracking(...args),
    pauseTracking: (...args: unknown[]) => mockLocationPauseTracking(...args),
    resumeTracking: (...args: unknown[]) => mockLocationResumeTracking(...args),
  },
}));

const createStatsRef = (): MutableRefObject<RunningStats> => ({
  current: {
    ...DEFAULT_RUNNING_STATS,
    bpm: 145,
    cadence: 168,
    calories: 250,
    speed: 11.5,
  },
});

const createRunningRecord = (id: number): RunningRecord => ({
  id,
  distance: 0,
  steps: null,
  cadence: null,
  heartRate: null,
  calorie: 0,
  durationSec: 0,
  startTimestamp: 1735689600,
});

const buildHookProps = (overrides?: {
  stopGpsDistance?: number;
  segmentItems?: RunningRecordItem[];
  paceSnapshots?: { timestamp: number; distance: number }[];
  pauseGpsTracking?: () => void;
  resumeGpsTracking?: () => void;
}) => {
  const prepareGpsTracking = jest.fn(async () => Date.now());
  const startGpsTracking = jest.fn().mockResolvedValue(undefined);
  const stopGpsTracking = jest
    .fn()
    .mockResolvedValue({ distance: overrides?.stopGpsDistance ?? 5, locations: [] as never[] });
  const pauseGpsTracking = overrides?.pauseGpsTracking ?? jest.fn();
  const resumeGpsTracking = overrides?.resumeGpsTracking ?? jest.fn();
  const resetGpsTracking = jest.fn();
  const resetStats = jest.fn();
  const setStats = jest.fn();
  const initializeSegmentTracking = jest.fn();
  const finalizeCurrentSegment = jest.fn();
  const resetSegments = jest.fn();

  const props: UseRunningLifecycleProps = {
    statsRef: createStatsRef(),
    segmentItemsRef: { current: overrides?.segmentItems ?? ([] as RunningRecordItem[]) },
    paceSnapshotsRef: { current: overrides?.paceSnapshots ?? [] },
    prepareGpsTracking,
    startGpsTracking,
    stopGpsTracking,
    pauseGpsTracking,
    resumeGpsTracking,
    resetGpsTracking,
    resetStats,
    setStats,
    initializeSegmentTracking,
    finalizeCurrentSegment,
    resetSegments,
    distance: 0,
    elapsedTime: 120,
    stats: {
      ...DEFAULT_RUNNING_STATS,
      bpm: 145,
      cadence: 168,
      calories: 250,
      speed: 11.5,
    },
    currentSegmentItems: [],
  };

  return {
    props,
    mocks: {
      prepareGpsTracking,
      startGpsTracking,
      stopGpsTracking,
      pauseGpsTracking,
      resumeGpsTracking,
      resetGpsTracking,
      resetStats,
      setStats,
      initializeSegmentTracking,
      finalizeCurrentSegment,
      resetSegments,
    },
  };
};

describe('useRunningLifecycle', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
    resetAllStores();
    useUserStore.setState({ currentUser: { id: 7, nickname: 'runner', userAccounts: [], level: 1, createdAt: new Date(0) } });
    useAppStore.getState().setRunningState(RunningState.Stopped);
    mockPedometerGetCurrentSteps.mockReturnValue(0);
    mockPedometerGetCurrentCadence.mockReturnValue(0);
    mockPedometerGetCadenceSnapshot.mockReturnValue({
      cadence: 0,
      isMeasured: false,
    });
    mockPedometerGetFinalCadence.mockReturnValue(0);
    mockBackgroundClearData.mockResolvedValue(undefined);
    mockBackgroundStopTracking.mockResolvedValue(undefined);
    mockBackgroundPauseTracking.mockResolvedValue(undefined);
    mockBackgroundResumeTracking.mockResolvedValue(undefined);
    mockPedometerStartTracking.mockResolvedValue(undefined);
    mockSaveRunningRecordItems.mockResolvedValue(undefined);
  });

  it('RUN-LIFE-001 starts running with permissions, GPS, and segment initialization', async () => {
    const record = createRunningRecord(101);
    mockCheckRequiredPermissions.mockResolvedValue({
      canStartRunning: true,
      hasAllPermissions: true,
      location: true,
      motion: true,
    });
    mockStartRunningMutation.mockResolvedValue(record);

    const { props, mocks } = buildHookProps();
    const { result } = renderHook(() => useRunningLifecycle(props));

    await act(async () => {
      const startedRecord = await result.current.startRunning();
      expect(startedRecord.id).toBe(101);
    });
    expect(mocks.startGpsTracking).toHaveBeenCalledWith(101);
    expect(mocks.resetStats).toHaveBeenCalledTimes(1);
    expect(mocks.initializeSegmentTracking).toHaveBeenCalledTimes(1);
    expect(useAppStore.getState().runningState).toBe(RunningState.Running);
    expect(mockLocationStopTracking).not.toHaveBeenCalled();
  });

  it('does not start a record when the start screen loses focus during the permission check', async () => {
    let grantPermissions!: (permissions: { canStartRunning: boolean }) => void;
    mockCheckRequiredPermissions.mockImplementationOnce(
      () => new Promise(resolve => { grantPermissions = resolve; }),
    );
    mockStartRunningMutation.mockResolvedValue(createRunningRecord(101));
    const { props, mocks } = buildHookProps();
    const { result } = renderHook(() => useRunningLifecycle(props));
    let isFocused = true;
    let start!: Promise<unknown>;

    await act(async () => {
      start = result.current.startRunning(() => isFocused);
      void start.catch(() => undefined);
    });

    expect(mockCheckRequiredPermissions).toHaveBeenCalledTimes(1);
    isFocused = false;
    await act(async () => {
      grantPermissions({ canStartRunning: true });
      await start.catch(() => undefined);
    });

    expect(mockStartRunningMutation).not.toHaveBeenCalled();
    await expect(start).rejects.toThrow('Running start cancelled');
    expect(mocks.startGpsTracking).not.toHaveBeenCalled();
    expect(useAppStore.getState().runningState).toBe(RunningState.Stopped);
  });

  it.each(['START', 'GPS', 'pedometer'] as const)(
    'cancels on blur during %s and leaves the next start usable',
    async (stage) => {
      let focused = true;
      const blur = async () => { focused = false; return createRunningRecord(101); };
      const { props, mocks } = buildHookProps();
      mockCheckRequiredPermissions.mockResolvedValue({ canStartRunning: true });
      mockStartRunningMutation.mockResolvedValue(createRunningRecord(102));
      const pending = { START: mockStartRunningMutation, GPS: mocks.startGpsTracking, pedometer: mockPedometerStartTracking };
      pending[stage].mockImplementationOnce(blur);
      const { result } = renderHook(() => useRunningLifecycle(props));
      await act(async () => {
        await expect(result.current.startRunning(() => focused)).rejects.toMatchObject({ reason: 'cancelled' });
      });
      expect(result.current.runningState).toBe(RunningState.Stopped);
      expect(result.current.currentRecord).toBeNull();
      expect(mocks.resetGpsTracking).toHaveBeenCalledTimes(1);
      expect(mockPedometerStopTracking).toHaveBeenCalledTimes(stage === 'START' ? 0 : 1);
      await act(async () => { await result.current.startRunning(() => true); });
      expect(result.current.runningState).toBe(RunningState.Running);
      expect(result.current.currentRecord?.id).toBe(102);
    },
  );

  it('offers permission recovery when a native permission check fails', async () => {
    mockCheckRequiredPermissions.mockRejectedValueOnce(new Error('native unavailable'));
    const { props, mocks } = buildHookProps();
    const { result } = renderHook(() => useRunningLifecycle(props));
    await act(async () => {
      await expect(result.current.startRunning()).rejects.toMatchObject({ reason: 'permission' });
    });
    expect(mockStartRunningMutation).not.toHaveBeenCalled();
    expect(mocks.startGpsTracking).not.toHaveBeenCalled();
  });

  it('rejects missing motion permission without starting GPS', async () => {
    const record = createRunningRecord(102);
    mockCheckRequiredPermissions.mockResolvedValue({
      canStartRunning: false,
      hasAllPermissions: false,
      location: true,
      motion: false,
    });
    mockStartRunningMutation.mockResolvedValue(record);
    mockPedometerStartTracking.mockRejectedValue(new Error('pedometer-unavailable'));

    const { props, mocks } = buildHookProps();
    const { result } = renderHook(() => useRunningLifecycle(props));

    await act(async () => {
      await expect(result.current.startRunning()).rejects.toThrow('Required permissions missing');
    });

    expect(mocks.startGpsTracking).not.toHaveBeenCalled();
    expect(mocks.resetStats).not.toHaveBeenCalled();
    expect(mocks.resetGpsTracking).not.toHaveBeenCalled();
    expect(mockPedometerStopTracking).not.toHaveBeenCalled();
    expect(useAppStore.getState().runningState).toBe(RunningState.Stopped);
  });

  it('rejects sensor startup failure and returns to Stopped after GPS cleanup', async () => {
    mockCheckRequiredPermissions.mockResolvedValue({ canStartRunning: true, hasAllPermissions: true });
    mockStartRunningMutation.mockResolvedValue(createRunningRecord(102));
    mockPedometerStartTracking.mockRejectedValue(new Error('pedometer-unavailable'));
    const { props, mocks } = buildHookProps();
    const { result } = renderHook(() => useRunningLifecycle(props));
    await act(async () => {
      await expect(result.current.startRunning()).rejects.toThrow('pedometer-unavailable');
    });
    expect(mocks.prepareGpsTracking).toHaveBeenCalledTimes(1);
    expect(mocks.startGpsTracking).not.toHaveBeenCalled();
    expect(mocks.resetGpsTracking).toHaveBeenCalledTimes(1);
    expect(mockPedometerStopTracking).toHaveBeenCalledTimes(1);
    expect(mocks.resetStats).not.toHaveBeenCalled();
    expect(useAppStore.getState().runningState).toBe(RunningState.Stopped);
    expect(result.current.currentRecord).toBeNull();
  });

  it('rejects denied location permission without touching sensors it never opened', async () => {
    mockCheckRequiredPermissions.mockResolvedValue({
      canStartRunning: false,
      hasAllPermissions: false,
      location: false,
      motion: true,
    });

    const { props, mocks } = buildHookProps();
    const { result } = renderHook(() => useRunningLifecycle(props));

    await act(async () => {
      await expect(result.current.startRunning()).rejects.toThrow('Required permissions missing');
    });
    expect(mockStartRunningMutation).not.toHaveBeenCalled();
    expect(mocks.startGpsTracking).not.toHaveBeenCalled();
    expect(mocks.resetGpsTracking).not.toHaveBeenCalled();
    expect(mockPedometerStopTracking).not.toHaveBeenCalled();
    expect(useAppStore.getState().runningState).toBe(RunningState.Stopped);
  });

  it('pauses and resumes running with pause duration accumulation', async () => {
    const dateNowSpy = jest
      .spyOn(Date, 'now')
      .mockReturnValueOnce(1000)
      .mockReturnValueOnce(7000);

    const { props, mocks } = buildHookProps();
    const { result } = renderHook(() => useRunningLifecycle(props));

    act(() => {
      result.current.pauseRunning();
    });

    expect(mocks.pauseGpsTracking).toHaveBeenCalledTimes(1);
    expect(useAppStore.getState().runningState).toBe(RunningState.Paused);

    act(() => {
      result.current.resumeRunning();
    });

    expect(result.current.pausedDuration).toBe(6);
    expect(mocks.resumeGpsTracking).toHaveBeenCalledTimes(1);
    expect(useAppStore.getState().runningState).toBe(RunningState.Running);
    dateNowSpy.mockRestore();
  });

  it('delegates to injected background tracking pause and resume callbacks', () => {
    const dateNowSpy = jest
      .spyOn(Date, 'now')
      .mockReturnValueOnce(1000)
      .mockReturnValueOnce(5000);

    const { props, mocks } = buildHookProps({
      pauseGpsTracking: mockBackgroundPauseTracking,
      resumeGpsTracking: mockBackgroundResumeTracking,
    });
    const { result } = renderHook(() => useRunningLifecycle(props));

    act(() => {
      result.current.pauseRunning();
    });

    expect(mocks.pauseGpsTracking).toHaveBeenCalledTimes(1);
    expect(mockLocationPauseTracking).not.toHaveBeenCalled();
    expect(useAppStore.getState().runningState).toBe(RunningState.Paused);

    act(() => {
      result.current.resumeRunning();
    });

    expect(mocks.resumeGpsTracking).toHaveBeenCalledTimes(1);
    expect(mockLocationResumeTracking).not.toHaveBeenCalled();
    expect(useAppStore.getState().runningState).toBe(RunningState.Running);

    dateNowSpy.mockRestore();
  });

  it('RUN-LIFE-003 skips end API call when final distance is below 10 meters', async () => {
    const record = createRunningRecord(202);
    mockCheckRequiredPermissions.mockResolvedValue({
      canStartRunning: true,
      hasAllPermissions: true,
      location: true,
      motion: true,
    });
    mockStartRunningMutation.mockResolvedValue(record);

    const { props, mocks } = buildHookProps();
    const { result } = renderHook(() => useRunningLifecycle(props));

    await act(async () => {
      await result.current.startRunning();
    });

    let endResult: unknown = undefined;
    await act(async () => {
      endResult = await result.current.endRunning();
    });

    expect(endResult).toBeNull();
    expect(mocks.finalizeCurrentSegment).toHaveBeenCalledTimes(1);
    expect(mocks.stopGpsTracking).toHaveBeenCalledTimes(1);
    expect(mockEndRunningMutation).not.toHaveBeenCalled();
    expect(mockSaveRunningRecordItems).not.toHaveBeenCalled();
    expect(await offlineStorageService.getPendingCount()).toBe(0);
    expect(mockBackgroundClearData).toHaveBeenCalledTimes(1);
    expect(useAppStore.getState().runningState).toBe(RunningState.Finished);
  });

  it('ends running via API and uploads segment items when distance is sufficient', async () => {
    const record = createRunningRecord(303);
    const segmentItem: RunningRecordItem = {
      id: 1,
      distance: 20,
      cadence: 170,
      heartRate: 150,
      calories: 15,
      orderIndex: 0,
      durationSec: 12,
      startTimestamp: 1735689600,
      locations: [
        {
          latitude: 37.5,
          longitude: 127.0,
          timestamp: new Date('2025-01-01T00:00:00.000Z'),
          speed: 3.2,
          altitude: 20,
          accuracy: 5,
        },
      ],
      isUploaded: false,
    };

    mockCheckRequiredPermissions.mockResolvedValue({
      canStartRunning: true,
      hasAllPermissions: true,
      location: true,
      motion: true,
    });
    mockStartRunningMutation.mockResolvedValue(record);
    mockEndRunningMutation.mockResolvedValue({
      id: 303,
      distance: 120,
      cadence: 170,
      heartRate: 150,
      calorie: 100,
      durationSec: 120,
      point: 10,
    });

    const { props, mocks } = buildHookProps({
      stopGpsDistance: 120,
      segmentItems: [segmentItem],
    });
    const { result } = renderHook(() => useRunningLifecycle(props));

    await act(async () => {
      await result.current.startRunning();
    });

    let endResult: unknown;
    await act(async () => {
      endResult = await result.current.endRunning();
    });

    expect((endResult as { id: number }).id).toBe(303);
    expect(mockEndRunningMutation).toHaveBeenCalledTimes(1);
    expect(mockSaveRunningRecordItems).toHaveBeenCalledTimes(1);
    expect(await offlineStorageService.getPendingCount()).toBe(0);
    expect(mockBackgroundClearData).toHaveBeenCalledTimes(1);
    expect(useAppStore.getState().runningState).toBe(RunningState.Finished);
    expect(mocks.finalizeCurrentSegment).toHaveBeenCalledTimes(1);
  });

  it('RUN-LIFE-002 falls back to offline upload when end API fails', async () => {
    const record = createRunningRecord(404);
    mockCheckRequiredPermissions.mockResolvedValue({
      canStartRunning: true,
      hasAllPermissions: true,
      location: true,
      motion: true,
    });
    mockStartRunningMutation.mockResolvedValue(record);
    mockEndRunningMutation.mockRejectedValue(new Error('end-api-failed'));

    const { props } = buildHookProps({ stopGpsDistance: 80 });
    const { result } = renderHook(() => useRunningLifecycle(props));

    await act(async () => {
      await result.current.startRunning();
    });

    await act(async () => {
      const endResult = await result.current.endRunning();
      expect(endResult).toBeNull();
    });

    expect(await offlineStorageService.getPendingCount()).toBe(1);
    expect(useAppStore.getState().runningState).toBe(RunningState.Finished);
    expect(mockSaveRunningRecordItems).not.toHaveBeenCalled();
  });

  it('uses cadence=0 when pedometer cadence is not measured', async () => {
    const record = createRunningRecord(505);
    mockCheckRequiredPermissions.mockResolvedValue({
      canStartRunning: true,
      hasAllPermissions: true,
      location: true,
      motion: true,
    });
    mockStartRunningMutation.mockResolvedValue(record);
    mockPedometerGetCurrentSteps.mockReturnValue(3);
    mockPedometerGetCadenceSnapshot.mockReturnValue({
      cadence: 0,
      isMeasured: false,
    });
    mockPedometerGetFinalCadence.mockReturnValue(0);
    mockEndRunningMutation.mockResolvedValue({
      id: 505,
      distance: 80,
      cadence: 0,
      heartRate: 120,
      calorie: 20,
      durationSec: 120,
      point: 0,
    });

    const { props } = buildHookProps({ stopGpsDistance: 80 });
    const { result } = renderHook(() => useRunningLifecycle(props));

    await act(async () => {
      await result.current.startRunning();
    });

    await act(async () => {
      await result.current.endRunning();
    });

    expect(mockEndRunningMutation).toHaveBeenCalledTimes(1);
    expect(mockEndRunningMutation).toHaveBeenCalledWith(
      expect.objectContaining({
        cadence: 0,
      }),
      expect.objectContaining({ generation: expect.any(Number), userId: 7 })
    );
  });

  it('keeps last measured cadence for upload when current snapshot is stale', async () => {
    const record = createRunningRecord(506);
    mockCheckRequiredPermissions.mockResolvedValue({
      canStartRunning: true,
      hasAllPermissions: true,
      location: true,
      motion: true,
    });
    mockStartRunningMutation.mockResolvedValue(record);
    mockPedometerGetCurrentSteps.mockReturnValue(12);
    mockPedometerGetCadenceSnapshot.mockReturnValue({
      cadence: 0,
      isMeasured: false,
    });
    mockPedometerGetFinalCadence.mockReturnValue(172);
    mockEndRunningMutation.mockResolvedValue({
      id: 506,
      distance: 90,
      cadence: 172,
      heartRate: 120,
      calorie: 20,
      durationSec: 120,
      point: 0,
    });

    const { props } = buildHookProps({ stopGpsDistance: 90 });
    const { result } = renderHook(() => useRunningLifecycle(props));

    await act(async () => {
      await result.current.startRunning();
    });

    await act(async () => {
      await result.current.endRunning();
    });

    expect(mockEndRunningMutation).toHaveBeenCalledTimes(1);
    expect(mockEndRunningMutation).toHaveBeenCalledWith(
      expect.objectContaining({
        cadence: 172,
      }),
      expect.objectContaining({ generation: expect.any(Number), userId: 7 })
    );
  });

  it('throws and runs cleanup when stopGpsTracking fails during endRunning', async () => {
    const record = createRunningRecord(505);
    mockCheckRequiredPermissions.mockResolvedValue({
      canStartRunning: true,
      hasAllPermissions: true,
      location: true,
      motion: true,
    });
    mockStartRunningMutation.mockResolvedValue(record);

    const { props, mocks } = buildHookProps();
    props.stopGpsTracking = jest.fn().mockRejectedValue(new Error('stop-gps-failed'));
    const { result } = renderHook(() => useRunningLifecycle(props));

    await act(async () => {
      await result.current.startRunning();
    });

    await act(async () => {
      await expect(result.current.endRunning()).rejects.toThrow('stop-gps-failed');
    });
    expect(mocks.pauseGpsTracking).toHaveBeenCalledTimes(1);
    expect(useAppStore.getState().runningState).toBe(RunningState.Paused);
    expect(mockPedometerStopTracking).toHaveBeenCalled();
  });

  it('updates current record and catches update errors without throwing', async () => {
    const record = createRunningRecord(606);
    mockCheckRequiredPermissions.mockResolvedValue({
      canStartRunning: true,
      hasAllPermissions: true,
      location: true,
      motion: true,
    });
    mockStartRunningMutation.mockResolvedValue(record);
    mockUpdateRecordMutation.mockResolvedValue(undefined);

    const { props } = buildHookProps({ stopGpsDistance: 30 });
    props.distance = 30;
    const { result } = renderHook(() => useRunningLifecycle(props));

    await act(async () => {
      await result.current.startRunning();
    });

    await act(async () => {
      await result.current.updateCurrentRecord();
    });

    expect(mockUpdateRecordMutation).toHaveBeenCalledTimes(1);

    mockUpdateRecordMutation.mockRejectedValueOnce(new Error('update-failed'));
    await act(async () => {
      await result.current.updateCurrentRecord();
    });
    expect(mockUpdateRecordMutation).toHaveBeenCalledTimes(2);
  });

  it('resets running state, refs, and executes reset callbacks', async () => {
    const record = createRunningRecord(707);
    mockCheckRequiredPermissions.mockResolvedValue({
      canStartRunning: true,
      hasAllPermissions: true,
      location: true,
      motion: true,
    });
    mockStartRunningMutation.mockResolvedValue(record);

    const { props, mocks } = buildHookProps({
      paceSnapshots: [{ timestamp: 1, distance: 1 }],
    });
    const { result } = renderHook(() => useRunningLifecycle(props));

    await act(async () => {
      await result.current.startRunning();
    });

    act(() => {
      result.current.resetRunning();
    });

    expect(result.current.currentRecord).toBeNull();
    expect(useAppStore.getState().runningState).toBe(RunningState.Stopped);
    expect(props.paceSnapshotsRef.current).toEqual([]);
    expect(mocks.resetStats).toHaveBeenCalled();
    expect(mocks.resetSegments).toHaveBeenCalled();
  });

  it('applies pedometer cadence to stats updater while running', async () => {
    const record = createRunningRecord(808);
    mockCheckRequiredPermissions.mockResolvedValue({
      canStartRunning: true,
      hasAllPermissions: true,
      location: true,
      motion: true,
    });
    mockStartRunningMutation.mockResolvedValue(record);
    mockPedometerStartTracking.mockImplementation(async (callback) => {
      callback({ steps: 10, cadence: 176 });
    });

    const { props, mocks } = buildHookProps();
    const { result } = renderHook(() => useRunningLifecycle(props));

    await act(async () => {
      await result.current.startRunning();
    });

    expect(mocks.setStats).toHaveBeenCalledTimes(1);
    const updater = mocks.setStats.mock.calls[0]?.[0] as
      | ((prev: RunningStats) => RunningStats)
      | undefined;
    expect(typeof updater).toBe('function');
    const updated = updater?.(props.statsRef.current as RunningStats);
    expect(updated?.cadence).toBe(176);
  });
});
