import {
  clearGeneratedJsSkiaCharacterRuntimeForTests,
  getGeneratedJsSkiaCharacterRuntime,
  setGeneratedJsSkiaCaptureProvider,
} from '../generatedJsSkiaCharacterRuntime';
import { SPUM_RUNTIME_MANIFEST } from '../../generated';
import {
  clearJsSkiaCharacterRuntime,
  getCharacterRuntime,
} from '../characterRuntimeAccessor';
import { JsCharacterRuntime } from '../JsCharacterRuntime';
import type { CharacterMotion } from '~/features/unity/types/UnityTypes';

describe('generated JS Skia character runtime registration', () => {
  const originalRuntime = process.env.EXPO_PUBLIC_CHARACTER_RUNTIME;

  beforeEach(() => {
    process.env.EXPO_PUBLIC_CHARACTER_RUNTIME = 'js-skia';
    clearJsSkiaCharacterRuntime();
    clearGeneratedJsSkiaCharacterRuntimeForTests();
  });

  afterEach(() => {
    clearJsSkiaCharacterRuntime();
    clearGeneratedJsSkiaCharacterRuntimeForTests();
    if (originalRuntime === undefined) {
      delete process.env.EXPO_PUBLIC_CHARACTER_RUNTIME;
    } else {
      process.env.EXPO_PUBLIC_CHARACTER_RUNTIME = originalRuntime;
    }
  });

  it('auto-registers the generated JS runtime only when js-skia is explicitly configured', () => {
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
      'JS Skia capture provider is not registered'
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
        }))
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
});
