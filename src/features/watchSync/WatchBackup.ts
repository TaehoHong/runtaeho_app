import type { WatchRecovery } from './types';
import { phoneCompletion, phoneMeters, supplement, type Gap } from './watchHandoff';
import {
  startWatchPhoneGps,
  stopWatchPhoneGps,
  readWatchPhoneGps,
  type PhoneSample,
  type GpsKey,
} from './watchPhoneGps';

export interface WatchReading extends WatchRecovery {
  ownerUserId: string;
  sessionId: string;
  source: GpsKey['source'];
  state: 'running' | 'paused' | 'finished';
  startTimestamp: number;
  updatedAtMs: number;
  receivedAtMs?: number;
  elapsedSec: number;
  distanceMeters: number;
  distanceMeasured?: boolean;
  speed?: number;
  heartRate?: number | undefined;
  cadence?: number | undefined;
  calories?: number;
}

const SILENCE_MS = 5000;

// One buffer per watch workout. Never write speculative phone totals into a watch snapshot.
export class WatchBackup {
  private samples: PhoneSample[] = [];
  private since: number | null = null;
  private open: number | null = null;
  private paused = false;
  private local: Gap[] = [];
  private revision = 0;
  private enabled = false;
  private tick?: ReturnType<typeof setInterval> | undefined;

  constructor(
    readonly key: GpsKey,
    private refresh: () => void,
  ) {}

  get available() {
    return this.enabled;
  }
  get continuing() {
    return this.open !== null && !this.paused;
  }
  get hasSamples() {
    return this.samples.length > 0;
  }

  capture(since: number, force = false) {
    if (this.since !== null && !force) return;
    this.since = this.since ?? since;
    const revision = ++this.revision;
    const append = (points: PhoneSample[]) => {
      if (this.revision !== revision) return;
      for (const p of points) {
        if (p.timestampMs > (this.samples.at(-1)?.timestampMs ?? 0)) this.samples.push(p);
      }
      this.refresh();
    };
    void startWatchPhoneGps(this.key, this.since, append)
      .then((granted) => {
        if (this.revision !== revision) return;
        this.enabled = granted;
        if (granted && !this.tick) this.tick = setInterval(this.refresh, 1000);
        if (granted) this.refresh();
      })
      .catch(() => {
        if (this.revision === revision) this.enabled = false;
      });
  }

  stop(cutoffMs?: number) {
    this.revision++;
    clearInterval(this.tick);
    this.tick = undefined;
    this.since = null;
    if (cutoffMs !== undefined)
      this.samples = this.samples.filter((p) => p.timestampMs <= cutoffMs);
    return stopWatchPhoneGps(this.key, cutoffMs).catch(() => undefined);
  }

  receive(reading: WatchReading) {
    // A powered-off workout awaiting recovery looks paused, but does not
    // represent a pause requested by the runner.
    const interrupted = reading.interruptedAtMs;
    if (interrupted && reading.state === 'paused') {
      // The watch checkpoint may include distance measured after the last live packet.
      this.local = this.local
        .filter((gap) => gap.endMs > interrupted)
        .map((gap) => ({ ...gap, startMs: Math.max(gap.startMs, interrupted) }));
      if (this.paused) return;
      if (this.since !== null && this.enabled) {
        this.open = Math.max(this.open ?? this.since, interrupted);
        return;
      }
    }
    this.open = null;
    this.paused = false;
    this.local = [];
    if (reading.state === 'running') this.capture(reading.receivedAtMs ?? reading.updatedAtMs);
    else void this.stop();
  }

  resumeCapture() {
    if (this.since !== null) this.capture(this.since, true);
  }

  private missing(run: WatchReading, now: number) {
    return this.enabled && run.state === 'running' && this.disconnected(run, now);
  }

  disconnected(run: WatchReading, now: number) {
    return (
      this.continuing || this.paused || now - (run.receivedAtMs ?? run.updatedAtMs) >= SILENCE_MS
    );
  }

  control(action: 'pause' | 'resume', run: WatchReading, now: number) {
    this.paused = action === 'pause';
    if (this.paused) {
      const startMs = this.open ?? run.receivedAtMs ?? run.updatedAtMs;
      if (now > startMs) this.local.push({ startMs, endMs: now });
      this.open = null;
      void this.stop(now);
    } else {
      this.open = now;
      this.capture(now);
    }
  }

  private intervals(run: WatchReading, now: number, ending = false) {
    const result = [...this.local];
    const start =
      this.open ??
      (!this.paused &&
      run.state === 'running' &&
      ((ending && this.enabled) || this.missing(run, now))
        ? (run.receivedAtMs ?? run.updatedAtMs)
        : null);
    if (start !== null && now > start) result.push({ startMs: start, endMs: now });
    return result;
  }

  display<T extends WatchReading>(run: T, now: number): T {
    if (run.state === 'finished') return run;
    const running = !this.paused && (this.open !== null || this.missing(run, now));
    if (!running && !this.paused && !run.recoveryGaps?.length) return run;
    const extra = supplement(this.samples, run.recoveryGaps ?? [], this.intervals(run, now));
    const last = this.samples.at(-1);
    return {
      ...run,
      state: running ? 'running' : this.paused ? 'paused' : run.state,
      elapsedSec: run.elapsedSec + extra.seconds,
      distanceMeters:
        run.distanceMeasured === false
          ? phoneMeters(run, this.samples, now)
          : run.distanceMeters + extra.distance,
      ...(running && {
        heartRate: undefined,
        cadence: undefined,
        speed: last && now - last.timestampMs <= 5000 ? last.speed : 0,
      }),
    };
  }

  async finish(run: WatchReading, now: number) {
    const gaps = this.intervals(run, now, true);
    const saved = await readWatchPhoneGps(this.key);
    const points = saved.length >= this.samples.length ? saved : this.samples;
    if (run.distanceMeasured === false && !points.length) throw new Error('Distance unavailable');
    return phoneCompletion(run, points, gaps, now);
  }
}
