import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { QueryClient } from '@tanstack/react-query';
import { useAuthStore } from '~/features/auth/stores/authStore';
import { offlineStorageService } from '~/features/running/services/OfflineStorageService';
import { createRunningRecord } from '~/features/running/models/RunningRecord';
import { useUserStore } from '~/stores/user/userStore';
import { tokenStorage } from '~/utils/storage';
import { resetAllAppData, waitForLogout } from '../AppResetService';
import { removePhoneFinishes } from '~/features/watchSync/watchPhoneFinish';

jest.mock('~/features/watchSync/watchPhoneFinish', () => ({ removePhoneFinishes: jest.fn() }));

jest.mock('~/config/sentry', () => ({ clearUserContext: jest.fn() }));
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn(), WHEN_UNLOCKED_THIS_DEVICE_ONLY: 1,
}));
const disk = new Map<string, string>();
beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  disk.clear();
  jest.mocked(SecureStore.getItemAsync).mockImplementation(async key => disk.get(key) ?? null);
  jest.mocked(SecureStore.setItemAsync).mockImplementation(async (key, value) => { disk.set(key, value); });
  jest.mocked(SecureStore.deleteItemAsync).mockImplementation(async key => { disk.delete(key); });
  jest.mocked(GoogleSignin.signOut).mockResolvedValue(null);
  useAuthStore.setState({ isLoggedIn: true, accessToken: 'a-access', refreshToken: 'a-refresh' });
  await tokenStorage.saveTokens('a-access', 'a-refresh');
});

it('manual logout deletes credentials and unrelated persisted data', async () => {
  await AsyncStorage.setItem('pending-running-data', 'owned-by-a');
  await resetAllAppData(new QueryClient());
  expect(disk.size).toBe(0);
  expect(await AsyncStorage.getAllKeys()).toEqual([]);
  expect(useAuthStore.getState().isLoggedIn).toBe(false);
});

it('confirmed expiry clears the session but retains unsent data', async () => {
  await AsyncStorage.setItem('pending-running-data', 'owned-by-a');
  await resetAllAppData(new QueryClient(), 'auth-expired');
  expect(await AsyncStorage.getItem('pending-running-data')).toBe('owned-by-a');
  expect(await tokenStorage.loadTokens()).toEqual({ accessToken: null, refreshToken: null });
  expect(useAuthStore.getState().isLoggedIn).toBe(false);
});

it('blocks new login until old Google sign-out and deletion finish', async () => {
  let finishSignOut!: () => void;
  jest.mocked(GoogleSignin.signOut).mockReturnValue(new Promise(resolve => { finishSignOut = () => resolve(null); }));
  const logout = resetAllAppData(new QueryClient());
  let loginFinished = false;
  const login = (async () => {
    await waitForLogout();
    await tokenStorage.saveTokens('b-access', 'b-refresh');
    await AsyncStorage.setItem('auth-storage', 'b-session');
    loginFinished = true;
  })();
  await Promise.resolve();
  expect(loginFinished).toBe(false);
  finishSignOut();
  await Promise.all([logout, login]);
  expect(await tokenStorage.loadTokens()).toEqual({ accessToken: 'b-access', refreshToken: 'b-refresh' });
  expect(await AsyncStorage.getItem('auth-storage')).toBe('b-session');
});


it('retries failed cleanup before allowing a later login', async () => {
  jest.mocked(SecureStore.deleteItemAsync).mockRejectedValueOnce(new Error('temporarily locked'));
  await expect(resetAllAppData(new QueryClient())).rejects.toThrow('Session cleanup failed');
  await expect(waitForLogout()).resolves.toBeUndefined();
  await tokenStorage.saveTokens('b-access', 'b-refresh');
  expect(await tokenStorage.loadTokens()).toEqual({ accessToken: 'b-access', refreshToken: 'b-refresh' });
});

it('retains all four running queues through logout and discards only the withdrawn owner’s entries', async () => {
  const keys = ['@pending_running_uploads', '@failed_running_uploads', '@pending_segment_uploads', '@pending_running_shoe_patches'];
  const entries = [{ ownerUserId: 1, id: 'a' }, { ownerUserId: 2, id: 'b' }];
  for (const key of keys) await AsyncStorage.setItem(key, JSON.stringify(entries));
  await AsyncStorage.setItem('user-storage', 'profile');
  await resetAllAppData(new QueryClient());
  expect(await AsyncStorage.getItem('user-storage')).toBeNull();
  for (const key of keys) expect(await AsyncStorage.getItem(key)).toBe(JSON.stringify(entries));
  await resetAllAppData(new QueryClient(), { withdrawnUserId: 1 });
  for (const key of keys) expect(await AsyncStorage.getItem(key)).toBe(JSON.stringify([entries[1]]));
});

it('preserves offline handoff on logout and erases only the departing runner on withdrawal', async () => {
  const first = '@watch_phone_gps:1:APPLE_WATCH:run:0';
  const second = '@watch_phone_gps:12:WEAR_OS:run:0';
  await AsyncStorage.multiSet([[first, 'route-a'], [second, 'route-b']]);
  await resetAllAppData(new QueryClient());
  expect(await AsyncStorage.getItem(first)).toBe('route-a');
  expect(removePhoneFinishes).not.toHaveBeenCalled();
  await resetAllAppData(new QueryClient(), { withdrawnUserId: 1 });
  expect(await AsyncStorage.getItem(first)).toBeNull();
  expect(await AsyncStorage.getItem(second)).toBe('route-b');
  expect(removePhoneFinishes).toHaveBeenCalledWith(1);
});

it('preserves per-user health progress through logout and removes only a withdrawn owner', async () => {
  const owned = ['@healthSyncCursor:v1:android:1', '@healthSyncDeferred:v1:android:1'];
  const others = ['@healthSyncCursor:v1:ios:11', '@healthSyncDeferred:v1:ios:11'];
  for (const key of [...owned, ...others]) await AsyncStorage.setItem(key, 'progress');
  await resetAllAppData(new QueryClient());
  for (const key of [...owned, ...others]) expect(await AsyncStorage.getItem(key)).toBe('progress');
  await resetAllAppData(new QueryClient(), { withdrawnUserId: 1 });
  for (const key of owned) expect(await AsyncStorage.getItem(key)).toBeNull();
  for (const key of others) expect(await AsyncStorage.getItem(key)).toBe('progress');
});

it('keeps the original runner’s final record and segments through another account logging in and out', async () => {
  const login = (id: number) => {
    useAuthStore.setState({ isLoggedIn: true });
    useUserStore.setState({ currentUser: { id, nickname: 'runner', userAccounts: [], level: 1, createdAt: new Date(0) } });
  };
  const send = jest.fn();
  const sendSegments = jest.fn();
  const replay = async () => {
    await offlineStorageService.retryAllPendingUploads(send);
    await offlineStorageService.retryAllPendingSegmentUploads(sendSegments);
  };
  login(7);
  await offlineStorageService.addPendingUpload(404, createRunningRecord(404));
  await offlineStorageService.addPendingSegmentUpload(404, []);
  await resetAllAppData(new QueryClient());
  login(8);
  expect(await offlineStorageService.getPendingCount()).toBe(0);
  expect(await offlineStorageService.getPendingSegmentCount()).toBe(0);
  await replay();
  expect(send).not.toHaveBeenCalled();
  expect(sendSegments).not.toHaveBeenCalled();
  await resetAllAppData(new QueryClient());
  login(7);
  await replay();
  await replay();
  expect(send).toHaveBeenCalledTimes(1);
  expect(send).toHaveBeenCalledWith(expect.objectContaining({ id: 404 }));
  expect(sendSegments).toHaveBeenCalledTimes(1);
  expect(sendSegments).toHaveBeenCalledWith(404, []);
  expect(await offlineStorageService.getPendingCount()).toBe(0);
  expect(await offlineStorageService.getPendingSegmentCount()).toBe(0);
});
