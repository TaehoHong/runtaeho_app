import React from 'react';
import { BackHandler, Platform, type NativeEventSubscription } from 'react-native';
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
const mockCharacterLoadingState = jest.fn();
const mockCheckUncheckedLeagueResult = jest.fn();
const mockBackHandlerRemove = jest.fn();
let hardwareBackPressHandler: (() => boolean | null | undefined) | null = null;
let mockIsLoggedIn = false;
const readinessState = {
  isReady: false,
  isCharacterStarted: false,
  isInitialAvatarSynced: false,
};
const mockCharacterViewportState = {
  isSurfaceVisible: true,
  setActiveViewport: jest.fn(),
  clearActiveViewport: jest.fn(),
};

jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (...args: unknown[]) => mockUseFocusEffect(...args),
  useIsFocused: () => mockUseIsFocused(),
}));

jest.mock('~/features', () => ({
  useAuthStore: (selector: (state: { isLoggedIn: boolean }) => unknown) =>
    selector({ isLoggedIn: mockIsLoggedIn }),
}));

jest.mock('~/stores/user/userStore', () => ({
  useUserStore: (
    selector: (state: {
      currentUser: { id: number } | null;
      equippedItems: Record<string, unknown>;
      hairColor: string;
    }) => unknown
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

jest.mock('~/features/character/runtime/characterRuntimeAccessor', () => ({
  getCharacterRuntime: () => ({
    runWhenReady: (...args: unknown[]) => mockRunWhenReady(...args),
    initCharacter: (...args: unknown[]) => mockInitCharacter(...args),
    syncAvatar: (...args: unknown[]) => mockSyncAvatar(...args),
  }),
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

jest.mock('../contexts/RunningContext', () => {
  return {
    RunningProvider: ({ children }: { children: React.ReactNode }) => children,
  };
});

jest.mock('../views/components/ControlPanelView', () => ({
  ControlPanelView: () => null,
}));

jest.mock('~/shared/components', () => ({
  LoadingView: () => null,
}));

describe('RunningView android back handler', () => {
  const originalPlatformOS = Platform.OS;

  const renderRunningView = () => renderWithProviders(<RunningView />);

  beforeEach(() => {
    jest.clearAllMocks();
    useAppStore.getState().resetAppState();
    useAppStore.getState().setViewState(ViewState.Loaded);
    useAppStore.getState().setRunningState(RunningState.Stopped);

    mockIsLoggedIn = false;
    readinessState.isReady = false;
    readinessState.isCharacterStarted = false;
    readinessState.isInitialAvatarSynced = false;
    mockCharacterViewportState.isSurfaceVisible = true;
    mockUseFocusEffect.mockReset();
    mockUseIsFocused.mockReturnValue(true);
    mockUseCharacterBootstrap.mockImplementation(() => ({
      isReady: readinessState.isReady,
      isCharacterStarted: readinessState.isCharacterStarted,
      isInitialAvatarSynced: readinessState.isInitialAvatarSynced,
      startCharacterRuntime: mockStartCharacterRuntime,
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

    renderRunningView();

    expect(hardwareBackPressHandler).not.toBeNull();
    expect(hardwareBackPressHandler?.()).toBe(true);
  });

  it('returns true on hardware back press when running state is Paused', () => {
    useAppStore.getState().setRunningState(RunningState.Paused);

    renderRunningView();

    expect(hardwareBackPressHandler).not.toBeNull();
    expect(hardwareBackPressHandler?.()).toBe(true);
  });

  it('returns false on hardware back press when running state is Stopped', () => {
    useAppStore.getState().setRunningState(RunningState.Stopped);

    renderRunningView();

    expect(hardwareBackPressHandler).not.toBeNull();
    expect(hardwareBackPressHandler?.()).toBe(false);
  });

  it('removes hardware back handler listener on unmount', () => {
    useAppStore.getState().setRunningState(RunningState.Running);

    const { unmount } = renderRunningView();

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

    renderRunningView();

    expect(mockStartCharacterRuntime).not.toHaveBeenCalled();
    expect(mockRunWhenReady).not.toHaveBeenCalled();
    expect(mockCharacterLoadingState).not.toHaveBeenCalled();
  });
});
