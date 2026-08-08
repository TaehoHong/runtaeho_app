#!/usr/bin/env node

/* eslint-disable no-console */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const APP_ROOT = path.resolve(__dirname, '..');
const DEFAULT_PARITY_ROOT = path.join(APP_ROOT, 'artifacts', 'avatar-js-parity');
const DEFAULT_OUT_PATH = path.join(DEFAULT_PARITY_ROOT, 'validation-report.json');

const DEFAULT_VALIDATION_COMMANDS = [
  {
    id: 'avatar-parity-unit-tests',
    label: 'Relevant avatar parity unit tests',
    command: 'npm',
    args: [
      'run',
      'test:unit',
      '--',
      'src/features/character/__tests__/avatarParityValidationTool.test.ts',
      'src/features/character/__tests__/avatarParityReviewBundleTool.test.ts',
      'src/features/character/__tests__/avatarParityScreenshotReportTool.test.ts',
      'src/features/character/__tests__/avatarAppSurfaceVisualFixtureTool.test.ts',
      'src/features/character/__tests__/avatarDiffClassificationTool.test.ts',
      'src/features/character/__tests__/avatarShareExportDeviceCaptureTool.test.ts',
      'src/features/character/__tests__/avatarShareExportDeviceCaptureRequestTool.test.ts',
      'src/features/character/__tests__/avatarParityGoalAuditTool.test.ts',
      'src/features/character/__tests__/avatarParityArtifactVerifyTool.test.ts',
      'src/features/character/__tests__/avatarJsParityMetadataTool.test.ts',
      'src/features/character/__tests__/avatarAppSurfaceContractTool.test.ts',
      'src/features/character/__tests__/avatarParityCompareTool.test.ts',
      'src/features/character/__tests__/avatarShareExportFixtureTool.test.ts',
      'src/features/character/__tests__/avatarUnityReferenceCaptureTool.test.ts',
      'src/features/character/__tests__/avatarUnityCaptureRequestTool.test.ts',
      'src/features/character/__tests__/avatarUnityReferenceManifestTool.test.ts',
      'src/features/character/__tests__/avatarUnityReferenceVerifyTool.test.ts',
      'src/features/character/runtime/__tests__/JsCharacterRuntime.test.ts',
      'src/features/running/__tests__/useCharacterRuntimeControl.test.tsx',
      'src/features/character/skia/spumSkiaAtlasBatches.test.ts',
    ],
    required: true,
  },
  {
    id: 'typecheck',
    label: 'TypeScript typecheck',
    command: 'npx',
    args: ['tsc', '--noEmit', '--pretty', 'false'],
    required: true,
  },
  {
    id: 'lint',
    label: 'Expo lint',
    command: 'npm',
    args: ['run', 'lint'],
    required: true,
  },
  {
    id: 'spum-assets',
    label: 'SPUM runtime asset verification',
    command: 'npm',
    args: ['run', 'assets:verify-spum-runtime'],
    required: true,
  },
  {
    id: 'unity-capture-request',
    label: 'Unity external capture request handoff',
    command: 'npm',
    args: ['run', 'avatar:parity:capture-request'],
    required: true,
  },
  {
    id: 'js-parity-render',
    label: 'JS parity frame rendering',
    command: 'npm',
    args: ['run', 'avatar:parity:render-js'],
    required: true,
  },
  {
    id: 'js-parity-artifacts',
    label: 'JS parity frame artifact verification',
    command: 'npm',
    args: ['run', 'avatar:parity:verify-js'],
    required: true,
  },
  {
    id: 'app-surfaces',
    label: 'Avatar app surface contract verification',
    command: 'npm',
    args: ['run', 'avatar:parity:app-surfaces'],
    required: true,
  },
  {
    id: 'share-export-fixture',
    label: 'Share export fixture verification',
    command: 'npm',
    args: ['run', 'avatar:parity:share-export'],
    required: true,
  },
  {
    id: 'app-surface-visuals',
    label: 'JS app surface visual fixture verification',
    command: 'npm',
    args: ['run', 'avatar:parity:app-visuals'],
    required: true,
  },
  {
    id: 'screenshot-report',
    label: 'Avatar parity screenshot index verification',
    command: 'npm',
    args: ['run', 'avatar:parity:screenshots'],
    required: true,
  },
  {
    id: 'review-bundle',
    label: 'Avatar parity visual review bundle',
    command: 'npm',
    args: ['run', 'avatar:parity:review-bundle'],
    required: true,
  },
  {
    id: 'share-export-device-capture',
    label: 'Share export actual device capture evidence',
    command: 'npm',
    args: ['run', 'avatar:parity:share-export-device'],
    required: true,
  },
  {
    id: 'share-export-device-capture-request',
    label: 'Share export device capture request handoff',
    command: 'npm',
    args: ['run', 'avatar:parity:share-export-device-request'],
    required: true,
  },
  {
    id: 'diff-check',
    label: 'Git whitespace diff check',
    command: 'git',
    args: ['diff', '--check'],
    required: true,
  },
  {
    id: 'simulator-emulator-smoke',
    label: 'iOS/Android simulator or emulator smoke check',
    command: 'manual',
    args: ['capture', 'current-app-screen'],
    required: false,
    skipReason: 'no booted simulator or connected emulator was available for this validation run',
  },
];

function parseArgs(argv) {
  const options = {
    appRoot: APP_ROOT,
    outPath: DEFAULT_OUT_PATH,
    help: false,
  };

  for (let index = 2; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--app-root') {
      options.appRoot = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--out') {
      options.outPath = path.resolve(argv[index + 1]);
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
  node ./tools/run-avatar-parity-validation.cjs [options]

Options:
  --app-root <path>  runtaeho_app root.
  --out <path>       JSON validation report output path.
`);
}

function commandLine(command, args) {
  return [command, ...args].join(' ');
}

function tailText(value, maxLength = 4000) {
  const text = String(value ?? '');
  return text.length > maxLength ? text.slice(text.length - maxLength) : text;
}

function defaultRunner({ command, args, cwd }) {
  const startedAt = Date.now();
  const result = spawnSync(command, args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  return {
    exitCode: typeof result.status === 'number' ? result.status : 1,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? result.error?.message ?? '',
    durationMs: Date.now() - startedAt,
  };
}

function runAvatarParityValidation(rawOptions = {}) {
  const appRoot = rawOptions.appRoot ?? APP_ROOT;
  const commands = rawOptions.commands ?? DEFAULT_VALIDATION_COMMANDS;
  const runner = rawOptions.runner ?? defaultRunner;
  const now = rawOptions.now ?? (() => new Date());
  const results = [];

  for (const validationCommand of commands) {
    const baseResult = {
      id: validationCommand.id,
      label: validationCommand.label,
      required: validationCommand.required !== false,
      commandLine: commandLine(validationCommand.command, validationCommand.args ?? []),
    };

    if (validationCommand.skipReason) {
      results.push({
        ...baseResult,
        status: 'skipped',
        skipReason: validationCommand.skipReason,
      });
      continue;
    }

    const result = runner({
      command: validationCommand.command,
      args: validationCommand.args ?? [],
      cwd: appRoot,
    });
    results.push({
      ...baseResult,
      status: result.exitCode === 0 ? 'passed' : 'failed',
      exitCode: result.exitCode,
      durationMs: result.durationMs,
      stdoutTail: tailText(result.stdout),
      stderrTail: tailText(result.stderr),
    });
  }

  const summary = {
    totalCommands: results.length,
    passed: results.filter((result) => result.status === 'passed').length,
    failed: results.filter((result) => result.status === 'failed').length,
    skipped: results.filter((result) => result.status === 'skipped').length,
  };
  summary.complete = summary.failed === 0 && summary.skipped === 0;

  return {
    schemaVersion: 1,
    generatedAt: now().toISOString(),
    appRoot,
    summary,
    commands: results,
  };
}

function writeAvatarParityValidationReport(rawOptions = {}) {
  const outPath = rawOptions.outPath ?? DEFAULT_OUT_PATH;
  const report = runAvatarParityValidation(rawOptions);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`);
  return report;
}

function main() {
  const options = parseArgs(process.argv);
  if (options.help) {
    printHelp();
    return;
  }

  const report = writeAvatarParityValidationReport(options);
  console.log(
    `[avatar-parity-validation] passed=${report.summary.passed} `
    + `failed=${report.summary.failed} skipped=${report.summary.skipped}`
  );
  console.log(`[avatar-parity-validation] out=${options.outPath}`);

  if (report.summary.failed > 0) {
    process.exit(1);
  }
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(`[avatar-parity-validation] ${error.message}`);
    process.exit(1);
  }
}

module.exports = {
  DEFAULT_VALIDATION_COMMANDS,
  parseArgs,
  runAvatarParityValidation,
  writeAvatarParityValidationReport,
};
