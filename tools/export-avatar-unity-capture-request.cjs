#!/usr/bin/env node

/* eslint-disable no-console */

const fs = require('fs');
const path = require('path');

const APP_ROOT = path.resolve(__dirname, '..');
const DEFAULT_PARITY_ROOT = path.join(APP_ROOT, 'artifacts', 'avatar-js-parity');
const DEFAULT_MANIFEST_PATH = path.join(DEFAULT_PARITY_ROOT, 'unity-reference-manifest.json');
const DEFAULT_ATTEMPT_REPORT_PATH = path.join(
  DEFAULT_PARITY_ROOT,
  'unity-capture-attempt-report.json'
);
const DEFAULT_UNITY_VERIFY_REPORT_PATH = path.join(
  DEFAULT_PARITY_ROOT,
  'unity-reference-frames-report.json'
);
const DEFAULT_OUT_JSON_PATH = path.join(DEFAULT_PARITY_ROOT, 'unity-capture-request.json');
const DEFAULT_OUT_MARKDOWN_PATH = path.join(DEFAULT_PARITY_ROOT, 'unity-capture-request.md');

function parseArgs(argv) {
  const options = {
    manifestPath: DEFAULT_MANIFEST_PATH,
    attemptReportPath: DEFAULT_ATTEMPT_REPORT_PATH,
    unityVerifyReportPath: DEFAULT_UNITY_VERIFY_REPORT_PATH,
    outJsonPath: DEFAULT_OUT_JSON_PATH,
    outMarkdownPath: DEFAULT_OUT_MARKDOWN_PATH,
    help: false,
  };

  for (let index = 2; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--manifest') {
      options.manifestPath = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--attempt-report') {
      options.attemptReportPath = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--unity-report') {
      options.unityVerifyReportPath = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--out-json') {
      options.outJsonPath = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--out-md') {
      options.outMarkdownPath = path.resolve(argv[index + 1]);
      index += 1;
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
  node ./tools/export-avatar-unity-capture-request.cjs [options]

Options:
  --manifest <path>        Unity reference manifest.
  --attempt-report <path>  Unity capture attempt report.
  --unity-report <path>    Unity reference frame verification report.
  --out-json <path>        Output JSON handoff path.
  --out-md <path>          Output Markdown handoff path.
`);
}

function readRequiredJson(filePath, label) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`${label} not found: ${filePath}`);
  }
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function readJsonIfExists(filePath) {
  if (!filePath || !fs.existsSync(filePath)) {
    return null;
  }
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function normalizeFilePath(filePath) {
  return String(filePath ?? '').split(path.sep).join('/');
}

function unique(values) {
  return [...new Set(values.filter((value) => value !== undefined && value !== null))];
}

function itemPartName(item) {
  return item?.itemType?.name ?? item?.part ?? item?.type ?? null;
}

function buildFrameRequest(frame) {
  const items = frame.avatar?.items ?? [];
  return {
    id: frame.id,
    relativePath: normalizeFilePath(frame.relativePath),
    unityReferencePath: normalizeFilePath(frame.unityReferencePath),
    jsCandidatePath: normalizeFilePath(frame.jsCandidatePath),
    avatarId: frame.avatar?.id ?? null,
    avatarLabel: frame.avatar?.label ?? frame.avatar?.id ?? null,
    motion: frame.motion,
    normalizedTime: frame.normalizedTime,
    hairColor: frame.avatar?.hairColor ?? null,
    requestedParts: items.map(itemPartName).filter(Boolean),
    requestedItemNames: items.map((item) => item.name).filter(Boolean),
    renderConfig: frame.renderConfig,
    unityPublicMethodCalls: frame.unityPublicMethodCalls ?? [],
  };
}

function buildCurrentBlockers({ attemptReport, unityVerifyReport }) {
  const blockers = [];

  if (attemptReport?.status === 'failed') {
    blockers.push({
      type: attemptReport.failure?.type ?? 'unity-capture-failed',
      source: 'unity-capture-attempt-report',
      message: attemptReport.failure?.message ?? 'Unity capture failed before reference frames were produced.',
      expectedFrames: attemptReport.manifest?.expectedFrameCount ?? null,
      capturedFrames: attemptReport.output?.capturedFrameCount ?? null,
    });
  }

  if (!unityVerifyReport) {
    blockers.push({
      type: 'unity-reference-frames-report-missing',
      source: 'unity-reference-frames-report',
      message: 'Unity reference frame verification has not been run yet.',
    });
  } else if (unityVerifyReport.status !== 'complete') {
    const summary = unityVerifyReport.summary ?? {};
    blockers.push({
      type: 'unity-reference-frames-missing',
      source: 'unity-reference-frames-report',
      message:
        `Unity reference verification status is ${unityVerifyReport.status}; `
        + `verified=${summary.verifiedFrames ?? 0}/${summary.expectedFrames ?? 0}.`,
      expectedFrames: summary.expectedFrames ?? null,
      verifiedFrames: summary.verifiedFrames ?? null,
      failedFrames: summary.failedFrames ?? null,
      issues: unityVerifyReport.issues ?? {},
    });
  }

  return blockers;
}

function buildUnityReferenceAcceptanceChecklist() {
  return [
    {
      id: 'app-facing-unity-source',
      required: true,
      evidence: 'manifest-listed CharactorManager public method calls',
      description: 'Capture must use the app-facing Unity runtime methods, not editor preview state.',
    },
    {
      id: 'exact-frame-matrix',
      required: true,
      evidence: 'default avatar x 5 motions x 5 normalized times',
      description: 'Capture every manifest-listed frame without adding or dropping cases.',
    },
    {
      id: 'fixed-canvas-background-transform',
      required: true,
      evidence: 'same canvas, background, position, scale, and rotation for every frame',
      description: 'All frames must use the renderConfig values from the manifest.',
    },
    {
      id: 'default-avatar-included',
      required: true,
      evidence: 'default avatar frame group',
      description: 'The default avatar must be captured for all motions and normalized times.',
    },
    {
      id: 'app-used-motions-only',
      required: true,
      evidence: 'IDLE, MOVE, ATTACK, DAMAGED, DEATH',
      description: 'Capture the app-used migration motions only.',
    },
    {
      id: 'normalized-time-set',
      required: true,
      evidence: '0, 0.25, 0.5, 0.75, 1',
      description: 'Each avatar/motion group must include all required normalized times.',
    },
    {
      id: 'no-spum-editor-preview',
      required: true,
      evidence: 'SPUM Editor windows and menus excluded',
      description: 'Do not use SPUM Editor preview tooling as the visual reference source.',
    },
    {
      id: 'valid-nonblank-pngs',
      required: true,
      evidence: 'npm run avatar:parity:verify-unity',
      description: 'Every imported Unity PNG must be valid, nonblank, and the expected canvas size.',
    },
    {
      id: 'reviewable-png-content',
      required: true,
      evidence: 'minimum content ratio and distinct color count',
      description: 'Every imported Unity PNG must contain enough visible content and color variation to be useful parity evidence.',
    },
    {
      id: 'exact-output-paths',
      required: true,
      evidence: 'unityReferencePath for every frame',
      description: 'Save each PNG at the exact path listed in this request.',
    },
  ];
}

function buildUnityCaptureRequest(rawOptions = {}) {
  const options = {
    manifestPath: rawOptions.manifestPath ?? DEFAULT_MANIFEST_PATH,
    attemptReportPath: rawOptions.attemptReportPath ?? DEFAULT_ATTEMPT_REPORT_PATH,
    unityVerifyReportPath: rawOptions.unityVerifyReportPath ?? DEFAULT_UNITY_VERIFY_REPORT_PATH,
    now: rawOptions.now ?? (() => new Date()),
  };

  const manifest = readRequiredJson(options.manifestPath, 'Unity reference manifest');
  const attemptReport = readJsonIfExists(options.attemptReportPath);
  const unityVerifyReport = readJsonIfExists(options.unityVerifyReportPath);
  const frames = (manifest.frames ?? []).map(buildFrameRequest);
  const currentBlockers = buildCurrentBlockers({ attemptReport, unityVerifyReport });
  const renderConfig = frames[0]?.renderConfig ?? null;
  const expectedFrames = manifest.frameCount ?? frames.length;
  const summary = {
    expectedFrames,
    capturedFrames: attemptReport?.output?.capturedFrameCount ?? 0,
    verifiedFrames: unityVerifyReport?.summary?.verifiedFrames ?? 0,
    avatars: unique(frames.map((frame) => frame.avatarId)),
    motions: unique(frames.map((frame) => frame.motion)),
    normalizedTimes: unique(frames.map((frame) => frame.normalizedTime)),
  };

  return {
    schemaVersion: 1,
    generatedAt: options.now().toISOString(),
    status: currentBlockers.length > 0
      ? 'waiting-for-unity-reference-frames'
      : 'ready-for-unity-js-comparison',
    sourceManifest: normalizeFilePath(options.manifestPath),
    sourceReports: {
      unityCaptureAttempt: fs.existsSync(options.attemptReportPath)
        ? normalizeFilePath(options.attemptReportPath)
        : null,
      unityReferenceVerification: fs.existsSync(options.unityVerifyReportPath)
        ? normalizeFilePath(options.unityVerifyReportPath)
        : null,
    },
    sourceAssets: manifest.sourceAssets ?? [],
    captureContract: manifest.captureContract ?? null,
    renderConfig,
    summary,
    currentBlockers,
    unityReferenceAcceptanceChecklist: buildUnityReferenceAcceptanceChecklist(),
    manualCaptureRules: [
      'Use only the manifest-listed CharactorManager public methods for each frame.',
      'Capture only after SetSprites has completed and the requested pose/time has rendered.',
      'Save each PNG at its exact unityReferencePath from this request.',
      'Do not capture from SPUM Editor preview tooling.',
    ],
    frames,
    nextCommands: [
      {
        label: 'Verify imported Unity reference frames',
        command: 'npm run avatar:parity:verify-unity',
      },
      {
        label: 'Compare Unity references against JS candidates',
        command: 'npm run avatar:parity:compare',
      },
      {
        label: 'Refresh remaining-difference classifications',
        command: 'npm run avatar:parity:classifications',
      },
      {
        label: 'Audit the full parity goal',
        command: 'npm run avatar:parity:audit',
      },
    ],
  };
}

function markdownValue(value) {
  if (value === null || value === undefined) {
    return '';
  }
  return String(value).replace(/\|/g, '\\|');
}

function buildUnityCaptureRequestMarkdown(request) {
  const lines = [
    '# Unity Avatar Reference Capture Request',
    '',
    `Generated: ${request.generatedAt}`,
    `Status: ${request.status}`,
    '',
    '## Summary',
    '',
    `- Expected frames: ${request.summary.expectedFrames}`,
    `- Captured frames: ${request.summary.capturedFrames}`,
    `- Verified frames: ${request.summary.verifiedFrames}`,
    `- Avatars: ${request.summary.avatars.join(', ')}`,
    `- Motions: ${request.summary.motions.join(', ')}`,
    `- Normalized times: ${request.summary.normalizedTimes.join(', ')}`,
    '',
    '## Current Blockers',
    '',
  ];

  if (request.currentBlockers.length === 0) {
    lines.push('- None recorded.');
  } else {
    for (const blocker of request.currentBlockers) {
      lines.push(`- ${blocker.type} (${blocker.source}): ${blocker.message}`);
    }
  }

  lines.push(
    '',
    '## Required Capture Conditions',
    '',
    `- Canvas: ${request.renderConfig?.canvas?.width ?? '?'}x${request.renderConfig?.canvas?.height ?? '?'}`,
    `- Background: ${request.renderConfig?.backgroundColor ?? '?'}`,
    `- Position: x=${request.renderConfig?.position?.x ?? '?'}, y=${request.renderConfig?.position?.y ?? '?'}`,
    `- Scale: ${request.renderConfig?.scale ?? '?'}`,
    `- Rotation: ${request.renderConfig?.rotation ?? '?'}`,
    '',
    '## Capture Rules',
    ''
  );

  for (const rule of request.manualCaptureRules) {
    lines.push(`- ${rule}`);
  }

  if (request.captureContract?.excludedUnityAreas?.length) {
    lines.push('', 'Excluded Unity areas:');
    for (const excluded of request.captureContract.excludedUnityAreas) {
      lines.push(`- ${excluded}`);
    }
  }

  lines.push(
    '',
    '## Unity Reference Acceptance Checklist',
    '',
    '| Check | Required | Evidence | Description |',
    '| --- | --- | --- | --- |'
  );
  for (const check of request.unityReferenceAcceptanceChecklist) {
    lines.push(
      `| ${markdownValue(check.id)} | ${check.required} | ${markdownValue(check.evidence)} | ${markdownValue(check.description)} |`
    );
  }

  lines.push('', '## Next Commands', '');
  for (const command of request.nextCommands) {
    lines.push(`- ${command.label}: \`${command.command}\``);
  }

  lines.push(
    '',
    '## Frame Placement',
    '',
    '| Frame | PNG relative path | Unity output path | Avatar | Motion | Time | Parts |',
    '| --- | --- | --- | --- | --- | --- | --- |'
  );

  for (const frame of request.frames) {
    lines.push(
      `| ${markdownValue(frame.id)} `
      + `| ${markdownValue(frame.relativePath)} `
      + `| ${markdownValue(frame.unityReferencePath)} `
      + `| ${markdownValue(frame.avatarId)} `
      + `| ${markdownValue(frame.motion)} `
      + `| ${markdownValue(frame.normalizedTime)} `
      + `| ${markdownValue(frame.requestedParts.join(', '))} |`
    );
  }

  lines.push('');
  return `${lines.join('\n')}\n`;
}

function writeUnityCaptureRequest(rawOptions = {}) {
  const options = {
    outJsonPath: rawOptions.outJsonPath ?? DEFAULT_OUT_JSON_PATH,
    outMarkdownPath: rawOptions.outMarkdownPath ?? DEFAULT_OUT_MARKDOWN_PATH,
    ...rawOptions,
  };
  const request = buildUnityCaptureRequest(options);
  fs.mkdirSync(path.dirname(options.outJsonPath), { recursive: true });
  fs.writeFileSync(options.outJsonPath, `${JSON.stringify(request, null, 2)}\n`);

  if (options.outMarkdownPath) {
    fs.mkdirSync(path.dirname(options.outMarkdownPath), { recursive: true });
    fs.writeFileSync(options.outMarkdownPath, buildUnityCaptureRequestMarkdown(request));
  }

  return request;
}

function main() {
  const options = parseArgs(process.argv);
  if (options.help) {
    printHelp();
    return;
  }

  const request = writeUnityCaptureRequest(options);
  console.log(
    `[avatar-unity-capture-request] status=${request.status} `
    + `frames=${request.summary.expectedFrames} blockers=${request.currentBlockers.length}`
  );
  console.log(`[avatar-unity-capture-request] json=${options.outJsonPath}`);
  console.log(`[avatar-unity-capture-request] md=${options.outMarkdownPath}`);
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(`[avatar-unity-capture-request] ${error.message}`);
    process.exit(1);
  }
}

module.exports = {
  buildUnityCaptureRequestMarkdown,
  buildUnityCaptureRequest,
  parseArgs,
  writeUnityCaptureRequest,
};
