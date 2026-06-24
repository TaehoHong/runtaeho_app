import type { CharacterRuntime } from './CharacterRuntime';

interface CreateCharacterRuntimeOptions {
  jsSkiaRuntime?: CharacterRuntime | undefined;
}

export const createCharacterRuntime = ({
  jsSkiaRuntime,
}: CreateCharacterRuntimeOptions): CharacterRuntime => {
  if (!jsSkiaRuntime) {
    throw new Error('JS Skia character runtime is not registered');
  }

  return jsSkiaRuntime;
};
