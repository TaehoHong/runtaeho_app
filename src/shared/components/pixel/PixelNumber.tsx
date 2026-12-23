import Svg, { Path } from 'react-native-svg';

// Rows of a 3×5 dot matrix. The app's game font draws 7 almost like 1, so goals use their own digits.
const GLYPHS: Record<string, readonly string[]> = {
  '0': ['###', '#.#', '#.#', '#.#', '###'],
  '1': ['.#.', '##.', '.#.', '.#.', '###'],
  '2': ['###', '..#', '###', '#..', '###'],
  '3': ['###', '..#', '.##', '..#', '###'],
  '4': ['#.#', '#.#', '###', '..#', '..#'],
  '5': ['###', '#..', '###', '..#', '###'],
  '6': ['###', '#..', '###', '#.#', '###'],
  '7': ['###', '..#', '.#.', '.#.', '.#.'],
  '8': ['###', '#.#', '###', '#.#', '###'],
  '9': ['###', '#.#', '###', '..#', '###'],
  '.': ['.', '.', '.', '.', '#'],
  '/': ['..#', '..#', '.#.', '#..', '#..'],
  k: ['#..', '#.#', '##.', '##.', '#.#'],
  m: ['.....', '##.#.', '#.#.#', '#.#.#', '#.#.#'],
};
const ROWS = 5;

/** SVG path of the marked dots, one unit per dot. */
export function dotsPath(rows: readonly string[], mark: string, left = 0, top = 0) {
  return rows
    .flatMap((row, y) =>
      [...row].map((dot, x) => (dot === mark ? `M${left + x} ${top + y}h1v1h-1z` : '')),
    )
    .join('');
}

export function getPixelNumber(value: string) {
  let columns = 0;
  let path = '';
  for (const character of value) {
    const rows = GLYPHS[character];
    if (!rows) continue;
    if (columns > 0) columns += 1;
    path += dotsPath(rows, '#', columns);
    columns += rows[0]!.length;
  }
  return { columns, path };
}

interface PixelNumberProps {
  /** Digits, ".", "/" and the letters of "km" only. */
  value: string;
  color: string;
  /** Size of one dot in points. */
  dot: number;
}

export function PixelNumber({ value, color, dot }: PixelNumberProps) {
  const { columns, path } = getPixelNumber(value);
  return (
    <Svg width={columns * dot} height={ROWS * dot} viewBox={`0 0 ${columns} ${ROWS}`}>
      <Path d={path} fill={color} />
    </Svg>
  );
}

/** Half points stay on whole device pixels, which keeps the dots square and even. */
export function fitDot(size: number) {
  return Math.max(1, Math.floor(size * 2) / 2);
}
