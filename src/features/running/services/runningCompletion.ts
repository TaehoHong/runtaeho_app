import type { QueryClient, QueryKey } from '@tanstack/react-query';
import { checkAfterShoeSave } from '~/features/achievements/queries/achievementQueries';
import { isSessionCurrent, type SessionSnapshot } from '~/features/auth/stores/authStore';
import { pointService } from '~/features/point/api/pointApi';
import { queryKeys } from '~/services/queryClient';
import { refreshRunProgress } from '~/services/runProgressQueries';
import type { EndRunningRecord } from '../models/EndRunningRecord';

/** Run once per committed edit or batch, outside the upload and per-record queues. */
export function completeShoeUpdate(client: QueryClient, session: SessionSnapshot): void {
  if (!isSessionCurrent(session)) return;
  void client.invalidateQueries({ queryKey: queryKeys.running.all });
  void client.invalidateQueries({ queryKey: queryKeys.shoe.all });
  void checkAfterShoeSave(client, session);
}

/** Completion side effects must never turn a server ACK into a failed upload. */
export async function completeRunningRecord(
  record: EndRunningRecord,
  session: SessionSnapshot,
  pointRevision: number,
  queryClient: QueryClient,
  rewardChanged = record.acceptanceStatus === undefined || record.acceptanceStatus === 'ACCEPTED',
): Promise<void> {
  if (!isSessionCurrent(session)) return;
  const keys: QueryKey[] = [
    queryKeys.running.all,
    queryKeys.statistics.all,
    ['runningRecords'],
    queryKeys.league.current,
  ];
  if (rewardChanged) keys.push(queryKeys.point.all, queryKeys.user.all);
  await Promise.allSettled([
    refreshRunProgress(queryClient, session),
    ...(record.point === undefined
      ? []
      : [pointService.reconcileCompletedPoint(record.point, pointRevision, session)]),
    ...keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
  ]);
}
