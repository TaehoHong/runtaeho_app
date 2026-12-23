import { isSessionCurrent, type SessionSnapshot } from '~/features/auth/stores/authStore';
import { apiClient } from '~/services/api/client';
import { SessionSupersededError } from '~/utils/storage/errors';
import type { AchievementCheck, MyAchievements, RunnerTitle } from '../models/Achievement';

async function request<T>(
  session: SessionSnapshot,
  send: (config: { sessionSnapshot: SessionSnapshot }) => Promise<{ data: T }>,
): Promise<T> {
  if (session.userId === null || !isSessionCurrent(session)) throw new SessionSupersededError();
  const { data } = await send({ sessionSnapshot: session });
  if (!isSessionCurrent(session)) throw new SessionSupersededError();
  return data;
}

export const achievementApi = {
  mine: (session: SessionSnapshot, signal: AbortSignal) =>
    request(session, (config) =>
      apiClient.get<MyAchievements>('/achievements/me', { ...config, signal }),
    ),
  check: (session: SessionSnapshot) =>
    request(session, (config) =>
      apiClient.post<AchievementCheck>('/achievements/check', undefined, config),
    ),
  titles: (session: SessionSnapshot, signal: AbortSignal) =>
    request(session, (config) => apiClient.get<RunnerTitle[]>('/titles/me', { ...config, signal })),
  setMainTitle: (session: SessionSnapshot, titleId: number | null) =>
    request(session, (config) => apiClient.put<RunnerTitle[]>('/titles/main', { titleId }, config)),
};
