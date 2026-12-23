import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useContext, useEffect, useRef, useState } from 'react';
import { isSessionCurrent } from '~/features/auth/stores/authStore';
import { AuthRouteContext } from '~/providers/AuthProvider';
import { useAppStore } from '~/stores/app/appStore';
import { parseInviteLink, readInstallInvite } from './services/friendInvite';

/** 화면이 준비되기 전에 연 초대를 기억했다가 로그인 후 한 번 연다. 이후 링크는 Expo Router가 연다. */
export function FriendInviteLinkHandler() {
  const route = useContext(AuthRouteContext);
  const session = useAppStore((state) => state.authenticatedNavigationSession);
  const [code, setCode] = useState<string | null>(null);
  const ready = useRef(false);

  useEffect(() => {
    ready.current = route === 'app';
  }, [route]);

  useEffect(() => {
    let active = true;
    const subscription = Linking.addEventListener('url', ({ url }) => {
      const invite = parseInviteLink(url);
      // 소셜 로그인도 링크로 앱에 돌아온다. 기다리는 초대를 지우지 않는다.
      if (!invite) return;
      active = false;
      setCode(ready.current ? null : invite);
    });
    void Linking.getInitialURL().then(
      async (url) => {
        const invite = url === null ? await readInstallInvite() : parseInviteLink(url);
        if (active) setCode(invite);
      },
      () => undefined,
    );
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (!code || route !== 'app' || !session || !isSessionCurrent(session)) return;
    setCode(null);
    router.push({ pathname: '/user/friends', params: { invite: code } });
  }, [code, route, session]);

  return null;
}
