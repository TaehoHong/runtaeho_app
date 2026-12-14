import AsyncStorage from '@react-native-async-storage/async-storage';
import { waitFor } from '@testing-library/react-native';
import { apiClient } from '~/services/api/client';
import {
  ACTIVITY_LOG_QUEUE_KEY,
  replayActivityLog,
  queueLogoutActivityLog,
} from '../services/activityLog';

let mockMember = 7;
let mockGeneration = 2;
let mockToken = 'test-old-token';

jest.mock('expo-crypto', () => ({ randomUUID: () => '12345678-1234-1234-1234-123456789abc' }));
jest.mock('~/services/api/client', () => ({ apiClient: { post: jest.fn() } }));
jest.mock('../stores/authStore', () => ({
  getSessionSnapshot: () => ({ userId: mockMember, generation: mockGeneration }),
  isSessionCurrent: (session: { userId: number; generation: number }) =>
    session.userId === mockMember && session.generation === mockGeneration,
  useAuthStore: { getState: () => ({ isLoggedIn: true, accessToken: mockToken }) },
}));

beforeEach(async () => {
  mockMember = 7;
  mockGeneration = 2;
  mockToken = 'test-old-token';
  jest.mocked(apiClient.post).mockReset();
  await AsyncStorage.removeItem(ACTIVITY_LOG_QUEUE_KEY);
});

it('moves existing offline activity logs to the new key without duplicating events', async () => {
  const legacyKey = '@user-activity-audit:v1';
  const previouslyQueued = { ownerUserId: 6, event: 'RUN_SHARE', eventId: 'persisted-log' };
  await AsyncStorage.setItem(legacyKey, JSON.stringify([previouslyQueued]));
  await AsyncStorage.setItem(ACTIVITY_LOG_QUEUE_KEY, JSON.stringify([previouslyQueued]));

  await replayActivityLog();

  expect(await AsyncStorage.getItem(legacyKey)).toBeNull();
  expect(JSON.parse((await AsyncStorage.getItem(ACTIVITY_LOG_QUEUE_KEY))!)).toEqual([
    previouslyQueued,
  ]);
  expect(apiClient.post).not.toHaveBeenCalled();
});

it('sends the current member activities in one batch after connectivity returns', async () => {
  await AsyncStorage.setItem(
    ACTIVITY_LOG_QUEUE_KEY,
    JSON.stringify([
      { ownerUserId: 6, event: 'RUN_SHARE', eventId: 'from-member-six' },
      { ownerUserId: 7, event: 'RUN_PAUSE', eventId: 'persisted-pause' },
      { ownerUserId: 7, event: 'RUN_RESUME', eventId: 'persisted-resume' },
    ]),
  );
  jest
    .mocked(apiClient.post)
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ status: 204 });

  await replayActivityLog();
  expect(JSON.parse((await AsyncStorage.getItem(ACTIVITY_LOG_QUEUE_KEY))!)).toHaveLength(3);

  await replayActivityLog();

  expect(apiClient.post).toHaveBeenCalledTimes(2);
  expect(apiClient.post).toHaveBeenLastCalledWith(
    '/user-activity',
    {
      events: [
        { event: 'RUN_PAUSE', eventId: 'persisted-pause' },
        { event: 'RUN_RESUME', eventId: 'persisted-resume' },
      ],
    },
    { sessionSnapshot: { userId: 7, generation: 2 }, timeout: 3000 },
  );
  expect(JSON.parse((await AsyncStorage.getItem(ACTIVITY_LOG_QUEUE_KEY))!)).toEqual([
    { ownerUserId: 6, event: 'RUN_SHARE', eventId: 'from-member-six' },
  ]);
});

it('does not send or consume a previous session queue after an account switch', async () => {
  await AsyncStorage.setItem(
    ACTIVITY_LOG_QUEUE_KEY,
    JSON.stringify([{ ownerUserId: 7, event: 'RUN_RESUME', eventId: 'member-seven' }]),
  );
  mockMember = 8;
  mockGeneration += 1;
  await replayActivityLog({ userId: 7, generation: 2 });
  await replayActivityLog();
  expect(apiClient.post).not.toHaveBeenCalled();
  expect(await AsyncStorage.getItem(ACTIVITY_LOG_QUEUE_KEY)).toContain('member-seven');
});

it('keeps an offline logout until the original member logs back in', async () => {
  jest
    .mocked(apiClient.post)
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ status: 204 });
  const persistence = queueLogoutActivityLog();
  mockMember = 8;
  mockGeneration += 1;
  mockToken = 'test-new-token';
  await persistence;
  await waitFor(() => expect(apiClient.post).toHaveBeenCalledTimes(1));
  expect(apiClient.post).toHaveBeenNthCalledWith(
    1,
    '/user-activity',
    { events: [{ event: 'LOGOUT', eventId: '12345678-1234-1234-1234-123456789abc' }] },
    {
      headers: { Authorization: 'Bearer test-old-token', 'x-requires-auth': 'false' },
      timeout: 3000,
    },
  );
  await replayActivityLog();
  expect(apiClient.post).toHaveBeenCalledTimes(1);
  expect(await AsyncStorage.getItem(ACTIVITY_LOG_QUEUE_KEY)).toContain('LOGOUT');

  mockMember = 7;
  mockGeneration += 1;
  await replayActivityLog();
  expect(apiClient.post).toHaveBeenCalledTimes(2);
  expect(await AsyncStorage.getItem(ACTIVITY_LOG_QUEUE_KEY)).toBeNull();
});
