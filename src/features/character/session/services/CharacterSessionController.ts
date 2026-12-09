import type { AppStateStatus } from 'react-native';
import type { Item } from '~/features/avatar';
import {
  useCharacterStore,
  type CharacterReadyEvent,
  type CharacterSessionStatus,
  type CharacterViewport,
} from '~/stores/character/characterStore';

type AvatarPayload = { items: Item[]; hairColor?: string } | null;

class CharacterSessionController {
  private static instance: CharacterSessionController;

  static getInstance(): CharacterSessionController {
    if (!CharacterSessionController.instance) {
      CharacterSessionController.instance = new CharacterSessionController();
    }

    return CharacterSessionController.instance;
  }

  computeAvatarPayloadHash(payload: AvatarPayload): string | null {
    if (!payload) {
      return null;
    }

    const itemIds = payload.items.map((item) => item.id).sort((left, right) => left - right);

    return JSON.stringify({
      itemIds,
      hairColor: payload.hairColor ?? '',
    });
  }

  updateViewport(activeViewport: CharacterViewport | null): void {
    const store = useCharacterStore.getState();
    const currentStatus = store.sessionStatus;

    if (activeViewport) {
      store.setSessionStatus(
        'attached_visible',
        `viewport:${activeViewport.owner}`,
        activeViewport.owner,
      );
      return;
    }

    if (
      currentStatus === 'cold' ||
      currentStatus === 'booting' ||
      currentStatus === 'backgrounded'
    ) {
      return;
    }

    store.setSessionStatus('ready_hidden', 'viewport:cleared', null);
  }

  markBooting(reason: string): void {
    useCharacterStore.getState().setSessionStatus('booting', reason);
  }

  markMessageChannelReady(reason: string): void {
    const store = useCharacterStore.getState();
    const owner = store.activeViewport?.owner ?? null;
    const nextStatus: CharacterSessionStatus = owner ? 'attached_visible' : 'ready_hidden';
    store.setSessionStatus(nextStatus, reason, owner);
  }

  markMessageChannelLost(reason: string): void {
    const store = useCharacterStore.getState();
    store.invalidateAvatarPayloadApplication();
    store.setSessionStatus('recovering', reason, store.activeViewport?.owner ?? null);
  }

  handleAppStateChange(previousState: AppStateStatus, nextState: AppStateStatus): void {
    const store = useCharacterStore.getState();
    const hasViewport = !!store.activeViewport;

    if (previousState === nextState) {
      return;
    }

    if (nextState === 'background' || nextState === 'inactive') {
      store.setSessionStatus(
        'backgrounded',
        `appstate:${nextState}`,
        store.activeViewport?.owner ?? null,
      );
      return;
    }

    if (nextState === 'active' && previousState !== 'active') {
      if (hasViewport) {
        store.bumpReattachToken();
        store.bumpDebugCounter('reattachRequestCount');
        store.setSessionStatus(
          'reattaching',
          'appstate:active',
          store.activeViewport?.owner ?? null,
        );
        return;
      }

      if (store.sessionStatus === 'backgrounded') {
        store.setSessionStatus('ready_hidden', 'appstate:active_without_viewport', null);
      }
    }
  }

  handleCharacterReadyEvent(event: CharacterReadyEvent): void {
    const store = useCharacterStore.getState();
    store.publishCharacterReadyEvent(event);
    store.bumpDebugCounter('readyEventCount');

    if (event.ready === false) {
      store.setSessionStatus(
        'recovering',
        'character_ready:false',
        store.activeViewport?.owner ?? null,
      );
      return;
    }

    if (event.type === 'reattach') {
      store.bumpDebugCounter('attachCount');
      store.invalidateAvatarPayloadApplication();
      store.setSessionStatus(
        'attached_visible',
        'character_ready:reattach',
        store.activeViewport?.owner ?? null,
      );
      return;
    }

    if (store.activeViewport) {
      store.bumpDebugCounter('attachCount');
      store.setSessionStatus('attached_visible', 'character_ready', store.activeViewport.owner);
      return;
    }

    store.setSessionStatus('ready_hidden', 'character_ready:hidden', null);
  }

  handleCharacterError(message?: string): void {
    const store = useCharacterStore.getState();
    store.setSessionStatus(
      'recovering',
      `character_error:${message ?? 'unknown'}`,
      store.activeViewport?.owner ?? null,
    );
  }

  setCurrentAvatarPayload(payload: AvatarPayload): string | null {
    const hash = this.computeAvatarPayloadHash(payload);
    useCharacterStore.getState().setCurrentAvatarPayloadHash(hash);
    return hash;
  }

  shouldSyncAvatarPayload(payload: AvatarPayload): boolean {
    const hash = this.setCurrentAvatarPayload(payload);
    return hash !== useCharacterStore.getState().lastAppliedAvatarHash;
  }

  markAvatarApplied(payload: AvatarPayload): string | null {
    const hash = this.computeAvatarPayloadHash(payload);
    useCharacterStore.getState().markAvatarPayloadApplied(hash);
    return hash;
  }

  invalidateAvatarPayloadApplication(): void {
    useCharacterStore.getState().invalidateAvatarPayloadApplication();
  }

  recordHardReset(reason: string): void {
    const store = useCharacterStore.getState();
    store.bumpDebugCounter('hardResetCount');
    store.invalidateAvatarPayloadApplication();
    store.setSessionStatus('recovering', reason, store.activeViewport?.owner ?? null);
  }
}

export const characterSessionController = CharacterSessionController.getInstance();
