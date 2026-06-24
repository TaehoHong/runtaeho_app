import type { Item } from '~/features/avatar';
import type {
  CharacterRuntime,
  CharacterRuntimeSyncAvatarOptions,
} from '../CharacterRuntime';
import {
  clearJsSkiaCharacterRuntime,
  getCharacterRuntime,
  registerJsSkiaCharacterRuntime,
} from '../characterRuntimeAccessor';
import { clearGeneratedJsSkiaCharacterRuntimeForTests } from '../generatedJsSkiaCharacterRuntime';

function mockCreateRuntime() {
  return {
    isReady: jest.fn(() => true),
    syncReady: jest.fn(async () => true),
    onReady: jest.fn((_callback: () => void) => () => undefined),
    onAvatarReady: jest.fn((_callback: () => void) => () => undefined),
    resetGameObjectReady: jest.fn(async () => undefined),
    waitForReady: jest.fn(async () => ({ ready: true, timedOut: false })),
    runWhenReady: jest.fn(async (task: () => void | Promise<void>) => {
      await task();
      return true;
    }),
    syncAvatar: jest.fn(
      async (
        _items: Item[],
        _hairColor?: string,
        _options?: CharacterRuntimeSyncAvatarOptions
      ) => 'applied' as const
    ),
    recoverConnection: jest.fn(async () => ({
      valid: true,
      recovered: true,
      usedForceReset: false,
    })),
    resetReadyAndResync: jest.fn(async () => undefined),
    initCharacter: jest.fn(async (_items: Item[], _hairColor?: string) => undefined),
    setCharacterSpeed: jest.fn(async (_speed: number) => undefined),
    stopCharacter: jest.fn(async () => undefined),
    setCharacterMotion: jest.fn(async () => undefined),
    setPoseForSlider: jest.fn(async () => undefined),
    setAnimationNormalizedTime: jest.fn(async (_normalizedTime: number) => undefined),
    changeAvatar: jest.fn(async (_items: Item[], _hairColor?: string) => undefined),
    setBackground: jest.fn(async (_backgroundId: string) => undefined),
    setBackgroundColor: jest.fn(async (_colorHex: string) => undefined),
    setBackgroundFromPhoto: jest.fn(async (_base64Image: string) => undefined),
    setCharacterPosition: jest.fn(async (_x: number, _y: number) => undefined),
    setCharacterScale: jest.fn(async (_scale: number) => undefined),
    setCharacterRotation: jest.fn(async (_rotation: number) => undefined),
    setCharacterVisible: jest.fn(async (_visible: boolean) => undefined),
    captureAvatar: jest.fn(async () => 'base64-image'),
  } satisfies CharacterRuntime;
}

describe('characterRuntime', () => {
  afterEach(() => {
    clearJsSkiaCharacterRuntime();
    clearGeneratedJsSkiaCharacterRuntimeForTests();
    jest.clearAllMocks();
  });

  it('uses the generated JS Skia runtime', async () => {
    const runtime = getCharacterRuntime();

    await expect(runtime.waitForReady()).resolves.toEqual({
      ready: true,
      timedOut: false,
    });
    await expect(runtime.setCharacterSpeed(4.5)).resolves.toBeUndefined();
  });

  it('uses a registered JS Skia runtime', async () => {
    const jsSkiaRuntime = mockCreateRuntime();
    registerJsSkiaCharacterRuntime(jsSkiaRuntime);

    await getCharacterRuntime().setAnimationNormalizedTime(0.5);

    expect(jsSkiaRuntime.setAnimationNormalizedTime).toHaveBeenCalledWith(0.5);
  });

  it('auto-registers the generated JS runtime', async () => {
    const runtime = getCharacterRuntime();

    await expect(runtime.setAnimationNormalizedTime(0.5)).resolves.toBeUndefined();
    expect(runtime.isReady()).toBe(true);
  });
});
