import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type { SessionSnapshot } from '~/features/auth/stores/authStore';
import type { AchievementCheck } from '../models/Achievement';
import { checkAchievements } from '../queries/achievementQueries';

/** Checks once per mount and returns only a result that has something new to show. */
export function useAchievementCheck(session: SessionSnapshot, isEnabled = true) {
  const client = useQueryClient();
  const [result, setResult] = useState<AchievementCheck | null>(null);
  useEffect(() => {
    if (!isEnabled || session.userId === null) return;
    let isActive = true;
    void checkAchievements(client, session)
      .then((check) => {
        if (isActive && check.achievements.length > 0) setResult(check);
      })
      .catch(() => {
        // Nothing is lost: the server grants it on the next check.
        console.warn('[Achievements] Check unavailable');
      });
    return () => {
      isActive = false;
    };
  }, [client, isEnabled, session]);
  return result;
}
