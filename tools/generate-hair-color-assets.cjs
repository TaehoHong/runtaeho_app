#!/usr/bin/env node

/* eslint-disable no-console */

const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');

const ROOT_DIR = path.resolve(__dirname, '..');
const HAIR_DIR = path.join(ROOT_DIR, 'assets', 'items', 'Hair');
const GENERATED_TS_PATH = path.join(
  ROOT_DIR,
  'src',
  'shared',
  'constants',
  'generated',
  'hairColorImages.generated.ts'
);

const palette = require('../src/features/avatar/models/hairPalette.json');
const HAIR_COLORS = Object.entries(palette).map(([id, color]) => ({
  id: Number(id),
  hex: color.tint ?? color.hex,
}));

function parseHexToRgb(hex) {
  const normalized = hex.trim().replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) {
    throw new Error(`Invalid hex color: ${hex}`);
  }

  return {
    r: Number.parseInt(normalized.slice(0, 2), 16),
    g: Number.parseInt(normalized.slice(2, 4), 16),
    b: Number.parseInt(normalized.slice(4, 6), 16),
  };
}

function getSourceHairFiles() {
  return fs
    .readdirSync(HAIR_DIR, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.png'))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));
}

function colorizePng(buffer, rgb) {
  const png = PNG.sync.read(buffer);
  const out = new PNG({ width: png.width, height: png.height });

  for (let i = 0; i < png.data.length; i += 4) {
    out.data[i] = Math.round((png.data[i] * rgb.r) / 255);
    out.data[i + 1] = Math.round((png.data[i + 1] * rgb.g) / 255);
    out.data[i + 2] = Math.round((png.data[i + 2] * rgb.b) / 255);
    out.data[i + 3] = png.data[i + 3];
  }

  return out;
}

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function generateImages(verifyOnly) {
  const sourceFiles = getSourceHairFiles();
  const manifest = require('../src/features/character/generated/spum-runtime-manifest.generated.json');
  const hair = manifest.prefabs[0].nodes.find(
    (node) => node.spriteRenderer?.matching?.partType === 'Hair'
  ).spriteRenderer;
  const defaultHair = manifest.itemSprites.find((item) => item.guid === hair.sprite?.guid);
  const defaultFile = defaultHair ? defaultHair.name + '.png' : null;
  const defaultRgb = {
    r: Math.round(hair.color.r * 255),
    g: Math.round(hair.color.g * 255),
    b: Math.round(hair.color.b * 255),
  };
  if (sourceFiles.length === 0) {
    throw new Error(`No source hair png files found in ${HAIR_DIR}`);
  }

  for (const color of HAIR_COLORS) {
    const colorRgb = parseHexToRgb(color.hex);
    const outputDir = path.join(HAIR_DIR, String(color.id));
    if (!verifyOnly) ensureDir(outputDir);

    for (const fileName of sourceFiles) {
      const inputPath = path.join(HAIR_DIR, fileName);
      const outputPath = path.join(outputDir, fileName);
      const sourceBuffer = fs.readFileSync(inputPath);
      const tint = color.id === 1 && fileName === defaultFile ? defaultRgb : colorRgb;
      const expected = colorizePng(sourceBuffer, tint);
      if (verifyOnly) {
        const current = PNG.sync.read(fs.readFileSync(outputPath));
        if (current.width !== expected.width || current.height !== expected.height ||
            !current.data.equals(expected.data)) {
          throw new Error(`Stale hair card: ${outputPath}`);
        }
      } else {
        fs.writeFileSync(outputPath, PNG.sync.write(expected));
      }
    }
  }

  return sourceFiles;
}

function buildGeneratedTs(sourceFiles) {

  const fileKeys = sourceFiles.map((fileName) => fileName.replace(/\.png$/i, ''));

  const lines = [];
  lines.push('/**');
  lines.push(' * AUTO-GENERATED FILE. DO NOT EDIT MANUALLY.');
  lines.push(' * Run: npm run assets:generate-hair-colors');
  lines.push(' */');
  lines.push('');
  lines.push(
    'export const HAIR_COLOR_IMAGES: Readonly<Record<number, Readonly<Record<string, number>>>> = {'
  );

  for (const color of HAIR_COLORS) {
    lines.push(`  ${color.id}: {`);
    for (const key of fileKeys) {
      lines.push(`    '${key}': require('#/assets/items/Hair/${color.id}/${key}.png'),`);
    }
    lines.push('  },');
  }

  lines.push('};');
  lines.push('');
  lines.push(`export const HAIR_COLOR_IDS = [${HAIR_COLORS.map((color) => color.id).join(', ')}] as const;`);
  lines.push('');
  lines.push("export type HairColorImageName = keyof typeof HAIR_COLOR_IMAGES[1];");
  lines.push('');

  return `${lines.join('\n')}\n`;
}

function main() {
  const verifyOnly = process.argv.includes('--verify');
  const sourceFiles = generateImages(verifyOnly);
  const map = buildGeneratedTs(sourceFiles);
  if (verifyOnly) {
    if (fs.readFileSync(GENERATED_TS_PATH, 'utf8') !== map) {
      throw new Error(`Stale hair card map: ${GENERATED_TS_PATH}`);
    }
  } else {
    ensureDir(path.dirname(GENERATED_TS_PATH));
    fs.writeFileSync(GENERATED_TS_PATH, map);
  }
  console.log(`[hair] ok: source=${sourceFiles.length}, generated=${sourceFiles.length * HAIR_COLORS.length}`);
}

main();
