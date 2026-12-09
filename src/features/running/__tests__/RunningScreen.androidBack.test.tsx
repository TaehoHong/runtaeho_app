import React from 'react';
import { BackHandler, Platform, type NativeEventSubscription } from 'react-native';
import { screen } from '@testing-library/react-native';
import { RunningScreen } from '~/features/running/screens/running/RunningScreen';
import { RunningState, ViewState, useAppStore } from '~/stores/app/appStore';
import { renderWithProviders } from '~/test-utils/renderWithProviders';

const mockOnReady = jest.fn((..._args: unknown[]) => () => {});
const mockUseFocusEffect = jest.fn();
const mockUseIsFocused = jest.fn();
const mockUseCharacterBootstrap = jest.fn();
const mockStartCharacter = jest.fn();
const mockHandleCharacterReady = jest.fn();
const mockRunWhenReady = jest.fn();
const mockInitCharacter = jest.fn();
const mockSyncAvatar = jest.fn();
const mockCheckUncheckedLeagueResult = jest.fn();
const mockBackHandlerRemove = jest.fn();
let hardwareBackPressHandler: (() => boolean | null | undefined) | null = null;
let mockIsLoggedIn = false;
const readinessState = {
  isReady: false,
  isCharacterStarted: false,
  isInitialAvatarSynced: false,
};

jest.mock('expo-router/react-navigation', () => ({
  useFocusEffect: (...args: unknown[]) => mockUseFocusEffect(...args),
  useIsFocused: () => mockUseIsFocused(),
}));

jest.mock('~/features/character/session/hooks', () => ({
  useCharacterBootstrap: (...args: unknown[]) => mockUseCharacterBootstrap(...args),
}));

jest.mock('~/features/auth/stores/authStore', () => ({
  useAuthStore: (selector: (state: { isLoggedIn: boolean }) => unknown) =>
    selector({ isLoggedIn: mockIsLoggedIn }),
}));

jest.mock('~/stores/user/userStore', () => ({
  useUserStore: (
    selector: (state: {
      currentUser: { id: number } | null;
      equippedItems: Record<string, unknown>;
      hairColor: string;
    }) => unknown,
  ) => selector({ currentUser: { id: 1 }, equippedItems: {}, hairColor: 'black' }),
}));

jest.mock('~/features/league/hooks/useLeagueCheck', () => ({
  useLeagueCheck: () => ({
    checkUncheckedLeagueResult: mockCheckUncheckedLeagueResult,
  }),
}));

jest.mock('~/shared/hooks/usePermissionRequest', () => ({
  usePermissionRequest: () => ({
    requestPermissionsOnFirstLogin: jest.fn(),
    isPermissionChecked: true,
  }),
}));

jest.mock('~/features/character/session/services/CharacterService', () => ({
  characterService: {
    onReady: (...args: unknown[]) => mockOnReady(...args),
    runWhenReady: (...args: unknown[]) => mockRunWhenReady(...args),
    initCharacter: (...args: unknown[]) => mockInitCharacter(...args),
    syncAvatar: (...args: unknown[]) => mockSyncAvatar(...args),
  },
}));

jest.mock('../contexts/RunningContext', () => {
  return {
    RunningProvider: ({ children }: { children: React.ReactNode }) => children,
  };
});

jest.mock('../screens/running/RunningControlPanel', () => ({
  RunningControlPanel: () => null,
}));

jest.mock('~/features/character/session/components/CharacterView', () => ({
  CharacterView: () => {
    const { View: MockView } = require('react-native');
    return <MockView testID="running-character-view" />;
  },
}));

jest.mock('~/features/character/session/components/CharacterLoadingState', () => ({
  CharacterLoadingState: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

jest.mock('~/shared/components', () => ({
  LoadingView: () => null,
}));

describe('RunningScreen android back handler', () => {
  const originalPlatformOS = Platform.OS;

  const renderRunningScreen = () => renderWithProviders(<RunningScreen />);

  beforeEach(() => {
    jest.clearAllMocks();
    useAppStore.getState().resetAppState();
    useAppStore.getState().setViewState(ViewState.Loaded);
    useAppStore.getState().setRunningState(RunningState.Stopped);

    mockIsLoggedIn = false;
    readinessState.isReady = false;
    readinessState.isCharacterStarted = false;
    readinessState.isInitialAvatarSynced = false;
    mockUseFocusEffect.mockReset();
    mockUseIsFocused.mockReturnValue(true);
    mockUseCharacterBootstrap.mockImplementation(() => ({
      isReady: readinessState.isReady,
      isCharacterStarted: readinessState.isCharacterStarted,
      isInitialAvatarSynced: readinessState.isInitialAvatarSynced,
      startCharacter: mockStartCharacter,
      handleCharacterReady: mockHandleCharacterReady,
    }));
    mockRunWhenReady.mockResolvedValue(true);
    mockInitCharacter.mockResolvedValue(undefined);
    mockSyncAvatar.mockResolvedValue('empty');

    hardwareBackPressHandler = null;
    mockBackHandlerRemove.mockReset();

    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android' });

    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((eventName, handler) => {
      if (eventName === 'hardwareBackPress') {
        hardwareBackPressHandler = handler;
      }
      return { remove: mockBackHandlerRemove } as NativeEventSubscription;
    });
  });

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: originalPlatformOS });
    jest.restoreAllMocks();
  });

  it('returns true on hardware back press when running state is Running', () => {
    useAppStore.getState().setRunningState(RunningState.Running);

    renderRunningScreen();

    expect(hardwareBackPressHandler).not.toBeNull();
    expect(hardwareBackPressHandler?.()).toBe(true);
  });

  it('returns true on hardware back press when running state is Paused', () => {
    useAppStore.getState().setRunningState(RunningState.Paused);

    renderRunningScreen();

    expect(hardwareBackPressHandler).not.toBeNull();
    expect(hardwareBackPressHandler?.()).toBe(true);
  });

  it('returns false on hardware back press when running state is Stopped', () => {
    useAppStore.getState().setRunningState(RunningState.Stopped);

    renderRunningScreen();

    expect(hardwareBackPressHandler).not.toBeNull();
    expect(hardwareBackPressHandler?.()).toBe(false);
  });

  it('removes hardware back handler listener on unmount', () => {
    useAppStore.getState().setRunningState(RunningState.Running);

    const { unmount } = renderRunningScreen();

    expect(mockBackHandlerRemove).not.toHaveBeenCalled();
    unmount();
    expect(mockBackHandlerRemove).toHaveBeenCalledTimes(1);
  });

  it('does not trigger character controls when screen is unfocused', () => {
    mockIsLoggedIn = true;
    readinessState.isReady = true;
    readinessState.isCharacterStarted = true;
    readinessState.isInitialAvatarSynced = true;
    mockUseIsFocused.mockReturnValue(false);

    renderRunningScreen();

    expect(mockStartCharacter).not.toHaveBeenCalled();
    expect(mockRunWhenReady).not.toHaveBeenCalled();
    expect(screen.queryByTestId('running-character-view')).toBeNull();
  });
});
