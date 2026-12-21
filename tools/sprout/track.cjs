// All poses share a 56px grid. The static launcher retains the original side pose.
const hairTop = [
  '..............nnnn....',
  '.............nbbn.....',
  '....nnnnn...nbbn......',
  '.....nbbbn.nbmn.......',
  '......nnmbnbmn........',
  '........nmbmn.........',
  '......nnnnnnnnnn......',
  '....nnbbbbbbbbbbnn....',
  '...nbbbbbbbbbbbbbbn...',
  '..nbbbbbbbbbbbbbbbbn..',
  '.nbbbbbbbbbbbbbbbbbbn.',
  '.nbbbbbbbbbbbbbbbbbbn.',
  'nbbbbbbbbbbbbbbbbbbbbn',
];
const headFront = hairTop.concat([
  'nbbbbbbbmbbbbbbbmbbbbn',
  'nbbbbbbmbbbbbbmnmbbbbn',
  'nbbbmbbnnmbbbmnwnmbbbn',
  'nmbmbmnwwnmbmnwwwmmbmn',
  '.nmmnnwwwwnnnwwwwwnmn.',
  '.nnnwwEEwwwwwwEEwwnnn.',
  'owwwwwEEwwwwwwEEwwwwwo',
  'orwwwwEEwwwwwwEEwwwwro',
  'owwwwwEEwwwwwwEEwwwwwo',
  '.oowwwwwwwwwwwwwwwwoo.',
  '...owwwwwwwwwwwwwwo...',
  '....oooooooooooooo....',
]);
const headSide = hairTop.concat([
  'nbbbbbbbbbbbmbbbbbbbbn',
  'nbbbbbbbbbbmmbbbbnmbbn',
  'nbbbbbbbbbmnmbbbnwnbmn',
  'nmbbmbbbmmnwnmbnwwwnn.',
  '.nmmmnnnnwwwwnnwwwwwo.',
  '..nnnwwwwEEwwwwwEEwwo.',
  '.owwwwwwwEEwwwwwEEwwo.',
  '.orwwwwwwEEwwwwwEEwwo.',
  '.owwwwwwwEEwwwwwEEwwo.',
  '..oowwwwwwwwwwwwwwwwo.',
  '....owwwwwwwwwwwwwwo..',
  '.....oooooooooooooo...',
]);

// Aligned with the running hair masks. Leave the forehead behind each fringe.
const runningFace = [
  '......oooooooooooo.....',
  '....oowwwwwwwwwwwwoo...',
  '...owwwwwwwwwwwwwwwwo..',
  '...owwwwwwwwwwwwwwwwo..',
  '...owwwwwwwwwwwwwwwwwo.',
  '...owwwwwwwwwwwwwwwwwo.',
  '...owwwwwwwwwwwwwwwwwo.',
  '...oooowwwwwEEwwwwEEwo.',
  '...owwwwwwwwEEwwwwEEwo.',
  '...owwrwwwwwEEwwwwEEwo.',
  '...owwwwwwwwEEwwwwEEwo.',
  '....ooowwwwwwwwwwwwwwo.',
  '.......owwwwwwwwwwwwo..',
  '........oooooooooooo...',
];

const outline = {
  face: '352051',
  tuckedFace: '352051',
  hair: '211d4b',
  body: '422955',
  cloth: '332b5d',
  pant: '2a2450',
  fx: '2a2450',
};
function palette(layer, dye) {
  // Undyed starter artwork keeps its original navy palette.
  const fill = dye ? dye.displayHex.slice(1) : '43427a';
  const dark = dye ? dye.shade.slice(1) : '373463';
  return {
    K: outline[layer],
    '#': outline[layer],
    S: 'ffdab7',
    P: 'ffdab7',
    F: layer === 'body' ? 'f6ad89' : 'ffdab7',
    W: 'fffdf8',
    L: 'fffdf8',
    H: fill,
    h: fill,
    D: dark,
    n: '211d4b',
    m: dark,
    b: fill,
    w: 'ffdab7',
    o: '352051',
    r: 'ed9576',
    E: '221c43',
  };
}

for (const [rows, side] of [
  [headSide, true],
  [headFront, false],
]) {
  for (const [y, x, n] of [
    [9, 5, 1],
    [10, 4, 2],
    [11, 3, 2],
    [12, 2, 2],
    [13, 2, 1],
    [11, 16, 1],
    [12, 15, 2],
    [13, 14, 2],
    [14, 13, 1],
    [10, 19, 1],
    [11, 19, 2],
    [12, 19, 2],
    [13, 20, 1],
  ]) {
    const p = side ? x : x - 1;
    rows[y] = rows[y]
      .split('')
      .map((k, i) => (i >= p && i < p + n && k === 'b' ? 'm' : k))
      .join('');
  }
}
// Lowered poses slide the fringe over the face.
const fringe = (head) => head.slice(0, 19).map((row) => row.replace(/[^nmb]/g, '.'));
module.exports = {
  palette,
  headFront,
  headSide,
  runningFace,
  frontHair: fringe(headFront),
  sideHair: fringe(headSide),
};
