/* crew.js: the astronauts, as faces in cabin windows and as whole figures 1.75 m tall.
 * Three people, always in this order, so that a crew looks the same inside and outside.
 */
'use strict';
const { INK: K, RAMPS: R, Grid, S } = require('./pixel.js');

const PEOPLE = [
  { skin: ['#ffd9b0', '#e8a878'], blush: '#ff9d86', hair: '#d9622b', style: 'short', trim: 'red' },
  { skin: ['#b8774c', '#8a5036'], blush: '#d9704e', hair: '#241c2c', style: 'curls', trim: 'gold' },
  { skin: ['#eebb84', '#c98a58'], blush: '#e88a6a', hair: '#4a2c3a', style: 'bob', trim: 'glass' },
];
// A letter a pixel: h hair, s skin, d shaded skin, e eye, b blush. No mouth: at this size it reads as a grimace.
const FACES = {
  short: ['.hhhhhh.', 'hhhhhhhh', 'hhhhsssh', 'sssssssd', 'ssessesd', 'ssessesd', 'sbssssbd', '.sssssd.'],
  curls: ['hhhhhhhh', 'hhhhhhhh', 'hhhhhhhh', 'hhsssshh', 'ssessesd', 'ssessesd', 'sbssssbd', '.sssssd.'],
  bob: ['.hhhhhh.', 'hhhhhhhh', 'hhhhsshh', 'hhssssdh', 'hsessedh', 'hsessedh', 'hbssssbh', 'hhssssdh'],
};
function face(who, i, j) {
  const p = PEOPLE[who % PEOPLE.length], c = (FACES[p.style][j] || '')[i];
  return !c || c === '.' ? null : { h: p.hair, s: p.skin[0], d: p.skin[1], e: K, b: p.blush }[c];
}
// A lit cabin window, 12 pixels across, with someone in it. dx and dy are from its centre.
function window_(who, dx, dy) { // who null: nobody is in it
  const d = Math.hypot(dx, dy);
  if (d > 30) return undefined;
  if (d > 25.5) return K;
  if (d > 20.5) return R.steel[dx + dy < 0 ? 0 : 2];
  return (who !== null && face(who, Math.floor(dx / 5) + 4, Math.floor(dy / 5) + 4)) || (dx + dy < -14 ? R.glass[1] : R.glass[3]);
}

// Limbs are [from, joint, to]. The origin is on the ground between the feet; 'float' has it at the chest.
const POSES = {
  stand: { box: [-50, -175, 100, 175], head: [0, -135], chest: [0, -81], arms: [[[-23, -95], [-34, -79], [-32, -59]], [[23, -95], [34, -79], [32, -59]]], legs: [[[-11, -53], [-12, -30], [-13, -9]], [[11, -53], [12, -30], [13, -9]]] },
  wave: { box: [-65, -175, 130, 175], head: [0, -135], chest: [0, -81], arms: [[[-23, -95], [-34, -79], [-32, -59]], [[23, -95], [43, -101], [50, -125]]], legs: [[[-11, -53], [-13, -30], [-15, -9]], [[11, -53], [13, -30], [15, -9]]] },
  float: { box: [-75, -95, 150, 190], head: [5, -50], chest: [0, 2], arms: [[[-23, -12], [-44, -14], [-58, -30]], [[23, -12], [42, 0], [56, -14]]], legs: [[[-11, 30], [-20, 50], [-38, 62]], [[11, 30], [20, 52], [10, 72]]] },
};
function figure(pose, who) {
  const P = POSES[pose], g = new Grid(P.box), trim = R[PEOPLE[who].trim], [hx, hy] = P.head, [cx, cy] = P.chest;
  const limb = ([a, b, c], r, right) => g.lay(S.line([a, b, c], r), (x, y, i, j) => (right ? R.hull[(i + j) % 2 && x < b[0] ? 1 : 2] : R.hull[x < b[0] - 1 ? 0 : 1]));
  g.lay(S.soft(cx - 33, cy - 27, 66, 43, 8), x => R.steel[x < cx ? 1 : 2]); // backpack
  P.legs.forEach((l, i) => { limb(l, 9, i); g.lay(S.soft(l[2][0] - 10, l[2][1] - 4, 20, 13, 3), i ? '#38405c' : '#5a6884'); });
  g.lay(S.soft(cx - 24, cy - 26, 48, 60, 9), (x, y, i, j) => {
    if (y > cy + 14 && y < cy + 20) return trim[x > cx + 9 ? 2 : 1];
    if (x > cx - 13 && x < cx + 12 && y > cy - 11 && y < cy + 4) return y < cy - 5 ? R.steel[3] : x < cx - 6 ? R.red[1] : x < cx + 2 ? R.gold[1] : R.glass[1];
    return R.hull[x < cx - 9 ? 0 : x < cx + 9 ? 1 : (i + j) % 2 && x < cx + 15 ? 1 : 2];
  });
  P.arms.forEach((a, i) => { limb(a, 7.5, i); g.lay(S.disc(...a[2], 7.5), trim[i ? 2 : 1]); });
  g.lay(S.disc(hx, hy, 34), (x, y) => R.hull[x - hx + y - hy < -26 ? 0 : x - hx + (y - hy) * 0.6 > 22 ? 2 : 1]);
  const ox = Math.round((hx - g.x) / 5), oy = Math.round((hy - g.y) / 5);
  for (let j = -5; j < 5; j++) for (let i = -5; i < 5; i++) { // the visor, with the face behind it
    const side = i === -5 || i === 4, end = j === -5 || j === 4;
    if (!(side && end)) g.px[oy + j][ox + i] = side || end ? K : face(who, i + 4, j + 4) || R.glass[3];
  }
  g.px[oy - 3][ox - 4] = g.px[oy - 4][ox - 3] = R.hull[0];
  g.lay(S.soft(hx - 40, hy - 6, 6, 15, 2), trim[1]);
  return g;
}
module.exports = { PEOPLE, POSES, face, window: window_, figure };
