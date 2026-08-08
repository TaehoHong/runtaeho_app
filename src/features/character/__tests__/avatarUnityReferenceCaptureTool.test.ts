const path = require('path');
const fs = require('fs');
const os = require('os');

const {
  buildUnityCommand,
  classifyUnityCaptureFailure,
  getEditorScriptSource,
  getRuntimeScriptSource,
  parseArgs,
  runUnityCapture,
} = require('../../../../tools/capture-avatar-unity-reference-frames.cjs');

describe('avatar Unity reference capture tool', () => {
  it('builds a Unity batch command that runs the app-facing capture bootstrap', () => {
    const unityProject = path.join('/tmp', 'RunTaehoUnity');
    const manifestPath = path.join('/tmp', 'unity-reference-manifest.json');
    const outDir = path.join('/tmp', 'unity-frames');
    const logPath = path.join('/tmp', 'unity-capture.log');
    const unityBinary = path.join('/Applications', 'Unity', 'Unity.app', 'Contents', 'MacOS', 'Unity');

    const command = buildUnityCommand({
      unityProject,
      manifestPath,
      outDir,
      logPath,
      unityBinary,
    });

    expect(command.unityBinary).toBe(unityBinary);
    expect(command.args).toEqual([
      '-batchmode',
      '-projectPath',
      unityProject,
      '-executeMethod',
      'AvatarParityCaptureEditorBootstrap.Run',
      '-logFile',
      logPath,
      '-avatarParityManifest',
      manifestPath,
      '-avatarParityOut',
      outDir,
    ]);
    expect(command.args).not.toContain('-quit');
  });

  it('limits Unity capture to public app-facing CharactorManager calls', () => {
    const runtimeSource = getRuntimeScriptSource();
    const editorSource = getEditorScriptSource();

    expect(runtimeSource).toContain('"SetSprites"');
    expect(runtimeSource).toContain('"SetCharacterPosition"');
    expect(runtimeSource).toContain('"SetCharacterScale"');
    expect(runtimeSource).toContain('"SetCharacterRotation"');
    expect(runtimeSource).toContain('"SetCharacterVisible"');
    expect(runtimeSource).toContain('"SetPoseForSlider"');
    expect(runtimeSource).toContain('"SetAnimationNormalizedTime"');
    expect(runtimeSource).toContain('Blocked non app-facing Unity method');
    expect(runtimeSource).toContain('manager.SendMessage(method, payload, SendMessageOptions.RequireReceiver)');
    expect(runtimeSource).toContain('Camera.main');

    expect(`${runtimeSource}\n${editorSource}`).not.toMatch(
      /SPUM_Prefabs|SPUM_MatchingList|MatchingElement|EditorWindow/
    );
  });

  it('parses capture options without requiring SPUM editor configuration', () => {
    const options = parseArgs([
      'node',
      'capture',
      '--manifest',
      '/tmp/manifest.json',
      '--out-dir',
      '/tmp/unity',
      '--log',
      '/tmp/unity.log',
      '--unity-project',
      '/tmp/project',
      '--unity',
      '/tmp/Unity',
      '--clean',
      '--dry-run',
    ]);

    expect(options).toMatchObject({
      manifestPath: '/tmp/manifest.json',
      outDir: '/tmp/unity',
      logPath: '/tmp/unity.log',
      unityProject: '/tmp/project',
      unityBinary: '/tmp/Unity',
      clean: true,
      dryRun: true,
    });
  });

  it('classifies Unity licensing failures from the batchmode log', () => {
    expect(
      classifyUnityCaptureFailure({
        errorMessage: 'Unity exited with status 1. See log: /tmp/unity.log',
        logText: 'No valid Unity Editor license found. Please activate your license.',
      })
    ).toMatchObject({
      type: 'unity-editor-license-missing',
      message: expect.stringContaining('Unity Editor license'),
    });
  });

  it('writes an attempt report when Unity exits before reference frames are captured', () => {
    const logSpy = jest.spyOn(console, 'log').mockImplementation(() => undefined);
    const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avatar-unity-capture-'));
    const unityProject = path.join(rootDir, 'RunTaehoUnity');
    const unityBinary = path.join(rootDir, 'bin', 'Unity');
    const manifestPath = path.join(rootDir, 'manifest.json');
    const outDir = path.join(rootDir, 'unity');
    const logPath = path.join(rootDir, 'unity.log');
    const attemptReportPath = path.join(rootDir, 'unity-capture-attempt-report.json');

    fs.mkdirSync(path.join(unityProject, 'ProjectSettings'), { recursive: true });
    fs.writeFileSync(path.join(unityProject, 'ProjectSettings', 'ProjectVersion.txt'), 'm_EditorVersion: 6000.0.31f1\n');
    fs.mkdirSync(path.dirname(unityBinary), { recursive: true });
    fs.writeFileSync(unityBinary, '');
    fs.writeFileSync(
      manifestPath,
      JSON.stringify({
        frameCount: 1,
        frames: [{ id: 'default:IDLE:t0.00' }],
      })
    );

    expect(() =>
      runUnityCapture({
        manifestPath,
        outDir,
        logPath,
        attemptReportPath,
        unityProject,
        unityBinary,
        now: () => new Date('2026-07-02T00:00:00.000Z'),
        spawnUnity: () => {
          fs.writeFileSync(logPath, 'No valid Unity Editor license found.');
          return { status: 1 };
        },
      })
    ).toThrow('Unity exited with status 1');

    expect(JSON.parse(fs.readFileSync(attemptReportPath, 'utf8'))).toMatchObject({
      schemaVersion: 1,
      generatedAt: '2026-07-02T00:00:00.000Z',
      status: 'failed',
      failure: {
        type: 'unity-editor-license-missing',
      },
      manifest: {
        path: manifestPath,
        expectedFrameCount: 1,
      },
      output: {
        outDir,
        capturedFrameCount: 0,
      },
    });
    logSpy.mockRestore();
  });
});
