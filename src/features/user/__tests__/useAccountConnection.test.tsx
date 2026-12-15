import { act, renderHook } from '@testing-library/react-native';
import { Alert, Platform } from 'react-native';
import { useUserStore } from '~/stores/user/userStore';
import { AuthError } from '~/features/auth/models/AuthError';
import { AuthProviderType } from '~/features/auth/models';
import { appleAuth } from '@invertase/react-native-apple-authentication';
import { useAccountConnection } from '~/features/user/hooks/useAccountConnection';
import { createUser } from '~/features/user/models/User';
import { createUserAccount } from '~/features/user/models/UserAccount';

jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
}));

const mockRefreshUserData = jest.fn();
const mockGoogleConfigure = jest.fn();
const mockGoogleGetAuthorizationCode = jest.fn();
const mockConnectAccountApi = jest.fn();
const mockDisconnectAccountApi = jest.fn();

jest.mock('~/features/auth/strategies/GoogleAuthStrategy', () => ({
  GoogleAuthStrategy: jest.fn().mockImplementation(() => ({
    configure: (...args: unknown[]) => mockGoogleConfigure(...args),
    getAuthorizationCode: (...args: unknown[]) => mockGoogleGetAuthorizationCode(...args),
  })),
}));

jest.mock('@invertase/react-native-apple-authentication', () => ({
  appleAuth: {
    Operation: { LOGIN: 'LOGIN' },
    Scope: { EMAIL: 'EMAIL', FULL_NAME: 'FULL_NAME' },
    Error: { CANCELED: 'ERR_CANCELED' },
    performRequest: jest.fn(),
  },
}));

jest.mock('~/features/user/api/userApi', () => ({
  userService: {
    getUserData: (...args: unknown[]) => mockRefreshUserData(...args),
    connectAccount: (...args: unknown[]) => mockConnectAccountApi(...args),
    disconnectAccount: (...args: unknown[]) => mockDisconnectAccountApi(...args),
  },
}));

describe('useAccountConnection', () => {
  let alertSpy: jest.SpyInstance;

  const buildUser = (accounts: ReturnType<typeof createUserAccount>[]) =>
    createUser({
      id: 1,
      nickname: 'Runner',
      userAccounts: accounts,
    });

  const createConnectedAccount = (params: {
    id: number;
    provider: AuthProviderType;
    email: string;
  }) =>
    createUserAccount({
      id: params.id,
      provider: params.provider,
      isConnected: true,
      email: params.email,
    });

  beforeEach(() => {
    jest.clearAllMocks();
    mockRefreshUserData.mockRejectedValue(new Error('Read failed after account update'));
    alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});

    useUserStore.setState({
      currentUser: buildUser([
        createConnectedAccount({
          id: 11,
          provider: AuthProviderType.APPLE,
          email: 'runner@apple.com',
        }),
      ]),
    });
  });

  afterEach(() => {
    alertSpy.mockRestore();
  });

  it('prevents disconnect when only one connected account exists', () => {
    useUserStore.setState({
      currentUser: buildUser([
        createConnectedAccount({
          id: 11,
          provider: AuthProviderType.GOOGLE,
          email: 'runner@test.com',
        }),
      ]),
    });

    const { result } = renderHook(() => useAccountConnection());

    expect(result.current.canDisconnect(11)).toBe(false);
  });

  it.each(['ios', 'android'] as const)('keeps a usable sign-in on %s', (platform) => {
    const original = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: platform });
    try {
      useUserStore.setState({
        currentUser: buildUser([
          createConnectedAccount({
            id: 11,
            provider: AuthProviderType.GOOGLE,
            email: 'runner@test.com',
          }),
          createConnectedAccount({
            id: 12,
            provider: AuthProviderType.APPLE,
            email: 'runner@apple.com',
          }),
        ]),
      });

      const { result } = renderHook(() => useAccountConnection());

      expect(result.current.canDisconnect(11)).toBe(platform === 'ios');
      expect(result.current.canDisconnect(12)).toBe(true);
    } finally {
      Object.defineProperty(Platform, 'OS', { value: original });
    }
  });

  it('USER-CONN-001 connects Google account successfully and refreshes user data', async () => {
    mockGoogleGetAuthorizationCode.mockResolvedValue({
      authorizationCode: 'google-auth-code',
    });
    mockConnectAccountApi.mockResolvedValue({
      id: 21,
      accountType: 'GOOGLE',
      email: 'linked@test.com',
    });

    const { result } = renderHook(() => useAccountConnection());

    await act(async () => {
      await result.current.connectAccount(AuthProviderType.GOOGLE);
    });

    expect(mockGoogleGetAuthorizationCode).toHaveBeenCalledTimes(1);
    expect(mockConnectAccountApi).toHaveBeenCalledWith(
      1,
      'GOOGLE',
      'google-auth-code',
      expect.objectContaining({ userId: 1 }),
    );
    expect(useUserStore.getState().currentUser?.userAccounts).toContainEqual(
      expect.objectContaining({ id: 21, isConnected: true, email: 'linked@test.com' }),
    );
    expect(mockRefreshUserData).toHaveBeenCalledTimes(1);
  });

  it.each(['unmount', 'replacement'] as const)(
    'ignores an SDK result after %s',
    async (boundary) => {
      const { result, unmount } = renderHook(() => useAccountConnection());
      let finish!: (value: { authorizationCode: string }) => void;
      mockGoogleGetAuthorizationCode.mockReturnValueOnce(
        new Promise((resolve) => {
          finish = resolve;
        }),
      );
      let connecting!: Promise<void>;
      act(() => {
        connecting = result.current.connectAccount(AuthProviderType.GOOGLE);
      });
      if (boundary === 'unmount') unmount();
      else
        act(() => {
          useUserStore.setState({ currentUser: createUser({ id: 2, nickname: 'B' }) });
        });
      await act(async () => {
        finish({ authorizationCode: 'old-code' });
        await connecting;
      });
      expect(mockConnectAccountApi).not.toHaveBeenCalled();
      expect(alertSpy).not.toHaveBeenCalled();
    },
  );

  it('suppresses the success alert after refresh signs out the user', async () => {
    mockGoogleGetAuthorizationCode.mockResolvedValueOnce({ authorizationCode: 'code' });
    mockConnectAccountApi.mockResolvedValueOnce({
      id: 21,
      accountType: 'GOOGLE',
      email: 'linked@test.com',
    });
    mockRefreshUserData.mockImplementationOnce(async () =>
      useUserStore.setState({ currentUser: null }),
    );
    const { result } = renderHook(() => useAccountConnection());
    await act(async () => {
      await result.current.connectAccount(AuthProviderType.GOOGLE);
    });
    expect(mockRefreshUserData).toHaveBeenCalled();
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('USER-CONN-002 shows alert and skips API when Google provider is already connected', async () => {
    useUserStore.setState({
      currentUser: buildUser([
        createConnectedAccount({
          id: 11,
          provider: AuthProviderType.GOOGLE,
          email: 'runner@test.com',
        }),
        createConnectedAccount({
          id: 12,
          provider: AuthProviderType.APPLE,
          email: 'runner@apple.com',
        }),
      ]),
    });

    const { result } = renderHook(() => useAccountConnection());

    await act(async () => {
      await result.current.connectAccount(AuthProviderType.GOOGLE);
    });

    expect(alertSpy).toHaveBeenCalledWith('알림', '이미 Google 계정이 연결되어 있습니다.');
    expect(mockGoogleConfigure).not.toHaveBeenCalled();
    expect(mockGoogleGetAuthorizationCode).not.toHaveBeenCalled();
    expect(mockConnectAccountApi).not.toHaveBeenCalled();
  });

  it('USER-CONN-002 silently exits when Google auth is cancelled', async () => {
    mockGoogleGetAuthorizationCode.mockRejectedValue(AuthError.cancelled());

    const { result } = renderHook(() => useAccountConnection());

    await act(async () => {
      await result.current.connectAccount(AuthProviderType.GOOGLE);
    });

    expect(mockConnectAccountApi).not.toHaveBeenCalled();
    expect(mockRefreshUserData).not.toHaveBeenCalled();
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('USER-CONN-003 blocks disconnect when only one account is connected', async () => {
    useUserStore.setState({
      currentUser: buildUser([
        createConnectedAccount({
          id: 11,
          provider: AuthProviderType.GOOGLE,
          email: 'runner@test.com',
        }),
      ]),
    });

    const account = createConnectedAccount({
      id: 11,
      provider: AuthProviderType.GOOGLE,
      email: 'runner@test.com',
    });

    const { result } = renderHook(() => useAccountConnection());

    await act(async () => {
      await result.current.disconnectAccount(account);
    });

    expect(alertSpy).toHaveBeenCalledWith(
      '연결 해제 불가',
      expect.stringContaining('최소 1개의 계정 연결을 유지해야 합니다.'),
      [{ text: '확인' }]
    );
    expect(mockDisconnectAccountApi).not.toHaveBeenCalled();
  });

  it('USER-CONN-003 disconnects account after confirmation when multiple accounts are connected', async () => {
    useUserStore.setState({
      currentUser: buildUser([
        createConnectedAccount({
          id: 11,
          provider: AuthProviderType.GOOGLE,
          email: 'runner@test.com',
        }),
        createConnectedAccount({
          id: 12,
          provider: AuthProviderType.APPLE,
          email: 'runner@apple.com',
        }),
      ]),
    });
    mockDisconnectAccountApi.mockResolvedValue(undefined);

    const account = createConnectedAccount({
      id: 11,
      provider: AuthProviderType.GOOGLE,
      email: 'runner@test.com',
    });

    const { result } = renderHook(() => useAccountConnection());

    await act(async () => {
      await result.current.disconnectAccount(account);
    });

    const actions = alertSpy.mock.calls[0][2] as
      { text: string; onPress?: () => Promise<void> | void }[] | undefined;
    const disconnectAction = actions?.find((action) => action.text === '해제');

    expect(disconnectAction).toBeDefined();

    await act(async () => {
      await disconnectAction?.onPress?.();
    });

    expect(mockDisconnectAccountApi).toHaveBeenCalledWith(
      11,
      expect.objectContaining({ userId: 1 }),
    );
    expect(useUserStore.getState().currentUser?.userAccounts.filter((a) => a.isConnected)).toEqual([
      expect.objectContaining({ id: 12 }),
    ]);
    expect(mockRefreshUserData).toHaveBeenCalled();
  });

  it('ignores a prior session disconnect confirmation', async () => {
    const google = createConnectedAccount({
      id: 11,
      provider: AuthProviderType.GOOGLE,
      email: 'a@test.com',
    });
    const apple = createConnectedAccount({
      id: 12,
      provider: AuthProviderType.APPLE,
      email: 'other@test.com',
    });
    useUserStore.setState({ currentUser: buildUser([google, apple]) });
    const { result } = renderHook(() => useAccountConnection());
    await act(async () => {
      await result.current.disconnectAccount(google);
    });
    const confirm = jest
      .mocked(Alert.alert)
      .mock.calls[0]?.[2]?.find((button) => button.text === '해제');
    expect(confirm).toBeDefined();
    act(() => {
      useUserStore.setState({ currentUser: createUser({ id: 2, nickname: 'B' }) });
    });
    await act(async () => {
      await confirm?.onPress?.();
    });
    expect(mockDisconnectAccountApi).not.toHaveBeenCalled();
  });

  it('shows error alert when user context is missing during connect and disconnect', async () => {
    useUserStore.setState({
      currentUser: null,
    });

    const { result } = renderHook(() => useAccountConnection());

    await act(async () => {
      await result.current.connectAccount(AuthProviderType.GOOGLE);
      await result.current.disconnectAccount(
        createConnectedAccount({
          id: 11,
          provider: AuthProviderType.GOOGLE,
          email: 'runner@test.com',
        })
      );
    });

    expect(alertSpy).toHaveBeenCalledWith('오류', '사용자 정보를 찾을 수 없습니다.');
    expect(mockConnectAccountApi).not.toHaveBeenCalled();
    expect(mockDisconnectAccountApi).not.toHaveBeenCalled();
  });

  it('handles google API conflict errors with dedicated alerts', async () => {
    mockGoogleGetAuthorizationCode.mockResolvedValue({
      authorizationCode: 'google-auth-code',
    });
    mockConnectAccountApi.mockRejectedValueOnce({
      isAxiosError: true,
      code: 'ERR_BAD_REQUEST',
      response: { status: 409, data: { code: 'ACCOUNT_ALREADY_IN_USE' } },
    });

    const { result } = renderHook(() => useAccountConnection());

    await act(async () => {
      await result.current.connectAccount(AuthProviderType.GOOGLE);
    });

    expect(alertSpy).toHaveBeenCalledWith('오류', '다른 사용자가 이미 사용 중인 계정입니다.');
  });

  it('connects Apple account successfully', async () => {
    useUserStore.setState({
      currentUser: buildUser([
        createConnectedAccount({
          id: 11,
          provider: AuthProviderType.GOOGLE,
          email: 'runner@test.com',
        }),
      ]),
    });
    (appleAuth.performRequest as jest.Mock).mockResolvedValue({
      authorizationCode: 'apple-auth-code',
    });
    mockConnectAccountApi.mockResolvedValue({
      id: 21,
      accountType: 'APPLE',
      email: 'linked@test.com',
    });

    const { result } = renderHook(() => useAccountConnection());

    await act(async () => {
      await result.current.connectAccount(AuthProviderType.APPLE);
    });

    expect(mockConnectAccountApi).toHaveBeenCalledWith(
      1,
      'APPLE',
      'apple-auth-code',
      expect.objectContaining({ userId: 1 }),
    );
    expect(mockRefreshUserData).toHaveBeenCalled();
  });

  it('skips Apple connect flow when provider already connected', async () => {
    const { result } = renderHook(() => useAccountConnection());

    await act(async () => {
      await result.current.connectAccount(AuthProviderType.APPLE);
    });

    expect(alertSpy).toHaveBeenCalledWith('알림', '이미 Apple 계정이 연결되어 있습니다.');
    expect(appleAuth.performRequest).not.toHaveBeenCalled();
  });

  it('USER-CONN-002 silently exits when Apple connect is cancelled', async () => {
    useUserStore.setState({
      currentUser: buildUser([
        createConnectedAccount({
          id: 11,
          provider: AuthProviderType.GOOGLE,
          email: 'runner@test.com',
        }),
      ]),
    });
    (appleAuth.performRequest as jest.Mock).mockRejectedValue({ code: 'ERR_CANCELED' });

    const { result } = renderHook(() => useAccountConnection());

    await act(async () => {
      await result.current.connectAccount(AuthProviderType.APPLE);
    });

    expect(mockConnectAccountApi).not.toHaveBeenCalled();
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('shows unsupported provider alert for unknown provider values', async () => {
    const { result } = renderHook(() => useAccountConnection());

    await act(async () => {
      await result.current.connectAccount('UNKNOWN' as AuthProviderType);
    });

    expect(alertSpy).toHaveBeenCalledWith('오류', '지원하지 않는 계정 유형입니다.');
  });

  it('shows account-not-found alert when disconnect API returns account missing code', async () => {
    useUserStore.setState({
      currentUser: buildUser([
        createConnectedAccount({
          id: 11,
          provider: AuthProviderType.GOOGLE,
          email: 'runner@test.com',
        }),
        createConnectedAccount({
          id: 12,
          provider: AuthProviderType.APPLE,
          email: 'runner@apple.com',
        }),
      ]),
    });
    mockDisconnectAccountApi.mockRejectedValue({
      isAxiosError:true, response: { data: { code: 'ACCOUNT_NOT_FOUND' } },
    });

    const account = createConnectedAccount({
      id: 11,
      provider: AuthProviderType.GOOGLE,
      email: 'runner@test.com',
    });
    const { result } = renderHook(() => useAccountConnection());

    await act(async () => {
      await result.current.disconnectAccount(account);
    });

    const actions = alertSpy.mock.calls[0]?.[2] as
      | { text: string; onPress?: () => Promise<void> | void }[]
      | undefined;
    const disconnectAction = actions?.find((action) => action.text === '해제');

    await act(async () => {
      await disconnectAction?.onPress?.();
    });

    expect(alertSpy).toHaveBeenCalledWith('오류', '연결된 계정을 찾을 수 없습니다.');
  });
});
