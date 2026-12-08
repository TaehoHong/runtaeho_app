import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  areWindowOriginsEqual,
  toHostLocalFrame,
  type WindowOrigin,
} from '../viewport/characterViewportLayout';
import { doesViewportMeasurementMatch } from '../viewport/characterViewportMeasurementGuard';
import {
  useCharacterViewportStore,
  type CharacterViewport,
} from '../viewport/characterViewportStore';
import { SpumUnityCharacterSurface } from './SpumUnityCharacterSurface';

const MIN_HOST_SIZE = 1;

export const GlobalJsCharacterHost: React.FC = () => {
  const activeViewport = useCharacterViewportStore((state) => state.activeViewport);
  const setRenderedViewport = useCharacterViewportStore((state) => state.setRenderedViewport);
  const [hasMountedSurface, setHasMountedSurface] = useState(false);
  const [lastViewport, setLastViewport] = useState<CharacterViewport | null>(null);
  const [overlayWindowOrigin, setOverlayWindowOrigin] = useState<WindowOrigin | null>(null);
  const overlayRef = useRef<View>(null);
  const hostRef = useRef<View>(null);
  const renderedViewportMeasureTokenRef = useRef(0);

  useEffect(() => {
    if (!activeViewport) {
      return;
    }

    setHasMountedSurface(true);
    setLastViewport(activeViewport);
  }, [activeViewport]);

  const resolvedViewport = activeViewport ?? lastViewport;
  const resolvedHostFrame = useMemo(() => {
    if (!resolvedViewport || !overlayWindowOrigin) {
      return null;
    }

    return toHostLocalFrame(resolvedViewport.frame, overlayWindowOrigin);
  }, [overlayWindowOrigin, resolvedViewport]);

  const measureOverlayWindowOrigin = useCallback(() => {
    requestAnimationFrame(() => {
      overlayRef.current?.measureInWindow((x, y, width, height) => {
        if (width <= 0 || height <= 0) {
          return;
        }

        const nextOrigin = { x, y };
        setOverlayWindowOrigin((currentOrigin) =>
          areWindowOriginsEqual(currentOrigin, nextOrigin) ? currentOrigin : nextOrigin,
        );
      });
    });
  }, []);

  const measureRenderedViewport = useCallback(() => {
    if (!activeViewport || !resolvedViewport || !resolvedHostFrame) {
      return;
    }

    renderedViewportMeasureTokenRef.current += 1;
    const measureToken = renderedViewportMeasureTokenRef.current;

    requestAnimationFrame(() => {
      if (measureToken !== renderedViewportMeasureTokenRef.current) {
        return;
      }

      hostRef.current?.measureInWindow((x, y, width, height) => {
        const currentViewport = useCharacterViewportStore.getState().activeViewport;
        if (
          measureToken !== renderedViewportMeasureTokenRef.current ||
          width <= MIN_HOST_SIZE ||
          height <= MIN_HOST_SIZE ||
          !currentViewport ||
          !doesViewportMeasurementMatch(currentViewport, resolvedViewport)
        ) {
          return;
        }

        setRenderedViewport({
          owner: currentViewport.owner,
          frame: { x, y, width, height },
        });
      });
    });
  }, [activeViewport, resolvedHostFrame, resolvedViewport, setRenderedViewport]);

  const hostStyle = useMemo(() => {
    if (!resolvedViewport || !resolvedHostFrame) {
      return styles.hiddenHost;
    }

    return {
      left: resolvedHostFrame.x,
      top: resolvedHostFrame.y,
      width: Math.max(resolvedHostFrame.width, MIN_HOST_SIZE),
      height: Math.max(resolvedHostFrame.height, MIN_HOST_SIZE),
      borderRadius: resolvedViewport.borderRadius ?? 0,
      opacity: activeViewport ? 1 : 0,
    };
  }, [activeViewport, resolvedHostFrame, resolvedViewport]);

  const handleHostLayout = useCallback(() => {
    measureRenderedViewport();
  }, [measureRenderedViewport]);

  const handleOverlayLayout = useCallback(() => {
    measureOverlayWindowOrigin();
  }, [measureOverlayWindowOrigin]);

  useEffect(() => {
    measureOverlayWindowOrigin();
  }, [measureOverlayWindowOrigin, resolvedViewport]);

  useEffect(() => {
    measureRenderedViewport();
  }, [measureRenderedViewport]);

  if (!hasMountedSurface) {
    return null;
  }

  const surfaceWidth = resolvedHostFrame
    ? Math.max(resolvedHostFrame.width, MIN_HOST_SIZE)
    : MIN_HOST_SIZE;
  const surfaceHeight = resolvedHostFrame
    ? Math.max(resolvedHostFrame.height, MIN_HOST_SIZE)
    : MIN_HOST_SIZE;

  return (
    <View
      ref={overlayRef}
      nativeID="global-js-character-host-overlay"
      pointerEvents="none"
      collapsable={false}
      onLayout={handleOverlayLayout}
      style={styles.overlay}
      testID="global-js-character-host-overlay"
    >
      <View
        ref={hostRef}
        nativeID={`global-js-character-host-viewport-${resolvedViewport?.owner ?? 'hidden'}`}
        pointerEvents="none"
        collapsable={false}
        onLayout={handleHostLayout}
        style={[styles.host, hostStyle]}
        testID="global-js-character-host-viewport"
      >
        <SpumUnityCharacterSurface width={surfaceWidth} height={surfaceHeight} />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 0,
    pointerEvents: 'none',
  },
  host: {
    position: 'absolute',
    overflow: 'hidden',
    backgroundColor: 'transparent',
  },
  hiddenHost: {
    left: 0,
    top: 0,
    width: MIN_HOST_SIZE,
    height: MIN_HOST_SIZE,
    opacity: 0,
  },
});

export default GlobalJsCharacterHost;
