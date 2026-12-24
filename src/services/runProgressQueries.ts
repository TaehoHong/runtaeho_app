import type { QueryClient, QueryKey } from '@tanstack/react-query';
import { isSessionCurrent, type SessionSnapshot } from '~/features/auth/stores/authStore';

export const weeklyGoalKey = (session: SessionSnapshot) =>
  ['weeklyGoal', session.userId, session.generation] as const;

export const achievementKey = (session: SessionSnapshot, kind: 'mine' | 'titles') =>
  ['achievements', session.userId, session.generation, kind] as const;

/** Invalidation alone reuses an in-flight first read, which may predate the write. */
export async function refreshAfterWrite(
  client: QueryClient,
  session: SessionSnapshot,
  queryKey: QueryKey,
) {
  if (!isSessionCurrent(session)) return;
  await client.cancelQueries({ queryKey });
  if (isSessionCurrent(session)) await client.invalidateQueries({ queryKey });
}

export function refreshRunProgress(client: QueryClient, session: SessionSnapshot) {
  return Promise.allSettled([
    refreshAfterWrite(client, session, weeklyGoalKey(session)),
    refreshAfterWrite(client, session, achievementKey(session, 'mine')),
  ]);
}
