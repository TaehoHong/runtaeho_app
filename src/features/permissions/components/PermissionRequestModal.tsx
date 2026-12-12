import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { AppState, View, ScrollView, StyleSheet, TouchableOpacity, Modal } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getSessionSnapshot, isSessionCurrent } from '~/features/auth/stores/authStore';
import { useAppTranslation } from '~/i18n';
import {
  permissionManager,
  motionPermissionLabel,
  type PermissionCheckResult,
} from '~/services/PermissionManager';
import { useScreenLifetime } from '~/shared/hooks/useScreenLifetime';
import { PRIMARY, GREY } from '~/shared/styles';
import { Text } from '~/shared/components/typography';
import { Icon } from '~/shared/components/ui';

interface PermissionRequestModalProps {
  visible: boolean;
  onClose: () => void;
}

export function PermissionRequestModal({ visible, onClose }: PermissionRequestModalProps) {
  const t = useAppTranslation();
  const insets = useSafeAreaInsets();
  const captureLifetime = useScreenLifetime();
  const [status, setStatus] = useState<PermissionCheckResult | 'error' | null>(null);
  const revision = useRef(0);
  const requesting = useRef(false);

  const refresh = useCallback(
    async (request = false) => {
      if (requesting.current) return;
      const isFocused = captureLifetime();
      const session = getSessionSnapshot();
      const current = ++revision.current;
      const isCurrent = () =>
        current === revision.current && isFocused() && isSessionCurrent(session);
      requesting.current = request;
      try {
        const result = request
          ? await permissionManager.requestForRunning(isCurrent)
          : await permissionManager.checkRequiredPermissions();
        if (!isCurrent()) return;
        if (result.canStartRunning) onClose();
        else setStatus(result);
      } catch {
        if (isCurrent()) setStatus('error');
      } finally {
        if (current === revision.current) requesting.current = false;
      }
    },
    [captureLifetime, onClose],
  );

  useFocusEffect(
    useCallback(() => {
      if (!visible) return;
      void refresh();
      const listener = AppState.addEventListener('change', (state) => {
        if (state === 'active') void refresh();
      });
      return () => {
        listener.remove();
        revision.current++;
        requesting.current = false;
      };
    }, [visible, refresh]),
  );

  if (!visible || !status) return null;
  const permissions = status === 'error' ? null : status;
  const action = !permissions
    ? t('다시 시도')
    : permissions.canRequest
      ? t('권한 요청')
      : t('설정으로 이동');
  function handlePress() {
    if (permissions && !permissions.canRequest) void permissionManager.openAppSettings();
    else void refresh(!!permissions);
  }

  return (
    <Modal visible={visible} transparent={true} animationType="slide" onRequestClose={onClose}>
      {/* 배경 딤 */}
      <View style={[styles.backdrop, { paddingTop: insets.top }]}>
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={onClose}
          accessible={false}
        />
        {/* 모달 컨텐츠 */}
        <View style={[styles.modalContainer, { paddingBottom: Math.max(insets.bottom, 20) }]}>
          {/* 드래그 핸들 */}
          <View style={styles.dragHandle} />

          <ScrollView testID="permission-request-body" style={styles.scrollBody} bounces={false}>
            {/* 헤더 */}
            <View style={styles.header}>
              <Text style={styles.title}>
                {t('러닝을 시작하려면')}
                {'\n'}
                {t('권한이 필요해요')}
              </Text>
              {!permissions && (
                <Text style={styles.subtitle}>{t('권한 확인 중 오류가 발생했습니다.')}</Text>
              )}
            </View>

            {/* 권한 목록 */}
            <View style={styles.permissionList}>
              {permissions && !permissions.location && (
                <View style={styles.permissionItem}>
                  <View style={styles.iconContainer}>
                    <Icon name="point" size={28} tintColor={PRIMARY[600]} />
                  </View>
                  <View style={styles.permissionContent}>
                    <Text style={styles.permissionTitle} lineBreakStrategyIOS="hangul-word">
                      {permissions.needsPreciseLocation ? t('정확한 위치') : t('위치 권한')}
                    </Text>
                    <Text style={styles.permissionDescription} lineBreakStrategyIOS="hangul-word">
                      {permissions.needsPreciseLocation
                        ? t('거리와 경로를 기록하려면 설정에서 정확한 위치를 켜주세요.')
                        : t('러닝 경로 추적 및 거리 측정에 사용됩니다.')}
                    </Text>
                  </View>
                </View>
              )}
              {permissions && !permissions.motion && (
                <View style={styles.permissionItem}>
                  <View style={styles.iconContainer}>
                    <Icon name="shoe" size={28} tintColor={PRIMARY[600]} />
                  </View>
                  <View style={styles.permissionContent}>
                    <Text style={styles.permissionTitle} lineBreakStrategyIOS="hangul-word">
                      {motionPermissionLabel()}
                    </Text>
                    <Text style={styles.permissionDescription} lineBreakStrategyIOS="hangul-word">
                      {t('걸음 수 측정 및 활동량 분석에 사용됩니다.')}
                    </Text>
                  </View>
                </View>
              )}
            </View>
          </ScrollView>

          <TouchableOpacity
            style={styles.button}
            accessibilityRole="button"
            onPress={handlePress}
            activeOpacity={0.8}
          >
            <Text style={styles.buttonText}>{action}</Text>
          </TouchableOpacity>

          {/* 나중에 하기 */}
          <TouchableOpacity style={styles.skipButton} accessibilityRole="button" onPress={onClose}>
            <Text style={styles.skipButtonText}>{t('나중에 하기')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContainer: {
    backgroundColor: GREY.WHITE,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingTop: 12,
    maxHeight: '90%',
  },
  scrollBody: {
    flexShrink: 1,
  },
  dragHandle: {
    width: 40,
    height: 4,
    backgroundColor: GREY[300],
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 20,
  },
  header: {
    marginBottom: 24,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: GREY[900],
    marginBottom: 8,
    lineHeight: 32,
  },
  subtitle: {
    fontSize: 14,
    fontWeight: '400',
    color: GREY[700],
    lineHeight: 20,
  },
  permissionList: {
    marginBottom: 24,
  },
  permissionItem: {
    flexDirection: 'row',
    marginBottom: 16,
    padding: 14,
    backgroundColor: GREY[50],
    borderRadius: 12,
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: PRIMARY[50],
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  permissionContent: {
    flex: 1,
    justifyContent: 'center',
  },
  permissionTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: GREY[900],
    marginBottom: 4,
  },
  permissionDescription: {
    fontSize: 13,
    fontWeight: '400',
    color: GREY[700],
    lineHeight: 18,
  },
  button: {
    minHeight: 52,
    paddingVertical: 12,
    backgroundColor: PRIMARY[600],
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '600',
    color: GREY[900],
  },
  skipButton: {
    minHeight: 44,
    paddingVertical: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  skipButtonText: {
    fontSize: 15,
    fontWeight: '500',
    color: GREY[700],
  },
});
