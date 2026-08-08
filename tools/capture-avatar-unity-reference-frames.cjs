#!/usr/bin/env node

/* eslint-disable no-console */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const APP_ROOT = path.resolve(__dirname, '..');
const WORKSPACE_ROOT = path.resolve(APP_ROOT, '..');
const DEFAULT_PARITY_ROOT = path.join(APP_ROOT, 'artifacts', 'avatar-js-parity');
const DEFAULT_MANIFEST_PATH = path.join(DEFAULT_PARITY_ROOT, 'unity-reference-manifest.json');
const DEFAULT_OUT_DIR = path.join(DEFAULT_PARITY_ROOT, 'unity');
const DEFAULT_LOG_PATH = path.join(DEFAULT_PARITY_ROOT, 'unity-capture.log');
const DEFAULT_ATTEMPT_REPORT_PATH = path.join(
  DEFAULT_PARITY_ROOT,
  'unity-capture-attempt-report.json'
);
const DEFAULT_UNITY_PROJECT = path.join(WORKSPACE_ROOT, 'unity', 'RunTaehoUnity');
const RUNTIME_SCRIPT_RELATIVE_PATH = path.join('Assets', 'AvatarParityCaptureRuntime.cs');
const EDITOR_SCRIPT_RELATIVE_PATH = path.join(
  'Assets',
  'Editor',
  'AvatarParityCaptureEditorBootstrap.cs'
);

function parseArgs(argv) {
  const options = {
    manifestPath: DEFAULT_MANIFEST_PATH,
    outDir: DEFAULT_OUT_DIR,
    logPath: DEFAULT_LOG_PATH,
    attemptReportPath: DEFAULT_ATTEMPT_REPORT_PATH,
    unityProject: DEFAULT_UNITY_PROJECT,
    unityBinary: null,
    clean: false,
    dryRun: false,
    keepScripts: false,
    writeScriptsOnly: false,
    help: false,
  };

  for (let index = 2; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--manifest') {
      options.manifestPath = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--out-dir') {
      options.outDir = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--log') {
      options.logPath = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--attempt-report') {
      options.attemptReportPath = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--unity-project') {
      options.unityProject = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--unity') {
      options.unityBinary = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--clean') {
      options.clean = true;
      continue;
    }
    if (arg === '--dry-run') {
      options.dryRun = true;
      continue;
    }
    if (arg === '--keep-scripts') {
      options.keepScripts = true;
      continue;
    }
    if (arg === '--write-scripts-only') {
      options.writeScriptsOnly = true;
      continue;
    }
    if (arg === '--help' || arg === '-h') {
      options.help = true;
      continue;
    }
    throw new Error(`Unknown argument: ${arg}`);
  }

  return options;
}

function printHelp() {
  console.log(`Usage:
  node ./tools/capture-avatar-unity-reference-frames.cjs [options]

Options:
  --manifest <path>       Unity reference manifest. Default: artifacts/avatar-js-parity/unity-reference-manifest.json
  --out-dir <path>        Unity reference PNG output root. Default: artifacts/avatar-js-parity/unity
  --log <path>            Unity batchmode log path.
  --attempt-report <path> Unity capture attempt JSON report path.
  --unity-project <path>  Unity project path. Default: ../unity/RunTaehoUnity
  --unity <path>          Unity executable path. Default: inferred from ProjectVersion.txt
  --clean                 Remove output directory before capture.
  --dry-run               Print the Unity command without launching Unity.
  --keep-scripts          Keep injected Unity capture scripts after Unity exits.
  --write-scripts-only    Write injected scripts and exit without launching Unity.
`);
}

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function assertExists(filePath, label) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`${label} not found: ${filePath}`);
  }
}

function readJsonIfExists(filePath) {
  if (!fs.existsSync(filePath)) {
    return null;
  }
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function readTextIfExists(filePath) {
  if (!fs.existsSync(filePath)) {
    return '';
  }
  return fs.readFileSync(filePath, 'utf8');
}

function tailText(value, maxLength = 4000) {
  const text = String(value ?? '');
  return text.length > maxLength ? text.slice(text.length - maxLength) : text;
}

function readUnityVersion(projectPath) {
  const versionPath = path.join(projectPath, 'ProjectSettings', 'ProjectVersion.txt');
  const content = fs.readFileSync(versionPath, 'utf8');
  const match = /^m_EditorVersion:\s*(.+)$/m.exec(content);
  if (!match) {
    throw new Error(`Could not read m_EditorVersion from ${versionPath}`);
  }
  return match[1].trim();
}

function inferUnityBinary(projectPath) {
  if (process.env.UNITY_EDITOR) {
    return process.env.UNITY_EDITOR;
  }

  return path.join(
    '/Applications',
    'Unity',
    'Hub',
    'Editor',
    readUnityVersion(projectPath),
    'Unity.app',
    'Contents',
    'MacOS',
    'Unity'
  );
}

function shellQuote(value) {
  return `'${String(value).replace(/'/g, `'\\''`)}'`;
}

function buildUnityArgs(options) {
  return [
    '-batchmode',
    '-projectPath',
    options.unityProject,
    '-executeMethod',
    'AvatarParityCaptureEditorBootstrap.Run',
    '-logFile',
    options.logPath,
    '-avatarParityManifest',
    options.manifestPath,
    '-avatarParityOut',
    options.outDir,
  ];
}

function buildUnityCommand(options) {
  const unityBinary = options.unityBinary ?? inferUnityBinary(options.unityProject);
  return {
    unityBinary,
    args: buildUnityArgs({ ...options, unityBinary }),
  };
}

function classifyUnityCaptureFailure({ errorMessage = '', logText = '' } = {}) {
  const combined = `${errorMessage}\n${logText}`;
  if (/No valid Unity Editor license|No valid Unity license|license.*not.*active/i.test(combined)) {
    return {
      type: 'unity-editor-license-missing',
      message: 'Unity Editor license is not active; activate the local Unity Editor license and rerun npm run avatar:parity:capture-unity.',
    };
  }

  return {
    type: 'unity-capture-failed',
    message: 'Unity batchmode capture failed before all reference frames were produced.',
  };
}

function countCapturedPngs(dirPath) {
  if (!fs.existsSync(dirPath)) {
    return 0;
  }

  let count = 0;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const entryPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      count += countCapturedPngs(entryPath);
    } else if (entry.isFile() && entry.name.endsWith('.png')) {
      count += 1;
    }
  }
  return count;
}

function writeCaptureAttemptReport({
  options,
  commandForDisplay,
  status,
  failure = null,
  now = () => new Date(),
}) {
  const manifest = readJsonIfExists(options.manifestPath);
  const report = {
    schemaVersion: 1,
    generatedAt: now().toISOString(),
    status,
    command: commandForDisplay,
    unity: {
      project: options.unityProject,
      binary: options.unityBinary,
      logPath: options.logPath,
    },
    manifest: {
      path: options.manifestPath,
      expectedFrameCount: manifest?.frameCount ?? manifest?.frames?.length ?? 0,
    },
    output: {
      outDir: options.outDir,
      capturedFrameCount: countCapturedPngs(options.outDir),
    },
    ...(failure ? { failure } : {}),
  };

  ensureDir(path.dirname(options.attemptReportPath));
  fs.writeFileSync(options.attemptReportPath, `${JSON.stringify(report, null, 2)}\n`);
  return report;
}

function getRuntimeScriptSource() {
  return String.raw`// Generated by runtaeho_app/tools/capture-avatar-unity-reference-frames.cjs.
// Temporary play-mode capture runner. Do not commit into the Unity project.
using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Reflection;
using UnityEngine;

public sealed class AvatarParityCaptureRuntime : MonoBehaviour
{
    [Serializable]
    private sealed class Manifest
    {
        public int schemaVersion;
        public string unityReferenceDir;
        public Frame[] frames;
    }

    [Serializable]
    private sealed class Frame
    {
        public string id;
        public string relativePath;
        public string motion;
        public float normalizedTime;
        public RenderConfig renderConfig;
        public UnityCall[] unityPublicMethodCalls;
    }

    [Serializable]
    private sealed class RenderConfig
    {
        public CanvasConfig canvas;
        public string backgroundColor;
    }

    [Serializable]
    private sealed class CanvasConfig
    {
        public int width;
        public int height;
    }

    [Serializable]
    private sealed class UnityCall
    {
        public string method;
        public string payload;
    }

    [Serializable]
    private sealed class CaptureReport
    {
        public string generatedAt;
        public string manifestPath;
        public string outDir;
        public int frameCount;
        public List<FrameReport> frames = new List<FrameReport>();
    }

    [Serializable]
    private sealed class FrameReport
    {
        public string id;
        public string relativePath;
        public string outputPath;
        public string motion;
        public float normalizedTime;
    }

    private static readonly HashSet<string> AllowedMethods = new HashSet<string>
    {
        "SetSprites",
        "SetCharacterPosition",
        "SetCharacterScale",
        "SetCharacterRotation",
        "SetCharacterVisible",
        "SetPoseForSlider",
        "SetAnimationNormalizedTime",
    };

    private CharactorManager manager;
    private Camera captureCamera;
    private Manifest manifest;
    private string manifestPath;
    private string outDir;
    private bool hasFailure;

    private IEnumerator Start()
    {
        manifestPath = GetArg("-avatarParityManifest");
        outDir = GetArg("-avatarParityOut");
        if (string.IsNullOrEmpty(manifestPath) || string.IsNullOrEmpty(outDir))
        {
            FinishWithError("Missing -avatarParityManifest or -avatarParityOut.");
            yield break;
        }

        manifest = JsonUtility.FromJson<Manifest>(File.ReadAllText(manifestPath));
        if (manifest == null || manifest.frames == null || manifest.frames.Length == 0)
        {
            FinishWithError("Unity reference manifest is empty.");
            yield break;
        }

        manager = FindFirstObjectByType<CharactorManager>();
        captureCamera = Camera.main;
        if (manager == null || captureCamera == null)
        {
            FinishWithError("CharactorManager or Main Camera not found.");
            yield break;
        }

        Directory.CreateDirectory(outDir);
        yield return WaitForCharacterReady();
        if (hasFailure)
        {
            yield break;
        }

        CaptureReport report = new CaptureReport
        {
            generatedAt = DateTime.UtcNow.ToString("O", CultureInfo.InvariantCulture),
            manifestPath = manifestPath,
            outDir = outDir,
        };

        string currentAvatarId = null;
        foreach (Frame frame in manifest.frames)
        {
            string avatarId = frame.id.Split(':')[0];
            bool avatarChanged = currentAvatarId != avatarId;
            currentAvatarId = avatarId;

            foreach (UnityCall call in frame.unityPublicMethodCalls ?? Array.Empty<UnityCall>())
            {
                if (!AllowedMethods.Contains(call.method))
                {
                    FinishWithError("Blocked non app-facing Unity method: " + call.method);
                    yield break;
                }

                if (call.method == "SetSprites" && !avatarChanged)
                {
                    continue;
                }

                CallManager(call.method, call.payload);

                if (call.method == "SetSprites")
                {
                    yield return WaitForAvatarRenderStability();
                }
            }

            yield return new WaitForEndOfFrame();
            yield return null;

            string outputPath = Path.Combine(outDir, frame.relativePath);
            Directory.CreateDirectory(Path.GetDirectoryName(outputPath));
            CaptureCamera(frame, outputPath);

            report.frames.Add(new FrameReport
            {
                id = frame.id,
                relativePath = frame.relativePath,
                outputPath = outputPath,
                motion = frame.motion,
                normalizedTime = frame.normalizedTime,
            });
        }

        report.frameCount = report.frames.Count;
        File.WriteAllText(Path.Combine(outDir, "unity-capture-report.json"), JsonUtility.ToJson(report, true));
        Debug.Log("[avatar-parity-unity] captured=" + report.frameCount);
        Finish(0);
    }

    private IEnumerator WaitForCharacterReady()
    {
        FieldInfo readyField = typeof(CharactorManager).GetField("isInitialized", BindingFlags.Instance | BindingFlags.NonPublic);
        float deadline = Time.realtimeSinceStartup + 10f;
        while (Time.realtimeSinceStartup < deadline)
        {
            if (readyField != null && (bool)readyField.GetValue(manager))
            {
                yield break;
            }
            yield return null;
        }

        FinishWithError("CharactorManager did not become ready.");
    }

    private IEnumerator WaitForAvatarRenderStability()
    {
        float deadline = Time.realtimeSinceStartup + 8f;
        while (Time.realtimeSinceStartup < deadline)
        {
            yield return null;
        }
    }

    private void CallManager(string method, string payload)
    {
        Debug.Log("[avatar-parity-unity] " + method + "(" + payload + ")");
        manager.SendMessage(method, payload, SendMessageOptions.RequireReceiver);
    }

    private void CaptureCamera(Frame frame, string outputPath)
    {
        int width = frame.renderConfig.canvas.width;
        int height = frame.renderConfig.canvas.height;
        RenderTexture renderTexture = new RenderTexture(width, height, 32, RenderTextureFormat.ARGB32);
        renderTexture.antiAliasing = 2;
        RenderTexture originalTarget = captureCamera.targetTexture;
        CameraClearFlags originalClearFlags = captureCamera.clearFlags;
        Color originalBackground = captureCamera.backgroundColor;
        RenderTexture originalActive = RenderTexture.active;

        try
        {
            Color background;
            if (!ColorUtility.TryParseHtmlString(frame.renderConfig.backgroundColor, out background))
            {
                background = Color.white;
            }
            captureCamera.clearFlags = CameraClearFlags.SolidColor;
            captureCamera.backgroundColor = background;
            captureCamera.targetTexture = renderTexture;
            captureCamera.Render();

            Texture2D texture = new Texture2D(width, height, TextureFormat.ARGB32, false);
            RenderTexture.active = renderTexture;
            texture.ReadPixels(new Rect(0, 0, width, height), 0, 0);
            texture.Apply();
            File.WriteAllBytes(outputPath, texture.EncodeToPNG());
            Destroy(texture);
        }
        finally
        {
            captureCamera.targetTexture = originalTarget;
            captureCamera.clearFlags = originalClearFlags;
            captureCamera.backgroundColor = originalBackground;
            RenderTexture.active = originalActive;
            renderTexture.Release();
            Destroy(renderTexture);
        }
    }

    private static string GetArg(string name)
    {
        string[] args = Environment.GetCommandLineArgs();
        for (int index = 0; index < args.Length - 1; index += 1)
        {
            if (args[index] == name)
            {
                return args[index + 1];
            }
        }
        return null;
    }

    private void FinishWithError(string message)
    {
        hasFailure = true;
        Debug.LogError("[avatar-parity-unity] " + message);
        Finish(1);
    }

    private static void Finish(int exitCode)
    {
#if UNITY_EDITOR
        UnityEditor.EditorApplication.Exit(exitCode);
#else
        Application.Quit(exitCode);
#endif
    }
}
`;
}

function getEditorScriptSource() {
  return String.raw`// Generated by runtaeho_app/tools/capture-avatar-unity-reference-frames.cjs.
// Temporary editor bootstrap. Do not commit into the Unity project.
#if UNITY_EDITOR
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;

public static class AvatarParityCaptureEditorBootstrap
{
    private const string ScenePath = "Assets/01.Scenes/SampleScene.unity";

    public static void Run()
    {
        EditorSceneManager.OpenScene(ScenePath, OpenSceneMode.Single);
        GameObject runner = new GameObject("AvatarParityCaptureRuntime");
        runner.AddComponent<AvatarParityCaptureRuntime>();
        EditorApplication.EnterPlaymode();
    }
}
#endif
`;
}

function writeInjectedScripts(options) {
  const runtimeScriptPath = path.join(options.unityProject, RUNTIME_SCRIPT_RELATIVE_PATH);
  const editorScriptPath = path.join(options.unityProject, EDITOR_SCRIPT_RELATIVE_PATH);
  ensureDir(path.dirname(runtimeScriptPath));
  ensureDir(path.dirname(editorScriptPath));
  fs.writeFileSync(runtimeScriptPath, getRuntimeScriptSource());
  fs.writeFileSync(editorScriptPath, getEditorScriptSource());
  return { runtimeScriptPath, editorScriptPath };
}

function cleanupInjectedScripts(options) {
  for (const relativePath of [RUNTIME_SCRIPT_RELATIVE_PATH, EDITOR_SCRIPT_RELATIVE_PATH]) {
    const filePath = path.join(options.unityProject, relativePath);
    fs.rmSync(filePath, { force: true });
    fs.rmSync(`${filePath}.meta`, { force: true });
  }
}

function runUnityCapture(options) {
  options.unityBinary = options.unityBinary ?? inferUnityBinary(options.unityProject);
  assertExists(options.manifestPath, 'Unity reference manifest');
  assertExists(options.unityProject, 'Unity project');
  assertExists(options.unityBinary, 'Unity executable');

  const command = buildUnityCommand(options);
  const commandForDisplay = [command.unityBinary, ...command.args].map(shellQuote).join(' ');

  const now = options.now ?? (() => new Date());
  const spawnUnity = options.spawnUnity ?? ((unityBinary, args) =>
    spawnSync(unityBinary, args, {
      cwd: options.unityProject,
      stdio: 'inherit',
      env: process.env,
    })
  );

  if (options.dryRun) {
    console.log(commandForDisplay);
    return;
  }

  if (options.clean) {
    fs.rmSync(options.outDir, { recursive: true, force: true });
  }
  ensureDir(options.outDir);
  ensureDir(path.dirname(options.logPath));
  writeInjectedScripts(options);

  if (options.writeScriptsOnly) {
    console.log('[avatar-parity-unity] wrote injected scripts');
    return;
  }

  try {
    console.log(`[avatar-parity-unity] command=${commandForDisplay}`);
    const result = spawnUnity(command.unityBinary, command.args);

    if (result.error) {
      const failure = {
        ...classifyUnityCaptureFailure({ errorMessage: result.error.message }),
        errorMessage: result.error.message,
        logTail: tailText(readTextIfExists(options.logPath)),
      };
      writeCaptureAttemptReport({
        options,
        commandForDisplay,
        status: 'failed',
        failure,
        now,
      });
      throw result.error;
    }
    if (result.status !== 0) {
      const errorMessage = `Unity exited with status ${result.status}. See log: ${options.logPath}`;
      const logText = readTextIfExists(options.logPath);
      const failure = {
        ...classifyUnityCaptureFailure({ errorMessage, logText }),
        exitCode: result.status,
        errorMessage,
        logTail: tailText(logText),
      };
      writeCaptureAttemptReport({
        options,
        commandForDisplay,
        status: 'failed',
        failure,
        now,
      });
      throw new Error(errorMessage);
    }
    writeCaptureAttemptReport({
      options,
      commandForDisplay,
      status: 'succeeded',
      now,
    });
  } finally {
    if (!options.keepScripts) {
      cleanupInjectedScripts(options);
    }
  }
}

function main() {
  const options = parseArgs(process.argv);
  if (options.help) {
    printHelp();
    return;
  }
  runUnityCapture(options);
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(`[avatar-parity-unity] ${error.message}`);
    process.exit(1);
  }
}

module.exports = {
  buildUnityCommand,
  classifyUnityCaptureFailure,
  getEditorScriptSource,
  getRuntimeScriptSource,
  parseArgs,
  runUnityCapture,
};
