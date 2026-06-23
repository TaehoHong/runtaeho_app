import {
  buildSpumCharacterFrame,
  type SpumCharacterFrame,
  type SpumCharacterFrameManifest,
} from './spumCharacterFrame';
import {
  bindSpumFrameDrawCommandAtlases,
  bindSpumFrameDrawCommandAssets,
  buildSpumFrameDrawCommands,
  buildSpumFrameRenderLayers,
  type SpumFrameSpriteAsset,
} from './spumFrameDrawCommands';

const {
  buildSpumRuntimeManifest,
  writeSpumRuntimeAtlases,
  writeSpumRuntimeAssets,
} = require('../../../../tools/extract-spum-metadata.cjs');
const fs = require('fs');
const os = require('os');
const path = require('path');

const createFrame = (): SpumCharacterFrame => ({
  motion: 'IDLE',
  prefabSource: 'Assets/SPUM/Resources/Units/SPUM_Test.prefab',
  sampleTimeSeconds: 0.25,
  avatarSprites: [],
  unresolvedAvatarSprites: [],
  unresolvedSlots: [],
  renderList: [
    {
      path: 'UnitRoot/Body/ClothBody',
      name: 'ClothBody',
      sortingOrder: 2,
      sprite: {
        guid: 'cloth-guid',
        fileID: 'body-file-id',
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
      avatarSprite: {
        itemId: 10,
        part: 'Cloth',
        category: 'Cloth',
        itemName: 'New_Cloth_10',
        image: 'Assets/05.Resource/Cloth/New_Cloth_10.png',
        guid: 'cloth-guid',
        pixelsToUnits: 32,
        structure: 'Body',
        subSprite: {
          name: 'Body',
          fileID: 'body-file-id',
          rect: { x: 10, y: 12, width: 18, height: 20 },
          pivot: { x: 0.5, y: 0.6 },
        },
      },
      visible: true,
      inheritedVisible: true,
      worldTransform: {
        position: { x: 1, y: 2, z: 0 },
        scale: { x: 1.5, y: 1.5, z: 1 },
        rotationDegrees: 15,
      },
    },
    {
      path: 'UnitRoot/Hidden',
      name: 'Hidden',
      sortingOrder: 1,
      sprite: {
        guid: 'hidden-guid',
        fileID: 'hidden-file-id',
      },
      visible: false,
      inheritedVisible: true,
      worldTransform: {
        position: { x: 0, y: 0, z: 0 },
        scale: { x: 1, y: 1, z: 1 },
        rotationDegrees: 0,
      },
    },
    {
      path: 'UnitRoot/Cleared',
      name: 'Cleared',
      sortingOrder: 3,
      sprite: null,
      visible: true,
      inheritedVisible: true,
      worldTransform: {
        position: { x: 0, y: 0, z: 0 },
        scale: { x: 1, y: 1, z: 1 },
        rotationDegrees: 0,
      },
    },
    {
      path: 'UnitRoot/Placeholder',
      name: 'Placeholder',
      sortingOrder: 4,
      sprite: {
        fileID: '0',
      },
      visible: true,
      inheritedVisible: true,
      worldTransform: {
        position: { x: 0, y: 0, z: 0 },
        scale: { x: 1, y: 1, z: 1 },
        rotationDegrees: 0,
      },
    },
    {
      path: 'UnitRoot/Base/Eye',
      name: 'Eye',
      sortingOrder: 5,
      sprite: {
        guid: 'base-eye-guid',
        fileID: 'base-eye-file-id',
      },
      visible: true,
      inheritedVisible: true,
      worldTransform: {
        position: { x: 3, y: 4, z: 0 },
        scale: { x: 1, y: 1, z: 1 },
        rotationDegrees: 0,
      },
    },
  ],
});

const spriteAssets: SpumFrameSpriteAsset[] = [
  {
    source: 'Assets/SPUM/Basic_Resources/Base/Eye.png.meta',
    image: 'Assets/SPUM/Basic_Resources/Base/Eye.png',
    name: 'Eye',
    guid: 'base-eye-guid',
    pivot: { x: 0.5, y: 0.5 },
    pixelsToUnits: 32,
  },
];

describe('spumFrameDrawCommands', () => {
  it('turns drawable frame parts into renderer-independent draw commands', () => {
    const result = buildSpumFrameDrawCommands(createFrame());

    expect(result.commands).toEqual([
      {
        key: 'UnitRoot/Body/ClothBody#body-file-id',
        path: 'UnitRoot/Body/ClothBody',
        name: 'ClothBody',
        sortingOrder: 2,
        image: 'Assets/05.Resource/Cloth/New_Cloth_10.png',
        sprite: {
          guid: 'cloth-guid',
          fileID: 'body-file-id',
          type: 3,
        },
        sourceRect: { x: 10, y: 12, width: 18, height: 20 },
        sourceSize: { width: 18, height: 20 },
        pivot: { x: 0.5, y: 0.6 },
        pixelsToUnits: 32,
        worldTransform: {
          position: { x: 1, y: 2, z: 0 },
          scale: { x: 1.5, y: 1.5, z: 1 },
          rotationDegrees: 15,
        },
        avatarSprite: {
          itemId: 10,
          itemName: 'New_Cloth_10',
          part: 'Cloth',
          structure: 'Body',
        },
      },
    ]);
    expect(result.skipped).toEqual([
      {
        path: 'UnitRoot/Hidden',
        name: 'Hidden',
        sortingOrder: 1,
        reason: 'not-visible',
      },
      {
        path: 'UnitRoot/Cleared',
        name: 'Cleared',
        sortingOrder: 3,
        reason: 'missing-sprite',
      },
      {
        path: 'UnitRoot/Placeholder',
        name: 'Placeholder',
        sortingOrder: 4,
        reason: 'missing-sprite-asset',
      },
      {
        path: 'UnitRoot/Base/Eye',
        name: 'Eye',
        sortingOrder: 5,
        reason: 'missing-image',
      },
    ]);
  });

  it('uses sprite asset catalog metadata for non-avatar prefab sprites', () => {
    const result = buildSpumFrameDrawCommands(createFrame(), { spriteAssets });

    expect(result.commands).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          key: 'UnitRoot/Base/Eye#base-eye-file-id',
          path: 'UnitRoot/Base/Eye',
          image: 'Assets/SPUM/Basic_Resources/Base/Eye.png',
          sprite: {
            guid: 'base-eye-guid',
            fileID: 'base-eye-file-id',
          },
          pivot: { x: 0.5, y: 0.5 },
          pixelsToUnits: 32,
          worldTransform: {
            position: { x: 3, y: 4, z: 0 },
            scale: { x: 1, y: 1, z: 1 },
            rotationDegrees: 0,
          },
        }),
      ])
    );
    expect(
      result.skipped.find((skip) => skip.path === 'UnitRoot/Base/Eye')
    ).toBeUndefined();
  });

  it('builds drawable avatar commands from the real Unity-derived SPUM manifest', () => {
    const runtimeManifest = buildSpumRuntimeManifest({
      unityRoot: '../unity/RunTaehoUnity',
    }) as SpumCharacterFrameManifest & { spriteAssets: SpumFrameSpriteAsset[] };
    const frame = buildSpumCharacterFrame({
      manifest: runtimeManifest,
      motion: 'MOVE',
      normalizedTime: 0.5,
      hairColor: '#000000',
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
    });

    const result = buildSpumFrameDrawCommands(frame, {
      spriteAssets: runtimeManifest.spriteAssets,
    });

    expect(
      result.commands.filter((command) =>
        ['New_Hair_01', 'New_Cloth_10', 'New_Pant_10'].includes(
          command.avatarSprite?.itemName ?? ''
        )
      ).length
    ).toBeGreaterThanOrEqual(6);
    expect(
      result.commands
        .filter((command) => command.avatarSprite)
        .every((command) => command.image.startsWith('Assets/05.Resource/'))
    ).toBe(true);
    expect(
      result.commands.some((command) => command.image.startsWith('Assets/SPUM/'))
    ).toBe(true);
    expect(
      result.skipped.some((skip) => skip.reason === 'missing-image')
    ).toBe(false);
  });

  it('binds draw command images to generated runtime asset manifest paths', () => {
    const commands = buildSpumFrameDrawCommands(createFrame(), { spriteAssets });

    const result = bindSpumFrameDrawCommandAssets(commands, {
      assets: [
        {
          image: 'Assets/05.Resource/Cloth/New_Cloth_10.png',
          bundledPath: 'assets/05-resource/cloth/new-cloth-10.png',
        },
        {
          image: 'Assets/SPUM/Basic_Resources/Base/Eye.png',
          bundledPath: 'assets/spum/basic-resources/base/eye.png',
        },
      ],
    });

    expect(result.commands).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          image: 'Assets/05.Resource/Cloth/New_Cloth_10.png',
          bundledPath: 'assets/05-resource/cloth/new-cloth-10.png',
        }),
        expect.objectContaining({
          image: 'Assets/SPUM/Basic_Resources/Base/Eye.png',
          bundledPath: 'assets/spum/basic-resources/base/eye.png',
        }),
      ])
    );
    expect(result.missingAssets).toEqual([]);
  });

  it('reports draw commands whose images are absent from the generated runtime asset manifest', () => {
    const commands = buildSpumFrameDrawCommands(createFrame(), { spriteAssets });

    const result = bindSpumFrameDrawCommandAssets(commands, {
      assets: [
        {
          image: 'Assets/05.Resource/Cloth/New_Cloth_10.png',
          bundledPath: 'assets/05-resource/cloth/new-cloth-10.png',
        },
      ],
    });

    expect(result.commands).toEqual([
      expect.objectContaining({
        image: 'Assets/05.Resource/Cloth/New_Cloth_10.png',
        bundledPath: 'assets/05-resource/cloth/new-cloth-10.png',
      }),
    ]);
    expect(result.missingAssets).toEqual([
      {
        image: 'Assets/SPUM/Basic_Resources/Base/Eye.png',
        commandKey: 'UnitRoot/Base/Eye#base-eye-file-id',
        path: 'UnitRoot/Base/Eye',
      },
    ]);
  });

  it('binds draw command images to generated category atlas paths and source rects', () => {
    const commands = buildSpumFrameDrawCommands(createFrame(), { spriteAssets });

    const result = bindSpumFrameDrawCommandAtlases(commands, {
      atlases: [
        {
          category: 'Cloth',
          bundledPath: 'atlases/cloth.png',
          imageCount: 1,
          size: { width: 128, height: 64 },
          sprites: [
            {
              image: 'Assets/05.Resource/Cloth/New_Cloth_10.png',
              rect: { x: 100, y: 20, width: 24, height: 24 },
              sourceSize: { width: 24, height: 24 },
            },
          ],
        },
      ],
    });

    expect(result.commands).toEqual([
      expect.objectContaining({
        image: 'Assets/05.Resource/Cloth/New_Cloth_10.png',
        bundledPath: 'atlases/cloth.png',
        sourceRect: { x: 110, y: 32, width: 18, height: 20 },
        sourceSize: { width: 18, height: 20 },
      }),
    ]);
    expect(result.missingAssets).toEqual([
      {
        image: 'Assets/SPUM/Basic_Resources/Base/Eye.png',
        commandKey: 'UnitRoot/Base/Eye#base-eye-file-id',
        path: 'UnitRoot/Base/Eye',
      },
    ]);
  });

  it('binds real Unity-derived draw commands against the generated asset manifest', () => {
    const unityRoot = '../unity/RunTaehoUnity';
    const runtimeManifest = buildSpumRuntimeManifest({
      unityRoot,
    }) as SpumCharacterFrameManifest & { spriteAssets: SpumFrameSpriteAsset[] };
    const assetOutDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spum-frame-assets-'));
    const assetWriteResult = writeSpumRuntimeAssets({
      unityRoot,
      outDir: assetOutDir,
    });
    const assetManifest = JSON.parse(fs.readFileSync(assetWriteResult.manifestPath, 'utf8'));
    const atlasOutDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spum-frame-atlases-'));
    const atlasWriteResult = writeSpumRuntimeAtlases({
      unityRoot,
      outDir: atlasOutDir,
    });
    const atlasManifest = JSON.parse(fs.readFileSync(atlasWriteResult.manifestPath, 'utf8'));
    const frame = buildSpumCharacterFrame({
      manifest: runtimeManifest,
      motion: 'MOVE',
      normalizedTime: 0.5,
      hairColor: '#000000',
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
    });

    const drawCommands = buildSpumFrameDrawCommands(frame, {
      spriteAssets: runtimeManifest.spriteAssets,
    });
    const boundCommands = bindSpumFrameDrawCommandAssets(drawCommands, assetManifest);
    const atlasBoundCommands = bindSpumFrameDrawCommandAtlases(drawCommands, atlasManifest);
    const renderLayers = buildSpumFrameRenderLayers(boundCommands);
    const atlasRenderLayers = buildSpumFrameRenderLayers(atlasBoundCommands);

    expect(boundCommands.missingAssets).toEqual([]);
    expect(atlasBoundCommands.missingAssets).toEqual([]);
    expect(boundCommands.commands.length).toBe(drawCommands.commands.length);
    expect(atlasBoundCommands.commands.length).toBe(drawCommands.commands.length);
    expect(boundCommands.commands.every((command) => command.bundledPath.endsWith('.png'))).toBe(true);
    expect(
      atlasBoundCommands.commands.every((command) => command.bundledPath.startsWith('atlases/'))
    ).toBe(true);
    expect(renderLayers.layers.length).toBeGreaterThan(0);
    expect(atlasRenderLayers.layers.length).toBeGreaterThan(0);
    expect(
      renderLayers.layers.some((layer) => layer.avatarSprite?.itemName === 'New_Cloth_10')
    ).toBe(true);
    expect(
      atlasRenderLayers.layers.some((layer) => layer.avatarSprite?.itemName === 'New_Cloth_10')
    ).toBe(true);
  });

  it('turns bound draw commands into renderer layer geometry using sprite pixels-per-unit', () => {
    const drawCommands = buildSpumFrameDrawCommands(createFrame(), { spriteAssets });
    const boundCommands = bindSpumFrameDrawCommandAssets(drawCommands, {
      assets: [
        {
          image: 'Assets/05.Resource/Cloth/New_Cloth_10.png',
          bundledPath: 'assets/05-resource/cloth/new-cloth-10.png',
        },
        {
          image: 'Assets/SPUM/Basic_Resources/Base/Eye.png',
          bundledPath: 'assets/spum/basic-resources/base/eye.png',
        },
      ],
    });

    const layers = buildSpumFrameRenderLayers(boundCommands);

    expect(layers.layers).toEqual([
      expect.objectContaining({
        key: 'UnitRoot/Body/ClothBody#body-file-id',
        bundledPath: 'assets/05-resource/cloth/new-cloth-10.png',
        sourceSize: { width: 18, height: 20 },
        pixelsToUnits: 32,
        sizeUnits: {
          width: 0.84375,
          height: 0.9375,
        },
        pivot: { x: 0.5, y: 0.6 },
        worldTransform: {
          position: { x: 1, y: 2, z: 0 },
          scale: { x: 1.5, y: 1.5, z: 1 },
          rotationDegrees: 15,
        },
      }),
    ]);
    expect(layers.missingGeometry).toEqual([
      {
        commandKey: 'UnitRoot/Base/Eye#base-eye-file-id',
        path: 'UnitRoot/Base/Eye',
        reason: 'missing-source-size',
      },
    ]);
  });
});
