import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { useAuthStore } from '~/features/auth/stores/authStore';
import { useUserStore } from '~/stores/user/userStore';
import { createUser } from '~/features/user/models/User';
import { notificationService } from '../api/notificationApi';
import { requestPushPermission, syncPushRegistration } from '../services/pushRegistration';
import { canOfferPushOptIn, enablePush, markPushOptInOffered } from '../services/pushOptIn';

jest.mock('expo-notifications', () => ({ getPermissionsAsync: jest.fn() }));
jest.mock('../api/notificationApi', () => ({
  notificationService: { configuration: jest.fn(), configure: jest.fn() },
}));
jest.mock('../services/pushRegistration', () => ({
  currentTimezone: () => 'Asia/Seoul',
  notificationsGranted: (permission: { granted: boolean }) => permission.granted,
  requestPushPermission: jest.fn(),
  syncPushRegistration: jest.fn(() => Promise.resolve(true)),
}));

const session = { generation: 11, userId: 7 };

function given(granted: boolean, canAskAgain: boolean, pushEnabled: boolean) {
  jest
    .mocked(Notifications.getPermissionsAsync)
    .mockResolvedValue({ granted, canAskAgain } as Notifications.NotificationPermissionsStatus);
  jest.mocked(notificationService.configuration).mockResolvedValue({
    pushEnabled,
    leaguePushEnabled: true,
    reminderPushEnabled: true,
    noticePushEnabled: true,
    timezone: null,
  });
}

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  useAuthStore.setState({ sessionGeneration: session.generation });
  useUserStore.setState({ currentUser: createUser({ id: session.userId, nickname: '나' }) });
});

it.each([
  ['neither side is on', false, true, false, true],
  ['the server default is off on a granted device', true, true, false, true],
  ['a reinstalled app lost the OS permission', false, true, true, true],
  ['push already works', true, true, true, false],
  ['the OS permission was refused for good', false, false, false, false],
])('offers push when %s', async (_name, granted, canAskAgain, pushEnabled, expected) => {
  given(granted, canAskAgain, pushEnabled);
  expect(await canOfferPushOptIn()).toBe(expected);
});

it('offers push only once per installation', async () => {
  given(false, true, false);
  await markPushOptInOffered();
  expect(await canOfferPushOptIn()).toBe(false);
});

it('turns on the server setting only after the OS allows it', async () => {
  jest.mocked(requestPushPermission).mockResolvedValue(false);
  expect(await enablePush(session)).toBe(false);
  expect(notificationService.configure).not.toHaveBeenCalled();

  jest.mocked(requestPushPermission).mockResolvedValue(true);
  expect(await enablePush(session)).toBe(true);
  expect(notificationService.configure).toHaveBeenCalledWith({
    pushEnabled: true,
    timezone: 'Asia/Seoul',
  });
  expect(syncPushRegistration).toHaveBeenCalled();
});

it('does not change another account after a session switch during the OS prompt', async () => {
  jest.mocked(requestPushPermission).mockImplementation(async () => {
    useAuthStore.setState({ sessionGeneration: 12 });
    return true;
  });
  expect(await enablePush(session)).toBe(false);
  expect(notificationService.configure).not.toHaveBeenCalled();
});
