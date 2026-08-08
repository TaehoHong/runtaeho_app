const fs = require('fs');
const os = require('os');
const path = require('path');
const { PNG } = require('pngjs');

const {
  buildFrameCases,
  compareFrames,
} = require('../../../../tools/compare-avatar-parity-frames.cjs');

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

function createMatrix() {
  return {
    schemaVersion: 1,
    renderConfig: {
      canvas: { width: 4, height: 4 },
      backgroundColor: '#FFFFFF',
      position: { x: 0.5, y: 0.5 },
      scale: 1,
      rotation: 0,
    },
    motions: ['IDLE'],
    normalizedTimes: [0],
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

function createCompareFixture() {
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avatar-parity-compare-'));
  const unityDir = path.join(rootDir, 'unity');
  const jsDir = path.join(rootDir, 'js');
  const outDir = path.join(rootDir, 'report');
  writeSolidPng(path.join(unityDir, 'default/IDLE/t0.00.png'), 4, 4, [255, 0, 0, 255]);
  writeSolidPng(path.join(jsDir, 'default/IDLE/t0.00.png'), 4, 4, [0, 0, 255, 255]);

  return {
    rootDir,
    unityDir,
    jsDir,
    outDir,
    matrix: createMatrix(),
  };
}

function compareFixture(fixture: ReturnType<typeof createCompareFixture>, classificationPath: string) {
  const frameCases = buildFrameCases(fixture.matrix);

  return compareFrames(fixture.matrix, frameCases, {
    matrixPath: path.join(fixture.rootDir, 'matrix.json'),
    unityDir: fixture.unityDir,
    jsDir: fixture.jsDir,
    outDir: fixture.outDir,
    classificationPath,
    maxDiffRatio: 0.01,
    pixelThreshold: 0,
    backgroundThreshold: 0,
    minContentPixels: 1,
  });
}

describe('avatar parity compare tool', () => {
  it('marks threshold-exceeded visual diffs as unclassified when no review classification exists', () => {
    const fixture = createCompareFixture();
    const { report } = compareFixture(
      fixture,
      path.join(fixture.rootDir, 'missing-classifications.json')
    );

    expect(report.summary.failed).toBe(1);
    expect(report.summary.issues).toMatchObject({
      'diff-threshold-exceeded': 1,
      'unclassified-diff': 1,
    });
    expect(report.cases[0].reviewClassification).toBeUndefined();
    expect(report.cases[0].paritySignals).toEqual(
      expect.arrayContaining([
        'wrong-part-or-slot',
        'wrong-draw-order',
        'wrong-pivot-sourceRect-scale-rotation-or-axis',
        'wrong-hair-tint',
        'wrong-normalized-time-pose',
        'clipping-or-z-order',
      ])
    );
  });

  it('records objective-level parity failure categories for diff review', () => {
    const fixture = createCompareFixture();
    const { report } = compareFixture(
      fixture,
      path.join(fixture.rootDir, 'missing-classifications.json')
    );

    expect(report.failureCategoryCatalog).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'blank-render',
          objectiveLabel: 'blank render',
          handling: 'automatic-failure',
          issueStatuses: expect.arrayContaining(['blank-unity', 'blank-js']),
        }),
        expect.objectContaining({
          id: 'missing-part',
          objectiveLabel: 'missing part',
          handling: 'explicit-review-signal',
        }),
        expect.objectContaining({
          id: 'wrong-part',
          objectiveLabel: 'wrong part',
          handling: 'explicit-review-signal',
        }),
        expect.objectContaining({
          id: 'wrong-draw-order',
          objectiveLabel: 'wrong draw order',
          handling: 'explicit-review-signal',
        }),
        expect.objectContaining({
          id: 'clipping',
          objectiveLabel: 'clipping',
          handling: 'explicit-review-signal',
        }),
        expect.objectContaining({
          id: 'wrong-hair-tint',
          objectiveLabel: 'wrong hair tint',
          handling: 'explicit-review-signal',
        }),
      ])
    );
    expect(report.cases[0].parityFailureCategories).toEqual(
      expect.arrayContaining([
        'missing-part',
        'wrong-part',
        'wrong-draw-order',
        'clipping',
        'wrong-hair-tint',
      ])
    );
    expect(report.visualReview.reviewCases[0].parityFailureCategories).toEqual(
      expect.arrayContaining([
        'missing-part',
        'wrong-part',
        'wrong-draw-order',
        'clipping',
        'wrong-hair-tint',
      ])
    );
  });

  it('rejects stale fixed classifications when the frame still differs', () => {
    const fixture = createCompareFixture();
    const classificationPath = path.join(fixture.rootDir, 'diff-classifications.json');
    fs.writeFileSync(
      classificationPath,
      JSON.stringify({
        schemaVersion: 1,
        classifications: {
          'default:IDLE:t0.00': {
            classification: 'fixed',
            category: 'draw order',
            note: 'This should not still differ.',
          },
        },
      })
    );

    const { report } = compareFixture(fixture, classificationPath);

    expect(report.summary.failed).toBe(1);
    expect(report.summary.issues).toMatchObject({
      'diff-threshold-exceeded': 1,
      'stale-fixed-classification': 1,
    });
    expect(report.cases[0].reviewClassification).toMatchObject({
      classification: 'fixed',
      category: 'draw order',
    });
  });

  it('writes a PNG contact sheet for Unity, JS, and diff visual review', () => {
    const fixture = createCompareFixture();
    const { report } = compareFixture(
      fixture,
      path.join(fixture.rootDir, 'missing-classifications.json')
    );
    const contactSheetPath = path.join(fixture.outDir, 'comparison-contact-sheet.png');

    expect(report.visualReview).toMatchObject({
      comparisonContactSheetPng: contactSheetPath,
      reviewCases: [
        expect.objectContaining({
          id: 'default:IDLE:t0.00',
          status: 'failed',
          issues: expect.arrayContaining([
            'diff-threshold-exceeded',
            'unclassified-diff',
          ]),
          unityReferencePng: path.join(fixture.unityDir, 'default/IDLE/t0.00.png'),
          jsCandidatePng: path.join(fixture.jsDir, 'default/IDLE/t0.00.png'),
          diffPng: path.join(fixture.outDir, 'diffs/default/IDLE/t0.00.png'),
        }),
      ],
    });
    expect(fs.existsSync(contactSheetPath)).toBe(true);

    const png = PNG.sync.read(fs.readFileSync(contactSheetPath));
    expect(png.width).toBeGreaterThan(0);
    expect(png.height).toBeGreaterThan(0);
  });
});
