import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, NativeEventEmitter, Platform } from 'react-native';
import { randomUUID } from 'expo-crypto';
import {
  getSessionSnapshot,
  isSessionCurrent,
  useAuthStore,
} from '~/features/auth/stores/authStore';
import { WatchBackup, type WatchReading } from '~/features/watchSync/WatchBackup';
import { gpsKey } from '~/features/watchSync/watchHandoff';
import { clearWatchPhoneGps } from '~/features/watchSync/watchPhoneGps';
import {
  finishOnPhone,
  reservePhoneFinish,
  wasFinishedOnPhone,
  onWatchCompletion,
  watchSyncBridge,
} from '~/features/watchSync/watchSyncService';
import { RunningState, useAppStore } from '~/stores/app/appStore';
import { runningService } from '../../api/runningApi';
import type { Location } from '../../models/Location';
import { RunningStartError } from '../../models/RunningStartError';
import { RUN_PREVIEW_MS } from '../../services/LocationService';
import type { RunningRecord } from '../../models/RunningRecord';
import type { StartRunning, UseRunningLifecycleReturn } from './types';

interface WatchState extends WatchReading {
  endTimestamp?: number;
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
      state: 'ready' | 'needsPrepare' | 'unavailable' | 'cancelled' | 'control';
      action?: 'pause' | 'resume' | 'stop';
    };

const WATCH_RETRY_MS = 900;
const WATCH_PREPARE_MS = 5000;
const WATCH_START_MS = 8000;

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
          endTimestamp: run.endTimestamp ?? Math.floor(run.updatedAtMs / 1000),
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
  const backup = useRef<WatchBackup | null>(null);
  const finishing = useRef<string | null>(null);
  const generation = useRef(0);
  const identifying = useRef<Promise<void> | null>(null);
  const present = useCallback((snapshot: WatchState) => {
    const shown = backup.current?.display(snapshot, Date.now()) ?? snapshot;
    setRun(shown);
    const state =
      shown.state === 'finished'
        ? RunningState.Finished
        : shown.state === 'paused'
          ? RunningState.Paused
          : RunningState.Running;
    const store = useAppStore.getState();
    if (store.runningState !== state) store.setRunningState(state);
  }, []);
  const ensureBackup = useCallback(
    (target: Pick<WatchState, 'sessionId' | 'ownerUserId' | 'source'>) => {
      if (
        backup.current?.key.sessionId !== target.sessionId ||
        backup.current.key.source !== target.source
      ) {
        void backup.current?.stop();
        backup.current = new WatchBackup(gpsKey(target), () => {
          const latest = current.current;
          if (latest && latest.state !== 'finished') present(latest);
        });
      }
      return backup.current;
    },
    [present],
  );
  const actions = useRef(phone);
  actions.current = phone;
  const pending = useRef<((message?: Message) => void) | null>(null);
  const retryPending = useRef<((failedId?: string) => void) | null>(null);
  const pairedUntil = useRef(0);
  const previewWatch = useCallback(async () => {
    const session = getSessionSnapshot();
    if (!session.userId || pending.current || current.current || !watchSyncBridge?.hasWatch)
      return null;
    const paired = await watchSyncBridge.hasWatch().catch(() => null);
    if (!isSessionCurrent(session) || pending.current || current.current) return null;
    pairedUntil.current = paired ? Date.now() + RUN_PREVIEW_MS : 0;
    return paired;
  }, []);
  const [waiting, setWaiting] = useState(false);
  const [startSent, setStartSent] = useState(false);
  const phoneStarting = useRef(false);
  const lastControl = useRef(0);
  const retired = useRef('');
  const commandTimer = useRef<{
    timer: ReturnType<typeof setTimeout>;
    action: 'pause' | 'resume' | 'stop';
    at: number;
  } | null>(null);
  const clearCommand = useCallback(() => {
    if (commandTimer.current !== null) clearTimeout(commandTimer.current.timer);
    commandTimer.current = null;
  }, []);
  const clear = useCallback(() => {
    if (current.current) retired.current = current.current.sessionId;
    generation.current++;
    identifying.current = null;
    current.current = null;
    finishing.current = null;
    void backup.current?.stop();
    backup.current = null;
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
      const controlling = commandTimer.current !== null;
      if (
        next.state === 'finished' ||
        (previous?.state !== next.state && commandTimer.current?.action !== 'stop')
      )
        clearCommand();
      current.current = next;
      const capture = ensureBackup(next);
      capture.receive(next);
      // Only rejoin the same interrupted workout if the phone is still measuring it.
      if (
        next.state === 'paused' &&
        next.interruptedAtMs &&
        capture.continuing &&
        previous?.interruptedAtMs !== next.interruptedAtMs &&
        !controlling
      ) {
        void watchSyncBridge
          ?.sendRunCommand?.({
            ownerUserId: next.ownerUserId,
            sessionId: next.sessionId,
            action: 'resume',
            updatedAtMs: Date.now(),
          })
          .catch(() => {});
      }
      present(next);
      pending.current?.(next);
    },
    [clearCommand, ensureBackup, present],
  );

  const commit = useCallback(
    async (target: WatchState, at: number) => {
      const capture = backup.current;
      if (!capture || finishing.current || capture.key.sessionId !== target.sessionId) return false;
      const session = getSessionSnapshot();
      const version = generation.current;
      finishing.current = target.sessionId;
      const release = reservePhoneFinish(capture.key);
      clearCommand();
      try {
        const record = await capture.finish(target, at);
        // A confirmed stop belongs to the authenticated session, even after the screen closes.
        if (!isSessionCurrent(session)) return false;
        if (current.current?.sessionId === target.sessionId && current.current.state === 'finished')
          return false;
        await finishOnPhone(record);
        return isSessionCurrent(session);
      } finally {
        release();
        if (version === generation.current) finishing.current = null;
      }
    },
    [clearCommand],
  );

  useEffect(() => {
    if (!watchSyncBridge?.sendRunCommand) return;
    const foreground = AppState.addEventListener('change', (state) => {
      if (state === 'active') backup.current?.resumeCapture();
    });
    const emitter = new NativeEventEmitter(watchSyncBridge);
    const reachable = emitter.addListener('watchRunReachable', () => retryPending.current?.());
    const failed = emitter.addListener('watchRunStartSendFailure', (id: string) =>
      retryPending.current?.(id),
    );
    const subscription = emitter.addListener('watchRunLive', (msg: Message) => {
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
      if (msg.state === 'ready' || msg.state === 'needsPrepare' || msg.state === 'unavailable') {
        pending.current?.(msg);
        return;
      }
      if (msg.state === 'cancelled') {
        if (msg.sessionId === current.current?.sessionId) {
          if (current.current.state === 'finished' || finishing.current) return;
          if (backup.current?.hasSamples) {
            void commit(current.current, Date.now()).catch(showWatchConnectionAlert);
            return;
          }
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
      // A delayed watch wake-up or a process restart must not reopen a phone finish.
      if (finishing.current === msg.sessionId) return;
      const reading = { ...msg, receivedAtMs: Date.now() };
      if (msg.sessionId === current.current?.sessionId && current.current.state !== 'finished') {
        accept(reading);
        return;
      }
      const version = generation.current;
      const lookup = wasFinishedOnPhone(gpsKey(msg))
        .then((settled) => {
          if (version !== generation.current || !isSessionCurrent(session)) return;
          if (settled) {
            if (msg.state !== 'finished')
              void watchSyncBridge
                ?.sendRunCommand?.({
                  ownerUserId: msg.ownerUserId,
                  sessionId: msg.sessionId,
                  action: 'stop',
                  updatedAtMs: Date.now(),
                })
                .catch(() => {});
            return;
          }
          if (
            !actions.current.currentRecord &&
            !actions.current.isStarting &&
            !phoneStarting.current &&
            finishing.current !== msg.sessionId
          )
            accept(reading);
        })
        .catch(() => {
          console.warn('[WatchSync] Could not check the phone finish receipt');
        })
        .finally(() => {
          if (identifying.current === lookup) identifying.current = null;
        });
      identifying.current = lookup;
    });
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
        endTimestamp: record.endTimestamp,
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
        pairedUntil.current = 0;
        clear();
        pending.current?.();
      }
    });
    return () => {
      generation.current += 1;
      foreground.remove();
      void backup.current?.stop();
      backup.current = null;
      subscription.remove();
      reachable.remove();
      failed.remove();
      auth();
      unsubscribe();
      pending.current?.();
      clearCommand();
      current.current = null;
    };
  }, [accept, clear, clearCommand, commit]);

  const start: StartRunning = async (requested, startCountdown) => {
    const tapMs = Date.now();
    const session = getSessionSnapshot();
    if (!watchSyncBridge?.sendRunCommand) return phone.startRunning(requested, startCountdown);
    if (!session.userId) throw new RunningStartError('cancelled', 'No active user');
    if (pending.current || phoneStarting.current || current.current)
      throw new RunningStartError('cancelled', 'Already started');
    const sessionId = randomUUID().toLowerCase();
    if (Platform.OS === 'ios' && (__DEV__ || process.env.EXPO_PUBLIC_ENV === 'develop')) {
      try {
        watchSyncBridge.traceRunStart?.(sessionId, tapMs);
      } catch {
        // Diagnostics must never prevent a watch start.
      }
    }
    const ownerUserId = String(session.userId);
    const valid = () => isSessionCurrent(session) && (!requested || requested());
    let countdown: Promise<void> | undefined;
    const source = Platform.OS === 'ios' ? 'APPLE_WATCH' : 'WEAR_OS';
    const target = { sessionId, ownerUserId, source } as const;
    let sentAt = 0;
    setWaiting(true);
    try {
      // A delayed prepare can never start an exercise. Only commit while this request is live.
      const selected = await new Promise<WatchState | null>((resolve, reject) => {
        let phase: 'discovery' | 'prepare' | 'ready' | 'start' | 'recover' = 'discovery';
        let countdownStarted = false;
        let countdownDone = !startCountdown;
        let lastReplyMs = 0;
        let retry: ReturnType<typeof setInterval> | undefined;
        const send = async (action: 'prepare' | 'start' | 'cancel', launch = false) => {
          try {
            return await watchSyncBridge?.sendRunCommand?.({
              ownerUserId,
              sessionId,
              action,
              launch,
              updatedAtMs: Date.now(),
            });
          } catch {
            // A failed send cannot establish watch absence.
            return false;
          }
        };
        const finish = (value: WatchState | null, cancel = false) => {
          if (pending.current !== receive) return;
          clearInterval(retry);
          clearTimeout(timeout);
          pending.current = null;
          retryPending.current = null;
          if (phase !== 'discovery' && (cancel || value?.sessionId !== sessionId))
            void send('cancel');
          if (cancel || !valid())
            reject(new RunningStartError('cancelled', 'Watch start cancelled'));
          else resolve(value);
        };
        const unavailable = () => {
          if (pending.current !== receive) return;
          finish(null);
        };
        let retriedFailure = false;
        const retryStart = (launch = false) => {
          if (pending.current !== receive) return;
          if (!valid()) return finish(null, true);
          if (phase === 'recover') {
            void send('prepare', launch);
            return;
          }
          void send('start', launch).then(async (sent) => {
            if (!sent && identifying.current) await identifying.current;
            if (!sent && pending.current === receive) retryPending.current?.(sessionId);
          });
        };
        const startWatch = () => {
          if (pending.current !== receive || phase !== 'ready' || !countdownDone) return;
          if (!valid()) return finish(null, true);
          phase = 'start';
          setStartSent(true);
          sentAt = Date.now();
          ensureBackup(target).capture(sentAt);
          timeout = setTimeout(() => {
            if (!valid()) return finish(null, true);
            // The watch may already be running. Use the same ID until it reports back.
            if (!backup.current?.available) {
              showWatchConnectionAlert();
              return finish(null, true);
            }
            accept({
              ...target,
              state: 'running',
              startTimestamp: Math.floor(sentAt / 1000),
              updatedAtMs: sentAt,
              elapsedSec: 0,
              distanceMeters: 0,
              distanceMeasured: false,
            });
          }, WATCH_START_MS);
          retry = setInterval(retryStart, WATCH_RETRY_MS);
          retryStart();
        };
        const countOnce = () => {
          if (countdownStarted || !startCountdown || pending.current !== receive) return;
          countdownStarted = true;
          countdown = startCountdown();
          void countdown.then(
            () => {
              countdownDone = true;
              startWatch();
            },
            () => finish(null, true),
          );
        };
        const receive = (msg?: Message) => {
          if (!msg) return finish(null, true);
          if ('source' in msg) return finish(msg);
          if (msg.sessionId !== sessionId || msg.updatedAtMs < lastReplyMs) return;
          lastReplyMs = msg.updatedAtMs;
          if (msg.state === 'cancelled' || (msg.state === 'unavailable' && !sentAt))
            return unavailable();
          // A restarted watch can lose its preparation. Keep the original start deadline.
          if (msg.state === 'needsPrepare' && phase === 'start') {
            phase = 'recover';
            return retryStart(true);
          }
          if (msg.state === 'ready' && phase === 'recover') {
            phase = 'start';
            return retryStart();
          }
          if (msg.state === 'ready' && (phase === 'discovery' || phase === 'prepare')) {
            if (!valid()) return finish(null, true);
            phase = 'ready';
            clearInterval(retry);
            clearTimeout(timeout);
            countOnce();
            startWatch();
          }
        };
        pending.current = receive;
        let timeout = setTimeout(unavailable, WATCH_PREPARE_MS);
        // A missing prepare reply can safely select the phone. No start has been committed.
        // A fresh positive result can start preparation. Absence must be confirmed at tap.
        const paired = Date.now() < pairedUntil.current;
        pairedUntil.current = 0;
        let checkPresence = !paired && !!watchSyncBridge?.hasWatch;
        let checking = false;
        let launch = true;
        const preparing = () =>
          pending.current === receive && (phase === 'discovery' || phase === 'prepare');
        const prepare = async () => {
          if (!preparing() || checking) return;
          if (!valid()) return finish(null, true);
          if (checkPresence) {
            checking = true;
            let hasWatch: boolean | null | undefined;
            try {
              hasWatch = await watchSyncBridge?.hasWatch?.();
            } catch {
              checkPresence = false;
            }
            if (!preparing()) return;
            if (!valid()) return finish(null, true);
            if (hasWatch === false) return finish(null);
            if (hasWatch) {
              checkPresence = false;
              countOnce();
            }
          }
          phase = 'prepare';
          // Once paired, a stuck transport callback must not hold up the next attempt.
          checking = checkPresence;
          const sent = await send('prepare', launch);
          if (sent && preparing()) {
            launch = false;
            checkPresence = false;
            countOnce();
          }
          checking = false;
        };
        retryPending.current = (failedId) => {
          if (failedId !== undefined) {
            if (failedId !== sessionId || retriedFailure || phase !== 'start') return;
            retriedFailure = true;
          }
          if (phase === 'start' || phase === 'recover') retryStart();
          else if (preparing()) void prepare();
        };
        if (paired) countOnce();
        retry = setInterval(() => void prepare(), WATCH_RETRY_MS);
        void prepare();
      });
      // A live workout can arrive between a negative lookup and this continuation.
      if (!selected && identifying.current) await identifying.current;
      const watchRun = current.current ?? selected;
      if (watchRun) return project(watchRun).currentRecord;
      if (!valid()) throw new RunningStartError('cancelled', 'Watch start cancelled');
      phoneStarting.current = true;
      if (sentAt) {
        await backup.current?.stop();
        backup.current = null;
        await clearWatchPhoneGps(gpsKey(target));
      }
      if (countdown) await countdown;
      if (!valid()) throw new RunningStartError('cancelled', 'Watch start cancelled');
      return await phone.startRunning(requested, countdown ? undefined : startCountdown);
    } finally {
      if (!current.current && backup.current?.key.sessionId === sessionId) {
        void backup.current.stop();
        backup.current = null;
      }
      phoneStarting.current = false;
      setStartSent(false);
      setWaiting(false);
    }
  };
  const control = async (action: 'pause' | 'resume' | 'stop') => {
    const target = current.current;
    const capture = backup.current;
    const at = Date.now();
    if (
      !target ||
      !capture ||
      target.state === 'finished' ||
      finishing.current ||
      String(getSessionSnapshot().userId) !== target.ownerUserId
    )
      return;
    const pendingCommand = commandTimer.current;
    if (pendingCommand) {
      if (action !== 'stop' || pendingCommand.action === 'stop') return;
      clearCommand();
      if (capture.available && capture.disconnected(target, at))
        capture.control(pendingCommand.action, target, pendingCommand.at);
    }
    const state = capture.display(target, at).state;
    if ((action === 'pause' && state !== 'running') || (action === 'resume' && state !== 'paused'))
      return;
    const fallback = async () => {
      if (current.current?.sessionId !== target.sessionId || current.current.state === 'finished')
        return false;
      // A final snapshot can land between the tap and a failed transport reply.
      const latest = current.current;
      if (action === 'stop')
        return commit((latest.receivedAtMs ?? latest.updatedAtMs) <= at ? latest : target, at);
      if (!capture.available) {
        showWatchConnectionAlert();
        return false;
      }
      capture.control(action, latest, at);
      present(latest);
      return true;
    };
    const send = () =>
      watchSyncBridge
        ?.sendRunCommand?.({
          sessionId: target.sessionId,
          ownerUserId: target.ownerUserId,
          action,
          updatedAtMs: at,
        })
        .catch(() => false);
    if (capture.disconnected(target, at) && (capture.available || action === 'stop')) {
      if (await fallback()) void send();
      return;
    }
    const timer = setTimeout(() => {
      if (commandTimer.current?.timer !== timer) return;
      clearCommand();
      void fallback().catch(showWatchConnectionAlert);
    }, 5000);
    commandTimer.current = { timer, action, at };
    const sent = await send();
    if (!sent && commandTimer.current?.timer === timer) {
      clearCommand();
      await fallback();
    }
  };
  return {
    values: run && project(run),
    waiting,
    previewWatch,
    startSent,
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
