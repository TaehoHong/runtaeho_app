/**
 * useUnityReadiness
 * Unity 준비 상태를 통합 관리하는 Hook
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useUnityStore } from '~/stores/unity/unityStore';
import { getCharacterRuntime, getConfiguredCharacterRuntimeKind } from '~/features/character';
import { unitySessionController } from '../services/UnitySessionController';
import type { UnityReadyEvent } from '../bridge/UnityBridge';

const READY_SYNC_POLL_INTERVAL_MS = 400;

export interface UseUnityReadinessOptions {
  /**
   * 아바타 준비까지 대기할지 여부
   * true: GameObject Ready + Avatar Ready 모두 필요
   * false: GameObject Ready만 필요
   * @default true
   */
  waitForAvatar?: boolean;

  /**
   * 준비 완료 후 실행할 콜백
   */
  onReady?: () => void;

  /**
   * 타임아웃 (ms)
   * 지정 시간 내에 준비되지 않으면 강제로 ready 처리
   * @default undefined (타임아웃 없음)
   */
  timeout?: number;

  /**
   * Unity 시작 지연 시간 (ms)
   * Cold Start 크래시 방지를 위해 Unity 컴포넌트 마운트 지연
   * @default 500
   */
  startDelay?: number;

  /**
   * 자동으로 Unity를 시작할지 여부
   * false로 설정하면 수동으로 startUnity() 호출 필요
   * @default true
   */
  autoStart?: boolean;
}

export interface UseUnityReadinessReturn {
  /**
   * Unity 전체 준비 완료 여부
   * waitForAvatar에 따라 Avatar Ready 포함 여부 결정
   */
  isReady: boolean;

  /**
   * 아바타 적용 완료 여부
   */
  isAvatarApplied: boolean;

  /**
   * 메시지 전송 가능 여부 (GameObject Ready)
   */
  canSendMessage: boolean;

  /**
   * Unity가 시작되었는지 여부
   */
  isUnityStarted: boolean;

  /**
   * UnityView의 onUnityReady에 전달할 핸들러
   * ★ 타입 개선: UnityReadyEvent 사용
   */
  handleUnityReady: (event: UnityReadyEvent) => void;

  /**
   * Unity 수동 시작 (autoStart: false일 때 사용)
   */
  startUnity: () => void;

  /**
   * 상태 리셋 함수
   */
  reset: () => void;
}

/**
 * Unity 준비 상태 통합 관리 Hook
 *
 * @example
 * // 기본 사용 (아바타 준비까지 대기)
 * const { isReady, handleUnityReady } = useUnityReadiness({
 *   onReady: () => console.log('Unity 완전 준비!'),
 * });
 *
 * @example
 * // GameObject만 준비되면 OK (아바타 로딩 안 기다림)
 * const { isReady, handleUnityReady } = useUnityReadiness({
 *   waitForAvatar: false,
 * });
 *
 * @example
 * // 수동 시작
 * const { isReady, startUnity, handleUnityReady } = useUnityReadiness({
 *   autoStart: false,
 * });
 * // 특정 조건에서 수동으로 시작
 * useEffect(() => {
 *   if (someCondition) startUnity();
 * }, [someCondition, startUnity]);
 */
export const useUnityReadiness = (
  options: UseUnityReadinessOptions = {}
): UseUnityReadinessReturn => {
  const {
    waitForAvatar = true,
    onReady,
    timeout,
    startDelay = 500,
    autoStart = true,
  } = options;

  // Store 상태 구독
  const isGameObjectReady = useUnityStore((state) => state.isGameObjectReady);
  const isAvatarReady = useUnityStore((state) => state.isAvatarReady);
  const error = useUnityStore((state) => state.error);
  const isJsCharacterRuntime = getConfiguredCharacterRuntimeKind() === 'js-skia';

  // Store 액션
  const resetReadyStates = useUnityStore((state) => state.resetReadyStates);
  const setAvatarReady = useUnityStore((state) => state.setAvatarReady);
  const setGameObjectReady = useUnityStore((state) => state.setGameObjectReady);
  const setSurfaceVisible = useUnityStore((state) => state.setSurfaceVisible);

  // 로컬 상태 (Unity 시작 여부만 로컬로 관리)
  const [isUnityStarted, setIsUnityStarted] = useState(false);
  const hasCalledOnReadyRef = useRef(false);
  const startDelayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startRequestedRef = useRef(false);
  const waitRequestIdRef = useRef(0);
  const readySyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const readySyncInFlightRef = useRef(false);

  // 준비 완료 판단
  const isFullyReady = isGameObjectReady && isAvatarReady && !error;
  const canSendMessage = isGameObjectReady && !error;
  const isReady = waitForAvatar ? isFullyReady : canSendMessage;
  const previousCanSendMessageRef = useRef(canSendMessage);

  /**
   * Unity 시작 함수
   */
  const startUnity = useCallback(() => {
    if (isUnityStarted) return;

    if (isJsCharacterRuntime) {
      startRequestedRef.current = true;
      setGameObjectReady(true);
      setAvatarReady(true);
      setSurfaceVisible(true);
      unitySessionController.markMessageChannelReady('startUnity:js_skia_ready');
      setIsUnityStarted(true);
      return;
    }

    if (canSendMessage) {
      startRequestedRef.current = true;
      unitySessionController.markMessageChannelReady('startUnity:already_ready');
      setIsUnityStarted(true);
      return;
    }

    if (startRequestedRef.current) {
      return;
    }

    startRequestedRef.current = true;
    unitySessionController.markBooting('startUnity:scheduled');

    startDelayTimerRef.current = setTimeout(() => {
      setIsUnityStarted(true);
      startDelayTimerRef.current = null;
    }, startDelay);
  }, [
    canSendMessage,
    isJsCharacterRuntime,
    isUnityStarted,
    setAvatarReady,
    setGameObjectReady,
    setSurfaceVisible,
    startDelay,
  ]);

  /**
   * 상태 리셋
   */
  const reset = useCallback(() => {
    hasCalledOnReadyRef.current = false;
    resetReadyStates();
  }, [resetReadyStates]);

  /**
   * UnityView onUnityReady 핸들러
   * Service 오케스트레이터로 ready 대기 로직 위임
   */
  const handleUnityReady = useCallback(
    (_event: UnityReadyEvent) => {
      const requestId = waitRequestIdRef.current + 1;
      waitRequestIdRef.current = requestId;

      void getCharacterRuntime()
        .waitForReady({
          waitForAvatar,
          ...(typeof timeout === 'number' ? { timeoutMs: timeout } : {}),
          forceReadyOnTimeout: true,
        })
        .then((result) => {
          // 최신 요청만 반영
          if (requestId !== waitRequestIdRef.current) {
            return;
          }
          if (result.timedOut) {
            console.warn(`[useUnityReadiness] waitForReady timed out (waitForAvatar=${waitForAvatar})`);
          }
        })
        .catch((waitError) => {
          console.error('[useUnityReadiness] waitForReady failed:', waitError);
        });
    },
    [timeout, waitForAvatar]
  );

  useEffect(() => {
    if (autoStart) {
      startUnity();
    }
  }, [autoStart, startUnity]);

  useEffect(() => {
    const wasCanSendMessage = previousCanSendMessageRef.current;
    previousCanSendMessageRef.current = canSendMessage;

    if (canSendMessage && isUnityStarted) {
      unitySessionController.markMessageChannelReady('canSendMessage:true');
      return;
    }

    if (wasCanSendMessage && !canSendMessage) {
      unitySessionController.markMessageChannelLost('canSendMessage:false');
    }
  }, [canSendMessage, isUnityStarted]);

  useEffect(() => {
    if (!canSendMessage || isUnityStarted || !startRequestedRef.current) {
      return;
    }

    if (startDelayTimerRef.current) {
      clearTimeout(startDelayTimerRef.current);
      startDelayTimerRef.current = null;
    }

    unitySessionController.markMessageChannelReady('startUnity:ready_before_delay');
    setIsUnityStarted(true);
  }, [canSendMessage, isUnityStarted]);

  /**
   * Ready 복구 폴링 (self-heal)
   * onUnityReady 이벤트 순서가 어긋난 경우 Pull 방식으로 상태 복구
   */
  useEffect(() => {
    if (!isUnityStarted || canSendMessage) {
      if (readySyncTimerRef.current) {
        clearTimeout(readySyncTimerRef.current);
        readySyncTimerRef.current = null;
      }
      readySyncInFlightRef.current = false;
      return;
    }

    let cancelled = false;

    const pollReady = async () => {
      if (cancelled || readySyncInFlightRef.current) {
        return;
      }

      readySyncInFlightRef.current = true;
      try {
        await getCharacterRuntime().syncReady();
      } catch (error) {
        console.error('[useUnityReadiness] syncReady poll failed:', error);
      } finally {
        readySyncInFlightRef.current = false;
        if (cancelled || useUnityStore.getState().isGameObjectReady) {
          return;
        }
        readySyncTimerRef.current = setTimeout(() => {
          void pollReady();
        }, READY_SYNC_POLL_INTERVAL_MS);
      }
    };

    void pollReady();

    return () => {
      cancelled = true;
      if (readySyncTimerRef.current) {
        clearTimeout(readySyncTimerRef.current);
        readySyncTimerRef.current = null;
      }
      readySyncInFlightRef.current = false;
    };
  }, [canSendMessage, isUnityStarted]);

  /**
   * onReady 콜백 실행
   */
  useEffect(() => {
    if (isReady && onReady && !hasCalledOnReadyRef.current) {
      hasCalledOnReadyRef.current = true;

      onReady();
    }
  }, [isReady, onReady]);

  /**
   * 언마운트 시 정리
   */
  useEffect(() => {
    return () => {
      if (startDelayTimerRef.current) {
        clearTimeout(startDelayTimerRef.current);
        startDelayTimerRef.current = null;
      }
      if (readySyncTimerRef.current) {
        clearTimeout(readySyncTimerRef.current);
        readySyncTimerRef.current = null;
      }
      startRequestedRef.current = false;
      readySyncInFlightRef.current = false;
    };
  }, []);

  return {
    isReady,
    isAvatarApplied: isAvatarReady,
    canSendMessage,
    isUnityStarted,
    handleUnityReady,
    startUnity,
    reset,
  };
};
