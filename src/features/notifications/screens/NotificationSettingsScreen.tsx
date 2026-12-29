import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Linking,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { TopScreenSafeAreaView } from '~/shared/components';
import { Text } from '~/shared/components/typography';
import { ActionButton } from '~/shared/components/ui/ActionButton';
import { AppSwitch } from '~/shared/components/ui/AppSwitch';
import { GREY, UI } from '~/shared/styles';
import { t as translateNow, useAppTranslation } from '~/i18n';
import { useUserStore } from '~/stores/user/userStore';
import { getSessionSnapshot, isSessionCurrent } from '~/features/auth/stores/authStore';
import { useScreenLifetime } from '~/shared/hooks/useScreenLifetime';
import { queryKeys } from '~/services/queryClient';
import { notificationService, type NotificationConfiguration } from '../api/notificationApi';
import {
  currentTimezone,
  getPushPermission,
  requestPushPermission,
  syncPushRegistration,
} from '../services/pushRegistration';
import { Header, OfflineNotice, Retry } from '../components/NotificationScreenParts';
import { styles } from '../components/notificationStyles';

export function NotificationSettingsScreen() {
  const captureLifetime = useScreenLifetime();
  const t = useAppTranslation();
  const userId = useUserStore((state) => state.currentUser?.id);
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: queryKeys.notifications.configuration(userId),
    queryFn: notificationService.configuration,
    enabled: userId !== undefined,
    staleTime: 0,
  });
  const refetch = query.refetch;
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [permissionGranted, setPermissionGranted] = useState<boolean | null>(null);
  const refreshPermission = useCallback(() => {
    const snapshot = getSessionSnapshot();
    const isScreenCurrent = captureLifetime();
    void getPushPermission()
      .then((granted) => {
        if (isScreenCurrent() && isSessionCurrent(snapshot)) setPermissionGranted(granted);
      })
      .catch(() => {
        /* Leave an unknown permission state until the next focus or foreground read. */
      });
  }, [captureLifetime]);
  useFocusEffect(
    useCallback(() => {
      refreshPermission();
    }, [refreshPermission]),
  );
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void refetch();
        refreshPermission();
      }
    });
    return () => subscription.remove();
  }, [refetch, refreshPermission]);
  const openDeviceSettings = async (isCurrent: () => boolean) => {
    if (!isCurrent()) return;
    try {
      await Linking.openSettings();
    } catch {
      if (isCurrent())
        Alert.alert(translateNow('오류'), translateNow('기기 설정을 열 수 없습니다.'));
    }
  };
  const save = async (
    field: 'pushEnabled' | 'leaguePushEnabled' | 'reminderPushEnabled' | 'noticePushEnabled',
    enabled: boolean,
  ) => {
    if (!query.data || savingRef.current) return;
    const snapshot = getSessionSnapshot();
    const isScreenCurrent = captureLifetime();
    const isCurrent = () => isScreenCurrent() && isSessionCurrent(snapshot);
    savingRef.current = true;
    setSaving(true);
    try {
      if (field === 'pushEnabled' && enabled) {
        const granted = await requestPushPermission();
        if (isCurrent()) setPermissionGranted(granted);
        if (!granted) {
          if (isCurrent())
            Alert.alert(
              translateNow('알림 권한이 필요해요'),
              translateNow('기기 설정에서 알림을 허용해주세요.'),
              [
                { text: translateNow('취소'), style: 'cancel' },
                {
                  text: translateNow('설정 열기'),
                  onPress: () => {
                    void openDeviceSettings(isCurrent);
                  },
                },
              ],
            );
          return;
        }
      }
      if (!isSessionCurrent(snapshot)) return;
      const value: Partial<NotificationConfiguration> = {
        [field]: enabled,
        timezone: currentTimezone(),
      };
      const saved = await notificationService.configure(value);
      if (!isSessionCurrent(snapshot)) return;
      // Foreground reads can start during the save; retire them before committing its result.
      await queryClient.cancelQueries({
        queryKey: queryKeys.notifications.configuration(userId),
        exact: true,
      });
      if (!isSessionCurrent(snapshot)) return;
      queryClient.setQueryData(queryKeys.notifications.configuration(userId), saved);
      void syncPushRegistration().catch(() => {
        if (isCurrent())
          Alert.alert(
            translateNow('푸시 알림 등록 실패'),
            translateNow(
              '설정은 저장했지만 푸시 알림을 등록하지 못했어요. 잠시 후 앱을 다시 열어주세요.',
            ),
          );
      });
    } catch {
      if (isCurrent())
        Alert.alert(
          translateNow('설정 변경 실패'),
          translateNow('알림 설정을 저장하지 못했어요. 다시 시도해주세요.'),
        );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };
  const rows = [
    ['pushEnabled', t('푸시 알림')],
    ['leaguePushEnabled', t('리그 알림')],
    ['reminderPushEnabled', t('러닝 리마인더')],
    ['noticePushEnabled', t('운영 공지')],
  ] as const;
  const configuration = query.data;
  const showPermissionNotice = configuration?.pushEnabled && permissionGranted === false;
  const handleDeviceSettings = () => {
    const isScreenCurrent = captureLifetime();
    const snapshot = getSessionSnapshot();
    void openDeviceSettings(() => isScreenCurrent() && isSessionCurrent(snapshot));
  };
  const refresh = () => {
    if (query.fetchStatus === 'idle') void query.refetch({ cancelRefetch: false });
  };
  return (
    <TopScreenSafeAreaView style={settings.container}>
      <Header title={t('알림 설정')} />
      {!configuration && query.isPaused ? (
        <OfflineNotice />
      ) : !configuration && query.isError ? (
        <Retry onPress={refresh} />
      ) : !configuration ? (
        <ActivityIndicator style={styles.message} />
      ) : (
        <ScrollView contentContainerStyle={settings.content}>
          {query.isPaused ? (
            <OfflineNotice />
          ) : query.isRefetchError ? (
            <Retry onPress={refresh} />
          ) : null}
          {showPermissionNotice && (
            <View style={[styles.row, settings.notice, settings.divider]}>
              <Text accessibilityRole="alert" style={[styles.title, settings.noticeLabel]}>
                {t('이 기기의 알림이 차단돼 있어요.')}
              </Text>
              <View style={settings.noticeAction}>
                <ActionButton label={t('설정 열기')} onPress={handleDeviceSettings} />
              </View>
            </View>
          )}
          {rows.map(([field, label]) => (
            <View
              key={field}
              style={[styles.row, settings.toggle, field === 'pushEnabled' && settings.divider]}
            >
              <Text
                style={[
                  styles.title,
                  settings.toggleLabel,
                  field !== 'pushEnabled' && settings.optionLabel,
                ]}
              >
                {label}
              </Text>
              <AppSwitch
                accessibilityLabel={label}
                value={configuration[field]}
                onValueChange={(enabled) => {
                  void save(field, enabled);
                }}
                disabled={saving || (field !== 'pushEnabled' && !configuration.pushEnabled)}
                busy={saving}
              />
            </View>
          ))}
          {!showPermissionNotice && (
            <View style={settings.footerAction}>
              <ActionButton
                label={t('기기 알림 설정')}
                variant="muted"
                onPress={handleDeviceSettings}
              />
            </View>
          )}
        </ScrollView>
      )}
    </TopScreenSafeAreaView>
  );
}

const settings = StyleSheet.create({
  container: { flex: 1, backgroundColor: UI.background },
  content: { paddingHorizontal: UI.margin, paddingTop: UI.gap, paddingBottom: 20 },
  notice: { paddingBottom: UI.gap, marginBottom: UI.space },
  noticeLabel: { fontSize: UI.body },
  noticeAction: { minWidth: 104 },
  divider: { borderBottomWidth: 1, borderBottomColor: GREY[100] },
  toggle: { minHeight: UI.height, paddingVertical: 8 },
  toggleLabel: { fontSize: UI.body },
  optionLabel: { fontWeight: '500' },
  footerAction: { marginTop: 12 },
});
