import React from 'react';
import { FlatList } from 'react-native';
import { onlineManager } from '@tanstack/react-query';
import { fireEvent, screen } from '@testing-library/react-native';
import { apiClient } from '~/services/api/client';
import { renderWithProviders } from '~/test-utils/renderWithProviders';
import { ShoesListScreen } from '../screens/shoesList/ShoesListScreen';
import { StoredShoesListScreen } from '../screens/storedShoesList/StoredShoesListScreen';

jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
}));
jest.mock('react-native-swipe-list-view', () => {
  const React = require('react');
  const { FlatList } = require('react-native');
  return {
    SwipeListView: React.forwardRef(function SwipeListView(props: object, ref: unknown) {
      React.useImperativeHandle(ref, () => ({ closeAllOpenRows: jest.fn() }));
      return React.createElement(FlatList, props);
    }),
  };
});
jest.mock('~/services/api/client', () => ({ apiClient: { get: jest.fn() } }));

const get = jest.mocked(apiClient.get);
beforeEach(() => {
  jest.useFakeTimers();
  get.mockReset();
});
afterEach(() => {
  jest.useRealTimers();
});

it.each([false, true])(
  'shows an older main shoe before scrolling when the server paginates=%s',
  async (paged) => {
    const daily = {
      brand: 'Brand',
      model: 'Daily',
      id: 21,
      isEnabled: true,
      totalDistance: 0,
      isMain: false,
    };
    const main = { ...daily, model: 'Main', id: 1, isMain: true };
    const recent = Array.from({ length: 20 }, (_, index) => ({ ...daily, id: 21 - index }));
    if (paged) {
      get
        .mockResolvedValueOnce({ data: { content: recent, cursor: 2, hasNext: true } })
        .mockResolvedValueOnce({ data: { content: [main], cursor: 1, hasNext: false } });
    } else {
      get.mockResolvedValueOnce({
        data: { content: [...recent, main], cursor: 1, hasNext: false },
      });
    }
    renderWithProviders(<ShoesListScreen />);
    expect(await screen.findByText('Main')).toBeOnTheScreen();
    expect(get).toHaveBeenCalledTimes(paged ? 2 : 1);
  },
);

describe.each([
  { Screen: ShoesListScreen, isEnabled: true, empty: /보유한 신발이 없어요/ },
  { Screen: StoredShoesListScreen, isEnabled: false, empty: /보관된 신발이 없어요/ },
])('shoe management with isEnabled=$isEnabled', ({ Screen, isEnabled, empty }) => {
  it('reserves the empty message for a successful response after retry', async () => {
    get
      .mockRejectedValueOnce(new Error('unavailable'))
      .mockResolvedValueOnce({ data: { content: [], hasNext: false } });
    renderWithProviders(<Screen />);
    expect(screen.queryByText(empty)).toBeNull();
    expect(await screen.findByText('신발 목록을 불러오지 못했어요.')).toBeOnTheScreen();
    expect(screen.queryByText(empty)).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: '다시 시도' }));
    expect(await screen.findByText(empty)).toBeOnTheScreen();
  });

  it('reports an offline first load without claiming the list is empty', () => {
    const wasOnline = onlineManager.isOnline();
    onlineManager.setOnline(false);
    try {
      const view = renderWithProviders(<Screen />);
      expect(screen.queryByText(empty)).toBeNull();
      expect(screen.getByText('네트워크 연결을 확인해주세요.')).toBeOnTheScreen();
      view.unmount();
    } finally {
      onlineManager.setOnline(wasOnline);
    }
  });

  it('keeps the first page and retries the failed cursor on the same list', async () => {
    const shoe = { brand: 'Brand', isEnabled, totalDistance: 0, isMain: false };
    get
      .mockResolvedValueOnce({
        data: {
          content: [{ ...shoe, id: 20, model: 'First', isMain: isEnabled }],
          cursor: 20,
          hasNext: true,
        },
      })
      .mockRejectedValueOnce(new Error('unavailable'))
      .mockResolvedValueOnce({
        data: {
          content: [{ ...shoe, id: 19, model: 'Second' }],
          cursor: 19,
          hasNext: false,
        },
      });
    renderWithProviders(<Screen />);
    expect(await screen.findByText('Brand First')).toBeOnTheScreen();
    fireEvent(screen.UNSAFE_getByType(FlatList), 'endReached');
    const retry = await screen.findByRole('button', { name: '다시 시도' });
    expect(screen.getByText('Brand First')).toBeOnTheScreen();
    fireEvent.press(retry);
    expect(await screen.findByText('Brand Second')).toBeOnTheScreen();
    expect(screen.getByText('Brand First')).toBeOnTheScreen();
    expect(get.mock.calls.map(([, config]) => config?.params)).toMatchObject([
      { isEnabled, paged: true },
      { isEnabled, paged: true, cursor: 20 },
      { isEnabled, paged: true, cursor: 20 },
    ]);
  });
});
