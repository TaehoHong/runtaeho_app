import type { ResolvedSpumAvatarSprite } from '../avatar';
import { resolveSpumAvatarSprites } from '../avatar';
import {
  buildSpumRenderList,
  type SpumPrefabForRender,
  type SpumRenderPart,
} from './spumRenderList';
import { applySpumAvatarSpritesToRenderList } from './spumAvatarRenderList';

const {
  buildSpumRuntimeManifest,
} = require('../../../../tools/extract-spum-metadata.cjs');

const createPart = ({
  path,
  partType,
  structure,
}: {
  path: string;
  partType?: string;
  structure?: string;
}): SpumRenderPart => ({
  path,
  name: path.split('/').at(-1) ?? path,
  sprite: { fileID: '0' },
  sortingOrder: 1,
  ...(partType && structure
    ? {
        matching: {
          unitType: 'Unit',
          partType,
          partSubType: '',
          index: 0,
          dir: '',
          structure,
          itemPath: '',
          maskIndex: 0,
        },
      }
    : {}),
  visible: true,
  inheritedVisible: true,
  worldTransform: {
    position: { x: 0, y: 0, z: 0 },
    scale: { x: 1, y: 1, z: 1 },
    rotationDegrees: 0,
  },
});

const resolvedSprites: ResolvedSpumAvatarSprite[] = [
  {
    itemId: 10,
    part: 'Cloth',
    category: 'Cloth',
    itemName: 'New_Cloth_10',
    sprite: {
      source: 'Assets/05.Resource/Cloth/New_Cloth_10.png.meta',
      image: 'Assets/05.Resource/Cloth/New_Cloth_10.png',
      category: 'Cloth',
      name: 'New_Cloth_10',
      guid: 'cloth-guid',
      sprites: [
        {
          name: 'Body',
          fileID: 'body-file-id',
          rect: { x: 10, y: 11, width: 12, height: 9 },
        },
        {
          name: 'Left',
          fileID: 'left-file-id',
          rect: { x: 23, y: 15, width: 6, height: 5 },
        },
      ],
    },
  },
  {
    itemId: 11,
    part: 'Hair',
    category: 'Hair',
    itemName: 'New_Hair_01',
    hairColor: '#000000',
    sprite: {
      source: 'Assets/05.Resource/Hair/New_Hair_01.png.meta',
      image: 'Assets/05.Resource/Hair/New_Hair_01.png',
      category: 'Hair',
      name: 'New_Hair_01',
      guid: 'hair-guid',
    },
  },
];

describe('spumAvatarRenderList', () => {
  it('applies resolved avatar sprites by Unity matching part and structure', () => {
    const result = applySpumAvatarSpritesToRenderList({
      renderList: [
        createPart({ path: 'UnitRoot/Body' }),
        createPart({
          path: 'UnitRoot/Body/P_ClothBody/ClothBody',
          partType: 'Cloth',
          structure: 'Body',
        }),
        createPart({
          path: 'UnitRoot/Head/P_Hair/7_Hair',
          partType: 'Hair',
          structure: 'Hair',
        }),
      ],
      avatarSprites: resolvedSprites,
    });

    expect(result.unresolvedSlots).toEqual([]);
    expect(result.renderList).toHaveLength(3);
    expect(result.renderList[0]?.sprite).toEqual({ fileID: '0' });
    expect(result.renderList[1]).toMatchObject({
      sprite: {
        fileID: 'body-file-id',
        guid: 'cloth-guid',
        type: 3,
      },
      avatarSprite: {
        itemId: 10,
        part: 'Cloth',
        structure: 'Body',
        image: 'Assets/05.Resource/Cloth/New_Cloth_10.png',
      },
    });
    expect(result.renderList[2]).toMatchObject({
      sprite: {
        guid: 'hair-guid',
        type: 3,
      },
      avatarSprite: {
        itemId: 11,
        part: 'Hair',
        structure: 'Hair',
        hairColor: '#000000',
      },
    });
  });

  it('reports targeted slots when the resolved item has no matching sub-sprite', () => {
    const result = applySpumAvatarSpritesToRenderList({
      renderList: [
        createPart({
          path: 'UnitRoot/Arm/P_RCArm/-19_RCArm',
          partType: 'Cloth',
          structure: 'Right',
        }),
      ],
      avatarSprites: resolvedSprites,
    });

    expect(result.renderList).toHaveLength(1);
    expect(result.renderList[0]?.sprite).toEqual({ fileID: '0' });
    expect(result.unresolvedSlots).toEqual([
      {
        path: 'UnitRoot/Arm/P_RCArm/-19_RCArm',
        partType: 'Cloth',
        structure: 'Right',
        itemId: 10,
        itemName: 'New_Cloth_10',
        reason: 'missing-sub-sprite',
      },
    ]);
  });

  it('can clear targeted slots when the resolved item has no matching sub-sprite', () => {
    const result = applySpumAvatarSpritesToRenderList({
      renderList: [
        {
          ...createPart({
            path: 'UnitRoot/Arm/P_RCArm/-19_RCArm',
            partType: 'Cloth',
            structure: 'Right',
          }),
          sprite: {
            guid: 'default-guid',
            fileID: 'default-right-file-id',
          },
        },
      ],
      avatarSprites: resolvedSprites,
      clearMissingSubSpriteSlots: true,
    });

    expect(result.renderList).toHaveLength(1);
    expect(result.renderList[0]?.sprite).toBeNull();
    expect(result.unresolvedSlots).toEqual([
      {
        path: 'UnitRoot/Arm/P_RCArm/-19_RCArm',
        partType: 'Cloth',
        structure: 'Right',
        itemId: 10,
        itemName: 'New_Cloth_10',
        reason: 'missing-sub-sprite',
      },
    ]);
  });

  it('applies Hair, Cloth, and Pant items to real Unity-derived SPUM matching slots', () => {
    const manifest = buildSpumRuntimeManifest({
      unityRoot: '../unity/RunTaehoUnity',
    });
    const prefab = manifest.prefabs[0] as SpumPrefabForRender;
    const renderList = buildSpumRenderList(prefab, {
      sampleTimeSeconds: 0,
      nodes: {},
    });
    const avatarSprites = resolveSpumAvatarSprites({
      items: [
        {
          id: 1,
          itemType: { id: 1, name: 'Hair' },
          name: 'New_Hair_01',
          unityFilePath: 'Assets/05.Resource/Hair/',
          filePath: 'assets/items/Hair/New_Hair_01.png',
          point: 0,
          createdAt: '2026-06-23T00:00:00.000Z',
        },
        {
          id: 2,
          itemType: { id: 2, name: 'Cloth' },
          name: 'New_Cloth_10',
          unityFilePath: 'Assets/05.Resource/Cloth/',
          filePath: 'assets/items/Cloth/New_Cloth_10.png',
          point: 0,
          createdAt: '2026-06-23T00:00:00.000Z',
        },
        {
          id: 3,
          itemType: { id: 3, name: 'Pant' },
          name: 'New_Pant_10',
          unityFilePath: 'Assets/05.Resource/Pant/',
          filePath: 'assets/items/Pant/New_Pant_10.png',
          point: 0,
          createdAt: '2026-06-23T00:00:00.000Z',
        },
      ],
      hairColor: '#000000',
      itemSprites: manifest.itemSprites,
    });

    const applied = applySpumAvatarSpritesToRenderList({
      renderList,
      avatarSprites: avatarSprites.resolved,
    });

    expect(avatarSprites.unresolved).toEqual([]);
    expect(
      applied.unresolvedSlots.filter((slot) =>
        ['New_Cloth_10', 'New_Pant_10'].includes(slot.itemName)
      )
    ).toEqual([]);
    expect(
      new Set(
        applied.renderList
          .filter((part) => part.avatarSprite?.itemName === 'New_Cloth_10')
          .map((part) => part.avatarSprite?.structure)
      )
    ).toEqual(new Set(['Body', 'Left', 'Right']));
    expect(
      new Set(
        applied.renderList
          .filter((part) => part.avatarSprite?.itemName === 'New_Pant_10')
          .map((part) => part.avatarSprite?.structure)
      )
    ).toEqual(new Set(['Left', 'Right']));
    expect(
      applied.renderList.some(
        (part) =>
          part.avatarSprite?.itemName === 'New_Hair_01' &&
          part.avatarSprite.hairColor === '#000000'
      )
    ).toBe(true);
  });
});
