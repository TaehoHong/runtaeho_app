/** 아틀라스 좌표를 캔버스에 투영하는 행렬과 색상을 계산한다. */
import { buildSproutSprites } from './sproutSprites';
import hairPalette from '../../avatar/models/hairPalette.json';
import { expandHairColorHex } from '../../avatar/models/avatarConstants';
import { composeNodeMatrices, multiplyMat, type Mat2x3 } from '../rendering/spumMatrices';
import type { SpumFrameRenderLayer } from '../rendering/spumFrameDrawCommands';
import type { JsCharacterRuntime, JsCharacterRuntimeManifest } from '../runtime/JsCharacterRuntime';

export interface SpumSpriteColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

export interface SpumSprite {
  key: string;
  path: string;
  sortingOrder: number;
  bundledPath: string;
  /** 아틀라스 내 스프라이트 영역 — 이 영역만 클립해서 그린다 */
  clipRect: { x: number; y: number; width: number; height: number };
  /** 아틀라스 텍셀 좌표 → 캔버스 좌표 완전 아핀 (row-major 3×3, Skia.Matrix 입력) */
  matrix: [number, number, number, number, number, number, number, number, number];
  /** 곱연산 착색 (renderer color, 기능 틴트가 rgb 우선). 흰색이면 null */
  color: SpumSpriteColor | null;
}

export interface BuildSpumSpritesOptions {
  track?: 'login' | 'running' | 'avatar' | undefined;
  runtime: Pick<JsCharacterRuntime, 'getCurrentFrame' | 'getCurrentRenderLayers' | 'getState'> &
    Partial<Pick<JsCharacterRuntime, 'sproutMotion'>>;
  /** 런타임에 주입한 것과 동일한 매니페스트 (프리팹·애니메이션 접근용) */
  manifest: JsCharacterRuntimeManifest;
  canvasSize: { width: number; height: number };
}

// SampleScene uses a camera half-height of 5 and a SPUM parent scale of 3.
const SCENE_HEIGHT_IN_UNITS = 10;
const CHARACTER_PARENT_SCALE = 3;
// The SampleScene parent is rotated 180° about Y and 5° about Z.
const PARENT_TILT = (5 * Math.PI) / 180;
const COS_TILT = Math.cos(PARENT_TILT);
const SIN_TILT = Math.sin(PARENT_TILT);

export function getSpumSceneFrame(width: number, height: number) {
  const side = Math.max(width, height);
  // Both native hosts clipped a square render buffer, bottom-aligned in a wide view.
  return { side, x: (width - side) / 2, y: height - side };
}

const parseHexRgb = (hex: string): { r: number; g: number; b: number } | null => {
  const match = hex.trim().match(/^#?([0-9a-fA-F]{6})$/);
  if (!match) {
    return null;
  }
  const value = Number.parseInt(match[1]!, 16);
  return {
    r: ((value >> 16) & 0xff) / 255,
    g: ((value >> 8) & 0xff) / 255,
    b: (value & 0xff) / 255,
  };
};

/** 텍셀 (u,v) [top-left] → 캐릭터 로컬 좌표 (피벗 원점, y 반전, PPU 나눔) */
const texelToLocalMat = (layer: SpumFrameRenderLayer): Mat2x3 | null => {
  const rect = layer.sourceRect;
  const pivot = layer.pivot;
  if (!rect || !pivot || layer.pixelsToUnits <= 0) {
    return null;
  }
  const pivotPxX = pivot.x * rect.width;
  const pivotPxY = pivot.y * rect.height;
  const inversePpu = 1 / layer.pixelsToUnits;
  return {
    a: inversePpu,
    b: 0,
    c: 0,
    d: -inversePpu,
    e: -pivotPxX * inversePpu,
    f: (rect.height - pivotPxY) * inversePpu,
  };
};

const resolveColor = (
  layer: SpumFrameRenderLayer,
  rendererColor: SpumSpriteColor | undefined,
  defaultHair: string | undefined,
): SpumSpriteColor | null => {
  // 착색 우선순위: 기능 틴트(hairColor/eyeColor — 캐릭터에서 렌더러 컬러를 바꾸는
  // 조작에 해당) > 프리팹 renderer color. 알파는 항상 renderer color를 따른다.
  let tint = layer.tintColor?.trim();
  if (layer.avatarSprite?.part === 'Hair' && tint) tint = expandHairColorHex(tint);
  if (
    layer.avatarSprite?.part === 'Hair' &&
    tint?.replace(/^#/, '') === hairPalette[1].hex.slice(1)
  ) {
    // 기본 헤어는 프리팹의 남색, 나머지는 카드와 동일한 검정 명암을 사용한다.
    if (layer.avatarSprite.itemName === defaultHair) return rendererColor ?? null;
    tint = hairPalette[1].tint;
  }
  const featureRgb = tint ? parseHexRgb(tint) : null;
  if (featureRgb) {
    return { ...featureRgb, a: rendererColor?.a ?? 1 };
  }
  if (rendererColor) {
    return rendererColor;
  }
  return null;
};

export const buildSpumSprites = (options: BuildSpumSpritesOptions): SpumSprite[] => {
  const { runtime, manifest, canvasSize } = options;

  const state = runtime.getState();
  if (!state.transform.visible) {
    return [];
  }
  if (runtime.sproutMotion) {
    const sprites = buildSproutSprites(
      runtime.sproutMotion,
      state,
      {
        ...getSpumSceneFrame(canvasSize.width, canvasSize.height),
        edge: Math.min(canvasSize.width, canvasSize.height),
      },
      options.track,
    );
    if (sprites) return sprites;
  }
  const frame = runtime.getCurrentFrame();
  const renderLayers = runtime.getCurrentRenderLayers(frame);
  if (!frame || !renderLayers) {
    return [];
  }
  const prefab = manifest.prefabs.find((candidate) => candidate.source === frame.prefabSource);
  if (!prefab) {
    return [];
  }

  const matrixByPath = composeNodeMatrices(prefab, frame.pose);
  const hairGuid = prefab.nodes.find((node) => node.spriteRenderer?.matching?.partType === 'Hair')
    ?.spriteRenderer?.sprite?.guid;
  const defaultHair = manifest.itemSprites.find((item) => item.guid === hairGuid)?.name;
  const rendererColorByPath = new Map<string, SpumSpriteColor>(
    prefab.nodes
      .filter((node) => node.spriteRenderer?.color)
      .map((node) => [node.path, node.spriteRenderer!.color!]),
  );

  const scene = getSpumSceneFrame(canvasSize.width, canvasSize.height);
  const pixelsPerUnit =
    (scene.side / SCENE_HEIGHT_IN_UNITS) * CHARACTER_PARENT_SCALE * state.transform.scale;
  const screenMat: Mat2x3 = {
    a: -COS_TILT * pixelsPerUnit,
    b: -SIN_TILT * pixelsPerUnit,
    c: SIN_TILT * pixelsPerUnit,
    d: -COS_TILT * pixelsPerUnit,
    e: scene.x + scene.side * state.transform.x,
    f: scene.y + scene.side * state.transform.y,
  };

  const sprites: SpumSprite[] = [];
  for (const layer of renderLayers.layers) {
    const nodeMat = matrixByPath.get(layer.path);
    const localMat = texelToLocalMat(layer);
    const rect = layer.sourceRect;
    if (!nodeMat || !localMat || !rect) {
      continue;
    }
    // 텍셀 원점을 아틀라스 절대좌표로 — 컴포넌트는 아틀라스 이미지를 통째로
    // 이 행렬로 그리고 clipRect로 잘라낸다
    const spriteToScreen = multiplyMat(screenMat, multiplyMat(nodeMat, localMat));
    const atlasToScreen = multiplyMat(spriteToScreen, {
      a: 1,
      b: 0,
      c: 0,
      d: 1,
      e: -rect.x,
      f: -rect.y,
    });
    sprites.push({
      key: layer.key,
      path: layer.path,
      sortingOrder: layer.sortingOrder,
      bundledPath: layer.bundledPath,
      clipRect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
      matrix: [
        atlasToScreen.a,
        atlasToScreen.c,
        atlasToScreen.e,
        atlasToScreen.b,
        atlasToScreen.d,
        atlasToScreen.f,
        0,
        0,
        1,
      ],
      color: resolveColor(layer, rendererColorByPath.get(layer.path), defaultHair),
    });
  }

  return sprites;
};
