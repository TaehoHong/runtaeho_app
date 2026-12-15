// Keep the item cards and the three wearable atlases on the same pixel grid.
const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');
const {
  atlases,
} = require('../src/features/character/generated/spum-runtime-atlases.generated.json');

const assets = path.join(__dirname, '../assets');
const verify = process.argv.includes('--verify');

for (const atlas of atlases.filter(({ category }) =>
  ['Hair', 'Cloth', 'Pant'].includes(category),
)) {
  const output = path.join(assets, 'character/generated/spum', atlas.bundledPath);
  const packed = new PNG(atlas.size);
  for (const { image, rect } of atlas.sprites) {
    const source = path.join(assets, 'items', atlas.category, path.basename(image));
    const sprite = PNG.sync.read(fs.readFileSync(source));
    if (sprite.width !== rect.width || sprite.height !== rect.height) {
      throw new Error(`Update the atlas rectangle for ${source}`);
    }
    PNG.bitblt(sprite, packed, 0, 0, rect.width, rect.height, rect.x, rect.y);
  }
  const current = PNG.sync.read(fs.readFileSync(output));
  if (
    current.width === packed.width &&
    current.height === packed.height &&
    current.data.equals(packed.data)
  )
    continue;
  if (verify) throw new Error(`Stale atlas: ${output}`);
  fs.writeFileSync(output, PNG.sync.write(packed));
}
