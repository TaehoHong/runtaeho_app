import { i18n, t } from '~/i18n';
import {
  describeCategory,
  formatAchievementValue,
  getCategoryProgress,
  getNewMedals,
} from '../models/Achievement';
import { getMedalLayers } from '../models/medalArt';

const stage = (goal: number, isAchieved: boolean) => ({
  goal,
  isAchieved,
  rewardPoint: 100,
  title: null,
});

beforeEach(() => i18n.changeLanguage('ko'));

it('shows distances in kilometres without rounding up to a goal', () => {
  expect(formatAchievementValue('RUNNING_DISTANCE', 99_999)).toBe('99.9');
  expect(formatAchievementValue('RUNNING_COUNT', 63)).toBe('63');
  expect(describeCategory('RUNNING_DISTANCE', t).goal(1_000_000)).toBe('누적 1,000km');
  expect(describeCategory('WEEKLY_STREAK', t).goal(4)).toBe('4주 연속 러닝');
});

it('keeps a category from a newer server readable with the default medal', () => {
  expect(describeCategory('NIGHT_RUN', t)).toMatchObject({ name: '업적', unit: '' });
  expect(describeCategory('NIGHT_RUN', t).goal(3)).toBe('3');
  expect(getMedalLayers('NIGHT_RUN', 1)).toEqual(getMedalLayers('ACHIEVEMENT_META', 1));
});

it('finds the next stage and finishes at the last one', () => {
  const stages = [stage(1, true), stage(10, false), stage(50, false)];
  expect(getCategoryProgress({ code: 'RUNNING_COUNT', value: 4, stages })).toMatchObject({
    achieved: 1,
    next: { goal: 10 },
    ratio: 0.4,
  });
  expect(getCategoryProgress({ code: 'SHOE', value: 9, stages: [stage(1, true)] })).toEqual({
    achieved: 1,
    next: null,
    ratio: 1,
  });
});

it('shows one medal per category at its best new stage and never runs out of colours', () => {
  expect(
    getNewMedals([
      { code: 'RUNNING_COUNT', stage: 1, goal: 1 },
      { code: 'RUNNING_SINGLE', stage: 1, goal: 3000 },
      { code: 'RUNNING_SINGLE', stage: 2, goal: 5000 },
    ]),
  ).toEqual([
    { code: 'RUNNING_COUNT', stage: 1 },
    { code: 'RUNNING_SINGLE', stage: 2 },
  ]);
  expect(getMedalLayers('SHOE', 20)).toEqual(getMedalLayers('SHOE', 6));
});
