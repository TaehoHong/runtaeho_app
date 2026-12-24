import { queryOptions, useQuery, type QueryClient } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router/react-navigation';
import { useMemo } from 'react';
import {
  isSessionCurrent,
  useAuthStore,
  type SessionSnapshot,
} from '~/features/auth/stores/authStore';
import { pointService } from '~/features/point/api/pointApi';
import { queryKeys } from '~/services/queryClient';
import { achievementKey, refreshAfterWrite } from '~/services/runProgressQueries';
import { useUserStore } from '~/stores/user/userStore';
import { achievementApi } from '../api/achievementApi';
import type { AchievementCheck, MyAchievements } from '../models/Achievement';
import { cabinetNotice, prepareNotices } from '../services/achievementNotices';

export function useAchievementSession(): SessionSnapshot {
  const generation = useAuthStore((state) => state.sessionGeneration);
  const userId = useUserStore((state) => state.currentUser?.id ?? null);
  return useMemo(() => ({ generation, userId }), [generation, userId]);
}

function mineOptions(session: SessionSnapshot) {
  return queryOptions({
    queryKey: achievementKey(session, 'mine'),
    queryFn: ({ signal }) => achievementApi.mine(session, signal),
    staleTime: 0,
  });
}

function titleOptions(session: SessionSnapshot) {
  return queryOptions({
    queryKey: achievementKey(session, 'titles'),
    queryFn: ({ signal }) => achievementApi.titles(session, signal),
    staleTime: 0,
  });
}

export function useMyAchievements(session: SessionSnapshot) {
  const isFocused = useIsFocused();
  return useQuery({ ...mineOptions(session), enabled: isFocused && session.userId !== null });
}

export function useMyTitles(session: SessionSnapshot) {
  const isFocused = useIsFocused();
  return useQuery({ ...titleOptions(session), enabled: isFocused && session.userId !== null });
}

/** Grants whatever the runner has earned and brings the balance and medals up to date. */
export async function checkAchievements(
  client: QueryClient,
  session: SessionSnapshot,
  recoverNotices = false,
): Promise<AchievementCheck> {
  const readTitles = () => client.fetchQuery(titleOptions(session));
  // Local notice history must never block a grant or a balance refresh.
  await prepareNotices(
    session,
    () => client.ensureQueryData(mineOptions(session)),
    readTitles,
  ).catch(() => console.warn('[Achievements] Notice history unavailable'));
  const revision = pointService.captureUserPointRevision();
  const result = await achievementApi.check(session);
  if (!isSessionCurrent(session)) return result;
  void pointService
    .reconcileCompletedPoint(result.totalPoint, revision, session)
    .catch(() => console.warn('[Achievements] Point balance refresh failed'));
  void refreshAfterWrite(client, session, queryKeys.point.all);
  void refreshAfterWrite(client, session, achievementKey(session, 'titles'));
  const mineKey = achievementKey(session, 'mine');
  const refreshed = refreshAfterWrite(client, session, mineKey);
  if (!recoverNotices) return result;
  await refreshed;
  const mine = client.getQueryData<MyAchievements>(mineKey);
  if (!mine || !isSessionCurrent(session)) return result;
  return cabinetNotice(session, result, mine, readTitles).catch(() => {
    console.warn('[Achievements] Previous notices deferred');
    return result;
  });
}

/** A shoe edit can lower progress without granting a medal. Never retry the PATCH on check failure. */
export async function checkAfterShoeSave(
  client: QueryClient,
  session: SessionSnapshot,
): Promise<void> {
  if (!isSessionCurrent(session)) return;
  try {
    await checkAchievements(client, session);
  } catch {
    if (!isSessionCurrent(session)) return;
    console.warn('[Achievements] Shoe saved, check deferred');
    void refreshAfterWrite(client, session, achievementKey(session, 'mine'));
  }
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
