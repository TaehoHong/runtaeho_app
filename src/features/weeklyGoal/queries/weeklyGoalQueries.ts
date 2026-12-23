import { useQuery, type QueryClient } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router/react-navigation';
import { useEffect, useMemo } from 'react';
import { AppState } from 'react-native';
import { useAuthStore, type SessionSnapshot } from '~/features/auth/stores/authStore';
import { useUserStore } from '~/stores/user/userStore';
import { weeklyGoalApi } from '../api/weeklyGoalApi';
import type { WeeklyGoalType } from '../models/WeeklyGoal';

const weeklyGoalKey = (session: SessionSnapshot) =>
  ['weeklyGoal', session.userId, session.generation] as const;

export function useWeeklyGoalSession(): SessionSnapshot {
  const generation = useAuthStore((state) => state.sessionGeneration);
  const userId = useUserStore((state) => state.currentUser?.id ?? null);
  return useMemo(() => ({ generation, userId }), [generation, userId]);
}

export function useWeeklyGoal(session: SessionSnapshot) {
  const isFocused = useIsFocused();
  const enabled = isFocused && session.userId !== null;
  const query = useQuery({
    queryKey: weeklyGoalKey(session),
    queryFn: ({ signal }) => weeklyGoalApi.get(session, signal),
    enabled,
    staleTime: 0,
  });
  const { refetch } = query;
  useEffect(() => {
    if (!enabled) return;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refetch({ cancelRefetch: false });
    });
    return () => subscription.remove();
  }, [enabled, refetch]);
  return query;
}

export async function saveWeeklyGoal(
  client: QueryClient,
  session: SessionSnapshot,
  goalType: WeeklyGoalType,
  goalValue: number,
) {
  const queryKey = weeklyGoalKey(session);
  const saved = await weeklyGoalApi.save(session, goalType, goalValue);
  // A read that started before the save must not bring the old goal back.
  await client.cancelQueries({ queryKey });
  client.setQueryData(queryKey, saved);
}
