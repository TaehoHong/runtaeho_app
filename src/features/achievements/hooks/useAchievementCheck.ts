import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { isSessionCurrent, type SessionSnapshot } from '~/features/auth/stores/authStore';
import type { AchievementCheck } from '../models/Achievement';
import { checkAchievements } from '../queries/achievementQueries';

/** Checks once per mount and returns only a result that has something new to show. */
export function useAchievementCheck(
  session: SessionSnapshot,
  source: 'cabinet' | 'run',
  isEnabled = true,
) {
  const client = useQueryClient();
  const [notice, setNotice] = useState<{
    session: SessionSnapshot;
    result: AchievementCheck;
  } | null>(null);
  useEffect(() => {
    if (!isEnabled || session.userId === null) return;
    let isActive = true;
    void checkAchievements(client, session, source === 'cabinet')
      .then((check) => {
        if (isActive && isSessionCurrent(session) && check.achievements.length > 0) {
          setNotice({ session, result: check });
        }
      })
      .catch(() => {
        // The next cabinet visit compares granted stages with displayed notices.
        console.warn('[Achievements] Check unavailable');
      });
    return () => {
      isActive = false;
    };
  }, [client, isEnabled, session, source]);
  return isEnabled && notice?.session === session ? notice.result : null;
}
