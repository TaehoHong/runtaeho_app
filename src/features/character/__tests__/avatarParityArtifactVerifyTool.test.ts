const fs = require('fs');
const os = require('os');
const path = require('path');
const { PNG } = require('pngjs');

const {
  verifyAvatarParityArtifacts,
} = require('../../../../tools/verify-avatar-parity-artifacts.cjs');

function writeSolidPng(
  filePath: string,
  width: number,
  height: number,
  rgba: [number, number, number, number]
) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const png = new PNG({ width, height });
  for (let index = 0; index < png.data.length; index += 4) {
    png.data[index] = rgba[0];
    png.data[index + 1] = rgba[1];
    png.data[index + 2] = rgba[2];
    png.data[index + 3] = rgba[3];
  }
  fs.writeFileSync(filePath, PNG.sync.write(png));
}

function writeContentPng(filePath: string) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const png = new PNG({ width: 4, height: 4 });
  for (let index = 0; index < png.data.length; index += 4) {
    png.data[index] = 255;
    png.data[index + 1] = 255;
    png.data[index + 2] = 255;
    png.data[index + 3] = 255;
  }
  for (let y = 0; y < 3; y += 1) {
    for (let x = 0; x < 3; x += 1) {
      const index = (y * png.width + x) * 4;
      png.data[index] = 0;
      png.data[index + 1] = 0;
      png.data[index + 2] = 0;
      png.data[index + 3] = 255;
    }
  }
  png.data[0] = 40;
  png.data[1] = 88;
  png.data[2] = 220;
  png.data[3] = 255;
  fs.writeFileSync(filePath, PNG.sync.write(png));
}

function writeSparsePng(filePath: string) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const png = new PNG({ width: 4, height: 4 });
  for (let index = 0; index < png.data.length; index += 4) {
    png.data[index] = 255;
    png.data[index + 1] = 255;
    png.data[index + 2] = 255;
    png.data[index + 3] = 255;
  }
  png.data[0] = 0;
  png.data[1] = 0;
  png.data[2] = 0;
  png.data[3] = 255;
  fs.writeFileSync(filePath, PNG.sync.write(png));
}

function createParityMetadata() {
  return {
    poseSignature: 'pose-a',
    yAxis: 'unity-y-up-canvas-y-down',
    renderConfig: {
      canvas: { width: 4, height: 4 },
      backgroundColor: '#FFFFFF',
    },
    runtimeTransform: { x: 0.5, y: 0.5, scale: 1, rotation: 0 },
    origin: { x: 2, y: 2 },
    pixelsPerUnit: 1,
    requestedAvatarParts: [],
    renderedAvatarParts: [],
    hairTint: {
      requested: null,
      rendered: [],
      matched: true,
    },
    drawOrder: [
      {
        index: 0,
        key: 'body',
        path: 'UnitRoot/Body',
        name: 'Body',
        sortingOrder: 0,
        bundledPath: 'atlases/body.png',
      },
    ],
    sprites: [
      {
        index: 0,
        key: 'body',
        path: 'UnitRoot/Body',
        name: 'Body',
        sortingOrder: 0,
        bundledPath: 'atlases/body.png',
        sourceRect: { x: 0, y: 0, width: 4, height: 4 },
        sourceSize: { width: 4, height: 4 },
        canvasAnchor: { x: 2, y: 2 },
        destinationRect: { x: 0, y: 0, width: 4, height: 4 },
        pivot: { x: 0.5, y: 0.5 },
        rotationDegrees: 0,
        flipX: false,
        flipY: false,
      },
    ],
  };
}

function createFixture({ includeParityMetadata = true } = {}) {
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avatar-parity-artifacts-'));
  const matrixPath = path.join(rootDir, 'matrix.json');
  const reportPath = path.join(rootDir, 'js-report.json');
  const framePath = path.join(rootDir, 'js/default/IDLE/t0.00.png');
  const contactSheetPath = path.join(rootDir, 'js-contact-sheet.png');
  const avatarContactSheetPath = path.join(rootDir, 'js-contact-sheet-default.png');

  fs.writeFileSync(
    matrixPath,
    JSON.stringify({
      schemaVersion: 1,
      renderConfig: {
        canvas: { width: 4, height: 4 },
        backgroundColor: '#FFFFFF',
      },
      motions: ['IDLE'],
      normalizedTimes: [0],
      avatars: [{ id: 'default', items: [] }],
    })
  );
  fs.writeFileSync(
    reportPath,
    JSON.stringify({
      frameCount: 1,
      contactSheets: {
        png: contactSheetPath,
        avatarPngs: [avatarContactSheetPath],
      },
      frames: [
        {
          id: 'default:IDLE:t0.00',
          relativePath: 'default/IDLE/t0.00.png',
          outputPath: framePath,
          spriteCount: 1,
          missingAssets: [],
          missingGeometry: [],
          missingSceneGeometry: [],
          ...(includeParityMetadata ? { parityMetadata: createParityMetadata() } : {}),
        },
      ],
    })
  );
  writeContentPng(framePath);
  writeContentPng(contactSheetPath);
  writeContentPng(avatarContactSheetPath);

  return { matrixPath, reportPath, framePath };
}

function removeRuntimeTransformFields(reportPath: string, fields: string[]) {
  const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
  for (const field of fields) {
    delete report.frames[0].parityMetadata.runtimeTransform[field];
  }
  fs.writeFileSync(reportPath, JSON.stringify(report));
}

function createStaticPoseFixture() {
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avatar-parity-static-pose-'));
  const matrixPath = path.join(rootDir, 'matrix.json');
  const reportPath = path.join(rootDir, 'js-report.json');
  const contactSheetPath = path.join(rootDir, 'js-contact-sheet.png');
  const avatarContactSheetPath = path.join(rootDir, 'js-contact-sheet-default.png');
  const frames = [0, 0.5].map((normalizedTime) => {
    const timeKey = normalizedTime === 0 ? 't0.00' : 't0.50';
    const framePath = path.join(rootDir, `js/default/MOVE/${timeKey}.png`);
    writeContentPng(framePath);
    return {
      id: `default:MOVE:${timeKey}`,
      avatarId: 'default',
      motion: 'MOVE',
      normalizedTime,
      relativePath: `default/MOVE/${timeKey}.png`,
      outputPath: framePath,
      spriteCount: 1,
      missingAssets: [],
      missingGeometry: [],
      missingSceneGeometry: [],
      parityMetadata: {
        ...createParityMetadata(),
        poseSignature: 'same-pose',
      },
    };
  });

  fs.writeFileSync(
    matrixPath,
    JSON.stringify({
      schemaVersion: 1,
      renderConfig: {
        canvas: { width: 4, height: 4 },
        backgroundColor: '#FFFFFF',
      },
      motions: ['MOVE'],
      normalizedTimes: [0, 0.5],
      avatars: [{ id: 'default', items: [] }],
    })
  );
  fs.writeFileSync(
    reportPath,
    JSON.stringify({
      frameCount: 2,
      contactSheets: {
        png: contactSheetPath,
        avatarPngs: [avatarContactSheetPath],
      },
      frames,
    })
  );
  writeContentPng(contactSheetPath);
  writeContentPng(avatarContactSheetPath);

  return { matrixPath, reportPath };
}

describe('avatar parity artifact verify tool', () => {
  it('passes when rendered JS frames and PNG contact sheets are present and nonblank', () => {
    const fixture = createFixture();

    const report = verifyAvatarParityArtifacts({
      matrixPath: fixture.matrixPath,
      reportPath: fixture.reportPath,
      minContentPixels: 1,
      minContactSheetNonWhiteRatio: 0.01,
    });

    expect(report.summary).toMatchObject({
      expectedFrameCount: 1,
      actualFrameCount: 1,
      checkedFrames: 1,
      checkedContactSheets: 2,
      failed: 0,
    });
  });

  it('fails a rendered JS frame that is all background pixels', () => {
    const fixture = createFixture();
    writeSolidPng(fixture.framePath, 4, 4, [255, 255, 255, 255]);

    const report = verifyAvatarParityArtifacts({
      matrixPath: fixture.matrixPath,
      reportPath: fixture.reportPath,
      minContentPixels: 1,
      minContactSheetNonWhiteRatio: 0.01,
    });

    expect(report.summary.failed).toBe(1);
    expect(report.issues).toEqual([
      expect.objectContaining({
        id: 'default:IDLE:t0.00',
        issue: 'blank-js-frame',
      }),
    ]);
  });

  it('fails rendered JS frames with too little visible content', () => {
    const fixture = createFixture();
    writeSparsePng(fixture.framePath);

    const report = verifyAvatarParityArtifacts({
      matrixPath: fixture.matrixPath,
      reportPath: fixture.reportPath,
      minContentPixels: 1,
      minContentRatio: 0.1,
      minContactSheetNonWhiteRatio: 0.01,
    });

    expect(report.summary.failed).toBe(1);
    expect(report.issues).toEqual([
      expect.objectContaining({
        id: 'default:IDLE:t0.00',
        issue: 'low-content-js-frame',
        contentRatio: 1 / 16,
      }),
    ]);
  });

  it('fails single-color rendered JS frames because they are not useful parity candidates', () => {
    const fixture = createFixture();
    writeSolidPng(fixture.framePath, 4, 4, [0, 0, 0, 255]);

    const report = verifyAvatarParityArtifacts({
      matrixPath: fixture.matrixPath,
      reportPath: fixture.reportPath,
      minContentPixels: 1,
      minContactSheetNonWhiteRatio: 0.01,
    });

    expect(report.summary.failed).toBe(1);
    expect(report.issues).toEqual([
      expect.objectContaining({
        id: 'default:IDLE:t0.00',
        issue: 'flat-content-js-frame',
        distinctColors: 1,
      }),
    ]);
  });

  it('fails when rendered JS frame parity metadata is missing', () => {
    const fixture = createFixture({ includeParityMetadata: false });

    const report = verifyAvatarParityArtifacts({
      matrixPath: fixture.matrixPath,
      reportPath: fixture.reportPath,
      minContentPixels: 1,
      minContactSheetNonWhiteRatio: 0.01,
    });

    expect(report.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'default:IDLE:t0.00',
          issue: 'missing-parity-metadata',
        }),
      ])
    );
  });

  it('fails when runtime transform metadata omits scale or rotation required for core parity', () => {
    const fixture = createFixture();
    removeRuntimeTransformFields(fixture.reportPath, ['scale', 'rotation']);

    const report = verifyAvatarParityArtifacts({
      matrixPath: fixture.matrixPath,
      reportPath: fixture.reportPath,
      minContentPixels: 1,
      minContactSheetNonWhiteRatio: 0.01,
    });

    expect(report.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'default:IDLE:t0.00',
          issue: 'missing-runtime-transform-field',
          field: 'scale',
        }),
        expect.objectContaining({
          id: 'default:IDLE:t0.00',
          issue: 'missing-runtime-transform-field',
          field: 'rotation',
        }),
      ])
    );
  });

  it('fails when normalized-time frames for a motion all share the same pose signature', () => {
    const fixture = createStaticPoseFixture();

    const report = verifyAvatarParityArtifacts({
      matrixPath: fixture.matrixPath,
      reportPath: fixture.reportPath,
      minContentPixels: 1,
      minContactSheetNonWhiteRatio: 0.01,
    });

    expect(report.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          issue: 'static-normalized-time-pose',
          avatarId: 'default',
          motion: 'MOVE',
        }),
      ])
    );
  });
});
