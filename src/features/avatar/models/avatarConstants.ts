import { UI } from '~/shared/styles';
import { t } from '~/i18n';
import hairPalette from './hairPalette.json';
/**
 * 아바타 기능 관련 상수
 *
 * 원칙:
 * - SRP: 각 상수 그룹은 하나의 책임만 가짐
 * - 매직 넘버/문자열 제거
 * - 변경 가능한 값은 환경변수로 분리 가능하도록 설계
 */

// ===================================
// 헤어 색상 관련 상수
// ===================================

/**
 * 헤어 색상 정의
 * 7가지 색상 중 선택 가능
 */
export const HAIR_COLORS = [
  {
    id: 1,
    get name() {
      return t('차콜 블랙');
    },
    hex: hairPalette[1].hex,
    displayHex: hairPalette[1].displayHex,
  },
  {
    id: 2,
    get name() {
      return t('밤갈색');
    },
    hex: hairPalette[2].hex,
    displayHex: hairPalette[2].displayHex,
  },
  {
    id: 3,
    get name() {
      return t('허니 블론드');
    },
    hex: hairPalette[3].hex,
    displayHex: hairPalette[3].displayHex,
  },
  {
    id: 4,
    get name() {
      return t('체리 레드');
    },
    hex: hairPalette[4].hex,
    displayHex: hairPalette[4].displayHex,
  },
  {
    id: 5,
    get name() {
      return t('데님 블루');
    },
    hex: hairPalette[5].hex,
    displayHex: hairPalette[5].displayHex,
  },
  {
    id: 6,
    get name() {
      return t('라벤더');
    },
    hex: hairPalette[6].hex,
    displayHex: hairPalette[6].displayHex,
  },
  {
    id: 7,
    get name() {
      return t('실버');
    },
    hex: hairPalette[7].hex,
    displayHex: hairPalette[7].displayHex,
  },
] as const;

/**
 * 헤어 색상 타입
 */
export type HairColor = (typeof HAIR_COLORS)[number];

/**
 * 기본 헤어 색상 (밤갈색)
 */
export const DEFAULT_HAIR_COLOR: HairColor = HAIR_COLORS[1]; // #8B4513

/**
 * 헤어 색상 ID로 색상 정보 찾기
 */
export function getHairColorById(id: number): HairColor | undefined {
  return HAIR_COLORS.find((color) => color.id === id);
}

export function expandHairColorHex(hex: string): string {
  return hex.replace(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i, '#$1$1$2$2$3$3');
}

/**
 * HEX 값으로 헤어 색상 찾기
 */
export function getHairColorByHex(hex: string): HairColor | undefined {
  const normalized = expandHairColorHex(hex).toLowerCase();
  return HAIR_COLORS.find((color) => color.hex.toLowerCase() === normalized);
}

// ===================================
// 카테고리 관련 상수
// ===================================

/**
 * 아이템 카테고리 정의
 * SRP: 카테고리 메타데이터만 관리
 * OCP: 배열로 관리하여 새 카테고리 추가 용이
 */
export const ITEM_CATEGORIES = [
  {
    type: 1,
    get displayName() {
      return t('헤어');
    },
    partName: 'Hair',
  },
  {
    type: 2,
    get displayName() {
      return t('상의');
    },
    partName: 'Cloth',
  },
  {
    type: 3,
    get displayName() {
      return t('하의');
    },
    partName: 'Pant',
  },
  {
    type: 4,
    get displayName() {
      return t('신발');
    },
    partName: 'Shoe',
  },
] as const;

/**
 * ItemCategory 타입 자동 추론
 * typeof를 사용하여 ITEM_CATEGORIES에서 타입 추출
 */
export type ItemCategory = (typeof ITEM_CATEGORIES)[number];

/**
 * 카테고리 타입 ID로 카테고리 정보 찾기
 */
export function getCategoryByType(typeId: number): ItemCategory | undefined {
  return ITEM_CATEGORIES.find((category) => category.type === typeId);
}

/**
 * 카테고리 표시 이름 가져오기
 */
export function getCategoryDisplayName(typeId: number): string {
  return getCategoryByType(typeId)?.displayName ?? t('알 수 없음');
}

/**
 * 장비 카테고리 이름 가져오기
 */
export function getCategoryPartName(typeId: number): string {
  return getCategoryByType(typeId)?.partName ?? '';
}

/**
 * ItemType ID를 장비 파트명으로 변환
 *
 * @param itemTypeId - 아이템 타입 ID (1: Hair, 2: Cloth, 3: Pant, 4: Shoe)
 * @returns 장비 파트명
 * @throws Error - 알 수 없는 아이템 타입 ID인 경우
 */
export function getSpumPartName(itemTypeId: number): string {
  const partName = getCategoryPartName(itemTypeId);
  if (!partName) {
    throw new Error(`Unknown item type ID: ${itemTypeId}`);
  }
  return partName;
}

// ===================================
// UI 관련 상수
// ===================================

/**
 * 그리드 레이아웃 설정
 */
export const GRID_LAYOUT = {
  NUM_COLUMNS: 5,
  ITEM_SPACING: UI.space,
  HORIZONTAL_PADDING: UI.margin,
} as const;

/**
 * 아이템 카드 크기
 */
export const ITEM_CARD_SIZE = {
  WIDTH: 105,
  HEIGHT: 105,
  BORDER_RADIUS: 12,
  BORDER_WIDTH: 2,
  SELECTED_BORDER_WIDTH: 3,
} as const;

/**
 * 캐릭터 프리뷰 설정
 */
export const CHARACTER_PREVIEW = {
  HEIGHT: 192,
  BORDER_RADIUS: UI.radius,
} as const;

/**
 * 버튼 크기
 */
export const BUTTON_SIZE = {
  BOTTOM_BUTTON_WIDTH: 162,
  BOTTOM_BUTTON_HEIGHT: 56,
  MODAL_BUTTON_WIDTH: 140,
  MODAL_BUTTON_HEIGHT: 52,
} as const;

// ===================================
// 비즈니스 로직 상수
// ===================================

/**
 * 아이템 상태별 투명도
 */
export const ITEM_OPACITY = {
  EQUIPPED: 1.0,
  OWNED: 1.0,
  NOT_OWNED: 0.5,
} as const;

/**
 * 가격 표시 설정
 */
export const PRICE_DISPLAY = {
  SHOW_FOR_STATUS: ['NOT_OWNED'],
  ICON_SIZE: 16,
  FONT_SIZE: 14,
} as const;

// ===================================
// 에러 메시지
// ===================================

/**
 * 사용자 친화적 에러 메시지
 * SRP: 에러 메시지만 관리
 */
export const ERROR_MESSAGES = {
  get INSUFFICIENT_POINTS() {
    return t('포인트가 부족합니다.');
  },
  get INSUFFICIENT_POINTS_DETAIL() {
    return t('보유 포인트가 부족해요!\n포인트를 모으고 다시 방문해주세요.');
  },
  get ACTION_FAILED() {
    return t('오류가 발생했습니다 다시 시도해주세요');
  },
  get NETWORK_ERROR() {
    return t('네트워크 오류가 발생했습니다.');
  },
  get UNKNOWN_ERROR() {
    return t('알 수 없는 오류가 발생했습니다.');
  },
  get ITEM_NOT_FOUND() {
    return t('아이템을 찾을 수 없습니다.');
  },
  get INVALID_CATEGORY() {
    return t('유효하지 않은 카테고리입니다.');
  },
} as const;

/**
 * 성공 메시지
 */
export const SUCCESS_MESSAGES = {
  get PURCHASE_SUCCESS() {
    return t('아이템을 구매했습니다.');
  },
  get EQUIP_SUCCESS() {
    return t('아이템을 착용했습니다.');
  },
  get UPDATE_SUCCESS() {
    return t('변경사항이 저장되었습니다.');
  },
} as const;

// ===================================
// React Query 관련 상수
// ===================================

/**
 * Query Key 프리픽스
 */
export const QUERY_KEY_PREFIX = {
  AVATAR: 'avatar',
  ITEMS: 'items',
  MAIN_AVATAR: 'main',
  USER_POINTS: 'user-points',
} as const;

/**
 * React Query 옵션
 */
export const QUERY_OPTIONS = {
  STALE_TIME: 5 * 60 * 1000, // 5분
  GC_TIME: 10 * 60 * 1000, // 10분
  RETRY_COUNT: 1,
} as const;
