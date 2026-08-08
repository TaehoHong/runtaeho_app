const fs = require('fs');
const os = require('os');
const path = require('path');

const {
  buildShareExportDeviceCaptureRequest,
  writeShareExportDeviceCaptureRequest,
} = require('../../../../tools/export-avatar-share-export-device-capture-request.cjs');

function createFixture() {
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avatar-share-device-request-'));
  const parityRoot = path.join(rootDir, 'artifacts/avatar-js-parity');
  const deviceReportPath = path.join(parityRoot, 'share-export-device-capture-report.json');
  const fixtureReportPath = path.join(parityRoot, 'share-export-fixture-report.json');
  const outJsonPath = path.join(parityRoot, 'share-export-device-capture-request.json');
  const outMarkdownPath = path.join(parityRoot, 'share-export-device-capture-request.md');

  fs.mkdirSync(parityRoot, { recursive: true });
  fs.writeFileSync(
    deviceReportPath,
    JSON.stringify({
      schemaVersion: 1,
      status: 'missing',
      captures: [
        {
          platform: 'ios',
          status: 'missing',
          path: path.join(parityRoot, 'share-export-device-ios.png'),
          issue: 'capture PNG missing',
        },
        {
          platform: 'android',
          status: 'missing',
          path: path.join(parityRoot, 'share-export-device-android.png'),
          issue: 'capture PNG missing',
        },
      ],
      environments: {
        android: {
          available: false,
          deviceCount: 0,
          commandLine: 'adb devices -l',
          exitCode: 1,
          stderr: 'adb daemon unavailable',
        },
        ios: {
          available: false,
          bootedDeviceCount: 0,
          commandLine: 'xcrun simctl list devices booted --json',
          exitCode: 1,
          stderr: 'CoreSimulatorService unavailable',
        },
      },
      missingEvidence: [
        'actual iOS or Android share export capture screenshot is missing',
        'no connected Android device or emulator available for share export capture',
        'no booted iOS simulator available for share export capture',
      ],
      summary: {
        actualCaptureVerified: false,
        verifiedPlatforms: [],
        failedCaptures: 0,
      },
    })
  );
  fs.writeFileSync(
    fixtureReportPath,
    JSON.stringify({
      schemaVersion: 1,
      outPngPath: path.join(parityRoot, 'share-export-fixture.png'),
      checks: {
        characterVisible: { passed: true, drawnPixels: 62509 },
        overlayVisible: { passed: true, nonBackgroundPixels: 597405 },
        noCharacterClipping: { passed: true, clippedPixels: 0 },
        zOrderDocumented: { passed: true, layers: ['background', 'js-avatar', 'map-overlay'] },
        zOrderActualDrawOrder: {
          passed: true,
          drawnLayerOrder: ['background', 'js-avatar', 'map-overlay', 'text-overlay', 'watermark'],
        },
      },
      summary: { failed: 0 },
      limitation: 'fixture only',
    })
  );

  return {
    parityRoot,
    deviceReportPath,
    fixtureReportPath,
    outJsonPath,
    outMarkdownPath,
  };
}

describe('avatar share export device capture request tool', () => {
  it('builds a handoff for the missing actual iOS/Android share export capture', () => {
    const fixture = createFixture();

    const request = buildShareExportDeviceCaptureRequest({
      parityRoot: fixture.parityRoot,
      deviceReportPath: fixture.deviceReportPath,
      fixtureReportPath: fixture.fixtureReportPath,
      now: () => new Date('2026-07-02T00:00:00.000Z'),
    });

    expect(request).toMatchObject({
      schemaVersion: 1,
      generatedAt: '2026-07-02T00:00:00.000Z',
      status: 'waiting-for-device-capture',
      summary: {
        actualCaptureVerified: false,
        acceptedPlatforms: ['ios', 'android'],
        verifiedPlatforms: [],
        fixtureFailedChecks: 0,
      },
    });
    expect(request.requiredCaptures).toEqual([
      expect.objectContaining({
        platform: 'ios',
        outputPath: path.join(fixture.parityRoot, 'share-export-device-ios.png'),
        required: false,
      }),
      expect.objectContaining({
        platform: 'android',
        outputPath: path.join(fixture.parityRoot, 'share-export-device-android.png'),
        required: false,
      }),
    ]);
    expect(request.currentBlockers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: 'actual-share-export-device-capture-missing' }),
        expect.objectContaining({ type: 'android-device-unavailable' }),
        expect.objectContaining({ type: 'ios-simulator-unavailable' }),
      ])
    );
    expect(request.fixtureEvidence).toMatchObject({
      characterVisible: true,
      overlayVisible: true,
      noCharacterClipping: true,
      zOrderDocumented: true,
      zOrderActualDrawOrder: true,
    });
    expect(request.captureAcceptanceChecklist).toEqual([
      expect.objectContaining({
        id: 'actual-view-shot-source',
        required: true,
        evidence: 'react-native-view-shot app export capture',
      }),
      expect.objectContaining({ id: 'character-visible', required: true }),
      expect.objectContaining({ id: 'background-visible', required: true }),
      expect.objectContaining({ id: 'text-visible', required: true }),
      expect.objectContaining({ id: 'map-overlay-visible', required: true }),
      expect.objectContaining({ id: 'nonblank-png', required: true }),
      expect.objectContaining({ id: 'reviewable-png-content', required: true }),
      expect.objectContaining({ id: 'no-clipping', required: true }),
      expect.objectContaining({ id: 'z-order-correct', required: true }),
    ]);
    expect(request.nextCommands.map((command: { command: string }) => command.command)).toEqual([
      'npm run avatar:parity:share-export-device',
      'npm run avatar:parity:review-bundle',
      'npm run avatar:parity:audit',
    ]);
  });

  it('writes JSON and Markdown files with exact capture filenames and validation commands', () => {
    const fixture = createFixture();

    const request = writeShareExportDeviceCaptureRequest({
      parityRoot: fixture.parityRoot,
      deviceReportPath: fixture.deviceReportPath,
      fixtureReportPath: fixture.fixtureReportPath,
      outJsonPath: fixture.outJsonPath,
      outMarkdownPath: fixture.outMarkdownPath,
      now: () => new Date('2026-07-02T00:00:00.000Z'),
    });

    expect(request.summary.actualCaptureVerified).toBe(false);
    expect(fs.existsSync(fixture.outJsonPath)).toBe(true);
    expect(fs.existsSync(fixture.outMarkdownPath)).toBe(true);

    const json = JSON.parse(fs.readFileSync(fixture.outJsonPath, 'utf8'));
    const markdown = fs.readFileSync(fixture.outMarkdownPath, 'utf8');
    expect(json.requiredCaptures).toHaveLength(2);
    expect(markdown).toContain('# Share Export Device Capture Request');
    expect(markdown).toContain('share-export-device-ios.png');
    expect(markdown).toContain('share-export-device-android.png');
    expect(markdown).toContain('react-native-view-shot');
    expect(markdown).toContain('actual-view-shot-source');
    expect(markdown).toContain('character-visible');
    expect(markdown).toContain('map-overlay-visible');
    expect(markdown).toContain('z-order-correct');
    expect(markdown).toContain('npm run avatar:parity:share-export-device');
  });
});
