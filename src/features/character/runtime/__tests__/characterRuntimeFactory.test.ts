import type { CharacterRuntime } from '../CharacterRuntime';
import {
  createCharacterRuntime,
  createConfiguredCharacterRuntime,
} from '../characterRuntimeFactory';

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

describe('characterRuntimeFactory', () => {
  it('uses the Unity runtime when the resolved runtime kind is unity', () => {
    const unityRuntime = createRuntime();
    const jsSkiaRuntime = createRuntime();

    expect(
      createCharacterRuntime({
        kind: 'unity',
        unityRuntime,
        jsSkiaRuntime,
      })
    ).toBe(unityRuntime);
  });

  it('uses the JS Skia runtime only when the flag explicitly resolves to js-skia', () => {
    const unityRuntime = createRuntime();
    const jsSkiaRuntime = createRuntime();

    expect(
      createCharacterRuntime({
        kind: 'js-skia',
        unityRuntime,
        jsSkiaRuntime,
      })
    ).toBe(jsSkiaRuntime);
  });

  it('throws instead of silently falling back when js-skia is requested but not registered', () => {
    const unityRuntime = createRuntime();

    expect(() =>
      createCharacterRuntime({
        kind: 'js-skia',
        unityRuntime,
      })
    ).toThrow('JS Skia character runtime is not registered');
  });

  it('resolves invalid configured flags to the Unity runtime', () => {
    const unityRuntime = createRuntime();
    const jsSkiaRuntime = createRuntime();

    expect(
      createConfiguredCharacterRuntime({
        configuredValue: 'canvas',
        unityRuntime,
        jsSkiaRuntime,
      })
    ).toBe(unityRuntime);
  });
});
