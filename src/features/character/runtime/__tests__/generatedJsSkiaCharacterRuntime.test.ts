import {
  clearGeneratedJsSkiaCharacterRuntimeForTests,
  getGeneratedJsSkiaCharacterRuntime,
  setGeneratedJsSkiaCaptureProvider,
} from '../generatedJsSkiaCharacterRuntime';
import { SPUM_RUNTIME_MANIFEST } from '../../generated';
import { clearJsSkiaCharacterRuntime, getCharacterRuntime } from '../characterRuntimeAccessor';
import { JsCharacterRuntime } from '../JsCharacterRuntime';
import { MOTIONS, type CharacterMotion } from '../CharacterMotion';
import { buildSpumSprites } from '../../skia/spumSprites';

describe('generated JS Skia character runtime registration', () => {
  beforeEach(() => {
    clearJsSkiaCharacterRuntime();
    clearGeneratedJsSkiaCharacterRuntimeForTests();
  });

  afterEach(() => {
    clearJsSkiaCharacterRuntime();
    clearGeneratedJsSkiaCharacterRuntimeForTests();
  });

  it('auto-registers the generated JS runtime for the default JS Skia runtime', () => {
    const runtime = getCharacterRuntime();

    expect(runtime).toBeInstanceOf(JsCharacterRuntime);
    expect((runtime as JsCharacterRuntime).getCurrentFrame()).not.toBeNull();
  });

  it('routes JS runtime capture through the generated Skia capture provider', async () => {
    const runtime = getCharacterRuntime();

    setGeneratedJsSkiaCaptureProvider(async () => 'data:image/png;base64,skia');

    await expect(runtime.captureAvatar()).resolves.toBe('data:image/png;base64,skia');

    setGeneratedJsSkiaCaptureProvider(undefined);
    await expect(runtime.captureAvatar()).rejects.toThrow(
      'JS Skia capture provider is not registered',
    );
  });

  it('produces different generated render layers across ATTACK normalized times', async () => {
    const runtime = getGeneratedJsSkiaCharacterRuntime();
    const buildLayerSignature = () =>
      JSON.stringify(
        runtime.getCurrentRenderLayers()?.layers.map((layer) => ({
          key: layer.key,
          sourceRect: layer.sourceRect,
          worldTransform: layer.worldTransform,
        })),
      );

    await runtime.syncAvatar([], '#2B1A12');
    await runtime.setCharacterMotion('ATTACK');
    await runtime.setAnimationNormalizedTime(0);
    const firstSignature = buildLayerSignature();

    await runtime.setAnimationNormalizedTime(0.35);
    const secondSignature = buildLayerSignature();

    expect(secondSignature).not.toEqual(firstSignature);
  });

  it('builds atlas-backed render layers for every required SPUM motion', async () => {
    const runtime = getGeneratedJsSkiaCharacterRuntime();

    await runtime.syncAvatar([], '#2B1A12');

    for (const motion of SPUM_RUNTIME_MANIFEST.requiredMotions as CharacterMotion[]) {
      await runtime.setCharacterMotion(motion);
      await runtime.setAnimationNormalizedTime(0.5);

      const renderLayers = runtime.getCurrentRenderLayers();

      expect(renderLayers?.layers.length).toBeGreaterThan(0);
      expect(renderLayers?.missingAssets).toEqual([]);
      expect(renderLayers?.missingGeometry).toEqual([]);
    }
  });

  it('renders the first and last share frames for all seven motions from the sprout atlas', async () => {
    const runtime = getGeneratedJsSkiaCharacterRuntime();
    expect(Object.keys(MOTIONS)).toHaveLength(7);
    for (const motion of Object.keys(MOTIONS) as CharacterMotion[]) {
      await runtime.setPoseForSlider(motion);
      for (const time of [0, 1]) {
        await runtime.setAnimationNormalizedTime(time);
        const sprites = buildSpumSprites({
          runtime,
          manifest: SPUM_RUNTIME_MANIFEST,
          canvasSize: { width: 128, height: 128 },
        });
        expect(sprites.slice(0, 6).map((sprite) => sprite.key)).toEqual([
          'body',
          'pant',
          'shoe',
          'cloth',
          'face',
          'hair',
        ]);
        expect(sprites.every((sprite) => sprite.bundledPath === 'sprout.png')).toBe(true);
      }
    }
  });

  it.each(['solar', 'aurora', 'rally', 'morning', 'mooncat', 'strawberry', 'golden'])(
    'equips %s items from the sprout atlas',
    async (theme) => {
      const runtime = getGeneratedJsSkiaCharacterRuntime();
      const items = ['Hair', 'Cloth', 'Pant', 'Shoe'].map((part, index) => ({
        id: 100 + index,
        name:
          theme === 'golden' && index === 0
            ? 'Normal_Hair9'
            : theme + '-' + ['hair', 'top', 'bottom', 'shoes'][index],
        itemType: { id: index + 1, name: part.toUpperCase() },
        point: 1000,
        unityFilePath: 'Assets/05.Resource/' + part + '/',
        filePath: 'items/' + part + '/',
      }));
      expect(await runtime.syncAvatar(items, '#9370DB')).toBe('applied');
      for (const motion of Object.keys(MOTIONS) as CharacterMotion[]) {
        await runtime.setPoseForSlider(motion);
        const sprites = buildSpumSprites({
          runtime,
          manifest: SPUM_RUNTIME_MANIFEST,
          canvasSize: { width: 128, height: 128 },
        });
        expect(sprites.map((sprite) => sprite.key)).toEqual(
          expect.arrayContaining(['hair', 'cloth', 'pant', 'shoe']),
        );
        expect(sprites.every((sprite) => sprite.bundledPath === 'sprout.png')).toBe(true);
      }
    },
  );

  it('changes only the equipped layer when switching items', async () => {
    const runtime = getGeneratedJsSkiaCharacterRuntime();
    const render = () =>
      buildSpumSprites({
        runtime,
        manifest: SPUM_RUNTIME_MANIFEST,
        canvasSize: { width: 128, height: 128 },
      });
    const initial = render();
    for (const [id, part, name] of [
      [1, 'Hair', 'New_Hair_01'],
      [2, 'Cloth', 'New_Cloth_01'],
      [3, 'Pant', 'New_Pant_01'],
    ] as const) {
      await runtime.syncAvatar([
        {
          id,
          name,
          itemType: { id, name: part },
          point: 0,
          unityFilePath: 'Assets/05.Resource/' + part + '/',
          filePath: name,
        },
      ]);
      const keep = (sprite: { key: string }) => sprite.key !== part.toLowerCase();
      const next = render();
      expect(next.filter(keep)).toEqual(initial.filter(keep));
      expect(next).not.toEqual(initial);
    }
  });

  it('accelerates above 7 km/h, loops seated rest and returns to idle after finishing', async () => {
    const runtime = getGeneratedJsSkiaCharacterRuntime();
    await runtime.setCharacterSpeed(8);
    runtime.advanceAnimationTime(0.1);
    const firstStep = runtime.getState().normalizedTime;
    await runtime.setCharacterSpeed(14);
    runtime.advanceAnimationTime(0.1);
    expect(runtime.getState().normalizedTime).toBeGreaterThan(2 * firstStep);
    await runtime.setCharacterMotion('DEATH');
    runtime.advanceAnimationTime(6);
    expect(runtime.getState().motion).toBe('DEATH');
    await runtime.setCharacterMotion('ATTACK');
    runtime.advanceAnimationTime(1.3);
    expect(runtime.getState().motion).toBe('IDLE');
  });

  it('wraps the finish celebration without an idle frame until released', () => {
    const runtime = getGeneratedJsSkiaCharacterRuntime();
    const end = runtime.startFinishCelebration();
    runtime.advanceAnimationTime(MOTIONS.ATTACK.seconds * 3.25);
    expect(runtime.getState().motion).toBe('ATTACK');
    expect(runtime.getState().normalizedTime).toBeCloseTo(0.25);
    end();
    expect(runtime.getState().motion).toBe('IDLE');
  });

  it('keeps a later share pose or one-shot promotion independent of finish cleanup', async () => {
    const runtime = getGeneratedJsSkiaCharacterRuntime();
    const leaveForShare = runtime.startFinishCelebration();
    await runtime.setPoseForSlider('ATTACK');
    await runtime.setAnimationNormalizedTime(0.45);
    leaveForShare();
    runtime.advanceAnimationTime(3);
    expect(runtime.getState().normalizedTime).toBe(0.45);

    const leaveForLeague = runtime.startFinishCelebration();
    await runtime.setCharacterMotion('ATTACK');
    leaveForLeague();
    expect(runtime.getState().motion).toBe('ATTACK');
    runtime.advanceAnimationTime(MOTIONS.ATTACK.seconds);
    expect(runtime.getState().motion).toBe('IDLE');
  });

  it('keeps paused breathing live, freezes the selected share pose and ends a demotion once', async () => {
    const runtime = getGeneratedJsSkiaCharacterRuntime();
    await runtime.setCharacterSpeed(5);
    await runtime.setCharacterMotion('BREATHE');
    runtime.advanceAnimationTime(2.9);
    expect(runtime.getState().motion).toBe('BREATHE');
    expect(runtime.getState().normalizedTime).toBeGreaterThan(0);
    await runtime.setPoseForSlider('DOWN');
    await runtime.setAnimationNormalizedTime(1);
    runtime.advanceAnimationTime(3);
    expect(runtime.getState().normalizedTime).toBe(1);
    await runtime.setCharacterMotion('DOWN');
    runtime.advanceAnimationTime(3);
    expect(runtime.getState().motion).toBe('IDLE');
  });
});
