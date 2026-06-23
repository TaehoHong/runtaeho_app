import React from 'react';
import { AppState, type AppStateStatus, type NativeEventSubscription, StyleSheet } from 'react-native';
import { act, waitFor } from '@testing-library/react-native';
import { RunningView } from '~/features/running/views/RunningView';
import { RunningState, ViewState, useAppStore } from '~/stores/app/appStore';
import { useUnityStore } from '~/stores/unity/unityStore';
import { renderWithProviders } from '~/test-utils/renderWithProviders';

const mockUseFocusEffect = jest.fn();
const mockUseIsFocused = jest.fn();
const mockUseUnityBootstrap = jest.fn();
const mockStartUnity = jest.fn();
const mockRunWhenReady = jest.fn();
const mockInitCharacter = jest.fn();
const mockSyncAvatar = jest.fn();
const mockStopCharacter = jest.fn();
const mockUnityServiceRunWhenReady = jest.fn();
const mockUnityServiceInitCharacter = jest.fn();
const mockUnityServiceSyncAvatar = jest.fn();
const mockUnityServiceStopCharacter = jest.fn();
const mockGetCharacterRuntime = jest.fn();
const mockCheckUncheckedLeagueResult = jest.fn();
const mockRequestPermissionsOnFirstLogin = jest.fn();
const mockUnityLoadingState = jest.fn();
let mockIsLoggedIn = false;
let appStateHandler: ((nextAppState: AppStateStatus) => void) | null = null;
const mockAppStateRemove = jest.fn();

jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (...args: unknown[]) => mockUseFocusEffect(...args),
  useIsFocused: () => mockUseIsFocused(),
}));

jest.mock('~/features/unity/hooks', () => ({
  useUnityBootstrap: (...args: unknown[]) => mockUseUnityBootstrap(...args),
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

jest.mock('~/features/unity/services/UnityService', () => ({
  unityService: {
    runWhenReady: (...args: unknown[]) => mockUnityServiceRunWhenReady(...args),
    initCharacter: (...args: unknown[]) => mockUnityServiceInitCharacter(...args),
    syncAvatar: (...args: unknown[]) => mockUnityServiceSyncAvatar(...args),
    stopCharacter: (...args: unknown[]) => mockUnityServiceStopCharacter(...args),
  },
}));

jest.mock('~/features/character', () => ({
  getCharacterRuntime: (...args: unknown[]) => mockGetCharacterRuntime(...args),
}));

jest.mock('~/features/running/contexts/RunningContext', () => ({
  RunningProvider: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('~/features/running/views/components/ControlPanelView', () => ({
  ControlPanelView: () => null,
}));

jest.mock('~/features/unity/components/UnityLoadingState', () => ({
  UnityLoadingState: (props: { children: React.ReactNode; isLoading: boolean }) => {
    mockUnityLoadingState(props);
    return <>{props.children}</>;
  },
}));

jest.mock('~/shared/components', () => ({
  LoadingView: () => null,
}));

describe('RunningView unity recovery', () => {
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
    useUnityStore.getState().resetUnityState();
    useAppStore.getState().setViewState(ViewState.Loaded);
    useAppStore.getState().setRunningState(RunningState.Stopped);

    mockIsLoggedIn = true;
    mockUseIsFocused.mockReturnValue(true);
    mockUseFocusEffect.mockImplementation((callback: () => void | (() => void)) => {
      callback();
    });
    mockUseUnityBootstrap.mockReturnValue({
      isReady: true,
      isUnityStarted: true,
      isInitialAvatarSynced: true,
      startUnity: mockStartUnity,
    });
    mockRunWhenReady.mockImplementation(async (task?: () => void | Promise<void>) => {
      if (typeof task === 'function') {
        await task();
      }
      return true;
    });
    mockUnityServiceRunWhenReady.mockImplementation(async (task?: () => void | Promise<void>) => {
      if (typeof task === 'function') {
        await task();
      }
      return true;
    });
    mockInitCharacter.mockResolvedValue(undefined);
    mockUnityServiceInitCharacter.mockResolvedValue(undefined);
    mockSyncAvatar.mockResolvedValue('applied');
    mockUnityServiceSyncAvatar.mockResolvedValue('applied');
    mockStopCharacter.mockResolvedValue(undefined);
    mockUnityServiceStopCharacter.mockResolvedValue(undefined);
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

  it('starts Unity when the running screen is focused and the user is logged in', async () => {
    const { getByTestId } = renderWithProviders(<RunningView />);

    await waitFor(() => {
      expect(mockStartUnity).toHaveBeenCalledTimes(1);
    });

    expect(StyleSheet.flatten(getByTestId('running-root').props.style)).toMatchObject({
      backgroundColor: 'transparent',
    });
  });

  it('does not start Unity when the user is logged out', async () => {
    mockIsLoggedIn = false;

    renderWithProviders(<RunningView />);

    await waitFor(() => {
      expect(mockStartUnity).not.toHaveBeenCalled();
    });
  });

  it('applies idle initialization when running has not started yet', async () => {
    renderWithProviders(<RunningView />);

    await waitFor(() => {
      expect(mockStopCharacter).toHaveBeenCalledTimes(1);
    });
    expect(mockUnityServiceStopCharacter).not.toHaveBeenCalled();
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
    expect(mockUnityServiceSyncAvatar).not.toHaveBeenCalled();
    expect(mockUnityServiceInitCharacter).not.toHaveBeenCalled();
    expect(mockUnityServiceStopCharacter).not.toHaveBeenCalled();
  });

  it('keeps the loading placeholder active until the Unity surface is actually visible', async () => {
    useUnityStore.getState().setSurfaceVisible(false);

    renderWithProviders(<RunningView />);

    await waitFor(() => {
      expect(mockUnityLoadingState).toHaveBeenCalled();
    });

    const lastCall =
      mockUnityLoadingState.mock.calls[mockUnityLoadingState.mock.calls.length - 1]?.[0];

    expect(lastCall?.isLoading).toBe(true);
  });
});
