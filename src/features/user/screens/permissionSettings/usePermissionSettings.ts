import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Alert, AppState, Platform } from 'react-native';
import {
  getSessionSnapshot,
  isSessionCurrent,
  type SessionSnapshot,
} from '~/features/auth/stores/authStore';
import { healthImportBridge } from '~/features/healthImport/native/HealthImportBridge';
import {
  healthImportService,
  HealthImportPartialSyncError,
} from '~/features/healthImport/services/healthImportService';
import { showHealthImportRejections } from '~/features/healthImport/services/showHealthImportRejections';
import type { HealthPermissionStatus } from '~/features/healthImport/models/HealthImport';
import { getRunningRejectionMessage } from '~/features/running/services/runningRejection';
import { t } from '~/i18n';
import { permissionManager, type PermissionCheckResult } from '~/services/PermissionManager';
import { useScreenLifetime } from '~/shared/hooks/useScreenLifetime';
import { SessionSupersededError } from '~/utils/storage/errors';

export type PermissionReadState<T> = T | 'loading' | 'error';

interface HealthAction {
  session: SessionSnapshot;
  isCurrent: () => boolean;
}

async function readHealthPermission(): Promise<HealthPermissionStatus> {
  return (await healthImportBridge.isAvailable())
    ? healthImportBridge.getPermissionStatus()
    : 'unavailable';
}

function showHealthSettingsGuide() {
  Alert.alert(
    t('Health 권한 확인'),
    t(
      '건강 앱 또는 설정 > Health > 데이터 접근 및 기기에서 달려라 태호군의 접근 권한을 확인해주세요.',
    ),
  );
}

async function checkHealthAvailability(isCurrent: () => boolean) {
  const available = await healthImportBridge.isAvailable();
  if (!isCurrent()) return false;
  if (!available) {
    Alert.alert(t('Health 사용 불가'), t('이 기기에서는 Health 권한 설정을 사용할 수 없습니다.'));
  }
  return available;
}

export function usePermissionSettings() {
  const captureLifetime = useScreenLifetime();
  const [runningPermissions, setRunningPermissions] =
    useState<PermissionReadState<PermissionCheckResult>>('loading');
  const [step, setStep] = useState<'idle' | 'notice' | 'confirm'>('idle');
  const [healthImportEnabled, setHealthImportEnabled] =
    useState<PermissionReadState<boolean>>('loading');
  const [healthPermission, setHealthPermission] =
    useState<PermissionReadState<HealthPermissionStatus>>('loading');
  const [isUpdating, setIsUpdating] = useState(false);
  const readRevision = useRef(0);
  const actionInProgress = useRef<HealthAction | null>(null);

  const refreshPermissions = useCallback(
    async (session = getSessionSnapshot()) => {
      const isFocused = captureLifetime();
      if (!isFocused() || !isSessionCurrent(session) || actionInProgress.current) return;

      const revision = ++readRevision.current;
      const [configuration, location, health] = await Promise.allSettled([
        healthImportService.getConfiguration(session),
        permissionManager.checkRequiredPermissions(),
        readHealthPermission(),
      ]);

      if (!isFocused() || !isSessionCurrent(session) || revision !== readRevision.current) return;
      if (
        configuration.status === 'rejected' &&
        configuration.reason instanceof SessionSupersededError
      )
        return;

      setHealthImportEnabled(
        configuration.status === 'fulfilled' ? configuration.value.healthImportEnabled : 'error',
      );
      setRunningPermissions(location.status === 'fulfilled' ? location.value : 'error');
      setHealthPermission(health.status === 'fulfilled' ? health.value : 'error');
    },
    [captureLifetime],
  );

  useFocusEffect(
    useCallback(() => {
      void refreshPermissions();
      const subscription = AppState.addEventListener('change', (nextState) => {
        if (nextState === 'active') void refreshPermissions();
      });
      return () => {
        subscription.remove();
        setStep('idle');
        actionInProgress.current = null;
        setIsUpdating(false);
      };
    }, [refreshPermissions]),
  );

  const runHealthAction = async (work: (action: HealthAction) => Promise<void>) => {
    const isFocused = captureLifetime();
    const session = getSessionSnapshot();
    const isCurrent = () => isFocused() && isSessionCurrent(session);
    if (!isCurrent() || actionInProgress.current) return;

    const action = { session, isCurrent };
    actionInProgress.current = action;
    ++readRevision.current;
    setIsUpdating(true);

    let canRefresh = true;
    try {
      await work(action);
    } catch (error) {
      const partial = error instanceof HealthImportPartialSyncError ? error : null;
      const cause = partial ? partial.originalError : error;
      canRefresh = !(cause instanceof SessionSupersededError);
      if (!canRefresh || !isCurrent()) return;

      if (partial) showHealthImportRejections(partial);
      const rejection = getRunningRejectionMessage(cause);
      Alert.alert(
        rejection ? t('저장 실패') : t('Health 권한 설정 실패'),
        rejection ?? t('기기 Health 설정에서 권한을 직접 변경해주세요.'),
      );
    } finally {
      if (actionInProgress.current === action) {
        actionInProgress.current = null;
        if (isCurrent()) {
          setIsUpdating(false);
          if (canRefresh) void refreshPermissions(session);
        }
      }
    }
  };

  const saveImportSetting = async (enabled: boolean, { session, isCurrent }: HealthAction) => {
    try {
      const configuration = await healthImportService.setHealthImportEnabled(enabled, session);
      if (!isCurrent()) return;
      setHealthImportEnabled(configuration.healthImportEnabled);
      if (!enabled || !configuration.healthImportEnabled) return;
    } catch (error) {
      if (error instanceof SessionSupersededError) throw error;
      if (isCurrent()) {
        Alert.alert(t('설정 변경 실패'), t('Health 앱 사용 설정을 변경할 수 없습니다.'));
      }
      return;
    }

    const result = await healthImportService.sync(session);
    if (isCurrent()) showHealthImportRejections(result);
  };

  const requestHealthPermission = () =>
    runHealthAction(async (action) => {
      setStep('idle');
      if (!(await checkHealthAvailability(action.isCurrent)) || !action.isCurrent()) return;
      const status = await healthImportBridge.requestPermissions({
        includeHistory: true,
        includeRoute: true,
      });
      if (!action.isCurrent()) return;
      if (status === 'unavailable') {
        Alert.alert(
          t('Health 사용 불가'),
          t('이 기기에서는 Health 권한 설정을 사용할 수 없습니다.'),
        );
        return;
      }

      if (Platform.OS === 'ios') {
        // HealthKit does not disclose read authorization. The user opts in separately.
        setStep('confirm');
      } else if (status === 'granted') {
        await saveImportSetting(true, action);
      } else {
        Alert.alert(
          t('가져오기가 꺼져 있어요'),
          t(
            'Health Connect에서 운동, 거리, 심박수, 걸음 수, 활동 칼로리를 모두 허용한 후 다시 켜주세요.',
          ),
        );
      }
    });

  const handleHealthImportEnabledChange = (enabled: boolean) => {
    if (
      typeof healthImportEnabled !== 'boolean' ||
      enabled === healthImportEnabled ||
      step !== 'idle'
    )
      return;
    if (!enabled) return runHealthAction((action) => saveImportSetting(false, action));
    if (Platform.OS === 'ios') return requestHealthPermission();
    setStep('notice');
  };

  const confirmHealthImport = () => {
    if (step !== 'confirm' || healthImportEnabled !== false) return;
    setStep('idle');
    return runHealthAction((action) => saveImportSetting(true, action));
  };

  const openHealthPermissionSettings = () =>
    runHealthAction(async ({ isCurrent }) => {
      if (!(await checkHealthAvailability(isCurrent)) || !isCurrent()) return;
      if (Platform.OS === 'ios') {
        showHealthSettingsGuide();
        return;
      }
      await healthImportBridge.openHealthSettings();
    });

  return {
    runningPermissions,
    step,
    requestHealthPermission,
    confirmHealthImport,
    cancelHealthImport: () => setStep('idle'),
    healthImportEnabled,
    healthPermission,
    isUpdating,
    handleHealthImportEnabledChange,
    openHealthPermissionSettings,
    retry: () => {
      void refreshPermissions();
    },
  };
}
