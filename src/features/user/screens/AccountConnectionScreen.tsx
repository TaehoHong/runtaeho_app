import { useAppTranslation } from '~/i18n';
/**
 * 연결 계정 관리 화면
 * Figma: #4_마이페이지_서비스_연결계정관리
 */

import React from 'react';
import {
  StyleSheet,
  TouchableOpacity,
  View,
  ActivityIndicator,
  ScrollView,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { TopScreenSafeAreaView } from '~/shared/components';
import { Text } from '~/shared/components/typography';
import { GREY, UI, cardStyle, headerTitleStyle } from '~/shared/styles';
import { AuthProviderType, getAuthProviderInfo, supportsSignIn } from '~/features/auth/models';
import { useAccountConnection } from '../hooks/useAccountConnection';
import { getConnectionButtonColor, AccountConnectionStatus } from '../models/UserAccount';
import { Ionicons } from '@expo/vector-icons';

/**
 * 연결 계정 관리 화면
 */
export const AccountConnectionScreen: React.FC = () => {
  const t = useAppTranslation();
  const router = useRouter();
  const {
    isConnecting,
    isDisconnecting,
    canDisconnect,
    getAccountByProvider,
    connectAccount,
    disconnectAccount,
  } = useAccountConnection();

  // 표시할 Provider 목록 (Apple, Google 순서)
  const providers = [AuthProviderType.APPLE, AuthProviderType.GOOGLE];

  return (
    <TopScreenSafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
          disabled={isConnecting || isDisconnecting}
        >
          <Ionicons name="chevron-back" size={24} color={GREY[900]} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('연결 계정 관리')}</Text>
        <View style={styles.headerRight} />
      </View>

      <ScrollView style={styles.content}>
        {/* 연결 계정 목록 섹션 */}
        <View style={styles.section}>
          <View style={styles.accountList}>
            {providers.map((provider) => {
              const account = getAccountByProvider(provider);
              const providerInfo = getAuthProviderInfo(provider);
              const isConnected = !!account;
              const canDisconnectThis = account ? canDisconnect(account.id) : false;

              return (
                <AccountItem
                  key={provider}
                  provider={provider}
                  providerName={providerInfo.displayName}
                  email={account?.email || null}
                  isConnected={isConnected}
                  canDisconnect={canDisconnectThis}
                  isLoading={isConnecting || isDisconnecting}
                  onConnect={() => connectAccount(provider)}
                  onDisconnect={() => account && disconnectAccount(account)}
                />
              );
            })}
          </View>
        </View>
      </ScrollView>
    </TopScreenSafeAreaView>
  );
};

/**
 * 개별 계정 아이템 컴포넌트
 */
interface AccountItemProps {
  provider: AuthProviderType;
  providerName: string;
  email: string | null;
  isConnected: boolean;
  canDisconnect: boolean;
  isLoading: boolean;
  onConnect: () => void;
  onDisconnect: () => void;
}

const AccountItem: React.FC<AccountItemProps> = ({
  provider,
  providerName,
  email,
  isConnected,
  canDisconnect,
  isLoading,
  onConnect,
  onDisconnect,
}) => {
  const t = useAppTranslation();
  const buttonColor = getConnectionButtonColor(
    isConnected ? AccountConnectionStatus.CONNECTED : AccountConnectionStatus.NONE,
  );
  const locked = isConnected && !canDisconnect;
  const unavailable = !isConnected && !supportsSignIn(provider, Platform.OS);
  const actionLabel = isConnected ? t('연결 해제') : t('연결하기');

  return (
    <View style={styles.accountItem}>
      <View style={styles.accountInfo}>
        <Text style={styles.accountProvider}>{providerName}</Text>
        {email && <Text style={styles.accountEmail}>{email}</Text>}
      </View>

      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={`${providerName} ${actionLabel}`}
        accessibilityState={{ disabled: locked || isLoading, busy: isLoading }}
        onPress={isConnected ? onDisconnect : onConnect}
        disabled={locked || isLoading}
      >
        <View
          style={[
            styles.buttonFace,
            { backgroundColor: locked || unavailable || isLoading ? GREY[100] : buttonColor },
          ]}
        >
          {isLoading ? (
            <ActivityIndicator size="small" color={GREY[600]} />
          ) : (
            <Text style={[styles.buttonText, locked && styles.buttonTextDisabled]}>
              {actionLabel}
            </Text>
          )}
        </View>
      </TouchableOpacity>
    </View>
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
  backButton: {
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  headerTitle: {
    ...headerTitleStyle,
  },
  headerRight: {
    width: 44,
  },
  content: {
    flex: 1,
  },
  section: {
    paddingHorizontal: UI.margin,
    paddingTop: UI.gap,
  },
  accountList: {
    gap: UI.gap,
  },
  accountItem: {
    ...cardStyle,
    gap: UI.space,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  accountInfo: {
    flex: 1,
  },
  accountProvider: {
    fontSize: UI.body,
    fontWeight: '500',
    color: GREY[900],
    fontFamily: 'Pretendard',
    marginBottom: UI.space,
  },
  accountEmail: {
    fontSize: UI.label,
    fontWeight: '400',
    color: GREY[600],
    fontFamily: 'Pretendard',
  },
  buttonFace: {
    minHeight: UI.height,
    paddingHorizontal: UI.space,
    borderRadius: UI.radius,
    minWidth: 89,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    fontSize: UI.body,
    fontWeight: '600',
    color: GREY[900],
    fontFamily: 'Pretendard',
  },
  buttonTextDisabled: {
    color: GREY[600],
  },
});
