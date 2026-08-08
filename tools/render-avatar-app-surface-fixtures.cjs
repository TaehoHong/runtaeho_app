#!/usr/bin/env node

/* eslint-disable no-console */

const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');

const APP_ROOT = path.resolve(__dirname, '..');
const DEFAULT_PARITY_ROOT = path.join(APP_ROOT, 'artifacts', 'avatar-js-parity');
const DEFAULT_JS_ROOT = path.join(DEFAULT_PARITY_ROOT, 'js');
const DEFAULT_SHARE_EXPORT_FIXTURE_PATH = path.join(
  DEFAULT_PARITY_ROOT,
  'share-export-fixture.png'
);
const DEFAULT_OUT_PNG_PATH = path.join(
  DEFAULT_PARITY_ROOT,
  'app-surface-js-contact-sheet.png'
);
const DEFAULT_REPORT_PATH = path.join(
  DEFAULT_PARITY_ROOT,
  'app-surface-js-visual-report.json'
);

const SURFACES = [
  {
    screen: 'AvatarPreview',
    behavior: 'default avatar visible in the active character viewport',
    samples: [
      { avatarId: 'default', motion: 'IDLE', normalizedTime: 0.5 },
    ],
  },
  {
    screen: 'RunningView',
    behavior: 'MOVE motion samples reflect speed-driven animation states',
    samples: [
      {
        avatarId: 'default',
        motion: 'MOVE',
        normalizedTime: 0.25,
        source: 'runtime-speed-control',
        runtimeControlPath: 'RunningView -> useCharacterRuntimeControl.setCharacterSpeed',
        speed: 3,
        expectedMotion: 'MOVE',
      },
      {
        avatarId: 'default',
        motion: 'MOVE',
        normalizedTime: 0.75,
        source: 'runtime-speed-control',
        runtimeControlPath: 'RunningView -> useCharacterRuntimeControl.setCharacterSpeed',
        speed: 7,
        expectedMotion: 'MOVE',
      },
    ],
  },
  {
    screen: 'ShareEditor',
    behavior: 'pose button and timeline state reflected',
    samples: [
      { avatarId: 'default', motion: 'ATTACK', normalizedTime: 0.5 },
    ],
  },
  {
    screen: 'Share export',
    behavior: 'character composed with export background and overlays',
    samples: [
      { kind: 'share-export-fixture' },
    ],
  },
  {
    screen: 'LeagueResult',
    behavior: 'result motion displayed',
    samples: [
      { avatarId: 'default', motion: 'DEATH', normalizedTime: 0.75 },
    ],
  },
];

const FONT = {
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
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
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '10101', '01010'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
};

function parseArgs(argv) {
  const options = {
    jsRoot: DEFAULT_JS_ROOT,
    shareExportFixturePath: DEFAULT_SHARE_EXPORT_FIXTURE_PATH,
    outPngPath: DEFAULT_OUT_PNG_PATH,
    reportPath: DEFAULT_REPORT_PATH,
    help: false,
  };

  for (let index = 2; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--js-root') {
      options.jsRoot = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--share-export-fixture') {
      options.shareExportFixturePath = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--out') {
      options.outPngPath = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--report') {
      options.reportPath = path.resolve(argv[index + 1]);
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
  node ./tools/render-avatar-app-surface-fixtures.cjs [options]

Options:
  --js-root <path>              JS parity frame root.
  --share-export-fixture <path> Share export fixture PNG.
  --out <path>                  Output contact sheet PNG path.
  --report <path>               Output JSON report path.
`);
}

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
  for (let yy = y; yy < y + height; yy += 1) {
    for (let xx = x; xx < x + width; xx += 1) {
      putPixel(png, xx, yy, color);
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
  let cursorX = x;
  for (const char of String(text).toUpperCase()) {
    const glyph = FONT[char] ?? FONT[' '];
    for (let glyphY = 0; glyphY < glyph.length; glyphY += 1) {
      for (let glyphX = 0; glyphX < glyph[glyphY].length; glyphX += 1) {
        if (glyph[glyphY][glyphX] === '1') {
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
    }
    cursorX += 6 * scale;
  }
}

function isWhite(pixel) {
  return pixel.r > 248 && pixel.g > 248 && pixel.b > 248 && pixel.a === 255;
}

function findContentBounds(png) {
  let minX = png.width;
  let minY = png.height;
  let maxX = -1;
  let maxY = -1;
  let pixels = 0;
  for (let y = 0; y < png.height; y += 1) {
    for (let x = 0; x < png.width; x += 1) {
      if (isWhite(getPixel(png, x, y))) {
        continue;
      }
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
      pixels += 1;
    }
  }
  if (pixels === 0) {
    return null;
  }
  return {
    x: minX,
    y: minY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
    pixels,
  };
}

function readPng(filePath) {
  try {
    return PNG.sync.read(fs.readFileSync(filePath));
  } catch {
    return null;
  }
}

function formatTimeKey(normalizedTime) {
  return `t${normalizedTime.toFixed(2)}`;
}

function samplePath(sample, options) {
  if (sample.kind === 'share-export-fixture') {
    return options.shareExportFixturePath;
  }
  return path.join(
    options.jsRoot,
    sample.avatarId,
    sample.motion,
    `${formatTimeKey(sample.normalizedTime)}.png`
  );
}

function verifySample(sample, options) {
  const filePath = samplePath(sample, options);
  if (!fs.existsSync(filePath)) {
    return { ...sample, status: 'missing', path: filePath };
  }
  const png = readPng(filePath);
  if (!png) {
    return { ...sample, status: 'invalid-png', path: filePath };
  }
  const bounds = findContentBounds(png);
  if (!bounds) {
    return { ...sample, status: 'blank', path: filePath, width: png.width, height: png.height };
  }
  return {
    ...sample,
    status: 'verified',
    path: filePath,
    width: png.width,
    height: png.height,
    contentPixels: bounds.pixels,
  };
}

function drawScaledImage(canvas, image, bounds, x, y, maxWidth, maxHeight) {
  const scale = Math.min(maxWidth / bounds.width, maxHeight / bounds.height);
  const width = Math.max(1, Math.floor(bounds.width * scale));
  const height = Math.max(1, Math.floor(bounds.height * scale));
  const offsetX = x + Math.floor((maxWidth - width) / 2);
  const offsetY = y + Math.floor((maxHeight - height) / 2);
  for (let yy = 0; yy < height; yy += 1) {
    for (let xx = 0; xx < width; xx += 1) {
      const sourceX = bounds.x + Math.min(bounds.width - 1, Math.floor(xx / scale));
      const sourceY = bounds.y + Math.min(bounds.height - 1, Math.floor(yy / scale));
      putPixel(canvas, offsetX + xx, offsetY + yy, getPixel(image, sourceX, sourceY));
    }
  }
}

function drawSample(canvas, sample, x, y, width, height) {
  const ink = { r: 31, g: 41, b: 55, a: 255 };
  const muted = { r: 107, g: 114, b: 128, a: 255 };
  const border = { r: 191, g: 203, b: 217, a: 255 };
  const error = { r: 185, g: 28, b: 28, a: 255 };
  fillRect(canvas, x, y, width, height, { r: 255, g: 255, b: 255, a: 255 });
  strokeRect(canvas, x, y, width, height, border);
  const label = sample.kind === 'share-export-fixture'
    ? 'EXPORT'
    : sample.source === 'runtime-speed-control'
      ? `SPD ${sample.speed} ${formatTimeKey(sample.normalizedTime)}`
    : `${sample.motion} ${formatTimeKey(sample.normalizedTime)}`;
  drawText(canvas, label, x + 8, y + 8, muted, 1);

  if (sample.status !== 'verified') {
    drawText(canvas, sample.status, x + 18, y + Math.floor(height / 2), error, 2);
    return;
  }

  const png = readPng(sample.path);
  const bounds = findContentBounds(png);
  drawScaledImage(canvas, png, bounds, x + 8, y + 26, width - 16, height - 34);
  drawText(canvas, 'OK', x + width - 28, y + 8, ink, 1);
}

function renderSheet(surfaces, options) {
  const width = 1120;
  const rowHeight = 170;
  const margin = 18;
  const labelWidth = 260;
  const sampleWidth = 250;
  const canvas = new PNG({
    width,
    height: margin * 2 + 48 + surfaces.length * rowHeight,
  });
  fillRect(canvas, 0, 0, canvas.width, canvas.height, { r: 244, g: 247, b: 250, a: 255 });
  drawText(canvas, 'JS APP SURFACE VISUALS', margin, 18, { r: 31, g: 41, b: 55, a: 255 }, 2);

  surfaces.forEach((surface, index) => {
    const y = margin + 48 + index * rowHeight;
    drawText(canvas, surface.screen, margin, y + 16, { r: 31, g: 41, b: 55, a: 255 }, 2);
    drawText(canvas, surface.status, margin, y + 48, { r: 107, g: 114, b: 128, a: 255 }, 1);
    surface.samples.forEach((sample, sampleIndex) => {
      drawSample(
        canvas,
        sample,
        margin + labelWidth + sampleIndex * sampleWidth,
        y + 10,
        sampleWidth - 18,
        rowHeight - 22
      );
    });
  });

  fs.mkdirSync(path.dirname(options.outPngPath), { recursive: true });
  fs.writeFileSync(options.outPngPath, PNG.sync.write(canvas));
}

function renderAvatarAppSurfaceFixtures(rawOptions = {}) {
  const options = {
    jsRoot: rawOptions.jsRoot ?? DEFAULT_JS_ROOT,
    shareExportFixturePath: rawOptions.shareExportFixturePath ?? DEFAULT_SHARE_EXPORT_FIXTURE_PATH,
    outPngPath: rawOptions.outPngPath ?? DEFAULT_OUT_PNG_PATH,
    reportPath: rawOptions.reportPath ?? DEFAULT_REPORT_PATH,
  };
  const now = rawOptions.now ?? (() => new Date());
  const surfaces = SURFACES.map((surface) => {
    const samples = surface.samples.map((sample) => verifySample(sample, options));
    return {
      screen: surface.screen,
      behavior: surface.behavior,
      status: samples.every((sample) => sample.status === 'verified') ? 'verified' : 'missing',
      samples,
    };
  });
  renderSheet(surfaces, options);

  const totalSamples = surfaces.reduce((sum, surface) => sum + surface.samples.length, 0);
  const failed = surfaces.reduce(
    (sum, surface) => sum + surface.samples.filter((sample) => sample.status !== 'verified').length,
    0
  );
  const report = {
    schemaVersion: 1,
    generatedAt: now().toISOString(),
    outPngPath: options.outPngPath,
    surfaces,
    summary: {
      totalSurfaces: surfaces.length,
      totalSamples,
      failed,
    },
    limitation:
      'This is a deterministic JS visual fixture for app-surface states, not a replacement for Unity-vs-JS screen parity screenshots.',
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
  const report = renderAvatarAppSurfaceFixtures(options);
  console.log(
    `[avatar-app-surface-visuals] failed=${report.summary.failed} out=${report.outPngPath}`
  );
  console.log(`[avatar-app-surface-visuals] report=${options.reportPath}`);
  if (report.summary.failed > 0) {
    process.exit(1);
  }
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(`[avatar-app-surface-visuals] ${error.message}`);
    process.exit(1);
  }
}

module.exports = {
  parseArgs,
  renderAvatarAppSurfaceFixtures,
};
