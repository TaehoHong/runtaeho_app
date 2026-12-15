#!/usr/bin/env node

/* eslint-disable no-console */

const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');

const APP_ROOT = path.resolve(__dirname, '..');
const DEFAULT_AVATAR_FRAME_PATH = path.join(
  APP_ROOT,
  'artifacts',
  'avatar-js-parity',
  'js',
  'default',
  'MOVE',
  't0.50.png'
);
const DEFAULT_OUT_PNG_PATH = path.join(
  APP_ROOT,
  'artifacts',
  'avatar-js-parity',
  'share-export-fixture.png'
);
const DEFAULT_REPORT_PATH = path.join(
  APP_ROOT,
  'artifacts',
  'avatar-js-parity',
  'share-export-fixture-report.json'
);

const LAYERS = [
  'background',
  'js-avatar',
  'map-overlay',
  'text-overlay',
  'watermark',
];

const FONT = {
  ' ': ['000', '000', '000', '000', '000'],
  '.': ['0', '0', '0', '0', '1'],
  ':': ['0', '1', '0', '1', '0'],
  '+': ['000', '010', '111', '010', '000'],
  "'": ['1', '1', '0', '0', '0'],
  '#': ['101', '111', '101', '111', '101'],
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'],
  '4': ['101', '101', '111', '001', '001'],
  '5': ['111', '100', '111', '001', '111'],
  '6': ['111', '100', '111', '101', '111'],
  '7': ['111', '001', '001', '001', '001'],
  '8': ['111', '101', '111', '101', '111'],
  '9': ['111', '101', '111', '001', '111'],
  A: ['010', '101', '111', '101', '101'],
  C: ['111', '100', '100', '100', '111'],
  D: ['110', '101', '101', '101', '110'],
  E: ['111', '100', '111', '100', '111'],
  H: ['101', '101', '111', '101', '101'],
  I: ['111', '010', '010', '010', '111'],
  K: ['101', '101', '110', '101', '101'],
  M: ['10001', '11011', '10101', '10001', '10001'],
  N: ['101', '111', '111', '111', '101'],
  O: ['111', '101', '101', '101', '111'],
  P: ['111', '101', '111', '100', '100'],
  R: ['110', '101', '110', '101', '101'],
  T: ['111', '010', '010', '010', '010'],
  U: ['101', '101', '101', '101', '111'],
};

function parseArgs(argv) {
  const options = {
    avatarFramePath: DEFAULT_AVATAR_FRAME_PATH,
    outPngPath: DEFAULT_OUT_PNG_PATH,
    reportPath: DEFAULT_REPORT_PATH,
    width: 1080,
    height: 1350,
    help: false,
  };

  for (let index = 2; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--avatar-frame') {
      options.avatarFramePath = path.resolve(argv[index + 1]);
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
    if (arg === '--width') {
      options.width = Number(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--height') {
      options.height = Number(argv[index + 1]);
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
  node ./tools/render-avatar-share-export-fixture.cjs [options]

Options:
  --avatar-frame <path>  JS avatar PNG frame. Default: artifacts/avatar-js-parity/js/default/MOVE/t0.50.png
  --out <path>           Output PNG path. Default: artifacts/avatar-js-parity/share-export-fixture.png
  --report <path>        Output JSON report path. Default: artifacts/avatar-js-parity/share-export-fixture-report.json
  --width <number>       Output width. Default: 1080
  --height <number>      Output height. Default: 1350
`);
}

function setPixel(png, x, y, color) {
  if (x < 0 || y < 0 || x >= png.width || y >= png.height) {
    return false;
  }
  const index = (Math.floor(y) * png.width + Math.floor(x)) * 4;
  png.data[index] = color.r;
  png.data[index + 1] = color.g;
  png.data[index + 2] = color.b;
  png.data[index + 3] = color.a ?? 255;
  return true;
}

function fillRect(png, x, y, width, height, color) {
  for (let yy = Math.max(0, Math.floor(y)); yy < Math.min(png.height, Math.ceil(y + height)); yy += 1) {
    for (let xx = Math.max(0, Math.floor(x)); xx < Math.min(png.width, Math.ceil(x + width)); xx += 1) {
      setPixel(png, xx, yy, color);
    }
  }
}

function drawLine(png, x0, y0, x1, y1, color, thickness = 1) {
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const steps = Math.max(dx, dy, 1);
  for (let step = 0; step <= steps; step += 1) {
    const t = step / steps;
    const x = x0 + (x1 - x0) * t;
    const y = y0 + (y1 - y0) * t;
    fillRect(png, x - thickness / 2, y - thickness / 2, thickness, thickness, color);
  }
}

function drawText(png, text, x, y, color, scale = 4) {
  let cursorX = x;
  for (const rawChar of text.toUpperCase()) {
    const glyph = FONT[rawChar] ?? FONT[' '];
    const glyphWidth = glyph[0].length;
    for (let row = 0; row < glyph.length; row += 1) {
      for (let col = 0; col < glyph[row].length; col += 1) {
        if (glyph[row][col] === '1') {
          fillRect(
            png,
            cursorX + col * scale,
            y + row * scale,
            scale,
            scale,
            color
          );
        }
      }
    }
    cursorX += (glyphWidth + 1) * scale;
  }
}

function isBackgroundLike(png, sourceIndex) {
  if (png.data[sourceIndex + 3] === 0) return true;
  return (
    png.data[sourceIndex] > 245
    && png.data[sourceIndex + 1] > 245
    && png.data[sourceIndex + 2] > 245
    && png.data[sourceIndex + 3] === 255
  );
}

function findContentBounds(png) {
  let minX = png.width;
  let minY = png.height;
  let maxX = -1;
  let maxY = -1;
  let pixels = 0;

  for (let y = 0; y < png.height; y += 1) {
    for (let x = 0; x < png.width; x += 1) {
      const index = (y * png.width + x) * 4;
      if (isBackgroundLike(png, index)) {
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

  return { minX, minY, maxX, maxY, pixels };
}

function drawAvatar(png, avatarPng, targetCenterX, targetBottomY, targetHeight) {
  const bounds = findContentBounds(avatarPng);
  if (!bounds) {
    return { drawnPixels: 0, clippedPixels: 0, bounds: null };
  }

  const sourceWidth = bounds.maxX - bounds.minX + 1;
  const sourceHeight = bounds.maxY - bounds.minY + 1;
  const scale = targetHeight / sourceHeight;
  const targetWidth = Math.round(sourceWidth * scale);
  const targetX = Math.round(targetCenterX - targetWidth / 2);
  const targetY = Math.round(targetBottomY - targetHeight);
  let drawnPixels = 0;
  let clippedPixels = 0;

  for (let y = 0; y < targetHeight; y += 1) {
    for (let x = 0; x < targetWidth; x += 1) {
      const sourceX = bounds.minX + Math.min(sourceWidth - 1, Math.floor(x / scale));
      const sourceY = bounds.minY + Math.min(sourceHeight - 1, Math.floor(y / scale));
      const sourceIndex = (sourceY * avatarPng.width + sourceX) * 4;
      if (isBackgroundLike(avatarPng, sourceIndex)) {
        continue;
      }

      const targetPixelX = targetX + x;
      const targetPixelY = targetY + y;
      if (targetPixelX < 0 || targetPixelY < 0 || targetPixelX >= png.width || targetPixelY >= png.height) {
        clippedPixels += 1;
        continue;
      }

      setPixel(png, targetPixelX, targetPixelY, {
        r: avatarPng.data[sourceIndex],
        g: avatarPng.data[sourceIndex + 1],
        b: avatarPng.data[sourceIndex + 2],
        a: avatarPng.data[sourceIndex + 3],
      });
      drawnPixels += 1;
    }
  }

  return {
    drawnPixels,
    clippedPixels,
    bounds: {
      x: targetX,
      y: targetY,
      width: targetWidth,
      height: targetHeight,
    },
  };
}

function drawBackground(png) {
  fillRect(png, 0, 0, png.width, png.height, { r: 246, g: 249, b: 251, a: 255 });
  fillRect(png, 0, 0, png.width, Math.round(png.height * 0.36), {
    r: 225,
    g: 241,
    b: 238,
    a: 255,
  });
  fillRect(png, 0, Math.round(png.height * 0.74), png.width, Math.round(png.height * 0.26), {
    r: 238,
    g: 242,
    b: 247,
    a: 255,
  });
}

function drawMapOverlay(png) {
  const mapX = Math.round(png.width * 0.12);
  const mapY = Math.round(png.height * 0.58);
  const mapWidth = Math.round(png.width * 0.38);
  const mapHeight = Math.round(png.height * 0.18);
  fillRect(png, mapX, mapY, mapWidth, mapHeight, { r: 238, g: 246, b: 241, a: 255 });
  fillRect(png, mapX, mapY, mapWidth, 3, { r: 59, g: 130, b: 246, a: 255 });
  fillRect(png, mapX, mapY + mapHeight - 3, mapWidth, 3, { r: 59, g: 130, b: 246, a: 255 });
  fillRect(png, mapX, mapY, 3, mapHeight, { r: 59, g: 130, b: 246, a: 255 });
  fillRect(png, mapX + mapWidth - 3, mapY, 3, mapHeight, { r: 59, g: 130, b: 246, a: 255 });

  const route = [
    [0.12, 0.68],
    [0.24, 0.42],
    [0.42, 0.55],
    [0.61, 0.28],
    [0.82, 0.36],
  ];
  for (let index = 0; index < route.length - 1; index += 1) {
    drawLine(
      png,
      mapX + route[index][0] * mapWidth,
      mapY + route[index][1] * mapHeight,
      mapX + route[index + 1][0] * mapWidth,
      mapY + route[index + 1][1] * mapHeight,
      { r: 37, g: 99, b: 235, a: 255 },
      Math.max(3, Math.round(png.width * 0.008))
    );
  }

  return { mapX, mapY, mapWidth, mapHeight };
}

function drawTextOverlay(png) {
  const ink = { r: 27, g: 39, b: 54, a: 255 };
  const accent = { r: 16, g: 185, b: 129, a: 255 };
  const scale = Math.max(3, Math.round(png.width / 180));

  drawText(png, '5.00 KM', Math.round(png.width * 0.12), Math.round(png.height * 0.11), ink, scale * 2);
  drawText(png, '25:00', Math.round(png.width * 0.12), Math.round(png.height * 0.21), ink, scale);
  drawText(png, 'PACE 5:00', Math.round(png.width * 0.12), Math.round(png.height * 0.26), ink, scale);
  drawText(png, '+50 P', Math.round(png.width * 0.68), Math.round(png.height * 0.27), accent, scale);
}

function drawWatermark(png) {
  drawText(
    png,
    'RUNTAEHO',
    Math.round(png.width * 0.38),
    Math.round(png.height * 0.91),
    { r: 89, g: 236, b: 58, a: 255 },
    Math.max(3, Math.round(png.width / 200))
  );
}

function countChangedPixels(png, before, [left, top, right, bottom]) {
  let count = 0;
  for (let y = Math.floor(top * png.height); y < bottom * png.height; y += 1) {
    for (let x = Math.floor(left * png.width); x < right * png.width; x += 1) {
      const index = (y * png.width + x) * 4;
      if (png.data[index + 3] === 0) continue;
      if (
        png.data[index] !== before[index]
        || png.data[index + 1] !== before[index + 1]
        || png.data[index + 2] !== before[index + 2]
        || png.data[index + 3] !== before[index + 3]
      ) count += 1;
    }
  }
  return count;
}

function renderAvatarShareExportFixture(rawOptions = {}) {
  const options = {
    avatarFramePath: rawOptions.avatarFramePath ?? DEFAULT_AVATAR_FRAME_PATH,
    outPngPath: rawOptions.outPngPath ?? DEFAULT_OUT_PNG_PATH,
    reportPath: rawOptions.reportPath ?? DEFAULT_REPORT_PATH,
    width: rawOptions.width ?? 1080,
    height: rawOptions.height ?? 1350,
  };
  const drawnLayerOrder = [];
  const changedPixels = {};
  const drawLayer = (layerName, draw, region) => {
    drawnLayerOrder.push(layerName);
    const before = region && Uint8Array.from(output.data);
    const result = draw();
    if (region) changedPixels[layerName] = countChangedPixels(output, before, region);
    return result;
  };

  if (!fs.existsSync(options.avatarFramePath)) {
    throw new Error(`Avatar frame does not exist: ${options.avatarFramePath}`);
  }

  const output = new PNG({ width: options.width, height: options.height });
  const avatar = PNG.sync.read(fs.readFileSync(options.avatarFramePath));
  drawLayer('background', () => drawBackground(output));
  const avatarResult = drawLayer(
    'js-avatar',
    () => drawAvatar(
      output,
      avatar,
      Math.round(options.width * 0.62),
      Math.round(options.height * 0.76),
      Math.round(options.height * 0.28)
    ),
    [0.44, 0.48, 0.80, 0.76]
  );
  const mapOverlay = drawLayer('map-overlay', () => drawMapOverlay(output), [0.12, 0.58, 0.50, 0.76]);
  drawLayer('text-overlay', () => drawTextOverlay(output), [0.12, 0.11, 0.93, 0.34]);
  drawLayer('watermark', () => drawWatermark(output), [0.38, 0.91, 0.75, 0.97]);

  fs.mkdirSync(path.dirname(options.outPngPath), { recursive: true });
  fs.writeFileSync(options.outPngPath, PNG.sync.write(output));

  const overlayPixels = changedPixels['map-overlay'] + changedPixels['text-overlay'] + changedPixels.watermark;
  const issues = [];
  const checks = {
    characterVisible: {
      passed: changedPixels['js-avatar'] > 100,
      drawnPixels: avatarResult.drawnPixels,
      changedPixels: changedPixels['js-avatar'],
    },
    overlayVisible: {
      passed: changedPixels['map-overlay'] > 0
        && changedPixels['text-overlay'] > 0
        && changedPixels.watermark > 0
        && overlayPixels > options.width * options.height * 0.05,
      nonBackgroundPixels: overlayPixels,
      mapPixels: changedPixels['map-overlay'],
      textPixels: changedPixels['text-overlay'],
      watermarkPixels: changedPixels.watermark,
    },
    noCharacterClipping: {
      passed: avatarResult.clippedPixels === 0,
      clippedPixels: avatarResult.clippedPixels,
    },
    zOrderDocumented: {
      passed: LAYERS.indexOf('js-avatar') < LAYERS.indexOf('map-overlay')
        && LAYERS.indexOf('map-overlay') < LAYERS.indexOf('text-overlay'),
      layers: LAYERS,
    },
    zOrderActualDrawOrder: {
      passed: drawnLayerOrder.join('>') === LAYERS.join('>'),
      expectedLayerOrder: LAYERS,
      drawnLayerOrder,
    },
  };

  for (const [name, check] of Object.entries(checks)) {
    if (!check.passed) {
      issues.push({ issue: name, check });
    }
  }

  const report = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    avatarFramePath: options.avatarFramePath,
    outPngPath: options.outPngPath,
    layers: LAYERS,
    drawnLayerOrder,
    canvas: {
      width: options.width,
      height: options.height,
    },
    avatarBounds: avatarResult.bounds,
    mapOverlay,
    checks,
    summary: {
      failed: issues.length,
    },
    issues,
    limitation:
      'This is a deterministic JS export composition fixture, not a replacement for an actual iOS/Android view-shot capture.',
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

  const report = renderAvatarShareExportFixture(options);
  console.log(
    `[avatar-share-export-fixture] failed=${report.summary.failed} out=${report.outPngPath}`
  );
  console.log(`[avatar-share-export-fixture] report=${options.reportPath}`);
  if (report.summary.failed > 0) {
    process.exit(1);
  }
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(`[avatar-share-export-fixture] ${error.message}`);
    process.exit(1);
  }
}

module.exports = {
  LAYERS,
  parseArgs,
  renderAvatarShareExportFixture,
};
