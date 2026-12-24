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
import { followApi } from '../api/followApi';
import { forgetInvite } from '../services/friendInvite';
import { useInvitationStore } from '../stores/invitationStore';
import { FriendInviteLinkHandler } from '../FriendInviteLinkHandler';

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { scheme: 'app' } },
}));
jest.mock('expo-linking', () => ({
  getInitialURL: jest.fn(),
  addEventListener: jest.fn(() => ({ remove: jest.fn() })),
}));
jest.mock('expo-router', () => ({ router: { navigate: jest.fn() } }));
jest.mock('../api/followApi', () => ({ followApi: { pendingInvitations: jest.fn() } }));
jest.mock('expo-application', () => ({ getInstallReferrerAsync: jest.fn() }));
jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn() }));
jest.mock('~/providers/AuthProvider', () => ({
  AuthRouteContext: require('react').createContext('loading'),
}));
jest.mock('~/features/auth/stores/authStore', () => ({ isSessionCurrent: jest.fn() }));

const code = '0123456789abcdef'.repeat(2);
const link = `app://user/friends?invite=${code}`;
const session: SessionSnapshot = { generation: 2, userId: 7 };
const opened = '/user/friends';
const storage = new Map<string, string>();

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
  storage.clear();
  useInvitationStore.setState({ current: null });
  jest.mocked(followApi.pendingInvitations).mockResolvedValue([]);
  jest.mocked(SecureStore.getItemAsync).mockImplementation(async (key) => storage.get(key) ?? null);
  jest.mocked(SecureStore.setItemAsync).mockImplementation(async (key, value) => {
    storage.set(key, value);
  });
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
  expect(router.navigate).not.toHaveBeenCalled();
  await signIn();
  expect(router.navigate).toHaveBeenCalledWith(opened);
  expect(useInvitationStore.getState().current).toEqual({ session, source: code });
  expect(router.navigate).toHaveBeenCalledTimes(1);
});

it('keeps an invitation through a social login callback and suppresses duplicate events', async () => {
  jest.mocked(Linking.getInitialURL).mockResolvedValue(null);
  const view = render(mountAt('login'));
  await act(async () => {});
  openLink(link);
  openLink('com.googleusercontent.apps.example:/oauth2callback?code=example');
  view.rerender(mountAt('app'));
  await signIn();
  expect(router.navigate).toHaveBeenCalledTimes(1);
  expect(router.navigate).toHaveBeenCalledWith(opened);
  openLink(link);
  await act(async () => {});
  expect(router.navigate).toHaveBeenCalledTimes(1);
});

it.each([
  'app://user/mcp-connection?code=01234567',
  'app://user/friends?invite=h7t32py6wk',
  `runtaeho-dev://user/friends?invite=${code}`,
  'app://user/friends?invite=h7t32py6wk&tab=followers',
  'app://user/friends?invite=H7T32PY6WK',
])('does not open another link (%s)', async (url) => {
  jest.mocked(Linking.getInitialURL).mockResolvedValue(url);
  render(mountAt('app'));
  await signIn();
  expect(router.navigate).not.toHaveBeenCalled();
});

it('restores an Android invitation after the process ends before login and again before the screen opens', async () => {
  jest.mocked(Linking.getInitialURL).mockResolvedValue(null);
  const ios = render(mountAt('login'));
  await act(async () => {});
  expect(Application.getInstallReferrerAsync).not.toHaveBeenCalled();
  ios.unmount();
  jest.replaceProperty(Platform, 'OS', 'android');
  const first = render(mountAt('login'));
  await act(async () => {});
  const writes = jest.mocked(SecureStore.setItemAsync).mock.calls;
  expect(writes[0]?.[1]).toContain(code);
  expect(writes[1]).toEqual(['friend-invite-referrer-checked', '1']);
  first.unmount();
  const second = render(mountAt('app'));
  await signIn();
  expect(useInvitationStore.getState().current).toEqual({ session, source: code });
  second.unmount();
  useInvitationStore.setState({ current: null });
  render(mountAt('app'));
  await act(async () => {});
  expect(Application.getInstallReferrerAsync).toHaveBeenCalledTimes(1);
  expect(useInvitationStore.getState().current).toEqual({ session, source: code });
  expect(router.navigate).toHaveBeenCalledTimes(2);
});

it('restores only the current account pending receipt even with no local token', async () => {
  jest.mocked(Linking.getInitialURL).mockResolvedValue(null);
  const receipt = { id: 31, inviter: { id: 99, nickname: '러너', avatar: null } };
  jest.mocked(followApi.pendingInvitations).mockResolvedValueOnce([receipt]);
  render(mountAt('app'));
  await signIn();
  expect(useInvitationStore.getState().current).toEqual({ session, source: receipt });
  expect(router.navigate).toHaveBeenCalledWith(opened);
});

it('does not requeue an already presented token when another link is opened before dismissal', async () => {
  jest.mocked(Linking.getInitialURL).mockResolvedValue(null);
  render(mountAt('app'));
  await signIn();
  openLink(link);
  await act(async () => {});
  expect(useInvitationStore.getState().current?.source).toBe(code);
  await forgetInvite(code, 7);
  openLink(link);
  const another = 'b'.repeat(32);
  openLink(link.replace(code, another));
  await act(async () => useInvitationStore.setState({ current: null }));
  expect(useInvitationStore.getState().current?.source).toBe(another);
});

it('does not hand a claimed token to the next account', async () => {
  render(mountAt('app'));
  await signIn();
  expect(useInvitationStore.getState().current?.source).toBe(code);
  await act(async () =>
    useAppStore.getState().setAuthenticatedNavigationSession({ generation: 3, userId: 9 }),
  );
  expect(useInvitationStore.getState().current).toBeNull();
  expect(router.navigate).toHaveBeenCalledTimes(1);
});

it('does not consume the installation after a failed secure write', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  jest.mocked(Linking.getInitialURL).mockResolvedValue(null);
  jest.mocked(SecureStore.setItemAsync).mockRejectedValueOnce(new Error('storage unavailable'));
  const first = render(mountAt('login'));
  await act(async () => {});
  expect(storage.has('friend-invite-referrer-checked')).toBe(false);
  first.unmount();
  render(mountAt('app'));
  await signIn();
  expect(useInvitationStore.getState().current?.source).toBe(code);
});

it.each(['mcp_install=abc', 'utm_source=google-play', `friend_invite=${code}&x=1`])(
  'ignores an unrelated install referrer (%s)',
  async (referrer) => {
    jest.replaceProperty(Platform, 'OS', 'android');
    jest.mocked(Linking.getInitialURL).mockResolvedValue(null);
    jest.mocked(Application.getInstallReferrerAsync).mockResolvedValue(referrer);
    render(mountAt('app'));
    await signIn();
    expect(router.navigate).not.toHaveBeenCalled();
  },
);
