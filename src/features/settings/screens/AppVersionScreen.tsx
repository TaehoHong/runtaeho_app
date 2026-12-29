import { useAppTranslation } from '~/i18n';
import { Ionicons } from '@expo/vector-icons';
import * as Application from 'expo-application';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import React from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { TopScreenSafeAreaView } from '~/shared/components';
import { Text } from '~/shared/components/typography';
import { GREY, UI, headerTitleStyle } from '~/shared/styles';
import { systemInfoManager } from '~/shared/utils/SystemInfoManager';

// 앱 아이콘 이미지
const APP_ICON = require('../../../../assets/images/icon.png');

/**
 * 앱 버전 정보 화면
 */
export const AppVersionScreen: React.FC = () => {
  const t = useAppTranslation();
  const router = useRouter();

  // 앱 버전 정보
  // OTA 업데이트된 버전 (JS 버전)
  const appVersion = systemInfoManager.getAppVersion();
  // 네이티브 빌드 버전 (스토어 버전)
  const nativeVersion = Application.nativeApplicationVersion ?? '1.0.0';
  const buildNumber = Application.nativeBuildVersion ?? '1';
  const currentYear = new Date().getFullYear();

  const handleBack = () => {
    router.back();
  };

  return (
    <TopScreenSafeAreaView style={styles.container}>
      {/* 헤더 */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={handleBack}
          style={styles.headerButton}
          accessibilityRole="button"
          accessibilityLabel={t('뒤로 가기')}
        >
          <Ionicons name="chevron-back" size={24} color={GREY[900]} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('버전 정보')}</Text>
        <View style={styles.headerButton} />
      </View>

      {/* 컨텐츠 */}
      <ScrollView contentContainerStyle={styles.content}>
        {/* 앱 아이콘 */}
        <View style={styles.iconContainer}>
          <Image
            source={APP_ICON}
            style={styles.appIcon}
            contentFit="cover"
            cachePolicy="memory-disk"
          />
        </View>

        {/* 버전 정보 */}
        <Text style={styles.versionText}>
          {appVersion}
          {t(' 버전')}
        </Text>
        <Text style={styles.buildText}>
          {t('스토어 빌드: ')}
          {nativeVersion} ({buildNumber})
        </Text>

        {/* 저작권 */}
        <View style={styles.copyrightContainer}>
          <Text style={styles.copyrightText}>Copyright {currentYear} RunTaeho</Text>
          <Text style={styles.copyrightText}>All Rights Reserved</Text>
        </View>
      </ScrollView>
    </TopScreenSafeAreaView>
  );
};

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
  headerButton: {
    width: 44,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  headerTitle: {
    ...headerTitleStyle,
    flexShrink: 1,
  },
  content: {
    flexGrow: 1,
    alignItems: 'center',
    paddingTop: 156,
    paddingHorizontal: 40,
    paddingBottom: UI.margin,
  },
  iconContainer: {
    width: 80,
    height: 80,
    borderRadius: 20,
    backgroundColor: GREY.WHITE,
    overflow: 'hidden',
    marginBottom: UI.gap,
  },
  appIcon: {
    width: '100%',
    height: '100%',
  },
  versionText: {
    fontSize: UI.title,
    lineHeight: 26,
    fontWeight: '600',
    fontFamily: 'Pretendard',
    color: GREY[900],
    textAlign: 'center',
    marginBottom: 8,
  },
  buildText: {
    fontSize: UI.label,
    lineHeight: 18,
    fontWeight: '400',
    fontFamily: 'Pretendard',
    color: GREY[700],
    textAlign: 'center',
    marginBottom: UI.gap,
  },
  copyrightContainer: {
    alignItems: 'center',
  },
  copyrightText: {
    fontSize: UI.label,
    fontWeight: '400',
    fontFamily: 'Pretendard',
    color: GREY[600],
    textAlign: 'center',
    lineHeight: 18,
  },
});
