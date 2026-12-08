import { emptyFilters, filterItems, groupSets } from '../models/catalog';
import type { Item } from '../models/Item';

const base: Item = {
  id: 1,
  name: '기본',
  itemType: { id: 1, name: '머리' },
  unityFilePath: '',
  filePath: '',
  point: 200,
  createdAt: '',
};
const items: Item[] = [
  base,
  { ...base, id: 2, grade: 'RARE', collection: '봄', setName: '벚꽃', point: 100 },
  { ...base, id: 3, grade: 'EPIC', collection: '봄', setName: '벚꽃', point: 300 },
  { ...base, id: 4, grade: 'EPIC', collection: '겨울', point: 0 },
];

it('matches any selected value within a field and requires all selected fields', () => {
  const result = filterItems(
    items,
    {
      grade: ['RARE', 'EPIC'],
      collection: ['봄'],
      setName: ['벚꽃'],
    },
    '등급 높은순',
  );
  expect(result.map((item) => item.id)).toEqual([3, 2]);
  expect(groupSets(items)).toEqual([{ name: '벚꽃', parts: items.slice(1, 3) }]);
});

it('leaves unclassified items unranked and preserves the original order after sorting', () => {
  const ids = (sort: Parameters<typeof filterItems>[2]) =>
    filterItems(items, emptyFilters, sort).map((item) => item.id);
  expect(ids('등급 높은순')).toEqual([3, 4, 2, 1]);
  expect(ids('가격 낮은순')).toEqual([4, 2, 1, 3]);
  expect(ids('기본순')).toEqual([1, 2, 3, 4]);
});
