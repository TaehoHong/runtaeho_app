/**
 * 유니티 충실 스프라이트 빌더 테스트 — 실제 생성 매니페스트로 스튜디오에서
 * 검증된 사실(G2 미러·G3 비균일 스케일·G7 renderer color)을 앱 포트에 고정한다.
 */

import {
  SPUM_RUNTIME_ATLAS_MANIFEST,
  SPUM_RUNTIME_MANIFEST,
} from '../generated';
import { JsCharacterRuntime } from '../runtime';
import { buildSpumUnitySprites, getSpumSceneFrame } from './spumUnitySprites';

const CANVAS = { width: 256, height: 256 };

const makeRuntime = async (): Promise<JsCharacterRuntime> => {
  const runtime = new JsCharacterRuntime({
    spumManifest: SPUM_RUNTIME_MANIFEST,
    spumAtlasManifest: SPUM_RUNTIME_ATLAS_MANIFEST,
  });
  await runtime.syncAvatar([], undefined);
  await runtime.setCharacterMotion('IDLE');
  await runtime.setAnimationNormalizedTime(0);
  await runtime.setCharacterPosition(0.5, 0.5);
  await runtime.setCharacterScale(2);
  await runtime.setCharacterVisible(true);
  return runtime;
};

describe('buildSpumUnitySprites', () => {
  it('기본 아바타는 그림자+바디+눈 스프라이트를 산출한다 (§2.5 완전체)', async () => {
    const runtime = await makeRuntime();
    const sprites = buildSpumUnitySprites({
      runtime,
      manifest: SPUM_RUNTIME_MANIFEST,
      canvasSize: CANVAS,
    });

    expect(sprites.length).toBeGreaterThanOrEqual(11);
    expect(sprites.some((sprite) => sprite.path.includes('Shadow'))).toBe(true);
    expect(sprites.some((sprite) => sprite.path.endsWith('5_Head'))).toBe(true);
  });

  it('G3+G7: 그림자는 비균일 스케일 행렬 + 검정 반투명 renderer color로 산출된다', async () => {
    const runtime = await makeRuntime();
    const sprites = buildSpumUnitySprites({
      runtime,
      manifest: SPUM_RUNTIME_MANIFEST,
      canvasSize: CANVAS,
    });
    const shadow = sprites.find((sprite) => sprite.path.includes('Shadow'))!;

    // renderer color = (0, 0, 0, 0.561) — 유니티 프리팹 실측 (명세 §7 G7)
    expect(shadow.color).not.toBeNull();
    expect(shadow.color!.r).toBe(0);
    expect(shadow.color!.a).toBeCloseTo(0.5607843, 4);

    // 비균일 스케일 (0.05, 0.015) — x/y 축 스케일 크기가 다르다 (RSXform 표현 불가)
    const scaleX = Math.hypot(shadow.matrix[0], shadow.matrix[3]);
    const scaleY = Math.hypot(shadow.matrix[1], shadow.matrix[4]);
    expect(scaleX / scaleY).toBeCloseTo(0.05 / 0.015, 3);
  });

  it('crops the same square scene from the bottom in a wide avatar preview', () => {
    expect(getSpumSceneFrame(350, 200)).toEqual({ side: 350, x: 0, y: -150 });
    expect(getSpumSceneFrame(200, 350)).toEqual({ side: 350, x: -75, y: 0 });
  });

  it('G2: 왼눈은 미러 행렬(가로 부호 반전)로 산출된다', async () => {
    const runtime = await makeRuntime();
    const sprites = buildSpumUnitySprites({
      runtime,
      manifest: SPUM_RUNTIME_MANIFEST,
      canvasSize: CANVAS,
    });
    const leftEye = sprites.find((sprite) => sprite.path.includes('P_LEye/PivotFront'))!;
    const rightEye = sprites.find((sprite) => sprite.path.includes('P_REye/PivotFront'))!;

    // The scene parent mirrors the full rig. The eyes retain opposite handedness.
    const det = (m: readonly number[]): number => m[0]! * m[4]! - m[1]! * m[3]!;
    expect(det(leftEye.matrix)).toBeGreaterThan(0);
    expect(det(rightEye.matrix)).toBeLessThan(0);

    // 눈 renderer color(어두운 빨강)가 실려 있다 (G7)
    expect(leftEye.color).not.toBeNull();
    expect(leftEye.color!.r).toBeGreaterThan(leftEye.color!.b);
  });

  it('숨김 상태(visible=false)면 빈 목록', async () => {
    const runtime = await makeRuntime();
    await runtime.setCharacterVisible(false);
    expect(
      buildSpumUnitySprites({ runtime, manifest: SPUM_RUNTIME_MANIFEST, canvasSize: CANVAS })
    ).toEqual([]);
  });
});
