#!/usr/bin/env node

/* eslint-disable no-console */

const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');
const {
  verifyAvatarParityArtifacts,
} = require('./verify-avatar-parity-artifacts.cjs');

const APP_ROOT = path.resolve(__dirname, '..');
const DEFAULT_PARITY_ROOT = path.join(APP_ROOT, 'artifacts', 'avatar-js-parity');
const DEFAULT_MATRIX_PATH = path.join(APP_ROOT, 'docs', 'avatar-js-parity-matrix.json');
const DEFAULT_OUT_PATH = path.join(DEFAULT_PARITY_ROOT, 'goal-audit-report.json');

function parseArgs(argv) {
  const options = {
    appRoot: APP_ROOT,
    parityRoot: DEFAULT_PARITY_ROOT,
    matrixPath: DEFAULT_MATRIX_PATH,
    outPath: DEFAULT_OUT_PATH,
    strict: false,
    help: false,
  };

  for (let index = 2; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--app-root') {
      options.appRoot = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--parity-root') {
      options.parityRoot = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--matrix') {
      options.matrixPath = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--out') {
      options.outPath = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--strict') {
      options.strict = true;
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
  node ./tools/audit-avatar-parity-goal.cjs [options]

Options:
  --app-root <path>     runtaeho_app root.
  --parity-root <path>  Avatar parity artifact root.
  --matrix <path>       Parity matrix JSON.
  --out <path>          JSON audit report output path.
  --strict              Exit non-zero when the full goal is not complete.
`);
}

function readJsonIfExists(filePath) {
  if (!fs.existsSync(filePath)) {
    return null;
  }
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function pathExists(filePath) {
  return !!filePath && fs.existsSync(filePath);
}

function readPngIfExists(filePath) {
  if (!pathExists(filePath)) {
    return null;
  }

  try {
    return PNG.sync.read(fs.readFileSync(filePath));
  } catch {
    return null;
  }
}

function countNonWhitePixels(png) {
  let count = 0;
  for (let index = 0; index < png.data.length; index += 4) {
    const isWhite =
      png.data[index] > 248
      && png.data[index + 1] > 248
      && png.data[index + 2] > 248
      && png.data[index + 3] === 255;
    if (!isWhite) {
      count += 1;
    }
  }
  return count;
}

function hasNonBlankPng(filePath) {
  const png = readPngIfExists(filePath);
  if (!png) {
    return false;
  }
  return countNonWhitePixels(png) > 0;
}

function addRequirement({
  requirements,
  id,
  name,
  status,
  evidence = [],
  missingEvidence = [],
}) {
  requirements.push({
    id,
    name,
    status,
    evidence,
    missingEvidence,
  });
}

function statusFromMissing(missingEvidence) {
  return missingEvidence.length === 0 ? 'complete' : 'partial';
}

function manifestFramePaths(manifest) {
  return (manifest?.frames ?? []).map((frame) => ({
    id: frame.id,
    unityReferencePath: frame.unityReferencePath,
    jsCandidatePath: frame.jsCandidatePath,
  }));
}

function countExistingNonBlankFrames(frames, key) {
  let existing = 0;
  const missing = [];
  for (const frame of frames) {
    const filePath = frame[key];
    if (hasNonBlankPng(filePath)) {
      existing += 1;
    } else {
      missing.push(`${frame.id} ${filePath}`);
    }
  }
  return { existing, missing };
}

function getReportPaths(options) {
  return {
    manifestPath: path.join(options.parityRoot, 'unity-reference-manifest.json'),
    unityReferenceFramesReportPath: path.join(
      options.parityRoot,
      'unity-reference-frames-report.json'
    ),
    unityCaptureAttemptPath: path.join(options.parityRoot, 'unity-capture-attempt-report.json'),
    unityCaptureRequestPath: path.join(options.parityRoot, 'unity-capture-request.json'),
    jsReportPath: path.join(options.parityRoot, 'js-report.json'),
    compareReportPath: path.join(options.parityRoot, 'report', 'report.json'),
    appSurfaceReportPath: path.join(options.parityRoot, 'app-surface-contract-report.json'),
    appSurfaceVisualReportPath: path.join(options.parityRoot, 'app-surface-js-visual-report.json'),
    shareExportReportPath: path.join(options.parityRoot, 'share-export-fixture-report.json'),
    shareExportDeviceCaptureReportPath: path.join(
      options.parityRoot,
      'share-export-device-capture-report.json'
    ),
    shareExportDeviceCaptureRequestPath: path.join(
      options.parityRoot,
      'share-export-device-capture-request.json'
    ),
    validationReportPath: path.join(options.parityRoot, 'validation-report.json'),
    shareExportPngPath: path.join(options.parityRoot, 'share-export-fixture.png'),
    comparisonSheetPath: path.join(options.parityRoot, 'report', 'comparison-contact-sheet.png'),
    classificationsPath: path.join(options.parityRoot, 'diff-classifications.json'),
    screenshotsReportPath: path.join(options.parityRoot, 'screenshots-report.json'),
    reviewBundlePath: path.join(options.parityRoot, 'review-bundle.json'),
    reviewBoardPngPath: path.join(options.parityRoot, 'review-board.png'),
  };
}

function summarizeCompareReport(compareReport) {
  if (!compareReport) {
    return {
      exists: false,
      failed: null,
      unclassified: null,
      missingUnity: null,
      missingJs: null,
      hasRealUnityComparison: false,
    };
  }

  const frames = compareReport.frames ?? compareReport.results ?? [];
  const issues = compareReport.summary?.issues ?? {};
  let unclassified = 0;
  for (const frame of frames) {
    const issues = frame.issues ?? frame.failures ?? [];
    if (issues.some((issue) =>
      issue === 'unclassified-diff' || issue.issue === 'unclassified-diff'
    )) {
      unclassified += 1;
    }
  }

  return {
    exists: true,
    failed: compareReport.summary?.failed ?? compareReport.failed ?? 0,
    unclassified,
    missingUnity: issues['missing-unity'] ?? 0,
    missingJs: issues['missing-js'] ?? 0,
    hasRealUnityComparison: (issues['missing-unity'] ?? 0) === 0
      && (issues['missing-js'] ?? 0) === 0,
  };
}

function summarizeValidationReport(validationReport) {
  if (!validationReport) {
    return {
      exists: false,
      total: 0,
      passed: 0,
      failed: [],
      skipped: [],
    };
  }

  const commands = validationReport.commands ?? [];
  return {
    exists: true,
    total: validationReport.summary?.totalCommands ?? commands.length,
    passed: validationReport.summary?.passed
      ?? commands.filter((command) => command.status === 'passed').length,
    failed: commands.filter((command) => command.status === 'failed'),
    skipped: commands.filter((command) => command.status === 'skipped'),
  };
}

function validationSkipName(command) {
  if (command.id === 'simulator-emulator-smoke') {
    return 'simulator/emulator smoke';
  }
  return command.label ?? command.id ?? 'validation command';
}

function buildAvatarParityGoalAudit(rawOptions = {}) {
  const options = {
    appRoot: rawOptions.appRoot ?? APP_ROOT,
    parityRoot: rawOptions.parityRoot ?? DEFAULT_PARITY_ROOT,
    matrixPath: rawOptions.matrixPath ?? DEFAULT_MATRIX_PATH,
  };
  const paths = getReportPaths(options);
  const manifest = readJsonIfExists(paths.manifestPath);
  const unityReferenceFramesReport = readJsonIfExists(paths.unityReferenceFramesReportPath);
  const unityCaptureAttempt = readJsonIfExists(paths.unityCaptureAttemptPath);
  const unityCaptureRequest = readJsonIfExists(paths.unityCaptureRequestPath);
  const jsReport = readJsonIfExists(paths.jsReportPath);
  const compareReport = readJsonIfExists(paths.compareReportPath);
  const appSurfaceReport = readJsonIfExists(paths.appSurfaceReportPath);
  const appSurfaceVisualReport = readJsonIfExists(paths.appSurfaceVisualReportPath);
  const shareExportReport = readJsonIfExists(paths.shareExportReportPath);
  const shareExportDeviceCaptureReport = readJsonIfExists(
    paths.shareExportDeviceCaptureReportPath
  );
  const shareExportDeviceCaptureRequest = readJsonIfExists(
    paths.shareExportDeviceCaptureRequestPath
  );
  const validationReport = readJsonIfExists(paths.validationReportPath);
  const screenshotsReport = readJsonIfExists(paths.screenshotsReportPath);
  const reviewBundle = readJsonIfExists(paths.reviewBundlePath);
  const requirements = [];
  const blockers = [];
  const expectedFrameCount = manifest?.frameCount ?? 0;
  const framePaths = manifestFramePaths(manifest);

  const unityFrames = countExistingNonBlankFrames(framePaths, 'unityReferencePath');
  const unityMissing = [];
  if (!manifest) {
    unityMissing.push(`Unity reference manifest missing: ${paths.manifestPath}`);
  }
  if (expectedFrameCount === 0) {
    unityMissing.push('Unity reference manifest has no frame contract');
  }
  if (unityFrames.missing.length > 0) {
    unityMissing.push(
      `Unity reference frame PNGs missing or blank: ${unityFrames.existing}/${expectedFrameCount}`
    );
  }
  if (unityReferenceFramesReport && unityReferenceFramesReport.status !== 'complete') {
    const summary = unityReferenceFramesReport.summary ?? {};
    unityMissing.push(
      `Unity reference verification failed: verified=${summary.verifiedFrames ?? 0}/${summary.expectedFrames ?? expectedFrameCount}`
    );
  }
  if (unityCaptureAttempt?.status === 'failed') {
    const failure = unityCaptureAttempt.failure;
    unityMissing.push(
      `Unity capture failed: ${failure?.type ?? 'unknown'} - ${failure?.message ?? 'no failure message'}`
    );
  }
  if (unityMissing.length > 0) {
    blockers.push({
      type: 'unity-reference-missing',
      message: 'Unity reference frames are required before final parity can be proven.',
    });
  }
  addRequirement({
    requirements,
    id: 1,
    name: 'Unity reference frame set',
    status: unityMissing.length === 0 ? 'complete' : 'missing',
    evidence: [
      ...(manifest ? [`manifest=${paths.manifestPath}`] : []),
      ...(unityReferenceFramesReport
        ? [`unity reference verification=${paths.unityReferenceFramesReportPath}`]
        : []),
      ...(unityCaptureAttempt ? [`unity capture attempt=${paths.unityCaptureAttemptPath}`] : []),
      ...(unityCaptureRequest
        ? [
          `unity capture request=${paths.unityCaptureRequestPath}`,
          `unity capture request status=${unityCaptureRequest.status ?? 'unknown'} blockers=${unityCaptureRequest.currentBlockers?.length ?? 0}`,
        ]
        : []),
    ],
    missingEvidence: unityMissing,
  });

  let jsVerifyReport = null;
  const jsMissing = [];
  if (!jsReport) {
    jsMissing.push(`JS render report missing: ${paths.jsReportPath}`);
  } else {
    try {
      jsVerifyReport = verifyAvatarParityArtifacts({
        matrixPath: options.matrixPath,
        reportPath: paths.jsReportPath,
      });
      if (jsVerifyReport.summary.failed > 0) {
        jsMissing.push(`JS artifact verification failed: ${jsVerifyReport.summary.failed} issues`);
      }
    } catch (error) {
      jsMissing.push(`JS artifact verification error: ${error.message}`);
    }
  }
  addRequirement({
    requirements,
    id: 2,
    name: 'JS render frame set',
    status: jsMissing.length === 0 ? 'complete' : 'missing',
    evidence: jsMissing.length === 0
      ? [
        `js-report=${paths.jsReportPath}`,
        `frames=${jsVerifyReport.summary.checkedFrames}`,
        `JS artifact verification clean: failed=${jsVerifyReport.summary.failed}`,
        `JS artifact thresholds: minContentPixels=${jsVerifyReport.thresholds?.minContentPixels} minContentRatio=${jsVerifyReport.thresholds?.minContentRatio} minDistinctColors=${jsVerifyReport.thresholds?.minDistinctColors}`,
      ]
      : [],
    missingEvidence: jsMissing,
  });

  const compareSummary = summarizeCompareReport(compareReport);
  const compareMissing = [];
  if (!compareSummary.exists) {
    compareMissing.push(`Unity-vs-JS compare report missing: ${paths.compareReportPath}`);
  }
  if (compareSummary.exists && compareSummary.missingUnity > 0) {
    compareMissing.push(
      `Unity-vs-JS compare report has missing Unity references: ${compareSummary.missingUnity}`
    );
  }
  if (compareSummary.exists && compareSummary.missingJs > 0) {
    compareMissing.push(
      `Unity-vs-JS compare report has missing JS candidates: ${compareSummary.missingJs}`
    );
  }
  if (!hasNonBlankPng(paths.comparisonSheetPath)) {
    compareMissing.push(`Unity/JS/Diff comparison sheet missing: ${paths.comparisonSheetPath}`);
  }
  addRequirement({
    requirements,
    id: 3,
    name: 'Unity-vs-JS diff procedure and results',
    status: compareMissing.length === 0 ? 'complete' : 'partial',
    evidence: [
      'compare automation available: npm run avatar:parity:compare',
      ...(compareSummary.exists ? [`compare failed=${compareSummary.failed}`] : []),
    ],
    missingEvidence: compareMissing,
  });

  const coreParityMissing = [];
  if (requirements[0].status !== 'complete') {
    coreParityMissing.push('Unity reference frames are missing, so core parity cannot be proven');
  }
  if (!jsVerifyReport || jsVerifyReport.summary.failed > 0) {
    coreParityMissing.push('JS parity metadata verification is not clean');
  }
  if (!compareSummary.exists || !compareSummary.hasRealUnityComparison || compareSummary.failed !== 0) {
    coreParityMissing.push('Unity-vs-JS comparison has not passed with zero failures');
  }
  addRequirement({
    requirements,
    id: 4,
    name: 'Core visual/motion parity items',
    status: coreParityMissing.length === 0 ? 'complete' : 'partial',
    evidence: jsVerifyReport ? ['JS metadata covers parts, draw order, pivot, sourceRect, transform, hair tint, pose signatures'] : [],
    missingEvidence: coreParityMissing,
  });

  const appSurfaceMissing = [];
  const appSurfaceEvidence = [];
  if (!appSurfaceReport) {
    appSurfaceMissing.push(`App surface report missing: ${paths.appSurfaceReportPath}`);
  } else if (appSurfaceReport.summary?.failed !== 0) {
    appSurfaceMissing.push(`App surface contract report failed: ${appSurfaceReport.summary?.failed}`);
  } else {
    appSurfaceEvidence.push(
      `app surfaces verified=${appSurfaceReport.summary?.contractVerifiedSurfaces}/${appSurfaceReport.summary?.totalSurfaces}`
    );
  }
  if (!appSurfaceVisualReport) {
    appSurfaceMissing.push(`JS app surface visual report missing: ${paths.appSurfaceVisualReportPath}`);
  } else if (appSurfaceVisualReport.summary?.failed !== 0) {
    appSurfaceMissing.push(`JS app surface visual report failed: ${appSurfaceVisualReport.summary?.failed}`);
  } else {
    appSurfaceEvidence.push(
      `JS app surface visuals verified=${appSurfaceVisualReport.summary?.totalSurfaces}/${appSurfaceVisualReport.summary?.totalSurfaces}`
    );
  }
  if (!compareSummary.exists) {
    appSurfaceMissing.push('Unity-vs-JS screen visual review is not available');
  } else if (!compareSummary.hasRealUnityComparison) {
    appSurfaceMissing.push(
      'Unity-vs-JS screen visual review is not available because the compare report has missing Unity references'
    );
  }
  addRequirement({
    requirements,
    id: 5,
    name: 'App screen behavior parity',
    status: statusFromMissing(appSurfaceMissing),
    evidence: appSurfaceEvidence,
    missingEvidence: appSurfaceMissing,
  });

  const shareMissing = [];
  if (!shareExportReport || shareExportReport.summary?.failed !== 0) {
    shareMissing.push(`Share export fixture report missing or failed: ${paths.shareExportReportPath}`);
  }
  if (!hasNonBlankPng(paths.shareExportPngPath)) {
    shareMissing.push(`Share export fixture PNG missing or blank: ${paths.shareExportPngPath}`);
  }
  const shareEvidence = shareExportReport ? ['deterministic JS share export fixture passed'] : [];
  if (!shareExportDeviceCaptureReport) {
    shareMissing.push('actual iOS/Android react-native-view-shot capture screenshot is missing');
  } else {
    shareEvidence.push(
      `share export device capture report=${paths.shareExportDeviceCaptureReportPath}`
    );
    if (!shareExportDeviceCaptureReport.summary?.actualCaptureVerified) {
      shareMissing.push(...(shareExportDeviceCaptureReport.missingEvidence ?? [
        'actual iOS/Android react-native-view-shot capture screenshot is missing',
      ]));
    }
  }
  if (shareExportDeviceCaptureRequest) {
    shareEvidence.push(
      `share export device capture request=${paths.shareExportDeviceCaptureRequestPath}`
    );
    shareEvidence.push(
      `share export device capture request status=${shareExportDeviceCaptureRequest.status ?? 'unknown'} required=${shareExportDeviceCaptureRequest.requiredCaptures?.length ?? 0}`
    );
  }
  if (shareMissing.some((missing) => /actual iOS|actual iOS\/Android|share export capture/.test(missing))) {
    blockers.push({
      type: 'device-share-export-capture-missing',
      message: 'Actual iOS or Android capture evidence is required by the goal.',
    });
  }
  addRequirement({
    requirements,
    id: 6,
    name: 'Share export result',
    status: statusFromMissing(shareMissing),
    evidence: shareEvidence,
    missingEvidence: shareMissing,
  });

  const validationSummary = summarizeValidationReport(validationReport);
  const validationEvidence = [];
  const validationMissing = [];
  if (screenshotsReport) {
    validationEvidence.push(
      `screenshots verified=${screenshotsReport.summary?.verified ?? 0}/${screenshotsReport.summary?.total ?? 0}`
    );
    if ((screenshotsReport.summary?.failed ?? 0) > 0) {
      validationMissing.push(`screenshot report failed=${screenshotsReport.summary.failed}`);
    }
  }
  if (reviewBundle) {
    const screenshots = reviewBundle.summary?.screenshots ?? {};
    validationEvidence.push(
      `review bundle screenshots=${screenshots.reviewable ?? 0}/${screenshots.total ?? 0}`
    );
    if (reviewBundle.board?.path || pathExists(paths.reviewBoardPngPath)) {
      validationEvidence.push(`review board=${reviewBundle.board?.path ?? paths.reviewBoardPngPath}`);
    }
    if ((screenshots.failed ?? 0) > 0) {
      validationMissing.push(`review bundle screenshot failures=${screenshots.failed}`);
    }
    if (!hasNonBlankPng(reviewBundle.board?.path ?? paths.reviewBoardPngPath)) {
      validationMissing.push(`review board PNG missing or blank: ${reviewBundle.board?.path ?? paths.reviewBoardPngPath}`);
    }
  }
  if (!validationSummary.exists) {
    validationEvidence.push('artifact audit can verify generated JSON/PNG evidence');
    validationMissing.push(
      'no persisted evidence for full relevant unit/integration tests, typecheck, lint, and possible simulator/emulator smoke check'
    );
  } else {
    validationEvidence.push(`validation report=${paths.validationReportPath}`);
    validationEvidence.push(
      `validation commands passed=${validationSummary.passed}/${validationSummary.total}`
    );
    for (const failedCommand of validationSummary.failed) {
      validationMissing.push(
        `validation command failed: ${failedCommand.label ?? failedCommand.id} (${failedCommand.commandLine})`
      );
    }
    for (const skippedCommand of validationSummary.skipped) {
      validationMissing.push(
        `${validationSkipName(skippedCommand)} validation skipped: ${skippedCommand.skipReason ?? skippedCommand.commandLine}`
      );
    }
  }
  addRequirement({
    requirements,
    id: 7,
    name: 'Verification commands',
    status: statusFromMissing(validationMissing),
    evidence: validationEvidence,
    missingEvidence: validationMissing,
  });

  const diffMissing = [];
  if (!compareSummary.exists || !compareSummary.hasRealUnityComparison) {
    diffMissing.push('No real Unity-vs-JS compare report exists, so remaining differences cannot be classified');
  } else if (compareSummary.unclassified > 0) {
    diffMissing.push(`Unclassified diffs remain: ${compareSummary.unclassified}`);
  }
  if (!pathExists(paths.classificationsPath)) {
    diffMissing.push(`Difference classification file missing: ${paths.classificationsPath}`);
  }
  addRequirement({
    requirements,
    id: 8,
    name: 'Remaining difference classification',
    status: diffMissing.length === 0 ? 'complete' : 'missing',
    evidence: compareSummary.exists ? [`unclassified=${compareSummary.unclassified}`] : [],
    missingEvidence: diffMissing,
  });

  const completeRequirements = requirements.filter((requirement) =>
    requirement.status === 'complete'
  ).length;

  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    complete: completeRequirements === requirements.length,
    summary: {
      totalRequirements: requirements.length,
      completeRequirements,
      incompleteRequirements: requirements.length - completeRequirements,
    },
    requirements,
    blockers,
  };
}

function writeAvatarParityGoalAudit(rawOptions = {}) {
  const outPath = rawOptions.outPath ?? DEFAULT_OUT_PATH;
  const audit = buildAvatarParityGoalAudit(rawOptions);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, `${JSON.stringify(audit, null, 2)}\n`);
  return audit;
}

function main() {
  const options = parseArgs(process.argv);
  if (options.help) {
    printHelp();
    return;
  }

  const audit = writeAvatarParityGoalAudit(options);
  console.log(
    `[avatar-parity-audit] complete=${audit.complete} `
    + `requirements=${audit.summary.completeRequirements}/${audit.summary.totalRequirements}`
  );
  console.log(`[avatar-parity-audit] out=${options.outPath}`);

  for (const requirement of audit.requirements) {
    if (requirement.status !== 'complete') {
      console.log(`[avatar-parity-audit] ${requirement.id}. ${requirement.status}: ${requirement.name}`);
    }
  }

  if (options.strict && !audit.complete) {
    process.exit(1);
  }
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(`[avatar-parity-audit] ${error.message}`);
    process.exit(1);
  }
}

module.exports = {
  buildAvatarParityGoalAudit,
  parseArgs,
  writeAvatarParityGoalAudit,
};
