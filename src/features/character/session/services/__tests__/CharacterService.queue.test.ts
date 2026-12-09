import type { Item } from '~/features/avatar';
import { CharacterService } from '../CharacterService';
import { CharacterBridge } from '../../bridge/CharacterBridge';
import { useCharacterStore } from '~/stores/character/characterStore';
import { characterSessionController } from '../CharacterSessionController';

jest.mock('../../bridge/CharacterBridge', () => ({
  CharacterBridge: {
    changeAvatarAndWait: jest.fn(),
  },
}));

const items: Item[] = [
  {
    id: 1,
    itemType: { id: 1, name: '머리' },
    name: 'Normal_Hair9',
    unityFilePath: 'Assets/05.Resource/Hair/',
    filePath: '/assets/Hair_1.png',
    point: 100,
    createdAt: '2026-01-01T00:00:00Z',
    isOwned: true,
  },
];

function deferred() {
  let resolve!: (value: boolean) => void;
  const promise = new Promise<boolean>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

beforeEach(() => {
  jest.clearAllMocks();
  useCharacterStore.getState().resetCharacterState();
});

it('waits for each rendered outfit and keeps the final applied payload hash', async () => {
  const a = deferred();
  const b = deferred();
  jest
    .mocked(CharacterBridge.changeAvatarAndWait)
    .mockReturnValueOnce(a.promise)
    .mockReturnValueOnce(b.promise);
  const service = new CharacterService();
  const first = service.syncAvatar(items, '#111111', { waitForReady: false });
  let secondSettled = false;
  const second = service.syncAvatar(items, '#222222', { waitForReady: false }).then((value) => {
    secondSettled = true;
    return value;
  });
  await Promise.resolve();
  await Promise.resolve();
  expect(secondSettled).toBe(false);
  a.resolve(true);
  await first;
  expect(secondSettled).toBe(false);
  expect(useCharacterStore.getState().currentAvatarPayloadHash).toBe(
    characterSessionController.computeAvatarPayloadHash({ items, hairColor: '#222222' }),
  );
  b.resolve(true);
  expect(await second).toBe('applied');
  expect(useCharacterStore.getState().lastAppliedAvatarHash).toBe(
    characterSessionController.computeAvatarPayloadHash({ items, hairColor: '#222222' }),
  );
});

it('settles superseded queued requests without applying them and recovers after failure', async () => {
  const a = deferred();
  const c = deferred();
  jest
    .mocked(CharacterBridge.changeAvatarAndWait)
    .mockReturnValueOnce(a.promise)
    .mockReturnValueOnce(c.promise)
    .mockResolvedValueOnce(true);
  const service = new CharacterService();
  const first = service.syncAvatar(items, '#111111', { waitForReady: false });
  const second = service.syncAvatar(items, '#222222', { waitForReady: false });
  const third = service.syncAvatar(items, '#333333', { waitForReady: false });
  expect(await second).toBe('failed');
  a.resolve(false);
  expect(await first).toBe('failed');
  c.resolve(true);
  expect(await third).toBe('applied');
  expect(await service.syncAvatar(items, '#444444', { waitForReady: false })).toBe('applied');
  expect(CharacterBridge.changeAvatarAndWait).toHaveBeenCalledTimes(3);
});

it('keeps a failed frame unready while exposing its settlement for bootstrap retry', async () => {
  jest.mocked(CharacterBridge.changeAvatarAndWait).mockResolvedValueOnce(false);
  const service = new CharacterService();
  expect(await service.syncAvatar(items, '#111111', { waitForReady: false })).toBe('failed');
  const store = useCharacterStore.getState();
  expect(store.isAvatarReady).toBe(false);
  expect(store.lastFailedAvatarHash).toBe(store.currentAvatarPayloadHash);
  expect(store.lastAppliedAvatarHash).toBeNull();
});
