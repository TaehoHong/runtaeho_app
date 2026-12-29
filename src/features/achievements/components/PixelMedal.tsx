import Svg, { Path } from 'react-native-svg';
import { getMedalLayers, MEDAL_SIZE } from '../models/medalArt';

interface PixelMedalProps {
  code: string;
  /** Achieved stage, or 0 while locked. */
  stage: number;
  /** Size of one dot in points. */
  dot: number;
  lockedIconColor?: string;
}

export function PixelMedal({ code, stage, dot, lockedIconColor }: PixelMedalProps) {
  return (
    <Svg
      width={MEDAL_SIZE * dot}
      height={MEDAL_SIZE * dot}
      viewBox={`0 0 ${MEDAL_SIZE} ${MEDAL_SIZE}`}
    >
      {getMedalLayers(code, stage, lockedIconColor).map(({ color, path }, index) => (
        <Path key={index} d={path} fill={color} />
      ))}
    </Svg>
  );
}
