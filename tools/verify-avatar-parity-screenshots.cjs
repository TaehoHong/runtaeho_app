#!/usr/bin/env node

/* eslint-disable no-console */

const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');

const APP_ROOT = path.resolve(__dirname, '..');
const DEFAULT_PARITY_ROOT = path.join(APP_ROOT, 'artifacts', 'avatar-js-parity');
const DEFAULT_REPORT_PATH = path.join(DEFAULT_PARITY_ROOT, 'screenshots-report.json');
const DEFAULT_MIN_NON_WHITE_RATIO = 0.01;
const DEFAULT_MIN_DISTINCT_COLORS = 3;

function defaultScreenshots(parityRoot = DEFAULT_PARITY_ROOT) {
  return [
    {
      id: 'js-contact-sheet',
      label: 'JS avatar frame contact sheet',
      path: path.join(parityRoot, 'js-contact-sheet.png'),
    },
    {
      id: 'js-contact-sheet-default',
      label: 'JS default avatar frame contact sheet',
      path: path.join(parityRoot, 'js-contact-sheet-default.png'),
    },
    {
      id: 'comparison-contact-sheet',
      label: 'Unity/JS/Diff comparison contact sheet',
      path: path.join(parityRoot, 'report', 'comparison-contact-sheet.png'),
    },
    {
      id: 'app-surface-js-contact-sheet',
      label: 'JS app-surface visual contact sheet',
      path: path.join(parityRoot, 'app-surface-js-contact-sheet.png'),
    },
    {
      id: 'share-export-fixture',
      label: 'JS share export fixture',
      path: path.join(parityRoot, 'share-export-fixture.png'),
    },
  ];
}

function parseArgs(argv) {
  const options = {
    parityRoot: DEFAULT_PARITY_ROOT,
    reportPath: DEFAULT_REPORT_PATH,
    minNonWhiteRatio: DEFAULT_MIN_NON_WHITE_RATIO,
    minDistinctColors: DEFAULT_MIN_DISTINCT_COLORS,
    help: false,
  };

  for (let index = 2; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--parity-root') {
      options.parityRoot = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--report') {
      options.reportPath = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--min-non-white-ratio') {
      options.minNonWhiteRatio = Number(argv[index + 1]);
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
  node ./tools/verify-avatar-parity-screenshots.cjs [options]

Options:
  --parity-root <path> Avatar parity artifact root.
  --report <path>      Output JSON report path.
  --min-non-white-ratio <num> Minimum non-white pixel ratio. Default: ${DEFAULT_MIN_NON_WHITE_RATIO}
  --min-distinct-colors <num> Minimum distinct RGBA colors. Default: ${DEFAULT_MIN_DISTINCT_COLORS}
`);
}

function readPng(filePath) {
  try {
    return PNG.sync.read(fs.readFileSync(filePath));
  } catch {
    return null;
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

function countDistinctColors(png) {
  const colors = new Set();
  for (let index = 0; index < png.data.length; index += 4) {
    colors.add(`${png.data[index]},${png.data[index + 1]},${png.data[index + 2]},${png.data[index + 3]}`);
  }
  return colors.size;
}

function verifyScreenshot(screenshot, rawOptions = {}) {
  const minNonWhiteRatio = rawOptions.minNonWhiteRatio ?? DEFAULT_MIN_NON_WHITE_RATIO;
  const minDistinctColors = rawOptions.minDistinctColors ?? DEFAULT_MIN_DISTINCT_COLORS;
  if (!fs.existsSync(screenshot.path)) {
    return {
      ...screenshot,
      status: 'missing',
    };
  }

  const png = readPng(screenshot.path);
  if (!png) {
    return {
      ...screenshot,
      status: 'invalid-png',
    };
  }

  const nonWhitePixels = countNonWhitePixels(png);
  const nonWhiteRatio = nonWhitePixels / (png.width * png.height);
  if (nonWhitePixels === 0) {
    return {
      ...screenshot,
      status: 'blank',
      width: png.width,
      height: png.height,
      nonWhitePixels,
      nonWhiteRatio,
      minNonWhiteRatio,
      minDistinctColors,
    };
  }

  if (nonWhiteRatio < minNonWhiteRatio) {
    return {
      ...screenshot,
      status: 'low-content',
      width: png.width,
      height: png.height,
      nonWhitePixels,
      nonWhiteRatio,
      minNonWhiteRatio,
      minDistinctColors,
    };
  }

  const distinctColors = countDistinctColors(png);
  if (distinctColors < minDistinctColors) {
    return {
      ...screenshot,
      status: 'flat-content',
      width: png.width,
      height: png.height,
      nonWhitePixels,
      nonWhiteRatio,
      distinctColors,
      minNonWhiteRatio,
      minDistinctColors,
    };
  }

  return {
    ...screenshot,
    status: 'verified',
    width: png.width,
    height: png.height,
    nonWhitePixels,
    nonWhiteRatio,
    distinctColors,
    minNonWhiteRatio,
    minDistinctColors,
  };
}

function buildAvatarParityScreenshotReport(rawOptions = {}) {
  const parityRoot = rawOptions.parityRoot ?? DEFAULT_PARITY_ROOT;
  const reportPath = rawOptions.reportPath ?? DEFAULT_REPORT_PATH;
  const screenshots = rawOptions.screenshots ?? defaultScreenshots(parityRoot);
  const minNonWhiteRatio = rawOptions.minNonWhiteRatio ?? DEFAULT_MIN_NON_WHITE_RATIO;
  const minDistinctColors = rawOptions.minDistinctColors ?? DEFAULT_MIN_DISTINCT_COLORS;
  const now = rawOptions.now ?? (() => new Date());
  const results = screenshots.map((screenshot) =>
    verifyScreenshot(screenshot, { minNonWhiteRatio, minDistinctColors })
  );
  const verified = results.filter((screenshot) => screenshot.status === 'verified').length;
  const report = {
    schemaVersion: 1,
    generatedAt: now().toISOString(),
    summary: {
      total: results.length,
      verified,
      failed: results.length - verified,
      minNonWhiteRatio,
      minDistinctColors,
    },
    screenshots: results,
  };

  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  fs.writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
  return report;
}

function main() {
  const options = parseArgs(process.argv);
  if (options.help) {
    printHelp();
    return;
  }

  const report = buildAvatarParityScreenshotReport({
    parityRoot: options.parityRoot,
    reportPath: options.reportPath,
    minNonWhiteRatio: options.minNonWhiteRatio,
    minDistinctColors: options.minDistinctColors,
  });
  console.log(
    `[avatar-parity-screenshots] verified=${report.summary.verified}/${report.summary.total} failed=${report.summary.failed}`
  );
  console.log(`[avatar-parity-screenshots] report=${options.reportPath}`);
  if (report.summary.failed > 0) {
    process.exit(1);
  }
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(`[avatar-parity-screenshots] ${error.message}`);
    process.exit(1);
  }
}

module.exports = {
  buildAvatarParityScreenshotReport,
  DEFAULT_MIN_DISTINCT_COLORS,
  DEFAULT_MIN_NON_WHITE_RATIO,
  defaultScreenshots,
  parseArgs,
};
