import React from 'react';
import { AppState, type AppStateStatus, type NativeEventSubscription, StyleSheet } from 'react-native';
import { act, waitFor } from '@testing-library/react-native';
import { RunningView } from '~/features/running/views/RunningView';
import { RunningState, ViewState, useAppStore } from '~/stores/app/appStore';
import { renderWithProviders } from '~/test-utils/renderWithProviders';

const mockUseFocusEffect = jest.fn();
const mockUseIsFocused = jest.fn();
const mockUseCharacterBootstrap = jest.fn();
const mockStartCharacterRuntime = jest.fn();
const mockRunWhenReady = jest.fn();
const mockInitCharacter = jest.fn();
const mockSyncAvatar = jest.fn();
const mockStopCharacter = jest.fn();
const mockGetCharacterRuntime = jest.fn();
const mockCheckUncheckedLeagueResult = jest.fn();
const mockRequestPermissionsOnFirstLogin = jest.fn();
const mockCharacterLoadingState = jest.fn();
const mockSetActiveViewport = jest.fn();
const mockClearActiveViewport = jest.fn();
let mockIsLoggedIn = false;
let appStateHandler: ((nextAppState: AppStateStatus) => void) | null = null;
const mockAppStateRemove = jest.fn();
const mockCharacterViewportState = {
  isSurfaceVisible: true,
  setActiveViewport: mockSetActiveViewport,
  clearActiveViewport: mockClearActiveViewport,
};

jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (...args: unknown[]) => mockUseFocusEffect(...args),
  useIsFocused: () => mockUseIsFocused(),
}));

jest.mock('~/features', () => ({
  useAuthStore: (selector: (state: { isLoggedIn: boolean }) => unknown) =>
    selector({ isLoggedIn: mockIsLoggedIn }),
}));

jest.mock('~/stores/user/userStore', () => {
  const userState = {
    currentUser: { id: 1 },
    equippedItems: {},
    hairColor: 'black',
  };

  const useUserStore = (
    selector: (state: typeof userState) => unknown
  ) => selector(userState);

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

jest.mock('~/features/character/runtime/characterRuntimeAccessor', () => ({
  getCharacterRuntime: (...args: unknown[]) => mockGetCharacterRuntime(...args),
}));

jest.mock('~/features/character/hooks/useCharacterBootstrap', () => ({
  useCharacterBootstrap: (...args: unknown[]) => mockUseCharacterBootstrap(...args),
}));

jest.mock('~/features/character/viewport/characterViewportStore', () => ({
  useCharacterViewportStore: (
    selector: (state: typeof mockCharacterViewportState) => unknown
  ) => selector(mockCharacterViewportState),
}));

jest.mock('~/features/character/components/CharacterLoadingState', () => ({
  CharacterLoadingState: (props: { children: React.ReactNode; isLoading: boolean }) => {
    mockCharacterLoadingState(props);
    return <>{props.children}</>;
  },
}));

jest.mock('~/features/running/contexts/RunningContext', () => ({
  RunningProvider: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('~/features/running/views/components/ControlPanelView', () => ({
  ControlPanelView: () => null,
}));

jest.mock('~/shared/components', () => ({
  LoadingView: () => null,
}));

describe('RunningView character runtime recovery', () => {
  const emitAppState = (nextAppState: AppStateStatus) => {
    if (!appStateHandler) {
      throw new Error('AppState handler is not registered');
    }

    act(() => {
      appStateHandler?.(nextAppState);
    });
  };

  beforeEach(() => {
    jest.clearAllMocks();
    useAppStore.getState().resetAppState();
    useAppStore.getState().setViewState(ViewState.Loaded);
    useAppStore.getState().setRunningState(RunningState.Stopped);
    mockCharacterViewportState.isSurfaceVisible = true;

    mockIsLoggedIn = true;
    mockUseIsFocused.mockReturnValue(true);
    mockUseFocusEffect.mockImplementation((callback: () => void | (() => void)) => {
      callback();
    });
    mockUseCharacterBootstrap.mockReturnValue({
      isReady: true,
      isCharacterStarted: true,
      isInitialAvatarSynced: true,
      startCharacterRuntime: mockStartCharacterRuntime,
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
    mockGetCharacterRuntime.mockReturnValue({
      runWhenReady: (...args: unknown[]) => mockRunWhenReady(...args),
      initCharacter: (...args: unknown[]) => mockInitCharacter(...args),
      syncAvatar: (...args: unknown[]) => mockSyncAvatar(...args),
      stopCharacter: (...args: unknown[]) => mockStopCharacter(...args),
    });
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
    jest.restoreAllMocks();
  });

  it('starts the character runtime when the running screen is focused and the user is logged in', async () => {
    const { getByTestId } = renderWithProviders(<RunningView />);

    await waitFor(() => {
      expect(mockStartCharacterRuntime).toHaveBeenCalledTimes(1);
    });

    expect(StyleSheet.flatten(getByTestId('running-root').props.style)).toMatchObject({
      backgroundColor: 'transparent',
    });
  });

  it('does not start the character runtime when the user is logged out', async () => {
    mockIsLoggedIn = false;

    renderWithProviders(<RunningView />);

    await waitFor(() => {
      expect(mockStartCharacterRuntime).not.toHaveBeenCalled();
    });
  });

  it('applies idle initialization when running has not started yet', async () => {
    renderWithProviders(<RunningView />);

    await waitFor(() => {
      expect(mockStopCharacter).toHaveBeenCalledTimes(1);
    });
    expect(mockRequestPermissionsOnFirstLogin).toHaveBeenCalledTimes(1);
  });

  it('does not override running animation when bootstrap finishes after running starts', async () => {
    useAppStore.getState().setRunningState(RunningState.Running);

    renderWithProviders(<RunningView />);

    await waitFor(() => {
      expect(mockRequestPermissionsOnFirstLogin).toHaveBeenCalledTimes(1);
    });
    expect(mockStopCharacter).not.toHaveBeenCalled();
  });

  it('keeps running motion when the app becomes active during an active run', async () => {
    useAppStore.getState().setRunningState(RunningState.Running);

    renderWithProviders(<RunningView />);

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

  it('keeps the loading placeholder active until the character surface is actually visible', async () => {
    mockCharacterViewportState.isSurfaceVisible = false;

    renderWithProviders(<RunningView />);

    await waitFor(() => {
      expect(mockCharacterLoadingState).toHaveBeenCalled();
    });

    const lastCall =
      mockCharacterLoadingState.mock.calls[mockCharacterLoadingState.mock.calls.length - 1]?.[0];

    expect(lastCall?.isLoading).toBe(true);
  });
});
