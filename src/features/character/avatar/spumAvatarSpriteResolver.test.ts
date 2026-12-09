import type { Item } from '~/features/avatar';
import { resolveSpumAvatarSprites } from './spumAvatarSpriteResolver';

const createItem = ({
  id = 1,
  itemTypeId = 1,
  name = 'New_Hair_01',
  unityFilePath = 'Assets/05.Resource/Hair/',
}: {
  id?: number;
  itemTypeId?: number;
  name?: string;
  unityFilePath?: string;
} = {}): Item => ({
  id,
  itemType: {
    id: itemTypeId,
    name: 'item-type',
  },
  name,
  unityFilePath,
  filePath: `assets/items/${name}.png`,
  point: 0,
  createdAt: '2026-06-23T00:00:00.000Z',
});

const itemSprites = [
  {
    source: 'Assets/05.Resource/Hair/New_Hair_01.png.meta',
    image: 'Assets/05.Resource/Hair/New_Hair_01.png',
    category: 'Hair',
    name: 'New_Hair_01',
    guid: 'hair-guid',
    pivot: { x: 0.515625, y: 0.53125 },
    pixelsToUnits: 32,
  },
  {
    source: 'Assets/05.Resource/Cloth/New_Cloth_10.png.meta',
    image: 'Assets/05.Resource/Cloth/New_Cloth_10.png',
    category: 'Cloth',
    name: 'New_Cloth_10',
    guid: 'cloth-guid',
    pivot: { x: 0.5, y: 0.5 },
    pixelsToUnits: 32,
    sprites: [
      {
        name: 'Body',
        fileID: '4207501386822081471',
        rect: { x: 10, y: 11, width: 12, height: 9 },
        pivot: { x: 0.5, y: 0.5555556 },
      },
      {
        name: 'Left',
        fileID: '-5800836446433278925',
        rect: { x: 23, y: 15, width: 6, height: 5 },
        pivot: { x: 0.41666666, y: 0.5 },
      },
    ],
  },
  {
    source: 'Assets/05.Resource/Armor/New_Armor_01.png.meta',
    image: 'Assets/05.Resource/Armor/New_Armor_01.png',
    category: 'Armor',
    name: 'New_Armor_01',
    guid: 'armor-guid',
    pivot: { x: 0.5, y: 0.5 },
    pixelsToUnits: 32,
  },
];

describe('spumAvatarSpriteResolver', () => {
  it('resolves equipped avatar items to SPUM sprite metadata and preserves hair color only for hair', () => {
    const result = resolveSpumAvatarSprites({
      items: [
        createItem({
          id: 1,
          itemTypeId: 1,
          name: 'New_Hair_01.png',
          unityFilePath: 'Assets/05.Resource/Hair/',
        }),
        createItem({
          id: 2,
          itemTypeId: 2,
          name: 'New_Cloth_10',
          unityFilePath: 'Assets/05.Resource/Cloth/',
        }),
      ],
      hairColor: '#000000',
      itemSprites,
    });

    expect(result.unresolved).toEqual([]);
    expect(result.resolved).toMatchObject([
      {
        itemId: 1,
        part: 'Hair',
        category: 'Hair',
        itemName: 'New_Hair_01',
        hairColor: '#000000',
        sprite: {
          guid: 'hair-guid',
        },
      },
      {
        itemId: 2,
        part: 'Cloth',
        category: 'Cloth',
        itemName: 'New_Cloth_10',
        sprite: {
          guid: 'cloth-guid',
          sprites: [
            {
              name: 'Body',
              fileID: '4207501386822081471',
            },
            {
              name: 'Left',
              fileID: '-5800836446433278925',
            },
          ],
        },
      },
    ]);
    expect(result.resolved).toHaveLength(2);
    expect(result.resolved[1]?.hairColor).toBeUndefined();
  });

  it('uses unityFilePath category for sprite lookup while keeping the Character part from itemType', () => {
    const result = resolveSpumAvatarSprites({
      items: [
        createItem({
          id: 3,
          itemTypeId: 2,
          name: 'New_Armor_01',
          unityFilePath: 'Assets/05.Resource/Armor/',
        }),
      ],
      itemSprites,
    });

    expect(result).toMatchObject({
      resolved: [
        {
          itemId: 3,
          part: 'Cloth',
          category: 'Armor',
          sprite: {
            guid: 'armor-guid',
          },
        },
      ],
      unresolved: [],
    });
  });

  it('reports unresolved items instead of silently substituting sprites', () => {
    const result = resolveSpumAvatarSprites({
      items: [
        createItem({
          id: 4,
          itemTypeId: 3,
          name: 'Missing_Pant',
          unityFilePath: 'Assets/05.Resource/Pant/',
        }),
        createItem({
          id: 5,
          itemTypeId: 999,
          name: 'Bad_Type',
          unityFilePath: 'Assets/05.Resource/Hair/',
        }),
      ],
      itemSprites,
    });

    expect(result.resolved).toEqual([]);
    expect(result.unresolved).toEqual([
      {
        itemId: 4,
        category: 'Pant',
        itemName: 'Missing_Pant',
        reason: 'missing-sprite',
      },
      {
        itemId: 5,
        category: 'Hair',
        itemName: 'Bad_Type',
        reason: 'invalid-item-type',
      },
    ]);
  });
});
