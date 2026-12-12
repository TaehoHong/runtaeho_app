import * as Location from 'expo-location';
import { Pedometer } from 'expo-sensors';
import { Alert, Linking, Platform } from 'react-native';
import { t } from '~/i18n';

export type PermissionCheckResult = {
  canStartRunning: boolean;
  location: boolean;
  motion: boolean;
  needsPreciseLocation: boolean;
  canRequest: boolean;
};

export const motionPermissionLabel = () =>
  Platform.OS === 'android' ? t('신체 활동') : t('동작 및 피트니스');

function needsPrecision(permission: Location.LocationPermissionResponse) {
  return (
    permission.granted &&
    (permission.ios?.accuracy === 'reduced' || permission.android?.accuracy === 'coarse')
  );
}

function runningPermissions(
  foreground: Location.LocationPermissionResponse,
  activity: Awaited<ReturnType<typeof Pedometer.getPermissionsAsync>>,
): PermissionCheckResult {
  const needsPreciseLocation = needsPrecision(foreground);
  const location = foreground.granted && !needsPreciseLocation;
  const motion = activity.granted;
  return {
    canStartRunning: location && motion,
    location,
    motion,
    needsPreciseLocation,
    canRequest: location
      ? !motion && activity.canAskAgain
      : !needsPreciseLocation && foreground.canAskAgain,
  };
}

export class PermissionManager {
  private static instance: PermissionManager;

  private constructor() {}

  static getInstance(): PermissionManager {
    if (!PermissionManager.instance) PermissionManager.instance = new PermissionManager();
    return PermissionManager.instance;
  }

  async checkRequiredPermissions(): Promise<PermissionCheckResult> {
    const [location, motion] = await Promise.all([
      Location.getForegroundPermissionsAsync(),
      Pedometer.getPermissionsAsync(),
    ]);
    return runningPermissions(location, motion);
  }

  /** Called only from a user action. Stop if the requesting screen or account changes. */
  async requestForRunning(isCurrent: () => boolean): Promise<PermissionCheckResult> {
    let location = await Location.getForegroundPermissionsAsync();
    if (!location.granted && location.canAskAgain && isCurrent()) {
      location = await Location.requestForegroundPermissionsAsync();
    }
    let motion = await Pedometer.getPermissionsAsync();
    const status = runningPermissions(location, motion);
    if (!status.location || !status.canRequest || !isCurrent()) return status;
    motion = await Pedometer.requestPermissionsAsync();
    return runningPermissions(location, motion);
  }

  async openAppSettings(): Promise<void> {
    try {
      await Linking.openSettings();
    } catch (error) {
      console.error('[PermissionManager] Failed to open settings:', error);
      Alert.alert(t('설정 열기 실패'), t('설정 앱을 직접 열어 RunTaeho 권한을 변경해주세요.'));
    }
  }

  getMissingPermissionsMessage(result: PermissionCheckResult): string {
    const missing: string[] = [];
    if (!result.location)
      missing.push(result.needsPreciseLocation ? t('정확한 위치') : t('위치 (사용 중)'));
    if (!result.motion) missing.push(motionPermissionLabel());
    return missing.length > 0
      ? t('다음 권한이 필요합니다:\n• {{value0}}', { value0: missing.join('\n• ') })
      : '';
  }
}

export const permissionManager = PermissionManager.getInstance();
