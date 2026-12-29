import React from 'react';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { PointFilter } from '~/features/point/models';
import { PointHistoryScreen } from '~/features/point/screens/PointHistoryScreen';
import { renderWithProviders } from '~/test-utils/renderWithProviders';

const mockSelectFilter = jest.fn();
const mockRefreshPointHistory = jest.fn();
const mockLoadMoreHistories = jest.fn();
const mockRetryRecent = jest.fn();
const mockRetryOlder = jest.fn();

const mockUsePointViewModel = jest.fn();

jest.mock('../hooks/usePointViewModel', () => ({
  usePointViewModel: () => mockUsePointViewModel(),
}));

const buildViewModelState = (overrides?: Record<string, unknown>) => ({
  selectedFilter: PointFilter.ALL,
  currentPoints: 1200,
  filteredPointHistory: [
    {
      id: 1,
      isPositive: true,
      title: '적립',
      point: 100,
      date: new Date('2026-01-01T10:00:00.000Z'),
      formattedPoint: '+ 100 P',
      formattedDate: '2026.01.01 19:00',
    },
  ],
  isLoading: false,
  isLoadingMore: false,
  hasMoreData: true,
  historyIssue: null,
  retryRecentHistory: mockRetryRecent,
  retryOlderHistory: mockRetryOlder,
  selectFilter: (filter: PointFilter) => mockSelectFilter(filter),
  refreshPointHistory: () => mockRefreshPointHistory(),
  loadMoreHistories: () => mockLoadMoreHistories(),
  ...overrides,
});

describe('PointHistoryView', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRefreshPointHistory.mockResolvedValue(undefined);
    mockUsePointViewModel.mockReturnValue(buildViewModelState());
  });

  it('renders current point card and point history item', () => {
    renderWithProviders(<PointHistoryScreen onClose={jest.fn()} />);

    expect(screen.getByText('현재 보유 포인트')).toBeOnTheScreen();
    expect(screen.getByText('1,200 P')).toBeOnTheScreen();
    expect(screen.getAllByText('적립').length).toBeGreaterThan(0);
    expect(screen.queryByText('포인트 내역이 없습니다.')).not.toBeOnTheScreen();
  });

  it('changes filter when user taps earned tab', () => {
    renderWithProviders(<PointHistoryScreen onClose={jest.fn()} />);

    expect(screen.getByRole('tab', { name: '전체', selected: true })).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('tab', { name: '적립', selected: false }));

    expect(mockSelectFilter).toHaveBeenCalledWith(PointFilter.EARNED);
  });

  it('POINT-SCREEN-001 shows empty state when no histories exist', () => {
    mockUsePointViewModel.mockReturnValue(
      buildViewModelState({
        filteredPointHistory: [],
      }),
    );

    renderWithProviders(<PointHistoryScreen onClose={jest.fn()} />);

    expect(screen.getByText('포인트 내역이 없습니다.')).toBeOnTheScreen();
    expect(screen.getByTestId('point-history-list')).toBeOnTheScreen();
  });

  it('offers recent history retry instead of the empty state after an initial error', () => {
    mockUsePointViewModel.mockReturnValue(
      buildViewModelState({
        filteredPointHistory: [],
        historyIssue: { source: 'recent', status: 'error' },
      }),
    );
    renderWithProviders(<PointHistoryScreen onClose={jest.fn()} />);

    expect(screen.queryByText('포인트 내역이 없습니다.')).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: '다시 시도' }));
    expect(mockRetryRecent).toHaveBeenCalledTimes(1);
  });

  it('shows a connection message while the initial history is paused', () => {
    mockUsePointViewModel.mockReturnValue(
      buildViewModelState({
        filteredPointHistory: [],
        historyIssue: { source: 'recent', status: 'paused' },
      }),
    );
    renderWithProviders(<PointHistoryScreen onClose={jest.fn()} />);

    expect(screen.getByText('네트워크 연결을 확인해주세요.')).toBeOnTheScreen();
    expect(screen.queryByText('포인트 내역이 없습니다.')).toBeNull();
    expect(screen.queryByRole('button', { name: '다시 시도' })).toBeNull();
  });

  it('keeps existing rows and only retries the older history when paging fails', () => {
    mockUsePointViewModel.mockReturnValue(
      buildViewModelState({
        historyIssue: { source: 'older', status: 'error' },
      }),
    );
    renderWithProviders(<PointHistoryScreen onClose={jest.fn()} />);

    expect(screen.getByText('+ 100 P')).toBeOnTheScreen();
    fireEvent(screen.getByTestId('point-history-list'), 'onEndReached');
    expect(mockLoadMoreHistories).not.toHaveBeenCalled();
    fireEvent.press(screen.getByRole('button', { name: '다시 시도' }));
    expect(mockRetryOlder).toHaveBeenCalledTimes(1);
    expect(mockRetryRecent).not.toHaveBeenCalled();
  });

  it('renders loading indicator state while fetching list', () => {
    mockUsePointViewModel.mockReturnValue(
      buildViewModelState({
        isLoading: true,
      }),
    );

    renderWithProviders(<PointHistoryScreen onClose={jest.fn()} />);

    expect(screen.queryByTestId('point-history-list')).not.toBeOnTheScreen();
    expect(screen.queryByText('포인트 내역이 없습니다.')).not.toBeOnTheScreen();
  });

  it('loads more histories when list reaches the end and can load', () => {
    renderWithProviders(<PointHistoryScreen onClose={jest.fn()} />);

    fireEvent(screen.getByTestId('point-history-list'), 'onEndReached');

    expect(mockLoadMoreHistories).toHaveBeenCalledTimes(1);
  });

  it('POINT-SCREEN-002 does not load more when hasMoreData is false or already loading', () => {
    mockUsePointViewModel.mockReturnValue(
      buildViewModelState({
        hasMoreData: false,
      }),
    );

    const { rerender } = renderWithProviders(<PointHistoryScreen onClose={jest.fn()} />);
    fireEvent(screen.getByTestId('point-history-list'), 'onEndReached');

    expect(mockLoadMoreHistories).not.toHaveBeenCalled();

    mockUsePointViewModel.mockReturnValue(
      buildViewModelState({
        isLoadingMore: true,
      }),
    );

    rerender(<PointHistoryScreen onClose={jest.fn()} />);
    fireEvent(screen.getByTestId('point-history-list'), 'onEndReached');

    expect(mockLoadMoreHistories).not.toHaveBeenCalled();
  });

  it('POINT-SCREEN-003 calls refresh action from pull-to-refresh control', async () => {
    renderWithProviders(<PointHistoryScreen onClose={jest.fn()} />);

    const list = screen.getByTestId('point-history-list');
    const onRefresh = list.props.refreshControl.props.onRefresh as () => Promise<void>;

    await act(async () => {
      await onRefresh();
    });

    expect(mockRefreshPointHistory).toHaveBeenCalledTimes(1);
  });

  it('calls close handler when header back button is pressed', () => {
    const onClose = jest.fn();
    renderWithProviders(<PointHistoryScreen onClose={onClose} />);

    fireEvent.press(screen.getByTestId('point-history-close'));

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
