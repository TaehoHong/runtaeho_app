import React from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { AppState } from 'react-native';
import { permissionManager } from '~/services/PermissionManager';
import { locationService } from '../services/LocationService';
import type { StartCountdown } from '../hooks/tracking/useRunningCountdown';
import { RunningStartError } from '~/features/running/models/RunningStartError';
import { RunningStartPanel } from '~/features/running/screens/running/RunningStartPanel';
import { RunningState, useAppStore } from '~/stores/app/appStore';
import { useUserStore } from '~/stores/user/userStore';
import { renderWithProviders } from '~/test-utils/renderWithProviders';
import { resetAllStores } from '~/test-utils/resetState';

const mockStartRunning = jest.fn();
const mockPreviewWatch = jest.fn().mockResolvedValue(null);
const mockHaptic = jest.fn().mockResolvedValue(undefined);
let mockTabPress: () => void;
const mockNavigation = {
  addListener: jest.fn((_: string, action: () => void) => {
    mockTabPress = action;
    return () => {};
  }),
};
let mockStartingAt: number | null = null;
let mockScreenFocused = true;

jest.mock('expo-haptics', () => ({
  notificationAsync: () => mockHaptic(),
  NotificationFeedbackType: { Success: 'success' },
}));

jest.mock('expo-router', () => ({
  useNavigation: () => mockNavigation,
  useFocusEffect: (effect: () => () => void) => {
    require('react').useEffect(
      () => (mockScreenFocused ? effect() : undefined),
      [effect, mockScreenFocused],
    );
  },
}));

jest.mock('~/features/running/contexts/RunningContext', () => ({
  useRunning: () => ({
    startRunning: mockStartRunning,
    previewWatch: mockPreviewWatch,
    startingAt: mockStartingAt,
    stats: { instantPace: { totalSeconds: 0 }, pace: { totalSeconds: 0 } },
    elapsedTime: 0,
    distance: 0,
  }),
}));

jest.mock('~/features/permissions/components/PermissionRequestModal', () => ({
  PermissionRequestModal: ({ visible }: { visible: boolean }) => {
    const React = require('react');
    const { Text } = require('react-native');
    return visible ? React.createElement(Text, null, 'permission-modal-visible') : null;
  },
}));

describe('RunningStartPanel', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockScreenFocused = true;
    mockStartingAt = null;
    resetAllStores();
    useAppStore.getState().setRunningState(RunningState.Stopped);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('warms the phone only on explicit visits without a watch and releases it on blur', async () => {
    const release = jest.fn();
    const warm = jest.spyOn(locationService, 'warmUp').mockReturnValue(release);
    const check = jest.spyOn(permissionManager, 'checkRequiredPermissions').mockResolvedValue({
      canStartRunning: true,
      location: true,
      motion: true,
      needsPreciseLocation: false,
      canRequest: false,
    });
    mockPreviewWatch
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);
    const view = renderWithProviders(<RunningStartPanel />);
    await waitFor(() => expect(check).toHaveBeenCalledTimes(1));
    expect(warm).not.toHaveBeenCalled();
    await act(async () => mockTabPress());
    expect(warm).not.toHaveBeenCalled();
    await act(async () => mockTabPress());
    expect(warm).toHaveBeenCalledTimes(1);
    mockScreenFocused = false;
    view.rerender(<RunningStartPanel />);
    expect(release).toHaveBeenCalledTimes(1);
  });

  it('displays measured phone time while waiting for the server and confirms only once', async () => {
    jest.useFakeTimers();
    let confirm!: () => void;
    mockStartRunning.mockImplementationOnce(async (_, countdown: StartCountdown) => {
      await countdown();
      await new Promise<void>((resolve) => {
        confirm = resolve;
      });
      return { id: 1 };
    });
    const view = renderWithProviders(<RunningStartPanel />);
    fireEvent.press(screen.getByText('START !'));
    await act(async () => jest.advanceTimersByTimeAsync(3000));
    mockStartingAt = Date.now();
    view.rerender(<RunningStartPanel />);
    await act(async () => jest.advanceTimersByTimeAsync(2000));
    expect(screen.getByText(/00:02$/)).toBeOnTheScreen();
    expect(mockHaptic).not.toHaveBeenCalled();
    await act(async () => confirm());
    expect(mockHaptic).toHaveBeenCalledTimes(1);
  });

  it('keeps the metrics panel after 3s until a delayed watch confirms actual recording', async () => {
    jest.useFakeTimers();
    let confirm!: () => void;
    mockStartRunning.mockImplementationOnce(async (_, countdown: StartCountdown) => {
      await countdown();
      await new Promise<void>((resolve) => {
        confirm = resolve;
      });
      return { source: 'APPLE_WATCH' };
    });
    renderWithProviders(<RunningStartPanel />);
    fireEvent.press(screen.getByText('START !'));
    await act(async () => jest.advanceTimersByTimeAsync(3100));
    expect(screen.queryByText('START !')).toBeNull();
    expect(screen.getByTestId('running-starting-container')).toBeOnTheScreen();
    expect(screen.getAllByText('--').length).toBeGreaterThanOrEqual(2);
    expect(mockHaptic).not.toHaveBeenCalled();
    await act(async () => confirm());
    expect(mockHaptic).toHaveBeenCalledTimes(1);
  });

  it('counts down once if the same start requests the countdown twice', async () => {
    jest.useFakeTimers();
    const initialState = AppState.currentState;
    Object.defineProperty(AppState, 'currentState', { configurable: true, value: 'active' });
    try {
      const started = jest.fn();
      mockStartRunning.mockImplementationOnce(async (_, countdown: StartCountdown) => {
        await countdown();
        await countdown();
        started();
      });
      renderWithProviders(<RunningStartPanel />);
      fireEvent.press(screen.getByText('START !'));
      expect(screen.getByRole('timer', { name: '3' })).toBeOnTheScreen();
      await act(async () => jest.advanceTimersByTimeAsync(2999));
      expect(started).not.toHaveBeenCalled();
      expect(screen.getByRole('timer', { name: '1' })).toBeOnTheScreen();
      await act(async () => jest.advanceTimersByTimeAsync(1));
      expect(started).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole('timer')).toBeNull();
    } finally {
      Object.defineProperty(AppState, 'currentState', { configurable: true, value: initialState });
    }
  });

  it('cancels on blur and permits a fresh start after returning', async () => {
    jest.useFakeTimers();
    const started = jest.fn();
    mockStartRunning.mockImplementation(async (_, countdown: StartCountdown) => {
      await countdown();
      started();
    });
    const view = renderWithProviders(<RunningStartPanel />);
    fireEvent.press(screen.getByText('START !'));
    mockScreenFocused = false;
    view.rerender(<RunningStartPanel />);
    await act(async () => jest.advanceTimersByTimeAsync(3200));
    expect(started).not.toHaveBeenCalled();
    mockScreenFocused = true;
    view.rerender(<RunningStartPanel />);
    fireEvent.press(screen.getByText('START !'));
    await act(async () => jest.advanceTimersByTimeAsync(3000));
    expect(started).toHaveBeenCalledTimes(1);
  });

  it('RUN-SCREEN-001 delegates start and leaves the state transition to the lifecycle', async () => {
    mockStartRunning.mockResolvedValue(undefined);
    renderWithProviders(<RunningStartPanel />);

    fireEvent.press(screen.getByText('START !'));

    await waitFor(() => expect(mockStartRunning).toHaveBeenCalledTimes(1));
    expect(useAppStore.getState().runningState).toBe(RunningState.Stopped);
  });

  it('RUN-SCREEN-002 shows the modal when the lifecycle reports missing permissions', async () => {
    mockStartRunning.mockRejectedValueOnce(new RunningStartError('permission', 'Motion denied'));
    renderWithProviders(<RunningStartPanel />);

    fireEvent.press(screen.getByText('START !'));

    expect(await screen.findByText('permission-modal-visible')).toBeOnTheScreen();
    expect(useAppStore.getState().runningState).toBe(RunningState.Stopped);
  });

  it('starts once when tapped twice before the permission response', async () => {
    let grantPermissions!: () => void;
    mockStartRunning.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          grantPermissions = resolve;
        }),
    );
    renderWithProviders(<RunningStartPanel />);
    const startButton = screen.getByText('START !');

    fireEvent.press(startButton);
    fireEvent.press(startButton);
    await act(async () => {
      grantPermissions();
    });

    expect(mockStartRunning).toHaveBeenCalledTimes(1);
  });

  it.each(['account', 'blur'] as const)(
    'ignores a late permission error after %s changes',
    async (change) => {
      useUserStore.setState({
        currentUser: {
          id: 7,
          nickname: 'runner',
          userAccounts: [],
          level: 1,
          createdAt: new Date(0),
        },
      });
      let denyPermissions!: (error: RunningStartError) => void;
      mockStartRunning.mockImplementationOnce(
        () =>
          new Promise((_, reject) => {
            denyPermissions = reject;
          }),
      );
      const view = renderWithProviders(<RunningStartPanel />);

      fireEvent.press(screen.getByText('START !'));
      if (change === 'blur') {
        mockScreenFocused = false;
        view.rerender(<RunningStartPanel />);
        mockScreenFocused = true;
        view.rerender(<RunningStartPanel />);
      } else {
        useUserStore.setState({
          currentUser: {
            id: 8,
            nickname: 'other',
            userAccounts: [],
            level: 1,
            createdAt: new Date(0),
          },
        });
      }
      await act(async () => {
        denyPermissions(new RunningStartError('permission', 'Motion denied'));
      });

      expect(screen.queryByText('permission-modal-visible')).toBeNull();
      expect(useAppStore.getState().runningState).toBe(RunningState.Stopped);
    },
  );

  it('RUN-SCREEN-003 keeps the stopped state when startRunning throws', async () => {
    mockStartRunning.mockRejectedValueOnce(new Error('start failed'));
    renderWithProviders(<RunningStartPanel />);

    fireEvent.press(screen.getByText('START !'));

    await waitFor(() => expect(mockStartRunning).toHaveBeenCalledTimes(1));
    expect(screen.queryByText('permission-modal-visible')).toBeNull();
    expect(useAppStore.getState().runningState).toBe(RunningState.Stopped);
  });
});
