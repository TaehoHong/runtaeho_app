import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import { createTestQueryClient } from '~/test-utils/queryClient';
import { queryKeys } from '~/services/queryClient';
import { healthImportService } from '~/features/healthImport/services/healthImportService';
import type { RunningRecord } from '~/features/running/models';
import { runningService } from '~/features/running/api/runningApi';
import { Period, type StatisticsSummary } from '../models';
import { statisticsService } from '../api/statisticsApi';
import { useStatisticsViewModel } from '../screens/statistics/useStatisticsViewModel';
import { useRunningRecordList } from '../screens/statistics/useRunningRecordList';
import { useStatisticsRefresh } from '../screens/statistics/useStatisticsRefresh';

jest.mock('expo-router', () => ({
  useFocusEffect: (effect: React.EffectCallback) => require('react').useEffect(effect, [effect]),
}));
jest.mock('~/features/healthImport/services/healthImportService', () => ({
  ...jest.requireActual('~/features/healthImport/services/healthImportService'),
  healthImportService: { sync: jest.fn() },
}));

jest.mock('~/features/running/api/runningApi', () => ({
  runningService: { getRunningRecords: jest.fn() },
}));

jest.mock('~/features/statistics/api/statisticsApi', () => ({
  statisticsService: { getStatisticsSummary: jest.fn() },
}));

it('refreshes summary and cached records after an external import without Health uploads', async () => {
  const oldRecord: RunningRecord = {
    id: 101,
    distance: 1000,
    durationSec: 300,
    steps: null,
    cadence: null,
    heartRate: null,
    calorie: 60,
    startTimestamp: 1768000000,
  };
  const newerRecord: RunningRecord = {
    ...oldRecord,
    id: 102,
    distance: 1500,
    durationSec: 450,
    startTimestamp: 1768100000,
  };
  let serverRecords: RunningRecord[] = [oldRecord];
  let serverSummary: StatisticsSummary = {
    statisticType: Period.MONTH,
    chartData: [],
    runningCount: 1,
    totalDistance: 1000,
    totalDurationSec: 300,
    averageDistance: 1000,
    averagePaceSec: 0.3,
  };
  const recordsRequest = jest.mocked(runningService.getRunningRecords);
  recordsRequest.mockImplementation(async () => ({ content: serverRecords, hasNext: false }));
  let previousDistance = 500;
  jest.mocked(statisticsService.getStatisticsSummary).mockImplementation(async ({ startDateTime }) =>
    startDateTime.getMonth() === 11
      ? { ...serverSummary, totalDistance: previousDistance, chartData: [
          { datetime: '2025-12-20', distance: previousDistance, durationSec: 300, paceSec: 0.3 },
        ] }
      : serverSummary,
  );

  const client = createTestQueryClient();
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const referenceDate = new Date(2026, 0, 15);
  const { result, unmount } = renderHook(() => {
    const statistics = useStatisticsViewModel(Period.MONTH, referenceDate);
    const list = useRunningRecordList({
      startDate: statistics.currentPeriodRange.startDate,
      endDate: statistics.currentPeriodRange.endDate,
      pageSize: 7,
    });
    return { statistics, list };
  }, { wrapper });

  await waitFor(() => {
    expect(result.current.statistics.summary?.totalDistance).toBe(1000);
    expect(result.current.statistics.prevChartData[0]?.distance).toBe(500);
    expect(result.current.list.records.map((record) => record.id)).toEqual([101]);
  });
  const initialListFilters = recordsRequest.mock.calls[0]![0];

  serverRecords = [newerRecord, oldRecord];
  previousDistance = 4500;
  serverSummary = {
    ...serverSummary,
    runningCount: 2,
    totalDistance: 2500,
    totalDurationSec: 750,
    averageDistance: 1250,
  };
  await act(async () => { await result.current.statistics.handleRefresh(); });

  await waitFor(() => {
    expect(result.current.statistics.summary?.totalDistance).toBe(2500);
    expect(result.current.statistics.prevChartData[0]?.distance).toBe(4500);
    expect(result.current.statistics.summary?.runningCount).toBe(2);
    expect(result.current.list.records.map((record) => record.id)).toEqual([102, 101]);
  });
  expect(recordsRequest).toHaveBeenLastCalledWith(initialListFilters);
  expect(initialListFilters.size).toBe(7);
  unmount();
  client.clear();
});

const summaryFor = (statisticType: Period, datetime: string, distance: number): StatisticsSummary => ({
  statisticType,
  totalDistance: distance,
  averageDistance: distance,
  runningCount: 1,
  totalDurationSec: 600,
  averagePaceSec: 600 / distance,
  chartData: [{ distance, datetime, durationSec: 600, paceSec: 600 / distance }],
});

it.each([
  [Period.WEEK, false, true],
  [Period.YEAR, false, true],
  [Period.YEAR, true, false],
  [Period.MONTH, true, true],
] as const)('chooses the empty %s view with older records=%s', async (period, hasHistory, compact) => {
  const client = createTestQueryClient();
  const reference = new Date(2026, 0, 15);
  jest.mocked(statisticsService.getStatisticsSummary).mockResolvedValue({
    ...summaryFor(period, '2026-01-15', 1000),
    runningCount: 0,
    chartData: [],
    totalDistance: 0,
  });
  const history = jest.mocked(runningService.getRunningRecords).mockClear();
  history.mockResolvedValue({
    content: hasHistory
      ? [{ id: 9, distance: 1000, durationSec: 300, steps: null, cadence: null, heartRate: null,
          calorie: 60, startTimestamp: 1628390400 }]
      : [],
    hasNext: false,
  });
  const { result, unmount } = renderHook(() => useStatisticsViewModel(period, reference), {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });

  if (period !== Period.MONTH) {
    await waitFor(() => expect(history).toHaveBeenCalledWith({ size: 1 }));
  }
  await waitFor(() => expect(result.current.showEmptyPeriod).toBe(compact));
  if (period === Period.MONTH) expect(history).not.toHaveBeenCalled();
  unmount();
  client.clear();
});

it('waits for last week rather than comparing the new week with last month', async () => {
  const client = createTestQueryClient();
  const reference = new Date(2026, 0, 15);
  let finish!: (value: StatisticsSummary) => void;
  const delayed = new Promise<StatisticsSummary>((resolve) => { finish = resolve; });
  jest.mocked(statisticsService.getStatisticsSummary).mockImplementation(async ({ statisticType, startDateTime }) => {
    if (statisticType === Period.MONTH) {
      return startDateTime.getMonth() === 11
        ? summaryFor(Period.MONTH, '2025-12-15', 10000)
        : summaryFor(Period.MONTH, '2026-01-15', 30000);
    }
    return startDateTime.getDate() === 5 ? delayed : summaryFor(Period.WEEK, '2026-01-15', 3000);
  });
  const { result, rerender } = renderHook((period: Period) => useStatisticsViewModel(period, reference), {
    initialProps: Period.MONTH,
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
  await waitFor(() => expect(result.current.prevChartData[0]?.distance).toBe(10000));
  rerender(Period.WEEK);
  await waitFor(() => expect(result.current.chartData[0]?.distance).toBe(3000));
  expect(result.current.prevChartData).toEqual([]);
  await act(async () => finish(summaryFor(Period.WEEK, '2026-01-08', 1000)));
  await waitFor(() => expect(result.current.prevChartData[0]?.distance).toBe(1000));
});

it('does not request refreshed periods or records twice after Health has already reloaded them', async () => {
  const client = createTestQueryClient();
  let sync!: () => void;
  const pending = new Promise<void>((resolve) => { sync = resolve; });
  jest.mocked(healthImportService.sync).mockImplementationOnce(async () => {
    await pending;
    await client.invalidateQueries({ queryKey: queryKeys.running.all });
    await client.invalidateQueries({ queryKey: queryKeys.statistics.all });
    return { importedCount: 1, duplicateCount: 0, personalOnlyCount: 0, awardedPoint: 0 };
  });
  const request = jest.mocked(statisticsService.getStatisticsSummary).mockClear();
  const list = jest.mocked(runningService.getRunningRecords).mockClear();
  list.mockResolvedValue({ content: [], hasNext: false });
  let distance = 1000;
  request.mockImplementation(async () => summaryFor(Period.MONTH, '2026-01-15', distance));
  const reference = new Date(2026, 0, 15);
  const { result } = renderHook(() => {
    const stats = useStatisticsViewModel(Period.MONTH, reference);
    useRunningRecordList();
    useStatisticsRefresh(stats.handleRefresh);
    return stats;
  }, { wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> });
  await waitFor(() => expect(result.current.prevChartData[0]?.distance).toBe(1000));
  request.mockClear();
  list.mockClear();
  distance = 2000;
  await act(async () => sync());
  await waitFor(() => expect(result.current.prevChartData[0]?.distance).toBe(2000));
  expect(request.mock.calls.filter(([params]) => params.startDateTime.getMonth() === 0)).toHaveLength(1);
  expect(list).toHaveBeenCalledTimes(1);
});
