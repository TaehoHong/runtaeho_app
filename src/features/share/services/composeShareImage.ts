import { ImageFormat, Skia } from '@shopify/react-native-skia';
import { File, Paths } from 'expo-file-system';
import { uuid } from 'expo-modules-core';
import { CANVAS_SIZE } from '../constants/shareOptions';

/** Combine the character camera and transparent statistics overlay in export coordinates. */
export async function composeShareImage(sceneUri: string, overlayUri: string): Promise<string> {
  const { width, height } = CANVAS_SIZE;
  // iOS view-shot returns an absolute path while Android returns a file URI.
  const overlayFile = new File(overlayUri.startsWith('/') ? `file://${overlayUri}` : overlayUri);
  const overlayData = Skia.Data.fromBytes(await overlayFile.bytes());
  const sceneData = Skia.Data.fromBase64(sceneUri.replace(/^data:image\/png;base64,/, ''));
  const surface = Skia.Surface.Make(width, height);
  const scene = Skia.Image.MakeImageFromEncoded(sceneData);
  const overlay = Skia.Image.MakeImageFromEncoded(overlayData);
  try {
    if (!surface) throw new Error('Could not allocate the share canvas');
    if (!scene) throw new Error('Could not decode the SPUM scene snapshot');
    if (!overlay) throw new Error('Could not decode the statistics overlay');
    const canvas = surface.getCanvas();
    const destination = Skia.XYWHRect(0, 0, width, height);
    const paint = Skia.Paint();
    try {
      for (const image of [scene, overlay]) {
        canvas.drawImageRect(image, Skia.XYWHRect(0, 0, image.width(), image.height()), destination, paint);
      }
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
    scene?.dispose();
    overlay?.dispose();
    surface?.dispose();
    sceneData.dispose();
    overlayData.dispose();
  }
}
