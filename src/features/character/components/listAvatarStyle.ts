import type { ImageStyle } from 'react-native';

const SCALE = 1.25;

// Center the 128px idle thumbnail 9px below its midpoint before scaling.
export const listAvatarStyle: ImageStyle = {
  borderRadius: 0,
  transform: [{ translateY: `${(-9 / 128) * SCALE * 100}%` }, { scale: SCALE }],
};
