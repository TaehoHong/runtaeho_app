const fs = require('fs');
const os = require('os');
const path = require('path');
const { PNG } = require('pngjs');

const {
  renderAvatarShareExportFixture,
} = require('../../../../tools/render-avatar-share-export-fixture.cjs');

function writeTestAvatarFrame(filePath: string) {
  const png = new PNG({ width: 64, height: 64 });
  for (let index = 0; index < png.data.length; index += 4) {
    png.data[index] = 255;
    png.data[index + 1] = 255;
    png.data[index + 2] = 255;
    png.data[index + 3] = 255;
  }

  for (let y = 20; y < 44; y += 1) {
    for (let x = 24; x < 40; x += 1) {
      const index = (y * png.width + x) * 4;
      png.data[index] = 42;
      png.data[index + 1] = 26;
      png.data[index + 2] = 18;
      png.data[index + 3] = 255;
    }
  }

  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, PNG.sync.write(png));
}

describe('avatar share export fixture tool', () => {
  it('rejects a transparent avatar even when the background and overlays are visible', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'avatar-share-export-'));
    const avatarFramePath = path.join(dir, 'avatar.png');
    fs.writeFileSync(avatarFramePath, PNG.sync.write(new PNG({ width: 64, height: 64 })));
    const report = renderAvatarShareExportFixture({
      avatarFramePath,
      outPngPath: path.join(dir, 'out.png'),
      reportPath: path.join(dir, 'report.json'),
      width: 320,
      height: 400,
    });
    expect(report.checks.characterVisible.passed).toBe(false);
    expect(report.checks.overlayVisible.passed).toBe(true);
    expect(report.summary.failed).toBe(1);
  });

  it('renders and verifies a nonblank export composition with character and overlays', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avatar-share-export-'));
    const avatarFramePath = path.join(tmpDir, 'avatar.png');
    const outPngPath = path.join(tmpDir, 'share-export-fixture.png');
    const reportPath = path.join(tmpDir, 'share-export-fixture-report.json');
    writeTestAvatarFrame(avatarFramePath);

    const report = renderAvatarShareExportFixture({
      avatarFramePath,
      outPngPath,
      reportPath,
      width: 320,
      height: 400,
    });

    expect(fs.existsSync(outPngPath)).toBe(true);
    expect(fs.existsSync(reportPath)).toBe(true);
    expect(report.summary.failed).toBe(0);
    expect(report.checks.characterVisible.passed).toBe(true);
    expect(report.checks.overlayVisible.passed).toBe(true);
    expect(report.checks.noCharacterClipping.passed).toBe(true);
    expect(report.layers).toEqual([
      'background',
      'js-avatar',
      'map-overlay',
      'text-overlay',
      'watermark',
    ]);
    expect(report.drawnLayerOrder).toEqual([
      'background',
      'js-avatar',
      'map-overlay',
      'text-overlay',
      'watermark',
    ]);
    expect(report.checks.zOrderActualDrawOrder).toMatchObject({
      passed: true,
      drawnLayerOrder: [
        'background',
        'js-avatar',
        'map-overlay',
        'text-overlay',
        'watermark',
      ],
    });

    const rendered = PNG.sync.read(fs.readFileSync(outPngPath));
    expect(rendered.width).toBe(320);
    expect(rendered.height).toBe(400);
  });
});
