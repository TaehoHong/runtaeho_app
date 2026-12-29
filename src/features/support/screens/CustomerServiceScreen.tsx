import { SupportHeader } from '../components/SupportHeader';
import { useAppTranslation } from '~/i18n';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { Linking, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { TopScreenSafeAreaView } from '~/shared/components';
import { Text } from '~/shared/components/typography';
import { CONTACT } from '~/shared/constants';
import { UI, cardStyle, GREY, PRIMARY } from '~/shared/styles';

/**
 * 메뉴 아이템 타입
 */
interface MenuItem {
  id: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconBackgroundColor: string;
  title: string;
  showNewBadge?: boolean;
  onPress: () => void;
}

/**
 * 고객센터 화면
 * 1:1 문의, FAQ, 공지사항 등 고객 지원 메뉴
 */
export const CustomerServiceScreen: React.FC = () => {
  const t = useAppTranslation();
  const router = useRouter();

  /**
   * 이메일 문의 핸들러
   */
  const handleEmailPress = () => {
    Linking.openURL(`mailto:${CONTACT.EMAIL}`);
  };

  /**
   * 메뉴 아이템 목록
   */
  const menuItems: MenuItem[] = [
    {
      id: 'inquiry',
      icon: 'chatbubble-outline',
      iconBackgroundColor: '#E8F5E9',
      title: t('1:1 문의'),
      onPress: () => {
        router.push('/user/inquiry');
      },
    },
    {
      id: 'faq',
      icon: 'document-text-outline',
      iconBackgroundColor: '#E8F5E9',
      title: t('자주 묻는 질문'),
      onPress: () => {
        router.push('/user/faq');
      },
    },
    {
      id: 'notice',
      icon: 'notifications-outline',
      iconBackgroundColor: '#E8F5E9',
      title: t('공지사항'),
      onPress: () => {
        router.push('/user/notice');
      },
    },
  ];

  return (
    <TopScreenSafeAreaView style={styles.container}>
      {/* 헤더 */}
      <SupportHeader title={t('고객센터')} onBack={() => router.back()} />

      {/* 메인 컨텐츠 */}
      <ScrollView contentContainerStyle={styles.content}>
        {/* 메뉴 리스트 */}
        <View style={styles.menuSection}>
          {menuItems.map((item, index) => (
            <TouchableOpacity
              key={item.id}
              style={[styles.menuItem, index < menuItems.length - 1 && styles.menuItemBorder]}
              onPress={item.onPress}
              activeOpacity={0.7}
            >
              {/* 아이콘 */}
              <View style={[styles.iconContainer, { backgroundColor: item.iconBackgroundColor }]}>
                <Ionicons name={item.icon} size={20} color={PRIMARY[950]} />
              </View>

              {/* 텍스트 */}
              <View style={styles.menuTextContainer}>
                <View style={styles.menuTitleRow}>
                  <Text style={styles.menuTitle}>{item.title}</Text>
                  {item.showNewBadge && (
                    <View style={styles.newBadge}>
                      <Text style={styles.newBadgeText}>NEW</Text>
                    </View>
                  )}
                </View>
              </View>

              {/* 화살표 */}
              <Ionicons name="chevron-forward" size={20} color={GREY[300]} />
            </TouchableOpacity>
          ))}
        </View>

        {/* 연락처 섹션 */}
        <View style={styles.contactSection}>
          <Text style={styles.contactSectionTitle}>{t('연락처')}</Text>
          <TouchableOpacity
            style={styles.contactItem}
            onPress={handleEmailPress}
            accessibilityRole="link"
            activeOpacity={0.7}
          >
            <Ionicons name="mail-outline" size={20} color={GREY[500]} />
            <View style={styles.contactTextContainer}>
              <Text style={styles.contactLabel}>{t('이메일 문의')}</Text>
              <Text style={styles.contactValue}>{CONTACT.EMAIL}</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={GREY[300]} />
          </TouchableOpacity>
        </View>

        {/* 운영 시간 안내 */}
        <Text style={styles.operatingHoursText}>{CONTACT.OPERATING_HOURS}</Text>
      </ScrollView>
    </TopScreenSafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: GREY[50],
  },
  content: {
    paddingTop: 16,
    paddingBottom: 24,
    paddingHorizontal: UI.margin,
  },
  menuSection: cardStyle,
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: UI.height,
    paddingVertical: 3,
  },
  menuItemBorder: {
    borderBottomWidth: 1,
    borderBottomColor: GREY[100],
  },
  iconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: UI.space,
  },
  menuTextContainer: {
    flex: 1,
  },
  menuTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: UI.space,
  },
  menuTitle: {
    fontSize: UI.body,
    fontWeight: '600',
    fontFamily: 'Pretendard',
    color: GREY[900],
  },
  newBadge: {
    backgroundColor: UI.accent,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  newBadgeText: {
    fontSize: 10,
    fontWeight: '600',
    fontFamily: 'Pretendard',
    color: GREY.WHITE,
    letterSpacing: 0.4,
  },
  contactSection: { ...cardStyle, marginTop: UI.gap },
  contactSectionTitle: {
    fontSize: UI.title,
    fontWeight: '600',
    fontFamily: 'Pretendard',
    color: GREY[900],
    marginBottom: 16,
  },
  contactItem: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    gap: 12,
  },
  contactTextContainer: {
    flex: 1,
  },
  contactLabel: {
    fontSize: UI.body,
    fontWeight: '500',
    fontFamily: 'Pretendard',
    color: GREY[900],
  },
  contactValue: {
    fontSize: UI.body,
    fontWeight: '400',
    fontFamily: 'Pretendard',
    color: GREY[700],
    marginTop: 4,
  },
  operatingHoursText: {
    marginTop: UI.gap,
    marginHorizontal: 16,
    fontSize: UI.label,
    color: GREY[700],
  },
});
