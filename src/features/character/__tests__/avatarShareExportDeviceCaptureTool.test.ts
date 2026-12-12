const fs = require('fs');
const os = require('os');
const path = require('path');
const { PNG } = require('pngjs');

const {
  verifyShareExportDeviceCapture,
} = require('../../../../tools/verify-avatar-share-export-device-capture.cjs');

function writeNonBlankPng(filePath: string) {
  const png = new PNG({ width: 32, height: 32 });
  for (let index = 0; index < png.data.length; index += 4) {
    png.data[index] = 255;
    png.data[index + 1] = 255;
    png.data[index + 2] = 255;
    png.data[index + 3] = 255;
  }
  for (let y = 8; y < 24; y += 1) {
    for (let x = 8; x < 24; x += 1) {
      const index = (y * png.width + x) * 4;
      png.data[index] = 15;
      png.data[index + 1] = 120;
      png.data[index + 2] = 80;
      png.data[index + 3] = 255;
    }
  }
  for (let y = 12; y < 20; y += 1) {
    for (let x = 12; x < 20; x += 1) {
      const index = (y * png.width + x) * 4;
      png.data[index] = 40;
      png.data[index + 1] = 80;
      png.data[index + 2] = 220;
      png.data[index + 3] = 255;
    }
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, PNG.sync.write(png));
}

function writeSparsePng(filePath: string) {
  const png = new PNG({ width: 32, height: 32 });
  for (let index = 0; index < png.data.length; index += 4) {
    png.data[index] = 255;
    png.data[index + 1] = 255;
    png.data[index + 2] = 255;
    png.data[index + 3] = 255;
  }
  png.data[0] = 15;
  png.data[1] = 120;
  png.data[2] = 80;
  png.data[3] = 255;
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, PNG.sync.write(png));
}

function writeSolidPng(filePath: string) {
  const png = new PNG({ width: 32, height: 32 });
  for (let index = 0; index < png.data.length; index += 4) {
    png.data[index] = 15;
    png.data[index + 1] = 120;
    png.data[index + 2] = 80;
    png.data[index + 3] = 255;
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, PNG.sync.write(png));
}

describe('avatar share export device capture tool', () => {
  it('rejects a fully transparent capture with several hidden RGB colors', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'avatar-device-capture-'));
    const iosScreenshotPath = path.join(dir, 'invisible.png');
    const png = new PNG({ width: 32, height: 32 });
    for (let index = 0; index < png.data.length; index += 4) {
      png.data[index] = index % 255;
      png.data[index + 3] = 0;
    }
    fs.writeFileSync(iosScreenshotPath, PNG.sync.write(png));
    const report = verifyShareExportDeviceCapture({
      iosScreenshotPath,
      androidScreenshotPath: path.join(dir, 'missing.png'),
      detectDevices: false,
    });
    expect(report.summary.actualCaptureVerified).toBe(false);
    expect(report.captures[0]).toMatchObject({
      status: 'failed', issue: 'blank capture PNG', distinctColors: 0,
    });
  });

  it('verifies a nonblank actual device capture screenshot when one is present', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avatar-device-capture-'));
    const screenshotPath = path.join(tmpDir, 'share-export-device-ios.png');
    writeNonBlankPng(screenshotPath);

    const report = verifyShareExportDeviceCapture({
      iosScreenshotPath: screenshotPath,
      androidScreenshotPath: path.join(tmpDir, 'share-export-device-android.png'),
      detectDevices: false,
      now: () => new Date('2026-07-02T00:00:00.000Z'),
    });

    expect(report).toMatchObject({
      schemaVersion: 1,
      generatedAt: '2026-07-02T00:00:00.000Z',
      status: 'verified',
      summary: {
        actualCaptureVerified: true,
        verifiedPlatforms: ['ios'],
        failedCaptures: 0,
      },
      captures: [
        {
          platform: 'ios',
          status: 'verified',
          path: screenshotPath,
          width: 32,
          height: 32,
          nonWhiteRatio: 0.25,
          distinctColors: 3,
        },
        {
          platform: 'android',
          status: 'missing',
        },
      ],
    });
  });

  it('records missing capture evidence and unavailable devices without passing actual capture', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avatar-device-capture-'));
    const report = verifyShareExportDeviceCapture({
      iosScreenshotPath: path.join(tmpDir, 'share-export-device-ios.png'),
      androidScreenshotPath: path.join(tmpDir, 'share-export-device-android.png'),
      now: () => new Date('2026-07-02T00:00:00.000Z'),
      commandRunner: ({ command }: { command: string }) => {
        if (command === 'adb') {
          return { status: 0, stdout: 'List of devices attached\n\n', stderr: '' };
        }
        return {
          status: 0,
          stdout: JSON.stringify({ devices: {} }),
          stderr: '',
        };
      },
    });

    expect(report).toMatchObject({
      status: 'missing',
      summary: {
        actualCaptureVerified: false,
        verifiedPlatforms: [],
        failedCaptures: 0,
      },
      environments: {
        android: {
          available: false,
          deviceCount: 0,
        },
        ios: {
          available: false,
          bootedDeviceCount: 0,
        },
      },
    });
    expect(report.missingEvidence).toEqual(
      expect.arrayContaining([
        expect.stringContaining('actual iOS or Android share export capture screenshot is missing'),
        expect.stringContaining('no connected Android device'),
        expect.stringContaining('no booted iOS simulator'),
      ])
    );
  });

  it('fails mostly-white capture screenshots instead of accepting one visible pixel', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avatar-device-capture-'));
    const screenshotPath = path.join(tmpDir, 'share-export-device-ios.png');
    writeSparsePng(screenshotPath);

    const report = verifyShareExportDeviceCapture({
      iosScreenshotPath: screenshotPath,
      androidScreenshotPath: path.join(tmpDir, 'share-export-device-android.png'),
      detectDevices: false,
      now: () => new Date('2026-07-02T00:00:00.000Z'),
    });

    expect(report).toMatchObject({
      status: 'failed',
      summary: {
        actualCaptureVerified: false,
        verifiedPlatforms: [],
        failedCaptures: 1,
      },
      captures: [
        {
          platform: 'ios',
          status: 'failed',
          issue: 'low-content capture PNG',
          nonWhitePixels: 1,
          nonWhiteRatio: 1 / 1024,
        },
        {
          platform: 'android',
          status: 'missing',
        },
      ],
    });
  });

  it('fails single-color capture screenshots because they are not useful share export evidence', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avatar-device-capture-'));
    const screenshotPath = path.join(tmpDir, 'share-export-device-ios.png');
    writeSolidPng(screenshotPath);

    const report = verifyShareExportDeviceCapture({
      iosScreenshotPath: screenshotPath,
      androidScreenshotPath: path.join(tmpDir, 'share-export-device-android.png'),
      detectDevices: false,
      now: () => new Date('2026-07-02T00:00:00.000Z'),
    });

    expect(report).toMatchObject({
      status: 'failed',
      summary: {
        actualCaptureVerified: false,
        verifiedPlatforms: [],
        failedCaptures: 1,
      },
      captures: [
        {
          platform: 'ios',
          status: 'failed',
          issue: 'flat-content capture PNG',
          distinctColors: 1,
        },
        {
          platform: 'android',
          status: 'missing',
        },
      ],
    });
  });
});
