/* The game's icon, 32 x 32 pixels, in three versions: node sprites/icon/make.js writes each as an SVG next to this file. */
'use strict';
const fs = require('fs'), path = require('path'), { INK: K, RAMPS: R, WORLD, dither } = require('../src/pixel.js'), N = 32;

const SKY = ['#8fd0bd', '#5fb0ac', '#3a8088', '#2f5f7c']; // teal, light to dark
const make = () => { const px = Array.from({ length: N }, () => Array(N).fill(null)); return { px, paint(f) { for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const c = f(i + 0.5, j + 0.5, i, j); if (c) px[j][i] = c; } return this; } }; };
/* A pale moon with the light from the left and a few craters. */
const moon = (cx, cy, r, holes) => (x, y, i, j) => {
  const d = Math.hypot(x - cx, y - cy); if (d > r) return null;
  for (const [a, b, q] of holes) { const e = Math.hypot(x - cx - a * r, y - cy - b * r); if (e < q * r) return R.bone[x - cx - a * r + y - cy - b * r < 0 ? 2 : 1]; }
  const t = ((x - cx) * 0.8 + (y - cy) * 0.6) / r; return t > 0.62 ? R.bone[2] : t > 0.38 ? R.bone[dither((t - 0.38) * 4, i, j) ? 2 : 1] : t > -0.35 ? R.bone[1] : R.bone[0];
};
/* A stubby rocket: nose at (x, y), pointing the way `turn` says (0 is up), `s` pixels for one unit. It is 10 units long, 4 wide, with fins. */
function rocket(x, y, turn, s, { flame = 1, belt = true } = {}) {
  const c = Math.cos(turn), n = Math.sin(turn);
  const body = (u, v) => { // u across, v down from the nose
    const a = Math.abs(u), half = v < 0 || v > 10 ? -1 : v < 4 ? 2 * (v / 4) ** 0.62 : 2;
    const w = Math.hypot(u, v - 5) * s; if (w < 1.8) return w < 1.1 ? R.glass[1] : K; // the window: four pixels in a ring
    if (a <= half) return v < 2.6 ? R.red[u > 0.7 ? 2 : u < -0.5 ? 0 : 1] : belt && v > 8.2 && v < 9.2 ? R.red[u > 0.7 ? 2 : 1] : R.hull[u > 0.9 ? 2 : u < -0.7 ? 0 : 1];
    if (v > 6.4 && v < 10.6 && a > 1.9 && a < 1.9 + Math.min(2, (v - 6.4) * 0.9)) return R.red[u > 0 ? 2 : 1];
    return null;
  };
  const fire = (u, v) => { const l = (v - 10) / (4.6 * flame), a = Math.abs(u); return !flame || l < 0 || l > 1 ? null : a < 0.95 * (1 - l * 1.25) ? '#fff6dc' : a < 1.75 * (1 - l) ** 0.7 ? (l > 0.5 ? R.gold[1] : R.gold[0]) : a < 2.2 * (1 - l) ** 0.6 ? R.red[1] : null; };
  const at = f => (px, py) => { const a = (px - x) / s, b = (py - y) / s; return f(a * c + b * n, -a * n + b * c); };
  const hull = at(body), hot = at(fire), step = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  return (px, py) => hull(px, py) || (step.some(([a, b]) => hull(px + a, py + b)) ? K : hot(px, py));
}
const stars = list => (x, y, i, j) => (list.some(([a, b]) => a === i && b === j) ? WORLD.star : null);

const ICONS = {
  /* 1: across the picture to Pim, with a trail of smoke */
  'to-pim': make().paint((x, y, i, j) => { const t = (x * 0.35 + y) / 43; return SKY[t < 0.3 ? 2 : t < 0.4 ? (dither((t - 0.3) * 10, i, j) ? 1 : 2) : t < 0.7 ? 1 : dither((t - 0.7) * 5, i, j) ? 0 : 1]; })
    .paint(stars([[4, 5], [11, 3], [29, 20], [3, 14]])).paint(moon(24.5, 7.5, 6.5, [[-0.25, -0.35, 0.24], [0.3, 0.25, 0.3], [-0.45, 0.4, 0.18]]))
    .paint((x, y) => { for (const [a, b, r] of [[3, 29, 4.2], [8, 30, 3], [2, 24, 2.6]]) if (Math.hypot(x - a, y - b) < r) return R.cloud[Math.hypot(x - a + 0.8, y - b + 0.8) < r * 0.75 ? 0 : 2]; return null; })
    .paint(rocket(22.3, 9.7, Math.PI / 4, 1.5, { flame: 1.15, belt: false })),
  /* 2: straight up in front of a big Pim */
  'big-pim': make().paint((x, y) => SKY[Math.hypot(x - 16, y - 15) < 14.6 ? 2 : 3]).paint(stars([[3, 4], [28, 3], [2, 24], [29, 27]]))
    .paint(moon(16, 15, 12, [[-0.62, -0.2, 0.2], [0.62, -0.42, 0.16], [0.66, 0.3, 0.2], [-0.5, 0.5, 0.14]])).paint(rocket(16, 2.9, 0, 1.62, { flame: 1.25 })),
  /* 3: leaving green Osta at the bottom, Pim small above */
  'from-osta': make().paint((x, y) => [WORLD.space.low, SKY[3], SKY[2], SKY[1]].find((c, k) => Math.hypot(x - 16, y - 50) > 47 - k * 5.5) || SKY[0])
    .paint(stars([[3, 2], [19, 2], [28, 15], [5, 12]])).paint(moon(25.5, 6.5, 4.2, [[-0.2, -0.3, 0.28], [0.3, 0.35, 0.25]]))
    .paint((x, y, i, j) => { const d = Math.hypot(x - 16, y - 50) - 24; return d > 0 ? null : d > -1.3 ? R.leaf[0] : d > -3.2 ? R.leaf[1] : (i + j * 3) % 11 < 3 ? R.leaf[1] : R.leaf[2]; })
    .paint(rocket(13, 3.4, 0, 1.5, { flame: 1.15 })),
};
for (const [id, { px }] of Object.entries(ICONS)) { // cut corners, then one rectangle for each run of a colour
  const cut = (i, j) => { const a = Math.min(i, N - 1 - i), b = Math.min(j, N - 1 - j); return a + b < 3; }; let out = '';
  for (let j = 0; j < N; j++) for (let i = 0; i < N;) { let e = i + 1; while (e < N && px[j][e] === px[j][i] && cut(e, j) === cut(i, j)) e++; if (!cut(i, j)) out += `<path fill="${px[j][i]}" d="M${i} ${j}h${e - i}v1H${i}z"/>`; i = e; }
  fs.writeFileSync(path.join(__dirname, id + '.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${N} ${N}" shape-rendering="crispEdges">${out}</svg>\n`);
}
console.log(Object.keys(ICONS).join(', '));
