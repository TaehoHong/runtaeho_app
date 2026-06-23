export type CharacterRuntimeKind = 'unity' | 'js-skia';

export const CHARACTER_RUNTIME_ENV_KEY = 'EXPO_PUBLIC_CHARACTER_RUNTIME';

export const resolveCharacterRuntimeKind = (
  value?: string
): CharacterRuntimeKind => {
  if (value === 'js-skia') {
    return 'js-skia';
  }

  return 'unity';
};

export const getConfiguredCharacterRuntimeKind = (): CharacterRuntimeKind =>
  resolveCharacterRuntimeKind(process.env[CHARACTER_RUNTIME_ENV_KEY]);
