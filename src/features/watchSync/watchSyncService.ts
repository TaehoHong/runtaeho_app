import { pointService } from '~/features/point/api/pointApi';
import { isAxiosError } from 'axios';
import { NativeModules } from 'react-native';
import {
  getSessionSnapshot,
  isSessionCurrent,
  useAuthStore,
} from '~/features/auth/stores/authStore';
import { offlineStorageService } from '~/features/running/services/OfflineStorageService';
import { filterWatchRoute } from '~/features/running/services/gps/GpsFilter';
import { getRunningRejectionCode } from '~/features/running/services/runningRejection';
import { apiClient } from '~/services/api/client';
import { queryClient, queryKeys } from '~/services/queryClient';
import { refreshRunProgress } from '~/services/runProgressQueries';
import type {
  CompletedRunningRequest,
  WatchSyncNativeBridge,
  WatchSyncAttempt,
  WatchSyncOutcome,
} from './types';
import { watchRecordIdentity, watchRejectionStorage } from './watchRejectionStorage';

export const watchSyncBridge = NativeModules.RNWatchSyncBridge as WatchSyncNativeBridge | undefined;

type CompletionListener = (record: CompletedRunningRequest, serverId?: number) => void;
const completions = new Set<CompletionListener>();
export function onWatchCompletion(listener: CompletionListener) {
  completions.add(listener);
  return () => completions.delete(listener);
}

function notifyCompletion(record: CompletedRunningRequest, serverId?: number) {
  for (const listener of completions) {
    try {
      listener(record, serverId);
    } catch {
      // A display failure must never prevent delivery or invalidate an ACK.
      console.warn('[WatchSync] Could not update the live result');
    }
  }
}

const MAX_WATCH_ROUTE_POINTS = 100_000;

function prepareWatchCompletion(record: CompletedRunningRequest): CompletedRunningRequest {
  const { gpsPoints, items } = record;
  if (!Array.isArray(gpsPoints) || !gpsPoints.length || gpsPoints.length > MAX_WATCH_ROUTE_POINTS)
    return record;

  // Keep malformed samples for server rejection, including fixes in gaps between watch intervals.
  let index = 0;
  let interval = items?.[index] ?? record;
  for (const point of gpsPoints) {
    if (!Number.isFinite(point?.speed) || point.speed < 0 || !Number.isFinite(point.altitude))
      return record;
    while (items && index + 1 < items.length && point.timestampMs >= interval.endTimestamp * 1000) {
      index++;
      interval = items[index] ?? record;
    }
    if (
      point.timestampMs < interval.startTimestamp * 1000 ||
      point.timestampMs >= (interval.endTimestamp + 1) * 1000
    )
      return record;
  }
  return { ...record, gpsPoints: filterWatchRoute(gpsPoints) };
}

// The native inbox is the durable queue. Reuse the phone replay lock so foreground,
// reconnect, and background attempts cannot race each other.
export const syncWatchRecords = async (
  attempt: WatchSyncAttempt = {},
): Promise<WatchSyncOutcome> => {
  if (
    !watchSyncBridge ||
    !useAuthStore.getState().isLoggedIn ||
    useAuthStore.getState().tokensRevoked
  )
    return 'blocked-auth';
  if (!useAuthStore.getState().accessToken) return 'retry';
  const snapshot = getSessionSnapshot();
  if (snapshot.userId === null) return 'blocked-auth';
  const active = async () => {
    const nativeActive = (await attempt.isActive?.()) ?? true;
    return nativeActive && !attempt.signal?.aborted && isSessionCurrent(snapshot);
  };
  let acknowledged = false;
  try {
    return await offlineStorageService.serializeReplay(async (): Promise<WatchSyncOutcome> => {
      if (!(await active())) return 'blocked-auth';
      const records = await watchSyncBridge.getPendingRecords();
      if (!(await active())) return 'blocked-auth';
      const rejected = await watchRejectionStorage.readPending(records, snapshot, attempt);
      let retryNeeded = false;
      for (const pending of records) {
        if (!(await active())) return 'blocked-auth';
        if (pending.ownerUserId !== snapshot.userId) continue;
        const record = prepareWatchCompletion(pending);
        notifyCompletion(record);
        if (rejected.has(watchRecordIdentity(record))) continue;
        try {
          const { data } = await apiClient.post<{
            sessionId: string;
            runningRecordId: number;
            status: string;
          }>('/running/completed-records', record, {
            sessionSnapshot: snapshot,
            ...(attempt.signal ? { signal: attempt.signal } : {}),
          });
          if (!(await active())) return 'blocked-auth';
          if (
            data.sessionId !== record.sessionId ||
            !Number.isSafeInteger(data.runningRecordId) ||
            data.runningRecordId <= 0 ||
            (data.status !== 'CREATED' && data.status !== 'DUPLICATE')
          )
            throw new Error('Invalid watch completion response');
          await watchSyncBridge.acknowledgeRecord(
            record.sessionId,
            record.source,
            String(record.ownerUserId),
            String(data.runningRecordId),
          );
          acknowledged = true;
          if (!(await active())) return 'blocked-auth';
          notifyCompletion(record, data.runningRecordId);
          for (const queryKey of [
            queryKeys.running.all,
            queryKeys.statistics.all,
            ['runningRecords'],
            queryKeys.league.current,
            queryKeys.point.all,
            queryKeys.user.all,
          ]) {
            if (!(await active())) return 'blocked-auth';
            await queryClient.invalidateQueries({ queryKey });
          }
        } catch (error) {
          if (!(await active())) return 'blocked-auth';
          const rejectionCode = getRunningRejectionCode(error);
          if (rejectionCode === 'RUNNING_FUTURE_END_TIME') {
            retryNeeded = true;
            continue;
          }
          if (rejectionCode) {
            await watchRejectionStorage.add(record, rejectionCode, snapshot, attempt);
            rejected.add(watchRecordIdentity(record));
            console.warn('[WatchSync] Invalid record retained without automatic retry', {
              code: rejectionCode,
            });
            continue;
          }
          if (isAxiosError(error) && error.response?.status === 400) {
            console.warn('[WatchSync] Invalid record retained for review');
            continue;
          }
          if (
            isAxiosError(error) &&
            error.response?.status !== undefined &&
            error.response.status >= 400 &&
            error.response.status < 500 &&
            ![408, 429].includes(error.response.status)
          )
            return 'blocked-auth';
          throw error;
        }
      }
      return retryNeeded ? 'retry' : 'success';
    });
  } finally {
    if (acknowledged && (await active())) {
      void refreshRunProgress(queryClient, snapshot);
      // An accepted upload stays acknowledged even if its balance read fails.
      await pointService.refreshUserPoint(snapshot).catch(() => {
        console.warn('[WatchSync] Point balance refresh failed');
      });
    }
  }
};
