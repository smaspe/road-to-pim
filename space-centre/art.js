/* art.js: the pictures of the space centre, drawn with the painter and the palette of ../sprites.
 * One unit is one art pixel. The origin of a building is on the ground, at the middle of its foot.
 * A building has a picture for the day and, as <id>-lit, only what shines at night. node art.js [folder] writes them as SVG files. */
'use strict';
const { INK: K, RAMPS: R, Grid, S, dither, shade, random } = require('../sprites/src/pixel.js');
const art = {}, RAMPED = new Set([...R.gold, ...R.stone, ...R.steel]);
const add = (id, g) => { art[id] = { x: -g.x, y: -g.y, w: g.cols, h: g.rows, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${g.x} ${g.y} ${g.w} ${g.h}" width="${g.w}" height="${g.h}">${g.svg()}</svg>` }; return g; };
const box = (x0, y0, x1, y1) => S.rect(x0, y0, x1 - x0, y1 - y0), flat = (ramp, k) => R[ramp][k];
// A wall between x0 and x1, darker towards the right, with a seam every `seam` pixels
const wall = (ramp, x0, x1, seam = 0, base = 1) => (x, y, i, j) => { const u = (x - x0) / (x1 - x0), k = u < 0.06 ? base - 1 : u > 0.8 || (u > 0.62 && dither((u - 0.62) * 5.5, i, j)) ? base + 1 : base; return R[ramp][Math.max(0, Math.min(3, seam && Math.floor(x - x0) % seam === seam - 1 ? k + 1 : k))]; };
const ball = (ramp, cx, cy, r) => (x, y, i, j) => shade(ramp, 0.05 + 0.85 * (((x - cx) * 0.75 + (y - cy) * 0.66) / r + 1) / 2, i, j, 0.5);

/* ---------- Assembly building. Its door is on the side of the launch pad and stands open. The game puts the rocket in it ---------- */
{
  const W = [-94, -158, 188, 160], g = new Grid(W, 1), lit = new Grid(W, 1), door = [-14, -100, 72, 0];
  g.lay(box(-90, -64, -28, 0), wall('sand', -90, -28, 12)).lay(box(-92, -70, -28, -63), wall('red', -92, -28)); // the offices
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) { const x = -84 + c * 12, y = -56 + r * 18, on = (r * 3 + c) % 4 === 1; g.lay(box(x, y, x + 8, y + 9), (a, b) => (a - x + b - y < 6 ? R.glass[1] : R.glass[2])); if (on || (r + c) % 3 === 0) lit.lay(box(x, y, x + 8, y + 9), (a, b) => (b < y + 2 ? R.gold[1] : R.gold[0]), null); }
  g.lay(box(-32, -128, 90, 0), wall('hull', -32, 90, 12)).lay(box(-32, -128, 90, -120), wall('red', -32, 90));
  g.lay(S.poly([[-36, -128], [-26, -144], [84, -144], [94, -128]]), (x, y, i, j) => (y < -143 ? R.steel[0] : Math.floor(x + 36) % 8 === 7 ? R.steel[3] : R.steel[x > 68 || (x > 54 && (i + j) % 2) ? 2 : 1]));
  g.lay(box(-16, -150, 0, -144), wall('steel', -16, 0)).lay(box(44, -149, 56, -144), wall('steel', 44, 56)); // fans on the roof
  // The hall behind the door: dark at the back, with galleries on both sides and a crane
  const [l, t, r, b] = door;
  g.lay(box(l - 3, t - 3, r + 3, b), (x, y) => (y < t ? R.steel[1] : R.steel[x < l ? 1 : 2]));
  g.lay(box(l, t, r, b), (x, y, i, j) => (y > -7 ? R.stone[(i >> 2) % 2 ? 2 : 3] : shade(['#33415f', '#26314e', '#1d2540', '#1b2238'], (Math.abs(x - (l + r) / 2) / 43) * 0.75 + (y - t) / 400, i, j, 0.6)), null);
  for (let y = t + 24; y < -10; y += 24) for (const [a, c] of [[l, l + 13], [r - 13, r]]) { g.lay(box(a, y, c, y + 2), flat('gold', 2), null).lay(box(a, y - 6, c, y - 5), flat('gold', 3), null); for (let x = a + 2; x < c; x += 5) g.lay(box(x, y - 6, x + 1, y), flat('gold', 3), null); }
  g.lay(box(l, t + 3, r, t + 7), flat('gold', 1), null).lay(box(l, t + 6, r, t + 7), flat('gold', 2), null).lay(box(22, t + 7, 36, t + 11), flat('gold', 2), null).lay(box(28, t + 11, 29, t + 17), flat('steel', 1), null);
  // By night the lamps in the hall show all of it
  lit.lay(box(l, t, r, b), (x, y, i, j) => { const c = g.px[j][i]; return c && RAMPED.has(c) ? c : shade(['#6f7f9c', '#53648a', '#3f4d70', '#33415f'], Math.abs(x - (l + r) / 2) / 43 * 0.7 + (y - t) / 330, i, j, 0.6); }, null);
  for (const x of [l + 18, 28, r - 18]) { g.lay(box(x - 4, t, x + 4, t + 2), flat('hull', 0), null); lit.lay(box(x - 4, t, x + 4, t + 2), '#fffbe6', null); }
  g.lay(box(-94, -3, 94, 1), flat('steel', 3));
  // A flag pole on the lower roof
  g.lay(box(-75, -128, -73, -70), flat('steel', 1)).lay(S.disc(-74, -130, 2), flat('gold', 1));
  add('hall', g); add('hall-lit', lit);
}
/* The flag, in four frames, blown to the right */
for (let f = 0; f < 4; f++) {
  const rocket = ['..h..', '.hhH.', '.hbH.', '.hhH.', 'chhHC', 'c.g.C'], ink = { h: R.hull[0], H: R.hull[1], b: R.glass[2], c: R.red[0], C: R.red[1], g: R.gold[0] };
  const g = new Grid([-1, -4, 30, 24], 1), wave = x => Math.round(1.3 * Math.sin(x / 4.2 - f * Math.PI / 2) * Math.min(1, x / 8));
  g.lay((x, y) => { const v = y - wave(x); return x > 0 && v > 0 && v < 15 && x < 22 + Math.abs(v - 7.5) * 0.7; }, (x, y) => ink[(rocket[Math.floor((y - wave(x) - 1.5) / 2)] || '')[Math.floor((x - 5) / 2)]] || R.steel[Math.cos(x / 4.2 - f * Math.PI / 2) < -0.6 ? 3 : 2]);
  add('flag-' + (f + 1), g);
}

/* ---------- R&D: a glass house with plants, a workshop with big windows, and a flask on the roof ---------- */
{
  const W = [-76, -122, 152, 124], g = new Grid(W, 1), lit = new Grid(W, 1);
  // The glass house
  const cx = -44, hit = S.any((x, y) => Math.hypot(x - cx, y + 18) < 28 && y < -17, box(cx - 28, -18, cx + 28, 0));
  g.lay(hit, (x, y, i, j) => (y > -5 ? R.steel[2] : shade('glass', 0.15 + ((x - cx) / 28 + 1) * 0.3 + (y + 46) / 160, i, j, 0.6)));
  const r = random(5); for (let k = 0; k < 9; k++) { const x = cx - 23 + k * 5.7, h = 7 + r() * 15, q = 3 + r() * 3; g.lay(box(x - 0.5, -h, x + 0.5, -5), flat('leaf', 3), null).lay(S.disc(x, -h - 2, q), ball('leaf', x, -h - 2, q), null); }
  g.lay((x, y) => hit(x, y) && y < -5 && (Math.abs(((x - cx) + 28) % 14 - 7) < 0.6 || Math.abs(y + 19) < 0.6 || Math.abs(y + 34) < 0.6), flat('hull', 1), null);
  lit.lay((x, y) => hit(x, y) && y < -5, (x, y, i, j) => (dither(0.42, i, j) ? '#d8e58a' : null), null); lit.px = lit.px.map(row => row.map(c => c || null));
  // The workshop
  g.lay(box(-18, -58, 72, 0), wall('hull', -18, 72, 15)).lay(box(-20, -64, 74, -57), wall('steel', -20, 74));
  g.lay(box(-18, -31, 72, -28), wall('red', -18, 72), null);
  const pane = (x0, y0, x1, y1, inside) => { g.lay(box(x0, y0, x1, y1), (x, y) => (x - x0 + y - y0 < 9 ? R.glass[1] : R.glass[2])); lit.lay(box(x0, y0, x1, y1), (x, y) => (y < y0 + 2 ? '#fffbe6' : R.gold[0]), null); for (const q of [g, lit]) inside?.(q, q === lit); };
  const jar = (x, y, h, c) => q => q.lay(box(x - 2, y - h, x + 2, y), c, null).lay(box(x - 1, y - h - 3, x + 1, y - h), flat('hull', 0), null);
  pane(-10, -51, 18, -35, q => { jar(-5, -36, 5, R.red[1])(q); jar(2, -36, 7, R.sea[2])(q); jar(9, -36, 4, R.leaf[2])(q); q.lay(box(-10, -37, 18, -35), flat('wood', 2), null); });
  pane(26, -51, 62, -35, q => { q.lay(box(32, -37, 34, -46), flat('steel', 3), null).lay(S.disc(33, -45, 3), flat('red', 1), null).lay(box(44, -45, 56, -38), flat('steel', 3), null).lay(box(46, -43, 54, -40), flat('sea', 0), null).lay(box(26, -37, 62, -35), flat('wood', 2), null); });
  pane(-10, -23, 12, -10); pane(46, -23, 64, -10);
  g.lay(box(20, -22, 38, 0), flat('steel', 2)).lay(box(28, -22, 30, 0), flat('steel', 3), null).lay(box(22, -18, 27, -10), flat('glass', 1), null).lay(box(31, -18, 36, -10), flat('glass', 1), null); lit.lay(box(22, -18, 27, -10), flat('gold', 0), null).lay(box(31, -18, 36, -10), flat('gold', 0), null);
  g.lay(box(16, -26, 42, -22), wall('red', 16, 42));
  // Chimney and the flask, the same sign as science has on every screen
  g.lay(box(54, -86, 62, -64), wall('sand', 54, 62)).lay(box(52, -90, 64, -85), wall('red', 52, 64));
  g.lay(box(0, -68, 32, -64), wall('steel', 0, 32));
  const flask = S.any(box(12, -112, 20, -94), S.poly([[12, -96], [20, -96], [32, -72], [30, -68], [2, -68], [0, -72]]));
  g.lay(flask, (x, y, i, j) => (y > -84 ? shade([R.gold[0], R.gold[1], R.gold[2]], (x - 2) / 34, i, j) : x < 13.5 + (y > -96 ? -(y + 96) * 0.5 : 0) ? R.glass[0] : R.glass[1])).lay(box(9, -115, 23, -111), flat('hull', 0));
  lit.lay((x, y) => flask(x, y) && y > -84, (x, y) => (y < -82 ? '#fffbe6' : R.gold[0]), null);
  g.lay(S.any(S.disc(12, -76, 1.6), S.disc(20, -73, 2), S.disc(17, -80, 1.2)), flat('hull', 0), null);
  g.lay(box(-75, -3, 75, 1), flat('steel', 3));
  add('lab', g); add('lab-lit', lit);
}

/* ---------- Tracking station: a control room with a row of windows, and the dish on its roof, which the game turns ---------- */
{
  const W = [-66, -76, 132, 78], g = new Grid(W, 1), lit = new Grid(W, 1);
  g.lay(box(-58, -34, 58, 0), wall('sea', -58, 58, 0)).lay(box(-61, -40, 61, -33), wall('hull', -61, 61));
  g.lay(box(-52, -28, 24, -13), (x, y) => ((x + 52) % 13 < 1.2 ? K : (x + 52) % 13 + (y + 28) < 8 ? R.glass[1] : R.glass[2]));
  lit.lay(box(-52, -28, 24, -13), (x, y) => ((x + 52) % 13 < 1.2 ? null : y < -26 ? '#dff5e6' : R.glass[1]), null);
  for (const q of [g, lit]) for (let k = 0; k < 5; k++) { const x = -48 + k * 15; q.lay(box(x, -19, x + 7, -14), k % 2 ? flat('gold', 1) : flat('red', 0), null); if (k !== 2 && k < 4) q.lay(S.disc(x + 11, -18, 2), flat('wood', 1), null).lay(box(x + 9, -16, x + 13, -13), flat('hull', 1), null); }
  g.lay(box(34, -24, 48, 0), wall('steel', 34, 48, 0, 2)).lay(box(37, -20, 45, -10), flat('glass', 1), null).lay(box(31, -28, 51, -24), wall('red', 31, 51)); lit.lay(box(37, -20, 45, -10), flat('gold', 0), null);
  // The foot of the dish, and a mast
  g.lay(S.poly([[-26, -40], [-18, -66], [-2, -66], [6, -40]]), wall('steel', -26, 6)).lay(box(-22, -70, 2, -64), wall('steel', -22, 2, 0, 2));
  g.lay(box(42, -72, 44, -40), flat('steel', 1)).lay(box(38, -60, 48, -58), flat('steel', 2)).lay(box(39, -52, 47, -50), flat('steel', 2));
  g.lay(box(-65, -3, 65, 1), flat('steel', 3));
  add('station', g); add('station-lit', lit);
}
// The dish: turned 14 to 62 degrees from straight up, to the right
for (let n = 0; n < 7; n++) {
  const a = (14 + n * 8) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), g = new Grid([-54, -62, 108, 104], 1), at = (x, y) => [x * c + y * s, -x * s + y * c], to = (x, y) => [x * c - y * s, x * s + y * c];
  g.lay(S.line([to(-14, -14), to(0, -42), to(14, -14)], 1), flat('steel', 2)).lay(S.disc(...to(0, -43), 3.4), flat('red', 1));
  g.lay((x, y) => { const [u, v] = at(x, y); return v > -22 && v < -2 - 20 * (u / 46) ** 2 && Math.abs(u) < 46; }, (x, y, i, j) => { const [u] = at(x, y); return R.hull[u > 22 || (u > 8 && dither((u - 8) / 14, i, j)) ? 2 : u < -28 ? 0 : 1]; });
  g.lay((x, y) => { const [u, v] = at(x, y); return (u / 46) ** 2 + ((v + 22) / 5.5) ** 2 < 1; }, (x, y) => R.steel[at(x, y)[0] > 14 ? 1 : 0]).lay(S.disc(0, 0, 6), (x, y) => R.steel[x + y > 2 ? 3 : 2]);
  add('dish-' + (n + 1), g);
}

/* ---------- The launch pad, further off: part of the view, nothing to click ---------- */
{
  const g = new Grid([-50, -112, 100, 114], 1);
  for (let y = -10; y > -88; y -= 11) { g.lay(S.line([[-24, y - 11], [-11, y]], 0.6), flat('red', 3), null).lay(S.line([[-24, y], [-11, y - 11]], 0.6), flat('red', 2), null).lay(box(-24, y - 11, -11, y - 10), flat('red', 1), null); }
  g.lay(box(-26, -98, -23, -8), flat('red', 1)).lay(box(-12, -98, -9, -8), flat('red', 2)).lay(box(-28, -101, -7, -98), flat('steel', 2)).lay(box(-18, -108, -17, -101), flat('steel', 1), null).lay(S.disc(-17.5, -109, 1.6), flat('red', 1));
  for (const y of [-72, -44]) g.lay(box(-9, y, 4, y + 3), flat('steel', 1)).lay(box(3, y - 1, 6, y + 4), flat('steel', 3));
  g.lay(S.poly([[-48, 1], [-40, -8], [40, -8], [48, 1]]), wall('steel', -48, 48)).lay(box(-42, -11, 42, -7), (x, y) => (y < -10 ? R.stone[0] : Math.abs(x) > 20 ? (Math.floor(x + 60) % 6 < 3 ? K : R.gold[1]) : R.stone[1])).lay(S.poly([[-9, -11], [15, -11], [12, 1], [-6, 1]]), K, null);
  g.lay(box(26, -30, 38, -11), wall('hull', 26, 38)).lay(S.disc(32, -31, 6), ball('hull', 32, -31, 6)).lay(box(26, -22, 38, -20), flat('red', 1), null); // a fuel tank
  add('pad', g);
}

/* ---------- Trees, a truck, people ---------- */
const clump = (id, w, h, trunk, balls) => { const g = new Grid([-w / 2, -h, w, h + 2], 1); if (trunk) g.lay(box(-1.5, -trunk, 1.5, 1), x => R.wood[x > 0 ? 2 : 1]); for (const [x, y, q] of balls) g.lay(S.disc(x, y, q), null, K); g.each((x, y, i, j) => { for (const [a, b, q] of balls) if (Math.hypot(x - a, y - b) < q) g.px[j][i] = ball('leaf', a, b, q)(x, y, i, j); }); add(id, g); };
clump('tree', 38, 48, 20, [[8, -23, 9], [-8, -24, 9], [0, -34, 13], [-2, -22, 7]]); clump('tree-small', 26, 32, 13, [[5, -15, 6], [-5, -16, 6], [0, -22, 8]]); clump('bush', 24, 12, 0, [[6, -4, 4.4], [-6, -4, 4.6], [0, -5.4, 5]]);
{ const g = new Grid([-15, -62, 30, 64], 1); g.lay(box(-1.5, -12, 1.5, 1), x => R.wood[x > 0 ? 2 : 1]); for (const [y, w, h] of [[-8, 13, 26], [-22, 11, 24], [-35, 8, 24]]) g.lay(S.poly([[0, y - h], [w, y], [w * 0.5, y - 1.4], [0, y], [-w * 0.5, y - 1.4], [-w, y]]), (x, v, i, j) => shade('leaf', 0.42 + x / w * 0.4 + (v - y + h) / h * 0.12, i, j)); add('pine', g); }
{ // A truck on its way to the pad with a tank
  const g = new Grid([-26, -22, 52, 23], 1);
  g.lay(S.soft(-23, -18, 32, 11, 3), (x, y) => R.hull[y > -10 ? 2 : y < -16 ? 0 : 1]).lay(box(-17, -18, -14, -7), flat('red', 1), null).lay(box(-24, -7, 12, -4), flat('steel', 2));
  g.lay(S.poly([[12, -16], [19, -16], [23, -10], [23, -4], [12, -4]]), wall('red', 8, 24)).lay(S.poly([[15, -14], [18.5, -14], [21, -10], [15, -10]]), flat('glass', 1), null);
  for (const x of [-18, -9, 17]) g.lay(S.disc(x, -3, 3.4), (a, b) => (Math.hypot(a - x, b + 3) < 1.6 ? R.stone[1] : R.soot[2]));
  add('truck', g);
}
// People, ten pixels tall, walking in two frames: an engineer, a scientist and an astronaut
const PEOPLE = { engineer: { h: R.gold[1], s: '#e8b48c', b: R.red[1], l: R.steel[3] }, scientist: { h: R.wood[2], s: '#b87a5a', b: '#fff6dc', l: R.steel[2] }, crew: { h: R.wood[0], s: '#ffd2a8', b: R.gold[1], l: R.gold[2] } };
for (const [who, c] of Object.entries(PEOPLE)) [['.hhh.', '.hss.', '.sss.', '.bbb.', 'bbbbb', 's.b.s', '.bbb.', '.l.l.', 'l...l'], ['.hhh.', '.hss.', '.sss.', '.bbb.', '.bbb.', '.sbs.', '.bbb.', '..l..', '..l..']].forEach((rows, f) => {
  const g = new Grid([-4, -10, 8, 11], 1); rows.forEach((row, j) => [...row].forEach((ch, i) => { if (c[ch]) g.px[j + 1][i + 1] = c[ch]; })); add(`${who}-${f + 1}`, g.outline());
});

module.exports = art;
if (require.main === module) { const fs = require('fs'), dir = process.argv[2] || 'art'; fs.mkdirSync(dir, { recursive: true }); for (const [id, a] of Object.entries(art)) fs.writeFileSync(`${dir}/${id}.svg`, a.svg); console.log(Object.keys(art).length, 'pictures'); }
