#!/usr/bin/env node

/* eslint-disable no-console */

const fs = require('fs');
const path = require('path');

const APP_ROOT = path.resolve(__dirname, '..');
const DEFAULT_PARITY_ROOT = path.join(APP_ROOT, 'artifacts', 'avatar-js-parity');
const DEFAULT_REPORT_PATH = path.join(DEFAULT_PARITY_ROOT, 'report', 'report.json');
const DEFAULT_CLASSIFICATION_PATH = path.join(
  DEFAULT_PARITY_ROOT,
  'diff-classifications.json'
);

const VALID_REVIEW_CLASSIFICATIONS = new Set([
  'fixed',
  'intentional difference',
  'follow-up parity issue',
]);

const NON_DIFF_ISSUES = new Set([
  'missing-unity',
  'missing-js',
  'invalid-unity-png',
  'invalid-js-png',
  'dimension-mismatch',
  'blank-unity',
  'blank-js',
]);

function parseArgs(argv) {
  const options = {
    reportPath: DEFAULT_REPORT_PATH,
    classificationPath: DEFAULT_CLASSIFICATION_PATH,
    help: false,
  };

  for (let index = 2; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--report') {
      options.reportPath = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--classifications') {
      options.classificationPath = path.resolve(argv[index + 1]);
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
  node ./tools/sync-avatar-diff-classifications.cjs [options]

Options:
  --report <path>           Avatar parity compare report JSON.
  --classifications <path>  Diff classification JSON to create/update.
`);
}

function readJsonIfExists(filePath) {
  if (!fs.existsSync(filePath)) {
    return null;
  }
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function normalizeClassifications(rawClassifications) {
  const source = rawClassifications?.classifications ?? {};
  const result = {};
  const errors = [];

  for (const [key, value] of Object.entries(source)) {
    const classification = value?.classification ?? value?.status;
    if (!VALID_REVIEW_CLASSIFICATIONS.has(classification)) {
      errors.push(`${key}: classification must be one of ${Array.from(VALID_REVIEW_CLASSIFICATIONS).join(', ')}`);
      continue;
    }
    result[key] = {
      classification,
      ...(typeof value.category === 'string' && value.category.trim()
        ? { category: value.category.trim() }
        : {}),
      ...(typeof value.note === 'string' && value.note.trim()
        ? { note: value.note.trim() }
        : {}),
      ...(typeof value.reviewedAt === 'string' && value.reviewedAt.trim()
        ? { reviewedAt: value.reviewedAt.trim() }
        : {}),
    };
  }

  if (errors.length > 0) {
    throw new Error(`Invalid diff classifications:\n${errors.map((error) => `- ${error}`).join('\n')}`);
  }

  return result;
}

function hasAnyIssue(frameCase, issueSet) {
  return (frameCase.issues ?? []).some((issue) => issueSet.has(issue));
}

function buildReviewQueue(compareReport) {
  return (compareReport?.cases ?? [])
    .filter((frameCase) => (frameCase.issues ?? []).includes('unclassified-diff'))
    .map((frameCase) => ({
      id: frameCase.id,
      relativePath: frameCase.normalizedRelativePath ?? frameCase.relativePath,
      issues: frameCase.issues ?? [],
      ...(Array.isArray(frameCase.paritySignals)
        ? { paritySignals: frameCase.paritySignals }
        : {}),
      ...(typeof frameCase.diffRatio === 'number' ? { diffRatio: frameCase.diffRatio } : {}),
    }));
}

function buildNonDiffBlockers(compareReport) {
  return (compareReport?.cases ?? [])
    .filter((frameCase) => hasAnyIssue(frameCase, NON_DIFF_ISSUES))
    .map((frameCase) => ({
      id: frameCase.id,
      relativePath: frameCase.normalizedRelativePath ?? frameCase.relativePath,
      issues: (frameCase.issues ?? []).filter((issue) => NON_DIFF_ISSUES.has(issue)),
    }));
}

function syncAvatarDiffClassifications(rawOptions = {}) {
  const options = {
    reportPath: rawOptions.reportPath ?? DEFAULT_REPORT_PATH,
    classificationPath: rawOptions.classificationPath ?? DEFAULT_CLASSIFICATION_PATH,
  };
  const now = rawOptions.now ?? (() => new Date());
  const compareReport = readJsonIfExists(options.reportPath);
  const existing = readJsonIfExists(options.classificationPath);
  const classifications = normalizeClassifications(existing);
  const reviewQueue = buildReviewQueue(compareReport);
  const nonDiffBlockers = buildNonDiffBlockers(compareReport);
  const status = !compareReport
    ? 'waiting-for-compare-report'
    : reviewQueue.length > 0
      ? 'pending-review'
      : 'ready';

  const output = {
    schemaVersion: 1,
    generatedAt: now().toISOString(),
    status,
    compareReportPath: options.reportPath,
    allowedClassifications: Array.from(VALID_REVIEW_CLASSIFICATIONS),
    classifications,
    reviewQueue,
    nonDiffBlockers,
    summary: {
      existingClassifications: Object.keys(classifications).length,
      pendingReview: reviewQueue.length,
      nonDiffBlockers: nonDiffBlockers.length,
    },
  };

  fs.mkdirSync(path.dirname(options.classificationPath), { recursive: true });
  fs.writeFileSync(options.classificationPath, `${JSON.stringify(output, null, 2)}\n`);
  return output;
}

function main() {
  const options = parseArgs(process.argv);
  if (options.help) {
    printHelp();
    return;
  }

  const result = syncAvatarDiffClassifications(options);
  console.log(
    `[avatar-diff-classifications] status=${result.status} `
    + `pending=${result.summary.pendingReview} blockers=${result.summary.nonDiffBlockers}`
  );
  console.log(`[avatar-diff-classifications] out=${options.classificationPath}`);
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(`[avatar-diff-classifications] ${error.message}`);
    process.exit(1);
  }
}

module.exports = {
  parseArgs,
  syncAvatarDiffClassifications,
};
