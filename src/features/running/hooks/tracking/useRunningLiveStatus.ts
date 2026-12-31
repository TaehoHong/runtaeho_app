import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { RunningState } from '~/stores/app/appStore';
import { getSessionSnapshot, isSessionCurrent } from '~/features/auth/stores/authStore';
import { watchSyncBridge } from '~/features/watchSync/watchSyncService';
import type { EndRunningRecord } from '../../models/EndRunningRecord';
import type { RunningRecord } from '../../models/RunningRecord';
import {
  runningLiveStatusService,
  type RunningLiveStatusCommand,
  type RunningLiveStatusSession,
  type RunningLiveStatusSnapshot,
} from '../../services/RunningLiveStatusService';
import type { RunningStats } from '../../models/RunningStats';
import type { RestoredRunningEnd, StartRunning } from './types';
import { RunningValidationError } from '../../services/runningRejection';

interface UseRunningLiveStatusProps {
  runningState: RunningState;
  currentRecord: RunningRecord | null;
  startTime: number | null;
  pausedDuration: number;
  distance: number;
  elapsedTime: number;
  stats: RunningStats;
  startRunning: StartRunning;
  pauseRunning: () => void;
  resumeRunning: () => boolean;
  endRunning: (restored?: RestoredRunningEnd) => Promise<EndRunningRecord | null>;
  resetRunning: () => void;
}

const UPDATE_THROTTLE_MS = 5000;

export const useRunningLiveStatus = ({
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
  resetRunning,
}: UseRunningLiveStatusProps) => {
  const activeRecordIdRef = useRef<number | null>(null);
  const lastUpdateAtRef = useRef(0);
  const lastStateRef = useRef<RunningState>(runningState);
  const drainingRef = useRef(false);
  const processedCommandIdsRef = useRef(new Set<string>());

  const liveStateRef = useRef({
    runningState,
    currentRecord,
    startTime,
    pausedDuration,
    distance,
    elapsedTime,
    stats,
  });

  const lastPace = useRef(0);
  const mirroredRun = useRef<{
    sessionId: string;
    session: ReturnType<typeof getSessionSnapshot>;
  } | null>(null);

  const actionsRef = useRef({
    pauseRunning,
    resumeRunning,
    endRunning,
  });

  useEffect(() => {
    liveStateRef.current = {
      runningState,
      currentRecord,
      startTime,
      pausedDuration,
      distance,
      elapsedTime,
      stats,
    };
  }, [currentRecord, distance, elapsedTime, pausedDuration, runningState, startTime, stats]);

  useEffect(() => {
    actionsRef.current = {
      pauseRunning,
      resumeRunning,
      endRunning,
    };
  }, [endRunning, pauseRunning, resumeRunning]);

  // Publish only committed state. A failed watch transfer must never block phone recording.
  const watchOwned = currentRecord?.source === 'APPLE_WATCH' || currentRecord?.source === 'WEAR_OS';
  const watchSessionId =
    currentRecord && !watchOwned ? `${currentRecord.id}-${currentRecord.startTimestamp}` : null;
  useEffect(() => {
    if (!watchSyncBridge?.showPhoneRun) return;
    const live = runningLiveStatusService.isLiveState(runningState) && watchSessionId !== null;
    const changed = live && mirroredRun.current?.sessionId !== watchSessionId;
    if (changed) {
      lastPace.current = 0;
      mirroredRun.current = { sessionId: watchSessionId, session: getSessionSnapshot() };
    }
    const target = mirroredRun.current;
    if (!target) return;
    const send = (launch: boolean) => {
      const { currentRecord: record, distance, elapsedTime } = liveStateRef.current;
      if (!target.session.userId || !isSessionCurrent(target.session)) return;
      const { stats } = liveStateRef.current;
      if (runningState !== RunningState.Paused || stats.instantPace.totalSeconds > 0)
        lastPace.current = stats.instantPace.totalSeconds;
      const pace = lastPace.current;
      const finished =
        runningState === RunningState.Finished && watchSessionId === target.sessionId;
      const state = live
        ? runningState === RunningState.Paused
          ? 'paused'
          : 'running'
        : finished
          ? 'finished'
          : 'cleared';
      void watchSyncBridge
        ?.showPhoneRun?.(
          {
            ownerUserId: String(target.session.userId),
            sessionId: target.sessionId,
            state,
            ...(pace > 0 ? { speed: 1000 / pace } : {}),
            ...(stats.cadence != null ? { cadence: stats.cadence } : {}),
            ...(stats.bpm != null ? { heartRate: stats.bpm } : {}),
            ...(stats.calories != null ? { calories: stats.calories } : {}),
            distanceMeters: finished && record ? record.distance : distance,
            elapsedSec: Math.floor(finished && record ? record.durationSec : elapsedTime),
            updatedAtMs: Date.now(),
          },
          launch,
        )
        .catch(() => {});
    };
    send(changed && runningState === RunningState.Running);
    if (!live) {
      mirroredRun.current = null;
      return;
    }
    const timer = setInterval(() => send(false), 1000);
    return () => clearInterval(timer);
  }, [runningState, watchSessionId]);

  const persistSession = useCallback(
    async (snapshot: RunningLiveStatusSnapshot, record: RunningRecord) => {
      const session: RunningLiveStatusSession = {
        record,
        ownerUserId: getSessionSnapshot().userId,
        state: snapshot.state,
        startTime: snapshot.startedAtMs,
        pausedDuration: liveStateRef.current.pausedDuration,
        distanceMeters:
          liveStateRef.current.currentRecord?.id === record.id
            ? liveStateRef.current.distance
            : snapshot.distanceMeters,
        elapsedSec: snapshot.elapsedSec,
        paceSecPerKm: snapshot.paceSecPerKm,
        updatedAtMs: snapshot.updatedAtMs,
      };

      try {
        await runningLiveStatusService.persistSession(session);
      } catch (error) {
        console.warn('[useRunningLiveStatus] Failed to store live status:', error);
      }
    },
    [],
  );

  const buildSnapshot = useCallback(
    (stateOverride?: RunningState): RunningLiveStatusSnapshot | null => {
      const liveState = liveStateRef.current;
      const record = liveState.currentRecord;
      const nextState = stateOverride ?? liveState.runningState;

      if (
        !record ||
        record.endTimestamp !== undefined ||
        !runningLiveStatusService.isLiveState(nextState)
      ) {
        return null;
      }

      return runningLiveStatusService.createSnapshot({
        record,
        runningState: nextState,
        startTime: liveState.startTime,
        distanceMeters: liveState.distance,
        elapsedSec: liveState.elapsedTime,
        stats: liveState.stats,
      });
    },
    [],
  );

  const publishSnapshot = useCallback(
    async (
      snapshot: RunningLiveStatusSnapshot,
      record: RunningRecord,
      mode: 'start' | 'update',
    ) => {
      activeRecordIdRef.current = snapshot.recordId;
      lastUpdateAtRef.current = snapshot.updatedAtMs;
      lastStateRef.current = liveStateRef.current.runningState;
      await persistSession(snapshot, record);

      if (mode === 'start') {
        await runningLiveStatusService.startLiveStatus(snapshot);
        return;
      }

      await runningLiveStatusService.updateLiveStatus(snapshot);
    },
    [persistSession],
  );

  const updateNow = useCallback(
    async (stateOverride?: RunningState) => {
      const snapshot = buildSnapshot(stateOverride);
      const record = liveStateRef.current.currentRecord;
      if (!snapshot || !record) return;

      const mode = activeRecordIdRef.current === snapshot.recordId ? 'update' : 'start';
      await publishSnapshot(snapshot, record, mode);
    },
    [buildSnapshot, publishSnapshot],
  );

  const wrappedStartRunning = useCallback<StartRunning>(
    async (isRequested, startCountdown) => {
      const record = await startRunning(isRequested, startCountdown);
      if (record.source === 'APPLE_WATCH' || record.source === 'WEAR_OS') return record;
      const startedAtMs = Math.round(record.startTimestamp * 1000);
      const nowMs = Date.now();
      const live = liveStateRef.current;
      const snapshot = runningLiveStatusService.createSnapshot({
        record,
        runningState: RunningState.Running,
        startTime: startedAtMs,
        distanceMeters: live.currentRecord?.id === record.id ? live.distance : 0,
        elapsedSec: Math.max(0, Math.floor((nowMs - startedAtMs) / 1000)),
        stats: live.stats,
        nowMs,
      });

      await publishSnapshot(snapshot, record, 'start');
      return record;
    },
    [publishSnapshot, startRunning],
  );

  const wrappedPauseRunning = useCallback(() => {
    pauseRunning();
    if (!watchOwned) void updateNow(RunningState.Paused);
  }, [pauseRunning, updateNow, watchOwned]);

  const wrappedResumeRunning = useCallback(() => {
    if (resumeRunning()) void updateNow(RunningState.Running);
  }, [resumeRunning, updateNow]);

  const wrappedEndRunning = useCallback(async () => {
    if (watchOwned) return endRunning();
    const endingSnapshot = buildSnapshot();
    if (endingSnapshot) {
      await runningLiveStatusService.updateLiveStatus({
        ...endingSnapshot,
        state: 'ending',
        updatedAtMs: Date.now(),
      });
    }

    const result = await endRunning();
    activeRecordIdRef.current = null;
    await runningLiveStatusService.endLiveStatus();
    await runningLiveStatusService.clearSession();
    return result;
  }, [buildSnapshot, endRunning, watchOwned]);

  const wrappedResetRunning = useCallback(() => {
    resetRunning();
    activeRecordIdRef.current = null;
    void runningLiveStatusService.endLiveStatus();
    void runningLiveStatusService.clearSession();
  }, [resetRunning]);

  const applyCommand = useCallback(
    async (command: RunningLiveStatusCommand): Promise<boolean> => {
      const liveState = liveStateRef.current;

      const { recordId } = command;
      if (!recordId || !Number.isSafeInteger(recordId) || recordId < 0) return true;
      if (liveState.currentRecord && liveState.currentRecord.id !== recordId) return true;

      const session = getSessionSnapshot();
      const storedSession = liveState.currentRecord
        ? null
        : await runningLiveStatusService.loadSession();
      if (!isSessionCurrent(session)) return true;
      const restoredSession =
        session.userId !== null && storedSession?.ownerUserId === session.userId
          ? storedSession
          : null;
      if ((liveStateRef.current.currentRecord?.id ?? restoredSession?.record.id) !== recordId)
        return true;

      if (restoredSession?.record.watchSessionId) {
        if (Math.abs(Date.now() - command.createdAtMs) < 10000 && session.userId)
          await watchSyncBridge?.sendRunCommand?.({
            action: command.action,
            ownerUserId: String(session.userId),
            sessionId: restoredSession.record.watchSessionId,
            updatedAtMs: command.createdAtMs,
          });
        return true;
      }
      if (liveState.currentRecord?.watchSessionId) {
        if (Math.abs(Date.now() - command.createdAtMs) > 10000) return true;
        if (command.action === 'pause') actionsRef.current.pauseRunning();
        else if (command.action === 'resume') actionsRef.current.resumeRunning();
        else await actionsRef.current.endRunning();
        return true;
      }
      if (command.action === 'pause') {
        if (liveState.runningState !== RunningState.Running || !liveState.currentRecord) {
          return true;
        }
        actionsRef.current.pauseRunning();
        await updateNow(RunningState.Paused);
        return true;
      }

      if (command.action === 'resume') {
        if (liveState.runningState !== RunningState.Paused || !liveState.currentRecord) {
          return true;
        }
        if (actionsRef.current.resumeRunning()) await updateNow(RunningState.Running);
        return true;
      }

      const stoppedAt = Math.min(command.createdAtMs, Date.now());
      const restoredElapsed =
        restoredSession?.state === 'running'
          ? Math.floor(
              (stoppedAt - restoredSession.startTime) / 1000 - restoredSession.pausedDuration,
            )
          : 0;
      await actionsRef.current
        .endRunning(
          restoredSession
            ? {
                currentRecord: restoredSession.record,
                elapsedTime: Math.max(
                  restoredSession.elapsedSec,
                  Number.isFinite(restoredElapsed) ? restoredElapsed : 0,
                ),
                distance: restoredSession.distanceMeters,
                session,
              }
            : undefined,
        )
        .catch((error) => {
          // A permanent rejection is consumed only after the owner saved the failed record.
          if (!(error instanceof RunningValidationError)) throw error;
        });
      await runningLiveStatusService.endLiveStatus();
      await runningLiveStatusService.clearSession();
      activeRecordIdRef.current = null;
      return true;
    },
    [updateNow],
  );

  const drainPendingCommand = useCallback(
    async (incomingCommand?: RunningLiveStatusCommand | null) => {
      if (drainingRef.current) return;
      drainingRef.current = true;

      try {
        const command = incomingCommand ?? (await runningLiveStatusService.getPendingCommand());
        if (!command) return;

        if (processedCommandIdsRef.current.has(command.id)) {
          await runningLiveStatusService.clearPendingCommand(command.id);
          return;
        }

        const applied = await applyCommand(command);
        if (applied) {
          processedCommandIdsRef.current.add(command.id);
          await runningLiveStatusService.clearPendingCommand(command.id);
        }
      } catch (error) {
        console.warn('[useRunningLiveStatus] Failed to drain command:', error);
      } finally {
        drainingRef.current = false;
      }
    },
    [applyCommand],
  );

  useEffect(() => {
    const subscription = runningLiveStatusService.addCommandListener((command) => {
      void drainPendingCommand(command);
    });

    void drainPendingCommand();

    return () => {
      subscription.remove();
    };
  }, [drainPendingCommand]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextAppState) => {
      if (nextAppState === 'active') {
        void drainPendingCommand();
      }
    });

    return () => {
      subscription.remove();
    };
  }, [drainPendingCommand]);

  useEffect(() => {
    if (!currentRecord || !runningLiveStatusService.isLiveState(runningState)) {
      if (
        activeRecordIdRef.current !== null &&
        (runningState === RunningState.Finished || runningState === RunningState.Stopped)
      ) {
        activeRecordIdRef.current = null;
        void runningLiveStatusService.endLiveStatus();
        void runningLiveStatusService.clearSession();
      }
      return;
    }

    const now = Date.now();
    const stateChanged = lastStateRef.current !== runningState;
    const recordChanged = activeRecordIdRef.current !== currentRecord.id;
    const shouldUpdate =
      stateChanged || recordChanged || now - lastUpdateAtRef.current >= UPDATE_THROTTLE_MS;

    if (!shouldUpdate) return;

    void updateNow();
  }, [currentRecord, distance, elapsedTime, runningState, updateNow]);

  return {
    startRunning: wrappedStartRunning,
    pauseRunning: wrappedPauseRunning,
    resumeRunning: wrappedResumeRunning,
    endRunning: wrappedEndRunning,
    resetRunning: wrappedResetRunning,
    drainPendingCommand,
  };
};
