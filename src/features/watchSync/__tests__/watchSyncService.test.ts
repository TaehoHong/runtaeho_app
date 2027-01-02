import { File } from 'expo-file-system';
import { clearWatchHandoff, mergeWatchCompletion } from '../watchHandoff';
import { removePhoneFinishes } from '../watchPhoneFinish';
import {
  finishOnPhone, onWatchCompletion, reservePhoneFinish, syncWatchRecords,
  wasFinishedOnPhone, watchSyncBridge,
} from '../watchSyncService';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiClient } from '~/services/api/client';
import { queryClient } from '~/services/queryClient';
import { getSessionSnapshot, isSessionCurrent } from '~/features/auth/stores/authStore';
import type { CompletedRunningRequest } from '../types';
jest.mock('react-native', () => ({ NativeModules: { RNWatchSyncBridge: { getPendingRecords: jest.fn(), acknowledgeRecord: jest.fn(), setOwnerUserId: jest.fn() } } }));
jest.mock('~/features/auth/stores/authStore', () => ({ getSessionSnapshot: jest.fn(), isSessionCurrent: jest.fn(), useAuthStore: { getState: () => ({ isLoggedIn: true, accessToken: 'available' }) } }));
let mockLastReplay: Promise<unknown>;
jest.mock('~/features/running/services/OfflineStorageService', () => ({
  offlineStorageService: { serializeReplay: (work: () => Promise<unknown>) => (mockLastReplay = work()) },
}));
jest.mock('../watchHandoff', () => ({
  mergeWatchCompletion: jest.fn(async (record) => record),
  clearWatchHandoff: jest.fn(async () => {}),
}));

const mockFiles = new Map<string, string>();
jest.mock('expo-file-system', () => {
  class Directory {
    exists = true;
    name: string;
    constructor(_root: string, name: string) { this.name = name; }
    create() {}
    list() {
      const prefix = this.name + '/';
      return Array.from(mockFiles.keys())
        .filter(path => path.startsWith(prefix))
        .map(path => new File(this, path.slice(prefix.length)));
    }
    delete() { this.list().forEach(file => file.delete()); }
  }
  class File {
    parent: Directory;
    name: string;
    constructor(parent: Directory, name: string) { this.parent = parent; this.name = name; }
    get uri() { return this.parent.name + '/' + this.name; }
    get exists() { return mockFiles.has(this.uri); }
    textSync() { return mockFiles.get(this.uri)!; }
    write(text: string) { mockFiles.set(this.uri, text); }
    delete() { mockFiles.delete(this.uri); }
    rename(name: string) {
      const saved = this.textSync();
      this.delete();
      this.name = name;
      this.write(saved);
    }
  }
  return { Directory, File, Paths: { document: 'documents' } };
});
jest.mock('~/services/api/client', () => ({ apiClient: { get: jest.fn(), post: jest.fn() } }));
jest.mock('~/services/queryClient', () => ({ queryClient: { invalidateQueries: jest.fn(), cancelQueries: jest.fn() }, queryKeys: { running: { all: ['running'] }, statistics: { all: ['stats'] }, league: { current: ['league'] }, point: { all: ['points'] }, user: { all: ['user'] } } }));
const record: CompletedRunningRequest = { schemaVersion: 1, sessionId: 'e8dd6930-5915-4c6a-b57a-7538eab48b4b', ownerUserId: 7, source: 'APPLE_WATCH', startTimestamp: 10, endTimestamp: 20, distance: 12, durationSec: 10, cadence: 0, heartRate: 0, calorie: 0, gpsPoints: [] };
const pending = watchSyncBridge!.getPendingRecords as jest.Mock;
const ack = watchSyncBridge!.acknowledgeRecord as jest.Mock;
const post = apiClient.post as jest.Mock;
beforeEach(async () => {
  jest.clearAllMocks();
  mockFiles.clear();
  await AsyncStorage.clear();
  (getSessionSnapshot as jest.Mock).mockReturnValue({ generation: 1, userId: 7 });
  (isSessionCurrent as jest.Mock).mockReturnValue(true);
  jest.mocked(apiClient.get).mockImplementation(async () => ({ data: { userId: getSessionSnapshot().userId, point: 1234 } }));
  pending.mockResolvedValue([record]);
  post.mockResolvedValue({ data: { sessionId: record.sessionId, runningRecordId: 99, status: 'CREATED' } });
});
afterEach(() => { jest.restoreAllMocks(); });

it('retains a noncanonical native ID without blocking the next valid workout', async () => {
  pending.mockResolvedValue([{ ...record, sessionId: record.sessionId.toUpperCase() }, record]);
  await syncWatchRecords();
  expect(post.mock.calls.map(call => call[1])).toEqual([record]);
  expect(ack.mock.calls).toEqual([[record.sessionId, record.source, '7', '99']]);
});

describe.each(['APPLE_WATCH', 'WEAR_OS'] as const)('%s finish on phone', (source) => {
  const workout = { ...record, source, distance: 25 };
  const lateWatch = { ...workout, distance: 38, durationSec: 15, endTimestamp: 25 };
  const response = { data: { sessionId: workout.sessionId, runningRecordId: 99, status: 'CREATED' } };
  const restart = () => {
    let fresh!: typeof import('../watchSyncService');
    jest.isolateModules(() => {
      fresh = jest.requireActual('../watchSyncService');
    });
    return fresh;
  };

  it('sends a watch completion with a recovered phone-only interval exactly once', async () => {
    pending.mockResolvedValue([workout]);
    const filled = { ...workout, distance: 35, durationSec: 15, endTimestamp: 25 };
    jest.mocked(mergeWatchCompletion).mockResolvedValueOnce(filled);
    await syncWatchRecords();
    expect(post.mock.calls.map(call => call[1])).toEqual([filled]);
    expect(clearWatchHandoff).toHaveBeenCalledWith(expect.objectContaining({ sessionId: workout.sessionId }));
  });

  it('shows the durable phone result immediately, then ignores a later watch result after ACK', async () => {
    pending.mockResolvedValue([]);
    let release!: (result: typeof response) => void;
    post.mockReturnValueOnce(new Promise(resolve => { release = resolve; }));
    const listener = jest.fn();
    const unsubscribe = onWatchCompletion(listener);
    try {
      await finishOnPhone(workout);
      expect(listener.mock.calls).toEqual([[workout, undefined]]);
      expect(await wasFinishedOnPhone(workout)).toBe(true);
      expect(ack).not.toHaveBeenCalled();
      expect(clearWatchHandoff).not.toHaveBeenCalled();
      release(response);
      await mockLastReplay;
      expect(listener).toHaveBeenLastCalledWith(workout, 99);
      expect(clearWatchHandoff).toHaveBeenCalledWith(expect.objectContaining({ sessionId: workout.sessionId }));
      expect([...mockFiles.values()]).toEqual(['99']);
      expect(await wasFinishedOnPhone(workout)).toBe(true);
      listener.mockClear();
      pending.mockResolvedValue([lateWatch]);
      const fresh = restart();
      expect(await fresh.wasFinishedOnPhone(workout)).toBe(true);
      const remove = fresh.onWatchCompletion(listener);
      await fresh.syncWatchRecords();
      remove();
      expect(post).toHaveBeenCalledTimes(1);
      expect(ack).toHaveBeenCalledTimes(2);
      expect(ack).toHaveBeenLastCalledWith(workout.sessionId, source, '7', '99');
      expect(listener).not.toHaveBeenCalled();
    } finally {
      unsubscribe();
    }
  });

  it('restores the phone file after response loss, before a clashing watch upload', async () => {
    pending.mockResolvedValue([]);
    post.mockRejectedValueOnce(new Error('radio off'));
    await finishOnPhone(workout);
    await expect(mockLastReplay).rejects.toThrow('radio off');
    expect(await wasFinishedOnPhone(workout)).toBe(true);
    expect(await wasFinishedOnPhone({ ...workout, ownerUserId: 8 })).toBe(false);
    expect(ack).not.toHaveBeenCalled();
    pending.mockResolvedValue([lateWatch]);
    post.mockResolvedValueOnce({ data: { ...response.data, status: 'DUPLICATE' } });
    await restart().syncWatchRecords();
    expect(post.mock.calls.map(call => call[1])).toEqual([workout, workout]);
    expect(mergeWatchCompletion).not.toHaveBeenCalled();
    expect(ack).toHaveBeenCalledWith(workout.sessionId, source, '7', '99');
    expect([...mockFiles.values()]).toEqual(['99']);
  });

  it('keeps an invalid reply unconfirmed and retries native delivery without a second POST after server ACK', async () => {
    pending.mockResolvedValue([lateWatch]);
    post.mockResolvedValueOnce({ data: { ...response.data, runningRecordId: 0 } });
    await finishOnPhone(workout);
    await expect(mockLastReplay).rejects.toThrow('Invalid watch completion response');
    expect(ack).not.toHaveBeenCalled();
    expect(clearWatchHandoff).not.toHaveBeenCalled();
    ack.mockRejectedValueOnce(new Error('outbox unavailable'));
    await expect(syncWatchRecords()).rejects.toThrow('outbox unavailable');
    expect(clearWatchHandoff).not.toHaveBeenCalled();
    await syncWatchRecords();
    expect(post).toHaveBeenCalledTimes(2);
    expect(ack).toHaveBeenCalledTimes(2);
    expect([...mockFiles.values()]).toEqual(['99']);
  });

  it('does not publish a result if writing the local final file fails', async () => {
    const listener = jest.fn();
    const unsubscribe = onWatchCompletion(listener);
    try {
      jest.spyOn(File.prototype, 'rename').mockImplementationOnce(() => { throw new Error('disk full'); });
      await expect(finishOnPhone(workout)).rejects.toThrow('disk full');
      expect(listener).not.toHaveBeenCalled();
      expect(await wasFinishedOnPhone(workout)).toBe(false);
      expect(post).not.toHaveBeenCalled();
    } finally {
      unsubscribe();
    }
  });

  it('respects a phone finish while preparing the watch result and ignores a repeat finish', async () => {
    pending.mockResolvedValue([lateWatch]);
    jest.mocked(mergeWatchCompletion).mockImplementationOnce(async () => {
      await finishOnPhone(workout);
      await finishOnPhone(lateWatch);
      return lateWatch;
    });
    await syncWatchRecords();
    await mockLastReplay;
    expect(post.mock.calls.map(call => call[1])).toEqual([workout]);
  });

  it('keeps a headless delivery out of a pending phone stop, but allows retry if local storage fails', async () => {
    pending.mockResolvedValue([lateWatch]);
    const release = reservePhoneFinish(workout);
    try {
      await expect(syncWatchRecords({ isActive: async () => true })).resolves.toBe('retry');
      expect(post).not.toHaveBeenCalled();
      expect(ack).not.toHaveBeenCalled();
      expect(await wasFinishedOnPhone(workout)).toBe(false);
    } finally {
      release();
    }
    await syncWatchRecords();
    expect(post.mock.calls.map(call => call[1])).toEqual([lateWatch]);
  });

  it('honors a reservation arriving mid-merge until the phone result reaches disk', async () => {
    pending.mockResolvedValue([lateWatch]);
    let release: (() => void) | undefined;
    jest.mocked(mergeWatchCompletion).mockImplementationOnce(async () => {
      release = reservePhoneFinish(workout);
      return lateWatch;
    });
    try {
      await expect(syncWatchRecords()).resolves.toBe('retry');
      await finishOnPhone(workout);
      await mockLastReplay;
      expect(post.mock.calls.map(call => call[1])).toEqual([workout]);
    } finally {
      release?.();
    }
  });

  it('delivers a confirmed watch result even if deleting temporary phone samples fails', async () => {
    const listener = jest.fn();
    const unsubscribe = onWatchCompletion(listener);
    pending.mockResolvedValue([workout]);
    jest.mocked(clearWatchHandoff).mockRejectedValueOnce(new Error('storage temporarily unavailable'));
    try {
      await expect(syncWatchRecords()).resolves.toBe('retry');
      expect(listener).toHaveBeenLastCalledWith(workout, 99);
      expect(ack).toHaveBeenCalledTimes(1);
      pending.mockResolvedValue([]);
      await restart().syncWatchRecords();
      expect(clearWatchHandoff).toHaveBeenCalledTimes(2);
      expect(post).toHaveBeenCalledTimes(1);
      expect(mockFiles.size).toBe(0);
    } finally {
      unsubscribe();
    }
  });

  it('retries cleanup after restart without posting a phone finish again', async () => {
    const listener = jest.fn();
    const unsubscribe = onWatchCompletion(listener);
    pending.mockResolvedValue([]);
    jest.mocked(clearWatchHandoff).mockRejectedValueOnce(new Error('storage temporarily unavailable'));
    try {
      await finishOnPhone(workout);
      await mockLastReplay;
      expect(listener).toHaveBeenLastCalledWith(workout, 99);
      await restart().syncWatchRecords();
      expect(post).toHaveBeenCalledTimes(1);
      expect(clearWatchHandoff).toHaveBeenCalledTimes(2);
      expect([...mockFiles.values()]).toEqual(['99']);
    } finally {
      unsubscribe();
    }
  });

  it('preserves a pending record across account switches without uploading it as the new user', async () => {
    pending.mockResolvedValue([]);
    post.mockRejectedValueOnce(new Error('offline'));
    await finishOnPhone(workout);
    await expect(mockLastReplay).rejects.toThrow('offline');
    (getSessionSnapshot as jest.Mock).mockReturnValue({ userId: 8, generation: 2 });
    await expect(finishOnPhone(workout)).rejects.toThrow();
    await syncWatchRecords();
    expect(post).toHaveBeenCalledTimes(1);
    (getSessionSnapshot as jest.Mock).mockReturnValue({ userId: 7, generation: 3 });
    await syncWatchRecords();
    expect(post).toHaveBeenCalledTimes(2);
    removePhoneFinishes(8);
    expect(await wasFinishedOnPhone(workout)).toBe(true);
    removePhoneFinishes(7);
    expect(await wasFinishedOnPhone(workout)).toBe(false);
  });
});

describe.each(['APPLE_WATCH', 'WEAR_OS'] as const)('%s completed route', (source) => {
  const start = {
    latitude: 37, longitude: 127, timestampMs: 10_000, speed: 3, altitude: 12, accuracy: 5,
  };
  const next = { ...start, latitude: 37.000027, timestampMs: 11_000, accuracy: null };
  const last = { ...start, latitude: 37.000108, timestampMs: 14_000 };
  const spike = { ...start, longitude: 127.00112, timestampMs: 12_000 };
  const imprecise = { ...start, latitude: 37.000081, timestampMs: 13_000, accuracy: 51 };
  const invalidGps = {
    isAxiosError: true, response: { status: 400, data: { extra: { code: 'RUNNING_INVALID_GPS' } } },
  };

  it('keeps a normal route, including missing accuracy and the final fractional second', async () => {
    const finish = { ...last, latitude: 37.00027, timestampMs: 20_999 };
    const workout = { ...record, source, distance: 30, gpsPoints: [start, next, last, finish] };
    pending.mockResolvedValue([workout]);
    await syncWatchRecords();
    expect(post.mock.calls[0][1].gpsPoints).toEqual([start, next, last, finish]);
    expect(ack).toHaveBeenCalledWith(workout.sessionId, source, '7', '99');
  });

  it('shows and uploads the same cleaned route without changing watch metrics or the inbox', async () => {
    const resumed = { ...start, latitude: 37.0018, timestampMs: 80_000 };
    const gpsPoints = [start, next, spike, imprecise, last, resumed];
    const metrics = {
      startTimestamp: 10, endTimestamp: 80, durationSec: 70, distance: 208, heartRate: 147, cadence: 174,
    };
    const item = { ...metrics, orderIndex: 0, minHeartRate: 121, maxHeartRate: 156, gpsPoints: [] };
    const workout = { ...record, ...metrics, source, items: [item], gpsPoints };
    const original = JSON.parse(JSON.stringify(workout));
    pending.mockResolvedValue([workout]);
    const listener = jest.fn();
    const unsubscribe = onWatchCompletion(listener);
    try {
      await syncWatchRecords();
      const sent = post.mock.calls[0][1];
      expect(sent).toEqual({ ...original, gpsPoints: [start, next, last, resumed] });
      expect(listener.mock.calls).toEqual([[sent, undefined], [sent, 99]]);
      expect(listener.mock.calls[0][0]).toBe(sent);
      expect(listener.mock.calls[1][0]).toBe(sent);
      expect(workout).toEqual(original);
    } finally {
      unsubscribe();
    }
  });

  it.each([
    ['outside workout', { ...imprecise, timestampMs: 21_000 }],
    ['out of order', { ...imprecise, timestampMs: 10_500 }],
    ['invalid latitude', { ...imprecise, latitude: 91 }],
    ['negative speed', { ...imprecise, speed: -1 }],
    ['missing altitude', { ...imprecise, altitude: undefined }],
    ['missing accuracy key', { ...spike, accuracy: undefined }],
  ])('preserves %s for server rejection and skips replay without ACK', async (_, invalid) => {
    const workout = { ...record, source, gpsPoints: [start, next, invalid] };
    pending.mockResolvedValue([workout]);
    post.mockRejectedValueOnce(invalidGps);
    await syncWatchRecords();
    await syncWatchRecords();
    expect(post).toHaveBeenCalledTimes(1);
    expect(post.mock.calls[0][1].gpsPoints).toEqual([start, next, invalid]);
    expect(ack).not.toHaveBeenCalled();
  });

  it('keeps a fix recorded during a pause for server validation', async () => {
    const interval = {
      durationSec: 3, distance: 6, cadence: 165, heartRate: 128, minHeartRate: 123,
      maxHeartRate: 130, gpsPoints: [],
    };
    const items = [
      { ...interval, orderIndex: 0, startTimestamp: 10, endTimestamp: 13 },
      { ...interval, orderIndex: 1, startTimestamp: 17, endTimestamp: 20 },
    ];
    const workout = { ...record, source, items, durationSec: 6, gpsPoints: [start, next, imprecise] };
    pending.mockResolvedValue([workout]);
    post.mockRejectedValueOnce(invalidGps);
    await syncWatchRecords();
    expect(post.mock.calls[0][1].gpsPoints).toEqual([start, next, imprecise]);
    expect(ack).not.toHaveBeenCalled();
  });
});

it('delivers only the linked watch result and reports the server ID after durable acknowledgement', async () => {
  const listener = jest.fn();
  const unsubscribe = onWatchCompletion(listener);
  pending.mockResolvedValue([{ ...record, ownerUserId: 8 }, record]);
  ack.mockImplementationOnce(async () => {
    expect(listener.mock.calls).toEqual([[record, undefined]]);
  });
  try {
    await syncWatchRecords();
    expect(listener.mock.calls).toEqual([[record, undefined], [record, 99]]);
  } finally {
    unsubscribe();
  }
});

it('keeps delivering completed records if the live results screen fails', async () => {
  const unsubscribe = onWatchCompletion(() => { throw new Error('result screen failed'); });
  try {
    await expect(syncWatchRecords()).resolves.toBe('success');
    expect(ack).toHaveBeenCalledTimes(1);
  } finally {
    unsubscribe();
  }
});

it('retains native input after response loss and retries the identical session before duplicate acknowledgement', async () => {
  post.mockRejectedValueOnce(new Error('response lost'));
  await expect(syncWatchRecords()).rejects.toThrow('response lost');
  expect(ack).not.toHaveBeenCalled();
  expect(queryClient.invalidateQueries).not.toHaveBeenCalled();
  post.mockResolvedValueOnce({ data: { sessionId: record.sessionId, runningRecordId: 99, status: 'DUPLICATE' } });
  await syncWatchRecords();
  expect(post.mock.calls[0][1]).toEqual(post.mock.calls[1][1]);
  expect(ack).toHaveBeenCalledWith(record.sessionId, 'APPLE_WATCH', '7', '99');
  expect(queryClient.invalidateQueries).toHaveBeenCalledWith({ queryKey: ['weeklyGoal', 7, 1] });
  expect(queryClient.invalidateQueries).toHaveBeenCalledWith({ queryKey: ['achievements', 7, 1, 'mine'] });
});
it('does not upload another owner records', async () => {
  pending.mockResolvedValue([{ ...record, ownerUserId: 8 }]);
  await syncWatchRecords();
  expect(post).not.toHaveBeenCalled();
  expect(ack).not.toHaveBeenCalled();
});
it('does not acknowledge after account changes while upload is in flight', async () => {
  post.mockImplementationOnce(async () => {
    (isSessionCurrent as jest.Mock).mockReturnValue(false);
    return { data: { sessionId: record.sessionId, runningRecordId: 99, status: 'CREATED' } };
  });
  await syncWatchRecords();
  expect(ack).not.toHaveBeenCalled();
});
it('rejects wrong or invalid server acknowledgement without deleting native input', async () => {
  post.mockResolvedValue({ data: { sessionId: 'other-session', runningRecordId: 99, status: 'CREATED' } });
  await expect(syncWatchRecords()).rejects.toThrow('Invalid watch completion response');
  expect(ack).not.toHaveBeenCalled();
});
it('retries if persisting acknowledgement fails', async () => {
  ack.mockRejectedValueOnce(new Error('disk full'));
  await expect(syncWatchRecords()).rejects.toThrow('disk full');
  await syncWatchRecords();
  expect(post).toHaveBeenCalledTimes(2);
  expect(ack).toHaveBeenCalledTimes(2);
});
it('retains a rejected record and still uploads the next valid record', async () => {
  const second = { ...record, sessionId: '54939696-83f6-4ca7-a348-e0f022b959aa' };
  pending.mockResolvedValue([record, second]);
  post.mockRejectedValueOnce({ isAxiosError: true, response: { status: 400 } })
    .mockResolvedValueOnce({ data: { sessionId: second.sessionId, runningRecordId: 100, status: 'CREATED' } });
  await syncWatchRecords();
  expect(ack).toHaveBeenCalledTimes(1);
  expect(ack).toHaveBeenCalledWith(second.sessionId, 'APPLE_WATCH', '7', '100');
});

it.each([
  'RUNNING_EXCESSIVE_AVERAGE_SPEED', 'RUNNING_INVALID_METRICS', 'RUNNING_INVALID_GPS',
])('persists %s and skips it on repeated replay while acknowledging the next valid record', async (code) => {
  const second = { ...record, sessionId: '54939696-83f6-4ca7-a348-e0f022b959aa' };
  pending.mockResolvedValueOnce([record, second]).mockResolvedValue([record]);
  post.mockRejectedValueOnce({ isAxiosError: true, response: {
    status: 400, data: { extra: { code } },
  } }).mockResolvedValueOnce({ data: { sessionId: second.sessionId, runningRecordId: 100, status: 'CREATED' } });

  await syncWatchRecords();
  const stored = await AsyncStorage.getItem('@watch_running_rejections:7');
  expect(JSON.parse(stored!)).toEqual([{
    source: 'APPLE_WATCH', sessionId: record.sessionId, code,
  }]);
  await syncWatchRecords();
  await syncWatchRecords();

  expect(post).toHaveBeenCalledTimes(2);
  expect(ack).toHaveBeenCalledTimes(1);
  expect(ack).toHaveBeenCalledWith(second.sessionId, 'APPLE_WATCH', '7', '100');
  expect(await AsyncStorage.getItem('@watch_running_rejections:7')).toBe(stored);
});

it('requests retry after a future end time rejection and still acknowledges the next workout', async () => {
  const second = { ...record, sessionId: '54939696-83f6-4ca7-a348-e0f022b959aa' };
  pending.mockResolvedValueOnce([record, second]).mockResolvedValue([record]);
  post.mockRejectedValueOnce({ isAxiosError: true, response: {
    status: 400, data: { extra: { code: 'RUNNING_FUTURE_END_TIME' } },
  } }).mockResolvedValueOnce({ data: { sessionId: second.sessionId, runningRecordId: 100, status: 'CREATED' } });

  await expect(syncWatchRecords()).resolves.toBe('retry');
  expect(ack).toHaveBeenCalledTimes(1);
  expect(ack).toHaveBeenCalledWith(second.sessionId, 'APPLE_WATCH', '7', '100');
  expect(await AsyncStorage.getItem('@watch_running_rejections:7')).toBeNull();

  await expect(syncWatchRecords()).resolves.toBe('success');
  expect(post).toHaveBeenLastCalledWith('/running/completed-records', record, { sessionSnapshot: { generation: 1, userId: 7 } });
  expect(ack).toHaveBeenCalledWith(record.sessionId, 'APPLE_WATCH', '7', '99');
});

it('replays a workout previously indexed for a future end time', async () => {
  const wearRecord = { ...record, source: 'WEAR_OS' };
  pending.mockResolvedValue([wearRecord]);
  await AsyncStorage.setItem('@watch_running_rejections:7', JSON.stringify([{
    source: 'WEAR_OS', sessionId: record.sessionId, code: 'RUNNING_FUTURE_END_TIME',
  }]));

  await expect(syncWatchRecords()).resolves.toBe('success');

  expect(post).toHaveBeenCalledWith('/running/completed-records', wearRecord, { sessionSnapshot: { generation: 1, userId: 7 } });
  expect(ack).toHaveBeenCalledWith(record.sessionId, 'WEAR_OS', '7', '99');
  expect(await AsyncStorage.getItem('@watch_running_rejections:7')).toBe('[]');
});

it('loads a prior process rejection index without posting or acknowledging the still-pending workout', async () => {
  await AsyncStorage.setItem('@watch_running_rejections:7', JSON.stringify([{
    source: 'APPLE_WATCH', sessionId: record.sessionId, code: 'RUNNING_INVALID_METRICS',
  }]));

  await syncWatchRecords();

  expect(post).not.toHaveBeenCalled();
  expect(ack).not.toHaveBeenCalled();
});

it('does not suppress another owner or source using the same session UUID', async () => {
  await AsyncStorage.setItem('@watch_running_rejections:7', JSON.stringify([{
    source: 'APPLE_WATCH', sessionId: record.sessionId, code: 'RUNNING_INVALID_METRICS',
  }]));
  (getSessionSnapshot as jest.Mock).mockReturnValue({ generation: 2, userId: 8 });
  const otherOwner = { ...record, ownerUserId: 8 };
  pending.mockResolvedValue([otherOwner]);

  await syncWatchRecords();

  expect(post).toHaveBeenCalledWith('/running/completed-records', otherOwner, { sessionSnapshot: { generation: 2, userId: 8 } });
  expect(ack).toHaveBeenCalledWith(record.sessionId, 'APPLE_WATCH', '8', '99');
  (getSessionSnapshot as jest.Mock).mockReturnValue({ generation: 3, userId: 7 });
  pending.mockResolvedValue([{ ...record, source: 'WEAR_OS' }]);
  await syncWatchRecords();
  expect(ack).toHaveBeenCalledWith(record.sessionId, 'WEAR_OS', '7', '99');
});

it('keeps unknown 400 responses retryable without indexing or acknowledging them', async () => {
  post.mockRejectedValue({ isAxiosError: true, response: { status: 400, data: { extra: { code: 'UNKNOWN' } } } });

  await syncWatchRecords();
  await syncWatchRecords();

  expect(post).toHaveBeenCalledTimes(2);
  expect(ack).not.toHaveBeenCalled();
  expect(await AsyncStorage.getItem('@watch_running_rejections:7')).toBeNull();
});

it('does not index a rejection after the session changes during the POST', async () => {
  post.mockImplementationOnce(async () => {
    (isSessionCurrent as jest.Mock).mockReturnValue(false);
    throw { isAxiosError: true, response: { status: 400, data: { extra: { code: 'RUNNING_INVALID_METRICS' } } } };
  });

  await syncWatchRecords();

  expect(ack).not.toHaveBeenCalled();
  expect(await AsyncStorage.getItem('@watch_running_rejections:7')).toBeNull();
  expect(await AsyncStorage.getItem('@watch_running_rejections:8')).toBeNull();
});

it('collects only absent current-owner identities and retains pending rejections and other owner indexes', async () => {
  await AsyncStorage.setItem('@watch_running_rejections:7', JSON.stringify([
    { source: 'APPLE_WATCH', sessionId: record.sessionId, code: 'RUNNING_INVALID_METRICS' },
    { source: 'APPLE_WATCH', sessionId: '54939696-83f6-4ca7-a348-e0f022b959aa', code: 'RUNNING_INVALID_GPS' },
  ]));
  const otherOwnerIndex = JSON.stringify([{
    source: 'WEAR_OS', sessionId: record.sessionId, code: 'RUNNING_EXCESSIVE_AVERAGE_SPEED',
  }]);
  await AsyncStorage.setItem('@watch_running_rejections:8', otherOwnerIndex);

  await syncWatchRecords();
  await syncWatchRecords();

  expect(post).not.toHaveBeenCalled();
  expect(JSON.parse((await AsyncStorage.getItem('@watch_running_rejections:7'))!)).toEqual([
    { source: 'APPLE_WATCH', sessionId: record.sessionId, code: 'RUNNING_INVALID_METRICS' },
  ]);
  expect(await AsyncStorage.getItem('@watch_running_rejections:8')).toBe(otherOwnerIndex);
});

it('propagates rejection index write failure without acknowledging or losing the native record', async () => {
  const storageError = new Error('index write unavailable');
  jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(storageError);
  post.mockRejectedValueOnce({ isAxiosError: true, response: { status: 400, data: { extra: { code: 'RUNNING_INVALID_METRICS' } } } });

  await expect(syncWatchRecords()).rejects.toBe(storageError);

  expect(ack).not.toHaveBeenCalled();
  expect(await AsyncStorage.getItem('@watch_running_rejections:7')).toBeNull();
  await syncWatchRecords();
  expect(post).toHaveBeenCalledTimes(2);
  expect(ack).toHaveBeenCalledWith(record.sessionId, 'APPLE_WATCH', '7', '99');
});

it('propagates rejection index read failure before any POST or acknowledgement', async () => {
  const storageError = new Error('index read unavailable');
  jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(storageError);

  await expect(syncWatchRecords()).rejects.toBe(storageError);

  expect(post).not.toHaveBeenCalled();
  expect(ack).not.toHaveBeenCalled();
});
it('rechecks account after a delayed native guard before acknowledgement', async () => {
  let release!: (active: boolean) => void;
  let guarded!: () => void;
  const reachedGuard = new Promise<void>(resolve => { guarded = resolve; });
  let uploaded = false;
  post.mockImplementationOnce(async () => {
    uploaded = true;
    return { data: { sessionId: record.sessionId, runningRecordId: 99, status: 'CREATED' } };
  });
  const running = syncWatchRecords({ isActive: () => {
    if (!uploaded) return Promise.resolve(true);
    guarded();
    return new Promise<boolean>(resolve => { release = resolve; });
  } });
  await reachedGuard;
  (isSessionCurrent as jest.Mock).mockReturnValue(false);
  release(true);
  await running;
  expect(ack).not.toHaveBeenCalled();
});
it('does not prune rejection storage when native job stopped during its read', async () => {
  await AsyncStorage.setItem('@watch_running_rejections:7', JSON.stringify([{
    source: 'APPLE_WATCH', sessionId: 'old-rejected', code: 'RUNNING_INVALID_METRICS',
  }]));
  const before = await AsyncStorage.getItem('@watch_running_rejections:7');
  let nativeActive = true;
  (AsyncStorage.getItem as jest.Mock).mockImplementationOnce(async () => {
    nativeActive = false;
    return before;
  });
  await expect(syncWatchRecords({ isActive: async () => nativeActive })).rejects.toThrow();
  expect(await AsyncStorage.getItem('@watch_running_rejections:7')).toBe(before);
  expect(post).not.toHaveBeenCalled();
});
it('aborting HTTP prevents acknowledgement and rejection side effects', async () => {
  const controller = new AbortController();
  post.mockImplementationOnce(async (_path: string, _body: unknown, options: { signal: AbortSignal }) => {
    expect(options.signal).toBe(controller.signal);
    controller.abort();
    throw { isAxiosError: true, response: { status: 400, data: { extra: { code: 'RUNNING_INVALID_METRICS' } } } };
  });
  await expect(syncWatchRecords({ signal: controller.signal })).resolves.toBe('blocked-auth');
  expect(ack).not.toHaveBeenCalled();
  expect(await AsyncStorage.getItem('@watch_running_rejections:7')).toBeNull();
});
