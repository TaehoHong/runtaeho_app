import { loadData, Skia, type SkImage } from '@shopify/react-native-skia';
import {
  SPUM_RUNTIME_ATLAS_ASSETS,
  type SpumRuntimeAtlasAssetPath,
} from '../generated/spum-runtime-atlas-assets.generated';
import type { SpumUnitySpriteColor } from './spumUnitySprites';

export async function loadSpumImage(source: number) {
  const image = await loadData(source, (data) => Skia.Image.MakeImageFromEncoded(data));
  if (!image) throw new Error('Unable to decode SPUM scene image');
  return image;
}

type Atlases = Record<SpumRuntimeAtlasAssetPath, SkImage>;
let pending: Promise<Atlases> | undefined;

export function loadSpumAtlases(): Promise<Atlases> {
  pending ??= Promise.all(
    Object.entries(SPUM_RUNTIME_ATLAS_ASSETS).map(
      async ([path, source]) => [path, await loadSpumImage(source)] as const,
    ),
  )
    .then((entries) => Object.fromEntries(entries) as Atlases)
    .catch((error) => {
      pending = undefined;
      throw error;
    });
  return pending;
}

export const toSkiaColor = (color: SpumUnitySpriteColor) =>
  Skia.Color(
    `rgba(${Math.round(color.r * 255)}, ${Math.round(color.g * 255)}, ${Math.round(color.b * 255)}, ${color.a})`,
  );
