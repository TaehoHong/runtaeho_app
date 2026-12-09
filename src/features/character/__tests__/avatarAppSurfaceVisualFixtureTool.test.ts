const fs = require('fs');
const os = require('os');
const path = require('path');
const { PNG } = require('pngjs');

const {
  renderAvatarAppSurfaceFixtures,
} = require('../../../../tools/render-avatar-app-surface-fixtures.cjs');

function writeFrame(filePath: string, color: [number, number, number, number]) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const png = new PNG({ width: 48, height: 48 });
  for (let index = 0; index < png.data.length; index += 4) {
    png.data[index] = 255;
    png.data[index + 1] = 255;
    png.data[index + 2] = 255;
    png.data[index + 3] = 255;
  }
  for (let y = 10; y < 38; y += 1) {
    for (let x = 14; x < 34; x += 1) {
      const index = (y * png.width + x) * 4;
      png.data[index] = color[0];
      png.data[index + 1] = color[1];
      png.data[index + 2] = color[2];
      png.data[index + 3] = color[3];
    }
  }
  fs.writeFileSync(filePath, PNG.sync.write(png));
}

function createFixtureFrames(rootDir: string) {
  const jsRoot = path.join(rootDir, 'js');
  writeFrame(path.join(jsRoot, 'default/IDLE/t0.50.png'), [240, 190, 120, 255]);
  writeFrame(path.join(jsRoot, 'default/MOVE/t0.25.png'), [238, 182, 104, 255]);
  writeFrame(path.join(jsRoot, 'default/MOVE/t0.75.png'), [236, 176, 96, 255]);
  writeFrame(path.join(jsRoot, 'default/ATTACK/t0.50.png'), [226, 166, 88, 255]);
  writeFrame(path.join(jsRoot, 'default/ATTACK/t0.75.png'), [210, 150, 80, 255]);
  writeFrame(path.join(rootDir, 'share-export-fixture.png'), [40, 60, 120, 255]);
  return jsRoot;
}

describe('avatar app-surface visual fixture tool', () => {
  it('renders a nonblank visual sheet covering every app surface in the parity goal', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avatar-app-surface-fixture-'));
    const jsRoot = createFixtureFrames(tmpDir);
    const outPngPath = path.join(tmpDir, 'app-surface-js-contact-sheet.png');
    const reportPath = path.join(tmpDir, 'app-surface-js-visual-report.json');

    const report = renderAvatarAppSurfaceFixtures({
      jsRoot,
      shareExportFixturePath: path.join(tmpDir, 'share-export-fixture.png'),
      outPngPath,
      reportPath,
      now: () => new Date('2026-07-02T00:00:00.000Z'),
    });

    expect(report).toMatchObject({
      schemaVersion: 1,
      generatedAt: '2026-07-02T00:00:00.000Z',
      summary: {
        totalSurfaces: 5,
        totalSamples: 6,
        failed: 0,
      },
    });
    expect(report.surfaces.map((surface: { screen: string }) => surface.screen)).toEqual([
      'AvatarPreview',
      'RunningView',
      'ShareEditor',
      'Share export',
      'LeagueResult',
    ]);
    expect(report.surfaces.find((surface: { screen: string }) => surface.screen === 'RunningView'))
      .toMatchObject({
        samples: [
          expect.objectContaining({
            motion: 'MOVE',
            normalizedTime: 0.25,
            source: 'runtime-speed-control',
            runtimeControlPath: 'RunningView -> useRunningCharacterControl.setCharacterSpeed',
            speed: 3,
            expectedMotion: 'MOVE',
          }),
          expect.objectContaining({
            motion: 'MOVE',
            normalizedTime: 0.75,
            source: 'runtime-speed-control',
            runtimeControlPath: 'RunningView -> useRunningCharacterControl.setCharacterSpeed',
            speed: 7,
            expectedMotion: 'MOVE',
          }),
        ],
      });
    expect(fs.existsSync(outPngPath)).toBe(true);
    const rendered = PNG.sync.read(fs.readFileSync(outPngPath));
    expect(rendered.width).toBeGreaterThan(0);
    expect(rendered.height).toBeGreaterThan(0);
  });

  it('records missing visual samples without treating the surface as verified', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avatar-app-surface-fixture-'));
    const jsRoot = path.join(tmpDir, 'js');
    const report = renderAvatarAppSurfaceFixtures({
      jsRoot,
      shareExportFixturePath: path.join(tmpDir, 'share-export-fixture.png'),
      outPngPath: path.join(tmpDir, 'app-surface-js-contact-sheet.png'),
      reportPath: path.join(tmpDir, 'app-surface-js-visual-report.json'),
    });

    expect(report.summary.failed).toBeGreaterThan(0);
    expect(report.surfaces.find((surface: { screen: string }) => surface.screen === 'AvatarPreview'))
      .toMatchObject({
        status: 'missing',
        samples: [
          expect.objectContaining({ status: 'missing' }),
        ],
      });
  });
});
