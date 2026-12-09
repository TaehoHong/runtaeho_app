import type { Item } from '~/features/avatar';
import { getGeneratedJsSkiaCharacterRuntime } from '~/features/character/runtime/generatedJsSkiaCharacterRuntime';
import { CharacterService } from '../../services/CharacterService';
import { characterSessionController } from '../../services/CharacterSessionController';
import { useCharacterStore } from '~/stores/character/characterStore';
import { CharacterBridge } from '../CharacterBridge';

const item = {
  id: 1,
  name: 'Normal_Hair9',
  itemType: { id: 1, name: '머리' },
  filePath: '/assets/items/Hair/',
  unityFilePath: 'Assets/05.Resource/Hair/',
  createdAt: '2026-01-01',
  point: 0,
  isOwned: true,
} satisfies Item;

it('acknowledges only the submitted Skia frame with the requested sprites and tint', async () => {
  const runtime = getGeneratedJsSkiaCharacterRuntime();
  let settled = false;
  const result = CharacterBridge.changeAvatarAndWait([item], '#FFD700').then((success) => {
    settled = true;
    return success;
  });
  expect(runtime.getState().avatar.items).toEqual([item]);
  CharacterBridge.acknowledgeAvatarFrame([], '#FFD700');
  CharacterBridge.acknowledgeAvatarFrame([item], '#000000');
  await Promise.resolve();
  expect(settled).toBe(false);
  const frame = runtime.getState().avatar;
  CharacterBridge.acknowledgeAvatarFrame(frame.items, frame.hairColor);
  await expect(result).resolves.toBe(true);
});

it('clears the last equipped sprite and rejects an outstanding frame on session reset', async () => {
  const runtime = getGeneratedJsSkiaCharacterRuntime();
  const first = CharacterBridge.changeAvatarAndWait([item], '#FFD700');
  CharacterBridge.resetSession();
  await expect(first).resolves.toBe(false);
  const next = CharacterBridge.changeAvatarAndWait([]);
  expect(runtime.getState().avatar.items).toEqual([]);
  CharacterBridge.acknowledgeAvatarFrame([], undefined);
  await expect(next).resolves.toBe(true);
});

it('rejects the whole outfit when one item is missing and accepts the next rendered outfit', async () => {
  const runtime = getGeneratedJsSkiaCharacterRuntime();
  const previous = CharacterBridge.changeAvatarAndWait([item], '#FFD700');
  const submitFrame = () => {
    const { items, hairColor } = runtime.getState().avatar;
    CharacterBridge.acknowledgeAvatarFrame(items, hairColor);
  };
  submitFrame();
  await expect(previous).resolves.toBe(true);
  const previousRevision = runtime.getAvatarRevision();
  const unknown = { ...item, id: 2, name: 'Missing_Hair' };
  const candidate = [item, unknown];
  const result = CharacterBridge.changeAvatarAndWait(candidate, '#000000');
  // Even the former draw callback must never approve the unresolved members.
  submitFrame();
  await expect(result).resolves.toBe(false);
  expect(runtime.getAvatarRevision()).toBe(previousRevision);
  expect(runtime.getState().avatar).toEqual({ items: [item], hairColor: '#FFD700' });
  const next = CharacterBridge.changeAvatarAndWait([item], '#FFFFFF');
  submitFrame();
  await expect(next).resolves.toBe(true);
});

it('finishes an unsupported initial outfit with a real default frame and then renders later equipped items', async () => {
  const service = new CharacterService();
  service.resetSession();
  useCharacterStore.getState().resetCharacterState();
  const runtime = getGeneratedJsSkiaCharacterRuntime();
  const submitFrame = () => {
    const { items, hairColor } = runtime.getState().avatar;
    CharacterBridge.acknowledgeAvatarFrame(items, hairColor);
  };
  const unknown = { ...item, id: 2, name: 'Missing_Hair' };
  const first = service.syncAvatar([unknown], '#111111', { waitForReady: false });
  expect(useCharacterStore.getState().isAvatarReady).toBe(false);
  expect(runtime.getState().avatar.items).toEqual([]);
  submitFrame();
  await expect(first).resolves.toBe('unsupported');
  const defaultHash = characterSessionController.computeAvatarPayloadHash({ items: [] });
  expect(useCharacterStore.getState()).toMatchObject({
    isAvatarReady: true,
    currentAvatarPayloadHash: defaultHash,
    lastAppliedAvatarHash: defaultHash,
  });

  const valid = service.syncAvatar([item], '#FFD700', { waitForReady: false });
  submitFrame();
  await expect(valid).resolves.toBe('applied');
  const validHash = characterSessionController.computeAvatarPayloadHash({
    items: [item],
    hairColor: '#FFD700',
  });
  const mixed = service.syncAvatar([item, unknown], '#000000', { waitForReady: false });
  submitFrame();
  await expect(mixed).resolves.toBe('unsupported');
  expect(runtime.getState().avatar).toEqual({ items: [item], hairColor: '#FFD700' });
  expect(useCharacterStore.getState()).toMatchObject({
    isAvatarReady: true,
    currentAvatarPayloadHash: validHash,
    lastAppliedAvatarHash: validHash,
  });
});
