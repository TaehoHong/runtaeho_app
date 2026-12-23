import { t, useAppLanguage } from '~/i18n';
import { useState, useRef } from 'react';
import { useAuthStore, isLoginAttemptCurrent, type LoginAttempt } from '../stores/authStore';
import { waitForLogout } from '~/services/AppResetService';
import { waitForAuthSessionHydration } from '~/services/authSessionHydration';
import { SessionSupersededError } from '~/utils/storage/errors';
import { Alert } from 'react-native';
import { AuthMessages } from '../constants/AuthMessages';
import { AuthError, AuthErrorType } from '../models/AuthError';
import { AuthProviderType } from '../models/AuthType';
import type { TokenDto } from '../models/UserAuthData';
import { AuthenticationService } from '../services/AuthenticationService';
import { AuthStrategyFactory } from '../strategies/AuthStrategyFactory';
import { useAuth } from './useAuth';

type SignInMethod = AuthProviderType | 'email';

/**
 * 로그인 처리를 위한 커스텀 Hook
 *
 * 현업 표준 패턴:
 * - AuthViewModel 대신 useAuth hook 사용
 * - Service Layer 직접 호출
 * - React Hook 기반 상태 관리
 */
export const useAuthSignIn = () => {
  useAppLanguage();
  const [pendingProvider, setPendingProvider] = useState<SignInMethod | null>(null);
  const isLoading = pendingProvider !== null;
  const inFlight = useRef(false);
  const { completeLogin } = useAuth();
  const authService = AuthenticationService.shared;

  /**
   * AuthError 타입별 처리 함수
   */
  const handleAuthError = (provider: SignInMethod, error: AuthError): void => {
    switch (error.type) {
      case AuthErrorType.CANCELLED:
        // 사용자 취소 - Alert 표시 안 함
        console.log(`ℹ️ [LOGIN] ${provider} 로그인 취소`);
        break;

      case AuthErrorType.IN_PROGRESS:
        // 이미 진행 중
        Alert.alert(t('알림'), t('이미 로그인이 진행 중입니다.'));
        break;

      case AuthErrorType.UNAVAILABLE:
        // 사용 불가능
        Alert.alert(t('오류'), error.message);
        break;

      case AuthErrorType.NO_AUTH_CODE:
        // 인증 코드 없음
        Alert.alert(AuthMessages.LOGIN_FAILED, t('인증 코드를 받지 못했습니다.'));
        break;

      case AuthErrorType.NETWORK_ERROR:
        // 네트워크 오류 - 재시도 버튼 제공
        Alert.alert(t('네트워크 오류'), t('인터넷 연결을 확인하고 다시 시도해주세요.'), [
          { text: t('확인'), style: 'cancel' },
        ]);
        break;

      case AuthErrorType.ACCOUNT_ALREADY_IN_USE:
        Alert.alert(AuthMessages.LOGIN_FAILED, t('다른 사용자가 이미 사용 중인 계정입니다.'));
        break;
      case AuthErrorType.INVALID_TEST_LOGIN:
        Alert.alert(AuthMessages.LOGIN_FAILED, t('이메일 또는 비밀번호를 확인해주세요.'));
        break;
      case AuthErrorType.SERVER_ERROR:
        Alert.alert(
          AuthMessages.LOGIN_FAILED,
          t('서버 오류가 발생했습니다. 잠시 후 다시 시도해주세요.'),
        );
        break;
      case AuthErrorType.TOKEN_EXCHANGE_FAILED:
        Alert.alert(AuthMessages.LOGIN_FAILED, AuthMessages.LOGIN_ERROR);
        break;
      case AuthErrorType.UNKNOWN:
      default:
        // 기타 오류
        Alert.alert(AuthMessages.LOGIN_FAILED, error.message);
        break;
    }
  };

  /**
   * 공통 로그인 처리 함수
   *
   * JWT 토큰 획득 → completeLogin() 호출
   * 라우팅은 AuthProvider가 자동 처리 (약관 동의 체크 포함)
   */
  const handleSignIn = async (
    provider: SignInMethod,
    getToken: (attempt: LoginAttempt) => Promise<TokenDto>,
  ): Promise<void> => {
    if (inFlight.current) return;
    inFlight.current = true;

    console.log(`🔐 [LOGIN] ${provider} 로그인 시도`);
    setPendingProvider(provider);

    try {
      await waitForLogout();
      await waitForAuthSessionHydration();
      const attempt = useAuthStore.getState().beginLoginAttempt();
      const tokenDto = await getToken(attempt);

      if (!isLoginAttemptCurrent(attempt)) throw new SessionSupersededError();

      await completeLogin(tokenDto.accessToken, tokenDto.refreshToken, attempt);

      // 4. 성공 로그 (라우팅은 AuthProvider가 자동 처리)
      console.log(`✅ [LOGIN] ${provider} 로그인 완료 (AuthProvider가 라우팅 처리)`);
    } catch (error: any) {
      if (error instanceof SessionSupersededError) return;
      if (!(error instanceof AuthError && error.type === AuthErrorType.CANCELLED)) {
        console.error(`[Auth] sign-in failed`, {
          provider,
          category: error instanceof AuthError ? error.type : 'unknown',
        });
      }

      // AuthError 타입별 처리
      if (error instanceof AuthError) {
        handleAuthError(provider, error);
      } else {
        const message = provider === 'email' ? AuthMessages.LOGIN_ERROR : error.message;
        Alert.alert(AuthMessages.LOGIN_FAILED, message || AuthMessages.UNKNOWN_ERROR);
      }
    } finally {
      inFlight.current = false;
      setPendingProvider(null);
    }
  };

  const signInWithOAuth = (provider: AuthProviderType) =>
    handleSignIn(provider, async (attempt) => {
      const strategy = AuthStrategyFactory.getStrategy(provider);
      if (!strategy.isAvailable()) {
        throw AuthError.unavailable(`${provider} Sign-In not available`);
      }
      const { authorizationCode } = await strategy.getAuthorizationCode();
      if (!isLoginAttemptCurrent(attempt)) throw new SessionSupersededError();
      return authService.getToken(provider, authorizationCode);
    });

  return {
    isLoading,
    pendingProvider,
    signInWithGoogle: () => signInWithOAuth(AuthProviderType.GOOGLE),
    signInWithApple: () => signInWithOAuth(AuthProviderType.APPLE),
    signInWithEmail: (email: string, password: string) =>
      handleSignIn('email', () => authService.getTestLoginToken(email, password)),
  };
};
