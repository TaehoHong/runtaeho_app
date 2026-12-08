import spumRuntimeAtlasManifest from './spum-runtime-atlases.generated.json';
import spumRuntimeManifest from './spum-runtime-manifest.generated.json';
import type { CharacterMotion } from '../runtime/CharacterMotion';
import type { JsCharacterRuntimeManifest } from '../runtime/JsCharacterRuntime';
import type { SpumFrameAtlasManifest } from '../rendering/spumFrameDrawCommands';

export interface SpumRuntimeManifest extends JsCharacterRuntimeManifest {
  requiredMotions: readonly CharacterMotion[];
}

export interface SpumRuntimeAtlasManifest extends SpumFrameAtlasManifest {
  metrics: {
    atlasCount: number;
    packedImageCount: number;
  };
}

export const SPUM_RUNTIME_MANIFEST = spumRuntimeManifest as SpumRuntimeManifest;

export const SPUM_RUNTIME_ATLAS_MANIFEST = spumRuntimeAtlasManifest as SpumRuntimeAtlasManifest;
