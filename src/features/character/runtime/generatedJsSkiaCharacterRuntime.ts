import {
  SPUM_RUNTIME_ATLAS_MANIFEST,
  SPUM_RUNTIME_MANIFEST,
} from '../generated/spumRuntimeManifests';
import { JsCharacterRuntime } from './JsCharacterRuntime';

let generatedJsSkiaRuntime: JsCharacterRuntime | null = null;
let generatedJsSkiaCaptureProvider: (() => Promise<string>) | undefined;

export const setGeneratedJsSkiaCaptureProvider = (
  captureProvider: (() => Promise<string>) | undefined,
): void => {
  generatedJsSkiaCaptureProvider = captureProvider;
};

export const getGeneratedJsSkiaCharacterRuntime = (): JsCharacterRuntime => {
  if (!generatedJsSkiaRuntime) {
    generatedJsSkiaRuntime = createGeneratedJsSkiaCharacterRuntime();
  }

  return generatedJsSkiaRuntime;
};

export const createGeneratedJsSkiaCharacterRuntime = (): JsCharacterRuntime =>
  new JsCharacterRuntime({
    sprout: true,
    spumManifest: SPUM_RUNTIME_MANIFEST,
    spumAtlasManifest: SPUM_RUNTIME_ATLAS_MANIFEST,
    captureAvatar: async () => {
      if (!generatedJsSkiaCaptureProvider) {
        throw new Error('JS Skia capture provider is not registered');
      }

      return generatedJsSkiaCaptureProvider();
    },
  });

export const clearGeneratedJsSkiaCharacterRuntimeForTests = (): void => {
  generatedJsSkiaRuntime = null;
  generatedJsSkiaCaptureProvider = undefined;
};
