import { useEffect } from 'react';
import { AppState, NativeEventEmitter } from 'react-native';
import {
  useAuthStore,
  getSessionSnapshot,
  isSessionCurrent,
} from '~/features/auth/stores/authStore';
import { useUserStore } from '~/stores/user/userStore';
import { renderWatchAvatarSheet } from '../character/skia/avatarImages';
import { watchSyncBridge } from './watchSyncService';
import { runWatchSyncTask } from './background';

export const useWatchSync = (authReady: boolean) => {
  const loggedIn = useAuthStore((state) => state.isLoggedIn);
  const userId = useUserStore((state) => state.currentUser?.id);
  const equippedItems = useUserStore((state) => state.equippedItems);
  const hairColor = useUserStore((state) => state.hairColor);
  const generation = useAuthStore((state) => state.sessionGeneration);

  useEffect(() => {
    const bridge = watchSyncBridge;
    if (!bridge || !authReady) return;
    const session = getSessionSnapshot();
    const owner = loggedIn && userId ? String(userId) : null;
    let cancelled = false;
    let sending = false;
    let delivered = false;
    let pendingSheet: string | undefined;
    const current = () => !cancelled && isSessionCurrent(session);
    const publish = async () => {
      if (sending || delivered || !current()) return;
      sending = true;
      try {
        await bridge.setOwnerUserId(owner);
        if (owner && bridge.setAvatarSheet && current()) {
          // A disconnected watch can retry the same bytes without rendering 36 frames again.
          pendingSheet ??= await renderWatchAvatarSheet(
            Object.values(equippedItems).filter(Boolean),
            hairColor,
          );
          if (!current()) return;
          await bridge.setAvatarSheet(owner, pendingSheet);
          pendingSheet = undefined;
        }
        delivered = true;
      } catch {
        if (current()) console.warn('[WatchSync] Watch profile sync deferred until foreground');
      } finally {
        sending = false;
      }
    };
    void publish();
    const foreground = AppState.addEventListener('change', (state) => {
      if (state === 'active') void publish();
    });
    return () => {
      cancelled = true;
      foreground.remove();
    };
  }, [authReady, loggedIn, userId, generation, equippedItems, hairColor]);

  useEffect(() => {
    if (!watchSyncBridge || !authReady) return;
    const reportDeferred = () => console.warn('[WatchSync] Upload deferred; native inbox retained');
    const retry = () => {
      void runWatchSyncTask()
        .then((outcome) => {
          if (outcome === 'retry') reportDeferred();
        })
        .catch(reportDeferred);
    };
    retry();
    const emitter = new NativeEventEmitter(watchSyncBridge);
    const incoming = emitter.addListener('watchSyncPendingRecords', retry);
    const foreground = AppState.addEventListener('change', (state) => {
      if (state === 'active') retry();
    });
    const timer = setInterval(retry, 60_000);
    return () => {
      incoming.remove();
      foreground.remove();
      clearInterval(timer);
    };
  }, [authReady, loggedIn, userId]);
};
