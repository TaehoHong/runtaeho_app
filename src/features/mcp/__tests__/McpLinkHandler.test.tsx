import { act, render } from '@testing-library/react-native';
import * as Application from 'expo-application';
import Constants from 'expo-constants';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import type { ContextType } from 'react';
import { Platform } from 'react-native';
import { isSessionCurrent, type SessionSnapshot } from '~/features/auth/stores/authStore';
import { AuthRouteContext } from '~/providers/AuthProvider';
import { apiClient } from '~/services/api/client';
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
jest.mock('expo-application', () => ({ getInstallReferrerAsync: jest.fn() }));
jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn() }));
jest.mock('~/providers/AuthProvider', () => ({
  AuthRouteContext: require('react').createContext('loading'),
}));
jest.mock('~/features/auth/stores/authStore', () => ({ isSessionCurrent: jest.fn() }));
jest.mock('~/services/api/client', () => ({ apiClient: { post: jest.fn() } }));

const initialUrl = 'runtaeho-dev://user/mcp-connection?code=01234567';
const session: SessionSnapshot = { generation: 2, userId: 7 };
const installId = 'a'.repeat(43);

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
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue(null);
  jest.mocked(SecureStore.setItemAsync).mockResolvedValue(undefined);
  jest.mocked(Application.getInstallReferrerAsync).mockResolvedValue(`mcp_install=${installId}`);
  jest
    .mocked(apiClient.post)
    .mockReset()
    .mockResolvedValue({ data: { userCode: '81234567' } });
  useAppStore.getState().resetAppState();
});

afterEach(() => {
  jest.restoreAllMocks();
});

function firstProductionLaunch() {
  jest.replaceProperty(Platform, 'OS', 'android');
  Constants.expoConfig!.extra!.env = 'production';
  Constants.expoConfig!.scheme = 'app';
  jest.mocked(Linking.getInitialURL).mockResolvedValue(null);
}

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

it('resumes a first Android installation only after the current member can use the app', async () => {
  firstProductionLaunch();
  const view = render(mountAt('loading'));
  await act(async () => {});

  expect(Application.getInstallReferrerAsync).toHaveBeenCalledTimes(1);
  expect(apiClient.post).not.toHaveBeenCalled();
  view.rerender(mountAt('app'));
  expect(router.push).not.toHaveBeenCalled();
  await act(async () => useAppStore.getState().setAuthenticatedNavigationSession(session));

  expect(apiClient.post).toHaveBeenCalledWith(
    '/mcp/authorization-requests/preview',
    { installId },
    expect.objectContaining({ sessionSnapshot: session }),
  );
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/user/mcp-connection',
    params: { code: '81234567' },
  });
  expect(SecureStore.setItemAsync).toHaveBeenCalledTimes(1);
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith(expect.any(String), '1');

  view.unmount();
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue('1');
  render(mountAt('app'));
  await act(async () => {});
  expect(Application.getInstallReferrerAsync).toHaveBeenCalledTimes(1);
  expect(apiClient.post).toHaveBeenCalledTimes(1);
  expect(router.push).toHaveBeenCalledTimes(1);
});

it('gives the initial URL priority and consumes the one-time install check', async () => {
  firstProductionLaunch();
  jest.mocked(Linking.getInitialURL).mockResolvedValue('app://user/mcp-connection?code=01234567');
  useAppStore.getState().setAuthenticatedNavigationSession(session);
  render(mountAt('app'));
  await act(async () => {});

  expect(router.push).toHaveBeenCalledWith({
    pathname: '/user/mcp-connection',
    params: { code: '01234567' },
  });
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith(expect.any(String), '1');
  expect(Application.getInstallReferrerAsync).not.toHaveBeenCalled();
  expect(apiClient.post).not.toHaveBeenCalled();
});

it.each(['new URL', 'new session'])(
  'drops an in-flight install recovery after a %s',
  async (reason) => {
    firstProductionLaunch();
    let complete!: (result: { data: { userCode: string } }) => void;
    jest.mocked(apiClient.post).mockReturnValue(
      new Promise((resolve) => {
        complete = resolve;
      }),
    );
    useAppStore.getState().setAuthenticatedNavigationSession(session);
    render(mountAt('app'));
    await act(async () => {});
    expect(apiClient.post).toHaveBeenCalledTimes(1);

    if (reason === 'new URL') {
      const listener = jest.mocked(Linking.addEventListener).mock.calls[0]![1];
      act(() => listener({ url: 'app://profile' }));
    } else {
      act(() =>
        useAppStore.getState().setAuthenticatedNavigationSession({ generation: 3, userId: 8 }),
      );
    }
    await act(async () => complete({ data: { userCode: '81234567' } }));

    expect(router.push).not.toHaveBeenCalled();
    expect(apiClient.post).toHaveBeenCalledTimes(1);
  },
);

it('does not send a referrer with other query fields', async () => {
  firstProductionLaunch();
  jest
    .mocked(Application.getInstallReferrerAsync)
    .mockResolvedValue(`mcp_install=${installId}&field=other`);
  useAppStore.getState().setAuthenticatedNavigationSession(session);
  render(mountAt('app'));
  await act(async () => {});

  expect(apiClient.post).not.toHaveBeenCalled();
  expect(router.push).not.toHaveBeenCalled();
});

it('discards the native referrer if the ready member changes before exchange', async () => {
  firstProductionLaunch();
  let complete!: (referrer: string) => void;
  jest.mocked(Application.getInstallReferrerAsync).mockReturnValue(
    new Promise((resolve) => {
      complete = resolve;
    }),
  );
  useAppStore.getState().setAuthenticatedNavigationSession(session);
  render(mountAt('app'));
  await act(async () => {});

  act(() => useAppStore.getState().setAuthenticatedNavigationSession({ generation: 3, userId: 8 }));
  await act(async () => complete(`mcp_install=${installId}`));

  expect(apiClient.post).not.toHaveBeenCalled();
  expect(router.push).not.toHaveBeenCalled();
});

it.each([
  ['ios', 'production', 'app'],
  ['android', 'development', 'runtaeho-dev'],
] as const)('does not check install referrers on %s in %s', async (platform, env, scheme) => {
  jest.replaceProperty(Platform, 'OS', platform);
  Constants.expoConfig!.extra!.env = env;
  Constants.expoConfig!.scheme = scheme;
  jest.mocked(Linking.getInitialURL).mockResolvedValue(null);
  useAppStore.getState().setAuthenticatedNavigationSession(session);
  render(mountAt('app'));
  await act(async () => {});

  expect(SecureStore.getItemAsync).not.toHaveBeenCalled();
  expect(Application.getInstallReferrerAsync).not.toHaveBeenCalled();
});

it.each(['network failure', 'invalid response'])(
  'keeps existing navigation and does not retry after %s',
  async (failure) => {
    firstProductionLaunch();
    if (failure === 'network failure')
      jest.mocked(apiClient.post).mockRejectedValueOnce(new Error('offline'));
    else jest.mocked(apiClient.post).mockResolvedValueOnce({ data: { userCode: '1234' } });
    useAppStore.getState().setAuthenticatedNavigationSession(session);
    const view = render(mountAt('app'));
    await act(async () => {});

    view.rerender(mountAt('loading'));
    view.rerender(mountAt('app'));
    expect(apiClient.post).toHaveBeenCalledTimes(1);
    expect(router.push).not.toHaveBeenCalled();
  },
);
