import AsyncStorage from '@react-native-async-storage/async-storage';
import { isAxiosError } from 'axios';
import { randomUUID } from 'expo-crypto';
import { AppState } from 'react-native';
import { apiClient } from '~/services/api/client';
import {
  getSessionSnapshot,
  isSessionCurrent,
  useAuthStore,
  type SessionSnapshot,
} from '../stores/authStore';

const ENDPOINT = '/user-activity';
export const ACTIVITY_LOG_QUEUE_KEY = '@activity-log:v1';
const LEGACY_ACTIVITY_LOG_QUEUE_KEY = '@user-activity-audit:v1';
export const ACTIVITY_LOG_QUEUE_KEYS: readonly string[] = [
  ACTIVITY_LOG_QUEUE_KEY,
  LEGACY_ACTIVITY_LOG_QUEUE_KEY,
];
const BATCH_SIZE = 200;
const RETRY_MS = 30_000;
type MobileActivityLogType = 'LOGOUT' | 'RUN_SHARE' | 'RUN_PAUSE' | 'RUN_RESUME';
type ActivityLogEvent = { event: MobileActivityLogType; eventId: string };
type PendingActivityLog = ActivityLogEvent & { ownerUserId: number };

let writes: Promise<unknown> = Promise.resolve();
let queueMigration: Promise<void> | undefined;
const deliveries = new Map<number, Promise<void>>();
const retryTimers = new Map<number, { generation: number; timer: ReturnType<typeof setTimeout> }>();

async function readQueue(): Promise<PendingActivityLog[]> {
  queueMigration ??= migrateQueue().catch((error: unknown) => {
    queueMigration = undefined;
    throw error;
  });
  await queueMigration;
  const raw = await AsyncStorage.getItem(ACTIVITY_LOG_QUEUE_KEY);
  return raw ? (JSON.parse(raw) as PendingActivityLog[]) : [];
}

async function migrateQueue(): Promise<void> {
  const legacy = await AsyncStorage.getItem(LEGACY_ACTIVITY_LOG_QUEUE_KEY);
  if (legacy === null) return;
  const current = await AsyncStorage.getItem(ACTIVITY_LOG_QUEUE_KEY);
  const entries: PendingActivityLog[] = [
    ...(JSON.parse(legacy) as PendingActivityLog[]),
    ...(current ? (JSON.parse(current) as PendingActivityLog[]) : []),
  ];
  const unique = new Map(entries.map((entry) => [`${entry.ownerUserId}:${entry.eventId}`, entry]));
  await AsyncStorage.setItem(ACTIVITY_LOG_QUEUE_KEY, JSON.stringify([...unique.values()]));
  await AsyncStorage.removeItem(LEGACY_ACTIVITY_LOG_QUEUE_KEY);
}

function changeQueue(
  update: (entries: PendingActivityLog[]) => PendingActivityLog[],
): Promise<void> {
  const write = writes.then(async () => {
    const entries = update(await readQueue());
    if (entries.length) {
      await AsyncStorage.setItem(ACTIVITY_LOG_QUEUE_KEY, JSON.stringify(entries));
    } else {
      await AsyncStorage.removeItem(ACTIVITY_LOG_QUEUE_KEY);
    }
  });
  writes = write.catch(() => undefined);
  return write;
}

function enqueue(
  ownerUserId: number,
  event: MobileActivityLogType,
  canStore: () => boolean,
): Promise<void> {
  const eventId = randomUUID();
  return changeQueue((entries) =>
    canStore() ? [...entries, { ownerUserId, event, eventId }] : entries,
  );
}

function sendPending(
  ownerUserId: number,
  canSend: () => boolean,
  send: (events: ActivityLogEvent[]) => Promise<unknown>,
): Promise<void> {
  const previous = deliveries.get(ownerUserId) ?? Promise.resolve();
  const delivery = previous
    .catch(() => undefined)
    .then(async () => {
      await writes;
      const pending = (await readQueue()).filter((entry) => entry.ownerUserId === ownerUserId);
      for (let index = 0; index < pending.length; index += BATCH_SIZE) {
        if (!canSend()) return;
        const batch = pending.slice(index, index + BATCH_SIZE);
        await send(batch.map(({ event, eventId }) => ({ event, eventId })));
        const acknowledged = new Set(batch.map((entry) => entry.eventId));
        await changeQueue((entries) =>
          entries.filter(
            (entry) => entry.ownerUserId !== ownerUserId || !acknowledged.has(entry.eventId),
          ),
        );
      }
    });
  deliveries.set(ownerUserId, delivery);
  const clearDelivery = () => {
    if (deliveries.get(ownerUserId) === delivery) deliveries.delete(ownerUserId);
  };
  void delivery.then(clearDelivery, clearDelivery);
  return delivery;
}

export function replayActivityLog(session: SessionSnapshot = getSessionSnapshot()): Promise<void> {
  const ownerUserId = session.userId;
  if (ownerUserId === null || !isSessionCurrent(session)) return Promise.resolve();
  return sendPending(
    ownerUserId,
    () => isSessionCurrent(session),
    async (events) => {
      await apiClient.post(ENDPOINT, { events }, { sessionSnapshot: session, timeout: 3000 });
    },
  )
    .then(() => {
      const retry = retryTimers.get(ownerUserId);
      if (retry?.generation === session.generation) {
        clearTimeout(retry.timer);
        retryTimers.delete(ownerUserId);
      }
    })
    .catch((error: unknown) => {
      const status = isAxiosError(error) ? error.response?.status : undefined;
      const scheduled = retryTimers.get(ownerUserId);
      if (
        status === 404 ||
        status === 405 ||
        !isSessionCurrent(session) ||
        scheduled?.generation === session.generation
      )
        return;
      if (scheduled) clearTimeout(scheduled.timer);
      const timer = setTimeout(() => {
        retryTimers.delete(ownerUserId);
        if (AppState.currentState === 'active') void replayActivityLog(session);
      }, RETRY_MS);
      retryTimers.set(ownerUserId, { generation: session.generation, timer });
    });
}

export function reportActivityLog(
  event: Exclude<MobileActivityLogType, 'LOGOUT'>,
  session = getSessionSnapshot(),
): void {
  const ownerUserId = session.userId;
  if (ownerUserId === null || !isSessionCurrent(session)) return;
  void enqueue(ownerUserId, event, () => isSessionCurrent(session))
    .then(() => {
      if (retryTimers.get(ownerUserId)?.generation !== session.generation)
        return replayActivityLog(session);
    })
    .catch(() => undefined);
}

export async function queueLogoutActivityLog(): Promise<void> {
  const { accessToken, isLoggedIn } = useAuthStore.getState();
  const { userId } = getSessionSnapshot();
  if (!isLoggedIn || userId === null) return;
  try {
    await enqueue(userId, 'LOGOUT', () => true);
  } catch {
    return;
  }
  if (!accessToken) return;
  // Authentication may already be cleared locally. A failed upload can be retried after login.
  void sendPending(
    userId,
    () => true,
    async (events) => {
      await apiClient.post(
        ENDPOINT,
        { events },
        {
          headers: { Authorization: `Bearer ${accessToken}`, 'x-requires-auth': 'false' },
          timeout: 3000,
        },
      );
    },
  ).catch(() => undefined);
}

export function removeWithdrawnUserActivityLogQueue(userId: number): Promise<void> {
  return changeQueue((entries) => entries.filter((entry) => entry.ownerUserId !== userId));
}
