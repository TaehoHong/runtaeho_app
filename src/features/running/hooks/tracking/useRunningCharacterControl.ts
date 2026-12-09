/**
 * useRunningCharacterControl Hook
 *
 * 캐릭터 속도 제어를 담당하는 hook
 * iOS CharacterService 연동
 *
 * 책임:
 * - 러닝 상태에 따른 캐릭터 속도 제어
 * - Character Ready 상태 처리
 */

import { useEffect } from 'react';
import { characterService } from '../../../character/session/services/CharacterService';
import { RunningState } from '~/stores/app/appStore';
import type { UseRunningCharacterControlProps, UseRunningCharacterControlReturn } from './types';

export const useRunningCharacterControl = ({
  isCharacterReady,
  runningState,
  speed,
}: UseRunningCharacterControlProps): UseRunningCharacterControlReturn => {
  /**
   * 러닝 상태에 따라 캐릭터 속도 제어
   */
  useEffect(() => {
    console.log('[useRunningCharacterControl] isCharacterReady:', isCharacterReady);

    if (!isCharacterReady) return;
    if (runningState === RunningState.Running) {
      void characterService.setCharacterSpeed(speed);
      return;
    }

    void characterService.stopCharacter();
  }, [isCharacterReady, runningState, speed]);

  // 이 hook은 순수하게 reactive하며, 외부로 노출하는 action이 없음
  return {};
};
