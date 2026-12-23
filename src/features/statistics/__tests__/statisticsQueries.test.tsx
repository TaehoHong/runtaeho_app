import React from 'react';
import { renderHook, waitFor } from '@testing-library/react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import { createTestQueryClient } from '~/test-utils/queryClient';
import { Period } from '~/features/statistics/models';
import { useGetStatisticsSummary } from '~/features/statistics/queries/statisticsQueries';
import { statisticsService } from '~/features/statistics/api/statisticsApi';

jest.mock('~/features/statistics/api/statisticsApi', () => ({
  statisticsService: { getStatisticsSummary: jest.fn() },
}));

it('STAT-QUERY-001 loads a new summary when only the time zone changes', async () => {
  const client = createTestQueryClient();
  const bounds = {
    startDateTime: new Date('2026-01-01T00:00:00.000Z'),
    endDateTime: new Date('2026-01-31T23:59:59.000Z'),
    statisticType: Period.MONTH,
  };
  jest.mocked(statisticsService.getStatisticsSummary).mockImplementation(async ({ timeZone }) => ({
    statisticType: Period.MONTH,
    chartData: [],
    runningCount: 1,
    totalDistance: timeZone === 'Asia/Seoul' ? 1000 : 2000,
    totalDurationSec: 300,
    averageDistance: timeZone === 'Asia/Seoul' ? 1000 : 2000,
    averagePaceSec: 0.3,
  }));
  const { result, rerender } = renderHook(
    (timeZone: string) => useGetStatisticsSummary({ ...bounds, timeZone }),
    {
      initialProps: 'Asia/Seoul',
      wrapper: ({ children }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  );
  await waitFor(() => expect(result.current.data?.totalDistance).toBe(1000));
  rerender('America/New_York');
  await waitFor(() => expect(result.current.data?.totalDistance).toBe(2000));
});
