import { doViewportFramesMatch as matchViewportFrames } from '~/features/character/session/utils/viewportFrames';
import { useFocusEffect } from 'expo-router/react-navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import type { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ViewBounds } from '../../../services/shareService';
import type { CharacterViewport, CharacterViewportFrame } from '~/stores/character/characterStore';
import { useCharacterStore } from '~/stores/character/characterStore';

const PREVIEW_CORNER_RADIUS = 16;
const EXPORT_CORNER_RADIUS = 0;
const VIEWPORT_MATCH_EPSILON = 2;
const PREVIEW_VIEWPORT_MAX_STABILIZE_ATTEMPTS = 4;
const VIEW_MEASUREMENT_TIMEOUT_MS = 120;
const EXPORT_LAYOUT_TIMEOUT_MS = 1200;

const waitForAnimationFrames = async (frameCount: number = 1): Promise<void> => {
  for (let frame = 0; frame < frameCount; frame += 1) {
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => resolve());
    });
  }
};

const doViewportFramesMatch = (expected: ViewBounds, actual: ViewBounds): boolean =>
  matchViewportFrames(expected, actual, VIEWPORT_MATCH_EPSILON);

interface UseShareExportSurfaceOptions {
  previewRef: RefObject<View | null>;
  isLoading: boolean;
}

interface UseShareExportSurfaceValue {
  exportStageRef: RefObject<View | null>;
  isExportSurfaceVisible: boolean;
  syncPreviewViewport: () => void;
  syncPreviewViewportForScroll: (scrollY: number) => void;
  handleExportStageLayout: () => void;
  prepareExportSurface: () => Promise<ViewBounds>;
  restorePreviewSurface: () => Promise<void>;
}

const doViewportFramesEqual = (
  left: CharacterViewportFrame,
  right: CharacterViewportFrame,
): boolean => matchViewportFrames(left, right, VIEWPORT_MATCH_EPSILON);

const doViewportsEqual = (left: CharacterViewport | null, right: CharacterViewport): boolean =>
  !!left &&
  left.owner === right.owner &&
  (left.borderRadius ?? 0) === (right.borderRadius ?? 0) &&
  doViewportFramesEqual(left.frame, right.frame);

export const useShareExportSurface = ({
  previewRef,
  isLoading,
}: UseShareExportSurfaceOptions): UseShareExportSurfaceValue => {
  const insets = useSafeAreaInsets();
  const setActiveViewport = useCharacterStore((state) => state.setActiveViewport);
  const clearActiveViewport = useCharacterStore((state) => state.clearActiveViewport);

  const exportStageRef = useRef<View>(null);
  const exportLayoutRef = useRef<{
    resolve: (frame: ViewBounds) => void;
    reject: (error: Error) => void;
    timeout: ReturnType<typeof setTimeout>;
  } | null>(null);
  const isFocusedRef = useRef(false);
  const isExportSurfaceActiveRef = useRef(false);
  const currentPreviewScrollYRef = useRef(0);
  const previewMeasuredScrollYRef = useRef(0);
  const previewMeasuredFrameRef = useRef<ViewBounds | null>(null);
  const lastPublishedViewportRef = useRef<CharacterViewport | null>(null);
  const pendingPreviewScrollFrameRef = useRef<number | null>(null);
  const previewViewportSyncTokenRef = useRef(0);
  const [isExportSurfaceVisible, setIsExportSurfaceVisible] = useState(false);

  const publishViewport = useCallback(
    (frame: ViewBounds, borderRadius: number) => {
      if (!isFocusedRef.current) return;
      const viewport: CharacterViewport = {
        owner: 'share',
        frame,
        borderRadius,
      };

      if (doViewportsEqual(lastPublishedViewportRef.current, viewport)) {
        return;
      }

      lastPublishedViewportRef.current = viewport;
      setActiveViewport(viewport);
    },
    [setActiveViewport],
  );

  const measureViewAsync = useCallback(
    async (
      targetRef: RefObject<View | null>,
      isCurrent: () => boolean,
    ): Promise<ViewBounds | null> => {
      return await new Promise<ViewBounds | null>((resolve) => {
        let hasResolved = false;
        const resolveOnce = (frame: ViewBounds | null) => {
          if (hasResolved) {
            return;
          }

          hasResolved = true;
          clearTimeout(timeoutId);
          resolve(frame);
        };

        const timeoutId = setTimeout(() => {
          resolveOnce(null);
        }, VIEW_MEASUREMENT_TIMEOUT_MS);

        requestAnimationFrame(() => {
          const target = targetRef.current;
          if (!isCurrent() || !target || typeof target.measureInWindow !== 'function') {
            resolveOnce(null);
            return;
          }

          target.measureInWindow((x, y, width, height) => {
            if (!isCurrent() || width <= 0 || height <= 0) {
              resolveOnce(null);
              return;
            }

            resolveOnce({ x, y, width, height });
          });
        });
      });
    },
    [],
  );

  const syncPreviewViewport = useCallback(() => {
    if (!isFocusedRef.current || isExportSurfaceActiveRef.current) {
      return;
    }

    previewViewportSyncTokenRef.current += 1;
    const syncToken = previewViewportSyncTokenRef.current;
    const isCurrent = () =>
      isFocusedRef.current &&
      syncToken === previewViewportSyncTokenRef.current &&
      !isExportSurfaceActiveRef.current;

    void (async () => {
      let previousFrame: ViewBounds | null = null;

      for (let attempt = 0; attempt < PREVIEW_VIEWPORT_MAX_STABILIZE_ATTEMPTS; attempt += 1) {
        const frame = await measureViewAsync(previewRef, isCurrent);
        if (!isCurrent()) {
          return;
        }

        if (!frame) {
          return;
        }

        if (previousFrame && doViewportFramesMatch(previousFrame, frame)) {
          previewMeasuredFrameRef.current = frame;
          previewMeasuredScrollYRef.current = currentPreviewScrollYRef.current;
          publishViewport(frame, PREVIEW_CORNER_RADIUS);
          return;
        }

        previousFrame = frame;
        await waitForAnimationFrames(1);
      }

      if (previousFrame && isCurrent()) {
        previewMeasuredFrameRef.current = previousFrame;
        previewMeasuredScrollYRef.current = currentPreviewScrollYRef.current;
        publishViewport(previousFrame, PREVIEW_CORNER_RADIUS);
      }
    })();
  }, [measureViewAsync, previewRef, publishViewport]);

  const syncPreviewViewportForScroll = useCallback(
    (scrollY: number) => {
      if (!isFocusedRef.current) return;
      currentPreviewScrollYRef.current = scrollY;

      if (isExportSurfaceActiveRef.current || !previewMeasuredFrameRef.current) {
        return;
      }

      if (pendingPreviewScrollFrameRef.current !== null) {
        return;
      }

      pendingPreviewScrollFrameRef.current = requestAnimationFrame(() => {
        pendingPreviewScrollFrameRef.current = null;

        const measuredFrame = previewMeasuredFrameRef.current;
        if (!measuredFrame || isExportSurfaceActiveRef.current) {
          return;
        }

        const deltaY = currentPreviewScrollYRef.current - previewMeasuredScrollYRef.current;
        publishViewport(
          {
            ...measuredFrame,
            y: measuredFrame.y - deltaY,
          },
          PREVIEW_CORNER_RADIUS,
        );
      });
    },
    [publishViewport],
  );

  const cancelExportLayout = useCallback(() => {
    const pending = exportLayoutRef.current;
    if (!pending) return;
    exportLayoutRef.current = null;
    clearTimeout(pending.timeout);
    pending.reject(new Error('Share export layout was interrupted'));
  }, []);

  const handleExportStageLayout = useCallback(async () => {
    const pending = exportLayoutRef.current;
    if (!pending) return;
    const frame = await measureViewAsync(
      exportStageRef,
      () => isFocusedRef.current && exportLayoutRef.current === pending,
    );
    if (!frame || exportLayoutRef.current !== pending) return;
    exportLayoutRef.current = null;
    clearTimeout(pending.timeout);
    publishViewport(frame, EXPORT_CORNER_RADIUS);
    pending.resolve(frame);
  }, [measureViewAsync, publishViewport]);

  const prepareExportSurface = useCallback((): Promise<ViewBounds> => {
    if (!isFocusedRef.current)
      return Promise.reject(new Error('Share export layout was interrupted'));
    cancelExportLayout();
    isExportSurfaceActiveRef.current = true;
    previewViewportSyncTokenRef.current += 1;
    if (pendingPreviewScrollFrameRef.current !== null) {
      cancelAnimationFrame(pendingPreviewScrollFrameRef.current);
      pendingPreviewScrollFrameRef.current = null;
    }

    const layoutReady = new Promise<ViewBounds>((resolve, reject) => {
      const timeout = setTimeout(() => {
        exportLayoutRef.current = null;
        reject(new Error('Share export layout did not arrive'));
      }, EXPORT_LAYOUT_TIMEOUT_MS);
      exportLayoutRef.current = { resolve, reject, timeout };
    });
    setIsExportSurfaceVisible(true);
    return layoutReady;
  }, [cancelExportLayout]);

  const restorePreviewSurface = useCallback(async () => {
    cancelExportLayout();
    if (!isExportSurfaceActiveRef.current) return;
    isExportSurfaceActiveRef.current = false;
    setIsExportSurfaceVisible(false);
    syncPreviewViewport();
  }, [cancelExportLayout, syncPreviewViewport]);

  useFocusEffect(
    useCallback(() => {
      isFocusedRef.current = true;
      syncPreviewViewport();

      return () => {
        isFocusedRef.current = false;
        previewViewportSyncTokenRef.current += 1;
        previewMeasuredFrameRef.current = null;
        if (pendingPreviewScrollFrameRef.current !== null) {
          cancelAnimationFrame(pendingPreviewScrollFrameRef.current);
          pendingPreviewScrollFrameRef.current = null;
        }
        cancelExportLayout();
        isExportSurfaceActiveRef.current = false;
        setIsExportSurfaceVisible(false);
        clearActiveViewport('share');
        lastPublishedViewportRef.current = null;
      };
    }, [cancelExportLayout, clearActiveViewport, syncPreviewViewport]),
  );

  useEffect(() => {
    syncPreviewViewport();
  }, [isLoading, syncPreviewViewport, insets.top, insets.bottom, insets.left, insets.right]);

  useEffect(
    () => () => {
      cancelExportLayout();
      isExportSurfaceActiveRef.current = false;
      previewViewportSyncTokenRef.current += 1;
      if (pendingPreviewScrollFrameRef.current !== null) {
        cancelAnimationFrame(pendingPreviewScrollFrameRef.current);
      }
    },
    [cancelExportLayout],
  );

  return {
    exportStageRef,
    isExportSurfaceVisible,
    syncPreviewViewport,
    syncPreviewViewportForScroll,
    handleExportStageLayout,
    prepareExportSurface,
    restorePreviewSurface,
  };
};
