import { SPUM_RUNTIME_MANIFEST } from './index';

describe('generated SPUM runtime bundle', () => {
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
