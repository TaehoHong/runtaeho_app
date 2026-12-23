import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { isSessionCurrent, type SessionSnapshot } from '~/features/auth/stores/authStore';
import { notificationService } from '../api/notificationApi';
import {
  currentTimezone,
  notificationsGranted,
  requestPushPermission,
  syncPushRegistration,
} from './pushRegistration';

const OFFERED_KEY = 'push-opt-in-offered';

/** True once per installation, while push cannot reach this device but could still be allowed. */
export async function canOfferPushOptIn(): Promise<boolean> {
  if (Platform.OS === 'web' || (await AsyncStorage.getItem(OFFERED_KEY)) !== null) return false;
  const permission = await Notifications.getPermissionsAsync();
  const isGranted = notificationsGranted(permission);
  if (!isGranted && !permission.canAskAgain) return false;
  const { pushEnabled } = await notificationService.configuration();
  return !(isGranted && pushEnabled);
}

export function markPushOptInOffered(): Promise<void> {
  return AsyncStorage.setItem(OFFERED_KEY, new Date().toISOString());
}

/** The server setting is off by default, so OS permission alone delivers nothing. */
export async function enablePush(session: SessionSnapshot): Promise<boolean> {
  const isGranted = await requestPushPermission();
  if (!isGranted || !isSessionCurrent(session)) return false;
  await notificationService.configure({ pushEnabled: true, timezone: currentTimezone() });
  if (isSessionCurrent(session)) {
    void syncPushRegistration().catch(() =>
      console.warn('[Notifications] Registration sync failed'),
    );
  }
  return true;
}
