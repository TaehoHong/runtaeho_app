import {
  createInitialPaceFusionState,
  DEFAULT_PACE_FUSION_CONFIG,
  fuseInstantPace,
  calculateDistanceWindowSpeed,
} from '~/features/running/services/gps/PaceFusion';

describe('PaceFusion', () => {
  const start = 1_740_000_000_000;
  const tick = (
    state: ReturnType<typeof createInitialPaceFusionState>,
    seconds: number,
    speed: number,
    timestampSeconds = seconds,
    distanceSpeed = speed,
  ) =>
    fuseInstantPace(
      {
        nowMs: start + seconds * 1000,
        distanceWindowSpeedMps: distanceSpeed,
        paceSignal: {
          timestampMs: start + timestampSeconds * 1000,
          speedMps: speed,
          accuracyMeters: 5,
        },
      },
      state,
    );

  it('expires a cached speed after five seconds instead of continuing to display it', () => {
    const moving = tick(createInitialPaceFusionState(), 0, 3);
    const stale = tick(moving.nextState, 5, 3, 0, 0);
    expect(stale.pace.totalSeconds).toBe(0);
    expect(stale.isStationary).toBe(false);
  });

  it('uses fresh sensor speed without averaging in a noisy distance speed', () => {
    expect(tick(createInitialPaceFusionState(), 0, 3, 0, 6).pace.totalSeconds).toBe(333);
  });

  it('does not repeatedly smooth or count a cached sample', () => {
    const moving = tick(createInitialPaceFusionState(), 0, 2.5);
    const accelerated = tick(moving.nextState, 1, 4);
    const repeated = tick(accelerated.nextState, 1.5, 4, 1);
    expect(repeated.pace).toEqual(accelerated.pace);
    expect(repeated.fusedSpeedMps).toBe(accelerated.fusedSpeedMps);
  });

  it.each([0, 9])('keeps the running pace through a single %s m/s spike', (speed) => {
    const running = tick(createInitialPaceFusionState(), 0, 3.2);
    const spike = tick(running.nextState, 1, speed, 1, 3.2);
    const repeated = tick(spike.nextState, 1.5, speed, 1, 3.2);
    const recovered = tick(repeated.nextState, 2, 3.2);

    expect(spike.pace.totalSeconds).toBe(313);
    expect(repeated.pace.totalSeconds).toBe(313);
    expect(recovered.pace.totalSeconds).toBe(313);
  });

  it('does not amplify one high reading during a real acceleration', () => {
    const running = tick(createInitialPaceFusionState(), 0, 2.5);
    const faster = tick(running.nextState, 1, 4);
    const spike = tick(faster.nextState, 2, 9, 2, 4);
    expect(spike.pace.totalSeconds).toBeGreaterThanOrEqual(250);
  });

  it('filters a one-off speed spike after a missing measurement before expiry', () => {
    const running = tick(createInitialPaceFusionState(), 0, 3);
    const missing = fuseInstantPace(
      {
        nowMs: start + 1000,
        distanceWindowSpeedMps: null,
        paceSignal: { timestampMs: start + 1000 },
      },
      running.nextState,
    );
    const spike = tick(missing.nextState, 2, 9);
    expect(spike.pace.totalSeconds).toBe(333);
  });

  it('holds the last running pace until three seconds of stillness are measured', () => {
    const running = tick(createInitialPaceFusionState(), 0, 3);
    const still = tick(running.nextState, 1, 0);
    const pending = tick(still.nextState, 3.999, 0);
    const stopped = tick(pending.nextState, 4, 0);

    expect(pending.isStationary).toBe(false);
    expect(pending.pace.totalSeconds).toBe(333);
    expect(stopped.isStationary).toBe(true);
    expect(stopped.pace.totalSeconds).toBe(0);
  });

  it('expires the held running pace without counting a gap as time at rest', () => {
    const running = tick(createInitialPaceFusionState(), 0, 3);
    const still = tick(running.nextState, 1, 0);
    const missing = fuseInstantPace(
      {
        nowMs: start + 2000,
        distanceWindowSpeedMps: null,
        paceSignal: { timestampMs: start + 2000 },
      },
      still.nextState,
    );
    const pending = tick(missing.nextState, 4, 0);
    const expired = tick(pending.nextState, 5, 0, 4);

    expect(pending.isStationary).toBe(false);
    expect(expired.pace.totalSeconds).toBe(0);
    expect(tick(expired.nextState, 7, 0).isStationary).toBe(true);
  });

  it.each([3, 4.999])('recognizes rest from two still fixes %s seconds apart', (gap) => {
    const running = tick(createInitialPaceFusionState(), 0, 3);
    const still = tick(running.nextState, 1, 0);
    const stopped = tick(still.nextState, 1 + gap, 0);
    expect(stopped.isStationary).toBe(true);
    expect(stopped.pace.totalSeconds).toBe(0);
  });

  const atRest = () => {
    const first = tick(createInitialPaceFusionState(), 0, 0);
    const second = tick(first.nextState, 1, 0);
    return tick(second.nextState, 3, 0);
  };

  it.each([2.001, 3, 4.999])('resumes after two fresh moving fixes %s seconds apart', (gap) => {
    const first = tick(atRest().nextState, 3 + gap, 3);
    const repeated = tick(first.nextState, 3 + gap + 0.1, 3, 3 + gap);
    const resumed = tick(repeated.nextState, 3 + gap * 2, 3);

    expect(first.pace.totalSeconds).toBe(0);
    expect(repeated.pace.totalSeconds).toBe(0);
    expect(resumed.isStationary).toBe(false);
    expect(resumed.pace.totalSeconds).toBe(333);
  });

  it('starts fresh at the five-second expiry boundary even after a stop', () => {
    const resumed = tick(atRest().nextState, 8, 3);
    expect(resumed.pace.totalSeconds).toBe(333);
  });

  it('resumes at the confirmed running speed when the second fix spikes', () => {
    const first = tick(atRest().nextState, 4, 3);
    const spike = tick(first.nextState, 5, 9);
    expect(spike.pace.totalSeconds).toBe(333);
    expect(tick(spike.nextState, 6, 3).pace.totalSeconds).toBe(333);
  });

  it('does not join moving fixes across a rejected GPS observation', () => {
    const first = tick(atRest().nextState, 4, 3);
    const afterRejection = fuseInstantPace(
      {
        nowMs: start + 7000,
        distanceWindowSpeedMps: null,
        paceSignal: {
          timestampMs: start + 7000,
          speedMps: 3,
          lastPaceUnavailableTimestampMs: start + 5000,
        },
      },
      first.nextState,
    );
    expect(afterRejection.isStationary).toBe(true);
    expect(tick(afterRejection.nextState, 10, 3).pace.totalSeconds).toBe(333);
  });

  it('uses the distance fallback when the speed accuracy is insufficient', () => {
    const result = fuseInstantPace(
      {
        nowMs: start,
        distanceWindowSpeedMps: 3,
        paceSignal: { timestampMs: start, speedMps: 6, speedAccuracyMps: 2 },
      },
      createInitialPaceFusionState(),
    );
    expect(result.pace.totalSeconds).toBe(333);
  });

  it('does not let unusable new signals keep an old speed alive', () => {
    let state = tick(createInitialPaceFusionState(), 0, 3).nextState;
    for (let seconds = 1; seconds <= 5; seconds++) {
      state = fuseInstantPace(
        {
          nowMs: start + seconds * 1000,
          distanceWindowSpeedMps: null,
          paceSignal: { timestampMs: start + seconds * 1000 },
        },
        state,
      ).nextState;
    }
    expect(state.lastPaceSecondsPerKm).toBeNull();
    expect(state.isStationary).toBe(false);
  });

  it('smooths according to elapsed measurement time', () => {
    const initial = tick(createInitialPaceFusionState(), 0, 3).nextState;
    const once = tick(initial, 1, 3.2);
    const half = tick(initial, 0.5, 3.2);
    const twice = tick(half.nextState, 1, 3.2);
    expect(once.fusedSpeedMps).toBeCloseTo(twice.fusedSpeedMps, 6);
  });

  it.each([
    [2.5, 4],
    [4, 2.5],
  ])('converges from %s to %s m/s within five measurements', (from, to) => {
    let state = tick(createInitialPaceFusionState(), 0, from).nextState;
    for (let seconds = 1; seconds <= 5; seconds++) state = tick(state, seconds, to).nextState;
    expect(Math.abs((state.lastPaceSecondsPerKm ?? 0) - 1000 / to)).toBeLessThan(15);
  });

  it('requires three seconds of real distance measurements for fallback', () => {
    const samples = [
      { timestamp: start, distance: 0 },
      { timestamp: start + 1000, distance: 3 },
    ];
    expect(calculateDistanceWindowSpeed(samples, start + 1000)).toBeNull();
    samples.push({ timestamp: start + 3000, distance: 9 });
    expect(calculateDistanceWindowSpeed(samples, start + 3000)).toBe(3);
    expect(calculateDistanceWindowSpeed(samples, start + 9000)).toBeNull();
  });

  it("converges to around 5'30/km within ±10 sec", () => {
    const targetPaceSec = 330;
    const targetSpeedMps = 1000 / targetPaceSec;

    let state = createInitialPaceFusionState();
    let nowMs = 1_740_000_000_000;
    let lastPaceSec = 0;

    for (let i = 0; i < 12; i++) {
      const result = fuseInstantPace(
        {
          distanceWindowSpeedMps: targetSpeedMps,
          paceSignal: {
            timestampMs: nowMs,
            speedMps: targetSpeedMps,
            accuracyMeters: 5,
          },
          nowMs,
        },
        state,
        DEFAULT_PACE_FUSION_CONFIG,
      );

      state = result.nextState;
      lastPaceSec = result.pace.totalSeconds;
      nowMs += 1000;
    }

    expect(lastPaceSec).toBeGreaterThanOrEqual(targetPaceSec - 10);
    expect(lastPaceSec).toBeLessThanOrEqual(targetPaceSec + 10);
  });

  it('adapts to acceleration/deceleration within 3-5 seconds', () => {
    let state = createInitialPaceFusionState();
    let nowMs = 1_740_000_000_000;

    for (let i = 0; i < 5; i++) {
      const result = fuseInstantPace(
        {
          distanceWindowSpeedMps: 2.5,
          paceSignal: { timestampMs: nowMs, speedMps: 2.5, accuracyMeters: 5 },
          nowMs,
        },
        state,
        DEFAULT_PACE_FUSION_CONFIG,
      );
      state = result.nextState;
      nowMs += 1000;
    }

    let accelerated = 0;
    for (let i = 0; i < 5; i++) {
      const result = fuseInstantPace(
        {
          distanceWindowSpeedMps: 4.0,
          paceSignal: { timestampMs: nowMs, speedMps: 4.0, accuracyMeters: 5 },
          nowMs,
        },
        state,
        DEFAULT_PACE_FUSION_CONFIG,
      );
      state = result.nextState;
      accelerated = result.pace.totalSeconds;
      nowMs += 1000;
    }

    const targetAcceleratedPace = Math.round(1000 / 4.0);
    expect(accelerated).toBeGreaterThanOrEqual(targetAcceleratedPace - 25);
    expect(accelerated).toBeLessThanOrEqual(targetAcceleratedPace + 25);
  });
});
