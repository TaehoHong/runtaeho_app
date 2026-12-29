import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import {
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuthStore } from '~/features/auth/stores/authStore';
import { useForceUpdateModalDismissal } from '~/features/forceUpdate/contexts/ForceUpdateProvider';
import { HealthPermissionModal } from '~/features/healthImport/components/HealthPermissionModal';
import type { HealthPermissionStatus } from '~/features/healthImport/models/HealthImport';
import { useAppTranslation, type t } from '~/i18n';
import { motionPermissionLabel, permissionManager } from '~/services/PermissionManager';
import { TopScreenSafeAreaView } from '~/shared/components';
import { Text } from '~/shared/components/typography';
import { AppSwitch } from '~/shared/components/ui/AppSwitch';
import { DialogActions } from '~/shared/components/ui/DialogActions';
import {
  GREY,
  PRIMARY,
  UI,
  cardStyle,
  dialogStyle,
  dialogTitleStyle,
  headerTitleStyle,
} from '~/shared/styles';
import { useUserStore } from '~/stores/user/userStore';
import { usePermissionSettings, type PermissionReadState } from './usePermissionSettings';

type StatusVariant = 'enabled' | 'disabled' | 'warning';

const getHealthPermissionStatusView = (
  status: PermissionReadState<HealthPermissionStatus>,
  translate: typeof t,
): {
  label: string;
  variant: StatusVariant;
} => {
  if (status === 'loading') {
    return { label: translate('연결 상태 불러오는 중'), variant: 'disabled' };
  }
  if (status === 'error') {
    return { label: translate('조회 실패'), variant: 'warning' };
  }
  if (status === 'unavailable') {
    return { label: translate('지원 안 함'), variant: 'disabled' };
  }

  if (Platform.OS === 'ios') {
    return { label: translate('건강 앱에서 확인'), variant: 'disabled' };
  }

  if (status === 'granted') {
    return { label: translate('허용됨'), variant: 'enabled' };
  }

  if (status === 'partial') return { label: translate('일부 허용'), variant: 'warning' };
  return { label: translate('권한 필요'), variant: 'warning' };
};

export function PermissionSettingsScreen() {
  const generation = useAuthStore((state) => state.sessionGeneration);
  const userId = useUserStore((state) => state.currentUser?.id ?? null);
  return <PermissionSettingsContent key={`${generation}:${userId}`} />;
}

function PermissionSettingsContent() {
  const t = useAppTranslation();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const {
    runningPermissions,
    step,
    requestHealthPermission,
    confirmHealthImport,
    cancelHealthImport,
    healthImportEnabled,
    healthPermission,
    isUpdating,
    handleHealthImportEnabledChange,
    openHealthPermissionSettings,
    retry,
  } = usePermissionSettings();
  const onConfirmationDismiss = useForceUpdateModalDismissal(
    step === 'confirm',
    cancelHealthImport,
  );

  function runningStatus(
    key: 'location' | 'motion',
  ): Pick<PermissionRowProps, 'statusLabel' | 'statusVariant'> {
    if (runningPermissions === 'loading')
      return { statusLabel: t('연결 상태 불러오는 중'), statusVariant: 'disabled' };
    if (runningPermissions === 'error')
      return { statusLabel: t('조회 실패'), statusVariant: 'warning' };
    if (key === 'location' && runningPermissions.needsPreciseLocation) {
      return { statusLabel: t('대략적 위치'), statusVariant: 'warning' };
    }
    return runningPermissions[key]
      ? { statusLabel: t('활성화'), statusVariant: 'enabled' }
      : { statusLabel: t('비활성화'), statusVariant: 'disabled' };
  }
  const hasReadError =
    runningPermissions === 'error' ||
    healthImportEnabled === 'error' ||
    healthPermission === 'error';

  return (
    <TopScreenSafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel={t('뒤로 가기')}
        >
          <Ionicons name="chevron-back" size={24} color={GREY[900]} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('권한 설정')}</Text>
        <View style={styles.headerRight} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Platform.OS === 'ios' ? Math.max(insets.bottom, 16) : 16 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.section}>
          <PermissionRow
            title={t('위치 권한')}
            {...runningStatus('location')}
            onPress={() => void permissionManager.openAppSettings()}
          />
          <View style={styles.separator} />
          {(Platform.OS !== 'android' || Number(Platform.Version) >= 29) && (
            <>
              <PermissionRow
                title={motionPermissionLabel()}
                {...runningStatus('motion')}
                onPress={() => void permissionManager.openAppSettings()}
              />
              <View style={styles.separator} />
            </>
          )}
          <HealthPermissionSection
            appEnabled={healthImportEnabled}
            permissionStatus={healthPermission}
            isUpdating={isUpdating || step !== 'idle'}
            onToggleAppEnabled={handleHealthImportEnabledChange}
            onPressPermission={openHealthPermissionSettings}
          />
          {hasReadError && (
            <TouchableOpacity
              style={styles.retryButton}
              accessibilityRole="button"
              onPress={retry}
              disabled={isUpdating}
            >
              <Text style={styles.healthSubTitle}>{t('다시 시도')}</Text>
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>
      {Platform.OS === 'ios' ? (
        <Modal
          visible={step === 'confirm'}
          transparent
          animationType="fade"
          onRequestClose={cancelHealthImport}
          onDismiss={onConfirmationDismiss}
        >
          <ScrollView
            style={styles.confirmationOverlay}
            contentContainerStyle={[
              styles.confirmationContent,
              { paddingTop: insets.top, paddingBottom: insets.bottom },
            ]}
            bounces={false}
          >
            <View
              style={styles.confirmation}
              accessibilityViewIsModal
              onAccessibilityEscape={cancelHealthImport}
            >
              <Text style={styles.confirmationTitle} accessibilityRole="header">
                {t('러닝 기록을 가져올까요?')}
              </Text>
              <DialogActions
                cancel={{ label: t('취소'), onPress: cancelHealthImport }}
                confirm={{
                  label: t('가져오기 켜기'),
                  onPress: confirmHealthImport,
                  disabled: healthImportEnabled !== false,
                  busy: isUpdating,
                }}
              />
            </View>
          </ScrollView>
        </Modal>
      ) : (
        <HealthPermissionModal
          visible={step === 'notice'}
          onRequestPermission={requestHealthPermission}
        />
      )}
    </TopScreenSafeAreaView>
  );
}

type PermissionRowProps = {
  title: string;
  statusLabel: string;
  statusVariant: StatusVariant;
  onPress: () => void;
};

const PermissionRow: React.FC<PermissionRowProps> = ({
  title,
  statusLabel,
  statusVariant,
  onPress,
}) => {
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale > 1.3;
  return (
    <TouchableOpacity
      style={[styles.permissionRow, stacked && styles.permissionRowStacked]}
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityValue={{ text: statusLabel }}
    >
      <View style={[styles.permissionText, stacked && styles.permissionTextStacked]}>
        <Text style={styles.permissionTitle}>{title}</Text>
      </View>
      <View style={styles.permissionAction}>
        <StatusText label={statusLabel} variant={statusVariant} />
        <Ionicons name="chevron-forward" size={18} color={GREY[300]} />
      </View>
    </TouchableOpacity>
  );
};

type HealthPermissionSectionProps = {
  appEnabled: PermissionReadState<boolean>;
  permissionStatus: PermissionReadState<HealthPermissionStatus>;
  isUpdating: boolean;
  onToggleAppEnabled: (enabled: boolean) => void;
  onPressPermission: () => void;
};

const HealthPermissionSection: React.FC<HealthPermissionSectionProps> = ({
  appEnabled,
  permissionStatus,
  isUpdating,
  onToggleAppEnabled,
  onPressPermission,
}) => {
  const t = useAppTranslation();
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale > 1.3;
  const statusView = getHealthPermissionStatusView(permissionStatus, t);

  return (
    <View style={styles.healthSection}>
      <Text style={styles.healthTitle}>
        {Platform.OS === 'ios' ? t('Apple 건강 연동') : t('Health Connect 연동')}
      </Text>

      <View style={styles.healthAppRow}>
        <View style={styles.permissionText}>
          <Text style={styles.healthSubTitle}>{t('러닝 기록 가져오기')}</Text>
        </View>
        {typeof appEnabled === 'boolean' ? (
          <AppSwitch
            testID="health-import-enabled-switch"
            accessibilityLabel={t('러닝 기록 가져오기')}
            busy={isUpdating}
            value={appEnabled}
            disabled={isUpdating}
            onValueChange={onToggleAppEnabled}
          />
        ) : (
          <StatusText
            label={appEnabled === 'loading' ? t('연결 상태 불러오는 중') : t('조회 실패')}
            variant={appEnabled === 'loading' ? 'disabled' : 'warning'}
          />
        )}
      </View>

      <View style={styles.separator} />

      <TouchableOpacity
        testID="health-os-permission-row"
        style={[styles.healthStatusRow, stacked && styles.permissionRowStacked]}
        onPress={onPressPermission}
        activeOpacity={0.7}
        disabled={isUpdating}
        accessibilityRole="button"
        accessibilityLabel={t('접근 권한')}
        accessibilityValue={{ text: statusView.label }}
      >
        <View style={[styles.permissionText, stacked && styles.permissionTextStacked]}>
          <Text style={styles.healthSubTitle}>{t('접근 권한')}</Text>
        </View>
        <View style={styles.permissionAction}>
          <StatusText label={statusView.label} variant={statusView.variant} />
          <Ionicons name="chevron-forward" size={18} color={GREY[300]} />
        </View>
      </TouchableOpacity>
    </View>
  );
};

type StatusTextProps = {
  label: string;
  variant: StatusVariant;
};

const StatusText: React.FC<StatusTextProps> = ({ label, variant }) => (
  <Text
    style={[styles.statusText, getStatusTextStyle(variant)]}
    numberOfLines={1}
    adjustsFontSizeToFit
    minimumFontScale={0.7}
  >
    {label}
  </Text>
);

function getStatusTextStyle(variant: StatusVariant) {
  if (variant === 'enabled') return styles.enabledText;
  if (variant === 'warning') return styles.warningText;
  return styles.disabledText;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: GREY[50],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: UI.padding,
    minHeight: UI.headerHeight,
    backgroundColor: UI.background,
  },
  backButton: {
    width: 44,
    minHeight: 44,
    justifyContent: 'center',
  },
  headerTitle: {
    ...headerTitleStyle,
  },
  headerRight: {
    width: 44,
  },
  scroll: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    paddingTop: 16,
    paddingHorizontal: UI.margin,
    gap: UI.gap,
  },
  section: {
    ...cardStyle,
    paddingVertical: 0,
  },
  permissionRow: {
    minHeight: UI.height,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  permissionText: {
    flex: 1,
    gap: 6,
  },
  permissionRowStacked: {
    flexDirection: 'column',
    alignItems: 'stretch',
    paddingVertical: 16,
  },
  permissionTextStacked: {
    flex: 0,
  },
  permissionTitle: {
    fontSize: UI.body,
    fontWeight: '500',
    fontFamily: 'Pretendard',
    color: GREY[900],
  },
  healthTitle: { ...headerTitleStyle, textAlign: 'left', marginBottom: 4 },
  healthSubTitle: {
    fontSize: UI.body,
    fontWeight: '600',
    fontFamily: 'Pretendard',
    color: GREY[900],
  },
  permissionAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: UI.space,
  },
  healthSection: {
    paddingTop: UI.padding,
    gap: 0,
  },
  confirmationOverlay: {
    flex: 1,
    backgroundColor: UI.backdrop,
  },
  confirmationContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: UI.margin,
  },
  confirmation: {
    ...dialogStyle,
    gap: 20,
    borderRadius: 20,
  },
  confirmationTitle: {
    ...dialogTitleStyle,
    lineHeight: 22,
  },
  retryButton: {
    alignSelf: 'flex-end',
    paddingVertical: 12,
  },
  healthAppRow: {
    minHeight: UI.height,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  healthStatusRow: {
    minHeight: UI.height,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  statusText: {
    flexShrink: 1,
    fontSize: UI.label,
    fontWeight: '600',
    fontFamily: 'Pretendard',
  },
  enabledText: {
    color: PRIMARY[950],
  },
  disabledText: {
    color: GREY[700],
  },
  warningText: {
    color: GREY[900],
  },
  separator: {
    height: 1,
    backgroundColor: GREY[100],
  },
});
