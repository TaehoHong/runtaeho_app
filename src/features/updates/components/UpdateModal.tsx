import { DialogActions } from '~/shared/components/ui/DialogActions';
import { useAppTranslation } from '~/i18n';
import React from 'react';
import { View, StyleSheet, Modal, ActivityIndicator } from 'react-native';
import { useUpdateStore } from '../stores/updateStore';
import { useUpdateDownload } from '../hooks/useUpdateDownload';
import { Text } from '~/shared/components/typography';
import { dialogStyle, dialogTitleStyle, UI, GREY } from '~/shared/styles';
import { getNumberFontStyle } from '~/shared/components/typography/fontUtils';

interface UpdateModalProps {
  /** 모달 표시 여부 */
  visible: boolean;
  /** 모달 닫기 콜백 */
  onClose?: () => void;
  /** 필수 업데이트 여부 (닫기 버튼 숨김) */
  mandatory?: boolean;
}

export function UpdateModal({ visible, onClose, mandatory = false }: UpdateModalProps) {
  const t = useAppTranslation();
  const { progress, availableManifest } = useUpdateStore();
  const { downloadUpdate, applyUpdate, isDownloading, isReady, hasError, error } =
    useUpdateDownload();

  const handleDownload = async () => {
    await downloadUpdate();
  };

  const handleApply = async () => {
    await applyUpdate();
  };

  const handleClose = () => {
    if (!mandatory && onClose) {
      onClose();
    }
  };

  const later = mandatory ? undefined : { label: t('나중에'), onPress: handleClose };

  const renderContent = () => {
    if (hasError) {
      return (
        <>
          <Text style={styles.title}>{t('업데이트 실패')}</Text>
          <Text style={styles.message}>
            {t('업데이트 중 오류가 발생했습니다.')}
            {'\n'}
            {error?.message ?? t('알 수 없는 오류')}
          </Text>
          <DialogActions
            cancel={later}
            confirm={{ label: t('다시 시도'), onPress: handleDownload }}
          />
        </>
      );
    }

    if (isReady) {
      return (
        <>
          <Text style={styles.title}>{t('업데이트 준비 완료')}</Text>
          <Text style={styles.message}>
            {t('새로운 버전이 다운로드되었습니다.')}
            {'\n'}
            {t('앱을 재시작하여 업데이트를 적용하세요.')}
          </Text>
          <DialogActions
            cancel={later}
            confirm={{ label: t('지금 재시작'), onPress: handleApply }}
          />
        </>
      );
    }

    if (isDownloading) {
      return (
        <>
          <Text style={styles.title}>{t('업데이트 다운로드 중')}</Text>
          <View style={styles.progressContainer}>
            <ActivityIndicator size="large" color={UI.accent} />
            <Text style={styles.progressText}>{Math.round(progress)}%</Text>
          </View>
          <View style={styles.progressBarContainer}>
            <View style={[styles.progressBar, { width: `${progress}%` }]} />
          </View>
          <Text style={styles.message}>{t('잠시만 기다려주세요...')}</Text>
        </>
      );
    }

    // AVAILABLE 상태
    return (
      <>
        <Text style={styles.title}>
          {mandatory ? t('필수 업데이트') : t('새 업데이트가 있습니다')}
        </Text>
        <Text style={styles.message}>
          {availableManifest?.message ?? t('앱을 최신 버전으로 업데이트해주세요.')}
        </Text>
        <DialogActions cancel={later} confirm={{ label: t('업데이트'), onPress: handleDownload }} />
      </>
    );
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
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
    borderRadius: 16,
    alignItems: 'center',
  },
  title: {
    ...dialogTitleStyle,
    marginBottom: 10,
  },
  message: {
    fontSize: UI.dialogBody,
    color: GREY[700],
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 20,
  },
  progressContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  progressText: {
    fontSize: 16,
    ...getNumberFontStyle('600'),
    color: UI.accent,
    marginLeft: 12,
  },
  progressBarContainer: {
    height: 6,
    backgroundColor: GREY[200],
    borderRadius: 3,
    width: '100%',
    overflow: 'hidden',
    marginBottom: 16,
  },
  progressBar: {
    height: '100%',
    backgroundColor: UI.accent,
    borderRadius: 3,
  },
});
