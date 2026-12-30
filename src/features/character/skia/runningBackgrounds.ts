import type { SpumSprite } from './spumSprites';

// 미리보기 이미지와 같은 순서다. 기존 한강은 별도 상품 없이 공통 트랙을 사용한다.
export const runningBackgrounds = [
  {
    itemName: 'golden-han',
    name: '황금빛 한강',
    source: require('#/assets/character/scene/golden-han.png'),
  },
  {
    itemName: 'morning-track',
    name: '아침 운동장',
    source: require('#/assets/character/scene/morning-track.png'),
  },
  {
    itemName: 'snow-hills',
    name: '눈 덮인 언덕',
    source: require('#/assets/character/scene/snow-hills.png'),
  },
  {
    itemName: 'spring-bank',
    name: '벚꽃 산책로',
    source: require('#/assets/character/scene/spring-bank.png'),
  },
  {
    itemName: 'berry-mail',
    name: '딸기 우편길',
    source: require('#/assets/character/scene/berry-mail.png'),
  },
  {
    itemName: 'hero-city',
    name: '히어로 시티',
    source: require('#/assets/character/scene/hero-city.png'),
  },
  {
    itemName: 'han-night',
    name: '한강 야경',
    source: require('#/assets/character/scene/han-night.png'),
  },
  {
    itemName: 'moon-ripples',
    name: '달빛 물결',
    source: require('#/assets/character/scene/moon-ripples.png'),
  },
] as const;

export const BACKGROUND_WIDTH = 96;
export const BACKGROUND_HEIGHT = 104;
const ATLAS_COLUMNS = 8;
const FRAMES_PER_MOTION = 32;

export type SpriteFrame = Pick<SpumSprite, 'matrix' | 'clipRect' | 'color'>;

// 기본 트랙이 없는 비율에서는 러너의 카메라를 유지하고 배경만 하단 중앙에 맞춘다.
export function fitRunningTrack(width: number, height: number): SpriteFrame {
  const scale = Math.max(width / BACKGROUND_WIDTH, height / BACKGROUND_HEIGHT);
  const x = (width - BACKGROUND_WIDTH * scale) / 2;
  const y = height - BACKGROUND_HEIGHT * scale;
  return {
    clipRect: { x: 0, y: 0, width: BACKGROUND_WIDTH, height: BACKGROUND_HEIGHT },
    matrix: [scale, 0, x, 0, scale, y, 0, 0, 1],
    color: null,
  };
}

export function runningTrackFrame(
  track: SpriteFrame,
  moving: boolean,
  elapsedMs: number,
): SpriteFrame {
  const frameMs = moving ? 100 : 160;
  const frame =
    (Math.floor(elapsedMs / frameMs) % FRAMES_PER_MOTION) + (moving ? FRAMES_PER_MOTION : 0);
  const x = (frame % ATLAS_COLUMNS) * BACKGROUND_WIDTH;
  const y = Math.floor(frame / ATLAS_COLUMNS) * BACKGROUND_HEIGHT;
  const matrix: SpumSprite['matrix'] = [...track.matrix];
  matrix[2] += (track.clipRect.x - x) * matrix[0];
  matrix[5] += (track.clipRect.y - y) * matrix[4];
  return {
    ...track,
    clipRect: { x, y, width: BACKGROUND_WIDTH, height: BACKGROUND_HEIGHT },
    matrix,
  };
}
