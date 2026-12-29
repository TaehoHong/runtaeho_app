import { MenuRow } from '~/shared/components/ui/MenuRow';
import { Card } from '~/shared/components/ui/Card';
import { ScreenHeader } from '~/shared/components/ui/ScreenHeader';
import { t as translateNow, useAppTranslation } from '~/i18n';
import { Ionicons } from '@expo/vector-icons';
import { isAxiosError } from 'axios';
import { useQueryClient } from '@tanstack/react-query';
import { removeWithdrawnUserData } from '~/services/AppResetService';
import { useRouter } from 'expo-router';
import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { TopScreenSafeAreaView } from '~/shared/components';
import { useScreenLifetime } from '~/shared/hooks/useScreenLifetime';
import {
  getSessionSnapshot,
  isSessionCurrent,
  type SessionSnapshot,
} from '~/features/auth/stores/authStore';
import { useAuth } from '~/features/auth/hooks/useAuth';
import { Text } from '~/shared/components/typography';
import { ActionButton } from '~/shared/components/ui/ActionButton';
import { AppSwitch } from '~/shared/components/ui/AppSwitch';
import { DialogPanel } from '~/shared/components/ui/DialogPanel';
import { DialogActions } from '~/shared/components/ui/DialogActions';
import { GREY, PRIMARY, UI, menuRowStyle, menuLabelStyle, dialogTitleStyle } from '~/shared/styles';
import { userService } from '../api/userApi';
import { useLanguageSettings } from '../hooks/useLanguageSettings';
import { useUserStore } from '~/stores/user/userStore';
import type { LanguagePreference } from '~/i18n/language';
import { useAds } from '~/features/ads/AdsProvider';
import { FollowConfirmation } from '~/features/follow/components/FollowControls';
import {
  saveDistanceSharing,
  useFollowProfile,
  useFollowSession,
} from '~/features/follow/queries/followQueries';

/**
 * 설정 화면
 * 고객센터, 권한 설정, 로그아웃, 회원 탈퇴
 */
export const SettingsScreen: React.FC = () => {
  const t = useAppTranslation();
  const router = useRouter();
  const captureLifetime = useScreenLifetime();
  const { logout } = useAuth();
  const { privacyRequired, showPrivacyOptions } = useAds();
  const openingPrivacy = useRef(false);
  const savingLanguage = useRef(false);
  const [isOpeningPrivacy, setIsOpeningPrivacy] = useState(false);
  const [showLogoutAlert, setShowLogoutAlert] = useState(false);
  const [showWithdrawAlert, setShowWithdrawAlert] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const withdrawing = useRef(false);
  const [isWithdrawing, setIsWithdrawing] = useState(false);
  const [showLanguagePicker, setShowLanguagePicker] = useState(false);
  const language = useUserStore((state) => state.userPreferences.language);
  const saveLanguage = useLanguageSettings();
  const followSession = useFollowSession();
  const languageOptions: { value: LanguagePreference; label: string }[] = [
    { value: 'system', label: t('기기 설정 따르기') },
    { value: 'ko', label: '한국어' },
    { value: 'ja', label: '日本語' },
  ];
  const handleLanguageChange = async (value: LanguagePreference) => {
    if (savingLanguage.current || saveLanguage.isPending) return;
    const isScreenCurrent = captureLifetime();
    const session = getSessionSnapshot();
    const isCurrent = () => isScreenCurrent() && isSessionCurrent(session);
    if (!isCurrent()) return;
    savingLanguage.current = true;
    try {
      await saveLanguage.mutateAsync({ language: value, snapshot: session });
      if (isCurrent()) setShowLanguagePicker(false);
    } catch {
      if (!isCurrent()) return;
      Alert.alert(
        translateNow('언어 저장 실패'),
        translateNow('언어 설정을 저장하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해주세요.'),
      );
    } finally {
      savingLanguage.current = false;
    }
  };

  /**
   * 고객센터 이동 핸들러
   */
  const handleCustomerService = () => {
    router.push('/user/customer-service');
  };

  const handlePermissionSettings = () => {
    router.push('/user/permission-settings');
  };

  /**
   * 로그아웃 핸들러
   */
  const handleLogout = async () => {
    if (isLoggingOut) return;

    try {
      setIsLoggingOut(true);
      console.log('[SettingsView] 로그아웃 시작...');

      await logout();

      console.log('[SettingsView] 로그아웃 완료');
      setShowLogoutAlert(false);
    } catch (error) {
      console.error('[SettingsView] 로그아웃 실패:', error);
      setShowLogoutAlert(false);

      Alert.alert(
        translateNow('로그아웃 실패'),
        translateNow('로그아웃 중 오류가 발생했습니다. 다시 시도해주세요.'),
        [{ text: translateNow('확인'), style: 'default' }],
      );
    } finally {
      setIsLoggingOut(false);
    }
  };

  /**
   * 회원 탈퇴 핸들러
   */
  const handleWithdraw = async () => {
    if (withdrawing.current) return;
    const isScreenCurrent = captureLifetime();
    const session = getSessionSnapshot();
    let followupSession = session;

    try {
      withdrawing.current = true;
      setIsWithdrawing(true);
      console.log('[SettingsView] 회원 탈퇴 시작...');

      await userService.withdraw(session);
      if (!isSessionCurrent(session)) {
        // 이미 로그아웃했다면 새 세션을 초기화하지 않고 탈퇴한 계정의 대기열만 정리한다.
        if (session.userId !== null) await removeWithdrawnUserData(session.userId);
        return;
      }
      const logoutOperation = logout(
        session.userId === null ? 'manual' : { withdrawnUserId: session.userId },
      );
      followupSession = getSessionSnapshot();
      await logoutOperation;

      console.log('[SettingsView] 회원 탈퇴 완료');
      setShowWithdrawAlert(false);

      // AuthProvider owns routing after logout invalidates the initiating session.
    } catch (error) {
      if (!isScreenCurrent() || !isSessionCurrent(followupSession)) return;
      const response = isAxiosError<{ code?: string }>(error) ? error.response : undefined;
      setShowWithdrawAlert(false);

      Alert.alert(
        translateNow('회원 탈퇴 실패'),
        response?.status === 503 && response.data?.code === 'APPLE_TOKEN_REVOCATION_FAILED'
          ? translateNow(
              'Apple 계정 연결을 해제하지 못해 탈퇴가 완료되지 않았습니다. 잠시 후 다시 탈퇴해주세요.',
            )
          : translateNow('회원 탈퇴 중 오류가 발생했습니다. 다시 시도해주세요.'),
        [{ text: translateNow('확인'), style: 'default' }],
      );
    } finally {
      withdrawing.current = false;
      setIsWithdrawing(false);
    }
  };

  const handleBack = () => {
    router.back();
  };

  const handleAdPrivacy = async () => {
    if (openingPrivacy.current) return;
    const isScreenCurrent = captureLifetime();
    const session = getSessionSnapshot();
    openingPrivacy.current = true;
    setIsOpeningPrivacy(true);
    try {
      await showPrivacyOptions();
    } catch {
      if (!isScreenCurrent() || !isSessionCurrent(session)) return;
      Alert.alert(
        translateNow('광고 개인정보 설정'),
        translateNow('설정을 불러오지 못했습니다. 잠시 후 다시 시도해주세요.'),
      );
    } finally {
      openingPrivacy.current = false;
      setIsOpeningPrivacy(false);
    }
  };

  return (
    <TopScreenSafeAreaView style={styles.container} testID="settings-screen">
      {/* 헤더 */}
      <ScreenHeader title={t('설정')} onBack={handleBack} backLabel={t('뒤로 가기')} />

      {/* 설정 메뉴 */}
      <ScrollView contentContainerStyle={styles.content}>
        <Card style={styles.section}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>
            {t('일반 설정')}
          </Text>
          <MenuRow
            label={t('알림 설정')}
            onPress={() => router.push('/user/notification-settings')}
            divider="bottom"
          />
          <MenuRow
            label={t('언어')}
            onPress={() => setShowLanguagePicker(true)}
            testID="settings-language-menu"
            value={languageOptions.find((option) => option.value === language)?.label}
          />
        </Card>

        <Card style={styles.section}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>
            {t('권한 및 공유')}
          </Text>
          <MenuRow
            label={t('권한 설정')}
            onPress={handlePermissionSettings}
            activeOpacity={0.7}
            divider="bottom"
          />

          <FriendSharingSetting
            key={`${followSession.userId}:${followSession.generation}`}
            session={followSession}
          />

          {privacyRequired && (
            <MenuRow
              label={t('광고 개인정보 설정')}
              onPress={handleAdPrivacy}
              disabled={isOpeningPrivacy}
              testID="settings-ad-privacy"
              divider="top"
            />
          )}
        </Card>

        <Card style={styles.section}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>
            {t('지원 및 정보')}
          </Text>
          <MenuRow
            label={t('고객센터')}
            onPress={handleCustomerService}
            activeOpacity={0.7}
            divider="bottom"
          />
          <MenuRow label={t('앱 정보')} onPress={() => router.push('/user/app-info')} />
        </Card>

        <Card style={styles.section}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>
            {t('계정')}
          </Text>
          <MenuRow
            label={t('로그아웃')}
            onPress={() => setShowLogoutAlert(true)}
            activeOpacity={0.7}
            testID="settings-logout-menu"
            divider="bottom"
          />

          <MenuRow
            label={t('회원 탈퇴')}
            onPress={() => setShowWithdrawAlert(true)}
            activeOpacity={0.7}
            danger
          />
        </Card>
      </ScrollView>

      <Modal
        visible={showLanguagePicker}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!saveLanguage.isPending) setShowLanguagePicker(false);
        }}
      >
        <DialogPanel radius={16}>
          <Text style={styles.alertTitle}>{t('언어')}</Text>
          {languageOptions.map((option) => (
            <TouchableOpacity
              key={option.value}
              style={[
                styles.menuItem,
                styles.languageOption,
                option.value === language && styles.selectedLanguageOption,
              ]}
              onPress={() => void handleLanguageChange(option.value)}
              disabled={saveLanguage.isPending}
              accessibilityRole="radio"
              accessibilityState={{
                selected: option.value === language,
                checked: option.value === language,
                disabled: saveLanguage.isPending,
              }}
              testID={`settings-language-${option.value}`}
            >
              <Text
                style={[styles.menuItemText, option.value === language && styles.selectedLanguage]}
              >
                {option.label}
              </Text>
              {option.value === language && (
                <Ionicons name="checkmark" size={20} color={PRIMARY[950]} />
              )}
            </TouchableOpacity>
          ))}
          {saveLanguage.isPending && (
            <Text accessibilityRole="alert" style={styles.languageStatus}>
              {t('저장 중...')}
            </Text>
          )}
          <ActionButton
            label={t('취소')}
            variant="neutral"
            onPress={() => setShowLanguagePicker(false)}
            disabled={saveLanguage.isPending}
          />
        </DialogPanel>
      </Modal>

      {/* 로그아웃 알림 */}
      <Modal
        visible={showLogoutAlert}
        transparent
        animationType="fade"
        onRequestClose={() => setShowLogoutAlert(false)}
      >
        <DialogPanel radius={16}>
          <Text style={styles.alertTitle}>{t('로그아웃')}</Text>
          <Text style={styles.alertMessage}>{t('정말로 로그아웃하시겠습니까?')}</Text>
          <DialogActions
            cancel={{
              label: t('취소'),
              onPress: () => setShowLogoutAlert(false),
            }}
            confirm={{
              label: isLoggingOut ? t('로그아웃 중...') : t('로그아웃'),
              onPress: handleLogout,
              busy: isLoggingOut,
              testID: 'settings-logout-confirm',
            }}
          />
        </DialogPanel>
      </Modal>

      {/* 회원 탈퇴 알림 */}
      <Modal
        visible={showWithdrawAlert}
        transparent
        animationType="fade"
        onRequestClose={() => setShowWithdrawAlert(false)}
      >
        <DialogPanel radius={16}>
          <Text style={styles.alertTitle}>{t('회원 탈퇴')}</Text>
          <Text style={styles.alertMessage}>
            {t('정말로 탈퇴하시겠습니까?')}
            {'\n'}
            <Text style={styles.withdrawWarning}>{t('탈퇴 후에는 계정 복구가 불가능합니다.')}</Text>
          </Text>
          <DialogActions
            variant="danger"
            cancel={{
              label: t('취소'),
              onPress: () => setShowWithdrawAlert(false),
            }}
            confirm={{
              label: isWithdrawing ? t('처리 중...') : t('탈퇴하기'),
              onPress: handleWithdraw,
              busy: isWithdrawing,
            }}
          />
        </DialogPanel>
      </Modal>
    </TopScreenSafeAreaView>
  );
};

function FriendSharingSetting({ session }: { session: SessionSnapshot }) {
  const t = useAppTranslation();
  const captureLifetime = useScreenLifetime();
  const client = useQueryClient();
  const profile = useFollowProfile(session);
  const [confirm, setConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const saveInFlight = useRef(false);
  const label = t('팔로워에게 주간 거리 공유');
  const current = profile.data?.sharing;
  const loadFailed = profile.isError || profile.isPaused;
  const disabled = saving || profile.isFetching;
  const saveError = t('공유 설정을 저장하지 못했어요. 다시 시도해 주세요.');

  const save = async (sharing: boolean) => {
    if (saveInFlight.current || !profile.data || loadFailed) return;
    const isFocused = captureLifetime();
    const isCurrent = () => isFocused() && isSessionCurrent(session);
    if (!isCurrent()) return;
    saveInFlight.current = true;
    setSaving(true);
    setError(false);
    try {
      const actual = await saveDistanceSharing(client, session, sharing);
      if (!isCurrent()) return;
      if (actual === undefined || actual === sharing) setConfirm(false);
      else setError(true);
    } finally {
      saveInFlight.current = false;
      if (isSessionCurrent(session)) setSaving(false);
    }
  };

  return (
    <View>
      <View style={[styles.menuItem, styles.sharingRow]}>
        <Text style={[styles.menuItemText, styles.sharingLabel]}>{label}</Text>
        {loadFailed ? (
          <ActionButton
            variant="text"
            label={t('다시 시도')}
            onPress={() => void profile.refetch()}
          />
        ) : current === undefined || profile.isFetching ? (
          <ActivityIndicator color={UI.accent} />
        ) : (
          <AppSwitch
            accessibilityLabel={label}
            busy={saving}
            value={current}
            onValueChange={(value) => {
              if (saveInFlight.current || !profile.data || loadFailed || value === current) return;
              if (value) {
                setError(false);
                setConfirm(true);
              } else {
                void save(false);
              }
            }}
            disabled={disabled}
          />
        )}
      </View>
      {error && !confirm && (
        <Text style={styles.sharingError} accessibilityRole="alert">
          {saveError}
        </Text>
      )}
      {confirm && (
        <FollowConfirmation
          title={t('내 주간 거리를 공유할까요?')}
          message={t('팔로워에게 이번 주 전체 거리만 공개돼요.')}
          action={t('공유 켜기')}
          busy={saving}
          error={error ? saveError : undefined}
          onCancel={() => {
            if (saveInFlight.current) return;
            setError(false);
            setConfirm(false);
          }}
          onConfirm={() => void save(true)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: GREY[50],
  },
  content: {
    flexGrow: 1,
    paddingTop: 16,
    paddingBottom: 16,
    paddingHorizontal: UI.margin,
    gap: UI.gap,
  },
  section: {
    paddingVertical: UI.space,
  },
  sectionTitle: {
    marginBottom: 4,
    lineHeight: 16,
    fontSize: UI.label,
    fontWeight: '600',
    color: GREY[600],
  },
  menuItem: menuRowStyle,
  menuItemText: { ...menuLabelStyle, color: GREY[900] },
  sharingRow: {
    gap: 12,
  },
  sharingLabel: {
    flex: 1,
  },
  sharingError: {
    color: GREY[700],
    paddingBottom: 12,
  },
  languageOption: {
    paddingHorizontal: UI.space,
    minHeight: UI.height,
    paddingVertical: 12,
    borderRadius: UI.radius,
  },
  languageStatus: {
    ...menuLabelStyle,
    paddingHorizontal: UI.space,
    marginBottom: UI.space,
  },
  selectedLanguageOption: {
    backgroundColor: PRIMARY[50],
  },
  selectedLanguage: {
    fontWeight: '600',
    color: PRIMARY[950],
  },
  alertTitle: {
    ...dialogTitleStyle,
    lineHeight: 22,
    marginBottom: 10,
  },
  alertMessage: {
    fontSize: 16,
    fontFamily: 'Pretendard',
    marginBottom: 20,
    textAlign: 'center',
    color: GREY[600],
  },
  withdrawWarning: {
    color: GREY[900],
    fontWeight: '600',
  },
});
