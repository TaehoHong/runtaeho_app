import type { EvaluatedSpumAnimationPose } from '../animation';
import { SPUM_RUNTIME_MANIFEST } from '../generated';
import {
  buildSpumRenderList,
  type SpumPrefabForRender,
} from './spumRenderList';

const prefab: SpumPrefabForRender = {
  source: 'Assets/SPUM/Resources/Units/SPUM_Test.prefab',
  nodes: [
    {
      fileID: 'root-go',
      transformFileID: 'root-transform',
      name: 'Root',
      path: 'Root',
      parentTransformFileID: '0',
      childrenTransformFileIDs: ['body-transform', 'back-transform'],
      localPosition: { x: 10, y: 0, z: 0 },
      localScale: { x: 2, y: 2, z: 1 },
    },
    {
      fileID: 'body-go',
      transformFileID: 'body-transform',
      name: 'Body',
      path: 'Root/Body',
      parentTransformFileID: 'root-transform',
      childrenTransformFileIDs: ['eye-transform'],
      localPosition: { x: 1, y: 0, z: 0 },
      localScale: { x: 1, y: 1, z: 1 },
      spriteRenderer: {
        sortingOrder: 10,
        sprite: {
          fileID: 'body-sprite',
          guid: 'body-guid',
          type: 3,
        },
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
    {
      fileID: 'back-go',
      transformFileID: 'back-transform',
      name: 'Back',
      path: 'Root/Back',
      parentTransformFileID: 'root-transform',
      childrenTransformFileIDs: [],
      localPosition: { x: 0, y: 0, z: 0 },
      localScale: { x: 1, y: 1, z: 1 },
      spriteRenderer: {
        sortingOrder: -1,
        sprite: {
          fileID: 'back-sprite',
          guid: 'back-guid',
          type: 3,
        },
      },
    },
    {
      fileID: 'eye-go',
      transformFileID: 'eye-transform',
      name: 'Eye',
      path: 'Root/Body/Eye',
      parentTransformFileID: 'body-transform',
      childrenTransformFileIDs: [],
      localPosition: { x: 0, y: 0.5, z: 0 },
      localScale: { x: 1, y: 1, z: 1 },
      spriteRenderer: {
        sortingOrder: 11,
        sprite: {
          fileID: 'eye-sprite',
          guid: 'eye-guid',
          type: 3,
        },
      },
    },
  ],
};

const pose: EvaluatedSpumAnimationPose = {
  sampleTimeSeconds: 0.25,
  nodes: {
    Root: {
      localEulerAngles: { x: 0, y: 0, z: 90 },
      properties: {},
    },
    'Root/Body': {
      properties: {},
    },
    'Root/Body/Eye': {
      properties: {
        m_IsActive: 0,
      },
    },
  },
};

describe('spumRenderList', () => {
  it('builds draw-ready parts sorted by Character sorting order', () => {
    const renderList = buildSpumRenderList(prefab, pose);

    expect(renderList.map((part) => part.path)).toEqual([
      'Root/Back',
      'Root/Body',
      'Root/Body/Eye',
    ]);
  });

  it('preserves Character SPUM matching metadata for avatar sprite application', () => {
    const body = buildSpumRenderList(prefab, pose).find(
      (part) => part.path === 'Root/Body'
    );

    expect(body?.matching).toEqual({
      unitType: 'Unit',
      partType: 'Cloth',
      partSubType: '',
      index: 4,
      dir: '',
      structure: 'Body',
      itemPath: '',
      maskIndex: 0,
    });
  });

  it('composes parent scale and rotation into child world transforms', () => {
    const body = buildSpumRenderList(prefab, pose).find(
      (part) => part.path === 'Root/Body'
    );

    expect(body).toMatchObject({
      worldTransform: {
        position: { x: 10, y: 2, z: 0 },
        scale: { x: 2, y: 2, z: 1 },
        rotationDegrees: 90,
      },
    });
  });

  it('marks parts invisible when animation m_IsActive evaluates below 0.5', () => {
    const eye = buildSpumRenderList(prefab, pose).find(
      (part) => part.path === 'Root/Body/Eye'
    );

    expect(eye).toMatchObject({
      visible: false,
      inheritedVisible: true,
    });
  });

  it('inherits prefab inactive state when animation does not override m_IsActive', () => {
    const inactivePrefab: SpumPrefabForRender = {
      ...prefab,
      nodes: prefab.nodes.map((node) =>
        node.path === 'Root/Body'
          ? {
              ...node,
              isActive: false,
            }
          : node
      ),
    };

    const renderList = buildSpumRenderList(inactivePrefab, {
      sampleTimeSeconds: 0,
      nodes: {},
    });
    const body = renderList.find((part) => part.path === 'Root/Body');
    const eye = renderList.find((part) => part.path === 'Root/Body/Eye');

    expect(body).toMatchObject({
      visible: false,
      inheritedVisible: true,
    });
    expect(eye).toMatchObject({
      visible: false,
      inheritedVisible: false,
    });
  });

  it('matches animation pose paths relative to a prefab wrapper root', () => {
    const prefixedPrefab: SpumPrefabForRender = {
      source: 'Assets/SPUM/Resources/Units/SPUM_Test.prefab',
      nodes: [
        {
          fileID: 'unit-root-go',
          transformFileID: 'unit-root-transform',
          name: 'UnitRoot',
          path: 'UnitRoot',
          parentTransformFileID: '0',
          childrenTransformFileIDs: ['root-transform'],
          localPosition: { x: 0, y: 0, z: 0 },
          localScale: { x: 1, y: 1, z: 1 },
        },
        {
          fileID: 'root-go',
          transformFileID: 'root-transform',
          name: 'Root',
          path: 'UnitRoot/Root',
          parentTransformFileID: 'unit-root-transform',
          childrenTransformFileIDs: ['body-transform'],
          localPosition: { x: 0, y: 0, z: 0 },
          localScale: { x: 1, y: 1, z: 1 },
        },
        {
          fileID: 'body-go',
          transformFileID: 'body-transform',
          name: 'Body',
          path: 'UnitRoot/Root/Body',
          parentTransformFileID: 'root-transform',
          childrenTransformFileIDs: [],
          localPosition: { x: 1, y: 0, z: 0 },
          localScale: { x: 1, y: 1, z: 1 },
          spriteRenderer: {
            sortingOrder: 1,
            sprite: {
              fileID: 'body-sprite',
              guid: 'body-guid',
              type: 3,
            },
          },
        },
      ],
    };

    const body = buildSpumRenderList(prefixedPrefab, {
      sampleTimeSeconds: 0.25,
      nodes: {
        Root: {
          localEulerAngles: { x: 0, y: 0, z: 90 },
          properties: {},
        },
        'Root/Body': {
          localPosition: { x: 2, y: 0, z: 0 },
          properties: {},
        },
      },
    }).find((part) => part.path === 'UnitRoot/Root/Body');

    expect(body).toMatchObject({
      worldTransform: {
        position: { x: 0, y: 2, z: 0 },
        rotationDegrees: 90,
      },
    });
  });

  it('builds render parts from the generated SPUM manifest shape', () => {
    const firstPrefab = SPUM_RUNTIME_MANIFEST.prefabs[0] as SpumPrefabForRender;

    const renderList = buildSpumRenderList(firstPrefab, {
      sampleTimeSeconds: 0,
      nodes: {},
    });

    expect(renderList.length).toBeGreaterThan(0);
    const drawablePart = renderList.find((part) => part.sprite?.guid);
    expect(drawablePart).toMatchObject({
      sprite: expect.objectContaining({
        guid: expect.any(String),
      }),
      worldTransform: {
        position: expect.objectContaining({
          x: expect.any(Number),
          y: expect.any(Number),
          z: expect.any(Number),
        }),
        scale: expect.objectContaining({
          x: expect.any(Number),
          y: expect.any(Number),
          z: expect.any(Number),
        }),
        rotationDegrees: expect.any(Number),
      },
    });
    expect(renderList.map((part) => part.sortingOrder)).toEqual(
      [...renderList.map((part) => part.sortingOrder)].sort((left, right) => left - right)
    );
  });
});
