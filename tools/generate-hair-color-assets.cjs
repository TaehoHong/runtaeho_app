#!/usr/bin/env node

// The catalog and the loading placeholder share the renderer's first idle frame.
const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');
const sheet = require('../src/features/character/generated/sprout.generated.json');
const root = path.resolve(__dirname, '..');
const atlas = PNG.sync.read(
  fs.readFileSync(path.join(root, 'assets/character/generated/spum/sprout.png')),
);
const verify = process.argv.includes('--verify');
const colorIds = sheet.fx.map((_, index) => index + 1);

function output(file, bytes) {
  const target = path.join(root, file);
  if (verify) {
    if (!fs.readFileSync(target).equals(bytes)) throw Error('Stale ' + file);
    return;
  }
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, bytes);
}

// Upscale by an integer before React Native resizes the small PNGs for high DPI displays.
function preview(file, cells, size, scale = Math.ceil(180 / size)) {
  const image = new PNG({ width: size * scale, height: size * scale });
  for (const [tile, left, top] of cells) {
    const [x, y, w, h] = sheet.rects[tile];
    for (let v = 0; v < h; v++)
      for (let u = 0; u < w; u++) {
        const start = 4 * ((y + v) * atlas.width + x + u);
        if (!atlas.data[start + 3]) continue;
        const rgba = atlas.data.subarray(start, start + 4);
        for (let dy = 0; dy < scale; dy++) {
          const offset = 4 * (((top + v) * scale + dy) * image.width + (left + u) * scale);
          image.data.fill(rgba, offset, offset + 4 * scale);
        }
      }
  }
  output(file, PNG.sync.write(image));
}

function card(file, [tile]) {
  const [, , w, h] = sheet.rects[tile];
  const size = Math.max(w, h);
  preview(file, [[tile, Math.floor((size - w) / 2), Math.floor((size - h) / 2)]], size);
}

function hairMap() {
  const fileKeys = [...sheet.items.Hair].sort((a, b) => a.localeCompare(b));
  const lines = [];
  lines.push('/**');
  lines.push(' * AUTO-GENERATED FILE. DO NOT EDIT MANUALLY.');
  lines.push(' * Run: npm run assets:generate-hair-colors');
  lines.push(' */');
  lines.push('');
  lines.push(
    'export const HAIR_COLOR_IMAGES: Readonly<Record<number, Readonly<Record<string, number>>>> = {',
  );

  for (const color of colorIds) {
    lines.push(`  ${color}: {`);
    for (const key of fileKeys) {
      lines.push(`    '${key}': require('#/assets/items/Hair/${color}/${key}.png'),`);
    }
    lines.push('  },');
  }

  lines.push('};');
  lines.push('');
  lines.push(`export const HAIR_COLOR_IDS = [${colorIds.join(', ')}] as const;`);
  lines.push('');
  lines.push('export type HairColorImageName = keyof typeof HAIR_COLOR_IMAGES[1];');
  lines.push('');

  output(
    'src/shared/constants/generated/hairColorImages.generated.ts',
    Buffer.from(lines.join('\n') + '\n'),
  );
}

const { Hair, Cloth, Pant, Shoe } = sheet.items;
Hair.forEach((key, i) =>
  colorIds.forEach((id) =>
    card('assets/items/Hair/' + id + '/' + key + '.png', sheet.hair[i][id - 1][0]),
  ),
);
Cloth.forEach((key, i) => card('assets/items/Sprout/' + key + '.png', sheet.cloth[i][0]));
Pant.forEach((key, i) => card('assets/items/Sprout/' + key + '.png', sheet.pant[i][0]));
Shoe.forEach((key, i) => card('assets/items/Sprout/' + key + '.png', sheet.shoe[i][0]));
hairMap();
const starter = [
  sheet.body[0],
  sheet.pant[Pant.indexOf('New_Pant_02')][0],
  sheet.shoe[Shoe.indexOf('New_Shoe_02')][0],
  sheet.cloth[Cloth.indexOf('New_Cloth_10')][0],
  sheet.face[0],
  sheet.hair[Hair.indexOf('Normal_Hair9')][0][0],
];
['', '@2x', '@3x'].forEach((suffix, i) =>
  preview('assets/images/icons/pixel-avatar' + suffix + '.png', starter, 56, 2 * (i + 1)),
);
preview('assets/images/default-profile-image.png', starter, 56, 8);
console.log(
  (verify ? 'Verified' : 'Generated') +
    ' ' +
    (Hair.length * colorIds.length + Cloth.length + Pant.length + Shoe.length) +
    ' item images and loading avatar.',
);
