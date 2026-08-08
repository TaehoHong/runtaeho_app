const fs = require('fs');
const os = require('os');
const path = require('path');
const { PNG } = require('pngjs');

const {
  buildAvatarParityReviewBundle,
  writeAvatarParityReviewBundle,
} = require('../../../../tools/export-avatar-parity-review-bundle.cjs');

function writePng(
  filePath: string,
  width: number,
  height: number,
  color: [number, number, number, number]
) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const png = new PNG({ width, height });
  for (let index = 0; index < png.data.length; index += 4) {
    png.data[index] = 255;
    png.data[index + 1] = 255;
    png.data[index + 2] = 255;
    png.data[index + 3] = 255;
  }
  for (let y = 4; y < height - 4; y += 1) {
    for (let x = 4; x < width - 4; x += 1) {
      const index = (y * width + x) * 4;
      png.data[index] = color[0];
      png.data[index + 1] = color[1];
      png.data[index + 2] = color[2];
      png.data[index + 3] = color[3];
    }
  }
  fs.writeFileSync(filePath, PNG.sync.write(png));
}

function createReviewCases(parityRoot: string) {
  const normalizedTimes = [0, 0.25, 0.5, 0.75, 1];
  return ['IDLE', 'MOVE', 'ATTACK', 'DAMAGED', 'DEATH'].flatMap((motion) =>
    normalizedTimes.map((normalizedTime) => ({
      id: `default:${motion}:t${normalizedTime.toFixed(2)}`,
      avatarId: 'default',
      motion,
      normalizedTime,
      status: 'failed',
      issues: ['missing-unity'],
      unityReferencePng: path.join(
        parityRoot,
        `unity/default/${motion}/t${normalizedTime.toFixed(2)}.png`
      ),
      jsCandidatePng: path.join(
        parityRoot,
        `js/default/${motion}/t${normalizedTime.toFixed(2)}.png`
      ),
      diffPng: null,
    }))
  );
}

function createFixture() {
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avatar-review-bundle-'));
  const parityRoot = path.join(rootDir, 'artifacts/avatar-js-parity');
  const firstPng = path.join(parityRoot, 'js-contact-sheet.png');
  const secondPng = path.join(parityRoot, 'share-export-fixture.png');
  const boardPngPath = path.join(parityRoot, 'review-board.png');
  const reportPath = path.join(parityRoot, 'review-bundle.json');
  const markdownPath = path.join(parityRoot, 'review-bundle.md');

  writePng(firstPng, 80, 50, [20, 80, 140, 255]);
  writePng(secondPng, 60, 90, [160, 80, 20, 255]);
  fs.writeFileSync(
    path.join(parityRoot, 'screenshots-report.json'),
    JSON.stringify({
      schemaVersion: 1,
      summary: { total: 2, verified: 2, failed: 0 },
      screenshots: [
        {
          id: 'js-contact-sheet',
          label: 'JS avatar frame contact sheet',
          path: firstPng,
          status: 'verified',
          width: 80,
          height: 50,
          nonWhitePixels: 3024,
        },
        {
          id: 'share-export-fixture',
          label: 'JS share export fixture',
          path: secondPng,
          status: 'verified',
          width: 60,
          height: 90,
          nonWhitePixels: 4264,
        },
      ],
    })
  );
  fs.writeFileSync(
    path.join(parityRoot, 'goal-audit-report.json'),
    JSON.stringify({
      schemaVersion: 1,
      complete: false,
      summary: { totalRequirements: 8, completeRequirements: 1, incompleteRequirements: 7 },
      blockers: [
        {
          type: 'unity-reference-missing',
          message: 'Unity reference frames are required before final parity can be proven.',
        },
      ],
    })
  );
  fs.writeFileSync(
    path.join(parityRoot, 'unity-capture-request.json'),
    JSON.stringify({
      schemaVersion: 1,
      status: 'waiting-for-unity-reference-frames',
      summary: { expectedFrames: 25, capturedFrames: 0, verifiedFrames: 0 },
      currentBlockers: [{ type: 'unity-editor-license-missing' }],
    })
  );
  fs.writeFileSync(
    path.join(parityRoot, 'validation-report.json'),
    JSON.stringify({
      schemaVersion: 1,
      summary: { totalCommands: 14, passed: 13, failed: 0, skipped: 1 },
    })
  );
  fs.mkdirSync(path.join(parityRoot, 'report'), { recursive: true });
  fs.writeFileSync(
    path.join(parityRoot, 'report/report.json'),
    JSON.stringify({
      schemaVersion: 1,
      summary: {
        total: 25,
        passed: 0,
        failed: 25,
        issues: {
          'missing-unity': 25,
        },
      },
      visualReview: {
        reviewCases: createReviewCases(parityRoot),
      },
    })
  );

  return {
    parityRoot,
    boardPngPath,
    reportPath,
    markdownPath,
  };
}

describe('avatar parity review bundle tool', () => {
  it('builds a review bundle from verified screenshot and goal reports', () => {
    const fixture = createFixture();

    const bundle = buildAvatarParityReviewBundle({
      parityRoot: fixture.parityRoot,
      boardPngPath: fixture.boardPngPath,
      reportPath: fixture.reportPath,
      markdownPath: fixture.markdownPath,
      now: () => new Date('2026-07-02T00:00:00.000Z'),
    });

    expect(bundle).toMatchObject({
      schemaVersion: 1,
      generatedAt: '2026-07-02T00:00:00.000Z',
      status: 'incomplete',
      summary: {
        screenshots: { total: 2, reviewable: 2, failed: 0 },
        goal: { complete: false, completeRequirements: 1, totalRequirements: 8 },
        validation: { passed: 13, failed: 0, skipped: 1 },
        unityCapture: { expectedFrames: 25, capturedFrames: 0, verifiedFrames: 0 },
        visualComparison: {
          status: 'blocked-missing-unity-reference',
          totalFrames: 25,
          passedFrames: 0,
          failedFrames: 25,
          missingUnityFrames: 25,
          missingJsFrames: 0,
          sampleReviewCases: expect.arrayContaining([
            expect.objectContaining({
              id: 'default:IDLE:t0.50',
              status: 'failed',
              issues: ['missing-unity'],
            }),
          ]),
          frameCoverage: {
            totalFrames: 25,
            avatars: ['default'],
            motions: ['IDLE', 'MOVE', 'ATTACK', 'DAMAGED', 'DEATH'],
            normalizedTimes: [0, 0.25, 0.5, 0.75, 1],
            groups: expect.arrayContaining([
              expect.objectContaining({
                avatarId: 'default',
                motion: 'IDLE',
                totalFrames: 5,
                missingUnityFrames: 5,
              }),
            ]),
          },
        },
      },
    });
    expect(bundle.reviewItems).toEqual([
      expect.objectContaining({
        index: 1,
        id: 'js-contact-sheet',
        label: 'JS avatar frame contact sheet',
        status: 'verified',
      }),
      expect.objectContaining({
        index: 2,
        id: 'share-export-fixture',
        label: 'JS share export fixture',
        status: 'verified',
      }),
    ]);
    expect(bundle.blockers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: 'unity-reference-missing' }),
        expect.objectContaining({ type: 'unity-editor-license-missing' }),
      ])
    );
  });

  it('writes a nonblank PNG board plus JSON and Markdown review index', () => {
    const fixture = createFixture();

    const bundle = writeAvatarParityReviewBundle({
      parityRoot: fixture.parityRoot,
      boardPngPath: fixture.boardPngPath,
      reportPath: fixture.reportPath,
      markdownPath: fixture.markdownPath,
      tileWidth: 100,
      tileHeight: 80,
      now: () => new Date('2026-07-02T00:00:00.000Z'),
    });

    expect(fs.existsSync(fixture.boardPngPath)).toBe(true);
    expect(fs.existsSync(fixture.reportPath)).toBe(true);
    expect(fs.existsSync(fixture.markdownPath)).toBe(true);

    const board = PNG.sync.read(fs.readFileSync(fixture.boardPngPath));
    const nonWhitePixels = Array.from({ length: board.data.length / 4 }).filter((_, pixel) => {
      const index = pixel * 4;
      return !(
        board.data[index] > 248
        && board.data[index + 1] > 248
        && board.data[index + 2] > 248
        && board.data[index + 3] === 255
      );
    }).length;
    const markdown = fs.readFileSync(fixture.markdownPath, 'utf8');

    expect(bundle.board).toMatchObject({
      path: fixture.boardPngPath,
      width: 224,
      height: 176,
      nonWhitePixels: expect.any(Number),
      statusPanel: {
        status: 'incomplete',
        visualComparison: 'blocked-missing-unity-reference',
        missingUnityFrames: 25,
        missingDeviceCapture: false,
      },
    });
    expect(board.width).toBe(224);
    expect(board.height).toBe(176);
    expect(nonWhitePixels).toBeGreaterThan(0);
    expect(markdown).toContain('# Avatar Parity Review Bundle');
    expect(markdown).toContain('review-board.png');
    expect(markdown).toContain('JS avatar frame contact sheet');
    expect(markdown).toContain('unity-reference-missing');
    expect(markdown).toContain('Visual comparison: blocked-missing-unity-reference');
    expect(markdown).toContain('missing Unity frames=25');
    expect(markdown).toContain('default:IDLE:t0.50');
    expect(markdown).toContain('## Visual Comparison Coverage');
    expect(markdown).toContain('default | DEATH | 5 | 5 | 0, 0.25, 0.5, 0.75, 1');
    expect(markdown).toContain('missing-unity');
  });
});
