import React from 'react';
import { renderHook, waitFor } from '@testing-library/react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import { useGetRecentPointHistories } from '~/features/point/queries/pointQueries';
import { pointService } from '~/features/point/api/pointApi';
import { createTestQueryClient } from '~/test-utils/queryClient';

jest.mock('~/features/point/api/pointApi', () => ({
  pointService: {
    getPointHistories: jest.fn(),
  },
}));

it('POINT-QUERY-003 queries recent histories with start timestamp and fixed page size', async () => {
  (pointService.getPointHistories as jest.Mock).mockResolvedValue({
    content: [{ id: 5, point: 200, pointType: '러닝', createdTimestamp: 1700000000 }],
    cursor: 5,
    hasNext: true,
  });

  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={createTestQueryClient()}>{children}</QueryClientProvider>
  );

  const startDate = new Date('2026-01-01T00:00:00.000Z');
  const { result } = renderHook(() => useGetRecentPointHistories({ startDate }), { wrapper });

  await waitFor(() => {
    expect(result.current.data?.content).toHaveLength(1);
  });

  expect(pointService.getPointHistories).toHaveBeenCalledWith({
    startCreatedTimestamp: 1767225600,
    size: 100,
  });
});
