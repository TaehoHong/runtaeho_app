import {
  SPUM_RUNTIME_ATLAS_ASSETS,
  SPUM_RUNTIME_ATLAS_MANIFEST,
  SPUM_RUNTIME_MANIFEST,
} from './index';

describe('generated SPUM runtime bundle', () => {
  it('exports the generated runtime and atlas manifests for JS character runtime wiring', () => {
    expect(SPUM_RUNTIME_MANIFEST.requiredMotions).toEqual([
      'IDLE',
      'MOVE',
      'ATTACK',
      'DAMAGED',
      'DEATH',
    ]);
    expect(SPUM_RUNTIME_MANIFEST.prefabs.length).toBeGreaterThan(0);
    expect(SPUM_RUNTIME_MANIFEST.itemSprites.length).toBe(115);
    expect(SPUM_RUNTIME_ATLAS_MANIFEST.metrics).toEqual({
      atlasCount: 9,
      packedImageCount: 119,
    });
    expect(
      SPUM_RUNTIME_ATLAS_MANIFEST.atlases.some(
        (atlas) => atlas.category === 'Hair' && atlas.bundledPath === 'atlases/hair.png'
      )
    ).toBe(true);
    expect(Object.keys(SPUM_RUNTIME_ATLAS_ASSETS).sort()).toEqual([
      'atlases/armor.png',
      'atlases/base.png',
      'atlases/cloth.png',
      'atlases/ect.png',
      'atlases/hair.png',
      'atlases/helmet.png',
      'atlases/pant.png',
      'atlases/shield.png',
      'atlases/weapon.png',
    ]);
    expect(SPUM_RUNTIME_ATLAS_ASSETS['atlases/hair.png']).toBeDefined();
  });

  it('does not contain duplicate prefab transform nodes', () => {
    for (const prefab of SPUM_RUNTIME_MANIFEST.prefabs) {
      const seenTransformIDs = new Set<string>();
      const duplicateTransformIDs = new Set<string>();

      for (const node of prefab.nodes) {
        if (seenTransformIDs.has(node.transformFileID)) {
          duplicateTransformIDs.add(node.transformFileID);
        }
        seenTransformIDs.add(node.transformFileID);
      }

      expect([...duplicateTransformIDs]).toEqual([]);
    }
  });
});
