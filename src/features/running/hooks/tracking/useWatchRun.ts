import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, NativeEventEmitter } from 'react-native';
import { randomUUID } from 'expo-crypto';
import {
  getSessionSnapshot,
  isSessionCurrent,
  useAuthStore,
} from '~/features/auth/stores/authStore';
import { onWatchCompletion, watchSyncBridge } from '~/features/watchSync/watchSyncService';
import { RunningState, useAppStore } from '~/stores/app/appStore';
import { runningService } from '../../api/runningApi';
import type { Location } from '../../models/Location';
import { RunningStartError } from '../../models/RunningStartError';
import type { RunningRecord } from '../../models/RunningRecord';
import type { StartRunning, UseRunningLifecycleReturn } from './types';

interface WatchState {
  ownerUserId: string;
  sessionId: string;
  source: 'APPLE_WATCH' | 'WEAR_OS';
  state: 'running' | 'paused' | 'finished';
  startTimestamp: number;
  updatedAtMs: number;
  elapsedSec: number;
  distanceMeters: number;
  speed?: number;
  heartRate?: number | undefined;
  cadence?: number | undefined;
  calories?: number;
  serverId?: number | undefined;
  acceptance?: RunningRecord['acceptanceStatus'];
  locations?: Location[];
}

type Message =
  | WatchState
  | {
      sessionId: string;
      ownerUserId: string;
      updatedAtMs: number;
      state: 'ready' | 'unavailable' | 'cancelled' | 'control';
      action?: 'pause' | 'resume' | 'stop';
    };

const WATCH_RETRY_MS = 900;

function showWatchConnectionAlert() {
  Alert.alert('워치 연결 확인', '워치에서 직접 조작하거나 연결 후 다시 시도해 주세요.');
}

function pace(seconds: number) {
  const totalSeconds = Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds) : 0;
  return { minutes: Math.floor(totalSeconds / 60), seconds: totalSeconds % 60, totalSeconds };
}

function project(run: WatchState) {
  const { distanceMeters: distance, elapsedSec, speed, heartRate, cadence, calories } = run;
  // The local ID targets lock screen actions only. A server ID arrives with the outbox ACK.
  const currentRecord: RunningRecord = {
    id: run.serverId ?? run.startTimestamp * 1000,
    watchSessionId: run.sessionId,
    source: run.source,
    startTimestamp: run.startTimestamp,
    distance,
    durationSec: elapsedSec,
    steps: null,
    cadence: cadence ?? null,
    heartRate: heartRate ?? null,
    calorie: calories ?? 0,
    ...(run.state === 'finished'
      ? ({
          endTimestamp: Math.floor(run.updatedAtMs / 1000),
          acceptanceStatus: run.acceptance ?? 'PENDING',
        } as const)
      : {}),
  };
  return {
    currentRecord,
    distance,
    elapsedTime: elapsedSec,
    locations: run.locations ?? [],
    startTime: run.startTimestamp * 1000,
    stats: {
      bpm: heartRate,
      cadence,
      calories,
      speed: (speed ?? 0) * 3.6,
      instantPace: pace(speed && speed > 0 ? 1000 / speed : 0),
      pace: pace(distance > 0 ? (elapsedSec * 1000) / distance : 0),
    },
  };
}

type Phone = Pick<
  UseRunningLifecycleReturn,
  | 'currentRecord'
  | 'isStarting'
  | 'runningState'
  | 'startRunning'
  | 'pauseRunning'
  | 'resumeRunning'
  | 'endRunning'
  | 'resetRunning'
>;

export function useWatchRun(phone: Phone) {
  const [run, setRun] = useState<WatchState | null>(null);
  const current = useRef<WatchState | null>(null);
  const actions = useRef(phone);
  actions.current = phone;
  const pending = useRef<((message?: Message) => void) | null>(null);
  const [waiting, setWaiting] = useState(false);
  const phoneStarting = useRef(false);
  const lastControl = useRef(0);
  const retired = useRef('');
  const commandTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearCommand = useCallback(() => {
    if (commandTimer.current !== null) clearTimeout(commandTimer.current);
    commandTimer.current = null;
  }, []);
  const clear = useCallback(() => {
    if (current.current) retired.current = current.current.sessionId;
    current.current = null;
    clearCommand();
    setRun(null);
  }, [clearCommand]);
  const accept = useCallback(
    (next: WatchState) => {
      const previous = current.current;
      if (retired.current === next.sessionId) return;
      if (previous) {
        if (previous.updatedAtMs > next.updatedAtMs) return;
        if (previous.sessionId !== next.sessionId) {
          if (previous.state !== 'finished' || next.state === 'finished') return;
          retired.current = previous.sessionId;
        } else {
          if (previous.source !== next.source) return;
          // Only inbox delivery and settlement may enrich a finished workout.
          if (previous.state === 'finished' && !next.locations) return;
        }
      }
      if (previous?.state !== next.state) clearCommand();
      current.current = next;
      setRun(next);
      useAppStore
        .getState()
        .setRunningState(
          next.state === 'finished'
            ? RunningState.Finished
            : next.state === 'paused'
              ? RunningState.Paused
              : RunningState.Running,
        );
      pending.current?.(next);
    },
    [clearCommand],
  );

  useEffect(() => {
    if (!watchSyncBridge?.sendRunCommand) return;
    const subscription = new NativeEventEmitter(watchSyncBridge).addListener(
      'watchRunLive',
      (msg: Message) => {
        const session = getSessionSnapshot();
        if (
          !session.userId ||
          String(session.userId) !== msg.ownerUserId ||
          !msg.sessionId ||
          !Number.isFinite(msg.updatedAtMs) ||
          Math.abs(Date.now() - msg.updatedAtMs) > 10000
        )
          return;
        const local = actions.current;
        if (msg.state === 'control') {
          const record = local.currentRecord;
          if (
            !record ||
            current.current ||
            msg.sessionId !== `${record.id}-${record.startTimestamp}` ||
            msg.updatedAtMs <= lastControl.current ||
            record.endTimestamp != null
          )
            return;
          lastControl.current = msg.updatedAtMs;
          if (msg.action === 'pause' && local.runningState === RunningState.Running)
            local.pauseRunning();
          if (msg.action === 'resume' && local.runningState === RunningState.Paused)
            local.resumeRunning();
          if (msg.action === 'stop')
            void local
              .endRunning()
              .catch(() => Alert.alert('러닝 저장 실패', '휴대폰에서 다시 종료해 주세요.'));
          return;
        }
        if (local.currentRecord || local.isStarting || phoneStarting.current) return;
        if (msg.state === 'ready' || msg.state === 'unavailable') {
          pending.current?.(msg);
          return;
        }
        if (msg.state === 'cancelled') {
          if (msg.sessionId === current.current?.sessionId) {
            clear();
            local.resetRunning();
          }
          pending.current?.(msg);
          return;
        }
        if (
          !('source' in msg) ||
          !['APPLE_WATCH', 'WEAR_OS'].includes(msg.source) ||
          !['running', 'paused', 'finished'].includes(msg.state) ||
          ![msg.distanceMeters, msg.elapsedSec, msg.startTimestamp].every(
            (v) => Number.isFinite(v) && v >= 0,
          ) ||
          (msg.state === 'finished' && !current.current)
        )
          return;
        accept(msg);
      },
    );
    const unsubscribe = onWatchCompletion((record, serverId) => {
      const previous = current.current;
      if (
        !previous ||
        record.sessionId !== previous.sessionId ||
        record.source !== previous.source ||
        getSessionSnapshot().userId !== record.ownerUserId
      )
        return;
      const locations =
        previous.locations ??
        record.gpsPoints.map(({ timestampMs, accuracy, ...point }) => ({
          ...point,
          timestamp: new Date(timestampMs),
          ...(accuracy != null ? { accuracy } : {}),
        }));
      accept({
        ...previous,
        state: 'finished',
        serverId,
        locations,
        updatedAtMs: Math.max(previous.updatedAtMs, record.endTimestamp * 1000),
        elapsedSec: record.durationSec,
        distanceMeters: record.distance,
        calories: record.calorie,
        cadence: record.cadence || undefined,
        heartRate: record.heartRate || undefined,
      });
      if (serverId) {
        const session = getSessionSnapshot();
        // An idempotent delivery receipt is not the record's reward decision.
        void runningService
          .getRunningRecord(serverId)
          .then((saved) => {
            const latest = current.current;
            if (
              isSessionCurrent(session) &&
              latest?.sessionId === record.sessionId &&
              saved.id === serverId
            )
              accept({ ...latest, acceptance: saved.acceptanceStatus ?? 'PENDING' });
          })
          .catch(() => {
            /* Keep settlement pending until the server confirms it. */
          });
      }
    });
    const auth = useAuthStore.subscribe((state, prev) => {
      if (state.sessionGeneration !== prev.sessionGeneration) {
        clear();
        pending.current?.();
      }
    });
    return () => {
      subscription.remove();
      auth();
      unsubscribe();
      pending.current?.();
      clearCommand();
      current.current = null;
    };
  }, [accept, clear, clearCommand]);

  const start: StartRunning = async (requested, startCountdown) => {
    const session = getSessionSnapshot();
    if (!watchSyncBridge?.sendRunCommand) return phone.startRunning(requested, startCountdown);
    if (!session.userId) throw new RunningStartError('cancelled', 'No active user');
    if (pending.current || phoneStarting.current || current.current)
      throw new RunningStartError('cancelled', 'Already started');
    const sessionId = randomUUID().toLowerCase();
    const ownerUserId = String(session.userId);
    const valid = () => isSessionCurrent(session) && (!requested || requested());
    setWaiting(true);
    try {
      // A delayed prepare can never start an exercise. Only commit while this request is live.
      const selected = await new Promise<WatchState | null>((resolve, reject) => {
        let committed = false;
        let retry: ReturnType<typeof setInterval> | undefined;
        const finish = (value: WatchState | null, cancel = false) => {
          if (pending.current !== receive) return;
          clearInterval(retry);
          clearTimeout(timeout);
          pending.current = null;
          if (cancel || !valid())
            reject(new RunningStartError('cancelled', 'Watch start cancelled'));
          else resolve(value);
        };
        const unavailable = () => {
          if (pending.current !== receive) return;
          if (valid()) showWatchConnectionAlert();
          finish(null, true);
        };
        const send = async (launch = false) => {
          if (!valid()) return finish(null, true);
          const action = committed ? 'start' : 'prepare';
          try {
            return await watchSyncBridge?.sendRunCommand?.({
              ownerUserId,
              sessionId,
              action,
              launch,
              updatedAtMs: Date.now(),
            });
          } catch {
            // Keep retrying until the deadline. A failed send cannot establish watch absence.
          }
        };
        const startWatch = () => {
          if (pending.current !== receive) return;
          if (!valid()) return finish(null, true);
          timeout = setTimeout(() => {
            if (valid()) Alert.alert('워치 연결 확인', '워치에서 러닝이 시작됐는지 확인해 주세요.');
            finish(null, true);
          }, 8000);
          retry = setInterval(() => void send(), WATCH_RETRY_MS);
          void send();
        };
        const receive = (msg?: Message) => {
          if (!msg) return finish(null, true);
          if ('source' in msg) return finish(msg);
          if (msg.sessionId !== sessionId) return;
          if (msg.state === 'cancelled' || (msg.state === 'unavailable' && !committed))
            return unavailable();
          if (msg.state === 'ready' && !committed) {
            if (!valid()) return finish(null, true);
            committed = true;
            clearInterval(retry);
            clearTimeout(timeout);
            if (startCountdown) void startCountdown().then(startWatch, () => finish(null, true));
            else startWatch();
          }
        };
        pending.current = receive;
        let timeout = setTimeout(unavailable, 5000);
        // Include discovery in the prepare deadline. Older command bridges can still reach a
        // watch, but only an explicit negative discovery result may select the phone.
        let checkPresence = !!watchSyncBridge?.hasWatch;
        let checking = false;
        const prepare = async (launch = false) => {
          if (pending.current !== receive || committed || checking) return;
          if (!checkPresence) return send(launch);
          checking = true;
          let hasWatch: boolean | null | undefined;
          try {
            hasWatch = await watchSyncBridge?.hasWatch?.();
          } catch {
            checkPresence = false;
          }
          if (pending.current !== receive || committed) return;
          if (hasWatch === false) return finish(null);
          // WCSession can still be activating. Retry a nil result only until pairing or a
          // successful prepare send establishes that a watch exists.
          const sent = await send(launch || hasWatch === true);
          if (hasWatch || sent) checkPresence = false;
          checking = false;
        };
        retry = setInterval(() => void prepare(), WATCH_RETRY_MS);
        void prepare(true);
      });
      // A live workout can arrive between a negative lookup and this continuation.
      const watchRun = current.current ?? selected;
      if (watchRun) return project(watchRun).currentRecord;
      if (!valid()) throw new RunningStartError('cancelled', 'Watch start cancelled');
      phoneStarting.current = true;
      return await phone.startRunning(requested, startCountdown);
    } finally {
      phoneStarting.current = false;
      setWaiting(false);
    }
  };
  const control = async (action: 'pause' | 'resume' | 'stop') => {
    const target = current.current;
    if (
      !target ||
      target.state === 'finished' ||
      (action === 'pause' && target.state !== 'running') ||
      (action === 'resume' && target.state !== 'paused') ||
      commandTimer.current !== null ||
      String(getSessionSnapshot().userId) !== target.ownerUserId
    )
      return;
    const failed = () => {
      if (commandTimer.current !== timer) return;
      clearCommand();
      showWatchConnectionAlert();
    };
    const timer = setTimeout(failed, 5000);
    commandTimer.current = timer;
    const sent = await watchSyncBridge
      ?.sendRunCommand?.({
        sessionId: target.sessionId,
        ownerUserId: target.ownerUserId,
        action,
        updatedAtMs: Date.now(),
      })
      .catch(() => false);
    if (!sent) failed();
  };
  return {
    values: run && project(run),
    waiting,
    start,
    pause: () => {
      void control('pause');
    },
    resume: () => {
      void control('resume');
      return false;
    },
    end: async () => {
      await control('stop');
      return null;
    },
    reset: () => {
      clear();
      phone.resetRunning();
    },
  };
}
