import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  Atlas,
  Canvas,
  FilterMode,
  Group,
  ImageFormat,
  MipmapMode,
  Skia,
  useCanvasRef,
  useImage,
} from '@shopify/react-native-skia';
import {
  SPUM_RUNTIME_ATLAS_ASSETS,
  type SpumRuntimeAtlasAssetPath,
} from '../generated/spum-runtime-atlas-assets.generated';
import { buildSpumFrameScene } from '../rendering/spumFrameScene';
import { buildSpumSkiaAtlasBatches, type SpumSkiaAtlasBatch } from '../skia/spumSkiaAtlasBatches';
import {
  getGeneratedJsSkiaCharacterRuntime,
  setGeneratedJsSkiaCaptureProvider,
} from '../runtime/generatedJsSkiaCharacterRuntime';
import type { JsCharacterRuntime } from '../runtime/JsCharacterRuntime';

const RENDER_POLL_INTERVAL_MS = 1000 / 30;
const DEFAULT_PIXELS_PER_UNIT_RATIO = 0.25;
const NEAREST_SAMPLING = {
  filter: FilterMode.Nearest,
  mipmap: MipmapMode.None,
} as const;

export interface SpumSkiaCharacterSurfaceProps {
  autoAdvanceAnimation?: boolean;
  width: number;
  height: number;
  registerCaptureProvider?: boolean;
  renderRevision?: number;
  runtime?: Pick<JsCharacterRuntime, 'getCurrentRenderLayers' | 'getState'> &
    Partial<Pick<JsCharacterRuntime, 'advanceAnimationTime' | 'onStateChange'>>;
}

interface SpumSkiaAtlasBatchViewProps {
  batch: SpumSkiaAtlasBatch;
}

const isAtlasAssetPath = (bundledPath: string): bundledPath is SpumRuntimeAtlasAssetPath =>
  Object.prototype.hasOwnProperty.call(SPUM_RUNTIME_ATLAS_ASSETS, bundledPath);

const SpumSkiaAtlasBatchView: React.FC<SpumSkiaAtlasBatchViewProps> = ({ batch }) => {
  if (!isAtlasAssetPath(batch.bundledPath)) {
    return null;
  }

  return (
    <LoadedSpumSkiaAtlasBatchView
      batch={batch}
      source={SPUM_RUNTIME_ATLAS_ASSETS[batch.bundledPath]}
    />
  );
};

const LoadedSpumSkiaAtlasBatchView: React.FC<SpumSkiaAtlasBatchViewProps & { source: number }> = ({
  batch,
  source,
}) => {
  const image = useImage(source);
  const hasTint = batch.sprites.some((sprite) => !!sprite.tintColor);
  const colors = hasTint
    ? batch.sprites.map((sprite) => Skia.Color(sprite.tintColor ?? '#FFFFFF'))
    : undefined;

  return (
    <Atlas
      image={image}
      sprites={batch.sprites.map((sprite) =>
        Skia.XYWHRect(
          sprite.sourceRect.x,
          sprite.sourceRect.y,
          sprite.sourceRect.width,
          sprite.sourceRect.height,
        ),
      )}
      transforms={batch.sprites.map((sprite) =>
        Skia.RSXform(
          sprite.transform.scos,
          sprite.transform.ssin,
          sprite.transform.tx,
          sprite.transform.ty,
        ),
      )}
      {...(colors
        ? {
            colors,
            colorBlendMode: 'modulate' as const,
          }
        : {})}
      sampling={NEAREST_SAMPLING}
    />
  );
};

export const SpumSkiaCharacterSurface: React.FC<SpumSkiaCharacterSurfaceProps> = ({
  autoAdvanceAnimation = true,
  width,
  height,
  registerCaptureProvider = true,
  renderRevision = 0,
  runtime,
}) => {
  const canvasRef = useCanvasRef();
  const jsRuntime = useMemo(() => runtime ?? getGeneratedJsSkiaCharacterRuntime(), [runtime]);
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
      return `data:image/png;base64,${image.encodeToBase64(ImageFormat.PNG)}`;
    });

    return () => {
      setGeneratedJsSkiaCaptureProvider(undefined);
    };
  }, [canvasRef, registerCaptureProvider]);

  const runtimeState = jsRuntime.getState();
  const renderLayers = jsRuntime.getCurrentRenderLayers();
  const scene = renderLayers
    ? buildSpumFrameScene(renderLayers, {
        canvasSize: { width, height },
        origin: {
          x: width * runtimeState.transform.x,
          y: height * runtimeState.transform.y,
        },
        pixelsPerUnit:
          Math.min(width, height) * DEFAULT_PIXELS_PER_UNIT_RATIO * runtimeState.transform.scale,
      })
    : null;
  const batches = scene ? buildSpumSkiaAtlasBatches(scene) : [];
  const rotationRadians = (runtimeState.transform.rotation * Math.PI) / 180;
  const frameRevision = `${renderRevision}:${renderTick}`;

  useEffect(() => {
    canvasRef.current?.redraw();
  }, [canvasRef, frameRevision]);

  return (
    <View
      nativeID="spum-skia-character-surface"
      pointerEvents="none"
      style={[styles.surface, { width, height }]}
      testID="spum-skia-character-surface"
    >
      <Canvas ref={canvasRef} style={[styles.canvas, { width, height }]}>
        {runtimeState.transform.visible && (
          <Group
            key={frameRevision}
            origin={{
              x: width * runtimeState.transform.x,
              y: height * runtimeState.transform.y,
            }}
            transform={[{ rotate: rotationRadians }]}
          >
            {batches.map((batch) => (
              <SpumSkiaAtlasBatchView key={batch.bundledPath} batch={batch} />
            ))}
          </Group>
        )}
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

export default SpumSkiaCharacterSurface;
