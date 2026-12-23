import React from 'react';
import { fireEvent, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { AuthProviderType } from '~/features/auth/models/AuthType';
import { LoginScreen } from '~/features/auth/screens/LoginScreen';
import { renderWithProviders } from '~/test-utils/renderWithProviders';
import { resetAllStores } from '~/test-utils/resetState';

jest.mock('~/features/character/components/SpumCharacterSurface', () => ({
  SpumCharacterSurface: (props: object) => {
    const { View } = require('react-native');
    return <View testID="login-runner" {...props} />;
  },
}));

const mockUseAuthSignIn = jest.fn();
const mockUseAutoUpdate = jest.fn();
let mockNativeApplicationId = 'com.runtaeho.runtaeho.dev';

jest.mock('expo-application', () => ({
  get applicationId() {
    return mockNativeApplicationId;
  },
}));

jest.mock('~/features/auth/hooks/useAuthSignIn', () => ({
  useAuthSignIn: () => mockUseAuthSignIn(),
}));

jest.mock('~/features/updates', () => ({
  useAutoUpdate: (options: unknown) => mockUseAutoUpdate(options),
  UpdateOverlay: () => null,
}));

describe('Login view', () => {
  const originalConfig = Constants.expoConfig;

  beforeEach(() => {
    resetAllStores();

    mockUseAuthSignIn.mockReturnValue({
      isLoading: false,
      signInWithGoogle: jest.fn(),
      signInWithApple: jest.fn(),
    });

    mockUseAutoUpdate.mockReturnValue({
      status: 'done',
      progress: 100,
      error: null,
      retryCount: 0,
      maxRetries: 3,
      retry: jest.fn(),
      skip: jest.fn(),
    });
  });

  afterEach(() => {
    Object.defineProperty(Constants, 'expoConfig', { configurable: true, value: originalConfig });
    mockNativeApplicationId = 'com.runtaeho.runtaeho.dev';
  });

  it.each(['develop'])('submits test credentials in a %s build', (env) => {
    Object.defineProperty(Constants, 'expoConfig', {
      configurable: true,
      value: { scheme: 'runtaeho-dev', extra: { env } },
    });
    const signInWithEmail = jest.fn().mockResolvedValue(undefined);
    mockUseAuthSignIn.mockReturnValue({ ...mockUseAuthSignIn(), signInWithEmail });
    renderWithProviders(<LoginScreen />);

    fireEvent.press(screen.getByRole('button', { name: '이메일로 로그인' }));
    expect(screen.getByRole('button', { name: '로그인' })).toBeDisabled();
    fireEvent.changeText(screen.getByLabelText('이메일'), ' runner-a@example.test ');
    expect(screen.getByLabelText('비밀번호').props.secureTextEntry).toBe(true);
    fireEvent.changeText(screen.getByLabelText('비밀번호'), 'fixture-password');
    fireEvent.press(screen.getByRole('button', { name: '로그인' }));
    expect(signInWithEmail).toHaveBeenCalledWith('runner-a@example.test', 'fixture-password');
  });

  it.each([
    { scheme: 'app', extra: { env: 'production' } },
    { scheme: 'app', extra: { env: 'develop' } },
    { scheme: 'runtaeho-dev', extra: { env: 'production' } },
    { scheme: 'runtaeho-dev' },
  ])('keeps the email form hidden for an ineligible configuration %j', (config) => {
    Object.defineProperty(Constants, 'expoConfig', { configurable: true, value: config });
    renderWithProviders(<LoginScreen />);

    expect(screen.queryByRole('button', { name: '이메일로 로그인' })).toBeNull();
    expect(screen.getByTestId('login-google-button')).toBeTruthy();
  });

  it('keeps the production binary OAuth-only even with a development update manifest', () => {
    mockNativeApplicationId = 'com.runtaeho.runtaeho';
    Object.defineProperty(Constants, 'expoConfig', {
      configurable: true,
      value: { scheme: 'runtaeho-dev', extra: { env: 'develop' } },
    });
    renderWithProviders(<LoginScreen />);

    expect(screen.queryByRole('button', { name: '이메일로 로그인' })).toBeNull();
  });

  it('renders Google login button when update state is done', () => {
    renderWithProviders(<LoginScreen />);

    expect(screen.getByTestId('login-screen')).toBeTruthy();
    expect(screen.getByTestId('login-google-button')).toBeTruthy();
    expect(mockUseAutoUpdate).toHaveBeenCalledWith({ autoStart: true });
  });

  it('keeps sign-in unavailable during an update', () => {
    mockUseAutoUpdate.mockReturnValue({ status: 'downloading' });
    renderWithProviders(<LoginScreen />);
    expect(screen.queryByTestId('login-google-button')).toBeNull();
    expect(screen.queryByTestId('login-apple-button')).toBeNull();
  });

  it('runs the default outfit independently of the user and share capture', () => {
    renderWithProviders(<LoginScreen />);
    const { runtime, registerCaptureProvider, track } = screen.getByTestId('login-runner').props;
    expect(track).toBe('login');
    expect(registerCaptureProvider).toBe(false);
    expect(runtime.getState()).toMatchObject({ motion: 'MOVE', avatar: { items: [] } });
    expect(runtime).not.toBe(
      require('~/features/character/runtime/generatedJsSkiaCharacterRuntime').getGeneratedJsSkiaCharacterRuntime(),
    );
  });

  it.each([AuthProviderType.APPLE, AuthProviderType.GOOGLE])(
    'shows pending state only on the selected %s button',
    (pendingProvider) => {
      const originalOS = Platform.OS;
      Object.defineProperty(Platform, 'OS', { configurable: true, value: 'ios' });
      try {
        mockUseAuthSignIn.mockReturnValue({
          isLoading: true,
          pendingProvider,
          signInWithGoogle: jest.fn(),
          signInWithApple: jest.fn(),
        });
        renderWithProviders(<LoginScreen />);
        const selected = pendingProvider === AuthProviderType.APPLE ? 'apple' : 'google';
        const otherLabel =
          pendingProvider === AuthProviderType.APPLE ? 'Google로 시작하기' : 'Apple로 시작하기';
        expect(screen.getByTestId(`login-${selected}-button`)).toHaveTextContent('로그인 중...');
        expect(screen.getByText(otherLabel)).toBeTruthy();
        expect(screen.getByTestId('login-google-button')).toBeDisabled();
        expect(screen.getByTestId('login-apple-button')).toBeDisabled();
      } finally {
        Object.defineProperty(Platform, 'OS', { configurable: true, value: originalOS });
      }
    },
  );
});
