import type { t } from '~/i18n';

export interface AchievementStage {
  goal: number;
  rewardPoint: number;
  isAchieved: boolean;
  /** Title granted by this stage alone. */
  title: string | null;
}

export interface AchievementCategory {
  /** Unknown codes from a newer server still show with the default medal. */
  code: string;
  value: number;
  stages: AchievementStage[];
}

export interface MyAchievements {
  achievedCount: number;
  totalCount: number;
  hasPending: boolean;
  categories: AchievementCategory[];
}

export interface NewAchievement {
  code: string;
  stage: number;
  goal: number;
}

export interface AchievementCheck {
  achievements: NewAchievement[];
  titles: string[];
  rewardPoint: number;
  totalPoint: number;
}

export interface RunnerTitle {
  id: number;
  name: string;
  description: string;
  isAcquired: boolean;
  isMain: boolean;
}

const CATEGORY_TEXT: Record<string, { name: string; unit: string; goal: string }> = {
  RUNNING_DISTANCE: { name: '러닝 거리', unit: 'km', goal: '누적 {{goal}}km' },
  RUNNING_COUNT: { name: '러닝 횟수', unit: '회', goal: '{{goal}}회 러닝' },
  RUNNING_SINGLE: { name: '한 번에 달린 거리', unit: 'km', goal: '한 번에 {{goal}}km' },
  WEEKLY_STREAK: { name: '연속 러닝', unit: '주', goal: '{{goal}}주 연속 러닝' },
  SHOE: { name: '함께 달린 신발', unit: '켤레', goal: '{{goal}}켤레로 러닝' },
  AVATAR_ITEM: { name: '구매한 아이템', unit: '개 (수량)', goal: '아이템 {{goal}}개 구매' },
  LEAGUE_PROMOTION: { name: '리그 승급', unit: '회', goal: '{{goal}}회 승급' },
  LEAGUE_PODIUM: { name: '리그 3위 이내', unit: '회', goal: '3위 이내 {{goal}}회' },
  LEAGUE_CHAMPION: { name: '리그 1위', unit: '회', goal: '1위 {{goal}}회' },
  LEAGUE_REBIRTH: { name: '리그 환생', unit: '회', goal: '{{goal}}회 환생' },
  ACHIEVEMENT_META: { name: '달성한 업적', unit: '개 (수량)', goal: '업적 {{goal}}개 달성' },
};

const DISTANCE_CODES = ['RUNNING_DISTANCE', 'RUNNING_SINGLE'];

/** Kilometres round down so a goal never looks met early. */
export function formatAchievementValue(code: string, value: number): string {
  return String(DISTANCE_CODES.includes(code) ? Math.floor(value / 100) / 10 : value);
}

export function describeCategory(code: string, translate: typeof t) {
  const text = CATEGORY_TEXT[code];
  return {
    name: translate(text?.name ?? '업적'),
    unit: text ? (text.unit === 'km' ? 'km' : translate(text.unit)) : '',
    goal: (goal: number) => {
      const amount = Number(formatAchievementValue(code, goal)).toLocaleString('en-US');
      return text ? translate(text.goal, { goal: amount }) : amount;
    },
  };
}

export function getCategoryProgress({ value, stages }: AchievementCategory) {
  const achieved = stages.filter((stage) => stage.isAchieved).length;
  const next = stages.find((stage) => !stage.isAchieved) ?? null;
  return { achieved, next, ratio: next ? Math.min(1, value / next.goal) : 1 };
}

/** The best new medal of each category, in the order the server granted them. */
export function getNewMedals(achievements: NewAchievement[]) {
  const best = new Map<string, number>();
  for (const { code, stage } of achievements) best.set(code, Math.max(stage, best.get(code) ?? 0));
  return [...best].map(([code, stage]) => ({ code, stage }));
}
