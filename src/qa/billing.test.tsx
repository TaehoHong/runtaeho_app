import { render, screen } from '@testing-library/react-native';
import { Redirect } from 'expo-router';
import QaEntry from '@/qa';
import { useAuth } from '~/features/auth/hooks/useAuth';
import { startStoreCheck } from '~/features/billing/services/store';
import * as qa from './config';

jest.mock('expo-router', () => ({
  Redirect: jest.fn(() => null),
  useLocalSearchParams: () => ({ scenario: 'billing' }),
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
}));
jest.mock('./config', () => ({ __esModule: true, UI_QA_ENABLED: false }));
jest.mock('~/features/auth/hooks/useAuth', () => ({ useAuth: jest.fn() }));
jest.mock('~/features/auth/stores/authStore', () => ({}));
jest.mock('~/services/authSessionHydration', () => ({}));
jest.mock('~/features/billing/services/store', () => ({ startStoreCheck: jest.fn() }));

afterEach(() => jest.restoreAllMocks());

it('redirects a blocked billing link without opening a store or starting a session', () => {
  render(<QaEntry />);
  expect(jest.mocked(Redirect).mock.calls[0]?.[0]).toMatchObject({ href: '/auth/login' });
  expect(useAuth).not.toHaveBeenCalled();
  expect(startStoreCheck).not.toHaveBeenCalled();
});

it('shows the read-only store result without entering fixture login and closes on exit', () => {
  jest.replaceProperty(qa, 'UI_QA_ENABLED', true);
  const close = jest.fn();
  jest.mocked(startStoreCheck).mockImplementation((report) => {
    report({ status: 'ready', displayPrice: '₩1,100', currency: 'KRW' });
    return close;
  });
  const { unmount } = render(<QaEntry />);
  expect(screen.getByText('₩1,100 KRW')).toBeTruthy();
  expect(screen.queryByRole('button')).toBeNull();
  expect(useAuth).not.toHaveBeenCalled();
  unmount();
  expect(close).toHaveBeenCalledTimes(1);
});
