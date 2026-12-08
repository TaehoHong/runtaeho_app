import type { SpumFrameScene, SpumFrameSceneSprite } from '../rendering/spumFrameScene';

export type SpumSkiaAtlasScene = Pick<SpumFrameScene, 'sprites'>;

export interface SpumSkiaAtlasSpriteTransform {
  scos: number;
  ssin: number;
  tx: number;
  ty: number;
}

export interface SpumSkiaAtlasBatchSprite {
  key: string;
  sourceRect: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  tintColor?: string;
  transform: SpumSkiaAtlasSpriteTransform;
}

export interface SpumSkiaAtlasBatch {
  bundledPath: string;
  sprites: SpumSkiaAtlasBatchSprite[];
}

const roundFloat = (value: number): number => {
  const rounded = Number(value.toFixed(10));
  return Object.is(rounded, -0) ? 0 : rounded;
};

const getSourceRect = (sprite: SpumFrameSceneSprite): SpumSkiaAtlasBatchSprite['sourceRect'] =>
  sprite.sourceRect ?? {
    x: 0,
    y: 0,
    width: sprite.sourceSize.width,
    height: sprite.sourceSize.height,
  };

const buildTransform = (
  sprite: SpumFrameSceneSprite,
  sourceRect: SpumSkiaAtlasBatchSprite['sourceRect'],
): SpumSkiaAtlasSpriteTransform => {
  const scale = sprite.destinationRect.width / sourceRect.width;
  const radians = (sprite.rotationDegrees * Math.PI) / 180;
  const scos = Math.cos(radians) * scale;
  const ssin = Math.sin(radians) * scale;
  const pivotX = sourceRect.width * sprite.pivot.x;
  const pivotY = sourceRect.height * (1 - sprite.pivot.y);

  return {
    scos: roundFloat(scos),
    ssin: roundFloat(ssin),
    tx: roundFloat(sprite.canvasAnchor.x - scos * pivotX + ssin * pivotY),
    ty: roundFloat(sprite.canvasAnchor.y - ssin * pivotX - scos * pivotY),
  };
};

export const buildSpumSkiaAtlasBatches = (scene: SpumSkiaAtlasScene): SpumSkiaAtlasBatch[] => {
  const batches: SpumSkiaAtlasBatch[] = [];

  for (const sprite of scene.sprites) {
    const sourceRect = getSourceRect(sprite);
    const lastBatch = batches[batches.length - 1];
    const batch =
      lastBatch?.bundledPath === sprite.bundledPath
        ? lastBatch
        : {
            bundledPath: sprite.bundledPath,
            sprites: [],
          };

    if (batch !== lastBatch) {
      batches.push(batch);
    }

    batch.sprites.push({
      key: sprite.key,
      sourceRect,
      ...(sprite.tintColor ? { tintColor: sprite.tintColor } : {}),
      transform: buildTransform(sprite, sourceRect),
    });
  }

  return batches;
};
