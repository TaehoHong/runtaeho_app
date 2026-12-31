import { i18n } from '~/i18n';
import { useUserStore } from '~/stores/user/userStore';
import { getSessionSnapshot } from '~/features/auth/stores/authStore';
import { queryClient, queryKeys } from '~/services/queryClient';
import React from 'react';
import { Alert, ScrollView } from 'react-native';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { RunningFinishedScreen } from '~/features/running/screens/runningFinished/RunningFinishedScreen';
import { RunningState, useAppStore } from '~/stores/app/appStore';
import { renderWithProviders } from '~/test-utils/renderWithProviders';
import { resetAllStores } from '~/test-utils/resetState';

const mockUseRunning = jest.fn();
const mockUseShoeList = jest.fn();
const mockUpdateRunningRecord = jest.fn();
const mockAddPendingShoePatch = jest.fn();
const mockRetryPendingShoePatches = jest.fn();
const mockCheckAchievements = jest.fn();
jest.mock('~/features/achievements/api/achievementApi', () => ({
  achievementApi: {
    mine: async () => ({ achievedCount: 0, categories: [] }),
    check: (...args: unknown[]) => mockCheckAchievements(...args),
  },
}));
const mockSerializeReplay = jest.fn();
const mockGetRunningRecordItems = jest.fn();
const mockGetCurrentLeague = jest.fn();
const mockJoinLeague = jest.fn();
const mockUpdateParticipantDistance = jest.fn();
const mockRouterReplace = jest.fn();
const mockRouterPush = jest.fn();
const mockSetShareData = jest.fn();
const mockBeginEntryTransition = jest.fn();
let mockScreenFocused = true;

jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => () => void) => {
    require('react').useEffect(
      () => (mockScreenFocused ? effect() : undefined),
      [effect, mockScreenFocused],
    );
  },
  router: {
    push: (...args: unknown[]) => mockRouterPush(...args),
    replace: (...args: unknown[]) => mockRouterReplace(...args),
  },
}));

jest.mock('~/features/running/contexts/RunningContext', () => ({
  useRunning: () => mockUseRunning(),
}));

jest.mock('~/features/shoes/hooks/useActiveShoeChoices', () => ({
  useActiveShoeChoices: () => mockUseShoeList(),
}));

jest.mock('~/features/running/api/runningApi', () => ({
  runningService: {
    updateRunningRecord: (...args: unknown[]) => mockUpdateRunningRecord(...args),
    getRunningRecordItems: (...args: unknown[]) => mockGetRunningRecordItems(...args),
  },
}));

jest.mock('~/features/running/services/OfflineStorageService', () => ({
  offlineStorageService: {
    addPendingShoePatch: (...args: unknown[]) => mockAddPendingShoePatch(...args),
    retryPendingShoePatches: (...args: unknown[]) => mockRetryPendingShoePatches(...args),
    serializeReplay: (...args: unknown[]) => mockSerializeReplay(...args),
  },
}));

jest.mock('~/features/league/api/leagueApi', () => ({
  leagueService: {
    getCurrentLeague: (...args: unknown[]) => mockGetCurrentLeague(...args),
    joinLeague: (...args: unknown[]) => mockJoinLeague(...args),
    updateParticipantDistance: (...args: unknown[]) => mockUpdateParticipantDistance(...args),
  },
}));

jest.mock('~/shared/hooks', () => ({
  useBottomActionOffset: () => 0,
}));

jest.mock('~/features/share/stores/shareStore', () => ({
  useShareStore: {
    getState: () => ({
      setShareData: mockSetShareData,
    }),
  },
}));

jest.mock('~/features/share/stores/shareEntryTransitionStore', () => ({
  useShareEntryTransitionStore: {
    getState: () => ({
      beginEntryTransition: mockBeginEntryTransition,
    }),
  },
}));

jest.mock('~/features/running/components/ShoeSnapCarousel', () => ({
  ShoeSnapCarousel: ({
    shoes,
    selectedShoeId,
    onShoeSelect,
  }: {
    shoes: { id: number; model: string }[];
    selectedShoeId: number | null;
    onShoeSelect: (shoeId: number) => void;
  }) => {
    const { Text } = require('react-native');
    return (
      <>
        <Text testID="selection">{selectedShoeId ?? 'none'}</Text>
        {shoes.map(({ id, model }) => (
          <Text key={id} onPress={() => onShoeSelect(id)}>
            {model}
          </Text>
        ))}
      </>
    );
  },
}));

const mockCanOfferPushOptIn = jest.fn();
const mockMarkPushOptInOffered = jest.fn();
const mockEnablePush = jest.fn();
jest.mock('~/features/notifications/services/pushOptIn', () => ({
  canOfferPushOptIn: () => mockCanOfferPushOptIn(),
  markPushOptInOffered: () => mockMarkPushOptInOffered(),
  enablePush: (...args: unknown[]) => mockEnablePush(...args),
}));

describe('RunningFinishedScreen', () => {
  afterEach(() => queryClient.clear());

  beforeEach(() => {
    mockScreenFocused = true;
    jest.clearAllMocks();
    mockCanOfferPushOptIn.mockResolvedValue(false);
    mockMarkPushOptInOffered.mockResolvedValue(undefined);
    mockEnablePush.mockResolvedValue(true);
    resetAllStores();
    useUserStore.setState({
      currentUser: {
        id: 7,
        nickname: 'runner',
        userAccounts: [],
        level: 1,
        createdAt: new Date(0),
      },
    });
    useAppStore.getState().setRunningState(RunningState.Finished);

    mockUseRunning.mockReturnValue({
      currentRecord: {
        id: 303,
        distance: 2000,
        steps: 2000,
        cadence: 170,
        heartRate: 145,
        calorie: 120,
        durationSec: 600,
        startTimestamp: 1735689600,
      },
      resetRunning: () => useAppStore.getState().setRunningState(RunningState.Stopped),
      distance: 2000,
      stats: {
        bpm: 145,
        calories: 120,
        pace: { minutes: 5, seconds: 0 },
      },
      elapsedTime: 600,
      formatPace: jest.fn(
        (minutes: number, seconds: number) =>
          `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`,
      ),
      locations: [],
      currentSegmentItems: [],
    });

    mockUseShoeList.mockReturnValue({
      shoes: [
        {
          id: 11,
          brand: 'Nike',
          model: 'Pegasus',
          totalDistance: 1000,
          isMain: true,
          isEnabled: true,
        },
      ],
      mainShoe: {
        id: 11,
        brand: 'Nike',
        model: 'Pegasus',
        totalDistance: 1000,
        isMain: true,
        isEnabled: true,
      },
      isLoadingShoes: false,
    });

    mockUpdateRunningRecord.mockResolvedValue(undefined);
    mockAddPendingShoePatch.mockResolvedValue(undefined);
    mockRetryPendingShoePatches.mockResolvedValue(false);
    mockSerializeReplay.mockImplementation((action: () => Promise<boolean>) => action());
    mockCheckAchievements.mockResolvedValue({
      achievements: [],
      titles: [],
      rewardPoint: 0,
      totalPoint: 0,
    });
    mockGetRunningRecordItems.mockResolvedValue([]);
    mockGetCurrentLeague.mockRejectedValue(new Error('skip league'));
  });

  it('keeps a watch session local until a real server record ID is available', async () => {
    const running = mockUseRunning();
    mockUseRunning.mockReturnValue({
      ...running,
      currentRecord: {
        ...running.currentRecord,
        watchSessionId: 'live-watch',
        acceptanceStatus: 'PENDING',
      },
    });
    renderWithProviders(<RunningFinishedScreen />);
    expect(screen.queryByText('Pegasus')).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: '확인' }));
    await waitFor(() => expect(mockRouterReplace).toHaveBeenCalledWith('/(tabs)/league'));
    expect(mockAddPendingShoePatch).not.toHaveBeenCalled();
    expect(mockGetCurrentLeague).not.toHaveBeenCalled();
  });

  it('saves the shoe against the accepted watch record without adding the distance twice', async () => {
    const running = mockUseRunning();
    mockUseRunning.mockReturnValue({
      ...running,
      currentRecord: {
        ...running.currentRecord,
        watchSessionId: 'live-watch',
        acceptanceStatus: 'ACCEPTED',
      },
    });
    renderWithProviders(<RunningFinishedScreen />);
    fireEvent.press(screen.getByRole('button', { name: '확인' }));
    await waitFor(() => expect(mockRouterReplace).toHaveBeenCalledWith('/(tabs)/league'));
    expect(mockAddPendingShoePatch).toHaveBeenCalledWith(303, 11, getSessionSnapshot());
    expect(mockGetCurrentLeague).not.toHaveBeenCalled();
  });

  it('shows a short run summary without the minimum-distance notice or saved-record actions', () => {
    mockUseRunning.mockReturnValue({ ...mockUseRunning(), wasRunTooShort: true });
    renderWithProviders(<RunningFinishedScreen />);
    expect(screen.queryByText(/10m 미만.*저장되지 않았어요/)).toBeNull();
    expect(screen.queryByRole('button', { name: '공유하기' })).toBeNull();
    expect(screen.queryByText('Pegasus')).toBeNull();
    expect(screen.getByRole('button', { name: '확인' })).not.toBeDisabled();
  });

  it('keeps share and confirm available outside the scrolling summary and shoe choices', () => {
    renderWithProviders(<RunningFinishedScreen />);
    const body = within(screen.UNSAFE_getByType(ScrollView));
    expect(body.getByTestId('selection')).toBeOnTheScreen();
    expect(body.queryByRole('button', { name: '공유하기' })).toBeNull();
    expect(body.queryByText('확인')).toBeNull();
    const share = screen.getByRole('button', { name: '공유하기' });
    const confirm = screen.getByRole('button', { name: '확인' });
    expect(share).toBeEnabled();
    expect(confirm).toBeEnabled();
    expect(share).toHaveStyle({ minHeight: 48, flex: 1, minWidth: 0, paddingHorizontal: 0 });
    expect(confirm).toHaveStyle({ minHeight: 48 });
  });

  it('opens shoe registration without confirming or leaving the finished run', () => {
    mockUseShoeList.mockReturnValue({ shoes: [], mainShoe: null });
    renderWithProviders(<RunningFinishedScreen />);
    fireEvent.press(screen.getByRole('button', { name: '신발 추가하기' }));
    expect(mockRouterPush).toHaveBeenCalledWith('/shoes/add-shoe');
    expect(mockRouterReplace).not.toHaveBeenCalled();
    expect(useAppStore.getState().runningState).toBe(RunningState.Finished);
  });

  it('prevents confirmation while the full shoe list is loading', () => {
    const shoeChoices = mockUseShoeList();
    mockUseShoeList.mockReturnValue({ ...shoeChoices, isLoadingShoes: true });
    renderWithProviders(<RunningFinishedScreen />);

    const confirm = screen.getByRole('button', { name: '확인' });
    expect(confirm).toBeDisabled();
    fireEvent.press(confirm);
    expect(mockAddPendingShoePatch).not.toHaveBeenCalled();
    expect(mockRouterReplace).not.toHaveBeenCalled();
  });

  it('offers retry and allows completion without changing the shoe when choices are unavailable', async () => {
    const retry = jest.fn();
    mockUseShoeList.mockReturnValue({ shoes: [], mainShoe: null, hasError: true, retry });
    renderWithProviders(<RunningFinishedScreen />);

    expect(screen.getByText('신발 목록을 불러오지 못했어요.')).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('button', { name: '다시 시도' }));
    expect(retry).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByRole('button', { name: '확인' }));

    await waitFor(() => expect(mockRouterReplace).toHaveBeenCalledWith('/(tabs)/league'));
    expect(mockAddPendingShoePatch).not.toHaveBeenCalled();
  });

  it('RUN-FINISH-001 falls back to the main shoe when completing without an explicit selection', async () => {
    renderWithProviders(<RunningFinishedScreen />);

    fireEvent.press(screen.getByText('확인'));

    await waitFor(() => {
      expect(mockAddPendingShoePatch).toHaveBeenCalledWith(303, 11, getSessionSnapshot());
      expect(mockSerializeReplay).toHaveBeenCalledTimes(1);
      expect(mockRetryPendingShoePatches).toHaveBeenCalledWith(getSessionSnapshot());
      expect(mockRouterReplace).toHaveBeenCalledWith('/(tabs)/league');
    });
  });

  it('does not offer an unsavable shoe selection for a known duplicate', async () => {
    const running = mockUseRunning();
    mockUseRunning.mockReturnValue({
      ...running,
      currentRecord: { ...running.currentRecord, acceptanceStatus: 'DUPLICATE' },
    });
    renderWithProviders(<RunningFinishedScreen />);
    expect(screen.queryByText('Pegasus')).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: '확인' }));
    await waitFor(() => expect(mockRouterReplace).toHaveBeenCalledWith('/(tabs)/league'));
    expect(mockAddPendingShoePatch).not.toHaveBeenCalled();
  });

  it.each(['DUPLICATE', 'PERSONAL_ONLY'])(
    'shows no new earned points for %s and does not update league distance',
    async (acceptanceStatus) => {
      const running = mockUseRunning();
      mockUseRunning.mockReturnValue({
        ...running,
        currentRecord: { ...running.currentRecord, acceptanceStatus },
      });
      useUserStore.setState({ totalPoint: 350 });
      renderWithProviders(<RunningFinishedScreen />);

      expect(screen.getByText('획득 포인트')).toBeTruthy();
      expect(screen.getByText('0 P')).toBeTruthy();
      expect(screen.getByText('350 P')).toBeTruthy();
      fireEvent.press(screen.getByRole('button', { name: '공유하기' }));
      await waitFor(() => {
        expect(mockSetShareData).toHaveBeenCalledWith(expect.objectContaining({ earnedPoints: 0 }));
      });
      fireEvent.press(screen.getByText('확인'));
      await waitFor(() => {
        expect(mockRouterReplace).toHaveBeenCalledWith('/(tabs)/league');
      });

      expect(mockUpdateParticipantDistance).not.toHaveBeenCalled();
      expect(mockJoinLeague).not.toHaveBeenCalled();
      expect(useUserStore.getState().totalPoint).toBe(350);
    },
  );

  it.each([
    ['PENDING', '정산 예정', '4 P'],
    ['ACCEPTED', '획득 포인트', '+4 P'],
  ])(
    'shows the amount for a 460m %s run separately from the confirmed balance',
    (acceptanceStatus, label, amount) => {
      const running = mockUseRunning();
      mockUseRunning.mockReturnValue({
        ...running,
        distance: 460,
        currentRecord: { ...running.currentRecord, distance: 460, acceptanceStatus },
      });
      useUserStore.setState({ totalPoint: 350 });
      renderWithProviders(<RunningFinishedScreen />);
      expect(screen.getByText(label)).toBeTruthy();
      expect(screen.getByText(amount)).toBeTruthy();
      expect(screen.getByText('350 P')).toBeTruthy();
    },
  );

  it('keeps the rank captured before completion when confirming an already updated league', async () => {
    useAppStore.getState().setLeagueBeforeRunningEnd({ sessionId: 1, rank: 8 });
    mockGetCurrentLeague.mockResolvedValue({
      sessionId: 1,
      participants: [{ id: 11, rank: 3, isMe: true }],
    });
    mockUpdateParticipantDistance.mockResolvedValue(undefined);
    renderWithProviders(<RunningFinishedScreen />);

    expect(useAppStore.getState().previousLeagueRank).toBeNull();

    fireEvent.press(screen.getByText('확인'));

    await waitFor(() => {
      expect(mockRouterReplace).toHaveBeenCalledWith('/(tabs)/league');
    });
    expect(useAppStore.getState().previousLeagueRank).toBe(8);
    expect(useAppStore.getState().leagueBeforeRunningEnd).toBeNull();
    expect(useAppStore.getState().runningState).toBe(RunningState.Stopped);
  });

  it('does not animate a previous-season rank when the user confirms after the season changes', async () => {
    useAppStore.getState().setLeagueBeforeRunningEnd({ sessionId: 1, rank: 8 });
    mockGetCurrentLeague.mockResolvedValue({
      sessionId: 2,
      participants: [{ id: 12, rank: 3, isMe: true }],
    });
    mockUpdateParticipantDistance.mockResolvedValue(undefined);
    renderWithProviders(<RunningFinishedScreen />);

    fireEvent.press(screen.getByText('확인'));

    await waitFor(() => {
      expect(mockRouterReplace).toHaveBeenCalledWith('/(tabs)/league');
    });
    expect(useAppStore.getState().previousLeagueRank).toBeNull();
    expect(useAppStore.getState().leagueBeforeRunningEnd).toBeNull();
  });

  it('begins the share entry transition before navigating to the share editor', async () => {
    renderWithProviders(<RunningFinishedScreen />);

    fireEvent.press(screen.getByRole('button', { name: '공유하기' }));

    await waitFor(() => {
      expect(mockSetShareData).toHaveBeenCalledWith(
        expect.objectContaining({
          distance: 2000,
          durationSec: 600,
          pace: '5\'00"/km',
        }),
      );
    });

    expect(mockBeginEntryTransition).toHaveBeenCalledTimes(1);
    expect(mockRouterPush).toHaveBeenCalledWith('/share/editor');

    const setShareDataOrder = mockSetShareData.mock.invocationCallOrder[0] ?? 0;
    const beginTransitionOrder = mockBeginEntryTransition.mock.invocationCallOrder[0] ?? 0;
    const pushOrder = mockRouterPush.mock.invocationCallOrder[0] ?? 0;

    expect(beginTransitionOrder).toBeGreaterThan(setShareDataOrder);
    expect(pushOrder).toBeGreaterThan(beginTransitionOrder);
  });

  it.each(['confirm', 'unmount', 'blur and refocus'])(
    'ignores a delayed share after %s',
    async (exit) => {
      let release!: (items: []) => void;
      mockGetRunningRecordItems.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            release = resolve;
          }),
      );
      const view = renderWithProviders(<RunningFinishedScreen />);
      fireEvent.press(screen.getByRole('button', { name: '공유하기' }));
      if (exit === 'confirm') {
        fireEvent.press(screen.getByText('확인'));
        await waitFor(() => expect(mockRouterReplace).toHaveBeenCalledWith('/(tabs)/league'));
      } else if (exit === 'unmount') {
        view.unmount();
      } else {
        mockScreenFocused = false;
        view.rerender(<RunningFinishedScreen />);
        mockScreenFocused = true;
        view.rerender(<RunningFinishedScreen />);
      }
      await act(async () => release([]));
      expect(mockSetShareData).not.toHaveBeenCalled();
      expect(mockBeginEntryTransition).not.toHaveBeenCalled();
      expect(mockRouterPush).not.toHaveBeenCalled();
      if (exit === 'blur and refocus') {
        fireEvent.press(screen.getByRole('button', { name: '공유하기' }));
        await waitFor(() => expect(mockRouterPush).toHaveBeenCalledWith('/share/editor'));
      }
    },
  );

  it('discards delayed route data after the active account changes', async () => {
    let release!: (items: []) => void;
    mockGetRunningRecordItems.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    );
    renderWithProviders(<RunningFinishedScreen />);

    fireEvent.press(screen.getByRole('button', { name: '공유하기' }));
    await act(async () => {
      useUserStore.setState({
        currentUser: {
          id: 8,
          nickname: 'other runner',
          userAccounts: [],
          level: 1,
          createdAt: new Date(0),
        },
      });
      release([]);
    });

    expect(mockSetShareData).not.toHaveBeenCalled();
    expect(mockBeginEntryTransition).not.toHaveBeenCalled();
    expect(mockRouterPush).not.toHaveBeenCalled();
  });

  it('opens one editor when share is tapped twice while loading the route', async () => {
    let release!: (items: []) => void;
    mockGetRunningRecordItems.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    );
    renderWithProviders(<RunningFinishedScreen />);
    const share = screen.getByRole('button', { name: '공유하기' });
    fireEvent.press(share);
    fireEvent.press(share);
    await act(async () => release([]));
    expect(mockGetRunningRecordItems).toHaveBeenCalledTimes(1);
    expect(mockRouterPush).toHaveBeenCalledTimes(1);
  });

  it('prefers finalized record data over live stats when preparing the finished-screen summary', async () => {
    mockUseRunning.mockReturnValue({
      currentRecord: {
        id: 303,
        distance: 2000,
        steps: 2000,
        cadence: 170,
        heartRate: 152,
        calorie: 120,
        durationSec: 600,
        startTimestamp: 1735689600,
      },
      resetRunning: jest.fn(),
      distance: 1200,
      stats: {
        bpm: 99,
        calories: 120,
        pace: { minutes: 0, seconds: 0 },
      },
      elapsedTime: 420,
      formatPace: jest.fn(
        (minutes: number, seconds: number) =>
          `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`,
      ),
      locations: [],
      currentSegmentItems: [],
    });

    renderWithProviders(<RunningFinishedScreen />);

    expect(screen.getByText('+20 P')).toBeTruthy();
    expect(screen.getByText('152')).toHaveAccessibleName('152 bpm');
    expect(screen.getByText('10:00')).toBeOnTheScreen();
    expect(screen.getByText('5\'00"/km')).toBeOnTheScreen();
    expect(screen.getByText('2.00')).toBeOnTheScreen();

    fireEvent.press(screen.getByRole('button', { name: '공유하기' }));

    await waitFor(() => {
      expect(mockSetShareData).toHaveBeenCalledWith(
        expect.objectContaining({
          distance: 2000,
          durationSec: 600,
          pace: '5\'00"/km',
          earnedPoints: 20,
          startTimestamp: '2025-01-01T00:00:00.000Z',
        }),
      );
    });
  });
  it.each([
    { distanceMeters: 9, expectedWrites: 0 },
    { distanceMeters: 10, expectedWrites: 1 },
  ])(
    'applies the durable shoe write boundary at $distanceMeters meters',
    async ({ distanceMeters, expectedWrites }) => {
      const running = mockUseRunning();
      mockUseRunning.mockReturnValue({
        ...running,
        distance: distanceMeters,
        wasRunTooShort: distanceMeters < 10,
        currentRecord: { ...running.currentRecord, distance: distanceMeters },
      });
      renderWithProviders(<RunningFinishedScreen />);

      fireEvent.press(screen.getByText('확인'));

      await waitFor(() => expect(mockRouterReplace).toHaveBeenCalledWith('/(tabs)/league'));
      expect(mockAddPendingShoePatch).toHaveBeenCalledTimes(expectedWrites);
      expect(useAppStore.getState().runningState).toBe(RunningState.Stopped);
    },
  );

  it('only queues one shoe write when confirmation is tapped twice while storage is pending', async () => {
    let releaseStorage!: () => void;
    mockAddPendingShoePatch.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          releaseStorage = resolve;
        }),
    );
    renderWithProviders(<RunningFinishedScreen />);
    const confirm = screen.getByText('확인');

    act(() => {
      fireEvent.press(confirm);
      fireEvent.press(confirm);
    });

    expect(mockAddPendingShoePatch).toHaveBeenCalledTimes(1);
    expect(mockRouterReplace).not.toHaveBeenCalled();
    await act(async () => {
      releaseStorage();
    });
    expect(mockRouterReplace).toHaveBeenCalledTimes(1);
  });

  it('does not replay a previous account shoe write or leave the screen after the account changes', async () => {
    let releaseStorage!: () => void;
    mockAddPendingShoePatch.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          releaseStorage = resolve;
        }),
    );
    renderWithProviders(<RunningFinishedScreen />);

    fireEvent.press(screen.getByText('확인'));
    await act(async () => {
      useUserStore.setState({
        currentUser: {
          id: 8,
          nickname: 'other',
          userAccounts: [],
          level: 1,
          createdAt: new Date(0),
        },
      });
      releaseStorage();
    });

    expect(mockRetryPendingShoePatches).not.toHaveBeenCalled();
    expect(mockGetCurrentLeague).not.toHaveBeenCalled();
    expect(mockRouterReplace).not.toHaveBeenCalled();
  });

  it.each(['archived', 'deleted'] as const)(
    'falls back to the active main shoe when its selected shoe is %s before confirmation',
    async (change) => {
      const { mainShoe } = mockUseShoeList();
      const selectedShoe = {
        id: 12,
        brand: 'Asics',
        model: 'Novablast',
        totalDistance: 800,
        isMain: false,
        isEnabled: true,
      };
      mockUseShoeList.mockReturnValue({
        shoes: [mainShoe, selectedShoe],
        mainShoe,
        isLoadingShoes: false,
      });
      const view = renderWithProviders(<RunningFinishedScreen />);
      expect(screen.getByTestId('selection')).toHaveTextContent('11');
      fireEvent.press(screen.getByText('Novablast'));
      expect(screen.getByTestId('selection')).toHaveTextContent('12');

      mockUseShoeList.mockReturnValue({
        shoes:
          change === 'archived' ? [mainShoe, { ...selectedShoe, isEnabled: false }] : [mainShoe],
        mainShoe,
        isLoadingShoes: false,
      });
      view.rerender(<RunningFinishedScreen />);
      expect(screen.getByTestId('selection')).toHaveTextContent('11');
      fireEvent.press(screen.getByText('확인'));

      await waitFor(() =>
        expect(mockAddPendingShoePatch).toHaveBeenCalledWith(303, 11, getSessionSnapshot()),
      );
    },
  );

  it('keeps the recorded shoe selected and sends it if it is active and there is no main shoe', async () => {
    const running = mockUseRunning();
    mockUseRunning.mockReturnValue({
      ...running,
      currentRecord: { ...running.currentRecord, shoeId: 12 },
    });
    mockUseShoeList.mockReturnValue({
      shoes: [{ id: 12, model: 'Novablast', isEnabled: true }],
      mainShoe: null,
      isLoadingShoes: false,
    });
    renderWithProviders(<RunningFinishedScreen />);

    expect(screen.getByTestId('selection')).toHaveTextContent('12');
    fireEvent.press(screen.getByText('확인'));

    await waitFor(() =>
      expect(mockAddPendingShoePatch).toHaveBeenCalledWith(303, 12, getSessionSnapshot()),
    );
  });

  it('does not queue a change for a stored record shoe absent from the active shoes', async () => {
    const running = mockUseRunning();
    mockUseRunning.mockReturnValue({
      ...running,
      currentRecord: { ...running.currentRecord, shoeId: 12 },
    });
    mockUseShoeList.mockReturnValue({
      shoes: [{ id: 12, model: 'Novablast', isEnabled: false }],
      mainShoe: null,
      isLoadingShoes: false,
    });
    renderWithProviders(<RunningFinishedScreen />);

    expect(screen.queryByText('Novablast')).toBeNull();
    fireEvent.press(screen.getByText('확인'));

    await waitFor(() => expect(mockRouterReplace).toHaveBeenCalledWith('/(tabs)/league'));
    expect(mockAddPendingShoePatch).not.toHaveBeenCalled();
  });

  it('resets the completed run without navigating after the focused screen is left', async () => {
    let releaseStorage!: () => void;
    mockAddPendingShoePatch.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          releaseStorage = resolve;
        }),
    );
    const view = renderWithProviders(<RunningFinishedScreen />);
    fireEvent.press(screen.getByText('확인'));

    mockScreenFocused = false;
    view.rerender(<RunningFinishedScreen />);
    await act(async () => {
      releaseStorage();
    });

    expect(useAppStore.getState().runningState).toBe(RunningState.Stopped);
    expect(mockRouterReplace).not.toHaveBeenCalled();
  });

  it('navigates when a focused confirmation synchronously unmounts the finished panel', async () => {
    const running = mockUseRunning();
    const resetRunning = jest.fn();
    mockUseRunning.mockReturnValue({ ...running, resetRunning });
    const view = renderWithProviders(<RunningFinishedScreen />);
    resetRunning.mockImplementation(() => view.unmount());

    fireEvent.press(screen.getByText('확인'));

    await waitFor(() => expect(mockRouterReplace).toHaveBeenCalledWith('/(tabs)/league'));
  });

  it('navigates after shoe selection is durable without waiting for replay', async () => {
    let finishReplay!: (saved: boolean) => void;
    mockRetryPendingShoePatches.mockImplementationOnce(
      () =>
        new Promise<boolean>((resolve) => {
          finishReplay = resolve;
        }),
    );
    renderWithProviders(<RunningFinishedScreen />);
    fireEvent.press(screen.getByText('확인'));
    await waitFor(() => expect(mockRouterReplace).toHaveBeenCalledWith('/(tabs)/league'));
    expect(mockAddPendingShoePatch).toHaveBeenCalledWith(303, 11, getSessionSnapshot());
    expect(mockRetryPendingShoePatches).toHaveBeenCalledTimes(1);
    expect(mockRouterReplace.mock.invocationCallOrder[0]).toBeGreaterThan(
      mockAddPendingShoePatch.mock.invocationCallOrder[0]!,
    );
    expect(mockCheckAchievements).not.toHaveBeenCalled();
    await act(async () => finishReplay(true));
    expect(mockCheckAchievements).toHaveBeenCalledWith(getSessionSnapshot());
  });

  it('keeps the finished screen and allows retry when durable shoe selection fails', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    try {
      mockAddPendingShoePatch.mockRejectedValueOnce(new Error('storage unavailable'));
      renderWithProviders(<RunningFinishedScreen />);
      fireEvent.press(screen.getByText('확인'));
      await waitFor(() => expect(alert).toHaveBeenCalled());
      expect(mockRouterReplace).not.toHaveBeenCalled();
      expect(mockRetryPendingShoePatches).not.toHaveBeenCalled();
      expect(useAppStore.getState().runningState).toBe(RunningState.Finished);
      fireEvent.press(screen.getByText('확인'));
      await waitFor(() => expect(mockRouterReplace).toHaveBeenCalledWith('/(tabs)/league'));
      expect(mockAddPendingShoePatch).toHaveBeenCalledTimes(2);
    } finally {
      alert.mockRestore();
    }
  });

  it.each(['language', 'blur', 'account'] as const)(
    'handles a delayed completion error when %s changes',
    async (change) => {
      const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
      let failSave!: (error: Error) => void;
      mockAddPendingShoePatch.mockImplementationOnce(
        () =>
          new Promise((_, reject) => {
            failSave = reject;
          }),
      );
      try {
        const view = renderWithProviders(<RunningFinishedScreen />);
        fireEvent.press(screen.getByText('확인'));
        if (change === 'language') {
          await act(async () => {
            await i18n.changeLanguage('ja');
          });
        } else if (change === 'blur') {
          mockScreenFocused = false;
          view.rerender(<RunningFinishedScreen />);
          mockScreenFocused = true;
          view.rerender(<RunningFinishedScreen />);
        } else {
          useUserStore.setState({
            currentUser: {
              id: 8,
              nickname: 'other',
              userAccounts: [],
              level: 1,
              createdAt: new Date(0),
            },
          });
        }
        await act(async () => {
          failSave(new Error('Storage failure'));
        });

        if (change === 'language') {
          expect(alert).toHaveBeenCalledWith('エラー', 'ランニングデータを保存できませんでした。');
        } else {
          expect(alert).not.toHaveBeenCalled();
        }
        expect(mockRouterReplace).not.toHaveBeenCalled();
      } finally {
        alert.mockRestore();
        await act(async () => {
          await i18n.changeLanguage('ko');
        });
      }
    },
  );

  it.each([false, true])(
    'refreshes the league after deferred joining only for the same session (switched=%s)',
    async (switched) => {
      const invalidate = jest.spyOn(queryClient, 'invalidateQueries').mockResolvedValue(undefined);
      let finishJoin!: () => void;
      mockGetCurrentLeague
        .mockResolvedValueOnce(null)
        .mockResolvedValue({ sessionId: 1, participants: [{ id: 11, rank: 3, isMe: true }] });
      mockJoinLeague.mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            finishJoin = resolve;
          }),
      );
      try {
        renderWithProviders(<RunningFinishedScreen />);
        fireEvent.press(screen.getByText('확인'));
        await waitFor(() => expect(mockRouterReplace).toHaveBeenCalledWith('/(tabs)/league'));
        expect(mockJoinLeague).toHaveBeenCalledTimes(1);
        expect(invalidate).not.toHaveBeenCalled();
        if (switched) {
          useUserStore.setState({
            currentUser: {
              id: 8,
              nickname: 'other runner',
              userAccounts: [],
              level: 1,
              createdAt: new Date(0),
            },
          });
        }
        await act(async () => finishJoin());
        if (switched) {
          expect(invalidate).not.toHaveBeenCalled();
          expect(mockUpdateParticipantDistance).not.toHaveBeenCalled();
        } else {
          expect(mockUpdateParticipantDistance).toHaveBeenCalledWith(11, 2000);
          expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.league.current });
        }
      } finally {
        invalidate.mockRestore();
      }
    },
  );

  describe('push opt-in', () => {
    const complete = async () => {
      renderWithProviders(<RunningFinishedScreen />);
      await act(async () => {});
      fireEvent.press(screen.getByRole('button', { name: '확인' }));
    };

    it.each(['알림 받기', '나중에 하기'])('continues to the league after %s', async (choice) => {
      mockCanOfferPushOptIn.mockResolvedValue(true);
      await complete();
      fireEvent.press(await screen.findByRole('button', { name: choice }));
      await waitFor(() => expect(mockRouterReplace).toHaveBeenCalledWith('/(tabs)/league'));
      expect(mockMarkPushOptInOffered).toHaveBeenCalledTimes(1);
      expect(mockEnablePush).toHaveBeenCalledTimes(choice === '알림 받기' ? 1 : 0);
      expect(useAppStore.getState().runningState).toBe(RunningState.Stopped);
    });

    it('still leaves the screen when turning push on fails', async () => {
      const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
      mockCanOfferPushOptIn.mockResolvedValue(true);
      mockEnablePush.mockRejectedValue(new Error('offline'));
      await complete();
      fireEvent.press(await screen.findByRole('button', { name: '알림 받기' }));
      await waitFor(() => expect(mockRouterReplace).toHaveBeenCalledWith('/(tabs)/league'));
      expect(alert).toHaveBeenCalled();
    });

    it.each([
      ['is unavailable', () => mockCanOfferPushOptIn.mockRejectedValue(new Error('offline'))],
      ['has not answered', () => mockCanOfferPushOptIn.mockReturnValue(new Promise(() => {}))],
    ])('does not hold the runner when the setting %s', async (_name, arrange) => {
      arrange();
      await complete();
      await waitFor(() => expect(mockRouterReplace).toHaveBeenCalledWith('/(tabs)/league'));
      expect(screen.queryByRole('button', { name: '알림 받기' })).toBeNull();
    });
  });
});
