const fs = require('fs');
const os = require('os');
const path = require('path');
const { PNG } = require('pngjs');

const {
  buildAvatarParityGoalAudit,
} = require('../../../../tools/audit-avatar-parity-goal.cjs');

function writeContentPng(filePath: string) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const png = new PNG({ width: 8, height: 8 });
  for (let index = 0; index < png.data.length; index += 4) {
    png.data[index] = 255;
    png.data[index + 1] = 255;
    png.data[index + 2] = 255;
    png.data[index + 3] = 255;
  }
  for (let y = 0; y < 5; y += 1) {
    for (let x = 0; x < 5; x += 1) {
      const index = (y * png.width + x) * 4;
      png.data[index] = 0;
      png.data[index + 1] = 0;
      png.data[index + 2] = 0;
      png.data[index + 3] = 255;
    }
  }
  for (let y = 1; y < 3; y += 1) {
    for (let x = 1; x < 3; x += 1) {
      const index = (y * png.width + x) * 4;
      png.data[index] = 40;
      png.data[index + 1] = 88;
      png.data[index + 2] = 220;
      png.data[index + 3] = 255;
    }
  }
  fs.writeFileSync(filePath, PNG.sync.write(png));
}

function createFixture() {
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avatar-goal-audit-'));
  const parityRoot = path.join(rootDir, 'artifacts/avatar-js-parity');
  const matrixPath = path.join(rootDir, 'docs/avatar-js-parity-matrix.json');
  const manifestPath = path.join(parityRoot, 'unity-reference-manifest.json');
  const jsReportPath = path.join(parityRoot, 'js-report.json');
  const appSurfaceReportPath = path.join(parityRoot, 'app-surface-contract-report.json');
  const shareExportReportPath = path.join(parityRoot, 'share-export-fixture-report.json');
  const shareExportPngPath = path.join(parityRoot, 'share-export-fixture.png');
  const jsFramePath = path.join(parityRoot, 'js/default/IDLE/t0.00.png');
  const contactSheetPath = path.join(parityRoot, 'js-contact-sheet.png');
  const avatarContactSheetPath = path.join(parityRoot, 'js-contact-sheet-default.png');

  fs.mkdirSync(path.dirname(matrixPath), { recursive: true });
  fs.mkdirSync(parityRoot, { recursive: true });
  fs.writeFileSync(
    matrixPath,
    JSON.stringify({
      schemaVersion: 1,
      renderConfig: { canvas: { width: 4, height: 4 }, backgroundColor: '#FFFFFF' },
      avatars: [{ id: 'default', items: [] }],
      motions: ['IDLE'],
      normalizedTimes: [0],
    })
  );
  fs.writeFileSync(
    manifestPath,
    JSON.stringify({
      frameCount: 1,
      frames: [
        {
          id: 'default:IDLE:t0.00',
          unityReferencePath: path.join(parityRoot, 'unity/default/IDLE/t0.00.png'),
          jsCandidatePath: jsFramePath,
        },
      ],
    })
  );
  fs.writeFileSync(
    jsReportPath,
    JSON.stringify({
      frameCount: 1,
      renderConfig: {
        canvas: { width: 8, height: 8 },
        backgroundColor: '#FFFFFF',
      },
      contactSheets: { png: contactSheetPath, avatarPngs: [avatarContactSheetPath] },
      frames: [
        {
          id: 'default:IDLE:t0.00',
          avatarId: 'default',
          motion: 'IDLE',
          normalizedTime: 0,
          outputPath: jsFramePath,
          spriteCount: 1,
          missingAssets: [],
          missingGeometry: [],
          missingSceneGeometry: [],
          parityMetadata: {
            poseSignature: 'pose-a',
            yAxis: 'unity-y-up-canvas-y-down',
            renderConfig: {
              canvas: { width: 8, height: 8 },
              backgroundColor: '#FFFFFF',
            },
            runtimeTransform: { x: 0.5, y: 0.5, scale: 1, rotation: 0 },
            requestedAvatarParts: [],
            renderedAvatarParts: [],
            hairTint: { requested: null, rendered: [], matched: true },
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
          },
        },
      ],
    })
  );
  fs.writeFileSync(
    appSurfaceReportPath,
    JSON.stringify({
      summary: { totalSurfaces: 5, contractVerifiedSurfaces: 5, failed: 0 },
      surfaces: [
        { screen: 'AvatarPreview', contractStatus: 'verified', remainingEvidence: ['Unity visual'] },
        { screen: 'RunningView', contractStatus: 'verified', remainingEvidence: ['Unity visual'] },
        { screen: 'ShareEditor', contractStatus: 'verified', remainingEvidence: ['Unity visual'] },
        { screen: 'Share export', contractStatus: 'verified', remainingEvidence: ['device capture'] },
        { screen: 'LeagueResult', contractStatus: 'verified', remainingEvidence: ['Unity visual'] },
      ],
    })
  );
  fs.writeFileSync(
    shareExportReportPath,
    JSON.stringify({
      summary: { failed: 0 },
      checks: {
        characterVisible: { passed: true },
        overlayVisible: { passed: true },
        noCharacterClipping: { passed: true },
        zOrderDocumented: { passed: true },
      },
      limitation: 'fixture only',
    })
  );
  writeContentPng(jsFramePath);
  writeContentPng(contactSheetPath);
  writeContentPng(avatarContactSheetPath);
  writeContentPng(shareExportPngPath);

  return { rootDir, parityRoot, matrixPath };
}

function writeMissingUnityCompareReport(fixture: ReturnType<typeof createFixture>) {
  const reportDir = path.join(fixture.parityRoot, 'report');
  fs.mkdirSync(reportDir, { recursive: true });
  fs.writeFileSync(
    path.join(reportDir, 'report.json'),
    JSON.stringify({
      summary: {
        total: 1,
        passed: 0,
        failed: 1,
        issues: {
          'missing-unity': 1,
        },
      },
      cases: [
        {
          id: 'default:IDLE:t0.00',
          status: 'failed',
          issues: ['missing-unity'],
        },
      ],
    })
  );
  writeContentPng(path.join(reportDir, 'comparison-contact-sheet.png'));
}

describe('avatar parity goal audit tool', () => {
  it('does not mark the goal complete when Unity reference and device capture evidence are missing', () => {
    const fixture = createFixture();

    const audit = buildAvatarParityGoalAudit({
      appRoot: fixture.rootDir,
      parityRoot: fixture.parityRoot,
      matrixPath: fixture.matrixPath,
    });

    expect(audit.complete).toBe(false);
    expect(audit.summary).toMatchObject({
      totalRequirements: 8,
      completeRequirements: 1,
      incompleteRequirements: 7,
    });
    expect(audit.requirements.find((requirement: { id: number }) => requirement.id === 1))
      .toMatchObject({
        status: 'missing',
        missingEvidence: expect.arrayContaining([
          expect.stringContaining('Unity reference frame'),
        ]),
      });
    expect(audit.requirements.find((requirement: { id: number }) => requirement.id === 2))
      .toMatchObject({
        status: 'complete',
        evidence: expect.arrayContaining([
          'JS artifact verification clean: failed=0',
          'JS artifact thresholds: minContentPixels=20 minContentRatio=0.01 minDistinctColors=3',
        ]),
      });
    expect(audit.requirements.find((requirement: { id: number }) => requirement.id === 6))
      .toMatchObject({
        status: 'partial',
        missingEvidence: expect.arrayContaining([
          expect.stringContaining('actual iOS/Android'),
        ]),
      });
    expect(audit.blockers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'unity-reference-missing',
        }),
        expect.objectContaining({
          type: 'device-share-export-capture-missing',
        }),
      ])
    );
  });

  it('uses persisted validation report evidence instead of relying on terminal-only command output', () => {
    const fixture = createFixture();
    fs.writeFileSync(
      path.join(fixture.parityRoot, 'validation-report.json'),
      JSON.stringify({
        schemaVersion: 1,
        summary: {
          totalCommands: 3,
          passed: 2,
          failed: 0,
          skipped: 1,
          complete: false,
        },
        commands: [
          {
            id: 'unit',
            label: 'Unit tests',
            status: 'passed',
            commandLine: 'npm run test:unit -- avatar.test.ts',
          },
          {
            id: 'typecheck',
            label: 'TypeScript typecheck',
            status: 'passed',
            commandLine: 'npx tsc --noEmit --pretty false',
          },
          {
            id: 'simulator-emulator-smoke',
            label: 'iOS/Android simulator or emulator smoke check',
            status: 'skipped',
            commandLine: 'manual capture current-app-screen',
            skipReason: 'no booted simulator or connected emulator',
          },
        ],
      })
    );

    const audit = buildAvatarParityGoalAudit({
      appRoot: fixture.rootDir,
      parityRoot: fixture.parityRoot,
      matrixPath: fixture.matrixPath,
    });

    expect(audit.requirements.find((requirement: { id: number }) => requirement.id === 7))
      .toMatchObject({
        status: 'partial',
        evidence: expect.arrayContaining([
          expect.stringContaining('validation report='),
          'validation commands passed=2/3',
        ]),
        missingEvidence: [
          'simulator/emulator smoke validation skipped: no booted simulator or connected emulator',
        ],
      });
  });

  it('surfaces screenshot report evidence for chat-visible visual review artifacts', () => {
    const fixture = createFixture();
    fs.writeFileSync(
      path.join(fixture.parityRoot, 'screenshots-report.json'),
      JSON.stringify({
        schemaVersion: 1,
        summary: {
          total: 6,
          verified: 6,
          failed: 0,
        },
      })
    );

    const audit = buildAvatarParityGoalAudit({
      appRoot: fixture.rootDir,
      parityRoot: fixture.parityRoot,
      matrixPath: fixture.matrixPath,
    });

    expect(audit.requirements.find((requirement: { id: number }) => requirement.id === 7))
      .toMatchObject({
        evidence: expect.arrayContaining([
          'screenshots verified=6/6',
        ]),
      });
  });

  it('surfaces review bundle evidence for chat-visible visual review artifacts', () => {
    const fixture = createFixture();
    fs.writeFileSync(
      path.join(fixture.parityRoot, 'review-bundle.json'),
      JSON.stringify({
        schemaVersion: 1,
        status: 'incomplete',
        board: {
          path: path.join(fixture.parityRoot, 'review-board.png'),
          width: 744,
          height: 804,
          nonWhitePixels: 1000,
        },
        summary: {
          screenshots: {
            total: 6,
            reviewable: 6,
            failed: 0,
          },
        },
      })
    );
    writeContentPng(path.join(fixture.parityRoot, 'review-board.png'));

    const audit = buildAvatarParityGoalAudit({
      appRoot: fixture.rootDir,
      parityRoot: fixture.parityRoot,
      matrixPath: fixture.matrixPath,
    });

    expect(audit.requirements.find((requirement: { id: number }) => requirement.id === 7))
      .toMatchObject({
        evidence: expect.arrayContaining([
          'review bundle screenshots=6/6',
          expect.stringContaining('review board='),
        ]),
      });
  });

  it('surfaces Unity capture attempt failures as evidence without completing the reference-frame requirement', () => {
    const fixture = createFixture();
    fs.writeFileSync(
      path.join(fixture.parityRoot, 'unity-capture-attempt-report.json'),
      JSON.stringify({
        schemaVersion: 1,
        status: 'failed',
        failure: {
          type: 'unity-editor-license-missing',
          message: 'Unity Editor license is not active.',
        },
        manifest: {
          expectedFrameCount: 1,
        },
        output: {
          capturedFrameCount: 0,
        },
      })
    );

    const audit = buildAvatarParityGoalAudit({
      appRoot: fixture.rootDir,
      parityRoot: fixture.parityRoot,
      matrixPath: fixture.matrixPath,
    });

    expect(audit.requirements.find((requirement: { id: number }) => requirement.id === 1))
      .toMatchObject({
        status: 'missing',
        evidence: expect.arrayContaining([
          expect.stringContaining('unity capture attempt='),
        ]),
        missingEvidence: expect.arrayContaining([
          'Unity capture failed: unity-editor-license-missing - Unity Editor license is not active.',
          expect.stringContaining('Unity reference frame PNGs missing or blank'),
        ]),
      });
    expect(audit.blockers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'unity-reference-missing',
        }),
      ])
    );
  });

  it('surfaces Unity capture request handoff evidence without completing the reference-frame requirement', () => {
    const fixture = createFixture();
    fs.writeFileSync(
      path.join(fixture.parityRoot, 'unity-capture-request.json'),
      JSON.stringify({
        schemaVersion: 1,
        status: 'waiting-for-unity-reference-frames',
        summary: {
          expectedFrames: 1,
          capturedFrames: 0,
          verifiedFrames: 0,
        },
        currentBlockers: [
          {
            type: 'unity-editor-license-missing',
            source: 'unity-capture-attempt-report',
          },
        ],
      })
    );

    const audit = buildAvatarParityGoalAudit({
      appRoot: fixture.rootDir,
      parityRoot: fixture.parityRoot,
      matrixPath: fixture.matrixPath,
    });

    expect(audit.requirements.find((requirement: { id: number }) => requirement.id === 1))
      .toMatchObject({
        status: 'missing',
        evidence: expect.arrayContaining([
          expect.stringContaining('unity capture request='),
          'unity capture request status=waiting-for-unity-reference-frames blockers=1',
        ]),
        missingEvidence: expect.arrayContaining([
          expect.stringContaining('Unity reference frame PNGs missing or blank'),
        ]),
      });
  });

  it('surfaces Unity reference frame verification reports as evidence for requirement one', () => {
    const fixture = createFixture();
    fs.writeFileSync(
      path.join(fixture.parityRoot, 'unity-reference-frames-report.json'),
      JSON.stringify({
        schemaVersion: 1,
        status: 'missing',
        summary: {
          expectedFrames: 1,
          verifiedFrames: 0,
          failedFrames: 1,
        },
        issues: {
          missing: 1,
        },
      })
    );

    const audit = buildAvatarParityGoalAudit({
      appRoot: fixture.rootDir,
      parityRoot: fixture.parityRoot,
      matrixPath: fixture.matrixPath,
    });

    expect(audit.requirements.find((requirement: { id: number }) => requirement.id === 1))
      .toMatchObject({
        status: 'missing',
        evidence: expect.arrayContaining([
          expect.stringContaining('unity reference verification='),
        ]),
        missingEvidence: expect.arrayContaining([
          'Unity reference verification failed: verified=0/1',
        ]),
      });
  });

  it('uses share export device capture report evidence without treating the fixture as actual capture', () => {
    const fixture = createFixture();
    fs.writeFileSync(
      path.join(fixture.parityRoot, 'share-export-device-capture-report.json'),
      JSON.stringify({
        schemaVersion: 1,
        status: 'missing',
        missingEvidence: [
          'actual iOS or Android share export capture screenshot is missing',
          'no connected Android device or emulator available for share export capture',
        ],
        summary: {
          actualCaptureVerified: false,
          verifiedPlatforms: [],
          failedCaptures: 0,
        },
      })
    );

    const audit = buildAvatarParityGoalAudit({
      appRoot: fixture.rootDir,
      parityRoot: fixture.parityRoot,
      matrixPath: fixture.matrixPath,
    });

    expect(audit.requirements.find((requirement: { id: number }) => requirement.id === 6))
      .toMatchObject({
        status: 'partial',
        evidence: expect.arrayContaining([
          'deterministic JS share export fixture passed',
          expect.stringContaining('share export device capture report='),
        ]),
        missingEvidence: expect.arrayContaining([
          'actual iOS or Android share export capture screenshot is missing',
          'no connected Android device or emulator available for share export capture',
        ]),
      });
  });

  it('surfaces share export device capture request evidence without treating it as actual capture', () => {
    const fixture = createFixture();
    fs.writeFileSync(
      path.join(fixture.parityRoot, 'share-export-device-capture-request.json'),
      JSON.stringify({
        schemaVersion: 1,
        status: 'waiting-for-device-capture',
        summary: {
          actualCaptureVerified: false,
          acceptedPlatforms: ['ios', 'android'],
          verifiedPlatforms: [],
          fixtureFailedChecks: 0,
        },
        requiredCaptures: [
          {
            platform: 'ios',
            outputPath: path.join(fixture.parityRoot, 'share-export-device-ios.png'),
            currentStatus: 'missing',
          },
          {
            platform: 'android',
            outputPath: path.join(fixture.parityRoot, 'share-export-device-android.png'),
            currentStatus: 'missing',
          },
        ],
      })
    );

    const audit = buildAvatarParityGoalAudit({
      appRoot: fixture.rootDir,
      parityRoot: fixture.parityRoot,
      matrixPath: fixture.matrixPath,
    });

    expect(audit.requirements.find((requirement: { id: number }) => requirement.id === 6))
      .toMatchObject({
        status: 'partial',
        evidence: expect.arrayContaining([
          expect.stringContaining('share export device capture request='),
          'share export device capture request status=waiting-for-device-capture required=2',
        ]),
        missingEvidence: expect.arrayContaining([
          'actual iOS/Android react-native-view-shot capture screenshot is missing',
        ]),
      });
  });

  it('surfaces JS app-surface visual fixture evidence without replacing Unity visual review', () => {
    const fixture = createFixture();
    fs.writeFileSync(
      path.join(fixture.parityRoot, 'app-surface-js-visual-report.json'),
      JSON.stringify({
        schemaVersion: 1,
        summary: {
          totalSurfaces: 5,
          totalSamples: 6,
          failed: 0,
        },
      })
    );

    const audit = buildAvatarParityGoalAudit({
      appRoot: fixture.rootDir,
      parityRoot: fixture.parityRoot,
      matrixPath: fixture.matrixPath,
    });

    expect(audit.requirements.find((requirement: { id: number }) => requirement.id === 5))
      .toMatchObject({
        status: 'partial',
        evidence: expect.arrayContaining([
          'app surfaces verified=5/5',
          'JS app surface visuals verified=5/5',
        ]),
        missingEvidence: expect.arrayContaining([
          'Unity-vs-JS screen visual review is not available',
        ]),
      });
  });

  it('does not treat a missing-Unity compare report as real Unity-vs-JS parity evidence', () => {
    const fixture = createFixture();
    writeMissingUnityCompareReport(fixture);
    fs.writeFileSync(
      path.join(fixture.parityRoot, 'diff-classifications.json'),
      JSON.stringify({
        schemaVersion: 1,
        classifications: {},
      })
    );

    const audit = buildAvatarParityGoalAudit({
      appRoot: fixture.rootDir,
      parityRoot: fixture.parityRoot,
      matrixPath: fixture.matrixPath,
    });

    expect(audit.requirements.find((requirement: { id: number }) => requirement.id === 3))
      .toMatchObject({
        status: 'partial',
        evidence: expect.arrayContaining([
          'compare automation available: npm run avatar:parity:compare',
          'compare failed=1',
        ]),
        missingEvidence: expect.arrayContaining([
          'Unity-vs-JS compare report has missing Unity references: 1',
        ]),
      });
    expect(audit.requirements.find((requirement: { id: number }) => requirement.id === 5))
      .toMatchObject({
        status: 'partial',
        missingEvidence: expect.arrayContaining([
          'Unity-vs-JS screen visual review is not available because the compare report has missing Unity references',
        ]),
      });
    expect(audit.requirements.find((requirement: { id: number }) => requirement.id === 8))
      .toMatchObject({
        status: 'missing',
        missingEvidence: expect.arrayContaining([
          'No real Unity-vs-JS compare report exists, so remaining differences cannot be classified',
        ]),
      });
  });
});
