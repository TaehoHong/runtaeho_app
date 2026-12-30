import { useEffect } from 'react';
import { AppState } from 'react-native';
import {
  getSessionSnapshot,
  isSessionCurrent,
  useAuthStore,
} from '~/features/auth/stores/authStore';
import { queryClient } from '~/services/queryClient';
import { useCharacterStore } from '~/stores/character/characterStore';
import { useUserStore } from '~/stores/user/userStore';
import { avatarService } from '../api/avatarApi';
import type { Avatar } from '../models/Avatar';
import { avatarQueryKeys } from '../queries/avatarQueries';
import { refreshMainAvatar } from '../services/refreshMainAvatar';
import { notifyExpiredItems } from '../utils/notifyExpiredItems';

export function useAvatarExpiry(enabled: boolean) {
  const generation = useAuthStore((state) => state.sessionGeneration);
  const avatarId = useUserStore((state) => state.avatarId);
  const editing = useCharacterStore((state) => state.activeViewport?.owner === 'avatar');

  useEffect(() => {
    // The editor resolves expiry in its own save transaction, preserving the draft.
    if (!enabled || !avatarId || editing) return;
    const session = getSessionSnapshot();
    if (session.userId == null) return;
    let disposed = false;
    let checking = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const current = () =>
      !disposed && isSessionCurrent(session) && useUserStore.getState().avatarId === avatarId;
    const matches = (avatar: Avatar) =>
      current() && avatar.id === avatarId && avatar.userId === session.userId && avatar.isMain;
    const schedule = (delay: number) => {
      // React Native timers are limited to signed 32-bit milliseconds.
      timer = setTimeout(check, Math.min(delay, 2147483647));
    };
    const check = async () => {
      if (checking || !current() || AppState.currentState !== 'active') return;
      clearTimeout(timer);
      checking = true;
      try {
        const avatar = await refreshMainAvatar(session);
        if (!current() || avatar?.nextExpiryInMs == null) return;
        if (avatar.nextExpiryInMs > 0) return schedule(avatar.nextExpiryInMs);
        if (AppState.currentState !== 'active') return;
        const saved = await avatarService.replaceExpired(avatarId, session);
        if (!matches(saved)) return;
        const equippedItems = Object.fromEntries(
          saved.items.map((item) => [item.itemType.id, item]),
        );
        useUserStore.setState({ equippedItems, hairColor: saved.hairColor });
        void queryClient.invalidateQueries({ queryKey: avatarQueryKeys.sessionItems(session) });
        void queryClient.invalidateQueries({ queryKey: avatarQueryKeys.catalogProgress(session) });
        void queryClient.invalidateQueries({ queryKey: avatarQueryKeys.mainAvatar() });
        notifyExpiredItems(saved.replacements);
        if (saved.nextExpiryInMs != null) schedule(saved.nextExpiryInMs);
      } catch {
        // Keep the last confirmed outfit when offline. Recheck on the next foreground event.
      } finally {
        checking = false;
      }
    };
    void check();
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') void check();
    });
    return () => {
      disposed = true;
      clearTimeout(timer);
      listener.remove();
    };
  }, [enabled, generation, avatarId, editing]);
}
