import { ActionButton } from '~/shared/components/ui/ActionButton';
import { useAppTranslation } from '~/i18n';
import React from 'react';
import { View, StyleSheet, Modal, ActivityIndicator, Linking } from 'react-native';
import { Text } from '~/shared/components/typography';
import { dialogStyle, dialogTitleStyle, UI, GREY, RED } from '~/shared/styles';
import { ForceUpdateStatus } from '../models/ForceUpdateState';
import { getStoreUrl } from '../constants';

interface ForceUpdateModalProps {
  /** 모달 표시 여부 */
  visible: boolean;
  /** 현재 상태 */
  status: ForceUpdateStatus;
  /** 최소 요구 버전 */
  minimumVersion: string | null;
  /** 업데이트 메시지 */
  message: string | null;
  /** 에러 객체 */
  error: Error | null;
  /** 재시도 콜백 */
  onRetry: () => void;
}

export function ForceUpdateModal({
  visible,
  status,
  minimumVersion: _minimumVersion,
  message,
  error,
  onRetry,
}: ForceUpdateModalProps) {
  const t = useAppTranslation();
  /**
   * 앱스토어 열기
   */
  const handleOpenStore = async () => {
    const storeUrl = getStoreUrl();

    try {
      const canOpen = await Linking.canOpenURL(storeUrl);
      if (canOpen) {
        await Linking.openURL(storeUrl);
      } else {
        if (__DEV__) {
          console.error('[ForceUpdate] Cannot open store URL:', storeUrl);
        }
      }
    } catch (err) {
      if (__DEV__) {
        console.error('[ForceUpdate] Error opening store:', err);
      }
    }
  };

  /**
   * 체크 중 콘텐츠 렌더링
   */
  const renderChecking = () => (
    <>
      <ActivityIndicator size="large" color={UI.accent} />
      <Text style={styles.message}>{t('버전을 확인하고 있습니다...')}</Text>
    </>
  );

  /**
   * 업데이트 필요 콘텐츠 렌더링
   */
  const renderUpdateRequired = () => (
    <>
      <Text style={styles.title}>{t('업데이트가 필요합니다')}</Text>
      <Text style={styles.message}>
        {message ?? t('더 나은 러닝 경험을 위해 업데이트해 주세요.')}
      </Text>
      <View style={styles.action}>
        <ActionButton label={t('업데이트하기')} onPress={handleOpenStore} />
      </View>
    </>
  );

  /**
   * 에러 콘텐츠 렌더링
   */
  const renderError = () => (
    <>
      <Text style={styles.title}>{t('연결 오류')}</Text>
      <Text style={styles.errorMessage}>
        {t('네트워크 연결을 확인할 수 없습니다.')}
        {'\n'}
        {t('인터넷 연결 상태를 확인해 주세요.')}
      </Text>
      {__DEV__ && error && <Text style={styles.debugText}>{error.message}</Text>}
      <View style={styles.action}>
        <ActionButton label={t('다시 시도')} onPress={onRetry} />
      </View>
    </>
  );

  /**
   * 콘텐츠 렌더링
   */
  const renderContent = () => {
    switch (status) {
      case ForceUpdateStatus.CHECKING:
        return renderChecking();
      case ForceUpdateStatus.UPDATE_REQUIRED:
        return renderUpdateRequired();
      case ForceUpdateStatus.ERROR:
        return renderError();
      default:
        return null;
    }
  };

  // 표시할 필요가 없는 상태
  if (status === ForceUpdateStatus.IDLE || status === ForceUpdateStatus.UP_TO_DATE) {
    return null;
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {
        // 강제 업데이트이므로 모달을 닫을 수 없음
      }}
    >
      <View style={styles.overlay}>
        <View style={styles.container}>{renderContent()}</View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: UI.backdrop,
    justifyContent: 'center',
    alignItems: 'center',
    padding: UI.margin,
  },
  container: {
    ...dialogStyle,
    borderRadius: 20,
    alignItems: 'center',
  },
  title: {
    ...dialogTitleStyle,
    lineHeight: 22,
    marginBottom: 10,
  },
  message: {
    fontSize: UI.dialogBody,
    color: GREY[600],
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 20,
  },
  errorMessage: {
    fontSize: UI.dialogBody,
    color: GREY[700],
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 20,
  },
  debugText: {
    fontSize: UI.label,
    color: RED.DEFAULT,
    textAlign: 'center',
    marginBottom: 16,
    fontFamily: 'monospace',
  },
  action: { width: '100%' },
});
