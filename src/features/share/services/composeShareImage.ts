import { ImageFormat, Skia, type SkPicture } from '@shopify/react-native-skia';
import { File, Paths } from 'expo-file-system';
import { uuid } from 'expo-modules-core';
import { CANVAS_SIZE } from '../constants/shareOptions';

/** Combine the character camera and transparent statistics overlay in export coordinates. */
export async function composeShareImage(scene: SkPicture, overlayUri: string): Promise<string> {
  const { width, height } = CANVAS_SIZE;
  // iOS view-shot returns an absolute path while Android returns a file URI.
  const overlayFile = new File(overlayUri.startsWith('/') ? `file://${overlayUri}` : overlayUri);
  const overlayData = Skia.Data.fromBytes(await overlayFile.bytes());
  const surface = Skia.Surface.Make(width, height);
  const overlay = Skia.Image.MakeImageFromEncoded(overlayData);
  try {
    if (!surface) throw new Error('Could not allocate the share canvas');
    if (!overlay) throw new Error('Could not decode the statistics overlay');
    const canvas = surface.getCanvas();
    const destination = Skia.XYWHRect(0, 0, width, height);
    const paint = Skia.Paint();
    try {
      canvas.drawPicture(scene);
      canvas.drawImageRect(
        overlay,
        Skia.XYWHRect(0, 0, overlay.width(), overlay.height()),
        destination,
        paint,
      );
      const snapshot = surface.makeImageSnapshot();
      try {
        const file = new File(Paths.cache, `runtaeho-share-${uuid.v4()}.png`);
        file.write(snapshot.encodeToBytes(ImageFormat.PNG));
        return file.uri;
      } finally {
        snapshot.dispose();
      }
    } finally {
      paint.dispose();
    }
  } finally {
    overlay?.dispose();
    surface?.dispose();
    overlayData.dispose();
  }
}
