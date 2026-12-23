import Svg, { Path } from 'react-native-svg';
import { dotsPath } from '~/shared/components/pixel/PixelNumber';

const FLAME = ['..o..', '..oo.', '.ooo.', 'ooyoo', 'oyyyo', '.oyo.'];
const FLAME_COLORS = { o: '#FF7A3D', y: '#FFD84A' };

export function PixelFlame({ dot }: { dot: number }) {
  const columns = FLAME[0]!.length;
  return (
    <Svg
      width={columns * dot}
      height={FLAME.length * dot}
      viewBox={`0 0 ${columns} ${FLAME.length}`}
    >
      {Object.entries(FLAME_COLORS).map(([mark, color]) => (
        <Path key={mark} d={dotsPath(FLAME, mark)} fill={color} />
      ))}
    </Svg>
  );
}
