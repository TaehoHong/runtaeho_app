import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { CharacterView } from './CharacterView';
import {
  areWindowOriginsEqual,
  toHostLocalFrame,
  type WindowOrigin,
} from './globalCharacterHostLayout';
import { doesViewportMeasurementMatch } from './viewportMeasurementGuard';
import { useCharacterSessionController } from '../hooks/useCharacterSessionController';
import { useCharacterStore, type CharacterViewport } from '~/stores/character/characterStore';
import { useAuthStore } from '~/features/auth/stores/authStore';

const MIN_HOST_SIZE = 1;

/**
 * 앱 전체에서 SPUM 렌더링 표면을 하나만 유지하는 전역 host.
 * 실제 노출 위치는 characterStore.activeViewport가 결정한다.
 */
export const GlobalCharacterHost: React.FC<{ backgroundSource?: number | undefined }> = ({
  backgroundSource,
}) => {
  const activeViewport = useCharacterStore((state) => state.activeViewport);
  const isRendererReady = useCharacterStore((state) => state.isRendererReady);
  const isAvatarReady = useCharacterStore((state) => state.isAvatarReady);
  const isBackgrounded = useCharacterStore((state) => state.sessionStatus === 'backgrounded');
  const isLoggedIn = useAuthStore((state) => state.isLoggedIn);
  const setRenderedViewport = useCharacterStore((state) => state.setRenderedViewport);
  const { reattachToken, handleCharacterReady, handleCharacterError } =
    useCharacterSessionController();
  const [hasMountedCharacter, setHasMountedCharacter] = useState(false);
  const [lastViewport, setLastViewport] = useState<CharacterViewport | null>(null);
  const [overlayWindowOrigin, setOverlayWindowOrigin] = useState<WindowOrigin | null>(null);
  const overlayRef = useRef<View>(null);
  const hostRef = useRef<View>(null);
  const renderedViewportMeasureTokenRef = useRef(0);

  useEffect(() => {
    if (!activeViewport) {
      return;
    }

    setHasMountedCharacter(true);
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
        const currentViewport = useCharacterStore.getState().activeViewport;
        if (
          !currentViewport ||
          measureToken !== renderedViewportMeasureTokenRef.current ||
          width <= MIN_HOST_SIZE ||
          height <= MIN_HOST_SIZE ||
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

  if (!hasMountedCharacter) {
    return null;
  }

  const owner = resolvedViewport?.owner;
  const track = owner === 'avatar' ? 'avatar' : owner && owner !== 'share' ? 'running' : undefined;
  return (
    <View
      ref={overlayRef}
      pointerEvents="none"
      collapsable={false}
      onLayout={handleOverlayLayout}
      style={styles.overlay}
    >
      <View
        ref={hostRef}
        pointerEvents="none"
        onLayout={handleHostLayout}
        style={[styles.host, hostStyle]}
      >
        <CharacterView
          backgroundSource={
            owner === 'avatar'
              ? resolvedViewport?.avatarScene
              : owner === 'running'
                ? backgroundSource
                : undefined
          }
          track={track}
          style={styles.characterView}
          reattachToken={reattachToken}
          renderingEnabled={
            isLoggedIn &&
            !isBackgrounded &&
            (!!activeViewport || !isRendererReady || !isAvatarReady)
          }
          onCharacterReady={handleCharacterReady}
          onCharacterError={handleCharacterError}
        />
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
  characterView: {
    flex: 1,
  },
});

export default GlobalCharacterHost;
