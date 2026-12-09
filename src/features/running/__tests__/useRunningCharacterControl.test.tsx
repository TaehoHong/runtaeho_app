import { renderHook } from '@testing-library/react-native';
import { useRunningCharacterControl } from '~/features/running/hooks/tracking/useRunningCharacterControl';
import { RunningState } from '~/stores/app/appStore';

const mockSetCharacterSpeed = jest.fn();
const mockStopCharacter = jest.fn();

jest.mock('~/features/character/session/services/CharacterService', () => ({
  characterService: {
    setCharacterSpeed: (...args: unknown[]) => mockSetCharacterSpeed(...args),
    stopCharacter: (...args: unknown[]) => mockStopCharacter(...args),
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

  it('stops character when Character is ready and not running', () => {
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

    expect(mockStopCharacter).toHaveBeenCalledTimes(1);
    expect(mockSetCharacterSpeed).not.toHaveBeenCalled();

    rerender({
      isCharacterReady: true,
      runningState: RunningState.Stopped,
      speed: 6.7,
    });

    expect(mockStopCharacter).toHaveBeenCalledTimes(2);
  });
});
