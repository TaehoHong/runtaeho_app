/**
 * Avatar 모델
 * Swift Avatar 구조체에서 마이그레이션
 */

import type { AppLanguage } from '~/i18n/language';
import type { Item, ItemType } from './Item';
import { DEFAULT_HAIR_COLOR } from './avatarConstants';

/**
 * 아바타 (사용자 아바타 정보)
 */
export interface Avatar {
  readonly id: number;
  readonly userId: number;
  readonly isMain: boolean;
  readonly hairColor: string; // 헤어 색상 (HEX 형식: "#FFFFFF")
  readonly items: readonly Item[];
  readonly expiredItemIds?: readonly number[];
  readonly nextExpiryInMs?: number | null;
  readonly replacements?: readonly {
    expiredItemId: number;
    itemTypeId: number;
    replacementItemId: number | null;
    expiredNames: Partial<Record<AppLanguage, string>>;
    replacementNames: Partial<Record<AppLanguage, string>>;
  }[];
}

/**
 * 착용 아이템 업데이트 요청
 */
export interface UpdateEquippedItemsRequest {
  readonly avatarId: number;
  readonly itemIds: readonly number[];
  readonly hairColor?: string; // 헤어 색상 변경 시 포함 (HEX 형식)
}

/**
 * 장착된 아이템 맵
 * key: itemType.id (1, 2, 3, 4), value: Item
 */
export type EquippedItemsMap = Record<number, Item>;

/**
 * 아이템 목록 조회 요청
 */
export interface GetItemsRequest {
  readonly cursor?: number | null;
  readonly itemTypeId?: number;
  readonly size?: number;
  readonly language: AppLanguage;
  readonly ownership?: 'ALL' | 'OWNED' | 'UNOWNED';
  readonly tier?: Item['grade'];
  readonly sort?: 'DEFAULT' | 'TIER' | 'PRICE';
  readonly direction?: 'ASC' | 'DESC';
}

export type AvatarItemListFilters = Omit<GetItemsRequest, 'language' | 'cursor' | 'size'>;
export type AvatarItemListMode = 'dressing' | 'catalog';

export interface AvatarItemPage {
  content: Item[];
  cursor: number | null;
  hasNext: boolean;
}

interface ItemCounts {
  readonly totalCount: number;
  readonly ownedCount: number;
}

export interface AvatarCatalogProgress extends ItemCounts {
  readonly byItemType: readonly (ItemCounts & { readonly itemType: ItemType })[];
}

/**
 * 아바타 생성 헬퍼 함수
 * Swift createAvatar 메서드 대응
 */
export const createAvatar = (
  id: number,
  userId: number,
  isMain: boolean = false,
  hairColor: string = DEFAULT_HAIR_COLOR.hex,
): Avatar => ({
  id,
  userId,
  isMain,
  hairColor,
  items: [],
});
