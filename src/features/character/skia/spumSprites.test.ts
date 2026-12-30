/** 실제 번들로 미러링, 비균일 배율, 색상과 장비 정렬을 검증한다. */
import { SPUM_RUNTIME_ATLAS_MANIFEST, SPUM_RUNTIME_MANIFEST } from '../generated';
import sheet from '../generated/sprout.generated.json';
import { MOTIONS } from '../runtime/CharacterMotion';
import { JsCharacterRuntime } from '../runtime';
import { fitRunningTrack, runningTrackFrame } from './runningBackgrounds';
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
  it('uses a dedicated running silhouette for each hairstyle and dye', () => {
    const { IDLE, MOVE } = MOTIONS;
    for (const colors of sheet.hair) {
      for (const frames of colors) {
        const front = frames.slice(IDLE.start, IDLE.start + IDLE.frames).map(([tile]) => tile);
        for (const [tile] of frames.slice(MOVE.start, MOVE.start + MOVE.frames)) {
          expect(front).not.toContain(tile);
        }
      }
    }
  });

  it('uses identical equipment and face artwork on the track, editor and watch', async () => {
    const runtime = new JsCharacterRuntime({ sprout: true });
    const options = { runtime, manifest: SPUM_RUNTIME_MANIFEST, canvasSize: CANVAS };
    const tiles = (track?: 'running') =>
      buildSpumSprites({ ...options, track })
        .filter((s) => s.key !== 'track')
        .map((sprite) => sprite.clipRect);
    for (const motion of [
      'IDLE',
      'MOVE',
      'DAMAGED',
      'DEATH',
      'BREATHE',
      'ATTACK',
      'DOWN',
    ] as const) {
      await runtime.setCharacterMotion(motion);
      expect(tiles()).toEqual(tiles('running'));
    }
    const fringe = () =>
      buildSpumSprites(options).find((sprite) => sprite.key === 'hair')!.clipRect;
    await runtime.setCharacterMotion('IDLE');
    const front = fringe();
    await runtime.setCharacterMotion('BREATHE');
    expect(fringe()).toEqual(front);
    await runtime.setCharacterMotion('ATTACK');
    expect(fringe()).toEqual(front);
  });

  it('centers the wardrobe pose on the track and fits every animated frame', async () => {
    const runtime = new JsCharacterRuntime({ sprout: true });
    const height = 192;
    const wardrobe = (width: number) =>
      buildSpumSprites({
        runtime,
        manifest: SPUM_RUNTIME_MANIFEST,
        canvasSize: { width, height },
        track: 'avatar',
      });
    await runtime.setCharacterMotion('IDLE');
    for (const width of [280, 335, 412]) {
      const { matrix, clipRect } = wardrobe(width).find((sprite) => sprite.key === 'shoe')!;
      expect(matrix[2] + (clipRect.x + clipRect.width / 2) * matrix[0]).toBeCloseTo(width / 2);
      expect(matrix[5] + (clipRect.y + clipRect.height) * matrix[4]).toBeCloseTo(162);
    }
    for (const motion of Object.keys(MOTIONS) as (keyof typeof MOTIONS)[]) {
      await runtime.setCharacterMotion(motion);
      const { frames } = MOTIONS[motion];
      for (let i = 0; i < frames; i++) {
        await runtime.setAnimationNormalizedTime(i / frames);
        for (const { matrix, clipRect } of wardrobe(280)) {
          const top = matrix[5] + clipRect.y * matrix[4];
          expect(top).toBeGreaterThan(0);
          expect(top + clipRect.height * matrix[4]).toBeLessThan(height);
        }
      }
    }
  });

  it.each([
    [320, 200],
    [300, 440],
  ])('fills a %i × %i running view without a default track', (width, height) => {
    const { matrix, clipRect } = runningTrackFrame(fitRunningTrack(width, height), true, 3100);
    const left = matrix[2] + clipRect.x * matrix[0];
    const top = matrix[5] + clipRect.y * matrix[4];
    expect(matrix[0]).toEqual(matrix[4]);
    expect(2 * left + clipRect.width * matrix[0]).toBeCloseTo(width);
    expect(top + clipRect.height * matrix[4]).toBeCloseTo(height);
    expect(Math.max(left, top)).toBeCloseTo(0);
  });

  it('aligns all animated background frames with the original track without moving the runner', () => {
    const runtime = new JsCharacterRuntime({ sprout: true });
    const [track] = buildSpumSprites({
      runtime,
      manifest: SPUM_RUNTIME_MANIFEST,
      canvasSize: { width: 400, height: 430 },
      track: 'running',
    });
    expect(track!.key).toBe('track');
    const origin = ({ matrix, clipRect }: ReturnType<typeof runningTrackFrame>) => [
      matrix[2] + clipRect.x * matrix[0],
      matrix[5] + clipRect.y * matrix[4],
    ];
    const frames = new Set<string>();
    for (const moving of [false, true]) {
      for (let frame = 0; frame < 32; frame++) {
        const scene = runningTrackFrame(track!, moving, frame * (moving ? 100 : 160));
        expect(origin(scene)).toEqual(origin(track!));
        frames.add(JSON.stringify(scene.clipRect));
      }
    }
    expect(frames.size).toBe(64);
    expect(runningTrackFrame(track!, true, 3200)).toEqual(runningTrackFrame(track!, true, 0));
  });

  it('keeps the runner on the track without changing the shared editor camera or clothing', async () => {
    const runtime = new JsCharacterRuntime({ sprout: true });
    await runtime.setCharacterPosition(0.25, 0.6);
    await runtime.setCharacterScale(0.8);
    const options = {
      runtime,
      manifest: SPUM_RUNTIME_MANIFEST,
      canvasSize: { width: 400, height: 430 },
    };
    const before = buildSpumSprites(options);
    const track = () => buildSpumSprites({ ...options, track: 'running' });
    const feet = () => {
      const shoes = track().find((sprite) => sprite.path === 'sprout/shoe')!;
      return shoes.matrix[4] * (shoes.clipRect.y + shoes.clipRect.height) + shoes.matrix[5];
    };
    expect(feet()).toBeCloseTo(370, 0);
    expect(buildSpumSprites(options)).toEqual(before);
    await runtime.setCharacterMotion('MOVE');
    expect(feet()).toBeGreaterThan(330);
    expect(feet()).toBeLessThan(391);
    const layer = (key: string) => track().find((sprite) => sprite.key === key)!.clipRect;
    const face = layer('face');
    const hair = layer('hair');
    await runtime.syncAvatar([], '#8B4513');
    expect(layer('hair')).not.toEqual(hair);
    expect(layer('face')).toEqual(face);
    const cloth = layer('cloth');
    const pants = layer('pant');
    await runtime.syncAvatar(
      [
        {
          id: 2,
          name: 'New_Cloth_01',
          itemType: { id: 2, name: 'Cloth' },
          point: 0,
          unityFilePath: 'Assets/05.Resource/Cloth/',
          filePath: 'New_Cloth_01',
        },
      ],
      '#8B4513',
    );
    expect(layer('cloth')).not.toEqual(cloth);
    expect(layer('pant')).toEqual(pants);
    const shoe = layer('shoe');
    await runtime.syncAvatar([
      {
        id: 91,
        name: 'solar-shoes',
        itemType: { id: 4, name: 'SHOE' },
        point: 4000,
        filePath: '',
        unityFilePath: '',
      },
    ]);
    expect(layer('shoe')).not.toEqual(shoe);
    expect(layer('pant')).toEqual(pants);
    const solar = layer('shoe');
    await runtime.syncAvatar([
      {
        id: 91,
        name: 'solar-shoes',
        itemType: { id: 4, name: 'SHOE' },
        point: 4000,
        filePath: '',
        unityFilePath: '',
      },
      {
        id: 92,
        name: 'aurora-bottom',
        itemType: { id: 3, name: 'PANT' },
        point: 4000,
        filePath: '',
        unityFilePath: '',
      },
    ]);
    expect(layer('shoe')).toEqual(solar);
    expect(layer('pant')).not.toEqual(pants);
    expect(layer('face')).toEqual(face);
  });

  it('기본 지급 헤어의 검정은 새싹 명암을 유지하고 다른 염색과 헤어는 선택값을 따른다', async () => {
    const runtime = await makeRuntime();
    const hair = () =>
      buildSpumSprites({ runtime, manifest: SPUM_RUNTIME_MANIFEST, canvasSize: CANVAS }).find(
        (sprite) => sprite.path.endsWith('/7_Hair'),
      )!;
    const initial = hair();
    const equip = (name: string, color: string) =>
      runtime.syncAvatar(
        [
          {
            id: 1,
            name,
            itemType: { id: 1, name: 'Hair' },
            point: 0,
            unityFilePath: 'Assets/05.Resource/Hair/',
            filePath: name,
          },
        ],
        color,
      );
    await equip('Normal_Hair9', '#000000');
    expect(hair().clipRect).toEqual(initial.clipRect);
    expect(hair().color).toEqual(initial.color);
    expect(hair().color!.b).toBeGreaterThan(hair().color!.r);
    await equip('Normal_Hair9', '#FF0000');
    expect(hair().color).toMatchObject({ r: 1, g: 0, b: 0 });
    await equip('New_Hair_01', '#000000');
    expect(hair().clipRect).not.toEqual(initial.clipRect);
    expect(hair().color).toMatchObject({ r: 26 / 255, g: 26 / 255, b: 26 / 255 });
  });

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
      // 운동화가 발보다 넓으므로 두 스프라이트의 관절 중심을 비교한다.
      const center = (suffix: string) => {
        const { matrix: m, clipRect: r } = sprites.find((s) => s.path.endsWith(suffix))!;
        const x = r.x + r.width / 2;
        const y = r.y + r.height / 2;
        return [m[0]! * x + m[1]! * y + m[2]!, m[3]! * x + m[4]! * y + m[5]!] as const;
      };
      for (const side of ['L', 'R']) {
        const foot = center(side + '_Foot');
        const leg = center(side + '_Cloth');
        expect(leg[0]).toBeCloseTo(foot[0], 5);
        expect(leg[1]).toBeCloseTo(foot[1], 5);
      }
    }
  }
});
