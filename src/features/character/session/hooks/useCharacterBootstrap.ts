import { useCallback, useEffect, useRef, useState } from 'react';
import type { Item } from '~/features/avatar';
import { useCharacterStore } from '~/stores/character/characterStore';
import { characterService } from '../services/CharacterService';
import { characterSessionController } from '../services/CharacterSessionController';
import type { CharacterReadyEvent } from '~/stores/character/characterStore';
import { useCharacterReadiness, type UseCharacterReadinessOptions } from './useCharacterReadiness';

export type CharacterBootstrapPhase =
  'idle' | 'waiting-ready' | 'waiting-payload' | 'syncing-avatar' | 'done' | 'error';

export type InitialAvatarPayload = { items: Item[]; hairColor?: string } | null;
const AVATAR_SYNC_RETRY_DELAY_MS = 300;
const REATTACH_RESYNC_RETRY_DELAY_MS = 300;
const REATTACH_READY_COOLDOWN_MS = 350;

export interface UseCharacterBootstrapOptions extends UseCharacterReadinessOptions {
  getInitialAvatarPayload?: () => InitialAvatarPayload;
}

export interface UseCharacterBootstrapResult {
  bootstrapPhase: CharacterBootstrapPhase;
  isInitialAvatarSynced: boolean;
  isReady: boolean;
  isAvatarApplied: boolean;
  canSendMessage: boolean;
  isCharacterStarted: boolean;
  handleCharacterReady: (event: CharacterReadyEvent) => void;
  startCharacter: () => void;
  reset: () => void;
}

export const useCharacterBootstrap = (
  options: UseCharacterBootstrapOptions = {},
): UseCharacterBootstrapResult => {
  const { getInitialAvatarPayload = () => null, ...readinessOptions } = options;

  const {
    isReady,
    isAvatarApplied,
    canSendMessage,
    isCharacterStarted,
    handleCharacterReady: baseHandleCharacterReady,
    startCharacter,
    reset,
  } = useCharacterReadiness(readinessOptions);

  const [bootstrapPhase, setBootstrapPhase] = useState<CharacterBootstrapPhase>('idle');
  const [isInitialAvatarSynced, setIsInitialAvatarSynced] = useState(false);
  const [awaitingSupersedingAvatar, setAwaitingSupersedingAvatar] = useState(false);
  const currentAvatarHash = useCharacterStore((state) => state.currentAvatarPayloadHash);
  const appliedAvatarHash = useCharacterStore((state) => state.lastAppliedAvatarHash);
  const avatarReady = useCharacterStore((state) => state.isAvatarReady);
  const failedAvatarHash = useCharacterStore((state) => state.lastFailedAvatarHash);
  const readyEventVersion = useCharacterStore(
    (state) => state.lastCharacterReadyEvent?.version ?? 0,
  );
  const requestIdRef = useRef(0);
  const inFlightRef = useRef(false);
  const hasSyncedSuccessfullyRef = useRef(false);
  const previousCanSendMessageRef = useRef(canSendMessage);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryScheduledRef = useRef(false);
  const reattachRetryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingReattachResyncRef = useRef(false);
  const reattachSyncInFlightRef = useRef(false);
  const lastReattachReadyAtRef = useRef(0);
  const attemptReattachResyncRef = useRef<() => void>(() => {});
  const lastHandledReadyEventVersionRef = useRef(
    useCharacterStore.getState().lastCharacterReadyEvent?.version ?? 0,
  );

  const clearRetrySchedule = useCallback(() => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    retryScheduledRef.current = false;
  }, []);

  const clearReattachRetrySchedule = useCallback(() => {
    if (reattachRetryTimerRef.current) {
      clearTimeout(reattachRetryTimerRef.current);
      reattachRetryTimerRef.current = null;
    }
  }, []);

  const scheduleReattachRetry = useCallback(() => {
    clearReattachRetrySchedule();
    reattachRetryTimerRef.current = setTimeout(() => {
      reattachRetryTimerRef.current = null;
      attemptReattachResyncRef.current();
    }, REATTACH_RESYNC_RETRY_DELAY_MS);
  }, [clearReattachRetrySchedule]);

  const attemptReattachResync = useCallback(() => {
    if (
      !pendingReattachResyncRef.current ||
      reattachSyncInFlightRef.current ||
      !hasSyncedSuccessfullyRef.current ||
      !canSendMessage
    ) {
      return;
    }

    const payload = getInitialAvatarPayload();
    if (!payload) {
      pendingReattachResyncRef.current = false;
      return;
    }

    if (!characterSessionController.shouldSyncAvatarPayload(payload)) {
      clearReattachRetrySchedule();
      pendingReattachResyncRef.current = false;
      return;
    }

    reattachSyncInFlightRef.current = true;

    void characterService
      .syncAvatar(payload.items, payload.hairColor, { waitForReady: false })
      .then((result) => {
        if (
          characterSessionController.computeAvatarPayloadHash(payload) !==
          useCharacterStore.getState().currentAvatarPayloadHash
        ) {
          clearReattachRetrySchedule();
          pendingReattachResyncRef.current = false;
          return;
        }
        if (result === 'failed') {
          console.warn('[useCharacterBootstrap] reattach avatar sync failed, scheduling retry');
          scheduleReattachRetry();
          return;
        }

        clearReattachRetrySchedule();
        pendingReattachResyncRef.current = false;
      })
      .catch((error) => {
        console.warn(
          '[useCharacterBootstrap] reattach avatar sync error, scheduling retry:',
          error,
        );
        scheduleReattachRetry();
      })
      .finally(() => {
        reattachSyncInFlightRef.current = false;
      });
  }, [canSendMessage, clearReattachRetrySchedule, getInitialAvatarPayload, scheduleReattachRetry]);

  const scheduleRetry = useCallback(
    (requestId: number) => {
      clearRetrySchedule();
      retryScheduledRef.current = true;
      retryTimerRef.current = setTimeout(() => {
        if (requestIdRef.current !== requestId) {
          return;
        }
        retryScheduledRef.current = false;
        setBootstrapPhase('waiting-ready');
      }, AVATAR_SYNC_RETRY_DELAY_MS);
    },
    [clearRetrySchedule],
  );

  useEffect(() => {
    attemptReattachResyncRef.current = attemptReattachResync;
  }, [attemptReattachResync]);

  const handleCharacterReady = useCallback(
    (event: CharacterReadyEvent) => {
      if (!hasSyncedSuccessfullyRef.current) {
        setBootstrapPhase('waiting-ready');
      }
      baseHandleCharacterReady(event);

      if (event.type === 'reattach') {
        const now = Date.now();
        if (now - lastReattachReadyAtRef.current < REATTACH_READY_COOLDOWN_MS) {
          return;
        }
        lastReattachReadyAtRef.current = now;
        pendingReattachResyncRef.current = true;
        attemptReattachResyncRef.current();
      }
    },
    [baseHandleCharacterReady],
  );

  useEffect(() => {
    const readyEvent = useCharacterStore.getState().lastCharacterReadyEvent;
    if (!readyEvent || readyEvent.version === lastHandledReadyEventVersionRef.current) {
      return;
    }

    lastHandledReadyEventVersionRef.current = readyEvent.version;

    handleCharacterReady(readyEvent);
  }, [handleCharacterReady, readyEventVersion]);

  const resetBootstrap = useCallback(() => {
    requestIdRef.current += 1;
    inFlightRef.current = false;
    hasSyncedSuccessfullyRef.current = false;
    clearRetrySchedule();
    clearReattachRetrySchedule();
    pendingReattachResyncRef.current = false;
    reattachSyncInFlightRef.current = false;
    lastReattachReadyAtRef.current = 0;
    setIsInitialAvatarSynced(false);
    setAwaitingSupersedingAvatar(false);
    setBootstrapPhase('idle');
    reset();
  }, [clearReattachRetrySchedule, clearRetrySchedule, reset]);

  useEffect(() => {
    const wasCanSendMessage = previousCanSendMessageRef.current;
    previousCanSendMessageRef.current = canSendMessage;

    if (wasCanSendMessage && !canSendMessage) {
      requestIdRef.current += 1;
      inFlightRef.current = false;
      hasSyncedSuccessfullyRef.current = false;
      clearRetrySchedule();
      clearReattachRetrySchedule();
      reattachSyncInFlightRef.current = false;
      lastReattachReadyAtRef.current = 0;
      setIsInitialAvatarSynced(false);
      setBootstrapPhase('waiting-ready');
    }
  }, [canSendMessage, clearReattachRetrySchedule, clearRetrySchedule]);

  useEffect(() => {
    if (!pendingReattachResyncRef.current || !canSendMessage) {
      return;
    }

    attemptReattachResync();
  }, [attemptReattachResync, canSendMessage, getInitialAvatarPayload]);

  useEffect(() => {
    if (
      (awaitingSupersedingAvatar && bootstrapPhase !== 'waiting-ready') ||
      hasSyncedSuccessfullyRef.current ||
      inFlightRef.current ||
      retryScheduledRef.current
    ) {
      return;
    }

    if (!canSendMessage) {
      if (bootstrapPhase !== 'idle') {
        setBootstrapPhase('waiting-ready');
      }
      return;
    }

    const payload = awaitingSupersedingAvatar
      ? characterService.getLatestAvatarPayload()
      : getInitialAvatarPayload();
    if (!payload) {
      setBootstrapPhase('waiting-payload');
      return;
    }

    if (!characterSessionController.shouldSyncAvatarPayload(payload)) {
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

    void characterService
      .syncAvatar(payload.items, payload.hairColor, { waitForReady: false })
      .then((result) => {
        if (requestIdRef.current !== requestId) {
          return;
        }

        if (
          characterSessionController.computeAvatarPayloadHash(payload) !==
          useCharacterStore.getState().currentAvatarPayloadHash
        ) {
          setAwaitingSupersedingAvatar(true);
          return;
        }
        if (result === 'failed') {
          setIsInitialAvatarSynced(false);
          setBootstrapPhase('error');
          scheduleRetry(requestId);
          return;
        }

        clearRetrySchedule();
        hasSyncedSuccessfullyRef.current = true;
        setIsInitialAvatarSynced(true);
        setAwaitingSupersedingAvatar(false);
        setBootstrapPhase('done');
      })
      .catch((error) => {
        if (requestIdRef.current !== requestId) {
          return;
        }
        console.error('[useCharacterBootstrap] initial avatar sync failed:', error);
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
  }, [
    awaitingSupersedingAvatar,
    bootstrapPhase,
    canSendMessage,
    clearRetrySchedule,
    getInitialAvatarPayload,
    scheduleRetry,
  ]);

  useEffect(() => {
    if (!awaitingSupersedingAvatar || !currentAvatarHash) return;
    const applied = avatarReady && currentAvatarHash === appliedAvatarHash;
    if (!applied && currentAvatarHash !== failedAvatarHash) return;
    hasSyncedSuccessfullyRef.current = applied;
    setIsInitialAvatarSynced(applied);
    setBootstrapPhase(applied ? 'done' : 'error');
    if (applied) {
      clearRetrySchedule();
      setAwaitingSupersedingAvatar(false);
    } else {
      scheduleRetry(requestIdRef.current);
    }
  }, [
    appliedAvatarHash,
    awaitingSupersedingAvatar,
    avatarReady,
    clearRetrySchedule,
    currentAvatarHash,
    failedAvatarHash,
    scheduleRetry,
  ]);

  useEffect(() => {
    return () => {
      requestIdRef.current += 1;
      inFlightRef.current = false;
      clearRetrySchedule();
      clearReattachRetrySchedule();
      pendingReattachResyncRef.current = false;
      reattachSyncInFlightRef.current = false;
      lastReattachReadyAtRef.current = 0;
    };
  }, [clearReattachRetrySchedule, clearRetrySchedule]);

  return {
    bootstrapPhase,
    isInitialAvatarSynced,
    isReady,
    isAvatarApplied,
    canSendMessage,
    isCharacterStarted,
    handleCharacterReady,
    startCharacter,
    reset: resetBootstrap,
  };
};
