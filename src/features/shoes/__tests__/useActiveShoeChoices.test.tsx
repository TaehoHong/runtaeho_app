import type { PropsWithChildren } from 'react';
import { onlineManager, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { createTestQueryClient } from '~/test-utils/queryClient';
import type { CursorResult } from '~/shared/utils/dto/CursorResult';
import { useActiveShoeChoices } from '../hooks/useActiveShoeChoices';
import type { Shoe } from '../models/Shoe';
import { shoeService } from '../services/shoeService';

const daily: Shoe = {
  id: 21,
  brand: 'Test',
  model: 'Daily',
  totalDistance: 100,
  isEnabled: true,
  isMain: false,
};
const main: Shoe = { ...daily, id: 1, model: 'Main', isMain: true };

function renderChoices() {
  const client = createTestQueryClient();
  return renderHook(useActiveShoeChoices, {
    wrapper: ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
}

afterEach(() => jest.restoreAllMocks());

it('keeps choices pending until the active main shoe arrives on the second page', async () => {
  const firstPage = Array.from({ length: 20 }, (_, index) => ({ ...daily, id: 21 - index }));
  let finishPage!: (value: CursorResult<Shoe>) => void;
  const fetchPage = jest
    .spyOn(shoeService, 'getShoesCursor')
    .mockResolvedValueOnce({ content: firstPage, cursor: 2, hasNext: true })
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishPage = resolve;
        }),
    );

  const { result } = renderChoices();
  await waitFor(() => expect(fetchPage).toHaveBeenCalledTimes(2));
  expect(fetchPage).toHaveBeenNthCalledWith(
    1,
    { isEnabled: true, size: 20, cursor: undefined },
    expect.any(Object),
  );
  expect(fetchPage).toHaveBeenNthCalledWith(
    2,
    { isEnabled: true, size: 20, cursor: 2 },
    expect.any(Object),
  );
  expect(result.current.isLoadingShoes).toBe(true);
  expect(result.current.shoes).toEqual([]);
  expect(result.current.mainShoe).toBeNull();

  await act(async () => finishPage({ content: [main], hasNext: false }));
  await waitFor(() => expect(result.current.mainShoe).toEqual(main));
  expect(result.current.shoes).toEqual([...firstPage, main]);
});

it('discards partial choices after a later page fails and reloads from the beginning on retry', async () => {
  const fetchPage = jest
    .spyOn(shoeService, 'getShoesCursor')
    .mockResolvedValueOnce({ content: [daily], cursor: 21, hasNext: true })
    .mockRejectedValueOnce(new Error('network failure'))
    .mockResolvedValueOnce({ content: [main], hasNext: false });

  const { result } = renderChoices();
  await waitFor(() => expect(result.current.hasError).toBe(true));
  expect(result.current.isLoadingShoes).toBe(false);
  expect(result.current.shoes).toEqual([]);

  await act(async () => {
    await result.current.retry();
  });
  await waitFor(() => expect(result.current.shoes).toEqual([main]));
  expect(fetchPage).toHaveBeenLastCalledWith(
    { isEnabled: true, size: 20, cursor: undefined },
    expect.any(Object),
  );
});

it('stops pagination when the server repeats the current cursor', async () => {
  const fetchPage = jest
    .spyOn(shoeService, 'getShoesCursor')
    .mockResolvedValue({ content: [daily], cursor: 21, hasNext: true });

  const { result } = renderChoices();
  await waitFor(() => expect(result.current.hasError).toBe(true));
  expect(result.current.shoes).toEqual([]);
  expect(fetchPage).toHaveBeenCalledTimes(2);
});

it('reports unavailable choices without blocking completion while offline', async () => {
  const wasOnline = onlineManager.isOnline();
  onlineManager.setOnline(false);
  const fetchPage = jest.spyOn(shoeService, 'getShoesCursor');

  try {
    const { result, unmount } = renderChoices();
    await waitFor(() => expect(result.current.hasError).toBe(true));
    expect(result.current.isLoadingShoes).toBe(false);
    expect(fetchPage).not.toHaveBeenCalled();
    unmount();
  } finally {
    onlineManager.setOnline(wasOnline);
  }
});
