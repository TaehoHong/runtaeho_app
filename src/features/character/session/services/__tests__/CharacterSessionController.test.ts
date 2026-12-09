import type { AppStateStatus } from 'react-native';
import type { Item } from '~/features/avatar';
import { characterSessionController } from '../CharacterSessionController';
import { useCharacterStore } from '~/stores/character/characterStore';

function createItem(id: number): Item {
  return {
    id,
    itemType: {
      id: 1,
      name: '머리',
    },
    name: `Hair_${id}`,
    unityFilePath: `Assets/Hair_${id}.png`,
    filePath: `/assets/Hair_${id}.png`,
    point: 100,
    createdAt: new Date().toISOString(),
    isOwned: true,
  };
}

describe('CharacterSessionController', () => {
  beforeEach(() => {
    useCharacterStore.getState().resetCharacterState();
  });

  it('tracks avatar payload hash and skips duplicate syncs for the same payload', () => {
    const payload = {
      items: [createItem(1), createItem(2)],
      hairColor: '#112233',
    };

    expect(characterSessionController.shouldSyncAvatarPayload(payload)).toBe(true);

    characterSessionController.markAvatarApplied(payload);

    expect(characterSessionController.shouldSyncAvatarPayload(payload)).toBe(false);
  });

  it('requires a rendered default outfit after session reset even when there are no items', () => {
    const outfit = { items: [] };
    expect(characterSessionController.shouldSyncAvatarPayload(outfit)).toBe(true);
    characterSessionController.markAvatarApplied(outfit);
    expect(characterSessionController.shouldSyncAvatarPayload(outfit)).toBe(false);
    characterSessionController.invalidateAvatarPayloadApplication();
    expect(characterSessionController.shouldSyncAvatarPayload(outfit)).toBe(true);
  });

  it('invalidates applied avatar hash when a reattach ready event is received', () => {
    const payload = {
      items: [createItem(9)],
      hairColor: '#abcdef',
    };

    characterSessionController.markAvatarApplied(payload);
    expect(characterSessionController.shouldSyncAvatarPayload(payload)).toBe(false);

    characterSessionController.handleCharacterReadyEvent({
      ready: true,
      type: 'reattach',
      message: 'Character reattached successfully',
    });

    expect(useCharacterStore.getState().sessionStatus).toBe('attached_visible');
    expect(characterSessionController.shouldSyncAvatarPayload(payload)).toBe(true);
  });

  it('bumps reattach token and moves to reattaching when app returns active with an active viewport', () => {
    useCharacterStore.getState().setActiveViewport({
      owner: 'running',
      frame: { x: 0, y: 0, width: 100, height: 200 },
      borderRadius: 0,
    });

    characterSessionController.updateViewport(useCharacterStore.getState().activeViewport);

    const previousToken = useCharacterStore.getState().reattachToken;

    characterSessionController.handleAppStateChange(
      'background' as AppStateStatus,
      'active' as AppStateStatus,
    );

    expect(useCharacterStore.getState().reattachToken).toBe(previousToken + 1);
    expect(useCharacterStore.getState().sessionStatus).toBe('reattaching');
    expect(useCharacterStore.getState().debugCounters.reattachRequestCount).toBe(1);
  });

  it('moves to ready_hidden when viewport is cleared after being visible', () => {
    useCharacterStore.getState().setActiveViewport({
      owner: 'avatar',
      frame: { x: 10, y: 20, width: 120, height: 120 },
      borderRadius: 16,
    });
    characterSessionController.updateViewport(useCharacterStore.getState().activeViewport);

    useCharacterStore.getState().clearActiveViewport('avatar');
    characterSessionController.updateViewport(useCharacterStore.getState().activeViewport);

    expect(useCharacterStore.getState().sessionStatus).toBe('ready_hidden');
  });
});
