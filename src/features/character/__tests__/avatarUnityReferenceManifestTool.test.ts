const {
  APP_FACING_UNITY_METHODS,
  buildUnityReferenceManifest,
  buildUnitySetSpritesPayload,
} = require('../../../../tools/generate-avatar-unity-reference-manifest.cjs');

function createMatrix() {
  return {
    schemaVersion: 1,
    sourceAssets: [
      {
        name: '2D Pixel Unit Maker - SPUM',
        assetStoreUrl: 'https://assetstore.unity.com/packages/2d/characters/2d-pixel-unit-maker-spum-188715',
        publisher: 'soonsoon',
      },
    ],
    renderConfig: {
      canvas: { width: 512, height: 512 },
      backgroundColor: '#FFFFFF',
      position: { x: 0.5, y: 0.5 },
      scale: 2,
      rotation: 0,
    },
    motions: ['IDLE', 'ATTACK'],
    normalizedTimes: [0, 0.5],
    avatars: [
      {
        id: 'default',
        label: 'Default avatar',
        hairColor: null,
        items: [],
      },
    ],
  };
}

function createEquippedAvatar() {
  return {
    id: 'hair-cloth-pant',
    label: 'Representative Hair/Cloth/Pant avatar',
    referenceSource: {
      type: 'asset-store-gallery-inspired',
      assetStoreUrl: 'https://assetstore.unity.com/packages/2d/characters/2d-pixel-unit-maker-spum-188715',
    },
    hairColor: '#2B1A12',
    items: [
      {
        id: 1,
        itemType: { id: 1, name: 'Hair' },
        name: 'New_Hair_01',
        unityFilePath: 'Assets/05.Resource/Hair/',
        filePath: 'assets/items/Hair/New_Hair_01.png',
      },
      {
        id: 2,
        itemType: { id: 2, name: 'Cloth' },
        name: 'New_Cloth_10',
        unityFilePath: 'Assets/05.Resource/Cloth/',
        filePath: 'assets/items/Cloth/New_Cloth_10.png',
      },
      {
        id: 3,
        itemType: { id: 3, name: 'Pant' },
        name: 'New_Pant_10',
        unityFilePath: 'Assets/05.Resource/Pant/',
        filePath: 'assets/items/Pant/New_Pant_10.png',
      },
    ],
  };
}

describe('avatar Unity reference manifest tool', () => {
  it('builds a frame contract from app-facing CharacterRuntime inputs only', () => {
    const matrix = createMatrix();
    const manifest = buildUnityReferenceManifest(matrix, {
      matrixPath: '/tmp/matrix.json',
      unityDir: '/tmp/unity',
      jsDir: '/tmp/js',
    });

    expect(manifest.frameCount).toBe(4);
    expect(manifest.sourceAssets).toEqual(matrix.sourceAssets);
    expect(manifest.captureContract.allowedUnityPublicMethods).toEqual(APP_FACING_UNITY_METHODS);
    expect(manifest.captureContract.excludedUnityAreas).toEqual(
      expect.arrayContaining([
        'SPUM Editor windows and menus',
        'Unity editor-only preview tooling',
      ])
    );
    expect(manifest.screenValidationScenarios).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          screen: 'AvatarPreview',
          requiredBehavior: 'Default avatar appears in the active character viewport without required equipped parts.',
          avatarIds: ['default'],
        }),
      ])
    );

    const defaultAttackFrame = manifest.frames.find(
      (frame: { id: string }) => frame.id === 'default:ATTACK:t0.50'
    );
    expect(defaultAttackFrame).toMatchObject({
      relativePath: 'default/ATTACK/t0.50.png',
      avatar: {
        id: 'default',
      },
      motion: 'ATTACK',
      normalizedTime: 0.5,
    });
    expect(defaultAttackFrame.characterRuntimeCalls.map((call: { method: string }) => call.method))
      .toEqual([
        'syncAvatar',
        'setCharacterPosition',
        'setCharacterScale',
        'setCharacterRotation',
        'setCharacterVisible',
        'setPoseForSlider',
        'setAnimationNormalizedTime',
      ]);
    expect(defaultAttackFrame.unityPublicMethodCalls.map((call: { method: string }) => call.method))
      .toEqual([
        'SetCharacterPosition',
        'SetCharacterScale',
        'SetCharacterRotation',
        'SetCharacterVisible',
        'SetPoseForSlider',
        'SetAnimationNormalizedTime',
      ]);
  });

  it('converts avatar items to the Unity SetSprites payload including hair color', () => {
    const avatar = createEquippedAvatar();

    expect(buildUnitySetSpritesPayload(avatar)).toEqual({
      list: [
        {
          part: 'Hair',
          itemPath: 'Assets/05.Resource/Hair/New_Hair_01',
          name: 'New_Hair_01',
          hairColor: '#2B1A12',
        },
        {
          part: 'Cloth',
          itemPath: 'Assets/05.Resource/Cloth/New_Cloth_10',
          name: 'New_Cloth_10',
        },
        {
          part: 'Pant',
          itemPath: 'Assets/05.Resource/Pant/New_Pant_10',
          name: 'New_Pant_10',
        },
      ],
    });
  });
});
