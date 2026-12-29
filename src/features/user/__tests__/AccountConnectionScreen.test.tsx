import React from 'react';
import { Alert, Platform } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';
import { AuthProviderType } from '~/features/auth/models';
import { useUserStore } from '~/stores/user/userStore';
import { renderWithProviders } from '~/test-utils/renderWithProviders';
import { createUser } from '../models/User';
import { createUserAccount } from '../models/UserAccount';
import { AccountConnectionScreen } from '../screens/AccountConnectionScreen';

jest.mock('~/features/auth/strategies/AuthStrategyFactory', () => ({ AuthStrategyFactory: {} }));
jest.mock('expo-router', () => ({
  useRouter: () => require('~/test-utils/mocks/native').routerMock,
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
}));

afterEach(() => {
  jest.restoreAllMocks();
});

it.each(['ios', 'android'] as const)(
  'protects the last usable login from the account row on %s',
  (platform) => {
    jest.replaceProperty(Platform, 'OS', platform);
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const apple = createUserAccount({ id: 1, provider: AuthProviderType.APPLE, isConnected: true });
    const google = createUserAccount({
      id: 2,
      provider: AuthProviderType.GOOGLE,
      isConnected: true,
    });
    useUserStore.setState({
      currentUser: createUser({
        id: 7,
        nickname: '태호군',
        userAccounts: platform === 'ios' ? [apple] : [apple, google],
      }),
    });
    renderWithProviders(<AccountConnectionScreen />);
    const locked = screen.getByRole('button', {
      name: platform === 'ios' ? 'Apple 연결 해제' : 'Google 연결 해제',
    });
    expect(locked).toBeDisabled();
    fireEvent.press(locked);
    expect(alert).not.toHaveBeenCalled();
    if (platform === 'ios') {
      expect(screen.getByRole('button', { name: 'Google 연결하기' })).toBeEnabled();
    } else {
      fireEvent.press(screen.getByRole('button', { name: 'Apple 연결 해제' }));
      expect(alert).toHaveBeenCalledWith(
        '계정 연결 해제',
        expect.stringContaining('Apple'),
        expect.any(Array),
      );
    }
  },
);
