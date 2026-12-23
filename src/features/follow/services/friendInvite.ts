import { getInstallReferrerAsync } from 'expo-application';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { Platform, Share } from 'react-native';
import { t } from '~/i18n';
import { APP_LINK } from '~/shared/constants/app';

const REFERRER_CHECKED = 'friend-invite-referrer-checked';
const REFERRER_PREFIX = 'friend_invite=';

export function toInviteCode(value: unknown): string | null {
  return typeof value === 'string' && /^[a-z0-9]{10}$/.test(value) ? value : null;
}

/** 초대 페이지가 여는 `<앱 스킴>://user/friends?invite=<친구 코드>`만 받는다. */
export function parseInviteLink(url: string): string | null {
  const prefix = `${String(Constants.expoConfig?.scheme)}://user/friends?invite=`;
  return url.startsWith(prefix) ? toInviteCode(url.slice(prefix.length)) : null;
}

export async function shareInvite(ownCode: string): Promise<void> {
  await Share.share({
    message: `${t('달려라 태호군에서 같이 달려요!')}\n${APP_LINK}/${ownCode.toLowerCase()}`,
  });
}

/** Android는 스토어를 거쳐 설치해도 초대를 이어간다. 설치마다 한 번만 읽는다. */
export async function readInstallInvite(): Promise<string | null> {
  if (Platform.OS !== 'android') return null;
  try {
    if ((await SecureStore.getItemAsync(REFERRER_CHECKED)) !== null) return null;
    const referrer = await getInstallReferrerAsync();
    await SecureStore.setItemAsync(REFERRER_CHECKED, '1');
    return referrer.startsWith(REFERRER_PREFIX)
      ? toInviteCode(referrer.slice(REFERRER_PREFIX.length))
      : null;
  } catch {
    return null;
  }
}
