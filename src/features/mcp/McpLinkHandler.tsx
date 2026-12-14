import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useContext, useEffect, useRef, useState } from 'react';
import { isSessionCurrent, type SessionSnapshot } from '~/features/auth/stores/authStore';
import { AuthRouteContext } from '~/providers/AuthProvider';
import { useAppStore } from '~/stores/app/appStore';
import { isMcpPairingCode, mcpConnectionApi } from './api/mcpConnectionApi';
import { canResumeMcpInstall, getMcpPairingScheme } from './mcpAppProfile';
import { readFirstMcpInstallId } from './mcpInstallReferrer';

const maxWaitMs = 5 * 60_000;
type PendingPairing = ({ code: string } | { installId: string }) & { expiresAt: number };

export function McpLinkHandler() {
  const route = useContext(AuthRouteContext);
  const navigationSession = useAppStore((state) => state.authenticatedNavigationSession);
  const generation = navigationSession?.generation;
  const userId = navigationSession?.userId;
  const [pending, setPending] = useState<PendingPairing | null>(null);
  const initialLink = useRef<{
    url: Promise<string | null>;
    installId: Promise<string | null> | null;
    expiresAt: number;
  } | null>(null);
  const canReplay = useRef(true);
  const installStarted = useRef(false);
  const firstReadySession = useRef<SessionSnapshot | null>(null);

  useEffect(() => {
    const scheme = getMcpPairingScheme();
    if (!scheme || !canReplay.current) return;
    const pairingLink = `${scheme}://user/mcp-connection?code=`;

    if (!initialLink.current) {
      const url = Linking.getInitialURL();
      const expiresAt = Date.now() + maxWaitMs;
      const installId = canResumeMcpInstall()
        ? readFirstMcpInstallId(url, () => canReplay.current && Date.now() < expiresAt)
        : null;
      initialLink.current = { url, installId, expiresAt };
    }
    const { url, installId, expiresAt } = initialLink.current;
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
      async (initialUrl) => {
        if (!active || !canReplay.current) return;
        const fromInstall = initialUrl === null ? await installId : null;
        if (!active || !canReplay.current) return;
        initialLink.current = null;
        const code = initialUrl?.startsWith(pairingLink)
          ? initialUrl.slice(pairingLink.length)
          : null;
        if (Date.now() < expiresAt && isMcpPairingCode(code)) setPending({ code, expiresAt });
        else if (Date.now() < expiresAt && fromInstall)
          setPending({ installId: fromInstall, expiresAt });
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
    if (!canReplay.current || route !== 'app' || generation === undefined || userId == null) {
      return;
    }
    const snapshot = { generation, userId };
    if (!isSessionCurrent(snapshot)) return;
    firstReadySession.current ??= snapshot;
    if (
      firstReadySession.current.generation !== generation ||
      firstReadySession.current.userId !== userId
    ) {
      canReplay.current = false;
      initialLink.current = null;
      setPending(null);
      return;
    }
    if (!pending || Date.now() >= pending.expiresAt) return;

    const { expiresAt } = pending;

    function finish(code?: string) {
      if (!canReplay.current) return;
      canReplay.current = false;
      setPending(null);
      const current = useAppStore.getState().authenticatedNavigationSession;
      if (
        code &&
        Date.now() < expiresAt &&
        current?.generation === generation &&
        current?.userId === userId &&
        isSessionCurrent(snapshot)
      ) {
        router.push({ pathname: '/user/mcp-connection', params: { code } });
      }
    }

    if ('code' in pending) {
      finish(pending.code);
      return;
    }
    if (installStarted.current) return;
    installStarted.current = true;
    const request = new AbortController();
    void mcpConnectionApi.resumeInstall(snapshot, pending.installId, request.signal).then(
      (code) => finish(request.signal.aborted ? undefined : code),
      () => finish(),
    );
    return () => request.abort();
  }, [generation, pending, route, userId]);

  return null;
}
