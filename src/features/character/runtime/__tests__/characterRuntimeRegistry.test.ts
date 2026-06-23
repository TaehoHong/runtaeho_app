import type { CharacterRuntime } from '../CharacterRuntime';
import { createCharacterRuntimeRegistry } from '../characterRuntimeRegistry';

const createRuntime = (): CharacterRuntime => ({
  isReady: () => true,
  syncReady: async () => true,
  onReady: () => () => undefined,
  onAvatarReady: () => () => undefined,
  resetGameObjectReady: async () => undefined,
  waitForReady: async () => ({ ready: true, timedOut: false }),
  runWhenReady: async (task) => {
    await task();
    return true;
  },
  syncAvatar: async () => 'applied',
  recoverConnection: async () => ({
    valid: true,
    recovered: true,
    usedForceReset: false,
  }),
  resetReadyAndResync: async () => undefined,
  showUnity: async () => undefined,
  hideUnity: async () => undefined,
  initCharacter: async () => undefined,
  setCharacterSpeed: async () => undefined,
  stopCharacter: async () => undefined,
  setCharacterMotion: async () => undefined,
  setPoseForSlider: async () => undefined,
  setAnimationNormalizedTime: async () => undefined,
  changeAvatar: async () => undefined,
  setBackground: async () => undefined,
  setBackgroundColor: async () => undefined,
  setBackgroundFromPhoto: async () => undefined,
  setCharacterPosition: async () => undefined,
  setCharacterScale: async () => undefined,
  setCharacterRotation: async () => undefined,
  setCharacterVisible: async () => undefined,
  captureAvatar: async () => 'base64-image',
});

describe('characterRuntimeRegistry', () => {
  it('returns the Unity runtime by default', () => {
    const unityRuntime = createRuntime();
    const registry = createCharacterRuntimeRegistry(unityRuntime);

    expect(registry.getRuntime()).toBe(unityRuntime);
  });

  it('returns a registered JS Skia runtime when explicitly requested', () => {
    const unityRuntime = createRuntime();
    const jsSkiaRuntime = createRuntime();
    const registry = createCharacterRuntimeRegistry(unityRuntime);

    registry.registerJsSkiaRuntime(jsSkiaRuntime);

    expect(registry.getRuntime('js-skia')).toBe(jsSkiaRuntime);
  });

  it('falls back to Unity when an invalid configured value is provided', () => {
    const unityRuntime = createRuntime();
    const jsSkiaRuntime = createRuntime();
    const registry = createCharacterRuntimeRegistry(unityRuntime);

    registry.registerJsSkiaRuntime(jsSkiaRuntime);

    expect(registry.getRuntime('canvas')).toBe(unityRuntime);
  });

  it('throws when JS Skia is requested before that runtime is registered', () => {
    const unityRuntime = createRuntime();
    const registry = createCharacterRuntimeRegistry(unityRuntime);

    expect(() => registry.getRuntime('js-skia')).toThrow(
      'JS Skia character runtime is not registered'
    );
  });
});
