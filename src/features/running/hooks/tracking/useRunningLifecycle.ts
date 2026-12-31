import { RunningStartError } from '../../models/RunningStartError';
import type { StartCountdown } from './useRunningCountdown';
import { toSegmentPayload } from '../../services/segmentPayload';
/**
 * useRunningLifecycle Hook
 *
 * 러닝 라이프사이클 관리를 담당하는 hook
 * Swift RunningRecordService 대응
 *
 * 책임:
 * - 러닝 시작/일시정지/재개/종료
 * - 타이머 관리
 * - Pedometer 시작/중지
 * - API 호출 (React Query mutations)
 * - 오프라인 저장 지원
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getSessionSnapshot,
  isSessionCurrent,
  useAuthStore,
  type SessionSnapshot,
} from '~/features/auth/stores/authStore';
import { SessionSupersededError } from '~/utils/storage/errors';
import { reportActivityLog } from '~/features/auth/services/activityLog';
import {
  getRunningRejectionCode,
  RunningValidationError,
  type RunningRejectionCode,
} from '../../services/runningRejection';
import { RunningClock } from '../../models/RunningClock';
import { createRunningRecordItem } from '../../models/RunningRecordItem';
import type { EndRunningRecord } from '../../models/EndRunningRecord';
import {
  MIN_SAVED_DISTANCE_METERS,
  updateRunningRecord,
  type RunningRecord,
} from '../../models/RunningRecord';
import {
  useStartRunning,
  useEndRunning,
  useUpdateRunningRecord,
} from '../../queries/runningQueries';
import { runningService } from '../../api/runningApi';
import { pedometerService, type PedometerData } from '../../services/sensors/PedometerService';
import { offlineStorageService } from '../../services/OfflineStorageService';
import { backgroundTaskService } from '../../services/BackgroundTaskService';
import { leagueService } from '~/features/league/api/leagueApi';
import { useAppStore, RunningState } from '~/stores/app/appStore';
import { permissionManager } from '~/services/PermissionManager';
import type {
  RestoredRunningEnd,
  UseRunningLifecycleProps,
  UseRunningLifecycleReturn,
} from './types';

export const useRunningLifecycle = ({
  statsRef: _statsRef,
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
}: UseRunningLifecycleProps): UseRunningLifecycleReturn => {
  // App store
  const runningState = useAppStore((state) => state.runningState);
  const setRunningState = useAppStore((state) => state.setRunningState);
  const setLeagueBeforeRunningEnd = useAppStore((state) => state.setLeagueBeforeRunningEnd);

  // State
  const [currentRecord, setCurrentRecord] = useState<RunningRecord | null>(null);
  const [wasRunTooShort, setWasRunTooShort] = useState(false);
  const [startTime, setStartTime] = useState<number | null>(null);
  const [pausedDuration, setPausedDuration] = useState<number>(0);
  const clockRef = useRef(new RunningClock());
  const getActiveElapsedMs = useCallback((at = Date.now()) => clockRef.current.elapsed(at), []);
  const pauseStartTimeRef = useRef<number | null>(null);

  // Sensor state
  const [sensorHeartRate, setSensorHeartRate] = useState<number | undefined>(undefined);
  const [sensorCadence, setSensorCadence] = useState<number | undefined>(undefined);
  const [pedometerData, setPedometerData] = useState<PedometerData | null>(null);

  const generationRef = useRef(0);
  const sessionRef = useRef<SessionSnapshot | null>(null);
  const startOperationRef = useRef<Promise<RunningRecord> | null>(null);
  const endOperationRef = useRef<Promise<EndRunningRecord | null> | null>(null);
  const finalRecordRef = useRef<RunningRecord | null>(null);
  const endTimeRef = useRef<number | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [isEnding, setIsEnding] = useState(false);
  const [endRejection, setEndRejection] = useState<RunningRejectionCode | null>(null);

  // React Query Mutations
  const { mutateAsync: startRunningMutation } = useStartRunning();
  const { mutateAsync: endRunningMutation } = useEndRunning();
  const { mutateAsync: updateRecordMutation } = useUpdateRunningRecord();

  /**
   * 러닝 시작
   */
  const performStart = useCallback(
    async (
      session: SessionSnapshot,
      generation: number,
      isRequested: (() => boolean) | undefined,
      startCountdown?: StartCountdown,
    ): Promise<RunningRecord> => {
      const checkCurrent = () => {
        if (generation !== generationRef.current || !isSessionCurrent(session))
          throw new SessionSupersededError();
      };
      let gpsStarted = false;
      let pedometerStarted = false;
      const checkRequested = () => {
        checkCurrent();
        if (isRequested && !isRequested())
          throw new RunningStartError('cancelled', 'Running start cancelled');
      };
      try {
        checkRequested();
        const permissionCheck = await permissionManager
          .requestForRunning(
            () =>
              generation === generationRef.current &&
              isSessionCurrent(session) &&
              (!isRequested || isRequested()),
          )
          .catch(() => {
            throw new RunningStartError('permission', 'Unable to check running permissions');
          });
        checkRequested();
        if (!permissionCheck.canStartRunning) {
          throw new RunningStartError(
            'permission',
            permissionManager.getMissingPermissionsMessage(permissionCheck) ||
              'Required permissions missing',
          );
        }

        gpsStarted = true;
        const startedAt = await prepareGpsTracking(isRequested, startCountdown);
        checkRequested();
        clockRef.current.start(startedAt);
        setStartTime(startedAt);
        const record = await startRunningMutation({ session, startedAt });
        checkRequested();
        finalRecordRef.current = null;
        endTimeRef.current = null;
        setWasRunTooShort(false);
        setPausedDuration(0);
        pauseStartTimeRef.current = null;

        setSensorHeartRate(undefined);
        setSensorCadence(undefined);
        console.log('[useRunningLifecycle] Heart-rate monitoring skipped (not implemented)');

        pedometerStarted = true;
        await pedometerService.startTracking((data) => {
          if (generation !== generationRef.current || !isSessionCurrent(session)) return;
          setPedometerData(data);
        });
        checkRequested();
        console.log('[useRunningLifecycle] Pedometer started');

        resetStats();
        paceSnapshotsRef.current = [];
        initializeSegmentTracking(startedAt);
        await startGpsTracking(record.id);
        checkRequested();
        setCurrentRecord(record);
        setRunningState(RunningState.Running);

        return record;
      } catch (error) {
        checkCurrent();
        if (!(error instanceof RunningStartError))
          console.error('[useRunningLifecycle] Failed to start running:', error);

        if (gpsStarted) resetGpsTracking();
        if (pedometerStarted) pedometerService.stopTracking();
        setPedometerData(null);
        clockRef.current.reset();
        setCurrentRecord(null);
        setStartTime(null);
        setPausedDuration(0);
        pauseStartTimeRef.current = null;
        setRunningState(RunningState.Stopped);
        throw error;
      }
    },
    [
      startRunningMutation,
      prepareGpsTracking,
      startGpsTracking,
      resetGpsTracking,
      resetStats,
      initializeSegmentTracking,
      paceSnapshotsRef,
      setRunningState,
    ],
  );

  const startRunning = useCallback(
    (isRequested?: () => boolean, startCountdown?: StartCountdown): Promise<RunningRecord> => {
      if (startOperationRef.current) return startOperationRef.current;
      if (currentRecord && runningState !== RunningState.Stopped)
        return Promise.resolve(currentRecord);
      setIsStarting(true);
      const session = getSessionSnapshot();
      sessionRef.current = session;
      const generation = generationRef.current;
      const operation = Promise.resolve()
        .then(() => performStart(session, generation, isRequested, startCountdown))
        .finally(() => {
          if (startOperationRef.current === operation) {
            startOperationRef.current = null;
            setIsStarting(false);
          }
        });
      startOperationRef.current = operation;
      return operation;
    },
    [performStart, currentRecord, runningState],
  );

  const applyPauseTransition = useCallback(
    (reason: 'manual' | 'auto', now = Date.now()) => {
      if (pauseStartTimeRef.current === null) {
        clockRef.current.pause(now);
        pedometerService.pauseTracking(now);
        pauseStartTimeRef.current = now;
        if (sessionRef.current) reportActivityLog('RUN_PAUSE', sessionRef.current);
      }

      setRunningState(RunningState.Paused);
      console.log(`[useRunningLifecycle] Running paused (${reason})`);
    },
    [setRunningState],
  );

  /**
   * 러닝 일시정지
   */
  const pauseRunning = useCallback(() => {
    pauseGpsTracking();
    applyPauseTransition('manual');
  }, [applyPauseTransition, pauseGpsTracking]);

  const applyAutoPause = useCallback(
    (at?: number) => {
      applyPauseTransition('auto', at);
    },
    [applyPauseTransition],
  );

  /**
   * 러닝 재개
   */
  const resumeRunning = useCallback(() => {
    if (
      endOperationRef.current ||
      endTimeRef.current !== null ||
      currentRecord?.endTimestamp !== undefined
    )
      return false;
    const pauseStartedAt = pauseStartTimeRef.current;
    if (pauseStartedAt !== null) {
      const now = Date.now();
      clockRef.current.resume(now);
      pedometerService.resumeTracking(now);
      const pauseDuration = (now - pauseStartedAt) / 1000;
      setPausedDuration((prev) => prev + pauseDuration);
      pauseStartTimeRef.current = null;
      if (sessionRef.current) reportActivityLog('RUN_RESUME', sessionRef.current);
    }

    resumeGpsTracking();
    setRunningState(RunningState.Running);
    console.log('[useRunningLifecycle] Running resumed');
    return true;
  }, [currentRecord, resumeGpsTracking, setRunningState]);

  /**
   * 러닝 종료
   */
  const performEnd = useCallback(
    async (restored?: RestoredRunningEnd): Promise<EndRunningRecord | null> => {
      const record = currentRecord ?? restored?.currentRecord;
      if (!record) return null;
      const generation = generationRef.current;
      const session = sessionRef.current ?? restored?.session ?? getSessionSnapshot();
      const checkCurrent = () => {
        if (generation !== generationRef.current || !isSessionCurrent(session))
          throw new SessionSupersededError();
      };
      checkCurrent();
      const isRetry = finalRecordRef.current !== null || record.endTimestamp !== undefined;

      try {
        let finalRecord = finalRecordRef.current ?? record;
        // 저장 재시도에서는 첫 종료의 시각·거리·세그먼트를 그대로 사용한다.
        if (!isRetry) {
          const endedAt = endTimeRef.current ?? Date.now();
          endTimeRef.current = endedAt;
          clockRef.current.pause(endedAt);
          if (currentRecord) pedometerService.stopTracking();
          const endTimestamp = Math.floor(endedAt / 1000);
          setLeagueBeforeRunningEnd(null);
          // 1. 마지막 source snapshot까지 수거한 뒤 세그먼트를 확정한다.
          const { distance: stoppedDistance, locations } = await stopGpsTracking(
            restored?.currentRecord.id,
          );
          checkCurrent();
          const finalDistance =
            restored && Math.round(stoppedDistance) === restored.distance
              ? stoppedDistance
              : Math.max(stoppedDistance, restored?.distance ?? 0);
          const durationSec =
            restored?.elapsedTime ?? Math.floor(clockRef.current.elapsed(endedAt) / 1000);
          if (restored && !currentRecord && locations.length) {
            // A remounted tracker has no segment boundaries or step samples.
            segmentItemsRef.current = [
              createRunningRecordItem({
                id: 1,
                orderIndex: 0,
                distance: finalDistance,
                durationSec,
                locations,
                startTimestamp: record.startTimestamp,
                endTimestamp,
                cadence: null,
                heartRate: null,
                calories: 0,
              }),
            ];
          } else {
            finalizeCurrentSegment(endedAt);
          }

          // 2. 종료 시점에 중지한 Pedometer의 최종 값 조회
          const finalSteps = currentRecord ? pedometerService.getCurrentSteps() : 0;
          const finalCadence = currentRecord ? pedometerService.getFinalCadence() : null;
          // 3. 최종 기록 업데이트
          finalRecord = updateRunningRecord(record, {
            distance: Math.round(finalDistance),
            steps: finalSteps > 0 ? finalSteps : null,
            cadence: finalCadence,
            heartRate: stats.bpm ?? null,
            calorie: stats.calories ? Math.round(stats.calories) : 0,
            durationSec,
            endTimestamp,
          });

          finalRecordRef.current = finalRecord;
          setCurrentRecord(finalRecord);

          // 4. 10m 미만이면 API 호출 없이 완료 화면으로 전환
          if (finalDistance < MIN_SAVED_DISTANCE_METERS) {
            setWasRunTooShort(true);
            console.log('[useRunningLifecycle] 거리 10m 미만, API 호출 스킵');
            setRunningState(RunningState.Finished);
            await backgroundTaskService.clearBackgroundData().catch(() => {
              console.warn(
                '[useRunningLifecycle] Background cleanup failed after the short run ended',
              );
            });
            return null;
          }
        }

        checkCurrent();
        // 네트워크 대기보다 먼저 저장하고, 현재 종료 작업의 snapshot은 재전송에서 제외한다.
        const endRecord = await offlineStorageService.withPendingUpload(
          finalRecord,
          segmentItemsRef.current,
          session,
          async (uploadId) => {
            checkCurrent();
            if (!isRetry) {
              // 종료 API가 리그를 갱신하기 전에 애니메이션에 사용할 순위를 보관한다.
              try {
                const league = await leagueService.getCurrentLeague();
                checkCurrent();
                setLeagueBeforeRunningEnd(
                  league && league.myRank > 0
                    ? { sessionId: league.sessionId, rank: league.myRank }
                    : null,
                );
              } catch {
                console.warn(
                  '[useRunningLifecycle] League rank lookup failed, skipping rank animation',
                );
              }
            }
            return offlineStorageService.serializeReplay(async () => {
              checkCurrent();
              let saved: EndRunningRecord;
              try {
                saved = await endRunningMutation(finalRecord, session);
              } catch (apiError) {
                checkCurrent();
                const rejectionCode = getRunningRejectionCode(apiError);
                if (rejectionCode) {
                  setLeagueBeforeRunningEnd(null);
                  await offlineStorageService.rejectPendingUpload(uploadId, rejectionCode, session);
                  checkCurrent();
                  if (rejectionCode !== 'RUNNING_FUTURE_END_TIME') {
                    setEndRejection(rejectionCode);
                    throw new RunningValidationError(rejectionCode);
                  }
                  throw apiError;
                }
                console.warn(
                  '[useRunningLifecycle] End request failed; final record remains queued',
                );
                return null;
              }
              checkCurrent();
              await offlineStorageService.completePendingUpload(uploadId, session, saved);
              return saved;
            });
          },
        );
        checkCurrent();
        setCurrentRecord({
          ...finalRecord,
          acceptanceStatus: endRecord ? endRecord.acceptanceStatus : 'PENDING',
        });
        if (
          endRecord?.acceptanceStatus === 'DUPLICATE' ||
          endRecord?.acceptanceStatus === 'PERSONAL_ONLY'
        ) {
          setLeagueBeforeRunningEnd(null);
        }
        setRunningState(RunningState.Finished);

        if (endRecord && endRecord.acceptanceStatus !== 'DUPLICATE') {
          // 완료 화면은 영속 저장 후 열고, 업로드 ACK 전까지 큐 원본을 보존한다.
          void offlineStorageService
            .serializeReplay(() =>
              offlineStorageService.retryAllPendingSegmentUploads(
                async (runningRecordId, segments) => {
                  await runningService.saveRunningRecordItems(
                    {
                      runningRecordId,
                      items: segments.map(toSegmentPayload),
                    },
                    session,
                  );
                },
                session,
              ),
            )
            .catch(() => {
              console.warn('[useRunningLifecycle] Segment replay interrupted; data remains queued');
            });
        }

        if (endRecord) {
          try {
            await backgroundTaskService.clearBackgroundData();
          } catch {
            console.warn(
              '[useRunningLifecycle] Background cleanup failed after the record was saved',
            );
          }
        }
        return endRecord;
      } catch (error) {
        checkCurrent();
        console.error('[useRunningLifecycle] Failed to end running', {
          code: getRunningRejectionCode(error) ?? 'running_end_failed',
        });

        if (restored && !currentRecord && !finalRecordRef.current) {
          endTimeRef.current = null;
          throw error;
        }
        // 저장 실패 시 추적을 멈추되 최종 기록과 GPS는 재시도를 위해 유지한다.
        pauseGpsTracking();
        pedometerService.stopTracking();
        applyPauseTransition('manual');

        throw error;
      }
    },
    [
      currentRecord,
      stats,
      finalizeCurrentSegment,
      stopGpsTracking,
      pauseGpsTracking,
      applyPauseTransition,
      endRunningMutation,
      segmentItemsRef,
      setRunningState,
      setLeagueBeforeRunningEnd,
    ],
  );

  const endRunning = useCallback(
    (restored?: RestoredRunningEnd): Promise<EndRunningRecord | null> => {
      if (endOperationRef.current) return endOperationRef.current;
      if (runningState === RunningState.Finished || endRejection) return Promise.resolve(null);
      setIsEnding(true);
      const operation = Promise.resolve()
        .then(() => performEnd(restored))
        .finally(() => {
          if (endOperationRef.current === operation) {
            endOperationRef.current = null;
            setIsEnding(false);
          }
        });
      endOperationRef.current = operation;
      return operation;
    },
    [performEnd, runningState, endRejection],
  );

  /**
   * 러닝 기록 업데이트
   */
  const updateCurrentRecord = useCallback(async () => {
    if (!currentRecord) return;
    const session = sessionRef.current;
    if (!session || !isSessionCurrent(session)) return;

    try {
      const updatedRecord = updateRunningRecord(currentRecord, {
        distance,
        heartRate: stats.bpm ?? null,
        cadence: stats.cadence ?? null,
        calorie: stats.calories ? Math.round(stats.calories) : 0,
        durationSec: elapsedTime,
      });

      await updateRecordMutation(updatedRecord, session);
      if (!isSessionCurrent(session)) return;
      setCurrentRecord(updatedRecord);
    } catch (error) {
      console.error('[useRunningLifecycle] Failed to update record:', error);
    }
  }, [currentRecord, distance, stats, elapsedTime, updateRecordMutation]);

  /**
   * 러닝 초기화
   */
  const resetRunning = useCallback(() => {
    generationRef.current++;
    sessionRef.current = null;
    startOperationRef.current = null;
    endOperationRef.current = null;
    finalRecordRef.current = null;
    endTimeRef.current = null;
    setIsStarting(false);
    setIsEnding(false);
    setEndRejection(null);
    setRunningState(RunningState.Stopped);
    setWasRunTooShort(false);
    setCurrentRecord(null);
    setStartTime(null);
    clockRef.current.reset();
    setPausedDuration(0);
    pauseStartTimeRef.current = null;
    setSensorHeartRate(undefined);
    setSensorCadence(undefined);
    setPedometerData(null);

    resetStats();
    resetSegments();
    paceSnapshotsRef.current = [];

    console.log('[useRunningLifecycle] Running reset');
  }, [setRunningState, resetStats, resetSegments, paceSnapshotsRef]);

  useEffect(
    () =>
      useAuthStore.subscribe((state, previous) => {
        if (state.sessionGeneration !== previous.sessionGeneration) {
          resetRunning();
          resetGpsTracking();
          pedometerService.stopTracking();
        }
      }),
    [resetRunning, resetGpsTracking],
  );

  /**
   * Pedometer 데이터로 케이던스 업데이트
   * 원본 코드와 동일하게 stats에 직접 반영
   */
  useEffect(() => {
    if (runningState !== RunningState.Running) return;
    if (!pedometerData) return;

    // Pedometer 케이던스를 stats에 반영 (원본 코드 복원)
    setStats((prev) => ({
      ...prev,
      cadence: pedometerData.cadence,
    }));
  }, [pedometerData, runningState, setStats]);

  return {
    // State
    runningState,
    currentRecord,
    wasRunTooShort,
    startTime,
    pausedDuration,
    getActiveElapsedMs,

    // Sensor state (타이머 업데이트에서 사용)
    sensorHeartRate,
    sensorCadence,
    pedometerData,

    // Loading states
    isStarting,
    isEnding,
    endRejection,

    // Actions
    startRunning,
    pauseRunning,
    applyAutoPause,
    resumeRunning,
    endRunning,
    updateCurrentRecord,
    resetRunning,
  };
};
