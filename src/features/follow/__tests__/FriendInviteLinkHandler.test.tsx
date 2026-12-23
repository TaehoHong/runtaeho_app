import { act, render } from '@testing-library/react-native';
import * as Application from 'expo-application';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import type { ContextType } from 'react';
import { Platform } from 'react-native';
import { isSessionCurrent, type SessionSnapshot } from '~/features/auth/stores/authStore';
import { AuthRouteContext } from '~/providers/AuthProvider';
import { useAppStore } from '~/stores/app/appStore';
import { FriendInviteLinkHandler } from '../FriendInviteLinkHandler';

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { scheme: 'app' } },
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

const code = 'h7t32py6wk';
const link = `app://user/friends?invite=${code}`;
const session: SessionSnapshot = { generation: 2, userId: 7 };
const opened = { pathname: '/user/friends', params: { invite: code } };

function mountAt(route: ContextType<typeof AuthRouteContext>) {
  return (
    <AuthRouteContext.Provider value={route}>
      <FriendInviteLinkHandler />
    </AuthRouteContext.Provider>
  );
}

const signIn = () =>
  act(async () => useAppStore.getState().setAuthenticatedNavigationSession(session));
const openLink = (url: string) =>
  act(() => jest.mocked(Linking.addEventListener).mock.calls[0]![1]({ url }));

beforeEach(() => {
  jest.mocked(isSessionCurrent).mockReturnValue(true);
  jest.mocked(Linking.getInitialURL).mockResolvedValue(link);
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue(null);
  jest.mocked(SecureStore.setItemAsync).mockResolvedValue(undefined);
  jest.mocked(Application.getInstallReferrerAsync).mockResolvedValue(`friend_invite=${code}`);
  useAppStore.getState().resetAppState();
});

afterEach(() => jest.restoreAllMocks());

it('keeps a cold-start invitation through login and terms, then opens it once', async () => {
  const view = render(mountAt('loading'));
  await act(async () => {});
  view.rerender(mountAt('login'));
  view.rerender(mountAt('terms'));
  view.rerender(mountAt('app'));
  expect(router.push).not.toHaveBeenCalled();
  await signIn();
  expect(router.push).toHaveBeenCalledWith(opened);
  view.rerender(mountAt('login'));
  view.rerender(mountAt('app'));
  expect(router.push).toHaveBeenCalledTimes(1);
});

it('keeps an invitation opened on the login screen and leaves one opened in the app to the router', async () => {
  jest.mocked(Linking.getInitialURL).mockResolvedValue(null);
  const view = render(mountAt('login'));
  await act(async () => {});
  openLink(link);
  openLink('com.googleusercontent.apps.example:/oauth2callback?code=example');
  view.rerender(mountAt('app'));
  await signIn();
  expect(router.push).toHaveBeenCalledTimes(1);
  expect(router.push).toHaveBeenCalledWith(opened);
  openLink(link);
  await act(async () => {});
  expect(router.push).toHaveBeenCalledTimes(1);
});

it.each([
  'app://user/mcp-connection?code=01234567',
  'runtaeho-dev://user/friends?invite=h7t32py6wk',
  'app://user/friends?invite=h7t32py6wk&tab=followers',
  'app://user/friends?invite=H7T32PY6WK',
])('does not open another link (%s)', async (url) => {
  jest.mocked(Linking.getInitialURL).mockResolvedValue(url);
  render(mountAt('app'));
  await signIn();
  expect(router.push).not.toHaveBeenCalled();
});

it('resumes an Android installation once and never reads the referrer over a link or on iOS', async () => {
  jest.mocked(Linking.getInitialURL).mockResolvedValue(null);
  const ios = render(mountAt('app'));
  await signIn();
  expect(Application.getInstallReferrerAsync).not.toHaveBeenCalled();
  ios.unmount();

  jest.replaceProperty(Platform, 'OS', 'android');
  const first = render(mountAt('app'));
  await act(async () => {});
  expect(router.push).toHaveBeenCalledWith(opened);
  first.unmount();

  jest.mocked(SecureStore.getItemAsync).mockResolvedValue('1');
  render(mountAt('app'));
  await act(async () => {});
  expect(Application.getInstallReferrerAsync).toHaveBeenCalledTimes(1);
  expect(router.push).toHaveBeenCalledTimes(1);
});

it.each(['mcp_install=abc', 'utm_source=google-play', `friend_invite=${code}&x=1`])(
  'ignores an unrelated install referrer (%s)',
  async (referrer) => {
    jest.replaceProperty(Platform, 'OS', 'android');
    jest.mocked(Linking.getInitialURL).mockResolvedValue(null);
    jest.mocked(Application.getInstallReferrerAsync).mockResolvedValue(referrer);
    render(mountAt('app'));
    await signIn();
    expect(router.push).not.toHaveBeenCalled();
  },
);
