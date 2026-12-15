import { t, useAppLanguage } from '~/i18n';
/**
 * useAccountConnection Hook
 *
 * 계정 연결/해제 로직을 관리하는 Custom Hook
 *
 * 책임:
 * - 계정 연결 가능 여부 확인
 * - 계정 연결 해제 가능 여부 확인
 * - OAuth 플로우 실행 및 계정 연결
 * - 계정 연결 해제
 * - 사용자 데이터 자동 갱신
 */

import { isAxiosError } from 'axios';
import { useCallback, useMemo, useState } from 'react';
import { Alert, Platform } from 'react-native';
import { useAuth } from '~/features/auth/hooks/useAuth';
import { AuthError, AuthErrorType } from '~/features/auth/models/AuthError';
import { AuthProviderType, getAuthProviderInfo, supportsSignIn } from '~/features/auth/models';
import { AuthStrategyFactory } from '~/features/auth/strategies/AuthStrategyFactory';
import { getSessionSnapshot, isSessionCurrent } from '~/features/auth/stores/authStore';
import { useScreenLifetime } from '~/shared/hooks/useScreenLifetime';
import { useUserStore } from '~/stores/user/userStore';
import { userService } from '../api/userApi';
import { userAccountDataDtoToUserAccount } from '../models/UserDataDto';
import type { UserAccount } from '../models/UserAccount';

/**
 * 계정 연결 Hook
 */
export const useAccountConnection = () => {
  useAppLanguage();
  const captureLifetime = useScreenLifetime();
  const { user, refreshUserData } = useAuth();
  const [isConnecting, setIsConnecting] = useState(false);
  const [isDisconnecting, setIsDisconnecting] = useState(false);

  /**
   * 연결된 계정 목록
   */
  const connectedAccounts = useMemo(() => {
    return user?.userAccounts.filter((acc) => acc.isConnected) || [];
  }, [user?.userAccounts]);

  /**
   * Provider별 계정 정보
   */
  const getAccountByProvider = useCallback(
    (provider: AuthProviderType): UserAccount | undefined => {
      return user?.userAccounts.find((acc) => acc.provider === provider && acc.isConnected);
    },
    [user?.userAccounts],
  );

  // 해제 후 이 기기의 로그인 화면에서 사용할 수 있는 계정이 남아야 한다.
  const canDisconnect = useCallback(
    (accountId: number): boolean =>
      connectedAccounts.some((account) => account.id === accountId) &&
      connectedAccounts.some(
        (account) => account.id !== accountId && supportsSignIn(account.provider, Platform.OS),
      ),
    [connectedAccounts],
  );

  /**
   * Provider가 이미 연결되어 있는지 확인
   */
  const isProviderConnected = useCallback(
    (provider: AuthProviderType): boolean => {
      return !!getAccountByProvider(provider);
    },
    [getAccountByProvider],
  );

  const connectAccount = useCallback(
    async (provider: AuthProviderType): Promise<void> => {
      if (!user) {
        Alert.alert(t('오류'), t('사용자 정보를 찾을 수 없습니다.'));
        return;
      }
      if (!supportsSignIn(provider, Platform.OS)) {
        Alert.alert(
          t('오류'),
          provider === AuthProviderType.APPLE
            ? t('Apple 계정 연결은 iOS에서만 지원됩니다.')
            : t('지원하지 않는 계정 유형입니다.'),
        );
        return;
      }

      const session = getSessionSnapshot();
      const isScreenCurrent = captureLifetime();
      const isCurrent = () => isScreenCurrent() && isSessionCurrent(session);
      if (session.userId !== user.id || !isCurrent()) return;

      const google = provider === AuthProviderType.GOOGLE;
      if (isProviderConnected(provider)) {
        Alert.alert(
          t('알림'),
          google
            ? t('이미 Google 계정이 연결되어 있습니다.')
            : t('이미 Apple 계정이 연결되어 있습니다.'),
        );
        return;
      }

      try {
        setIsConnecting(true);
        const strategy = AuthStrategyFactory.getStrategy(provider);
        const { authorizationCode } = await strategy.getAuthorizationCode();
        if (!isCurrent()) return;
        const account = await userService.connectAccount(
          user.id,
          provider,
          authorizationCode,
          session,
        );

        // 저장된 변경은 화면을 떠나거나 후속 조회에 실패해도 현재 계정에 반영한다.
        if (!isSessionCurrent(session)) return;
        useUserStore.getState().connectAccount(userAccountDataDtoToUserAccount(account));
        await refreshUserData();
        if (!isCurrent()) return;
        Alert.alert(
          t('성공'),
          google ? t('Google 계정이 연결되었습니다.') : t('Apple 계정이 연결되었습니다.'),
        );
      } catch (error) {
        if (!isCurrent() || (error instanceof AuthError && error.type === AuthErrorType.CANCELLED))
          return;
        const response = isAxiosError<{ code?: string }>(error) ? error.response : undefined;
        if (response?.status === 409 && response.data?.code === 'ACCOUNT_ALREADY_IN_USE') {
          Alert.alert(t('오류'), t('다른 사용자가 이미 사용 중인 계정입니다.'));
        } else {
          Alert.alert(
            t('오류'),
            google
              ? t('Google 계정 연결에 실패했습니다. 다시 시도해주세요.')
              : t('Apple 계정 연결에 실패했습니다. 다시 시도해주세요.'),
          );
        }
      } finally {
        setIsConnecting(false);
      }
    },
    [user, isProviderConnected, refreshUserData, captureLifetime],
  );

  /**
   * 계정 연결 해제
   */
  const disconnectAccount = useCallback(
    async (account: UserAccount): Promise<void> => {
      if (!user) {
        Alert.alert(t('오류'), t('사용자 정보를 찾을 수 없습니다.'));
        return;
      }

      const session = getSessionSnapshot();
      const isScreenCurrent = captureLifetime();
      const isCurrent = () => isScreenCurrent() && isSessionCurrent(session);
      if (session.userId !== user.id || !isCurrent()) return;

      // 마지막 계정인지 확인
      if (!canDisconnect(account.id)) {
        Alert.alert(
          t('연결 해제 불가'),
          t('최소 1개의 계정 연결을 유지해야 합니다.\n다른 계정을 먼저 연결한 후 해제해주세요.'),
          [{ text: t('확인') }],
        );
        return;
      }

      const providerInfo = getAuthProviderInfo(account.provider);

      // 확인 다이얼로그
      Alert.alert(
        t('계정 연결 해제'),
        t('{{value0}} 계정 연결을 해제하시겠습니까?\n연결 해제 후에도 다시 연결할 수 있습니다.', {
          value0: providerInfo.displayName,
        }),
        [
          { text: t('취소'), style: 'cancel' },
          {
            text: t('해제'),
            style: 'destructive',
            onPress: async () => {
              if (!isCurrent()) return;
              try {
                setIsDisconnecting(true);
                await userService.disconnectAccount(account.id, session);
                if (!isSessionCurrent(session)) return;
                const store = useUserStore.getState();
                if (
                  store.currentUser?.userAccounts.some(
                    (item) => item.id === account.id && item.provider === account.provider,
                  )
                ) {
                  store.disconnectAccount(account.provider);
                }
                await refreshUserData();
                if (!isCurrent()) return;
                Alert.alert(
                  t('성공'),
                  t('{{value0}} 계정 연결이 해제되었습니다.', { value0: providerInfo.displayName }),
                );
              } catch (error) {
                if (!isCurrent()) return;
                const code = isAxiosError<{ code?: string }>(error)
                  ? error.response?.data?.code
                  : undefined;
                if (code === 'LAST_ACCOUNT_CANNOT_DISCONNECT') {
                  Alert.alert(t('오류'), t('마지막 계정은 해제할 수 없습니다.'));
                } else if (code === 'ACCOUNT_NOT_FOUND') {
                  Alert.alert(t('오류'), t('연결된 계정을 찾을 수 없습니다.'));
                } else {
                  Alert.alert(t('오류'), t('계정 연결 해제에 실패했습니다. 다시 시도해주세요.'));
                }
              } finally {
                setIsDisconnecting(false);
              }
            },
          },
        ],
      );
    },
    [user, canDisconnect, refreshUserData, captureLifetime],
  );

  return {
    // State
    connectedAccounts,
    isConnecting,
    isDisconnecting,

    // Computed
    canDisconnect,
    isProviderConnected,
    getAccountByProvider,

    // Actions
    connectAccount,
    disconnectAccount,
  };
};
