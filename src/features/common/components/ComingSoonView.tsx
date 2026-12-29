import { t, useAppTranslation } from '~/i18n';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { Linking, StyleSheet, TouchableOpacity, View } from 'react-native';
import { TopScreenSafeAreaView } from '~/shared/components';
import { Text } from '~/shared/components/typography';
import { ActionButton } from '~/shared/components/ui/ActionButton';
import { CONTACT } from '~/shared/constants';
import { cardStyle, GREY, headerTitleStyle, PRIMARY, UI } from '~/shared/styles';

interface ComingSoonViewProps {
  /** 헤더 타이틀 */
  title?: string;
}

/**
 * 준비중 화면
 * 아직 준비되지 않은 기능에 대한 안내 화면
 */
export const ComingSoonView: React.FC<ComingSoonViewProps> = ({ title = t('설정') }) => {
  const t = useAppTranslation();
  const router = useRouter();

  const handleBack = () => {
    router.back();
  };

  const handleEmailPress = () => {
    Linking.openURL(`mailto:${CONTACT.EMAIL}`);
  };

  return (
    <TopScreenSafeAreaView style={styles.container}>
      {/* 헤더 */}
      <View style={styles.header}>
        <TouchableOpacity onPress={handleBack} style={styles.backButton}>
          <Ionicons name="chevron-back" size={24} color={GREY[900]} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{title}</Text>
        <View style={styles.headerRight} />
      </View>

      {/* 메인 컨텐츠 */}
      <View style={styles.content}>
        {/* 준비중 카드 */}
        <View style={styles.mainCard}>
          {/* 아이콘 */}
          <View style={styles.iconContainer}>
            <Ionicons name="notifications-outline" size={40} color={UI.accent} />
          </View>

          {/* 타이틀 */}
          <Text style={styles.mainTitle}>{t('준비중입니다')}</Text>

          {/* 설명 */}
          <Text style={styles.description}>
            {t('더 나은 서비스 제공을 위해')}
            {'\n'}
            {t('열심히 준비하고 있습니다')}
          </Text>

          {/* 돌아가기 버튼 */}
          <View style={styles.goBackButton}>
            <ActionButton label={t('돌아가기')} onPress={handleBack} />
          </View>
        </View>

        <TouchableOpacity
          accessibilityRole="link"
          style={styles.contactItem}
          onPress={handleEmailPress}
          activeOpacity={0.7}
        >
          <Text style={styles.contactEmail}>{CONTACT.EMAIL}</Text>
        </TouchableOpacity>
      </View>
    </TopScreenSafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: UI.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    minHeight: UI.headerHeight,
  },
  backButton: {
    minWidth: 32,
    minHeight: 44,
    justifyContent: 'center',
  },
  headerTitle: {
    ...headerTitleStyle,
  },
  headerRight: {
    width: 32,
  },
  content: {
    flex: 1,
    paddingTop: UI.gap,
    paddingHorizontal: UI.margin,
    gap: UI.gap,
  },
  mainCard: {
    ...cardStyle,
    alignItems: 'center',
  },
  iconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: PRIMARY[50],
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: UI.gap,
  },
  mainTitle: {
    fontSize: UI.title,
    fontWeight: '600',
    color: GREY[900],
    lineHeight: 27,
    marginBottom: UI.space,
  },
  description: {
    fontSize: UI.body,
    fontWeight: '400',
    color: GREY[700],
    textAlign: 'center',
    lineHeight: 23,
    marginBottom: UI.gap,
  },
  goBackButton: {
    alignSelf: 'stretch',
  },
  contactItem: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactEmail: {
    fontSize: UI.label,
    fontWeight: '500',
    color: GREY[700],
  },
});
