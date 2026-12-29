import { routerMock } from '~/test-utils/mocks/native';
import { AppState } from 'react-native';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { useInvitationStore } from '../stores/invitationStore';
import FriendsRoute from '@/user/friends';
import { useAuthStore } from '~/features/auth/stores/authStore';
import { createUser } from '~/features/user/models/User';
import { i18n } from '~/i18n';
import { apiClient } from '~/services/api/client';
import { UI } from '~/shared/styles';
import { useUserStore } from '~/stores/user/userStore';
import { renderWithProviders } from '~/test-utils/renderWithProviders';

let mockParams: { tab?: string; search?: string; invite?: string };
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(),
}));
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

afterEach(() => jest.restoreAllMocks());

beforeEach(async () => {
  jest.resetAllMocks();
  jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: jest.fn() });
  useInvitationStore.setState({ current: null });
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
  expect(action).toHaveStyle({ minHeight: UI.height });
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

describe('invitation link', () => {
  const token = '0123456789abcdef'.repeat(2);
  const lookup = { data: { id: 31, inviter: follower } };
  const failure = (status: number, code: string) => ({
    isAxiosError: true,
    response: { status, data: { code } },
  });

  beforeEach(() => {
    useInvitationStore.setState({ current: { session, source: token } });
    jest.mocked(routerMock.setParams).mockImplementation(() => {
      mockParams = {};
    });
  });

  it('accepts once and refreshes both directions', async () => {
    let complete!: (value: unknown) => void;
    jest
      .mocked(apiClient.post)
      .mockResolvedValueOnce(lookup)
      .mockReturnValueOnce(new Promise((resolve) => (complete = resolve)));
    renderWithProviders(<FriendsRoute />);
    expect(await screen.findByText('새벽러너님과 친구가 될까요?')).toBeVisible();
    const action = screen.getByRole('button', { name: '수락' });
    act(() => {
      fireEvent.press(action);
      fireEvent.press(action);
    });
    fireEvent.press(screen.getByRole('button', { name: '나중에' }));
    expect(routerMock.setParams).not.toHaveBeenCalled();
    jest.mocked(apiClient.get).mockClear();
    await act(async () => complete({ status: 200 }));

    expect(jest.mocked(apiClient.post).mock.calls).toEqual([
      ['/friends/invitations/open', { token }, expect.anything()],
      ['/friends/invitations/accept', { invitationId: 31 }, { sessionSnapshot: session }],
    ]);
    expect(await screen.findByText('새벽러너님과 친구가 됐어요.')).toBeVisible();
    expect(screen.queryByRole('button', { name: '수락' })).toBeNull();
    expect(
      jest
        .mocked(apiClient.get)
        .mock.calls.map(([url]) => url)
        .sort(),
    ).toEqual(['/friends/following', '/friends/me']);
  });

  it.each([
    [failure(400, 'CANNOT_FOLLOW_SELF'), '내가 보낸 초대 링크예요.'],
    [failure(404, 'INVITATION_UNAVAILABLE'), '더 이상 사용할 수 없는 초대예요.'],
  ])('explains an invitation that cannot be accepted', async (error, message) => {
    jest.mocked(apiClient.post).mockRejectedValueOnce(error);
    renderWithProviders(<FriendsRoute />);
    expect(await screen.findByText(message)).toBeVisible();
    expect(screen.queryByRole('button', { name: '수락' })).toBeNull();
    const confirm = screen.getByRole('button', { name: '확인' });
    expect(confirm).toHaveStyle({ backgroundColor: UI.accent, minHeight: UI.height });
    fireEvent.press(confirm);
    await waitFor(() => expect(useInvitationStore.getState().current).toBeNull());
  });

  it('recovers from a failed read and a failed acceptance without leaving the sheet', async () => {
    jest
      .mocked(apiClient.post)
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(lookup)
      .mockRejectedValueOnce(new Error('offline'))
      .mockRejectedValueOnce(failure(404, 'INVITATION_UNAVAILABLE'));
    renderWithProviders(<FriendsRoute />);
    fireEvent.press(await screen.findByRole('button', { name: '다시 시도' }));
    fireEvent.press(await screen.findByRole('button', { name: '수락' }));
    expect(await screen.findByText('수락하지 못했어요. 다시 시도해 주세요.')).toBeVisible();
    fireEvent.press(screen.getByRole('button', { name: '수락' }));
    expect(await screen.findByText('더 이상 사용할 수 없는 초대예요.')).toBeVisible();
  });

  it('dismisses only the restored receipt without registering it again', async () => {
    useInvitationStore.setState({ current: { session, source: lookup.data } });
    jest.mocked(apiClient.post).mockResolvedValueOnce({ status: 200 });
    renderWithProviders(<FriendsRoute />);
    fireEvent.press(await screen.findByRole('button', { name: '나중에' }));
    await waitFor(() => expect(useInvitationStore.getState().current).toBeNull());
    expect(jest.mocked(apiClient.post).mock.calls).toEqual([
      ['/friends/invitations/dismiss', { invitationId: 31 }, { sessionSnapshot: session }],
    ]);
  });

  it('does not process a link attached to another account', async () => {
    useInvitationStore.setState({
      current: { session: { ...session, userId: 123 }, source: token },
    });
    renderWithProviders(<FriendsRoute />);
    expect(await screen.findByText('한강러너')).toBeVisible();
    expect(apiClient.post).not.toHaveBeenCalled();
  });

  it('ignores a malformed code', async () => {
    useInvitationStore.setState({ current: null });
    mockParams = { invite: 'H7T32PY6W' };
    renderWithProviders(<FriendsRoute />);
    expect(await screen.findByText('한강러너')).toBeVisible();
    expect(apiClient.post).not.toHaveBeenCalled();
  });
});
