import { formatRunningRecord, type RunningRecord } from '~/features/running/models/RunningRecord';

describe('RunningRecord model helpers', () => {
  const sampleRecord: RunningRecord = {
    id: 1,
    distance: 5000,
    steps: 6000,
    cadence: 172,
    heartRate: 145,
    calorie: 320,
    durationSec: 1500,
    startTimestamp: 1700000000,
  };

  it('formats running record metrics in their display units', () => {
    const formatted = formatRunningRecord(sampleRecord);
    expect(formatted.duration).toBe('25:00');
    expect(formatted.distance).toBe('5.00 km');
    expect(formatted.pace).toBe('5\'00"/km');
    expect(formatted.speed).toBe('12.0 km/h');
    expect(formatted.cadence).toBe('172 spm');
    expect(formatted.heartRate).toBe('145 bpm');
  });
});
