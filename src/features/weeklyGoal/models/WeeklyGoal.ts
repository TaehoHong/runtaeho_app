export type WeeklyGoalType = 'DAYS' | 'DISTANCE';

/** Distances are metres, including the value of a distance goal. */
export interface WeeklyGoal {
  goalType: WeeklyGoalType | null;
  goalValue: number | null;
  weekStart: string;
  weekEnd: string;
  runDays: number;
  distance: number;
  streakWeeks: number;
  hasRestPass: boolean;
  restedLastWeek: boolean;
}

export const GOAL_DAYS = [1, 2, 3, 4, 5, 6, 7] as const;

/** Rounds down so an unfinished distance never looks complete. */
export function formatGoalKilometers(meters: number): string {
  return String(Math.floor(meters / 100) / 10);
}

/** Keeps what a runner can type on the way to 0.1-999.9 km, or null to reject the edit. */
export function normalizeDistanceInput(text: string): string | null {
  const value = text.replace(',', '.');
  return /^\d{0,3}(\.\d?)?$/.test(value) ? value : null;
}

export function parseGoalMeters(text: string): number | null {
  const meters = Math.round(Number.parseFloat(text) * 1000);
  return meters >= 100 && meters <= 999_900 ? meters : null;
}

const DISTANCE_SEGMENTS = 10;

export interface GoalProgress {
  current: string;
  target: string;
  isDistance: boolean;
  isAchieved: boolean;
  /** One per goal day, or tenths of a distance. */
  segments: number;
  litSegments: number;
}

export function getGoalProgress(goal: WeeklyGoal): GoalProgress | null {
  if (goal.goalType === null || goal.goalValue === null) return null;
  const isDistance = goal.goalType === 'DISTANCE';
  const current = isDistance ? goal.distance : goal.runDays;
  const segments = isDistance ? DISTANCE_SEGMENTS : goal.goalValue;
  return {
    current: isDistance ? formatGoalKilometers(current) : String(current),
    target: isDistance ? formatGoalKilometers(goal.goalValue) : String(goal.goalValue),
    isDistance,
    isAchieved: current >= goal.goalValue,
    segments,
    litSegments: Math.min(segments, Math.floor((current * segments) / goal.goalValue)),
  };
}
