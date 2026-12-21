import { getHairColorByHex } from '~/features/avatar/models/avatarConstants';
import type { Item } from '~/features/avatar/models/Item';
import { resolveAvatarItemImage } from '~/features/avatar/utils/avatarItemImageResolver';
import { HAIR_COLOR_IMAGES } from '~/shared/constants/generated/hairColorImages.generated';

function createHairItem(name: string): Item {
  return {
    id: 1,
    name,
    itemType: {
      id: 1,
      name: '머리',
    },
    unityFilePath: 'Assets/05.Resource/Hair/',
    filePath: '/assets/items/Hair/',
    point: 0,
    createdAt: new Date().toISOString(),
  };
}

describe('avatar hair color contract', () => {
  it.each([
    [1, '#000000', '#323344', '차콜 블랙'],
    [2, '#8B4513', '#895439', '밤갈색'],
    [3, '#FFD700', '#F1BD64', '허니 블론드'],
    [4, '#DC143C', '#C34461', '체리 레드'],
    [5, '#4169E1', '#4B74B2', '데님 블루'],
    [6, '#9370DB', '#A385D6', '라벤더'],
    [7, '#FFFFFF', '#DEE3EC', '실버'],
  ] as const)(
    'keeps saved color %s associated with its swatch and name',
    (id, hex, displayHex, name) => {
      expect(getHairColorByHex(hex.toLowerCase())).toMatchObject({ id, hex, displayHex, name });
    },
  );

  it('maps backend black hex (#000000) to black hair color id', () => {
    expect(getHairColorByHex('#000000')?.id).toBe(1);
    expect(getHairColorByHex('#000')?.id).toBe(1);
    expect(getHairColorByHex('#fff')?.id).toBe(7);
  });

  it('resolves hair image from black color set when backend returns #000000', () => {
    const hairItem = createHairItem('New_Hair_01');
    const resolved = resolveAvatarItemImage(hairItem, '#000000');

    expect(resolved).toBe(HAIR_COLOR_IMAGES[1]!.New_Hair_01);
  });
});
