const fs = require('fs');
const os = require('os');
const path = require('path');
const { PNG } = require('pngjs');

const {
  buildAvatarParityScreenshotReport,
} = require('../../../../tools/verify-avatar-parity-screenshots.cjs');

function writePng(filePath: string, content: boolean) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const png = new PNG({ width: 16, height: 16 });
  for (let index = 0; index < png.data.length; index += 4) {
    png.data[index] = 255;
    png.data[index + 1] = 255;
    png.data[index + 2] = 255;
    png.data[index + 3] = 255;
  }
  if (content) {
    for (let y = 4; y < 12; y += 1) {
      for (let x = 4; x < 12; x += 1) {
        const index = (y * png.width + x) * 4;
        png.data[index] = 24;
        png.data[index + 1] = 88;
        png.data[index + 2] = 140;
        png.data[index + 3] = 255;
      }
    }
    for (let y = 6; y < 10; y += 1) {
      for (let x = 6; x < 10; x += 1) {
        const index = (y * png.width + x) * 4;
        png.data[index] = 220;
        png.data[index + 1] = 80;
        png.data[index + 2] = 48;
        png.data[index + 3] = 255;
      }
    }
  }
  fs.writeFileSync(filePath, PNG.sync.write(png));
}

function writeSolidPng(filePath: string) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const png = new PNG({ width: 16, height: 16 });
  for (let index = 0; index < png.data.length; index += 4) {
    png.data[index] = 24;
    png.data[index + 1] = 88;
    png.data[index + 2] = 140;
    png.data[index + 3] = 255;
  }
  fs.writeFileSync(filePath, PNG.sync.write(png));
}

function writeSparsePng(filePath: string) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const png = new PNG({ width: 16, height: 16 });
  for (let index = 0; index < png.data.length; index += 4) {
    png.data[index] = 255;
    png.data[index + 1] = 255;
    png.data[index + 2] = 255;
    png.data[index + 3] = 255;
  }

  png.data[0] = 24;
  png.data[1] = 88;
  png.data[2] = 140;
  png.data[3] = 255;

  fs.writeFileSync(filePath, PNG.sync.write(png));
}

describe('avatar parity screenshot report tool', () => {
  it('verifies nonblank screenshots and writes a review index', () => {
    const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avatar-screenshots-'));
    const reportPath = path.join(rootDir, 'screenshots-report.json');
    const first = path.join(rootDir, 'js-contact-sheet.png');
    const second = path.join(rootDir, 'share-export-fixture.png');
    writePng(first, true);
    writePng(second, true);

    const report = buildAvatarParityScreenshotReport({
      reportPath,
      now: () => new Date('2026-07-02T00:00:00.000Z'),
      screenshots: [
        { id: 'js-contact-sheet', label: 'JS contact sheet', path: first },
        { id: 'share-export-fixture', label: 'Share export fixture', path: second },
      ],
    });

    expect(report).toMatchObject({
      schemaVersion: 1,
      generatedAt: '2026-07-02T00:00:00.000Z',
      summary: {
        total: 2,
        verified: 2,
        failed: 0,
      },
      screenshots: [
        expect.objectContaining({ id: 'js-contact-sheet', status: 'verified', width: 16, height: 16 }),
        expect.objectContaining({ id: 'share-export-fixture', status: 'verified', width: 16, height: 16 }),
      ],
    });
    expect(fs.existsSync(reportPath)).toBe(true);
  });

  it('fails missing and blank screenshots without treating them as reviewable', () => {
    const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avatar-screenshots-'));
    const blank = path.join(rootDir, 'blank.png');
    writePng(blank, false);

    const report = buildAvatarParityScreenshotReport({
      reportPath: path.join(rootDir, 'screenshots-report.json'),
      screenshots: [
        { id: 'missing', label: 'Missing screenshot', path: path.join(rootDir, 'missing.png') },
        { id: 'blank', label: 'Blank screenshot', path: blank },
      ],
    });

    expect(report.summary).toMatchObject({
      total: 2,
      verified: 0,
      failed: 2,
    });
    expect(report.screenshots).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'missing', status: 'missing' }),
        expect.objectContaining({ id: 'blank', status: 'blank' }),
      ])
    );
  });

  it('fails screenshots with too little visible content so mostly-white captures cannot pass review', () => {
    const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avatar-screenshots-'));
    const sparse = path.join(rootDir, 'sparse.png');
    writeSparsePng(sparse);

    const report = buildAvatarParityScreenshotReport({
      reportPath: path.join(rootDir, 'screenshots-report.json'),
      screenshots: [{ id: 'sparse', label: 'Sparse screenshot', path: sparse }],
    });

    expect(report.summary).toMatchObject({
      total: 1,
      verified: 0,
      failed: 1,
    });
    expect(report.screenshots).toEqual([
      expect.objectContaining({
        id: 'sparse',
        status: 'low-content',
        nonWhitePixels: 1,
        nonWhiteRatio: 1 / 256,
      }),
    ]);
  });

  it('fails single-color screenshots because they are not useful visual review evidence', () => {
    const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avatar-screenshots-'));
    const solid = path.join(rootDir, 'solid.png');
    writeSolidPng(solid);

    const report = buildAvatarParityScreenshotReport({
      reportPath: path.join(rootDir, 'screenshots-report.json'),
      screenshots: [{ id: 'solid', label: 'Solid screenshot', path: solid }],
    });

    expect(report.summary).toMatchObject({
      total: 1,
      verified: 0,
      failed: 1,
    });
    expect(report.screenshots).toEqual([
      expect.objectContaining({
        id: 'solid',
        status: 'flat-content',
        distinctColors: 1,
      }),
    ]);
  });
});
