const fs = require('fs');
const os = require('os');
const path = require('path');
const { PNG } = require('pngjs');

const {
  REQUIRED_MOTIONS,
  buildSpumRuntimeAssetPlan,
  buildSpumRuntimeManifest,
  formatVerificationReport,
  parseArgs,
  parseUnityAnimationClip,
  parseUnityPrefab,
  parseUnitySpriteMeta,
  summarizePrefab,
  verifySpumRuntimeManifestReadiness,
  writeSpumRuntimeAtlases,
  writeSpumRuntimeAssets,
  writeSpumRuntimeManifest,
} = require('../../../../tools/extract-spum-metadata.cjs');
const {
  RETIRED_SPUM_GENERATION_MESSAGE,
  generateSpumRuntimeBundle,
  verifySpumRuntimeBundle,
} = require('../../../../tools/generate-spum-runtime-bundle.cjs');

function writeFixtureFile(rootDir: string, relativePath: string, contents: string) {
  const filePath = path.join(rootDir, relativePath);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, contents);
}

function writePngFixtureFile(
  rootDir: string,
  relativePath: string,
  width: number,
  height: number,
  rgba: [number, number, number, number]
) {
  const filePath = path.join(rootDir, relativePath);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const png = new PNG({ width, height });
  for (let index = 0; index < png.data.length; index += 4) {
    png.data[index] = rgba[0];
    png.data[index + 1] = rgba[1];
    png.data[index + 2] = rgba[2];
    png.data[index + 3] = rgba[3];
  }
  fs.writeFileSync(filePath, PNG.sync.write(png));
}

function readPngFixtureFile(filePath: string) {
  return PNG.sync.read(fs.readFileSync(filePath));
}

function animationFixture(name: string) {
  return `%YAML 1.1
AnimationClip:
  m_Name: ${name}
  m_EulerCurves:
  - curve:
      m_Curve:
      - time: 0
        value: {x: 0, y: 0, z: 0}
      - time: 0.5
        value: {x: 0, y: 0, z: 3}
    path: Root/Body
  m_PositionCurves: []
  m_ScaleCurves: []
  m_FloatCurves: []
  m_PPtrCurves: []
  m_SampleRate: 60
  m_AnimationClipSettings:
    m_StopTime: 0.5
`;
}

function createManifestUnityFixture(): string {
  const fixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'spum-manifest-'));
  const unityRoot = path.join(fixtureRoot, 'RunTaehoUnity');
  for (const motion of REQUIRED_MOTIONS) {
    writeFixtureFile(
      unityRoot,
      `Assets/SPUM/Basic_Resources/Animator/Unit/${motion}.anim`,
      animationFixture(motion)
    );
  }

  writeFixtureFile(
    unityRoot,
    'Assets/SPUM/Resources/Units/SPUM_Test.prefab',
    `%YAML 1.1
--- !u!1 &100
GameObject:
  m_Component:
  - component: {fileID: 200}
  - component: {fileID: 300}
  m_Name: UnitRoot
  m_IsActive: 1
--- !u!4 &200
Transform:
  m_GameObject: {fileID: 100}
  m_LocalPosition: {x: 0, y: 0, z: 0}
  m_LocalScale: {x: 1, y: 1, z: 1}
  m_Children: []
  m_Father: {fileID: 0}
--- !u!212 &300
SpriteRenderer:
  m_GameObject: {fileID: 100}
  m_SortingOrder: 7
  m_Sprite: {fileID: 12345, guid: abcdef0123456789, type: 3}
`
  );

  writeFixtureFile(
    unityRoot,
    'Assets/SPUM/Basic_Resources/Base/UnitBase.png.meta',
    `fileFormatVersion: 2
guid: abcdef0123456789
TextureImporter:
  spritePivot: {x: 0.5, y: 0.5}
  spritePixelsToUnits: 32
`
  );
  writePngFixtureFile(
    unityRoot,
    'Assets/SPUM/Basic_Resources/Base/UnitBase.png',
    4,
    5,
    [0, 255, 0, 255]
  );

  writeFixtureFile(
    unityRoot,
    'Assets/05.Resource/Hair/New_Hair_01.png.meta',
    `fileFormatVersion: 2
guid: hairguid
TextureImporter:
  spritePivot: {x: 0.515625, y: 0.53125}
  spritePixelsToUnits: 32
`
  );
  writePngFixtureFile(
    unityRoot,
    'Assets/05.Resource/Hair/New_Hair_01.png',
    6,
    7,
    [255, 0, 0, 255]
  );
  writeFixtureFile(
    unityRoot,
    'Assets/05.Resource/Pant/New_Pant_01.png.meta',
    `fileFormatVersion: 2
guid: pantguid
TextureImporter:
  spritePivot: {x: 0.5, y: 0.5}
  spritePixelsToUnits: 32
`
  );
  writePngFixtureFile(
    unityRoot,
    'Assets/05.Resource/Pant/New_Pant_01.png',
    8,
    9,
    [0, 0, 255, 255]
  );

  return unityRoot;
}

function createAtlasUnityFixture(): string {
  const unityRoot = createManifestUnityFixture();

  writeFixtureFile(
    unityRoot,
    'Assets/05.Resource/Hair/New_Hair_02.png.meta',
    `fileFormatVersion: 2
guid: hairguidtwo
TextureImporter:
  spritePivot: {x: 0.5, y: 0.5}
  spritePixelsToUnits: 32
`
  );

  writePngFixtureFile(
    unityRoot,
    'Assets/SPUM/Basic_Resources/Base/UnitBase.png',
    1,
    1,
    [0, 255, 0, 255]
  );
  writePngFixtureFile(
    unityRoot,
    'Assets/05.Resource/Hair/New_Hair_01.png',
    2,
    2,
    [255, 0, 0, 255]
  );
  writePngFixtureFile(
    unityRoot,
    'Assets/05.Resource/Hair/New_Hair_02.png',
    3,
    1,
    [255, 128, 0, 255]
  );
  writePngFixtureFile(
    unityRoot,
    'Assets/05.Resource/Pant/New_Pant_01.png',
    1,
    3,
    [0, 0, 255, 255]
  );

  return unityRoot;
}

function runtimeReadinessAnimation(name: string) {
  return {
    source: `Assets/SPUM/Basic_Resources/Animator/Unit/${name}.anim`,
    name,
    sampleRate: 60,
    durationSeconds: 0.5,
    curveCounts: {
      euler: 1,
      position: 0,
      scale: 0,
      float: 0,
      objectReference: 0,
    },
    animatedPaths: ['Root/Body'],
    curves: {
      euler: [
        {
          path: 'Root/Body',
          keyframes: [{ time: 0, value: { x: 0, y: 0, z: 0 } }],
        },
      ],
      position: [],
      scale: [],
      float: [],
      objectReference: [],
    },
  };
}

interface RuntimeReadinessManifestNode {
  name: string;
  path: string;
  spriteRenderer: {
    matching?: {
      partType: string;
      structure: string;
    };
    sprite?: {
      guid: string;
      fileID?: string;
      type?: number;
    };
  };
}

interface RuntimeReadinessSubSprite {
  name: string;
  fileID: string;
  rect: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  pivot: {
    x: number;
    y: number;
  };
}

interface RuntimeReadinessItemSprite {
  source: string;
  image: string;
  category: string;
  name: string;
  guid: string;
  pivot: {
    x: number;
    y: number;
  };
  pixelsToUnits: number;
  sprites?: RuntimeReadinessSubSprite[];
}

interface RuntimeReadinessManifestFixture {
  schemaVersion: number;
  source: {
    unityProject: string;
  };
  requiredMotions: string[];
  animations: Record<string, ReturnType<typeof runtimeReadinessAnimation>>;
  prefabs: {
    source: string;
    nodeCount: number;
    spriteRendererCount: number;
    nodes: RuntimeReadinessManifestNode[];
  }[];
  spriteAssets: {
    source: string;
    image: string;
    name: string;
    guid: string;
  }[];
  itemSprites: RuntimeReadinessItemSprite[];
}

function matchingNode(partType: string, structure: string): RuntimeReadinessManifestNode {
  return {
    name: `${partType}_${structure}`,
    path: `UnitRoot/${partType}_${structure}`,
    spriteRenderer: {
      matching: {
        partType,
        structure,
      },
    },
  };
}

function multiSprite(
  category: string,
  name: string,
  subSpriteNames: string[]
): RuntimeReadinessItemSprite {
  return {
    source: `Assets/05.Resource/${category}/${name}.png.meta`,
    image: `Assets/05.Resource/${category}/${name}.png`,
    category,
    name,
    guid: `${category.toLowerCase()}guid`,
    pivot: { x: 0.5, y: 0.5 },
    pixelsToUnits: 32,
    sprites: subSpriteNames.map((subSpriteName, index) => ({
      name: subSpriteName,
      fileID: String(1000 + index),
      rect: { x: index, y: index, width: 8, height: 8 },
      pivot: { x: 0.5, y: 0.5 },
    })),
  };
}

function createRuntimeReadinessManifest(): RuntimeReadinessManifestFixture {
  const animations = Object.fromEntries(
    REQUIRED_MOTIONS.map((motion: string) => [motion, runtimeReadinessAnimation(motion)])
  ) as Record<string, ReturnType<typeof runtimeReadinessAnimation>>;

  return {
    schemaVersion: 1,
    source: {
      unityProject: 'RunTaehoUnity',
    },
    requiredMotions: REQUIRED_MOTIONS,
    animations,
    prefabs: [
      {
        source: 'Assets/SPUM/Resources/Units/SPUM_Test.prefab',
        nodeCount: 6,
        spriteRendererCount: 6,
        nodes: [
          matchingNode('Hair', 'Hair'),
          matchingNode('Cloth', 'Body'),
          matchingNode('Cloth', 'Left'),
          matchingNode('Cloth', 'Right'),
          matchingNode('Pant', 'Left'),
          matchingNode('Pant', 'Right'),
        ],
      },
    ],
    spriteAssets: [
      {
        source: 'Assets/SPUM/Basic_Resources/Base/UnitBase.png.meta',
        image: 'Assets/SPUM/Basic_Resources/Base/UnitBase.png',
        name: 'UnitBase',
        guid: 'baseguid',
      },
    ],
    itemSprites: [
      {
        source: 'Assets/05.Resource/Hair/New_Hair_01.png.meta',
        image: 'Assets/05.Resource/Hair/New_Hair_01.png',
        category: 'Hair',
        name: 'New_Hair_01',
        guid: 'hairguid',
        pivot: { x: 0.5, y: 0.5 },
        pixelsToUnits: 32,
      },
      multiSprite('Cloth', 'New_Cloth_10', ['Body', 'Left', 'Right']),
      multiSprite('Pant', 'New_Pant_10', ['Left', 'Right']),
    ],
  };
}

describe('extract-spum-metadata', () => {
  it('parses Unity animation clip transform curves for JS runtime metadata', () => {
    const clip = parseUnityAnimationClip(
      `%YAML 1.1
AnimationClip:
  m_Name: IDLE
  m_EulerCurves:
  - curve:
      m_Curve:
      - time: 0
        value: {x: 0, y: 0, z: -1.5}
      - time: 0.5
        value: {x: 0, y: 0, z: 1.5}
    path: Root/Body
  m_PositionCurves:
  - curve:
      m_Curve:
      - time: 0
        value: {x: 0.25, y: -0.5, z: 0}
    path: Root/Body
  m_ScaleCurves: []
  m_FloatCurves:
  - curve:
      m_Curve:
      - time: 0
        value: 1
    attribute: m_IsActive
    path: Root/Eye
  m_PPtrCurves: []
  m_SampleRate: 60
  m_AnimationClipSettings:
    m_StopTime: 0.5
`,
      'Assets/SPUM/Basic_Resources/Animator/Unit/IDLE.anim'
    );

    expect(clip).toMatchObject({
      name: 'IDLE',
      sampleRate: 60,
      durationSeconds: 0.5,
      source: 'Assets/SPUM/Basic_Resources/Animator/Unit/IDLE.anim',
      curveCounts: {
        euler: 1,
        position: 1,
        scale: 0,
        float: 1,
        objectReference: 0,
      },
    });
    expect(clip.curves.euler[0]).toMatchObject({
      path: 'Root/Body',
      keyframes: [
        { time: 0, value: { x: 0, y: 0, z: -1.5 } },
        { time: 0.5, value: { x: 0, y: 0, z: 1.5 } },
      ],
    });
    expect(clip.animatedPaths).toEqual(['Root/Body', 'Root/Eye']);
  });

  it('parses Unity prefab hierarchy and sprite renderer draw metadata', () => {
    const prefab = parseUnityPrefab(
      `%YAML 1.1
--- !u!1 &100
GameObject:
  m_Component:
  - component: {fileID: 200}
  - component: {fileID: 300}
  m_Name: Root
  m_IsActive: 1
--- !u!4 &200
Transform:
  m_GameObject: {fileID: 100}
  m_LocalPosition: {x: 0.25, y: 0.5, z: 0}
  m_LocalScale: {x: 1, y: 1, z: 1}
  m_Children:
  - {fileID: 201}
  m_Father: {fileID: 0}
--- !u!212 &300
SpriteRenderer:
  m_GameObject: {fileID: 100}
  m_SortingOrder: 7
  m_Sprite: {fileID: 12345, guid: abcdef0123456789, type: 3}
--- !u!114 &400
MonoBehaviour:
  matchingTables:
  - UnitType: Unit
    PartType: Hair
    PartSubType: 
    Index: 2
    Dir: 
    Structure: Hair
    ItemPath: 
    MaskIndex: 0
    renderer: {fileID: 300}
--- !u!1 &101
GameObject:
  m_Component:
  - component: {fileID: 201}
  m_Name: Child
  m_IsActive: 1
--- !u!4 &201
Transform:
  m_GameObject: {fileID: 101}
  m_LocalPosition: {x: 0, y: -0.5, z: 0}
  m_LocalScale: {x: -1, y: 1, z: 1}
  m_Children: []
  m_Father: {fileID: 200}
`,
      'Assets/SPUM/Resources/Units/SPUM_Test.prefab'
    );

    expect(prefab.source).toBe('Assets/SPUM/Resources/Units/SPUM_Test.prefab');
    expect(prefab.nodeCount).toBe(2);
    expect(prefab.spriteRendererCount).toBe(1);
    expect(prefab.nodes[0]).toMatchObject({
      name: 'Root',
      path: 'Root',
      localPosition: { x: 0.25, y: 0.5, z: 0 },
      spriteRenderer: {
        fileID: '300',
        sortingOrder: 7,
        sprite: {
          fileID: '12345',
          guid: 'abcdef0123456789',
        },
        matching: {
          unitType: 'Unit',
          partType: 'Hair',
          partSubType: '',
          index: 2,
          dir: '',
          structure: 'Hair',
          itemPath: '',
          maskIndex: 0,
        },
      },
    });
    expect(prefab.nodes[1]).toMatchObject({
      name: 'Child',
      path: 'Root/Child',
      localScale: { x: -1, y: 1, z: 1 },
    });
  });

  it('summarizes externally parented prefab nodes as top-level paths', () => {
    const prefab = parseUnityPrefab(
      `%YAML 1.1
--- !u!1 &100
GameObject:
  m_Component:
  - component: {fileID: 200}
  m_Name: Root
  m_IsActive: 1
--- !u!4 &200
Transform:
  m_GameObject: {fileID: 100}
  m_LocalPosition: {x: 0, y: 0, z: 0}
  m_LocalScale: {x: 1, y: 1, z: 1}
  m_Children: []
  m_Father: {fileID: 999}
`,
      'Assets/SPUM/Resources/Units/SPUM_ExternallyParented.prefab'
    );

    expect(summarizePrefab(prefab)).toMatchObject({
      rootPaths: ['Root'],
    });
  });

  it('does not duplicate externally parented prefab children when child documents appear first', () => {
    const prefab = parseUnityPrefab(
      `%YAML 1.1
--- !u!1 &101
GameObject:
  m_Component:
  - component: {fileID: 201}
  - component: {fileID: 301}
  m_Name: Child
  m_IsActive: 1
--- !u!4 &201
Transform:
  m_GameObject: {fileID: 101}
  m_LocalPosition: {x: 0, y: -0.5, z: 0}
  m_LocalScale: {x: 1, y: 1, z: 1}
  m_Children: []
  m_Father: {fileID: 200}
--- !u!212 &301
SpriteRenderer:
  m_GameObject: {fileID: 101}
  m_SortingOrder: 1
  m_Sprite: {fileID: 12345, guid: child-sprite-guid, type: 3}
--- !u!1 &100
GameObject:
  m_Component:
  - component: {fileID: 200}
  m_Name: Root
  m_IsActive: 1
--- !u!4 &200
Transform:
  m_GameObject: {fileID: 100}
  m_LocalPosition: {x: 0, y: 0, z: 0}
  m_LocalScale: {x: 1, y: 1, z: 1}
  m_Children:
  - {fileID: 201}
  m_Father: {fileID: 999}
`,
      'Assets/SPUM/Resources/Units/SPUM_ExternallyParented.prefab'
    );

    expect(prefab.nodes.map((node: { path: string }) => node.path)).toEqual([
      'Root',
      'Root/Child',
    ]);
    expect(prefab.spriteRendererCount).toBe(1);
  });

  it('formats verify-mode output as a concise report', () => {
    expect(
      formatVerificationReport({
        requiredMotions: ['IDLE', 'MOVE'],
        prefabs: [{ source: 'A.prefab' }, { source: 'B.prefab' }],
        itemSprites: {
          totalMeta: 4,
          categoryCounts: {
            Hair: 3,
            Pant: 1,
          },
        },
        verification: {
          ok: true,
          errors: [],
        },
      })
    ).toBe('[spum-extract] ok motions=2 prefabs=2 itemSpriteMeta=4 categories=Hair:3, Pant:1');
  });

  it('parses Unity sprite importer pivot and pixels-per-unit metadata', () => {
    const sprite = parseUnitySpriteMeta(
      `fileFormatVersion: 2
guid: a04f720901d7e40daa3a509c2ba96a0c
TextureImporter:
  spritePivot: {x: 0.515625, y: 0.53125}
  spritePixelsToUnits: 32
`,
      'Assets/05.Resource/Hair/New_Hair_01.png.meta'
    );

    expect(sprite).toEqual({
      source: 'Assets/05.Resource/Hair/New_Hair_01.png.meta',
      guid: 'a04f720901d7e40daa3a509c2ba96a0c',
      pivot: { x: 0.515625, y: 0.53125 },
      pixelsToUnits: 32,
    });
  });

  it('parses Unity multi-sprite sheet entries needed for SPUM part slots', () => {
    const sprite = parseUnitySpriteMeta(
      `fileFormatVersion: 2
guid: clothguid
TextureImporter:
  spritePivot: {x: 0.5, y: 0.5}
  spritePixelsToUnits: 32
  spriteSheet:
    serializedVersion: 2
    sprites:
    - serializedVersion: 2
      name: Body
      rect:
        serializedVersion: 2
        x: 10
        y: 11
        width: 12
        height: 9
      alignment: 9
      pivot: {x: 0.5, y: 0.5555556}
      internalID: 4207501386822081471
    - serializedVersion: 2
      name: Left
      rect:
        serializedVersion: 2
        x: 23
        y: 15
        width: 6
        height: 5
      alignment: 9
      pivot: {x: 0.41666666, y: 0.5}
      internalID: -5800836446433278925
    outline: []
`,
      'Assets/05.Resource/Cloth/New_Cloth_10.png.meta'
    );

    expect(sprite).toMatchObject({
      guid: 'clothguid',
      sprites: [
        {
          name: 'Body',
          fileID: '4207501386822081471',
          rect: {
            x: 10,
            y: 11,
            width: 12,
            height: 9,
          },
          pivot: { x: 0.5, y: 0.5555556 },
        },
        {
          name: 'Left',
          fileID: '-5800836446433278925',
          rect: {
            x: 23,
            y: 15,
            width: 6,
            height: 5,
          },
          pivot: { x: 0.41666666, y: 0.5 },
        },
      ],
    });
  });

  it('parses Unity serialized float curves and tangent metadata', () => {
    const clip = parseUnityAnimationClip(
      `%YAML 1.1
AnimationClip:
  m_Name: IDLE
  m_EulerCurves: []
  m_PositionCurves: []
  m_ScaleCurves: []
  m_FloatCurves:
  - serializedVersion: 2
    curve:
      serializedVersion: 2
      m_Curve:
      - serializedVersion: 3
        time: 0
        value: 0
        inSlope: Infinity
        outSlope: Infinity
        tangentMode: 103
        weightedMode: 0
        inWeight: 0
        outWeight: 0
      - serializedVersion: 3
        time: 0.5
        value: 1
        inSlope: Infinity
        outSlope: Infinity
        tangentMode: 103
        weightedMode: 0
        inWeight: 0
        outWeight: 0
      m_PreInfinity: 2
      m_PostInfinity: 2
    attribute: m_IsActive
    path: Root/Eye
  m_PPtrCurves: []
  m_SampleRate: 60
  m_AnimationClipSettings:
    m_StopTime: 0.5
`,
      'Assets/SPUM/Basic_Resources/Animator/Unit/IDLE.anim'
    );

    expect(clip.curveCounts.float).toBe(1);
    expect(clip.curves.float[0]).toMatchObject({
      path: 'Root/Eye',
      attribute: 'm_IsActive',
      keyframes: [
        {
          time: 0,
          value: 0,
          inSlope: Infinity,
          outSlope: Infinity,
          tangentMode: 103,
          weightedMode: 0,
        },
        {
          time: 0.5,
          value: 1,
          inSlope: Infinity,
          outSlope: Infinity,
          tangentMode: 103,
          weightedMode: 0,
        },
      ],
    });
  });

  it('verifies that a generated manifest has the SPUM slots needed by the JS frame runtime', () => {
    const readiness = verifySpumRuntimeManifestReadiness(createRuntimeReadinessManifest());

    expect(readiness).toMatchObject({
      ok: true,
      errors: [],
      metrics: {
        prefabsChecked: 1,
        matchedAvatarSlotCount: 6,
        avatarItemCategoryCounts: {
          Hair: 1,
          Cloth: 1,
          Pant: 1,
        },
        multiSpriteItemCount: 2,
        partialMultiSpriteItemCount: 0,
        subSpriteCount: 5,
      },
    });
  });

  it('keeps partial item sub-sprites as readiness warnings when category coverage exists', () => {
    const manifest = createRuntimeReadinessManifest();
    manifest.itemSprites.push(multiSprite('Cloth', 'New_Cloth_04', ['Body']));

    const readiness = verifySpumRuntimeManifestReadiness(manifest);

    expect(readiness.ok).toBe(true);
    expect(readiness.warnings).toEqual(
      expect.arrayContaining([
        'Cloth item sprites with partial sub-sprites: New_Cloth_04 (missing Left, Right)',
      ])
    );
    expect(readiness.metrics.partialMultiSpriteItemCount).toBe(1);
  });

  it('reports missing JS runtime avatar slots and category-level required sub-sprite gaps', () => {
    const manifest = createRuntimeReadinessManifest();
    const prefab = manifest.prefabs[0];
    if (!prefab) {
      throw new Error('Expected runtime readiness fixture to include a prefab');
    }
    prefab.nodes = prefab.nodes.filter((node) => {
      const matching = node.spriteRenderer.matching;
      return matching?.partType !== 'Pant' || matching.structure !== 'Left';
    });
    const pant = manifest.itemSprites.find((item) => item.category === 'Pant');
    if (pant?.sprites) {
      pant.sprites = pant.sprites.filter((sprite) => sprite.name !== 'Right');
    }

    const readiness = verifySpumRuntimeManifestReadiness(manifest);

    expect(readiness.ok).toBe(false);
    expect(readiness.errors).toEqual(
      expect.arrayContaining([
        'Prefab Assets/SPUM/Resources/Units/SPUM_Test.prefab missing JS avatar slots: Pant.Left',
        'Pant item sprites do not provide required sub-sprites: Right',
      ])
    );
  });

  it('reports prefab sprite refs that are missing from the sprite asset catalog', () => {
    const manifest = createRuntimeReadinessManifest();
    const prefab = manifest.prefabs[0];
    if (!prefab) {
      throw new Error('Expected runtime readiness fixture to include a prefab');
    }
    prefab.nodes.push({
      name: 'Base_Eye',
      path: 'UnitRoot/Base_Eye',
      spriteRenderer: {
        sprite: {
          guid: 'missing-base-guid',
          fileID: 'base-eye-file-id',
        },
      },
    });
    manifest.spriteAssets = [];

    const readiness = verifySpumRuntimeManifestReadiness(manifest);

    expect(readiness.ok).toBe(false);
    expect(readiness.errors).toEqual(
      expect.arrayContaining([
        'Prefab Assets/SPUM/Resources/Units/SPUM_Test.prefab has sprite refs without spriteAssets: missing-base-guid',
      ])
    );
    expect(readiness.metrics.prefabSpriteRefCount).toBe(1);
    expect(readiness.metrics.mappedPrefabSpriteRefCount).toBe(0);
  });

  it('builds a deterministic JS runtime image asset plan from item sprites and prefab sprite refs', () => {
    const unityRoot = createManifestUnityFixture();
    const manifest = buildSpumRuntimeManifest({ unityRoot });
    const duplicateNode = manifest.prefabs[0].nodes[0];
    if (!duplicateNode) {
      throw new Error('Expected manifest fixture to include a prefab node');
    }
    manifest.prefabs[0].nodes.push({ ...duplicateNode });

    const plan = buildSpumRuntimeAssetPlan({ manifest, unityRoot });

    expect(plan).toMatchObject({
      ok: true,
      missingImages: [],
      unmappedSpriteRefs: [],
      metrics: {
        imageCount: 3,
        existingImageCount: 3,
        missingImageCount: 0,
        avatarItemImageCount: 2,
        prefabSpriteImageCount: 1,
      },
    });
    expect(plan.images.map((image: { image: string }) => image.image)).toEqual([
      'Assets/05.Resource/Hair/New_Hair_01.png',
      'Assets/05.Resource/Pant/New_Pant_01.png',
      'Assets/SPUM/Basic_Resources/Base/UnitBase.png',
    ]);
    expect(plan.images[2]).toMatchObject({
      image: 'Assets/SPUM/Basic_Resources/Base/UnitBase.png',
      sourceMeta: 'Assets/SPUM/Basic_Resources/Base/UnitBase.png.meta',
      exists: true,
      usages: [
        {
          type: 'prefab-sprite',
          prefab: 'Assets/SPUM/Resources/Units/SPUM_Test.prefab',
          nodePath: 'UnitRoot',
          guid: 'abcdef0123456789',
        },
      ],
    });
    expect(plan.images[2].usages).toHaveLength(1);
  });

  it('reports missing runtime image files and unmapped prefab sprite refs in the asset plan', () => {
    const unityRoot = createManifestUnityFixture();
    const manifest = buildSpumRuntimeManifest({ unityRoot });
    manifest.itemSprites[0].image = 'Assets/05.Resource/Hair/Missing_Hair.png';
    manifest.prefabs[0].nodes.push({
      name: 'Base_Missing',
      path: 'UnitRoot/Base_Missing',
      spriteRenderer: {
        sprite: {
          guid: 'missing-base-guid',
          fileID: 'base-missing-file-id',
        },
      },
    });

    const plan = buildSpumRuntimeAssetPlan({ manifest, unityRoot });

    expect(plan.ok).toBe(false);
    expect(plan.missingImages).toEqual(['Assets/05.Resource/Hair/Missing_Hair.png']);
    expect(plan.unmappedSpriteRefs).toEqual([
      {
        prefab: 'Assets/SPUM/Resources/Units/SPUM_Test.prefab',
        nodePath: 'UnitRoot/Base_Missing',
        guid: 'missing-base-guid',
        fileID: 'base-missing-file-id',
      },
    ]);
  });

  it('builds a deterministic JS runtime manifest from Unity source assets', () => {
    const unityRoot = createManifestUnityFixture();

    const manifest = buildSpumRuntimeManifest({ unityRoot });

    expect(manifest.generatedAt).toBeUndefined();
    expect(manifest).toMatchObject({
      schemaVersion: 1,
      source: {
        unityProject: 'RunTaehoUnity',
      },
      requiredMotions: REQUIRED_MOTIONS,
      animations: {
        IDLE: {
          source: 'Assets/SPUM/Basic_Resources/Animator/Unit/IDLE.anim',
          name: 'IDLE',
          sampleRate: 60,
          durationSeconds: 0.5,
          curveCounts: {
            euler: 1,
          },
        },
      },
      prefabs: [
        {
          source: 'Assets/SPUM/Resources/Units/SPUM_Test.prefab',
          nodeCount: 1,
          spriteRendererCount: 1,
          nodes: [
            {
              name: 'UnitRoot',
              path: 'UnitRoot',
              spriteRenderer: {
                sortingOrder: 7,
                sprite: {
                  guid: 'abcdef0123456789',
                },
              },
            },
          ],
        },
      ],
      spriteAssets: [
        {
          source: 'Assets/05.Resource/Hair/New_Hair_01.png.meta',
          image: 'Assets/05.Resource/Hair/New_Hair_01.png',
          name: 'New_Hair_01',
          guid: 'hairguid',
          imageSize: { width: 6, height: 7 },
        },
        {
          source: 'Assets/05.Resource/Pant/New_Pant_01.png.meta',
          image: 'Assets/05.Resource/Pant/New_Pant_01.png',
          name: 'New_Pant_01',
          guid: 'pantguid',
          imageSize: { width: 8, height: 9 },
        },
        {
          source: 'Assets/SPUM/Basic_Resources/Base/UnitBase.png.meta',
          image: 'Assets/SPUM/Basic_Resources/Base/UnitBase.png',
          name: 'UnitBase',
          guid: 'abcdef0123456789',
          imageSize: { width: 4, height: 5 },
        },
      ],
      itemSprites: [
        {
          source: 'Assets/05.Resource/Hair/New_Hair_01.png.meta',
          image: 'Assets/05.Resource/Hair/New_Hair_01.png',
          category: 'Hair',
          name: 'New_Hair_01',
          guid: 'hairguid',
          pivot: {
            x: 0.515625,
            y: 0.53125,
          },
          pixelsToUnits: 32,
          imageSize: { width: 6, height: 7 },
        },
        {
          source: 'Assets/05.Resource/Pant/New_Pant_01.png.meta',
          image: 'Assets/05.Resource/Pant/New_Pant_01.png',
          category: 'Pant',
          name: 'New_Pant_01',
          guid: 'pantguid',
          imageSize: { width: 8, height: 9 },
        },
      ],
    });
  });

  it('writes the generated JS runtime manifest only to an explicit output directory', () => {
    const unityRoot = createManifestUnityFixture();
    const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spum-manifest-output-'));

    const outputPath = writeSpumRuntimeManifest({ unityRoot, outDir });

    expect(path.basename(outputPath)).toBe('spum-runtime-manifest.generated.json');
    expect(path.dirname(outputPath)).toBe(outDir);
    expect(JSON.parse(fs.readFileSync(outputPath, 'utf8'))).toMatchObject({
      schemaVersion: 1,
      requiredMotions: REQUIRED_MOTIONS,
    });
    expect(fs.readFileSync(outputPath, 'utf8').endsWith('\n')).toBe(true);
  });

  it('writes JS runtime image assets only to an explicit output directory', () => {
    const unityRoot = createManifestUnityFixture();
    const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spum-assets-output-'));

    expect(() => writeSpumRuntimeAssets({ unityRoot })).toThrow(
      'writeSpumRuntimeAssets requires an explicit outDir'
    );

    const result = writeSpumRuntimeAssets({ unityRoot, outDir });

    expect(path.basename(result.manifestPath)).toBe('spum-runtime-assets.generated.json');
    expect(path.dirname(result.manifestPath)).toBe(outDir);
    expect(result.metrics).toMatchObject({
      copiedImageCount: 3,
      skippedImageCount: 0,
    });
    expect(result.assets.map((asset: { image: string }) => asset.image)).toEqual([
      'Assets/05.Resource/Hair/New_Hair_01.png',
      'Assets/05.Resource/Pant/New_Pant_01.png',
      'Assets/SPUM/Basic_Resources/Base/UnitBase.png',
    ]);
    expect(result.assets[0]).toMatchObject({
      image: 'Assets/05.Resource/Hair/New_Hair_01.png',
      category: 'Hair',
      bundledPath: 'assets/05-resource/hair/new-hair-01.png',
    });
    expect(result.categories).toEqual([
      {
        category: 'Base',
        imageCount: 1,
        images: ['Assets/SPUM/Basic_Resources/Base/UnitBase.png'],
      },
      {
        category: 'Hair',
        imageCount: 1,
        images: ['Assets/05.Resource/Hair/New_Hair_01.png'],
      },
      {
        category: 'Pant',
        imageCount: 1,
        images: ['Assets/05.Resource/Pant/New_Pant_01.png'],
      },
    ]);
    expect(readPngFixtureFile(path.join(outDir, result.assets[0].bundledPath))).toMatchObject({
      width: 6,
      height: 7,
    });
    expect(readPngFixtureFile(path.join(outDir, result.assets[2].bundledPath))).toMatchObject({
      width: 4,
      height: 5,
    });
    expect(JSON.parse(fs.readFileSync(result.manifestPath, 'utf8'))).toMatchObject({
      schemaVersion: 1,
      categories: [
        {
          category: 'Base',
          imageCount: 1,
        },
        {
          category: 'Hair',
          imageCount: 1,
        },
        {
          category: 'Pant',
          imageCount: 1,
        },
      ],
      assets: expect.arrayContaining([
        expect.objectContaining({
          image: 'Assets/05.Resource/Hair/New_Hair_01.png',
          category: 'Hair',
          bundledPath: 'assets/05-resource/hair/new-hair-01.png',
        }),
      ]),
      metrics: {
        copiedImageCount: 3,
        skippedImageCount: 0,
      },
    });
  });

  it('writes category atlases and atlas metadata only to an explicit output directory', () => {
    const unityRoot = createAtlasUnityFixture();
    const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spum-atlas-output-'));

    expect(() => writeSpumRuntimeAtlases({ unityRoot })).toThrow(
      'writeSpumRuntimeAtlases requires an explicit outDir'
    );

    const result = writeSpumRuntimeAtlases({ unityRoot, outDir });

    expect(path.basename(result.manifestPath)).toBe('spum-runtime-atlases.generated.json');
    expect(path.dirname(result.manifestPath)).toBe(outDir);
    expect(result.metrics).toMatchObject({
      atlasCount: 3,
      packedImageCount: 4,
    });
    expect(result.atlases.map((atlas: { category: string }) => atlas.category)).toEqual([
      'Base',
      'Hair',
      'Pant',
    ]);
    expect(result.atlases).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          category: 'Hair',
          imageCount: 2,
          bundledPath: 'atlases/hair.png',
          size: { width: 6, height: 2 },
          sprites: [
            expect.objectContaining({
              image: 'Assets/05.Resource/Hair/New_Hair_01.png',
              rect: { x: 0, y: 0, width: 2, height: 2 },
              sourceSize: { width: 2, height: 2 },
            }),
            expect.objectContaining({
              image: 'Assets/05.Resource/Hair/New_Hair_02.png',
              rect: { x: 3, y: 0, width: 3, height: 1 },
              sourceSize: { width: 3, height: 1 },
            }),
          ],
        }),
      ])
    );

    const hairAtlas = result.atlases.find(
      (atlas: { category: string }) => atlas.category === 'Hair'
    );
    const hairAtlasImage = readPngFixtureFile(path.join(outDir, hairAtlas.bundledPath));
    expect(hairAtlasImage.width).toBe(6);
    expect(hairAtlasImage.height).toBe(2);
    expect(JSON.parse(fs.readFileSync(result.manifestPath, 'utf8'))).toMatchObject({
      schemaVersion: 1,
      atlasPolicy: {
        type: 'category-horizontal-shelf',
        paddingPixels: 1,
      },
      atlases: expect.arrayContaining([
        expect.objectContaining({
          category: 'Hair',
          bundledPath: 'atlases/hair.png',
          imageCount: 2,
        }),
      ]),
    });
  });

  it('retires app-bundle generation from the Unity source project', () => {
    expect(() => generateSpumRuntimeBundle()).toThrow(RETIRED_SPUM_GENERATION_MESSAGE);
  });

  it('verifies the generated app-bundle layout without requiring the source project', () => {
    const outputRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'spum-app-bundle-self-verify-'));
    const metadataDir = path.join(outputRoot, 'src/features/character/generated');
    const assetDir = path.join(outputRoot, 'assets/character/generated/spum');

    writeFixtureFile(
      metadataDir,
      'spum-runtime-manifest.generated.json',
      `${JSON.stringify(
        {
          schemaVersion: 1,
          requiredMotions: ['IDLE'],
          animations: {
            IDLE: {
              name: 'IDLE',
            },
          },
          prefabs: [{ source: 'fixture-prefab' }],
          spriteAssets: [{ source: 'fixture-sprite-asset' }],
          itemSprites: [{ source: 'fixture-item-sprite' }],
        },
        null,
        2
      )}\n`
    );
    writeFixtureFile(
      metadataDir,
      'spum-runtime-atlases.generated.json',
      `${JSON.stringify(
        {
          schemaVersion: 1,
          atlases: [
            {
              category: 'Hair',
              bundledPath: 'atlases/hair.png',
              imageCount: 1,
              size: {
                width: 1,
                height: 1,
              },
              sprites: [
                {
                  image: 'Assets/05.Resource/Hair/New_Hair_01.png',
                },
              ],
            },
          ],
          metrics: {
            atlasCount: 1,
            packedImageCount: 1,
          },
        },
        null,
        2
      )}\n`
    );
    writeFixtureFile(
      metadataDir,
      'spum-runtime-atlas-assets.generated.ts',
      [
        'export const SPUM_RUNTIME_ATLAS_ASSETS = {',
        "  'atlases/hair.png': require('#/assets/character/generated/spum/atlases/hair.png'),",
        '} as const;',
        '',
      ].join('\n')
    );
    writePngFixtureFile(assetDir, 'atlases/hair.png', 1, 1, [255, 0, 0, 255]);

    expect(
      verifySpumRuntimeBundle({
        metadataDir,
        assetDir,
      })
    ).toMatchObject({
      ok: true,
      missing: [],
      mismatched: [],
    });
  });

  it('serializes non-finite animation slopes without losing stepped tangent data', () => {
    const unityRoot = createManifestUnityFixture();
    const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spum-manifest-output-'));
    writeFixtureFile(
      unityRoot,
      'Assets/SPUM/Basic_Resources/Animator/Unit/IDLE.anim',
      `%YAML 1.1
AnimationClip:
  m_Name: IDLE
  m_EulerCurves: []
  m_PositionCurves: []
  m_ScaleCurves: []
  m_FloatCurves:
  - serializedVersion: 2
    curve:
      serializedVersion: 2
      m_Curve:
      - serializedVersion: 3
        time: 0
        value: 0
        inSlope: Infinity
        outSlope: Infinity
        tangentMode: 103
        weightedMode: 0
      - serializedVersion: 3
        time: 0.5
        value: 1
        inSlope: Infinity
        outSlope: Infinity
        tangentMode: 103
        weightedMode: 0
      m_PreInfinity: 2
      m_PostInfinity: 2
    attribute: m_IsActive
    path: Root/Eye
  m_PPtrCurves: []
  m_SampleRate: 60
  m_AnimationClipSettings:
    m_StopTime: 0.5
`
    );

    const outputPath = writeSpumRuntimeManifest({ unityRoot, outDir });
    const serializedManifest = fs.readFileSync(outputPath, 'utf8');

    expect(serializedManifest).toContain('"outSlope": "Infinity"');
    expect(JSON.parse(serializedManifest).animations.IDLE.curves.float[0].keyframes[0]).toMatchObject({
      outSlope: 'Infinity',
      tangentMode: 103,
    });
  });

  it('parses CLI manifest write options with explicit output directory', () => {
    expect(
      parseArgs([
        'node',
        'extract-spum-metadata.cjs',
        '--unity-root',
        '../unity/RunTaehoUnity',
        '--write-manifest',
        '--write-assets',
        '--write-atlases',
        '--out-dir',
        '../generated/spum',
        '--asset-plan',
      ])
    ).toMatchObject({
      unityRoot: path.resolve('../unity/RunTaehoUnity'),
      writeManifest: true,
      writeAssets: true,
      writeAtlases: true,
      outDir: path.resolve('../generated/spum'),
      assetPlan: true,
    });
  });

  it('does not default CLI extraction to the repository Unity source project', () => {
    expect(parseArgs(['node', 'extract-spum-metadata.cjs'])).toMatchObject({
      unityRoot: null,
    });
  });
});
