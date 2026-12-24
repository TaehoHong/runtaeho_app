import { toSegmentPayload } from '../services/segmentPayload';
import { createRunningRecordItem } from '../models/RunningRecordItem';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { offlineStorageService } from '../services/OfflineStorageService';
import { createRunningRecord } from '../models/RunningRecord';

let mockSession = { userId: 1 as number | null, generation: 1 };
const mockVerifyOwnership = jest.fn();
const mockPatch = jest.fn();
jest.mock('~/features/auth/stores/authStore', () => ({
  getSessionSnapshot: () => ({ ...mockSession }),
  isSessionCurrent: (snapshot: typeof mockSession) => snapshot.userId === mockSession.userId && snapshot.generation === mockSession.generation,
}));
jest.mock('../api/runningApi', () => ({
  runningService: {
    verifyOwnership: (...args: unknown[]) => mockVerifyOwnership(...args),
    updateRunningRecordShoe: (...args: unknown[]) => mockPatch(...args),
  },
}));

beforeEach(async () => {
  await AsyncStorage.clear();
  mockSession = { userId: 1, generation: 1 };
  mockVerifyOwnership.mockReset().mockResolvedValue(undefined);
  mockPatch.mockReset().mockResolvedValue(undefined);
});

it('does not replay a different account record', async () => {
  await offlineStorageService.addPendingUpload(10, createRunningRecord(10));
  mockSession = { userId: 2, generation: 2 };
  const upload = jest.fn();
  await offlineStorageService.retryAllPendingUploads(upload);
  expect(upload).not.toHaveBeenCalled();
  expect(await offlineStorageService.getPendingCount()).toBe(0);
  mockSession = { userId: 1, generation: 3 };
  expect(await offlineStorageService.getPendingCount()).toBe(1);
  expect(await offlineStorageService.getPendingUploads()).toMatchObject([{ ownerUserId: 1, runningRecordId: 10 }]);
});

it('verifies and persists legacy ownership before sending an unfinished record', async () => {
  await AsyncStorage.setItem('@pending_running_uploads', JSON.stringify([
    { id: 'legacy', runningRecordId: 10, data: createRunningRecord(10), retryCount: 0 },
  ]));
  const upload = jest.fn(async () => {
    expect((await offlineStorageService.getPendingUploads())[0]?.ownerUserId).toBe(1);
  });
  await offlineStorageService.retryAllPendingUploads(upload);
  expect(mockVerifyOwnership).toHaveBeenCalledWith(10, { userId: 1, generation: 1 });
  expect(upload).toHaveBeenCalledTimes(1);
  expect(await offlineStorageService.getPendingCount()).toBe(0);
});

it('keeps rejected legacy ownership unassigned and unsent', async () => {
  await AsyncStorage.setItem('@pending_running_uploads', JSON.stringify([
    { id: 'legacy', runningRecordId: 10, data: createRunningRecord(10), retryCount: 0 },
  ]));
  mockVerifyOwnership.mockRejectedValue(new Error('Forbidden'));
  const upload = jest.fn();
  await offlineStorageService.retryAllPendingUploads(upload);
  expect(upload).not.toHaveBeenCalled();
  expect((await offlineStorageService.getPendingUploads())[0]?.ownerUserId).toBeUndefined();
});

it('waits for end upload before applying a durable shoe selection', async () => {
  await offlineStorageService.addPendingUpload(10, createRunningRecord(10));
  await offlineStorageService.addPendingShoePatch(10, 20);
  expect(await offlineStorageService.retryPendingShoePatches(mockSession)).toBe(false);
  expect(mockPatch).not.toHaveBeenCalled();
  await offlineStorageService.retryAllPendingUploads(async () => undefined);
  expect(await offlineStorageService.retryPendingShoePatches(mockSession)).toBe(true);
  expect(mockPatch).toHaveBeenCalledWith({ runningRecordId: 10, shoeId: 20, onlyIfUnlinked: true }, mockSession);
});

it('preserves the original PATCH contract for a choice saved by an older app', async () => {
  await AsyncStorage.setItem('@pending_running_shoe_patches', JSON.stringify([
    { id: 'legacy', ownerUserId: 1, runningRecordId: 10, shoeId: 20 },
  ]));
  await offlineStorageService.retryPendingShoePatches(mockSession);
  expect(mockPatch).toHaveBeenCalledWith({ runningRecordId: 10, shoeId: 20 }, mockSession);
});

it('discards a duplicate run’s pending shoe only for the affected account and record', async () => {
  await offlineStorageService.addPendingUpload(10, createRunningRecord(10));
  await offlineStorageService.addPendingShoePatch(10, 20);
  await offlineStorageService.addPendingShoePatch(11, 21);
  mockSession = { userId: 2, generation: 2 };
  await offlineStorageService.addPendingShoePatch(10, 22);
  mockSession = { userId: 1, generation: 3 };
  await offlineStorageService.retryAllPendingUploads(async () => ({
    id: 10, distance: 1000, durationSec: 300, cadence: 0, heartRate: 0, calorie: 0,
    point: 0, acceptanceStatus: 'DUPLICATE',
  }));
  await offlineStorageService.retryPendingShoePatches(mockSession);
  mockSession = { userId: 2, generation: 4 };
  await offlineStorageService.retryPendingShoePatches(mockSession);
  expect(mockPatch.mock.calls.map(([params]) => params.shoeId)).toEqual([21, 22]);
});

it('does not remove a newer selection when an older PATCH completes', async () => {
  await offlineStorageService.addPendingShoePatch(10, 20);
  mockPatch.mockImplementationOnce(async () => {
    await offlineStorageService.addPendingShoePatch(10, 21);
  });
  await offlineStorageService.retryPendingShoePatches(mockSession);
  await offlineStorageService.retryPendingShoePatches(mockSession);
  expect(mockPatch).toHaveBeenLastCalledWith({ runningRecordId: 10, shoeId: 21, onlyIfUnlinked: true }, mockSession);
});

it('stops replay without deleting data when the session changes during upload', async () => {
  await offlineStorageService.addPendingUpload(10, createRunningRecord(10));
  const upload = jest.fn(async () => { mockSession = { userId: 2, generation: 2 }; });
  await expect(offlineStorageService.retryAllPendingUploads(upload)).rejects.toThrow('Session superseded');
  expect(await offlineStorageService.getPendingCount()).toBe(0);
  mockSession = { userId: 1, generation: 3 };
  expect(await offlineStorageService.getPendingCount()).toBe(1);
  expect(await offlineStorageService.getPendingUploads()).toMatchObject([{ ownerUserId: 1, runningRecordId: 10 }]);
});

it('quarantines a permanent rejection once and removes only the rejected owner segments', async () => {
  await offlineStorageService.addPendingUpload(10, createRunningRecord(10));
  await offlineStorageService.addPendingSegmentUpload(10, []);
  mockSession = { userId: 2, generation: 2 };
  await offlineStorageService.addPendingUpload(10, createRunningRecord(10));
  await offlineStorageService.addPendingSegmentUpload(10, []);
  mockSession = { userId: 1, generation: 3 };
  const upload = jest.fn().mockRejectedValue({
    isAxiosError: true, response: { status: 400, data: { extra: { code: 'RUNNING_INVALID_METRICS' } } },
  });

  expect(await offlineStorageService.retryAllPendingUploads(upload)).toEqual({ success: 0, failed: 1 });
  const failed = await offlineStorageService.getFailedUploads();
  expect(failed).toHaveLength(1);
  expect(failed[0]).toMatchObject({ ownerUserId: 1, runningRecordId: 10, lastError: 'RUNNING_INVALID_METRICS' });
  expect(await offlineStorageService.getPendingUploads()).toMatchObject([{ ownerUserId: 2, runningRecordId: 10 }]);
  expect(await offlineStorageService.getPendingSegmentUploads()).toMatchObject([{ ownerUserId: 2, runningRecordId: 10 }]);

  await offlineStorageService.retryFailedUpload(failed[0]!.id);
  await offlineStorageService.retryAllPendingUploads(upload);
  expect(upload).toHaveBeenCalledTimes(1);
  expect(await offlineStorageService.getFailedUploads()).toHaveLength(1);
});

it('preserves another owner pending upload even when its local queue ID collides with the rejected entry', async () => {
  await AsyncStorage.setItem('@pending_running_uploads', JSON.stringify([
    { id: 'same-local-id', ownerUserId: 1, runningRecordId: 10, data: createRunningRecord(10), retryCount: 0 },
    { id: 'same-local-id', ownerUserId: 2, runningRecordId: 20, data: createRunningRecord(20), retryCount: 0 },
  ]));

  await offlineStorageService.retryAllPendingUploads(jest.fn().mockRejectedValue({
    isAxiosError: true, response: { status: 400, data: { extra: { code: 'RUNNING_INVALID_METRICS' } } },
  }));

  expect(await offlineStorageService.getPendingUploads()).toMatchObject([{ ownerUserId: 2, runningRecordId: 20 }]);
  expect(await offlineStorageService.getFailedUploads()).toMatchObject([{ ownerUserId: 1, runningRecordId: 10 }]);
});

it.each([
  new Error('network unavailable'),
  { isAxiosError: true, response: { status: 503, data: { extra: { code: 'RUNNING_INVALID_METRICS' } } } },
  { isAxiosError: true, response: { status: 400, data: { extra: { code: 'UNRECOGNIZED_ERROR' } } } },
])('keeps a non-definitive failure queued with its segments', async (error) => {
  await offlineStorageService.addPendingUpload(10, createRunningRecord(10));
  await offlineStorageService.addPendingSegmentUpload(10, []);

  await offlineStorageService.retryAllPendingUploads(jest.fn().mockRejectedValue(error));

  expect(await offlineStorageService.getPendingUploads()).toMatchObject([{ ownerUserId: 1, retryCount: 1 }]);
  expect(await offlineStorageService.getPendingSegmentUploads()).toHaveLength(1);
  expect(await offlineStorageService.getFailedUploads()).toHaveLength(0);
});

it('retains rejected data when the account changes during the failed upload', async () => {
  await offlineStorageService.addPendingUpload(10, createRunningRecord(10));
  const upload = jest.fn(async () => {
    mockSession = { userId: 2, generation: 2 };
    throw { isAxiosError: true, response: { status: 400, data: { extra: { code: 'RUNNING_INVALID_METRICS' } } } };
  });

  await expect(offlineStorageService.retryAllPendingUploads(upload)).rejects.toThrow('Session superseded');

  expect(await offlineStorageService.getPendingUploads()).toMatchObject([{ ownerUserId: 1 }]);
  expect(await offlineStorageService.getFailedUploads()).toHaveLength(0);
});

const gpsSegment = createRunningRecordItem({
  id: 1, distance: 10, cadence: null, heartRate: null, calories: 1,
  orderIndex: 0, durationSec: 5, startTimestamp: 100,
  locations: [{ latitude: 37, longitude: 127, timestamp: new Date(102000), speed: -1, altitude: 10 }],
});

it('sends an unknown GPS speed as zero without changing the recorded point', () => {
  expect(toSegmentPayload(gpsSegment).gpsPoints).toMatchObject([{ speed: 0, timestampMs: 102000 }]);
  expect(gpsSegment.locations?.[0]?.speed).toBe(-1);
});

it('retains a permanently rejected route but only retries a network failure', async () => {
  await offlineStorageService.addPendingSegmentUpload(10, [gpsSegment]);
  await offlineStorageService.addPendingSegmentUpload(11, [gpsSegment]);
  const upload = jest.fn().mockRejectedValueOnce({
    isAxiosError: true, response: { status: 400, data: { extra: { code: 'RUNNING_INVALID_GPS' } } },
  }).mockRejectedValueOnce(new Error('network unavailable'));

  expect(await offlineStorageService.retryAllPendingSegmentUploads(upload)).toEqual({ success: 0, failed: 2 });
  expect(await offlineStorageService.getPendingSegmentCount()).toBe(1);
  upload.mockClear();
  await offlineStorageService.retryAllPendingSegmentUploads(upload);
  expect(upload).toHaveBeenCalledTimes(1);
  expect(upload).toHaveBeenCalledWith(11, [gpsSegment]);
  expect(await offlineStorageService.getPendingSegmentUploads()).toMatchObject([
    { ownerUserId: 1, runningRecordId: 10, lastError: 'RUNNING_INVALID_GPS', segments: [gpsSegment] },
  ]);
  expect(await offlineStorageService.getPendingSegmentCount()).toBe(0);
});

it('preserves a legacy route stored separately through rejection and later acceptance', async () => {
  const record = createRunningRecord(10);
  const first = await offlineStorageService.addPendingUpload(10, record);
  await offlineStorageService.addPendingSegmentUpload(10, [gpsSegment]);
  await offlineStorageService.rejectPendingUpload(first, 'RUNNING_FUTURE_END_TIME', mockSession);
  expect(await offlineStorageService.getFailedUploads()).toMatchObject([
    { ownerUserId: 1, runningRecordId: 10, segments: [{ locations: [{ speed: -1 }] }] },
  ]);
  const retry = await offlineStorageService.addPendingUpload(10, record);
  jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error('disk full'));
  await expect(offlineStorageService.completePendingUpload(retry, mockSession)).rejects.toThrow('disk full');
  expect(await offlineStorageService.getFailedUploads()).toHaveLength(1);
  expect(await offlineStorageService.getPendingCount()).toBe(1);
  await offlineStorageService.completePendingUpload(retry, mockSession);
  expect(await offlineStorageService.getFailedUploads()).toHaveLength(0);
  expect(await offlineStorageService.getPendingSegmentUploads()).toMatchObject([
    { ownerUserId: 1, runningRecordId: 10, segments: [gpsSegment] },
  ]);
});

it('unblocks the accepted owner’s route and shoe only after a rejected end is accepted', async () => {
  const record = createRunningRecord(10);
  const reject = () => offlineStorageService.withPendingUpload(record, [gpsSegment], mockSession,
    id => offlineStorageService.rejectPendingUpload(id, 'RUNNING_FUTURE_END_TIME', mockSession));
  await reject();
  mockSession = { userId: 2, generation: 2 };
  await reject();
  await offlineStorageService.addPendingShoePatch(10, 22);
  await offlineStorageService.withPendingUpload(record, [gpsSegment], mockSession,
    id => offlineStorageService.completePendingUpload(id, mockSession));
  const upload = jest.fn();
  await offlineStorageService.retryAllPendingSegmentUploads(upload);
  await offlineStorageService.retryPendingShoePatches(mockSession);
  expect(upload).toHaveBeenCalledWith(10, [gpsSegment]);
  expect(mockPatch).toHaveBeenCalledWith({ runningRecordId: 10, shoeId: 22, onlyIfUnlinked: true }, mockSession);
  expect(await offlineStorageService.getFailedUploads()).toMatchObject([{ ownerUserId: 1, runningRecordId: 10 }]);
});

it('does not report a durable rejection if the pending snapshot is missing', async () => {
  await expect(offlineStorageService.rejectPendingUpload('missing', 'RUNNING_INVALID_METRICS', mockSession))
    .rejects.toThrow();
});

it('replays a saved snapshot in a new login generation while the old session operation is stalled', async () => {
  let releaseOperation!: () => void;
  let notifySaved!: () => void;
  const saved = new Promise<void>(resolve => { notifySaved = resolve; });
  const operation = offlineStorageService.withPendingUpload(createRunningRecord(10), [], { ...mockSession }, async () => {
    notifySaved();
    await new Promise<void>(resolve => { releaseOperation = resolve; });
  });
  await saved;
  mockSession = { userId: 1, generation: 2 };
  const upload = jest.fn().mockResolvedValue(undefined);
  try {
    await offlineStorageService.serializeReplay(() => offlineStorageService.retryAllPendingUploads(upload));
    expect(upload).toHaveBeenCalledTimes(1);
    expect(await offlineStorageService.getPendingCount()).toBe(0);
  } finally {
    releaseOperation();
    await operation;
  }
});

it('sends a record once after repeated transient failures, only for the initiating account', async () => {
  await offlineStorageService.addPendingUpload(41, createRunningRecord(41));
  const offline = jest.fn().mockRejectedValue(new Error('offline'));
  for (let i = 0; i < 3; i++) await offlineStorageService.retryAllPendingUploads(offline);
  const upload = jest.fn();
  mockSession = { userId: 2, generation: 2 };
  await offlineStorageService.retryAllPendingUploads(upload);
  expect(upload).not.toHaveBeenCalled();
  mockSession = { userId: 1, generation: 3 };
  await offlineStorageService.retryAllPendingUploads(upload);
  await offlineStorageService.retryAllPendingUploads(upload);
  expect(upload).toHaveBeenCalledTimes(1);
  expect(await offlineStorageService.getFailedCount()).toBe(0);
});

it('recovers only the signed-in owner’s legacy transient failures and leaves permanent rejections alone', async () => {
  const entry = { id: 'old', ownerUserId: 1, runningRecordId: 41, data: createRunningRecord(41), retryCount: 3 };
  await AsyncStorage.setItem('@failed_running_uploads', JSON.stringify([
    { ...entry, ownerUserId: 2 }, entry,
    { ...entry, id: 'invalid', runningRecordId: 42, lastError: 'RUNNING_INVALID_GPS' },
  ]));
  const upload = jest.fn();
  await offlineStorageService.retryAllPendingUploads(upload);
  expect(upload).toHaveBeenCalledTimes(1);
  expect(await offlineStorageService.getFailedUploads()).toMatchObject([{ ownerUserId: 2 }, { id: 'invalid' }]);
});

it('does not replace the pending queue if a read fails while moving an old failed record', async () => {
  await offlineStorageService.addPendingUpload(41, createRunningRecord(41));
  const entry = { id: 'old', ownerUserId: 1, runningRecordId: 42, data: createRunningRecord(42), retryCount: 3 };
  await AsyncStorage.setItem('@failed_running_uploads', JSON.stringify([entry]));
  const read = jest.mocked(AsyncStorage.getItem).getMockImplementation()!;
  jest.mocked(AsyncStorage.getItem).mockImplementation((key) => {
    if (key === '@pending_running_uploads') return Promise.reject(new Error('read failed'));
    return read(key);
  });
  try {
    await expect(offlineStorageService.retryFailedUpload('old')).rejects.toThrow('read failed');
  } finally {
    jest.mocked(AsyncStorage.getItem).mockImplementation(read);
  }
  expect(await offlineStorageService.getPendingUploads()).toMatchObject([{ runningRecordId: 41 }]);
  expect(await offlineStorageService.getFailedUploads()).toMatchObject([{ runningRecordId: 42 }]);
});
