import { useEffect } from 'react';
import { getCharacterRuntime } from '~/features/character/runtime/characterRuntimeAccessor';
import { RunningState } from '~/stores/app/appStore';
import type {
  UseCharacterRuntimeControlProps,
  UseCharacterRuntimeControlReturn,
} from './types';

export const useCharacterRuntimeControl = ({
  isCharacterReady,
  runningState,
  speed,
}: UseCharacterRuntimeControlProps): UseCharacterRuntimeControlReturn => {
  useEffect(() => {
    if (!isCharacterReady) {
      return;
    }

    const characterRuntime = getCharacterRuntime();
    if (runningState === RunningState.Running) {
      void characterRuntime.setCharacterSpeed(speed);
      return;
    }

    void characterRuntime.stopCharacter();
  }, [isCharacterReady, runningState, speed]);

  return {};
};
