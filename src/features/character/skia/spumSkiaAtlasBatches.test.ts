import {
  buildSpumSkiaAtlasBatches,
  type SpumSkiaAtlasScene,
} from './spumSkiaAtlasBatches';

const createScene = (): SpumSkiaAtlasScene => ({
  sprites: [
    {
      key: 'body',
      bundledPath: 'atlases/cloth.png',
      sourceRect: { x: 10, y: 20, width: 16, height: 32 },
      sourceSize: { width: 16, height: 32 },
      canvasAnchor: { x: 100, y: 120 },
      destinationRect: { x: 92, y: 104, width: 32, height: 64 },
      pivot: { x: 0.25, y: 0.75 },
      rotationDegrees: 0,
      flipX: false,
      flipY: false,
      path: 'UnitRoot/Body',
      name: 'Body',
      sortingOrder: 1,
    },
    {
      key: 'hair',
      bundledPath: 'atlases/hair.png',
      sourceRect: { x: 1, y: 2, width: 10, height: 10 },
      sourceSize: { width: 10, height: 10 },
      canvasAnchor: { x: 100, y: 80 },
      destinationRect: { x: 90, y: 70, width: 20, height: 20 },
      pivot: { x: 0.5, y: 0.5 },
      rotationDegrees: -90,
      flipX: false,
      flipY: false,
      tintColor: '#000000',
      path: 'UnitRoot/Hair',
      name: 'Hair',
      sortingOrder: 2,
    },
  ],
});

describe('spumSkiaAtlasBatches', () => {
  it('groups scene sprites by atlas path and converts pivot anchors to local Skia atlas transforms', () => {
    expect(buildSpumSkiaAtlasBatches(createScene())).toEqual([
      {
        bundledPath: 'atlases/cloth.png',
        sprites: [
          {
            key: 'body',
            sourceRect: { x: 10, y: 20, width: 16, height: 32 },
            transform: {
              scos: 2,
              ssin: 0,
              tx: 92,
              ty: 104,
            },
          },
        ],
      },
      {
        bundledPath: 'atlases/hair.png',
        sprites: [
          {
            key: 'hair',
            sourceRect: { x: 1, y: 2, width: 10, height: 10 },
            tintColor: '#000000',
            transform: {
              scos: 0,
              ssin: -2,
              tx: 90,
              ty: 90,
            },
          },
        ],
      },
    ]);
  });

  it('does not let atlas source origin move the destination transform', () => {
    const baseScene = createScene();
    const shiftedScene: SpumSkiaAtlasScene = {
      sprites: baseScene.sprites.map((sprite) => {
        if (!sprite.sourceRect) {
          return sprite;
        }

        return {
          ...sprite,
          sourceRect: {
            ...sprite.sourceRect,
            x: sprite.sourceRect.x + 300,
            y: sprite.sourceRect.y + 400,
          },
        };
      }),
    };

    const baseBatches = buildSpumSkiaAtlasBatches(baseScene);
    const shiftedBatches = buildSpumSkiaAtlasBatches(shiftedScene);

    expect(shiftedBatches.map((batch) =>
      batch.sprites.map((sprite) => sprite.transform)
    )).toEqual(baseBatches.map((batch) =>
      batch.sprites.map((sprite) => sprite.transform)
    ));
  });

  it('preserves global draw order when the same atlas appears in non-consecutive layers', () => {
    const baseSprites = createScene().sprites;
    const scene: SpumSkiaAtlasScene = {
      sprites: [
        {
          ...baseSprites[0]!,
          key: 'back-arm',
          bundledPath: 'atlases/body.png',
          sortingOrder: -20,
        },
        {
          ...baseSprites[1]!,
          key: 'cloth',
          bundledPath: 'atlases/cloth.png',
          sortingOrder: 1,
        },
        {
          ...baseSprites[0]!,
          key: 'front-arm',
          bundledPath: 'atlases/body.png',
          sortingOrder: 20,
        },
      ],
    };

    expect(buildSpumSkiaAtlasBatches(scene).map((batch) => ({
      bundledPath: batch.bundledPath,
      spriteKeys: batch.sprites.map((sprite) => sprite.key),
    }))).toEqual([
      { bundledPath: 'atlases/body.png', spriteKeys: ['back-arm'] },
      { bundledPath: 'atlases/cloth.png', spriteKeys: ['cloth'] },
      { bundledPath: 'atlases/body.png', spriteKeys: ['front-arm'] },
    ]);
  });
});
