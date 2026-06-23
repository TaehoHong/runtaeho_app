import type { Item } from '~/features/avatar';
import type { CharacterRuntime } from '../CharacterRuntime';
import { UnityCharacterRuntime } from '../UnityCharacterRuntime';

const createRuntimeService = (): CharacterRuntime => ({
  isReady: jest.fn(() => true),
  syncReady: jest.fn(async () => true),
  onReady: jest.fn((_callback: () => void) => jest.fn()),
  onAvatarReady: jest.fn((_callback: () => void) => jest.fn()),
  resetGameObjectReady: jest.fn(async () => undefined),
  waitForReady: jest.fn(async () => ({ ready: true, timedOut: false })),
  runWhenReady: jest.fn(async (task: () => void | Promise<void>) => {
    await task();
    return true;
  }),
  syncAvatar: jest.fn(async () => 'applied'),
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
});

const createItem = (): Item => ({
  id: 1,
  itemType: {
    id: 1,
    name: 'Hair',
  },
  name: 'Normal_Hair1',
  unityFilePath: 'Assets/05.Resource/Hair/',
  filePath: 'assets/items/Hair/Normal_Hair1.png',
  point: 0,
  createdAt: '2026-06-23T00:00:00.000Z',
  isOwned: true,
});

describe('UnityCharacterRuntime', () => {
  it('delegates avatar sync to the existing Unity service contract', async () => {
    const service = createRuntimeService();
    const runtime = new UnityCharacterRuntime(service);
    const items = [createItem()];

    const result = await runtime.syncAvatar(items, '#112233', {
      waitForReady: false,
    });

    expect(result).toBe('applied');
    expect(service.syncAvatar).toHaveBeenCalledWith(items, '#112233', {
      waitForReady: false,
    });
  });

  it('delegates animation controls without changing payloads', async () => {
    const service = createRuntimeService();
    const runtime = new UnityCharacterRuntime(service);

    await runtime.setCharacterMotion('MOVE');
    await runtime.setPoseForSlider('ATTACK');
    await runtime.setAnimationNormalizedTime(0.5);

    expect(service.setCharacterMotion).toHaveBeenCalledWith('MOVE');
    expect(service.setPoseForSlider).toHaveBeenCalledWith('ATTACK');
    expect(service.setAnimationNormalizedTime).toHaveBeenCalledWith(0.5);
  });

  it('delegates share editor transform controls without changing values', async () => {
    const service = createRuntimeService();
    const runtime = new UnityCharacterRuntime(service);

    await runtime.setCharacterPosition(0.25, 0.75);
    await runtime.setCharacterScale(1.2);
    await runtime.setCharacterRotation(15);
    await runtime.setCharacterVisible(false);

    expect(service.setCharacterPosition).toHaveBeenCalledWith(0.25, 0.75);
    expect(service.setCharacterScale).toHaveBeenCalledWith(1.2);
    expect(service.setCharacterRotation).toHaveBeenCalledWith(15);
    expect(service.setCharacterVisible).toHaveBeenCalledWith(false);
  });
});
