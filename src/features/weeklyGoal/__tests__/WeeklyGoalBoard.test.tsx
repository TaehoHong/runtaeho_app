import '~/test-utils/mocks/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { useAuthStore } from '~/features/auth/stores/authStore';
import { createUser } from '~/features/user/models/User';
import { completeRunningRecord } from '~/features/running/services/runningCompletion';
import { i18n } from '~/i18n';
import { apiClient } from '~/services/api/client';
import { useUserStore } from '~/stores/user/userStore';
import { renderWithProviders } from '~/test-utils/renderWithProviders';
import { GoalScoreboard } from '../components/GoalScoreboard';
import { WeeklyGoalBoard } from '../components/WeeklyGoalBoard';
import type { WeeklyGoal } from '../models/WeeklyGoal';

const mockEndCelebration = jest.fn();
const mockStartFinishCelebration = jest.fn(() => mockEndCelebration);

jest.mock('expo-router/react-navigation', () => ({ useIsFocused: () => true }));
jest.mock('~/services/api/client', () => ({ apiClient: { get: jest.fn(), put: jest.fn() } }));
jest.mock('~/features/character/session/services/CharacterService', () => ({
  characterService: { startFinishCelebration: () => mockStartFinishCelebration() },
}));

const inProgress: WeeklyGoal = {
  goalType: 'DAYS',
  goalValue: 3,
  weekStart: '2026-12-21',
  weekEnd: '2026-12-27',
  runDays: 2,
  distance: 7540,
  streakWeeks: 4,
  hasRestPass: true,
  restedLastWeek: false,
};
const unset: WeeklyGoal = { ...inProgress, goalType: null, goalValue: null, streakWeeks: 0 };

function renderBoard() {
  const view = renderWithProviders(<WeeklyGoalBoard />);
  fireEvent(view.UNSAFE_root.findAllByProps({ pointerEvents: 'box-none' })[0]!, 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 402, height: 437 } },
  });
  return view;
}

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  await i18n.changeLanguage('ko');
  useAuthStore.setState({ sessionGeneration: 11 });
  useUserStore.setState({ currentUser: createUser({ id: 7, nickname: '나' }) });
});

it('lets a new runner type any distance and shows the saved goal', async () => {
  jest.mocked(apiClient.get).mockResolvedValue({ data: unset });
  jest.mocked(apiClient.put).mockResolvedValue({
    data: { ...unset, goalType: 'DISTANCE', goalValue: 7500, distance: 0 },
  });
  renderBoard();
  fireEvent.press(await screen.findByRole('button', { name: '이번 주 목표 정하기' }));
  fireEvent.press(screen.getByRole('tab', { name: '거리' }));
  const save = screen.getByRole('button', { name: '이만큼 달릴래요' });
  expect(save).toBeDisabled();
  fireEvent.changeText(screen.getByLabelText('목표 거리 (km)'), '7.5');
  fireEvent.changeText(screen.getByLabelText('목표 거리 (km)'), '7.55');
  fireEvent.press(save);

  expect(await screen.findByRole('button', { name: '이번 주, 목표 7.5km 중 0km' })).toBeVisible();
  expect(apiClient.put).toHaveBeenCalledWith(
    '/weekly-goal',
    { goalType: 'DISTANCE', goalValue: 7500 },
    expect.anything(),
  );
  expect(screen.queryByRole('button', { name: '이만큼 달릴래요' })).toBeNull();
});

it('selects numbered days directly in the 횟수 tab and saves a DAYS target', async () => {
  jest.mocked(apiClient.get).mockResolvedValue({ data: unset });
  jest.mocked(apiClient.put).mockResolvedValue({ data: { ...inProgress, goalValue: 5 } });
  renderBoard();
  fireEvent.press(await screen.findByRole('button', { name: '이번 주 목표 정하기' }));
  expect(screen.getByRole('tab', { name: '횟수', selected: true })).toBeVisible();
  expect(screen.getByText('주 3일')).toBeVisible();
  expect(screen.getAllByRole('radio')).toHaveLength(7);
  fireEvent.press(screen.getByRole('radio', { name: '주 5일' }));
  expect(screen.getByText('주 5일')).toBeVisible();
  expect(screen.getByRole('radio', { name: '주 5일' })).toBeChecked();
  fireEvent.press(screen.getByRole('button', { name: '이만큼 달릴래요' }));
  expect(
    await screen.findByRole('button', { name: '이번 주, 목표 5일 중 2일, 4주 연속' }),
  ).toBeVisible();
  expect(apiClient.put).toHaveBeenCalledWith(
    '/weekly-goal',
    { goalType: 'DAYS', goalValue: 5 },
    expect.anything(),
  );
});

it('keeps the sheet and the choice when saving fails', async () => {
  jest.mocked(apiClient.get).mockResolvedValue({ data: inProgress });
  jest.mocked(apiClient.put).mockRejectedValue(new Error('offline'));
  renderBoard();
  fireEvent.press(
    await screen.findByRole('button', { name: '이번 주, 목표 3일 중 2일, 4주 연속' }),
  );
  fireEvent.press(screen.getByRole('radio', { name: '주 5일' }));
  fireEvent.press(screen.getByRole('button', { name: '이만큼 달릴래요' }));
  expect(await screen.findByRole('alert')).toBeVisible();
  expect(screen.getByRole('radio', { name: '주 5일' })).toBeChecked();
});

it('replaces a slow initial read when a run completes on the open board', async () => {
  let resolveOld!: (result: { data: WeeklyGoal }) => void;
  jest
    .mocked(apiClient.get)
    .mockReturnValueOnce(
      new Promise((resolve) => {
        resolveOld = resolve;
      }),
    )
    .mockResolvedValue({ data: { ...inProgress, runDays: 3 } });
  const { queryClient } = renderBoard();
  await act(async () => {
    await completeRunningRecord(
      {
        id: 1,
        distance: 1000,
        durationSec: 300,
        cadence: 0,
        heartRate: 0,
        calorie: 0,
        point: 10,
        acceptanceStatus: 'ACCEPTED',
      },
      { userId: 7, generation: 11 },
      0,
      queryClient,
    );
    resolveOld({ data: inProgress });
  });
  expect(
    await screen.findByRole('button', { name: '목표 달성!, 목표 3일 중 3일, 4주 연속' }),
  ).toBeVisible();
  await waitFor(() => expect(mockStartFinishCelebration).toHaveBeenCalledTimes(1));
});

it('celebrates an achieved goal once per week', async () => {
  jest.mocked(apiClient.get).mockResolvedValue({ data: { ...inProgress, runDays: 3 } });
  const first = renderBoard();
  await waitFor(() => expect(mockStartFinishCelebration).toHaveBeenCalledTimes(1));
  first.unmount();
  expect(mockEndCelebration).toHaveBeenCalled();

  renderBoard();
  await screen.findByRole('button', { name: '목표 달성!, 목표 3일 중 3일, 4주 연속' });
  await act(async () => {});
  expect(mockStartFinishCelebration).toHaveBeenCalledTimes(1);
});

it.each([
  ['다시 시도', 1],
  ['목표\n정하기', 2],
  ['目標を\n決める', 2],
] as const)('fits the scoreboard instruction %s without an extra line', (content, lines) => {
  renderWithProviders(
    <GoalScoreboard
      scale={3}
      sceneWidth={393}
      content={content}
      streakWeeks={0}
      accessibilityLabel={content}
      onPress={jest.fn()}
    />,
  );
  const instruction = screen.getByText(content, { normalizer: (text) => text });
  expect(instruction).toHaveProp('numberOfLines', lines);
  expect(instruction).toHaveProp('adjustsFontSizeToFit', true);
});
