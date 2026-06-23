import spumRuntimeAtlasManifest from './spum-runtime-atlases.generated.json';
import spumRuntimeManifest from './spum-runtime-manifest.generated.json';
import type { JsCharacterRuntimeManifest } from '../runtime';
import type { SpumFrameAtlasManifest } from '../rendering';
import type { CharacterMotion } from '~/features/unity/types/UnityTypes';

export { SPUM_RUNTIME_ATLAS_ASSETS } from './spum-runtime-atlas-assets.generated';
export type { SpumRuntimeAtlasAssetPath } from './spum-runtime-atlas-assets.generated';

export interface SpumRuntimeManifest extends JsCharacterRuntimeManifest {
  requiredMotions: readonly CharacterMotion[];
}

export interface SpumRuntimeAtlasManifest extends SpumFrameAtlasManifest {
  metrics: {
    atlasCount: number;
    packedImageCount: number;
  };
}

export const SPUM_RUNTIME_MANIFEST =
  spumRuntimeManifest as SpumRuntimeManifest;

export const SPUM_RUNTIME_ATLAS_MANIFEST =
  spumRuntimeAtlasManifest as SpumRuntimeAtlasManifest;
