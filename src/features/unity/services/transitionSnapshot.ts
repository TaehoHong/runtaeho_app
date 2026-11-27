import { captureScreen, releaseCapture } from 'react-native-view-shot';

export const captureTransitionSnapshot = (): Promise<string> =>
  captureScreen({ format: 'png', quality: 1, result: 'tmpfile' });

export const releaseTransitionSnapshot = (uri: string): void => releaseCapture(uri);
