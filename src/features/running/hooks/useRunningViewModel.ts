import { pedometerService } from '../services/sensors/PedometerService';
/**
 * Running ViewModel (Orchestrator)
 *
 * 러닝 관련 모든 hook들을 조합하는 최상위 ViewModel
 * Swift StatsManager와 Running 관련 로직들을 React Hook으로 마이그레이션
 *
 * 분리된 Hook들:
 * - useRunningStats: 통계 계산 및 포맷팅
 * - useRunningSegments: 10m 세그먼트 관리
 * - useGpsTracking: GPS 추적 (포그라운드/백그라운드)
 * - useRunningCharacterControl: 캐릭터 속도 제어
 * - useRunningLifecycle: 러닝 라이프사이클 (시작/일시정지/재개/종료)
 *
 * NOTE: 기존 API 100% 호환 유지
 */

import { useCallback, useEffect, useRef } from 'react';
import { RunningState } from '~/stores/app/appStore';
import { formatRunningRecord } from '../models/RunningRecord';

import { useRunningStats } from './tracking/useRunningStats';
import { useRunningSegments } from './tracking/useRunningSegments';
import { useGpsTracking } from './tracking/useGpsTracking';
import { useRunningCharacterControl } from './tracking/useRunningCharacterControl';
import { useRunningLifecycle } from './tracking/useRunningLifecycle';
import { useWatchRun } from './tracking/useWatchRun';
import { useRunningLiveStatus } from './tracking/useRunningLiveStatus';

/**
 * Running ViewModel Hook
 * @param isCharacterReady 캐릭터 준비 상태
 */
export const useRunningViewModel = (isCharacterReady: boolean = false) => {
  const autoPauseHandlerRef = useRef<((at?: number) => void) | null>(null);

  // ============================================
  // 1. Stats Hook - 통계 계산 및 포맷팅
  // ============================================
  const {
    stats,
    elapsedTime,
    statsRef,
    paceSnapshotsRef,
    updateStats,
    resetInstantPace,
    resetStats,
    setElapsedTime,
    setStats,
    formatElapsedTime,
    formatBpm,
    formatPace,
  } = useRunningStats();

  const activeElapsedRef = useRef<(at?: number) => number>(() => 0);
  const readActiveElapsedMs = useCallback((at?: number) => activeElapsedRef.current(at), []);
  const readStepCount = useCallback(() => pedometerService.getCurrentSteps(), []);

  // ============================================
  // 2. Segments Hook - 10m 세그먼트 관리
  // ============================================
  const {
    currentSegmentItems,
    segmentItemsRef,
    processDistanceUpdate,
    finalizeCurrentSegment,
    initializeSegmentTracking,
    resetSegments,
  } = useRunningSegments({
    statsRef,
    getActiveElapsedMs: readActiveElapsedMs,
    getStepCount: readStepCount,
  });

  // ============================================
  // 3. GPS Tracking Hook - GPS 추적
  // NOTE: runningState는 hook 내부에서 useAppStore로 직접 읽음
  // ============================================
  const handleGpsAutoPause = useCallback((at?: number) => {
    autoPauseHandlerRef.current?.(at);
  }, []);

  const {
    distance,
    locations,
    trackingData,
    useBackgroundMode,
    paceStateRef,
    prepareGpsTracking,
    startGpsTracking,
    stopGpsTracking,
    pauseGpsTracking,
    resumeGpsTracking,
    resetGpsTracking,
  } = useGpsTracking({
    onDistanceUpdate: processDistanceUpdate,
    onAutoPause: handleGpsAutoPause,
  });

  // ============================================
  // 4. Lifecycle Hook - 러닝 라이프사이클
  // ============================================
  const {
    runningState,
    currentRecord: phoneRecord,
    wasRunTooShort,
    startTime,
    pausedDuration,
    getActiveElapsedMs,
    sensorHeartRate,
    sensorCadence,
    isStarting,
    isEnding,
    endRejection,
    startRunning,
    pauseRunning,
    applyAutoPause,
    resumeRunning,
    endRunning,
    updateCurrentRecord,
    resetRunning: resetLifecycle,
  } = useRunningLifecycle({
    statsRef,
    segmentItemsRef,
    paceSnapshotsRef,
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
    distance,
    elapsedTime,
    stats,
    currentSegmentItems,
  });

  activeElapsedRef.current = getActiveElapsedMs;
  const watch = useWatchRun({
    currentRecord: phoneRecord,
    isStarting,
    runningState,
    startRunning,
    pauseRunning,
    resumeRunning,
    endRunning,
    resetRunning: resetLifecycle,
  });
  const currentRecord = watch.values?.currentRecord ?? phoneRecord;
  const liveStats = watch.values?.stats ?? stats;
  const liveDistance = watch.values?.distance ?? distance;
  const liveElapsed = watch.values?.elapsedTime ?? elapsedTime;
  const {
    startRunning: startRunningWithLiveStatus,
    pauseRunning: pauseRunningWithLiveStatus,
    resumeRunning: resumeRunningWithLiveStatus,
    endRunning: endRunningWithLiveStatus,
    finishRestoredRun,
    dismissRestoredRun,
    resetRunning: resetLiveStatus,
  } = useRunningLiveStatus({
    runningState: endRejection ? RunningState.Stopped : runningState,
    currentRecord,
    startTime: watch.values?.startTime ?? startTime,
    pausedDuration,
    distance: liveDistance,
    elapsedTime: liveElapsed,
    stats: liveStats,
    startRunning: watch.start,
    pauseRunning: watch.values ? watch.pause : pauseRunning,
    resumeRunning: watch.values ? watch.resume : resumeRunning,
    endRunning: watch.values ? watch.end : endRunning,
    resetRunning: watch.reset,
  });

  autoPauseHandlerRef.current = applyAutoPause;

  useEffect(() => {
    resetInstantPace();
  }, [runningState, resetInstantPace]);

  // ============================================
  // 5. Character Character Control Hook
  // ============================================
  useRunningCharacterControl({
    isCharacterReady,
    runningState,
    speed:
      liveStats.instantPace.totalSeconds > 0
        ? 3600 / liveStats.instantPace.totalSeconds
        : liveStats.speed,
  });

  const liveStatsInputsRef = useRef({
    distance,
    sensorHeartRate,
    sensorCadence,
  });

  useEffect(() => {
    liveStatsInputsRef.current = {
      distance,
      sensorHeartRate,
      sensorCadence,
    };
  }, [distance, sensorHeartRate, sensorCadence]);

  // ============================================
  // Timer Effect - 실시간 시간/통계 업데이트
  // GPS state churn과 분리된 1초 tick을 유지한다.
  // ============================================
  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout> | null = null;

    if (runningState !== RunningState.Running || !startTime) {
      return;
    }

    const scheduleNextTick = (now: number) => {
      const elapsedMs = Math.max(0, now - startTime - pausedDuration * 1000);
      const remainderMs = elapsedMs % 1000;
      const delayMs = remainderMs === 0 ? 1000 : 1000 - remainderMs;
      timeout = setTimeout(runTick, delayMs);
    };

    const runTick = () => {
      const now = Date.now();
      const actualElapsed = Math.floor(readActiveElapsedMs() / 1000);
      const { distance: currentDistance, sensorHeartRate: currentHeartRate } =
        liveStatsInputsRef.current;

      setElapsedTime(actualElapsed);
      updateStats(
        currentDistance,
        actualElapsed,
        currentHeartRate,
        pedometerService.getCadenceSnapshot().cadence,
        paceStateRef.current,
      );

      scheduleNextTick(now);
    };

    runTick();

    return () => {
      if (timeout) {
        clearTimeout(timeout);
      }
    };
  }, [
    runningState,
    startTime,
    pausedDuration,
    updateStats,
    setElapsedTime,
    readActiveElapsedMs,
    paceStateRef,
  ]);

  // ============================================
  // Combined Reset
  // ============================================
  const resetRunning = useCallback(() => {
    resetLiveStatus();
    resetGpsTracking();
  }, [resetLiveStatus, resetGpsTracking]);

  // ============================================
  // Return
  // ============================================
  return {
    // State
    runningState,
    currentRecord,
    wasRunTooShort,
    elapsedTime: liveElapsed,
    distance: liveDistance,
    locations: watch.values?.locations ?? locations,
    stats: liveStats,
    trackingData,
    useBackgroundMode,
    currentSegmentItems,

    // Loading states
    isStarting: isStarting || watch.waiting,
    previewWatch: watch.previewWatch,
    startingAt: isStarting ? startTime : null,
    watchStartSent: watch.startSent,
    isEnding,
    endRejection,

    // Actions
    startRunning: startRunningWithLiveStatus,
    pauseRunning: pauseRunningWithLiveStatus,
    resumeRunning: resumeRunningWithLiveStatus,
    endRunning: endRunningWithLiveStatus,
    finishRestoredRun,
    dismissRestoredRun,
    updateCurrentRecord,
    resetRunning,

    // Formatting utilities
    formatElapsedTime,
    formatBpm,
    formatPace,

    // Computed values
    isRunning: runningState === RunningState.Running,
    isPaused: runningState === RunningState.Paused,
    isCompleted: runningState === RunningState.Finished,
    gpsAccuracy: trackingData?.accuracy || 0,
    currentSpeed: watch.values ? liveStats.speed / 3.6 : trackingData?.currentSpeed || 0,
    averageSpeed: watch.values
      ? liveElapsed > 0
        ? liveDistance / liveElapsed
        : 0
      : trackingData?.averageSpeed || 0,
    formattedStats: currentRecord
      ? formatRunningRecord({
          ...currentRecord,
          distance: liveDistance,
          durationSec: liveElapsed,
          heartRate: liveStats.bpm ?? 0,
          calorie: Math.round(liveStats.calories ?? 0),
        })
      : null,
  };
};
