import { act, renderHook, waitFor } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { useUnityStore } from '~/stores/unity/unityStore';
import { useUnityReadiness } from './useUnityReadiness';

const mockSyncReady = jest.fn();
const mockWaitForReady = jest.fn();
const mockUnityServiceSyncReady = jest.fn();
const mockUnityServiceWaitForReady = jest.fn();
const mockGetConfiguredCharacterRuntimeKind = jest.fn();

jest.mock('~/features/character', () => ({
  getConfiguredCharacterRuntimeKind: (...args: unknown[]) =>
    mockGetConfiguredCharacterRuntimeKind(...args),
  getCharacterRuntime: () => ({
    syncReady: (...args: unknown[]) => mockSyncReady(...args),
    waitForReady: (...args: unknown[]) => mockWaitForReady(...args),
  }),
}));

jest.mock('../services/UnityService', () => ({
  unityService: {
    syncReady: (...args: unknown[]) => mockUnityServiceSyncReady(...args),
    waitForReady: (...args: unknown[]) => mockUnityServiceWaitForReady(...args),
  },
}));

describe('useUnityReadiness', () => {
  const originalPlatformOS = Platform.OS;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    useUnityStore.getState().resetUnityState();
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'ios' });
    mockGetConfiguredCharacterRuntimeKind.mockReturnValue('unity');
    mockSyncReady.mockResolvedValue(undefined);
    mockWaitForReady.mockResolvedValue({ timedOut: false });
  });

  afterEach(() => {
    act(() => {
      jest.runOnlyPendingTimers();
    });
    jest.useRealTimers();
    Object.defineProperty(Platform, 'OS', { configurable: true, value: originalPlatformOS });
  });

  it('does not reschedule a pending manual start when startUnity is called again', async () => {
    const { result, unmount } = renderHook(() =>
      useUnityReadiness({
        autoStart: false,
        waitForAvatar: false,
        startDelay: 500,
      })
    );

    act(() => {
      result.current.startUnity();
    });

    act(() => {
      jest.advanceTimersByTime(250);
    });

    act(() => {
      result.current.startUnity();
    });

    act(() => {
      jest.advanceTimersByTime(249);
    });

    expect(result.current.isUnityStarted).toBe(false);

    act(() => {
      jest.advanceTimersByTime(1);
    });

    await waitFor(() => {
      expect(result.current.isUnityStarted).toBe(true);
    });

    unmount();
  });

  it('starts immediately when Unity becomes ready before the delayed mount fires', async () => {
    const { result, unmount } = renderHook(() =>
      useUnityReadiness({
        autoStart: false,
        waitForAvatar: false,
        startDelay: 500,
      })
    );

    act(() => {
      result.current.startUnity();
    });

    act(() => {
      jest.advanceTimersByTime(100);
      useUnityStore.getState().setGameObjectReady(true);
    });

    await waitFor(() => {
      expect(result.current.isUnityStarted).toBe(true);
    });

    unmount();
  });

  it('auto-starts Unity on supported platforms', async () => {
    const { result, unmount } = renderHook(() =>
      useUnityReadiness({
        autoStart: true,
        waitForAvatar: false,
        startDelay: 500,
      })
    );

    act(() => {
      jest.advanceTimersByTime(500);
    });

    await waitFor(() => {
      expect(result.current.isUnityStarted).toBe(true);
    });

    unmount();
  });

  it('marks the JS character runtime ready without waiting for a native Unity ready event', async () => {
    mockGetConfiguredCharacterRuntimeKind.mockReturnValue('js-skia');

    const { result, unmount } = renderHook(() =>
      useUnityReadiness({
        autoStart: false,
        waitForAvatar: true,
        startDelay: 500,
      })
    );

    act(() => {
      result.current.startUnity();
    });

    await waitFor(() => {
      expect(result.current.isUnityStarted).toBe(true);
      expect(result.current.canSendMessage).toBe(true);
      expect(result.current.isReady).toBe(true);
    });
    expect(useUnityStore.getState().isSurfaceVisible).toBe(true);
    expect(mockWaitForReady).not.toHaveBeenCalled();

    unmount();
  });

  it('waits for readiness through the configured character runtime', async () => {
    const { result, unmount } = renderHook(() =>
      useUnityReadiness({
        autoStart: false,
        waitForAvatar: false,
        timeout: 1234,
      })
    );

    act(() => {
      result.current.handleUnityReady({
        nativeEvent: {
          ready: true,
          timestamp: '2026-06-23T00:00:00.000Z',
        },
      });
    });

    await waitFor(() => {
      expect(mockWaitForReady).toHaveBeenCalledWith({
        waitForAvatar: false,
        timeoutMs: 1234,
        forceReadyOnTimeout: true,
      });
    });
    expect(mockUnityServiceWaitForReady).not.toHaveBeenCalled();

    unmount();
  });

  it('polls ready state through the configured character runtime while started but disconnected', async () => {
    const { result, unmount } = renderHook(() =>
      useUnityReadiness({
        autoStart: false,
        waitForAvatar: false,
        startDelay: 0,
      })
    );

    act(() => {
      result.current.startUnity();
      jest.advanceTimersByTime(0);
    });

    await waitFor(() => {
      expect(result.current.isUnityStarted).toBe(true);
      expect(mockSyncReady).toHaveBeenCalled();
    });
    expect(mockUnityServiceSyncReady).not.toHaveBeenCalled();

    unmount();
  });
});
