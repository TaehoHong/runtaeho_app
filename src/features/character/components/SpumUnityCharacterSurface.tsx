/**
 * 유니티 충실 캐릭터 서피스 — 아바타 스튜디오의 근본 렌더 경로(행렬 합성 +
 * renderer color, 후처리 없음)를 Skia로 소비한다.
 *
 * 기존 SpumSkiaCharacterSurface(Atlas + RSXform)는 미러·비균일 스케일을 표현하지
 * 못해(G2·G3) 그림자·왼눈이 유니티와 다르게 렌더됐다. 이 서피스는 스프라이트마다
 * Group(완전 아핀 matrix + 아틀라스 clip)으로 그린다. 기존 컴포넌트는 무수정
 * 잔존(롤백용).
 */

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
  type SkImage,
} from '@shopify/react-native-skia';
import { SPUM_RUNTIME_MANIFEST } from '../generated/spumRuntimeManifests';
import {
  SPUM_RUNTIME_ATLAS_ASSETS,
  type SpumRuntimeAtlasAssetPath,
} from '../generated/spum-runtime-atlas-assets.generated';
import { loadSpumAtlases, loadSpumImage, toSkiaColor } from '../skia/spumImages';
import {
  buildSpumUnitySprites,
  getSpumSceneFrame,
  type SpumUnitySprite,
} from '../skia/spumUnitySprites';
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

export interface SpumUnityCharacterSurfaceProps {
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
type SceneImages = {
  river: SkImage | null;
  atlases: Record<SpumRuntimeAtlasAssetPath, SkImage>;
};

async function loadSceneImages(): Promise<SceneImages> {
  const [river, atlases] = await Promise.all([loadSpumImage(RIVER_ASSET), loadSpumAtlases()]);
  return { river, atlases };
}

const isAtlasAssetPath = (bundledPath: string): bundledPath is SpumRuntimeAtlasAssetPath =>
  Object.prototype.hasOwnProperty.call(SPUM_RUNTIME_ATLAS_ASSETS, bundledPath);

const SpumUnitySpriteView: React.FC<{ sprite: SpumUnitySprite; image: SkImage }> = ({
  sprite,
  image,
}) => {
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

function buildScene(
  runtime: NonNullable<SpumUnityCharacterSurfaceProps['runtime']>,
  width: number,
  height: number,
) {
  const { background, transform } = runtime.getState();
  return {
    background,
    transform,
    scene: getSpumSceneFrame(width, height),
    sprites: buildSpumUnitySprites({
      runtime,
      manifest: SPUM_RUNTIME_MANIFEST,
      canvasSize: { width, height },
    }),
  };
}

function SpumScene({
  background,
  transform,
  scene,
  sprites,
  images,
  photoImage,
}: ReturnType<typeof buildScene> & { images: SceneImages | null; photoImage: SkImage | null }) {
  const backgroundImage = background?.type === 'photo' ? photoImage : images?.river;
  const backgroundColor = background?.type === 'color' ? background.value : null;
  const rotationRadians = (transform.rotation * Math.PI) / 180;
  return (
    <>
      {backgroundColor ? (
        <Fill color={backgroundColor} />
      ) : (
        backgroundImage && (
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
          {sprites.map((sprite) =>
            isAtlasAssetPath(sprite.bundledPath) ? (
              <SpumUnitySpriteView
                key={sprite.key}
                sprite={sprite}
                image={images.atlases[sprite.bundledPath]}
              />
            ) : null,
          )}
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
      : await loadSpumImage(RIVER_ASSET);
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

export const SpumUnityCharacterSurface: React.FC<SpumUnityCharacterSurfaceProps> = ({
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
  const [images, setImages] = useState<SceneImages | null>(null);
  useEffect(() => {
    if (images) return;
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    const load = async (allowRetry: boolean) => {
      try {
        const loaded = await loadSceneImages();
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
  }, [images, onSurfaceError, renderRevision]);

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

  const runtimeState = jsRuntime.getState();
  const avatarRevision = jsRuntime.getAvatarRevision?.() ?? 0;
  const photo = runtimeState.background?.type === 'photo' ? runtimeState.background.value : null;
  const photoImage = useMemo(() => (photo ? decodePhoto(photo) : null), [photo]);
  const scene = buildScene(jsRuntime, width, height);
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
      nativeID="spum-unity-character-surface"
      pointerEvents="none"
      style={[styles.surface, { width, height }]}
      testID="spum-unity-character-surface"
    >
      <Canvas ref={canvasRef} style={[styles.canvas, { width, height }]}>
        <SpumScene {...scene} images={images} photoImage={photoImage} />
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

export default SpumUnityCharacterSurface;
