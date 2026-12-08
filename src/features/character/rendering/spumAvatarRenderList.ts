import type {
  ResolvedSpumAvatarSprite,
  SpumImageSize,
  SpumItemSubSprite,
} from '../avatar/spumAvatarSpriteResolver';
import type { SpumRenderPart, SpumSpriteReference } from './spumRenderList';

export interface AppliedSpumAvatarSprite {
  itemId: number;
  part: string;
  category: string;
  itemName: string;
  image: string;
  guid: string;
  pixelsToUnits?: number;
  imageSize?: SpumImageSize;
  structure: string;
  subSprite?: SpumItemSubSprite;
  hairColor?: string;
}

export interface SpumAvatarRenderPart extends SpumRenderPart {
  avatarSprite?: AppliedSpumAvatarSprite;
}

export type SpumAvatarRenderSlotIssueReason = 'missing-sub-sprite';

export interface SpumAvatarRenderSlotIssue {
  path: string;
  partType: string;
  structure: string;
  itemId: number;
  itemName: string;
  reason: SpumAvatarRenderSlotIssueReason;
}

export interface ApplySpumAvatarSpritesToRenderListInput {
  renderList: readonly SpumRenderPart[];
  avatarSprites: readonly ResolvedSpumAvatarSprite[];
  clearMissingSubSpriteSlots?: boolean;
}

export interface ApplySpumAvatarSpritesToRenderListResult {
  renderList: SpumAvatarRenderPart[];
  unresolvedSlots: SpumAvatarRenderSlotIssue[];
}

const toSpriteReference = (
  sprite: ResolvedSpumAvatarSprite,
  subSprite?: SpumItemSubSprite,
): SpumSpriteReference => ({
  guid: sprite.sprite.guid,
  type: 3,
  ...(subSprite?.fileID ? { fileID: subSprite.fileID } : {}),
});

const findMatchingSubSprite = (
  sprite: ResolvedSpumAvatarSprite,
  structure: string,
): SpumItemSubSprite | undefined =>
  sprite.sprite.sprites?.find((subSprite) => subSprite.name === structure);

const indexAvatarSpritesByPart = (
  avatarSprites: readonly ResolvedSpumAvatarSprite[],
): Map<string, ResolvedSpumAvatarSprite> => {
  const indexed = new Map<string, ResolvedSpumAvatarSprite>();
  for (const sprite of avatarSprites) {
    indexed.set(sprite.part, sprite);
  }
  return indexed;
};

export const applySpumAvatarSpritesToRenderList = ({
  renderList,
  avatarSprites,
  clearMissingSubSpriteSlots = false,
}: ApplySpumAvatarSpritesToRenderListInput): ApplySpumAvatarSpritesToRenderListResult => {
  const avatarSpriteByPart = indexAvatarSpritesByPart(avatarSprites);
  const unresolvedSlots: SpumAvatarRenderSlotIssue[] = [];

  return {
    renderList: renderList.map((part) => {
      const matching = part.matching;
      if (!matching) {
        return { ...part };
      }

      const avatarSprite = avatarSpriteByPart.get(matching.partType);
      if (!avatarSprite) {
        return { ...part };
      }

      const subSprite =
        matching.partType === 'Hair'
          ? undefined
          : findMatchingSubSprite(avatarSprite, matching.structure);

      if (matching.partType !== 'Hair' && !subSprite) {
        unresolvedSlots.push({
          path: part.path,
          partType: matching.partType,
          structure: matching.structure,
          itemId: avatarSprite.itemId,
          itemName: avatarSprite.itemName,
          reason: 'missing-sub-sprite',
        });
        return {
          ...part,
          ...(clearMissingSubSpriteSlots ? { sprite: null } : {}),
        };
      }

      return {
        ...part,
        sprite: toSpriteReference(avatarSprite, subSprite),
        avatarSprite: {
          itemId: avatarSprite.itemId,
          part: avatarSprite.part,
          category: avatarSprite.category,
          itemName: avatarSprite.itemName,
          image: avatarSprite.sprite.image,
          guid: avatarSprite.sprite.guid,
          ...(avatarSprite.sprite.pixelsToUnits
            ? { pixelsToUnits: avatarSprite.sprite.pixelsToUnits }
            : {}),
          ...(avatarSprite.sprite.imageSize ? { imageSize: avatarSprite.sprite.imageSize } : {}),
          structure: matching.structure,
          ...(subSprite ? { subSprite } : {}),
          ...(avatarSprite.hairColor ? { hairColor: avatarSprite.hairColor } : {}),
        },
      };
    }),
    unresolvedSlots,
  };
};
