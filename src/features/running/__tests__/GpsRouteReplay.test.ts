import {
  getGpsCorrectionStrategy,
  type GpsTrackingSource,
} from '../services/gps/GpsCorrectionStrategy';
import {
  createGpsPaceSignal,
  createGpsSample,
  createInitialGpsFilterState,
  reduceGpsSample,
} from '../services/gps/GpsFilter';
import {
  consumePaceSignal,
  createInitialPaceAccumulatorState,
  readPaceAccumulator,
} from '../services/gps/PaceFusion';

jest.mock('expo-location', () => ({
  Accuracy: { BestForNavigation: 6 },
  ActivityType: { Fitness: 3 },
}));

type Fix = {
  second: number;
  north: number;
  east?: number;
  speed?: number;
  speedAccuracy?: number;
  accuracy?: number;
  source?: GpsTrackingSource;
};

const minute = (fix: (second: number) => Omit<Fix, 'second'>) =>
  Array.from({ length: 61 }, (_, second) => ({ second, ...fix(second) }));

// A local metre grid lets the expected route length come from the course, not the filter.
const degrees = 180 / (6371000 * Math.PI);
const start = 1_740_000_000_000;
function replay(platform: 'ios' | 'android', fixes: Fix[]) {
  let filter = createInitialGpsFilterState();
  let pace = createInitialPaceAccumulatorState();
  let distance = 0;
  let pathPoints = 0;
  let now = start;
  for (const fix of fixes) {
    const { source = 'foreground', speed, speedAccuracy = 0.2 } = fix;
    const config = getGpsCorrectionStrategy({ platform, source }).getFilterConfig();
    now = start + fix.second * 1000;
    const sample = createGpsSample({
      timestamp: now,
      coords: {
        latitude: 37.5 + fix.north * degrees,
        longitude: 127 + ((fix.east ?? 0) * degrees) / Math.cos((37.5 * Math.PI) / 180),
        hasSpeed: speed !== undefined,
        speed: speed ?? (platform === 'android' ? 0 : -1),
        speedAccuracy: speed === undefined ? null : speedAccuracy,
        accuracy: fix.accuracy ?? 5,
      },
    });
    const { result, nextState } = reduceGpsSample(filter, sample, config, now);
    filter = nextState;
    if (result.acceptedForDistance) distance += result.distanceMeters;
    if (result.acceptedForPath) pathPoints++;
    if (result.acceptedForPace) {
      pace = consumePaceSignal(pace, createGpsPaceSignal(sample, result, distance));
    }
  }
  return { distance, pathPoints, pace: readPaceAccumulator(pace, now).totalSeconds };
}

describe.each(['android', 'ios'] as const)('%s GPS route', (platform) => {
  const run = (fixes: Fix[]) => replay(platform, fixes);

  it('keeps two 60 m legs around a street corner through a background handoff', () => {
    const route = minute((s) => ({
      north: Math.min(s, 30) * 2,
      east: Math.max(s - 30, 0) * 2,
      speed: 2,
      source: s >= 15 && s <= 45 ? 'background' : 'foreground',
    }));
    expect(run(route).distance).toBeCloseTo(120, 1);
  });

  it('preserves forward progress when GPS alternates between short and long strides without speed', () => {
    const route = minute((s) => ({ north: s * 1.6 + (s % 2) * 1.1 }));
    expect(run(route).distance).toBeCloseTo(96, 1);
  });

  it('keeps a running fix every half-second without a speed sensor', () => {
    const route = Array.from({ length: 121 }, (_, i) => ({ second: i / 2, north: i }));
    expect(run(route).distance).toBeCloseTo(120, 1);
  });

  it('counts each new position once when the GPS clock updates twice as often as the coordinates', () => {
    const route = minute((s) => ({ north: Math.floor(s / 2) * 4 }));
    expect(run(route).distance).toBeCloseTo(120, 1);
  });

  it('tolerates a small backward wobble during sustained forward travel', () => {
    const route = minute((s) => ({ north: s * 2 + (s % 2 ? 1.2 : -1.2), speed: 0 }));
    expect(run(route).distance).toBeCloseTo(120, 1);
  });

  it('does not turn withheld distance into a pace spike on startup or after a tunnel', () => {
    // The iOS simulator delivers 3 m/s with unavailable speed accuracy and slightly irregular ticks.
    const leg = (startSecond: number, offset: number) =>
      Array.from({ length: 8 }, (_, i) => ({
        second: startSecond + i * 1.005,
        north: offset + i * 3.015,
        speed: 3,
        speedAccuracy: -1,
      }));
    const initial = leg(0, 0);
    expect(run(initial).pace).toBe(333);
    const afterTunnel = run([...initial, ...leg(30, 90)]);
    expect(afterTunnel.pace).toBe(333);
    expect(afterTunnel.distance).toBeCloseTo(42.21, 1);
  });

  it.each([5, 10, 15])(
    'recovers distance and pace when speed is stuck at zero with %s m accuracy',
    (accuracy) => {
      const result = run(minute((s) => ({ north: s * 2, speed: 0, accuracy })));
      expect(result.distance).toBeCloseTo(120, 1);
      expect(result.pace).toBeCloseTo(500, -1);
    },
  );

  it('retains a series of 20 m shuttle runs even without native speed', () => {
    const route = minute((s) => ({ north: 20 - Math.abs(20 - (s % 20) * 2), accuracy: 15 }));
    expect(run(route).distance).toBeCloseTo(120, 1);
  });

  it('does not turn a pair of displaced fixes into motion while waiting at lights', () => {
    const route = [0, 5.5, 6.2, 0, 0, 0].map((north, second) => ({ second, north, speed: 0 }));
    expect(run(route).distance).toBe(0);
  });

  it('preserves distance after one false stop while jogging', () => {
    expect(
      run(minute((s) => ({ north: 3.2 * s, speed: s === 19 ? 0 : 3.2 }))).distance,
    ).toBeCloseTo(192, 1);
  });

  it('does not accumulate lateral GPS wobble as extra distance on a straight street', () => {
    const route = minute((s) => ({ north: s * 2, east: s % 2 ? 1.2 : -1.2, speed: 2 }));
    expect(run(route).distance).toBeCloseTo(120, 1);
  });

  it('rejects the same side-to-side noise when each stride already exceeds three metres', () => {
    const route = minute((s) => ({ north: s * 3.2, east: s % 2 ? 2 : -2, speed: 3.2 }));
    expect(run(route).distance).toBeCloseTo(192, 1);
  });

  it('waits for the route to recover from two consecutive lateral errors', () => {
    const route = minute((s) => ({ north: s * 2, east: [0, 2, 3][s % 3]!, speed: 2 }));
    expect(run(route).distance).toBeCloseTo(120, 1);
  });

  it('does not count a gradual four metre drift while waiting for a green light', () => {
    const route = [-2, -1, 0, 1, 2].map((north, second) => ({ north, second, speed: 0 }));
    expect(run(route).distance).toBe(0);
  });

  it.each([0.5, 0.51])(
    'stays at zero at a crossing with ±2 m drift and speed error %s',
    (speedAccuracy) => {
      const route = minute((s) => ({
        north: s % 2 ? 2 : -2,
        speed: 0,
        speedAccuracy,
        accuracy: 10,
      }));
      expect(run(route).distance).toBe(0);
    },
  );

  it('discards opposing urban reflections even when their accuracy circles overlap', () => {
    const route = [0, 8, -8, 0].map((north, second) => ({ north, second, speed: 0, accuracy: 10 }));
    expect(run(route).distance).toBe(0);
  });

  it('ignores an isolated forward reflection just after the runner stops', () => {
    expect(
      run([
        { second: 0, north: 0, speed: 3.2 },
        { second: 1, north: 3.2, speed: 3.2 },
        { second: 2, north: 7.2, speed: 0 },
        { second: 3, north: 3.2, speed: 0 },
      ]).distance,
    ).toBeCloseTo(3.2, 1);
  });

  it('needs more than one position outside the accuracy radius before counting motion without speed', () => {
    const route = [0, 1, 2, 8, 0].map((north, second) => ({ north, second }));
    expect(run(route).distance).toBe(0);
  });

  it('does not turn an imprecise screen-off fix into an out-and-back trip', () => {
    expect(
      run([
        { second: 0, north: 0, speed: 0 },
        { second: 10, north: 12, speed: 0, accuracy: 35, source: 'background' },
        { second: 20, north: 0, speed: 0 },
      ]).distance,
    ).toBe(0);
  });

  it.each([
    [25.01, 0.2],
    [35, 0.2],
    [50, 0.2],
    [35, -1],
  ])(
    'counts all 120 m from a 25 m start fix at %s m accuracy and %s m/s speed accuracy',
    (accuracy, speedAccuracy) => {
      const route = minute((s) => ({
        north: s * 2,
        speed: 2,
        speedAccuracy,
        accuracy: s === 0 ? 25 : accuracy,
      }));
      const result = run(route);
      expect(Math.abs(result.distance - 120)).toBeLessThanOrEqual(4);
      expect(result.pathPoints).toBeGreaterThan(1);
      expect(result.pace).toBeCloseTo(500, -1);
    },
  );

  it('distinguishes 4 s updates at 35 m accuracy from a gap in reception', () => {
    const route = minute((s) => ({ north: s * 2, speed: 2, accuracy: s === 0 ? 5 : 35 }));
    const sparse = route.filter(({ second }) => second % 4 === 0);
    expect(Math.abs(run(sparse).distance - 120)).toBeLessThanOrEqual(4);
  });

  it('recovers progress through small lateral errors when speed accuracy is unavailable', () => {
    const route = minute((s) => ({
      north: 2 * s + 0.45 * Math.sin(s * 1.7),
      east: s % 2 ? 0.9 : -0.9,
      speed: 2,
      speedAccuracy: -1,
      accuracy: s === 0 ? 5 : 35,
    }));
    expect(Math.abs(run(route).distance - 120)).toBeLessThanOrEqual(4);
  });

  it('rejects a slow stationary wobble with weak position and speed readings', () => {
    const route = minute((s) => ({
      north: 3 * Math.sin(s * 0.55),
      east: 3 * Math.sin(s * 0.17),
      speed: 0,
      speedAccuracy: -1,
      accuracy: s === 0 ? 5 : 35,
    }));
    expect(run(route).distance).toBe(0);
  });

  it('requires a normal first fix before allowing recovery at 35 m accuracy', () => {
    const route = minute((s) => ({ north: s * 2, speed: 2, accuracy: 35 }));
    expect(run(route)).toMatchObject({ distance: 0, pathPoints: 0 });
  });

  it('rejects even steady 2 m/s travel beyond the 50 m accuracy limit', () => {
    const route = minute((s) => ({ north: s * 2, speed: 2, accuracy: s === 0 ? 5 : 50.01 }));
    expect(run(route)).toMatchObject({ distance: 0, pathPoints: 1 });
  });

  it('rejects repeated reversals at 35 m accuracy despite plausible speed readings', () => {
    const route = minute((s) => ({ north: (s % 2) * 2, speed: 2, accuracy: s === 0 ? 5 : 35 }));
    expect(run(route).distance).toBe(0);
  });

  it.each([
    [0, 0.2],
    [2, -1],
  ])(
    'keeps 35 m of gradual drift at zero with speed %s m/s and speed accuracy %s m/s',
    (speed, speedAccuracy) => {
      const route = minute((s) => ({
        north: (35 * s) / 60,
        speed,
        speedAccuracy,
        accuracy: s === 0 ? 5 : 35,
      }));
      expect(run(route).distance).toBe(0);
    },
  );

  it('stops accumulating when a sustained run at 35 m accuracy turns into stationary noise', () => {
    const route = minute((s) => ({
      north: s <= 20 ? s * 2 : 40 + (s % 2 ? 2 : -2),
      speed: s <= 20 ? 2 : 0,
      accuracy: s === 0 ? 5 : 35,
    }));
    const movingDistance = run(route.slice(0, 21)).distance;
    expect(Math.abs(movingDistance - 40)).toBeLessThanOrEqual(4);
    expect(run(route).distance).toBe(movingDistance);
  });

  it.each([0.2, -1])(
    'ignores an isolated jump at 35 m accuracy and %s m/s speed accuracy between stops',
    (speedAccuracy) => {
      const route = [
        { second: 0, north: 0, speed: 0 },
        { second: 4, north: 8, speed: 2, speedAccuracy, accuracy: 35 },
        { second: 8, north: 0, speed: 0 },
      ];
      expect(run(route).distance).toBe(0);
    },
  );

  it('keeps continuous distance when normal accuracy returns mid-run', () => {
    const route = minute((s) => ({ north: s * 2, speed: 2, accuracy: s > 10 && s <= 40 ? 35 : 5 }));
    expect(Math.abs(run(route).distance - 120)).toBeLessThanOrEqual(4);
  });

  it('keeps both legs without counting a 16 s gap after sustained 35 m accuracy fixes', () => {
    const route = minute((s) => ({ north: s * 2, speed: 2, accuracy: s > 0 && s <= 20 ? 35 : 5 }));
    const fixes = route.filter(({ second }) => second <= 20 || second >= 36);
    expect(Math.abs(run(fixes).distance - (40 + 48))).toBeLessThanOrEqual(4);
  });

  it.each([0.2, -1])(
    'counts only confirmed movement after a 16 s gap at 35 m accuracy and %s m/s speed accuracy',
    (speedAccuracy) => {
      const route = minute((s) => ({
        north: s * 2,
        speed: 2,
        speedAccuracy,
        accuracy: s === 0 ? 5 : 35,
      }));
      const fixes = route.filter(({ second }) => second <= 20 || second >= 36);
      expect(run(fixes.filter(({ second }) => second < 40)).distance).toBeCloseTo(40, 1);
      expect(run(fixes).distance).toBeCloseTo(40 + 48, 1);
    },
  );

  it('uses the most recent short step to time a 15 s signal gap', () => {
    const route = [0, 1, 16, 18].map((second) => ({ second, north: second * 2, speed: 2 }));
    expect(run(route).distance).toBeCloseTo(36, 1);
  });

  it('does not bridge a tunnel or count a duplicate fix after reacquisition', () => {
    const route = [
      { second: 0, north: 0, speed: 2 },
      { second: 2, north: 4, speed: 2 },
      { second: 12, north: 60, speed: 2, accuracy: 48 },
      { second: 30, north: 60, speed: 2 },
      { second: 30, north: 64, speed: 2 },
      { second: 32, north: 64, speed: 2 },
    ];
    expect(run(route).distance).toBeCloseTo(8, 1);
  });

  it('uses the route when a low-confidence speed exceeds the running speed limit', () => {
    const route = minute((s) => ({ north: s * 2, speed: 10.1, speedAccuracy: 2 }));
    expect(run(route).distance).toBeCloseTo(120, 1);
  });
});
