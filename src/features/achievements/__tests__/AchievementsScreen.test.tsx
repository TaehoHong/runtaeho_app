import '~/test-utils/mocks/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { AppState } from 'react-native';
import { useAuthStore } from '~/features/auth/stores/authStore';
import { createUser } from '~/features/user/models/User';
import { i18n } from '~/i18n';
import { apiClient } from '~/services/api/client';
import { queryKeys } from '~/services/queryClient';
import { useUserStore } from '~/stores/user/userStore';
import { renderWithProviders } from '~/test-utils/renderWithProviders';
import { createTestQueryClient } from '~/test-utils/queryClient';
import { checkAchievements } from '../queries/achievementQueries';
import { MedalSheet } from '../components/MedalSheet';
import { TitleSheet } from '../components/TitleSheet';
import { AchievementsScreen } from '../screens/AchievementsScreen';

jest.mock('expo-router', () => ({ router: { back: jest.fn() } }));
jest.mock('expo-router/react-navigation', () => ({ useIsFocused: () => true }));
jest.mock('~/services/api/client', () => ({
  apiClient: { get: jest.fn(), post: jest.fn(), put: jest.fn() },
}));

const mine = {
  achievedCount: 1,
  totalCount: 57,
  hasPending: true,
  categories: [
    {
      code: 'RUNNING_DISTANCE',
      value: 512_340,
      stages: [
        { goal: 100_000, rewardPoint: 200, isAchieved: true, title: '한강 단골' },
        { goal: 1_000_000, rewardPoint: 2000, isAchieved: false, title: null },
        { goal: 3_000_000, rewardPoint: 5000, isAchieved: false, title: '태호군의 라이벌' },
      ],
    },
  ],
};
const nothingNew = { achievements: [], titles: [], rewardPoint: 0, totalPoint: 50 };
const beforeGrant = {
  ...mine,
  achievedCount: 0,
  categories: mine.categories.map((category) => ({
    ...category,
    stages: category.stages.map((stage) => ({ ...stage, isAchieved: false })),
  })),
};
const granted = {
  achievements: [{ code: 'RUNNING_DISTANCE', stage: 1, goal: 100_000 }],
  titles: ['한강 단골'],
  rewardPoint: 200,
  totalPoint: 250,
};
const session = { generation: 11, userId: 7 };
const banner = '업적 1개 달성, +200P, 새 칭호 한강 단골';

beforeEach(async () => {
  AppState.currentState = 'active';
  jest.mocked(apiClient.get).mockReset();
  jest.mocked(apiClient.post).mockReset();
  jest.mocked(apiClient.put).mockReset();
  await AsyncStorage.clear();
  await i18n.changeLanguage('ko');
  useAuthStore.setState({ sessionGeneration: 11 });
  useUserStore.setState({
    currentUser: createUser({ id: 7, nickname: '나' }),
    totalPoint: 50,
  });
});

it('settles past runs on opening, updates the balance and shows them once', async () => {
  jest
    .mocked(apiClient.get)
    .mockResolvedValueOnce({ data: beforeGrant })
    .mockResolvedValue({ data: mine });
  jest.mocked(apiClient.post).mockResolvedValue({ data: granted });
  renderWithProviders(<AchievementsScreen />);
  const notice = await screen.findByLabelText(banner);
  expect(within(notice).getByText('업적 1개 달성')).toBeVisible();
  expect(within(notice).getByText('한강 단골')).toBeVisible();
  expect(within(notice).getByText('+200 P')).toBeVisible();
  await waitFor(() => expect(useUserStore.getState().totalPoint).toBe(250));
  expect(apiClient.post).toHaveBeenCalledTimes(1);
});

it('shows all earned stages and the formatted reward without a new title', async () => {
  jest.mocked(apiClient.get).mockResolvedValue({ data: beforeGrant });
  jest.mocked(apiClient.post).mockResolvedValue({
    data: {
      achievements: [
        { code: 'RUNNING_COUNT', stage: 1, goal: 1 },
        { code: 'RUNNING_COUNT', stage: 2, goal: 10 },
        { code: 'RUNNING_SINGLE', stage: 1, goal: 3000 },
      ],
      titles: [],
      rewardPoint: 1200,
      totalPoint: 1250,
    },
  });
  renderWithProviders(<AchievementsScreen />);
  const notice = await screen.findByLabelText('업적 3개 달성, +1,200P');
  expect(within(notice).getByText('업적 3개 달성')).toBeVisible();
  expect(within(notice).getByText('+1,200 P')).toBeVisible();
});

it('restores the server balance even when no medals are newly awarded', async () => {
  jest.mocked(apiClient.get).mockResolvedValue({ data: beforeGrant });
  jest.mocked(apiClient.post).mockResolvedValue({ data: { ...nothingNew, totalPoint: 250 } });
  renderWithProviders(<AchievementsScreen />);
  await waitFor(() => expect(useUserStore.getState().totalPoint).toBe(250));
  expect(screen.queryByLabelText(banner)).toBeNull();
});

it('invalidates both current and paged point history after a grant', async () => {
  const client = createTestQueryClient();
  const recent = queryKeys.point.recentHistory(new Date(0));
  const older = queryKeys.point.infiniteHistory({ initialCursor: 8 });
  client.setQueryData(recent, { content: [] });
  client.setQueryData(older, { pages: [] });
  jest.mocked(apiClient.get).mockResolvedValue({ data: beforeGrant });
  jest.mocked(apiClient.post).mockResolvedValue({ data: granted });
  await checkAchievements(client, session);
  await waitFor(() => expect(client.getQueryState(recent)?.isInvalidated).toBe(true));
  expect(client.getQueryState(older)?.isInvalidated).toBe(true);
});

it('discards a slow cabinet read started before the grant', async () => {
  jest.mocked(apiClient.get).mockResolvedValue({ data: beforeGrant });
  jest.mocked(apiClient.post).mockResolvedValueOnce({ data: nothingNew });
  await checkAchievements(createTestQueryClient(), session);
  let resolveOld!: (value: { data: typeof beforeGrant }) => void;
  jest
    .mocked(apiClient.get)
    .mockReturnValueOnce(
      new Promise((resolve) => {
        resolveOld = resolve;
      }),
    )
    .mockResolvedValue({ data: mine });
  jest.mocked(apiClient.post).mockResolvedValue({ data: granted });
  renderWithProviders(<AchievementsScreen />);
  await waitFor(() => expect(apiClient.post).toHaveBeenCalledTimes(2));
  await act(async () => resolveOld({ data: beforeGrant }));
  expect(await screen.findByLabelText(banner)).toBeVisible();
  expect(await screen.findByText('1 / 57')).toBeVisible();
  expect(screen.queryByText('0 / 57')).toBeNull();
});

it('recovers a lost grant response once on the next cabinet visit across logins', async () => {
  jest.mocked(apiClient.get).mockResolvedValue({ data: beforeGrant });
  jest.mocked(apiClient.post).mockRejectedValueOnce(new Error('response lost'));
  await expect(checkAchievements(createTestQueryClient(), session)).rejects.toThrow(
    'response lost',
  );
  useAuthStore.setState({ sessionGeneration: 12 });
  jest.mocked(apiClient.get).mockImplementation(async (url) => ({
    data: url === '/titles/me' ? [{ name: '한강 단골', isAcquired: true }] : mine,
  }));
  jest.mocked(apiClient.post).mockResolvedValue({ data: { ...nothingNew, totalPoint: 250 } });
  const first = renderWithProviders(<AchievementsScreen />);
  expect(await screen.findByLabelText(banner)).toBeVisible();
  expect(useUserStore.getState().totalPoint).toBe(250);
  first.unmount();

  renderWithProviders(<AchievementsScreen />);
  expect(await screen.findByText('1 / 57')).toBeVisible();
  await waitFor(() => expect(apiClient.post).toHaveBeenCalledTimes(3));
  await act(async () => {});
  expect(screen.queryByLabelText(banner)).toBeNull();
  expect(useUserStore.getState().totalPoint).toBe(250);
});

it('keeps the grant and balance available when device storage fails', async () => {
  jest.mocked(AsyncStorage.getItem).mockRejectedValueOnce(new Error('storage unavailable'));
  jest.mocked(apiClient.get).mockResolvedValue({ data: mine });
  jest.mocked(apiClient.post).mockResolvedValue({ data: granted });
  renderWithProviders(<AchievementsScreen />);
  expect(await screen.findByLabelText(banner)).toBeVisible();
  expect(useUserStore.getState().totalPoint).toBe(250);
});

it('leaves an unmounted banner pending and does not replay it for another account', async () => {
  let release!: (value: { data: typeof granted }) => void;
  jest.mocked(apiClient.get).mockResolvedValue({ data: beforeGrant });
  jest.mocked(apiClient.post).mockReturnValueOnce(
    new Promise((resolve) => {
      release = resolve;
    }),
  );
  const first = renderWithProviders(<AchievementsScreen />);
  await waitFor(() => expect(apiClient.post).toHaveBeenCalledTimes(1));
  first.unmount();
  await act(async () => release({ data: granted }));
  expect(useUserStore.getState().totalPoint).toBe(250);

  jest.mocked(apiClient.get).mockImplementation(async (url) => ({
    data: url === '/titles/me' ? [{ name: '한강 단골', isAcquired: true }] : mine,
  }));
  jest.mocked(apiClient.post).mockResolvedValue({ data: { ...nothingNew, totalPoint: 300 } });
  useUserStore.setState({ currentUser: createUser({ id: 8, nickname: '다른 러너' }) });
  const second = renderWithProviders(<AchievementsScreen />);
  await waitFor(() => expect(useUserStore.getState().totalPoint).toBe(300));
  expect(screen.queryByLabelText(banner)).toBeNull();
  second.unmount();

  useUserStore.setState({ currentUser: createUser({ id: 7, nickname: '나' }) });
  jest.mocked(apiClient.post).mockResolvedValue({ data: { ...nothingNew, totalPoint: 250 } });
  renderWithProviders(<AchievementsScreen />);
  expect(await screen.findByLabelText(banner)).toBeVisible();
  expect(useUserStore.getState().totalPoint).toBe(250);
});

it('does not consume a banner while the app is in the background', async () => {
  AppState.currentState = 'background';
  jest
    .mocked(apiClient.get)
    .mockResolvedValueOnce({ data: beforeGrant })
    .mockResolvedValue({ data: mine });
  jest.mocked(apiClient.post).mockResolvedValue({ data: granted });
  const first = renderWithProviders(<AchievementsScreen />);
  await screen.findByLabelText(banner);
  first.unmount();

  AppState.currentState = 'active';
  jest.mocked(apiClient.get).mockImplementation(async (url) => ({
    data: url === '/titles/me' ? [{ name: '한강 단골', isAcquired: true }] : mine,
  }));
  jest.mocked(apiClient.post).mockResolvedValue({ data: { ...nothingNew, totalPoint: 250 } });
  renderWithProviders(<AchievementsScreen />);
  expect(await screen.findByLabelText(banner)).toBeVisible();
});

it('opens a medal with its next goal, reward and coming title', async () => {
  jest
    .mocked(apiClient.get)
    .mockImplementation(async (url) => ({ data: url === '/titles/me' ? [] : mine }));
  jest.mocked(apiClient.post).mockResolvedValue({ data: nothingNew });
  renderWithProviders(<AchievementsScreen />);
  fireEvent.press(
    await screen.findByRole('button', { name: '러닝 거리, 512.3km, 3단계 중 1단계' }),
  );
  expect(screen.getByText('누적 1,000km')).toBeVisible();
  expect(screen.queryByText('1km 이상만 인정')).toBeNull();
  expect(screen.getByText('+2,000P')).toBeVisible();
  expect(screen.getByText('누적 3,000km · 칭호 태호군의 라이벌')).toBeVisible();
  expect(screen.getByLabelText('누적 100km, 달성')).toBeVisible();
});

it('still shows the cabinet when the check fails, and recovers from a failed read', async () => {
  jest.mocked(apiClient.post).mockRejectedValue(new Error('offline'));
  jest.mocked(apiClient.get).mockRejectedValue(new Error('offline'));
  renderWithProviders(<AchievementsScreen />);
  const retry = await screen.findByRole('button', { name: '다시 시도' });
  jest.mocked(apiClient.get).mockResolvedValue({ data: mine });
  fireEvent.press(retry);
  expect(await screen.findByText('1 / 57')).toBeVisible();
});

it.each(['RUNNING_COUNT', 'SHOE'])(
  'shows the 1km requirement in %s details even after completion',
  (code) => {
    renderWithProviders(
      <MedalSheet
        category={{
          code,
          value: 10,
          stages: [{ goal: 10, rewardPoint: 100, isAchieved: true, title: null }],
        }}
        onClose={jest.fn()}
      />,
    );
    expect(screen.getByText('1km 이상만 인정')).toBeVisible();
  },
);

describe('TitleSheet', () => {
  const titles = [
    { id: 1, name: '새싹 러너', description: '첫 러닝', isAcquired: true, isMain: true },
    { id: 4, name: '진짜 마라토너', description: '한 번에 42km', isAcquired: false, isMain: false },
  ];
  const session = { generation: 11, userId: 7 };

  it('hides the title and keeps a locked one unselectable', async () => {
    const onClose = jest.fn();
    jest.mocked(apiClient.put).mockResolvedValue({ data: [] });
    renderWithProviders(<TitleSheet titles={titles} session={session} onClose={onClose} />);
    const locked = screen.getByRole('radio', { name: '진짜 마라토너, 한 번에 42km' });
    expect(locked).toBeDisabled();
    expect(
      within(screen.getByRole('radio', { name: /새싹 러너/ })).getByText('사용 중'),
    ).toBeVisible();
    fireEvent.press(screen.getByRole('button', { name: '칭호 숨기기' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(apiClient.put).toHaveBeenCalledWith(
      '/titles/main',
      { titleId: null },
      expect.anything(),
    );
  });

  it('stays open with an error when saving fails', async () => {
    const onClose = jest.fn();
    jest.mocked(apiClient.put).mockRejectedValue(new Error('offline'));
    renderWithProviders(<TitleSheet titles={titles} session={session} onClose={onClose} />);
    fireEvent.press(screen.getByRole('radio', { name: /새싹 러너/ }));
    expect(await screen.findByRole('alert')).toBeVisible();
    expect(onClose).not.toHaveBeenCalled();
  });
});
