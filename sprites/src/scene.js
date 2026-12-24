/* scene.js: everything that is not a rocket part: effects, places, planets and icons.
 * Each entry is { grid, meta }. meta.w and meta.h are metres, or null where the game picks the size.
 */
'use strict';
const { INK: K, RAMPS: R, Grid, S, seg, dither, shade, random, noise } = require('./pixel.js');
const crew = require('./crew.js');

const out = {};
const add = (id, grid, meta) => { if (out[id]) throw new Error('Two sprites named ' + id); out[id] = { grid, meta: { w: null, h: null, anchor: [0.5, 0.5], ...meta } }; };
const anchorOf = g => [-g.x / g.w, -g.y / g.h].map(v => +v.toFixed(4));
// Shading for a ball: light comes from the upper left.
const ball = (ramp, cx, cy, r, from = 0.05, to = 0.95) => (x, y, i, j) => shade(ramp, from + (to - from) * (((x - cx) * 0.75 + (y - cy) * 0.66) / r + 1) / 2, i, j, 0.5);

/* ---------- Engine flames: origin at the nozzle, pointing down ---------- */
const FIRE = [R.hull[0], R.gold[0], R.gold[1], R.red[0], R.red[1]], LOOP = [0, 1, 2, 3, 4, 5]; // six frames that run on from the last into the first
LOOP.forEach(n => {
  const f = n / 6 * 6.2832, len = 382 + 16 * Math.sin(f);
  const g = new Grid([-70, 0, 140, 400]).paint((x, y, i, j) => {
    const t = y / len, side = x < 0 ? 1.7 : 0, u = Math.abs(x + 9 * t * Math.sin(y / 46 - f)) / 50; if (t > 1) return null;
    const lick = 0.5 * Math.sin(y / 21 - f + side) + 0.35 * Math.sin(y / 10.5 - 2 * f - side) + 0.25 * Math.sin(y / 6.2 - 3 * f + 2 * side); // tongues that run down the flame
    const e = (t < 0.14 ? 0.86 + t * 1.6 : 1.09 - (t - 0.14) * 1.2) + lick * (0.04 + t * 0.3); if (u > e) return null;
    const v = u / e * 0.5 + t * 0.72 + lick * 0.05, beat = Math.abs(((t * 5.2 - n / 6) % 1 + 1) % 1 - 0.5) / 0.2; // bright beads that move down the middle
    return t < 0.55 && beat < 1 && u < 0.34 * (1 - t) * Math.sqrt(1 - beat * beat) ? '#ffffff' : shade(FIRE, v * 0.95, i, j, 0.4);
  });
  add(`flame-sea-${n + 1}`, g, { unitWidth: 100, anchor: [0.5, 0], frame: n + 1, frames: 6, note: 'Scale so that unitWidth equals the engine\'s exitWidth. Stretch the height with throttle.' });
});
// Fire that has hit the ground and runs along it, to the right.
LOOP.forEach(n => {
  const f = n / 6 * 6.2832, len = 375 + 20 * Math.sin(f + 1);
  const g = new Grid([0, -100, 400, 105]).paint((x, y, i, j) => {
    const t = x / len; if (t > 1) return null;
    const lick = 0.5 * Math.sin(x / 24 - f) + 0.35 * Math.sin(x / 11 - 2 * f + 1) + 0.2 * Math.sin(x / 6 - 3 * f), high = (30 + 50 * Math.sin(Math.min(1, t * 1.9 + 0.12) * 2.6)) * (1 - t ** 3) * (0.82 + 0.4 * lick);
    const v = -y / high; return v > 1 ? null : shade(FIRE, 0.08 + t * 0.62 + Math.max(0, v) * 0.42 - lick * 0.06, i, j, 0.4);
  });
  add(`fire-ground-${n + 1}`, g, { unitWidth: 400, anchor: anchorOf(g), frame: n + 1, frames: 6, note: 'Flame that spreads along the ground, to the right. Mirror it for the left.' });
});
add('fire-glow', new Grid([-250, -250, 500, 500], 10).paint((x, y, i, j) => {
  const d = Math.hypot(x, y) / 245; return d > 1 ? null : d < 0.4 && dither((0.4 - d) * 5, i, j) ? '#ffc85a70' : dither((1 - d) * 1.5, i, j) ? '#e2703048' : null;
}), { note: 'Light around a flame, over whatever is behind it.' });
[[380, 0], [360, 1], [394, 2]].forEach(([len, f], n) => {
  const g = new Grid([-130, 0, 260, 400]).paint((x, y, i, j) => {
    const t = y / len, w = 46 + 80 * Math.sin(Math.min(1, t * 1.25) * 1.5708), u = Math.abs(x) / w; if (u > 1 || t > 1) return null;
    const core = Math.abs(x) / (42 * (1 - t * 1.7)); if (t < 0.55 && core >= 0 && core < 1) return shade([R.blue[0], R.blue[0], R.blue[1]], core * 0.9, i, j, 0.6);
    const thick = (1 - u ** 2) * (1 - t) ** 1.2 * 1.25 + 0.04 * Math.sin(y / 11 + f * 2);
    return thick > 0.13 && dither(thick, i, j) ? R.blue[u < 0.45 && t < 0.5 ? 1 : 2] : null;
  });
  add(`flame-vac-${n + 1}`, g, { unitWidth: 100, anchor: [0.5, 0], frame: n + 1, frames: 3, note: 'For thin air and space. Scale as for flame-sea.' });
});
[[380, 0], [370, 1], [390, 2]].forEach(([len, f], n) => {
  const g = new Grid([-50, 0, 100, 400]).paint((x, y, i, j) => {
    const t = y / len, u = Math.abs(x) / (40 - 24 * t); if (u > 1 || t > 1) return null;
    if (u < 0.5 - t * 0.5) return u < 0.3 - t * 0.4 ? R.blue[0] : R.blue[1];
    const thick = (1.25 - u * 0.7) * (1.1 - t) + 0.03 * Math.sin(y / 14 + f * 2.1);
    return dither(thick, i, j) ? R.glass[u < 0.6 && t < 0.6 ? 1 : 2] : null;
  });
  add(`flame-ion-${n + 1}`, g, { unitWidth: 100, anchor: [0.5, 0], frame: n + 1, frames: 3, note: 'For the ion engine. Thin and steady. Scale as for flame-sea.' });
});
// A puff from a thruster, blowing to the right.
[0, 1, 2].forEach(f => add(`puff-${f + 1}`, new Grid([0, -30, 100, 60]).paint((x, y, i, j) => {
  const t = x / (70 + f * 15), w = 5 + 22 * t; return t < 1 && Math.abs(y) < w && dither((1.1 - t) * (1 - f * 0.25) * (1.2 - Math.abs(y) / w * 0.6), i, j) ? R.blue[t < 0.35 ? 0 : 1] : null;
}), { w: 1, h: 0.6, anchor: [0, 0.5], frame: f + 1, frames: 3, note: 'Gas from a thruster, blowing to the right.' }));

/* ---------- Smoke, explosions, reentry, debris ---------- */
for (let n = 1; n <= 3; n++) {
  const r = random(40 + n), puffs = [[0, 0, 52]], g = new Grid([-100, -100, 200, 200]);
  for (let k = 0; k < 7; k++) { const a = k / 7 * 6.283 + r(); puffs.unshift([Math.cos(a) * 45, Math.sin(a) * 40, 30 + r() * 16]); }
  for (const [x, y, q] of puffs) g.lay(S.disc(x, y, q), ball('smoke', x, y, q, 0.02, 0.8), null);
  add(`smoke-${n}`, g, { note: 'Grow and fade it over its life.' });
  const hot = new Grid([-100, -100, 200, 200]); for (const [x, y, q] of puffs) hot.lay(S.disc(x, y, q), (X, Y, i, j) => shade([R.gold[0], R.gold[1], R.red[0], R.red[1]], 0.05 + 0.8 * (((X - x) * -0.2 - (Y - y) * 0.9) / q + 1) / 2, i, j, 0.5), null); // lit from below by the flame
  add(`smoke-hot-${n}`, hot, { note: 'The same puff in the light of the flame. Fade it into the grey one.' });
}
for (let f = 1; f <= 6; f++) {
  const r = random(90 + f), g = new Grid([-100, -100, 200, 200]), max = [42, 74, 95, 97, 97, 97][f - 1];
  if (f <= 3) {
    const spikes = Array.from({ length: 22 }, (_, i) => (i % 2 ? 0.66 : 0.84 + r() * 0.16)), c = ['#ffffff', R.hull[0], R.gold[0], R.gold[1], R.red[0], R.red[1], R.red[2]];
    g.paint((x, y, i, j) => {
      const a = (Math.atan2(y, x) / 6.283 + 1) % 1 * 22, k = Math.floor(a), q = spikes[k % 22] + (spikes[(k + 1) % 22] - spikes[k % 22]) * (a - k), d = Math.hypot(x, y) / (max * q);
      return d < 1 ? shade(c, d * (0.75 + f * 0.08), i, j, 0.4) : null;
    });
  } else {
    const life = (f - 4) / 2, heat = [0.95, 0.6, 0.22][f - 4];
    for (let k = 12; k >= 0; k--) {
      const a = k * 2.4, d = (14 + 42 * Math.sqrt(k / 12)) * (0.95 + life * 0.22), q = (24 + r() * 13) * (1 - life * 0.45), x0 = Math.cos(a) * d, y0 = Math.sin(a) * d, lit = ball('soot', x0, y0, q, 0, 0.9);
      g.lay(S.disc(x0, y0, q), (x, y, i, j) => { const v = Math.hypot(x, y) / (100 * heat) + ((x - x0) + (y - y0)) / q * 0.16; return v < 0.92 ? shade([R.gold[0], R.gold[1], R.red[0], R.red[1], R.red[2]], v / 0.92, i, j, 0.4) : lit(x, y, i, j); }, null);
    }
  }
  add(`explosion-${f}`, g, { frame: f, frames: 6, note: 'Play once, about 80 ms a frame.' });
}
add('reentry-glow', new Grid([-90, -30, 180, 260]).paint((x, y, i, j) => {
  const u = Math.abs(x) / 88; if (u >= 1) return null;
  const d = y + 26 - 92 * (1 - Math.sqrt(1 - u * u)); if (d < 0) return null;
  const c = d < 12 ? R.hull[0] : d < 26 ? R.gold[0] : d < 46 ? R.gold[1] : R.red[d < 80 ? 0 : 1];
  return dither((1 - (d - 20) / 200) * (d < 34 ? 1 : 0.2 + 0.8 * u * u), i, j) ? c : null;
}), { unitWidth: 100, anchor: [0.5, 0.12], note: 'Origin is the leading face of the craft. Turn it so that up in the sprite is the direction of travel.' });
{
  const lit = ramp => (x, y, i, j) => shade(ramp, 0.5 + (x + y) / 110, i, j);
  add('debris-1', new Grid([-45, -45, 90, 90]).lay(S.poly([[-38, -18], [8, -36], [36, -8], [22, 28], [-12, 18], [-28, 32]]), (x, y, i, j) => (Math.abs(y + x * 0.25) < 8 ? R.red[x > 8 ? 2 : 1] : lit('hull')(x, y, i, j))), { w: 0.9, h: 0.9 });
  add('debris-2', new Grid([-45, -45, 90, 90]).lay(S.poly([[-36, 10], [-20, -30], [30, -24], [36, 12], [4, 34]]), lit('steel')).lay(S.any(S.disc(-10, -7, 5), S.disc(10, -12, 5)), K, null), { w: 0.9, h: 0.9 });
  add('debris-3', new Grid([-45, -45, 90, 90]).lay(S.line([[-32, 24], [-6, -26], [32, 12]], 7), lit('gold')), { w: 0.9, h: 0.9 });
}

/* ---------- Parachutes: origin where the lines meet the rocket. The game draws the lines, to the points in `lines` ---------- */
const PANELS = [-1, -0.55, 0, 0.55, 1];
// wide: half width at the foot; long: height of the cloth; away: from the rocket to the foot; round: 1 for a dome, less for a bundle that narrows to its foot.
function canopy(id, { wide, long, away, round = 1, lean = 0 }, note) {
  const top = -away - long, box = Math.ceil((wide * 1.12 + Math.abs(lean) + 10) / 5) * 5, g = new Grid([-box, top - 5, 2 * box, long + 15]), deep = Math.max(5, wide * 0.11);
  const half = t => (round === 1 ? (t < 0.94 ? Math.sqrt(1 - (1 - t / 0.94) ** 2) : 1) : 1.12 * Math.sin(Math.min(1, t + 0.02) * (3.14 - round * 1.3)) ** 0.6) * wide; // t: 0 at the top, 1 at the foot
  const foot = half(1), bend = t => lean * Math.sin(t * 5);
  g.paint((x, y, i, j) => {
    const t = (y - top) / long; if (t < 0 || t > 1) return null;
    const q = half(t), u = (x - bend(t)) / q; if (Math.abs(u) > 1) return null;
    const k = Math.min(3, PANELS.findIndex((e, n) => n && u <= e) - 1), at = (u - PANELS[k]) / (PANELS[k + 1] - PANELS[k]);
    if (y > -away - deep * Math.sin(at * Math.PI)) return null;
    const cloth = k % 2 ? R.cloud : R.red; if (k < 3 && (PANELS[k + 1] - u) * q < 5) return R.red[3]; // warm in the shade: a teal shade would vanish into the sky
    return cloth[u < -0.55 ? 1 : u < -0.2 ? (dither((u + 0.55) * 2.8, i, j) ? 0 : 1) : u < 0.3 ? 1 : dither((u - 0.3) * 2.4, i, j) ? 2 : 1];
  }).outline();
  add(id, g, { w: g.w / 100, h: g.h / 100, anchor: anchorOf(g), lines: (wide < 50 ? [0] : [-1, 0, 1]).map(e => [+((e * foot * 0.97 + bend(1)) / 100).toFixed(2), +((-away - 3) / 100).toFixed(2)]), note });
}
canopy('canopy-pack', { wide: 24, long: 60, away: 0, round: 0.2 }, 'The bundle on its way out. The game moves it away from the rocket.');
canopy('canopy-streamer', { wide: 40, long: 220, away: 420, round: 0.3, lean: 8 }, 'Out at full length, still empty.');
canopy('canopy-bunched-1', { wide: 100, long: 240, away: 430, round: 0.35, lean: 5 }, 'Held half folded. Swap with canopy-bunched-2.');
canopy('canopy-bunched-2', { wide: 94, long: 246, away: 430, round: 0.35, lean: -6 }, 'Held half folded.');
canopy('canopy-fill-1', { wide: 175, long: 280, away: 455, round: 0.7 }, 'Filling.');
canopy('canopy-fill-2', { wide: 255, long: 320, away: 485 }, 'Filling.');
canopy('canopy-fill-3', { wide: 330, long: 345, away: 515 }, 'Filling.');
canopy('canopy-open', { wide: 396, long: 360, away: 540 }, 'Full. For chute-s: scale by the square root of the drag area for others.');

/* ---------- Places: origin on the ground, bottom centre ---------- */
const ground = (id, w, h, draw, more = {}) => { const g = new Grid([-w * 50, -h * 100, w * 100, h * 100].map(Math.round)); draw(g); add(id, g, { w, h, anchor: [0.5, 1], ...more }); };
const flat = (ramp, k) => R[ramp][k];
const wall = (ramp, x0, x1, base = 1) => (x, y, i, j) => { const u = (x - x0) / (x1 - x0); return R[ramp][Math.min(3, base + (u > 0.8 || (u > 0.66 && dither((u - 0.66) * 7, i, j)) ? 1 : 0))]; };

ground('launch-pad', 16, 1.6, g => {
  g.lay(S.poly([[-790, 5], [-690, -108], [690, -108], [790, 5]]), (x, y, i, j) => (Math.floor((x + 800) / 80) !== Math.floor((x + 805) / 80) ? flat('steel', 3) : R.steel[x > 420 || (x > 300 && (i + j) % 2) ? 2 : 1]));
  g.lay(S.rect(-785, -155, 1570, 50), (x, y, i, j) => (y < -150 ? R.stone[0] : y < -125 && Math.abs(x) > 330 ? ((((i + j) % 8) + 8) % 8 < 4 ? K : R.gold[1]) : R.stone[y > -115 ? 2 : 1]));
  g.lay(S.poly([[-150, -160], [150, -160], [110, 5], [-110, 5]]), (x, y, i, j) => shade([R.steel[3], K], 0.2 + (y + 160) / 160, i, j));
}, { deck: 1.6, note: 'The rocket stands on the deck, 1.6 m up. The dark opening is the flame trench.' });
{
  const H = 1900, x0 = -105, x1 = 85, g = new Grid([-160, -H, 450, H]);
  for (let y = -60; y > -H + 260; y -= 190) { g.lay(S.line([[x0, y - 190], [x1, y]], 6), flat('red', 3), null); g.lay(S.line([[x0, y], [x1, y - 190]], 6), flat('red', 2)); g.lay(S.rect(x0, y - 198, x1 - x0, 15), flat('red', 1)); }
  g.lay(S.rect(x0 - 10, -H + 95, 25, H), flat('red', 1)).lay(S.rect(x1 - 15, -H + 95, 25, H), flat('red', 2));
  for (const y of [-1440, -860]) { g.lay(S.line([[x1, y + 95], [x1 + 140, y + 20]], 6), flat('steel', 2)); g.lay(S.rect(x1 + 5, y, 170, 25), (x, v) => R.steel[v < y + 8 ? 0 : 1]); g.lay(S.rect(x1 + 170, y - 15, 25, 55), flat('steel', 3)); }
  g.lay(S.rect(x0 - 40, -60, x1 - x0 + 80, 70), wall('steel', x0 - 40, x1 + 40)).lay(S.rect(x0 - 30, -H + 80, x1 - x0 + 60, 25), flat('steel', 2));
  g.lay(S.rect(-15, -H + 30, 10, 45), flat('steel', 1)).lay(S.disc(-10, -H + 20, 12), (x, y) => R.red[x < -10 && y < -H + 20 ? 0 : 1]);
  add('launch-tower', g, { w: 4.5, h: 19, anchor: anchorOf(g), note: 'Stands to the left of the rocket, arms reaching right.' });
}
ground('hangar', 30, 20, g => {
  g.lay(S.line([[1200, -1000], [1200, -1960]], 7), flat('steel', 1)).lay(S.poly([[1210, -1950], [1430, -1880], [1210, -1810]]), (x, y) => R.red[y > -1880 ? 2 : 1]);
  const seam = (x, w) => ((x % w) + w) % w < 5;
  g.lay(S.rect(600, -1000, 850, 1010), (x, y, i, j) => (seam(x - 600, 170) ? R.sand[3] : wall('sand', 600, 1450)(x, y, i, j)));
  g.lay(S.rect(595, -1000, 860, 70), (x, y, i, j) => wall('red', 600, 1450)(x, y, i, j));
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) g.lay(S.rect(700 + c * 180, -820 + r * 220, 115, 105), (x, y) => ((r * 3 + c) % 4 === 1 ? R.gold[0] : x - c * 180 + y - r * 220 < -70 ? R.glass[1] : R.glass[2]));
  g.lay(S.rect(-1400, -1500, 2000, 1510), (x, y, i, j) => (seam(x + 1400, 200) ? R.hull[x > 200 ? 3 : 2] : x > 300 ? R.hull[2] : x > 100 && dither((x - 100) / 200, i, j) ? R.hull[2] : R.hull[x < -1200 ? 0 : 1]));
  g.lay(S.rect(-1405, -1500, 2010, 90), (x, y, i, j) => R.red[x > 300 || (x > 100 && dither((x - 100) / 200, i, j)) ? 2 : 1]);
  g.lay(S.poly([[-1440, -1505], [-1300, -1700], [500, -1700], [640, -1505]]), (x, y, i, j) => (y < -1690 ? R.steel[0] : seam(x + 1400, 100) ? R.steel[3] : R.steel[x > 200 ? 2 : 1]));
  g.lay(S.rect(-1050, -1240, 760, 1250), (x, y) => (y > -330 ? (y > -320 ? '#141a30' : K) : seam(y + 1240, 75) ? R.steel[3] : R.steel[2]));
  g.lay(S.disc(150, -960, 190), (x, y, i, j) => (Math.abs((y + 960) + (x - 150) * 0.35) < 22 && Math.hypot(x - 150, y + 960) > 0 ? R.hull[0] : ball('red', 150, -960, 190, 0.1, 0.8)(x, y, i, j)));
  g.lay(S.rect(-1495, -35, 2990, 50), flat('steel', 3));
}, { note: 'The assembly building, for the background.' });
ground('tracking-dish', 9, 10, g => {
  g.lay(S.poly([[-120, 5], [-50, -470], [50, -470], [120, 5]]), (x, y, i, j) => R.steel[x > 25 || (x > 5 && (i + j) % 2) ? 2 : 1]).lay(S.rect(-225, -60, 450, 70), wall('steel', -225, 225, 2));
  const c = Math.cos(0.56), s = Math.sin(0.56), at = (x, y) => [x * c + (y + 520) * s, -x * s + (y + 520) * c], to = (x, y) => [x * c - y * s, x * s + y * c - 520]; // turned to look up and right
  g.lay(S.line([to(-120, -90), to(0, -330), to(120, -90)], 5), flat('steel', 2)).lay(S.disc(...to(0, -335), 26), flat('red', 1));
  g.lay((x, y) => { const [u, v] = at(x, y); return v > -170 && v < -20 - 150 * (u / 385) ** 2 && Math.abs(u) < 385; }, (x, y, i, j) => { const [u] = at(x, y); return R.hull[u > 170 || (u > 60 && dither((u - 60) / 110, i, j)) ? 2 : u < -220 ? 0 : 1]; });
  g.lay((x, y) => { const [u, v] = at(x, y); return (u / 385) ** 2 + ((v + 170) / 42) ** 2 < 1; }, (x, y) => R.steel[at(x, y)[0] > 100 ? 1 : 0]).lay(S.disc(0, -480, 45), (x, y) => R.steel[x + y > -470 ? 3 : 2]);
});
const clump = (g, balls, ramp) => { for (const [x, y, q] of balls) g.lay(S.disc(x, y, q), null, K); g.each((x, y, i, j) => { for (const [a, b, q] of balls) if (Math.hypot(x - a, y - b) < q) g.px[j][i] = ball(ramp, a, b, q)(x, y, i, j); }); return g; };
ground('tree-round', 4, 5, g => { g.lay(S.rect(-20, -210, 40, 220), x => R.wood[x > 3 ? 2 : 1]); clump(g, [[85, -235, 92], [-88, -245, 95], [0, -345, 140], [-20, -225, 70]], 'leaf'); });
ground('tree-pine', 3, 6.5, g => {
  g.lay(S.rect(-18, -120, 36, 130), x => R.wood[x > 0 ? 2 : 1]);
  for (const [y, w, h] of [[-90, 140, 270], [-230, 114, 250], [-370, 86, 260]]) g.lay(S.poly([[0, y - h], [w, y], [w * 0.5, y - 14], [0, y], [-w * 0.5, y - 14], [-w, y]]), (x, v, i, j) => shade('leaf', 0.42 + x / w * 0.4 + (v - y + h) / h * 0.12, i, j));
});
ground('bush', 2.4, 1.1, g => { clump(g, [[62, -42, 44], [-64, -44, 46], [0, -54, 48]], 'leaf'); });
const rock = ramp => (g, pts, facets) => { g.lay(S.poly(pts), flat(ramp, 1)); for (const [p, k] of facets) g.lay(S.poly(p), (x, y, i, j) => (k % 1 ? R[ramp][(i + j) % 2 ? Math.floor(k) : Math.ceil(k)] : R[ramp][k]), null); };
ground('rock-grey', 2.4, 1.4, g => rock('stone')(g, [[-112, 5], [-90, -70], [-30, -130], [44, -116], [98, -56], [112, 5]], [[[[-30, -130], [44, -116], [98, -56], [112, 5], [30, 5], [14, -74]], 2], [[[60, -100], [98, -56], [112, 5], [70, 5]], 3], [[[-88, -70], [-30, -128], [14, -74], [-40, -50]], 0]]));
ground('rock-rust', 2.8, 1.9, g => rock('rust')(g, [[-130, 5], [-110, -96], [-54, -120], [-22, -183], [46, -170], [82, -84], [128, -40], [132, 5]], [[[[-22, -183], [46, -170], [82, -84], [128, -40], [132, 5], [24, 5], [6, -96]], 2], [[[50, -160], [82, -84], [128, -40], [132, 5], [84, 5]], 3], [[[-108, -96], [-54, -120], [-24, -178], [6, -96], [-50, -74]], 0]]));
// Rusk: layered rock. A wobble keeps the sides from looking cut with a ruler.
const strata = (ramp, x0, x1, top) => { const wob = noise(6, 70, 3); return (x, y, i, j) => {
  const u = (x - x0) / (x1 - x0) + (wob(x, y) - 0.5) * 0.3, layer = Math.floor((y - top + 14 * wob(x * 0.5, 9)) / 35), base = y < top + 12 ? 0 : [1, 1, 2, 1, 2][((layer % 5) + 5) % 5];
  return R[ramp][Math.min(3, base + (u > 0.62 || (u > 0.45 && dither((u - 0.45) * 6, i, j)) ? 1 : 0))];
}; };
ground('mesa', 14, 6, g => {
  const w = noise(3, 60, 3), side = y => (y > -150 ? 520 + (y + 150) * 1.05 : 455 + (y + 600) * 0.13) + 60 * (w(5, y) - 0.5);
  g.lay((x, y) => y > -575 + 22 * w(x * 0.6, 3) && x > -side(y) && x < side(y * 0.98), strata('rust', -560, 560, -575));
}, { note: 'Rusk. Stands on the ground, for the background.' });
ground('arch', 9, 7, g => {
  const w = noise(14, 80, 3);
  g.lay((x, y) => { const a = 1 + 0.16 * (w(x, y) - 0.5), out = ((x + 10) / (400 * a)) ** 2 + ((y - 20) / (650 * a)) ** 2 < 1, hole = ((x - 30) / (205 * a)) ** 2 + ((y - 20) / (430 * a)) ** 2 < 1; return out && !hole; }, strata('rust', -400, 400, -640));
}, { note: 'Rusk. A natural arch.' });
ground('rock-dust', 1.8, 0.9, g => rock('rust')(g, [[-84, 5], [-70, -44], [-22, -80], [34, -72], [74, -36], [84, 5]], [[[[34, -72], [74, -36], [84, 5], [30, 5], [16, -44]], 2], [[[-70, -44], [-22, -80], [34, -72], [20, -56], [-30, -50], [-56, -32]], 0]]), { note: 'Rusk. Dust lies on top of it.' });
// Sleet: ice.
// The pipe under a working Brewer. Every row of the pipe is the same, so it can be stretched downwards.
add('drill', new Grid([-15, 0, 30, 100]).paint((x, y, i) => [K, R.steel[0], R.steel[1], R.steel[1], R.steel[2], K][i]), { w: 0.3, h: 1, anchor: [0.5, 0], note: 'Stretch it downwards to any height. Put drill-tip at its lower end.' });
add('drill-tip', new Grid([-15, 0, 30, 30]).paint((x, y, i, j) => (Math.abs(x) > 17 - y * 0.5 ? null : Math.abs(x) > 12 - y * 0.5 ? K : (i + j) % 3 ? R.gold[x > 2 ? 2 : 1] : R.gold[0])), { w: 0.3, h: 0.3, anchor: [0.5, 0], note: 'Goes at the lower end of drill.' });
ground('rock-ice', 2.2, 1.3, g => rock('ice')(g, [[-104, 5], [-84, -70], [-20, -122], [50, -104], [96, -40], [104, 5]], [[[[-20, -122], [50, -104], [96, -40], [104, 5], [24, 5], [10, -60]], 2], [[[-84, -70], [-20, -122], [10, -60], [-44, -44]], 0]]));
ground('ice-spike', 2.6, 4.4, g => {
  const r = rock('ice');
  r(g, [[34, 5], [60, -170], [82, -230], [104, -120], [120, 5]], [[[[82, -230], [104, -120], [120, 5], [84, 5]], 3], [[[34, 5], [60, -170], [82, -230], [66, 5]], 1]]);
  r(g, [[-118, 5], [-92, -190], [-74, -260], [-50, -110], [-30, 5]], [[[[-74, -260], [-50, -110], [-30, 5], [-72, 5]], 2], [[[-118, 5], [-92, -190], [-74, -260], [-98, 5]], 0]]);
  r(g, [[-64, 5], [-34, -260], [4, -430], [42, -220], [68, 5]], [[[[4, -430], [42, -220], [68, 5], [14, 5]], 2], [[[30, -290], [42, -220], [68, 5], [48, 5]], 3], [[[-64, 5], [-34, -260], [4, -430], [-26, 5]], 0]]);
});
// The programme's flag: a rocket on teal, with a notched end. A plain disc on a field looks like a real country's flag.
ground('flag', 1.5, 2.4, g => {
  const rocket = ['....h....', '...hhH...', '...hhH...', '..hhhHH..', '..hbbHH..', '..hbbHH..', '..hhhHH..', '..hhhHH..', '.chhhHHC.', 'cchhhHHCC', 'cc.hhH.CC', 'c..ggG..C', '....g....'];
  const ink = { h: R.hull[0], H: R.hull[1], b: R.glass[2], c: R.red[0], C: R.red[1], g: R.gold[0], G: R.gold[1] }, wave = x => Math.round(1.4 * Math.sin((x + 55) / 21)) * 5;
  g.lay(S.rect(-65, -225, 10, 235), x => R.steel[x < -60 ? 0 : 1]).lay(S.disc(-60, -229, 6), flat('gold', 1));
  g.lay((x, y) => { const u = x + 50, v = y + 220 - wave(x); return u > 0 && v > 0 && v < 85 && u < 100 + Math.abs(v - 42.5) * 0.75 && u < 118; }, (x, y) => {
    const c = (rocket[Math.floor((y + 220 - wave(x)) / 5) - 2] || '')[Math.floor((x + 50) / 5) - 5];
    return ink[c] || R.steel[Math.cos((x + 55) / 21) < -0.85 ? 3 : 2];
  });
});
crew.PEOPLE.forEach((p, who) => {
  for (const pose of Object.keys(crew.POSES)) { const g = crew.figure(pose, who); add(`astronaut-${who + 1}-${pose}`, g, { w: g.w / 100, h: g.h / 100, anchor: anchorOf(g), note: pose === 'float' ? 'In space. The origin is the chest.' : 'On the ground.' }); }
});
// What goes over a cabin window when it is not the usual person who sits there. The places are in `windows` of the part.
[null, 0, 1, 2].forEach(who => add(`window-${who === null ? 'empty' : who + 1}`, new Grid([-30, -30, 60, 60]).paint((x, y) => crew.window(who, x, y) || null), { w: 0.6, h: 0.6, note: who === null ? 'A free seat.' : 'The same face as in the cabin windows.' }));
add('window-dark', new Grid([-20, -20, 40, 40]).paint((x, y) => { const d = Math.hypot(x, y); return d > 20 ? null : d > 15 ? R.steel[x + y < 0 ? 0 : 2] : y > 5 ? K : x + y < -8 ? R.steel[3] : '#26305a'; }), { w: 0.4, h: 0.4, note: 'A window of a room where nobody lives.' });
{ const g = crew.figure('stand', 0); add('astronaut', g, { w: g.w / 100, h: g.h / 100, anchor: [0.5, 1], note: 'The same as astronaut-1-stand.' }); }
[[900, 11, 5], [1300, 17, 6], [700, 26, 5]].forEach(([w, seed, count], n) => {
  const r = random(seed), h = [320, 460, 250][n], g = new Grid([-w / 2, -h, w, h + 80], 10), balls = [];
  for (let k = 0; k < count; k++) { const t = (k + 0.5) / count, q = Math.sin(t * 3.1416) * w * (0.12 + r() * 0.05) + w * 0.045; balls.push([(-0.5 + t) * w * 0.78, -q * 0.5, q]); }
  g.each((x, y, i, j) => {
    if (y > 10) return; // a flat foot
    let best = null; for (const [a, b, q] of balls) { const d = Math.hypot(x - a, y - b); if (d < q) { const v = ((x - a) * 0.4 + (y - b)) / q; if (best === null || v < best) best = v; } }
    const foot = -w * 0.05; if (y > foot && Math.abs(x) < w * 0.41 - (y - foot) * 0.6) best = Math.max(best ?? 0.3, 0.3 + (y - foot) / (w * 0.06) * 0.75);
    if (best !== null) g.px[j][i] = shade('cloud', 0.3 + best * 0.45, i, j, 0.45);
  });
  add(`cloud-${n + 1}`, g);
});

/* ---------- Planets: 1000 units across, 125 pixels, origin at the centre ---------- */
const world = (id, colour, note) => add(id, new Grid([-500, -500, 1000, 1000], 8).paint((x, y, i, j) => (Math.hypot(x, y) < 499 ? colour(x, y, i, j) : null)),
  { radius: 0.5, note: note || 'Turn this with the planet, then draw planet-shade on top, turned so that its bright side faces the sun.' });
const between = (v, a, b) => Math.max(0, Math.min(1, (v - a) / (b - a)));
function craters(seed, count, big) {
  const r = random(seed), list = [];
  for (let tries = 0; list.length < count && tries < 900; tries++) {
    const q = 20 + r() ** 2.2 * big, a = r() * 6.283, d = Math.sqrt(r()) * 470, x = Math.cos(a) * d, y = Math.sin(a) * d;
    if (!list.some(p => Math.hypot(p[0] - x, p[1] - y) < p[2] + q + 16)) list.push([x, y, q]);
  }
  return (x, y) => { for (const [a, b, q] of list) { const d = Math.hypot(x - a, y - b); if (d < q) return Math.hypot(x - a - q * 0.24, y - b - q * 0.24) > q * 0.86 ? 3 : 2; if (d < q + 9 && (x - a) + (y - b) > 0) return 0; } return null; };
}
{
  const base = noise(12, 330, 6), bend = noise(19, 140, 4), land = (x, y) => base(x + 150 * (bend(x, y) - 0.5), y + 150 * (bend(y + 700, x) - 0.5)), wet = noise(8, 170, 3), sky = noise(31, 210, 4);
  world('planet-home', (x, y, i, j) => {
    const pole = Math.abs(y) + 60 * land(x + 900, y); if (pole > 478) return R.ice[pole > 492 ? 0 : 1];
    if (sky(x * 0.55, y * 1.9) > 0.63) return R.cloud[sky(x * 0.55 + 6, y * 1.9 + 20) > 0.63 ? 0 : 1];
    const h = land(x, y); if (h > 0.52) { const dry = wet(x, y) + between(Math.abs(y), 0, 420) * -0.12; return h < 0.535 ? R.sand[1] : dry > 0.5 ? shade('sand', 0.3 + between(h, 0.52, 0.75) * 0.6, i, j) : shade('leaf', 0.25 + between(h, 0.52, 0.72) * 0.6, i, j); }
    return shade('sea', 0.12 + between(0.52 - h, 0, 0.26) * 0.75, i, j, 0.5);
  });
}
{
  const n = noise(5, 260, 4), pits = craters(21, 24, 80);
  world('planet-moon', (x, y, i, j) => { const c = pits(x, y); return c !== null ? R.bone[c] : shade('bone', 0.28 + between(n(x, y), 0.35, 0.68) * 0.46, i, j, 0.4); });
}
{ // Crumb: too small to be round, so its shade needs the same outline
  const lump = noise(41, 1.1, 2), pits = craters(52, 11, 70), n = noise(43, 200, 3), rim = (x, y) => { const a = Math.atan2(y, x); return (400 - 80 * Math.cos(2 * a + 0.5) + 170 * (lump(Math.cos(a) + 3, Math.sin(a) + 3) - 0.5)); };
  const on = (x, y) => Math.hypot(x, y) < Math.min(496, rim(x, y)), put = (id, f, note) => add(id, new Grid([-500, -500, 1000, 1000], 8).paint((x, y, i, j) => (on(x, y) ? f(x, y, i, j) : null)), { radius: 0.4, note });
  put('planet-crumb', (x, y, i, j) => { const c = pits(x, y); return c !== null ? R.cloud[c] : shade('cloud', 0.16 + between(n(x, y), 0.3, 0.7) * 0.44, i, j, 0.45); }, 'A small, lumpy moon. radius is its average. Use planet-crumb-shade on top, at the same angle, and not planet-shade.');
  put('planet-crumb-shade', (x, y, i, j) => { const v = (x * 0.93 + (Math.hypot(x, y) / rim(x, y)) ** 4 * 60 * Math.sign(x)) / 400; return v > 0.42 ? '#0f1430d9' : v > 0 && dither(v / 0.42, i, j) ? '#0f1430d9' : null; }, 'Lit from the left, for planet-crumb. It has the outline of planet-crumb, so it cannot turn on its own.');
}
{ // Orla's rings, seen at a slant, in two halves so that the planet fits between them
  const bands = [1, 2, 1, 0, 1, null, 2, 1, 1, 2, null, 0, 1, 2, 3];
  for (const [id, sign, note] of [['ring-back', -1, 'Draw before the planet.'], ['ring-front', 1, 'Draw after the planet and its shade.']]) {
    const g = new Grid([-1104, -304, 2208, 608], 8).paint((x, y, i, j) => {
      if (y * sign < 0) return null; const t = (Math.hypot(x, y / 0.27) - 640) / (1100 - 640); if (t < 0 || t >= 1) return null;
      const v = t * bands.length, k = Math.floor(v), b = bands[k]; if (b === null) return null;
      if (t > 0.86 && !dither((1 - t) * 7, i, j)) return null;
      return R.sand[v - k > 0.6 && bands[k + 1] != null && (i + j) % 2 ? bands[k + 1] : b];
    });
    add(id, g, { unitWidth: 1000, note: 'Scale so that unitWidth equals the width of planet-gas, with the same centre. ' + note });
  }
}
{
  const n = noise(33, 300, 5), warp = noise(9, 200, 3), pits = craters(35, 7, 50), rift = [[-340, 30], [-210, -30], [-90, 40], [40, 0], [190, -40], [330, 40]], arm = [[-40, 25], [0, 90], [90, 150]], fork = [[150, -20], [200, -70], [270, -120]];
  world('planet-rust', (x, y, i, j) => {
    if (y + 50 * n(x * 2, y) < -432 || y - 40 * n(x * 2, y) > 446) return R.cloud[(i + j) % 5 ? 0 : 1];
    const a = x + 60 * (warp(x, y) - 0.5), b = y + 60 * (warp(y, x) - 0.5), d = Math.min(...[[rift, 17], [arm, 9], [fork, 9]].flatMap(([l, w]) => l.slice(1).map((p, k) => seg(l[k], p, a, b) / w)));
    if (d < 1) return R.rust[3]; if (d < 1.6 && b > 0) return R.rust[0];
    const c = pits(x, y); return c !== null ? R.rust[c] : shade('rust', 0.2 + between(n(x * 0.7, y * 1.7), 0.32, 0.7) * 0.6, i, j, 0.45);
  });
}
{
  const n = noise(58, 280, 4), w = noise(4, 120, 2), cracks = [[[-480, -60], [-250, 10], [-90, -70], [120, 40], [300, -20], [490, 70]], [[-90, -70], [-40, -300], [60, -480]], [[120, 40], [60, 260], [150, 480]], [[-250, 10], [-300, 250], [-210, 420]], [[300, -20], [360, -240]], [[60, 260], [-120, 330]]];
  world('planet-ice', (x, y, i, j) => {
    const a = x + 70 * (w(x, y) - 0.5), b = y + 70 * (w(y + 300, x) - 0.5), d = Math.min(...cracks.map((l, k) => Math.min(...l.slice(1).map((p, q) => seg(l[q], p, a, b))) / (k > 3 ? 5 : 8)));
    return d < 1 ? R.ice[3] : d < 2 && b > a * 0.1 ? R.ice[0] : shade('ice', 0.12 + between(n(x, y), 0.32, 0.68) * 0.55, i, j, 0.45);
  });
}
{
  const n = noise(77, 260, 3), bands = [1, 2, 0, 1, 2, 1, 0, 2, 1, 0, 1, 2, 3];
  world('planet-gas', (x, y, i, j) => {
    const e = ((x - 170) / 135) ** 2 + ((y - 70) / 72) ** 2; if (e < 1) return e > 0.7 ? R.sand[0] : R.rust[e > 0.35 ? 1 : 0];
    const t = (y + 500 + 34 * Math.sin(x / 95 + y / 60) + 60 * (n(x * 0.5, y * 2) - 0.5)) / 80, k = Math.max(0, Math.min(12, Math.floor(t))), f = t - k;
    return R.sand[bands[f > 0.72 && k < 12 && dither((f - 0.72) * 3.2, i, j) ? k + 1 : k]];
  });
}
world('planet-shade', (x, y, i, j) => {
  const X = x / 500, z = Math.sqrt(Math.max(0, 1 - X * X - (y / 500) ** 2)), lit = -X * 0.93 + z * 0.36;
  return lit < -0.12 ? '#0f1430d9' : lit < 0.3 ? (dither((0.3 - lit) / 0.42, i, j) ? '#0f1430d9' : dither((0.42 - lit) / 0.5, i + 1, j) ? '#0f143055' : null) : dither((lit - 0.84) * 6, i, j) ? '#fff6dc3d' : null;
}, 'Lit from the left at angle 0. Same size as the planet under it.');
{
  const r = random(3), rays = Array.from({ length: 48 }, (_, i) => (i % 2 ? 0.74 : 0.9 + r() * 0.1));
  add('star-sun', new Grid([-500, -500, 1000, 1000], 8).paint((x, y, i, j) => {
    const d = Math.hypot(x, y); if (d < 330) return d < 215 ? '#fffaf0' : shade([R.hull[0], R.gold[0], R.gold[1]], between(d, 205, 335), i, j, 0.6);
    const a = (Math.atan2(y, x) / 6.283 + 1) % 1 * 48, k = Math.floor(a), q = 495 * (rays[k] + (rays[(k + 1) % 48] - rays[k]) * (a - k));
    return d < q && dither(1.15 - (d - 330) / 170, i, j) ? (d < 400 ? R.gold[1] : R.red[0]) : null;
  }), { radius: 0.33, note: 'radius is the disc without its rays, as a share of the width.' });
}

/* ---------- Icons: 16 x 16 pixels, drawn by hand ---------- */
const INKS = { g: R.gold[0], G: R.gold[1], b: '#8fe6da', c: '#ff9468', C: R.red[1], h: R.hull[0], H: R.hull[1], t: R.steel[1] };
const icon = (id, rows, note) => {
  const g = new Grid([-32, -32, 64, 64], 4); if (rows.length !== 14 || rows.some(r => r.length !== 14)) throw new Error('Icon ' + id + ' is not 14 x 14');
  rows.forEach((r, j) => [...r].forEach((c, i) => { if (c !== '.') g.px[j + 1][i + 1] = INKS[c]; })); add('icon-' + id, g.outline(), { note });
};
icon('prograde', ['......gg......', '......gg......', '.....gggg.....', '...gg....gg...', '..g........g..', '..g........g..', 'ggg...gg...ggg', 'ggg...gg...ggg', '..g........g..', '..g........g..', '...gg....gg...', '.....gggg.....', '..............', '..............'], 'Direction of travel.');
icon('retrograde', ['......gg......', '......gg......', '.....gggg.....', '...gg....gg...', '..g.g....g.g..', '..g..g..g..g..', '..g...gg...g..', '..g...gg...g..', '..g..g..g..g..', '..g.g....g.g..', '...gg....gg...', '.gg..gggg..gg.', 'gg..........gg', '..............'], 'Against the direction of travel.');
icon('radial-out', ['bb..........bb', 'bbb........bbb', '.bbb.bbbb.bbb.', '..bbb....bbb..', '..bb......bb..', '.b..........b.', '.b....bb....b.', '.b....bb....b.', '.b..........b.', '..bb......bb..', '..bbb....bbb..', '.bbb.bbbb.bbb.', 'bbb........bbb', 'bb..........bb'], 'Away from the planet.');
icon('radial-in', ['.....bbbb.....', '...bb....bb...', '..bb......bb..', '.bbbb....bbbb.', '.b.bb....bb.b.', 'b............b', 'b............b', 'b............b', 'b............b', '.b.bb....bb.b.', '.bbbb....bbbb.', '..bb......bb..', '...bb....bb...', '.....bbbb.....'], 'Towards the planet.');
icon('burn', ['......cc......', '......cc......', '......cc......', '..............', '.....cccc.....', '....cccccc....', 'ccc.cchhcc.ccc', 'ccc.cchhcc.ccc', '....cccccc....', '.....cccc.....', '..............', '......cc......', '......cc......', '......cc......'], 'A planned burn.');
icon('target', ['cccc......cccc', 'cccc......cccc', 'cc..........cc', 'cc..........cc', '..............', '.....cccc.....', '.....cccc.....', '.....cccc.....', '.....cccc.....', '..............', 'cc..........cc', 'cc..........cc', 'cccc......cccc', 'cccc......cccc'], 'The chosen target.');
icon('target-ship', ['ccc...hh...ccc', 'c.....hh.....c', 'c....hhhh....c', '.....hbbh.....', '.....hbbh.....', '.....hhhH.....', '.....CCCC.....', '.....hhhH.....', '.....hhhH.....', '....hhhhHH....', '....hhhhHH....', 'c.....tt.....c', 'c....tttt....c', 'ccc........ccc'], 'The ship to meet.');
icon('base', ['......hcccc...', '......hccccc..', '......hcccc...', '......h.......', '......h.......', '....tttttt....', '...tttttttt...', '..tttttttttt..', '..hhhhhhhhHH..', '.hggghhhhggHH.', '.hggghGGhggHH.', '.hhhhhGGhhHHH.', '.hhhhhGGhhHHH.', 'tttttttttttttt'], 'A base on the ground. The bottom edge marks the spot.');
icon('port', ['..............', '..bbbb..bbbb..', '..bbbb..bbbb..', '...tttttttt...', '....tttttt....', '..............', '......hh......', '.....hhhh.....', '..............', '....tttttt....', '...tttttttt...', '..bbbb..bbbb..', '..bbbb..bbbb..', '..............'], 'A docking port.');
icon('highest', ['......hh......', '.....hhhh.....', '....hh..hh....', '...hh....hh...', '..............', '..hhhhhhhhhh..', '..hhhhhhhhhh..', '...hhhhhhhh...', '...hhhhhhhh...', '....hhhhhh....', '....hhhhhh....', '.....hhhh.....', '.....hhhh.....', '......hh......'], 'Highest point of the orbit. Its tip marks the spot.');
icon('lowest', ['...hh....hh...', '....hh..hh....', '.....hhhh.....', '......hh......', '..............', '..hhhhhhhhhh..', '..hhhhhhhhhh..', '...hhhhhhhh...', '...hhhhhhhh...', '....hhhhhh....', '....hhhhhh....', '.....hhhh.....', '.....hhhh.....', '......hh......'], 'Lowest point of the orbit. Its tip marks the spot.');
icon('ship', ['......hh......', '......hh......', '.....hhhH.....', '.....hhhH.....', '....hhhhHH....', '....hhhhHH....', '....hhhhHH....', '...hhhhhHHH...', '...hhhhhHHH...', '..hhhhhhHHHH..', '..hhhhhhHHHH..', '..hhhh..HHHH..', '.hhh......HHH.', '.hh........HH.'], 'Your rocket on the map. Points up.');
icon('engine', ['....hhhhhH....', '....hhhhhH....', '.....hhhH.....', '.....hhhH.....', '....hhhhhH....', '...hhhhhhHH...', '..hhhhhhhHHH..', '..hhhhhhhHHH..', '..............', '...g..gg..g...', '...g..gg..g...', '...G..gg..G...', '......GG......', '......GG......'], 'Stage list.');
icon('decoupler', ['......hh......', '.....hhhh.....', '....hhhhhh....', '......hh......', '..............', '.gggggggggggg.', '.gggggggggggg.', '..............', '.GGGGGGGGGGGG.', '.GGGGGGGGGGGG.', '......hh......', '....hhhhhh....', '.....hhhh.....', '......hh......'], 'Stage list.');
icon('chute', ['....cchhcc....', '..cccchhcccc..', '.ccccchhccccc.', 'cccccchhcccccc', 'cccccchhcccccc', 'cc..cc..cc..cc', '.t....tt....t.', '..t...tt...t..', '...t..tt..t...', '....t.tt.t....', '.....tttt.....', '.....hhhh.....', '.....hhhh.....', '.....hhhh.....'], 'Stage list.');
icon('chute-packed', ['..............', '..............', '..............', '....cchhcc....', '...cccchhccc..', '...CCCChhCCC..', '..tttttttttt..', '....hhhhHH....', '...hhhhhhHH...', '...hhbbbbHH...', '..hhhbbbbHHH..', '..hhhhhhhHHH..', '.hhhhhhhhHHHH.', '.tttttttttttt.'], 'Stage list: a parachute folded on top of its pod.');
icon('chute-down', ['..............', '..............', '..............', '..............', '..hh..........', '..hHtt........', '.hhhH.tt......', '.hbbH...tt....', '.hbbH..cchtt..', 'hhhhHHccchhcc.', 'hhhhHHccchhccc', 'ttttttCCCHHCCC', '..............', '..............'], 'Stage list: a parachute lying on the ground.');

module.exports = out;
