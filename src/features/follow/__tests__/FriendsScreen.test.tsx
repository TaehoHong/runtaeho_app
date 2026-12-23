import '~/test-utils/mocks/native';
import { AppState } from 'react-native';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import FriendsRoute from '@/user/friends';
import { useAuthStore } from '~/features/auth/stores/authStore';
import { createUser } from '~/features/user/models/User';
import { i18n } from '~/i18n';
import { apiClient } from '~/services/api/client';
import { useUserStore } from '~/stores/user/userStore';
import { renderWithProviders } from '~/test-utils/renderWithProviders';

let mockParams: { tab?: string; search?: string };
jest.mock('expo-router/react-navigation', () => ({ useIsFocused: () => true }));
jest.mock('expo-router', () => ({
  useRouter: () => require('~/test-utils/mocks/native').routerMock,
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
}));
jest.mock('~/services/api/client', () => ({
  apiClient: { get: jest.fn(), delete: jest.fn(), post: jest.fn(), put: jest.fn() },
}));

const session = { generation: 21, userId: 6 };
const following = { id: 83, nickname: '한강러너', avatar: null };
const follower = { id: 84, nickname: '새벽러너', avatar: null };
let removed: boolean;

function resumeApp() {
  act(() => {
    for (const [event, handler] of jest.mocked(AppState.addEventListener).mock.calls) {
      if (event === 'change') handler('active');
    }
  });
}

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

beforeEach(async () => {
  // Keep VirtualizedList's deferred row updates inside the test renderer's act scope.
  jest.useFakeTimers();
  jest.resetAllMocks();
  jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: jest.fn() });
  mockParams = {};
  removed = false;
  await i18n.changeLanguage('ko');
  useAuthStore.setState({ sessionGeneration: session.generation });
  useUserStore.setState({ currentUser: createUser({ id: session.userId, nickname: '나' }) });
  jest.mocked(apiClient.get).mockImplementation(async (url) => {
    switch (url) {
      case '/friends/me':
        return {
          data: {
            code: 'th7r2k9m4q',
            sharing: false,
            followingCount: removed ? 0 : 1,
            followerCount: 1,
          },
        };
      case '/friends/following':
        return { data: removed ? [] : [following] };
      case '/friends/followers':
        return { data: [follower] };
      default:
        throw new Error(`Unexpected request: ${url}`);
    }
  });
});

it('opens followers directly and only offers removal after switching to the outgoing relationship', async () => {
  mockParams = { tab: 'followers' };
  renderWithProviders(<FriendsRoute />);
  expect(await screen.findByRole('tab', { name: '팔로워 1', selected: true })).toBeVisible();
  expect(await screen.findByText('새벽러너')).toBeVisible();
  expect(screen.queryByRole('button', { name: /팔로우 해제/ })).toBeNull();
  expect(apiClient.get).not.toHaveBeenCalledWith('/friends/following', expect.anything());
  fireEvent.press(screen.getByRole('tab', { name: '팔로잉 1' }));
  const action = await screen.findByRole('button', { name: '한강러너님 팔로우 해제' });
  fireEvent.press(action);
  expect(screen.getByText(/다시 팔로우하려면 친구 코드/)).toBeVisible();
  fireEvent.press(screen.getByRole('button', { name: '취소' }));
  expect(apiClient.delete).not.toHaveBeenCalled();
  expect(screen.getByText('한강러너')).toBeVisible();
});

it('preserves the selected runner after a failure and refreshes only the outgoing list after retry', async () => {
  jest
    .mocked(apiClient.delete)
    .mockRejectedValueOnce(new Error('offline'))
    .mockImplementationOnce(async () => {
      removed = true;
      return { status: 200 };
    });
  renderWithProviders(<FriendsRoute />);
  fireEvent.press(await screen.findByRole('button', { name: '한강러너님 팔로우 해제' }));
  fireEvent.press(screen.getByRole('button', { name: '팔로우 해제' }));
  expect(await screen.findByText('팔로우를 해제하지 못했어요. 다시 시도해 주세요.')).toBeVisible();
  expect(screen.getByText('한강러너님을 팔로우 해제할까요?')).toBeVisible();
  const action = screen.getByRole('button', { name: '팔로우 해제' });
  act(() => {
    fireEvent.press(action);
    fireEvent.press(action);
  });
  expect(await screen.findByText('아직 팔로우한 친구가 없어요')).toBeVisible();
  expect(await screen.findByRole('tab', { name: '팔로잉 0' })).toBeVisible();
  expect(screen.getByRole('tab', { name: '팔로워 1' })).toBeVisible();
  expect(apiClient.delete).toHaveBeenCalledTimes(2);
  expect(apiClient.delete).toHaveBeenLastCalledWith('/friends/following/83', {
    sessionSnapshot: session,
  });
  expect(apiClient.get).not.toHaveBeenCalledWith('/friends/followers', expect.anything());
});

it('updates the count when the newly opened followers list has changed', async () => {
  renderWithProviders(<FriendsRoute />);
  const tab = await screen.findByRole('tab', { name: '팔로워 1' });
  const read = jest.mocked(apiClient.get).getMockImplementation()!;
  jest
    .mocked(apiClient.get)
    .mockImplementation(async (url, config) =>
      url === '/friends/followers' ? { data: [follower, following] } : read(url, config),
    );
  fireEvent.press(tab);
  expect(await screen.findByText('새벽러너')).toBeVisible();
  expect(screen.getByRole('tab', { name: '팔로워 2' })).toBeVisible();
  fireEvent.press(screen.getByRole('tab', { name: '팔로잉 1' }));
  expect(await screen.findByRole('button', { name: '한강러너님 팔로우 해제' })).toBeVisible();
  expect(screen.getByRole('tab', { name: '팔로워 2' })).toBeVisible();
});

it('refreshes the open list and its count when the app becomes active again', async () => {
  renderWithProviders(<FriendsRoute />);
  expect(await screen.findByText(following.nickname)).toBeVisible();
  removed = true;
  resumeApp();
  expect(await screen.findByText('아직 팔로우한 친구가 없어요')).toBeVisible();
  expect(screen.getByRole('tab', { name: '팔로잉 0' })).toBeVisible();
});

it('counts the visible rows after a failed refresh until retry succeeds', async () => {
  renderWithProviders(<FriendsRoute />);
  expect(await screen.findByText(following.nickname)).toBeVisible();
  const read = jest.mocked(apiClient.get).getMockImplementation()!;
  removed = true;
  jest.mocked(apiClient.get).mockImplementation(async (url, config) => {
    if (url === '/friends/following') throw new Error('offline');
    return read(url, config);
  });
  resumeApp();
  expect(await screen.findByText('목록을 불러오지 못했어요')).toBeVisible();
  expect(screen.getByText(following.nickname)).toBeVisible();
  expect(screen.getByRole('tab', { name: '팔로잉 1' })).toBeVisible();

  jest.mocked(apiClient.get).mockImplementation(read);
  fireEvent.press(screen.getByRole('button', { name: '다시 시도' }));
  expect(await screen.findByText('아직 팔로우한 친구가 없어요')).toBeVisible();
  expect(screen.getByRole('tab', { name: '팔로잉 0' })).toBeVisible();
});

it('keeps the newer list count across tabs until a fresh profile is requested', async () => {
  const read = jest.mocked(apiClient.get).getMockImplementation()!;
  let finish!: () => void;
  const pending = new Promise<void>((resolve) => {
    finish = resolve;
  });
  jest.mocked(apiClient.get).mockImplementation(async (url, config) => {
    if (url === '/friends/me') await pending;
    if (url === '/friends/followers') return { data: [follower, following] };
    return read(url, config);
  });
  renderWithProviders(<FriendsRoute />);
  expect(await screen.findByText(following.nickname)).toBeVisible();
  fireEvent.press(screen.getByRole('tab', { name: '팔로워' }));
  expect(await screen.findByRole('tab', { name: '팔로워 2' })).toBeVisible();
  await act(async () => finish());
  fireEvent.press(await screen.findByRole('tab', { name: '팔로잉 1' }));
  expect(await screen.findByRole('button', { name: '한강러너님 팔로우 해제' })).toBeVisible();
  expect(screen.getByRole('tab', { name: '팔로워 2' })).toBeVisible();

  resumeApp();
  expect(await screen.findByRole('tab', { name: '팔로워 1' })).toBeVisible();
});

it('removes a confirmed unfollow even when refreshing the list fails', async () => {
  jest.mocked(apiClient.delete).mockImplementation(async () => {
    removed = true;
    return { status: 200 };
  });
  const read = jest.mocked(apiClient.get).getMockImplementation()!;
  jest.mocked(apiClient.get).mockImplementation(async (url, config) => {
    if (removed && url === '/friends/following') throw new Error('offline');
    return read(url, config);
  });
  renderWithProviders(<FriendsRoute />);
  fireEvent.press(await screen.findByRole('button', { name: '한강러너님 팔로우 해제' }));
  fireEvent.press(screen.getByRole('button', { name: '팔로우 해제' }));
  expect(await screen.findByText('목록을 불러오지 못했어요')).toBeVisible();
  expect(screen.queryByRole('button', { name: '한강러너님 팔로우 해제' })).toBeNull();
  expect(await screen.findByRole('tab', { name: '팔로잉 0' })).toBeVisible();
});

it('shows a retry for a failed list without misrepresenting it as empty', async () => {
  const read = jest.mocked(apiClient.get).getMockImplementation()!;
  jest.mocked(apiClient.get).mockImplementationOnce(async (url, config) => {
    if (url === '/friends/following') throw new Error('offline');
    jest.mocked(apiClient.get).mockRejectedValueOnce(new Error('offline'));
    return read(url, config);
  });
  renderWithProviders(<FriendsRoute />);
  expect(await screen.findByText('목록을 불러오지 못했어요')).toBeVisible();
  expect(screen.queryByText('아직 팔로우한 친구가 없어요')).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: '다시 시도' }));
  await waitFor(() => expect(screen.getByText(following.nickname)).toBeVisible());
});

it('opens the search sheet with the profile already loaded by the list', async () => {
  renderWithProviders(<FriendsRoute />);
  expect(await screen.findByRole('tab', { name: '팔로워 1' })).toBeVisible();
  fireEvent.press(screen.getByRole('button', { name: '친구 찾기' }));
  expect(await screen.findByText('TH7R2 K9M4Q')).toBeVisible();
  const requests = jest.mocked(apiClient.get).mock.calls;
  expect(requests.filter(([url]) => url === '/friends/me')).toHaveLength(1);
});

it('opens the search sheet over followers and returns to the outgoing tab after following', async () => {
  mockParams = { tab: 'followers', search: '1' };
  jest.mocked(apiClient.post).mockResolvedValue({ data: { ...following, following: false } });
  jest.mocked(apiClient.put).mockResolvedValue({ status: 200 });
  renderWithProviders(<FriendsRoute />);
  fireEvent.changeText(screen.getByLabelText('친구 코드 10자리'), '0012345678');
  fireEvent.press(screen.getByRole('button', { name: '찾기' }));
  fireEvent.press(await screen.findByRole('button', { name: '팔로우' }));
  expect(await screen.findByRole('tab', { name: '팔로잉 1', selected: true })).toBeVisible();
  expect(screen.getByText('한강러너님을 팔로우했어요.')).toBeVisible();
  expect(screen.queryByLabelText('친구 코드 10자리')).toBeNull();
});
