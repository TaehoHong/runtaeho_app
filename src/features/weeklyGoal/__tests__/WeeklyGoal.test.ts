import {
  formatGoalKilometers,
  getGoalProgress,
  normalizeDistanceInput,
  parseGoalMeters,
  type WeeklyGoal,
} from '../models/WeeklyGoal';

const goal: WeeklyGoal = {
  goalType: 'DISTANCE',
  goalValue: 15000,
  weekStart: '2026-12-21',
  weekEnd: '2026-12-27',
  runDays: 2,
  distance: 14999,
  streakWeeks: 4,
  hasRestPass: true,
  restedLastWeek: false,
};

it('never shows an unfinished distance as complete', () => {
  expect(getGoalProgress(goal)).toMatchObject({
    current: '14.9',
    target: '15',
    isAchieved: false,
    segments: 10,
    litSegments: 9,
  });
  expect(getGoalProgress({ ...goal, distance: 15000 })).toMatchObject({ isAchieved: true });
  expect(formatGoalKilometers(7500)).toBe('7.5');
});

it('measures a day goal in running days and has no progress without a goal', () => {
  expect(getGoalProgress({ ...goal, goalType: 'DAYS', goalValue: 2 })).toMatchObject({
    current: '2',
    target: '2',
    isAchieved: true,
    segments: 2,
    litSegments: 2,
  });
  expect(getGoalProgress({ ...goal, goalType: 'DAYS', goalValue: 3, runDays: 5 })).toMatchObject({
    segments: 3,
    litSegments: 3,
  });
  expect(getGoalProgress({ ...goal, goalType: null, goalValue: null })).toBeNull();
});

it('accepts partial typing and a decimal comma but not extra digits', () => {
  expect(['', '7', '7,', '7.5', '999.9'].map(normalizeDistanceInput)).toEqual([
    '',
    '7',
    '7.',
    '7.5',
    '999.9',
  ]);
  expect(['7.55', '1000', '1.2.3', '-1', 'a'].map(normalizeDistanceInput)).toEqual([
    null,
    null,
    null,
    null,
    null,
  ]);
});

it('saves only 0.1 to 999.9 km as metres', () => {
  expect(['0.1', '7.5', '8.', '999.9'].map(parseGoalMeters)).toEqual([100, 7500, 8000, 999900]);
  expect(['', '.', '0', '0.0'].map(parseGoalMeters)).toEqual([null, null, null, null]);
});
