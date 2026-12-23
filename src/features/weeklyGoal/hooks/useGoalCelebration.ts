import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect } from 'react';
import type { SessionSnapshot } from '~/features/auth/stores/authStore';
import { MOTIONS } from '~/features/character/runtime/CharacterMotion';
import { characterService } from '~/features/character/session/services/CharacterService';

const CELEBRATED_KEY = 'weekly-goal-celebrated';
const LOOPS = 3;

/** Plays the finish motion once for the first achieved goal of each week. */
export function useGoalCelebration(
  session: SessionSnapshot,
  weekStart: string | undefined,
  isAchieved: boolean,
) {
  const { userId } = session;
  useEffect(() => {
    if (!isAchieved || !weekStart || userId === null) return;
    const mark = `${userId}:${weekStart}`;
    let isActive = true;
    let endCelebration: (() => void) | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const celebrate = async () => {
      if ((await AsyncStorage.getItem(CELEBRATED_KEY)) === mark || !isActive) return;
      endCelebration = characterService.startFinishCelebration();
      timer = setTimeout(endCelebration, LOOPS * MOTIONS.ATTACK.seconds * 1000);
      await AsyncStorage.setItem(CELEBRATED_KEY, mark);
    };
    void celebrate().catch(() => console.warn('[WeeklyGoal] Celebration state unavailable'));
    return () => {
      isActive = false;
      clearTimeout(timer);
      endCelebration?.();
    };
  }, [isAchieved, userId, weekStart]);
}
