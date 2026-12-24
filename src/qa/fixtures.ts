/** Synthetic UI fixtures. Every request is handled here or rejected; no network fallback. */
import {
  AxiosError,
  AxiosHeaders,
  type AxiosAdapter,
  type InternalAxiosRequestConfig,
} from 'axios';
import type { UserDataDto } from '~/features/user/models/UserDataDto';
import { AuthProviderType } from '~/features/auth/models/AuthType';
import type { Shoe } from '~/features/shoes/models/Shoe';
import { avatarCatalog } from './avatarCatalog';
import type { Item } from '~/features/avatar/models/Item';
import type { AvatarAppearance } from '~/features/character/skia/avatarImages';
import type { RunningRecord } from '~/features/running/models/RunningRecord';
import { Period, type RunningChartDto } from '~/features/statistics/models/types';
import type { GarminConnection } from '~/features/garmin/services/garminService';
import { QA_TOKEN_PREFIX } from './config';

export const QA_SCENARIOS = [
  'populated',
  'empty',
  'long',
  'loading',
  'error',
  'terms',
  'league-result',
  'guest',
] as const;
export type QaScenario = (typeof QA_SCENARIOS)[number];
type QaRunningRecord = RunningRecord & { isEnd: boolean };
let scenario: QaScenario = 'populated';
let failed = new Set<string>();
const now = () => Math.floor(Date.now() / 1000);
const iso = () => new Date().toISOString();

const itemId = (type: number, num: number) => type * 100 + num;
const defaults = new Set(
  avatarCatalog.filter((row) => row[5]).map(([type, num]) => itemId(type, num)),
);
const itemNames = new Map(
  avatarCatalog.map(([type, num, , , , , ko, ja]) => [itemId(type, num), { ko, ja }]),
);
const itemPartCodes = ['HR', 'CL', 'PT', 'SH'];
const itemTiers = ['COMMON', 'RARE', 'EPIC', 'LEGENDARY'] as const;
const parts = ['Hair', 'Cloth', 'Pant', 'Shoe'];
let items: Item[];
let shoes: Shoe[];
let records: QaRunningRecord[];
let user: UserDataDto;
let configuration: Record<string, unknown>;
let notifications: Record<string, unknown>[];
let notificationConfiguration: Record<string, unknown>;
let leagueJoined = true;
let resultPending = false;
let following: number[];
let sharing = false;
let invitationStatus: 'PENDING' | 'ACCEPTED' | 'DISMISSED' | null = null;
let hasNewAchievements = false;
let mainTitleId: number | null = null;
let weeklyGoal: { goalType: string | null; goalValue: number | null };

export function configureQaScenario(value: string): QaScenario {
  if (!QA_SCENARIOS.includes(value as QaScenario)) throw new Error(`Unknown QA scenario: ${value}`);
  scenario = value as QaScenario;
  failed = new Set();
  items = avatarCatalog.map(([type, num, name, tier, point, starter]) => ({
    id: itemId(type, num),
    name,
    itemType: { id: type, name: parts[type - 1]! },
    catalogNumber: `${itemPartCodes[type - 1]}${num}`,
    tier,
    point,
    description: null,
    isFree: point === 0,
    unityFilePath: `Assets/05.Resource/${parts[type - 1]}/`,
    filePath: `/assets/items/${parts[type - 1]}/`,
    createdAt: iso(),
    isOwned: !!starter || num === 1,
  }));
  shoes =
    scenario === 'empty'
      ? []
      : Array.from({ length: 8 }, (_, index) => ({
          id: index + 1,
          brand: ['Nike', 'Adidas', 'ASICS', 'New Balance'][index % 4]!,
          model:
            scenario === 'long'
              ? '매우 긴 러닝화 모델 이름과 숫자 1234567890'
              : ['Pegasus 41', 'Ultraboost 22', 'GEL-KAYANO 31', 'Fresh Foam X'][index % 4]!,
          totalDistance: index * 85300,
          targetDistance: 500000,
          isMain: index === 0,
          isEnabled: index < 6,
          createdAt: iso(),
          updatedAt: iso(),
        }));
  records =
    scenario === 'empty'
      ? []
      : Array.from({ length: 16 }, (_, index) => ({
          id: 101 + index,
          isEnd: true,
          distance: index === 0 ? 5120 : 3200 + index * 314,
          durationSec: 1800 + index * 100,
          steps: 5100 + index * 100,
          cadence: 172,
          heartRate: 145,
          calorie: 320,
          startTimestamp: now() - (index + 1) * 86400,
          endTimestamp: now() - (index + 1) * 86400 + 1800 + index * 100,
          source: index === 0 ? 'GARMIN' : index === 1 ? 'HEALTH' : 'LIVE',
          sourceAppId: index === 1 ? 'com.garmin.android.apps.connectmobile' : null,
          sourceAppName: index === 1 ? 'Garmin Connect' : null,
          recordingMethod: index < 2 ? 'RECORDED' : null,
          shoeId: index % 2 === 0 ? 1 : null,
          connectedShoe: index % 2 === 0 ? (shoes[0] ?? null) : null,
        }));
  user = {
    id: 900001,
    name: scenario === 'long' ? '아주긴닉네임테스트사용자1234567890' : 'QA 태호',
    authorityType: 'USER',
    totalPoint: scenario === 'long' ? 123456789 : scenario === 'empty' ? 0 : 26780,
    userAccounts: [
      { id: 900001, email: 'ui-qa@example.invalid', accountType: AuthProviderType.GOOGLE },
    ],
    avatarId: 900001,
    haveRunningRecord: records.length > 0,
    hairColor: '#8B4513',
    equippedItems: items
      .filter((item) => defaults.has(item.id))
      .map((item) => ({
        id: item.id,
        name: item.name,
        itemTypeId: item.itemType.id,
        filePath: item.filePath,
        unityFilePath: item.unityFilePath,
      })),
  };
  configuration = {
    userId: user.id,
    healthImportEnabled: false,
    healthImportLastSyncedTimestamp: null,
    healthImportFirstEnabledTimestamp: null,
    healthImportRewardCutoffTimestamp: null,
    language: 'ko',
  };
  notifications =
    scenario === 'empty'
      ? []
      : Array.from({ length: 12 }, (_, index) => ({
          id: index + 1,
          type: index % 3 === 0 ? 'NOTICE' : 'RUNNING_REMINDER',
          title:
            scenario === 'long'
              ? '아주 긴 알림 제목입니다. 여러 줄에서 잘림과 여백을 확인합니다.'
              : `로컬 QA 알림 ${index + 1}`,
          body: '테스트 데이터입니다.\n줄바꿈과 본문 간격을 확인합니다.\n실제 알림이 아닙니다.',
          leagueParticipantId: null,
          readDatetime: index % 2 ? iso() : null,
          createdDatetime: iso(),
        }));
  notificationConfiguration = {
    pushEnabled: false,
    leaguePushEnabled: true,
    reminderPushEnabled: true,
    noticePushEnabled: true,
    timezone: 'Asia/Seoul',
  };
  leagueJoined = scenario !== 'empty';
  following = scenario === 'empty' ? [] : [1, 2, 3, 4, 5, 6];
  sharing = false;
  invitationStatus = null;
  hasNewAchievements = value !== 'empty';
  mainTitleId = value === 'empty' ? null : 3;
  weeklyGoal =
    value === 'empty' ? { goalType: null, goalValue: null } : { goalType: 'DAYS', goalValue: 3 };
  resultPending = scenario === 'league-result';
  console.info(
    `[UI_QA] scenario=${scenario}; synthetic data; HTTP adapter has no network fallback`,
  );
  return scenario;
}

export function qaTokens() {
  const payload = btoa(
    JSON.stringify({
      userId: 900001,
      nickname: 'UI QA',
      authority: 'USER',
      isAgreedOnTerms: scenario !== 'terms',
      iat: now(),
      exp: now() + 86400,
    }),
  );
  return {
    accessToken: `${QA_TOKEN_PREFIX}${payload}.local-only`,
    refreshToken: 'ui-qa.local-only',
  };
}

function bodyOf(value: unknown): Record<string, any> {
  if (typeof value === 'string') return JSON.parse(value);
  if (value && typeof value === 'object' && 'getParts' in value) {
    const parts = (value as { getParts(): { fieldName: string; string?: string }[] }).getParts();
    return Object.fromEntries(parts.map((part) => [part.fieldName, part.string]));
  }
  return (value ?? {}) as Record<string, any>;
}

function completedRuns() {
  return records.filter((row) => row.isEnd);
}

function page<T extends { id: number }>(rows: T[], params: Record<string, any>) {
  const offset =
    params.cursor == null ? 0 : rows.findIndex((row) => row.id === Number(params.cursor)) + 1;
  const content = rows.slice(offset, offset + Number(params.size ?? 30));
  return {
    content,
    cursor: content.at(-1)?.id ?? null,
    hasNext: offset + content.length < rows.length,
  };
}

function leagueAvatar(index: number): AvatarAppearance {
  if (index === 2) {
    return {
      hairColor: user.hairColor,
      equippedItems: user.equippedItems.map(({ id, name, itemTypeId, unityFilePath }) => ({
        id,
        name,
        itemTypeId,
        unityFilePath,
      })),
    };
  }
  const colors = ['#4169E1', '#FFD700', '#DC143C', '#9370DB'];
  const variant = (index + 1) % colors.length;
  return {
    hairColor: colors[index % colors.length]!,
    equippedItems: items
      .filter((item) => (variant === 0 ? defaults.has(item.id) : item.id % 100 === variant))
      .map((item) => ({
        id: item.id,
        name: item.name,
        itemTypeId: item.itemType.id,
        unityFilePath: item.unityFilePath,
      })),
  };
}

function league() {
  return {
    sessionId: 1,
    tierName: 'SILVER',
    myRank: 3,
    totalParticipants: 12,
    myDistance: 25300,
    promotionCutRank: 3,
    relegationCutRank: 10,
    remainingDays: 3,
    seasonEndDatetime: new Date(Date.now() + 3 * 86400000).toISOString(),
    participants: Array.from({ length: 12 }, (_, index) => ({
      id: 1000 + index,
      rank: index + 1,
      nickname: index === 2 ? user.name : `QA 러너 ${index + 1}`,
      profileImageUrl: null,
      avatar: index === 11 ? null : leagueAvatar(index),
      distance: 30000 - index * 2350,
      isMe: index === 2,
      isBot: index === 11,
    })),
  };
}

const myFriendCode = 'th7r2k9m4q';
const friends = [
  { code: 'run1234567', name: '가을러너', distance: 23100 },
  { code: 'qa00000001', name: '새벽다섯시', distance: 42150 },
  { code: 'qa00000002', name: '한강러너', distance: 30020 },
  { code: 'qa00000003', name: '봄바람', distance: 27540 },
  { code: 'qa00000004', name: '토요일엔런', distance: 14300 },
  { code: 'qa00000005', name: '준호', distance: 8060 },
  { code: 'qa00000006', name: '달리미', distance: 0 },
];

function friend(index: number) {
  return {
    id: 910000 + index,
    nickname: scenario === 'long' ? `긴닉네임러닝테스트사용자${index}` : friends[index]!.name,
    avatar: leagueAvatar(index + 3),
  };
}

const achievementStages: [string, number, number[], number][] = [
  ['RUNNING_DISTANCE', 512340, [100000, 500000, 1000000, 2000000, 3000000, 5000000], 2],
  ['RUNNING_COUNT', 63, [1, 10, 50, 100, 300, 500], 3],
  ['RUNNING_SINGLE', 10270, [3000, 5000, 10000, 15000, 21000, 42000], 3],
  ['WEEKLY_STREAK', 7, [4, 12, 26, 52], 1],
  ['SHOE', 3, [1, 3, 5, 10], 2],
  ['AVATAR_ITEM', 1, [1, 5, 10, 15, 20], 1],
  ['LEAGUE_PROMOTION', 2, [1, 5, 10, 20, 50], 1],
  ['LEAGUE_PODIUM', 1, [3, 10, 30, 50], 0],
  ['LEAGUE_CHAMPION', 0, [1, 5, 10], 0],
  ['LEAGUE_REBIRTH', 0, [1, 3, 6, 10, 20, 35, 50], 0],
  ['ACHIEVEMENT_META', 13, [1, 5, 10, 20, 30, 40, 50], 3],
];
const titles = [
  ['새싹 러너', '첫 러닝'],
  ['작심삼일 탈출', '4주 연속 러닝'],
  ['한강 단골', '누적 100km'],
  ['진짜 마라토너', '한 번에 42km'],
  ['태호군의 라이벌', '누적 3,000km'],
  ['꾸준함의 끝판왕', '러닝 횟수 업적 모두 달성'],
];

function achievements() {
  const isEmpty = scenario === 'empty';
  return {
    achievedCount: isEmpty ? 0 : 16,
    totalCount: 57,
    hasPending: hasNewAchievements,
    categories: achievementStages.map(([code, value, goals, achieved]) => ({
      code,
      value: isEmpty ? 0 : value,
      stages: goals.map((goal, index) => ({
        goal,
        rewardPoint: [200, 1000, 2000, 3500, 5000, 5000, 5000][index],
        isAchieved: !isEmpty && index < achieved,
        title: code === 'RUNNING_DISTANCE' && goal === 3000000 ? '태호군의 라이벌' : null,
      })),
    })),
  };
}

function result() {
  return {
    previousTier: 'BRONZE',
    currentTier: 'SILVER',
    resultStatus: 'PROMOTED',
    finalRank: 3,
    totalParticipants: 12,
    totalDistance: 25300,
    rewardPoints: 1000,
    participants: league().participants,
  };
}

function resolve(
  method: string,
  path: string,
  params: Record<string, any>,
  body: Record<string, any>,
): unknown {
  if (path === '/app/version-check')
    return { forceUpdate: false, minimumVersion: null, message: null };
  if (path === '/auth/refresh' || path.startsWith('/oauth/')) return qaTokens();
  if (path === '/achievements/me') return achievements();
  if (path === '/achievements/check') {
    const isNew = hasNewAchievements;
    hasNewAchievements = false;
    return {
      achievements: isNew
        ? [
            { code: 'RUNNING_COUNT', stage: 1, goal: 1 },
            { code: 'RUNNING_SINGLE', stage: 2, goal: 5000 },
            { code: 'ACHIEVEMENT_META', stage: 1, goal: 1 },
          ]
        : [],
      titles: isNew ? ['새싹 러너'] : [],
      rewardPoint: isNew ? 900 : 0,
      totalPoint: user.totalPoint,
    };
  }
  if (path === '/titles/me' || path === '/titles/main') {
    if (method === 'put') mainTitleId = body.titleId ?? null;
    return titles.map(([name, description], index) => ({
      id: index + 1,
      name,
      description,
      isAcquired: scenario !== 'empty' && index < 3,
      isMain: index + 1 === mainTitleId,
    }));
  }
  if (path === '/weekly-goal') {
    if (method === 'put') {
      weeklyGoal = { goalType: String(body.goalType), goalValue: Number(body.goalValue) };
    }
    const isEmpty = scenario === 'empty';
    return {
      ...weeklyGoal,
      weekStart: '2026-12-21',
      weekEnd: '2026-12-27',
      runDays: isEmpty ? 0 : 2,
      distance: isEmpty ? 0 : 7540,
      streakWeeks: isEmpty ? 0 : 4,
      hasRestPass: !isEmpty,
      restedLastWeek: false,
    };
  }
  if (path.startsWith('/friends/')) {
    const followers = scenario === 'empty' ? [] : [0, 1, 3, 5];
    if (path.startsWith('/friends/invitations')) {
      const receipt = { id: 31, inviter: friend(0) };
      if (method === 'get' && path === '/friends/invitations/pending') {
        return invitationStatus === 'PENDING' ? [receipt] : [];
      }
      if (method === 'post' && path === '/friends/invitations') return { token: 'b'.repeat(32) };
      if (method === 'post' && path === '/friends/invitations/open') {
        if (body.token === 'b'.repeat(32)) throw new Error('CANNOT_FOLLOW_SELF');
        if (body.token !== 'a'.repeat(32) || invitationStatus === 'ACCEPTED') {
          throw new Error('INVITATION_UNAVAILABLE');
        }
        invitationStatus = 'PENDING';
        return receipt;
      }
      if (method === 'post' && body.invitationId === receipt.id && invitationStatus) {
        if (path === '/friends/invitations/dismiss') {
          if (invitationStatus === 'PENDING') invitationStatus = 'DISMISSED';
          return null;
        }
        if (path === '/friends/invitations/accept' && invitationStatus !== 'DISMISSED') {
          if (invitationStatus === 'PENDING' && !following.includes(0)) following.unshift(0);
          invitationStatus = 'ACCEPTED';
          return null;
        }
      }
      throw new Error('INVITATION_UNAVAILABLE');
    }
    if (method === 'get' && path === '/friends/me') {
      return {
        code: myFriendCode,
        sharing,
        followingCount: following.length,
        followerCount: followers.length,
      };
    }
    if (method === 'get' && path === '/friends/followers') return followers.map(friend);
    if (method === 'get' && path === '/friends/following') return following.map(friend);
    if (method === 'put' && path === '/friends/sharing') {
      sharing = body.sharing === true;
      return null;
    }
    if (
      (method === 'post' && path === '/friends/lookup') ||
      (method === 'put' && path === '/friends/following')
    ) {
      const code = String(body.code).replace(/\s/g, '').toLowerCase();
      if (code === myFriendCode) throw new Error('CANNOT_FOLLOW_SELF');
      const index = friends.findIndex((runner) => runner.code === code);
      if (index < 0) throw new Error('FRIEND_CODE_NOT_FOUND');
      const exists = following.includes(index);
      if (path === '/friends/lookup') return { ...friend(index), following: exists };
      if (!exists) following.unshift(index);
      return null;
    }
    if (method === 'delete' && /^\/friends\/following\/\d+$/.test(path)) {
      following = following.filter((index) => friend(index).id !== Number(path.split('/')[3]));
      return null;
    }
    if (method === 'get' && path === '/friends/ranking') {
      const entries = following
        .filter((index) => friends[index]!.distance > 0)
        .map((index) => ({ ...friend(index), distance: friends[index]!.distance, me: false }));
      if (scenario !== 'empty') {
        entries.push({
          id: user.id,
          nickname: user.name,
          avatar: leagueAvatar(2),
          distance: 35800,
          me: true,
        });
      }
      return {
        startDate: '2026-12-14',
        endDate: '2026-12-20',
        followingCount: following.length,
        entries: entries
          .sort((a, b) => b.distance - a.distance)
          .map((entry, i) => ({ ...entry, rank: i + 1 })),
      };
    }
  }
  if (path === '/users/me') {
    if (method === 'patch' && body.nickname) user.name = body.nickname;
    return method === 'patch' ? { id: user.id, nickname: user.name } : user;
  }
  if (path === '/users/configuration') {
    if (
      body.healthImportEnabled === true &&
      configuration.healthImportRewardCutoffTimestamp == null
    ) {
      const firstEnabled = Math.floor(Date.now() / 1000);
      configuration.healthImportFirstEnabledTimestamp = firstEnabled;
      configuration.healthImportRewardCutoffTimestamp = firstEnabled;
    }
    Object.assign(configuration, body);
    return configuration;
  }
  if (path === '/users/points') return { userId: user.id, point: user.totalPoint };
  if (path === '/users/points/histories') {
    const rows =
      scenario === 'empty'
        ? []
        : Array.from({ length: 45 }, (_, index) => ({
            id: index + 1,
            point: index % 3 === 0 ? -1000 : 500 + index,
            pointType: index % 3 === 0 ? '아이템 구매' : '러닝 포인트',
            createdTimestamp: now() - index * 3600,
          })).filter((row) => params.isEarned == null || row.point > 0 === params.isEarned);
    return page(rows, params);
  }
  if (path === '/shoes') {
    if (method === 'post') {
      const shoe = { id: Date.now(), totalDistance: 0, isEnabled: true, ...body } as Shoe;
      shoes.push(shoe);
      return shoe;
    }
    const rows = shoes.filter(
      (shoe) => params.isEnabled == null || shoe.isEnabled === params.isEnabled,
    );
    return params.size != null || params.cursor != null ? page(rows, params) : rows;
  }
  if (/^\/shoes\/\d+/.test(path)) {
    const shoe = shoes.find((row) => row.id === Number(path.split('/')[2]));
    if (!shoe) throw new Error('Fixture shoe not found');
    if (path.endsWith('/main'))
      shoes.forEach((row) => {
        row.isMain = row === shoe;
      });
    Object.assign(shoe, body);
    if (body.isDeleted) shoes = shoes.filter((row) => row !== shoe);
    return shoe;
  }
  if (path === '/running/statistics') {
    // statisticsApi sends UTC bounds without the Z. Only grouping uses the requested time zone.
    const start = Date.parse(`${params.startDateTime}Z`);
    const end = Date.parse(`${params.endDateTime}Z`);
    const inPeriod = completedRuns()
      .filter((row) => row.startTimestamp * 1000 >= start && row.startTimestamp * 1000 <= end)
      .sort((a, b) => a.startTimestamp - b.startTimestamp);
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: params.timeZone ?? 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const chart = new Map<string, RunningChartDto>();
    for (const row of inPeriod) {
      const { year, month, day } = Object.fromEntries(
        formatter.formatToParts(row.startTimestamp * 1000).map(({ type, value }) => [type, value]),
      );
      const datetime = `${year}-${month}-${params.statisticType === Period.YEAR ? '01' : day}`;
      const point = chart.get(datetime) ?? { datetime, distance: 0, durationSec: 0, paceSec: 0 };
      point.distance += row.distance;
      point.durationSec += row.durationSec;
      point.paceSec = point.distance ? point.durationSec / point.distance : 0;
      chart.set(datetime, point);
    }
    const totalDistance = inPeriod.reduce((sum, row) => sum + row.distance, 0);
    const totalDurationSec = inPeriod.reduce((sum, row) => sum + row.durationSec, 0);
    return {
      statisticType: params.statisticType,
      runningCount: inPeriod.length,
      totalDistance,
      totalDurationSec,
      averageDistance: inPeriod.length ? totalDistance / inPeriod.length : 0,
      averagePaceSec: totalDistance ? totalDurationSec / totalDistance : 0,
      chartData: [...chart.values()],
    };
  }
  if (path === '/running') {
    if (method === 'post') {
      const row = {
        id: Date.now(),
        distance: 0,
        durationSec: 0,
        cadence: null,
        heartRate: null,
        calorie: 0,
        steps: null,
        ...body,
        isEnd: false,
      } as QaRunningRecord;
      records.unshift(row);
      return { id: row.id };
    }
    return page(
      completedRuns().filter(
        (row) =>
          (params.startTimestamp == null || row.startTimestamp >= params.startTimestamp) &&
          (params.endTimestamp == null || row.startTimestamp <= params.endTimestamp),
      ),
      params,
    );
  }
  if (/^\/running\/\d+/.test(path)) {
    const row = records.find((record) => record.id === Number(path.split('/')[2]));
    if (!row) throw new Error('Fixture record not found');
    if (path.endsWith('/items'))
      return {
        items:
          row.id % 2 === 1
            ? [
                {
                  distance: row.distance,
                  durationSec: row.durationSec,
                  cadence: row.cadence,
                  heartRate: row.heartRate,
                  minHeartRate: 120,
                  maxHeartRate: 160,
                  orderIndex: 0,
                  startTimeStamp: row.startTimestamp,
                  endTimeStamp: row.endTimestamp,
                  gpsPoints: Array.from({ length: 21 }, (_, index) => ({
                    // Synthetic public square coordinates, not a user's recorded location.
                    latitude: 37.5665 + index * 0.00015,
                    longitude: 126.978 + Math.sin(index / 3) * 0.001,
                    timestampMs: (row.startTimestamp + (index * row.durationSec) / 20) * 1000,
                    speed: 2.8,
                    altitude: 20,
                    accuracy: 5,
                  })),
                },
              ]
            : [],
      };
    if (path.endsWith('/shoe') && (!body.onlyIfUnlinked || row.shoeId == null)) {
      row.shoeId = body.shoeId;
      row.connectedShoe = shoes.find((shoe) => shoe.id === body.shoeId) ?? null;
    }
    if (method === 'put' || path.endsWith('/end')) Object.assign(row, body);
    if (path.endsWith('/end')) {
      row.isEnd = true;
      user.totalPoint += 100;
      return { ...row, point: user.totalPoint, acceptanceStatus: 'ACCEPTED' };
    }
    return row;
  }
  if (path === '/item-catalog/progress') {
    const count = (rows: Item[]) => ({
      totalCount: rows.length,
      ownedCount: rows.filter((item) => item.isOwned).length,
    });
    return {
      ...count(items),
      byItemType: items
        .filter((item) => defaults.has(item.id))
        .map(({ itemType }) => ({
          itemType,
          ...count(items.filter((item) => item.itemType.id === itemType.id)),
        })),
    };
  }
  if (path === '/items' || path === '/item-catalog/items') {
    const type = params.itemTypeId ?? params.itemType;
    const direction = params.direction === 'DESC' ? -1 : 1;
    const language = params.language === 'ja' ? 'ja' : 'ko';
    const tierRank = (item: Item) => (item.tier ? itemTiers.indexOf(item.tier) : -1);
    const rows = items
      .filter(
        (item) =>
          (type == null || item.itemType.id === Number(type)) &&
          (params.tier == null || item.tier === params.tier) &&
          (params.ownership !== 'OWNED' || item.isOwned) &&
          (params.ownership !== 'UNOWNED' || !item.isOwned),
      )
      .sort((a, b) => {
        if (params.sort === 'TIER' && a.tier !== b.tier) {
          return (tierRank(a) - tierRank(b)) * direction;
        }
        if (params.sort === 'PRICE' && a.point !== b.point) return (a.point - b.point) * direction;
        return (
          a.itemType.id - b.itemType.id ||
          (a.id - b.id) * (params.sort == null || params.sort === 'DEFAULT' ? direction : 1)
        );
      })
      .map((item) => ({
        ...item,
        displayName: itemNames.get(item.id)?.[language],
      }));
    return page(rows, params);
  }
  if (path === '/user-items') {
    items.forEach((item) => {
      if (body.itemIds?.includes(item.id) && !item.isOwned) {
        item.isOwned = true;
        user.totalPoint -= item.point;
      }
    });
    return null;
  }
  if (path.startsWith('/avatars/')) {
    if (body.hairColor) user.hairColor = body.hairColor;
    if (body.itemIds)
      user.equippedItems = items
        .filter((item) => body.itemIds.includes(item.id))
        .map((item) => ({ ...item, itemTypeId: item.itemType.id }));
    return {
      id: user.avatarId,
      userId: user.id,
      isMain: true,
      hairColor: user.hairColor,
      items: items.filter((item) => user.equippedItems.some((equipped) => equipped.id === item.id)),
    };
  }
  if (path === '/league/current') return leagueJoined ? league() : null;
  if (path === '/league/join') {
    leagueJoined = true;
    return null;
  }
  if (path === '/league/profile')
    return {
      currentTier: 'SILVER',
      highestTier: 'SILVER',
      totalSeasons: 3,
      totalDistance: 120000,
      averageRank: 3,
    };
  if (path === '/league/result') return resultPending ? result() : null;
  if (path.endsWith('/confirm')) {
    resultPending = false;
    return null;
  }
  if (path.startsWith('/league/results/')) return result();
  if (path === '/notifications/configuration' || path === '/notifications/configuration/timezone') {
    Object.assign(notificationConfiguration, body);
    return notificationConfiguration;
  }
  if (method === 'put' && path === '/notifications/device') return { id: 1, version: 1 };
  if (method === 'post' && path === '/notifications/device/unbind') return null;
  if (path === '/notifications')
    return page(
      notifications.filter((row) => params.type == null || row.type === params.type) as {
        id: number;
      }[],
      params,
    );
  if (/^\/notifications\/\d+\/open$/.test(path)) {
    const row = notifications.find((row) => row.id === Number(path.split('/')[2]));
    if (row) row.readDatetime = iso();
    return row;
  }
  if (path.startsWith('/push')) return null;
  if (path === '/garmin/connection') {
    const connection: GarminConnection = {
      available: false,
      status: 'DISCONNECTED',
      connectedAt: null,
      lastReceivedAt: null,
      lastImportedAt: null,
      lastImportedCount: 0,
      permissionGranted: false,
    };
    return connection;
  }
  if (path === '/terms') {
    const terms = ['SERVICE', 'PRIVATE', 'LOCATION'].map((type, index) => ({
      id: index + 1,
      type,
      isRequired: true,
      link: `https://example.com/?qaTerm=${type}`,
    }));
    return params.catalog
      ? { terms }
      : { terms: terms.map((term) => ({ ...term, isAgreed: false })), snapshot: 'local-qa-terms' };
  }
  if (path === '/users/agreement') {
    scenario = 'populated';
    return null;
  }
  if (path === '/inquiries') return { trackingNo: 'LOCAL-UI-QA-0001' };
  throw new Error(`Unhandled UI fixture: ${method.toUpperCase()} ${path}`);
}

configureQaScenario('populated');

export const qaAdapter: AxiosAdapter = async (config: InternalAxiosRequestConfig) => {
  const path = new URL(config.url ?? '/', 'http://local-ui-qa.invalid').pathname.replace(
    /^\/api\/v1/,
    '',
  );
  const method = config.method ?? 'get';
  const response = {
    data: null as unknown,
    status: 200,
    statusText: 'OK',
    config,
    headers: new AxiosHeaders(),
  };
  console.info(`[UI_QA] ${method.toUpperCase()} ${path}`);
  if (scenario === 'loading') await new Promise((resolve) => setTimeout(resolve, 1800));
  const key = `${method} ${path}`;
  if (
    scenario === 'error' &&
    method === 'get' &&
    !['/users/me', '/users/points', '/users/configuration', '/app/version-check'].includes(path) &&
    !failed.has(key)
  ) {
    failed.add(key);
    throw new AxiosError(
      'Local UI QA simulated failure (next attempt succeeds)',
      'ERR_BAD_RESPONSE',
      config,
      undefined,
      { ...response, status: 503, data: { message: 'Local QA retry scenario' } },
    );
  }
  try {
    response.data = JSON.parse(
      JSON.stringify(resolve(method, path, config.params ?? {}, bodyOf(config.data))),
    );
  } catch (error) {
    const code = error instanceof Error ? error.message : '';
    const status =
      code === 'CANNOT_FOLLOW_SELF'
        ? 400
        : code === 'FRIEND_CODE_NOT_FOUND' || code === 'INVITATION_UNAVAILABLE'
          ? 404
          : 501;
    throw new AxiosError(String(error), 'ERR_BAD_RESPONSE', config, undefined, {
      ...response,
      status,
      data: { code },
    });
  }
  return response;
};
