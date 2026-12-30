/* 56×56, native grid. Every address is an integer. Coordinates are shared across body and garments. */
const track = require('./track.cjs');
const base = {
  N: '313354',
  Y: 'ffe668',
  T: 'ffe7bc',
};
const dyes = require('../../src/features/avatar/models/hairPalette.json');
const faces = [
  '....##############....',
  '...#SSSSSSSSSSSSSS#...',
  '..#SSSSSSSSSSSSSSSS#..',
  '..#SSSSSSSSSSSSSSSS#..',
  '..#SSSSSSSSSSSSSSSS#..',
  '###SSSSSSSSSSSSSSSS###',
  '#SSSSSSSSSSSSSSSSSSSS#',
  '#SSSSSSSSSSSSSSSSSSSS#',
  '#SSSSSSSSSSSSSSSSSSSS#',
  '###SSSSSSSSSSSSSSSS###',
  '...#SSSSSSSSSSSSSS#...',
  '....##############....',
];
const shifts = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];
function crown(pat, X, Y, moving, px) {
  const points = new Map();
  for (let j = 0; j < pat.length; j++)
    for (let k = 0; k < pat[j].length; k++) {
      let x = k - 4,
        y = j + 1,
        c = pat[j][k];
      if (c === '.' || (y >= 17 && x >= 4 && x <= 17) || (moving && y >= 17 && x >= 8 && x <= 19))
        continue;
      points.set(y * 48 + x + 8, c);
    }
  for (let key of points.keys())
    for (let [dx, dy] of shifts) {
      let x = (key % 48) - 8 + dx,
        y = Math.floor(key / 48) + dy;
      if (!points.has(key + dx + dy * 48)) px(X + x, Y + y, 'K');
    }
  for (let [key, c] of points) px(X + (key % 48) - 8, Y + Math.floor(key / 48), c);
}

// Draw one slot at a time. The unpainted limb paths clip covered pixels
// even when the covering part belongs to another layer.
function draw(layer, item, dye, pose, frame) {
  const effects = layer === 'fx';
  const hair = layer === 'hair' ? item : null;
  const shirt = layer === 'cloth' ? item : { sleeve: 'none' };
  const pant = layer === 'pant' ? item : { short: true };
  const shoes = layer === 'shoe' ? item : null;
  let part = 'body';
  const [A, B, C] = shirt.colors?.split(' ') ?? [],
    [Q, R, J] = (shoes ?? pant).colors?.split(' ') ?? [];
  const pal = {
    ...base,
    O: 'f7a226',
    U: '117aac',
    V: '46dded',
    Z: J,
    X: 'ebb247',
    A,
    B,
    C,
    Q,
    R,
    J,
    ...track.palette(shoes ? 'pant' : layer, dyes[dye]),
    ...hair?.palette,
  };
  const a = new Uint32Array(56 * 56),
    index = (x, y) => (y + 8) * 56 + x + 4;
  const px = (x, y, v) => {
    if (x < -4 || y < -8 || x >= 52 || y >= 48) throw Error('out of bounds ' + [x, y, v]);

    let owner = part;
    if ('SPF'.includes(v)) {
      if (part === 'cloth' || part === 'pant') owner = 'body';
      if (part === 'hair') owner = 'face';
    }
    if (owner === layer && !pal[v]) throw Error('unknown ' + v);
    a[index(x, y)] = owner === layer ? parseInt(pal[v], 16) * 256 + 255 : 0;
  };
  const stamp = (x, y, s) => {
    if (typeof s === 'string') s = s.split('/');
    s.forEach((r, j) => {
      for (let k = 0; k < r.length; k++) if (r[k] !== '.') px(x + k, y + j, r[k]);
    });
  };
  const box = (x, y, X, Y, v) => {
    for (let j = y; j <= Y; j++) for (let k = x; k <= X; k++) px(k, j, v);
  };
  const brand = pose === 'icon' || pose === 'splash',
    run = pose === 'run' || brand,
    stride = run || pose === 'tired' || pose === 'rest',
    step = frame % 16,
    f = step % 8;
  const at = (values) => values[step];
  const bob = run ? [0, 1, 2, 1][f % 4] : at([0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0]);
  let hx = run ? 15 : 13,
    hy = run ? 1 + bob : 2 + bob;
  function head(bow = 0) {
    part = 'fx';
    if (layer === 'tuckedFace') {
      if (bow < 4) return;
      part = 'tuckedFace';
      const chin = hy + (bow === 5 ? 23 : 20);
      stamp(hx + 4, chin, ['SSSSSSSSSSSSSS', 'SSSSSSSSSSSSSS', 'SPSSSSSSSSSSPS', '##############']);
      if (bow === 4) for (const e of [6, 14]) box(hx + e, hy + 21, hx + e + 1, hy + 22, 'E');
      return;
    }
    if (layer !== 'hair' && layer !== 'face') return;
    const sway = run
      ? [0, -1, -1, 0][f % 4]
      : pose === 'idle'
        ? at([0, 0, 0, 0, 0, 0, -1, -1, -1, 0, 0, 0, 1, 1, 0, 0])
        : 0;
    if (pose === 'splash') {
      part = layer;
      if (hair) {
        stamp(hx - 5 + sway, hy, hair.splashMask.slice(0, 4));
        stamp(hx - 5, hy + 4, hair.splashMask.slice(4));
      } else {
        stamp(hx, hy + 11, track.splashFace);
      }
      return;
    }
    if (!bow && (layer === 'face' || hair?.sprout)) {
      // Draw the entire forehead underneath the fringe so any hair can be swapped.
      part = 'face';
      box(hx + 3, hy + 11, hx + 18, hy + 18, 'S');
      for (const x of [2, 19]) box(hx + x, hy + 12, hx + x, hy + 18, 'K');
      if (!stride) {
        px(hx + 1, hy + 18, 'K');
        px(hx + 20, hy + 18, 'K');
      }
      for (let y = 13; y <= 20; y++) {
        px(hx + 2, hy + y, 'K');
        px(hx + 19, hy + y, 'K');
      }
      const rows = stride ? track.headSide : track.headFront;
      rows.forEach((row, y) => {
        for (let x = 0; x < row.length; x++) {
          const ink = row[x];
          if (ink === '.') continue;
          part = 'nmb'.includes(ink) ? 'hair' : 'face';
          if (layer !== 'face' || part !== 'hair') px(hx + x + (y < 4 ? sway : 0), hy + y, ink);
        }
      });
      return;
    }
    part = 'hair';
    if (hair?.sprout && bow >= 4) {
      const depth = bow === 5 ? 7 : 4;
      stamp(hx, hy, track.headFront.slice(0, 12));
      box(hx, hy + 12, hx + 21, hy + 11 + depth, 'K');
      box(hx + 1, hy + 12, hx + 20, hy + 11 + depth, 'H');
      stamp(hx, hy + 12 + depth, [
        '#HHHHHHHHHHHHHHHHHHHH#',
        '#HHHHHHHHHHHHHHHHHHHH#',
        '#HHHHHDHHHHHHHDHHHHHH#',
        '.#HHHDD#HHHHHD#DHHHH#.',
        '.#HHDD#S#HHHD#S#DHHH#.',
        '..#DD#SSS#DD#SSS#DD#..',
        '...##PSSSS##SSSSP##...',
      ]);
      return;
    }
    const lowered = bow >= 4;
    bow = Math.min(bow, 3);
    part = 'face';
    stamp(hx, hy + 13, faces);
    box(hx + 3, hy + 22, hx + 3, hy + 23, 'K');
    box(hx + 18, hy + 22, hx + 18, hy + 23, 'K');
    if (stride) {
      box(hx + 19, hy + 18, hx + 21, hy + 22, 'K');
      box(hx + 19, hy + 18, hx + 20, hy + 21, 'S');
      for (let j = 18; j <= 22; j++) a[index(hx + 21, hy + j)] = 0;
      box(hx + 18, hy + 19, hx + 19, hy + 22, 'S');
      box(hx + 20, hy + 18, hx + 20, hy + 22, 'K');
      px(hx + 19, hy + 23, 'K');
      px(hx + 18, hy + 23, 'K');
    }
    part = 'hair';
    if (hair?.sprout) {
      const style = stride ? track.sideHair : track.frontHair;
      stamp(hx + sway, hy, style.slice(0, 4));
      stamp(hx, hy + 4, style.slice(4, 12));
      if (bow) {
        box(hx + 1, hy + 11, hx + 20, hy + 11 + bow, 'H');
        px(hx + 1, hy + 11, 'K');
        px(hx + 20, hy + 11, 'K');
      }
      for (let j = 0; j < bow; j++) {
        px(hx, hy + 12 + j, 'K');
        px(hx + 21, hy + 12 + j, 'K');
      }
      stamp(hx, hy + 12 + bow, style.slice(12));
    } else {
      part = 'face';
      box(hx + 3, hy + 11, hx + 18, hy + 12, 'F');
      box(hx + 3, hy + 13, hx + 18, hy + 15, 'S');
      box(hx + 2, hy + 13, hx + 2, hy + 17, 'K');
      box(hx + 19, hy + 13, hx + 19, hy + 17, 'K');
      px(hx + 3, hy + 12, 'K');
      px(hx + 18, hy + 12, 'K');
      part = 'hair';
      if (hair) {
        crown(stride ? hair.runMask : hair.mask, hx, hy + Math.min(2, bow), stride, px);
        if (stride && bow < 4) {
          for (let y = 18 + bow; y <= 21 + Math.min(bow, 1); y++) {
            if (a[index(hx + 18, hy + y)]) {
              a[index(hx + 18, hy + y)] = 0;
              px(hx + 19, hy + y, 'K');
            }
          }
        }
      }
    }
    part = 'face';
    if (stride) {
      px(hx + 19, hy + 22, 'K');
      px(hx + 18, hy + 23, 'K');
      px(hx + 17, hy + 23, 'S');
    }
    if (lowered) {
      part = 'hair';
      box(hx + 3, hy + 13, hx + 18, hy + 19, 'H');
      stamp(hx + 3, hy + 20, [
        'DHHHHHHDHHHHHHHD',
        'KDHHHHDDHHHHHDDK',
        'SKDDDDKSKDDDDDKS',
        'SSKKKKSSSKKKKKSS',
      ]);
      // The cheeks are still above the shoulders on the first deep bow.
      if (step === 9) {
        part = 'face';
        px(hx + 3, hy + 23, 'K');
        px(hx + 18, hy + 23, 'K');
      }
      return;
    }
    const eyes = stride ? [9, 16] : [6, 14];
    for (const e of eyes) {
      const top = hy + 18 + bow,
        low = hy + 21 + Math.min(1, bow);
      box(hx + e, top, hx + e + 1, low, 'E');
    }
  }
  // Use a dedicated running panel when shrinking the front would break the pattern.
  function jersey(x, y, rows, lean) {
    if (layer !== 'cloth') return;
    // Keep chest details intact when the torso loses a row or expands with a breath.
    let chestRows;
    if (pose === 'rest' && rows === 7 && ['badge', 'pocket', 'court'].includes(shirt.accent))
      chestRows = [1, 2, 4, 5, 6, 7, 8];
    if (shirt.accent === 'stripes' && (pose === 'rest' || pose === 'breathe')) {
      if (rows === 6) chestRows = [1, 3, 4, 5, 6, 7];
      if (rows === 7) chestRows = pose === 'rest' ? [1, 3, 4, 5, 6, 7, 8] : [1, 2, 3, 4, 5, 6, 7];
      if (rows === 9) chestRows = [1, 2, 3, 4, 5, 6, 7, 8, 8];
    }
    for (let j = 0; j < rows; j++) {
      const offset = Math.round(lean * (1 - j / (rows - 1)));
      const row =
        run && shirt.runChest
          ? shirt.runChest[j]
          : shirt.front[chestRows?.[j] ?? 1 + Math.round((j * 7) / (rows - 1))].slice(4, 12);
      for (let i = 0; i < 8; i++) {
        const c = row[i];
        if (c !== '#' && c !== '.') px(x + offset + i, y + j, c);
      }
    }
  }
  function front() {
    const y = 26 + bob;
    if (layer === 'body') {
      stamp(15, y, [
        '......#SSSS#......',
        '....##SSSSSS##....',
        '...#SSSSSSSSSS#...',
        '...#SSSSSSSSSS#...',
        '..#SSSSSSSSSSSS#..',
        '..#SS#SSSSSS#SS#..',
        '..#SS#SSSSSS#SS#..',
        '..#SS#SSSSSS#SS#..',
        '.#SSS########SSS#.',
        '.#SS#........#SS#.',
        '.#SS#........#SS#.',
        '..##..........##..',
      ]);
      stamp(18, 37, [
        '.####..####.',
        '#FFSF##FSFF#',
        '#FSS#..#SSF#',
        '#FSS#..#SSF#',
        '#FFF#..#FFF#',
      ]);
    } else if (layer === 'cloth') {
      part = 'cloth';
      stamp(16, y, shirt.front);
    } else if (layer === 'pant') {
      part = 'pant';
      stamp(18, y + 8, pant.short && bob ? [pant.front[0], ...pant.front.slice(2)] : pant.front);
    } else if (shoes) {
      part = 'shoe';
      stamp(15, 46 - shoes.runner.length, shoes.runner);
      stamp(
        25,
        46 - shoes.runner.length,
        shoes.runner.map((row) => [...row].reverse().join('')),
      );
    }
  }

  // Ground plane is y=45. Points describe knee, ankle, and the orientation of each shoe.
  function detail(line, rect, x, y, u, v, a, b) {
    const t = pant.trim;
    const X = Math.round((x + u) / 2),
      Y = Math.round((y + v) / 2),
      Z = Math.round((u + a) / 2),
      T = Math.round((v + b) / 2);
    if (t === 'flame') {
      line(X, Y, u, v, 2, 'J');
      line(u, v, Z, T, 1, 'X');
      rect(X, Y, 1, 1, 'X');
    }
    if (t === 'trail') {
      line(X, Y, u, v, 2, 'U');
      line(u, v, Z, T, 1, 'J');
      rect(u - 1, v, 2, 1, 'J');
    }
    if (t === 'double') {
      line(x - 1, y, u - 1, v, 1, 'J');
      line(u - 1, v, a - 1, b, 1, 'J');
      rect(u, v, 1, 1, 'W');
    }
    if (t === 'pocket') {
      rect(u - 1, v - 1, 2, 2, 'R');
      rect(u - 1, v - 1, 2, 1, 'J');
    }
    if (t === 'zip') {
      line(X, Y, u, v, 1, 'J');
      rect(u, v, 1, 1, 'R');
    }
    if (t === 'chevron') {
      line(X, Y, u, v, 1, 'J');
      line(u, v, Z - 1, T, 1, 'J');
      rect(u - 1, v, 3, 1, 'J');
    }
    if (t === 'angle') {
      line(X - 1, Y, u, v, 1, 'J');
      line(u, v, Z + 1, T, 1, 'J');
    }
    if (t === 'ankle' || t === 'sock') rect(Z - 1, T, 3, 1, 'J');
    if (t === 'cuff') {
      rect(Z - 1, T, 3, 1, 'R');
      rect(u - 1, v, 2, 1, 'J');
    }
    if (t === 'hem' || t === 'band') rect(u - 1, v, 3, 1, t === 'hem' ? 'R' : 'W');
    if (t === 'split' || t === 'race' || t === 'court')
      rect(X - 1, Y - 1, 2, 1, t === 'court' ? 'J' : 'W');
  }
  const runLeg = [
    [30, 35, 33, 39, 1],
    [29, 36, 31, 41, 0],
    [24, 37, 22, 41, 0],
    [21, 36, 18, 40, 2],
    [19, 36, 14, 36, 3],
    [22, 35, 14, 34, 3],
    [25, 36, 15, 36, 2],
    [30, 34, 25, 37, 0],
  ];
  function group(cb) {
    let pts = new Map();
    function pt(x, y, v) {
      pts.set(y * 48 + x, v);
    }
    function rect(x, y, w, h, c) {
      for (let j = 0; j < h; j++) for (let k = 0; k < w; k++) pt(x + k, y + j, c);
    }
    function line(x, y, u, v, width, c) {
      let n = Math.max(1, Math.abs(u - x), Math.abs(v - y));
      for (let k = 0; k <= n; k++) {
        let p = Math.round(x + ((u - x) * k) / n),
          q = Math.round(y + ((v - y) * k) / n);
        rect(p - (width >> 1), q - (width >> 1), width, width, c);
      }
    }
    cb(pt, rect, line);
    for (let k of pts.keys()) {
      let x = k % 48,
        y = Math.floor(k / 48);
      for (let [u, v] of shifts) if (!pts.has(k + v * 48 + u)) px(x + u, y + v, 'K');
    }
    for (let [k, c] of pts) px(k % 48, Math.floor(k / 48), c);
  }
  function motion() {
    let waist = hy + 31,
      cy = waist - 6;
    function leg(phase, near) {
      part = 'pant';
      let [kx, ky, ax, ay, shoe] = runLeg[phase],
        x = near ? 21 : 25;

      group((put, rect, line) => {
        line(x, waist + 1, kx, ky, 3, bare ? (near ? 'S' : 'F') : 'Q');
        line(kx, ky, ax, ay, 3, bare ? (near ? 'S' : 'F') : 'Q');
        if (!bare && pant.stripe) {
          line(kx - 1, ky, ax - 1, ay, 1, 'J');
        }
        line(
          x,
          waist + 1,
          Math.round(x * 0.48 + kx * 0.52),
          Math.round((waist + 1 + ky) * 0.5),
          4,
          near ? 'Q' : 'R',
        );
        detail(line, rect, x, waist + 1, kx, ky, ax, ay);
      });
      drawShoe(ax, ay, shoe);
    }
    function arm(phase, near) {
      part = 'cloth';
      // Keep the rear shoulder behind the torso. The front elbow arcs out
      // and down before the hand crosses the lower chest.
      const [ex, ey, wx, wy] = [
        [-6, 1, -4, 4],
        [-4, 3, -2, 6],
        [-2, 5, 1, 6],
        [1, 5, 4, 3],
        [3, 4, 7, 1],
        [2, 5, 5, 3],
        [-1, 5, 2, 6],
        [-4, 4, -1, 6],
      ][phase];
      const sx = (near ? [19, 19, 20, 22, 24, 23, 21, 20] : [21, 22, 25, 27, 27, 27, 26, 23])[
          phase
        ],
        sy = cy + 1;
      sleeve(sx, sy, sx + ex, sy + ey, sx + wx, sy + wy, !near);
    }
    const far = f,
      close = (f + 4) % 8;
    leg(far, false);
    leg(close, true);
    arm(far, false);
    part = 'pant';
    group((put, rect, line) => {
      rect(19, waist - 1, 9, 3, 'Q');
      rect(20, waist + 2, 6, 1, 'R');
      if (pant.trim === 'sock') rect(22, waist + 1, 2, 1, 'J');
      if (pant.trim === 'race') rect(20, waist + 2, 6, 1, 'W');
      if (pant.trim === 'split') {
        rect(19, waist, 1, 2, 'W');
        rect(20, waist + 1, 1, 1, 'W');
      }
      if (pant.trim === 'court') {
        rect(19, waist, 1, 2, 'J');
        rect(27, waist, 1, 2, 'J');
      }
    });
    group((put, rect, line) => {
      part = 'cloth';
      for (let y = 0; y < 6; y++) {
        let x = 19 + (y < 3 ? 1 : 0);
        rect(x, cy + y, 9, 1, 'A');
        put(x, cy + y, 'B');
        if (y >= 4) put(x + 8, cy + y, 'B');
      }
    });
    jersey(20, cy, 6, 1);
    arm(close, true);
  }

  const bare = pant.short;
  const lower = bare ? 'S' : 'Q';

  // The sole and collar follow the ankle. Letters a–l are the two rows of
  // coloured panels in this item's runner, read from heel to toe.
  function drawShoe(x, y, angle, left = false) {
    if (!shoes) return;
    part = 'shoe';
    const runner = shoes.runner;
    if (angle === 0) {
      const height = runner?.length ?? 5;
      const rows = runner ?? ['.#####..', '#JJJJJ#.', '#JJJJJW#', '#WWWWWW#', '########'];
      stamp(x - 4, y + 5 - height, left ? rows : rows.map((row) => [...row].reverse().join('')));
      return;
    }
    const [mask, dx, dy] = [
      null,
      [`....KKK/..KKbaK/KKedch${brand ? 'g' : 'K'}/KlkjiWK/KWWWWK./KKKKK..`, -2, -1],
      [`KKK..../KfeKK../KlidcKK/KKkjbaK/..KWhgK/...${brand ? '.' : 'K'}KKK`, -3, -1],
      ['..KKK./.KWaK./.KWbK./KWicK./KWjdK./.KkeK./..KK..', -3, -2],
      ['..KKK../.KagWK./KdbhWWK/KeicjWK/KfkjjWK/.KllWWK/..KKKK.', -2, 0],
    ][angle];
    const panels = runner
      ?.slice(-4, -2)
      .map((row) => row.slice(1, 7))
      .join('');
    stamp(
      x + dx,
      y + dy,
      mask.replaceAll('W', shoes.sole || 'W').replace(/[a-l]/g, (key) => {
        const panel = panels?.[key.charCodeAt(0) - 97];
        return !panel || panel === '#' || panel === '.' ? 'J' : panel;
      }),
    );
  }
  function shoe(x, y, tilt = false) {
    drawShoe(x, y, tilt ? 1 : 0, x < 24);
  }
  function leg(x, y, kx, ky, ax, ay) {
    part = 'pant';
    group((put, rect, line) => {
      line(x, y, kx, ky, 3, lower);
      line(kx, ky, ax, ay, 3, lower);
      line(x, y, Math.round((x + kx) / 2), Math.round((y + ky) / 2), 3, 'Q');
      detail(line, rect, x, y, kx, ky, ax, ay);
    });
  }
  function shorts(x, y) {
    part = 'pant';
    group((put, rect) => {
      rect(x - 4, y, 8, 3, 'Q');
      rect(x - 4, y + 3, 3, 1, 'R');
      rect(x + 1, y + 3, 3, 1, 'R');
    });
  }
  function shirtAt(x, y, bottom, lean = 0) {
    part = 'cloth';
    group((put, rect) => {
      for (let row = y; row <= bottom; row++) {
        const left = x - 4 + Math.round(((bottom - row) * lean) / (bottom - y));
        rect(left, row, 8, 1, 'A');
        put(left + 7, row, 'B');
        if (row === bottom) rect(left + 2, row, 6, 1, 'B');
      }
      rect(x - 2 + lean, y, 4, 1, 'P');
    });
    jersey(x - 4, y, bottom - y + 1, lean);
  }
  function sleeve(sx, sy, ex, ey, wx, wy, far = false) {
    part = 'cloth';
    group((put, rect, line) => {
      const skin = far ? 'F' : 'S';
      const long = shirt.sleeve === 'long';
      const fabric = shirt.sleeve === 'white' ? 'W' : far ? 'B' : 'A';
      line(sx, sy, ex, ey, 3, skin);
      line(ex, ey, wx, wy, 3, skin);
      if (shirt.sleeve !== 'none') {
        const reach = long ? 1 : 0.5;
        line(
          sx,
          sy,
          Math.round(sx + (ex - sx) * reach),
          Math.round(sy + (ey - sy) * reach),
          3,
          fabric,
        );
        const ax = Math.round((ex + sx) / 2),
          ay = Math.round((ey + sy) / 2);
        if (shirt.accent === 'rail') line(sx, sy, ax, ay, 1, 'C');
        if (['stripes', 'cuff'].includes(shirt.accent)) rect(ax - 1, ay, 2, 1, 'C');
        if (shirt.accent === 'peak') line(sx, sy, ax, ay, 1, 'C');
        if (shirt.accent === 'solar') {
          line(sx, sy, ex, ey, 1, 'W');
          rect(ex - 1, ey, 2, 1, 'C');
        }
        if (shirt.accent === 'polar') {
          line(sx, sy, ex, ey, 1, 'C');
          rect(ex, ey, 1, 2, 'V');
        }
        if (long) {
          line(ex, ey, wx, wy, 3, fabric);
          const dx = Math.sign(wx - ex),
            dy = Math.sign(wy - ey);
          line(wx - 2 * dx, wy - 2 * dy, wx - dx, wy - dy, 2, 'C');
          if (layer === 'cloth' && shirt.front[3].includes('W')) put(ex, ey, 'W');
        }
      }
      rect(wx - 1, wy - 1, 3, 3, skin);
      put(wx, wy + 1, 'P');
    });
  }
  function celebration() {
    const drop = at([0, 1, 3, 2, -1, -5, -7, -8, -7, -5, -1, 2, 3, 1, 0, 0]);
    const pump = at([0, 1, 2, 2, 3, 4, 5, 5, 5, 4, 3, 2, 2, 1, 0, 0]);
    const y = 27 + drop;
    for (const side of [-1, 1]) {
      const root = side < 0 ? 21 : 26,
        bend = side === -1 ? Math.max(0, pump - 2) : 0;
      const ankle = side < 0 ? 19 - bend : 28,
        foot = 41 + Math.min(drop, 0) - bend;
      const knee = Math.round((root + ankle) / 2) + side * (Math.max(0, drop) + bend);
      leg(
        root,
        y + 8,
        knee,
        37 + Math.round((Math.min(drop, 0) + drop) / 2) - bend,
        ankle,
        foot + 1,
      );
      shoe(ankle, foot - (bend >= 2 ? 1 : 0), bend >= 2);
    }
    shorts(24, y + 6);
    shirtAt(24, y, y + 6);
    for (const side of [-1, 1]) {
      const sx = side === 1 ? 28 : 19,
        sy = y + 2;
      const [dx, dy, fx, fy] = (
        side === 1
          ? [
              [2, 3, 2, 6],
              [2, 3, 1, 6],
              [3, 3, 0, 4],
              [4, 0, 7, -3],
              [5, -2, 9, -6],
              [6, -4, 9, -10],
            ]
          : [
              [2, 3, 2, 6],
              [2, 3, 2, 5],
              [3, 3, 1, 5],
              [4, 2, 6, 5],
              [4, 2, 8, 3],
              [4, 1, 8, 2],
            ]
      )[pump];
      sleeve(sx, sy, sx + side * dx, sy + dy, sx + side * fx, sy + fy);
    }
    hy = 2 + drop;
    head();
    if (effects && pump >= 4) {
      const star = '..O../.OYO./OYWYO/.OYO./..O..';
      stamp(4 + (step % 2), 14 + drop, star);
      stamp(38, 9 + drop, star);
      if (pump === 5) stamp(36, 33 + drop, '..Y../.YYY./..Y..');
    }
  }
  function tired() {
    // Hips stay behind the shoulders. The palms brace against fixed knees.
    const panting = at([1, 1, 0, 0, 1, 2, 2, 1, 0, 0, 1, 2, 2, 2, 1, 1]);
    const y = 30 + panting;
    hx = 18 + panting;
    hy = y - 24;
    leg(23, 36, 31, 38, 31, 42);
    shoe(31, 41);
    sleeve(27, y + 1, 32, 34, 32, 37);
    leg(19, 36, 18, 38, 16, 42);
    shoe(16, 41);
    shorts(21, 35);
    shirtAt(21, y - 1, 35, 5);
    sleeve(21, y + 1, 19, 35, 18, 38);
    head(2);
    const slide = at([0, 0, 1, 1, 2, 4, 6, 7, 8, 8, 8, 8, 8, 8, 8, 8]);
    if (effects && slide < 8)
      stamp(
        hx - 4,
        hy + 14 + slide,
        slide === 0 ? 'U' : slide === 7 ? 'VV' : '.U./UVU/UVW/UVU/.U.',
      );
  }
  function seated() {
    // Both hips are on the floor, one leg is extended, the other knee is raised.
    const lift = at([0, 0, 0, 1, 2, 2, 1, 0, 0, 1, 1, 0, 0, 0, 0, 0]);
    hx = 8 + bob;
    hy = 8 + bob;
    leg(24, 42, 29, 35, 31, 41);
    shoe(31, 39);
    sleeve(24, 35, 27, 37, 29, 35);
    shorts(22, 41);
    shirtAt(22, 33 + bob, 40, -2);
    leg(20, 42, 28, 43, 37, 43 - lift);
    drawShoe(37, 39 - lift, 4);
    sleeve(16, 35 + bob, 13, 39, 12, 43);
    head();
  }
  function breathe() {
    const lift = at([0, 1, 2, 3, 3, 3, 2, 1, 0, 0, 0, 0, 1, 1, 0, 0]);
    const y = 28 - lift,
      wide = Math.round(lift / 2);
    hy = y - 25;
    leg(21, 35, 20, 38, 19, 42);
    shoe(19, 41);
    leg(26, 35, 27, 38, 28, 42);
    shoe(28, 41);
    shorts(24, 33);
    shirtAt(24, y, 33);
    sleeve(28, y + 2, 32 + wide, y + 5, 29, 35);
    sleeve(19, y + 2, 16 - wide, y + 6, 22, y + 4);
    head();
    if (effects && step >= 7 && step <= 12) {
      const w = step - 7;
      stamp(
        35 + w,
        24 - Math.floor(w / 2),
        ['L', 'LL/.L', '..LL/LLWW/..LL', '..LLL/LLWWWL/..LLL', '...LL/.L...L/...LL', '.L../...L'][
          w
        ],
      );
    }
  }
  function discouraged() {
    // A slow drop to both knees, then the head tips forward and stays low.
    const sink = at([0, 0, 1, 2, 4, 6, 8, 9, 8, 8, 9, 9, 9, 9, 8, 8]);
    const bow = at([0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 5, 5, 5, 5, 5, 5]);
    const hip = 34 + Math.min(sink, 7);
    const y = 27 + sink;
    hy = 2 + sink + Math.floor(bow / 2) + Math.max(0, bow - 3);
    for (const s of [-1, 1]) {
      const x = s < 0 ? 21 : 26,
        k = x + s * Math.min(2, sink);
      const foot = (s < 0 ? 19 : 28) + s * Math.floor(sink * 0.6);
      leg(x, hip + 1, k, Math.min(43, 37 + sink), foot, 42);
      shoe(foot, 41);
    }
    shorts(24, hip - 1);
    shirtAt(24, y, hip - 1);
    for (const s of [-1, 1]) {
      const x = s < 0 ? 19 : 28,
        hand = x + s * (2 + Math.floor(sink / 2));
      sleeve(x, y + 1, x + 3 * s, y + 4, hand, Math.min(43, y + 8));
    }
    head(bow);
    if (effects && bow >= 4) {
      const fall = step === 9 ? 0 : step === 10 ? 1 : 2;
      for (const [u, v] of [
        [0, 2],
        [3, 0],
        [6, 2],
      ])
        box(5 + u, hy + 1 + v, 5 + u, hy + 2 + v + fall, 'h');
    }
  }
  switch (pose) {
    case 'idle':
      front();
      head();
      break;
    case 'splash':
    case 'icon':
    case 'run':
      motion();
      head();
      break;
    case 'tired':
      tired();
      break;
    case 'rest':
      seated();
      break;
    case 'breathe':
      breathe();
      break;
    case 'finish':
      celebration();
      break;
    case 'down':
      discouraged();
      break;
  }
  return a;
}
module.exports = draw;
