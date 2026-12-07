import type { PropsWithChildren } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { createTestQueryClient } from '~/test-utils/queryClient';
import { useShoeList } from '../hooks/useShoeList';
import type { Shoe } from '../models';
import { shoeService } from '../services/shoeService';
import { useShoeViewModel } from '../hooks/useShoeViewModel';

jest.mock('../services/shoeService', () => ({
  shoeService: { getShoesCursor: jest.fn() },
}));

const getShoesCursor = jest.mocked(shoeService.getShoesCursor);
const retired: Shoe = {
  id: 1,
  brand: 'Test',
  model: 'Retired',
  totalDistance: 50,
  isEnabled: false,
  isMain: true,
};
const daily: Shoe = {
  id: 2,
  brand: 'Test',
  model: 'Daily',
  totalDistance: 100,
  isEnabled: true,
  isMain: true,
};

function makeWrapper() {
  const client = createTestQueryClient();
  return function Wrapper({ children }: PropsWithChildren) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

beforeEach(() => getShoesCursor.mockReset());

it('joins cursor pages in order and picks the active main shoe', async () => {
  getShoesCursor
    .mockResolvedValueOnce({ content: [retired], cursor: 17, hasNext: true })
    .mockResolvedValueOnce({ content: [daily], hasNext: false });

  const { result } = renderHook(() => useShoeList(), { wrapper: makeWrapper() });
  await waitFor(() => expect(result.current.shoes).toEqual([retired]));
  expect(result.current.mainShoe).toBeNull();

  await act(async () => {
    await result.current.query.fetchNextPage();
  });
  await waitFor(() => expect(result.current.shoes).toEqual([retired, daily]));
  expect(result.current.mainShoe).toEqual(daily);
  expect(getShoesCursor).toHaveBeenLastCalledWith({ isEnabled: undefined, size: 20, cursor: 17 });
});

it('keeps the view model server status filter and local brand filter distinct', async () => {
  const unrelated: Shoe = { ...retired, id: 3, brand: 'Other' };
  getShoesCursor.mockImplementation(async ({ isEnabled }) => ({
    content: isEnabled === false ? [retired, unrelated] : [daily, retired, unrelated],
    hasNext: false,
  }));

  const { result } = renderHook(useShoeViewModel, { wrapper: makeWrapper() });
  await waitFor(() => expect(result.current.filteredShoes).toEqual([daily, retired, unrelated]));

  act(() => result.current.updateFilters({ isEnabled: false, brand: 'Test' }));
  await waitFor(() => expect(result.current.filteredShoes).toEqual([retired]));
  expect(result.current.shoes).toEqual([retired, unrelated]);
  expect(result.current.mainShoe).toBeNull();
  expect(getShoesCursor).toHaveBeenLastCalledWith({
    isEnabled: false,
    size: 20,
    cursor: undefined,
  });
});
