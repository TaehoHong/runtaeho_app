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

import { useEffect, useRef } from 'react';
import { MOTIONS } from '~/features/character/runtime/CharacterMotion';
import { characterService } from '../../../character/session/services/CharacterService';
import { RunningState } from '~/stores/app/appStore';
import type { UseRunningCharacterControlProps, UseRunningCharacterControlReturn } from './types';

export const useRunningCharacterControl = ({
  isCharacterReady,
  runningState,
  speed,
  wasRunTooShort = false,
}: UseRunningCharacterControlProps): UseRunningCharacterControlReturn => {
  const celebrated = useRef(false);
  // Changes in recorded speed must not restart a pause or completion.
  const runningSpeed = runningState === RunningState.Running ? speed : 0;
  useEffect(() => {
    if (runningState !== RunningState.Finished) celebrated.current = false;
    if (!isCharacterReady) return;
    if (runningState === RunningState.Running) {
      void characterService.setCharacterSpeed(runningSpeed);
      return;
    }
    if (runningState === RunningState.Paused) {
      void characterService.setCharacterMotion('BREATHE');
      const breathing = 2 * MOTIONS.BREATHE.seconds;
      const tired = setTimeout(
        () => void characterService.setCharacterMotion('DAMAGED'),
        breathing * 1000,
      );
      const rest = setTimeout(
        () => void characterService.setCharacterMotion('DEATH'),
        (breathing + MOTIONS.DAMAGED.seconds) * 1000,
      );
      return () => {
        clearTimeout(tired);
        clearTimeout(rest);
      };
    }
    if (runningState === RunningState.Finished && !wasRunTooShort) {
      if (!celebrated.current) void characterService.setCharacterMotion('ATTACK');
      celebrated.current = true;
      return;
    }
    void characterService.stopCharacter();
  }, [isCharacterReady, runningState, runningSpeed, wasRunTooShort]);
  return {};
};
