import { dotsPath } from '~/shared/components/pixel/PixelNumber';

/** Adding a category needs its 9×9 icon here; without one the trophy is shown. */
const ICONS: Record<string, readonly string[]> = {
  RUNNING_DISTANCE: [
    '....#....',
    '...###...',
    '...#.#...',
    '..##.##..',
    '..#...#..',
    '.##.#.##.',
    '.#..#..#.',
    '##..#..##',
    '#...#...#',
  ],
  RUNNING_COUNT: [
    '.....##..',
    '....###..',
    '##.####..',
    '########.',
    '#########',
    '.........',
    '#########',
  ],
  RUNNING_SINGLE: [
    '...###...',
    '....#....',
    '..#####..',
    '.##...##.',
    '.#..#..#.',
    '.#..##.#.',
    '.#.....#.',
    '.##...##.',
    '..#####..',
  ],
  WEEKLY_STREAK: [
    '....#....',
    '....##...',
    '...###...',
    '..####.#.',
    '.###.###.',
    '.##...##.',
    '.##...##.',
    '..#####..',
  ],
  SHOE: [
    '#########',
    '#########',
    '.........',
    '#########',
    '#..###..#',
    '#..###..#',
    '#########',
    '#########',
  ],
  AVATAR_ITEM: [
    '.##...##.',
    '####.####',
    '#########',
    '##.###.##',
    '..#####..',
    '..#####..',
    '..#####..',
    '..#####..',
  ],
  LEAGUE_PROMOTION: [
    '....#....',
    '...###...',
    '..#####..',
    '.###.###.',
    '....#....',
    '...###...',
    '..#####..',
    '.###.###.',
  ],
  LEAGUE_PODIUM: [
    '....#....',
    '...###...',
    '...###...',
    '...###...',
    '######...',
    '#########',
    '#########',
    '#########',
  ],
  LEAGUE_CHAMPION: [
    '.........',
    '#...#...#',
    '##.###.##',
    '#########',
    '#########',
    '.........',
    '#########',
  ],
  LEAGUE_REBIRTH: [
    '.##...##.',
    '####.####',
    '.###.###.',
    '...###...',
    '....#....',
    '....#....',
    '..#####..',
    '.#######.',
  ],
};
const TROPHY = [
  '#########',
  '#.#####.#',
  '#.#####.#',
  '.#######.',
  '...###...',
  '....#....',
  '...###...',
  '..#####..',
];

interface MedalColors {
  body: string;
  rim: string;
  light: string;
  icon: string;
}

const LOCKED: MedalColors = { body: '#4A4585', rim: '#3D3972', light: '#524D90', icon: '#625DA2' };
/** Bronze, silver, gold, emerald, sapphire, ruby. Later stages keep the last one. */
const TIERS: readonly MedalColors[] = [
  { body: '#D98A4E', rim: '#8A4B2A', light: '#F7C08A', icon: '#FFFFFF' },
  { body: '#B4C0D4', rim: '#68758F', light: '#EEF3FB', icon: '#FFFFFF' },
  { body: '#FFC928', rim: '#B0700F', light: '#FFF0A6', icon: '#FFFFFF' },
  { body: '#35C983', rim: '#12704C', light: '#B8F7D4', icon: '#FFFFFF' },
  { body: '#4E9FFB', rim: '#1F4E9E', light: '#CFE7FF', icon: '#FFFFFF' },
  { body: '#FF6A9E', rim: '#9C265C', light: '#FFD0E0', icon: '#FFFFFF' },
];

export const MEDAL_SIZE = 17;

type Part = 'rim' | 'light' | 'body';

function buildDisc() {
  const center = (MEDAL_SIZE - 1) / 2;
  const rows: Record<Part, string[]> = { rim: [], light: [], body: [] };
  for (let y = 0; y < MEDAL_SIZE; y += 1) {
    const line: Record<Part, string> = { rim: '', light: '', body: '' };
    for (let x = 0; x < MEDAL_SIZE; x += 1) {
      const distance = Math.hypot(x - center, y - center);
      let part: Part | null = null;
      if (distance <= 8.6) {
        if (distance > 7.4) part = 'rim';
        else part = distance > 6.3 && x + y < 13 ? 'light' : 'body';
      }
      (Object.keys(line) as Part[]).forEach((key) => {
        line[key] += key === part ? '#' : '.';
      });
    }
    (Object.keys(line) as Part[]).forEach((key) => rows[key].push(line[key]));
  }
  return {
    rim: dotsPath(rows.rim, '#'),
    light: dotsPath(rows.light, '#'),
    body: dotsPath(rows.body, '#'),
  };
}

const DISC = buildDisc();

/** Coloured layers from back to front. Stage 0 is a locked medal. */
export function getMedalLayers(code: string, stage: number, lockedIconColor = LOCKED.icon) {
  const colors = stage > 0 ? TIERS[Math.min(stage, TIERS.length) - 1]! : LOCKED;
  const icon = ICONS[code] ?? TROPHY;
  const layers = [
    { color: colors.rim, path: DISC.rim },
    { color: colors.body, path: DISC.body },
    { color: colors.light, path: DISC.light },
  ];
  if (stage > 0) layers.push({ color: colors.rim, path: dotsPath(icon, '#', 4, 5) });
  layers.push({
    color: stage > 0 ? colors.icon : lockedIconColor,
    path: dotsPath(icon, '#', 4, 4),
  });
  return layers;
}
