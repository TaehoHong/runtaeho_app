import { useCallback, useEffect, useRef, useState } from 'react';
import type { Item } from '~/features/avatar';
import { getCharacterRuntime } from '~/features/character/runtime/characterRuntimeAccessor';

export type CharacterBootstrapPhase =
  'idle' | 'waiting-ready' | 'waiting-payload' | 'syncing-avatar' | 'done' | 'error';

export interface CharacterReadyEvent {
  nativeEvent?: {
    ready?: boolean;
    message?: string;
    type?: string;
    timestamp?: string;
    target?: number;
  };
}

export type InitialCharacterPayload = { items: Item[]; hairColor?: string } | null;

export interface UseCharacterRuntimeBootstrapOptions {
  waitForAvatar?: boolean;
  onReady?: () => void;
  timeout?: number;
  startDelay?: number;
  autoStart?: boolean;
  getInitialAvatarPayload?: () => InitialCharacterPayload;
}

export interface UseCharacterRuntimeBootstrapResult {
  bootstrapPhase: CharacterBootstrapPhase;
  isInitialAvatarSynced: boolean;
  isReady: boolean;
  isAvatarApplied: boolean;
  canSendMessage: boolean;
  isCharacterStarted: boolean;
  handleCharacterReady: (event: CharacterReadyEvent) => void;
  startCharacterRuntime: () => void;
  reset: () => void;
}

const AVATAR_SYNC_RETRY_DELAY_MS = 300;
const REATTACH_READY_COOLDOWN_MS = 350;

const computeAvatarPayloadHash = (payload: InitialCharacterPayload): string | null => {
  if (!payload) {
    return null;
  }

  const itemIds = payload.items.map((item) => item.id).sort((left, right) => left - right);

  if (itemIds.length === 0 && !payload.hairColor) {
    return null;
  }

  return JSON.stringify({
    itemIds,
    hairColor: payload.hairColor ?? '',
  });
};

export const useCharacterRuntimeBootstrap = (
  options: UseCharacterRuntimeBootstrapOptions = {},
): UseCharacterRuntimeBootstrapResult => {
  const {
    getInitialAvatarPayload = () => null,
    waitForAvatar = true,
    onReady,
    timeout,
    startDelay = 500,
    autoStart = true,
  } = options;

  const [bootstrapPhase, setBootstrapPhase] = useState<CharacterBootstrapPhase>('idle');
  const [isInitialAvatarSynced, setIsInitialAvatarSynced] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [isAvatarApplied, setIsAvatarApplied] = useState(false);
  const [canSendMessage, setCanSendMessage] = useState(false);
  const [isCharacterStarted, setIsCharacterStarted] = useState(false);

  const requestIdRef = useRef(0);
  const readyRequestIdRef = useRef(0);
  const inFlightRef = useRef(false);
  const hasSyncedSuccessfullyRef = useRef(false);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryScheduledRef = useRef(false);
  const startDelayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startRequestedRef = useRef(false);
  const hasCalledOnReadyRef = useRef(false);
  const lastAppliedAvatarHashRef = useRef<string | null>(null);
  const lastReattachReadyAtRef = useRef(0);
  const onReadyRef = useRef(onReady);

  useEffect(() => {
    onReadyRef.current = onReady;
  }, [onReady]);

  const clearRetrySchedule = useCallback(() => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    retryScheduledRef.current = false;
  }, []);

  const clearStartDelay = useCallback(() => {
    if (startDelayTimerRef.current) {
      clearTimeout(startDelayTimerRef.current);
      startDelayTimerRef.current = null;
    }
  }, []);

  const markReady = useCallback(() => {
    setCanSendMessage(true);
    setIsReady(true);
    setIsAvatarApplied(true);

    if (!hasCalledOnReadyRef.current) {
      hasCalledOnReadyRef.current = true;
      onReadyRef.current?.();
    }
  }, []);

  const waitForRuntimeReady = useCallback(
    (readyRequestId: number) => {
      setBootstrapPhase((phase) => (phase === 'idle' ? 'waiting-ready' : phase));

      void getCharacterRuntime()
        .waitForReady({
          waitForAvatar,
          ...(typeof timeout === 'number' ? { timeoutMs: timeout } : {}),
          forceReadyOnTimeout: true,
        })
        .then((result) => {
          if (readyRequestIdRef.current !== readyRequestId) {
            return;
          }

          if (!result.ready && !result.timedOut) {
            setCanSendMessage(false);
            setIsReady(false);
            setIsAvatarApplied(false);
            setBootstrapPhase('waiting-ready');
            return;
          }

          markReady();
        })
        .catch((error) => {
          if (readyRequestIdRef.current !== readyRequestId) {
            return;
          }

          console.error('[useCharacterRuntimeBootstrap] waitForReady failed:', error);
          setCanSendMessage(false);
          setIsReady(false);
          setIsAvatarApplied(false);
          setBootstrapPhase('error');
        });
    },
    [markReady, timeout, waitForAvatar],
  );

  const startCharacterRuntime = useCallback(() => {
    if (startRequestedRef.current) {
      return;
    }

    startRequestedRef.current = true;

    const start = () => {
      startDelayTimerRef.current = null;
      setIsCharacterStarted(true);
      setBootstrapPhase('waiting-ready');
      const readyRequestId = readyRequestIdRef.current + 1;
      readyRequestIdRef.current = readyRequestId;
      waitForRuntimeReady(readyRequestId);
    };

    if (startDelay > 0) {
      startDelayTimerRef.current = setTimeout(start, startDelay);
      return;
    }

    start();
  }, [startDelay, waitForRuntimeReady]);

  const scheduleRetry = useCallback(
    (requestId: number) => {
      clearRetrySchedule();
      retryScheduledRef.current = true;
      retryTimerRef.current = setTimeout(() => {
        if (requestIdRef.current !== requestId) {
          return;
        }

        retryScheduledRef.current = false;
        inFlightRef.current = false;
        setBootstrapPhase('waiting-ready');
      }, AVATAR_SYNC_RETRY_DELAY_MS);
    },
    [clearRetrySchedule],
  );

  const reset = useCallback(() => {
    requestIdRef.current += 1;
    readyRequestIdRef.current += 1;
    inFlightRef.current = false;
    hasSyncedSuccessfullyRef.current = false;
    startRequestedRef.current = false;
    hasCalledOnReadyRef.current = false;
    lastAppliedAvatarHashRef.current = null;
    lastReattachReadyAtRef.current = 0;
    clearRetrySchedule();
    clearStartDelay();
    setBootstrapPhase('idle');
    setIsInitialAvatarSynced(false);
    setIsReady(false);
    setIsAvatarApplied(false);
    setCanSendMessage(false);
    setIsCharacterStarted(false);
  }, [clearRetrySchedule, clearStartDelay]);

  const handleCharacterReady = useCallback(
    (event: CharacterReadyEvent) => {
      const readyRequestId = readyRequestIdRef.current + 1;
      readyRequestIdRef.current = readyRequestId;
      waitForRuntimeReady(readyRequestId);

      if (event.nativeEvent?.type !== 'reattach') {
        return;
      }

      const now = Date.now();
      if (now - lastReattachReadyAtRef.current < REATTACH_READY_COOLDOWN_MS) {
        return;
      }

      lastReattachReadyAtRef.current = now;
      requestIdRef.current += 1;
      inFlightRef.current = false;
      hasSyncedSuccessfullyRef.current = false;
      setIsInitialAvatarSynced(false);
      setBootstrapPhase('waiting-ready');
    },
    [waitForRuntimeReady],
  );

  useEffect(() => {
    if (autoStart) {
      startCharacterRuntime();
    }
  }, [autoStart, startCharacterRuntime]);

  useEffect(() => {
    if (
      !canSendMessage ||
      hasSyncedSuccessfullyRef.current ||
      inFlightRef.current ||
      retryScheduledRef.current
    ) {
      return;
    }

    const payload = getInitialAvatarPayload();
    if (!payload) {
      setBootstrapPhase('waiting-payload');
      return;
    }

    const payloadHash = computeAvatarPayloadHash(payload);
    if (payloadHash === lastAppliedAvatarHashRef.current) {
      clearRetrySchedule();
      hasSyncedSuccessfullyRef.current = true;
      setIsInitialAvatarSynced(true);
      setBootstrapPhase('done');
      return;
    }

    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    inFlightRef.current = true;
    setBootstrapPhase('syncing-avatar');

    void getCharacterRuntime()
      .syncAvatar(payload.items, payload.hairColor, { waitForReady: false })
      .then((result) => {
        if (requestIdRef.current !== requestId) {
          return;
        }

        if (result === 'failed') {
          setIsInitialAvatarSynced(false);
          setBootstrapPhase('error');
          scheduleRetry(requestId);
          return;
        }

        clearRetrySchedule();
        lastAppliedAvatarHashRef.current = payloadHash;
        hasSyncedSuccessfullyRef.current = true;
        setIsInitialAvatarSynced(true);
        setBootstrapPhase('done');
      })
      .catch((error) => {
        if (requestIdRef.current !== requestId) {
          return;
        }

        console.error('[useCharacterRuntimeBootstrap] initial avatar sync failed:', error);
        setIsInitialAvatarSynced(false);
        setBootstrapPhase('error');
        scheduleRetry(requestId);
      })
      .finally(() => {
        if (requestIdRef.current !== requestId) {
          return;
        }
        inFlightRef.current = false;
      });
  }, [bootstrapPhase, canSendMessage, clearRetrySchedule, getInitialAvatarPayload, scheduleRetry]);

  useEffect(() => {
    return () => {
      requestIdRef.current += 1;
      readyRequestIdRef.current += 1;
      inFlightRef.current = false;
      clearRetrySchedule();
      clearStartDelay();
    };
  }, [clearRetrySchedule, clearStartDelay]);

  return {
    bootstrapPhase,
    isInitialAvatarSynced,
    isReady,
    isAvatarApplied,
    canSendMessage,
    isCharacterStarted,
    handleCharacterReady,
    startCharacterRuntime,
    reset,
  };
};
