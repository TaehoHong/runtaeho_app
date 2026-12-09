import React from 'react';
import {
  AppState,
  type AppStateStatus,
  type NativeEventSubscription,
  StyleSheet,
} from 'react-native';
import { act, cleanup, waitFor } from '@testing-library/react-native';
import { RunningScreen } from '~/features/running/screens/running/RunningScreen';
import { RunningState, ViewState, useAppStore } from '~/stores/app/appStore';
import { useCharacterStore } from '~/stores/character/characterStore';
import { renderWithProviders } from '~/test-utils/renderWithProviders';

const mockUseFocusEffect = jest.fn();
const mockUseIsFocused = jest.fn();
const mockUseCharacterBootstrap = jest.fn();
const mockStartCharacter = jest.fn();
const mockRunWhenReady = jest.fn();
const mockInitCharacter = jest.fn();
const mockSyncAvatar = jest.fn();
const mockStopCharacter = jest.fn();
const mockCheckUncheckedLeagueResult = jest.fn();
const mockRequestPermissionsOnFirstLogin = jest.fn();
const mockCharacterLoadingState = jest.fn();
let mockIsLoggedIn = false;
let mockSessionGeneration = 0;
let appStateHandler: ((nextAppState: AppStateStatus) => void) | null = null;
const mockAppStateRemove = jest.fn();

jest.mock('expo-router/react-navigation', () => ({
  useFocusEffect: (...args: unknown[]) => mockUseFocusEffect(...args),
  useIsFocused: () => mockUseIsFocused(),
}));

jest.mock('~/features/character/session/hooks', () => ({
  useCharacterBootstrap: (...args: unknown[]) => mockUseCharacterBootstrap(...args),
}));

jest.mock('~/features/auth/stores/authStore', () => ({
  useAuthStore: (
    selector: (state: { isLoggedIn: boolean; sessionGeneration: number }) => unknown,
  ) => selector({ isLoggedIn: mockIsLoggedIn, sessionGeneration: mockSessionGeneration }),
}));

jest.mock('~/stores/user/userStore', () => {
  const userState = {
    currentUser: { id: 1 },
    equippedItems: {},
    hairColor: 'black',
  };

  const useUserStore = (selector: (state: typeof userState) => unknown) => selector(userState);

  useUserStore.getState = () => userState;

  return { useUserStore };
});

jest.mock('~/features/league/hooks/useLeagueCheck', () => ({
  useLeagueCheck: () => ({
    checkUncheckedLeagueResult: mockCheckUncheckedLeagueResult,
  }),
}));

jest.mock('~/shared/hooks/usePermissionRequest', () => ({
  usePermissionRequest: () => ({
    requestPermissionsOnFirstLogin: mockRequestPermissionsOnFirstLogin,
    isPermissionChecked: true,
  }),
}));

jest.mock('~/features/character/session/services/CharacterService', () => ({
  characterService: {
    runWhenReady: (...args: unknown[]) => mockRunWhenReady(...args),
    initCharacter: (...args: unknown[]) => mockInitCharacter(...args),
    syncAvatar: (...args: unknown[]) => mockSyncAvatar(...args),
    stopCharacter: (...args: unknown[]) => mockStopCharacter(...args),
  },
}));

jest.mock('~/features/running/contexts/RunningContext', () => ({
  RunningProvider: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('~/features/running/screens/running/RunningControlPanel', () => ({
  RunningControlPanel: () => null,
}));

jest.mock('~/features/character/session/components/CharacterLoadingState', () => ({
  CharacterLoadingState: (props: { children: React.ReactNode; isLoading: boolean }) => {
    mockCharacterLoadingState(props);
    return <>{props.children}</>;
  },
}));

jest.mock('~/shared/components', () => ({
  LoadingView: () => null,
}));

describe('RunningScreen character recovery', () => {
  const emitAppState = (nextAppState: AppStateStatus) => {
    if (!appStateHandler) {
      throw new Error('AppState handler is not registered');
    }

    act(() => {
      appStateHandler?.(nextAppState);
    });
  };

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    useAppStore.getState().resetAppState();
    useCharacterStore.getState().resetCharacterState();
    useAppStore.getState().setViewState(ViewState.Loaded);
    useAppStore.getState().setRunningState(RunningState.Stopped);

    mockIsLoggedIn = true;
    mockSessionGeneration = 1;
    mockUseIsFocused.mockReturnValue(true);
    mockUseFocusEffect.mockImplementation((callback: () => void | (() => void)) => {
      const focused = mockUseIsFocused();
      React.useEffect(() => (focused ? callback() : undefined), [callback, focused]);
    });
    mockUseCharacterBootstrap.mockReturnValue({
      isReady: true,
      isCharacterStarted: true,
      isInitialAvatarSynced: true,
      startCharacter: mockStartCharacter,
    });
    mockRunWhenReady.mockImplementation(async (task?: () => void | Promise<void>) => {
      if (typeof task === 'function') {
        await task();
      }
      return true;
    });
    mockInitCharacter.mockResolvedValue(undefined);
    mockSyncAvatar.mockResolvedValue('applied');
    mockStopCharacter.mockResolvedValue(undefined);
    appStateHandler = null;
    mockAppStateRemove.mockReset();

    jest.spyOn(AppState, 'addEventListener').mockImplementation((type, handler) => {
      if (type === 'change') {
        appStateHandler = handler;
      }

      return { remove: mockAppStateRemove } as NativeEventSubscription;
    });
  });

  afterEach(() => {
    cleanup();
    // Drain viewport frames while Jest still owns the native mocks.
    act(() => jest.runOnlyPendingTimers());
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('starts Character when the running screen is focused and the user is logged in', async () => {
    const { getByTestId } = renderWithProviders(<RunningScreen />);

    await waitFor(() => {
      expect(mockStartCharacter).toHaveBeenCalledTimes(1);
    });

    expect(StyleSheet.flatten(getByTestId('running-root').props.style)).toMatchObject({
      backgroundColor: 'transparent',
    });
  });

  it('does not start Character when the user is logged out', async () => {
    mockIsLoggedIn = false;

    renderWithProviders(<RunningScreen />);

    await waitFor(() => {
      expect(mockStartCharacter).not.toHaveBeenCalled();
    });
  });

  it('applies idle initialization when running has not started yet', async () => {
    renderWithProviders(<RunningScreen />);

    await waitFor(() => {
      expect(mockStopCharacter).toHaveBeenCalledTimes(1);
    });
    expect(mockRequestPermissionsOnFirstLogin).toHaveBeenCalledTimes(1);
  });

  it('does not override running animation when bootstrap finishes after running starts', async () => {
    useAppStore.getState().setRunningState(RunningState.Running);

    renderWithProviders(<RunningScreen />);

    await waitFor(() => {
      expect(mockRequestPermissionsOnFirstLogin).toHaveBeenCalledTimes(1);
    });
    expect(mockStopCharacter).not.toHaveBeenCalled();
  });

  it('keeps running motion when the app becomes active during an active run', async () => {
    useAppStore.getState().setRunningState(RunningState.Running);

    renderWithProviders(<RunningScreen />);

    await waitFor(() => {
      expect(mockRequestPermissionsOnFirstLogin).toHaveBeenCalledTimes(1);
    });

    mockInitCharacter.mockClear();
    mockSyncAvatar.mockClear();
    mockStopCharacter.mockClear();

    emitAppState('active');

    await waitFor(() => {
      expect(mockSyncAvatar).toHaveBeenCalledTimes(1);
    });
    expect(mockInitCharacter).not.toHaveBeenCalled();
    expect(mockStopCharacter).not.toHaveBeenCalled();
  });

  it('keeps the loading placeholder active until the Character surface is actually visible', async () => {
    useCharacterStore.getState().setSurfaceVisible(false);

    renderWithProviders(<RunningScreen />);

    await waitFor(() => {
      expect(mockCharacterLoadingState).toHaveBeenCalled();
    });

    const lastCall =
      mockCharacterLoadingState.mock.calls[mockCharacterLoadingState.mock.calls.length - 1]?.[0];

    expect(lastCall?.isLoading).toBe(true);
  });

  it('reserves the character area before Character starts on the first running screen', () => {
    mockUseCharacterBootstrap.mockReturnValue({
      isReady: false,
      isCharacterStarted: false,
      isInitialAvatarSynced: false,
      startCharacter: mockStartCharacter,
    });

    renderWithProviders(<RunningScreen />);

    expect(mockCharacterLoadingState).toHaveBeenLastCalledWith(
      expect.objectContaining({ isLoading: true }),
    );
    expect(useCharacterStore.getState().activeViewport).toBeNull();
  });

  it('keeps a presented character visible during a resync within the same login', () => {
    useCharacterStore.getState().setSurfaceVisible(true);
    const { rerender } = renderWithProviders(<RunningScreen />);
    expect(mockCharacterLoadingState).toHaveBeenLastCalledWith(
      expect.objectContaining({ isLoading: false }),
    );

    mockUseCharacterBootstrap.mockReturnValue({
      isReady: false,
      isCharacterStarted: true,
      isInitialAvatarSynced: false,
      startCharacter: mockStartCharacter,
    });
    rerender(<RunningScreen />);
    expect(mockCharacterLoadingState).toHaveBeenLastCalledWith(
      expect.objectContaining({ isLoading: false }),
    );

    mockSessionGeneration += 1;
    rerender(<RunningScreen />);
    expect(mockCharacterLoadingState).toHaveBeenLastCalledWith(
      expect.objectContaining({ isLoading: true }),
    );
  });
});
