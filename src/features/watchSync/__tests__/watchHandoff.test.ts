import { mergeWatchCompletion, phoneCompletion, supplement } from '../watchHandoff';
import { readWatchPhoneGps } from '../watchPhoneGps';
import type { CompletedRunningRequest } from '../types';

jest.mock('../watchPhoneGps', () => ({ readWatchPhoneGps: jest.fn() }));
const gps = jest.mocked(readWatchPhoneGps);
const route = Array.from({ length: 30 }, (_, index) => ({
  timestampMs: 101000 + index * 1000,
  latitude: 37 + index * 0.000027,
  longitude: 127,
  deltaMeters: 3,
  altitude: 0,
  speed: 3,
  accuracy: 5,
}));
const gap = { startMs: 110000, endMs: 120000 };
const item = {
  startTimestamp: 100,
  endTimestamp: 110,
  distance: 25,
  durationSec: 10,
  orderIndex: 0,
  heartRate: 140,
  cadence: 162,
  minHeartRate: 131,
  maxHeartRate: 147,
  gpsPoints: [],
};
describe.each(['APPLE_WATCH', 'WEAR_OS'] as const)('%s phone continuity', (source) => {
  const watch: CompletedRunningRequest = {
    schemaVersion: 1,
    source,
    sessionId: 'ef6029d3-f493-4f03-ae24-19f3f31aa059',
    ownerUserId: 7,
    startTimestamp: 100,
    endTimestamp: 130,
    distance: 50,
    durationSec: 20,
    cadence: 162,
    heartRate: 140,
    calorie: 3,
    gpsPoints: [],
    items: [item, { ...item, orderIndex: 1, startTimestamp: 120, endTimestamp: 130 }],
  };
  beforeEach(() => gps.mockReset().mockResolvedValue(route));

  it('keeps watch totals and pauses if only the radio dropped', async () => {
    expect(await mergeWatchCompletion(watch)).toEqual(watch);
  });

  it('uses the entire phone distance only for missing watch distance and respects a measured zero', () => {
    const last = {
      ...watch,
      ownerUserId: '7',
      elapsedSec: 10,
      updatedAtMs: 110000,
      distanceMeters: 0,
    };
    const missing = phoneCompletion({ ...last, distanceMeasured: false }, route, [], 110000);
    expect(missing).toMatchObject({ distance: 30, durationSec: 10 });
    const zero = phoneCompletion({ ...last, distanceMeasured: true }, route, [], 110000);
    expect(zero).toMatchObject({ distance: 0, durationSec: 10 });
  });

  it('only credits the unmeasured second of a six-second GPS leg', async () => {
    const points = [{ ...route[10]!, deltaStartMs: 105000, deltaMeters: 18 }];
    gps.mockResolvedValue(points);
    const result = await mergeWatchCompletion({
      ...watch,
      distance: 30,
      durationSec: 10,
      items: [{ ...item, distance: 30 }],
      endTimestamp: 110,
      interruptedAtMs: 110000,
      interruptedFinishMs: 111000,
    });
    expect(result).toMatchObject({ distance: 33, durationSec: 11 });
    expect(result.items?.[1]).toMatchObject({ distance: 3, durationSec: 1 });
    expect(result.gpsPoints[0]).not.toHaveProperty('deltaStartMs');
    expect(supplement(points, [], [{ startMs: 110000, endMs: 111000 }])).toEqual({
      distance: 3,
      seconds: 1,
    });
  });

  it('keeps a fractional final leg without creating a spuriously fast split', async () => {
    gps.mockResolvedValue([
      { ...route[10]!, timestampMs: 111950, deltaStartMs: 110000, deltaMeters: 12.6 },
    ]);
    const saved = await mergeWatchCompletion({
      ...watch,
      distance: 30,
      durationSec: 10,
      items: [{ ...item, distance: 30 }],
      endTimestamp: 110,
      interruptedAtMs: 110000,
      interruptedFinishMs: 111950,
    });
    expect(saved).toMatchObject({ distance: 43, durationSec: 11, endTimestamp: 111 });
    expect(saved.items).toEqual([{ ...item, endTimestamp: 111, distance: 43, durationSec: 11 }]);
    expect(saved.gpsPoints).toHaveLength(1);
  });

  it('carries fractional seconds and meters across two brief interruptions', async () => {
    const recoveryGaps = [
      { startMs: 110000, endMs: 110800 },
      { startMs: 115000, endMs: 115800 },
    ];
    const points = [
      { ...route[10]!, timestampMs: 110800, deltaStartMs: 110000, deltaMeters: 3.2 },
      { ...route[15]!, timestampMs: 115800, deltaStartMs: 115000, deltaMeters: 3.2 },
    ];
    gps.mockResolvedValue(points);
    const saved = await mergeWatchCompletion({
      ...watch,
      recoveryGaps,
      items: [item, { ...watch.items![1]!, startTimestamp: 110 }],
    });
    expect(supplement(points, recoveryGaps)).toEqual({ distance: 6.4, seconds: 1 });
    expect(saved).toMatchObject({ distance: 56, durationSec: 21 });
    expect(saved.items?.[1]).toMatchObject({ distance: 31, durationSec: 11 });
  });

  it('combines enough adjacent time when even the last watch split was only one second', async () => {
    gps.mockResolvedValue([
      { ...route[11]!, timestampMs: 111950, deltaStartMs: 111000, deltaMeters: 6.14 },
    ]);
    const saved = await mergeWatchCompletion({
      ...watch,
      distance: 37,
      durationSec: 11,
      endTimestamp: 111,
      interruptedAtMs: 111000,
      interruptedFinishMs: 111950,
      items: [
        { ...item, distance: 30 },
        {
          ...item,
          orderIndex: 1,
          startTimestamp: 110,
          endTimestamp: 111,
          distance: 7,
          durationSec: 1,
        },
      ],
    });
    expect(saved.items).toEqual([{ ...item, endTimestamp: 111, distance: 43, durationSec: 11 }]);
    expect(saved).toMatchObject({ distance: 43, durationSec: 11 });
  });

  it('keeps the full wall time of a resumed split beside a subsecond gap', async () => {
    gps.mockResolvedValue([
      { ...route[11]!, timestampMs: 112100, deltaStartMs: 111100, deltaMeters: 4 },
    ]);
    const resumed = { ...item, orderIndex: 1, startTimestamp: 111, endTimestamp: 121 };
    const saved = await mergeWatchCompletion({
      ...watch,
      endTimestamp: 121,
      recoveryGaps: [{ startMs: 111600, endMs: 112100 }],
      items: [{ ...item, endTimestamp: 111 }, resumed],
    });
    expect(saved.items?.[1]).toEqual(resumed);
    expect(saved).toMatchObject({ distance: 52, durationSec: 20 });
  });

  it('credits just the middle of a GPS leg spanning both sides of the outage', () => {
    const points = [{ ...route[10]!, deltaStartMs: 105000, deltaMeters: 18 }];
    expect(supplement(points, [{ startMs: 106000, endMs: 109000 }])).toEqual({
      distance: 9,
      seconds: 3,
    });
  });

  it('fills the inactive time inside the continuous interval emitted by both watches', async () => {
    const resumed = { ...item, orderIndex: 1, startTimestamp: 110, endTimestamp: 130 };
    const saved = await mergeWatchCompletion({
      ...watch,
      items: [item, resumed],
      recoveryGaps: [gap],
    });
    expect(saved).toMatchObject({ distance: 80, durationSec: 30 });
    expect(saved.items).toEqual([item, { ...resumed, distance: 55, durationSec: 20 }]);
    expect(resumed.durationSec).toBe(10);
    expect(saved.gpsPoints).toHaveLength(10);
  });

  it('keeps GPS on a split boundary inside the following server interval', async () => {
    const samples = route
      .filter((p) => p.timestampMs <= 113000 || (p.timestampMs > 116000 && p.timestampMs <= 119000))
      .map((p) => ({ ...p, activeSinceMs: p.timestampMs <= 113000 ? 100000 : 116000 }));
    gps.mockResolvedValue(samples);
    const saved = await mergeWatchCompletion({ ...watch, recoveryGaps: [gap] });
    for (const point of saved.gpsPoints) {
      const segment = saved.items?.find((item) => item.endTimestamp * 1000 > point.timestampMs);
      expect(segment!.startTimestamp * 1000).toBeLessThanOrEqual(point.timestampMs);
    }
  });

  it('adds only a confirmed interruption once, preserving both watch splits', async () => {
    const saved = await mergeWatchCompletion({ ...watch, recoveryGaps: [gap, gap] });
    expect(saved).toMatchObject({ distance: 80, durationSec: 30, heartRate: 140 });
    expect(saved.items).toEqual([
      item,
      expect.objectContaining({
        orderIndex: 1,
        distance: 30,
        durationSec: 10,
        startTimestamp: 110,
        endTimestamp: 120,
        heartRate: 0,
        cadence: 0,
      }),
      { ...watch.items![1], orderIndex: 2 },
    ]);
    expect(saved.gpsPoints).toHaveLength(10);
    expect(saved.gpsPoints[0]).not.toHaveProperty('deltaMeters');
    expect(saved).not.toHaveProperty('recoveryGaps');
    expect(watch.items?.[1]?.orderIndex).toBe(1);
  });

  it('never fills an interruption from another account or missing GPS', async () => {
    gps.mockResolvedValue([]);
    expect(await mergeWatchCompletion({ ...watch, recoveryGaps: [gap] })).toEqual(watch);
    expect(gps).toHaveBeenCalledWith(
      expect.objectContaining({
        ownerUserId: 7,
        source,
        sessionId: watch.sessionId,
      }),
    );
  });

  it('clips several independent outages, ignoring a gap beyond the workout', () => {
    expect(
      supplement(route, [
        { startMs: 101000, endMs: 104000 },
        gap,
        { startMs: 142000, endMs: 160000 },
      ]),
    ).toEqual({ distance: 39, seconds: 13 });
  });

  it('does not fill time after the phone dies or a manual pause on the phone', async () => {
    const samples = route
      .filter((p) => p.timestampMs <= 113000 || (p.timestampMs > 116000 && p.timestampMs <= 119000))
      .map((p) => ({ ...p, activeSinceMs: p.timestampMs <= 113000 ? 100000 : 116000 }));
    gps.mockResolvedValue(samples);
    const merged = await mergeWatchCompletion({ ...watch, recoveryGaps: [gap] });
    expect(merged).toMatchObject({ distance: 68, durationSec: 26 });
    expect(merged.items?.map((item) => item.durationSec)).toEqual([10, 3, 3, 10]);
    expect(supplement(samples, [gap])).toEqual({ distance: 18, seconds: 6 });
  });

  it('keeps phone-only samples on an interrupted watch finish before resuming', async () => {
    const saved = await mergeWatchCompletion({
      ...watch,
      endTimestamp: 110,
      items: [item],
      distance: 25,
      durationSec: 10,
      interruptedAtMs: 110000,
      interruptedFinishMs: 120000,
    });
    expect(saved).toMatchObject({ distance: 55, durationSec: 20, endTimestamp: 120 });
    expect(saved).not.toHaveProperty('interruptedAtMs');
    expect(saved).not.toHaveProperty('interruptedFinishMs');
  });

  it('retains the session identity and excludes a pause when finishing offline', () => {
    const saved = phoneCompletion(
      { ...watch, ownerUserId: '7', elapsedSec: 10, distanceMeters: 25 },
      route,
      [gap, { startMs: 125000, endMs: 130000 }],
      130000,
    );
    expect(saved).toMatchObject({
      source,
      ownerUserId: 7,
      sessionId: watch.sessionId,
      distance: 70,
      durationSec: 25,
      startTimestamp: 100,
      endTimestamp: 130,
    });
    expect(saved.gpsPoints.some((point) => point.timestampMs === 122000)).toBe(false);
    expect(saved.gpsPoints.at(-1)?.timestampMs).toBe(130000);
  });
});
