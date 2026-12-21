import { renderHook } from '@testing-library/react-native';
import { useRunningCharacterControl } from '~/features/running/hooks/tracking/useRunningCharacterControl';
import { RunningState } from '~/stores/app/appStore';

const mockSetCharacterSpeed = jest.fn();
const mockSetCharacterMotion = jest.fn();
const mockStopCharacter = jest.fn();
const mockEndCelebration = jest.fn();
const mockStartCelebration = jest.fn(() => mockEndCelebration);

jest.mock('~/features/character/session/services/CharacterService', () => ({
  characterService: {
    setCharacterSpeed: (...args: unknown[]) => mockSetCharacterSpeed(...args),
    setCharacterMotion: (...args: unknown[]) => mockSetCharacterMotion(...args),
    stopCharacter: (...args: unknown[]) => mockStopCharacter(...args),
    startFinishCelebration: () => mockStartCelebration(),
  },
}));

describe('useRunningCharacterControl', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('does nothing when isCharacterReady is false', () => {
    renderHook(() =>
      useRunningCharacterControl({
        isCharacterReady: false,
        runningState: RunningState.Running,
        speed: 6.1,
      }),
    );

    expect(mockSetCharacterSpeed).not.toHaveBeenCalled();
    expect(mockStopCharacter).not.toHaveBeenCalled();
  });

  it('applies running speed when Character is ready and running', () => {
    const { rerender } = renderHook(
      (props: { isCharacterReady: boolean; runningState: RunningState; speed: number }) =>
        useRunningCharacterControl(props),
      {
        initialProps: {
          isCharacterReady: true,
          runningState: RunningState.Running,
          speed: 6.7,
        },
      },
    );

    expect(mockSetCharacterSpeed).toHaveBeenCalledTimes(1);
    expect(mockSetCharacterSpeed).toHaveBeenCalledWith(6.7);
    expect(mockStopCharacter).not.toHaveBeenCalled();

    rerender({
      isCharacterReady: true,
      runningState: RunningState.Running,
      speed: 5.2,
    });

    expect(mockSetCharacterSpeed).toHaveBeenCalledTimes(2);
    expect(mockSetCharacterSpeed).toHaveBeenLastCalledWith(5.2);
  });

  it('loops only while the finished run has a ready, focused character', () => {
    const finished = { isCharacterReady: true, runningState: RunningState.Finished, speed: 9 };
    const { rerender, unmount } = renderHook(
      (props: Parameters<typeof useRunningCharacterControl>[0]) =>
        useRunningCharacterControl(props),
      { initialProps: finished },
    );

    rerender({ ...finished, speed: 0 });
    expect(mockStartCelebration).toHaveBeenCalledTimes(1);
    expect(mockEndCelebration).not.toHaveBeenCalled();
    rerender({ ...finished, isCharacterReady: false });
    expect(mockEndCelebration).toHaveBeenCalledTimes(1);
    rerender(finished);
    expect(mockStartCelebration).toHaveBeenCalledTimes(2);
    rerender({ ...finished, runningState: RunningState.Stopped });
    expect(mockEndCelebration).toHaveBeenCalledTimes(2);
    rerender(finished);
    unmount();
    expect(mockEndCelebration).toHaveBeenCalledTimes(3);
  });

  it('rests after breathing and a tired pose, cancelling pending steps on resume', () => {
    jest.useFakeTimers();
    try {
      const { rerender, unmount } = renderHook(
        (state: RunningState) =>
          useRunningCharacterControl({
            isCharacterReady: true,
            runningState: state,
            speed: 8,
          }),
        { initialProps: RunningState.Paused as RunningState },
      );
      jest.advanceTimersByTime(5120);
      expect(mockSetCharacterMotion.mock.calls).toEqual([['BREATHE'], ['DAMAGED']]);
      jest.advanceTimersByTime(2560);
      expect(mockSetCharacterMotion).toHaveBeenLastCalledWith('DEATH');
      rerender(RunningState.Running);
      rerender(RunningState.Paused);
      rerender(RunningState.Running);
      jest.advanceTimersByTime(10000);
      expect(mockSetCharacterMotion).toHaveBeenCalledTimes(4);
      expect(mockSetCharacterSpeed).toHaveBeenLastCalledWith(8);
      unmount();
    } finally {
      jest.useRealTimers();
    }
  });

  it('breathes while paused and returns to idle when stopped', () => {
    const { rerender } = renderHook(
      (props: { isCharacterReady: boolean; runningState: RunningState; speed: number }) =>
        useRunningCharacterControl(props),
      {
        initialProps: {
          isCharacterReady: true,
          runningState: RunningState.Paused,
          speed: 6.7,
        },
      },
    );

    expect(mockSetCharacterMotion).toHaveBeenCalledWith('BREATHE');
    expect(mockStopCharacter).not.toHaveBeenCalled();
    expect(mockSetCharacterSpeed).not.toHaveBeenCalled();

    rerender({
      isCharacterReady: true,
      runningState: RunningState.Stopped,
      speed: 6.7,
    });

    expect(mockStopCharacter).toHaveBeenCalledTimes(1);
  });
});
