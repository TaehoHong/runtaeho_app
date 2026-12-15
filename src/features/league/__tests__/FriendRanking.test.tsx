import { AppState } from 'react-native';
import { routerMock } from '~/test-utils/mocks/native';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { useAuthStore } from '~/features/auth/stores/authStore';
import type { FriendRankingResponse } from '~/features/follow/models/Follow';
import { createUser } from '~/features/user/models/User';
import { i18n } from '~/i18n';
import { apiClient } from '~/services/api/client';
import { useUserStore } from '~/stores/user/userStore';
import { renderWithProviders } from '~/test-utils/renderWithProviders';
import { FriendRanking } from '../screens/league/FriendRanking';

let mockFocused = true;
jest.mock('expo-router/react-navigation', () => ({ useIsFocused: () => mockFocused }));
jest.mock('~/services/api/client', () => ({ apiClient: { get: jest.fn() } }));

const session = { generation: 17, userId: 42 };
const me = {
  id: session.userId,
  nickname: '러너',
  rank: 1,
  distance: 12000,
  avatar: null,
  me: true,
};
const friend = { id: 81, nickname: '바람러너', rank: 1, distance: 12000, avatar: null, me: false };
const zero = { id: 82, nickname: '영미터', rank: 3, distance: 0, avatar: null, me: false };
const ranking: FriendRankingResponse = {
  startDate: '2026-12-14',
  endDate: '2026-12-20',
  followingCount: 2,
  entries: [me, friend, zero],
};

beforeEach(async () => {
  jest.resetAllMocks();
  mockFocused = true;
  jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: jest.fn() });
  await i18n.changeLanguage('ko');
  useAuthStore.setState({ sessionGeneration: session.generation });
  useUserStore.setState({ currentUser: createUser({ id: session.userId, nickname: '나' }) });
});

afterEach(() => jest.restoreAllMocks());

it('uses the server week, metre distances and tied ranks, excluding zero-distance runners', async () => {
  jest.mocked(apiClient.get).mockResolvedValue({ data: ranking });
  renderWithProviders(<FriendRanking />);
  expect(await screen.findByText('12.14 (월) – 12.20 (일)')).toBeVisible();
  expect(screen.getByText('나')).toBeVisible();
  expect(screen.getByText(friend.nickname)).toBeVisible();
  expect(screen.getAllByText('12.00 km')).toHaveLength(2);
  expect(screen.getAllByText('1')).toHaveLength(2);
  expect(screen.queryByText(zero.nickname)).toBeNull();
  expect(screen.queryByRole('switch')).toBeNull();
  expect(apiClient.get).toHaveBeenCalledWith(
    '/friends/ranking',
    expect.objectContaining({ sessionSnapshot: session }),
  );
});

it.each([0, 2])(
  'distinguishes no following (%i) from no shared records without ranking oneself',
  async (followingCount) => {
    jest
      .mocked(apiClient.get)
      .mockResolvedValue({ data: { ...ranking, followingCount, entries: [me] } });
    renderWithProviders(<FriendRanking />);
    const message =
      followingCount === 0 ? '아직 팔로우한 친구가 없어요' : '친구가 공유한 기록이 없어요';
    expect(await screen.findByText(message)).toBeVisible();
    expect(screen.getByText('12.00 km')).toBeVisible();
    expect(screen.queryByText('1')).toBeNull();
    const search = screen.queryByRole('button', { name: '친구 찾기' });
    expect(Boolean(search)).toBe(followingCount === 0);
    if (search) {
      fireEvent.press(search);
      expect(routerMock.push).toHaveBeenCalledWith({
        pathname: '/user/friends',
        params: { search: '1' },
      });
    }
  },
);

it('clears former public distances on a focus error and recovers with the current response', async () => {
  jest
    .mocked(apiClient.get)
    .mockResolvedValueOnce({ data: ranking })
    .mockRejectedValueOnce(new Error('network'))
    .mockResolvedValueOnce({ data: { ...ranking, entries: [me] } });
  const view = renderWithProviders(<FriendRanking />);
  expect(await screen.findByText(friend.nickname)).toBeVisible();
  mockFocused = false;
  view.rerender(<FriendRanking />);
  mockFocused = true;
  view.rerender(<FriendRanking />);
  expect(await screen.findByText('친구 순위를 불러오지 못했어요')).toBeVisible();
  expect(screen.queryByText(friend.nickname)).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: '다시 시도' }));
  expect(await screen.findByText('친구가 공유한 기록이 없어요')).toBeVisible();
  expect(screen.queryByText(friend.nickname)).toBeNull();
});

it('does not display a previous generation response after a same-user session replacement', async () => {
  let finish!: () => void;
  jest
    .mocked(apiClient.get)
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = () => resolve({ data: ranking });
        }),
    )
    .mockResolvedValueOnce({ data: { ...ranking, entries: [{ ...me, distance: 3100 }] } });
  renderWithProviders(<FriendRanking />);
  act(() => useAuthStore.setState({ sessionGeneration: session.generation + 1 }));
  expect(await screen.findByText('3.10 km')).toBeVisible();
  await act(async () => finish());
  expect(screen.getByText('3.10 km')).toBeVisible();
  expect(screen.queryByText(friend.nickname)).toBeNull();
  expect(apiClient.get).toHaveBeenLastCalledWith(
    '/friends/ranking',
    expect.objectContaining({
      sessionSnapshot: { ...session, generation: session.generation + 1 },
    }),
  );
});
