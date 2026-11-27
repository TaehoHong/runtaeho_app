import type { Item } from '~/features/avatar';
import { getGeneratedJsSkiaCharacterRuntime } from '~/features/character/runtime/generatedJsSkiaCharacterRuntime';
import { UnityService } from '../../services/UnityService';
import { unitySessionController } from '../../services/UnitySessionController';
import { useUnityStore } from '~/stores/unity/unityStore';
import { UnityBridge } from '../UnityBridge';

const item = {
  id: 1, name: 'Normal_Hair9', itemType: { id: 1, name: '머리' },
  filePath: '/assets/items/Hair/', unityFilePath: 'Assets/05.Resource/Hair/',
  createdAt: '2026-01-01', point: 0, isOwned: true,
} satisfies Item;

it('acknowledges only the submitted Skia frame with the requested sprites and tint', async () => {
  const runtime = getGeneratedJsSkiaCharacterRuntime();
  let settled = false;
  const result = UnityBridge.changeAvatarAndWait([item], '#FFD700').then(success => {
    settled = true;
    return success;
  });
  expect(runtime.getState().avatar.items).toEqual([item]);
  UnityBridge.acknowledgeAvatarFrame([], '#FFD700');
  UnityBridge.acknowledgeAvatarFrame([item], '#000000');
  await Promise.resolve();
  expect(settled).toBe(false);
  const frame = runtime.getState().avatar;
  UnityBridge.acknowledgeAvatarFrame(frame.items, frame.hairColor);
  await expect(result).resolves.toBe(true);
});

it('clears the last equipped sprite and rejects an outstanding frame on session reset', async () => {
  const runtime = getGeneratedJsSkiaCharacterRuntime();
  const first = UnityBridge.changeAvatarAndWait([item], '#FFD700');
  UnityBridge.resetSession();
  await expect(first).resolves.toBe(false);
  const next = UnityBridge.changeAvatarAndWait([]);
  expect(runtime.getState().avatar.items).toEqual([]);
  UnityBridge.acknowledgeAvatarFrame([], undefined);
  await expect(next).resolves.toBe(true);
});

it('rejects the whole outfit when one item is missing and accepts the next rendered outfit', async () => {
  const runtime = getGeneratedJsSkiaCharacterRuntime();
  const previous = UnityBridge.changeAvatarAndWait([item], '#FFD700');
  const submitFrame = () => {
    const { items, hairColor } = runtime.getState().avatar;
    UnityBridge.acknowledgeAvatarFrame(items, hairColor);
  };
  submitFrame();
  await expect(previous).resolves.toBe(true);
  const previousRevision = runtime.getAvatarRevision();
  const unknown = { ...item, id: 2, name: 'Missing_Hair' };
  const candidate = [item, unknown];
  const result = UnityBridge.changeAvatarAndWait(candidate, '#000000');
  // Even the former draw callback must never approve the unresolved members.
  submitFrame();
  await expect(result).resolves.toBe(false);
  expect(runtime.getAvatarRevision()).toBe(previousRevision);
  expect(runtime.getState().avatar).toEqual({ items: [item], hairColor: '#FFD700' });
  const next = UnityBridge.changeAvatarAndWait([item], '#FFFFFF');
  submitFrame();
  await expect(next).resolves.toBe(true);
});

it('finishes an unsupported initial outfit with a real default frame and then renders later equipped items', async () => {
  const service = new UnityService();
  service.resetSession();
  useUnityStore.getState().resetUnityState();
  const runtime = getGeneratedJsSkiaCharacterRuntime();
  const submitFrame = () => {
    const { items, hairColor } = runtime.getState().avatar;
    UnityBridge.acknowledgeAvatarFrame(items, hairColor);
  };
  const unknown = { ...item, id: 2, name: 'Missing_Hair' };
  const first = service.syncAvatar([unknown], '#111111', { waitForReady: false });
  expect(useUnityStore.getState().isAvatarReady).toBe(false);
  expect(runtime.getState().avatar.items).toEqual([]);
  submitFrame();
  await expect(first).resolves.toBe('unsupported');
  const defaultHash = unitySessionController.computeAvatarPayloadHash({ items: [] });
  expect(useUnityStore.getState()).toMatchObject({
    isAvatarReady: true, currentAvatarPayloadHash: defaultHash, lastAppliedAvatarHash: defaultHash,
  });

  const valid = service.syncAvatar([item], '#FFD700', { waitForReady: false });
  submitFrame();
  await expect(valid).resolves.toBe('applied');
  const validHash = unitySessionController.computeAvatarPayloadHash({ items: [item], hairColor: '#FFD700' });
  const mixed = service.syncAvatar([item, unknown], '#000000', { waitForReady: false });
  submitFrame();
  await expect(mixed).resolves.toBe('unsupported');
  expect(runtime.getState().avatar).toEqual({ items: [item], hairColor: '#FFD700' });
  expect(useUnityStore.getState()).toMatchObject({
    isAvatarReady: true, currentAvatarPayloadHash: validHash, lastAppliedAvatarHash: validHash,
  });
});
