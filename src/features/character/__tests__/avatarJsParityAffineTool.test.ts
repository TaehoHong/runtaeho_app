import fs from 'fs';
import os from 'os';
import path from 'path';

const { PNG } = require('pngjs');

const { drawSprite, renderFrame } = require('../../../../tools/render-avatar-js-parity-frames.cjs');

// A tiny atlas exposes flips, unequal axis scaling, clipping and renderer alpha
// without relying on the implementation's matrix calculations for expectations.
describe('avatar JS parity affine renderer', () => {
  let directory: string;

  beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), 'avatar-affine-test-'));
  });

  afterEach(() => {
    fs.rmSync(directory, { recursive: true, force: true });
  });

  it('draws a mirrored, nonuniformly scaled atlas region with renderer color and alpha', () => {
    const atlas = new PNG({ width: 3, height: 1 });
    atlas.data.set([0, 255, 0, 255, 255, 0, 0, 255, 0, 0, 255, 255]);
    fs.writeFileSync(path.join(directory, 'atlas.png'), PNG.sync.write(atlas));
    const canvas = new PNG({ width: 4, height: 2 });
    canvas.data.fill(255);

    drawSprite(canvas, {
      bundledPath: 'atlas.png',
      clipRect: { x: 1, y: 0, width: 2, height: 1 },
      matrix: [-2, 0, 6, 0, 1, 0, 0, 0, 1],
      color: { r: 1, g: 1, b: 0.5, a: 0.5 },
    }, directory, new Map());

    expect([...canvas.data.subarray(0, 4)]).toEqual([128, 128, 192, 255]);
    expect([...canvas.data.subarray(8, 12)]).toEqual([255, 128, 128, 255]);
    expect([...canvas.data.subarray(16)]).toEqual(new Array(16).fill(255));
  });

  it('uses the current app sprite builder for eye mirroring and shadow geometry', async () => {
    const frame = await renderFrame({
      id: 'default:IDLE:t0.00', relativePath: 'idle.png',
      avatar: { id: 'default', items: [] }, motion: 'IDLE', normalizedTime: 0,
      renderConfig: {
        canvas: { width: 256, height: 256 }, backgroundColor: '#FFFFFF',
        position: { x: 0.5, y: 0.5 }, scale: 2, rotation: 0,
      },
    }, {
      outDir: directory,
      atlasRoot: path.resolve(__dirname, '../../../../assets/character/generated/spum'),
    }, new Map());
    const sprites = frame.parityMetadata.sprites as {
      path: string; matrix: number[]; color: { r: number; g: number; b: number; a: number };
    }[];
    const eye = sprites.find((sprite) => sprite.path.includes('/P_LEye/PivotBack/'))!;
    const rightEye = sprites.find((sprite) => sprite.path.includes('/P_REye/PivotBack/'))!;
    const shadow = sprites.find((sprite) => sprite.path.endsWith('/Shadow'))!;

    expect(frame.parityMetadata.renderer).toBe('SpumUnityCharacterSurface-affine');
    const determinant = (matrix: number[]) => matrix[0]! * matrix[4]! - matrix[1]! * matrix[3]!;
    expect(determinant(eye.matrix)).toBeGreaterThan(0);
    expect(determinant(rightEye.matrix)).toBeLessThan(0);
    expect(Math.abs(shadow.matrix[0]!)).toBeGreaterThan(Math.abs(shadow.matrix[4]!));
    expect(shadow.color).toMatchObject({ r: 0, g: 0, b: 0 });
    expect(shadow.color.a).toBeCloseTo(0.56078434);
    expect(PNG.sync.read(fs.readFileSync(frame.outputPath)).width).toBe(256);
  });
});
