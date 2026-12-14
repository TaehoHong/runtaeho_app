import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useContext, useEffect, useRef, useState } from 'react';
import { isSessionCurrent } from '~/features/auth/stores/authStore';
import { AuthRouteContext } from '~/providers/AuthProvider';
import { useAppStore } from '~/stores/app/appStore';
import { isMcpPairingCode } from './api/mcpConnectionApi';
import { getMcpPairingScheme } from './mcpAppProfile';

const maxWaitMs = 5 * 60_000;

export function McpLinkHandler() {
  const route = useContext(AuthRouteContext);
  const navigationSession = useAppStore((state) => state.authenticatedNavigationSession);
  const [pending, setPending] = useState<{ code: string; expiresAt: number } | null>(null);
  const initialLink = useRef<{ url: Promise<string | null>; expiresAt: number } | null>(null);
  const canReplay = useRef(true);

  useEffect(() => {
    const scheme = getMcpPairingScheme();
    if (!scheme || !canReplay.current) return;
    const pairingLink = `${scheme}://user/mcp-connection?code=`;

    initialLink.current ??= { url: Linking.getInitialURL(), expiresAt: Date.now() + maxWaitMs };
    const { url, expiresAt } = initialLink.current;
    let active = true;
    const discardInitialLink = () => {
      if (!canReplay.current) return;
      canReplay.current = false;
      initialLink.current = null;
      setPending(null);
    };

    // A newer URL belongs to Expo Router and supersedes pending startup navigation.
    const subscription = Linking.addEventListener('url', discardInitialLink);
    const expiry = setTimeout(discardInitialLink, Math.max(0, expiresAt - Date.now()));
    void url.then(
      (initialUrl) => {
        if (!active || !canReplay.current) return;
        initialLink.current = null;
        const code = initialUrl?.startsWith(pairingLink)
          ? initialUrl.slice(pairingLink.length)
          : null;
        if (Date.now() < expiresAt && isMcpPairingCode(code)) setPending({ code, expiresAt });
        else discardInitialLink();
      },
      () => {
        if (active) discardInitialLink();
      },
    );

    return () => {
      active = false;
      subscription.remove();
      clearTimeout(expiry);
    };
  }, []);

  useEffect(() => {
    if (
      !pending ||
      !canReplay.current ||
      Date.now() >= pending.expiresAt ||
      route !== 'app' ||
      !navigationSession ||
      navigationSession.userId === null ||
      !isSessionCurrent(navigationSession)
    )
      return;

    canReplay.current = false;
    setPending(null);
    router.push({ pathname: '/user/mcp-connection', params: { code: pending.code } });
  }, [navigationSession, pending, route]);

  return null;
}
