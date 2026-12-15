import type { AppliedSpumAvatarSprite } from './spumAvatarRenderList';
import type { SpumCharacterFrame } from './spumCharacterFrame';
import type { SpumSpriteReference, SpumWorldTransform2D } from './spumRenderList';

export type SpumFrameDrawSkipReason =
  'not-visible' | 'missing-sprite' | 'missing-sprite-asset' | 'missing-image';

export interface SpumFrameDrawCommand {
  key: string;
  path: string;
  name: string;
  sortingOrder: number;
  image: string;
  sprite: SpumSpriteReference;
  sourceRect?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  sourceSize?: {
    width: number;
    height: number;
  };
  pivot?: {
    x: number;
    y: number;
  };
  pixelsToUnits?: number;
  tintColor?: string;
  worldTransform: SpumWorldTransform2D;
  avatarSprite?: {
    itemId: number;
    itemName: string;
    part: string;
    structure: string;
  };
}

export interface SpumFrameAssetManifestEntry {
  image: string;
  bundledPath: string;
}

export interface SpumFrameAssetManifest {
  assets: readonly SpumFrameAssetManifestEntry[];
}

export interface SpumFrameAtlasSprite {
  image: string;
  rect: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  sourceSize?: {
    width: number;
    height: number;
  };
}

export interface SpumFrameAtlasManifestEntry {
  category: string;
  bundledPath: string;
  imageCount: number;
  size: {
    width: number;
    height: number;
  };
  sprites: readonly SpumFrameAtlasSprite[];
}

export interface SpumFrameAtlasManifest {
  atlases: readonly SpumFrameAtlasManifestEntry[];
}

export interface BoundSpumFrameDrawCommand extends SpumFrameDrawCommand {
  bundledPath: string;
}

export interface MissingSpumFrameDrawCommandAsset {
  image: string;
  commandKey: string;
  path: string;
}

export interface BoundSpumFrameDrawCommands {
  commands: BoundSpumFrameDrawCommand[];
  skipped: SpumFrameDrawSkip[];
  missingAssets: MissingSpumFrameDrawCommandAsset[];
}

export type SpumFrameRenderLayerGeometryIssueReason =
  'missing-source-size' | 'missing-pixels-to-units';

export interface SpumFrameRenderLayer {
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
  sourceSize: {
    width: number;
    height: number;
  };
  pixelsToUnits: number;
  sizeUnits: {
    width: number;
    height: number;
  };
  pivot?: {
    x: number;
    y: number;
  };
  tintColor?: string;
  worldTransform: SpumWorldTransform2D;
  avatarSprite?: {
    itemId: number;
    itemName: string;
    part: string;
    structure: string;
  };
}

export interface SpumFrameRenderLayerGeometryIssue {
  commandKey: string;
  path: string;
  reason: SpumFrameRenderLayerGeometryIssueReason;
}

export interface SpumFrameRenderLayers {
  layers: SpumFrameRenderLayer[];
  skipped: SpumFrameDrawSkip[];
  missingAssets: MissingSpumFrameDrawCommandAsset[];
  missingGeometry: SpumFrameRenderLayerGeometryIssue[];
}

export interface SpumFrameSpriteAsset {
  source: string;
  image: string;
  name: string;
  guid: string;
  pivot?: {
    x: number;
    y: number;
  };
  pixelsToUnits?: number;
  imageSize?: {
    width: number;
    height: number;
  };
  sprites?: {
    name: string;
    fileID?: string;
    rect?: {
      x: number;
      y: number;
      width: number;
      height: number;
    };
    pivot?: {
      x: number;
      y: number;
    };
  }[];
}

export interface SpumFrameDrawSkip {
  path: string;
  name: string;
  sortingOrder: number;
  reason: SpumFrameDrawSkipReason;
}

export interface SpumFrameDrawCommands {
  commands: SpumFrameDrawCommand[];
  skipped: SpumFrameDrawSkip[];
}

export interface BuildSpumFrameDrawCommandsOptions {
  spriteAssets?: readonly SpumFrameSpriteAsset[];
}

const hasDrawableSpriteAsset = (sprite: SpumSpriteReference): boolean =>
  !!sprite.guid && sprite.fileID !== '0';

// 런타임 번들은 불변이다. 교체된 자료는 별도로 인덱싱하고 이전 자료는 붙잡지 않는다.
function cacheManifestIndex<T extends object, V>(build: (source: T) => Map<string, V>) {
  const cache = new WeakMap<T, Map<string, V>>();
  return (source: T) => {
    let index = cache.get(source);
    if (!index) {
      index = build(source);
      cache.set(source, index);
    }
    return index;
  };
}

const indexSpriteAssetsByGuid = cacheManifestIndex(
  (spriteAssets: readonly SpumFrameSpriteAsset[]): Map<string, SpumFrameSpriteAsset> => {
    const indexed = new Map<string, SpumFrameSpriteAsset>();
    for (const asset of spriteAssets) {
      indexed.set(asset.guid, asset);
    }
    return indexed;
  },
);

const indexAssetManifestByImage = cacheManifestIndex(
  (assetManifest: SpumFrameAssetManifest): Map<string, SpumFrameAssetManifestEntry> => {
    const indexed = new Map<string, SpumFrameAssetManifestEntry>();
    for (const asset of assetManifest.assets) {
      indexed.set(asset.image, asset);
    }
    return indexed;
  },
);

const indexAtlasManifestByImage = cacheManifestIndex(
  (
    atlasManifest: SpumFrameAtlasManifest,
  ): Map<string, { atlas: SpumFrameAtlasManifestEntry; sprite: SpumFrameAtlasSprite }> => {
    const indexed = new Map<
      string,
      { atlas: SpumFrameAtlasManifestEntry; sprite: SpumFrameAtlasSprite }
    >();

    for (const atlas of atlasManifest.atlases) {
      for (const sprite of atlas.sprites) {
        indexed.set(sprite.image, { atlas, sprite });
      }
    }

    return indexed;
  },
);

const findAssetSubSprite = (asset: SpumFrameSpriteAsset | undefined, sprite: SpumSpriteReference) =>
  asset?.sprites?.find((subSprite) => subSprite.fileID === sprite.fileID);

const getImage = ({
  avatarSprite,
  sprite,
  spriteAssetsByGuid,
}: {
  avatarSprite: AppliedSpumAvatarSprite | undefined;
  sprite: SpumSpriteReference;
  spriteAssetsByGuid: Map<string, SpumFrameSpriteAsset>;
}): string | null =>
  avatarSprite?.image ??
  (sprite.guid ? (spriteAssetsByGuid.get(sprite.guid)?.image ?? null) : null);

const getCommandKey = (path: string, sprite: SpumSpriteReference): string =>
  `${path}#${sprite.fileID ?? sprite.guid ?? 'sprite'}`;

const getSourceSize = ({
  sourceRect,
  avatarSprite,
  spriteAsset,
}: {
  sourceRect:
    | {
        width: number;
        height: number;
      }
    | undefined;
  avatarSprite: AppliedSpumAvatarSprite | undefined;
  spriteAsset: SpumFrameSpriteAsset | undefined;
}) => {
  if (sourceRect) {
    return {
      width: sourceRect.width,
      height: sourceRect.height,
    };
  }

  return avatarSprite?.imageSize ?? spriteAsset?.imageSize;
};

const toPngTopLeftSourceRect = (
  sourceRect:
    | {
        x: number;
        y: number;
        width: number;
        height: number;
      }
    | undefined,
  sourceImageSize:
    | {
        width: number;
        height: number;
      }
    | undefined,
) => {
  if (!sourceRect || !sourceImageSize) {
    return sourceRect;
  }

  return {
    ...sourceRect,
    y: sourceImageSize.height - sourceRect.y - sourceRect.height,
  };
};

export const buildSpumFrameDrawCommands = (
  frame: SpumCharacterFrame,
  options: BuildSpumFrameDrawCommandsOptions = {},
): SpumFrameDrawCommands => {
  const commands: SpumFrameDrawCommand[] = [];
  const skipped: SpumFrameDrawSkip[] = [];
  const spriteAssetsByGuid = indexSpriteAssetsByGuid(options.spriteAssets ?? []);

  for (const part of frame.renderList) {
    if (!part.visible) {
      skipped.push({
        path: part.path,
        name: part.name,
        sortingOrder: part.sortingOrder,
        reason: 'not-visible',
      });
      continue;
    }

    if (!part.sprite) {
      skipped.push({
        path: part.path,
        name: part.name,
        sortingOrder: part.sortingOrder,
        reason: 'missing-sprite',
      });
      continue;
    }

    if (!hasDrawableSpriteAsset(part.sprite)) {
      skipped.push({
        path: part.path,
        name: part.name,
        sortingOrder: part.sortingOrder,
        reason: 'missing-sprite-asset',
      });
      continue;
    }

    const image = getImage({
      avatarSprite: part.avatarSprite,
      sprite: part.sprite,
      spriteAssetsByGuid,
    });
    if (!image) {
      skipped.push({
        path: part.path,
        name: part.name,
        sortingOrder: part.sortingOrder,
        reason: 'missing-image',
      });
      continue;
    }

    const spriteAsset = part.sprite.guid ? spriteAssetsByGuid.get(part.sprite.guid) : undefined;
    const assetSubSprite = findAssetSubSprite(spriteAsset, part.sprite);
    const rawSourceRect = part.avatarSprite?.subSprite?.rect ?? assetSubSprite?.rect;
    const sourceImageSize = part.avatarSprite?.imageSize ?? spriteAsset?.imageSize;
    const sourceRect = toPngTopLeftSourceRect(rawSourceRect, sourceImageSize);
    const pivot =
      part.avatarSprite?.subSprite?.pivot ?? assetSubSprite?.pivot ?? spriteAsset?.pivot;
    const sourceSize = getSourceSize({
      sourceRect,
      avatarSprite: part.avatarSprite,
      spriteAsset,
    });
    const pixelsToUnits = part.avatarSprite?.pixelsToUnits ?? spriteAsset?.pixelsToUnits;

    commands.push({
      key: getCommandKey(part.path, part.sprite),
      path: part.path,
      name: part.name,
      sortingOrder: part.sortingOrder,
      image,
      sprite: part.sprite,
      ...(sourceRect ? { sourceRect } : {}),
      ...(sourceSize ? { sourceSize } : {}),
      ...(pivot ? { pivot } : {}),
      ...(pixelsToUnits ? { pixelsToUnits } : {}),
      ...(part.avatarSprite?.hairColor ? { tintColor: part.avatarSprite.hairColor } : {}),
      worldTransform: part.worldTransform,
      ...(part.avatarSprite
        ? {
            avatarSprite: {
              itemId: part.avatarSprite.itemId,
              itemName: part.avatarSprite.itemName,
              part: part.avatarSprite.part,
              structure: part.avatarSprite.structure,
            },
          }
        : {}),
    });
  }

  return {
    commands,
    skipped,
  };
};

export const bindSpumFrameDrawCommandAssets = (
  drawCommands: SpumFrameDrawCommands,
  assetManifest: SpumFrameAssetManifest,
): BoundSpumFrameDrawCommands => {
  const assetsByImage = indexAssetManifestByImage(assetManifest);
  const commands: BoundSpumFrameDrawCommand[] = [];
  const missingAssets: MissingSpumFrameDrawCommandAsset[] = [];

  for (const command of drawCommands.commands) {
    const asset = assetsByImage.get(command.image);
    if (!asset) {
      missingAssets.push({
        image: command.image,
        commandKey: command.key,
        path: command.path,
      });
      continue;
    }

    commands.push({
      ...command,
      bundledPath: asset.bundledPath,
    });
  }

  return {
    commands,
    skipped: drawCommands.skipped,
    missingAssets,
  };
};

export const bindSpumFrameDrawCommandAtlases = (
  drawCommands: SpumFrameDrawCommands,
  atlasManifest: SpumFrameAtlasManifest,
): BoundSpumFrameDrawCommands => {
  const atlasSpritesByImage = indexAtlasManifestByImage(atlasManifest);
  const commands: BoundSpumFrameDrawCommand[] = [];
  const missingAssets: MissingSpumFrameDrawCommandAsset[] = [];

  for (const command of drawCommands.commands) {
    const atlasSprite = atlasSpritesByImage.get(command.image);
    if (!atlasSprite) {
      missingAssets.push({
        image: command.image,
        commandKey: command.key,
        path: command.path,
      });
      continue;
    }

    const sourceRect = command.sourceRect
      ? {
          x: atlasSprite.sprite.rect.x + command.sourceRect.x,
          y: atlasSprite.sprite.rect.y + command.sourceRect.y,
          width: command.sourceRect.width,
          height: command.sourceRect.height,
        }
      : atlasSprite.sprite.rect;
    const sourceSize = command.sourceSize ??
      atlasSprite.sprite.sourceSize ?? {
        width: atlasSprite.sprite.rect.width,
        height: atlasSprite.sprite.rect.height,
      };

    commands.push({
      ...command,
      sourceRect,
      sourceSize,
      bundledPath: atlasSprite.atlas.bundledPath,
    });
  }

  return {
    commands,
    skipped: drawCommands.skipped,
    missingAssets,
  };
};

export const buildSpumFrameRenderLayers = (
  boundCommands: BoundSpumFrameDrawCommands,
): SpumFrameRenderLayers => {
  const layers: SpumFrameRenderLayer[] = [];
  const missingGeometry: SpumFrameRenderLayerGeometryIssue[] = [];

  for (const command of boundCommands.commands) {
    if (!command.sourceSize) {
      missingGeometry.push({
        commandKey: command.key,
        path: command.path,
        reason: 'missing-source-size',
      });
      continue;
    }

    if (!command.pixelsToUnits || command.pixelsToUnits <= 0) {
      missingGeometry.push({
        commandKey: command.key,
        path: command.path,
        reason: 'missing-pixels-to-units',
      });
      continue;
    }

    layers.push({
      key: command.key,
      path: command.path,
      name: command.name,
      sortingOrder: command.sortingOrder,
      bundledPath: command.bundledPath,
      ...(command.sourceRect ? { sourceRect: command.sourceRect } : {}),
      sourceSize: command.sourceSize,
      pixelsToUnits: command.pixelsToUnits,
      sizeUnits: {
        width:
          (command.sourceSize.width / command.pixelsToUnits) *
          Math.abs(command.worldTransform.scale.x),
        height:
          (command.sourceSize.height / command.pixelsToUnits) *
          Math.abs(command.worldTransform.scale.y),
      },
      ...(command.pivot ? { pivot: command.pivot } : {}),
      ...(command.tintColor ? { tintColor: command.tintColor } : {}),
      worldTransform: command.worldTransform,
      ...(command.avatarSprite ? { avatarSprite: command.avatarSprite } : {}),
    });
  }

  return {
    layers,
    skipped: boundCommands.skipped,
    missingAssets: boundCommands.missingAssets,
    missingGeometry,
  };
};
