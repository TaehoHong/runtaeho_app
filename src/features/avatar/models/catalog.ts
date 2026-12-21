import { BLUE, GREY } from '~/shared/styles';
import type { Item } from './Item';
import type { AvatarItemListFilters } from './Avatar';

export const gradeColors = {
  COMMON: GREY[400],
  RARE: BLUE.DEFAULT,
  EPIC: '#9559D9',
  LEGENDARY: '#ED882C',
};
export const grades = ['COMMON', 'RARE', 'EPIC', 'LEGENDARY'] as const;
export const gradeNames = { COMMON: '일반', RARE: '희귀', EPIC: '영웅', LEGENDARY: '전설' };
export const fields = ['grade', 'collection', 'setName'] as const;
export type Field = (typeof fields)[number];
export type Filters = Record<Field, string[]>;
export const emptyFilters: Filters = { grade: [], collection: [], setName: [] };
export type Sort = '기본순' | '등급 높은순' | '가격 낮은순';

export const ownershipNames = { ALL: '전체', OWNED: '보유', UNOWNED: '미보유' } as const;
export const ownershipOptions = ['ALL', 'OWNED', 'UNOWNED'] as const;
export const sortNames = { DEFAULT: '기본', TIER: '등급순', PRICE: '가격순' } as const;
export const sortOptions = ['DEFAULT', 'TIER', 'PRICE'] as const;
export const directionNames = { ASC: '오름차순', DESC: '내림차순' } as const;
export const directionOptions = ['ASC', 'DESC'] as const;

export type ItemListFilter = Pick<AvatarItemListFilters, 'tier' | 'itemTypeId'> &
  Required<Pick<AvatarItemListFilters, 'ownership'>>;
export type ItemListOrder = Required<Pick<AvatarItemListFilters, 'sort' | 'direction'>>;
export const defaultItemListFilter: ItemListFilter = { ownership: 'ALL' };
export const defaultItemListOrder: ItemListOrder = { sort: 'DEFAULT', direction: 'ASC' };

export function filterItems(items: readonly Item[], filters: Filters, sort: Sort) {
  const result = items.filter((item) =>
    fields.every((key) => !filters[key].length || filters[key].includes(item[key] ?? '')),
  );
  const rank = (item: Item) => (item.grade ? grades.indexOf(item.grade) : -1);
  if (sort === '등급 높은순') result.sort((a, b) => rank(b) - rank(a));
  if (sort === '가격 낮은순') result.sort((a, b) => a.point - b.point);
  return result;
}

export function groupSets(items: readonly Item[]) {
  const sets = new Map<string, Item[]>();
  for (const item of items) {
    if (!item.setName) continue;
    const parts = sets.get(item.setName) ?? [];
    parts.push(item);
    sets.set(item.setName, parts);
  }
  return Array.from(sets, ([name, parts]) => ({ name, parts }));
}
