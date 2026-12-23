import React from 'react';
import { act, renderHook } from '@testing-library/react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryKeys } from '~/services/queryClient';
import { createTestQueryClient } from '~/test-utils/queryClient';
import { useConfirmResult, useJoinLeague } from '~/features/league/queries/leagueQueries';
import { leagueService } from '~/features/league/api/leagueApi';

jest.mock('~/features/league/api/leagueApi', () => ({
  leagueService: {
    joinLeague: jest.fn(),
    confirmResult: jest.fn(),
  },
}));

const mockLeagueService = leagueService as jest.Mocked<typeof leagueService>;

describe('leagueQueries', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('LEAGUE-QUERY-003 invalidates league queries after successful join mutation', async () => {
    mockLeagueService.joinLeague.mockResolvedValue(undefined);
    const queryClient = createTestQueryClient();
    const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(() => useJoinLeague(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync();
    });

    expect(mockLeagueService.joinLeague).toHaveBeenCalledTimes(1);
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.league.all });
  });

  it('clears unchecked result cache and refreshes current league on confirm', async () => {
    mockLeagueService.confirmResult.mockResolvedValue(undefined);
    const queryClient = createTestQueryClient();
    const setQueryDataSpy = jest.spyOn(queryClient, 'setQueryData');
    const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(() => useConfirmResult(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync();
    });

    expect(mockLeagueService.confirmResult).toHaveBeenCalledTimes(1);
    expect(setQueryDataSpy).toHaveBeenCalledWith(queryKeys.league.result, null);
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.league.current });
    expect(invalidateSpy).not.toHaveBeenCalledWith({ queryKey: queryKeys.league.profile });
  });
});
