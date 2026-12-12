/** 실제 번들로 미러링, 비균일 배율, 색상과 장비 정렬을 검증한다. */
import { SPUM_RUNTIME_ATLAS_MANIFEST, SPUM_RUNTIME_MANIFEST } from '../generated';
import { JsCharacterRuntime } from '../runtime';
import { buildSpumSprites, getSpumSceneFrame } from './spumSprites';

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

describe('buildSpumSprites', () => {
  it.each(['#000000', '#000'])('일반 검정 헤어 %s는 카드와 같은 명암을 사용한다', async (hex) => {
    const runtime = await makeRuntime();
    const result = await runtime.syncAvatar(
      [
        {
          id: 1,
          name: 'New_Hair_01',
          itemType: { id: 1, name: 'Hair' },
          point: 0,
          unityFilePath: 'Assets/05.Resource/Hair/',
          filePath: 'New_Hair_01',
        },
      ],
      hex,
    );
    expect(result).toBe('applied');
    const hair = buildSpumSprites({
      runtime,
      manifest: SPUM_RUNTIME_MANIFEST,
      canvasSize: CANVAS,
    }).find((sprite) => sprite.path.endsWith('/7_Hair'));
    expect(hair?.color).toMatchObject({ r: 26 / 255, g: 26 / 255, b: 26 / 255 });
  });

  it('기본 아바타는 그림자+바디+눈 스프라이트를 산출한다 (§2.5 완전체)', async () => {
    const runtime = await makeRuntime();
    const sprites = buildSpumSprites({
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
    const sprites = buildSpumSprites({
      runtime,
      manifest: SPUM_RUNTIME_MANIFEST,
      canvasSize: CANVAS,
    });
    const shadow = sprites.find((sprite) => sprite.path.includes('Shadow'))!;

    // renderer color = (0, 0, 0, 0.561) — 캐릭터 프리팹 실측 (명세 §7 G7)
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
    const sprites = buildSpumSprites({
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
      buildSpumSprites({ runtime, manifest: SPUM_RUNTIME_MANIFEST, canvasSize: CANVAS }),
    ).toEqual([]);
  });
});

it('keeps both pant legs aligned with the feet across all share poses', async () => {
  const runtime = await makeRuntime();
  const pants = SPUM_RUNTIME_MANIFEST.itemSprites.filter((item) => item.category === 'Pant');
  expect(pants).toHaveLength(12);
  for (const { name } of pants) {
    const result = await runtime.syncAvatar(
      [
        {
          id: 3,
          name,
          itemType: { id: 3, name: 'Pant' },
          point: 0,
          unityFilePath: 'Assets/05.Resource/Pant/',
          filePath: name,
        },
      ],
      undefined,
    );
    expect(result).toBe('applied');
    const parts = runtime.getCurrentFrame()!.renderList;
    for (const side of ['L', 'R']) {
      const leg = parts.find((part) => part.path.endsWith(side + '_Cloth'));
      expect(leg?.avatarSprite?.itemName).toBe(name);
    }
    for (const motion of SPUM_RUNTIME_MANIFEST.requiredMotions) {
      await runtime.setCharacterMotion(motion);
      await runtime.setAnimationNormalizedTime(0.68);
      const sprites = buildSpumSprites({
        runtime,
        manifest: SPUM_RUNTIME_MANIFEST,
        canvasSize: CANVAS,
      });
      const origin = (suffix: string) => {
        const { matrix: m, clipRect: r } = sprites.find((s) => s.path.endsWith(suffix))!;
        return [m[0]! * r.x + m[1]! * r.y + m[2]!, m[3]! * r.x + m[4]! * r.y + m[5]!] as const;
      };
      for (const side of ['L', 'R']) {
        const foot = origin(side + '_Foot');
        const leg = origin(side + '_Cloth');
        expect(leg[0]).toBeCloseTo(foot[0], 5);
        expect(leg[1]).toBeCloseTo(foot[1], 5);
      }
    }
  }
});
