import { useFocusEffect } from 'expo-router/react-navigation';
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { Platform, useWindowDimensions, type View } from 'react-native';
import { useCharacterStore, type CharacterViewport } from '~/stores/character/characterStore';

interface RunningViewportOptions {
  isRunningActive: boolean;
  characterStarted: boolean;
  isLoggedIn: boolean;
  sessionGeneration: number;
  isLoading: boolean;
}

export function useRunningViewport({
  isRunningActive,
  characterStarted,
  isLoggedIn,
  sessionGeneration,
  isLoading,
}: RunningViewportOptions) {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const characterViewportRef = useRef<View>(null);
  const lastRunningViewport = useRef<{
    viewport: CharacterViewport;
    windowWidth: number;
    windowHeight: number;
    sessionGeneration: number;
  } | null>(null);
  const viewportSyncTokenRef = useRef(0);
  const isRunningActiveRef = useRef(isRunningActive);
  const characterStartedRef = useRef(false);
  const setActiveViewport = useCharacterStore((state) => state.setActiveViewport);
  const clearActiveViewport = useCharacterStore((state) => state.clearActiveViewport);

  useEffect(() => {
    isRunningActiveRef.current = isRunningActive;
    if (!isRunningActive) {
      viewportSyncTokenRef.current += 1;
    }
  }, [isRunningActive]);

  useEffect(() => {
    characterStartedRef.current = characterStarted;
    if (!characterStarted) {
      viewportSyncTokenRef.current += 1;
    }
  }, [characterStarted]);

  const syncCharacterViewport = useCallback(() => {
    const viewport = characterViewportRef.current;
    if (!isRunningActiveRef.current || !characterStartedRef.current || !viewport) {
      return;
    }

    viewportSyncTokenRef.current += 1;
    const syncToken = viewportSyncTokenRef.current;

    requestAnimationFrame(() => {
      if (syncToken !== viewportSyncTokenRef.current) {
        return;
      }

      viewport.measureInWindow((x, y, width, height) => {
        if (
          syncToken !== viewportSyncTokenRef.current ||
          !isRunningActiveRef.current ||
          !characterStartedRef.current ||
          width <= 0 ||
          height <= 0
        ) {
          return;
        }

        const measuredViewport: CharacterViewport = {
          owner: 'running',
          frame: { x, y, width, height },
          borderRadius: 0,
        };
        lastRunningViewport.current = {
          viewport: measuredViewport,
          windowWidth,
          windowHeight,
          sessionGeneration,
        };
        setActiveViewport(measuredViewport);
      });
    });
  }, [sessionGeneration, setActiveViewport, windowHeight, windowWidth]);

  useLayoutEffect(() => {
    const last = lastRunningViewport.current;
    if (
      Platform.OS === 'android' &&
      isRunningActive &&
      characterStarted &&
      isLoggedIn &&
      last?.sessionGeneration === sessionGeneration &&
      last.windowWidth === windowWidth &&
      last.windowHeight === windowHeight
    ) {
      setActiveViewport(last.viewport);
    }
  }, [
    isLoggedIn,
    isRunningActive,
    sessionGeneration,
    setActiveViewport,
    characterStarted,
    windowHeight,
    windowWidth,
  ]);

  useFocusEffect(
    useCallback(() => {
      if (characterStartedRef.current) {
        syncCharacterViewport();
      }

      return () => {
        viewportSyncTokenRef.current += 1;
        clearActiveViewport('running');
      };
    }, [clearActiveViewport, syncCharacterViewport]),
  );

  useEffect(() => {
    if (!isRunningActive || !characterStarted) {
      return;
    }

    syncCharacterViewport();
  }, [isLoading, isRunningActive, syncCharacterViewport, characterStarted]);

  return { characterViewportRef, syncCharacterViewport };
}
