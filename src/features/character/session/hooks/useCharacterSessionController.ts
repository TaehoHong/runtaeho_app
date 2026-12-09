import { useCallback, useEffect, useRef } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import type { CharacterReadyEvent } from '~/stores/character/characterStore';
import { characterSessionController } from '../services/CharacterSessionController';
import { useCharacterStore } from '~/stores/character/characterStore';

interface UseCharacterSessionControllerResult {
  reattachToken: number;
  handleCharacterReady: (event: CharacterReadyEvent) => void;
  handleCharacterError: (error: Error) => void;
}

export const useCharacterSessionController = (): UseCharacterSessionControllerResult => {
  const activeViewport = useCharacterStore((state) => state.activeViewport);
  const reattachToken = useCharacterStore((state) => state.reattachToken);
  const appStateRef = useRef<AppStateStatus>(AppState.currentState);

  useEffect(() => {
    characterSessionController.updateViewport(activeViewport);
  }, [activeViewport]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      const previousState = appStateRef.current;
      appStateRef.current = nextState;
      characterSessionController.handleAppStateChange(previousState, nextState);
    });

    return () => {
      subscription.remove();
    };
  }, []);

  const handleCharacterReady = useCallback((event: CharacterReadyEvent) => {
    characterSessionController.handleCharacterReadyEvent(event);
  }, []);

  const handleCharacterError = useCallback((error: Error) => {
    characterSessionController.handleCharacterError(error.message);
  }, []);

  return {
    reattachToken,
    handleCharacterReady,
    handleCharacterError,
  };
};
