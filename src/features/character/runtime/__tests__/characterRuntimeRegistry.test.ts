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
  it('throws by default when JS Skia is not registered', () => {
    const registry = createCharacterRuntimeRegistry();

    expect(() => registry.getRuntime()).toThrow(
      'JS Skia character runtime is not registered'
    );
  });

  it('returns a registered JS Skia runtime by default', () => {
    const jsSkiaRuntime = createRuntime();
    const registry = createCharacterRuntimeRegistry();

    registry.registerJsSkiaRuntime(jsSkiaRuntime);

    expect(registry.getRuntime()).toBe(jsSkiaRuntime);
  });

});
