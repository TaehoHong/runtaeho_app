import type { CharacterRuntime } from './CharacterRuntime';
import { createConfiguredCharacterRuntime } from './characterRuntimeFactory';

export interface CharacterRuntimeRegistry {
  getRuntime(configuredValue?: string): CharacterRuntime;
  hasJsSkiaRuntime(): boolean;
  registerJsSkiaRuntime(runtime: CharacterRuntime): void;
  clearJsSkiaRuntime(): void;
}

export const createCharacterRuntimeRegistry = (
  unityRuntime: CharacterRuntime
): CharacterRuntimeRegistry => {
  let jsSkiaRuntime: CharacterRuntime | undefined;

  return {
    getRuntime: (configuredValue?: string) =>
      createConfiguredCharacterRuntime({
        configuredValue,
        unityRuntime,
        jsSkiaRuntime,
      }),
    hasJsSkiaRuntime: () => !!jsSkiaRuntime,
    registerJsSkiaRuntime: (runtime: CharacterRuntime) => {
      jsSkiaRuntime = runtime;
    },
    clearJsSkiaRuntime: () => {
      jsSkiaRuntime = undefined;
    },
  };
};
