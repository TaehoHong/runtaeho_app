import React from 'react';
import { FlatList } from 'react-native';
import { renderHook, waitFor, act, fireEvent, screen } from '@testing-library/react-native';
import { renderWithProviders } from '~/test-utils/renderWithProviders';
import { RunningRecordList } from '../screens/statistics/components/RunningRecordList';
import { QueryClientProvider } from '@tanstack/react-query';
import { createTestQueryClient } from '~/test-utils/queryClient';
import { queryKeys } from '~/services/queryClient';
import { runningService } from '~/features/running/api/runningApi';
import { useRunningRecordList } from '../screens/statistics/useRunningRecordList';

jest.mock('~/features/running/api/runningApi', () => ({ runningService: { getRunningRecords: jest.fn() } }));
afterEach(() => { jest.useRealTimers(); });
it('running invalidation refetches period lists and page sizes keep separate cache entries', async () => {
  const client = createTestQueryClient();
  const request = jest.mocked(runningService.getRunningRecords);
  request.mockResolvedValue({ content: [], hasNext: false });
  const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const startDate = new Date('2026-01-01T00:00:00Z');
  renderHook(() => useRunningRecordList({ startDate, pageSize: 20 }), { wrapper });
  renderHook(() => useRunningRecordList({ startDate, pageSize: 30 }), { wrapper });
  await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  expect(request).toHaveBeenCalledWith({ startDate, size: 20 });
  expect(request).toHaveBeenCalledWith({ startDate, size: 30 });
  await act(async () => { await client.invalidateQueries({ queryKey: queryKeys.running.all }); });
  expect(request).toHaveBeenCalledTimes(4);
});

it('retains the first record through a failed next page and retries the same cursor', async () => {
  jest.useFakeTimers();
  const first = {
    id: 101, distance: 5120, durationSec: 1800, steps: 5000,
    heartRate: 145, cadence: 172, calorie: 320, startTimestamp: 1735689600,
  };
  const request = jest.mocked(runningService.getRunningRecords).mockReset();
  request.mockResolvedValueOnce({ content: [first], cursor: 101, hasNext: true })
    .mockRejectedValueOnce(new Error('unavailable'))
    .mockResolvedValueOnce({ content: [{ ...first, id: 100, distance: 3450 }], hasNext: false });
  renderWithProviders(<RunningRecordList />);
  expect(await screen.findByText('5.12 km')).toBeOnTheScreen();
  fireEvent(screen.UNSAFE_getByType(FlatList), 'endReached');
  const retry = await screen.findByRole('button', { name: '다시 시도' });
  expect(screen.getByText('5.12 km')).toBeOnTheScreen();
  fireEvent.press(retry);
  expect(await screen.findByText('3.45 km')).toBeOnTheScreen();
  expect(screen.getByText('5.12 km')).toBeOnTheScreen();
  expect(request.mock.calls.map(([params]) => params.cursor)).toEqual([undefined, 101, 101]);
});
