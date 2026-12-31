/** 미리보기와 공유 캡처가 같은 Skia 장면을 사용한다. */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  BlendColor,
  Canvas,
  drawAsPicture,
  Fill,
  FilterMode,
  Group,
  Image as SkiaImage,
  ImageFormat,
  MipmapMode,
  Skia,
  useCanvasRef,
  useImage,
  type SkImage,
} from '@shopify/react-native-skia';
import { fitRunningTrack, runningTrackFrame, type SpriteFrame } from '../skia/runningBackgrounds';
import { SPUM_RUNTIME_MANIFEST } from '../generated/spumRuntimeManifests';
import {
  CHARACTER_ATLASES,
  type CharacterAtlasPath,
  loadSpumAtlases,
  loadSpumImage,
  toSkiaColor,
} from '../skia/spumImages';
import {
  buildSpumSprites,
  getSpumSceneFrame,
  type BuildSpumSpritesOptions,
} from '../skia/spumSprites';
import {
  getGeneratedJsSkiaCharacterRuntime,
  setGeneratedJsSkiaCaptureProvider,
} from '../runtime/generatedJsSkiaCharacterRuntime';
import type { JsCharacterRuntime } from '../runtime/JsCharacterRuntime';

const RENDER_POLL_INTERVAL_MS = 1000 / 30;
const NEAREST_SAMPLING = {
  filter: FilterMode.Nearest,
  mipmap: MipmapMode.None,
} as const;

export interface SpumCharacterSurfaceProps {
  track?: BuildSpumSpritesOptions['track'];
  backgroundSource?: number | undefined;
  autoAdvanceAnimation?: boolean;
  width: number;
  height: number;
  registerCaptureProvider?: boolean;
  renderRevision?: number;
  onFrameReady?: (avatar: ReturnType<JsCharacterRuntime['getState']>['avatar']) => void;
  onSurfaceError?: (error: Error) => void;
  runtime?: Pick<JsCharacterRuntime, 'getCurrentFrame' | 'getCurrentRenderLayers' | 'getState'> &
    Partial<
      Pick<JsCharacterRuntime, 'advanceAnimationTime' | 'onStateChange' | 'getAvatarRevision'>
    >;
}

const RIVER_ASSET = require('#/assets/character/scene/river.png');
const TRACK_ASSET = require('#/assets/character/scene/apricot-track.png');
type SceneImages = {
  river: SkImage | null;
  atlases: Record<CharacterAtlasPath, SkImage>;
};

async function loadSceneImages(source: number) {
  const [river, atlases] = await Promise.all([loadSpumImage(source), loadSpumAtlases()]);
  return { source, river, atlases };
}

const isAtlasAssetPath = (bundledPath: string): bundledPath is CharacterAtlasPath =>
  Object.prototype.hasOwnProperty.call(CHARACTER_ATLASES, bundledPath);

const SpumSpriteView: React.FC<{ sprite: SpriteFrame; image: SkImage }> = ({ sprite, image }) => {
  const matrix = useMemo(() => {
    const skMatrix = Skia.Matrix();
    // row-major 3×3 — 아틀라스 텍셀 좌표 → 캔버스 좌표 완전 아핀
    skMatrix.concat(Skia.Matrix(sprite.matrix));
    return skMatrix;
  }, [sprite.matrix]);

  return (
    <Group
      matrix={matrix}
      clip={Skia.XYWHRect(
        sprite.clipRect.x,
        sprite.clipRect.y,
        sprite.clipRect.width,
        sprite.clipRect.height,
      )}
    >
      <SkiaImage
        image={image}
        x={0}
        y={0}
        width={image.width()}
        height={image.height()}
        fit="none"
        sampling={NEAREST_SAMPLING}
      >
        {sprite.color ? <BlendColor color={toSkiaColor(sprite.color)} mode="modulate" /> : null}
      </SkiaImage>
    </Group>
  );
};

function sceneAsset(background: ReturnType<typeof buildScene>['background']) {
  return background?.type === 'scene' && background.value === 'river' ? RIVER_ASSET : TRACK_ASSET;
}

function buildScene(
  runtime: NonNullable<SpumCharacterSurfaceProps['runtime']>,
  width: number,
  height: number,
  track?: BuildSpumSpritesOptions['track'],
) {
  const { background, transform, motion } = runtime.getState();
  return {
    moving: motion === 'MOVE',
    background: track ? null : background,
    transform: track ? { ...transform, rotation: 0 } : transform,
    scene: getSpumSceneFrame(width, height),
    sprites: buildSpumSprites({
      track,
      runtime,
      manifest: SPUM_RUNTIME_MANIFEST,
      canvasSize: { width, height },
    }),
  };
}

function RunningTrack({
  source,
  track,
  fallback,
  moving,
  elapsedMs,
}: {
  source: number;
  track: SpriteFrame;
  fallback: SkImage | undefined;
  moving: boolean;
  elapsedMs: number;
}) {
  const image = useImage(source);
  if (!image) return fallback ? <SpumSpriteView image={fallback} sprite={track} /> : null;
  return <SpumSpriteView image={image} sprite={runningTrackFrame(track, moving, elapsedMs)} />;
}

function SpumScene({
  background,
  moving,
  backgroundSource,
  elapsedMs = 0,
  transform,
  scene,
  sprites,
  images,
  photoImage,
}: ReturnType<typeof buildScene> & {
  images: SceneImages | null;
  photoImage: SkImage | null;
  backgroundSource?: number | undefined;
  elapsedMs?: number;
}) {
  const track = sprites[0]?.key === 'track' ? sprites[0] : undefined;
  const backgroundImage = background?.type === 'photo' ? photoImage : images?.river;
  const backgroundColor = background?.type === 'color' ? background.value : null;
  const rotationRadians = (transform.rotation * Math.PI) / 180;
  return (
    <>
      {backgroundColor ? (
        <Fill color={backgroundColor} />
      ) : (
        backgroundImage &&
        !track && (
          <SkiaImage
            image={backgroundImage}
            x={scene.x}
            y={scene.y}
            width={scene.side}
            height={scene.side}
            fit="cover"
          />
        )
      )}
      {transform.visible && images && (
        <Group
          origin={{
            x: scene.x + scene.side * transform.x,
            y: scene.y + scene.side * transform.y,
          }}
          transform={[{ rotate: rotationRadians }]}
        >
          {backgroundSource != null && (
            <RunningTrack
              key={backgroundSource}
              source={backgroundSource}
              track={track ?? fitRunningTrack(scene.side + 2 * scene.x, scene.side + scene.y)}
              fallback={
                track && isAtlasAssetPath(track.bundledPath)
                  ? images.atlases[track.bundledPath]
                  : undefined
              }
              moving={moving}
              elapsedMs={elapsedMs}
            />
          )}
          {sprites.map((sprite) => {
            if (sprite === track && backgroundSource != null) return null;
            if (!isAtlasAssetPath(sprite.bundledPath)) return null;
            const image = images.atlases[sprite.bundledPath];
            return <SpumSpriteView key={sprite.key} sprite={sprite} image={image} />;
          })}
        </Group>
      )}
    </>
  );
}

function decodePhoto(photo: string) {
  const data = Skia.Data.fromBase64(photo);
  try {
    return Skia.Image.MakeImageFromEncoded(data);
  } finally {
    data.dispose();
  }
}

// Render the same scene as the live Canvas, from the runtime state at the time of the request.
export async function captureSpumScenePicture({
  width,
  height,
}: {
  width: number;
  height: number;
}) {
  const scene = buildScene(getGeneratedJsSkiaCharacterRuntime(), width, height);
  if (scene.transform.visible && scene.sprites.length === 0) {
    throw new Error('Could not render the selected character');
  }

  const atlases = await loadSpumAtlases();
  const background = scene.background;
  const photo = background?.type === 'photo' ? decodePhoto(background.value) : null;
  if (background?.type === 'photo' && !photo) {
    throw new Error('Could not decode the selected background');
  }

  const river =
    background?.type === 'photo' || background?.type === 'color'
      ? null
      : await loadSpumImage(sceneAsset(background));
  try {
    return await drawAsPicture(
      <SpumScene {...scene} images={{ river, atlases }} photoImage={photo} />,
      Skia.XYWHRect(0, 0, width, height),
    );
  } finally {
    photo?.dispose();
    river?.dispose();
  }
}

export const SpumCharacterSurface: React.FC<SpumCharacterSurfaceProps> = ({
  track,
  backgroundSource,
  autoAdvanceAnimation = true,
  width,
  height,
  registerCaptureProvider = true,
  renderRevision = 0,
  onFrameReady,
  onSurfaceError,
  runtime,
}) => {
  'use no memo';
  // The runtime mutates behind a stable identity; compiler caching would freeze
  // getState() at the initial rotation/visibility despite state-change events.
  const canvasRef = useCanvasRef();
  const jsRuntime = useMemo(() => runtime ?? getGeneratedJsSkiaCharacterRuntime(), [runtime]);
  const scene = buildScene(jsRuntime, width, height, track);
  const source =
    track === 'avatar' && backgroundSource === RIVER_ASSET
      ? RIVER_ASSET
      : sceneAsset(scene.background);
  const [loadedImages, setImages] = useState<(SceneImages & { source: number }) | null>(null);
  const images = loadedImages?.source === source ? loadedImages : null;
  useEffect(() => {
    if (images) return;
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    const load = async (allowRetry: boolean) => {
      try {
        const loaded = await loadSceneImages(source);
        if (!cancelled) setImages(loaded);
      } catch (error) {
        if (cancelled) return;
        if (allowRetry) {
          retryTimer = setTimeout(() => {
            void load(false);
          }, 300);
        } else {
          onSurfaceError?.(error instanceof Error ? error : new Error(String(error)));
        }
      }
    };
    void load(true);
    return () => {
      cancelled = true;
      clearTimeout(retryTimer);
    };
  }, [images, source, onSurfaceError, renderRevision]);

  const lastFrameAtRef = useRef<number | null>(null);
  const [renderTick, setRenderTick] = useState(0);
  const supportsStateChangeSubscription = typeof jsRuntime.onStateChange === 'function';

  useEffect(() => {
    if (!autoAdvanceAnimation) {
      return undefined;
    }

    const interval = setInterval(() => {
      const now = Date.now();
      const lastFrameAt = lastFrameAtRef.current;
      const deltaSeconds = lastFrameAt
        ? (now - lastFrameAt) / 1000
        : RENDER_POLL_INTERVAL_MS / 1000;
      lastFrameAtRef.current = now;

      if (typeof jsRuntime.advanceAnimationTime === 'function') {
        jsRuntime.advanceAnimationTime(deltaSeconds);
      }

      if (!supportsStateChangeSubscription) {
        setRenderTick((tick) => tick + 1);
      }
    }, RENDER_POLL_INTERVAL_MS);

    return () => {
      clearInterval(interval);
      lastFrameAtRef.current = null;
    };
  }, [autoAdvanceAnimation, jsRuntime, supportsStateChangeSubscription]);

  useEffect(() => {
    if (typeof jsRuntime.onStateChange !== 'function') {
      return undefined;
    }

    return jsRuntime.onStateChange(() => {
      setRenderTick((tick) => tick + 1);
    });
  }, [jsRuntime]);

  useEffect(() => {
    if (!registerCaptureProvider) {
      return undefined;
    }

    setGeneratedJsSkiaCaptureProvider(async () => {
      if (!canvasRef.current) {
        throw new Error('JS Skia canvas is not mounted');
      }

      const image = await canvasRef.current.makeImageSnapshotAsync();
      try {
        return `data:image/png;base64,${image.encodeToBase64(ImageFormat.PNG)}`;
      } finally {
        image.dispose();
      }
    });

    return () => {
      setGeneratedJsSkiaCaptureProvider(undefined);
    };
  }, [canvasRef, registerCaptureProvider]);

  const avatarRevision = jsRuntime.getAvatarRevision?.() ?? 0;
  const photo = scene.background?.type === 'photo' ? scene.background.value : null;
  const photoImage = useMemo(() => (photo ? decodePhoto(photo) : null), [photo]);
  const frameRevision = `${renderRevision}:${renderTick}`;

  useEffect(() => {
    canvasRef.current?.redraw();
  }, [canvasRef, frameRevision]);

  useEffect(() => {
    if (!images || width <= 0 || height <= 0 || !onFrameReady) return;
    const frame = requestAnimationFrame(() => {
      if (!canvasRef.current || (jsRuntime.getAvatarRevision?.() ?? 0) !== avatarRevision) return;
      canvasRef.current.redraw();
      onFrameReady(jsRuntime.getState().avatar);
    });
    return () => cancelAnimationFrame(frame);
  }, [avatarRevision, images, width, height, jsRuntime, canvasRef, onFrameReady, renderRevision]);

  return (
    <View
      nativeID="spum-character-character-surface"
      pointerEvents="none"
      style={[styles.surface, { width, height }]}
      testID="spum-character-character-surface"
    >
      <Canvas ref={canvasRef} style={[styles.canvas, { width, height }]}>
        <SpumScene
          {...scene}
          images={images}
          photoImage={photoImage}
          backgroundSource={
            track === 'running' || (track === 'avatar' && backgroundSource !== RIVER_ASSET)
              ? backgroundSource
              : undefined
          }
          elapsedMs={renderTick * RENDER_POLL_INTERVAL_MS}
        />
      </Canvas>
    </View>
  );
};

const styles = StyleSheet.create({
  surface: {
    backgroundColor: 'transparent',
  },
  canvas: {
    backgroundColor: 'transparent',
  },
});

export default SpumCharacterSurface;
