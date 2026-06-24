import type { CharacterRuntime } from './CharacterRuntime';
import { createCharacterRuntimeRegistry } from './characterRuntimeRegistry';
import { getGeneratedJsSkiaCharacterRuntime } from './generatedJsSkiaCharacterRuntime';

const characterRuntimeRegistry = createCharacterRuntimeRegistry();

export const getCharacterRuntime = (): CharacterRuntime => {
  if (!characterRuntimeRegistry.hasJsSkiaRuntime()) {
    characterRuntimeRegistry.registerJsSkiaRuntime(getGeneratedJsSkiaCharacterRuntime());
  }

  return characterRuntimeRegistry.getRuntime();
};

export const registerJsSkiaCharacterRuntime = (runtime: CharacterRuntime): void => {
  characterRuntimeRegistry.registerJsSkiaRuntime(runtime);
};

export const clearJsSkiaCharacterRuntime = (): void => {
  characterRuntimeRegistry.clearJsSkiaRuntime();
};
