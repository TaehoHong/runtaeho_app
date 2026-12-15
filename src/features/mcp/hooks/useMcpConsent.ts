import { useEffect, useRef, useState } from 'react';
import { isSessionCurrent, type SessionSnapshot } from '~/features/auth/stores/authStore';
import { useScreenLifetime } from '~/shared/hooks/useScreenLifetime';
import {
  isMcpPairingCode,
  McpConnectionError,
  mcpConnectionApi,
  type McpConsentPreview,
  type McpDecision,
} from '../api/mcpConnectionApi';

type ConsentState =
  | { kind: 'entry'; issue?: 'preview-failed' | 'expired' | 'rate-limited' }
  | { kind: 'preview'; data: McpConsentPreview; issue?: 'decision-failed' }
  | { kind: 'done'; decision: McpDecision };

export function useMcpConsent(snapshot: SessionSnapshot, initialCode: string) {
  const captureLifetime = useScreenLifetime();
  const [code, setCode] = useState(initialCode);
  const [state, setState] = useState<ConsentState>({ kind: 'entry' });
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const expiresAt = state.kind === 'preview' ? Date.parse(state.data.expiresAt) : null;

  useEffect(() => {
    if (expiresAt === null) return;
    const timeout = setTimeout(
      () => setState({ kind: 'entry', issue: 'expired' }),
      Math.max(0, expiresAt - Date.now()),
    );
    return () => clearTimeout(timeout);
  }, [expiresAt]);

  async function completeWork(work: (canShow: () => boolean) => Promise<void>) {
    const isFocused = captureLifetime();
    const canShow = () => isFocused() && isSessionCurrent(snapshot);
    if (running.current || !canShow()) return;
    running.current = true;
    setBusy(true);
    try {
      await work(canShow);
    } finally {
      running.current = false;
      if (isSessionCurrent(snapshot)) setBusy(false);
    }
  }

  function preview() {
    if (!isMcpPairingCode(code)) return;
    return completeWork(async (canShow) => {
      setState({ kind: 'entry' });
      try {
        const data = await mcpConnectionApi.preview(snapshot, code);
        if (canShow()) setState({ kind: 'preview', data });
      } catch (error) {
        if (canShow()) {
          const issue =
            error instanceof McpConnectionError && error.code === 'rate-limited'
              ? 'rate-limited'
              : 'preview-failed';
          setState({ kind: 'entry', issue });
        }
      }
    });
  }

  function decide(decision: McpDecision, onApproved: () => void) {
    if (state.kind !== 'preview' || expiresAt === null) return;
    return completeWork(async (canShow) => {
      if (Date.now() >= expiresAt) {
        setState({ kind: 'entry', issue: 'expired' });
        return;
      }
      try {
        await mcpConnectionApi.decide(snapshot, state.data.request, decision);
        if (isSessionCurrent(snapshot) && decision === 'approve') onApproved();
        if (canShow()) {
          setCode('');
          setState({ kind: 'done', decision });
        }
      } catch {
        if (canShow()) setState({ ...state, issue: 'decision-failed' });
      }
    });
  }

  function updateCode(value: string) {
    setCode(value.replace(/[^0-9]/g, '').slice(0, 8));
    setState({ kind: 'entry' });
  }

  return { code, state, busy, updateCode, preview, decide };
}
