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
    showUnity: jest.fn(async () => undefined),
    hideUnity: jest.fn(async () => undefined),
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

jest.mock('~/features/unity/services/UnityService', () => ({
  unityService: mockCreateRuntime(),
}));

const { unityService: mockUnityService } = jest.requireMock(
  '~/features/unity/services/UnityService'
) as { unityService: ReturnType<typeof mockCreateRuntime> };

describe('characterRuntime', () => {
  const originalRuntime = process.env.EXPO_PUBLIC_CHARACTER_RUNTIME;

  afterEach(() => {
    clearJsSkiaCharacterRuntime();
    jest.clearAllMocks();

    if (typeof originalRuntime === 'undefined') {
      delete process.env.EXPO_PUBLIC_CHARACTER_RUNTIME;
      return;
    }

    process.env.EXPO_PUBLIC_CHARACTER_RUNTIME = originalRuntime;
  });

  it('uses the Unity runtime by default', async () => {
    delete process.env.EXPO_PUBLIC_CHARACTER_RUNTIME;

    await getCharacterRuntime().setCharacterSpeed(4.5);

    expect(mockUnityService.setCharacterSpeed).toHaveBeenCalledWith(4.5);
  });

  it('falls back to Unity for an unknown configured runtime', async () => {
    process.env.EXPO_PUBLIC_CHARACTER_RUNTIME = 'canvas';

    await getCharacterRuntime().setCharacterMotion('MOVE');

    expect(mockUnityService.setCharacterMotion).toHaveBeenCalledWith('MOVE');
  });

  it('uses a registered JS Skia runtime when js-skia is configured', async () => {
    const jsSkiaRuntime = mockCreateRuntime();
    process.env.EXPO_PUBLIC_CHARACTER_RUNTIME = 'js-skia';
    registerJsSkiaCharacterRuntime(jsSkiaRuntime);

    await getCharacterRuntime().setAnimationNormalizedTime(0.5);

    expect(jsSkiaRuntime.setAnimationNormalizedTime).toHaveBeenCalledWith(0.5);
    expect(mockUnityService.setAnimationNormalizedTime).not.toHaveBeenCalled();
  });

  it('auto-registers the generated JS runtime when js-skia is configured', async () => {
    process.env.EXPO_PUBLIC_CHARACTER_RUNTIME = 'js-skia';

    await getCharacterRuntime().setAnimationNormalizedTime(0.5);

    expect(mockUnityService.setAnimationNormalizedTime).not.toHaveBeenCalled();
  });
});
