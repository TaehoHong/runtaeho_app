#!/usr/bin/env node

/* eslint-disable no-console */

const fs = require('fs');
const path = require('path');

const APP_ROOT = path.resolve(__dirname, '..');
const DEFAULT_PARITY_ROOT = path.join(APP_ROOT, 'artifacts', 'avatar-js-parity');
const DEFAULT_DEVICE_REPORT_PATH = path.join(
  DEFAULT_PARITY_ROOT,
  'share-export-device-capture-report.json'
);
const DEFAULT_FIXTURE_REPORT_PATH = path.join(
  DEFAULT_PARITY_ROOT,
  'share-export-fixture-report.json'
);
const DEFAULT_OUT_JSON_PATH = path.join(
  DEFAULT_PARITY_ROOT,
  'share-export-device-capture-request.json'
);
const DEFAULT_OUT_MARKDOWN_PATH = path.join(
  DEFAULT_PARITY_ROOT,
  'share-export-device-capture-request.md'
);

function parseArgs(argv) {
  const options = {
    parityRoot: DEFAULT_PARITY_ROOT,
    deviceReportPath: DEFAULT_DEVICE_REPORT_PATH,
    fixtureReportPath: DEFAULT_FIXTURE_REPORT_PATH,
    outJsonPath: DEFAULT_OUT_JSON_PATH,
    outMarkdownPath: DEFAULT_OUT_MARKDOWN_PATH,
    help: false,
  };

  for (let index = 2; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--parity-root') {
      options.parityRoot = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--device-report') {
      options.deviceReportPath = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--fixture-report') {
      options.fixtureReportPath = path.resolve(argv[index + 1]);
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
  node ./tools/export-avatar-share-export-device-capture-request.cjs [options]

Options:
  --parity-root <path>     Avatar parity artifact root.
  --device-report <path>   Share export device capture verification report.
  --fixture-report <path>  Deterministic share export fixture report.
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

function normalizePath(filePath) {
  return String(filePath ?? '').split(path.sep).join('/');
}

function blockerTypeFromMissingEvidence(message) {
  if (/actual iOS or Android share export capture screenshot is missing/i.test(message)) {
    return 'actual-share-export-device-capture-missing';
  }
  if (/Android/i.test(message)) {
    return 'android-device-unavailable';
  }
  if (/iOS|simulator/i.test(message)) {
    return 'ios-simulator-unavailable';
  }
  return 'share-export-device-capture-blocker';
}

function buildCurrentBlockers(deviceReport) {
  const blockers = [];
  for (const message of deviceReport.missingEvidence ?? []) {
    blockers.push({
      type: blockerTypeFromMissingEvidence(message),
      source: 'share-export-device-capture-report',
      message,
    });
  }

  for (const capture of deviceReport.captures ?? []) {
    if (capture.status === 'failed') {
      blockers.push({
        type: `${capture.platform}-share-export-device-capture-failed`,
        source: 'share-export-device-capture-report',
        message: capture.issue ?? `${capture.platform} capture failed`,
      });
    }
  }

  return blockers;
}

function buildRequiredCaptures(deviceReport, parityRoot) {
  const captures = deviceReport.captures?.length
    ? deviceReport.captures
    : [
      {
        platform: 'ios',
        path: path.join(parityRoot, 'share-export-device-ios.png'),
        status: 'missing',
      },
      {
        platform: 'android',
        path: path.join(parityRoot, 'share-export-device-android.png'),
        status: 'missing',
      },
    ];

  return captures.map((capture) => ({
    platform: capture.platform,
    outputPath: normalizePath(capture.path),
    currentStatus: capture.status,
    required: false,
    acceptance: [
      'PNG must be an actual app share export captured through react-native-view-shot.',
      'PNG must include the JS avatar, background, text, and map overlay.',
      'PNG must be valid, nonblank, visually reviewable, unclipped, and saved at this exact path.',
    ],
  }));
}

function summarizeFixtureEvidence(fixtureReport) {
  const checks = fixtureReport.checks ?? {};
  return {
    reportPath: normalizePath(fixtureReport.outPngPath),
    characterVisible: checks.characterVisible?.passed === true,
    overlayVisible: checks.overlayVisible?.passed === true,
    noCharacterClipping: checks.noCharacterClipping?.passed === true,
    zOrderDocumented: checks.zOrderDocumented?.passed === true,
    zOrderActualDrawOrder: checks.zOrderActualDrawOrder?.passed === true,
    drawnLayerOrder: checks.zOrderActualDrawOrder?.drawnLayerOrder ?? fixtureReport.drawnLayerOrder ?? [],
    failedChecks: fixtureReport.summary?.failed ?? 0,
    limitation: fixtureReport.limitation ?? null,
  };
}

function buildCaptureAcceptanceChecklist() {
  return [
    {
      id: 'actual-view-shot-source',
      required: true,
      evidence: 'react-native-view-shot app export capture',
      description: 'Capture must come from the real Share export app flow, not generated fixtures.',
    },
    {
      id: 'character-visible',
      required: true,
      evidence: 'visible JS avatar in final PNG',
      description: 'The avatar character must be visible in the captured export image.',
    },
    {
      id: 'background-visible',
      required: true,
      evidence: 'visible export background',
      description: 'The export background must be present behind the avatar and overlays.',
    },
    {
      id: 'text-visible',
      required: true,
      evidence: 'visible distance/time/pace text',
      description: 'The result text overlay must be visible in the captured export image.',
    },
    {
      id: 'map-overlay-visible',
      required: true,
      evidence: 'visible map/route overlay',
      description: 'The map or route overlay must be visible with the character composition.',
    },
    {
      id: 'nonblank-png',
      required: true,
      evidence: 'valid PNG with nonwhite pixels',
      description: 'The capture file must be a valid nonblank PNG.',
    },
    {
      id: 'reviewable-png-content',
      required: true,
      evidence: 'minimum nonwhite ratio and distinct color count',
      description: 'The capture must contain enough visible content and color variation to be useful review evidence.',
    },
    {
      id: 'no-clipping',
      required: true,
      evidence: 'avatar bounds not clipped by export stage',
      description: 'The avatar must not be cut off by the export canvas boundaries.',
    },
    {
      id: 'z-order-correct',
      required: true,
      evidence: 'background < avatar < map/text/watermark layering',
      description: 'Layering must match the app export composition order.',
    },
  ];
}

function buildShareExportDeviceCaptureRequest(rawOptions = {}) {
  const options = {
    parityRoot: rawOptions.parityRoot ?? DEFAULT_PARITY_ROOT,
    deviceReportPath: rawOptions.deviceReportPath ?? DEFAULT_DEVICE_REPORT_PATH,
    fixtureReportPath: rawOptions.fixtureReportPath ?? DEFAULT_FIXTURE_REPORT_PATH,
    now: rawOptions.now ?? (() => new Date()),
  };
  const deviceReport = readRequiredJson(
    options.deviceReportPath,
    'Share export device capture report'
  );
  const fixtureReport = readRequiredJson(options.fixtureReportPath, 'Share export fixture report');
  const fixtureEvidence = summarizeFixtureEvidence(fixtureReport);
  const verifiedPlatforms = deviceReport.summary?.verifiedPlatforms ?? [];
  const actualCaptureVerified = deviceReport.summary?.actualCaptureVerified === true;
  const requiredCaptures = buildRequiredCaptures(deviceReport, options.parityRoot);

  return {
    schemaVersion: 1,
    generatedAt: options.now().toISOString(),
    status: actualCaptureVerified ? 'ready-for-audit' : 'waiting-for-device-capture',
    sourceReports: {
      deviceCapture: normalizePath(options.deviceReportPath),
      deterministicFixture: normalizePath(options.fixtureReportPath),
    },
    summary: {
      actualCaptureVerified,
      acceptedPlatforms: ['ios', 'android'],
      verifiedPlatforms,
      fixtureFailedChecks: fixtureEvidence.failedChecks,
    },
    requiredCaptures,
    environments: deviceReport.environments ?? null,
    currentBlockers: buildCurrentBlockers(deviceReport),
    fixtureEvidence,
    captureAcceptanceChecklist: buildCaptureAcceptanceChecklist(),
    captureRules: [
      'Produce at least one actual iOS or Android share export PNG from the app flow.',
      'Use the Share export path that captures the React Native view via react-native-view-shot.',
      'Do not use the deterministic JS fixture PNG as actual device evidence.',
      'Save the captured PNG as one of the required output paths.',
    ],
    nextCommands: [
      {
        label: 'Verify actual iOS/Android share export capture evidence',
        command: 'npm run avatar:parity:share-export-device',
      },
      {
        label: 'Refresh the visual review bundle',
        command: 'npm run avatar:parity:review-bundle',
      },
      {
        label: 'Audit the full parity goal',
        command: 'npm run avatar:parity:audit',
      },
    ],
  };
}

function markdownValue(value) {
  return String(value ?? '').replace(/\|/g, '\\|');
}

function buildShareExportDeviceCaptureRequestMarkdown(request) {
  const lines = [
    '# Share Export Device Capture Request',
    '',
    `Generated: ${request.generatedAt}`,
    `Status: ${request.status}`,
    '',
    '## Summary',
    '',
    `- Actual capture verified: ${request.summary.actualCaptureVerified}`,
    `- Accepted platforms: ${request.summary.acceptedPlatforms.join(', ')}`,
    `- Verified platforms: ${request.summary.verifiedPlatforms.join(', ') || 'none'}`,
    `- Deterministic fixture failed checks: ${request.summary.fixtureFailedChecks}`,
    '',
    '## Current Blockers',
    '',
  ];

  if (request.currentBlockers.length === 0) {
    lines.push('- None recorded.');
  } else {
    for (const blocker of request.currentBlockers) {
      lines.push(`- ${blocker.type}: ${blocker.message}`);
    }
  }

  lines.push(
    '',
    '## Capture Rules',
    ''
  );
  for (const rule of request.captureRules) {
    lines.push(`- ${rule}`);
  }

  lines.push(
    '',
    '## Required Capture Files',
    '',
    '| Platform | Output path | Current status |',
    '| --- | --- | --- |'
  );
  for (const capture of request.requiredCaptures) {
    lines.push(
      `| ${markdownValue(capture.platform)} | ${markdownValue(capture.outputPath)} | ${markdownValue(capture.currentStatus)} |`
    );
  }

  lines.push(
    '',
    '## Acceptance Checklist',
    '',
    '| Check | Required | Evidence | Description |',
    '| --- | --- | --- | --- |'
  );
  for (const check of request.captureAcceptanceChecklist) {
    lines.push(
      `| ${markdownValue(check.id)} | ${check.required} | ${markdownValue(check.evidence)} | ${markdownValue(check.description)} |`
    );
  }

  lines.push(
    '',
    '## Fixture Evidence',
    '',
    `- characterVisible: ${request.fixtureEvidence.characterVisible}`,
    `- overlayVisible: ${request.fixtureEvidence.overlayVisible}`,
    `- noCharacterClipping: ${request.fixtureEvidence.noCharacterClipping}`,
    `- zOrderDocumented: ${request.fixtureEvidence.zOrderDocumented}`,
    `- zOrderActualDrawOrder: ${request.fixtureEvidence.zOrderActualDrawOrder}`,
    `- drawnLayerOrder: ${request.fixtureEvidence.drawnLayerOrder.join(' > ') || 'not recorded'}`,
    `- limitation: ${request.fixtureEvidence.limitation ?? 'none'}`,
    '',
    '## Next Commands',
    ''
  );
  for (const command of request.nextCommands) {
    lines.push(`- ${command.label}: \`${command.command}\``);
  }

  lines.push('');
  return `${lines.join('\n')}\n`;
}

function writeShareExportDeviceCaptureRequest(rawOptions = {}) {
  const options = {
    outJsonPath: rawOptions.outJsonPath ?? DEFAULT_OUT_JSON_PATH,
    outMarkdownPath: rawOptions.outMarkdownPath ?? DEFAULT_OUT_MARKDOWN_PATH,
    ...rawOptions,
  };
  const request = buildShareExportDeviceCaptureRequest(options);
  fs.mkdirSync(path.dirname(options.outJsonPath), { recursive: true });
  fs.writeFileSync(options.outJsonPath, `${JSON.stringify(request, null, 2)}\n`);

  if (options.outMarkdownPath) {
    fs.mkdirSync(path.dirname(options.outMarkdownPath), { recursive: true });
    fs.writeFileSync(
      options.outMarkdownPath,
      buildShareExportDeviceCaptureRequestMarkdown(request)
    );
  }

  return request;
}

function main() {
  const options = parseArgs(process.argv);
  if (options.help) {
    printHelp();
    return;
  }

  const request = writeShareExportDeviceCaptureRequest(options);
  console.log(
    `[avatar-share-export-device-request] status=${request.status} `
    + `verified=${request.summary.verifiedPlatforms.join(',') || 'none'}`
  );
  console.log(`[avatar-share-export-device-request] json=${options.outJsonPath}`);
  console.log(`[avatar-share-export-device-request] md=${options.outMarkdownPath}`);
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(`[avatar-share-export-device-request] ${error.message}`);
    process.exit(1);
  }
}

module.exports = {
  buildShareExportDeviceCaptureRequestMarkdown,
  buildShareExportDeviceCaptureRequest,
  parseArgs,
  writeShareExportDeviceCaptureRequest,
};
