import React from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Alert, RefreshControl } from 'react-native';
import StatisticsScreen from '@/(tabs)/statistics';
import { renderWithProviders } from '~/test-utils/renderWithProviders';
import { getSessionSnapshot, useAuthStore } from '~/features/auth/stores/authStore';
import {
  healthImportService,
  HealthImportPartialSyncError,
} from '~/features/healthImport/services/healthImportService';
import { createUser } from '~/features/user/models/User';
import { useUserStore } from '~/stores/user/userStore';
import { SessionSupersededError } from '~/utils/storage/errors';

let mockFocused = true;
const mockRefresh = jest.fn<Promise<void>, []>();

jest.mock('expo-router', () => ({
  useFocusEffect: (effect: React.EffectCallback) => {
    const focused = mockFocused;
    require('react').useEffect(() => (focused ? effect() : undefined), [effect, focused]);
  },
}));

jest.mock('~/features/healthImport/services/healthImportService', () => ({
  ...jest.requireActual('~/features/healthImport/services/healthImportService'),
  healthImportService: { sync: jest.fn() },
}));

jest.mock('~/features/statistics/screens/statistics/useStatisticsViewModel', () => ({
  useStatisticsViewModel: () => ({
    handleRefresh: mockRefresh,
    isLoading: true,
    hasValidData: false,
  }),
}));

const sync = jest.mocked(healthImportService.sync);
const emptyImport = { importedCount: 0, duplicateCount: 0, personalOnlyCount: 0, awardedPoint: 0 };
const importWithRejections = { ...emptyImport, rejectedCount: 1 };

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

function pullToRefreshIndicator() {
  return screen.UNSAFE_getByType(RefreshControl);
}

beforeEach(() => {
  jest.resetAllMocks();
  mockFocused = true;
  useUserStore.setState({ currentUser: createUser({ id: 123, nickname: 'Runner' }) });
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  sync.mockResolvedValue(emptyImport);
  mockRefresh.mockResolvedValue(undefined);
});

afterEach(() => jest.restoreAllMocks());

it('refreshes after Health sync on tab focus with the pull-to-refresh indicator idle', async () => {
  const health = deferred<typeof emptyImport>();
  sync.mockReturnValueOnce(health.promise);

  renderWithProviders(<StatisticsScreen />);
  expect(screen.getByTestId('statistics-screen')).toBeOnTheScreen();
  expect(sync).toHaveBeenCalledTimes(1);
  expect(mockRefresh).not.toHaveBeenCalled();
  expect(pullToRefreshIndicator().props.refreshing).toBe(false);

  await act(async () => health.resolve(emptyImport));
  expect(mockRefresh).toHaveBeenCalledTimes(1);
  expect(pullToRefreshIndicator().props.refreshing).toBe(false);
});

it('keeps the pull-to-refresh indicator active until Health sync and query refresh finish', async () => {
  renderWithProviders(<StatisticsScreen />);
  await waitFor(() => expect(mockRefresh).toHaveBeenCalledTimes(1));

  const health = deferred<typeof emptyImport>();
  const refresh = deferred<void>();
  sync.mockReturnValueOnce(health.promise);
  mockRefresh.mockReturnValueOnce(refresh.promise);

  fireEvent(pullToRefreshIndicator(), 'onRefresh');
  expect(pullToRefreshIndicator().props.refreshing).toBe(true);
  expect(mockRefresh).toHaveBeenCalledTimes(1);

  await act(async () => health.resolve(emptyImport));
  expect(mockRefresh).toHaveBeenCalledTimes(2);
  expect(pullToRefreshIndicator().props.refreshing).toBe(true);

  await act(async () => refresh.resolve(undefined));
  expect(pullToRefreshIndicator().props.refreshing).toBe(false);
});

it.each([
  ['direct', new SessionSupersededError()],
  ['partial', new HealthImportPartialSyncError(new SessionSupersededError(), importWithRejections)],
])('ignores a %s supersession without starting a query refresh', async (_name, error) => {
  const health = deferred<typeof emptyImport>();
  sync.mockReturnValueOnce(health.promise);
  renderWithProviders(<StatisticsScreen />);

  await act(async () => health.reject(error));

  expect(Alert.alert).not.toHaveBeenCalled();
  expect(mockRefresh).not.toHaveBeenCalled();
});

it('STAT-SCREEN-001 discards a pending pull after the same user starts a new session', async () => {
  renderWithProviders(<StatisticsScreen />);
  await waitFor(() => expect(mockRefresh).toHaveBeenCalledTimes(1));

  const health = deferred<typeof emptyImport>();
  sync.mockReturnValueOnce(health.promise);
  const originalSession = getSessionSnapshot();
  fireEvent(pullToRefreshIndicator(), 'onRefresh');
  expect(pullToRefreshIndicator().props.refreshing).toBe(true);

  act(() => {
    useAuthStore.getState().invalidateSession();
  });
  expect(pullToRefreshIndicator().props.refreshing).toBe(false);

  await act(async () => health.resolve(importWithRejections));
  expect(Alert.alert).not.toHaveBeenCalled();
  expect(mockRefresh).toHaveBeenCalledTimes(1);
  expect(sync).toHaveBeenLastCalledWith(originalSession);
});

it('STAT-SCREEN-001 keeps the new refresh active when a request from before blur fails', async () => {
  const view = renderWithProviders(<StatisticsScreen />);
  await waitFor(() => expect(mockRefresh).toHaveBeenCalledTimes(1));

  const oldHealth = deferred<typeof emptyImport>();
  sync.mockReturnValueOnce(oldHealth.promise);
  fireEvent(pullToRefreshIndicator(), 'onRefresh');

  mockFocused = false;
  view.rerender(<StatisticsScreen />);
  const wasRefreshingOnBlur = pullToRefreshIndicator().props.refreshing;

  mockFocused = true;
  view.rerender(<StatisticsScreen />);
  await waitFor(() => expect(mockRefresh).toHaveBeenCalledTimes(2));

  const newHealth = deferred<typeof emptyImport>();
  sync.mockReturnValueOnce(newHealth.promise);
  fireEvent(pullToRefreshIndicator(), 'onRefresh');

  await act(async () =>
    oldHealth.reject(
      new HealthImportPartialSyncError(new Error('older import failed'), importWithRejections),
    ),
  );

  expect(wasRefreshingOnBlur).toBe(false);
  expect(Alert.alert).not.toHaveBeenCalled();
  expect(mockRefresh).toHaveBeenCalledTimes(2);
  expect(pullToRefreshIndicator().props.refreshing).toBe(true);

  await act(async () => newHealth.resolve(emptyImport));
  expect(mockRefresh).toHaveBeenCalledTimes(3);
  expect(pullToRefreshIndicator().props.refreshing).toBe(false);
});

it.each([
  ['ordinary failure', new Error('import failed'), 0],
  [
    'partial success',
    new HealthImportPartialSyncError(new Error('import failed'), importWithRejections),
    1,
  ],
])('refreshes current statistics after %s', async (_name, error, alertCount) => {
  const health = deferred<typeof emptyImport>();
  sync.mockReturnValueOnce(health.promise);
  renderWithProviders(<StatisticsScreen />);

  await act(async () => health.reject(error));

  expect(Alert.alert).toHaveBeenCalledTimes(alertCount);
  expect(mockRefresh).toHaveBeenCalledTimes(1);
});
