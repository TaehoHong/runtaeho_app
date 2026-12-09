import { act, renderHook, waitFor } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { useCharacterStore } from '~/stores/character/characterStore';
import { useCharacterReadiness } from './useCharacterReadiness';

const mockSyncReady = jest.fn();
const mockWaitForReady = jest.fn();

jest.mock('../services/CharacterService', () => ({
  characterService: {
    syncReady: (...args: unknown[]) => mockSyncReady(...args),
    waitForReady: (...args: unknown[]) => mockWaitForReady(...args),
  },
}));

describe('useCharacterReadiness', () => {
  const originalPlatformOS = Platform.OS;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    useCharacterStore.getState().resetCharacterState();
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'ios' });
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

  it('does not reschedule a pending manual start when startCharacter is called again', async () => {
    const { result, unmount } = renderHook(() =>
      useCharacterReadiness({
        autoStart: false,
        waitForAvatar: false,
        startDelay: 500,
      }),
    );

    act(() => {
      result.current.startCharacter();
    });

    act(() => {
      jest.advanceTimersByTime(250);
    });

    act(() => {
      result.current.startCharacter();
    });

    act(() => {
      jest.advanceTimersByTime(249);
    });

    expect(result.current.isCharacterStarted).toBe(false);

    act(() => {
      jest.advanceTimersByTime(1);
    });

    await waitFor(() => {
      expect(result.current.isCharacterStarted).toBe(true);
    });

    unmount();
  });

  it('starts immediately when Character becomes ready before the delayed mount fires', async () => {
    const { result, unmount } = renderHook(() =>
      useCharacterReadiness({
        autoStart: false,
        waitForAvatar: false,
        startDelay: 500,
      }),
    );

    act(() => {
      result.current.startCharacter();
    });

    act(() => {
      jest.advanceTimersByTime(100);
      useCharacterStore.getState().setRendererReady(true);
    });

    await waitFor(() => {
      expect(result.current.isCharacterStarted).toBe(true);
    });

    unmount();
  });

  it('auto-starts Character on supported platforms', async () => {
    const { result, unmount } = renderHook(() =>
      useCharacterReadiness({
        autoStart: true,
        waitForAvatar: false,
        startDelay: 500,
      }),
    );

    act(() => {
      jest.advanceTimersByTime(500);
    });

    await waitFor(() => {
      expect(result.current.isCharacterStarted).toBe(true);
    });

    unmount();
  });
});
