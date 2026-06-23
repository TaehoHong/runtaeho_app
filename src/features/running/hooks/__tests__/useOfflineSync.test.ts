import { mapOfflineSegmentForUpload } from '../useOfflineSync';

describe('mapOfflineSegmentForUpload', () => {
  it('omits undefined GPS accuracy values from pending segment upload payloads', () => {
    const item = mapOfflineSegmentForUpload({
      id: 1,
      distance: 10,
      cadence: null,
      heartRate: null,
      calories: 0,
      orderIndex: 1,
      durationSec: 5,
      startTimestamp: 1000,
      isUploaded: false,
      locations: [
        {
          latitude: 37.1,
          longitude: 127.1,
          timestamp: new Date('2026-06-23T00:00:00.000Z'),
          speed: 2.5,
          altitude: 12,
        },
        {
          latitude: 37.2,
          longitude: 127.2,
          timestamp: new Date('2026-06-23T00:00:01.000Z'),
          speed: 2.7,
          altitude: 13,
          accuracy: 4,
        },
      ],
    });

    expect(Object.prototype.hasOwnProperty.call(item.gpsPoints?.[0], 'accuracy'))
      .toBe(false);
    expect(item.gpsPoints?.[1]?.accuracy).toBe(4);
  });
});
