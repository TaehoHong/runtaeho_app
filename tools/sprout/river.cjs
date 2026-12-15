const W = 96,
  H = 104;
const C = {
  sky: '86edc6',
  a: '9df1cd',
  b: 'b4f5d6',
  cream: 'fff9e3',
  cloud: 'd3efe9',
  cloud2: 'abdfe5',
  hill: '8dded3',
  mount: '70c2cf',
  tower: '508fae',
  glass: 'a6e4e4',
  wall: '77bbd5',
  far: '5db5ad',
  teal: '3b9e90',
  aqua: '60d9e6',
  blue: '43c6e4',
  foam: 'abedee',
  pine: '20665c',
  p: '125052',
  jade: '268761',
  leaf: '45bc62',
  lime: '97db48',
  sun: 'd5f454',
  bark: '694357',
  wood: 'a4604c',
  light: 'e6955d',
  earth: 'df7166',
  track: 'ff9b74',
  peach: 'ffb683',
  shade: 'b35e73',
  deep: '844e69',
  yellow: 'ffd441',
};
let img;
function rect(x, y, w, h, c) {
  if (!C[c]) throw Error(c);
  const color = parseInt(C[c], 16);
  for (let j = Math.max(0, y); j < Math.min(H, y + h); j++)
    for (let i = Math.max(0, x); i < Math.min(W, x + w); i++) img[W * j + i] = color;
}
const dot = (x, y, c) => rect(x, y, 1, 1, c),
  line = (x, y, w, c) => rect(x, y, w, 1, c);
function shape(x, y, map, ink) {
  map.split('/').forEach((s, j) => {
    for (let i = 0; i < s.length; i++) if (s[i] !== '.') dot(x + i, y + j, ink[s[i]]);
  });
}
function band(y, sets, c) {
  for (const [a, b] of sets) line(a, y++, b - a + 1, c);
}
function clouds() {
  rect(0, 0, W, H, 'sky');
  rect(0, 41, 96, 23, 'a');
  rect(0, 53, 96, 9, 'b');
  // wisps
  line(0, 40, 15, 'a');
  line(8, 39, 4, 'a');
  line(76, 40, 20, 'a');
  line(84, 39, 8, 'a');
  const save = img;
  img = new Uint32Array(W * H);
  band(
    23,
    [
      [77, 82],
      [75, 84],
      [74, 85],
      [74, 85],
      [73, 86],
      [69, 90],
      [67, 92],
      [66, 93],
      [63, 93],
      [61, 95],
      [58, 95],
      [56, 95],
    ],
    'cream',
  );
  rect(85, 27, 5, 3, 'cream');
  rect(70, 27, 2, 1, 'cream');
  band(
    31,
    [
      [78, 83],
      [76, 85],
      [74, 89],
      [69, 95],
      [65, 91],
      [73, 87],
      [76, 82],
    ],
    'cloud',
  );
  line(80, 35, 8, 'cloud2');
  line(76, 36, 9, 'cloud2');
  line(78, 37, 4, 'cloud2');
  line(60, 35, 6, 'cream');
  line(68, 34, 8, 'cream');
  line(81, 31, 4, 'cream');
  const bank = img;
  img = save;
  for (let y = 23; y <= 37; y++)
    for (let x = 56; x < 96; x++)
      if (bank[y * 96 + x]) img[(y + 5) * 96 + x - 3] = bank[y * 96 + x];
  rect(92, 36, 4, 4, 'cream');
  line(93, 35, 3, 'cream');
  line(92, 39, 4, 'cloud');
  line(89, 40, 5, 'cloud');
  band(
    37,
    [
      [8, 12],
      [6, 14],
      [5, 15],
      [4, 16],
      [0, 20],
      [0, 21],
      [0, 24],
      [0, 26],
      [0, 29],
    ],
    'cream',
  );
  band(
    43,
    [
      [6, 11],
      [5, 14],
      [3, 18],
      [0, 21],
      [2, 16],
      [6, 13],
    ],
    'cloud',
  );
  line(13, 45, 6, 'cream');
  line(10, 47, 6, 'cloud2');
  line(25, 46, 3, 'cream');
  line(87, 48, 9, 'cream');
  line(91, 47, 5, 'cream');
  line(93, 46, 4, 'cream');
}
function city() {
  for (let x = 0; x < 96; x++) {
    const y = 55 + Math.round(Math.cos(x * 0.15 + 1.6) * 2 + Math.sin(x * 0.2) * 1.6);
    rect(x, y, 1, 67 - y, 'hill');
  }
  // Namsan
  band(
    51,
    [
      [70, 74],
      [67, 77],
      [65, 80],
      [63, 82],
      [61, 85],
      [59, 87],
      [57, 91],
      [55, 94],
      [48, 95],
      [45, 95],
      [42, 95],
      [42, 95],
    ],
    'mount',
  );
  rect(72, 44, 1, 8, 'tower');
  rect(71, 46, 3, 2, 'tower');
  line(71, 46, 3, 'wall');
  line(71, 49, 3, 'mount');
  line(71, 46, 3, 'tower');
  dot(72, 43, 'tower');
  line(71, 51, 3, 'tower');
  for (const [x, y, w] of [
    [-2, 56, 5],
    [4, 53, 5],
    [10, 57, 5],
    [16, 52, 4],
    [21, 56, 6],
    [28, 59, 3],
    [59, 58, 4],
    [63, 57, 4],
    [82, 56, 4],
    [87, 53, 5],
    [93, 55, 4],
  ]) {
    rect(x, y, w, 64 - y, 'wall');
    rect(x, y, w - 2, 64 - y, 'glass');
    line(x, y, w - 1, 'cloud');
    if (w >= 5) rect(x + 1, y + 2, 1, 3, 'wall');
  }
  for (const [x, y, w] of [
    [1, 59, 4],
    [10, 55, 4],
    [15, 60, 6],
    [22, 58, 4],
    [28, 61, 6],
    [68, 59, 4],
    [77, 57, 5],
    [90, 58, 4],
  ]) {
    rect(x, y, w, 64 - y, 'mount');
    rect(x, y, 1, 64 - y, 'glass');
  }
  rect(0, 63, 96, 5, 'far');
  for (let x = 0; x < 96; x += 4) {
    let y = 61 + [1, 0, 2, 2, 1, 1, 0, 1, 2, 2, 1][(x / 4) % 11];
    rect(x, y, 5, 4, 'far');
    line(x + 1, y - 1, 3, 'far');
  }
  rect(0, 65, 96, 2, 'far');
  for (let [x, w] of [
    [0, 9],
    [12, 6],
    [18, 12],
    [26, 5],
    [62, 13],
    [74, 22],
  ])
    line(x, 65, w, 'teal');
  rect(0, 67, 96, 12, 'aqua');
  rect(0, 71, 96, 7, 'blue');
  line(0, 67, 96, 'foam');
  for (const x of [61, 78, 95]) {
    for (let i = 0; i < 17; i++) {
      const y = 58 + Math.round(5 * ((i - 8) / 8) ** 2);
      if (i % 4 === 0) rect(x + i, y + 1, 1, 63 - y, 'glass');
      rect(x + i, y, 1, 2, 'wall');
      dot(x + i, y, 'cream');
    }
    rect(x, 64, 2, 4, 'tower');
    rect(x, 64, 1, 3, 'glass');
    line(x - 1, 67, 5, 'mount');
  }
  line(59, 63, 37, 'cream');
  line(60, 64, 36, 'tower');
}
function water(t) {
  for (const [x, y, w] of [
    [-3, 70, 10],
    [8, 69, 9],
    [12, 70, 8],
    [21, 69, 4],
    [18, 73, 7],
    [1, 75, 6],
    [26, 72, 5],
    [65, 72, 7],
    [81, 69, 7],
    [88, 73, 11],
    [78, 74, 4],
    [70, 70, 6],
    [91, 70, 6],
  ]) {
    line(x, y, w, y === 69 || y === 72 ? 'foam' : 'aqua');
  }
  for (const [x, y, w] of [
    [4, 70, 5],
    [11, 69, 3],
    [16, 71, 6],
    [24, 73, 3],
    [67, 72, 5],
    [86, 69, 5],
    [91, 73, 3],
  ])
    line(x + Math.round(Math.sin(((x + t) * Math.PI) / 8)), y, w, 'cloud');
}
function grass() {
  rect(0, 77, 96, 4, 'leaf');
  for (const x of [-3, 5, 19, 30, 58, 71, 89])
    shape(x, 74, '...l..gg./g..glgg../gglggg..l/.ggggggll', { g: 'jade', l: 'leaf' });
  line(0, 78, 96, 'lime');
  line(0, 79, 96, 'lime');
  line(0, 80, 96, 'leaf');
  for (const [x, w] of [
    [1, 5],
    [9, 10],
    [21, 5],
    [28, 3],
    [60, 6],
    [69, 8],
    [83, 4],
    [92, 3],
  ])
    line(x, 78, w, 'sun');
  rect(0, 81, 96, 23, 'track');
  line(0, 81, 96, 'cream');
  line(0, 82, 96, 'peach');
  line(0, 96, 96, 'cream');
  line(0, 97, 96, 'peach');
}
const foliage = {
  d: 'p',
  p: 'pine',
  g: 'jade',
  l: 'leaf',
  a: 'lime',
  h: 'sun',
  w: 'cream',
  y: 'yellow',
};
function branch() {
  // Bough and twigs
  for (let i = 0; i < 26; i++) {
    const y = 36 - Math.floor(i * 0.57);
    let h = i < 5 ? 5 : i < 14 ? 4 : 3;
    rect(i, y, 1, h, 'bark');
    rect(i, y, 1, h - 1, 'wood');
    if (i < 5 || (i >= 11 && i < 18)) dot(i, y, 'light');
  }
  for (let i = 0; i < 14; i++) rect(i, 35 - i, 2, 3, 'bark');
  for (let i = 0; i < 10; i++) rect(i + 8, 30 - i, 2, 2, 'wood');
  for (let i = 0; i < 13; i++) rect(10 + i, 29 - Math.floor(i / 4), 1, 2, 'bark');
  const group =
    '...aaa.aa..' +
    '/..ahhhhaaaa.' +
    '/ahhhhaaahhaa.' +
    '/ahaaaalaaaall' +
    '/aallallllallll' +
    '/llaalllgllgllg' +
    '/lllgllgggllggg' +
    '/.lggggppgglg..' +
    '/..ggppppgggg..' +
    '/..pgp..pp.g...';
  for (let [x, y] of [
    [-3, 23],
    [4, 18],
    [14, 20],
    [25, 17],
    [30, 21],
    [0, 10],
    [15, 14],
    [6, 12],
    [-5, 16],
  ])
    shape(x, y, group, foliage);
  shape(
    3,
    17,
    '..ha...a..../.ahhhalahaa./ahhahhaaaaal/allaalllaal./.llagglglg../..glggpg.../..ggppp....',
    foliage,
  );
  shape(11, 22, '.glllagg.../ggglggp..al/.pgpg...llg/...p....g..', foliage);
  shape(23, 18, '..hha.../..aaahha/lllaaaal/gglllall/.ggggplg/...p....', foliage);
  shape(31, 24, 'lagl...aa/lgpg..lla/gppg..g../p..g.....', foliage);
  for (let i = 0; i < 11; i++) rect(6 + i, 32 - Math.floor(i * 0.55), 1, 2, 'bark');
  for (let i = 0; i < 7; i++) dot(7 + i, 31 - Math.floor(i * 0.55), 'wood');
  rect(5, 30, 2, 3, 'bark');
  shape(9, 26, 'l...lg...gg./gg..pg..gpp./p....p..p.../............', foliage);
  for (let i = 0; i < 17; i++) {
    let y = 31 - Math.floor(i * 0.43);
    rect(i + 8, y, 1, i < 5 ? 2 : 1, 'bark');
    if (i < 6) dot(i + 8, y - 1, 'wood');
  }
  shape(9, 25, 'lll....gll../pggg...ggp../.pgg...p..../..p.........', foliage);
  shape(21, 25, 'al..llgg....aa../.llggpg....laall/..ggpp......llgg/...p.........gg.', foliage);
  shape(0, 25, 'llgg.g..llla/ggpg..gglllg/p.p..ppgggp./..p...ggp.../.....pg.....', foliage);
  shape(37, 30, 'aa./.ll/..g', foliage);
  shape(7, 32, 'll/g.', foliage);
}
function bushes() {
  band(
    99,
    [
      [15, 19],
      [11, 25],
      [10, 27],
      [8, 30],
      [7, 28],
    ],
    'earth',
  );
  for (const [x, y, flip] of [
    [-4, 92, 1],
    [1, 97, 1],
    [8, 99, 1],
    [16, 102, 1],
    [99, 91, -1],
    [94, 95, -1],
    [87, 98, -1],
    [80, 100, -1],
  ]) {
    const leaf =
      '...aa........' +
      '/...lal...aaa.' +
      '/....ll..all..' +
      '/.gg.lggllg...' +
      '/..ggggglggg..' +
      '/aagpggggplaag' +
      '/llaapgpgpllg.' +
      '/gglgppppggp..' +
      '/pggpppdppppp.' +
      '/pppdpppddpggg' +
      '/ddddppddpppgg' +
      '/ddddddddddddd' +
      '/ddddddddddddd';
    leaf.split('/').forEach((s, j) =>
      [...s].forEach((c, i) => {
        if (c !== '.') dot(x + flip * i, y + j, foliage[c]);
      }),
    );
  }
  shape(7, 95, 'laa....../.lla..ll./..gl.ll../..gglg..l/llgpgpgll/.ggpgpggg', foliage);
  shape(79, 96, '..ll..aa../...gglal../gl.ggggl../.llgpgpglg/pggpppgplg', foliage);
  for (const [x, y] of [
    [4, 98],
    [12, 99],
    [85, 99],
    [93, 95],
  ]) {
    rect(x, y, 1, 5, 'jade');
    shape(x - 1, y - 1, '.w./wyw/.w.', foliage);
  }
}
function scene(pose, f, t = 0) {
  img = new Uint32Array(W * H);
  clouds();
  city();
  water(pose === 'run' ? t * 2 : t);
  grass();
  branch();
  bushes();
  if (!pose) return img;
  const run = pose === 'run',
    d = run
      ? [2, 0, 0, 1][f % 4]
      : pose === 'finish'
        ? [0, 0, 0, 0, 1, 2, 3, 4, 3, 2, 1, 0, 0, 0, 0, 0][f]
        : 0,
    cx = run ? 44 : 48;
  const r = run ? 11 - d : pose === 'rest' ? 14 : 10 - d;
  if (run) {
    for (let i = -2; i < 3; i++) {
      let x = 72 - 6 * (t % 8) + i * 48;
      line(x, 86, 6, 'peach');
      line(x - 21, 90, 3, 'peach');
      line(x - 52, 98, 10, 'peach');
    }
    const dust = [
      [
        [26, 90],
        [29, 91],
      ],
      [
        [23, 89],
        [26, 90],
      ],
      [[21, 89]],
      [],
    ][f % 4];
    for (const [x, y] of dust) line(x, y, f % 4 === 0 ? 2 : 1, 'cream');
  }
  line(cx - r + 2, 91, r * 2 - 4, 'shade');
  line(cx - r, 92, r * 2, 'shade');
  line(cx - r + 2, 93, r * 2 - 4, 'earth');
  if (!d) line(cx - r + 2, 92, r * 2 - 4, 'deep');
  return img;
}
module.exports = scene;
