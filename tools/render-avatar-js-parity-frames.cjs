#!/usr/bin/env node

/* eslint-disable no-console */

process.env.TS_NODE_COMPILER_OPTIONS = JSON.stringify({
  target: 'es2020',
  module: 'commonjs',
  moduleResolution: 'node',
  jsx: 'react-jsx',
  esModuleInterop: true,
  resolveJsonModule: true,
});
process.env.TS_NODE_SKIP_PROJECT = process.env.TS_NODE_SKIP_PROJECT ?? '1';
process.env.TS_NODE_TRANSPILE_ONLY = process.env.TS_NODE_TRANSPILE_ONLY ?? '1';

require('ts-node/register');
require('tsconfig-paths/register');

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { PNG } = require('pngjs');

const APP_ROOT = path.resolve(__dirname, '..');
const DEFAULT_MATRIX_PATH = path.join(APP_ROOT, 'docs', 'avatar-js-parity-matrix.json');
const DEFAULT_OUT_DIR = path.join(APP_ROOT, 'artifacts', 'avatar-js-parity', 'js');
const DEFAULT_REPORT_PATH = path.join(APP_ROOT, 'artifacts', 'avatar-js-parity', 'js-report.json');
const DEFAULT_CONTACT_SHEET_PATH = path.join(
  APP_ROOT,
  'artifacts',
  'avatar-js-parity',
  'js-contact-sheet.html'
);
const DEFAULT_CONTACT_SHEET_PNG_PATH = path.join(
  APP_ROOT,
  'artifacts',
  'avatar-js-parity',
  'js-contact-sheet.png'
);
const DEFAULT_ATLAS_ROOT = path.join(APP_ROOT, 'assets', 'character', 'generated', 'spum');
const DEFAULT_PIXELS_PER_UNIT_RATIO = 0.25;
const CONTACT_SHEET_TILE_SIZE = 150;
const CONTACT_SHEET_CELL_WIDTH = 164;
const CONTACT_SHEET_ROW_HEIGHT = 176;
const CONTACT_SHEET_LEFT_LABEL_WIDTH = 168;
const CONTACT_SHEET_TOP_HEADER_HEIGHT = 58;
const CONTACT_SHEET_MARGIN = 18;
const CONTACT_SHEET_AVATAR_GAP = 30;

const { PNG: PngReader } = require('pngjs');
const { JsCharacterRuntime } = require('../src/features/character/runtime/JsCharacterRuntime');
const { buildSpumUnitySprites, getSpumSceneFrame } = require('../src/features/character/skia/spumUnitySprites');
const SPUM_RUNTIME_MANIFEST = require('../src/features/character/generated/spum-runtime-manifest.generated.json');
const SPUM_RUNTIME_ATLAS_MANIFEST = require('../src/features/character/generated/spum-runtime-atlases.generated.json');

function parseArgs(argv) {
  const options = {
    matrixPath: DEFAULT_MATRIX_PATH,
    outDir: DEFAULT_OUT_DIR,
    reportPath: DEFAULT_REPORT_PATH,
    contactSheetPath: DEFAULT_CONTACT_SHEET_PATH,
    contactSheetPngPath: DEFAULT_CONTACT_SHEET_PNG_PATH,
    atlasRoot: DEFAULT_ATLAS_ROOT,
    clean: false,
    help: false,
  };

  for (let index = 2; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--matrix') {
      options.matrixPath = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--out-dir') {
      options.outDir = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--report') {
      options.reportPath = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--contact-sheet') {
      options.contactSheetPath = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--contact-sheet-png') {
      options.contactSheetPngPath = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--atlas-root') {
      options.atlasRoot = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--clean') {
      options.clean = true;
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
  node ./tools/render-avatar-js-parity-frames.cjs [options]

Options:
  --matrix <path>       Parity matrix JSON. Default: docs/avatar-js-parity-matrix.json
  --out-dir <path>      JS candidate PNG output root. Default: artifacts/avatar-js-parity/js
  --report <path>       Render report JSON path. Default: artifacts/avatar-js-parity/js-report.json
  --contact-sheet <path> JS visual contact sheet HTML path.
  --contact-sheet-png <path> JS visual contact sheet PNG path.
  --atlas-root <path>   Generated atlas asset root. Default: assets/character/generated/spum
  --clean               Remove output directory before rendering.
`);
}

function readJsonFile(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function toFileHref(fromDir, filePath) {
  const relativePath = path.relative(fromDir, filePath).split(path.sep).join('/');
  return encodeURI(relativePath);
}

const FONT_5X7 = {
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ':': ['00000', '01100', '01100', '00000', '01100', '01100', '00000'],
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
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '10101', '01010'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
};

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

function fillRect(png, x, y, width, height, color) {
  for (let targetY = y; targetY < y + height; targetY += 1) {
    for (let targetX = x; targetX < x + width; targetX += 1) {
      putPixel(png, targetX, targetY, color);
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
  const normalized = String(text).toUpperCase();
  let cursorX = x;
  for (const char of normalized) {
    const glyph = FONT_5X7[char] ?? FONT_5X7[' '];
    for (let glyphY = 0; glyphY < glyph.length; glyphY += 1) {
      for (let glyphX = 0; glyphX < glyph[glyphY].length; glyphX += 1) {
        if (glyph[glyphY][glyphX] !== '1') {
          continue;
        }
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
    cursorX += 6 * scale;
  }
}

function drawCheckerboard(png, x, y, width, height) {
  const light = { r: 238, g: 241, b: 245, a: 255 };
  const dark = { r: 215, g: 221, b: 229, a: 255 };
  const size = 12;
  for (let targetY = y; targetY < y + height; targetY += 1) {
    for (let targetX = x; targetX < x + width; targetX += 1) {
      const checker = (Math.floor((targetX - x) / size) + Math.floor((targetY - y) / size)) % 2;
      putPixel(png, targetX, targetY, checker === 0 ? light : dark);
    }
  }
}

function validateMatrix(matrix) {
  const errors = [];
  if (!matrix || typeof matrix !== 'object') {
    errors.push('matrix must be an object');
  }
  if (matrix.schemaVersion !== 1) {
    errors.push('schemaVersion must be 1');
  }
  if (!Array.isArray(matrix.avatars) || matrix.avatars.length === 0) {
    errors.push('avatars must be a non-empty array');
  }
  if (!Array.isArray(matrix.motions) || matrix.motions.length === 0) {
    errors.push('motions must be a non-empty array');
  }
  if (!Array.isArray(matrix.normalizedTimes) || matrix.normalizedTimes.length === 0) {
    errors.push('normalizedTimes must be a non-empty array');
  }
  if (
    !matrix.renderConfig
    || !matrix.renderConfig.canvas
    || !Number.isFinite(matrix.renderConfig.canvas.width)
    || !Number.isFinite(matrix.renderConfig.canvas.height)
  ) {
    errors.push('renderConfig.canvas.width and height are required');
  }

  if (errors.length > 0) {
    throw new Error(`Invalid parity matrix:\n${errors.map((error) => `- ${error}`).join('\n')}`);
  }
}

function formatTimeKey(normalizedTime) {
  return `t${normalizedTime.toFixed(2)}`;
}

function buildFrameCases(matrix) {
  const cases = [];
  for (const avatar of matrix.avatars) {
    for (const motion of matrix.motions) {
      for (const normalizedTime of matrix.normalizedTimes) {
        const timeKey = formatTimeKey(normalizedTime);
        cases.push({
          id: `${avatar.id}:${motion}:${timeKey}`,
          avatar,
          motion,
          normalizedTime,
          timeKey,
          relativePath: path.join(avatar.id, motion, `${timeKey}.png`),
          renderConfig: matrix.renderConfig,
        });
      }
    }
  }
  return cases;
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

function createCanvas(width, height, backgroundColor) {
  const png = new PNG({ width, height });
  const color = parseHexColor(backgroundColor);
  for (let index = 0; index < png.data.length; index += 4) {
    png.data[index] = color.r;
    png.data[index + 1] = color.g;
    png.data[index + 2] = color.b;
    png.data[index + 3] = color.a;
  }
  return png;
}

function loadAtlas(atlasRoot, bundledPath, cache) {
  const atlasPath = path.join(atlasRoot, bundledPath);
  const cached = cache.get(atlasPath);
  if (cached) {
    return cached;
  }
  const atlas = PngReader.sync.read(fs.readFileSync(atlasPath));
  cache.set(atlasPath, atlas);
  return atlas;
}

function clampByte(value) {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function blendPixel(canvas, x, y, source) {
  if (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height || source.a <= 0) {
    return;
  }

  const targetIndex = (y * canvas.width + x) * 4;
  const sourceAlpha = source.a / 255;
  const inverseAlpha = 1 - sourceAlpha;
  canvas.data[targetIndex] = clampByte(source.r * sourceAlpha + canvas.data[targetIndex] * inverseAlpha);
  canvas.data[targetIndex + 1] = clampByte(source.g * sourceAlpha + canvas.data[targetIndex + 1] * inverseAlpha);
  canvas.data[targetIndex + 2] = clampByte(source.b * sourceAlpha + canvas.data[targetIndex + 2] * inverseAlpha);
  canvas.data[targetIndex + 3] = clampByte(source.a + canvas.data[targetIndex + 3] * inverseAlpha);
}

function readSourcePixel(atlas, x, y, tint) {
  if (x < 0 || y < 0 || x >= atlas.width || y >= atlas.height) {
    return { r: 0, g: 0, b: 0, a: 0 };
  }

  const index = (y * atlas.width + x) * 4;
  const r = atlas.data[index];
  const g = atlas.data[index + 1];
  const b = atlas.data[index + 2];
  const a = atlas.data[index + 3];
  if (!tint) {
    return { r, g, b, a };
  }

  return {
    r: (r * tint.r) / 255,
    g: (g * tint.g) / 255,
    b: (b * tint.b) / 255,
    a: (a * tint.a) / 255,
  };
}

function transformPoint(matrix, x, y) {
  return {
    x: matrix[0] * x + matrix[1] * y + matrix[2],
    y: matrix[3] * x + matrix[4] * y + matrix[5],
  };
}

function getSpriteBounds(sprite) {
  const { x, y, width, height } = sprite.clipRect;
  const points = [
    transformPoint(sprite.matrix, x, y),
    transformPoint(sprite.matrix, x + width, y),
    transformPoint(sprite.matrix, x, y + height),
    transformPoint(sprite.matrix, x + width, y + height),
  ];
  return {
    minX: Math.floor(Math.min(...points.map((point) => point.x))),
    minY: Math.floor(Math.min(...points.map((point) => point.y))),
    maxX: Math.ceil(Math.max(...points.map((point) => point.x))),
    maxY: Math.ceil(Math.max(...points.map((point) => point.y))),
  };
}

function rotateSprite(sprite, rotation, origin) {
  const radians = rotation * Math.PI / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const [a, c, e, b, d, f] = sprite.matrix;
  return {
    ...sprite,
    matrix: [
      cos * a - sin * b, cos * c - sin * d,
      cos * (e - origin.x) - sin * (f - origin.y) + origin.x,
      sin * a + cos * b, sin * c + cos * d,
      sin * (e - origin.x) + cos * (f - origin.y) + origin.y,
      0, 0, 1,
    ],
  };
}

function drawSprite(canvas, sprite, atlasRoot, atlasCache) {
  const atlas = loadAtlas(atlasRoot, sprite.bundledPath, atlasCache);
  const [a, c, e, b, d, f] = sprite.matrix;
  const determinant = a * d - b * c;
  if (Math.abs(determinant) < 1e-12) {
    return;
  }
  const rect = sprite.clipRect;
  const tint = sprite.color ? {
    r: Math.round(sprite.color.r * 255),
    g: Math.round(sprite.color.g * 255),
    b: Math.round(sprite.color.b * 255),
    a: sprite.color.a * 255,
  } : null;
  const bounds = getSpriteBounds(sprite);

  for (let y = Math.max(0, bounds.minY); y <= Math.min(canvas.height - 1, bounds.maxY); y += 1) {
    for (let x = Math.max(0, bounds.minX); x <= Math.min(canvas.width - 1, bounds.maxX); x += 1) {
      const dx = x + 0.5 - e;
      const dy = y + 0.5 - f;
      const u = (d * dx - c * dy) / determinant;
      const v = (-b * dx + a * dy) / determinant;
      if (u < rect.x || v < rect.y || u >= rect.x + rect.width || v >= rect.y + rect.height) {
        continue;
      }
      const pixel = readSourcePixel(atlas, Math.floor(u), Math.floor(v), tint);
      blendPixel(canvas, x, y, pixel);
    }
  }
}

function colorDistance(pixel, color) {
  return Math.max(
    Math.abs(pixel.r - color.r),
    Math.abs(pixel.g - color.g),
    Math.abs(pixel.b - color.b),
    Math.abs(pixel.a - color.a)
  );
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

function findContentBounds(png, backgroundColor, padding = 12) {
  const background = parseHexColor(backgroundColor);
  let minX = png.width;
  let minY = png.height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < png.height; y += 1) {
    for (let x = 0; x < png.width; x += 1) {
      const pixel = getPixel(png, x, y);
      if (pixel.a > 0 && colorDistance(pixel, background) > 10) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return { x: 0, y: 0, width: png.width, height: png.height };
  }

  minX = Math.max(0, minX - padding);
  minY = Math.max(0, minY - padding);
  maxX = Math.min(png.width - 1, maxX + padding);
  maxY = Math.min(png.height - 1, maxY + padding);
  return {
    x: minX,
    y: minY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
  };
}

function drawCroppedImage(canvas, image, bounds, x, y, maxWidth, maxHeight) {
  const scale = Math.min(maxWidth / bounds.width, maxHeight / bounds.height);
  const drawWidth = Math.max(1, Math.floor(bounds.width * scale));
  const drawHeight = Math.max(1, Math.floor(bounds.height * scale));
  const offsetX = x + Math.floor((maxWidth - drawWidth) / 2);
  const offsetY = y + Math.floor((maxHeight - drawHeight) / 2);

  for (let targetY = 0; targetY < drawHeight; targetY += 1) {
    for (let targetX = 0; targetX < drawWidth; targetX += 1) {
      const sourceX = bounds.x + Math.min(bounds.width - 1, Math.floor(targetX / scale));
      const sourceY = bounds.y + Math.min(bounds.height - 1, Math.floor(targetY / scale));
      putPixel(canvas, offsetX + targetX, offsetY + targetY, getPixel(image, sourceX, sourceY));
    }
  }
}

function toItemPayload(item) {
  return {
    id: item.id,
    itemType: item.itemType,
    name: item.name,
    unityFilePath: item.unityFilePath,
    filePath: item.filePath,
    point: item.point ?? 0,
    createdAt: item.createdAt ?? '2026-07-02T00:00:00.000Z',
  };
}

async function buildScene(frameCase) {
  const { renderConfig } = frameCase;
  const runtime = new JsCharacterRuntime({
    spumManifest: SPUM_RUNTIME_MANIFEST,
    spumAtlasManifest: SPUM_RUNTIME_ATLAS_MANIFEST,
  });

  await runtime.syncAvatar(
    (frameCase.avatar.items ?? []).map(toItemPayload),
    frameCase.avatar.hairColor ?? undefined
  );
  await runtime.setCharacterMotion(frameCase.motion);
  await runtime.setAnimationNormalizedTime(frameCase.normalizedTime);
  await runtime.setCharacterPosition(renderConfig.position.x, renderConfig.position.y);
  await runtime.setCharacterScale(renderConfig.scale);
  await runtime.setCharacterRotation(renderConfig.rotation);
  await runtime.setCharacterVisible(true);

  const renderLayers = runtime.getCurrentRenderLayers();
  if (!renderLayers) {
    throw new Error(`No render layers for ${frameCase.id}`);
  }

  const width = renderConfig.canvas.width;
  const height = renderConfig.canvas.height;
  const runtimeState = runtime.getState();
  const sceneFrame = getSpumSceneFrame(width, height);
  const origin = {
    x: sceneFrame.x + sceneFrame.side * runtimeState.transform.x,
    y: sceneFrame.y + sceneFrame.side * runtimeState.transform.y,
  };
  const layersByKey = new Map(renderLayers.layers.map((layer) => [layer.key, layer]));
  const sprites = buildSpumUnitySprites({
    runtime,
    manifest: SPUM_RUNTIME_MANIFEST,
    canvasSize: { width, height },
  }).map((sprite) => {
    const rotated = rotateSprite(sprite, runtimeState.transform.rotation, origin);
    const layer = layersByKey.get(sprite.key);
    const bounds = getSpriteBounds(rotated);
    return {
      ...layer,
      ...rotated,
      sourceRect: sprite.clipRect,
      canvasAnchor: transformPoint(rotated.matrix,
        sprite.clipRect.x + layer.pivot.x * sprite.clipRect.width,
        sprite.clipRect.y + (1 - layer.pivot.y) * sprite.clipRect.height),
      destinationRect: {
        x: bounds.minX, y: bounds.minY,
        width: bounds.maxX - bounds.minX, height: bounds.maxY - bounds.minY,
      },
    };
  });
  return {
    runtimeState,
    scene: {
      ...renderLayers,
      sprites,
      origin,
      pixelsPerUnit: Math.min(width, height) * DEFAULT_PIXELS_PER_UNIT_RATIO * runtimeState.transform.scale,
      missingSceneGeometry: renderLayers.layers
        .filter((layer) => !sprites.some((sprite) => sprite.key === layer.key))
        .map((layer) => layer.path),
    },
  };
}

function toRequestedAvatarPart(item) {
  return {
    itemId: item.id,
    itemName: item.name,
    part: item.itemType?.name ?? 'Unknown',
  };
}

function getSpriteSourceRect(sprite) {
  return sprite.sourceRect ?? {
    x: 0,
    y: 0,
    width: sprite.sourceSize.width,
    height: sprite.sourceSize.height,
  };
}

function appendUnique(list, value) {
  if (value === undefined || value === null || list.includes(value)) {
    return;
  }
  list.push(value);
}

function buildRenderedAvatarParts(sprites) {
  const partsByName = new Map();
  for (const sprite of sprites) {
    const avatarSprite = sprite.avatarSprite;
    if (!avatarSprite?.part) {
      continue;
    }

    const entry = partsByName.get(avatarSprite.part) ?? {
      part: avatarSprite.part,
      itemIds: [],
      itemNames: [],
      spriteCount: 0,
      tintColors: [],
    };
    appendUnique(entry.itemIds, avatarSprite.itemId);
    appendUnique(entry.itemNames, avatarSprite.itemName);
    appendUnique(entry.tintColors, sprite.tintColor);
    entry.spriteCount += 1;
    partsByName.set(avatarSprite.part, entry);
  }

  return Array.from(partsByName.values());
}

function buildPoseSignature(sprites) {
  const posePayload = sprites.map((sprite) => ({
    key: sprite.key,
    path: sprite.path,
    sortingOrder: sprite.sortingOrder,
    sourceRect: getSpriteSourceRect(sprite),
    canvasAnchor: sprite.canvasAnchor,
    destinationRect: sprite.destinationRect,
    pivot: sprite.pivot,
    rotationDegrees: sprite.rotationDegrees,
    flipX: sprite.flipX,
    flipY: sprite.flipY,
    tintColor: sprite.tintColor ?? null,
    avatarSprite: sprite.avatarSprite ?? null,
    matrix: sprite.matrix,
    color: sprite.color,
  }));

  return crypto
    .createHash('sha1')
    .update(JSON.stringify(posePayload))
    .digest('hex');
}

function buildFrameParityMetadata(frameCase, scene, runtimeState = {}) {
  const sprites = scene.sprites.map((sprite, index) => ({
    index,
    key: sprite.key,
    path: sprite.path,
    name: sprite.name,
    sortingOrder: sprite.sortingOrder,
    bundledPath: sprite.bundledPath,
    sourceRect: getSpriteSourceRect(sprite),
    sourceSize: sprite.sourceSize,
    canvasAnchor: sprite.canvasAnchor,
    destinationRect: sprite.destinationRect,
    pivot: sprite.pivot,
    rotationDegrees: sprite.rotationDegrees,
    flipX: sprite.flipX,
    flipY: sprite.flipY,
    ...(sprite.matrix ? { matrix: sprite.matrix, color: sprite.color } : {}),
    ...(sprite.tintColor ? { tintColor: sprite.tintColor } : {}),
    ...(sprite.avatarSprite ? { avatarSprite: sprite.avatarSprite } : {}),
  }));
  const requestedAvatarParts = (frameCase.avatar.items ?? []).map(toRequestedAvatarPart);
  const renderedAvatarParts = buildRenderedAvatarParts(scene.sprites);
  const requestedHairColor = frameCase.avatar.hairColor ?? null;
  const renderedHairTints = [];

  for (const sprite of scene.sprites) {
    if (sprite.avatarSprite?.part === 'Hair') {
      appendUnique(renderedHairTints, sprite.tintColor);
    }
  }

  return {
    poseSignature: buildPoseSignature(scene.sprites),
    yAxis: 'unity-y-up-canvas-y-down',
    renderer: 'SpumUnityCharacterSurface-affine',
    renderConfig: frameCase.renderConfig,
    runtimeTransform: runtimeState.transform ?? null,
    origin: scene.origin,
    pixelsPerUnit: scene.pixelsPerUnit,
    requestedAvatarParts,
    renderedAvatarParts,
    hairTint: {
      requested: requestedHairColor,
      rendered: renderedHairTints,
      matched: !requestedHairColor || renderedHairTints.includes(requestedHairColor),
    },
    drawOrder: sprites.map((sprite) => ({
      index: sprite.index,
      key: sprite.key,
      path: sprite.path,
      name: sprite.name,
      sortingOrder: sprite.sortingOrder,
      bundledPath: sprite.bundledPath,
      ...(sprite.avatarSprite
        ? {
            avatarPart: sprite.avatarSprite.part,
            itemId: sprite.avatarSprite.itemId,
            itemName: sprite.avatarSprite.itemName,
          }
        : {}),
    })),
    sprites,
  };
}

async function renderFrame(frameCase, options, atlasCache) {
  const { scene, runtimeState } = await buildScene(frameCase);
  const { width, height } = frameCase.renderConfig.canvas;
  const canvas = createCanvas(width, height, frameCase.renderConfig.backgroundColor);
  for (const sprite of scene.sprites) {
    drawSprite(canvas, sprite, options.atlasRoot, atlasCache);
  }

  const outPath = path.join(options.outDir, frameCase.relativePath);
  ensureDir(path.dirname(outPath));
  fs.writeFileSync(outPath, PNG.sync.write(canvas));

  return {
    id: frameCase.id,
    relativePath: frameCase.relativePath,
    outputPath: outPath,
    avatarId: frameCase.avatar.id,
    motion: frameCase.motion,
    normalizedTime: frameCase.normalizedTime,
    spriteCount: scene.sprites.length,
    skipped: scene.skipped,
    missingAssets: scene.missingAssets,
    missingGeometry: scene.missingGeometry,
    missingSceneGeometry: scene.missingSceneGeometry,
    parityMetadata: buildFrameParityMetadata(frameCase, scene, runtimeState),
  };
}

async function renderAll(matrix, frameCases, options) {
  if (options.clean) {
    fs.rmSync(options.outDir, { recursive: true, force: true });
  }
  ensureDir(options.outDir);
  ensureDir(path.dirname(options.reportPath));

  const atlasCache = new Map();
  const frames = [];
  for (const frameCase of frameCases) {
    frames.push(await renderFrame(frameCase, options, atlasCache));
  }

  const report = {
    generatedAt: new Date().toISOString(),
    matrixPath: options.matrixPath,
    outDir: options.outDir,
    atlasRoot: options.atlasRoot,
    contactSheets: {
      html: options.contactSheetPath,
      png: options.contactSheetPngPath,
      avatarPngs: matrix.avatars.map((avatar) => avatarContactSheetPath(options, avatar.id)),
    },
    renderConfig: matrix.renderConfig,
    frameCount: frames.length,
    frames,
  };
  fs.writeFileSync(options.reportPath, `${JSON.stringify(report, null, 2)}\n`);
  writeContactSheetHtml(report, matrix, options);
  writeContactSheetPng(report, matrix, options);
  return report;
}

function avatarContactSheetPath(options, avatarId) {
  const parsed = path.parse(options.contactSheetPngPath);
  return path.join(parsed.dir, `${parsed.name}-${avatarId}${parsed.ext}`);
}

function writeContactSheetHtml(report, matrix, options) {
  ensureDir(path.dirname(options.contactSheetPath));
  const contactSheetDir = path.dirname(options.contactSheetPath);
  const framesByKey = new Map(report.frames.map((frame) => [frame.id, frame]));
  const rows = [];

  for (const avatar of matrix.avatars) {
    for (const motion of matrix.motions) {
      const cells = matrix.normalizedTimes.map((normalizedTime) => {
        const timeKey = formatTimeKey(normalizedTime);
        const frame = framesByKey.get(`${avatar.id}:${motion}:${timeKey}`);
        if (!frame) {
          return `<td class="missing">missing</td>`;
        }

        return `
          <td>
            <img src="${toFileHref(contactSheetDir, frame.outputPath)}" alt="${escapeHtml(frame.id)}" />
          </td>
        `;
      }).join('\n');

      rows.push(`
        <tr>
          <th scope="row">
            <span>${escapeHtml(avatar.label ?? avatar.id)}</span>
            <strong>${escapeHtml(motion)}</strong>
          </th>
          ${cells}
        </tr>
      `);
    }
  }

  const timeHeaders = matrix.normalizedTimes
    .map((normalizedTime) => `<th scope="col">${escapeHtml(formatTimeKey(normalizedTime))}</th>`)
    .join('\n');
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Avatar JS Candidate Frames</title>
  <style>
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      color: #202124;
      background: #f6f7f9;
    }
    header {
      padding: 24px;
      background: #ffffff;
      border-bottom: 1px solid #d8dde6;
      position: sticky;
      top: 0;
      z-index: 1;
    }
    h1, p {
      margin: 0;
    }
    header p {
      margin-top: 6px;
      color: #5f6673;
    }
    main {
      padding: 16px;
      overflow-x: auto;
    }
    table {
      border-collapse: collapse;
      background: #ffffff;
      border: 1px solid #d8dde6;
    }
    th, td {
      border: 1px solid #eceff3;
      padding: 8px;
      vertical-align: middle;
    }
    thead th {
      color: #5f6673;
      font-size: 13px;
      background: #fbfcfd;
    }
    tbody th {
      min-width: 170px;
      text-align: left;
      background: #fbfcfd;
    }
    tbody th span {
      display: block;
      color: #5f6673;
      font-size: 12px;
      font-weight: 500;
    }
    tbody th strong {
      display: block;
      margin-top: 4px;
      font-size: 15px;
    }
    img {
      display: block;
      width: 128px;
      height: 128px;
      object-fit: contain;
      image-rendering: pixelated;
      background: #ffffff;
    }
    .missing {
      min-width: 128px;
      height: 128px;
      color: #d93025;
      background: #fff4f2;
      font-size: 13px;
      font-weight: 600;
      text-align: center;
    }
  </style>
</head>
<body>
  <header>
    <h1>Avatar JS Candidate Frames</h1>
    <p>${report.frameCount} frames generated at ${escapeHtml(report.generatedAt)}</p>
  </header>
  <main>
    <table>
      <thead>
        <tr>
          <th scope="col">Avatar / motion</th>
          ${timeHeaders}
        </tr>
      </thead>
      <tbody>
        ${rows.join('\n')}
      </tbody>
    </table>
  </main>
</body>
</html>
`;

  fs.writeFileSync(options.contactSheetPath, html);
}

function createContactSheetCanvas(columnCount, rowCount, avatarGroupCount) {
  const width =
    CONTACT_SHEET_MARGIN * 2
    + CONTACT_SHEET_LEFT_LABEL_WIDTH
    + columnCount * CONTACT_SHEET_CELL_WIDTH;
  const height =
    CONTACT_SHEET_MARGIN * 2
    + CONTACT_SHEET_TOP_HEADER_HEIGHT
    + rowCount * CONTACT_SHEET_ROW_HEIGHT
    + Math.max(0, avatarGroupCount - 1) * CONTACT_SHEET_AVATAR_GAP;
  return createCanvas(width, height, '#F3F5F8');
}

function drawContactSheetHeaders(canvas, matrix) {
  const ink = { r: 34, g: 39, b: 46, a: 255 };
  const subtle = { r: 99, g: 110, b: 123, a: 255 };
  drawText(canvas, 'JS AVATAR FRAMES', CONTACT_SHEET_MARGIN, 12, ink, 2);
  for (let index = 0; index < matrix.normalizedTimes.length; index += 1) {
    const x =
      CONTACT_SHEET_MARGIN
      + CONTACT_SHEET_LEFT_LABEL_WIDTH
      + index * CONTACT_SHEET_CELL_WIDTH
      + 24;
    drawText(canvas, formatTimeKey(matrix.normalizedTimes[index]), x, 36, subtle, 2);
  }
}

function drawContactSheetFrame(canvas, frame, frameCase, matrix, targetX, targetY) {
  const tileColor = { r: 255, g: 255, b: 255, a: 255 };
  const borderColor = { r: 174, g: 184, b: 197, a: 255 };
  fillRect(
    canvas,
    targetX - 5,
    targetY - 5,
    CONTACT_SHEET_TILE_SIZE + 10,
    CONTACT_SHEET_TILE_SIZE + 10,
    tileColor
  );
  drawCheckerboard(canvas, targetX, targetY, CONTACT_SHEET_TILE_SIZE, CONTACT_SHEET_TILE_SIZE);

  if (!frame || !fs.existsSync(frame.outputPath)) {
    drawText(canvas, 'MISSING', targetX + 26, targetY + 62, { r: 185, g: 28, b: 28, a: 255 }, 2);
    strokeRect(canvas, targetX - 5, targetY - 5, CONTACT_SHEET_TILE_SIZE + 10, CONTACT_SHEET_TILE_SIZE + 10, borderColor);
    return;
  }

  const image = PNG.sync.read(fs.readFileSync(frame.outputPath));
  const bounds = findContentBounds(image, frameCase.renderConfig.backgroundColor);
  drawCroppedImage(canvas, image, bounds, targetX, targetY, CONTACT_SHEET_TILE_SIZE, CONTACT_SHEET_TILE_SIZE);
  strokeRect(canvas, targetX - 5, targetY - 5, CONTACT_SHEET_TILE_SIZE + 10, CONTACT_SHEET_TILE_SIZE + 10, borderColor);
}

function writeSingleContactSheetPng(outputPath, report, matrix, avatars) {
  ensureDir(path.dirname(outputPath));
  const framesByKey = new Map(report.frames.map((frame) => [frame.id, frame]));
  const rowCount = avatars.length * matrix.motions.length;
  const canvas = createContactSheetCanvas(matrix.normalizedTimes.length, rowCount, avatars.length);
  const ink = { r: 34, g: 39, b: 46, a: 255 };
  const muted = { r: 83, g: 95, b: 109, a: 255 };

  drawContactSheetHeaders(canvas, matrix);

  let rowIndex = 0;
  for (let avatarIndex = 0; avatarIndex < avatars.length; avatarIndex += 1) {
    const avatar = avatars[avatarIndex];
    const groupTop =
      CONTACT_SHEET_MARGIN
      + CONTACT_SHEET_TOP_HEADER_HEIGHT
      + rowIndex * CONTACT_SHEET_ROW_HEIGHT
      + avatarIndex * CONTACT_SHEET_AVATAR_GAP;

    drawText(canvas, avatar.id, CONTACT_SHEET_MARGIN, groupTop + 4, ink, 2);

    for (let motionIndex = 0; motionIndex < matrix.motions.length; motionIndex += 1) {
      const motion = matrix.motions[motionIndex];
      const rowY = groupTop + motionIndex * CONTACT_SHEET_ROW_HEIGHT + 24;
      drawText(canvas, motion, CONTACT_SHEET_MARGIN, rowY + 58, muted, 2);

      for (let timeIndex = 0; timeIndex < matrix.normalizedTimes.length; timeIndex += 1) {
        const normalizedTime = matrix.normalizedTimes[timeIndex];
        const timeKey = formatTimeKey(normalizedTime);
        const id = `${avatar.id}:${motion}:${timeKey}`;
        const frame = framesByKey.get(id);
        const frameCase = {
          avatar,
          motion,
          normalizedTime,
          timeKey,
          renderConfig: matrix.renderConfig,
        };
        const targetX =
          CONTACT_SHEET_MARGIN
          + CONTACT_SHEET_LEFT_LABEL_WIDTH
          + timeIndex * CONTACT_SHEET_CELL_WIDTH;
        drawContactSheetFrame(canvas, frame, frameCase, matrix, targetX, rowY);
      }
    }

    rowIndex += matrix.motions.length;
  }

  fs.writeFileSync(outputPath, PNG.sync.write(canvas));
}

function writeContactSheetPng(report, matrix, options) {
  writeSingleContactSheetPng(options.contactSheetPngPath, report, matrix, matrix.avatars);
  for (const avatar of matrix.avatars) {
    writeSingleContactSheetPng(avatarContactSheetPath(options, avatar.id), report, matrix, [avatar]);
  }
}

async function main() {
  const options = parseArgs(process.argv);
  if (options.help) {
    printHelp();
    return;
  }

  const matrix = readJsonFile(options.matrixPath);
  validateMatrix(matrix);
  const frameCases = buildFrameCases(matrix);
  const report = await renderAll(matrix, frameCases, options);
  console.log(`[avatar-parity-js] rendered=${report.frameCount}`);
  console.log(`[avatar-parity-js] out-dir=${options.outDir}`);
  console.log(`[avatar-parity-js] report=${options.reportPath}`);
  console.log(`[avatar-parity-js] contact-sheet=${options.contactSheetPath}`);
  console.log(`[avatar-parity-js] contact-sheet-png=${options.contactSheetPngPath}`);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`[avatar-parity-js] ${error.message}`);
    process.exit(1);
  });
}

module.exports = {
  buildFrameParityMetadata,
  drawSprite,
  renderFrame,
  parseArgs,
};
