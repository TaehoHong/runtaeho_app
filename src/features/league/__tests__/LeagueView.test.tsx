import { routerMock } from '~/test-utils/mocks/native';
import { type CurrentLeague, LeagueResultStatus, LeagueTierType } from '~/features/league/models';
import React from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import LeagueScreen from '@/(tabs)/league';
import { renderWithProviders } from '~/test-utils/renderWithProviders';
import { resetAllStores } from '~/test-utils/resetState';
import { useLeagueCheckStore } from '~/stores/league/leagueCheckStore';
import { leagueService } from '~/features/league/api/leagueApi';
import { createTestQueryClient } from '~/test-utils/queryClient';
import { queryKeys } from '~/services/queryClient';

jest.mock('~/features/league/api/leagueApi', () => ({
  leagueService: { getCurrentLeague: jest.fn() },
}));

jest.mock('expo-router/react-navigation', () => ({ useIsFocused: () => true }));

jest.mock('~/features/league/screens/league/useLeagueFocusRefresh', () => ({
  useLeagueFocusRefresh: jest.fn(),
}));

const joinPrompt = '러닝을 기록하여 리그에 참여하세요!';

describe('league tab', () => {
  beforeEach(() => {
    resetAllStores();
    jest.mocked(leagueService.getCurrentLeague).mockResolvedValue(null);
  });

  it('LEAGUE-SCREEN-001 keeps league as the default and restores it after visiting friend rankings', async () => {
    renderWithProviders(<LeagueScreen />);
    await screen.findByText(joinPrompt);
    expect(screen.getByRole('tab', { name: '리그', selected: true })).toBeTruthy();
    fireEvent.press(screen.getByRole('tab', { name: '친구 순위' }));
    expect(screen.getByRole('tab', { name: '친구 순위', selected: true })).toBeTruthy();
    expect(screen.queryByText(joinPrompt)).toBeNull();
    fireEvent.press(screen.getByRole('tab', { name: '리그' }));
    expect(screen.getByRole('tab', { name: '리그', selected: true })).toBeOnTheScreen();
    expect(screen.getByText(joinPrompt)).toBeOnTheScreen();
  });

  it('routes an unchecked result arriving after the initial empty render only once', async () => {
    renderWithProviders(<LeagueScreen />);
    await screen.findByText(joinPrompt);
    const pending = {
      previousTier: LeagueTierType.BRONZE, currentTier: LeagueTierType.BRONZE,
      resultStatus: LeagueResultStatus.MAINTAINED, finalRank: 3,
      totalParticipants: 12, totalDistance: 1000, rewardPoints: null, participants: [],
    };
    const operation = useLeagueCheckStore.getState().startCheck()!;
    act(() => useLeagueCheckStore.getState().setChecked(pending, operation));
    expect(routerMock.push).toHaveBeenCalledTimes(1);
    expect(useLeagueCheckStore.getState().pendingResult).toBeNull();
    act(() => useLeagueCheckStore.getState().setChecked(pending, operation));
    expect(routerMock.push).toHaveBeenCalledTimes(1);
  });

  it('LEAGUE-SCREEN-002 shows an initial error instead of the join prompt', async () => {
    jest.mocked(leagueService.getCurrentLeague).mockRejectedValue(new Error('league-error'));
    renderWithProviders(<LeagueScreen />);
    expect(await screen.findByText('league-error')).toBeVisible();
    expect(screen.queryByText(joinPrompt)).toBeNull();
  });

  it('LEAGUE-SCREEN-003 keeps the last known rank and distance when refresh fails', async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData<CurrentLeague>(queryKeys.league.current, {
      sessionId: 1, tierName: 'GOLD', myRank: 2, totalParticipants: 10, myDistance: 2500,
      promotionCutRank: 3, relegationCutRank: 8, remainingDays: 5,
      seasonEndDatetime: '2026-12-31T00:00:00.000Z', participants: [],
    });
    jest.mocked(leagueService.getCurrentLeague).mockRejectedValue(new Error('league-error'));

    renderWithProviders(<LeagueScreen />, { queryClient });
    await waitFor(() =>
      expect(queryClient.getQueryState(queryKeys.league.current)?.status).toBe('error'),
    );
    expect(screen.getByText('2')).toBeVisible();
    expect(screen.getByText('2.50 km')).toBeVisible();
    expect(screen.queryByText('league-error')).toBeNull();
  });
});
