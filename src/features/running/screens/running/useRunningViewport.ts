import { useFocusEffect } from 'expo-router/react-navigation';
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { Platform, useWindowDimensions, type View } from 'react-native';
import { useUnityStore, type UnityViewport } from '~/stores/unity/unityStore';

interface RunningViewportOptions {
  isRunningActive: boolean;
  unityStarted: boolean;
  isLoggedIn: boolean;
  sessionGeneration: number;
  isLoading: boolean;
}

export function useRunningViewport({
  isRunningActive,
  unityStarted,
  isLoggedIn,
  sessionGeneration,
  isLoading,
}: RunningViewportOptions) {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const unityViewportRef = useRef<View>(null);
  const lastRunningViewport = useRef<{
    viewport: UnityViewport;
    windowWidth: number;
    windowHeight: number;
    sessionGeneration: number;
  } | null>(null);
  const viewportSyncTokenRef = useRef(0);
  const isRunningActiveRef = useRef(isRunningActive);
  const unityStartedRef = useRef(false);
  const setActiveViewport = useUnityStore((state) => state.setActiveViewport);
  const clearActiveViewport = useUnityStore((state) => state.clearActiveViewport);

  useEffect(() => {
    isRunningActiveRef.current = isRunningActive;
    if (!isRunningActive) {
      viewportSyncTokenRef.current += 1;
    }
  }, [isRunningActive]);

  useEffect(() => {
    unityStartedRef.current = unityStarted;
    if (!unityStarted) {
      viewportSyncTokenRef.current += 1;
    }
  }, [unityStarted]);

  const syncUnityViewport = useCallback(() => {
    const viewport = unityViewportRef.current;
    if (!isRunningActiveRef.current || !unityStartedRef.current || !viewport) {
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
          !unityStartedRef.current ||
          width <= 0 ||
          height <= 0
        ) {
          return;
        }

        const measuredViewport: UnityViewport = {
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
      unityStarted &&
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
    unityStarted,
    windowHeight,
    windowWidth,
  ]);

  useFocusEffect(
    useCallback(() => {
      if (unityStartedRef.current) {
        syncUnityViewport();
      }

      return () => {
        viewportSyncTokenRef.current += 1;
        clearActiveViewport('running');
      };
    }, [clearActiveViewport, syncUnityViewport]),
  );

  useEffect(() => {
    if (!isRunningActive || !unityStarted) {
      return;
    }

    syncUnityViewport();
  }, [isLoading, isRunningActive, syncUnityViewport, unityStarted]);

  return { unityViewportRef, syncUnityViewport };
}
