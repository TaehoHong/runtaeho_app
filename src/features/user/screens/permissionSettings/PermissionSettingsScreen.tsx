import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuthStore } from '~/features/auth/stores/authStore';
import { HealthPermissionModal } from '~/features/healthImport/components/HealthPermissionModal';
import type { HealthPermissionStatus } from '~/features/healthImport/models/HealthImport';
import { useAppTranslation, type t } from '~/i18n';
import { motionPermissionLabel, permissionManager } from '~/services/PermissionManager';
import { TopScreenSafeAreaView } from '~/shared/components';
import { Text } from '~/shared/components/typography';
import { GREY, PRIMARY } from '~/shared/styles';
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
            description={t('거리와 경로 측정에 정확한 위치가 필요해요.')}
            {...runningStatus('location')}
            onPress={() => void permissionManager.openAppSettings()}
          />
          <View style={styles.separator} />
          {(Platform.OS !== 'android' || Number(Platform.Version) >= 29) && (
            <>
              <PermissionRow
                title={motionPermissionLabel()}
                description={t('걸음 수 측정 및 활동량 분석에 사용됩니다.')}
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
          {step === 'confirm' && (
            <View style={styles.confirmation}>
              <Text style={styles.permissionTitle}>{t('러닝 기록을 가져올까요?')}</Text>
              <Text style={styles.permissionDescription}>
                {t(
                  'Apple 건강에서 허용한 기록만 가져와요. 처음 켠 시점 이후에 끝난 러닝부터 보상 대상이 될 수 있어요.',
                )}
              </Text>
              <View style={styles.healthAppRow}>
                <TouchableOpacity
                  accessibilityRole="button"
                  style={styles.cancelButton}
                  onPress={cancelHealthImport}
                >
                  <Text style={styles.healthSubTitle}>{t('취소')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityRole="button"
                  style={styles.confirmButton}
                  onPress={confirmHealthImport}
                >
                  <Text style={styles.healthSubTitle}>{t('가져오기 켜기')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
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
      <HealthPermissionModal
        visible={step === 'notice'}
        onRequestPermission={requestHealthPermission}
      />
    </TopScreenSafeAreaView>
  );
}

type PermissionRowProps = {
  title: string;
  description: string;
  statusLabel: string;
  statusVariant: StatusVariant;
  onPress: () => void;
};

const PermissionRow: React.FC<PermissionRowProps> = ({
  title,
  description,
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
      accessibilityHint={description}
    >
      <View style={[styles.permissionText, stacked && styles.permissionTextStacked]}>
        <Text style={styles.permissionTitle}>{title}</Text>
        <Text style={styles.permissionDescription}>{description}</Text>
      </View>
      <View style={styles.permissionAction}>
        <StatusBadge label={statusLabel} variant={statusVariant} />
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
      <Text style={styles.permissionTitle}>
        {Platform.OS === 'ios' ? t('Apple 건강 연동') : t('Health Connect 연동')}
      </Text>
      {Platform.OS === 'ios' ? (
        <View>
          <Text style={styles.permissionDescription}>
            {t('Apple 건강에 저장된 러닝 기록을 가져와 기록과 통계에 표시합니다.')}
          </Text>
          <Text style={styles.permissionDescription}>
            {t('거리, 운동 시간, 심박수, 걸음 수, 칼로리, 경로를 읽습니다.')}
          </Text>
        </View>
      ) : (
        <Text style={styles.permissionDescription}>
          {t(
            'Health Connect에서 러닝 기록을 가져와 기록과 통계에 표시합니다. 운동, 거리, 심박수, 걸음 수, 활동 칼로리를 읽으며 과거 기록과 경로는 선택 사항입니다.',
          )}
        </Text>
      )}
      <Text style={styles.permissionDescription}>
        {t('연동하지 않아도 직접 러닝을 기록할 수 있어요.')}
      </Text>

      <View style={styles.healthAppRow}>
        <View style={styles.permissionText}>
          <Text style={styles.healthSubTitle}>{t('러닝 기록 가져오기')}</Text>
        </View>
        {typeof appEnabled === 'boolean' ? (
          <Switch
            testID="health-import-enabled-switch"
            accessibilityLabel={t('러닝 기록 가져오기')}
            accessibilityState={{ checked: appEnabled, disabled: isUpdating, busy: isUpdating }}
            value={appEnabled}
            disabled={isUpdating}
            onValueChange={onToggleAppEnabled}
            trackColor={{ false: GREY[200], true: PRIMARY[600] }}
            thumbColor={GREY.WHITE}
            ios_backgroundColor={GREY[200]}
          />
        ) : (
          <StatusBadge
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
          <StatusBadge label={statusView.label} variant={statusView.variant} />
          <Ionicons name="chevron-forward" size={18} color={GREY[300]} />
        </View>
      </TouchableOpacity>
    </View>
  );
};

type StatusBadgeProps = {
  label: string;
  variant: StatusVariant;
};

const StatusBadge: React.FC<StatusBadgeProps> = ({ label, variant }) => (
  <View style={[styles.statusBadge, getStatusBadgeStyle(variant)]}>
    <Text
      style={[styles.statusText, getStatusTextStyle(variant)]}
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.7}
    >
      {label}
    </Text>
  </View>
);

function getStatusBadgeStyle(variant: StatusVariant) {
  if (variant === 'enabled') return styles.enabledBadge;
  if (variant === 'warning') return styles.warningBadge;
  return styles.disabledBadge;
}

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
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: GREY.WHITE,
  },
  backButton: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '500',
    fontFamily: 'Pretendard',
    color: GREY[900],
  },
  headerRight: {
    width: 32,
  },
  scroll: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    paddingTop: 16,
    paddingHorizontal: 20,
    gap: 16,
  },
  section: {
    backgroundColor: GREY.WHITE,
    borderRadius: 16,
    paddingHorizontal: 16,
  },
  permissionRow: {
    minHeight: 76,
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
    fontSize: 15,
    fontWeight: '500',
    fontFamily: 'Pretendard',
    color: GREY[900],
  },
  healthSubTitle: {
    fontSize: 13,
    fontWeight: '600',
    fontFamily: 'Pretendard',
    color: GREY[900],
  },
  permissionDescription: {
    fontSize: 12,
    fontWeight: '500',
    fontFamily: 'Pretendard',
    color: GREY[700],
  },
  permissionAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
  },
  healthSection: {
    paddingVertical: 16,
    gap: 14,
  },
  confirmation: {
    gap: 12,
    paddingVertical: 16,
    borderTopWidth: 1,
    borderTopColor: GREY[100],
  },
  cancelButton: {
    minHeight: 44,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  confirmButton: {
    minHeight: 44,
    flexShrink: 1,
    paddingHorizontal: 16,
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: PRIMARY[600],
  },
  retryButton: {
    alignSelf: 'flex-end',
    paddingVertical: 12,
  },
  healthAppRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  healthStatusRow: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  statusBadge: {
    flexShrink: 1,
    minWidth: 64,
    minHeight: 28,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    paddingHorizontal: 12,
  },
  enabledBadge: {
    backgroundColor: PRIMARY[50],
  },
  disabledBadge: {
    backgroundColor: GREY[100],
  },
  warningBadge: {
    backgroundColor: '#FFF3F2',
  },
  statusText: {
    maxWidth: '100%',
    fontSize: 12,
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
