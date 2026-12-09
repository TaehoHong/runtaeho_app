import {
  buildSpumFrameScene,
  type SpumFrameRenderLayers,
} from './spumFrameScene';

const createRenderLayers = (): SpumFrameRenderLayers => ({
  layers: [
    {
      key: 'UnitRoot/Body#body-file-id',
      path: 'UnitRoot/Body',
      name: 'Body',
      sortingOrder: 2,
      bundledPath: 'assets/05-resource/cloth/new-cloth-01.png',
      sourceRect: { x: 2, y: 4, width: 16, height: 20 },
      sourceSize: { width: 16, height: 20 },
      pixelsToUnits: 32,
      sizeUnits: {
        width: 1,
        height: 0.625,
      },
      pivot: { x: 0.25, y: 0.75 },
      tintColor: '#000000',
      worldTransform: {
        position: { x: 1, y: 2, z: 0 },
        scale: { x: 2, y: -1, z: 1 },
        rotationDegrees: 15,
      },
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

describe('spumFrameScene', () => {
  it('projects Character-world render layers into canvas-space sprite instances', () => {
    const scene = buildSpumFrameScene(createRenderLayers(), {
      canvasSize: { width: 100, height: 80 },
      origin: { x: 50, y: 40 },
      pixelsPerUnit: 64,
    });

    expect(scene).toEqual({
      canvasSize: { width: 100, height: 80 },
      origin: { x: 50, y: 40 },
      pixelsPerUnit: 64,
      sprites: [
        {
          key: 'UnitRoot/Body#body-file-id',
          path: 'UnitRoot/Body',
          name: 'Body',
          sortingOrder: 2,
          bundledPath: 'assets/05-resource/cloth/new-cloth-01.png',
          sourceRect: { x: 2, y: 4, width: 16, height: 20 },
          sourceSize: { width: 16, height: 20 },
          canvasAnchor: { x: 114, y: -88 },
          destinationRect: { x: 98, y: -98, width: 64, height: 40 },
          pivot: { x: 0.25, y: 0.75 },
          tintColor: '#000000',
          rotationDegrees: -15,
          flipX: false,
          flipY: true,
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
      missingSceneGeometry: [],
    });
  });

  it('reports layers without pivot instead of guessing a visual anchor', () => {
    const renderLayers = createRenderLayers();
    const baseLayer = renderLayers.layers[0];
    if (!baseLayer) {
      throw new Error('Expected scene fixture to include a layer');
    }
    const { pivot: _pivot, ...layerWithoutPivot } = {
      ...baseLayer,
      key: 'UnitRoot/Hair#hair-file-id',
      path: 'UnitRoot/Hair',
    };

    const scene = buildSpumFrameScene(
      {
        ...renderLayers,
        layers: [layerWithoutPivot],
      },
      {
        canvasSize: { width: 100, height: 80 },
        origin: { x: 50, y: 40 },
        pixelsPerUnit: 64,
      }
    );

    expect(scene.sprites).toEqual([]);
    expect(scene.missingSceneGeometry).toEqual([
      {
        commandKey: 'UnitRoot/Hair#hair-file-id',
        path: 'UnitRoot/Hair',
        reason: 'missing-pivot',
      },
    ]);
  });
});
