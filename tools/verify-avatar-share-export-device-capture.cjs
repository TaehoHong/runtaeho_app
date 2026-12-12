#!/usr/bin/env node

/* eslint-disable no-console */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { PNG } = require('pngjs');

const APP_ROOT = path.resolve(__dirname, '..');
const DEFAULT_PARITY_ROOT = path.join(APP_ROOT, 'artifacts', 'avatar-js-parity');
const DEFAULT_IOS_SCREENSHOT_PATH = path.join(
  DEFAULT_PARITY_ROOT,
  'share-export-device-ios.png'
);
const DEFAULT_ANDROID_SCREENSHOT_PATH = path.join(
  DEFAULT_PARITY_ROOT,
  'share-export-device-android.png'
);
const DEFAULT_REPORT_PATH = path.join(
  DEFAULT_PARITY_ROOT,
  'share-export-device-capture-report.json'
);
const DEFAULT_MIN_NON_WHITE_RATIO = 0.01;
const DEFAULT_MIN_DISTINCT_COLORS = 3;

function parseArgs(argv) {
  const options = {
    iosScreenshotPath: DEFAULT_IOS_SCREENSHOT_PATH,
    androidScreenshotPath: DEFAULT_ANDROID_SCREENSHOT_PATH,
    reportPath: DEFAULT_REPORT_PATH,
    minNonWhiteRatio: DEFAULT_MIN_NON_WHITE_RATIO,
    minDistinctColors: DEFAULT_MIN_DISTINCT_COLORS,
    detectDevices: true,
    help: false,
  };

  for (let index = 2; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--ios-screenshot') {
      options.iosScreenshotPath = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--android-screenshot') {
      options.androidScreenshotPath = path.resolve(argv[index + 1]);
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
    if (arg === '--no-detect-devices') {
      options.detectDevices = false;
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
  node ./tools/verify-avatar-share-export-device-capture.cjs [options]

Options:
  --ios-screenshot <path>      Actual iOS share export capture PNG.
  --android-screenshot <path>  Actual Android share export capture PNG.
  --report <path>              Output JSON report path.
  --min-non-white-ratio <num>  Minimum non-white pixel ratio. Default: ${DEFAULT_MIN_NON_WHITE_RATIO}
  --min-distinct-colors <num>   Minimum distinct RGBA colors. Default: ${DEFAULT_MIN_DISTINCT_COLORS}
  --no-detect-devices          Do not inspect adb/xcrun availability.
`);
}

function defaultCommandRunner({ command, args }) {
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 10000,
  });
  return {
    status: typeof result.status === 'number' ? result.status : 1,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? result.error?.message ?? '',
  };
}

function readPngIfExists(filePath) {
  if (!fs.existsSync(filePath)) {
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
    if (png.data[index + 3] === 0) continue;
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
    if (png.data[index + 3] === 0) continue;
    colors.add(`${png.data[index]},${png.data[index + 1]},${png.data[index + 2]},${png.data[index + 3]}`);
  }
  return colors.size;
}

function verifyCapture(platform, filePath, rawOptions = {}) {
  const minNonWhiteRatio = rawOptions.minNonWhiteRatio ?? DEFAULT_MIN_NON_WHITE_RATIO;
  const minDistinctColors = rawOptions.minDistinctColors ?? DEFAULT_MIN_DISTINCT_COLORS;
  const png = readPngIfExists(filePath);
  if (!png) {
    return {
      platform,
      status: fs.existsSync(filePath) ? 'failed' : 'missing',
      path: filePath,
      issue: fs.existsSync(filePath) ? 'invalid PNG' : 'capture PNG missing',
    };
  }

  const nonWhitePixels = countNonWhitePixels(png);
  const nonWhiteRatio = nonWhitePixels / (png.width * png.height);
  const distinctColors = countDistinctColors(png);
  const baseCapture = {
    platform,
    path: filePath,
    width: png.width,
    height: png.height,
    nonWhitePixels,
    nonWhiteRatio,
    distinctColors,
    minNonWhiteRatio,
    minDistinctColors,
  };

  if (nonWhitePixels === 0) {
    return {
      ...baseCapture,
      status: 'failed',
      issue: 'blank capture PNG',
    };
  }

  if (nonWhiteRatio < minNonWhiteRatio) {
    return {
      ...baseCapture,
      status: 'failed',
      issue: 'low-content capture PNG',
    };
  }

  if (distinctColors < minDistinctColors) {
    return {
      ...baseCapture,
      status: 'failed',
      issue: 'flat-content capture PNG',
    };
  }

  return {
    ...baseCapture,
    status: 'verified',
  };
}

function detectAndroidEnvironment(commandRunner) {
  const result = commandRunner({ command: 'adb', args: ['devices', '-l'] });
  const lines = String(result.stdout ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const devices = lines
    .filter((line) => !line.startsWith('List of devices'))
    .filter((line) => /\bdevice\b/.test(line) && !/\boffline\b/.test(line));

  return {
    available: result.status === 0 && devices.length > 0,
    deviceCount: result.status === 0 ? devices.length : 0,
    commandLine: 'adb devices -l',
    exitCode: result.status,
    stderr: result.stderr ?? '',
  };
}

function detectIosEnvironment(commandRunner) {
  const result = commandRunner({
    command: 'xcrun',
    args: ['simctl', 'list', 'devices', 'booted', '--json'],
  });
  let bootedDeviceCount = 0;
  if (result.status === 0) {
    try {
      const payload = JSON.parse(result.stdout || '{}');
      for (const devices of Object.values(payload.devices ?? {})) {
        bootedDeviceCount += devices.filter((device) => device.state === 'Booted').length;
      }
    } catch {
      bootedDeviceCount = 0;
    }
  }

  return {
    available: result.status === 0 && bootedDeviceCount > 0,
    bootedDeviceCount,
    commandLine: 'xcrun simctl list devices booted --json',
    exitCode: result.status,
    stderr: result.stderr ?? '',
  };
}

function verifyShareExportDeviceCapture(rawOptions = {}) {
  const options = {
    iosScreenshotPath: rawOptions.iosScreenshotPath ?? DEFAULT_IOS_SCREENSHOT_PATH,
    androidScreenshotPath: rawOptions.androidScreenshotPath ?? DEFAULT_ANDROID_SCREENSHOT_PATH,
    minNonWhiteRatio: rawOptions.minNonWhiteRatio ?? DEFAULT_MIN_NON_WHITE_RATIO,
    minDistinctColors: rawOptions.minDistinctColors ?? DEFAULT_MIN_DISTINCT_COLORS,
    detectDevices: rawOptions.detectDevices !== false,
  };
  const now = rawOptions.now ?? (() => new Date());
  const commandRunner = rawOptions.commandRunner ?? defaultCommandRunner;
  const captures = [
    verifyCapture('ios', options.iosScreenshotPath, options),
    verifyCapture('android', options.androidScreenshotPath, options),
  ];
  const verifiedPlatforms = captures
    .filter((capture) => capture.status === 'verified')
    .map((capture) => capture.platform);
  const failedCaptures = captures.filter((capture) => capture.status === 'failed');
  const missingEvidence = [];

  if (verifiedPlatforms.length === 0) {
    missingEvidence.push('actual iOS or Android share export capture screenshot is missing');
  }
  for (const failedCapture of failedCaptures) {
    missingEvidence.push(
      `${failedCapture.platform} share export capture failed: ${failedCapture.issue}`
    );
  }

  const environments = options.detectDevices
    ? {
        android: detectAndroidEnvironment(commandRunner),
        ios: detectIosEnvironment(commandRunner),
      }
    : null;

  if (environments?.android && !environments.android.available) {
    missingEvidence.push('no connected Android device or emulator available for share export capture');
  }
  if (environments?.ios && !environments.ios.available) {
    missingEvidence.push('no booted iOS simulator available for share export capture');
  }

  const actualCaptureVerified = verifiedPlatforms.length > 0 && failedCaptures.length === 0;
  return {
    schemaVersion: 1,
    generatedAt: now().toISOString(),
    status: actualCaptureVerified ? 'verified' : failedCaptures.length > 0 ? 'failed' : 'missing',
    captures,
    ...(environments ? { environments } : {}),
    missingEvidence,
    thresholds: {
      minNonWhiteRatio: options.minNonWhiteRatio,
      minDistinctColors: options.minDistinctColors,
    },
    summary: {
      actualCaptureVerified,
      verifiedPlatforms,
      failedCaptures: failedCaptures.length,
    },
  };
}

function writeShareExportDeviceCaptureReport(rawOptions = {}) {
  const reportPath = rawOptions.reportPath ?? DEFAULT_REPORT_PATH;
  const report = verifyShareExportDeviceCapture(rawOptions);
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

  const report = writeShareExportDeviceCaptureReport(options);
  console.log(
    `[avatar-share-export-device] status=${report.status} `
    + `verified=${report.summary.verifiedPlatforms.join(',') || 'none'}`
  );
  console.log(`[avatar-share-export-device] report=${options.reportPath}`);
  if (report.status === 'failed') {
    process.exit(1);
  }
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(`[avatar-share-export-device] ${error.message}`);
    process.exit(1);
  }
}

module.exports = {
  DEFAULT_MIN_DISTINCT_COLORS,
  DEFAULT_MIN_NON_WHITE_RATIO,
  parseArgs,
  verifyShareExportDeviceCapture,
  writeShareExportDeviceCaptureReport,
};
