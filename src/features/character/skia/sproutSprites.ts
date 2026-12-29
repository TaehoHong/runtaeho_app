import { DEFAULT_HAIR_COLOR, getHairColorByHex } from '~/features/avatar/models/avatarConstants';
import { resolveSproutSlots } from '../avatar/sproutSlots';
import sheet from '../generated/sprout.generated.json';
import { MOTIONS, type CharacterMotion } from '../runtime/CharacterMotion';
import type { JsCharacterRuntimeState } from '../runtime/JsCharacterRuntime';
import type { BuildSpumSpritesOptions, SpumSprite } from './spumSprites';

/** Points per pixel of the 96×104 river scene that covers a viewport. */
export function getRiverScale(width: number, height: number): number {
  return Math.ceil(Math.max(width / 96, height / 104));
}

// Source cells are 56px square. All poses use the same ground line and camera.
export function buildSproutSprites(
  motion: CharacterMotion,
  { avatar, normalizedTime, transform }: JsCharacterRuntimeState,
  scene: { side: number; x: number; y: number; edge: number },
  track?: BuildSpumSpritesOptions['track'],
): SpumSprite[] | null {
  const slots = resolveSproutSlots(avatar.items);
  if (!slots) return null;
  const color = avatar.hairColor
    ? (getHairColorByHex(avatar.hairColor.replace(/^#?/, '#')) ?? DEFAULT_HAIR_COLOR).id - 1
    : 0;
  const clip = MOTIONS[motion];
  const frame = clip.start + Math.min(clip.frames - 1, Math.floor(normalizedTime * clip.frames));
  const sprout = sheet.items.Hair[slots.Hair] === 'Normal_Hair9';
  const undyedStarter = sprout && !avatar.hairColor;
  // The wardrobe keeps the static track, even in a narrow split-screen window.
  const wardrobe = track === 'avatar';
  const river = !wardrobe && track && scene.edge >= scene.side * 0.78;
  const layers = {
    track: river ? sheet.track[frame] : null,
    body: sheet.body[frame],
    pant: sheet.pant[slots.Pant]![frame],
    shoe: sheet.shoe[slots.Shoe]![frame],
    cloth: sheet.cloth[slots.Cloth]![frame],
    face: (sprout && sheet.tuckedFace[frame]) || sheet.face[frame],
    hair: undyedStarter ? sheet.starterHair[frame] : sheet.hair[slots.Hair]![color]![frame],
    effects: undyedStarter ? sheet.starterFx[frame] : sheet.fx[color]![frame],
  };
  // Use one pixel grid for the 96×104 river and the runner on the track.
  // The idle pose spans rows 10–54. A 64px view centers it with room for tall hats.
  const scale = wardrobe
    ? scene.edge / 64
    : river
      ? getRiverScale(scene.side + 2 * scene.x, scene.side + scene.y)
      : track
        ? Math.max(1, Math.round(scene.edge / 92))
        : (scene.side * transform.scale) / 168;
  const riverX = Math.round(scene.x + scene.side / 2 - 48 * scale);
  const riverY = Math.round(scene.y + scene.side - 104 * scale);
  const left = river
    ? riverX + (motion === 'MOVE' ? 16 : 20) * scale
    : track
      ? scene.x + scene.side / 2 - 28 * scale
      : scene.x + scene.side * transform.x - 28 * scale;
  const top = wardrobe
    ? scene.y + scene.side - scene.edge
    : river
      ? riverY + 38 * scale
      : track
        ? scene.y + scene.side - scene.edge * 0.12 - 54 * scale
        : scene.y + scene.side * transform.y - 54 * scale;
  const sprites: SpumSprite[] = [];
  Object.entries(layers).forEach(([key, cell], order) => {
    if (!cell) return;
    const [tile, dx, dy] = cell as [number, number, number];
    const [x, y, width, height] = sheet.rects[tile] as [number, number, number, number];
    sprites.push({
      key,
      path: 'sprout/' + key,
      sortingOrder: order,
      bundledPath: 'sprout.png',
      clipRect: { x, y, width, height },
      matrix: [
        scale,
        0,
        (key === 'track' ? riverX : left) + (dx - x) * scale,
        0,
        scale,
        (key === 'track' ? riverY : top) + (dy - y) * scale,
        0,
        0,
        1,
      ],
      color: null,
    });
  });
  return sprites;
}
