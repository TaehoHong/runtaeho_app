import { calculateHaversineDistance } from '~/shared/utils/DistanceUtils';

export interface GpsSample {
  latitude: number;
  longitude: number;
  timestampMs: number;
  speedMps?: number;
  speedAccuracyMps?: number;
  accuracyMeters?: number;
}

export interface GpsPaceSignal {
  timestampMs: number;
  speedMps?: number;
  speedAccuracyMps?: number;
  accuracyMeters?: number;
  distanceDeltaMeters?: number;
  distanceMeters?: number;
  // A pace-only native speed must not refresh the coordinate distance window.
  distanceObservationValid?: boolean;
  lastPaceUnavailableTimestampMs?: number;
}

interface NativePosition {
  timestamp: number;
  coords: {
    latitude: number;
    longitude: number;
    speed: number | null;
    accuracy: number | null;
    hasSpeed?: boolean;
    speedAccuracy?: number | null;
  };
}

export const createGpsSample = ({ timestamp, coords }: NativePosition): GpsSample => ({
  latitude: coords.latitude,
  longitude: coords.longitude,
  timestampMs: timestamp,
  // Older native builds cannot distinguish Android's missing speed from a real zero.
  ...(coords.hasSpeed !== false &&
    coords.speed !== null &&
    (coords.hasSpeed === true || coords.speed > 0) && { speedMps: coords.speed }),
  ...(coords.speedAccuracy != null && { speedAccuracyMps: coords.speedAccuracy }),
  ...(coords.accuracy !== null && { accuracyMeters: coords.accuracy }),
});

export const getReliableGpsSpeed = (sample: GpsPaceSignal): number | undefined => {
  const { speedMps, speedAccuracyMps } = sample;
  if (speedMps === undefined || !Number.isFinite(speedMps) || speedMps < 0) return undefined;
  if (
    speedAccuracyMps !== undefined &&
    (!Number.isFinite(speedAccuracyMps) ||
      speedAccuracyMps < 0 ||
      speedAccuracyMps > MAX_SPEED_ERROR_MPS)
  ) {
    return undefined;
  }
  return speedMps;
};

export const createGpsPaceSignal = (
  sample: GpsSample,
  result: GpsFilterResult,
  distanceMeters: number,
): GpsPaceSignal => {
  // Use the full observation interval, not a burst of previously withheld distance.
  const speedMps = result.useDistanceForPace ? result.speedMps : getReliableGpsSpeed(sample);
  const distanceObservationValid =
    result.acceptedForDistance ||
    result.acceptedForPath ||
    result.reason === 'DISTANCE_BELOW_MIN' ||
    result.reason === 'STATIONARY';
  return {
    timestampMs: sample.timestampMs,
    ...(speedMps !== undefined && { speedMps }),
    ...(!result.useDistanceForPace &&
      sample.speedAccuracyMps !== undefined && { speedAccuracyMps: sample.speedAccuracyMps }),
    ...(sample.accuracyMeters !== undefined && { accuracyMeters: sample.accuracyMeters }),
    ...(result.lastPaceUnavailableTimestampMs !== undefined && {
      lastPaceUnavailableTimestampMs: result.lastPaceUnavailableTimestampMs,
    }),
    distanceObservationValid,
    ...(distanceObservationValid && {
      distanceDeltaMeters: result.acceptedForDistance ? result.distanceMeters : 0,
      // Pace keeps sub-threshold progress; recorded distance still requires the 3m gate.
      distanceMeters:
        distanceMeters + (result.reason === 'DISTANCE_BELOW_MIN' ? result.distanceMeters : 0),
    }),
  };
};

export interface GpsFilterConfig {
  maxAccuracyMeters: number;
  minDistanceMeters: number;
  maxSpeedKmh: number;
  stationarySpeedMps: number;
  stationaryRadiusMeters: number;
  maxDeltaSeconds: number;
}

export type GpsRejectReason =
  | 'OK'
  | 'NO_PREVIOUS_SAMPLE'
  | 'INVALID_COORDINATE'
  | 'INVALID_TIMESTAMP'
  | 'LOW_ACCURACY'
  | 'TIME_GAP_TOO_LARGE'
  | 'SPEED_TOO_FAST'
  | 'DISTANCE_BELOW_MIN'
  | 'STATIONARY'
  | 'JUMP_QUARANTINED';

export interface GpsFilterResult {
  deltaStartMs?: number;
  acceptedForDistance: boolean;
  acceptedForPath: boolean;
  acceptedForPace: boolean;
  distanceMeters: number;
  speedMps: number;
  reason: GpsRejectReason;
  useDistanceForPace?: boolean;
  lastPaceUnavailableTimestampMs?: number;
}

export interface GpsFilterState {
  motionWindow?: GpsSample[];
  weakFixes?: GpsSample[];
  lastAcceptedSample: GpsSample | null;
  lastRawSample: GpsSample | null;
  pendingCandidate: GpsSample | null;
  // Preserve ordering without putting a rejected position in the distance state.
  lastPaceOnlyTimestampMs?: number | null;
  lastPaceUnavailableTimestampMs?: number | null;
}

export interface GpsFilterEvaluation {
  result: GpsFilterResult;
  nextState: GpsFilterState;
}

export const DEFAULT_GPS_FILTER_CONFIG: GpsFilterConfig = {
  maxAccuracyMeters: 25,
  minDistanceMeters: 3,
  maxSpeedKmh: 36,
  stationarySpeedMps: 0.8,
  stationaryRadiusMeters: 6,
  maxDeltaSeconds: 15,
};

const isFiniteNumber = (value: number | undefined | null): value is number =>
  typeof value === 'number' && Number.isFinite(value);

export const MAX_ROUTE_ACCURACY_METERS = 50;
const isValidCoordinate = ({ latitude, longitude }: GpsSample) =>
  Number.isFinite(latitude) &&
  Math.abs(latitude) <= 90 &&
  Number.isFinite(longitude) &&
  Math.abs(longitude) <= 180;

const SENSOR_SPEED_GRACE_MPS = 2;
const MAX_SPEED_ERROR_MPS = 0.5;
const SENSOR_SPEED_MULTIPLIER = 2.5;
const PACE_SIGNAL_EXPIRY_MS = 5000;
const CANDIDATE_CONFIRMATION_MAX_GAP_SECONDS = 2;
const STATIONARY_CONFIRMATION_SECONDS = 3;
const MOTION_SAMPLE_INTERVAL_MS = 750;
const MOTION_JITTER_METERS = 0.5;

const cloneSample = (sample: GpsSample | null): GpsSample | null => (sample ? { ...sample } : null);

export const createInitialGpsFilterState = (seed: Partial<GpsFilterState> = {}): GpsFilterState => {
  const lastAcceptedSample = cloneSample(seed.lastAcceptedSample ?? null);
  const lastRawSample = cloneSample(seed.lastRawSample ?? lastAcceptedSample);

  return {
    ...(seed.motionWindow && { motionWindow: seed.motionWindow.map((fix) => ({ ...fix })) }),
    ...(seed.weakFixes && { weakFixes: seed.weakFixes.map((fix) => ({ ...fix })) }),
    lastAcceptedSample,
    lastRawSample,
    pendingCandidate: cloneSample(seed.pendingCandidate ?? null),
    lastPaceOnlyTimestampMs: seed.lastPaceOnlyTimestampMs ?? null,
    lastPaceUnavailableTimestampMs: seed.lastPaceUnavailableTimestampMs ?? null,
  };
};

export const cloneGpsFilterState = (state: GpsFilterState): GpsFilterState =>
  createInitialGpsFilterState(state);

const rejected = (
  reason: GpsRejectReason,
  speedMps: number = 0,
  acceptedForPace: boolean = false,
  distanceMeters: number = 0,
): GpsFilterResult => ({
  acceptedForDistance: false,
  acceptedForPath: false,
  acceptedForPace,
  distanceMeters,
  speedMps,
  reason,
});

interface DeltaMetrics {
  deltaStartMs: number;
  deltaSeconds: number;
  distanceMeters: number;
  distanceSpeedMps: number;
  fusedSpeedMps: number;
  validationSpeedMps: number;
}

const computeDeltaMetrics = (
  previousSample: GpsSample,
  currentSample: GpsSample,
): DeltaMetrics | null => {
  const deltaSeconds = (currentSample.timestampMs - previousSample.timestampMs) / 1000;
  if (!isFiniteNumber(deltaSeconds) || deltaSeconds <= 0) {
    return null;
  }

  const distanceMeters = calculateHaversineDistance(
    previousSample.latitude,
    previousSample.longitude,
    currentSample.latitude,
    currentSample.longitude,
  );

  const distanceSpeedMps = distanceMeters / deltaSeconds;
  const sensorSpeedMps = getReliableGpsSpeed(currentSample);
  const fusedSpeedMps = sensorSpeedMps ?? distanceSpeedMps;

  return {
    deltaStartMs: previousSample.timestampMs,
    deltaSeconds,
    distanceMeters,
    distanceSpeedMps,
    fusedSpeedMps,
    validationSpeedMps: Math.max(distanceSpeedMps, sensorSpeedMps ?? 0),
  };
};

const accepted = (reason: GpsRejectReason, metrics: DeltaMetrics): GpsFilterResult => ({
  deltaStartMs: metrics.deltaStartMs,
  acceptedForDistance: true,
  acceptedForPath: true,
  acceptedForPace: true,
  distanceMeters: metrics.distanceMeters,
  speedMps: metrics.fusedSpeedMps,
  reason,
});

// A fresh leg after a pause has no meaningful speed relative to the previous leg.
function isRouteJump(from: GpsSample, to: GpsSample, config: GpsFilterConfig): boolean {
  const delta = computeDeltaMetrics(from, to);
  return (
    !!delta &&
    delta.deltaSeconds <= config.maxDeltaSeconds &&
    delta.distanceMeters > config.stationaryRadiusMeters &&
    delta.distanceSpeedMps * 3.6 > config.maxSpeedKmh
  );
}

type WatchRoutePoint = GpsSample & { accuracy: number | null };

function shouldReplaceStart(
  first: WatchRoutePoint,
  candidate: WatchRoutePoint,
  next: WatchRoutePoint,
  stillJumping: boolean,
): boolean {
  if (isRouteJump(candidate, next, DEFAULT_GPS_FILTER_CONFIG)) return false;
  const limit = DEFAULT_GPS_FILTER_CONFIG.maxAccuracyMeters;
  const best = Math.min(candidate.accuracy ?? limit, next.accuracy ?? limit);
  if (stillJumping) return (first.accuracy ?? limit) > limit || best <= limit;
  return (
    Math.max(candidate.accuracy ?? Infinity, next.accuracy ?? Infinity) < (first.accuracy ?? 0)
  );
}

// Watch distances are already measured by the workout service. Only clean the route.
export function filterWatchRoute<T extends WatchRoutePoint>(points: T[]): T[] {
  const route: T[] = [];
  let lastTime = -Infinity;
  let firstInLeg = false;
  let alternateStart: T | undefined;
  for (const point of points) {
    // Never turn a malformed upload into an apparently valid workout.
    if (
      !isValidCoordinate(point) ||
      !Number.isSafeInteger(point.timestampMs) ||
      point.timestampMs < lastTime ||
      (point.accuracy !== null && (!Number.isFinite(point.accuracy) || point.accuracy < 0))
    ) {
      return points;
    }
    lastTime = point.timestampMs;
    if (point.accuracy !== null && point.accuracy > MAX_ROUTE_ACCURACY_METERS) continue;
    const previous = route[route.length - 1];
    if (previous?.timestampMs === point.timestampMs) continue;
    const startsLeg =
      !previous ||
      point.timestampMs - previous.timestampMs > DEFAULT_GPS_FILTER_CONFIG.maxDeltaSeconds * 1000;
    // Check the first position after each pause against two consecutive fixes.
    const jump = !startsLeg && isRouteJump(previous, point, DEFAULT_GPS_FILTER_CONFIG);
    if (!startsLeg && alternateStart && shouldReplaceStart(previous, alternateStart, point, jump)) {
      route[route.length - 1] = alternateStart;
    } else if (jump) {
      if (firstInLeg) alternateStart = point;
      continue;
    }
    firstInLeg = startsLeg;
    alternateStart = undefined;
    route.push(point);
  }
  return route;
}

const reanchored = (
  currentSample: GpsSample,
  reason: GpsRejectReason,
  speedMps: number = 0,
  acceptedForPace: boolean = false,
  distanceMeters: number = 0,
): GpsFilterEvaluation => ({
  result: rejected(reason, speedMps, acceptedForPace, distanceMeters),
  nextState: {
    lastAcceptedSample: cloneSample(currentSample),
    lastRawSample: cloneSample(currentSample),
    pendingCandidate: null,
    lastPaceOnlyTimestampMs: null,
  },
});

// Compare two consecutive legs independently of the distance anchor. A runner
// turning back can confirm the new direction without crossing the old anchor.
function consistentMotionSpeed(
  history: GpsSample[],
  current: GpsSample,
  distanceFromAnchor: number,
  config: GpsFilterConfig,
): number | null {
  const first = history[0];
  const middle = history[Math.floor(history.length / 2)];
  if (!first || !middle || history.length < 4) return null;
  const start = computeDeltaMetrics(first, middle);
  const end = computeDeltaMetrics(middle, current);
  const net = computeDeltaMetrics(first, current);
  if (!start || !end || !net) return null;
  // A single stride is sensitive to small lateral errors. Without usable speed,
  // corroborate a weak fix with both halves of the window instead.
  if (
    current.accuracyMeters !== undefined &&
    current.accuracyMeters > config.maxAccuracyMeters &&
    getReliableGpsSpeed(current) === undefined &&
    (Math.abs(start.distanceSpeedMps - net.distanceSpeedMps) > MAX_SPEED_ERROR_MPS ||
      Math.abs(end.distanceSpeedMps - net.distanceSpeedMps) > MAX_SPEED_ERROR_MPS)
  ) {
    return null;
  }
  if (
    net.deltaSeconds < STATIONARY_CONFIRMATION_SECONDS ||
    Math.max(net.distanceMeters, distanceFromAnchor) < config.stationaryRadiusMeters ||
    Math.min(start.distanceSpeedMps, end.distanceSpeedMps) < config.stationarySpeedMps ||
    Math.max(start.distanceSpeedMps, end.distanceSpeedMps) * 3.6 > config.maxSpeedKmh ||
    net.distanceMeters <= Math.hypot(start.distanceMeters, end.distanceMeters)
  ) {
    return null;
  }

  // Project the intermediate fixes onto the net direction. Side-to-side
  // wobble must not count as forward progress.
  let previous = 0;
  for (const fix of history.slice(1)) {
    const from = computeDeltaMetrics(first, fix);
    const to = computeDeltaMetrics(fix, current);
    if (!from || !to) return null;
    const along =
      (from.distanceMeters ** 2 + net.distanceMeters ** 2 - to.distanceMeters ** 2) /
      (2 * net.distanceMeters);
    // GPS may repeat a coordinate with a new timestamp. Allow a small wobble
    // relative to the furthest progress, without accumulating backward steps.
    if (
      along < previous - MOTION_JITTER_METERS ||
      along > net.distanceMeters + MOTION_JITTER_METERS
    ) {
      return null;
    }
    previous = Math.max(previous, along);
  }
  return net.distanceSpeedMps;
}

// A weak fix must agree with the direction and speed of the whole window.
function confirmWeakFix(
  state: GpsFilterState,
  fix: GpsSample,
  speed: number | undefined,
  config: GpsFilterConfig,
): GpsFilterEvaluation | null {
  const anchor = state.lastAcceptedSample;
  const history = state.weakFixes ?? (anchor ? [anchor] : []);
  const first = history[0];
  const last = history[history.length - 1];
  delete state.weakFixes;
  if (
    !anchor ||
    !first ||
    !last ||
    (speed !== undefined && speed < config.stationarySpeedMps) ||
    !isFiniteNumber(fix.accuracyMeters) ||
    fix.accuracyMeters <= config.maxAccuracyMeters ||
    fix.accuracyMeters > MAX_ROUTE_ACCURACY_METERS
  )
    return null;

  const elapsedMs = fix.timestampMs - last.timestampMs;
  if (elapsedMs > config.maxDeltaSeconds * 1000 || isRouteJump(last, fix, config)) {
    state.weakFixes = [fix];
    return null;
  }
  state.weakFixes = elapsedMs >= MOTION_SAMPLE_INTERVAL_MS ? [...history.slice(-3), fix] : history;
  // After signal loss, only count the confirmed leg starting at reacquisition.
  // Sparse, continuous updates can still include the anchor in this window.
  const useNewLeg =
    fix.timestampMs - anchor.timestampMs > config.maxDeltaSeconds * 1000 &&
    first.timestampMs > anchor.timestampMs;
  const delta = computeDeltaMetrics(useNewLeg ? first : anchor, fix);
  if (!delta) return null;
  const motion = consistentMotionSpeed(history, fix, delta.distanceMeters, config);
  if (motion === null) return null;
  for (const sample of [...history.slice(1), fix]) {
    const measured = getReliableGpsSpeed(sample);
    if (measured !== undefined && Math.abs(motion - measured) > MAX_SPEED_ERROR_MPS) return null;
  }

  if (
    delta.distanceMeters < config.minDistanceMeters ||
    Math.abs(delta.distanceSpeedMps - (speed ?? motion)) > MAX_SPEED_ERROR_MPS ||
    delta.validationSpeedMps * 3.6 > config.maxSpeedKmh
  )
    return null;
  return {
    result: {
      ...accepted('OK', delta),
      ...(speed === undefined && { useDistanceForPace: true, speedMps: motion }),
    },
    nextState: createInitialGpsFilterState({ lastAcceptedSample: fix, weakFixes: state.weakFixes }),
  };
}

const shouldQuarantineJump = (
  metrics: DeltaMetrics,
  config: GpsFilterConfig,
  sensorSpeedMps: number,
): boolean => {
  const sensorConsistencyBudget = Math.max(
    sensorSpeedMps * SENSOR_SPEED_MULTIPLIER,
    sensorSpeedMps + SENSOR_SPEED_GRACE_MPS,
  );

  return (
    metrics.distanceMeters > Math.max(config.minDistanceMeters, config.stationaryRadiusMeters) &&
    metrics.distanceSpeedMps > sensorConsistencyBudget
  );
};

const isPendingCandidateConfirmed = (
  pendingCandidate: GpsSample,
  currentSample: GpsSample,
  config: GpsFilterConfig,
): boolean => {
  const confirmationDistance = calculateHaversineDistance(
    pendingCandidate.latitude,
    pendingCandidate.longitude,
    currentSample.latitude,
    currentSample.longitude,
  );
  const confirmationRadius = Math.max(
    config.minDistanceMeters * 2,
    (pendingCandidate.accuracyMeters ?? 0) + (currentSample.accuracyMeters ?? 0),
  );

  return confirmationDistance <= confirmationRadius;
};

const reduceGpsSampleInternal = (
  state: GpsFilterState,
  currentSample: GpsSample,
  config: GpsFilterConfig = DEFAULT_GPS_FILTER_CONFIG,
  nowMs: number = Date.now(),
): GpsFilterEvaluation => {
  const currentState = cloneGpsFilterState(state);

  if (!isValidCoordinate(currentSample)) {
    return {
      result: rejected('INVALID_COORDINATE'),
      nextState: currentState,
    };
  }

  if (
    !isFiniteNumber(currentSample.timestampMs) ||
    currentSample.timestampMs > nowMs ||
    (currentState.lastRawSample !== null &&
      currentSample.timestampMs <= currentState.lastRawSample.timestampMs) ||
    (currentState.lastPaceOnlyTimestampMs != null &&
      currentSample.timestampMs <= currentState.lastPaceOnlyTimestampMs) ||
    (currentState.lastPaceUnavailableTimestampMs != null &&
      currentSample.timestampMs <= currentState.lastPaceUnavailableTimestampMs)
  ) {
    return {
      result: rejected('INVALID_TIMESTAMP'),
      nextState: currentState,
    };
  }

  const sensorSpeedMps = getReliableGpsSpeed(currentSample);
  if (sensorSpeedMps !== undefined && sensorSpeedMps * 3.6 > config.maxSpeedKmh) {
    return { result: rejected('SPEED_TOO_FAST'), nextState: currentState };
  }

  const canUseNativeSpeedForPace =
    sensorSpeedMps !== undefined &&
    sensorSpeedMps * 3.6 <= Math.min(config.maxSpeedKmh, DEFAULT_GPS_FILTER_CONFIG.maxSpeedKmh) &&
    currentSample.speedAccuracyMps !== undefined &&
    nowMs - currentSample.timestampMs < PACE_SIGNAL_EXPIRY_MS;

  if (
    currentSample.accuracyMeters !== undefined &&
    (!isFiniteNumber(currentSample.accuracyMeters) ||
      currentSample.accuracyMeters < 0 ||
      currentSample.accuracyMeters > config.maxAccuracyMeters)
  ) {
    const confirmed = confirmWeakFix(currentState, currentSample, sensorSpeedMps, config);
    if (confirmed) return confirmed;
    return {
      result: rejected('LOW_ACCURACY', sensorSpeedMps ?? 0, canUseNativeSpeedForPace),
      nextState: {
        ...currentState,
        pendingCandidate: null,
        lastPaceOnlyTimestampMs: canUseNativeSpeedForPace
          ? currentSample.timestampMs
          : (currentState.lastPaceOnlyTimestampMs ?? null),
      },
    };
  }

  delete currentState.weakFixes;
  const anchorSample = currentState.lastAcceptedSample ?? currentState.lastRawSample;
  if (!anchorSample) {
    return {
      result: {
        acceptedForDistance: false,
        acceptedForPath: true,
        acceptedForPace: true,
        distanceMeters: 0,
        speedMps: getReliableGpsSpeed(currentSample) ?? 0,
        reason: 'NO_PREVIOUS_SAMPLE',
      },
      nextState: {
        lastAcceptedSample: cloneSample(currentSample),
        lastRawSample: cloneSample(currentSample),
        pendingCandidate: null,
        lastPaceOnlyTimestampMs: null,
      },
    };
  }

  const anchorMetrics = computeDeltaMetrics(anchorSample, currentSample);
  if (!anchorMetrics) {
    return {
      result: rejected('INVALID_TIMESTAMP'),
      nextState: currentState,
    };
  }

  const localReference = currentState.lastRawSample ?? anchorSample;
  const localMetrics = computeDeltaMetrics(localReference, currentSample) ?? anchorMetrics;
  if (localMetrics.deltaSeconds > config.maxDeltaSeconds) {
    return reanchored(currentSample, 'TIME_GAP_TOO_LARGE');
  }

  if (anchorMetrics.validationSpeedMps * 3.6 > config.maxSpeedKmh) {
    return {
      result: rejected('SPEED_TOO_FAST', anchorMetrics.fusedSpeedMps, canUseNativeSpeedForPace),
      nextState: {
        ...currentState,
        lastPaceOnlyTimestampMs: canUseNativeSpeedForPace
          ? currentSample.timestampMs
          : (currentState.lastPaceOnlyTimestampMs ?? null),
        pendingCandidate: null,
      },
    };
  }

  const needsMotionCheck =
    sensorSpeedMps === undefined || sensorSpeedMps < config.stationarySpeedMps;
  if (needsMotionCheck) {
    const history = currentState.motionWindow ?? [localReference];
    const latest = history[history.length - 1];
    // Bound persisted history and avoid filling it with sub-second updates.
    currentState.motionWindow =
      !latest || currentSample.timestampMs - latest.timestampMs >= MOTION_SAMPLE_INTERVAL_MS
        ? [...history.slice(-3), currentSample]
        : history;
    const motionSpeed = consistentMotionSpeed(
      history,
      currentSample,
      anchorMetrics.distanceMeters,
      config,
    );
    if (localMetrics.distanceSpeedMps * 3.6 > config.maxSpeedKmh || motionSpeed === null) {
      if (
        anchorMetrics.deltaSeconds >= STATIONARY_CONFIRMATION_SECONDS &&
        anchorMetrics.distanceSpeedMps < config.stationarySpeedMps
      ) {
        return reanchored(currentSample, 'STATIONARY', sensorSpeedMps ?? 0, true);
      }
      return {
        result: rejected('STATIONARY', sensorSpeedMps ?? 0, true),
        nextState: {
          ...currentState,
          lastRawSample: cloneSample(currentSample),
          pendingCandidate: null,
        },
      };
    }
    anchorMetrics.fusedSpeedMps = motionSpeed;
  } else if (shouldQuarantineJump(anchorMetrics, config, sensorSpeedMps)) {
    const candidateGapSeconds = currentState.pendingCandidate
      ? (currentSample.timestampMs - currentState.pendingCandidate.timestampMs) / 1000
      : 0;
    if (
      currentState.pendingCandidate &&
      candidateGapSeconds > 0 &&
      candidateGapSeconds <= CANDIDATE_CONFIRMATION_MAX_GAP_SECONDS &&
      localMetrics.validationSpeedMps * 3.6 <= config.maxSpeedKmh &&
      isPendingCandidateConfirmed(currentState.pendingCandidate, currentSample, config)
    ) {
      return {
        result: accepted('OK', anchorMetrics),
        nextState: {
          lastAcceptedSample: cloneSample(currentSample),
          lastRawSample: cloneSample(currentSample),
          pendingCandidate: null,
          lastPaceOnlyTimestampMs: null,
        },
      };
    }

    return {
      result: rejected('JUMP_QUARANTINED', anchorMetrics.fusedSpeedMps, canUseNativeSpeedForPace),
      nextState: {
        ...currentState,
        lastRawSample: cloneSample(currentSample),
        pendingCandidate: cloneSample(currentSample),
      },
    };
  }

  // Short transverse errors can turn one stride into a 3m zigzag. Wait until
  // the sensor also supports that much travel instead of adding each detour.
  const speed = needsMotionCheck
    ? anchorMetrics.fusedSpeedMps
    : Math.max(getReliableGpsSpeed(anchorSample) ?? 0, sensorSpeedMps);
  const error = needsMotionCheck ? MAX_SPEED_ERROR_MPS : currentSample.speedAccuracyMps;
  const shortStride =
    speed * anchorMetrics.deltaSeconds < config.minDistanceMeters ||
    (anchorMetrics.deltaSeconds <= CANDIDATE_CONFIRMATION_MAX_GAP_SECONDS &&
      error !== undefined &&
      anchorMetrics.distanceSpeedMps > speed + error);
  if (anchorMetrics.distanceMeters < config.minDistanceMeters || shortStride) {
    return {
      result: {
        ...rejected(
          'DISTANCE_BELOW_MIN',
          anchorMetrics.fusedSpeedMps,
          true,
          anchorMetrics.distanceMeters,
        ),
        useDistanceForPace: needsMotionCheck,
      },
      nextState: {
        ...currentState,
        lastRawSample: cloneSample(currentSample),
        pendingCandidate: null,
      },
    };
  }

  return {
    result: { ...accepted('OK', anchorMetrics), useDistanceForPace: needsMotionCheck },
    nextState: {
      ...(needsMotionCheck &&
        currentState.motionWindow && { motionWindow: currentState.motionWindow }),
      lastAcceptedSample: cloneSample(currentSample),
      lastRawSample: cloneSample(currentSample),
      pendingCandidate: null,
      lastPaceOnlyTimestampMs: null,
    },
  };
};

export const reduceGpsSample = (
  state: GpsFilterState,
  currentSample: GpsSample,
  config: GpsFilterConfig = DEFAULT_GPS_FILTER_CONFIG,
  nowMs: number = Date.now(),
): GpsFilterEvaluation => {
  const evaluation = reduceGpsSampleInternal(state, currentSample, config, nowMs);
  const lastObservedTimestampMs = Math.max(
    state.lastRawSample?.timestampMs ?? -Infinity,
    state.lastPaceOnlyTimestampMs ?? -Infinity,
    state.lastPaceUnavailableTimestampMs ?? -Infinity,
  );
  const isNewObservation =
    isFiniteNumber(currentSample.timestampMs) &&
    currentSample.timestampMs <= nowMs &&
    currentSample.timestampMs > lastObservedTimestampMs;
  const lastPaceUnavailableTimestampMs =
    isNewObservation &&
    evaluation.result.reason !== 'INVALID_TIMESTAMP' &&
    !evaluation.result.acceptedForPace
      ? currentSample.timestampMs
      : (state.lastPaceUnavailableTimestampMs ?? null);

  // Retain the boundary on later signals even when UI ticks skip the rejected fix.
  return {
    result: {
      ...evaluation.result,
      ...(lastPaceUnavailableTimestampMs !== null && { lastPaceUnavailableTimestampMs }),
    },
    nextState: { ...evaluation.nextState, lastPaceUnavailableTimestampMs },
  };
};

export const evaluateGpsSample = (
  previousSample: GpsSample | null,
  currentSample: GpsSample,
  config: GpsFilterConfig = DEFAULT_GPS_FILTER_CONFIG,
): GpsFilterResult =>
  reduceGpsSample(
    createInitialGpsFilterState({
      lastAcceptedSample: previousSample,
      lastRawSample: previousSample,
    }),
    currentSample,
    config,
  ).result;
