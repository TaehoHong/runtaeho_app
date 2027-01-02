import { Directory, File, Paths } from 'expo-file-system';
import type { CompletedRunningRequest } from './types';
import type { GpsKey } from './watchPhoneGps';

function directory(ownerUserId: number) {
  if (!Number.isSafeInteger(ownerUserId) || ownerUserId <= 0) throw new Error('Invalid run owner');
  return new Directory(Paths.document, `watch-finish-${ownerUserId}`);
}

type Extension = 'json' | 'ack' | 'cleanup';

export function hasCanonicalIdentity(key: GpsKey) {
  return (
    (key.source === 'APPLE_WATCH' || key.source === 'WEAR_OS') &&
    /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(key.sessionId)
  );
}

function file(key: GpsKey, extension: Extension) {
  if (!hasCanonicalIdentity(key)) throw new Error('Invalid watch completion identity');
  return new File(directory(key.ownerUserId), `${key.source}-${key.sessionId}.${extension}`);
}

// A full route can exceed Android's AsyncStorage row size. Publish an immutable
// file in one rename, independent of the network replay lock.
function publish(key: GpsKey, extension: Extension, contents: string) {
  const folder = directory(key.ownerUserId);
  folder.create({ idempotent: true });
  const target = file(key, extension);
  const temporary = new File(folder, target.name + '.tmp');
  try {
    temporary.write(contents);
    temporary.rename(target.name);
  } catch (error) {
    if (temporary.exists) temporary.delete();
    throw error;
  }
}

export function hasPhoneFinish(key: GpsKey): boolean {
  return file(key, 'json').exists || file(key, 'ack').exists;
}

export function savePhoneFinish(record: CompletedRunningRequest) {
  publish(record, 'json', JSON.stringify(record));
}

export function pendingPhoneFinishes(ownerUserId: number) {
  const folder = directory(ownerUserId);
  const pending: CompletedRunningRequest[] = [];
  const cleanup: GpsKey[] = [];
  if (!folder.exists) return { pending, cleanup };
  for (const entry of folder.list()) {
    if (!(entry instanceof File)) continue;
    if (entry.name.endsWith('.cleanup')) {
      const key: GpsKey = JSON.parse(entry.textSync());
      if (key.ownerUserId === ownerUserId && file(key, 'cleanup').name === entry.name)
        cleanup.push(key);
      continue;
    }
    if (!entry.name.endsWith('.json')) continue;
    const record: CompletedRunningRequest = JSON.parse(entry.textSync());
    if (record.ownerUserId !== ownerUserId || file(record, 'json').name !== entry.name)
      throw new Error('Watch completion file identity mismatch');
    pending.push(record);
  }
  return { pending, cleanup };
}

export function deferGpsCleanup({ ownerUserId, sessionId, source }: GpsKey) {
  const key = { ownerUserId, sessionId, source };
  if (!file(key, 'cleanup').exists) publish(key, 'cleanup', JSON.stringify(key));
}

export function finishGpsCleanup(key: GpsKey) {
  file(key, 'cleanup').delete();
}

export function phoneFinishReceipt(key: GpsKey): number | undefined {
  const receipt = file(key, 'ack');
  if (!receipt.exists) return undefined;
  const id = Number(receipt.textSync());
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error('Invalid watch delivery receipt');
  return id;
}

export function savePhoneReceipt(key: GpsKey, serverId: number) {
  publish(key, 'ack', String(serverId));
}

export function removePhonePayload(key: GpsKey) {
  file(key, 'json').delete();
}

export function removePhoneFinishes(ownerUserId: number) {
  const folder = directory(ownerUserId);
  if (folder.exists) folder.delete();
}
