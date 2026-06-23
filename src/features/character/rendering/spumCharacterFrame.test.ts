import type { Item } from '~/features/avatar';
import { buildSpumCharacterFrame, type SpumCharacterFrameManifest } from './spumCharacterFrame';

const {
  buildSpumRuntimeManifest,
} = require('../../../../tools/extract-spum-metadata.cjs');

const createItem = ({
  id,
  itemTypeId,
  name,
  unityFilePath,
}: {
  id: number;
  itemTypeId: number;
  name: string;
  unityFilePath: string;
}): Item => ({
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

const manifest: SpumCharacterFrameManifest = {
  animations: {
    IDLE: {
      name: 'IDLE',
      durationSeconds: 2,
      curves: {
        euler: [
          {
            path: 'UnitRoot/Body',
            keyframes: [
              { time: 0, value: { x: 0, y: 0, z: 0 } },
              { time: 2, value: { x: 0, y: 0, z: 20 } },
            ],
          },
        ],
        position: [],
        scale: [],
        float: [],
        objectReference: [],
      },
    },
  },
  prefabs: [
    {
      source: 'Assets/SPUM/Resources/Units/SPUM_Test.prefab',
      nodes: [
        {
          fileID: 'root-go',
          transformFileID: 'root-transform',
          name: 'UnitRoot',
          path: 'UnitRoot',
          parentTransformFileID: '0',
          childrenTransformFileIDs: ['body-transform'],
          localPosition: { x: 0, y: 0, z: 0 },
          localScale: { x: 1, y: 1, z: 1 },
        },
        {
          fileID: 'body-go',
          transformFileID: 'body-transform',
          name: 'Body',
          path: 'UnitRoot/Body',
          parentTransformFileID: 'root-transform',
          childrenTransformFileIDs: [],
          localPosition: { x: 1, y: 0, z: 0 },
          localScale: { x: 1, y: 1, z: 1 },
          spriteRenderer: {
            fileID: 'body-renderer',
            sortingOrder: 1,
            sprite: { fileID: '0' },
            matching: {
              unitType: 'Unit',
              partType: 'Cloth',
              partSubType: '',
              index: 4,
              dir: '',
              structure: 'Body',
              itemPath: '',
              maskIndex: 0,
            },
          },
        },
      ],
    },
  ],
  itemSprites: [
    {
      source: 'Assets/05.Resource/Cloth/New_Cloth_10.png.meta',
      image: 'Assets/05.Resource/Cloth/New_Cloth_10.png',
      category: 'Cloth',
      name: 'New_Cloth_10',
      guid: 'cloth-guid',
      pixelsToUnits: 32,
      sprites: [
        {
          name: 'Body',
          fileID: 'body-file-id',
          rect: { x: 10, y: 11, width: 12, height: 9 },
        },
      ],
    },
  ],
};

const createManifestWithRightClothSlot = (): SpumCharacterFrameManifest => {
  const prefab = manifest.prefabs[0];
  if (!prefab) {
    throw new Error('Expected frame fixture to include a prefab');
  }

  return {
    ...manifest,
    prefabs: [
      {
        ...prefab,
        nodes: [
          ...prefab.nodes,
          {
            fileID: 'right-arm-go',
            transformFileID: 'right-arm-transform',
            name: 'RightArm',
            path: 'UnitRoot/RightArm',
            parentTransformFileID: 'root-transform',
            childrenTransformFileIDs: [],
            localPosition: { x: 2, y: 0, z: 0 },
            localScale: { x: 1, y: 1, z: 1 },
            spriteRenderer: {
              fileID: 'right-arm-renderer',
              sortingOrder: 2,
              sprite: {
                guid: 'default-right-guid',
                fileID: 'default-right-file-id',
              },
              matching: {
                unitType: 'Unit',
                partType: 'Cloth',
                partSubType: '',
                index: 5,
                dir: '',
                structure: 'Right',
                itemPath: '',
                maskIndex: 0,
              },
            },
          },
        ],
      },
    ],
  };
};

describe('spumCharacterFrame', () => {
  it('builds an evaluated avatar render frame from a SPUM manifest', () => {
    const frame = buildSpumCharacterFrame({
      manifest,
      motion: 'IDLE',
      normalizedTime: 0.25,
      items: [
        createItem({
          id: 1,
          itemTypeId: 2,
          name: 'New_Cloth_10',
          unityFilePath: 'Assets/05.Resource/Cloth/',
        }),
      ],
    });

    expect(frame).toMatchObject({
      motion: 'IDLE',
      prefabSource: 'Assets/SPUM/Resources/Units/SPUM_Test.prefab',
      sampleTimeSeconds: 0.5,
      unresolvedAvatarSprites: [],
      unresolvedSlots: [],
      renderList: [
        {
          path: 'UnitRoot/Body',
          sprite: {
            guid: 'cloth-guid',
            fileID: 'body-file-id',
            type: 3,
          },
          avatarSprite: {
            itemId: 1,
            itemName: 'New_Cloth_10',
            structure: 'Body',
          },
          worldTransform: {
            position: { x: 1, y: 0, z: 0 },
            rotationDegrees: expect.any(Number),
          },
        },
      ],
    });
  });

  it('throws a clear error when the requested motion is not in the manifest', () => {
    expect(() =>
      buildSpumCharacterFrame({
        manifest,
        motion: 'MOVE',
        normalizedTime: 0,
        items: [],
      })
    ).toThrow('SPUM motion not found: MOVE');
  });

  it('clears missing sub-sprite slots in the evaluated frame by default', () => {
    const frame = buildSpumCharacterFrame({
      manifest: createManifestWithRightClothSlot(),
      motion: 'IDLE',
      normalizedTime: 0,
      items: [
        createItem({
          id: 1,
          itemTypeId: 2,
          name: 'New_Cloth_10',
          unityFilePath: 'Assets/05.Resource/Cloth/',
        }),
      ],
    });

    expect(frame.unresolvedSlots).toEqual([
      {
        path: 'UnitRoot/RightArm',
        partType: 'Cloth',
        structure: 'Right',
        itemId: 1,
        itemName: 'New_Cloth_10',
        reason: 'missing-sub-sprite',
      },
    ]);
    expect(frame.renderList.find((part) => part.path === 'UnitRoot/RightArm')?.sprite).toBeNull();
  });

  it('builds a frame from the real Unity-derived SPUM manifest shape', () => {
    const runtimeManifest = buildSpumRuntimeManifest({
      unityRoot: '../unity/RunTaehoUnity',
    }) as SpumCharacterFrameManifest;

    const frame = buildSpumCharacterFrame({
      manifest: runtimeManifest,
      motion: 'MOVE',
      normalizedTime: 0.5,
      hairColor: '#000000',
      items: [
        createItem({
          id: 1,
          itemTypeId: 1,
          name: 'New_Hair_01',
          unityFilePath: 'Assets/05.Resource/Hair/',
        }),
        createItem({
          id: 2,
          itemTypeId: 2,
          name: 'New_Cloth_10',
          unityFilePath: 'Assets/05.Resource/Cloth/',
        }),
        createItem({
          id: 3,
          itemTypeId: 3,
          name: 'New_Pant_10',
          unityFilePath: 'Assets/05.Resource/Pant/',
        }),
      ],
    });

    expect(frame.unresolvedAvatarSprites).toEqual([]);
    expect(
      frame.unresolvedSlots.filter((slot) =>
        ['New_Cloth_10', 'New_Pant_10'].includes(slot.itemName)
      )
    ).toEqual([]);
    expect(
      frame.renderList.some(
        (part) =>
          part.avatarSprite?.itemName === 'New_Hair_01' &&
          part.avatarSprite.hairColor === '#000000'
      )
    ).toBe(true);
    expect(frame.sampleTimeSeconds).toBeGreaterThan(0);
  });
});
