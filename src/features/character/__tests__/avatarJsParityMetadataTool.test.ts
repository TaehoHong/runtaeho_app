const {
  buildFrameParityMetadata,
} = require('../../../../tools/render-avatar-js-parity-frames.cjs');

describe('avatar JS parity metadata tool', () => {
  it('records draw order, geometry, transform, avatar part, and hair tint metadata', () => {
    const metadata = buildFrameParityMetadata(
      {
        id: 'hair-cloth-pant:IDLE:t0.00',
        avatar: {
          id: 'hair-cloth-pant',
          hairColor: '#2B1A12',
          items: [
            {
              id: 1,
              itemType: { id: 1, name: 'Hair' },
              name: 'New_Hair_01',
            },
          ],
        },
        renderConfig: {
          position: { x: 0.5, y: 0.5 },
          scale: 2,
          rotation: 0,
        },
      },
      {
        origin: { x: 256, y: 256 },
        pixelsPerUnit: 128,
        sprites: [
          {
            key: 'body',
            path: 'UnitRoot/Root/Body',
            name: 'Body',
            sortingOrder: 0,
            bundledPath: 'atlases/body.png',
            sourceSize: { width: 16, height: 32 },
            canvasAnchor: { x: 100, y: 120 },
            destinationRect: { x: 92, y: 104, width: 32, height: 64 },
            pivot: { x: 0.5, y: 0.5 },
            rotationDegrees: 0,
            flipX: false,
            flipY: false,
          },
          {
            key: 'hair',
            path: 'UnitRoot/Root/Head/Hair',
            name: 'Hair',
            sortingOrder: 7,
            bundledPath: 'atlases/hair.png',
            sourceRect: { x: 1, y: 2, width: 10, height: 10 },
            sourceSize: { width: 10, height: 10 },
            canvasAnchor: { x: 100, y: 80 },
            destinationRect: { x: 90, y: 70, width: 20, height: 20 },
            pivot: { x: 0.25, y: 0.75 },
            tintColor: '#2B1A12',
            rotationDegrees: -15,
            flipX: true,
            flipY: false,
            avatarSprite: {
              itemId: 1,
              itemName: 'New_Hair_01',
              part: 'Hair',
              structure: '7_Hair',
            },
          },
        ],
      },
      {
        transform: {
          x: 0.5,
          y: 0.5,
          scale: 2,
          rotation: 0,
        },
      }
    );

    expect(metadata.yAxis).toBe('character-y-up-canvas-y-down');
    expect(metadata.drawOrder.map((entry: { key: string }) => entry.key)).toEqual([
      'body',
      'hair',
    ]);
    expect(metadata.requestedAvatarParts).toEqual([
      {
        itemId: 1,
        itemName: 'New_Hair_01',
        part: 'Hair',
      },
    ]);
    expect(metadata.renderedAvatarParts).toEqual([
      {
        part: 'Hair',
        itemIds: [1],
        itemNames: ['New_Hair_01'],
        spriteCount: 1,
        tintColors: ['#2B1A12'],
      },
    ]);
    expect(metadata.hairTint).toEqual({
      requested: '#2B1A12',
      rendered: ['#2B1A12'],
      matched: true,
    });
    expect(metadata.sprites[1]).toMatchObject({
      index: 1,
      key: 'hair',
      path: 'UnitRoot/Root/Head/Hair',
      sortingOrder: 7,
      sourceRect: { x: 1, y: 2, width: 10, height: 10 },
      pivot: { x: 0.25, y: 0.75 },
      destinationRect: { x: 90, y: 70, width: 20, height: 20 },
      rotationDegrees: -15,
      flipX: true,
      tintColor: '#2B1A12',
      avatarSprite: {
        itemId: 1,
        itemName: 'New_Hair_01',
        part: 'Hair',
      },
    });
  });
});
