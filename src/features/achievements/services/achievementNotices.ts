import AsyncStorage from '@react-native-async-storage/async-storage';
import { isSessionCurrent, type SessionSnapshot } from '~/features/auth/stores/authStore';
import type {
  AchievementCheck,
  MyAchievements,
  NewAchievement,
  RunnerTitle,
} from '../models/Achievement';

const key = (session: SessionSnapshot) => `@achievementNotices:v1:${session.userId}`;
const medal = ({ code, goal }: NewAchievement) => `${code}:${goal}`;
const title = (name: string) => `title:${name}`;

function earned(mine: MyAchievements) {
  return mine.categories.flatMap(({ code, stages }) =>
    stages.flatMap(({ goal, isAchieved, rewardPoint }, index) =>
      isAchieved ? [{ code, goal, stage: index + 1, rewardPoint }] : [],
    ),
  );
}

// The results screen and a shoe save can both start the first check for an account.
let pending = Promise.resolve();
function serialize(work: () => Promise<void>) {
  const operation = pending.then(work);
  pending = operation.catch(() => {});
  return operation;
}

/** Record pre-existing awards before the first check, even if the POST response never arrives. */
export function prepareNotices(
  session: SessionSnapshot,
  readMine: () => Promise<MyAchievements>,
  readTitles: () => Promise<RunnerTitle[]>,
) {
  return serialize(async () => {
    if (!isSessionCurrent(session) || (await readSeen(session))) return;
    const mine = await readMine();
    const titles = mine.achievedCount ? await readTitles() : [];
    const seen = [
      ...earned(mine).map(medal),
      ...titles.filter((t) => t.isAcquired).map((t) => title(t.name)),
    ];
    if (isSessionCurrent(session)) await AsyncStorage.setItem(key(session), JSON.stringify(seen));
  });
}

async function readSeen(session: SessionSnapshot): Promise<Set<string> | null> {
  const raw = await AsyncStorage.getItem(key(session));
  if (!raw) return null;
  try {
    const items: unknown = JSON.parse(raw);
    return Array.isArray(items) && items.every((item) => typeof item === 'string')
      ? new Set(items)
      : null;
  } catch {
    return null;
  }
}

export function markNoticeShown(session: SessionSnapshot, result: AchievementCheck) {
  return serialize(async () => {
    const seen = await readSeen(session);
    if (!seen) return;
    result.achievements.forEach((item) => seen.add(medal(item)));
    result.titles.forEach((name) => seen.add(title(name)));
    await AsyncStorage.setItem(key(session), JSON.stringify([...seen]));
  });
}

/** Rebuild only the banner. Never credit the recovered amount to the balance. */
export async function cabinetNotice(
  session: SessionSnapshot,
  result: AchievementCheck,
  mine: MyAchievements,
  readTitles: () => Promise<RunnerTitle[]>,
): Promise<AchievementCheck> {
  await pending;
  const seen = await readSeen(session);
  if (!seen) return result;
  const current = new Set(result.achievements.map(medal));
  const missed = earned(mine).filter((item) => !seen.has(medal(item)) && !current.has(medal(item)));
  if (!missed.length) return result;
  const titles = (await readTitles()).filter((t) => t.isAcquired && !seen.has(title(t.name)));
  return {
    ...result,
    achievements: [...missed, ...result.achievements],
    titles: [...new Set([...result.titles, ...titles.map((t) => t.name)])],
    rewardPoint: result.rewardPoint + missed.reduce((sum, item) => sum + item.rewardPoint, 0),
  };
}
