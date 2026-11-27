import type { Item } from '~/features/avatar';
import { getUnityPartName } from '~/features/avatar/models/avatarConstants';

export interface SpumVector2 {
  x: number;
  y: number;
}

export interface SpumSpriteRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SpumImageSize {
  width: number;
  height: number;
}

export interface SpumItemSubSprite {
  name: string;
  fileID?: string;
  rect?: SpumSpriteRect;
  pivot?: SpumVector2;
}

export interface SpumAvatarItemSprite {
  source: string;
  image: string;
  category: string;
  name: string;
  guid: string;
  pivot?: SpumVector2;
  pixelsToUnits?: number;
  imageSize?: SpumImageSize;
  sprites?: readonly SpumItemSubSprite[];
}

export interface ResolvedSpumAvatarSprite {
  itemId: number;
  part: string;
  category: string;
  itemName: string;
  sprite: SpumAvatarItemSprite;
  hairColor?: string;
}

export type UnresolvedSpumAvatarSpriteReason =
  | 'invalid-item-type'
  | 'missing-sprite';

export interface UnresolvedSpumAvatarSprite {
  itemId: number;
  category: string;
  itemName: string;
  reason: UnresolvedSpumAvatarSpriteReason;
}

export interface ResolveSpumAvatarSpritesInput {
  items: readonly Item[];
  itemSprites: readonly SpumAvatarItemSprite[];
  hairColor?: string;
}

export interface ResolvedSpumAvatarSprites {
  resolved: ResolvedSpumAvatarSprite[];
  unresolved: UnresolvedSpumAvatarSprite[];
}

const UNITY_RESOURCE_ROOT = '05.Resource';

const stripPngExtension = (name: string): string => name.replace(/\.png$/i, '');

const spriteKey = (category: string, name: string): string => `${category}/${name}`;

const extractCategoryFromSourceAssetPath = (sourceAssetPath: string): string | undefined => {
  const segments = sourceAssetPath.replace(/\\/g, '/').split('/').filter(Boolean);
  const resourceRootIndex = segments.findIndex(
    (segment) => segment === UNITY_RESOURCE_ROOT
  );
  if (resourceRootIndex >= 0) {
    return segments[resourceRootIndex + 1];
  }

  const lastSegment = segments[segments.length - 1];
  if (!lastSegment || lastSegment.includes('.')) {
    return undefined;
  }

  return lastSegment;
};

const buildSpriteIndex = (
  itemSprites: readonly SpumAvatarItemSprite[]
): Map<string, SpumAvatarItemSprite> => {
  const index = new Map<string, SpumAvatarItemSprite>();
  for (const sprite of itemSprites) {
    const key = spriteKey(sprite.category, sprite.name);
    if (!index.has(key)) {
      index.set(key, sprite);
    }
  }
  return index;
};

export const resolveSpumAvatarSprites = ({
  items,
  itemSprites,
  hairColor,
}: ResolveSpumAvatarSpritesInput): ResolvedSpumAvatarSprites => {
  const spriteIndex = buildSpriteIndex(itemSprites);
  const resolved: ResolvedSpumAvatarSprite[] = [];
  const unresolved: UnresolvedSpumAvatarSprite[] = [];

  for (const item of items) {
    const itemName = stripPngExtension(item.name);
    const category = extractCategoryFromSourceAssetPath(item.unityFilePath) ?? '';
    let part: string;

    try {
      part = getUnityPartName(item.itemType.id);
    } catch {
      unresolved.push({
        itemId: item.id,
        category,
        itemName,
        reason: 'invalid-item-type',
      });
      continue;
    }

    const lookupCategory = category || part;
    const sprite = spriteIndex.get(spriteKey(lookupCategory, itemName));
    if (!sprite) {
      unresolved.push({
        itemId: item.id,
        category: lookupCategory,
        itemName,
        reason: 'missing-sprite',
      });
      continue;
    }

    resolved.push({
      itemId: item.id,
      part,
      category: lookupCategory,
      itemName,
      sprite,
      ...(part === 'Hair' && hairColor ? { hairColor } : {}),
    });
  }

  return { resolved, unresolved };
};
