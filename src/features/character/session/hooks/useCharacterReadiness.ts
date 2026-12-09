/**
 * useCharacterReadiness
 * 캐릭터 준비 상태를 통합 관리하는 Hook
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useCharacterStore } from '~/stores/character/characterStore';
import { characterService } from '~/features/character/session/services/CharacterService';
import { characterSessionController } from '../services/CharacterSessionController';
import type { CharacterReadyEvent } from '~/stores/character/characterStore';

const READY_SYNC_POLL_INTERVAL_MS = 400;

export interface UseCharacterReadinessOptions {
  /**
   * 아바타 준비까지 대기할지 여부
   * true: Renderer Ready + Avatar Ready 모두 필요
   * false: Renderer Ready만 필요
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
   * 캐릭터 시작 지연 시간 (ms)
   * Cold Start 크래시 방지를 위해 캐릭터 컴포넌트 마운트 지연
   * @default 500
   */
  startDelay?: number;

  /**
   * 자동으로 캐릭터를 시작할지 여부
   * false로 설정하면 수동으로 startCharacter() 호출 필요
   * @default true
   */
  autoStart?: boolean;
}

export interface UseCharacterReadinessReturn {
  /**
   * 캐릭터 전체 준비 완료 여부
   * waitForAvatar에 따라 Avatar Ready 포함 여부 결정
   */
  isReady: boolean;

  /**
   * 아바타 적용 완료 여부
   */
  isAvatarApplied: boolean;

  /**
   * 메시지 전송 가능 여부 (Renderer Ready)
   */
  canSendMessage: boolean;

  /**
   * 캐릭터가 시작되었는지 여부
   */
  isCharacterStarted: boolean;

  /**
   * CharacterView의 onCharacterReady에 전달할 핸들러
   * ★ 타입 개선: CharacterReadyEvent 사용
   */
  handleCharacterReady: (event: CharacterReadyEvent) => void;

  /**
   * 캐릭터 수동 시작 (autoStart: false일 때 사용)
   */
  startCharacter: () => void;

  /**
   * 상태 리셋 함수
   */
  reset: () => void;
}

/**
 * 캐릭터 준비 상태 통합 관리 Hook
 *
 * @example
 * // 기본 사용 (아바타 준비까지 대기)
 * const { isReady, handleCharacterReady } = useCharacterReadiness({
 *   onReady: () => console.log('캐릭터 완전 준비!'),
 * });
 *
 * @example
 * // Renderer만 준비되면 OK (아바타 로딩 안 기다림)
 * const { isReady, handleCharacterReady } = useCharacterReadiness({
 *   waitForAvatar: false,
 * });
 *
 * @example
 * // 수동 시작
 * const { isReady, startCharacter, handleCharacterReady } = useCharacterReadiness({
 *   autoStart: false,
 * });
 * // 특정 조건에서 수동으로 시작
 * useEffect(() => {
 *   if (someCondition) startCharacter();
 * }, [someCondition, startCharacter]);
 */
export const useCharacterReadiness = (
  options: UseCharacterReadinessOptions = {},
): UseCharacterReadinessReturn => {
  const { waitForAvatar = true, onReady, timeout, startDelay = 500, autoStart = true } = options;

  // Store 상태 구독
  const isRendererReady = useCharacterStore((state) => state.isRendererReady);
  const isAvatarReady = useCharacterStore((state) => state.isAvatarReady);
  const error = useCharacterStore((state) => state.error);

  // Store 액션
  const resetReadyStates = useCharacterStore((state) => state.resetReadyStates);

  // 로컬 상태 (캐릭터 시작 여부만 로컬로 관리)
  const [isCharacterStarted, setIsCharacterStarted] = useState(false);
  const hasCalledOnReadyRef = useRef(false);
  const startDelayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startRequestedRef = useRef(false);
  const waitRequestIdRef = useRef(0);
  const readySyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const readySyncInFlightRef = useRef(false);

  // 준비 완료 판단
  const isFullyReady = isRendererReady && isAvatarReady && !error;
  const canSendMessage = isRendererReady && !error;
  const isReady = waitForAvatar ? isFullyReady : canSendMessage;
  const previousCanSendMessageRef = useRef(canSendMessage);

  /**
   * 캐릭터 시작 함수
   */
  const startCharacter = useCallback(() => {
    if (isCharacterStarted) return;

    if (canSendMessage) {
      startRequestedRef.current = true;
      characterSessionController.markMessageChannelReady('startCharacter:already_ready');
      setIsCharacterStarted(true);
      return;
    }

    if (startRequestedRef.current) {
      return;
    }

    startRequestedRef.current = true;
    characterSessionController.markBooting('startCharacter:scheduled');

    startDelayTimerRef.current = setTimeout(() => {
      setIsCharacterStarted(true);
      startDelayTimerRef.current = null;
    }, startDelay);
  }, [canSendMessage, startDelay, isCharacterStarted]);

  /**
   * 상태 리셋
   */
  const reset = useCallback(() => {
    hasCalledOnReadyRef.current = false;
    resetReadyStates();
  }, [resetReadyStates]);

  /**
   * CharacterView onCharacterReady 핸들러
   * Service 오케스트레이터로 ready 대기 로직 위임
   */
  const handleCharacterReady = useCallback(
    (_event: CharacterReadyEvent) => {
      const requestId = waitRequestIdRef.current + 1;
      waitRequestIdRef.current = requestId;

      void characterService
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
            console.warn(
              `[useCharacterReadiness] waitForReady timed out (waitForAvatar=${waitForAvatar})`,
            );
          }
        })
        .catch((waitError) => {
          console.error('[useCharacterReadiness] waitForReady failed:', waitError);
        });
    },
    [timeout, waitForAvatar],
  );

  useEffect(() => {
    if (autoStart) {
      startCharacter();
    }
  }, [autoStart, startCharacter]);

  useEffect(() => {
    const wasCanSendMessage = previousCanSendMessageRef.current;
    previousCanSendMessageRef.current = canSendMessage;

    if (canSendMessage && isCharacterStarted) {
      characterSessionController.markMessageChannelReady('canSendMessage:true');
      return;
    }

    if (wasCanSendMessage && !canSendMessage) {
      characterSessionController.markMessageChannelLost('canSendMessage:false');
    }
  }, [canSendMessage, isCharacterStarted]);

  useEffect(() => {
    if (!canSendMessage || isCharacterStarted || !startRequestedRef.current) {
      return;
    }

    if (startDelayTimerRef.current) {
      clearTimeout(startDelayTimerRef.current);
      startDelayTimerRef.current = null;
    }

    characterSessionController.markMessageChannelReady('startCharacter:ready_before_delay');
    setIsCharacterStarted(true);
  }, [canSendMessage, isCharacterStarted]);

  /**
   * Ready 복구 폴링 (self-heal)
   * onCharacterReady 이벤트 순서가 어긋난 경우 Pull 방식으로 상태 복구
   */
  useEffect(() => {
    if (!isCharacterStarted || canSendMessage) {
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
        await characterService.syncReady();
      } catch (error) {
        console.error('[useCharacterReadiness] syncReady poll failed:', error);
      } finally {
        readySyncInFlightRef.current = false;
        if (cancelled || useCharacterStore.getState().isRendererReady) {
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
  }, [canSendMessage, isCharacterStarted]);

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
    isCharacterStarted,
    handleCharacterReady,
    startCharacter,
    reset,
  };
};
