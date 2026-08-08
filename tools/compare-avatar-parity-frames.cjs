#!/usr/bin/env node

/* eslint-disable no-console */

const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');

const APP_ROOT = path.resolve(__dirname, '..');
const DEFAULT_MATRIX_PATH = path.join(APP_ROOT, 'docs', 'avatar-js-parity-matrix.json');
const DEFAULT_PARITY_ROOT = path.join(APP_ROOT, 'artifacts', 'avatar-js-parity');
const DEFAULT_UNITY_DIR = path.join(DEFAULT_PARITY_ROOT, 'unity');
const DEFAULT_JS_DIR = path.join(DEFAULT_PARITY_ROOT, 'js');
const DEFAULT_OUT_DIR = path.join(DEFAULT_PARITY_ROOT, 'report');
const DEFAULT_CLASSIFICATION_PATH = path.join(DEFAULT_PARITY_ROOT, 'diff-classifications.json');
const DEFAULT_MAX_DIFF_RATIO = 0.01;
const DEFAULT_PIXEL_THRESHOLD = 12;
const DEFAULT_BACKGROUND_THRESHOLD = 12;
const DEFAULT_MIN_CONTENT_PIXELS = 20;
const CONTACT_SHEET_MARGIN = 18;
const CONTACT_SHEET_LABEL_WIDTH = 168;
const CONTACT_SHEET_CELL_WIDTH = 164;
const CONTACT_SHEET_ROW_HEIGHT = 116;
const CONTACT_SHEET_HEADER_HEIGHT = 58;
const CONTACT_SHEET_AVATAR_GAP = 28;
const CONTACT_SHEET_THUMB_SIZE = 48;

const REQUIRED_ISSUE_STATUSES = new Set([
  'missing-unity',
  'missing-js',
  'invalid-unity-png',
  'invalid-js-png',
  'dimension-mismatch',
  'blank-unity',
  'blank-js',
  'diff-threshold-exceeded',
  'unclassified-diff',
  'stale-fixed-classification',
]);

const VALID_REVIEW_CLASSIFICATIONS = new Set([
  'fixed',
  'intentional difference',
  'follow-up parity issue',
]);

const DIFF_PARITY_SIGNALS = [
  'wrong-part-or-slot',
  'wrong-draw-order',
  'wrong-pivot-sourceRect-scale-rotation-or-axis',
  'wrong-hair-tint',
  'wrong-normalized-time-pose',
  'clipping-or-z-order',
];

const FAILURE_CATEGORY_CATALOG = [
  {
    id: 'blank-render',
    objectiveLabel: 'blank render',
    handling: 'automatic-failure',
    issueStatuses: ['blank-unity', 'blank-js'],
  },
  {
    id: 'missing-part',
    objectiveLabel: 'missing part',
    handling: 'explicit-review-signal',
    paritySignals: ['wrong-part-or-slot'],
  },
  {
    id: 'wrong-part',
    objectiveLabel: 'wrong part',
    handling: 'explicit-review-signal',
    paritySignals: ['wrong-part-or-slot'],
  },
  {
    id: 'wrong-draw-order',
    objectiveLabel: 'wrong draw order',
    handling: 'explicit-review-signal',
    paritySignals: ['wrong-draw-order'],
  },
  {
    id: 'wrong-transform',
    objectiveLabel: 'wrong pivot, sourceRect, scale, rotation, or y-axis direction',
    handling: 'explicit-review-signal',
    paritySignals: ['wrong-pivot-sourceRect-scale-rotation-or-axis'],
  },
  {
    id: 'wrong-hair-tint',
    objectiveLabel: 'wrong hair tint',
    handling: 'explicit-review-signal',
    paritySignals: ['wrong-hair-tint'],
  },
  {
    id: 'wrong-normalized-time-pose',
    objectiveLabel: 'wrong normalized-time pose',
    handling: 'explicit-review-signal',
    paritySignals: ['wrong-normalized-time-pose'],
  },
  {
    id: 'clipping',
    objectiveLabel: 'clipping',
    handling: 'explicit-review-signal',
    paritySignals: ['clipping-or-z-order'],
  },
];

function parseArgs(argv) {
  const options = {
    matrixPath: DEFAULT_MATRIX_PATH,
    unityDir: DEFAULT_UNITY_DIR,
    jsDir: DEFAULT_JS_DIR,
    outDir: DEFAULT_OUT_DIR,
    classificationPath: DEFAULT_CLASSIFICATION_PATH,
    maxDiffRatio: DEFAULT_MAX_DIFF_RATIO,
    pixelThreshold: DEFAULT_PIXEL_THRESHOLD,
    backgroundThreshold: DEFAULT_BACKGROUND_THRESHOLD,
    minContentPixels: DEFAULT_MIN_CONTENT_PIXELS,
    list: false,
    help: false,
  };

  for (let index = 2; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--matrix') {
      options.matrixPath = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--unity-dir') {
      options.unityDir = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--js-dir') {
      options.jsDir = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--out-dir') {
      options.outDir = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--classifications') {
      options.classificationPath = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--max-diff-ratio') {
      options.maxDiffRatio = Number(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--pixel-threshold') {
      options.pixelThreshold = Number(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--background-threshold') {
      options.backgroundThreshold = Number(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--min-content-pixels') {
      options.minContentPixels = Number(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--list') {
      options.list = true;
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
  node ./tools/compare-avatar-parity-frames.cjs [options]

Options:
  --list                         Print required frame paths without comparing PNGs.
  --matrix <path>                Parity matrix JSON. Default: docs/avatar-js-parity-matrix.json
  --unity-dir <path>             Unity reference frame root.
  --js-dir <path>                JS candidate frame root.
  --out-dir <path>               Report and diff output directory.
  --classifications <path>       Review classifications JSON for remaining diffs.
  --max-diff-ratio <number>      Maximum changed-pixel ratio. Default: ${DEFAULT_MAX_DIFF_RATIO}
  --pixel-threshold <number>     Per-channel delta that marks a pixel changed. Default: ${DEFAULT_PIXEL_THRESHOLD}
  --background-threshold <num>   Background distance for blank detection. Default: ${DEFAULT_BACKGROUND_THRESHOLD}
  --min-content-pixels <number>  Minimum non-background pixels. Default: ${DEFAULT_MIN_CONTENT_PIXELS}
`);
}

function readJsonFile(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function normalizeFramePath(filePath) {
  return filePath.split(path.sep).join('/');
}

function assertFiniteNumber(value, label) {
  if (!Number.isFinite(value)) {
    throw new Error(`${label} must be a finite number`);
  }
}

function validateOptions(options) {
  assertFiniteNumber(options.maxDiffRatio, '--max-diff-ratio');
  assertFiniteNumber(options.pixelThreshold, '--pixel-threshold');
  assertFiniteNumber(options.backgroundThreshold, '--background-threshold');
  assertFiniteNumber(options.minContentPixels, '--min-content-pixels');
  if (options.maxDiffRatio < 0 || options.maxDiffRatio > 1) {
    throw new Error('--max-diff-ratio must be between 0 and 1');
  }
  if (options.pixelThreshold < 0 || options.pixelThreshold > 255) {
    throw new Error('--pixel-threshold must be between 0 and 255');
  }
}

function validateMatrix(matrix) {
  const errors = [];
  if (!matrix || typeof matrix !== 'object') {
    errors.push('matrix must be an object');
  }
  if (matrix.schemaVersion !== 1) {
    errors.push('schemaVersion must be 1');
  }
  if (!Array.isArray(matrix.avatars) || matrix.avatars.length === 0) {
    errors.push('avatars must be a non-empty array');
  }
  if (!Array.isArray(matrix.motions) || matrix.motions.length === 0) {
    errors.push('motions must be a non-empty array');
  }
  if (!Array.isArray(matrix.normalizedTimes) || matrix.normalizedTimes.length === 0) {
    errors.push('normalizedTimes must be a non-empty array');
  }
  if (
    !matrix.renderConfig
    || !matrix.renderConfig.canvas
    || !Number.isFinite(matrix.renderConfig.canvas.width)
    || !Number.isFinite(matrix.renderConfig.canvas.height)
  ) {
    errors.push('renderConfig.canvas.width and height are required');
  }

  for (const avatar of matrix.avatars ?? []) {
    if (!avatar.id || typeof avatar.id !== 'string') {
      errors.push('avatar.id must be a string');
    }
    if (!Array.isArray(avatar.items)) {
      errors.push(`avatar ${avatar.id ?? '<missing>'} items must be an array`);
    }
  }

  for (const time of matrix.normalizedTimes ?? []) {
    if (!Number.isFinite(time) || time < 0 || time > 1) {
      errors.push(`normalizedTime must be between 0 and 1: ${time}`);
    }
  }

  if (errors.length > 0) {
    throw new Error(`Invalid parity matrix:\n${errors.map((error) => `- ${error}`).join('\n')}`);
  }
}

function normalizeReviewClassification(value) {
  if (!value || typeof value !== 'object') {
    return null;
  }

  const classification = value.classification ?? value.status;
  if (!VALID_REVIEW_CLASSIFICATIONS.has(classification)) {
    return null;
  }

  return {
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

function readReviewClassifications(classificationPath) {
  if (!classificationPath || !fs.existsSync(classificationPath)) {
    return {
      path: classificationPath,
      found: false,
      entries: {},
    };
  }

  const data = readJsonFile(classificationPath);
  const sourceEntries = data.classifications ?? data;
  if (!sourceEntries || typeof sourceEntries !== 'object' || Array.isArray(sourceEntries)) {
    throw new Error('Review classifications must be an object or { "classifications": { ... } }');
  }

  const entries = {};
  const errors = [];
  for (const [key, value] of Object.entries(sourceEntries)) {
    const normalized = normalizeReviewClassification(value);
    if (!normalized) {
      errors.push(`${key}: classification must be one of ${Array.from(VALID_REVIEW_CLASSIFICATIONS).join(', ')}`);
      continue;
    }
    entries[key] = normalized;
  }

  if (errors.length > 0) {
    throw new Error(`Invalid review classifications:\n${errors.map((error) => `- ${error}`).join('\n')}`);
  }

  return {
    path: classificationPath,
    found: true,
    entries,
  };
}

function getReviewClassification(frameCase, reviewClassifications) {
  if (!reviewClassifications) {
    return null;
  }

  const relativePath = normalizeFramePath(frameCase.relativePath);
  return reviewClassifications[frameCase.id] ?? reviewClassifications[relativePath] ?? null;
}

function formatTimeKey(normalizedTime) {
  return `t${normalizedTime.toFixed(2)}`;
}

function buildFrameCases(matrix) {
  const cases = [];
  for (const avatar of matrix.avatars) {
    for (const motion of matrix.motions) {
      for (const normalizedTime of matrix.normalizedTimes) {
        const timeKey = formatTimeKey(normalizedTime);
        const relativePath = path.join(avatar.id, motion, `${timeKey}.png`);
        const normalizedRelativePath = normalizeFramePath(relativePath);
        cases.push({
          id: `${avatar.id}:${motion}:${timeKey}`,
          avatarId: avatar.id,
          avatarLabel: avatar.label ?? avatar.id,
          motion,
          normalizedTime,
          timeKey,
          relativePath,
          normalizedRelativePath,
          avatar,
          renderConfig: matrix.renderConfig,
        });
      }
    }
  }
  return cases;
}

function parseHexColor(colorHex) {
  const value = typeof colorHex === 'string' ? colorHex.trim() : '';
  const match = /^#?([0-9a-fA-F]{6})$/.exec(value);
  if (!match) {
    return null;
  }
  const numeric = Number.parseInt(match[1], 16);
  return {
    r: (numeric >> 16) & 255,
    g: (numeric >> 8) & 255,
    b: numeric & 255,
    a: 255,
  };
}

function readPng(filePath) {
  try {
    return {
      png: PNG.sync.read(fs.readFileSync(filePath)),
      error: null,
    };
  } catch (error) {
    return {
      png: null,
      error,
    };
  }
}

function colorDistance(pixel, color) {
  return Math.max(
    Math.abs(pixel.r - color.r),
    Math.abs(pixel.g - color.g),
    Math.abs(pixel.b - color.b),
    Math.abs(pixel.a - color.a)
  );
}

function countContentPixels(png, backgroundColor, backgroundThreshold) {
  const background = parseHexColor(backgroundColor);
  let contentPixels = 0;

  for (let index = 0; index < png.data.length; index += 4) {
    const pixel = {
      r: png.data[index],
      g: png.data[index + 1],
      b: png.data[index + 2],
      a: png.data[index + 3],
    };

    if (background) {
      if (colorDistance(pixel, background) > backgroundThreshold) {
        contentPixels += 1;
      }
      continue;
    }

    if (pixel.a > backgroundThreshold) {
      contentPixels += 1;
    }
  }

  return contentPixels;
}

function comparePixels(referencePng, candidatePng, { pixelThreshold }) {
  const diff = new PNG({ width: referencePng.width, height: referencePng.height });
  let changedPixels = 0;
  let totalAbsoluteDelta = 0;

  for (let index = 0; index < referencePng.data.length; index += 4) {
    const rDelta = Math.abs(referencePng.data[index] - candidatePng.data[index]);
    const gDelta = Math.abs(referencePng.data[index + 1] - candidatePng.data[index + 1]);
    const bDelta = Math.abs(referencePng.data[index + 2] - candidatePng.data[index + 2]);
    const aDelta = Math.abs(referencePng.data[index + 3] - candidatePng.data[index + 3]);
    const maxDelta = Math.max(rDelta, gDelta, bDelta, aDelta);
    const changed = maxDelta > pixelThreshold;

    if (changed) {
      changedPixels += 1;
      diff.data[index] = 255;
      diff.data[index + 1] = 0;
      diff.data[index + 2] = 0;
      diff.data[index + 3] = 255;
    } else {
      const grey = Math.round(
        (referencePng.data[index] + referencePng.data[index + 1] + referencePng.data[index + 2]) / 3
      );
      diff.data[index] = grey;
      diff.data[index + 1] = grey;
      diff.data[index + 2] = grey;
      diff.data[index + 3] = 90;
    }

    totalAbsoluteDelta += rDelta + gDelta + bDelta + aDelta;
  }

  const totalPixels = referencePng.width * referencePng.height;
  return {
    changedPixels,
    totalPixels,
    diffRatio: totalPixels === 0 ? 1 : changedPixels / totalPixels,
    totalAbsoluteDelta,
    diff,
  };
}

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function writeDiffImage(outDir, frameCase, diff) {
  const diffPath = path.join(outDir, 'diffs', frameCase.relativePath);
  ensureDir(path.dirname(diffPath));
  fs.writeFileSync(diffPath, PNG.sync.write(diff));
  return diffPath;
}

const FONT_5X7 = {
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ':': ['00000', '01100', '01100', '00000', '01100', '01100', '00000'],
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
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '10101', '01010'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
};

function putPixel(png, x, y, color) {
  if (x < 0 || y < 0 || x >= png.width || y >= png.height) {
    return;
  }
  const index = (y * png.width + x) * 4;
  png.data[index] = color.r;
  png.data[index + 1] = color.g;
  png.data[index + 2] = color.b;
  png.data[index + 3] = color.a;
}

function getPixel(png, x, y) {
  const index = (y * png.width + x) * 4;
  return {
    r: png.data[index],
    g: png.data[index + 1],
    b: png.data[index + 2],
    a: png.data[index + 3],
  };
}

function fillRect(png, x, y, width, height, color) {
  for (let targetY = y; targetY < y + height; targetY += 1) {
    for (let targetX = x; targetX < x + width; targetX += 1) {
      putPixel(png, targetX, targetY, color);
    }
  }
}

function strokeRect(png, x, y, width, height, color) {
  fillRect(png, x, y, width, 1, color);
  fillRect(png, x, y + height - 1, width, 1, color);
  fillRect(png, x, y, 1, height, color);
  fillRect(png, x + width - 1, y, 1, height, color);
}

function drawText(png, text, x, y, color, scale = 2) {
  const normalized = String(text).toUpperCase();
  let cursorX = x;
  for (const char of normalized) {
    const glyph = FONT_5X7[char] ?? FONT_5X7[' '];
    for (let glyphY = 0; glyphY < glyph.length; glyphY += 1) {
      for (let glyphX = 0; glyphX < glyph[glyphY].length; glyphX += 1) {
        if (glyph[glyphY][glyphX] !== '1') {
          continue;
        }
        fillRect(
          png,
          cursorX + glyphX * scale,
          y + glyphY * scale,
          scale,
          scale,
          color
        );
      }
    }
    cursorX += 6 * scale;
  }
}

function createPng(width, height, color) {
  const png = new PNG({ width, height });
  fillRect(png, 0, 0, width, height, color);
  return png;
}

function findContentBounds(png, backgroundColor, padding = 8) {
  const background = parseHexColor(backgroundColor);
  let minX = png.width;
  let minY = png.height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < png.height; y += 1) {
    for (let x = 0; x < png.width; x += 1) {
      const pixel = getPixel(png, x, y);
      const hasContent = background
        ? colorDistance(pixel, background) > 10
        : pixel.a > 0;
      if (!hasContent) {
        continue;
      }
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }

  if (maxX < minX || maxY < minY) {
    return { x: 0, y: 0, width: png.width, height: png.height };
  }

  minX = Math.max(0, minX - padding);
  minY = Math.max(0, minY - padding);
  maxX = Math.min(png.width - 1, maxX + padding);
  maxY = Math.min(png.height - 1, maxY + padding);
  return {
    x: minX,
    y: minY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
  };
}

function drawScaledImage(canvas, image, bounds, x, y, maxWidth, maxHeight) {
  const scale = Math.min(maxWidth / bounds.width, maxHeight / bounds.height);
  const drawWidth = Math.max(1, Math.floor(bounds.width * scale));
  const drawHeight = Math.max(1, Math.floor(bounds.height * scale));
  const offsetX = x + Math.floor((maxWidth - drawWidth) / 2);
  const offsetY = y + Math.floor((maxHeight - drawHeight) / 2);

  for (let targetY = 0; targetY < drawHeight; targetY += 1) {
    for (let targetX = 0; targetX < drawWidth; targetX += 1) {
      const sourceX = bounds.x + Math.min(bounds.width - 1, Math.floor(targetX / scale));
      const sourceY = bounds.y + Math.min(bounds.height - 1, Math.floor(targetY / scale));
      putPixel(canvas, offsetX + targetX, offsetY + targetY, getPixel(image, sourceX, sourceY));
    }
  }
}

function drawComparisonThumb(canvas, label, filePath, x, y, backgroundColor) {
  const tileBackground = { r: 255, g: 255, b: 255, a: 255 };
  const border = { r: 174, g: 184, b: 197, a: 255 };
  const error = { r: 185, g: 28, b: 28, a: 255 };
  fillRect(canvas, x, y, CONTACT_SHEET_THUMB_SIZE, CONTACT_SHEET_THUMB_SIZE, tileBackground);
  strokeRect(canvas, x, y, CONTACT_SHEET_THUMB_SIZE, CONTACT_SHEET_THUMB_SIZE, border);
  drawText(canvas, label, x + 3, y + 3, { r: 83, g: 95, b: 109, a: 255 }, 1);

  if (!filePath || !fs.existsSync(filePath)) {
    drawText(canvas, 'MISS', x + 10, y + 20, error, 1);
    return;
  }

  const loaded = readPng(filePath);
  if (!loaded.png) {
    drawText(canvas, 'BAD', x + 14, y + 20, error, 1);
    return;
  }

  const bounds = findContentBounds(loaded.png, backgroundColor);
  drawScaledImage(
    canvas,
    loaded.png,
    bounds,
    x + 3,
    y + 13,
    CONTACT_SHEET_THUMB_SIZE - 6,
    CONTACT_SHEET_THUMB_SIZE - 16
  );
}

function createComparisonSheetCanvas(matrix) {
  const rowCount = matrix.avatars.length * matrix.motions.length;
  const width =
    CONTACT_SHEET_MARGIN * 2
    + CONTACT_SHEET_LABEL_WIDTH
    + matrix.normalizedTimes.length * CONTACT_SHEET_CELL_WIDTH;
  const height =
    CONTACT_SHEET_MARGIN * 2
    + CONTACT_SHEET_HEADER_HEIGHT
    + rowCount * CONTACT_SHEET_ROW_HEIGHT
    + Math.max(0, matrix.avatars.length - 1) * CONTACT_SHEET_AVATAR_GAP;
  return createPng(width, height, { r: 243, g: 245, b: 248, a: 255 });
}

function writeComparisonContactSheetPng(report, matrix, options) {
  const outputPath = path.join(options.outDir, 'comparison-contact-sheet.png');
  ensureDir(path.dirname(outputPath));
  const framesById = new Map(report.cases.map((frameCase) => [frameCase.id, frameCase]));
  const canvas = createComparisonSheetCanvas(matrix);
  const ink = { r: 34, g: 39, b: 46, a: 255 };
  const muted = { r: 83, g: 95, b: 109, a: 255 };

  drawText(canvas, 'UNITY / JS / DIFF', CONTACT_SHEET_MARGIN, 12, ink, 2);
  for (let index = 0; index < matrix.normalizedTimes.length; index += 1) {
    const x =
      CONTACT_SHEET_MARGIN
      + CONTACT_SHEET_LABEL_WIDTH
      + index * CONTACT_SHEET_CELL_WIDTH
      + 28;
    drawText(canvas, formatTimeKey(matrix.normalizedTimes[index]), x, 36, muted, 2);
  }

  let rowIndex = 0;
  for (let avatarIndex = 0; avatarIndex < matrix.avatars.length; avatarIndex += 1) {
    const avatar = matrix.avatars[avatarIndex];
    const groupTop =
      CONTACT_SHEET_MARGIN
      + CONTACT_SHEET_HEADER_HEIGHT
      + rowIndex * CONTACT_SHEET_ROW_HEIGHT
      + avatarIndex * CONTACT_SHEET_AVATAR_GAP;

    drawText(canvas, avatar.id, CONTACT_SHEET_MARGIN, groupTop + 4, ink, 2);

    for (let motionIndex = 0; motionIndex < matrix.motions.length; motionIndex += 1) {
      const motion = matrix.motions[motionIndex];
      const rowY = groupTop + motionIndex * CONTACT_SHEET_ROW_HEIGHT + 24;
      drawText(canvas, motion, CONTACT_SHEET_MARGIN, rowY + 34, muted, 2);

      for (let timeIndex = 0; timeIndex < matrix.normalizedTimes.length; timeIndex += 1) {
        const timeKey = formatTimeKey(matrix.normalizedTimes[timeIndex]);
        const frameCase = framesById.get(`${avatar.id}:${motion}:${timeKey}`);
        const cellX =
          CONTACT_SHEET_MARGIN
          + CONTACT_SHEET_LABEL_WIDTH
          + timeIndex * CONTACT_SHEET_CELL_WIDTH;
        const thumbY = rowY + 12;
        const backgroundColor = frameCase?.renderConfig?.backgroundColor
          ?? matrix.renderConfig.backgroundColor;

        drawComparisonThumb(canvas, 'U', frameCase?.files?.unity, cellX, thumbY, backgroundColor);
        drawComparisonThumb(canvas, 'J', frameCase?.files?.js, cellX + 54, thumbY, backgroundColor);
        drawComparisonThumb(canvas, 'D', frameCase?.files?.diff, cellX + 108, thumbY, null);
      }
    }

    rowIndex += matrix.motions.length;
  }

  fs.writeFileSync(outputPath, PNG.sync.write(canvas));
  return outputPath;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function toFileHref(fromDir, filePath) {
  const relativePath = path.relative(fromDir, filePath).split(path.sep).join('/');
  return encodeURI(relativePath);
}

function renderImageCell(outDir, label, filePath) {
  if (!filePath || !fs.existsSync(filePath)) {
    return `<div class="image-missing">${escapeHtml(label)} missing</div>`;
  }

  return `
    <figure>
      <figcaption>${escapeHtml(label)}</figcaption>
      <img src="${toFileHref(outDir, filePath)}" alt="${escapeHtml(label)}" />
    </figure>
  `;
}

function writeHtmlReport(report, reportPath) {
  const outDir = path.dirname(reportPath);
  const rows = report.cases.map((frameCase) => {
    const issueText = frameCase.issues?.length ? frameCase.issues.join(', ') : 'none';
    const reviewClassification = frameCase.reviewClassification;
    const reviewText = reviewClassification
      ? [
        reviewClassification.classification,
        reviewClassification.category,
        reviewClassification.note,
      ].filter(Boolean).join(' / ')
      : (frameCase.issues?.includes('diff-threshold-exceeded') ? 'unclassified' : 'none');
    const diffRatio =
      typeof frameCase.diffRatio === 'number'
        ? `${(frameCase.diffRatio * 100).toFixed(3)}%`
        : 'n/a';

    return `
      <section class="case ${frameCase.status}">
        <div class="case-header">
          <div>
            <h2>${escapeHtml(frameCase.id)}</h2>
            <p>
              ${escapeHtml(frameCase.avatarLabel)}
              / ${escapeHtml(frameCase.motion)}
              / ${escapeHtml(frameCase.timeKey)}
            </p>
          </div>
          <dl>
            <dt>Status</dt><dd>${escapeHtml(frameCase.status)}</dd>
            <dt>Issues</dt><dd>${escapeHtml(issueText)}</dd>
            <dt>Diff</dt><dd>${escapeHtml(diffRatio)}</dd>
            <dt>Review</dt><dd>${escapeHtml(reviewText)}</dd>
          </dl>
        </div>
        <div class="images">
          ${renderImageCell(outDir, 'Unity reference', frameCase.files?.unity)}
          ${renderImageCell(outDir, 'JS candidate', frameCase.files?.js)}
          ${renderImageCell(outDir, 'Diff', frameCase.files?.diff)}
        </div>
      </section>
    `;
  }).join('\n');

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Avatar JS Parity Report</title>
  <style>
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      color: #202124;
      background: #f6f7f9;
    }
    header {
      padding: 24px;
      background: #ffffff;
      border-bottom: 1px solid #d8dde6;
      position: sticky;
      top: 0;
      z-index: 1;
    }
    h1, h2, p {
      margin: 0;
    }
    header p {
      margin-top: 6px;
      color: #5f6673;
    }
    main {
      padding: 16px;
      display: grid;
      gap: 16px;
    }
    .case {
      background: #ffffff;
      border: 1px solid #d8dde6;
      border-radius: 8px;
      overflow: hidden;
    }
    .case.failed {
      border-color: #d93025;
    }
    .case-header {
      padding: 16px;
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 16px;
      border-bottom: 1px solid #eceff3;
    }
    .case-header h2 {
      font-size: 18px;
    }
    .case-header p {
      margin-top: 4px;
      color: #5f6673;
      font-size: 14px;
    }
    dl {
      margin: 0;
      display: grid;
      grid-template-columns: auto auto;
      gap: 4px 12px;
      font-size: 13px;
    }
    dt {
      color: #5f6673;
    }
    dd {
      margin: 0;
      font-weight: 600;
    }
    .images {
      padding: 16px;
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 16px;
    }
    figure {
      margin: 0;
      min-width: 0;
    }
    figcaption {
      margin-bottom: 8px;
      color: #5f6673;
      font-size: 13px;
      font-weight: 600;
    }
    img {
      display: block;
      width: 100%;
      image-rendering: pixelated;
      background: #ffffff;
      border: 1px solid #d8dde6;
      border-radius: 4px;
    }
    .image-missing {
      min-height: 180px;
      display: grid;
      place-items: center;
      color: #d93025;
      background: #fff4f2;
      border: 1px solid #f3b8b1;
      border-radius: 4px;
      font-size: 13px;
      font-weight: 600;
    }
    @media (max-width: 900px) {
      .case-header {
        grid-template-columns: 1fr;
      }
      .images {
        grid-template-columns: 1fr;
      }
    }
  </style>
</head>
<body>
  <header>
    <h1>Avatar JS Parity Report</h1>
    <p>Compared ${report.summary.total} frames: ${report.summary.passed} passed, ${report.summary.failed} failed.</p>
    <p>Generated at ${escapeHtml(report.generatedAt)}</p>
  </header>
  <main>
    ${rows}
  </main>
</body>
</html>
`;

  const htmlPath = path.join(outDir, 'report.html');
  fs.writeFileSync(htmlPath, html);
  return htmlPath;
}

function compareFrame(frameCase, options) {
  const unityPath = path.join(options.unityDir, frameCase.relativePath);
  const jsPath = path.join(options.jsDir, frameCase.relativePath);
  const issues = [];

  if (!fs.existsSync(unityPath)) {
    issues.push('missing-unity');
  }
  if (!fs.existsSync(jsPath)) {
    issues.push('missing-js');
  }
  if (issues.length > 0) {
    return {
      ...frameCase,
      status: 'failed',
      issues,
      files: { unity: unityPath, js: jsPath },
    };
  }

  const reference = readPng(unityPath);
  if (!reference.png) {
    issues.push('invalid-unity-png');
  }
  const candidate = readPng(jsPath);
  if (!candidate.png) {
    issues.push('invalid-js-png');
  }
  if (issues.length > 0) {
    return {
      ...frameCase,
      status: 'failed',
      issues,
      files: { unity: unityPath, js: jsPath },
      errors: {
        ...(reference.error ? { unity: reference.error.message } : {}),
        ...(candidate.error ? { js: candidate.error.message } : {}),
      },
    };
  }

  if (
    reference.png.width !== candidate.png.width
    || reference.png.height !== candidate.png.height
  ) {
    issues.push('dimension-mismatch');
    return {
      ...frameCase,
      status: 'failed',
      issues,
      files: { unity: unityPath, js: jsPath },
      dimensions: {
        unity: { width: reference.png.width, height: reference.png.height },
        js: { width: candidate.png.width, height: candidate.png.height },
      },
    };
  }

  const backgroundColor = frameCase.renderConfig.backgroundColor;
  const unityContentPixels = countContentPixels(
    reference.png,
    backgroundColor,
    options.backgroundThreshold
  );
  const jsContentPixels = countContentPixels(
    candidate.png,
    backgroundColor,
    options.backgroundThreshold
  );

  if (unityContentPixels < options.minContentPixels) {
    issues.push('blank-unity');
  }
  if (jsContentPixels < options.minContentPixels) {
    issues.push('blank-js');
  }

  const comparison = comparePixels(reference.png, candidate.png, options);
  const diffPath = writeDiffImage(options.outDir, frameCase, comparison.diff);
  const reviewClassification = getReviewClassification(frameCase, options.reviewClassifications);
  let paritySignals = [];
  if (comparison.diffRatio > options.maxDiffRatio) {
    issues.push('diff-threshold-exceeded');
    paritySignals = DIFF_PARITY_SIGNALS;
    if (!reviewClassification) {
      issues.push('unclassified-diff');
    } else if (reviewClassification.classification === 'fixed') {
      issues.push('stale-fixed-classification');
    }
  }
  const parityFailureCategories = buildParityFailureCategories(issues, paritySignals);

  return {
    ...frameCase,
    status: issues.length > 0 ? 'failed' : 'passed',
    issues,
    files: {
      unity: unityPath,
      js: jsPath,
      diff: diffPath,
    },
    dimensions: {
      width: reference.png.width,
      height: reference.png.height,
    },
    unityContentPixels,
    jsContentPixels,
    changedPixels: comparison.changedPixels,
    totalPixels: comparison.totalPixels,
    diffRatio: comparison.diffRatio,
    totalAbsoluteDelta: comparison.totalAbsoluteDelta,
    ...(paritySignals.length > 0 ? { paritySignals } : {}),
    ...(parityFailureCategories.length > 0 ? { parityFailureCategories } : {}),
    ...(reviewClassification ? { reviewClassification } : {}),
  };
}

function buildParityFailureCategories(issues = [], paritySignals = []) {
  const issueSet = new Set(issues);
  const signalSet = new Set(paritySignals);
  return FAILURE_CATEGORY_CATALOG
    .filter((category) =>
      (category.issueStatuses ?? []).some((issue) => issueSet.has(issue))
      || (category.paritySignals ?? []).some((signal) => signalSet.has(signal))
    )
    .map((category) => category.id);
}

function summarizeResults(results) {
  const summary = {
    total: results.length,
    passed: 0,
    failed: 0,
    issues: {},
    reviewClassifications: {},
  };

  for (const result of results) {
    if (result.status === 'passed') {
      summary.passed += 1;
    } else {
      summary.failed += 1;
    }

    for (const issue of result.issues ?? []) {
      summary.issues[issue] = (summary.issues[issue] ?? 0) + 1;
    }

    if (result.reviewClassification) {
      const classification = result.reviewClassification.classification;
      summary.reviewClassifications[classification] =
        (summary.reviewClassifications[classification] ?? 0) + 1;
    }
  }

  return summary;
}

function buildVisualReviewCases(results) {
  return results.map((result) => ({
    id: result.id,
    avatarId: result.avatarId,
    motion: result.motion,
    normalizedTime: result.normalizedTime,
    status: result.status,
    issues: result.issues ?? [],
    unityReferencePng: result.files?.unity ?? null,
    jsCandidatePng: result.files?.js ?? null,
    diffPng: result.files?.diff ?? null,
    ...(typeof result.diffRatio === 'number' ? { diffRatio: result.diffRatio } : {}),
    ...(result.parityFailureCategories?.length
      ? { parityFailureCategories: result.parityFailureCategories }
      : {}),
    ...(result.reviewClassification
      ? { reviewClassification: result.reviewClassification }
      : {}),
  }));
}

function compareFrames(matrix, frameCases, options) {
  ensureDir(options.outDir);
  const reviewClassificationData = readReviewClassifications(options.classificationPath);
  const compareOptions = {
    ...options,
    reviewClassifications: reviewClassificationData.entries,
  };
  const results = frameCases.map((frameCase) => compareFrame(frameCase, compareOptions));
  const summary = summarizeResults(results);
  const comparisonContactSheetPng = writeComparisonContactSheetPng(
    {
      cases: results,
    },
    matrix,
    options
  );
  const report = {
    generatedAt: new Date().toISOString(),
    matrixPath: options.matrixPath,
    unityDir: options.unityDir,
    jsDir: options.jsDir,
    outDir: options.outDir,
    visualReview: {
      comparisonContactSheetPng,
      reviewCases: buildVisualReviewCases(results),
    },
    failureCategoryCatalog: FAILURE_CATEGORY_CATALOG,
    review: {
      classificationPath: reviewClassificationData.path,
      classificationFileFound: reviewClassificationData.found,
      allowedClassifications: Array.from(VALID_REVIEW_CLASSIFICATIONS),
    },
    thresholds: {
      maxDiffRatio: options.maxDiffRatio,
      pixelThreshold: options.pixelThreshold,
      backgroundThreshold: options.backgroundThreshold,
      minContentPixels: options.minContentPixels,
    },
    renderConfig: matrix.renderConfig,
    summary,
    cases: results,
  };

  const reportPath = path.join(options.outDir, 'report.json');
  fs.writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
  const htmlReportPath = writeHtmlReport(report, reportPath);

  return { report, reportPath, htmlReportPath };
}

function listFrames(frameCases, options) {
  console.log(`[avatar-parity] matrix cases=${frameCases.length}`);
  console.log(`[avatar-parity] unity-dir=${options.unityDir}`);
  console.log(`[avatar-parity] js-dir=${options.jsDir}`);
  for (const frameCase of frameCases) {
    console.log(frameCase.relativePath);
  }
}

function main() {
  const options = parseArgs(process.argv);
  if (options.help) {
    printHelp();
    return;
  }
  validateOptions(options);

  const matrix = readJsonFile(options.matrixPath);
  validateMatrix(matrix);
  const frameCases = buildFrameCases(matrix);

  if (options.list) {
    listFrames(frameCases, options);
    return;
  }

  const { report, reportPath, htmlReportPath } = compareFrames(matrix, frameCases, options);
  console.log(
    `[avatar-parity] compared=${report.summary.total} passed=${report.summary.passed} failed=${report.summary.failed}`
  );
  console.log(`[avatar-parity] report=${reportPath}`);
  console.log(`[avatar-parity] html=${htmlReportPath}`);
  console.log(`[avatar-parity] comparison-contact-sheet=${report.visualReview.comparisonContactSheetPng}`);

  if (report.summary.failed > 0) {
    for (const [issue, count] of Object.entries(report.summary.issues)) {
      if (REQUIRED_ISSUE_STATUSES.has(issue)) {
        console.error(`[avatar-parity] ${issue}=${count}`);
      }
    }
    process.exit(1);
  }
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(`[avatar-parity] ${error.message}`);
    process.exit(1);
  }
}

module.exports = {
  buildFrameCases,
  compareFrames,
  formatTimeKey,
  parseArgs,
  validateMatrix,
};
