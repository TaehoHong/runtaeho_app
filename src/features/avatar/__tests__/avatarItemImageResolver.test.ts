import { resolveAvatarItemImage } from '~/features/avatar/utils/avatarItemImageResolver';
import type { Item } from '~/features/avatar/models/Item';

jest.mock('~/shared/constants/generated/hairColorImages.generated', () => ({
  HAIR_COLOR_IMAGES: { 1: { New_Hair_01: 11 }, 2: { New_Hair_01: 21 } },
}));

const hair: Item = {
  id: 1,
  name: 'New_Hair_01',
  itemType: { id: 1, name: '머리' },
  unityFilePath: 'Assets/05.Resource/Hair/',
  filePath: '/assets/items/Hair/',
  point: 0,
  createdAt: '2026-01-01T00:00:00Z',
};

describe('resolveAvatarItemImage', () => {
  it('uses the selected dye for a hair item with a .png extension', () => {
    expect(resolveAvatarItemImage({ ...hair, name: 'New_Hair_01.png' }, '#000000')).toBe(11);
  });

  it('falls back to chestnut for an unknown dye', () => {
    expect(resolveAvatarItemImage(hair, '#ABCDEF')).toBe(21);
  });

  it('returns undefined when the item is missing from both image sets', () => {
    expect(resolveAvatarItemImage({ ...hair, name: 'Missing' }, '#000000')).toBeUndefined();
  });
});
