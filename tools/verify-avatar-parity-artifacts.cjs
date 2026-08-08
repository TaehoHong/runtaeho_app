#!/usr/bin/env node

/* eslint-disable no-console */

const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');

const APP_ROOT = path.resolve(__dirname, '..');
const DEFAULT_MATRIX_PATH = path.join(APP_ROOT, 'docs', 'avatar-js-parity-matrix.json');
const DEFAULT_REPORT_PATH = path.join(APP_ROOT, 'artifacts', 'avatar-js-parity', 'js-report.json');
const DEFAULT_MIN_CONTENT_PIXELS = 20;
const DEFAULT_MIN_CONTENT_RATIO = 0.01;
const DEFAULT_MIN_DISTINCT_COLORS = 3;
const DEFAULT_MIN_CONTACT_SHEET_NON_WHITE_RATIO = 0.01;
const DEFAULT_BACKGROUND_THRESHOLD = 12;

function parseArgs(argv) {
  const options = {
    matrixPath: DEFAULT_MATRIX_PATH,
    reportPath: DEFAULT_REPORT_PATH,
    minContentPixels: DEFAULT_MIN_CONTENT_PIXELS,
    minContentRatio: DEFAULT_MIN_CONTENT_RATIO,
    minDistinctColors: DEFAULT_MIN_DISTINCT_COLORS,
    minContactSheetNonWhiteRatio: DEFAULT_MIN_CONTACT_SHEET_NON_WHITE_RATIO,
    backgroundThreshold: DEFAULT_BACKGROUND_THRESHOLD,
    help: false,
  };

  for (let index = 2; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--matrix') {
      options.matrixPath = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--report') {
      options.reportPath = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--min-content-pixels') {
      options.minContentPixels = Number(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--min-content-ratio') {
      options.minContentRatio = Number(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--min-distinct-colors') {
      options.minDistinctColors = Number(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--min-contact-sheet-non-white-ratio') {
      options.minContactSheetNonWhiteRatio = Number(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--background-threshold') {
      options.backgroundThreshold = Number(argv[index + 1]);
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
  node ./tools/verify-avatar-parity-artifacts.cjs [options]

Options:
  --matrix <path>                              Parity matrix JSON. Default: docs/avatar-js-parity-matrix.json
  --report <path>                              JS render report. Default: artifacts/avatar-js-parity/js-report.json
  --min-content-pixels <number>                Minimum non-background pixels per JS frame. Default: ${DEFAULT_MIN_CONTENT_PIXELS}
  --min-content-ratio <number>                 Minimum non-background pixel ratio per JS frame. Default: ${DEFAULT_MIN_CONTENT_RATIO}
  --min-distinct-colors <number>               Minimum distinct RGBA colors per JS frame. Default: ${DEFAULT_MIN_DISTINCT_COLORS}
  --min-contact-sheet-non-white-ratio <number> Minimum non-white ratio per PNG contact sheet. Default: ${DEFAULT_MIN_CONTACT_SHEET_NON_WHITE_RATIO}
  --background-threshold <number>              Per-channel background distance threshold. Default: ${DEFAULT_BACKGROUND_THRESHOLD}
`);
}

function readJsonFile(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function parseHexColor(colorHex) {
  const value = typeof colorHex === 'string' ? colorHex.trim() : '';
  const match = /^#?([0-9a-fA-F]{6})$/.exec(value);
  if (!match) {
    throw new Error(`Invalid hex color: ${colorHex}`);
  }
  const numeric = Number.parseInt(match[1], 16);
  return {
    r: (numeric >> 16) & 255,
    g: (numeric >> 8) & 255,
    b: numeric & 255,
    a: 255,
  };
}

function colorDistance(png, index, color) {
  return Math.max(
    Math.abs(png.data[index] - color.r),
    Math.abs(png.data[index + 1] - color.g),
    Math.abs(png.data[index + 2] - color.b),
    Math.abs(png.data[index + 3] - color.a)
  );
}

function readPng(filePath) {
  return PNG.sync.read(fs.readFileSync(filePath));
}

function resolveArtifactPath(reportPath, artifactPath) {
  if (!artifactPath) {
    return artifactPath;
  }
  return path.isAbsolute(artifactPath)
    ? artifactPath
    : path.resolve(path.dirname(reportPath), artifactPath);
}

function countContentPixels(png, backgroundColor, threshold) {
  let count = 0;
  for (let index = 0; index < png.data.length; index += 4) {
    if (colorDistance(png, index, backgroundColor) > threshold) {
      count += 1;
    }
  }
  return count;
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

function countDistinctColors(png) {
  const colors = new Set();
  for (let index = 0; index < png.data.length; index += 4) {
    colors.add(`${png.data[index]},${png.data[index + 1]},${png.data[index + 2]},${png.data[index + 3]}`);
  }
  return colors.size;
}

function expectedFrameCount(matrix) {
  return (
    (matrix.avatars?.length ?? 0)
    * (matrix.motions?.length ?? 0)
    * (matrix.normalizedTimes?.length ?? 0)
  );
}

function addIssue(issues, issue) {
  issues.push(issue);
}

function findMatrixAvatar(matrix, frame) {
  return (matrix.avatars ?? []).find((avatar) =>
    avatar.id === frame.avatarId || frame.id?.startsWith(`${avatar.id}:`)
  );
}

function requiredAvatarParts(avatar) {
  return (avatar?.items ?? [])
    .map((item) => item.itemType?.name)
    .filter(Boolean);
}

function hasObjectValue(value) {
  return !!value && typeof value === 'object';
}

function verifyParityMetadata(frame, matrixAvatar, issues) {
  const metadata = frame.parityMetadata;
  if (!metadata) {
    addIssue(issues, { id: frame.id, issue: 'missing-parity-metadata' });
    return;
  }

  if (!metadata.poseSignature || typeof metadata.poseSignature !== 'string') {
    addIssue(issues, { id: frame.id, issue: 'missing-pose-signature' });
  }

  if (metadata.yAxis !== 'unity-y-up-canvas-y-down') {
    addIssue(issues, {
      id: frame.id,
      issue: 'invalid-y-axis-metadata',
      value: metadata.yAxis,
    });
  }

  const requiredRuntimeTransformFields = ['x', 'y', 'scale', 'rotation'];
  for (const field of requiredRuntimeTransformFields) {
    if (!Number.isFinite(metadata.runtimeTransform?.[field])) {
      addIssue(issues, {
        id: frame.id,
        issue: 'missing-runtime-transform-field',
        field,
      });
    }
  }

  if (!Array.isArray(metadata.sprites) || metadata.sprites.length === 0) {
    addIssue(issues, { id: frame.id, issue: 'missing-parity-sprites' });
    return;
  }

  if (
    !Array.isArray(metadata.drawOrder)
    || metadata.drawOrder.length !== metadata.sprites.length
    || (Number.isFinite(frame.spriteCount) && metadata.drawOrder.length !== frame.spriteCount)
  ) {
    addIssue(issues, {
      id: frame.id,
      issue: 'draw-order-metadata-mismatch',
      spriteCount: frame.spriteCount,
      drawOrderCount: metadata.drawOrder?.length,
      metadataSpriteCount: metadata.sprites.length,
    });
  }

  const requiredSpriteFields = [
    'index',
    'key',
    'path',
    'name',
    'sortingOrder',
    'bundledPath',
    'sourceRect',
    'sourceSize',
    'canvasAnchor',
    'destinationRect',
    'pivot',
    'rotationDegrees',
    'flipX',
    'flipY',
  ];

  for (const sprite of metadata.sprites) {
    for (const field of requiredSpriteFields) {
      if (sprite[field] === undefined) {
        addIssue(issues, {
          id: frame.id,
          issue: 'missing-parity-sprite-field',
          spriteKey: sprite.key,
          field,
        });
      }
    }

    for (const objectField of ['sourceRect', 'sourceSize', 'canvasAnchor', 'destinationRect', 'pivot']) {
      if (!hasObjectValue(sprite[objectField])) {
        addIssue(issues, {
          id: frame.id,
          issue: 'invalid-parity-sprite-field',
          spriteKey: sprite.key,
          field: objectField,
        });
      }
    }
  }

  const renderedParts = new Set(
    (metadata.renderedAvatarParts ?? []).map((part) => part.part).filter(Boolean)
  );
  for (const part of requiredAvatarParts(matrixAvatar)) {
    if (!renderedParts.has(part)) {
      addIssue(issues, {
        id: frame.id,
        issue: 'missing-rendered-avatar-part',
        part,
      });
    }
  }

  const requiresHairTint =
    !!matrixAvatar?.hairColor && requiredAvatarParts(matrixAvatar).includes('Hair');
  if (requiresHairTint && metadata.hairTint?.matched !== true) {
    addIssue(issues, {
      id: frame.id,
      issue: 'hair-tint-mismatch',
      expected: matrixAvatar.hairColor,
      actual: metadata.hairTint?.rendered ?? [],
    });
  }
}

function verifyNormalizedTimePoseCoverage(report, matrix, issues) {
  const normalizedTimes = matrix.normalizedTimes ?? [];
  if (normalizedTimes.length < 2) {
    return;
  }

  const expectedTimeCount = normalizedTimes.length;
  const framesByGroup = new Map();
  for (const frame of report.frames ?? []) {
    const avatarId = frame.avatarId ?? frame.id?.split(':')[0];
    const motion = frame.motion ?? frame.id?.split(':')[1];
    if (!avatarId || !motion) {
      continue;
    }

    const key = `${avatarId}:${motion}`;
    const frames = framesByGroup.get(key) ?? [];
    frames.push(frame);
    framesByGroup.set(key, frames);
  }

  for (const avatar of matrix.avatars ?? []) {
    for (const motion of matrix.motions ?? []) {
      const frames = framesByGroup.get(`${avatar.id}:${motion}`) ?? [];
      if (frames.length < expectedTimeCount) {
        continue;
      }

      const signatures = frames
        .map((frame) => frame.parityMetadata?.poseSignature)
        .filter((signature) => typeof signature === 'string');
      if (signatures.length < expectedTimeCount) {
        continue;
      }

      const uniqueSignatures = new Set(signatures);
      if (uniqueSignatures.size < 2) {
        addIssue(issues, {
          issue: 'static-normalized-time-pose',
          avatarId: avatar.id,
          motion,
          normalizedTimes,
          poseSignature: signatures[0],
        });
      }
    }
  }
}

function verifyFrameArtifacts(report, options, issues) {
  const backgroundColor = parseHexColor(report.renderConfig?.backgroundColor ?? options.matrix.renderConfig.backgroundColor);
  let checkedFrames = 0;

  for (const frame of report.frames ?? []) {
    const matrixAvatar = findMatrixAvatar(options.matrix, frame);
    const framePath = resolveArtifactPath(options.reportPath, frame.outputPath);
    if (!framePath || !fs.existsSync(framePath)) {
      addIssue(issues, { id: frame.id, issue: 'missing-js-frame', path: framePath });
      continue;
    }

    let png;
    try {
      png = readPng(framePath);
    } catch (error) {
      addIssue(issues, { id: frame.id, issue: 'invalid-js-frame-png', path: framePath, message: error.message });
      continue;
    }

    checkedFrames += 1;
    const contentPixels = countContentPixels(png, backgroundColor, options.backgroundThreshold);
    const contentRatio = contentPixels / (png.width * png.height);
    const distinctColors = countDistinctColors(png);
    if (contentPixels < options.minContentPixels) {
      addIssue(issues, {
        id: frame.id,
        issue: 'blank-js-frame',
        path: framePath,
        contentPixels,
        contentRatio,
        distinctColors,
        minContentPixels: options.minContentPixels,
        minContentRatio: options.minContentRatio,
        minDistinctColors: options.minDistinctColors,
      });
    } else if (contentRatio < options.minContentRatio) {
      addIssue(issues, {
        id: frame.id,
        issue: 'low-content-js-frame',
        path: framePath,
        contentPixels,
        contentRatio,
        distinctColors,
        minContentPixels: options.minContentPixels,
        minContentRatio: options.minContentRatio,
        minDistinctColors: options.minDistinctColors,
      });
    } else if (distinctColors < options.minDistinctColors) {
      addIssue(issues, {
        id: frame.id,
        issue: 'flat-content-js-frame',
        path: framePath,
        contentPixels,
        contentRatio,
        distinctColors,
        minContentPixels: options.minContentPixels,
        minContentRatio: options.minContentRatio,
        minDistinctColors: options.minDistinctColors,
      });
    }

    if ((frame.missingAssets ?? []).length > 0) {
      addIssue(issues, { id: frame.id, issue: 'missing-assets', values: frame.missingAssets });
    }
    if ((frame.missingGeometry ?? []).length > 0) {
      addIssue(issues, { id: frame.id, issue: 'missing-geometry', values: frame.missingGeometry });
    }
    if ((frame.missingSceneGeometry ?? []).length > 0) {
      addIssue(issues, { id: frame.id, issue: 'missing-scene-geometry', values: frame.missingSceneGeometry });
    }

    verifyParityMetadata(frame, matrixAvatar, issues);
  }

  return checkedFrames;
}

function verifyContactSheets(report, options, issues) {
  const sheetPaths = [
    report.contactSheets?.png,
    ...(report.contactSheets?.avatarPngs ?? []),
  ].filter(Boolean);
  let checkedContactSheets = 0;

  for (const sheetPath of sheetPaths) {
    const resolvedPath = resolveArtifactPath(options.reportPath, sheetPath);
    if (!fs.existsSync(resolvedPath)) {
      addIssue(issues, { issue: 'missing-contact-sheet-png', path: resolvedPath });
      continue;
    }

    let png;
    try {
      png = readPng(resolvedPath);
    } catch (error) {
      addIssue(issues, { issue: 'invalid-contact-sheet-png', path: resolvedPath, message: error.message });
      continue;
    }

    checkedContactSheets += 1;
    const nonWhiteRatio = countNonWhitePixels(png) / (png.width * png.height);
    if (nonWhiteRatio < options.minContactSheetNonWhiteRatio) {
      addIssue(issues, {
        issue: 'blank-contact-sheet-png',
        path: resolvedPath,
        nonWhiteRatio,
      });
    }
  }

  return checkedContactSheets;
}

function verifyAvatarParityArtifacts(rawOptions = {}) {
  const options = {
    matrixPath: rawOptions.matrixPath ?? DEFAULT_MATRIX_PATH,
    reportPath: rawOptions.reportPath ?? DEFAULT_REPORT_PATH,
    minContentPixels: rawOptions.minContentPixels ?? DEFAULT_MIN_CONTENT_PIXELS,
    minContentRatio: rawOptions.minContentRatio ?? DEFAULT_MIN_CONTENT_RATIO,
    minDistinctColors: rawOptions.minDistinctColors ?? DEFAULT_MIN_DISTINCT_COLORS,
    minContactSheetNonWhiteRatio:
      rawOptions.minContactSheetNonWhiteRatio ?? DEFAULT_MIN_CONTACT_SHEET_NON_WHITE_RATIO,
    backgroundThreshold: rawOptions.backgroundThreshold ?? DEFAULT_BACKGROUND_THRESHOLD,
  };
  const matrix = readJsonFile(options.matrixPath);
  const report = readJsonFile(options.reportPath);
  const expected = expectedFrameCount(matrix);
  const issues = [];
  const context = { ...options, matrix };

  if (report.frameCount !== expected) {
    addIssue(issues, {
      issue: 'frame-count-mismatch',
      expected,
      actual: report.frameCount,
    });
  }
  if ((report.frames?.length ?? 0) !== expected) {
    addIssue(issues, {
      issue: 'frame-list-count-mismatch',
      expected,
      actual: report.frames?.length ?? 0,
    });
  }

  const checkedFrames = verifyFrameArtifacts(report, context, issues);
  const checkedContactSheets = verifyContactSheets(report, context, issues);
  verifyNormalizedTimePoseCoverage(report, matrix, issues);

  return {
    generatedAt: new Date().toISOString(),
    matrixPath: options.matrixPath,
    reportPath: options.reportPath,
    summary: {
      expectedFrameCount: expected,
      actualFrameCount: report.frameCount,
      checkedFrames,
      checkedContactSheets,
      failed: issues.length,
    },
    thresholds: {
      minContentPixels: options.minContentPixels,
      minContentRatio: options.minContentRatio,
      minDistinctColors: options.minDistinctColors,
      minContactSheetNonWhiteRatio: options.minContactSheetNonWhiteRatio,
      backgroundThreshold: options.backgroundThreshold,
    },
    issues,
  };
}

function main() {
  const options = parseArgs(process.argv);
  if (options.help) {
    printHelp();
    return;
  }

  const report = verifyAvatarParityArtifacts(options);
  console.log(
    `[avatar-parity-artifacts] expected=${report.summary.expectedFrameCount} `
    + `actual=${report.summary.actualFrameCount} `
    + `frames=${report.summary.checkedFrames} `
    + `contactSheets=${report.summary.checkedContactSheets} `
    + `failed=${report.summary.failed}`
  );

  for (const issue of report.issues) {
    console.error(`[avatar-parity-artifacts] ${issue.issue}: ${issue.id ?? issue.path ?? '<report>'}`);
  }

  if (report.summary.failed > 0) {
    process.exit(1);
  }
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(`[avatar-parity-artifacts] ${error.message}`);
    process.exit(1);
  }
}

module.exports = {
  DEFAULT_MIN_CONTENT_RATIO,
  DEFAULT_MIN_DISTINCT_COLORS,
  parseArgs,
  verifyParityMetadata,
  verifyAvatarParityArtifacts,
};
