// Pack only distinct drawings. Hair/dye and clothing are independent at runtime.
const { PNG } = require('pngjs');
const fs = require('node:fs');
const path = require('node:path');
const draw = require('./draw.cjs');
const source = {
  Hair: require('./hair.json'),
  ...require('./items.json'),
  Shoe: require('./shoes.json'),
};
const items = {
  Hair: Object.keys(source.Hair),
  Cloth: Object.keys(source.Cloth),
  Pant: Object.keys(source.Pant),
  Shoe: Object.keys(source.Shoe),
};
const root = path.resolve(__dirname, '../..');
const poses = ['idle', 'run', 'tired', 'rest', 'breathe', 'finish', 'down'];
const width = 2048;
const tiles = new Map();
const rects = [];
const pixels = [];
let x = 0,
  y = 0,
  rowHeight = 0;
function pack(frame, stride = 56) {
  let l = 56,
    t = 56,
    r = 0,
    b = 0;
  for (let i = 0; i < frame.length; i++)
    if (frame[i]) {
      const u = i % stride,
        v = Math.floor(i / stride);
      l = Math.min(u, l);
      r = Math.max(u, r);
      t = Math.min(v, t);
      b = Math.max(v, b);
    }
  if (l === 56) return null;
  const w = r - l + 1,
    h = b - t + 1;
  const rgba = Buffer.alloc(w * h * 4);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++)
      rgba.writeUInt32BE(frame[(j + t) * stride + i + l], 4 * (j * w + i));
  const key = w + ':' + rgba.toString('base64');
  if (!tiles.has(key)) {
    tiles.set(key, rects.length);
    rects.push([x, y, w, h]);
    pixels.push(rgba);
  }
  return [tiles.get(key), l, t];
}
function sequence(layer, item = null, dye = 0) {
  return poses.flatMap((pose) =>
    Array.from({ length: pose === 'run' ? 8 : 16 }, (_, i) =>
      pack(draw(layer, item, dye, pose, i)),
    ),
  );
}
const body = sequence('body');
const face = sequence('face');
const tuckedFace = sequence('tuckedFace');
const cloth = items.Cloth.map((key) => sequence('cloth', source.Cloth[key]));
const pant = items.Pant.map((key) => sequence('pant', source.Pant[key]));
const shoe = items.Shoe.map((key) => sequence('shoe', source.Shoe[key]));
const dyeIds = Object.keys(require('../../src/features/avatar/models/hairPalette.json')).map(Number);
const fx = dyeIds.map((id) => sequence('fx', null, id));
const hair = items.Hair.map((key) => dyeIds.map((id) => sequence('hair', source.Hair[key], id)));
const starterHair = sequence('hair', source.Hair.Normal_Hair9);
const starterFx = sequence('fx');
// Keep the track independent of equipment. Reuse identical river frames across poses.
const river = require('./river.cjs');
const track = poses.flatMap((pose) =>
  Array.from({ length: pose === 'run' ? 8 : 16 }, (_, f) =>
    pack(
      river(pose, f, f).map((rgb) => (rgb << 8) | 255),
      96,
    ),
  ),
);
for (const tile of [...rects].sort((a, b) => b[3] - a[3])) {
  const [, , w, h] = tile;
  if (x + w > width) {
    x = 0;
    y += rowHeight;
    rowHeight = 0;
  }
  tile[0] = x;
  tile[1] = y;
  x += w;
  rowHeight = Math.max(rowHeight, h);
}
if (y + rowHeight > 4096) throw Error('Sprite atlas exceeds device limit');
const atlas = new PNG({ width, height: y + rowHeight });
rects.forEach(([x, y, w, h], i) => {
  for (let row = 0; row < h; row++)
    pixels[i].copy(atlas.data, 4 * ((y + row) * width + x), 4 * row * w, 4 * (row + 1) * w);
});
console.log(rects.length, 'tiles', width, atlas.height);
function output(file, data) {
  const target = path.join(root, file);
  if (process.argv.includes('--verify')) {
    if (!fs.readFileSync(target).equals(Buffer.from(data))) throw Error('Stale ' + file);
  } else fs.writeFileSync(target, data);
}
output(
  'assets/character/generated/spum/sprout.png',
  PNG.sync.write(atlas, { filterType: 0, deflateStrategy: 0 }),
);
output(
  'src/features/character/generated/sprout.generated.json',
  JSON.stringify({ items, rects, track, body, face, tuckedFace, cloth, pant, shoe, hair, starterHair, fx, starterFx }) +
    '\n',
);
