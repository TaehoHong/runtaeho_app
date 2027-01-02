import AsyncStorage from '@react-native-async-storage/async-storage';
import type { QueryClient } from '@tanstack/react-query';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import {
  removeWithdrawnUserRuns,
  RUNNING_QUEUE_KEYS,
} from '~/features/running/services/runningQueueStorage';
import { useAppStore } from '~/stores/app/appStore';
import { useAuthStore } from '~/features/auth/stores/authStore';
import {
  ACTIVITY_LOG_QUEUE_KEYS,
  queueLogoutActivityLog,
  removeWithdrawnUserActivityLogQueue,
} from '~/features/auth/services/activityLog';
import { useUserStore } from '~/stores/user/userStore';
import { characterService } from '~/features/character/session/services/CharacterService';
import { useCharacterStore } from '~/stores/character/characterStore';
import { useTermsStore } from '~/features/terms/stores/termsStore';
import { useLeagueCheckStore } from '~/stores/league/leagueCheckStore';
import { clearUserContext } from '~/config/sentry';
import { tokenStorage } from '~/utils/storage';
import { detachPushRegistration } from '~/features/notifications/services/pushRegistration';
import {
  isWatchPhoneGpsPage,
  purgeWatchPhoneGps,
  stopActiveWatchPhoneGps,
} from '~/features/watchSync/watchPhoneGps';
import { removePhoneFinishes } from '~/features/watchSync/watchPhoneFinish';

const healthProgressKey = /^@healthSync(?:Cursor|Deferred):v1:(?:android|ios):(\d+)$/;

/** A late DELETE can complete after logout or a new login. Never reset that newer session. */
export async function removeWithdrawnUserData(userId: number): Promise<void> {
  await purgeWatchPhoneGps(userId);
  removePhoneFinishes(userId);
  const keys = await AsyncStorage.getAllKeys();
  const healthKeys = keys.filter((key) => healthProgressKey.exec(key)?.[1] === String(userId));
  if (healthKeys.length) await AsyncStorage.multiRemove(healthKeys);
  await removeWithdrawnUserRuns(userId);
  await removeWithdrawnUserActivityLogQueue(userId);
}

let logoutBarrier: Promise<void> | null = null;
let cleanupFailed = false;
type ResetReason = 'manual' | 'auth-expired' | { withdrawnUserId: number };
let cleanupReason: ResetReason = 'auth-expired';
let retryCleanup: (() => Promise<void>) | null = null;

/** Login must not race old Google sign-out or storage cleanup. */
export const waitForLogout = async (): Promise<void> => {
  if (cleanupFailed && retryCleanup) await retryCleanup();
  else if (logoutBarrier) await logoutBarrier;
};

export const resetAllAppData = (
  queryClient: QueryClient,
  reason: ResetReason = 'manual',
): Promise<void> => {
  if (logoutBarrier && !cleanupFailed) {
    if (reason !== 'auth-expired' && typeof cleanupReason === 'string') cleanupReason = reason;
    return logoutBarrier;
  }
  cleanupFailed = false;
  cleanupReason = reason;
  retryCleanup = () => resetAllAppData(queryClient, cleanupReason);
  // Revoke old asynchronous work before any external operation can yield.
  const pushCleanup = detachPushRegistration();
  const auditCleanup = reason === 'manual' ? queueLogoutActivityLog() : Promise.resolve();
  useAuthStore.getState().logout();
  queryClient.clear();
  useAppStore.getState().resetAppState();
  useUserStore.getState().logout();
  useCharacterStore.getState().resetCharacterState();
  characterService.resetSession();
  useTermsStore.getState().reset();
  useLeagueCheckStore.getState().reset();
  clearUserContext();
  const tokenCleanup = tokenStorage.clearTokens();
  const operation = (async () => {
    const results = await Promise.allSettled([
      pushCleanup,
      auditCleanup,
      tokenCleanup,
      (async () => {
        try {
          await GoogleSignin.signOut();
        } catch {
          console.warn('[AppReset] Google sign-out failed');
        }
        await stopActiveWatchPhoneGps();
        if (cleanupReason === 'auth-expired') {
          await AsyncStorage.multiRemove(['auth-storage', 'user-storage', 'backgroundEnterTime']);
        }
        // 만료 처리 중 수동 로그아웃이 합류할 수 있으므로 await 이후에도 확인한다.
        if (cleanupReason !== 'auth-expired') {
          const keys = await AsyncStorage.getAllKeys();
          const disposable = keys.filter(
            (key) =>
              !RUNNING_QUEUE_KEYS.includes(key) &&
              !ACTIVITY_LOG_QUEUE_KEYS.includes(key) &&
              !isWatchPhoneGpsPage(key) &&
              !healthProgressKey.test(key),
          );
          if (disposable.length) await AsyncStorage.multiRemove(disposable);
          if (typeof cleanupReason === 'object') {
            await removeWithdrawnUserData(cleanupReason.withdrawnUserId);
          }
        }
      })(),
    ]);
    if (results.some((result) => result.status === 'rejected')) {
      throw new Error('Session cleanup failed');
    }
  })();
  // Keep a failed barrier: do not permit a new login over undeleted credentials.
  logoutBarrier = operation;
  void operation.then(
    () => {
      if (logoutBarrier === operation) logoutBarrier = null;
    },
    () => {
      cleanupFailed = true;
    },
  );
  return operation;
};
