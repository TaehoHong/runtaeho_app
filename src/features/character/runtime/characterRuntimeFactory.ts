import type { CharacterRuntime } from './CharacterRuntime';
import type { CharacterRuntimeKind } from './characterRuntimeConfig';
import { resolveCharacterRuntimeKind } from './characterRuntimeConfig';

interface CreateCharacterRuntimeOptions {
  kind: CharacterRuntimeKind;
  unityRuntime: CharacterRuntime;
  jsSkiaRuntime?: CharacterRuntime | undefined;
}

interface CreateConfiguredCharacterRuntimeOptions {
  configuredValue?: string | undefined;
  unityRuntime: CharacterRuntime;
  jsSkiaRuntime?: CharacterRuntime | undefined;
}

export const createCharacterRuntime = ({
  kind,
  unityRuntime,
  jsSkiaRuntime,
}: CreateCharacterRuntimeOptions): CharacterRuntime => {
  if (kind === 'js-skia') {
    if (!jsSkiaRuntime) {
      throw new Error('JS Skia character runtime is not registered');
    }

    return jsSkiaRuntime;
  }

  return unityRuntime;
};

export const createConfiguredCharacterRuntime = ({
  configuredValue,
  unityRuntime,
  jsSkiaRuntime,
}: CreateConfiguredCharacterRuntimeOptions): CharacterRuntime =>
  createCharacterRuntime({
    kind: resolveCharacterRuntimeKind(configuredValue),
    unityRuntime,
    jsSkiaRuntime,
  });
