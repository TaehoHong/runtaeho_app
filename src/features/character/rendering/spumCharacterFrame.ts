import type { Item } from '~/features/avatar';
import type { CharacterMotion } from '../runtime/CharacterMotion';
import {
  resolveSpumAvatarSprites,
  type ResolvedSpumAvatarSprite,
  type SpumAvatarItemSprite,
  type UnresolvedSpumAvatarSprite,
} from '../avatar/spumAvatarSpriteResolver';
import {
  evaluateSpumAnimationClip,
  type EvaluatedSpumAnimationPose,
  type SpumAnimationClip,
} from '../animation/spumAnimationEvaluator';
import {
  applySpumAvatarSpritesToRenderList,
  type SpumAvatarRenderPart,
  type SpumAvatarRenderSlotIssue,
} from './spumAvatarRenderList';
import { buildSpumRenderList, type SpumPrefabForRender } from './spumRenderList';

export interface SpumCharacterFrameManifest {
  animations: Partial<Record<CharacterMotion, SpumAnimationClip>>;
  prefabs: readonly SpumPrefabForRender[];
  itemSprites: readonly SpumAvatarItemSprite[];
}

export interface BuildSpumCharacterFrameInput {
  manifest: SpumCharacterFrameManifest;
  motion: CharacterMotion;
  normalizedTime: number;
  items: readonly Item[];
  hairColor?: string;
  prefabSource?: string;
  clearMissingSubSpriteSlots?: boolean;
}

export interface SpumCharacterFrame {
  motion: CharacterMotion;
  prefabSource: string;
  pose: EvaluatedSpumAnimationPose;
  sampleTimeSeconds: number;
  avatarSprites: ResolvedSpumAvatarSprite[];
  unresolvedAvatarSprites: UnresolvedSpumAvatarSprite[];
  unresolvedSlots: SpumAvatarRenderSlotIssue[];
  renderList: SpumAvatarRenderPart[];
}

const selectPrefab = (
  prefabs: readonly SpumPrefabForRender[],
  prefabSource?: string,
): SpumPrefabForRender => {
  if (prefabs.length === 0) {
    throw new Error('SPUM prefab manifest is empty');
  }

  if (!prefabSource) {
    const firstPrefab = prefabs[0];
    if (!firstPrefab) {
      throw new Error('SPUM prefab manifest is empty');
    }
    return firstPrefab;
  }

  const prefab = prefabs.find((candidate) => candidate.source === prefabSource);
  if (!prefab) {
    throw new Error(`SPUM prefab not found: ${prefabSource}`);
  }

  return prefab;
};

export const buildSpumCharacterFrame = ({
  manifest,
  motion,
  normalizedTime,
  items,
  hairColor,
  prefabSource,
  clearMissingSubSpriteSlots = true,
}: BuildSpumCharacterFrameInput): SpumCharacterFrame => {
  const animation = manifest.animations[motion];
  if (!animation) {
    throw new Error(`SPUM motion not found: ${motion}`);
  }

  const prefab = selectPrefab(manifest.prefabs, prefabSource);
  const pose = evaluateSpumAnimationClip(animation, normalizedTime);
  const baseRenderList = buildSpumRenderList(prefab, pose);
  const avatarSpriteResolution = resolveSpumAvatarSprites({
    items,
    itemSprites: manifest.itemSprites,
    ...(hairColor ? { hairColor } : {}),
  });
  const avatarRenderList = applySpumAvatarSpritesToRenderList({
    renderList: baseRenderList,
    avatarSprites: avatarSpriteResolution.resolved,
    clearMissingSubSpriteSlots,
  });

  return {
    motion,
    prefabSource: prefab.source,
    pose,
    sampleTimeSeconds: pose.sampleTimeSeconds,
    avatarSprites: avatarSpriteResolution.resolved,
    unresolvedAvatarSprites: avatarSpriteResolution.unresolved,
    unresolvedSlots: avatarRenderList.unresolvedSlots,
    renderList: avatarRenderList.renderList,
  };
};
