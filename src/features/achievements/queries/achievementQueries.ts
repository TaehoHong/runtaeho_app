import { useQuery, type QueryClient } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router/react-navigation';
import { useMemo } from 'react';
import { useAuthStore, type SessionSnapshot } from '~/features/auth/stores/authStore';
import { pointService } from '~/features/point/api/pointApi';
import { useUserStore } from '~/stores/user/userStore';
import { achievementApi } from '../api/achievementApi';
import type { AchievementCheck } from '../models/Achievement';

const achievementKey = (session: SessionSnapshot, kind: 'mine' | 'titles') =>
  ['achievements', session.userId, session.generation, kind] as const;

export function useAchievementSession(): SessionSnapshot {
  const generation = useAuthStore((state) => state.sessionGeneration);
  const userId = useUserStore((state) => state.currentUser?.id ?? null);
  return useMemo(() => ({ generation, userId }), [generation, userId]);
}

export function useMyAchievements(session: SessionSnapshot) {
  const isFocused = useIsFocused();
  return useQuery({
    queryKey: achievementKey(session, 'mine'),
    queryFn: ({ signal }) => achievementApi.mine(session, signal),
    enabled: isFocused && session.userId !== null,
    staleTime: 0,
  });
}

export function useMyTitles(session: SessionSnapshot) {
  const isFocused = useIsFocused();
  return useQuery({
    queryKey: achievementKey(session, 'titles'),
    queryFn: ({ signal }) => achievementApi.titles(session, signal),
    enabled: isFocused && session.userId !== null,
    staleTime: 0,
  });
}

/** Grants whatever the runner has earned and brings the balance and medals up to date. */
export async function checkAchievements(
  client: QueryClient,
  session: SessionSnapshot,
): Promise<AchievementCheck> {
  const revision = pointService.captureUserPointRevision();
  const result = await achievementApi.check(session);
  if (result.achievements.length === 0) return result;
  void pointService
    .reconcileCompletedPoint(result.totalPoint, revision, session)
    .catch(() => console.warn('[Achievements] Point balance refresh failed'));
  for (const kind of ['mine', 'titles'] as const) {
    void client.invalidateQueries({ queryKey: achievementKey(session, kind) });
  }
  return result;
}

export async function saveMainTitle(
  client: QueryClient,
  session: SessionSnapshot,
  titleId: number | null,
) {
  const queryKey = achievementKey(session, 'titles');
  const titles = await achievementApi.setMainTitle(session, titleId);
  await client.cancelQueries({ queryKey });
  client.setQueryData(queryKey, titles);
}
