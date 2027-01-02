import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';
import {
  getSessionSnapshot,
  isSessionCurrent,
  useAuthStore,
} from '~/features/auth/stores/authStore';
import { getGpsCorrectionStrategy } from '~/features/running/services/gps/GpsCorrectionStrategy';
import {
  createGpsSample,
  createInitialGpsFilterState,
  reduceGpsSample,
  type GpsFilterState,
} from '~/features/running/services/gps/GpsFilter';
import { t } from '~/i18n';
import { waitForAuthSessionHydration } from '~/services/authSessionHydration';
import { RED } from '~/shared/styles';
import type { CompletedRunningRequest } from './types';

export type GpsKey = Pick<CompletedRunningRequest, 'ownerUserId' | 'source' | 'sessionId'>;
export type PhoneSample = CompletedRunningRequest['gpsPoints'][number] & {
  deltaMeters: number;
  deltaStartMs?: number;
  activeSinceMs?: number;
};

interface Capture {
  key: GpsKey;
  sinceMs: number;
  filter: GpsFilterState;
}

const TASK = 'watch-run-phone-location';
const ROOT = '@watch_phone_gps:';
const ACTIVE = ROOT + 'active';
const ownerPrefix = (id: number) => `${ROOT}${id}:`;
const prefix = (key: GpsKey) => `${ownerPrefix(key.ownerUserId)}${key.source}:${key.sessionId}:`;
const owns = (key: GpsKey) =>
  getSessionSnapshot().userId === key.ownerUserId &&
  useAuthStore.getState().isLoggedIn &&
  !useAuthStore.getState().tokensRevoked;
let listener: { id: string; receive: (points: PhoneSample[]) => void } | undefined;

export function isWatchPhoneGpsPage(name: string) {
  return (
    name.startsWith(ROOT) && /^\d+:(APPLE_WATCH|WEAR_OS):[^:]+:\d+$/.test(name.slice(ROOT.length))
  );
}

// Starting/stopping a native task may wait for a delivery. Do not hold the data lock across it.
function queue() {
  let previous: Promise<unknown> = Promise.resolve();
  return <T>(work: () => Promise<T>) => {
    const next = previous.then(work);
    previous = next.catch(() => undefined);
    return next;
  };
}

const control = queue();
const storage = queue();

async function active(): Promise<Capture | null> {
  const raw = await AsyncStorage.getItem(ACTIVE);
  return raw ? JSON.parse(raw) : null;
}

async function pages(id: string) {
  return (await AsyncStorage.getAllKeys()).filter((key) => key.startsWith(id));
}

async function read(key: GpsKey): Promise<PhoneSample[]> {
  const session = getSessionSnapshot();
  if (!owns(key)) return [];
  const keys = await pages(prefix(key));
  if (!keys.length) return [];
  const rows = await AsyncStorage.multiGet(keys);
  if (!isSessionCurrent(session) || !owns(key)) return [];
  return rows
    .flatMap(([, raw]): PhoneSample[] => (raw ? JSON.parse(raw) : []))
    .sort((a, b) => a.timestampMs - b.timestampMs);
}

export function readWatchPhoneGps(key: GpsKey) {
  return storage(() => read(key));
}

// Update only the affected two-minute buckets. A long workout must not occupy one Android row.
const PAGE_MS = 120_000;
async function routeUpdates(capture: Capture, batch: PhoneSample[]) {
  const pending = new Map<string, PhoneSample[]>();
  for (const point of batch) {
    const name = prefix(capture.key) + Math.floor(point.timestampMs / PAGE_MS);
    let page = pending.get(name);
    if (!page) {
      const raw = await AsyncStorage.getItem(name);
      page = raw ? (JSON.parse(raw) as PhoneSample[]) : [];
      pending.set(name, page);
    }
    page.push(point);
  }
  const writes: [string, string][] = Array.from(pending, ([name, points]) => [
    name,
    JSON.stringify(points),
  ]);
  writes.push([ACTIVE, JSON.stringify(capture)]);
  return writes;
}

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
  if (error || !data?.locations?.length) return;
  await storage(async () => {
    const capture = await active();
    if (!capture) return;
    if (getSessionSnapshot().userId === null) await waitForAuthSessionHydration();
    if (!owns(capture.key)) return;
    const session = getSessionSnapshot();
    const config = getGpsCorrectionStrategy({
      platform: Platform.OS,
      source: 'background',
    }).getFilterConfig();
    const batch: PhoneSample[] = [];
    for (const fix of [...data.locations].sort((a, b) => a.timestamp - b.timestamp)) {
      const timestampMs = Math.trunc(fix.timestamp);
      if (timestampMs < capture.sinceMs) continue;
      const sample = createGpsSample({ timestamp: timestampMs, coords: fix.coords });
      const { result, nextState } = reduceGpsSample(capture.filter, sample, config);
      capture.filter = nextState;
      if (!result.acceptedForPath) continue;
      const { latitude, longitude, altitude, accuracy } = fix.coords;
      batch.push({
        latitude,
        longitude,
        timestampMs,
        speed: result.speedMps,
        altitude: altitude !== null && Number.isFinite(altitude) ? altitude : 0,
        accuracy: accuracy ?? null,
        activeSinceMs: capture.sinceMs,
        ...(result.deltaStartMs !== undefined && { deltaStartMs: result.deltaStartMs }),
        deltaMeters: result.acceptedForDistance ? result.distanceMeters : 0,
      });
    }
    const writes = await routeUpdates(capture, batch);
    if (!isSessionCurrent(session) || !owns(capture.key)) return;
    await AsyncStorage.multiSet(writes);
    if (
      batch.length &&
      isSessionCurrent(session) &&
      owns(capture.key) &&
      listener?.id === prefix(capture.key)
    ) {
      listener.receive(batch);
    }
  }).catch(() => console.warn('[WatchGPS] Could not persist backup locations'));
});

async function stop(matches?: (key: GpsKey) => boolean, cutoffMs?: number) {
  const removed = await storage(async () => {
    if (matches) {
      const capture = await active();
      // A failed native stop can outlive its marker. Never reattach an unowned task.
      if (capture && !matches(capture.key)) return false;
      if (capture && cutoffMs !== undefined) {
        // A missing pause acknowledgement can leave several seconds of extra fixes on disk.
        const id = prefix(capture.key);
        const first = Math.floor(cutoffMs / PAGE_MS);
        const affected = (await pages(id)).filter((name) => Number(name.slice(id.length)) >= first);
        for (const name of affected) {
          const raw = await AsyncStorage.getItem(name);
          if (!raw) continue;
          const points = (JSON.parse(raw) as PhoneSample[]).filter(
            (p) => p.timestampMs <= cutoffMs,
          );
          if (points.length) await AsyncStorage.setItem(name, JSON.stringify(points));
          else await AsyncStorage.removeItem(name);
        }
      }
    }
    listener = undefined;
    await AsyncStorage.removeItem(ACTIVE);
    return true;
  });
  if (removed && (await TaskManager.isTaskRegisteredAsync(TASK))) {
    await Location.stopLocationUpdatesAsync(TASK);
  }
}

export function startWatchPhoneGps(
  key: GpsKey,
  sinceMs: number,
  onSamples: (points: PhoneSample[]) => void,
): Promise<boolean> {
  const session = getSessionSnapshot();
  return control(async () => {
    if (!isSessionCurrent(session) || !owns(key)) return false;
    try {
      const permission = await Location.getForegroundPermissionsAsync();
      if (permission.status !== 'granted' || !isSessionCurrent(session) || !owns(key)) {
        await stop();
        return false;
      }
      const id = prefix(key);
      await stop((previous) => prefix(previous) !== id);
      const registered = await TaskManager.isTaskRegisteredAsync(TASK);
      const attached = await storage(async () => {
        const prior = await active();
        const saved = await read(key);
        if (!isSessionCurrent(session) || !owns(key)) return false;
        if (!prior || !registered) {
          // A persisted anchor without a native registration ended at the last sample.
          const from = Math.max(
            sinceMs,
            prior ? Date.now() : 0,
            (saved.at(-1)?.timestampMs ?? 0) + 1,
          );
          const { ownerUserId, source, sessionId } = key;
          await AsyncStorage.setItem(
            ACTIVE,
            JSON.stringify({
              key: { ownerUserId, source, sessionId },
              sinceMs: from,
              filter: createInitialGpsFilterState(),
            }),
          );
          if (!isSessionCurrent(session) || !owns(key)) {
            await AsyncStorage.removeItem(ACTIVE);
            return false;
          }
        }
        listener = { id, receive: onSamples };
        if (saved.length) onSamples(saved);
        return true;
      });
      if (!attached) return false;
      if (!registered) {
        const strategy = getGpsCorrectionStrategy({ platform: Platform.OS, source: 'background' });
        await Location.startLocationUpdatesAsync(TASK, {
          ...strategy.getLocationOptions(),
          ...(Platform.OS === 'android' && {
            mayShowUserSettingsDialog: false,
            foregroundService: {
              notificationTitle: t('RunTaeho 러닝 추적 중'),
              notificationBody: t('러닝 기록이 진행 중입니다.'),
              notificationColor: RED[400],
            },
          }),
        });
      }
      if (isSessionCurrent(session) && owns(key)) return true;
    } catch {
      // A watch-only workout remains valid without the optional phone backup.
    }
    await stop((current) => prefix(current) === prefix(key)).catch(() => undefined);
    return false;
  });
}

export function stopWatchPhoneGps(key: GpsKey, cutoffMs?: number) {
  return control(() => stop((current) => prefix(current) === prefix(key), cutoffMs));
}

export function stopActiveWatchPhoneGps() {
  return control(() => stop());
}

async function remove(id: string) {
  await stop((current) => prefix(current).startsWith(id));
  const keys = await pages(id);
  if (keys.length) await AsyncStorage.multiRemove(keys);
}

export function clearWatchPhoneGps(key: GpsKey) {
  return control(() => remove(prefix(key)));
}

export function purgeWatchPhoneGps(ownerUserId: number) {
  return control(() => remove(ownerPrefix(ownerUserId)));
}
