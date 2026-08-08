#!/usr/bin/env node

/* eslint-disable no-console */

const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');

const APP_ROOT = path.resolve(__dirname, '..');
const DEFAULT_PARITY_ROOT = path.join(APP_ROOT, 'artifacts', 'avatar-js-parity');
const DEFAULT_SCREENSHOTS_REPORT_PATH = path.join(DEFAULT_PARITY_ROOT, 'screenshots-report.json');
const DEFAULT_GOAL_AUDIT_PATH = path.join(DEFAULT_PARITY_ROOT, 'goal-audit-report.json');
const DEFAULT_CAPTURE_REQUEST_PATH = path.join(DEFAULT_PARITY_ROOT, 'unity-capture-request.json');
const DEFAULT_VALIDATION_REPORT_PATH = path.join(DEFAULT_PARITY_ROOT, 'validation-report.json');
const DEFAULT_COMPARE_REPORT_PATH = path.join(DEFAULT_PARITY_ROOT, 'report', 'report.json');
const DEFAULT_BOARD_PNG_PATH = path.join(DEFAULT_PARITY_ROOT, 'review-board.png');
const DEFAULT_REPORT_PATH = path.join(DEFAULT_PARITY_ROOT, 'review-bundle.json');
const DEFAULT_MARKDOWN_PATH = path.join(DEFAULT_PARITY_ROOT, 'review-bundle.md');

const DIGITS = {
  0: ['111', '101', '101', '101', '111'],
  1: ['010', '110', '010', '010', '111'],
  2: ['111', '001', '111', '100', '111'],
  3: ['111', '001', '111', '001', '111'],
  4: ['101', '101', '111', '001', '001'],
  5: ['111', '100', '111', '001', '111'],
  6: ['111', '100', '111', '101', '111'],
  7: ['111', '001', '010', '010', '010'],
  8: ['111', '101', '111', '101', '111'],
  9: ['111', '101', '111', '001', '111'],
};

const TEXT_FONT = {
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '/': ['00001', '00010', '00100', '01000', '10000', '00000', '00000'],
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '10000', '11110', '00001', '00001', '11110'],
  '6': ['01110', '10000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '10101', '01010'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
};

function parseArgs(argv) {
  const options = {
    parityRoot: DEFAULT_PARITY_ROOT,
    screenshotsReportPath: DEFAULT_SCREENSHOTS_REPORT_PATH,
    goalAuditPath: DEFAULT_GOAL_AUDIT_PATH,
    captureRequestPath: DEFAULT_CAPTURE_REQUEST_PATH,
    validationReportPath: DEFAULT_VALIDATION_REPORT_PATH,
    compareReportPath: DEFAULT_COMPARE_REPORT_PATH,
    boardPngPath: DEFAULT_BOARD_PNG_PATH,
    reportPath: DEFAULT_REPORT_PATH,
    markdownPath: DEFAULT_MARKDOWN_PATH,
    tileWidth: 360,
    tileHeight: 260,
    help: false,
  };

  for (let index = 2; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--parity-root') {
      options.parityRoot = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--screenshots-report') {
      options.screenshotsReportPath = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--goal-audit') {
      options.goalAuditPath = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--capture-request') {
      options.captureRequestPath = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--validation-report') {
      options.validationReportPath = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--compare-report') {
      options.compareReportPath = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--board') {
      options.boardPngPath = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--report') {
      options.reportPath = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--md') {
      options.markdownPath = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--tile-width') {
      options.tileWidth = Number(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--tile-height') {
      options.tileHeight = Number(argv[index + 1]);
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
  node ./tools/export-avatar-parity-review-bundle.cjs [options]

Options:
  --parity-root <path>         Avatar parity artifact root.
  --screenshots-report <path>  Screenshot verification report.
  --goal-audit <path>          Goal audit report.
  --capture-request <path>     Unity capture request report.
  --validation-report <path>   Validation command report.
  --compare-report <path>      Unity/JS/Diff comparison report.
  --board <path>               Output PNG review board.
  --report <path>              Output JSON review bundle.
  --md <path>                  Output Markdown review index.
  --tile-width <number>        Review board tile width.
  --tile-height <number>       Review board tile height.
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

function normalizePath(filePath) {
  return String(filePath ?? '').split(path.sep).join('/');
}

function toReviewItems(screenshotsReport) {
  return (screenshotsReport.screenshots ?? []).map((screenshot, index) => ({
    index: index + 1,
    id: screenshot.id,
    label: screenshot.label,
    path: normalizePath(screenshot.path),
    status: screenshot.status,
    width: screenshot.width ?? null,
    height: screenshot.height ?? null,
    nonWhitePixels: screenshot.nonWhitePixels ?? null,
    includedInBoard: screenshot.status === 'verified',
  }));
}

function dedupeBlockers(blockers) {
  const seen = new Set();
  const deduped = [];
  for (const blocker of blockers.filter(Boolean)) {
    const key = `${blocker.type ?? 'unknown'}:${blocker.source ?? ''}:${blocker.message ?? ''}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    deduped.push(blocker);
  }
  return deduped;
}

function normalizeReviewCase(frameCase) {
  return {
    id: frameCase.id,
    status: frameCase.status,
    issues: frameCase.issues ?? [],
    unityReferencePng: frameCase.unityReferencePng ?? null,
    jsCandidatePng: frameCase.jsCandidatePng ?? null,
    diffPng: frameCase.diffPng ?? null,
  };
}

function reviewCaseKey(frameCase) {
  if (frameCase.avatarId && frameCase.motion) {
    return `${frameCase.avatarId}:${frameCase.motion}`;
  }
  const parts = String(frameCase.id ?? '').split(':');
  return parts.length >= 2 ? `${parts[0]}:${parts[1]}` : String(frameCase.id ?? '');
}

function isBetterRepresentative(candidate, current) {
  if (!current) {
    return true;
  }
  const candidateDistance = Math.abs((candidate.normalizedTime ?? 0.5) - 0.5);
  const currentDistance = Math.abs((current.normalizedTime ?? 0.5) - 0.5);
  return candidateDistance < currentDistance;
}

function selectSampleReviewCases(reviewCases) {
  const representativesByAvatarMotion = new Map();
  for (const frameCase of reviewCases) {
    const key = reviewCaseKey(frameCase);
    const current = representativesByAvatarMotion.get(key);
    if (isBetterRepresentative(frameCase, current)) {
      representativesByAvatarMotion.set(key, frameCase);
    }
  }
  const representatives = Array.from(representativesByAvatarMotion.values());
  return (representatives.length > 0 ? representatives : reviewCases)
    .slice(0, 12)
    .map(normalizeReviewCase);
}

function sortNumbers(values) {
  return Array.from(values).sort((a, b) => a - b);
}

function buildFrameCoverage(reviewCases) {
  const avatars = new Set();
  const motions = new Set();
  const normalizedTimes = new Set();
  const groups = new Map();

  for (const frameCase of reviewCases) {
    const avatarId = frameCase.avatarId ?? String(frameCase.id ?? '').split(':')[0] ?? '';
    const motion = frameCase.motion ?? String(frameCase.id ?? '').split(':')[1] ?? '';
    const normalizedTime = frameCase.normalizedTime;
    const key = `${avatarId}:${motion}`;
    avatars.add(avatarId);
    motions.add(motion);
    if (Number.isFinite(normalizedTime)) {
      normalizedTimes.add(normalizedTime);
    }
    if (!groups.has(key)) {
      groups.set(key, {
        avatarId,
        motion,
        totalFrames: 0,
        passedFrames: 0,
        failedFrames: 0,
        missingUnityFrames: 0,
        missingJsFrames: 0,
        normalizedTimes: new Set(),
      });
    }
    const group = groups.get(key);
    group.totalFrames += 1;
    if (frameCase.status === 'passed') {
      group.passedFrames += 1;
    } else {
      group.failedFrames += 1;
    }
    if ((frameCase.issues ?? []).includes('missing-unity')) {
      group.missingUnityFrames += 1;
    }
    if ((frameCase.issues ?? []).includes('missing-js')) {
      group.missingJsFrames += 1;
    }
    if (Number.isFinite(normalizedTime)) {
      group.normalizedTimes.add(normalizedTime);
    }
  }

  return {
    totalFrames: reviewCases.length,
    avatars: Array.from(avatars),
    motions: Array.from(motions),
    normalizedTimes: sortNumbers(normalizedTimes),
    groups: Array.from(groups.values()).map((group) => ({
      ...group,
      normalizedTimes: sortNumbers(group.normalizedTimes),
    })),
  };
}

function summarizeVisualComparison(compareReport) {
  if (!compareReport) {
    return {
      status: 'missing-report',
      totalFrames: 0,
      passedFrames: 0,
      failedFrames: 0,
      missingUnityFrames: 0,
      missingJsFrames: 0,
      issueCounts: {},
      sampleReviewCases: [],
      frameCoverage: buildFrameCoverage([]),
    };
  }

  const summary = compareReport.summary ?? {};
  const issueCounts = summary.issues ?? {};
  const missingUnityFrames = issueCounts['missing-unity'] ?? 0;
  const missingJsFrames = issueCounts['missing-js'] ?? 0;
  let status = 'ready-for-review';
  if (missingUnityFrames > 0) {
    status = 'blocked-missing-unity-reference';
  } else if (missingJsFrames > 0) {
    status = 'blocked-missing-js-candidate';
  } else if ((summary.failed ?? 0) > 0) {
    status = 'needs-review';
  }

  return {
    status,
    totalFrames: summary.total ?? 0,
    passedFrames: summary.passed ?? 0,
    failedFrames: summary.failed ?? 0,
    missingUnityFrames,
    missingJsFrames,
    issueCounts,
    sampleReviewCases: selectSampleReviewCases(compareReport.visualReview?.reviewCases ?? []),
    frameCoverage: buildFrameCoverage(compareReport.visualReview?.reviewCases ?? []),
  };
}

function buildAvatarParityReviewBundle(rawOptions = {}) {
  const options = {
    parityRoot: rawOptions.parityRoot ?? DEFAULT_PARITY_ROOT,
    screenshotsReportPath: rawOptions.screenshotsReportPath
      ?? path.join(rawOptions.parityRoot ?? DEFAULT_PARITY_ROOT, 'screenshots-report.json'),
    goalAuditPath: rawOptions.goalAuditPath
      ?? path.join(rawOptions.parityRoot ?? DEFAULT_PARITY_ROOT, 'goal-audit-report.json'),
    captureRequestPath: rawOptions.captureRequestPath
      ?? path.join(rawOptions.parityRoot ?? DEFAULT_PARITY_ROOT, 'unity-capture-request.json'),
    validationReportPath: rawOptions.validationReportPath
      ?? path.join(rawOptions.parityRoot ?? DEFAULT_PARITY_ROOT, 'validation-report.json'),
    compareReportPath: rawOptions.compareReportPath
      ?? path.join(rawOptions.parityRoot ?? DEFAULT_PARITY_ROOT, 'report', 'report.json'),
    boardPngPath: rawOptions.boardPngPath
      ?? path.join(rawOptions.parityRoot ?? DEFAULT_PARITY_ROOT, 'review-board.png'),
    now: rawOptions.now ?? (() => new Date()),
  };

  const screenshotsReport = readRequiredJson(
    options.screenshotsReportPath,
    'Avatar parity screenshots report'
  );
  const goalAudit = readJsonIfExists(options.goalAuditPath);
  const captureRequest = readJsonIfExists(options.captureRequestPath);
  const validationReport = readJsonIfExists(options.validationReportPath);
  const compareReport = readJsonIfExists(options.compareReportPath);
  const reviewItems = toReviewItems(screenshotsReport);
  const reviewable = reviewItems.filter((item) => item.includedInBoard).length;
  const screenshotFailed = screenshotsReport.summary?.failed ?? reviewItems.length - reviewable;
  const validationSummary = validationReport?.summary ?? {};
  const goalSummary = goalAudit?.summary ?? {};
  const captureSummary = captureRequest?.summary ?? {};
  const visualComparison = summarizeVisualComparison(compareReport);
  const status = screenshotFailed > 0
    ? 'not-reviewable'
    : goalAudit?.complete === true
      ? 'complete'
      : 'incomplete';

  return {
    schemaVersion: 1,
    generatedAt: options.now().toISOString(),
    status,
    board: {
      path: normalizePath(options.boardPngPath),
    },
    sourceReports: {
      screenshots: normalizePath(options.screenshotsReportPath),
      goalAudit: fs.existsSync(options.goalAuditPath) ? normalizePath(options.goalAuditPath) : null,
      unityCaptureRequest: fs.existsSync(options.captureRequestPath)
        ? normalizePath(options.captureRequestPath)
        : null,
      validation: fs.existsSync(options.validationReportPath)
        ? normalizePath(options.validationReportPath)
        : null,
      visualComparison: fs.existsSync(options.compareReportPath)
        ? normalizePath(options.compareReportPath)
        : null,
    },
    summary: {
      screenshots: {
        total: screenshotsReport.summary?.total ?? reviewItems.length,
        reviewable,
        failed: screenshotFailed,
      },
      goal: {
        complete: goalAudit?.complete ?? false,
        completeRequirements: goalSummary.completeRequirements ?? 0,
        totalRequirements: goalSummary.totalRequirements ?? 0,
      },
      validation: {
        passed: validationSummary.passed ?? 0,
        failed: validationSummary.failed ?? 0,
        skipped: validationSummary.skipped ?? 0,
      },
      unityCapture: {
        expectedFrames: captureSummary.expectedFrames ?? 0,
        capturedFrames: captureSummary.capturedFrames ?? 0,
        verifiedFrames: captureSummary.verifiedFrames ?? 0,
      },
      visualComparison,
    },
    blockers: dedupeBlockers([
      ...(goalAudit?.blockers ?? []),
      ...(captureRequest?.currentBlockers ?? []),
    ]),
    reviewItems,
  };
}

function setPixel(png, x, y, rgba) {
  if (x < 0 || y < 0 || x >= png.width || y >= png.height) {
    return;
  }
  const index = (y * png.width + x) * 4;
  png.data[index] = rgba[0];
  png.data[index + 1] = rgba[1];
  png.data[index + 2] = rgba[2];
  png.data[index + 3] = rgba[3];
}

function fillRect(png, x, y, width, height, rgba) {
  for (let yy = y; yy < y + height; yy += 1) {
    for (let xx = x; xx < x + width; xx += 1) {
      setPixel(png, xx, yy, rgba);
    }
  }
}

function strokeRect(png, x, y, width, height, rgba) {
  fillRect(png, x, y, width, 1, rgba);
  fillRect(png, x, y + height - 1, width, 1, rgba);
  fillRect(png, x, y, 1, height, rgba);
  fillRect(png, x + width - 1, y, 1, height, rgba);
}

function drawDigit(png, digit, x, y, scale, rgba) {
  const pattern = DIGITS[String(digit)];
  if (!pattern) {
    return;
  }
  for (let row = 0; row < pattern.length; row += 1) {
    for (let column = 0; column < pattern[row].length; column += 1) {
      if (pattern[row][column] === '1') {
        fillRect(png, x + column * scale, y + row * scale, scale, scale, rgba);
      }
    }
  }
}

function drawNumber(png, number, x, y, scale, rgba) {
  String(number).split('').forEach((digit, offset) => {
    drawDigit(png, digit, x + offset * scale * 4, y, scale, rgba);
  });
}

function drawText(png, text, x, y, scale, rgba) {
  let cursorX = x;
  for (const char of String(text).toUpperCase()) {
    const glyph = TEXT_FONT[char] ?? TEXT_FONT[' '];
    for (let glyphY = 0; glyphY < glyph.length; glyphY += 1) {
      for (let glyphX = 0; glyphX < glyph[glyphY].length; glyphX += 1) {
        if (glyph[glyphY][glyphX] === '1') {
          fillRect(png, cursorX + glyphX * scale, y + glyphY * scale, scale, scale, rgba);
        }
      }
    }
    cursorX += 6 * scale;
  }
}

function pasteScaled({ target, source, x, y, width, height }) {
  for (let yy = 0; yy < height; yy += 1) {
    const sourceY = Math.min(source.height - 1, Math.floor((yy / height) * source.height));
    for (let xx = 0; xx < width; xx += 1) {
      const sourceX = Math.min(source.width - 1, Math.floor((xx / width) * source.width));
      const sourceIndex = (sourceY * source.width + sourceX) * 4;
      const targetIndex = ((y + yy) * target.width + x + xx) * 4;
      target.data[targetIndex] = source.data[sourceIndex];
      target.data[targetIndex + 1] = source.data[sourceIndex + 1];
      target.data[targetIndex + 2] = source.data[sourceIndex + 2];
      target.data[targetIndex + 3] = source.data[sourceIndex + 3];
    }
  }
}

function countNonWhitePixels(png) {
  let count = 0;
  for (let index = 0; index < png.data.length; index += 4) {
    const white =
      png.data[index] > 248
      && png.data[index + 1] > 248
      && png.data[index + 2] > 248
      && png.data[index + 3] === 255;
    if (!white) {
      count += 1;
    }
  }
  return count;
}

function buildStatusPanel(bundle) {
  return {
    status: bundle.status,
    visualComparison: bundle.summary.visualComparison.status,
    missingUnityFrames: bundle.summary.visualComparison.missingUnityFrames,
    missingDeviceCapture: bundle.blockers.some((blocker) =>
      blocker.type === 'device-share-export-capture-missing'
    ),
    passedFrames: bundle.summary.visualComparison.passedFrames,
    totalFrames: bundle.summary.visualComparison.totalFrames,
  };
}

function renderStatusPanel(board, statusPanel, width, height) {
  fillRect(board, 0, 0, width, height, [24, 32, 42, 255]);
  fillRect(board, 0, height - 2, width, 2, [5, 150, 105, 255]);
  drawText(board, 'AVATAR PARITY REVIEW', 12, 10, 2, [255, 255, 255, 255]);
  drawText(board, statusPanel.status, 12, 36, 1, [196, 231, 255, 255]);
  drawText(
    board,
    `FRAMES ${statusPanel.passedFrames}/${statusPanel.totalFrames}`,
    110,
    36,
    1,
    [196, 231, 255, 255]
  );
  drawText(
    board,
    `UNITY MISSING ${statusPanel.missingUnityFrames}`,
    12,
    54,
    1,
    [255, 218, 185, 255]
  );
  if (statusPanel.missingDeviceCapture) {
    drawText(board, 'DEVICE MISSING', 170, 54, 1, [255, 218, 185, 255]);
  }
}

function renderReviewBoard({ bundle, boardPngPath, tileWidth, tileHeight }) {
  const items = bundle.reviewItems.filter((item) => item.includedInBoard);
  if (items.length === 0) {
    throw new Error('No verified screenshots are available for the review board');
  }

  const columns = Math.min(2, items.length);
  const rows = Math.ceil(items.length / columns);
  const padding = 12;
  const statusPanelHeight = 72;
  const statusPanel = buildStatusPanel(bundle);
  const width = padding * 2 + columns * tileWidth;
  const height = statusPanelHeight + padding * 2 + rows * tileHeight;
  const board = new PNG({ width, height });
  fillRect(board, 0, 0, width, height, [255, 255, 255, 255]);
  renderStatusPanel(board, statusPanel, width, statusPanelHeight);

  items.forEach((item, itemIndex) => {
    const column = itemIndex % columns;
    const row = Math.floor(itemIndex / columns);
    const tileX = padding + column * tileWidth;
    const tileY = statusPanelHeight + padding + row * tileHeight;
    fillRect(board, tileX, tileY, tileWidth, tileHeight, [246, 248, 250, 255]);
    strokeRect(board, tileX, tileY, tileWidth, tileHeight, [18, 24, 31, 255]);
    fillRect(board, tileX + 1, tileY + 1, tileWidth - 2, 18, [34, 43, 52, 255]);
    drawNumber(board, item.index, tileX + 7, tileY + 5, 2, [255, 255, 255, 255]);

    const source = PNG.sync.read(fs.readFileSync(item.path));
    const maxWidth = tileWidth - 16;
    const maxHeight = tileHeight - 30;
    const ratio = Math.min(maxWidth / source.width, maxHeight / source.height);
    const scaledWidth = Math.max(1, Math.round(source.width * ratio));
    const scaledHeight = Math.max(1, Math.round(source.height * ratio));
    const imageX = tileX + Math.floor((tileWidth - scaledWidth) / 2);
    const imageY = tileY + 24 + Math.floor((maxHeight - scaledHeight) / 2);

    pasteScaled({
      target: board,
      source,
      x: imageX,
      y: imageY,
      width: scaledWidth,
      height: scaledHeight,
    });
  });

  fs.mkdirSync(path.dirname(boardPngPath), { recursive: true });
  fs.writeFileSync(boardPngPath, PNG.sync.write(board));
  return {
    path: normalizePath(boardPngPath),
    width,
    height,
    nonWhitePixels: countNonWhitePixels(board),
    statusPanel,
  };
}

function markdownValue(value) {
  return String(value ?? '').replace(/\|/g, '\\|');
}

function buildReviewBundleMarkdown(bundle) {
  const lines = [
    '# Avatar Parity Review Bundle',
    '',
    `Generated: ${bundle.generatedAt}`,
    `Status: ${bundle.status}`,
    `Review board: ${bundle.board.path}`,
    '',
    '## Summary',
    '',
    `- Screenshots: ${bundle.summary.screenshots.reviewable}/${bundle.summary.screenshots.total} reviewable, failed=${bundle.summary.screenshots.failed}`,
    `- Goal audit: ${bundle.summary.goal.completeRequirements}/${bundle.summary.goal.totalRequirements} requirements complete`,
    `- Validation: passed=${bundle.summary.validation.passed}, failed=${bundle.summary.validation.failed}, skipped=${bundle.summary.validation.skipped}`,
    `- Unity capture: expected=${bundle.summary.unityCapture.expectedFrames}, captured=${bundle.summary.unityCapture.capturedFrames}, verified=${bundle.summary.unityCapture.verifiedFrames}`,
    `- Visual comparison: ${bundle.summary.visualComparison.status}, frames=${bundle.summary.visualComparison.passedFrames}/${bundle.summary.visualComparison.totalFrames}, missing Unity frames=${bundle.summary.visualComparison.missingUnityFrames}, missing JS frames=${bundle.summary.visualComparison.missingJsFrames}`,
    '',
    '## Blockers',
    '',
  ];

  if (bundle.blockers.length === 0) {
    lines.push('- None recorded.');
  } else {
    for (const blocker of bundle.blockers) {
      lines.push(`- ${blocker.type}: ${blocker.message ?? blocker.source ?? 'recorded blocker'}`);
    }
  }

  lines.push(
    '',
    '## Visual Comparison Samples',
    '',
    '| Frame | Status | Issues | Unity PNG | JS PNG | Diff PNG |',
    '| --- | --- | --- | --- | --- | --- |'
  );

  const sampleReviewCases = bundle.summary.visualComparison.sampleReviewCases ?? [];
  if (sampleReviewCases.length === 0) {
    lines.push('| n/a | n/a | n/a | n/a | n/a | n/a |');
  } else {
    for (const frameCase of sampleReviewCases) {
      lines.push(
        `| ${markdownValue(frameCase.id)} | ${markdownValue(frameCase.status)} | ${markdownValue((frameCase.issues ?? []).join(', '))} | ${markdownValue(frameCase.unityReferencePng)} | ${markdownValue(frameCase.jsCandidatePng)} | ${markdownValue(frameCase.diffPng)} |`
      );
    }
  }

  const frameCoverage = bundle.summary.visualComparison.frameCoverage;
  lines.push(
    '',
    '## Visual Comparison Coverage',
    '',
    `Frames: ${frameCoverage.totalFrames}`,
    `Avatars: ${frameCoverage.avatars.join(', ')}`,
    `Motions: ${frameCoverage.motions.join(', ')}`,
    `Normalized times: ${frameCoverage.normalizedTimes.join(', ')}`,
    '',
    '| Avatar | Motion | Frames | Missing Unity | Times |',
    '| --- | --- | --- | --- | --- |'
  );
  for (const group of frameCoverage.groups) {
    lines.push(
      `| ${markdownValue(group.avatarId)} | ${markdownValue(group.motion)} | ${group.totalFrames} | ${group.missingUnityFrames} | ${markdownValue(group.normalizedTimes.join(', '))} |`
    );
  }

  lines.push(
    '',
    '## Review Board Index',
    '',
    '| Tile | Screenshot | Status | Source PNG |',
    '| --- | --- | --- | --- |'
  );
  for (const item of bundle.reviewItems) {
    lines.push(
      `| ${item.index} | ${markdownValue(item.label)} | ${markdownValue(item.status)} | ${markdownValue(item.path)} |`
    );
  }

  lines.push('');
  return `${lines.join('\n')}\n`;
}

function writeAvatarParityReviewBundle(rawOptions = {}) {
  const options = {
    parityRoot: rawOptions.parityRoot ?? DEFAULT_PARITY_ROOT,
    boardPngPath: rawOptions.boardPngPath ?? DEFAULT_BOARD_PNG_PATH,
    reportPath: rawOptions.reportPath ?? DEFAULT_REPORT_PATH,
    markdownPath: rawOptions.markdownPath ?? DEFAULT_MARKDOWN_PATH,
    tileWidth: rawOptions.tileWidth ?? 360,
    tileHeight: rawOptions.tileHeight ?? 260,
    ...rawOptions,
  };
  const bundle = buildAvatarParityReviewBundle(options);
  const board = renderReviewBoard({
    bundle,
    boardPngPath: options.boardPngPath,
    tileWidth: options.tileWidth,
    tileHeight: options.tileHeight,
  });
  const output = {
    ...bundle,
    board,
  };

  fs.mkdirSync(path.dirname(options.reportPath), { recursive: true });
  fs.writeFileSync(options.reportPath, `${JSON.stringify(output, null, 2)}\n`);
  if (options.markdownPath) {
    fs.mkdirSync(path.dirname(options.markdownPath), { recursive: true });
    fs.writeFileSync(options.markdownPath, buildReviewBundleMarkdown(output));
  }
  return output;
}

function main() {
  const options = parseArgs(process.argv);
  if (options.help) {
    printHelp();
    return;
  }

  const bundle = writeAvatarParityReviewBundle(options);
  console.log(
    `[avatar-parity-review-bundle] status=${bundle.status} `
    + `screenshots=${bundle.summary.screenshots.reviewable}/${bundle.summary.screenshots.total}`
  );
  console.log(`[avatar-parity-review-bundle] board=${bundle.board.path}`);
  console.log(`[avatar-parity-review-bundle] report=${options.reportPath}`);
  if (bundle.summary.screenshots.failed > 0) {
    process.exit(1);
  }
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(`[avatar-parity-review-bundle] ${error.message}`);
    process.exit(1);
  }
}

module.exports = {
  buildReviewBundleMarkdown,
  buildAvatarParityReviewBundle,
  parseArgs,
  writeAvatarParityReviewBundle,
};
