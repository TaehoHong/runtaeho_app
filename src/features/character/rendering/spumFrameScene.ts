import type {
  MissingSpumFrameDrawCommandAsset,
  SpumFrameDrawSkip,
  SpumFrameRenderLayer,
  SpumFrameRenderLayers,
} from './spumFrameDrawCommands';

export type { SpumFrameRenderLayers } from './spumFrameDrawCommands';

export type SpumFrameSceneGeometryIssueReason = 'missing-pivot';

export interface SpumFrameSceneSize {
  width: number;
  height: number;
}

export interface SpumFrameScenePoint {
  x: number;
  y: number;
}

export interface SpumFrameSceneRect extends SpumFrameScenePoint, SpumFrameSceneSize {}

export interface SpumFrameSceneSprite {
  key: string;
  path: string;
  name: string;
  sortingOrder: number;
  bundledPath: string;
  sourceRect?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  sourceSize: SpumFrameSceneSize;
  canvasAnchor: SpumFrameScenePoint;
  destinationRect: SpumFrameSceneRect;
  pivot: SpumFrameScenePoint;
  tintColor?: string;
  rotationDegrees: number;
  flipX: boolean;
  flipY: boolean;
  avatarSprite?: {
    itemId: number;
    itemName: string;
    part: string;
    structure: string;
  };
}

export interface SpumFrameSceneGeometryIssue {
  commandKey: string;
  path: string;
  reason: SpumFrameSceneGeometryIssueReason;
}

export interface SpumFrameScene {
  canvasSize: SpumFrameSceneSize;
  origin: SpumFrameScenePoint;
  pixelsPerUnit: number;
  sprites: SpumFrameSceneSprite[];
  skipped: SpumFrameDrawSkip[];
  missingAssets: MissingSpumFrameDrawCommandAsset[];
  missingGeometry: SpumFrameRenderLayers['missingGeometry'];
  missingSceneGeometry: SpumFrameSceneGeometryIssue[];
}

export interface BuildSpumFrameSceneOptions {
  canvasSize: SpumFrameSceneSize;
  origin: SpumFrameScenePoint;
  pixelsPerUnit: number;
}

const roundFloat = (value: number): number => {
  const rounded = Number(value.toFixed(10));
  return Object.is(rounded, -0) ? 0 : rounded;
};

const getCanvasAnchor = (
  layer: SpumFrameRenderLayer,
  options: BuildSpumFrameSceneOptions,
): SpumFrameScenePoint => ({
  x: roundFloat(options.origin.x + layer.worldTransform.position.x * options.pixelsPerUnit),
  y: roundFloat(options.origin.y - layer.worldTransform.position.y * options.pixelsPerUnit),
});

const buildSceneSprite = (
  layer: SpumFrameRenderLayer,
  options: BuildSpumFrameSceneOptions,
): SpumFrameSceneSprite | null => {
  if (!layer.pivot) {
    return null;
  }

  const canvasAnchor = getCanvasAnchor(layer, options);
  const width = roundFloat(layer.sizeUnits.width * options.pixelsPerUnit);
  const height = roundFloat(layer.sizeUnits.height * options.pixelsPerUnit);

  return {
    key: layer.key,
    path: layer.path,
    name: layer.name,
    sortingOrder: layer.sortingOrder,
    bundledPath: layer.bundledPath,
    ...(layer.sourceRect ? { sourceRect: layer.sourceRect } : {}),
    sourceSize: layer.sourceSize,
    canvasAnchor,
    destinationRect: {
      x: roundFloat(canvasAnchor.x - width * layer.pivot.x),
      y: roundFloat(canvasAnchor.y - height * (1 - layer.pivot.y)),
      width,
      height,
    },
    pivot: layer.pivot,
    ...(layer.tintColor ? { tintColor: layer.tintColor } : {}),
    rotationDegrees: roundFloat(-layer.worldTransform.rotationDegrees),
    flipX: layer.worldTransform.scale.x < 0,
    flipY: layer.worldTransform.scale.y < 0,
    ...(layer.avatarSprite ? { avatarSprite: layer.avatarSprite } : {}),
  };
};

export const buildSpumFrameScene = (
  renderLayers: SpumFrameRenderLayers,
  options: BuildSpumFrameSceneOptions,
): SpumFrameScene => {
  const sprites: SpumFrameSceneSprite[] = [];
  const missingSceneGeometry: SpumFrameSceneGeometryIssue[] = [];

  for (const layer of renderLayers.layers) {
    const sprite = buildSceneSprite(layer, options);
    if (!sprite) {
      missingSceneGeometry.push({
        commandKey: layer.key,
        path: layer.path,
        reason: 'missing-pivot',
      });
      continue;
    }

    sprites.push(sprite);
  }

  return {
    canvasSize: options.canvasSize,
    origin: options.origin,
    pixelsPerUnit: options.pixelsPerUnit,
    sprites,
    skipped: renderLayers.skipped,
    missingAssets: renderLayers.missingAssets,
    missingGeometry: renderLayers.missingGeometry,
    missingSceneGeometry,
  };
};
