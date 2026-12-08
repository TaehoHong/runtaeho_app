/**
 * avatar.recipe.json 계약 (아바타 스튜디오 §4.5.1) — 스튜디오에서 배치한 아바타를
 * 앱이 같은 모습·같은 위치로 재조립하기 위한 데이터.
 *
 * 배치 컨벤션 (스튜디오 프리뷰·엔진·이 앱 공통):
 *   origin = (viewportWidth × x, viewportHeight × y)
 *   ppu    = min(viewportWidth, viewportHeight) × 0.25 × scale
 * 캐릭터 서피스가 같은 식을 쓰므로 transform만 적용하면 위치가 일치한다.
 */

import type { JsCharacterRuntime } from '../runtime/JsCharacterRuntime';

export interface AvatarRecipeTransform {
  x: number;
  y: number;
  scale: number;
  rotation: number;
}

export interface AvatarRecipeItem {
  source: 'spum' | 'workspace';
  name: string;
}

export interface AvatarRecipe {
  schemaVersion: 1;
  createdAt?: string;
  viewport?: { presetId?: string; width: number; height: number };
  transform: AvatarRecipeTransform;
  /** 파트(소문자) → 아이템. 예: { hair: {source, name}, cloth: {...} } */
  items: Record<string, AvatarRecipeItem>;
  colors?: { hair?: string; eye?: string };
  background?: { type: 'color'; value: string } | { type: 'image'; id: string };
}

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));

/** 레시피 파싱·검증 — 형식 오류는 Error로 던진다 */
export const parseAvatarRecipe = (raw: unknown): AvatarRecipe => {
  const data = typeof raw === 'string' ? (JSON.parse(raw) as unknown) : raw;
  if (typeof data !== 'object' || data === null) {
    throw new Error('avatar.recipe: 객체가 아닙니다');
  }
  const recipe = data as Partial<AvatarRecipe>;
  if (recipe.schemaVersion !== 1) {
    throw new Error(`avatar.recipe: 지원하지 않는 schemaVersion (${String(recipe.schemaVersion)})`);
  }
  const transform = recipe.transform;
  if (
    !transform ||
    !isFiniteNumber(transform.x) ||
    !isFiniteNumber(transform.y) ||
    !isFiniteNumber(transform.scale) ||
    !isFiniteNumber(transform.rotation)
  ) {
    throw new Error('avatar.recipe: transform(x/y/scale/rotation)이 유효하지 않습니다');
  }
  return {
    ...recipe,
    schemaVersion: 1,
    transform: {
      x: clamp01(transform.x),
      y: clamp01(transform.y),
      scale: transform.scale,
      rotation: transform.rotation,
    },
    items: recipe.items ?? {},
  } as AvatarRecipe;
};

/** 레시피의 배치(transform)를 런타임에 적용 — 서피스가 같은 컨벤션으로 렌더한다 */
export const applyAvatarRecipeTransform = async (
  runtime: Pick<
    JsCharacterRuntime,
    'setCharacterPosition' | 'setCharacterScale' | 'setCharacterRotation'
  >,
  recipe: AvatarRecipe,
): Promise<void> => {
  await runtime.setCharacterPosition(recipe.transform.x, recipe.transform.y);
  await runtime.setCharacterScale(recipe.transform.scale);
  await runtime.setCharacterRotation(recipe.transform.rotation);
};
