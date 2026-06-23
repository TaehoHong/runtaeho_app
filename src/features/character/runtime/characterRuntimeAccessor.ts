import { unityService } from '~/features/unity/services/UnityService';
import type { CharacterRuntime } from './CharacterRuntime';
import { resolveCharacterRuntimeKind } from './characterRuntimeConfig';
import { createCharacterRuntimeRegistry } from './characterRuntimeRegistry';
import { getGeneratedJsSkiaCharacterRuntime } from './generatedJsSkiaCharacterRuntime';
import { UnityCharacterRuntime } from './UnityCharacterRuntime';

const unityCharacterRuntime = new UnityCharacterRuntime(unityService);
const characterRuntimeRegistry = createCharacterRuntimeRegistry(unityCharacterRuntime);

export const getCharacterRuntime = (): CharacterRuntime => {
  const configuredValue = process.env.EXPO_PUBLIC_CHARACTER_RUNTIME;

  if (
    resolveCharacterRuntimeKind(configuredValue) === 'js-skia'
    && !characterRuntimeRegistry.hasJsSkiaRuntime()
  ) {
    characterRuntimeRegistry.registerJsSkiaRuntime(getGeneratedJsSkiaCharacterRuntime());
  }

  return characterRuntimeRegistry.getRuntime(configuredValue);
};

export const registerJsSkiaCharacterRuntime = (runtime: CharacterRuntime): void => {
  characterRuntimeRegistry.registerJsSkiaRuntime(runtime);
};

export const clearJsSkiaCharacterRuntime = (): void => {
  characterRuntimeRegistry.clearJsSkiaRuntime();
};
