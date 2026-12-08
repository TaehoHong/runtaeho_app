import {
  BlendMode,
  ClipOp,
  FilterMode,
  ImageFormat,
  MipmapMode,
  Skia,
} from '@shopify/react-native-skia';
import type { Item } from '~/features/avatar/models/Item';
import type { EquippedItemDataDto } from '~/features/user/models/UserDataDto';
import { SPUM_RUNTIME_MANIFEST } from '../generated/spumRuntimeManifests';
import type { SpumRuntimeAtlasAssetPath } from '../generated/spum-runtime-atlas-assets.generated';
import { createGeneratedJsSkiaCharacterRuntime } from '../runtime/generatedJsSkiaCharacterRuntime';
import { loadSpumAtlases, toSkiaColor } from './spumImages';
import { buildSpumUnitySprites } from './spumUnitySprites';

export interface AvatarAppearance {
  hairColor: string | null;
  equippedItems: Omit<EquippedItemDataDto, 'filePath'>[];
}

const SIZE = 128;
const WATCH_MOTIONS = ['IDLE', 'MOVE', 'ATTACK'] as const;
const FRAMES = 12;
const thumbnails = new Map<string, Promise<string>>();

// A private runtime keeps list rows and watch exports independent of the live camera.
async function render(items: Item[], hairColor: string | undefined, watch: boolean) {
  const runtime = createGeneratedJsSkiaCharacterRuntime();
  if ((await runtime.syncAvatar(items, hairColor)) === 'failed')
    throw new Error('Unsupported SPUM outfit');
  // Anchor the feet across frames. The tilted SPUM rig extends slightly to the right.
  await runtime.setCharacterPosition(0.46, watch ? 0.895 : 0.865);
  const atlases = await loadSpumAtlases();
  const columns = watch ? 4 : 1;
  const count = watch ? WATCH_MOTIONS.length * FRAMES : 1;
  const surface = Skia.Surface.Make(SIZE * columns, (SIZE * count) / columns);
  if (!surface) throw new Error('Unable to allocate SPUM image');
  const paint = Skia.Paint();
  try {
    const canvas = surface.getCanvas();
    canvas.clear(Skia.Color('transparent'));
    for (let frame = 0; frame < count; frame++) {
      if (frame % FRAMES === 0) {
        const motion = WATCH_MOTIONS[Math.floor(frame / FRAMES)]!;
        await runtime.setCharacterMotion(motion);
        // Leave headroom for the jump in the finish animation.
        await runtime.setCharacterScale(motion === 'ATTACK' ? 2 : 3.05);
      }
      await runtime.setAnimationNormalizedTime((frame % FRAMES) / FRAMES);
      const sprites = buildSpumUnitySprites({
        runtime,
        manifest: SPUM_RUNTIME_MANIFEST,
        canvasSize: { width: SIZE, height: SIZE },
      });
      if (!sprites.length) throw new Error('Empty SPUM frame');
      canvas.save();
      canvas.translate((frame % columns) * SIZE, Math.floor(frame / columns) * SIZE);
      canvas.clipRect(Skia.XYWHRect(0, 0, SIZE, SIZE), ClipOp.Intersect, false);
      for (const sprite of sprites) {
        const image = atlases[sprite.bundledPath as SpumRuntimeAtlasAssetPath];
        if (!image) throw new Error('Missing SPUM atlas');
        const { x, y, width, height } = sprite.clipRect;
        const rect = Skia.XYWHRect(x, y, width, height);
        const filter = sprite.color
          ? Skia.ColorFilter.MakeBlend(toSkiaColor(sprite.color), BlendMode.Modulate)
          : null;
        paint.setColorFilter(filter);
        filter?.dispose();
        canvas.save();
        canvas.concat(sprite.matrix);
        canvas.drawImageRectOptions(image, rect, rect, FilterMode.Nearest, MipmapMode.None, paint);
        canvas.restore();
      }
      canvas.restore();
      // Give input and live animation time between batches during a watch export.
      if (watch && frame % 3 === 2) await new Promise((resolve) => setTimeout(resolve, 0));
    }
    const image = surface.makeImageSnapshot();
    try {
      return image.encodeToBase64(ImageFormat.PNG);
    } finally {
      image.dispose();
    }
  } finally {
    paint.dispose();
    surface.dispose();
  }
}

export async function renderAvatarThumbnail(avatar: AvatarAppearance): Promise<string> {
  const key = JSON.stringify(avatar);
  const existing = thumbnails.get(key);
  if (existing) return existing;
  const items = avatar.equippedItems.map((item) => ({
    ...item,
    itemType: { id: item.itemTypeId, name: '' },
    filePath: '',
    point: 0,
    createdAt: '',
  }));
  const result = render(items, avatar.hairColor ?? undefined, false)
    .then((png) => `data:image/png;base64,${png}`)
    .catch((error) => {
      if (thumbnails.get(key) === result) thumbnails.delete(key);
      throw error;
    });
  thumbnails.set(key, result);
  if (thumbnails.size > 64) thumbnails.delete(thumbnails.keys().next().value!);
  return result;
}

export const renderWatchAvatarSheet = (items: Item[], hairColor: string) =>
  render(items, hairColor, true);
