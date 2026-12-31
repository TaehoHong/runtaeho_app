import { Card, TouchableCard } from '~/shared/components/ui/Card';
import { useAppLanguage, useAppTranslation } from '~/i18n';
import { isBillingSupported } from '~/features/billing/BillingContext';
import { BibBalance } from '~/features/billing/components/BibChargeOptions';
import { usePaidCurrencyBalance } from '~/features/wallet/queries/paidCurrencyQueries';
import { useAppStore } from '~/stores/app/appStore';
import { Ionicons } from '@expo/vector-icons';
import { AdBanner } from '~/features/ads/AdBanner';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { TitleSheet } from '~/features/achievements/components/TitleSheet';
import { CABINET } from '~/features/achievements/models/cabinetColors';
import {
  useAchievementSession,
  useMyAchievements,
  useMyTitles,
} from '~/features/achievements/queries/achievementQueries';
import { useAuth } from '~/features/auth/hooks/useAuth';
import { FOLLOW_LISTS } from '~/features/follow/models/Follow';
import { useFollowProfile, useFollowSession } from '~/features/follow/queries/followQueries';
import { PointHistoryScreen } from '~/features/point/screens/PointHistoryScreen';
import { ShoesListScreen } from '~/features/shoes/screens/shoesList/ShoesListScreen';
import { Text } from '~/shared/components/typography';
import { Icon } from '~/shared/components/ui';
import { GREY, RED, UI } from '~/shared/styles';
import { getMainTabBarScrollContentPaddingBottom } from '~/shared/utils/safeAreaPolicy';
import { useProfileImageSource } from '../hooks/useProfileImageSource';
import type { User } from '../models/User';

/**
 * 내정보 화면
 * iOS MyInfoView 대응
 * 프로필 카드 + 메인 메뉴 + 설정 메뉴 + 로그아웃
 */
export const MyInfoScreen: React.FC = () => {
  const t = useAppTranslation();
  // useAuth Hook 사용 (현업 표준 패턴)
  const { user: currentUser, totalPoint } = useAuth();
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const paddingBottom = getMainTabBarScrollContentPaddingBottom(bottom, fontScale) - bottom;
  const followSession = useFollowSession();
  const profile = useFollowProfile(followSession);
  const followProfile = profile.isError || profile.isPaused ? undefined : profile.data;
  const achievementSession = useAchievementSession();
  const { data: achievements } = useMyAchievements(achievementSession);
  const { data: titles } = useMyTitles(achievementSession);
  const [showTitles, setShowTitles] = useState(false);
  const [showPointModal, setShowPointModal] = useState(false);
  const [showShoesModal, setShowShoesModal] = useState(false);

  console.log('👤 [MyInfoView] 내정보 화면 렌더링');

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView style={styles.scrollView} contentContainerStyle={{ paddingBottom }}>
        {/* 프로필 카드 */}
        <ProfileCard
          user={currentUser}
          totalPoint={totalPoint}
          followingCount={followProfile?.followingCount}
          followerCount={followProfile?.followerCount}
          title={titles?.find(({ isMain }) => isMain)?.name}
          hasTitles={titles?.some(({ isAcquired }) => isAcquired) ?? false}
          onTitlePress={() => setShowTitles(true)}
          onPointPress={() => setShowPointModal(true)}
        />

        {/* 메인 메뉴 카드 */}
        <MainMenuCard
          hasNewAchievements={achievements?.hasPending ?? false}
          onAchievementsPress={() => router.push('/user/achievements')}
          onShoesPress={() => setShowShoesModal(true)}
          onAvatarPress={() => router.push('/user/avatar')}
        />

        {isBillingSupported() && <StoreEntry />}
        <AdBanner visible={!showPointModal && !showShoesModal} />

        {/* 메뉴 설정 카드 */}
        <Card flush style={styles.menuSettingsSection}>
          <MenuItem
            title={t('알림함')}
            onPress={() => router.push('/user/notifications')}
            testID="myinfo-notifications"
          />
        </Card>
        <MenuSettingsCard />
      </ScrollView>

      {titles && showTitles && (
        <TitleSheet
          titles={titles}
          session={achievementSession}
          onClose={() => setShowTitles(false)}
        />
      )}

      {/* 모달들 - iOS fullScreenCover 대응 */}
      <PointModal visible={showPointModal} onClose={() => setShowPointModal(false)} />
      <ShoesModal visible={showShoesModal} onClose={() => setShowShoesModal(false)} />
    </SafeAreaView>
  );
};

/**
 * 프로필 카드
 */
function StoreEntry() {
  const t = useAppTranslation();
  const router = useRouter();
  const session = useAppStore((state) => state.authenticatedNavigationSession);
  const wallet = usePaidCurrencyBalance(session);
  return (
    <TouchableCard style={styles.store} onPress={() => router.push('/user/store')}>
      <Icon name="store" size={24} tintColor={UI.accent} />
      <Text style={styles.storeLabel}>{t('상점')}</Text>
      <BibBalance balance={wallet.isSuccess ? wallet.data : undefined} />
      <Ionicons name="chevron-forward" size={16} color={GREY[600]} />
    </TouchableCard>
  );
}

interface ProfileCardProps {
  user: User | null;
  totalPoint: number;
  followingCount: number | undefined;
  followerCount: number | undefined;
  title: string | undefined;
  hasTitles: boolean;
  onTitlePress: () => void;
  onPointPress: () => void;
}

const ProfileCard: React.FC<ProfileCardProps> = ({
  user,
  totalPoint,
  followingCount,
  followerCount,
  title,
  hasTitles,
  onTitlePress,
  onPointPress,
}) => {
  const t = useAppTranslation();
  const router = useRouter();

  const imageSource = useProfileImageSource(user?.profileImageURL);

  const handleEditProfile = () => {
    router.push('/user/profile-edit');
  };

  return (
    <Card style={[styles.profileCard]}>
      <View style={[styles.profileHeader, styles.rowCentered]}>
        <TouchableOpacity onPress={handleEditProfile} accessible={false}>
          <Image style={styles.profileImage} source={imageSource} contentFit="cover" />
        </TouchableOpacity>
        <View style={styles.profileIdentity}>
          {hasTitles && (
            <TouchableOpacity
              style={styles.titleButton}
              onPress={onTitlePress}
              accessibilityRole="button"
              accessibilityLabel={title ? `${t('칭호')} ${t(title)}` : t('칭호 고르기')}
            >
              <Text style={[styles.titleChip, !title && styles.titleChipEmpty]} numberOfLines={1}>
                {title ? t(title) : t('칭호 고르기')}
              </Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={styles.usernameContainer}
            onPress={handleEditProfile}
            accessibilityRole="button"
            accessibilityLabel={`${user?.nickname || t('사용자')}, ${t('프로필 편집')}`}
          >
            <Text style={styles.username}>{user?.nickname || t('사용자')}</Text>
            <Icon name="pencil" size={18} />
          </TouchableOpacity>
          {user && (
            <View style={styles.relations}>
              {FOLLOW_LISTS.map((tab) => {
                const label = t(tab === 'following' ? '팔로잉' : '팔로워');
                const count = tab === 'following' ? followingCount : followerCount;
                return (
                  <TouchableOpacity
                    key={tab}
                    accessibilityRole="button"
                    accessibilityLabel={count === undefined ? label : `${label} ${count}`}
                    style={styles.relation}
                    onPress={() =>
                      router.push({
                        pathname: '/user/friends',
                        params: { tab },
                      })
                    }
                  >
                    {tab === 'followers' && <View style={styles.relationDivider} />}
                    <Text style={styles.relationLabel}>{label}</Text>
                    {count !== undefined && <Text style={styles.relationCount}>{count}</Text>}
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>
      </View>
      <View style={styles.horizontalDivider} />
      <TouchableOpacity
        style={[styles.pointRow, styles.rowCentered]}
        onPress={onPointPress}
        accessibilityRole="button"
        testID="myinfo-point-history-open"
      >
        <View style={[styles.pointLabel, styles.rowCentered]}>
          <Icon name="point" size={24} />
          <Text style={[styles.pointLabelText, styles.pointColor]}>{t('포인트')}</Text>
        </View>
        <View style={[styles.pointValue, styles.rowCentered]}>
          <Text
            style={[styles.pointValueText, styles.pointColor]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
          >
            {(totalPoint || 0).toLocaleString()} P
          </Text>
          <Icon style={styles.chevronIcon} name="chevron" size={16} />
        </View>
      </TouchableOpacity>
    </Card>
  );
};

/**
 * 메인 메뉴 카드
 * iOS MainMenuCard 대응
 */
interface MainMenuCardProps {
  hasNewAchievements: boolean;
  onAchievementsPress: () => void;
  onShoesPress: () => void;
  onAvatarPress: () => void;
}

const MainMenuCard: React.FC<MainMenuCardProps> = ({
  hasNewAchievements,
  onAchievementsPress,
  onShoesPress,
  onAvatarPress,
}) => {
  const t = useAppTranslation();
  return (
    <View style={[styles.mainMenuCard, styles.rowCentered]}>
      <TouchableCard
        style={[styles.menuItemButton, styles.rowCentered]}
        onPress={onAchievementsPress}
        accessibilityRole="button"
        accessibilityLabel={hasNewAchievements ? t('업적, 새 메달 있음') : t('업적')}
        testID="myinfo-achievements"
      >
        <Icon name="achievements_menu" size={24} />
        <Text style={styles.menuItemLabel} lineBreakStrategyIOS="standard">
          {t('업적')}
        </Text>
        {hasNewAchievements && <View style={styles.newDot} />}
      </TouchableCard>

      <TouchableCard style={[styles.menuItemButton, styles.rowCentered]} onPress={onShoesPress}>
        <Icon name="pixel_shoes" size={24} />
        <Text style={styles.menuItemLabel} lineBreakStrategyIOS="standard">
          {t('내 신발')}
        </Text>
      </TouchableCard>

      <TouchableCard style={[styles.menuItemButton, styles.rowCentered]} onPress={onAvatarPress}>
        <Icon name="avatar_menu" size={24} />
        <Text style={styles.menuItemLabel} lineBreakStrategyIOS="standard">
          {t('아바타')}
        </Text>
      </TouchableCard>
    </View>
  );
};

/**
 * 메뉴 아이템 Props
 */
interface MenuItemProps {
  title: string;
  onPress: () => void;
  testID?: string;
}

/**
 * 개별 메뉴 아이템 컴포넌트
 */
const MenuItem: React.FC<MenuItemProps> = ({ title, onPress, testID }) => {
  useAppLanguage();
  return (
    <TouchableOpacity
      style={[styles.menuItem, styles.rowCentered]}
      accessibilityRole="button"
      onPress={onPress}
      testID={testID}
    >
      <Text style={styles.menuItemText}>{title}</Text>
      <Icon name="chevron" size={16} />
    </TouchableOpacity>
  );
};

/**
 * 메뉴 설정 카드 Props
 */
interface MenuSettingsCardProps {
  items?: MenuItemProps[];
}

/**
 * 메뉴 설정 카드
 */
const MenuSettingsCard: React.FC<MenuSettingsCardProps> = ({ items }) => {
  const t = useAppTranslation();
  const router = useRouter();

  const defaultMenuItems: MenuItemProps[] = [
    {
      title: t('연결 계정 관리'),
      onPress: () => router.push('/user/account-connection'),
    },
    {
      title: t('운동 기록 연동'),
      onPress: () => router.push('/user/activity-connection'),
      testID: 'myinfo-menu-activity-connection',
    },
    {
      title: t('약관 및 정책'),
      onPress: () => router.push('/user/terms-list'),
    },
    {
      title: t('설정'),
      onPress: () => router.push('/user/settings'),
      testID: 'myinfo-menu-settings',
    },
  ];

  const menuItems = items || defaultMenuItems;

  return (
    <Card flush style={styles.menuSettingsSection}>
      <Text style={styles.sectionTitle}>{t('서비스')}</Text>
      {menuItems.map((item, index) => (
        <MenuItem key={index} {...item} />
      ))}
    </Card>
  );
};

interface ModalProps {
  visible: boolean;
  onClose: () => void;
}

const PointModal: React.FC<ModalProps> = ({ visible, onClose }) => {
  useAppLanguage();
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <PointHistoryScreen onClose={onClose} />
    </Modal>
  );
};

const ShoesModal: React.FC<ModalProps> = ({ visible, onClose }) => {
  useAppLanguage();
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <ShoesListScreen onClose={onClose} />
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: GREY[50],
  },
  scrollView: {
    flex: 1,
  },
  store: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: UI.space,
    marginHorizontal: UI.margin,
    marginBottom: UI.gap,
    flexWrap: 'wrap',
  },
  storeLabel: { fontSize: UI.body, color: GREY[900], fontWeight: '600', flexGrow: 1 },
  mainMenuCard: {
    width: '100%',
    gap: UI.gap,
    marginBottom: UI.gap,
    paddingHorizontal: UI.margin,
  },
  menuItemButton: {
    flex: 1,
    minHeight: UI.height,
    justifyContent: 'center',
    paddingHorizontal: UI.space,
    paddingVertical: UI.space,
    gap: UI.space,
  },
  newDot: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: RED.DEFAULT,
  },
  titleButton: {
    minHeight: 20,
    alignSelf: 'flex-start',
    justifyContent: 'flex-end',
  },
  titleChip: {
    overflow: 'hidden',
    paddingHorizontal: 9,
    paddingVertical: 4,
    fontFamily: 'Cafe24PROUP',
    fontSize: 13,
    color: CABINET.gold,
    backgroundColor: CABINET.frame,
  },
  titleChipEmpty: { color: GREY[600], backgroundColor: GREY[100] },
  menuItemLabel: {
    flexShrink: 1,
    fontSize: UI.body,
    lineHeight: 18,
    fontWeight: '500',
    fontFamily: 'Pretendard',
    color: GREY[800],
    textAlign: 'left',
  },
  menuSettingsSection: {
    marginHorizontal: UI.margin,
    marginBottom: UI.gap,
  },
  sectionTitle: {
    paddingHorizontal: UI.padding,
    paddingVertical: UI.space,
    fontWeight: '600',
    color: GREY[900],
    fontSize: UI.title,
    lineHeight: 18,
    fontFamily: 'Pretendard',
    textAlign: 'left',
    alignSelf: 'stretch',
  },
  menuItem: {
    minHeight: UI.height,
    paddingHorizontal: 16,
    gap: UI.space,
    alignSelf: 'stretch',
  },
  menuItemText: {
    fontWeight: '500',
    color: GREY[800],
    flex: 1,
    fontSize: UI.body,
    lineHeight: 18,
    fontFamily: 'Pretendard',
    textAlign: 'left',
  },
  rowCentered: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  pointColor: {
    color: GREY[800],
    lineHeight: 18,
    fontFamily: 'Pretendard',
  },
  profileCard: {
    paddingBottom: 0,
    marginTop: UI.gap,
    marginBottom: UI.gap,
    marginHorizontal: UI.margin,
  },
  profileHeader: {
    marginBottom: 6,
    minHeight: 84,
    gap: UI.gap,
  },
  profileImage: {
    width: 60,
    borderRadius: 60,
    height: 60,
    backgroundColor: GREY[100],
  },
  profileIdentity: { flex: 1, minHeight: 84, justifyContent: 'flex-end' },
  usernameContainer: {
    minHeight: 32,
    alignItems: 'center',
    gap: UI.space,
    flexDirection: 'row',
  },
  relations: { flexDirection: 'row', flexWrap: 'wrap', gap: UI.space },
  relation: {
    minHeight: 32,
    minWidth: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: UI.space,
  },
  relationDivider: {
    width: 1,
    height: 12,
    backgroundColor: GREY[200],
    marginRight: UI.space,
  },
  relationLabel: { color: GREY[700], fontSize: UI.body },
  relationCount: { color: GREY[900], fontSize: UI.body, fontWeight: '700' },
  username: {
    flexShrink: 1,
    fontSize: UI.title,
    letterSpacing: 0.5,
    lineHeight: 24,
    color: GREY[900],
    textAlign: 'left',
    fontFamily: 'Pretendard',
    fontWeight: '600',
  },
  editIcon: {
    width: 18,
    borderRadius: 32,
    height: 18,
    color: '#fff',
  },
  horizontalDivider: {
    borderStyle: 'solid',
    borderColor: GREY[100],
    borderTopWidth: 0.8,
    height: 1,
    alignSelf: 'stretch',
  },
  pointRow: {
    minHeight: 56,
    paddingVertical: UI.space,
    gap: UI.space,
    justifyContent: 'space-between',
    alignSelf: 'stretch',
  },
  pointLabel: {
    gap: 6,
  },
  pointIcon: {
    width: 24,
    height: 24,
  },
  pointLabelText: {
    fontSize: UI.label,
    fontWeight: '500',
    textAlign: 'left',
  },
  pointValue: {
    flexShrink: 1,
    minWidth: 0,
    gap: 4,
  },
  pointValueText: {
    flexShrink: 1,
    fontSize: UI.body,
    textAlign: 'right',
    fontWeight: '600',
    lineHeight: 18,
  },
  chevronIcon: {
    width: 16,
    height: 16,
    color: GREY[500],
  },
});
