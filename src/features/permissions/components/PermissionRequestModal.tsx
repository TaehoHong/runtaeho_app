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
import { sheetStyle, sheetHandleStyle, PRIMARY, GREY, UI } from '~/shared/styles';
import { Text } from '~/shared/components/typography';
import { Icon } from '~/shared/components/ui';
import { ActionButton } from '~/shared/components/ui/ActionButton';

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
        <View
          style={[
            styles.modalContainer,
            { paddingBottom: Math.max(insets.bottom, UI.margin) + UI.space },
          ]}
        >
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
                    <Icon name="point" size={28} />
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
                    <Icon name="shoe" size={28} tintColor={UI.accent} />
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

          <View style={styles.actions}>
            <ActionButton label={action} onPress={handlePress} />
            <ActionButton label={t('나중에 하기')} onPress={onClose} variant="muted" />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: UI.backdrop,
    justifyContent: 'flex-end',
  },
  modalContainer: {
    ...sheetStyle,
    paddingHorizontal: UI.margin,
    maxHeight: '90%',
  },
  scrollBody: {
    flexShrink: 1,
  },
  dragHandle: sheetHandleStyle,
  header: {
    marginBottom: 13,
    gap: UI.space,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: GREY[900],
    lineHeight: 26,
  },
  subtitle: {
    fontSize: UI.body,
    fontWeight: '400',
    color: GREY[700],
    lineHeight: 20,
  },
  permissionList: {
    marginBottom: 18,
    gap: UI.gap,
  },
  permissionItem: {
    flexDirection: 'row',
    paddingLeft: UI.padding,
    alignItems: 'center',
    gap: UI.gap,
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: PRIMARY[50],
    justifyContent: 'center',
    alignItems: 'center',
  },
  permissionContent: {
    flex: 1,
    justifyContent: 'center',
  },
  permissionTitle: {
    fontSize: UI.title,
    lineHeight: 20,
    fontWeight: '600',
    color: GREY[900],
    marginBottom: 4,
  },
  permissionDescription: {
    fontSize: UI.body,
    fontWeight: '400',
    color: GREY[700],
    lineHeight: 20,
  },
  actions: {
    gap: 12,
  },
});
