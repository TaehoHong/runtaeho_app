import React from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { renderWithProviders } from '~/test-utils/renderWithProviders';
import { LeagueResultDetailScreen } from '../screens/leagueResultDetail/LeagueResultDetailScreen';
import { routerMock } from '~/test-utils/mocks/native';
import LeagueScreen from '@/(tabs)/league';
import { RunningScreen } from '~/features/running/screens/running/RunningScreen';
import { useAppStore, RunningState } from '~/stores/app/appStore';
import { useLeagueCheckStore } from '~/stores/league/leagueCheckStore';
import { useAuthStore } from '~/features/auth/stores/authStore';
import { useUserStore } from '~/stores/user/userStore';
import { createUser } from '~/features/user/models/User';
import { apiClient } from '~/services/api/client';
import { LeagueResultStatus, LeagueTierType, type LeagueResult } from '../models';

const mockFocusContext = React.createContext(true);
jest.mock('expo-router/react-navigation', () => ({
  useIsFocused: () => require('react').useContext(mockFocusContext),
  useFocusEffect: (effect: React.EffectCallback) => {
    const React = require('react');
    const focused = React.useContext(mockFocusContext);
    React.useEffect(() => {
      if (focused) return effect();
    }, [focused, effect]);
  },
}));
jest.mock('expo-router', () => ({
  router: require('~/test-utils/mocks/native').routerMock,
  useRouter: () => require('~/test-utils/mocks/native').routerMock,
  useFocusEffect: (effect: React.EffectCallback) =>
    require('expo-router/react-navigation').useFocusEffect(effect),
}));
jest.mock('~/services/TokenRefreshInterceptor', () => ({
  tokenRefreshInterceptor: {
    validateAndRefreshIfNeeded: jest.fn().mockResolvedValue(undefined),
    handleResponseError: (error: unknown) => Promise.reject(error),
  },
}));
jest.mock('~/features', () => ({
  useAuthStore: require('~/features/auth/stores/authStore').useAuthStore,
}));
jest.mock('~/features/character/session/hooks', () => ({
  useCharacterBootstrap: () => ({
    isReady: false,
    isCharacterStarted: false,
    isInitialAvatarSynced: false,
    startCharacter: jest.fn(),
  }),
}));
jest.mock('~/features/character/session/services/CharacterService', () => ({
  characterService: { runWhenReady: jest.fn() },
}));
jest.mock('~/features/running/contexts/RunningContext', () => ({
  RunningProvider: ({ children }: React.PropsWithChildren) => children,
}));
jest.mock('~/features/running/screens/runningFinished/FinishedRunAchievements', () => ({
  FinishedRunAchievements: () => null,
}));
jest.mock('~/features/running/screens/running/RunningControlPanel', () => ({
  RunningControlPanel: () => null,
}));
jest.mock('~/features/league/hooks/useLeagueViewModel', () => ({
  useLeagueViewModel: () => ({ formattedData: null, handleRefresh: mockRefresh }),
}));
jest.mock('../screens/leagueResultDetail/LeagueResultCharacterView', () => ({
  LeagueResultCharacterView: () => null,
}));
const mockRefresh = jest.fn();
const pending: LeagueResult = {
  previousTier: LeagueTierType.BRONZE,
  currentTier: LeagueTierType.SILVER,
  resultStatus: LeagueResultStatus.PROMOTED,
  finalRank: 1,
  totalParticipants: 12,
  totalDistance: 1000,
  rewardPoints: 100,
  participants: [],
};
let complete!: (value: LeagueResult | null) => void;
let requestCount = 0;
const originalAdapter = apiClient.defaults.adapter;
const appStateListeners = new Set<(state: AppStateStatus) => void>();
const emitAppStates = async (states: readonly AppStateStatus[]) => {
  for (const state of states) {
    await act(async () => appStateListeners.forEach((listener) => listener(state)));
  }
};
function Screens({ focused }: { focused: 'running' | 'league' | 'other' | 'both' }) {
  return (
    <>
      <mockFocusContext.Provider value={focused === 'running' || focused === 'both'}>
        <RunningScreen />
      </mockFocusContext.Provider>
      <mockFocusContext.Provider value={focused === 'league' || focused === 'both'}>
        <LeagueScreen />
      </mockFocusContext.Provider>
    </>
  );
}
beforeEach(() => {
  useAppStore.getState().resetAppState();
  useLeagueCheckStore.getState().reset();
  useAuthStore.setState({ isLoggedIn: true, accessToken: 'test-token', tokensRevoked: false });
  useUserStore.setState({ currentUser: createUser({ id: 1, nickname: 'User 1' }) });
  requestCount = 0;
  appStateListeners.clear();
  jest.mocked(AppState.addEventListener).mockImplementation((_event, listener) => {
    appStateListeners.add(listener);
    return { remove: () => appStateListeners.delete(listener) };
  });
  apiClient.defaults.adapter = async (config) => {
    requestCount += 1;
    const data = await new Promise<LeagueResult | null>((resolve) => {
      complete = resolve;
    });
    return { config, data, status: 200, statusText: 'OK', headers: {} };
  };
});
afterEach(() => {
  if (originalAdapter) apiClient.defaults.adapter = originalAdapter;
  else delete apiClient.defaults.adapter;
});

it.each(['running', 'league', 'both'] as const)(
  'delivers one result with both screens mounted and %s focused',
  async (focused) => {
    const view = render(<Screens focused="league" />);
    await waitFor(() => expect(requestCount).toBe(1));
    view.rerender(<Screens focused={focused} />);
    await act(async () => {
      complete(pending);
    });
    expect(routerMock.push).toHaveBeenCalledTimes(1);
    expect(routerMock.push).toHaveBeenCalledWith({
      pathname: '/league/result',
      params: { resultData: JSON.stringify(pending) },
    });
    expect(useLeagueCheckStore.getState().pendingResult).toBeNull();
  },
);

it('preserves the result while both tabs are hidden and consumes it on focus once', async () => {
  const view = render(<Screens focused="league" />);
  await waitFor(() => expect(requestCount).toBe(1));
  view.rerender(<Screens focused="other" />);
  await act(async () => {
    complete(pending);
  });
  expect(routerMock.push).not.toHaveBeenCalled();
  expect(useLeagueCheckStore.getState().pendingResult).toEqual(pending);
  view.rerender(<Screens focused="running" />);
  expect(routerMock.push).toHaveBeenCalledTimes(1);
  view.rerender(<Screens focused="league" />);
  expect(routerMock.push).toHaveBeenCalledTimes(1);
});

it('drops the previous session pending result on reset and delivers the new result after focus', async () => {
  const view = render(<Screens focused="league" />);
  await waitFor(() => expect(requestCount).toBe(1));
  view.rerender(<Screens focused="other" />);
  await act(async () => {
    complete(pending);
  });
  act(() => {
    useAuthStore.getState().logout();
    useAuthStore.setState({ isLoggedIn: true, tokensRevoked: false, accessToken: 'next-token' });
    useUserStore.setState({ currentUser: createUser({ id: 2, nickname: 'User 2' }) });
    useLeagueCheckStore.getState().reset();
  });
  view.rerender(<Screens focused="league" />);
  await waitFor(() => expect(requestCount).toBe(2));
  expect(routerMock.push).not.toHaveBeenCalled();
  const nextResult = { ...pending, finalRank: 2, totalDistance: 2000 };
  await act(async () => {
    complete(nextResult);
  });
  expect(routerMock.push).toHaveBeenCalledTimes(1);
  expect(routerMock.push).toHaveBeenCalledWith({
    pathname: '/league/result',
    params: { resultData: JSON.stringify(nextResult) },
  });
});

it.each([RunningState.Running, RunningState.Paused, RunningState.Finished])(
  'preserves the result in %s until a focused screen is Stopped',
  async (runningState) => {
    useAppStore.getState().setRunningState(runningState);
    const view = render(<Screens focused="league" />);
    await waitFor(() => expect(requestCount).toBe(1));
    await act(async () => {
      complete(pending);
    });
    expect(routerMock.push).not.toHaveBeenCalled();
    expect(useLeagueCheckStore.getState().pendingResult).toEqual(pending);
    view.rerender(<Screens focused="running" />);
    expect(routerMock.push).not.toHaveBeenCalled();
    act(() => useAppStore.getState().setRunningState(RunningState.Stopped));
    expect(routerMock.push).toHaveBeenCalledTimes(1);
    expect(useLeagueCheckStore.getState().pendingResult).toBeNull();
  },
);

it.each(['running', 'league'] as const)(
  'shows a result settled in the background once after returning to the %s tab',
  async (focused) => {
    const view = render(<Screens focused="league" />);
    await waitFor(() => expect(requestCount).toBe(1));
    await act(async () => {
      complete(null);
    });
    view.rerender(<Screens focused={focused} />);
    await emitAppStates(['inactive', 'background', 'active']);
    expect(requestCount).toBe(2);
    await act(async () => {
      complete(pending);
    });
    expect(routerMock.push).toHaveBeenCalledTimes(1);
    expect(useLeagueCheckStore.getState().pendingResult).toBeNull();
  },
);

it.each([
  ['another tab is open', 'other', RunningState.Stopped, ['background', 'active']],
  ['a run is in progress', 'running', RunningState.Running, ['background', 'active']],
  ['the app was only interrupted', 'running', RunningState.Stopped, ['inactive', 'active']],
] as const)('does not check on return when %s', async (_reason, focused, runningState, states) => {
  useAppStore.getState().setRunningState(runningState);
  render(<Screens focused={focused} />);
  await emitAppStates(states);
  expect(requestCount).toBe(0);
});

it('uses the viewed participation even when the automatic route has no explicit ID', async () => {
  const participant = {
    rank: 1,
    nickname: 'Runner',
    profileImageUrl: null,
    distance: 1000,
    isBot: false,
  };
  const viewed = {
    ...pending,
    participants: [
      { ...participant, id: 22, isMe: false },
      { ...participant, id: 77, isMe: true, rank: 2 },
    ],
  };
  const post = jest.fn();
  apiClient.defaults.adapter = async (config) => {
    post(config.url);
    return { config, data: null, status: 200, statusText: 'OK', headers: {} };
  };
  renderWithProviders(<LeagueResultDetailScreen result={viewed} />);
  fireEvent.press(screen.getByRole('button', { name: '확인' }));
  await waitFor(() => expect(routerMock.back).toHaveBeenCalledTimes(2));
  expect(post).toHaveBeenCalledWith('/league/results/77/confirm');
});

it.each(['success', 'failure'])(
  'keeps a newly opened notification after late %s',
  async (outcome) => {
    const detail = (focused: boolean) => (
      <mockFocusContext.Provider value={focused}>
        <LeagueResultDetailScreen result={pending} participantId={77} />
      </mockFocusContext.Provider>
    );
    let settle!: () => void;
    apiClient.defaults.adapter = async (config) => {
      requestCount += 1;
      await new Promise<void>((resolve) => {
        settle = resolve;
      });
      if (outcome === 'failure') throw new Error('offline');
      return { config, data: null, status: 200, statusText: 'OK', headers: {} };
    };
    const view = renderWithProviders(detail(true));
    fireEvent.press(screen.getByRole('button', { name: '확인' }));
    await waitFor(() => expect(requestCount).toBe(1));
    view.rerender(detail(false));
    await act(async () => settle());
    await waitFor(() => expect(screen.getByRole('button', { name: '확인' })).toBeEnabled());
    expect(routerMock.back).not.toHaveBeenCalled();
  },
);

it.each([
  ['automatic', undefined, '/league/result/confirm'],
  ['notification', 42, '/league/results/42/confirm'],
] as const)(
  'returns after a failed %s confirmation and can show the unchecked result again',
  async (_entry, participantId, confirmUrl) => {
    const getResult = apiClient.defaults.adapter;
    if (typeof getResult !== 'function') throw new Error('Expected a test adapter');
    const post = jest.fn();
    apiClient.defaults.adapter = async (config) => {
      if (config.method === 'post') {
        post(config.url);
        throw new Error('server unavailable');
      }
      return getResult(config);
    };
    const quietError = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const tabs = render(<Screens focused={participantId === undefined ? 'league' : 'other'} />);
      if (participantId === undefined) {
        await waitFor(() => expect(requestCount).toBe(1));
        await act(async () => {
          complete(pending);
        });
        expect(routerMock.push).toHaveBeenCalledTimes(1);
        tabs.rerender(<Screens focused="other" />);
      }
      routerMock.push.mockClear();

      const detail = renderWithProviders(
        <LeagueResultDetailScreen result={pending} participantId={participantId} />,
      );
      fireEvent.press(screen.getByRole('button', { name: '확인' }));
      await waitFor(() => expect(routerMock.back).toHaveBeenCalledTimes(2));
      expect(post).toHaveBeenCalledWith(confirmUrl);
      expect(routerMock.push).not.toHaveBeenCalled();
      detail.unmount();

      const requestsBeforeReturn = requestCount;
      tabs.rerender(<Screens focused="league" />);
      await waitFor(() => expect(requestCount).toBe(requestsBeforeReturn + 1));
      await act(async () => {
        complete(pending);
      });
      expect(routerMock.push).toHaveBeenCalledTimes(1);
      expect(routerMock.push).toHaveBeenCalledWith({
        pathname: '/league/result',
        params: { resultData: JSON.stringify(pending) },
      });
    } finally {
      quietError.mockRestore();
    }
  },
);
