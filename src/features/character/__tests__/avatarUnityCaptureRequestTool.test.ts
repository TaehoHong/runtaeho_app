const fs = require('fs');
const os = require('os');
const path = require('path');

const {
  buildUnityCaptureRequest,
  writeUnityCaptureRequest,
} = require('../../../../tools/export-avatar-unity-capture-request.cjs');

function createFixture() {
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avatar-unity-capture-request-'));
  const parityRoot = path.join(rootDir, 'artifacts/avatar-js-parity');
  const manifestPath = path.join(parityRoot, 'unity-reference-manifest.json');
  const attemptReportPath = path.join(parityRoot, 'unity-capture-attempt-report.json');
  const unityVerifyReportPath = path.join(parityRoot, 'unity-reference-frames-report.json');
  const outJsonPath = path.join(parityRoot, 'unity-capture-request.json');
  const outMarkdownPath = path.join(parityRoot, 'unity-capture-request.md');

  fs.mkdirSync(parityRoot, { recursive: true });
  fs.writeFileSync(
    manifestPath,
    JSON.stringify({
      schemaVersion: 1,
      frameCount: 1,
      sourceAssets: [
        {
          name: '2D Pixel Unit Maker - SPUM',
          assetStoreUrl: 'https://assetstore.unity.com/packages/2d/characters/2d-pixel-unit-maker-spum-188715',
        },
      ],
      unityReferenceDir: path.join(parityRoot, 'unity'),
      captureContract: {
        sourceOfTruth: 'runtaeho_app CharacterRuntime app-facing behavior',
        unityObject: 'CharactorManager',
        allowedUnityPublicMethods: ['SetSprites', 'SetPoseForSlider', 'SetAnimationNormalizedTime'],
        excludedUnityAreas: ['SPUM Editor windows and menus'],
        renderStabilityRequirement: 'Capture only after SetSprites and pose/time have rendered.',
      },
      frames: [
        {
          id: 'default:IDLE:t0.00',
          relativePath: 'default/IDLE/t0.00.png',
          unityReferencePath: path.join(parityRoot, 'unity/default/IDLE/t0.00.png'),
          jsCandidatePath: path.join(parityRoot, 'js/default/IDLE/t0.00.png'),
          avatar: { id: 'default', label: 'Default avatar', hairColor: null, items: [] },
          motion: 'IDLE',
          normalizedTime: 0,
          renderConfig: {
            canvas: { width: 512, height: 512 },
            backgroundColor: '#FFFFFF',
            position: { x: 0.5, y: 0.5 },
            scale: 2,
            rotation: 0,
          },
          unityPublicMethodCalls: [
            { method: 'SetPoseForSlider', payload: 'IDLE' },
            { method: 'SetAnimationNormalizedTime', payload: '0' },
          ],
        },
      ],
    })
  );
  fs.writeFileSync(
    attemptReportPath,
    JSON.stringify({
      schemaVersion: 1,
      status: 'failed',
      failure: {
        type: 'unity-editor-license-missing',
        message: 'Unity Editor license is not active.',
      },
      manifest: { expectedFrameCount: 1 },
      output: { capturedFrameCount: 0 },
    })
  );
  fs.writeFileSync(
    unityVerifyReportPath,
    JSON.stringify({
      schemaVersion: 1,
      status: 'missing',
      summary: {
        expectedFrames: 1,
        verifiedFrames: 0,
        failedFrames: 1,
      },
      issues: { missing: 1 },
    })
  );

  return {
    manifestPath,
    attemptReportPath,
    unityVerifyReportPath,
    outJsonPath,
    outMarkdownPath,
  };
}

describe('avatar Unity capture request tool', () => {
  it('builds an external capture handoff from the manifest and current blocker reports', () => {
    const fixture = createFixture();

    const request = buildUnityCaptureRequest({
      manifestPath: fixture.manifestPath,
      attemptReportPath: fixture.attemptReportPath,
      unityVerifyReportPath: fixture.unityVerifyReportPath,
      now: () => new Date('2026-07-02T00:00:00.000Z'),
    });

    expect(request).toMatchObject({
      schemaVersion: 1,
      generatedAt: '2026-07-02T00:00:00.000Z',
      status: 'waiting-for-unity-reference-frames',
      summary: {
        expectedFrames: 1,
        capturedFrames: 0,
        verifiedFrames: 0,
        avatars: ['default'],
        motions: ['IDLE'],
        normalizedTimes: [0],
      },
      renderConfig: {
        canvas: { width: 512, height: 512 },
        backgroundColor: '#FFFFFF',
        position: { x: 0.5, y: 0.5 },
        scale: 2,
        rotation: 0,
      },
    });
    expect(request.currentBlockers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'unity-editor-license-missing',
          source: 'unity-capture-attempt-report',
        }),
        expect.objectContaining({
          type: 'unity-reference-frames-missing',
          source: 'unity-reference-frames-report',
        }),
      ])
    );
    expect(request.frames[0]).toMatchObject({
      id: 'default:IDLE:t0.00',
      relativePath: 'default/IDLE/t0.00.png',
      avatarId: 'default',
      motion: 'IDLE',
      normalizedTime: 0,
      hairColor: null,
      requestedParts: [],
      unityPublicMethodCalls: [
        { method: 'SetPoseForSlider', payload: 'IDLE' },
        { method: 'SetAnimationNormalizedTime', payload: '0' },
      ],
    });
    expect(request.unityReferenceAcceptanceChecklist).toEqual([
      expect.objectContaining({
        id: 'app-facing-unity-source',
        required: true,
        evidence: 'manifest-listed CharactorManager public method calls',
      }),
      expect.objectContaining({ id: 'exact-frame-matrix', required: true }),
      expect.objectContaining({ id: 'fixed-canvas-background-transform', required: true }),
      expect.objectContaining({ id: 'default-avatar-included', required: true }),
      expect.objectContaining({ id: 'app-used-motions-only', required: true }),
      expect.objectContaining({ id: 'normalized-time-set', required: true }),
      expect.objectContaining({ id: 'no-spum-editor-preview', required: true }),
      expect.objectContaining({ id: 'valid-nonblank-pngs', required: true }),
      expect.objectContaining({ id: 'reviewable-png-content', required: true }),
      expect.objectContaining({ id: 'exact-output-paths', required: true }),
    ]);
    expect(request.nextCommands.map((command: { command: string }) => command.command)).toEqual([
      'npm run avatar:parity:verify-unity',
      'npm run avatar:parity:compare',
      'npm run avatar:parity:classifications',
      'npm run avatar:parity:audit',
    ]);
  });

  it('writes JSON and Markdown files that list the exact PNG placement contract', () => {
    const fixture = createFixture();

    const result = writeUnityCaptureRequest({
      manifestPath: fixture.manifestPath,
      attemptReportPath: fixture.attemptReportPath,
      unityVerifyReportPath: fixture.unityVerifyReportPath,
      outJsonPath: fixture.outJsonPath,
      outMarkdownPath: fixture.outMarkdownPath,
      now: () => new Date('2026-07-02T00:00:00.000Z'),
    });

    expect(result.summary.expectedFrames).toBe(1);
    expect(fs.existsSync(fixture.outJsonPath)).toBe(true);
    expect(fs.existsSync(fixture.outMarkdownPath)).toBe(true);

    const json = JSON.parse(fs.readFileSync(fixture.outJsonPath, 'utf8'));
    const markdown = fs.readFileSync(fixture.outMarkdownPath, 'utf8');
    expect(json.frames).toHaveLength(1);
    expect(markdown).toContain('# Unity Avatar Reference Capture Request');
    expect(markdown).toContain('unity-editor-license-missing');
    expect(markdown).toContain('default/IDLE/t0.00.png');
    expect(markdown).toContain('npm run avatar:parity:verify-unity');
    expect(markdown).toContain('Do not capture from SPUM Editor preview tooling.');
    expect(markdown).toContain('## Unity Reference Acceptance Checklist');
    expect(markdown).toContain('app-facing-unity-source');
    expect(markdown).toContain('valid-nonblank-pngs');
  });
});
