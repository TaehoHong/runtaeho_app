const fs = require('fs');
const os = require('os');
const path = require('path');
const { PNG } = require('pngjs');

const {
  verifyAvatarUnityReferenceFrames,
} = require('../../../../tools/verify-avatar-unity-reference-frames.cjs');

function writePng(
  filePath: string,
  width: number,
  height: number,
  color: [number, number, number, number],
  content = true
) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const png = new PNG({ width, height });
  for (let index = 0; index < png.data.length; index += 4) {
    png.data[index] = 255;
    png.data[index + 1] = 255;
    png.data[index + 2] = 255;
    png.data[index + 3] = 255;
  }
  if (content) {
    for (let y = 1; y < height - 1; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        const index = (y * width + x) * 4;
        png.data[index] = color[0];
        png.data[index + 1] = color[1];
        png.data[index + 2] = color[2];
        png.data[index + 3] = color[3];
      }
    }
    for (let y = 3; y < height - 3; y += 1) {
      for (let x = 3; x < width - 3; x += 1) {
        const index = (y * width + x) * 4;
        png.data[index] = 40;
        png.data[index + 1] = 88;
        png.data[index + 2] = 220;
        png.data[index + 3] = 255;
      }
    }
  }
  fs.writeFileSync(filePath, PNG.sync.write(png));
}

function writeSparsePng(filePath: string, width: number, height: number) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const png = new PNG({ width, height });
  for (let index = 0; index < png.data.length; index += 4) {
    png.data[index] = 255;
    png.data[index + 1] = 255;
    png.data[index + 2] = 255;
    png.data[index + 3] = 255;
  }
  png.data[0] = 32;
  png.data[1] = 20;
  png.data[2] = 12;
  png.data[3] = 255;
  fs.writeFileSync(filePath, PNG.sync.write(png));
}

function writeSolidPng(filePath: string, width: number, height: number) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const png = new PNG({ width, height });
  for (let index = 0; index < png.data.length; index += 4) {
    png.data[index] = 32;
    png.data[index + 1] = 20;
    png.data[index + 2] = 12;
    png.data[index + 3] = 255;
  }
  fs.writeFileSync(filePath, PNG.sync.write(png));
}

function createManifest(rootDir: string) {
  return {
    schemaVersion: 1,
    frameCount: 2,
    frames: [
      {
        id: 'default:IDLE:t0.00',
        unityReferencePath: path.join(rootDir, 'unity/default/IDLE/t0.00.png'),
        renderConfig: { canvas: { width: 8, height: 8 }, backgroundColor: '#FFFFFF' },
      },
      {
        id: 'default:MOVE:t0.50',
        unityReferencePath: path.join(rootDir, 'unity/default/MOVE/t0.50.png'),
        renderConfig: { canvas: { width: 8, height: 8 }, backgroundColor: '#FFFFFF' },
      },
    ],
  };
}

describe('avatar Unity reference frame verifier', () => {
  it('passes when every manifest frame exists, is nonblank, and matches the render canvas size', () => {
    const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avatar-unity-reference-'));
    const manifestPath = path.join(rootDir, 'manifest.json');
    const reportPath = path.join(rootDir, 'unity-reference-report.json');
    const manifest = createManifest(rootDir);
    fs.writeFileSync(manifestPath, JSON.stringify(manifest));
    for (const frame of manifest.frames) {
      writePng(frame.unityReferencePath, 8, 8, [32, 20, 12, 255]);
    }

    const report = verifyAvatarUnityReferenceFrames({
      manifestPath,
      reportPath,
      now: () => new Date('2026-07-02T00:00:00.000Z'),
    });

    expect(report).toMatchObject({
      schemaVersion: 1,
      generatedAt: '2026-07-02T00:00:00.000Z',
      status: 'complete',
      summary: {
        expectedFrames: 2,
        verifiedFrames: 2,
        failedFrames: 0,
      },
    });
    expect(fs.existsSync(reportPath)).toBe(true);
  });

  it('fails missing, blank, and wrong-size Unity reference frames without counting them as verified', () => {
    const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avatar-unity-reference-'));
    const manifestPath = path.join(rootDir, 'manifest.json');
    const reportPath = path.join(rootDir, 'unity-reference-report.json');
    const manifest = createManifest(rootDir);
    manifest.frames.push({
      id: 'default:ATTACK:t0.25',
      unityReferencePath: path.join(rootDir, 'unity/default/ATTACK/t0.25.png'),
      renderConfig: { canvas: { width: 8, height: 8 }, backgroundColor: '#FFFFFF' },
    });
    manifest.frames.push({
      id: 'default:DAMAGED:t0.75',
      unityReferencePath: path.join(rootDir, 'unity/default/DAMAGED/t0.75.png'),
      renderConfig: { canvas: { width: 8, height: 8 }, backgroundColor: '#FFFFFF' },
    });
    manifest.frameCount = manifest.frames.length;
    fs.writeFileSync(manifestPath, JSON.stringify(manifest));
    writePng(manifest.frames[0]!.unityReferencePath, 8, 8, [32, 20, 12, 255]);
    writePng(manifest.frames[1]!.unityReferencePath, 8, 8, [255, 255, 255, 255], false);
    writePng(manifest.frames[3]!.unityReferencePath, 10, 8, [32, 20, 12, 255]);

    const report = verifyAvatarUnityReferenceFrames({
      manifestPath,
      reportPath,
      now: () => new Date('2026-07-02T00:00:00.000Z'),
    });

    expect(report.status).toBe('missing');
    expect(report.summary).toMatchObject({
      expectedFrames: 4,
      verifiedFrames: 1,
      failedFrames: 3,
    });
    expect(report.frames).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'default:IDLE:t0.00', status: 'verified' }),
        expect.objectContaining({ id: 'default:MOVE:t0.50', status: 'blank' }),
        expect.objectContaining({ id: 'default:ATTACK:t0.25', status: 'missing' }),
        expect.objectContaining({ id: 'default:DAMAGED:t0.75', status: 'dimension-mismatch' }),
      ])
    );
  });

  it('fails Unity reference frames with too little visible content', () => {
    const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avatar-unity-reference-'));
    const manifestPath = path.join(rootDir, 'manifest.json');
    const reportPath = path.join(rootDir, 'unity-reference-report.json');
    const manifest = createManifest(rootDir);
    fs.writeFileSync(manifestPath, JSON.stringify(manifest));
    writeSparsePng(manifest.frames[0]!.unityReferencePath, 8, 8);
    writePng(manifest.frames[1]!.unityReferencePath, 8, 8, [32, 20, 12, 255]);

    const report = verifyAvatarUnityReferenceFrames({
      manifestPath,
      reportPath,
      minContentPixels: 1,
      minContentRatio: 0.02,
      now: () => new Date('2026-07-02T00:00:00.000Z'),
    });

    expect(report.status).toBe('missing');
    expect(report.summary).toMatchObject({
      expectedFrames: 2,
      verifiedFrames: 1,
      failedFrames: 1,
    });
    expect(report.frames).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'default:IDLE:t0.00',
          status: 'low-content',
          contentRatio: 1 / 64,
        }),
      ])
    );
  });

  it('fails single-color Unity reference frames because they are not useful parity references', () => {
    const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avatar-unity-reference-'));
    const manifestPath = path.join(rootDir, 'manifest.json');
    const reportPath = path.join(rootDir, 'unity-reference-report.json');
    const manifest = createManifest(rootDir);
    fs.writeFileSync(manifestPath, JSON.stringify(manifest));
    writeSolidPng(manifest.frames[0]!.unityReferencePath, 8, 8);
    writePng(manifest.frames[1]!.unityReferencePath, 8, 8, [32, 20, 12, 255]);

    const report = verifyAvatarUnityReferenceFrames({
      manifestPath,
      reportPath,
      minContentPixels: 1,
      now: () => new Date('2026-07-02T00:00:00.000Z'),
    });

    expect(report.status).toBe('missing');
    expect(report.summary).toMatchObject({
      expectedFrames: 2,
      verifiedFrames: 1,
      failedFrames: 1,
    });
    expect(report.frames).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'default:IDLE:t0.00',
          status: 'flat-content',
          distinctColors: 1,
        }),
      ])
    );
  });
});
