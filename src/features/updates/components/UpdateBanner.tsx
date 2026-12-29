import { useAppTranslation } from '~/i18n';
import React from 'react';
import { View, StyleSheet, ActivityIndicator } from 'react-native';
import { Text } from '~/shared/components/typography';
import { ActionButton } from '~/shared/components/ui/ActionButton';
import { UpdateStatus } from '../models/UpdateState';
import { useUpdateStore } from '../stores/updateStore';
import { useUpdateDownload } from '../hooks/useUpdateDownload';
import { GREY, UI } from '~/shared/styles';
import { getNumberFontStyle } from '~/shared/components/typography/fontUtils';

interface UpdateBannerProps {
  /** 배너 표시 여부 제어 */
  visible?: boolean;
}

export function UpdateBanner({ visible = true }: UpdateBannerProps) {
  const t = useAppTranslation();
  const { status, progress, availableManifest } = useUpdateStore();
  const { downloadUpdate, applyUpdate, isDownloading, isReady } = useUpdateDownload();

  // 배너를 표시할 상태가 아니면 렌더링하지 않음
  const shouldShow =
    visible &&
    (status === UpdateStatus.AVAILABLE ||
      status === UpdateStatus.DOWNLOADING ||
      status === UpdateStatus.READY);

  if (!shouldShow) {
    return null;
  }

  const handlePress = async () => {
    if (isReady) {
      await applyUpdate();
    } else if (!isDownloading) {
      await downloadUpdate();
    }
  };

  const renderContent = () => {
    if (isReady) {
      return (
        <>
          <View style={styles.textContainer}>
            <Text style={styles.title}>{t('업데이트 준비 완료')}</Text>
            <Text style={styles.subtitle}>{t('지금 적용하시겠습니까?')}</Text>
          </View>
          <ActionButton label={t('재시작')} onPress={handlePress} />
        </>
      );
    }

    if (isDownloading) {
      return (
        <>
          <View style={styles.textContainer}>
            <Text style={styles.title}>{t('업데이트 다운로드 중...')}</Text>
            <Text style={[styles.subtitle, getNumberFontStyle()]}>{Math.round(progress)}%</Text>
          </View>
          <ActivityIndicator size="small" color={UI.accent} />
        </>
      );
    }

    // AVAILABLE 상태
    return (
      <>
        <View style={styles.textContainer}>
          <Text style={styles.title}>{t('새 업데이트가 있습니다')}</Text>
          {availableManifest?.message && (
            <Text style={styles.subtitle} numberOfLines={1}>
              {availableManifest.message}
            </Text>
          )}
        </View>
        <ActionButton label={t('업데이트')} onPress={handlePress} />
      </>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.content}>{renderContent()}</View>
      {isDownloading && (
        <View style={styles.progressBarContainer}>
          <View style={[styles.progressBar, { width: `${progress}%` }]} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: UI.background,
    paddingTop: 8,
    paddingBottom: 8,
    paddingHorizontal: UI.margin,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  textContainer: {
    flex: 1,
    marginRight: UI.space,
  },
  title: {
    color: GREY[900],
    fontSize: UI.body,
    fontWeight: '600',
  },
  subtitle: {
    color: GREY[900],
    fontSize: UI.label,
    opacity: 0.8,
    marginTop: 2,
  },
  progressBarContainer: {
    height: 3,
    backgroundColor: GREY[200],
    borderRadius: 1.5,
    marginTop: 8,
    overflow: 'hidden',
  },
  progressBar: {
    height: '100%',
    backgroundColor: UI.accent,
    borderRadius: 1.5,
  },
});
