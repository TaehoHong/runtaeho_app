import type { CompletedRunningRequest, WatchRecovery } from './types';
import {
  clearWatchPhoneGps,
  readWatchPhoneGps,
  type GpsKey,
  type PhoneSample,
} from './watchPhoneGps';

export type Gap = NonNullable<WatchRecovery['recoveryGaps']>[number];
type Snapshot = {
  sessionId: string;
  source: GpsKey['source'];
  ownerUserId: string;
  startTimestamp: number;
  updatedAtMs?: number;
  receivedAtMs?: number;
  distanceMeters: number;
  distanceMeasured?: boolean;
  elapsedSec: number;
  heartRate?: number | undefined;
  cadence?: number | undefined;
  calories?: number;
};

export function gpsKey(run: Pick<Snapshot, 'ownerUserId' | 'sessionId' | 'source'>): GpsKey {
  return { ownerUserId: Number(run.ownerUserId), sessionId: run.sessionId, source: run.source };
}

// Watch metrics are cumulative. A radio outage is not evidence of a measurement gap.
function distinctGaps(gaps: Gap[]): Gap[] {
  const result: Gap[] = [];
  for (const { startMs, endMs } of [...gaps].sort((a, b) => a.startMs - b.startMs)) {
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) continue;
    const last = result[result.length - 1];
    if (last && last.endMs >= startMs) last.endMs = Math.max(last.endMs, endMs);
    else result.push({ startMs, endMs });
  }
  return result;
}

function samplesDuring(samples: PhoneSample[], gap: Gap) {
  // Samples represent distance since the previous point. Exclude the left boundary.
  let lo = 0;
  let hi = samples.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (samples[mid]!.timestampMs <= gap.startMs) lo = mid + 1;
    else hi = mid;
  }
  let end = lo;
  while (end < samples.length && samples[end]!.timestampMs <= gap.endMs) end++;
  // The first GPS fix after reconnection may have started inside the outage.
  if ((samples[end]?.deltaStartMs ?? Infinity) < gap.endMs) end++;
  return samples.slice(lo, end);
}

function meters(samples: PhoneSample[], gap: Gap) {
  // Do not charge the whole leg to the device that happened to see its endpoint.
  return samples.reduce((total, { deltaStartMs, timestampMs, deltaMeters }) => {
    if (deltaStartMs === undefined || deltaStartMs >= timestampMs) return total + deltaMeters;
    const overlap = Math.min(timestampMs, gap.endMs) - Math.max(deltaStartMs, gap.startMs);
    return total + deltaMeters * (Math.max(0, overlap) / (timestampMs - deltaStartMs));
  }, 0);
}

// A reboot can span a phone pause or even the phone's own power loss.
// Only the observed portion of each capture can repair a past watch interruption.
function measuredGaps(samples: PhoneSample[], gaps: Gap[]) {
  const covered: Gap[] = [];
  for (const gap of distinctGaps(gaps)) {
    let last: Gap | undefined;
    let since: number | undefined;
    for (const point of samplesDuring(samples, gap)) {
      if (!last || point.activeSinceMs !== since) {
        since = point.activeSinceMs;
        last = { startMs: Math.max(gap.startMs, since ?? gap.startMs), endMs: point.timestampMs };
        covered.push(last);
      }
      last.endMs = Math.min(gap.endMs, point.timestampMs);
    }
  }
  return covered;
}

export function supplement(samples: PhoneSample[], gaps: Gap[], active: Gap[] = []) {
  let distance = 0;
  let elapsedMs = 0;
  for (const gap of distinctGaps([...measuredGaps(samples, gaps), ...active])) {
    distance += meters(samplesDuring(samples, gap), gap);
    elapsedMs += gap.endMs - gap.startMs;
  }
  return { distance, seconds: Math.floor(elapsedMs / 1000) };
}

function toPoint({ latitude, longitude, speed, altitude, accuracy, timestampMs }: PhoneSample) {
  return { latitude, longitude, speed, altitude, accuracy, timestampMs };
}

export function phoneMeters(run: Snapshot, samples: PhoneSample[], endMs: number) {
  const gap = { startMs: run.startTimestamp * 1000, endMs };
  return meters(samplesDuring(samples, gap), gap);
}

// Freeze the last watch totals and only add intervals that the phone owned.
// Phone GPS supplies the route while the watch's full file is still offline.
export function phoneCompletion(
  run: Snapshot & WatchRecovery,
  samples: PhoneSample[],
  gaps: Gap[],
  endedAt: number,
): CompletedRunningRequest {
  const startTimestamp = Math.floor(run.startTimestamp);
  const endTimestamp = Math.max(startTimestamp, Math.floor(endedAt / 1000));
  const intervals = distinctGaps(gaps);
  const extra = supplement(samples, run.recoveryGaps ?? [], intervals);
  const phoneStart = run.receivedAtMs ?? run.updatedAtMs ?? intervals[0]?.startMs ?? endedAt;
  const gpsPoints = samples
    .filter(
      ({ timestampMs }) =>
        timestampMs >= startTimestamp * 1000 &&
        timestampMs <= endedAt &&
        (timestampMs <= phoneStart ||
          intervals.some((gap) => timestampMs > gap.startMs && timestampMs <= gap.endMs)),
    )
    .slice(0, 100000)
    .map(toPoint);
  return {
    ...gpsKey(run),
    schemaVersion: 1,
    startTimestamp,
    endTimestamp,
    distance: Math.round(
      run.distanceMeasured === false
        ? phoneMeters(run, samples, endedAt)
        : run.distanceMeters + extra.distance,
    ),
    durationSec: Math.min(
      endTimestamp - startTimestamp,
      Math.floor(run.elapsedSec + extra.seconds),
    ),
    cadence: Math.round(run.cadence ?? 0),
    heartRate: Math.round(run.heartRate ?? 0),
    calorie: Math.round(run.calories ?? 0),
    gpsPoints,
  };
}

type Split = NonNullable<CompletedRunningRequest['items']>[number];

function alignSplits(items: Split[]) {
  // Fractional phone legs can become zero seconds or exceed the server's
  // 40 km/h split limit after rounding. Preserve totals across short neighbors.
  const needsTime = (split: Split) =>
    split.durationSec === 0 || split.distance * 3600 > split.durationSec * 40000;
  const result: Split[] = [];
  for (const item of items.sort((a, b) => a.startTimestamp - b.startTimestamp)) {
    let previous = result.at(-1);
    let next = { ...item, startTimestamp: previous?.endTimestamp ?? item.startTimestamp };
    while (previous && (needsTime(next) || needsTime(previous))) {
      result.pop();
      next = {
        ...(previous.durationSec >= next.durationSec ? previous : next),
        startTimestamp: previous.startTimestamp,
        endTimestamp: next.endTimestamp,
        distance: previous.distance + next.distance,
        durationSec: previous.durationSec + next.durationSec,
      };
      previous = result.at(-1);
    }
    result.push({ ...next, orderIndex: result.length });
  }
  return result;
}

export async function mergeWatchCompletion(
  input: CompletedRunningRequest,
): Promise<CompletedRunningRequest> {
  const { recoveryGaps = [], interruptedAtMs, interruptedFinishMs, ...record } = input;
  const gaps = [...recoveryGaps];
  if (interruptedAtMs && interruptedFinishMs)
    gaps.push({ startMs: interruptedAtMs, endMs: interruptedFinishMs });
  if (!gaps.length) return record;
  const samples = await readWatchPhoneGps(record);
  const added: PhoneSample[] = [];
  const items = [...(record.items ?? [])];
  let elapsedMs = 0;
  let totalMeters = 0;
  for (const gap of measuredGaps(samples, gaps)) {
    const last =
      interruptedAtMs &&
      interruptedFinishMs &&
      gap.startMs >= interruptedAtMs &&
      gap.endMs <= interruptedFinishMs;
    if (
      gap.startMs < record.startTimestamp * 1000 ||
      (!last && gap.endMs >= (record.endTimestamp + 1) * 1000)
    )
      continue;
    const points = samplesDuring(samples, gap);
    if (!points.length) continue;
    let start = Math.floor(gap.startMs / 1000);
    let end = Math.floor(gap.endMs / 1000);
    // Both native recorders start a resumed split at the previous split's end.
    // Its wall time contains the gap, while its active duration excludes it.
    const covering = items.findIndex(
      (item) =>
        item.startTimestamp <= start + 1 &&
        item.endTimestamp >= end - 1 &&
        item.endTimestamp - item.startTimestamp > item.durationSec,
    );
    const containing = items[covering];
    const nextMs = elapsedMs + gap.endMs - gap.startMs;
    let durationSec = Math.floor(nextMs / 1000) - (record.durationSec - input.durationSec);
    if (containing) {
      durationSec = Math.min(
        durationSec,
        containing.endTimestamp - containing.startTimestamp - containing.durationSec,
      );
    } else {
      // A final interruption has no following watch split. Keep adjacent
      // intervals contiguous since the server assigns points by end time.
      let previousEnd = record.startTimestamp;
      for (const item of items) {
        if (item.endTimestamp <= start + 1) previousEnd = Math.max(previousEnd, item.endTimestamp);
        else if (item.startTimestamp >= end - 1) end = Math.min(end, item.startTimestamp);
        else {
          durationSec = -1;
          break;
        }
      }
      start = previousEnd;
      durationSec = Math.min(durationSec, end - start);
    }
    if (durationSec < 0) continue;
    elapsedMs = nextMs;
    totalMeters += meters(points, gap);
    const distance = Math.round(totalMeters) - (record.distance - input.distance);
    if (containing) {
      items[covering] = {
        ...containing,
        endTimestamp: last ? Math.max(containing.endTimestamp, end) : containing.endTimestamp,
        distance: containing.distance + distance,
        durationSec: containing.durationSec + durationSec,
      };
    } else if (items.length)
      items.push({
        orderIndex: 0,
        startTimestamp: start,
        endTimestamp: end,
        durationSec,
        distance,
        minHeartRate: 0,
        maxHeartRate: 0,
        heartRate: 0,
        cadence: 0,
        gpsPoints: [],
      });
    record.durationSec += durationSec;
    record.distance += distance;
    if (last) record.endTimestamp = Math.max(record.endTimestamp, end);
    for (const point of points) {
      if (
        point.timestampMs >= start * 1000 &&
        point.timestampMs <= gap.endMs &&
        point.timestampMs < (end + 1) * 1000
      )
        added.push(point);
    }
  }
  if (record.durationSec === input.durationSec && record.distance === input.distance) return record;
  if (items.length > 10000) delete record.items;
  else if (items.length) record.items = alignSplits(items);
  if (added.length) {
    const stamps = new Set(record.gpsPoints.map((point) => point.timestampMs));
    const fill = added
      .filter((point) => !stamps.has(point.timestampMs))
      .slice(0, Math.max(0, 100000 - record.gpsPoints.length));
    record.gpsPoints = record.gpsPoints
      .concat(fill.map(toPoint))
      .sort((a, b) => a.timestampMs - b.timestampMs);
  }
  return record;
}

export async function clearWatchHandoff(key: GpsKey) {
  await clearWatchPhoneGps(key);
}
