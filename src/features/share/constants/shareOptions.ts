import { t } from '~/i18n';
/**
 * Share Options
 * 공유 에디터의 선택지와 기본 상태를 정의한다.
 */

import type {
  BackgroundOption,
  PoseOption,
  CharacterTransform,
  ElementTransform,
  StatElementConfig,
} from '../models/types';

/**
 * 배경 옵션 목록
 */
export const BACKGROUND_OPTIONS: BackgroundOption[] = [
  // 캐릭터 배경 (기본 선택)
  {
    id: 'bg_apricot',
    get name() {
      return t('한강 트랙');
    },
    source: 'bg_apricot',
    type: 'scene',
    sceneId: 'apricot',
  },
  {
    id: 'bg_river',
    get name() {
      return t('강 배경');
    },
    source: 'bg_river',
    type: 'scene',
    sceneId: 'river',
  },
];

/**
 * 포즈 옵션 목록
 * 캐릭터 모션와 매핑
 * icon: Ionicons 아이콘 이름 (UI에 표시)
 */
export const POSE_OPTIONS: PoseOption[] = [
  {
    id: 'idle',
    get name() {
      return t('대기');
    },
    trigger: 'IDLE',
    icon: 'body-outline',
  },
  {
    id: 'move',
    get name() {
      return t('달리기');
    },
    trigger: 'MOVE',
    icon: 'footsteps-outline',
  },
  {
    id: 'tired',
    get name() {
      return t('지침');
    },
    trigger: 'DAMAGED',
    icon: 'battery-dead-outline',
  },
  {
    id: 'rest',
    get name() {
      return t('휴식');
    },
    trigger: 'DEATH',
    icon: 'bed-outline',
  },
  {
    id: 'breathe',
    get name() {
      return t('숨 고르기');
    },
    trigger: 'BREATHE',
    icon: 'fitness-outline',
  },
  {
    id: 'jump',
    get name() {
      return t('완주 · 승급');
    },
    trigger: 'ATTACK',
    icon: 'trophy-outline',
  },
  {
    id: 'down',
    get name() {
      return t('좌절');
    },
    trigger: 'DOWN',
    icon: 'trending-down-outline',
  },
];

/**
 * 기본 배경
 */
export const DEFAULT_BACKGROUND: BackgroundOption = BACKGROUND_OPTIONS[0]!;

/**
 * 기본 포즈
 */
export const DEFAULT_POSE: PoseOption = POSE_OPTIONS[0]!;

/**
 * 초기 아바타 변환 (오버레이 요소 기준)
 */
export const INITIAL_AVATAR_TRANSFORM: ElementTransform = {
  x: 0,
  y: -80,
  scale: 1,
  rotation: 0,
};

/**
 * 초기 캐릭터 변환 (정규화 좌표계)
 */
export const INITIAL_CHARACTER_TRANSFORM: CharacterTransform = {
  x: 0.5,
  y: 0.9,
  scale: 1,
  rotation: 0,
};

/**
 * 초기 통계 요소 설정 배열
 * 4:5 미리보기에서 상단은 경로, 하단은 트랙 위 캐릭터의 동작 공간으로 남긴다.
 */
export const INITIAL_STAT_ELEMENTS: StatElementConfig[] = [
  {
    type: 'distance',
    visible: true,
    transform: { x: 0, y: -63, scale: 1, rotation: 0 },
  },
  {
    type: 'time',
    visible: true,
    transform: { x: -60, y: 2, scale: 1, rotation: 0 },
  },
  {
    type: 'pace',
    visible: true,
    transform: { x: 60, y: 2, scale: 1, rotation: 0 },
  },
  {
    type: 'map',
    visible: true,
    transform: { x: 0, y: -143, scale: 0.5, rotation: 0 },
  },
];

/**
 * 초기 포즈 애니메이션 재생 위치
 */
export const INITIAL_POSE_ANIMATION_TIMES: Record<string, number> = {
  IDLE: 0,
  MOVE: 0,
  ATTACK: 7 / 16,
  BREATHE: 3 / 16,
  DOWN: 11 / 16,
  DAMAGED: 4 / 16,
  DEATH: 0,
};

/**
 * 공유 에디터 초기 상태 factory
 * 객체/배열 참조 공유를 막기 위해 매번 새 값을 반환한다.
 */
export const createInitialShareEditorState = (options: { includeMap?: boolean } = {}) => ({
  selectedBackground: DEFAULT_BACKGROUND,
  selectedPose: DEFAULT_POSE,
  statElements: INITIAL_STAT_ELEMENTS.filter(
    (element) => options.includeMap !== false || element.type !== 'map',
  ).map((element) => ({
    ...element,
    transform: {
      ...element.transform,
      y: element.transform.y - (options.includeMap === false ? 42 : 0),
    },
  })),
  characterTransform: { ...INITIAL_CHARACTER_TRANSFORM },
  avatarVisible: true,
  animationTime: 0,
  poseAnimationTimes: { ...INITIAL_POSE_ANIMATION_TIMES },
});

/**
 * 캔버스 크기 (캡처 해상도)
 */
export const CANVAS_SIZE = {
  width: 1080,
  height: 1350, // 4:5 비율 (인스타그램 게시물 최적화)
};

/**
 * 요소별 스케일 범위 (Single Point of Truth)
 * 모든 Draggable 컴포넌트에서 이 상수를 참조
 */
export const SCALE_RANGES = {
  /** 캐릭터 (SharePreviewCanvas) */
  character: { min: 0.5, max: 2.5 },
  /** 통계 항목 (DraggableStat) */
  stat: { min: 0.5, max: 3.0 },
  /** 경로 지도 (DraggableRouteMap) */
  map: { min: 0.5, max: 2.0 },
} as const;

/**
 * 요소 소유권은 유지하되 작은 시각 요소도 안정적으로 잡을 수 있도록
 * 제스처 인식 영역에 여유를 둔다.
 */
export const DEFAULT_GESTURE_HIT_SLOP = {
  top: 16,
  bottom: 16,
  left: 16,
  right: 16,
} as const;
