#!/usr/bin/env node

/* eslint-disable no-console */

const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');

const APP_ROOT = path.resolve(__dirname, '..');
const DEFAULT_PARITY_ROOT = path.join(APP_ROOT, 'artifacts', 'avatar-js-parity');
const DEFAULT_MANIFEST_PATH = path.join(DEFAULT_PARITY_ROOT, 'unity-reference-manifest.json');
const DEFAULT_REPORT_PATH = path.join(DEFAULT_PARITY_ROOT, 'unity-reference-frames-report.json');
const DEFAULT_BACKGROUND_THRESHOLD = 12;
const DEFAULT_MIN_CONTENT_PIXELS = 20;
const DEFAULT_MIN_CONTENT_RATIO = 0.01;
const DEFAULT_MIN_DISTINCT_COLORS = 3;

function parseArgs(argv) {
  const options = {
    manifestPath: DEFAULT_MANIFEST_PATH,
    reportPath: DEFAULT_REPORT_PATH,
    backgroundThreshold: DEFAULT_BACKGROUND_THRESHOLD,
    minContentPixels: DEFAULT_MIN_CONTENT_PIXELS,
    minContentRatio: DEFAULT_MIN_CONTENT_RATIO,
    minDistinctColors: DEFAULT_MIN_DISTINCT_COLORS,
    help: false,
  };

  for (let index = 2; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--manifest') {
      options.manifestPath = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--report') {
      options.reportPath = path.resolve(argv[index + 1]);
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
  node ./tools/verify-avatar-unity-reference-frames.cjs [options]

Options:
  --manifest <path>              Unity reference manifest JSON.
  --report <path>                Output JSON report path.
  --background-threshold <num>   Background distance for blank detection.
  --min-content-pixels <number>  Minimum non-background pixels.
  --min-content-ratio <number>   Minimum non-background pixel ratio.
  --min-distinct-colors <number> Minimum distinct RGBA colors.
`);
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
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

function countDistinctColors(png) {
  const colors = new Set();
  for (let index = 0; index < png.data.length; index += 4) {
    colors.add(`${png.data[index]},${png.data[index + 1]},${png.data[index + 2]},${png.data[index + 3]}`);
  }
  return colors.size;
}

function readPng(filePath) {
  try {
    return {
      png: PNG.sync.read(fs.readFileSync(filePath)),
      error: null,
    };
  } catch (error) {
    return { png: null, error };
  }
}

function verifyFrame(frame, options) {
  const expectedWidth = frame.renderConfig?.canvas?.width;
  const expectedHeight = frame.renderConfig?.canvas?.height;
  const backgroundColor = frame.renderConfig?.backgroundColor ?? '#FFFFFF';
  const filePath = frame.unityReferencePath;

  if (!filePath || !fs.existsSync(filePath)) {
    return {
      id: frame.id,
      status: 'missing',
      path: filePath,
      expected: { width: expectedWidth, height: expectedHeight },
    };
  }

  const loaded = readPng(filePath);
  if (!loaded.png) {
    return {
      id: frame.id,
      status: 'invalid-png',
      path: filePath,
      issue: loaded.error.message,
      expected: { width: expectedWidth, height: expectedHeight },
    };
  }

  if (loaded.png.width !== expectedWidth || loaded.png.height !== expectedHeight) {
    return {
      id: frame.id,
      status: 'dimension-mismatch',
      path: filePath,
      expected: { width: expectedWidth, height: expectedHeight },
      actual: { width: loaded.png.width, height: loaded.png.height },
    };
  }

  const contentPixels = countContentPixels(
    loaded.png,
    backgroundColor,
    options.backgroundThreshold
  );
  const contentRatio = contentPixels / (loaded.png.width * loaded.png.height);
  const distinctColors = countDistinctColors(loaded.png);
  if (contentPixels < options.minContentPixels) {
    return {
      id: frame.id,
      status: 'blank',
      path: filePath,
      width: loaded.png.width,
      height: loaded.png.height,
      contentPixels,
      contentRatio,
      distinctColors,
      minContentPixels: options.minContentPixels,
      minContentRatio: options.minContentRatio,
      minDistinctColors: options.minDistinctColors,
    };
  }

  if (contentRatio < options.minContentRatio) {
    return {
      id: frame.id,
      status: 'low-content',
      path: filePath,
      width: loaded.png.width,
      height: loaded.png.height,
      contentPixels,
      contentRatio,
      distinctColors,
      minContentPixels: options.minContentPixels,
      minContentRatio: options.minContentRatio,
      minDistinctColors: options.minDistinctColors,
    };
  }

  if (distinctColors < options.minDistinctColors) {
    return {
      id: frame.id,
      status: 'flat-content',
      path: filePath,
      width: loaded.png.width,
      height: loaded.png.height,
      contentPixels,
      contentRatio,
      distinctColors,
      minContentPixels: options.minContentPixels,
      minContentRatio: options.minContentRatio,
      minDistinctColors: options.minDistinctColors,
    };
  }

  return {
    id: frame.id,
    status: 'verified',
    path: filePath,
    width: loaded.png.width,
    height: loaded.png.height,
    contentPixels,
    contentRatio,
    distinctColors,
  };
}

function verifyAvatarUnityReferenceFrames(rawOptions = {}) {
  const options = {
    manifestPath: rawOptions.manifestPath ?? DEFAULT_MANIFEST_PATH,
    reportPath: rawOptions.reportPath ?? DEFAULT_REPORT_PATH,
    backgroundThreshold: rawOptions.backgroundThreshold ?? DEFAULT_BACKGROUND_THRESHOLD,
    minContentPixels: rawOptions.minContentPixels ?? DEFAULT_MIN_CONTENT_PIXELS,
    minContentRatio: rawOptions.minContentRatio ?? DEFAULT_MIN_CONTENT_RATIO,
    minDistinctColors: rawOptions.minDistinctColors ?? DEFAULT_MIN_DISTINCT_COLORS,
  };
  const now = rawOptions.now ?? (() => new Date());
  const manifest = readJson(options.manifestPath);
  const frames = (manifest.frames ?? []).map((frame) => verifyFrame(frame, options));
  const verifiedFrames = frames.filter((frame) => frame.status === 'verified').length;
  const failedFrames = frames.length - verifiedFrames;
  const report = {
    schemaVersion: 1,
    generatedAt: now().toISOString(),
    status: failedFrames === 0 && frames.length > 0 ? 'complete' : 'missing',
    manifestPath: options.manifestPath,
    summary: {
      expectedFrames: manifest.frameCount ?? frames.length,
      checkedFrames: frames.length,
      verifiedFrames,
      failedFrames,
    },
    thresholds: {
      backgroundThreshold: options.backgroundThreshold,
      minContentPixels: options.minContentPixels,
      minContentRatio: options.minContentRatio,
      minDistinctColors: options.minDistinctColors,
    },
    issues: frames.reduce((acc, frame) => {
      if (frame.status !== 'verified') {
        acc[frame.status] = (acc[frame.status] ?? 0) + 1;
      }
      return acc;
    }, {}),
    frames,
  };

  fs.mkdirSync(path.dirname(options.reportPath), { recursive: true });
  fs.writeFileSync(options.reportPath, `${JSON.stringify(report, null, 2)}\n`);
  return report;
}

function main() {
  const options = parseArgs(process.argv);
  if (options.help) {
    printHelp();
    return;
  }

  const report = verifyAvatarUnityReferenceFrames(options);
  console.log(
    `[avatar-unity-reference-frames] status=${report.status} `
    + `verified=${report.summary.verifiedFrames}/${report.summary.expectedFrames}`
  );
  console.log(`[avatar-unity-reference-frames] report=${options.reportPath}`);
  if (report.status !== 'complete') {
    process.exit(1);
  }
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(`[avatar-unity-reference-frames] ${error.message}`);
    process.exit(1);
  }
}

module.exports = {
  DEFAULT_MIN_CONTENT_RATIO,
  DEFAULT_MIN_DISTINCT_COLORS,
  parseArgs,
  verifyAvatarUnityReferenceFrames,
};
