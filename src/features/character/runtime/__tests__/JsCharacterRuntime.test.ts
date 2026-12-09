import { SPUM_RUNTIME_MANIFEST } from '../../generated';
import type { Item } from '~/features/avatar';
import type {
  SpumCharacterFrameManifest,
  SpumFrameAtlasManifest,
  SpumFrameAssetManifest,
  SpumFrameSpriteAsset,
} from '../../rendering';
import { JsCharacterRuntime } from '../JsCharacterRuntime';

const createItem = (id: number): Item => ({
  id,
  itemType: {
    id: 2,
    name: 'Cloth',
  },
  name: `New_Cloth_${String(id).padStart(2, '0')}`,
  unityFilePath: 'Assets/05.Resource/Cloth/',
  filePath: `assets/items/Cloth/New_Cloth_${String(id).padStart(2, '0')}.png`,
  point: 0,
  createdAt: '2026-06-23T00:00:00.000Z',
  isOwned: true,
});

const spumManifest: SpumCharacterFrameManifest = {
  animations: {
    IDLE: {
      name: 'IDLE',
      durationSeconds: 1,
      curves: {
        euler: [],
        position: [],
        scale: [],
        float: [],
        objectReference: [],
      },
    },
    MOVE: {
      name: 'MOVE',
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
    ATTACK: {
      name: 'ATTACK',
      durationSeconds: 3,
      curves: {
        euler: [],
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
      source: 'Assets/05.Resource/Cloth/New_Cloth_01.png.meta',
      image: 'Assets/05.Resource/Cloth/New_Cloth_01.png',
      category: 'Cloth',
      name: 'New_Cloth_01',
      guid: 'cloth-guid',
      sprites: [
        {
          name: 'Body',
          fileID: 'body-file-id',
        },
      ],
    },
  ],
};

const createPartialClothManifest = (): SpumCharacterFrameManifest => {
  const prefab = spumManifest.prefabs[0];
  if (!prefab) {
    throw new Error('Expected runtime fixture to include a prefab');
  }

  return {
    ...spumManifest,
    prefabs: [
      {
        ...prefab,
        nodes: [
          ...prefab.nodes,
          {
            fileID: 'right-go',
            transformFileID: 'right-transform',
            name: 'RightArm',
            path: 'UnitRoot/RightArm',
            parentTransformFileID: 'root-transform',
            childrenTransformFileIDs: [],
            localPosition: { x: 2, y: 0, z: 0 },
            localScale: { x: 1, y: 1, z: 1 },
            spriteRenderer: {
              fileID: 'right-renderer',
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

const createLayerReadyManifest = (): SpumCharacterFrameManifest => ({
  ...spumManifest,
  itemSprites: [
    {
      source: 'Assets/05.Resource/Cloth/New_Cloth_01.png.meta',
      image: 'Assets/05.Resource/Cloth/New_Cloth_01.png',
      category: 'Cloth',
      name: 'New_Cloth_01',
      guid: 'cloth-guid',
      pixelsToUnits: 32,
      sprites: [
        {
          name: 'Body',
          fileID: 'body-file-id',
          rect: { x: 2, y: 4, width: 16, height: 20 },
          pivot: { x: 0.5, y: 0.75 },
        },
      ],
    },
  ],
});

const createLayerReadyManifestWithBaseSprite = (): SpumCharacterFrameManifest & {
  spriteAssets: readonly SpumFrameSpriteAsset[];
} => {
  const manifest = createLayerReadyManifest();
  const prefab = manifest.prefabs[0];
  if (!prefab) {
    throw new Error('Expected layer fixture to include a prefab');
  }

  return {
    ...manifest,
    prefabs: [
      {
        ...prefab,
        nodes: [
          ...prefab.nodes,
          {
            fileID: 'eye-go',
            transformFileID: 'eye-transform',
            name: 'Eye',
            path: 'UnitRoot/Eye',
            parentTransformFileID: 'root-transform',
            childrenTransformFileIDs: [],
            localPosition: { x: 0, y: 1, z: 0 },
            localScale: { x: 1, y: 1, z: 1 },
            spriteRenderer: {
              fileID: 'eye-renderer',
              sortingOrder: 0,
              sprite: {
                guid: 'base-eye-guid',
                fileID: 'base-eye-file-id',
              },
            },
          },
        ],
      },
    ],
    spriteAssets: [
      {
        source: 'Assets/SPUM/Basic_Resources/Base/Eye.png.meta',
        image: 'Assets/SPUM/Basic_Resources/Base/Eye.png',
        name: 'Eye',
        guid: 'base-eye-guid',
        pixelsToUnits: 16,
        imageSize: { width: 8, height: 8 },
        pivot: { x: 0.5, y: 0.5 },
      },
    ],
  };
};

const assetManifest: SpumFrameAssetManifest = {
  assets: [
    {
      image: 'Assets/05.Resource/Cloth/New_Cloth_01.png',
      bundledPath: 'assets/05-resource/cloth/new-cloth-01.png',
    },
  ],
};

const assetManifestWithBaseSprite: SpumFrameAssetManifest = {
  assets: [
    ...assetManifest.assets,
    {
      image: 'Assets/SPUM/Basic_Resources/Base/Eye.png',
      bundledPath: 'assets/spum/basic-resources/base/eye.png',
    },
  ],
};

const atlasManifest: SpumFrameAtlasManifest = {
  atlases: [
    {
      category: 'Cloth',
      bundledPath: 'atlases/cloth.png',
      imageCount: 1,
      size: { width: 128, height: 64 },
      sprites: [
        {
          image: 'Assets/05.Resource/Cloth/New_Cloth_01.png',
          rect: { x: 100, y: 20, width: 24, height: 24 },
          sourceSize: { width: 24, height: 24 },
        },
      ],
    },
  ],
};

describe('JsCharacterRuntime', () => {
  it('starts ready and runs ready callbacks immediately', async () => {
    const runtime = new JsCharacterRuntime();
    const onReady = jest.fn();
    const onAvatarReady = jest.fn();

    const unsubscribeReady = runtime.onReady(onReady);
    const unsubscribeAvatarReady = runtime.onAvatarReady(onAvatarReady);

    expect(runtime.isReady()).toBe(true);
    await expect(runtime.syncReady()).resolves.toBe(true);
    await expect(runtime.waitForReady()).resolves.toEqual({
      ready: true,
      timedOut: false,
    });
    expect(onReady).toHaveBeenCalledTimes(1);
    expect(onAvatarReady).toHaveBeenCalledTimes(1);

    unsubscribeReady();
    unsubscribeAvatarReady();
  });

  it('stores avatar payloads and reports empty payloads', async () => {
    const runtime = new JsCharacterRuntime();
    const items = [createItem(1)];

    await expect(runtime.syncAvatar(items, '#112233')).resolves.toBe('applied');
    expect(runtime.getState().avatar).toEqual({
      items,
      hairColor: '#112233',
    });

    await expect(runtime.syncAvatar([])).resolves.toBe('empty');
    expect(runtime.getState().avatar).toEqual({
      items: [],
      hairColor: undefined,
    });
  });

  it('tracks animation commands with Character-compatible clamping', async () => {
    const runtime = new JsCharacterRuntime();

    await runtime.setCharacterSpeed(99);
    await runtime.setCharacterMotion('MOVE');
    await runtime.setPoseForSlider('ATTACK');
    await runtime.setAnimationNormalizedTime(2);

    expect(runtime.getState().speed).toBe(7);
    expect(runtime.getState().motion).toBe('MOVE');
    expect(runtime.getState().pose).toBe('ATTACK');
    expect(runtime.getState().normalizedTime).toBe(1);

    await runtime.stopCharacter();
    expect(runtime.getState().speed).toBe(0);
  });

  it('notifies state listeners after runtime state changes', async () => {
    const runtime = new JsCharacterRuntime();
    const listener = jest.fn();

    const unsubscribe = runtime.onStateChange(listener);

    await runtime.setAnimationNormalizedTime(0.5);
    await runtime.setCharacterPosition(0.25, 0.75);

    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    await runtime.setCharacterScale(1.5);

    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('keeps runtime commands working when a state listener fails', async () => {
    const runtime = new JsCharacterRuntime();
    const failingListener = jest.fn(() => {
      throw new Error('listener failed');
    });
    const nextListener = jest.fn();
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);

    try {
      runtime.onStateChange(failingListener);
      runtime.onStateChange(nextListener);

      await expect(runtime.setAnimationNormalizedTime(0.5)).resolves.toBeUndefined();

      expect(runtime.getState().normalizedTime).toBe(0.5);
      expect(failingListener).toHaveBeenCalledTimes(1);
      expect(nextListener).toHaveBeenCalledTimes(1);
      expect(warnSpy).toHaveBeenCalledWith(
        '[JsCharacterRuntime] State change listener failed:',
        expect.any(Error)
      );
    } finally {
      warnSpy.mockRestore();
    }
  });

  it('advances normalized animation time while the JS runtime is moving', async () => {
    const runtime = new JsCharacterRuntime({ spumManifest });

    await runtime.setCharacterMotion('MOVE');
    await runtime.setCharacterSpeed(3);

    runtime.advanceAnimationTime(0.5);

    expect(runtime.getState().normalizedTime).toBeCloseTo(0.075);
    expect(runtime.getCurrentFrame()).toMatchObject({
      motion: 'MOVE',
      sampleTimeSeconds: 0.15,
    });

    await runtime.stopCharacter();
    runtime.advanceAnimationTime(0.5);

    expect(runtime.getState().normalizedTime).toBeCloseTo(0.5);
  });

  it('plays the league action while stopped and keeps a share slider pose frozen', async () => {
    const runtime = new JsCharacterRuntime({ spumManifest: SPUM_RUNTIME_MANIFEST });
    await runtime.setCharacterMotion('ATTACK');
    runtime.advanceAnimationTime(0.1);
    expect(runtime.getState().normalizedTime).toBeCloseTo(0.2);
    runtime.advanceAnimationTime(0.5);
    expect(runtime.getState().motion).toBe('IDLE');
    await runtime.setPoseForSlider('ATTACK');
    await runtime.setAnimationNormalizedTime(0.6);
    runtime.advanceAnimationTime(0.5);
    expect(runtime.getState().normalizedTime).toBe(0.6);
    runtime.resetSession();
    expect(runtime.getState().normalizedTime).toBe(0);
    expect(runtime.getState().motion).toBe('IDLE');
  });

  it('matches Character speed-driven MOVE bool behavior for RunningView control', async () => {
    const runtime = new JsCharacterRuntime({ spumManifest });

    await runtime.setCharacterSpeed(5.2);

    expect(runtime.getState()).toMatchObject({
      motion: 'MOVE',
      speed: 5.2,
    });
    expect(runtime.getCurrentFrame()).toMatchObject({
      motion: 'MOVE',
    });

    await runtime.stopCharacter();

    expect(runtime.getState()).toMatchObject({
      motion: 'IDLE',
      speed: 0,
    });
    expect(runtime.getCurrentFrame()).toMatchObject({
      motion: 'IDLE',
    });

    await runtime.setCharacterSpeed(0);

    expect(runtime.getState()).toMatchObject({
      motion: 'MOVE',
      speed: 3,
    });
    expect(runtime.getCurrentFrame()).toMatchObject({
      motion: 'MOVE',
    });
  });

  it('tracks share editor visual state but keeps capture explicitly unsupported', async () => {
    const runtime = new JsCharacterRuntime();

    await runtime.setBackground('river');
    expect(runtime.getState().background).toEqual({
      type: 'scene',
      value: 'river',
    });

    await runtime.setBackgroundColor('#45DA31');
    await runtime.setCharacterPosition(0.25, 0.75);
    await runtime.setCharacterScale(1.5);
    await runtime.setCharacterRotation(12);
    await runtime.setCharacterVisible(false);

    expect(runtime.getState().background).toEqual({
      type: 'color',
      value: '#45DA31',
    });
    expect(runtime.getState().transform).toEqual({
      x: 0.25,
      y: 0.75,
      scale: 1.5,
      rotation: 12,
      visible: false,
    });
    await expect(runtime.captureAvatar()).rejects.toThrow(
      'JS character capture is not implemented'
    );
  });

  it('uses an injected JS renderer capture function when one is configured', async () => {
    const captureAvatar = jest.fn(async () => 'data:image/png;base64,js-capture');
    const runtime = new JsCharacterRuntime({ captureAvatar });

    await expect(runtime.captureAvatar()).resolves.toBe(
      'data:image/png;base64,js-capture'
    );
    expect(captureAvatar).toHaveBeenCalledTimes(1);
  });

  it('does not expose a SPUM frame until a manifest is provided', () => {
    const runtime = new JsCharacterRuntime();

    expect(runtime.getCurrentFrame()).toBeNull();
  });

  it('builds the current SPUM frame from runtime avatar and animation state', async () => {
    const runtime = new JsCharacterRuntime({ spumManifest });
    const items = [createItem(1)];

    await runtime.syncAvatar(items);
    await runtime.setCharacterMotion('MOVE');
    await runtime.setAnimationNormalizedTime(0.5);

    expect(runtime.getCurrentFrame()).toMatchObject({
      motion: 'MOVE',
      sampleTimeSeconds: 1,
      unresolvedAvatarSprites: [],
      unresolvedSlots: [],
      renderList: [
        {
          sprite: {
            guid: 'cloth-guid',
            fileID: 'body-file-id',
          },
          avatarSprite: {
            itemId: 1,
            itemName: 'New_Cloth_01',
          },
        },
      ],
    });
  });

  it('uses slider pose commands as the current frame motion for share editor scrubbing', async () => {
    const runtime = new JsCharacterRuntime({ spumManifest });

    await runtime.setCharacterMotion('MOVE');
    await runtime.setPoseForSlider('ATTACK');
    await runtime.setAnimationNormalizedTime(0.25);

    expect(runtime.getCurrentFrame()).toMatchObject({
      motion: 'ATTACK',
      sampleTimeSeconds: 0.75,
    });
  });

  it('can build frames that clear missing sub-sprite slots for renderer parity checks', async () => {
    const runtime = new JsCharacterRuntime({
      spumManifest: createPartialClothManifest(),
      clearMissingSubSpriteSlots: true,
    });

    await runtime.syncAvatar([createItem(1)]);

    const frame = runtime.getCurrentFrame();

    expect(frame?.unresolvedSlots).toEqual([
      {
        path: 'UnitRoot/RightArm',
        partType: 'Cloth',
        structure: 'Right',
        itemId: 1,
        itemName: 'New_Cloth_01',
        reason: 'missing-sub-sprite',
      },
    ]);
    expect(frame?.renderList.find((part) => part.path === 'UnitRoot/RightArm')?.sprite).toBeNull();
  });

  it('builds current render layers when SPUM frame assets are configured', async () => {
    const runtime = new JsCharacterRuntime({
      spumManifest: createLayerReadyManifest(),
      spumAssetManifest: assetManifest,
    });

    await runtime.syncAvatar([createItem(1)]);
    await runtime.setCharacterMotion('MOVE');
    await runtime.setAnimationNormalizedTime(0.5);

    expect(runtime.getCurrentRenderLayers()).toMatchObject({
      layers: [
        {
          key: 'UnitRoot/Body#body-file-id',
          bundledPath: 'assets/05-resource/cloth/new-cloth-01.png',
          sourceRect: { x: 2, y: 4, width: 16, height: 20 },
          sourceSize: { width: 16, height: 20 },
          pixelsToUnits: 32,
          sizeUnits: {
            width: 0.5,
            height: 0.625,
          },
          pivot: { x: 0.5, y: 0.75 },
          avatarSprite: {
            itemId: 1,
            itemName: 'New_Cloth_01',
            part: 'Cloth',
            structure: 'Body',
          },
        },
      ],
      skipped: [],
      missingAssets: [],
      missingGeometry: [],
    });
  });

  it('builds current render layers from a generated category atlas manifest', async () => {
    const runtime = new JsCharacterRuntime({
      spumManifest: createLayerReadyManifest(),
      spumAtlasManifest: atlasManifest,
    });

    await runtime.syncAvatar([createItem(1)]);

    expect(runtime.getCurrentRenderLayers()).toMatchObject({
      layers: [
        {
          key: 'UnitRoot/Body#body-file-id',
          bundledPath: 'atlases/cloth.png',
          sourceRect: { x: 102, y: 24, width: 16, height: 20 },
          sourceSize: { width: 16, height: 20 },
          pixelsToUnits: 32,
          sizeUnits: {
            width: 0.5,
            height: 0.625,
          },
        },
      ],
      missingAssets: [],
      missingGeometry: [],
    });
  });

  it('uses spriteAssets embedded in the generated SPUM manifest for base prefab layers', async () => {
    const runtime = new JsCharacterRuntime({
      spumManifest: createLayerReadyManifestWithBaseSprite(),
      spumAssetManifest: assetManifestWithBaseSprite,
    });

    await runtime.syncAvatar([createItem(1)]);

    expect(runtime.getCurrentRenderLayers()?.layers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          key: 'UnitRoot/Eye#base-eye-file-id',
          bundledPath: 'assets/spum/basic-resources/base/eye.png',
          sourceSize: { width: 8, height: 8 },
          pixelsToUnits: 16,
          sizeUnits: {
            width: 0.5,
            height: 0.5,
          },
          pivot: { x: 0.5, y: 0.5 },
        }),
      ])
    );
  });
});
