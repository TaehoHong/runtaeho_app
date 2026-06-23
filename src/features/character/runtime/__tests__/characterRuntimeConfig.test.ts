import {
  CHARACTER_RUNTIME_ENV_KEY,
  getConfiguredCharacterRuntimeKind,
  resolveCharacterRuntimeKind,
} from '../characterRuntimeConfig';

describe('characterRuntimeConfig', () => {
  const originalEnv = process.env.EXPO_PUBLIC_CHARACTER_RUNTIME;

  afterEach(() => {
    if (typeof originalEnv === 'undefined') {
      delete process.env.EXPO_PUBLIC_CHARACTER_RUNTIME;
      return;
    }

    process.env.EXPO_PUBLIC_CHARACTER_RUNTIME = originalEnv;
  });

  it('defaults to Unity when no runtime flag is provided', () => {
    expect(resolveCharacterRuntimeKind()).toBe('unity');
    expect(resolveCharacterRuntimeKind('')).toBe('unity');
  });

  it('allows the JS Skia runtime only when the flag explicitly requests it', () => {
    expect(resolveCharacterRuntimeKind('js-skia')).toBe('js-skia');
  });

  it('falls back to Unity for unknown runtime flags', () => {
    expect(resolveCharacterRuntimeKind('skia')).toBe('unity');
    expect(resolveCharacterRuntimeKind('canvas')).toBe('unity');
  });

  it('reads the configured runtime from EXPO_PUBLIC_CHARACTER_RUNTIME', () => {
    expect(CHARACTER_RUNTIME_ENV_KEY).toBe('EXPO_PUBLIC_CHARACTER_RUNTIME');
    process.env.EXPO_PUBLIC_CHARACTER_RUNTIME = 'js-skia';

    expect(getConfiguredCharacterRuntimeKind()).toBe('js-skia');
  });
});
