import '~/test-utils/mocks/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, screen, waitFor } from '@testing-library/react-native';
import { useAuthStore } from '~/features/auth/stores/authStore';
import { createUser } from '~/features/user/models/User';
import { i18n } from '~/i18n';
import { apiClient } from '~/services/api/client';
import { useUserStore } from '~/stores/user/userStore';
import { renderWithProviders } from '~/test-utils/renderWithProviders';
import { FinishedRunAchievements } from '../screens/runningFinished/FinishedRunAchievements';

let mockAcceptanceStatus: string | undefined;
jest.mock('expo-router/react-navigation', () => ({ useIsFocused: () => true }));
jest.mock('../contexts/RunningContext', () => ({
  useRunning: () => ({ currentRecord: { id: 1, acceptanceStatus: mockAcceptanceStatus } }),
}));
jest.mock('~/services/api/client', () => ({ apiClient: { get: jest.fn(), post: jest.fn() } }));

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.mocked(apiClient.get).mockResolvedValue({ data: { achievedCount: 0, categories: [] } });
  await i18n.changeLanguage('ko');
  useAuthStore.setState({ sessionGeneration: 11 });
  useUserStore.setState({ currentUser: createUser({ id: 7, nickname: '나' }), totalPoint: 50 });
  jest.mocked(apiClient.post).mockResolvedValue({
    data: {
      achievements: [{ code: 'RUNNING_COUNT', stage: 1, goal: 1 }],
      titles: [],
      rewardPoint: 100,
      totalPoint: 150,
    },
  });
});

it('shows new medals and the raised balance for an accepted run', async () => {
  mockAcceptanceStatus = 'ACCEPTED';
  renderWithProviders(<FinishedRunAchievements />);
  expect(await screen.findByLabelText('업적 1개 달성, +100P')).toBeVisible();
  await waitFor(() => expect(useUserStore.getState().totalPoint).toBe(150));
});

it.each(['PENDING', 'DUPLICATE', 'PERSONAL_ONLY', undefined])(
  'does not ask the server about a %s run',
  async (status) => {
    mockAcceptanceStatus = status;
    renderWithProviders(<FinishedRunAchievements />);
    await act(async () => {});
    expect(apiClient.post).not.toHaveBeenCalled();
  },
);
