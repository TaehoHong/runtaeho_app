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
import { useRunningLiveStatus } from './tracking/useRunningLiveStatus';

/**
 * Running ViewModel Hook
 * @param isCharacterReady 캐릭터 준비 상태
 */
export const useRunningViewModel = (isCharacterReady: boolean = false) => {
  const autoPauseHandlerRef = useRef<(() => void) | null>(null);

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

  const activeElapsedRef = useRef<() => number>(() => 0);
  const readActiveElapsedMs = useCallback(() => activeElapsedRef.current(), []);
  const readStepCount = useCallback(() => pedometerService.getCurrentSteps(), []);

  // ============================================
  // 2. Segments Hook - 10m 세그먼트 관리
  // ============================================
  const {
    currentSegmentItems,
    segmentItemsRef,
    segmentStartTimeRef,
    createSegment,
    finalizeCurrentSegment,
    initializeSegmentTracking,
    resetSegments,
    setSegmentDistance,
    setSegmentLocations,
  } = useRunningSegments({
    statsRef,
    getActiveElapsedMs: readActiveElapsedMs,
    getStepCount: readStepCount,
  });

  // ============================================
  // 3. GPS Tracking Hook - GPS 추적
  // NOTE: runningState는 hook 내부에서 useAppStore로 직접 읽음
  // ============================================
  const handleGpsAutoPause = useCallback(() => {
    autoPauseHandlerRef.current?.();
  }, []);

  const {
    distance,
    locations,
    trackingData,
    useBackgroundMode,
    paceStateRef,
    startGpsTracking,
    stopGpsTracking,
    pauseGpsTracking,
    resumeGpsTracking,
    resetGpsTracking,
  } = useGpsTracking({
    segmentStartTimeRef,
    statsRef,
    onSegmentCreate: createSegment,
    onDistanceUpdate: (distanceDelta, newLocations) => {
      setSegmentDistance((prev) => prev + distanceDelta);
      setSegmentLocations((prev) => [...prev, ...newLocations]);
    },
    onAutoPause: handleGpsAutoPause,
  });

  // ============================================
  // 4. Lifecycle Hook - 러닝 라이프사이클
  // ============================================
  const {
    runningState,
    currentRecord,
    wasRunTooShort,
    startTime,
    pausedDuration,
    getActiveElapsedMs,
    sensorHeartRate,
    sensorCadence,
    isStarting,
    isEnding,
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
  const {
    startRunning: startRunningWithLiveStatus,
    pauseRunning: pauseRunningWithLiveStatus,
    resumeRunning: resumeRunningWithLiveStatus,
    endRunning: endRunningWithLiveStatus,
    resetRunning: resetLiveStatus,
  } = useRunningLiveStatus({
    runningState,
    currentRecord,
    startTime,
    pausedDuration,
    distance,
    elapsedTime,
    stats,
    startRunning,
    pauseRunning,
    resumeRunning,
    endRunning,
    resetRunning: resetLifecycle,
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
    wasRunTooShort,
    speed: stats.instantPace.totalSeconds > 0 ? 3600 / stats.instantPace.totalSeconds : stats.speed,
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
    elapsedTime,
    distance,
    locations,
    stats,
    trackingData,
    useBackgroundMode,
    currentSegmentItems,

    // Loading states
    isStarting,
    isEnding,

    // Actions
    startRunning: startRunningWithLiveStatus,
    pauseRunning: pauseRunningWithLiveStatus,
    resumeRunning: resumeRunningWithLiveStatus,
    endRunning: endRunningWithLiveStatus,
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
    currentSpeed: trackingData?.currentSpeed || 0,
    averageSpeed: trackingData?.averageSpeed || 0,
    formattedStats: currentRecord
      ? formatRunningRecord({
          ...currentRecord,
          distance,
          durationSec: elapsedTime,
          heartRate: stats.bpm ?? 0,
          calorie: stats.calories !== undefined ? Math.round(stats.calories) : 0,
        })
      : null,
  };
};
