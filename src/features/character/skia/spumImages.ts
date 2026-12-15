import { loadData, Skia, type SkImage } from '@shopify/react-native-skia';
import { SPUM_RUNTIME_ATLAS_ASSETS } from '../generated/spum-runtime-atlas-assets.generated';
import type { SpumSpriteColor } from './spumSprites';

export const CHARACTER_ATLASES = {
  ...SPUM_RUNTIME_ATLAS_ASSETS,
  'sprout.png': require('#/assets/character/generated/spum/sprout.png'),
};
export type CharacterAtlasPath = keyof typeof CHARACTER_ATLASES;

export async function loadSpumImage(source: number) {
  const image = await loadData(source, (data) => Skia.Image.MakeImageFromEncoded(data));
  if (!image) throw new Error('Unable to decode SPUM scene image');
  return image;
}

type Atlases = Record<CharacterAtlasPath, SkImage>;
let pending: Promise<Atlases> | undefined;

export function loadSpumAtlases(): Promise<Atlases> {
  pending ??= Promise.all(
    Object.entries(CHARACTER_ATLASES).map(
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

export const toSkiaColor = (color: SpumSpriteColor) =>
  Skia.Color(
    `rgba(${Math.round(color.r * 255)}, ${Math.round(color.g * 255)}, ${Math.round(color.b * 255)}, ${color.a})`,
  );
