import { renderHook } from '@testing-library/react-native';
import { useCharacterRuntimeControl } from '~/features/running/viewmodels/hooks/useCharacterRuntimeControl';
import { RunningState } from '~/stores/app/appStore';

const mockSetCharacterSpeed = jest.fn();
const mockStopCharacter = jest.fn();

jest.mock('~/features/character/runtime/characterRuntimeAccessor', () => ({
  getCharacterRuntime: () => ({
    setCharacterSpeed: (...args: unknown[]) => mockSetCharacterSpeed(...args),
    stopCharacter: (...args: unknown[]) => mockStopCharacter(...args),
  }),
}));

describe('useCharacterRuntimeControl', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('does nothing when the character runtime is not ready', () => {
    renderHook(() =>
      useCharacterRuntimeControl({
        isCharacterReady: false,
        runningState: RunningState.Running,
        speed: 6.1,
      })
    );

    expect(mockSetCharacterSpeed).not.toHaveBeenCalled();
    expect(mockStopCharacter).not.toHaveBeenCalled();
  });

  it('applies running speed through the character runtime when running', () => {
    const { rerender } = renderHook(
      (props: { isCharacterReady: boolean; runningState: RunningState; speed: number }) =>
        useCharacterRuntimeControl(props),
      {
        initialProps: {
          isCharacterReady: true,
          runningState: RunningState.Running,
          speed: 6.7,
        },
      }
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

  it('stops the character through the character runtime when not running', () => {
    const { rerender } = renderHook(
      (props: { isCharacterReady: boolean; runningState: RunningState; speed: number }) =>
        useCharacterRuntimeControl(props),
      {
        initialProps: {
          isCharacterReady: true,
          runningState: RunningState.Paused,
          speed: 6.7,
        },
      }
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
