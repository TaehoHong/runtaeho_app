import { isSessionCurrent, type SessionSnapshot } from '~/features/auth/stores/authStore';
import { apiClient } from '~/services/api/client';
import { SessionSupersededError } from '~/utils/storage/errors';
import type { WeeklyGoal, WeeklyGoalType } from '../models/WeeklyGoal';

const WEEKLY_GOAL = '/weekly-goal';

function requireCurrent(session: SessionSnapshot) {
  if (session.userId === null || !isSessionCurrent(session)) throw new SessionSupersededError();
}

export const weeklyGoalApi = {
  async get(session: SessionSnapshot, signal: AbortSignal): Promise<WeeklyGoal> {
    requireCurrent(session);
    const { data } = await apiClient.get<WeeklyGoal>(WEEKLY_GOAL, {
      sessionSnapshot: session,
      signal,
    });
    requireCurrent(session);
    return data;
  },
  async save(
    session: SessionSnapshot,
    goalType: WeeklyGoalType,
    goalValue: number,
  ): Promise<WeeklyGoal> {
    requireCurrent(session);
    const { data } = await apiClient.put<WeeklyGoal>(
      WEEKLY_GOAL,
      { goalType, goalValue },
      { sessionSnapshot: session },
    );
    requireCurrent(session);
    return data;
  },
};
