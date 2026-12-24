import { getInstallReferrerAsync } from 'expo-application';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { Platform, Share } from 'react-native';
import { t } from '~/i18n';
import { APP_LINK } from '~/shared/constants/app';

const REFERRER_CHECKED = 'friend-invite-referrer-checked';
const REFERRER_PREFIX = 'friend_invite=';

const INVITE_QUEUE = 'friend-invite-queue';

interface SavedInvite {
  token: string;
  userId: number | null;
}

function isInviteToken(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{32}$/.test(value);
}

export function parseInviteLink(url: string): string | null {
  const prefix = `${String(Constants.expoConfig?.scheme)}://user/friends?invite=`;
  const token = url.startsWith(prefix) && url.slice(prefix.length);
  return isInviteToken(token) ? token : null;
}

export async function shareInvite(token: string): Promise<void> {
  if (!isInviteToken(token)) throw new Error('Invalid invitation');
  await Share.share({
    message: `${t('달려라 태호군에서 같이 달려요!')}\n${APP_LINK}/${token}`,
  });
}

// Serialize read/modify/write so a late acknowledgement cannot erase a newly opened link.
let writes = Promise.resolve();
function updateQueue(change: (entries: SavedInvite[]) => SavedInvite[]): Promise<SavedInvite[]> {
  const update = writes.then(async () => {
    const raw = await SecureStore.getItemAsync(INVITE_QUEUE);
    const entries: SavedInvite[] = raw ? JSON.parse(raw) : [];
    const next = change(entries);
    if (next !== entries) await SecureStore.setItemAsync(INVITE_QUEUE, JSON.stringify(next));
    return next;
  });
  writes = update.then(
    () => undefined,
    () => undefined,
  );
  return update;
}

export function rememberInvite(token: string, userId: number | null) {
  return updateQueue((entries) =>
    entries.some((item) => item.token === token && item.userId === userId)
      ? entries
      : [...entries, { token, userId }],
  );
}

export async function nextInviteToken(userId: number) {
  const entries = await updateQueue((items) => {
    if (!items.some((item) => item.userId === null)) return items;
    return items.map((item) => (item.userId === null ? { ...item, userId } : item));
  });
  return entries.find((item) => item.userId === userId)?.token;
}

export function forgetInvite(token: string, userId: number) {
  return updateQueue((entries) =>
    entries.filter((item) => item.userId !== userId || item.token !== token),
  );
}

/** Mark the install checked only after a valid invitation is durable. */
export async function saveInstallInvite(userId: number | null) {
  if (Platform.OS !== 'android') return;
  if ((await SecureStore.getItemAsync(REFERRER_CHECKED)) !== null) return;
  const referrer = await getInstallReferrerAsync();
  const token = referrer.startsWith(REFERRER_PREFIX) && referrer.slice(REFERRER_PREFIX.length);
  if (isInviteToken(token)) await rememberInvite(token, userId);
  await SecureStore.setItemAsync(REFERRER_CHECKED, '1');
}
