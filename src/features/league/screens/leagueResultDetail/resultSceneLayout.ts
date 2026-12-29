import { getRiverScale } from '~/features/character/skia/sproutSprites';
import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export function useResultSceneLayout() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  return resultSceneLayout(width - insets.left - insets.right, height, insets.top);
}

// The shared host centers the runner on a 96 × 104 pixel track. Let its right edge
// extend past the screen to place the runner alongside the board, not behind it.
export function resultSceneLayout(width: number, height: number, topInset: number) {
  const desiredWidth = Math.round(width * 1.42);
  // The highest jump and the standing pose span 52 scene pixels.
  const sceneHeight = Math.min(
    Math.round(height * 0.46),
    Math.max(
      Math.round(width * (342 / 375)),
      topInset + 54 * getRiverScale(desiredWidth, desiredWidth),
    ),
  );
  const available = sceneHeight - topInset;
  const maxTrackWidth = Math.floor(available / 54) * 96;
  const compact = maxTrackWidth < width;
  const cameraWidth = compact ? width : Math.min(desiredWidth, maxTrackWidth);
  const unit = getRiverScale(cameraWidth, cameraWidth);
  const boardScale = Math.min(
    width / 375,
    available / 225,
    compact ? 1 : (cameraWidth / 2 - 16 * unit) / 170,
  );
  return {
    sceneHeight,
    boardScale,
    boardTop: Math.max(topInset, Math.round((sceneHeight - 207 * boardScale) / 2)),
    cameraWidth,
    cameraHeight: compact ? sceneHeight : cameraWidth,
    // Feet are 12 pixels above the track's lower edge. Keep 2–4 pixels visible below.
    bottomCrop: compact ? 0 : Math.max(8 * unit, 64 * unit - available),
  };
}
