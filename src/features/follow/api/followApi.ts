import type { AxiosRequestConfig, AxiosResponse } from 'axios';
import { isSessionCurrent, type SessionSnapshot } from '~/features/auth/stores/authStore';
import { apiClient } from '~/services/api/client';
import { SessionSupersededError } from '~/utils/storage/errors';
import type {
  FollowList,
  FollowProfile,
  FriendRankingResponse,
  RunnerLookup,
  RunnerSummary,
} from '../models/Follow';

const FRIENDS = '/friends';

async function request<T>(
  sessionSnapshot: SessionSnapshot,
  send: (config: AxiosRequestConfig) => Promise<AxiosResponse<T>>,
  signal?: AbortSignal,
): Promise<T> {
  if (sessionSnapshot.userId === null || !isSessionCurrent(sessionSnapshot)) {
    throw new SessionSupersededError();
  }
  const { data } = await send(signal ? { sessionSnapshot, signal } : { sessionSnapshot });
  if (!isSessionCurrent(sessionSnapshot)) throw new SessionSupersededError();
  return data;
}

export const followApi = {
  me: (session: SessionSnapshot, signal: AbortSignal) =>
    request(session, (config) => apiClient.get<FollowProfile>(`${FRIENDS}/me`, config), signal),
  list: (session: SessionSnapshot, list: FollowList, signal: AbortSignal) =>
    request(
      session,
      (config) => apiClient.get<RunnerSummary[]>(`${FRIENDS}/${list}`, config),
      signal,
    ),
  ranking: (session: SessionSnapshot, signal: AbortSignal) =>
    request(
      session,
      (config) => apiClient.get<FriendRankingResponse>(`${FRIENDS}/ranking`, config),
      signal,
    ),
  lookup: (session: SessionSnapshot, code: string, signal: AbortSignal) =>
    request(
      session,
      (config) => apiClient.post<RunnerLookup>(`${FRIENDS}/lookup`, { code }, config),
      signal,
    ),
  follow: async (session: SessionSnapshot, code: string) => {
    await request(session, (config) => apiClient.put(`${FRIENDS}/following`, { code }, config));
  },
  acceptInvitation: async (session: SessionSnapshot, code: string) => {
    await request(session, (config) =>
      apiClient.post(`${FRIENDS}/invitations/accept`, { code }, config),
    );
  },
  unfollow: async (session: SessionSnapshot, targetId: number) => {
    await request(session, (config) =>
      apiClient.delete(`${FRIENDS}/following/${targetId}`, config),
    );
  },
  setSharing: async (session: SessionSnapshot, sharing: boolean) => {
    await request(session, (config) => apiClient.put(`${FRIENDS}/sharing`, { sharing }, config));
  },
};
