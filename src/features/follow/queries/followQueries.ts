import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router/react-navigation';
import { useEffect, useMemo } from 'react';
import { AppState } from 'react-native';
import {
  isSessionCurrent,
  useAuthStore,
  type SessionSnapshot,
} from '~/features/auth/stores/authStore';
import { useUserStore } from '~/stores/user/userStore';
import { followApi } from '../api/followApi';
import type { FollowList, FollowProfile, RunnerSummary } from '../models/Follow';

export function useFollowSession() {
  const generation = useAuthStore((state) => state.sessionGeneration);
  const userId = useUserStore((state) => state.currentUser?.id ?? null);
  return useMemo(() => ({ generation, userId }), [generation, userId]);
}

type FollowQueryKind = 'me' | 'ranking' | FollowList;

const followKey = (session: SessionSnapshot, kind: FollowQueryKind) =>
  ['friends', session.userId, session.generation, kind] as const;

function useFollowQuery<T>(
  session: SessionSnapshot,
  kind: FollowQueryKind,
  read: (signal: AbortSignal) => Promise<T>,
) {
  const focused = useIsFocused();
  const enabled = focused && session.userId !== null;
  const query = useQuery({
    queryKey: followKey(session, kind),
    queryFn: ({ signal }) => read(signal),
    enabled,
    staleTime: 0,
    ...(kind === 'ranking' && { gcTime: 0 }),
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

export function useFollowProfile(session: SessionSnapshot) {
  return useFollowQuery(session, 'me', async (signal) => {
    const requestedAt = Date.now();
    const profile = await followApi.me(session, signal);
    return { ...profile, requestedAt };
  });
}

export function useFriends(session: SessionSnapshot, tab: FollowList) {
  const client = useQueryClient();
  const profile = useFollowProfile(session);
  const list = useFollowQuery(session, tab, (signal) => followApi.list(session, tab, signal));

  function count(direction: FollowList, total?: number) {
    if (direction === tab) return list.data?.length ?? total;
    // A late profile response must not replace a list loaded while it was in flight.
    const cached = client.getQueryState<RunnerSummary[]>(followKey(session, direction));
    if (cached?.status === 'success' && cached.dataUpdatedAt >= (profile.data?.requestedAt ?? 0)) {
      return cached.data?.length;
    }
    return total;
  }

  return {
    profile,
    list,
    followingCount: count('following', profile.data?.followingCount),
    followerCount: count('followers', profile.data?.followerCount),
  };
}

export function useFriendRanking(session: SessionSnapshot) {
  return useFollowQuery(session, 'ranking', (signal) => followApi.ranking(session, signal));
}

export async function saveDistanceSharing(
  client: QueryClient,
  session: SessionSnapshot,
  sharing: boolean,
): Promise<boolean | undefined> {
  const queryKey = followKey(session, 'me');
  try {
    await followApi.setSharing(session, sharing);
  } catch {
    if (!isSessionCurrent(session)) return;
    // The server may have committed before the response was lost. Discard the old value first.
    await client.resetQueries({ queryKey, exact: true });
    return client.getQueryData<FollowProfile>(queryKey)?.sharing;
  }
  await client.cancelQueries({ queryKey });
  if (!isSessionCurrent(session)) return;
  client.setQueryData<FollowProfile>(queryKey, (value) => value && { ...value, sharing });
  return sharing;
}

/** 초대를 수락하면 팔로잉과 팔로워가 함께 바뀐다. */
export async function invalidateFriends(client: QueryClient, session: SessionSnapshot) {
  const queryKey = ['friends', session.userId, session.generation];
  // An in-flight first read may have captured the old relationships before the write.
  await client.cancelQueries({ queryKey });
  if (isSessionCurrent(session)) void client.invalidateQueries({ queryKey });
}

export async function invalidateFollowing(
  client: QueryClient,
  session: SessionSnapshot,
  removedId?: number,
) {
  const me = followKey(session, 'me');
  const following = followKey(session, 'following');
  const keys = [me, following, followKey(session, 'ranking')];
  // An in-flight first read may have captured the old relationship before the write.
  await Promise.all(keys.map((queryKey) => client.cancelQueries({ queryKey })));
  if (!isSessionCurrent(session)) return;
  if (removedId !== undefined) {
    const rows = client.setQueryData<RunnerSummary[]>(following, (list) =>
      list?.filter((runner) => runner.id !== removedId),
    );
    if (rows) {
      client.setQueryData<FollowProfile>(
        me,
        (data) => data && { ...data, followingCount: rows.length },
      );
    }
  }
  for (const queryKey of keys) void client.invalidateQueries({ queryKey });
}
