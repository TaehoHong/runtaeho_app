import { createElement } from 'react';
import { View } from 'react-native';
import { act, render, renderHook, waitFor } from '@testing-library/react-native';
import type { Item } from '~/features/avatar';
import { useCharacterStore } from '~/stores/character/characterStore';
import { CharacterLoadingState } from '../components/CharacterLoadingState';
import type { InitialAvatarPayload } from './useCharacterBootstrap';
import { useCharacterBootstrap } from './useCharacterBootstrap';

const mockSyncAvatar = jest.fn();
const mockGetLatestAvatarPayload = jest.fn();
const mockUseCharacterReadiness = jest.fn();
const mockBaseHandleCharacterReady = jest.fn();
const mockStartCharacter = jest.fn();
const mockReset = jest.fn();
const mockResetRendererReady = jest.fn();
const mockSyncReadyState = jest.fn();

jest.mock('react-native-worklets', () => ({
  scheduleOnRN: (callback: (...args: unknown[]) => void, ...args: unknown[]) => callback(...args),
  createSerializable: <T>(value: T) => value,
  serializableMappingCache: new Map(),
  isWorkletFunction: () => true,
  runOnUI: (callback: (...args: unknown[]) => void) => callback,
  RuntimeKind: {
    ReactNative: 'react-native',
  },
}));

jest.mock('react-native-reanimated', () => {
  const React = require('react');
  const { View } = require('react-native');
  const AnimatedView = React.forwardRef(function MockAnimatedView(props: any, ref: any) {
    return React.createElement(View, { ...props, ref }, props.children);
  });
  return {
    __esModule: true,
    default: {
      View: AnimatedView,
    },
    View: AnimatedView,
    useSharedValue: (initial: unknown) => ({ value: initial }),
    useAnimatedStyle: (updater: () => Record<string, unknown>) => updater(),
    withRepeat: (value: unknown) => value,
    cancelAnimation: () => {},
    withTiming: (toValue: unknown, _config?: unknown, callback?: (finished?: boolean) => void) => {
      callback?.(true);
      return toValue;
    },
    Easing: {
      inOut: (value: unknown) => value,
      out: (value: unknown) => value,
      ease: () => 0,
    },
  };
});

jest.mock('../services/CharacterService', () => ({
  characterService: {
    syncAvatar: (...args: unknown[]) => mockSyncAvatar(...args),
    getLatestAvatarPayload: () => mockGetLatestAvatarPayload(),
    resetRendererReady: (...args: unknown[]) => mockResetRendererReady(...args),
  },
}));

jest.mock('./useCharacterReadiness', () => ({
  useCharacterReadiness: (...args: unknown[]) => mockUseCharacterReadiness(...args),
}));

jest.mock('../bridge/CharacterBridge', () => ({
  CharacterBridge: {
    syncReadyState: (...args: unknown[]) => mockSyncReadyState(...args),
  },
}));

afterEach(() => {
  jest.useRealTimers();
});

function createItem(id: number): Item {
  return {
    id,
    itemType: {
      id: 1,
      name: '머리',
    },
    name: `New_Hair_${id}`,
    unityFilePath: `Assets/05.Resource/Hair/New_Hair_${id}.png`,
    filePath: `/assets/items/Hair/New_Hair_${id}.png`,
    point: 100,
    createdAt: new Date().toISOString(),
    isOwned: true,
  };
}

describe('useCharacterBootstrap', () => {
  const readinessState = {
    isReady: false,
    isAvatarApplied: false,
    canSendMessage: false,
    isCharacterStarted: false,
    handleCharacterReady: mockBaseHandleCharacterReady,
    startCharacter: mockStartCharacter,
    reset: mockReset,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    useCharacterStore.getState().resetCharacterState();
    mockSyncAvatar.mockReset();
    mockGetLatestAvatarPayload.mockReset();
    mockUseCharacterReadiness.mockReset();
    mockResetRendererReady.mockReset();
    mockSyncReadyState.mockReset();
    readinessState.isReady = false;
    readinessState.isAvatarApplied = false;
    readinessState.canSendMessage = false;
    readinessState.isCharacterStarted = false;

    mockSyncAvatar.mockResolvedValue('applied');
    mockResetRendererReady.mockResolvedValue(undefined);
    mockSyncReadyState.mockResolvedValue(false);
    mockUseCharacterReadiness.mockImplementation(() => ({
      ...readinessState,
    }));
  });

  it('waits for the latest applied avatar after its queued request is superseded without retrying the old payload', async () => {
    let finish!: (value: string) => void;
    mockSyncAvatar.mockImplementation(
      () =>
        new Promise<string>((resolve) => {
          finish = resolve;
        }),
    );
    readinessState.canSendMessage = true;
    const payload: InitialAvatarPayload = { items: [createItem(12)], hairColor: '#111111' };
    const { result } = renderHook(() =>
      useCharacterBootstrap({ getInitialAvatarPayload: () => payload }),
    );
    await waitFor(() => expect(mockSyncAvatar).toHaveBeenCalledTimes(1));
    await act(async () => {
      useCharacterStore.getState().setCurrentAvatarPayloadHash('newer-avatar');
      finish('failed');
    });
    expect(result.current.isInitialAvatarSynced).toBe(false);
    act(() => {
      useCharacterStore.getState().markAvatarPayloadApplied('newer-avatar');
      useCharacterStore.getState().setAvatarReady(true);
    });
    await waitFor(() => expect(result.current.bootstrapPhase).toBe('done'));
    expect(result.current.isInitialAvatarSynced).toBe(true);
    expect(mockSyncAvatar).toHaveBeenCalledTimes(1);
  });

  it('releases bootstrap after the confirmed fallback frame for an unavailable saved outfit', async () => {
    jest.useFakeTimers();
    let finish!: (result: string) => void;
    mockSyncAvatar.mockImplementationOnce(
      () =>
        new Promise<string>((resolve) => {
          finish = resolve;
        }),
    );
    readinessState.canSendMessage = true;
    const outfit = { items: [createItem(999)] };
    const { result } = renderHook(() =>
      useCharacterBootstrap({ getInitialAvatarPayload: () => outfit }),
    );
    expect(result.current.isInitialAvatarSynced).toBe(false);
    await act(async () => {
      const store = useCharacterStore.getState();
      store.setCurrentAvatarPayloadHash('actual-default-frame');
      store.markAvatarPayloadApplied('actual-default-frame');
      store.setAvatarReady(true);
      finish('unsupported');
    });
    expect(result.current.isInitialAvatarSynced).toBe(true);
    act(() => jest.advanceTimersByTime(2000));
    expect(mockSyncAvatar).toHaveBeenCalledTimes(1);
  });

  it('retries only the latest payload after a superseded bootstrap and a latest-request failure', async () => {
    jest.useFakeTimers();
    let finishInitial!: (value: string) => void;
    const initial: InitialAvatarPayload = { items: [createItem(20)], hairColor: '#111111' };
    const latest: InitialAvatarPayload = { items: [createItem(21)], hairColor: '#222222' };
    mockGetLatestAvatarPayload.mockReturnValue(latest);
    mockSyncAvatar
      .mockImplementationOnce(
        () =>
          new Promise<string>((resolve) => {
            finishInitial = resolve;
          }),
      )
      .mockImplementationOnce(async () => {
        useCharacterStore
          .getState()
          .markAvatarPayloadApplied(useCharacterStore.getState().currentAvatarPayloadHash);
        return 'applied';
      });
    readinessState.canSendMessage = true;
    const { result } = renderHook(() =>
      useCharacterBootstrap({ getInitialAvatarPayload: () => initial }),
    );
    await act(async () => {
      useCharacterStore.getState().setCurrentAvatarPayloadHash('latest-payload');
      finishInitial('failed');
    });
    act(() => useCharacterStore.getState().markAvatarPayloadFailed('latest-payload'));
    expect(useCharacterStore.getState().isAvatarReady).toBe(false);
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(mockSyncAvatar).toHaveBeenCalledTimes(2);
    expect(mockSyncAvatar).toHaveBeenLastCalledWith(latest.items, latest.hairColor, {
      waitForReady: false,
    });
    expect(result.current.bootstrapPhase).toBe('done');
    expect(result.current.isInitialAvatarSynced).toBe(true);
  });

  it('ignores ready events that were published before the hook mounted', async () => {
    const payload: InitialAvatarPayload = {
      items: [createItem(10)],
      hairColor: '#010203',
    };

    act(() => {
      useCharacterStore.getState().publishCharacterReadyEvent({
        ready: true,
        type: 'reattach',
        message: 'stale ready event',
      });
    });

    renderHook(
      (_props: undefined) =>
        useCharacterBootstrap({
          getInitialAvatarPayload: () => payload,
        }),
      { initialProps: undefined },
    );

    await act(async () => {
      await Promise.resolve();
    });

    expect(mockBaseHandleCharacterReady).toHaveBeenCalledTimes(0);

    act(() => {
      useCharacterStore.getState().publishCharacterReadyEvent({
        ready: true,
        type: 'reattach',
        message: 'fresh ready event',
      });
    });

    await waitFor(() => {
      expect(mockBaseHandleCharacterReady).toHaveBeenCalledTimes(1);
    });
  });

  it('calls syncAvatar once even when onCharacterReady is fired multiple times', async () => {
    const payload: InitialAvatarPayload = {
      items: [createItem(1)],
      hairColor: '#000000',
    };

    const { result, rerender } = renderHook(
      (_props: undefined) =>
        useCharacterBootstrap({
          getInitialAvatarPayload: () => payload,
        }),
      { initialProps: undefined },
    );

    act(() => {
      result.current.handleCharacterReady({ ready: true });
      result.current.handleCharacterReady({ ready: true });
    });

    expect(mockBaseHandleCharacterReady).toHaveBeenCalledTimes(2);
    expect(mockSyncAvatar).toHaveBeenCalledTimes(0);

    act(() => {
      readinessState.canSendMessage = true;
      readinessState.isReady = true;
    });
    rerender(undefined);

    await waitFor(() => {
      expect(mockSyncAvatar).toHaveBeenCalledTimes(1);
    });

    rerender(undefined);
    await waitFor(() => {
      expect(mockSyncAvatar).toHaveBeenCalledTimes(1);
    });
  });

  it('waits until payload becomes available and then syncs once', async () => {
    let payload: InitialAvatarPayload = null;

    const { result, rerender } = renderHook(
      (_props: undefined) =>
        useCharacterBootstrap({
          getInitialAvatarPayload: () => payload,
        }),
      { initialProps: undefined },
    );

    act(() => {
      readinessState.canSendMessage = true;
      readinessState.isReady = true;
    });
    rerender(undefined);

    await waitFor(() => {
      expect(result.current.bootstrapPhase).toBe('waiting-payload');
    });

    act(() => {
      payload = {
        items: [createItem(2)],
        hairColor: '#8B4513',
      };
    });
    rerender(undefined);

    await waitFor(() => {
      expect(mockSyncAvatar).toHaveBeenCalledTimes(1);
      expect(result.current.isInitialAvatarSynced).toBe(true);
      expect(result.current.bootstrapPhase).toBe('done');
    });
  });

  it('treats empty-items payload as synced when hairColor exists', async () => {
    let payload: InitialAvatarPayload = null;
    mockSyncAvatar.mockResolvedValue('empty');

    const { result, rerender } = renderHook(
      (_props: undefined) =>
        useCharacterBootstrap({
          getInitialAvatarPayload: () => payload,
        }),
      { initialProps: undefined },
    );

    act(() => {
      readinessState.canSendMessage = true;
      readinessState.isReady = true;
    });
    rerender(undefined);

    await waitFor(() => {
      expect(result.current.bootstrapPhase).toBe('waiting-payload');
    });

    act(() => {
      payload = {
        items: [],
        hairColor: '#445566',
      };
    });
    rerender(undefined);

    await waitFor(() => {
      expect(mockSyncAvatar).toHaveBeenCalledTimes(1);
      expect(mockSyncAvatar).toHaveBeenCalledWith([], '#445566', { waitForReady: false });
      expect(result.current.isInitialAvatarSynced).toBe(true);
      expect(result.current.bootstrapPhase).toBe('done');
    });
  });

  it('re-syncs initial avatar after canSendMessage reconnect', async () => {
    const payload: InitialAvatarPayload = {
      items: [createItem(3)],
      hairColor: '#123456',
    };

    const { result, rerender } = renderHook(
      (_props: undefined) =>
        useCharacterBootstrap({
          getInitialAvatarPayload: () => payload,
        }),
      { initialProps: undefined },
    );

    act(() => {
      readinessState.canSendMessage = true;
      readinessState.isReady = true;
    });
    rerender(undefined);

    await waitFor(() => {
      expect(mockSyncAvatar).toHaveBeenCalledTimes(1);
      expect(result.current.isInitialAvatarSynced).toBe(true);
    });

    act(() => {
      readinessState.canSendMessage = false;
      readinessState.isReady = false;
    });
    rerender(undefined);

    await waitFor(() => {
      expect(result.current.isInitialAvatarSynced).toBe(false);
      expect(result.current.bootstrapPhase).toBe('waiting-ready');
    });

    act(() => {
      readinessState.canSendMessage = true;
      readinessState.isReady = true;
    });
    rerender(undefined);

    await waitFor(() => {
      expect(mockSyncAvatar).toHaveBeenCalledTimes(2);
      expect(result.current.isInitialAvatarSynced).toBe(true);
    });
  });

  it('re-syncs avatar once when reattach ready event is received after initial sync', async () => {
    const payload: InitialAvatarPayload = {
      items: [createItem(31)],
      hairColor: '#112233',
    };

    const { result, rerender } = renderHook(
      (_props: undefined) =>
        useCharacterBootstrap({
          getInitialAvatarPayload: () => payload,
        }),
      { initialProps: undefined },
    );

    act(() => {
      readinessState.canSendMessage = true;
      readinessState.isReady = true;
    });
    rerender(undefined);

    await waitFor(() => {
      expect(mockSyncAvatar).toHaveBeenCalledTimes(1);
      expect(result.current.isInitialAvatarSynced).toBe(true);
      expect(result.current.bootstrapPhase).toBe('done');
    });

    act(() => {
      result.current.handleCharacterReady({ type: 'reattach', ready: true });
    });

    await waitFor(() => {
      expect(mockSyncAvatar).toHaveBeenCalledTimes(2);
      expect(result.current.isInitialAvatarSynced).toBe(true);
      expect(result.current.bootstrapPhase).toBe('done');
    });
  });

  it('ignores duplicate reattach ready events within cooldown window', async () => {
    const payload: InitialAvatarPayload = {
      items: [createItem(33)],
      hairColor: '#223344',
    };

    const { result, rerender } = renderHook(
      (_props: undefined) =>
        useCharacterBootstrap({
          getInitialAvatarPayload: () => payload,
        }),
      { initialProps: undefined },
    );

    act(() => {
      readinessState.canSendMessage = true;
      readinessState.isReady = true;
    });
    rerender(undefined);

    await waitFor(() => {
      expect(mockSyncAvatar).toHaveBeenCalledTimes(1);
      expect(result.current.isInitialAvatarSynced).toBe(true);
    });

    const dateNowSpy = jest.spyOn(Date, 'now');
    act(() => {
      dateNowSpy.mockReturnValue(1000);
      result.current.handleCharacterReady({ type: 'reattach', ready: true });
      dateNowSpy.mockReturnValue(1200);
      result.current.handleCharacterReady({ type: 'reattach', ready: true });
    });

    await waitFor(() => {
      expect(mockSyncAvatar).toHaveBeenCalledTimes(2);
    });

    dateNowSpy.mockRestore();
  });

  it('keeps initial sync state and retries when reattach re-sync fails', async () => {
    jest.useFakeTimers();
    const payload: InitialAvatarPayload = {
      items: [createItem(32)],
      hairColor: '#334455',
    };

    mockSyncAvatar
      .mockResolvedValueOnce('applied') // initial
      .mockResolvedValueOnce('failed') // reattach first try
      .mockResolvedValueOnce('applied'); // retry

    const { result, rerender } = renderHook(
      (_props: undefined) =>
        useCharacterBootstrap({
          getInitialAvatarPayload: () => payload,
        }),
      { initialProps: undefined },
    );

    act(() => {
      readinessState.canSendMessage = true;
      readinessState.isReady = true;
    });
    rerender(undefined);

    await waitFor(() => {
      expect(mockSyncAvatar).toHaveBeenCalledTimes(1);
      expect(result.current.isInitialAvatarSynced).toBe(true);
    });

    act(() => {
      result.current.handleCharacterReady({ type: 'reattach', ready: true });
    });

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(mockSyncAvatar).toHaveBeenCalledTimes(2);
    expect(result.current.isInitialAvatarSynced).toBe(true);
    expect(result.current.bootstrapPhase).toBe('done');

    await act(async () => {
      jest.advanceTimersByTime(301);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(mockSyncAvatar).toHaveBeenCalledTimes(3);
    expect(result.current.isInitialAvatarSynced).toBe(true);
    expect(result.current.bootstrapPhase).toBe('done');
  });

  it('retries initial avatar sync until it succeeds', async () => {
    jest.useFakeTimers();
    const payload: InitialAvatarPayload = {
      items: [createItem(4)],
      hairColor: '#abcdef',
    };

    mockSyncAvatar.mockResolvedValueOnce('failed').mockResolvedValueOnce('applied');

    const { result, rerender } = renderHook(
      (_props: undefined) =>
        useCharacterBootstrap({
          getInitialAvatarPayload: () => payload,
        }),
      { initialProps: undefined },
    );

    act(() => {
      readinessState.canSendMessage = true;
      readinessState.isReady = true;
    });
    rerender(undefined);

    await act(async () => {
      await Promise.resolve();
    });

    expect(mockSyncAvatar).toHaveBeenCalledTimes(1);
    expect(result.current.isInitialAvatarSynced).toBe(false);
    expect(result.current.bootstrapPhase).toBe('error');

    await act(async () => {
      jest.advanceTimersByTime(301);
      await Promise.resolve();
      await Promise.resolve();
    });

    await act(async () => {
      await Promise.resolve();
    });

    expect(mockSyncAvatar).toHaveBeenCalledTimes(2);
    expect(result.current.isInitialAvatarSynced).toBe(true);
    expect(result.current.bootstrapPhase).toBe('done');
  });

  it('cancels scheduled retry when canSendMessage disconnects', async () => {
    jest.useFakeTimers();
    const payload: InitialAvatarPayload = {
      items: [createItem(5)],
      hairColor: '#fedcba',
    };

    mockSyncAvatar.mockResolvedValue('failed');

    const { result, rerender } = renderHook(
      (_props: undefined) =>
        useCharacterBootstrap({
          getInitialAvatarPayload: () => payload,
        }),
      { initialProps: undefined },
    );

    act(() => {
      readinessState.canSendMessage = true;
      readinessState.isReady = true;
    });
    rerender(undefined);

    await act(async () => {
      await Promise.resolve();
    });

    expect(mockSyncAvatar).toHaveBeenCalledTimes(1);
    expect(result.current.bootstrapPhase).toBe('error');

    act(() => {
      readinessState.canSendMessage = false;
      readinessState.isReady = false;
    });
    rerender(undefined);

    await act(async () => {
      jest.advanceTimersByTime(1000);
      await Promise.resolve();
    });

    expect(mockSyncAvatar).toHaveBeenCalledTimes(1);
    expect(result.current.isInitialAvatarSynced).toBe(false);
    expect(result.current.bootstrapPhase).toBe('waiting-ready');
  });
});

describe('CharacterLoadingState', () => {
  const CharacterLoadingStateElement = CharacterLoadingState as React.ComponentType<
    Omit<React.ComponentProps<typeof CharacterLoadingState>, 'children'>
  >;

  it('hides placeholder when mounted with isLoading=false', () => {
    const { queryByText, getByTestId } = render(
      createElement(
        CharacterLoadingStateElement,
        {
          isLoading: false,
          variant: 'running',
          minDisplayTime: 300,
          fadeDuration: 0,
        },
        createElement(View, { testID: 'character-content' }),
      ),
    );

    expect(getByTestId('character-content')).toBeTruthy();
    expect(queryByText('캐릭터 로딩 중')).toBeNull();
  });

  it('removes placeholder after true->false loading transition', async () => {
    jest.useFakeTimers();

    const { queryByText, rerender } = render(
      createElement(
        CharacterLoadingStateElement,
        {
          isLoading: true,
          variant: 'running',
          minDisplayTime: 80,
          fadeDuration: 0,
        },
        createElement(View, { testID: 'character-content' }),
      ),
    );

    expect(queryByText('캐릭터 로딩 중')).toBeTruthy();

    rerender(
      createElement(
        CharacterLoadingStateElement,
        {
          isLoading: false,
          variant: 'running',
          minDisplayTime: 80,
          fadeDuration: 0,
        },
        createElement(View, { testID: 'character-content' }),
      ),
    );

    await act(async () => {
      jest.advanceTimersByTime(81);
      await Promise.resolve();
    });

    expect(queryByText('캐릭터 로딩 중')).toBeNull();
  });
});
