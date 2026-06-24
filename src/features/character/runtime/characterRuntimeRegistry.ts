import type { CharacterRuntime } from './CharacterRuntime';
import { createCharacterRuntime } from './characterRuntimeFactory';

export interface CharacterRuntimeRegistry {
  getRuntime(): CharacterRuntime;
  hasJsSkiaRuntime(): boolean;
  registerJsSkiaRuntime(runtime: CharacterRuntime): void;
  clearJsSkiaRuntime(): void;
}

export const createCharacterRuntimeRegistry = (): CharacterRuntimeRegistry => {
  let jsSkiaRuntime: CharacterRuntime | undefined;

  return {
    getRuntime: () => createCharacterRuntime({ jsSkiaRuntime }),
    hasJsSkiaRuntime: () => !!jsSkiaRuntime,
    registerJsSkiaRuntime: (runtime: CharacterRuntime) => {
      jsSkiaRuntime = runtime;
    },
    clearJsSkiaRuntime: () => {
      jsSkiaRuntime = undefined;
    },
  };
};
