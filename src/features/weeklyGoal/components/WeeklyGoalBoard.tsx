import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { getRiverScale } from '~/features/character/skia/sproutSprites';
import { useAppTranslation } from '~/i18n';
import { getGoalProgress } from '../models/WeeklyGoal';
import { useGoalCelebration } from '../hooks/useGoalCelebration';
import { useWeeklyGoal, useWeeklyGoalSession } from '../queries/weeklyGoalQueries';
import { GoalScoreboard } from './GoalScoreboard';
import { WeeklyGoalSheet } from './WeeklyGoalSheet';

/** Stands in the running scene, so it must fill the same box as the character viewport. */
export function WeeklyGoalBoard() {
  const t = useAppTranslation();
  const session = useWeeklyGoalSession();
  const { data: goal, isError, refetch } = useWeeklyGoal(session);
  const [scene, setScene] = useState<{ width: number; height: number } | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const progress = goal ? getGoalProgress(goal) : null;
  useGoalCelebration(session, goal?.weekStart, progress?.isAchieved ?? false);

  const streakWeeks = goal?.streakWeeks ?? 0;
  const streak = streakWeeks > 0 ? t('{{weeks}}주 연속', { weeks: streakWeeks }) : undefined;

  function describe() {
    if (!progress) return t('이번 주 목표 정하기');
    const unit = progress.isDistance ? 'km' : t('일');
    const amount = t('목표 {{target}}{{unit}} 중 {{current}}{{unit}}', { ...progress, unit });
    return `${progress.isAchieved ? t('목표 달성!') : t('이번 주')}, ${amount}`;
  }

  function renderBoard({ width, height }: { width: number; height: number }) {
    const frame = { scale: getRiverScale(width, height), sceneWidth: width, streakWeeks };
    if (!goal) {
      return isError ? (
        <GoalScoreboard
          {...frame}
          content={t('다시 시도')}
          accessibilityLabel={t('이번 주 목표를 불러오지 못했어요. 다시 시도')}
          onPress={() => void refetch()}
        />
      ) : null;
    }
    return (
      <GoalScoreboard
        {...frame}
        content={progress ?? t('목표\n정하기')}
        accessibilityLabel={streak ? `${describe()}, ${streak}` : describe()}
        onPress={() => setIsEditing(true)}
      />
    );
  }

  return (
    <View
      style={styles.scene}
      pointerEvents="box-none"
      onLayout={({ nativeEvent: { layout } }) =>
        setScene({ width: layout.width, height: layout.height })
      }
    >
      {scene && renderBoard(scene)}
      {goal && isEditing && (
        <WeeklyGoalSheet goal={goal} session={session} onClose={() => setIsEditing(false)} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  scene: { ...StyleSheet.absoluteFill },
});
