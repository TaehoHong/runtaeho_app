#!/usr/bin/env node
// Full-body C launcher and independent B splash artwork.
const fs = require('node:fs');
const path = require('node:path');
const { PNG } = require('pngjs');
const root = path.resolve(__dirname, '../..');
const read = (file) => PNG.sync.read(fs.readFileSync(path.join(root, file)));
const verify = process.argv.includes('--verify');
const ios = 'ios/app/Images.xcassets/';
const res = 'android/app/src/main/res/';
const green = [89, 236, 58, 255];
const canvas = (width, height = width) => new PNG({ width, height });
let count = 0;

function save(file, image, opaque = false) {
  const dest = path.join(root, file);
  const bytes = PNG.sync.write(image, { colorType: opaque ? 2 : 6 });
  if (verify) {
    if (!fs.readFileSync(dest).equals(bytes)) throw Error('Stale ' + file);
  } else {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, bytes);
  }
  count++;
}

// Sample the centre of each destination pixel, preserving hard edges.
function place(dst, src, left, top, width, height = width, tint) {
  for (let y = Math.max(0, top); y < Math.min(top + height, dst.height); y++) {
    const v = Math.floor(((y - top + 0.5) * src.height) / height);
    for (let x = Math.max(0, left); x < Math.min(left + width, dst.width); x++) {
      const u = Math.floor(((x - left + 0.5) * src.width) / width);
      const a = 4 * (v * src.width + u);
      const b = 4 * (y * dst.width + x);
      const alpha = src.data[a + 3] / 255;
      if (!alpha) continue;
      for (let i = 0; i < 3; i++) {
        const c = tint ? tint[i] : src.data[a + i];
        dst.data[b + i] = Math.round(c * alpha + dst.data[b + i] * (1 - alpha));
      }
      dst.data[b + 3] = 255;
    }
  }
}

// Compose the same stride and independently equipped starter items as the C preview.
const draw = require('./draw.cjs');
const { Cloth, Pant } = require('./items.json');
const athlete = canvas(56);
const outfit = {
  body: null,
  pant: Pant.New_Pant_02,
  shoe: require('./shoes.json').New_Shoe_02,
  cloth: Cloth.New_Cloth_10,
  face: null,
  hair: require('./hair.json').Normal_Hair9,
};
for (const [part, item] of Object.entries(outfit)) {
  draw(part, item, 0, 'icon', 4).forEach((rgba, i) => {
    if (rgba) athlete.data.writeUInt32BE(rgba, i * 4);
  });
}

// The original Android launch artwork is the 56px runner at 640px, offset (-18, -40).
const launch = read('tools/sprout/splash-source.png');
const runner = canvas(56);
for (let y = 0; y < 56; y++) {
  for (let x = 0; x < 56; x++) {
    const u = Math.floor(((x + 0.5) * 640) / 56) - 18;
    const v = Math.floor(((y + 0.5) * 640) / 56) - 40;
    if (u < 0 || v < 0) continue;
    const start = (v * 640 + u) * 4;
    launch.data.copy(runner.data, (y * 56 + x) * 4, start, start + 4);
  }
}

const titles = ['run', 'taeho'].map((title) => read('assets/images/title_' + title + '@3x.png'));

// Use the login artwork twice, first for the navy keyline, then for the white letters.
function wordmark(img, lines, mono, inset) {
  for (const outline of mono ? [false] : [true, false]) {
    lines.forEach(([left, top, w], i) => {
      const x = left + inset,
        y = top + inset;
      const h = Math.round(w * 0.28);
      if (!outline) return place(img, titles[i], x, y, w, h);
      for (const dx of [-20, 0, 20]) {
        for (const dy of [-20, 0, 15, 35]) {
          place(img, titles[i], x + dx, y + dy, w, h, [33, 29, 75]);
        }
      }
    });
  }
}

// Average premultiplied samples to preserve the narrow spaces between strokes.
function reduce(src, size) {
  const dst = canvas(size);
  const n = src.width / size;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0,
        g = 0,
        b = 0,
        alpha = 0;
      for (let j = y * n; j < (y + 1) * n; j++) {
        for (let i = x * n; i < (x + 1) * n; i++) {
          const k = 4 * (j * src.width + i);
          const a = src.data[k + 3];
          r += src.data[k] * a;
          g += src.data[k + 1] * a;
          b += src.data[k + 2] * a;
          alpha += a;
        }
      }
      if (alpha)
        dst.data.set(
          [r / alpha, g / alpha, b / alpha, Math.round(alpha / (n * n))],
          4 * (y * size + x),
        );
    }
  }
  return dst;
}

function portrait(size, mode = 'square') {
  const adaptive = ['front', 'back', 'mono'].includes(mode);
  const circle = adaptive || mode === 'round' || mode === 'watch';
  const mono = mode === 'mono';
  // Coordinates are in the approved 1000px artwork. Allow for the adaptive safe zone.
  const inset = adaptive ? 325 : 0;
  const layer = canvas(1000 + 2 * inset);
  const rect = (x, y, w, h, color) => {
    const ink = Buffer.from([...color, 255]);
    for (let row = y; row < y + h; row++) {
      const start = 4 * ((row + inset) * layer.width + x + inset);
      layer.data.fill(ink, start, start + w * 4);
    }
  };
  if (!adaptive || mode === 'back') {
    layer.data.fill(Buffer.from(green));
    rect(-inset, 692, layer.width, 2, [36, 216, 88]);
    rect(-inset, 694, layer.width, 306 + inset, [255, 156, 117]);
    for (const [y, h] of [
      [694, 21],
      [921, 18],
    ])
      rect(-inset, y, layer.width, h, [255, 249, 219]);
  }
  if (mode !== 'back') {
    const [unit, cx, top] = circle ? [12, 498, 402] : [16, 677, 197];
    const lines = circle
      ? [
          [239, 110, 390],
          [332, 238, 390],
        ]
      : [
          [84, 118, 426],
          [95, 253, 401],
        ];
    const streaks = circle
      ? [
          [-19, 21, 7, 1],
          [-24, 24, 14, 2],
          [-17, 29, 4, 1],
        ]
      : [
          [-25, 21, 13, 1],
          [-30, 24, 20, 2],
          [-23, 29, 8, 1],
        ];
    rect(cx - 10 * unit, top + 43 * unit + 12, 20 * unit, unit, [195, 86, 85]);
    for (const [x, y, w, h] of streaks) {
      rect(cx + x * unit, top + y * unit, w * unit, h * unit, [250, 255, 235]);
    }
    place(layer, athlete, inset + cx - 28 * unit, inset + top - 9 * unit, 56 * unit);
    if (mono) {
      // Retain the dark silhouette and the speed lines under the system tint.
      for (let i = 0; i < layer.data.length; i += 4) {
        if (layer.data[i] > 100 && layer.data[i + 1] !== 255) layer.data[i + 3] = 0;
        layer.data.fill(255, i, i + 3);
      }
    }
    wordmark(layer, lines, mono, inset);
  }
  const n = size <= 128 ? 6 : size <= 256 ? 4 : 1;
  const img = canvas(size * n);
  place(img, layer, 0, 0, img.width);
  if (mode === 'round') {
    for (let y = 0; y < img.height; y++) {
      for (let x = 0; x < img.width; x++) {
        if (Math.hypot(x + 0.5 - img.width / 2, y + 0.5 - img.height / 2) > img.width / 2)
          img.data[4 * (y * img.width + x) + 3] = 0;
      }
    }
  }
  return n === 1 ? img : reduce(img, size);
}

save('assets/images/icon.png', portrait(1024), true);
const iconDir = ios + 'AppIcon.appiconset/';
const catalog = require('../../ios/app/Images.xcassets/AppIcon.appiconset/Contents.json');
const appleIcons = new Map();
for (const { filename, idiom } of catalog.images) {
  const mode = idiom.startsWith('watch') ? 'watch' : 'square';
  if (appleIcons.has(filename) && appleIcons.get(filename) !== mode) {
    throw Error('Watch and phone must use separate icon files: ' + filename);
  }
  appleIcons.set(filename, mode);
}
for (const [file, mode] of appleIcons) {
  save(iconDir + file, portrait(parseInt(file, 10), mode), true);
}
const playIcon = portrait(512);
save('android/app/src/main/ic_launcher-playstore.png', playIcon, true);
for (const locale of ['ko-KR', 'ja-JP']) {
  save('fastlane/metadata/android/' + locale + '/images/icon.png', playIcon, true);
}
save('assets/images/favicon.png', portrait(48), true);
save('assets/images/android-icon-foreground.png', portrait(432, 'front'));
save('assets/images/android-icon-background.png', portrait(432, 'back'), true);
save('assets/images/android-icon-monochrome.png', portrait(432, 'mono'));

const track = read('assets/character/scene/apricot-track.png');
for (const scale of [1, 2, 3]) {
  const w = 375 * scale;
  const image = canvas(w, 812 * scale);
  image.data.fill(Buffer.from([250, 250, 250, 255]));
  const top = 218 * scale;
  const sky = [130, 232, 193];
  for (let y = 0; y < top; y++) {
    const rgb = sky.map((c, i) => Math.round(green[i] + ((c - green[i]) * y) / top));
    image.data.fill(Buffer.from([...rgb, 255]), y * w * 4, (y + 1) * w * 4);
  }
  place(image, track, 0, top, w);
  place(image, runner, 39 * scale, 314 * scale, 252 * scale);
  titles.forEach((src, i) => {
    const x = (i ? 130 : 45) * scale;
    const y = (i ? 161 : 85) * scale;
    place(image, src, x, y + 4 * scale, 200 * scale, 64 * scale, [10, 70, 45]);
    place(image, src, x, y, 200 * scale, 64 * scale);
  });
  const file = 'splash' + (scale === 1 ? '' : '@' + scale + 'x') + '.png';
  save('assets/images/' + file, image, true);
  save(ios + 'splash.imageset/' + file, image, true);
}

save('assets/images/splash-android.png', launch);
const densities = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const [density, scale] of Object.entries(densities)) {
  const name = 'mipmap-' + density + '/ic_launcher';
  save(res + name + '.png', portrait(48 * scale), true);
  save(res + name + '_round.png', portrait(48 * scale, 'round'));
  save(res + name + '_foreground.png', portrait(108 * scale, 'front'));
  save(res + name + '_background.png', portrait(108 * scale, 'back'), true);
  save(res + name + '_monochrome.png', portrait(108 * scale, 'mono'));
  save('wearos/app/src/main/res/' + name + '.png', portrait(48 * scale, 'round'));
  const splash = canvas(288 * scale);
  splash.data.fill(Buffer.from(green));
  place(splash, launch, 64 * scale, 64 * scale, 160 * scale);
  save(res + 'drawable-' + density + '/splashscreen_logo.png', splash, true);
}
console.log(verify ? 'Verified' : 'Generated', count, 'launcher and splash assets.');
