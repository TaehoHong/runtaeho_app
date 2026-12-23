import '~/test-utils/mocks/native';
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { useAuthStore } from '~/features/auth/stores/authStore';
import { createUser } from '~/features/user/models/User';
import { i18n } from '~/i18n';
import { apiClient } from '~/services/api/client';
import { useUserStore } from '~/stores/user/userStore';
import { renderWithProviders } from '~/test-utils/renderWithProviders';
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

beforeEach(async () => {
  jest.resetAllMocks();
  await i18n.changeLanguage('ko');
  useAuthStore.setState({ sessionGeneration: 11 });
  useUserStore.setState({
    currentUser: createUser({ id: 7, nickname: '나' }),
    totalPoint: 50,
  });
});

it('settles past runs on opening, updates the balance and shows them once', async () => {
  jest.mocked(apiClient.get).mockResolvedValue({ data: mine });
  jest.mocked(apiClient.post).mockResolvedValue({
    data: {
      achievements: [{ code: 'RUNNING_DISTANCE', stage: 1, goal: 100_000 }],
      titles: ['한강 단골'],
      rewardPoint: 200,
      totalPoint: 250,
    },
  });
  renderWithProviders(<AchievementsScreen />);
  expect(await screen.findByLabelText('업적 1개 달성, +200P, 새 칭호 한강 단골')).toBeVisible();
  await waitFor(() => expect(useUserStore.getState().totalPoint).toBe(250));
  expect(apiClient.post).toHaveBeenCalledTimes(1);
});

it('opens a medal with its next goal, reward and coming title', async () => {
  jest.mocked(apiClient.get).mockResolvedValue({ data: mine });
  jest.mocked(apiClient.post).mockResolvedValue({ data: nothingNew });
  renderWithProviders(<AchievementsScreen />);
  fireEvent.press(
    await screen.findByRole('button', { name: '러닝 거리, 512.3km, 3단계 중 1단계' }),
  );
  expect(screen.getByText('누적 1,000km')).toBeVisible();
  expect(screen.getByText('+2,000P')).toBeVisible();
  expect(screen.getByText('태호군의 라이벌')).toBeVisible();
  expect(screen.getByLabelText('누적 100km, 달성')).toBeVisible();
});

it('still shows the cabinet when the check fails, and recovers from a failed read', async () => {
  jest.mocked(apiClient.post).mockRejectedValue(new Error('offline'));
  jest.mocked(apiClient.get).mockRejectedValueOnce(new Error('offline'));
  jest.mocked(apiClient.get).mockResolvedValue({ data: mine });
  renderWithProviders(<AchievementsScreen />);
  fireEvent.press(await screen.findByRole('button', { name: '다시 시도' }));
  expect(await screen.findByText('1 / 57')).toBeVisible();
});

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
