import { useAuthStore } from '~/features/auth/stores/authStore';
import { Alert } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';
import { useAuthSignIn } from '~/features/auth/hooks/useAuthSignIn';
import { AuthError } from '~/features/auth/models/AuthError';
import { AuthProviderType } from '~/features/auth/models/AuthType';
import { authApiService } from '../api/authApi';

const mockCompleteLogin = jest.fn();
const mockGetStrategy = jest.fn();

jest.mock('~/features/auth/hooks/useAuth', () => ({
  useAuth: () => ({
    completeLogin: mockCompleteLogin,
  }),
}));

jest.mock('~/features/auth/strategies/AuthStrategyFactory', () => ({
  AuthStrategyFactory: {
    getStrategy: (...args: unknown[]) => mockGetStrategy(...args),
  },
}));

describe('useAuthSignIn', () => {
  const getTokenMock = jest.fn();
  const getAuthorizationCodeMock = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());

    jest.spyOn(authApiService, 'getOAuthToken').mockImplementation(getTokenMock);

    mockGetStrategy.mockReturnValue({
      configure: jest.fn(),
      isAvailable: () => true,
      getAuthorizationCode: getAuthorizationCodeMock,
    });

    getAuthorizationCodeMock.mockResolvedValue({
      authorizationCode: 'oauth-code',
      email: 'runner@test.com',
    });
    getTokenMock.mockResolvedValue({
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('opens the same app session for email and blocks overlapping sign-in', async () => {
    let resolveTokens!: (tokens: Awaited<ReturnType<typeof authApiService.getTestLoginToken>>) => void;
    const emailRequest = jest.spyOn(authApiService, 'getTestLoginToken').mockImplementation(
      () => new Promise((resolve) => { resolveTokens = resolve; }),
    );
    const { result } = renderHook(() => useAuthSignIn());

    let login!: Promise<void>;
    await act(async () => {
      login = result.current.signInWithEmail('runner-a@example.test', 'fixture-password');
      await result.current.signInWithGoogle();
    });
    expect(result.current.pendingProvider).toBe('email');
    expect(emailRequest).toHaveBeenCalledWith('runner-a@example.test', 'fixture-password');
    expect(mockGetStrategy).not.toHaveBeenCalled();

    await act(async () => {
      resolveTokens({ userId: 21, accessToken: 'access-token', refreshToken: 'refresh-token' });
      await login;
    });
    expect(mockCompleteLogin).toHaveBeenCalledWith('access-token', 'refresh-token', {
      attempt: expect.any(Number), generation: expect.any(Number),
    });
    expect(result.current.isLoading).toBe(false);
  });

  it('reports invalid email credentials without establishing a session', async () => {
    jest.spyOn(authApiService, 'getTestLoginToken').mockRejectedValue({
      isAxiosError: true,
      response: { status: 401, data: { code: 'INVALID_TEST_LOGIN' } },
    });
    const { result } = renderHook(() => useAuthSignIn());

    await act(async () => {
      await result.current.signInWithEmail('runner-a@example.test', 'invalid');
    });

    expect(Alert.alert).toHaveBeenCalledWith('로그인 실패', '이메일 또는 비밀번호를 확인해주세요.');
    expect(mockCompleteLogin).not.toHaveBeenCalled();
  });

  it('AUTH-SIGNIN-001 completes Google sign-in and clears loading state', async () => {
    const { result } = renderHook(() => useAuthSignIn());

    await act(async () => {
      await result.current.signInWithGoogle();
    });

    expect(mockGetStrategy).toHaveBeenCalledWith(AuthProviderType.GOOGLE);
    expect(getTokenMock).toHaveBeenCalledWith(AuthProviderType.GOOGLE, 'oauth-code');
    expect(mockCompleteLogin).toHaveBeenCalledWith('access-token', 'refresh-token', { attempt: expect.any(Number), generation: expect.any(Number) });
    expect(result.current.isLoading).toBe(false);
  });

  it.each([
    [undefined, '네트워크 오류', '인터넷 연결을 확인하고 다시 시도해주세요.'],
    [
      { status: 500, data: { code: 'INTERNAL_SERVER_ERROR' } },
      '로그인 실패',
      '서버 오류가 발생했습니다. 잠시 후 다시 시도해주세요.',
    ],
    [
      { status: 409, data: { code: 'ACCOUNT_ALREADY_IN_USE' } },
      '로그인 실패',
      '다른 사용자가 이미 사용 중인 계정입니다.',
    ],
  ] as const)(
    'reports a distinct token exchange failure for %j',
    async (response, title, message) => {
      getTokenMock.mockRejectedValueOnce({ isAxiosError: true, response });
      const { result } = renderHook(() => useAuthSignIn());
      await act(async () => {
        await result.current.signInWithGoogle();
      });
      expect(jest.mocked(Alert.alert).mock.calls[0]?.slice(0, 2)).toEqual([title, message]);
      expect(mockCompleteLogin).not.toHaveBeenCalled();
    },
  );

  it('AUTH-SIGNIN-002 shows no alert when login is cancelled', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    useAuthStore.setState({ isLoggedIn: true, accessToken: 'existing-a', refreshToken: 'refresh-a' });
    const generation = useAuthStore.getState().sessionGeneration;
    getAuthorizationCodeMock.mockRejectedValue(AuthError.cancelled());
    const { result } = renderHook(() => useAuthSignIn());

    await act(async () => {
      await result.current.signInWithGoogle();
    });

    expect(mockCompleteLogin).not.toHaveBeenCalled();
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
    expect(useAuthStore.getState().accessToken).toBe('existing-a');
    expect(useAuthStore.getState().sessionGeneration).toBe(generation);
    expect(result.current.isLoading).toBe(false);
  });

  it('AUTH-SIGNIN-003 shows alert when auth provider is unavailable', async () => {
    mockGetStrategy.mockReturnValue({
      configure: jest.fn(),
      isAvailable: () => false,
      getAuthorizationCode: getAuthorizationCodeMock,
    });

    const { result } = renderHook(() => useAuthSignIn());

    await act(async () => {
      await result.current.signInWithApple();
    });

    expect(Alert.alert).toHaveBeenCalled();
    expect(mockCompleteLogin).not.toHaveBeenCalled();
  });

  it('ignores an older OAuth completion when a newer attempt has started', async () => {
    let releaseOld!: (value: { authorizationCode: string }) => void;
    getAuthorizationCodeMock.mockReturnValueOnce(new Promise(resolve => { releaseOld = resolve; }));
    const first = renderHook(() => useAuthSignIn());
    const second = renderHook(() => useAuthSignIn());
    let oldLogin!: Promise<void>;
    await act(async () => {
      oldLogin = first.result.current.signInWithGoogle();
      await Promise.resolve();
    });
    await act(async () => { await second.result.current.signInWithGoogle(); });
    await act(async () => { releaseOld({ authorizationCode: 'old-code' }); await oldLogin; });
    expect(getTokenMock).toHaveBeenCalledTimes(1);
    expect(getTokenMock).toHaveBeenCalledWith(AuthProviderType.GOOGLE, 'oauth-code');
    expect(mockCompleteLogin).toHaveBeenCalledTimes(1);
  });

  it('retains the selected provider while OAuth is pending and clears it after cancellation', async () => {
    let cancel!: (error: AuthError) => void;
    getAuthorizationCodeMock.mockReturnValueOnce(new Promise((_, reject) => { cancel = reject; }));
    const { result } = renderHook(() => useAuthSignIn());
    let login!: Promise<void>;
    await act(async () => { login = result.current.signInWithApple(); });
    expect(result.current.isLoading).toBe(true);
    expect(result.current.pendingProvider).toBe(AuthProviderType.APPLE);
    await act(async () => { cancel(AuthError.cancelled()); await login; });
    expect(result.current.pendingProvider).toBeNull();
    expect(result.current.isLoading).toBe(false);
    expect(Alert.alert).not.toHaveBeenCalled();
  });

});
