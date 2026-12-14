import { act, render } from '@testing-library/react-native';
import Constants from 'expo-constants';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import type { ContextType } from 'react';
import { isSessionCurrent, type SessionSnapshot } from '~/features/auth/stores/authStore';
import { AuthRouteContext } from '~/providers/AuthProvider';
import { useAppStore } from '~/stores/app/appStore';
import { McpLinkHandler } from '../McpLinkHandler';

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { extra: { env: 'development' }, scheme: 'runtaeho-dev' } },
}));
jest.mock('expo-linking', () => ({
  getInitialURL: jest.fn(),
  addEventListener: jest.fn(() => ({ remove: jest.fn() })),
}));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('~/providers/AuthProvider', () => ({
  AuthRouteContext: require('react').createContext('loading'),
}));
jest.mock('~/features/auth/stores/authStore', () => ({ isSessionCurrent: jest.fn() }));
jest.mock('~/services/api/client', () => ({ apiClient: {} }));

const initialUrl = 'runtaeho-dev://user/mcp-connection?code=01234567';
const session: SessionSnapshot = { generation: 2, userId: 7 };

function mountAt(route: ContextType<typeof AuthRouteContext>) {
  return (
    <AuthRouteContext.Provider value={route}>
      <McpLinkHandler />
    </AuthRouteContext.Provider>
  );
}

beforeEach(() => {
  Constants.expoConfig!.extra!.env = 'development';
  Constants.expoConfig!.scheme = 'runtaeho-dev';
  jest.mocked(isSessionCurrent).mockReturnValue(true);
  jest.mocked(Linking.getInitialURL).mockResolvedValue(initialUrl);
  useAppStore.getState().resetAppState();
});

it.each([
  ['development', 'runtaeho-dev'],
  ['production', 'app'],
] as const)(
  'opens a %s initial QR code once after authenticated navigation belongs to the current member',
  async (env, scheme) => {
    Constants.expoConfig!.extra!.env = env;
    Constants.expoConfig!.scheme = scheme;
    jest
      .mocked(Linking.getInitialURL)
      .mockResolvedValue(`${scheme}://user/mcp-connection?code=01234567`);
    const view = render(mountAt('loading'));
    await act(async () => {});
    expect(router.push).not.toHaveBeenCalled();

    view.rerender(mountAt('terms'));
    expect(router.push).not.toHaveBeenCalled();
    view.rerender(mountAt('app'));
    expect(router.push).not.toHaveBeenCalled();

    jest.mocked(isSessionCurrent).mockReturnValue(false);
    act(() =>
      useAppStore.getState().setAuthenticatedNavigationSession({ ...session, generation: 1 }),
    );
    expect(router.push).not.toHaveBeenCalled();

    jest.mocked(isSessionCurrent).mockReturnValue(true);
    act(() => useAppStore.getState().setAuthenticatedNavigationSession(session));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/user/mcp-connection',
      params: { code: '01234567' },
    });

    act(() => useAppStore.getState().setAuthenticatedNavigationSession({ ...session }));
    expect(Linking.getInitialURL).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledTimes(1);
  },
);

it.each([
  'https://user/mcp-connection?code=01234567',
  'runtaeho-dev://user/mcp-connection/other?code=01234567',
  'runtaeho-dev://user/mcp-connection?code=01234567&code=87654321',
  'runtaeho-dev://user/mcp-connection?code=01234567\n',
])('does not replay an initial URL outside the exact QR contract (%s)', async (url) => {
  jest.mocked(Linking.getInitialURL).mockResolvedValue(url);
  useAppStore.getState().setAuthenticatedNavigationSession(session);
  render(mountAt('app'));
  await act(async () => {});

  expect(router.push).not.toHaveBeenCalled();
});

it('lets a newer link supersede an unresolved cold-start URL without handling the newer link twice', async () => {
  let resolveInitialUrl!: (url: string) => void;
  jest.mocked(Linking.getInitialURL).mockReturnValue(
    new Promise((resolve) => {
      resolveInitialUrl = resolve;
    }),
  );
  const view = render(mountAt('loading'));
  view.rerender(mountAt('app'));
  act(() => useAppStore.getState().setAuthenticatedNavigationSession(session));

  const listener = jest.mocked(Linking.addEventListener).mock.calls[0]![1];
  act(() => listener({ url: 'runtaeho-dev://user/mcp-connection?code=87654321' }));
  await act(async () => resolveInitialUrl(initialUrl));

  expect(router.push).not.toHaveBeenCalled();
});

it('discards a captured initial code once its local wait reaches five minutes', async () => {
  jest.useFakeTimers();
  try {
    const view = render(mountAt('loading'));
    await act(async () => {});
    act(() => jest.advanceTimersByTime(5 * 60_000));
    act(() => useAppStore.getState().setAuthenticatedNavigationSession(session));
    view.rerender(mountAt('app'));

    expect(router.push).not.toHaveBeenCalled();
  } finally {
    jest.useRealTimers();
  }
});

it('does not read initial URLs when the production manifest uses a development scheme', async () => {
  Constants.expoConfig!.extra!.env = 'production';
  useAppStore.getState().setAuthenticatedNavigationSession(session);
  render(mountAt('app'));
  await act(async () => {});

  expect(Linking.getInitialURL).not.toHaveBeenCalled();
  expect(Linking.addEventListener).not.toHaveBeenCalled();
  expect(router.push).not.toHaveBeenCalled();
});

it('does not replay a development-scheme QR in the production app', async () => {
  Constants.expoConfig!.extra!.env = 'production';
  Constants.expoConfig!.scheme = 'app';
  useAppStore.getState().setAuthenticatedNavigationSession(session);
  render(mountAt('app'));
  await act(async () => {});

  expect(Linking.getInitialURL).toHaveBeenCalledTimes(1);
  expect(router.push).not.toHaveBeenCalled();
});
