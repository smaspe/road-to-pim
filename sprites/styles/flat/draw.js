/* draw.js: shared palette and drawing helpers for the sprite generator.
 * Units are centimetres (100 = 1 m), x right, y DOWN, as in SVG.
 */
'use strict';

const C = {
  // Same base colours as RocketCore.COLOURS, plus a few neighbours.
  hull: '#f6efe0', white: '#fffaf0', cream: '#d9cfbd', red: '#e2492f', redDark: '#b63420',
  ink: '#26323d', inkSoft: '#3f4e5b', steel: '#8a97a1', steelDark: '#5a6771', steelLight: '#b4bfc7',
  glass: '#7fd0dc', glassDark: '#3f93a6', gold: '#f2b632', goldDark: '#c98d17', goldLight: '#ffd876',
  char: '#5b3f35', dusk: '#1c1630',
};

const n = v => +v.toFixed(2);
const pt = (x, y) => `${n(x)} ${n(y)}`;
const attrs = (o = {}) => Object.entries(o).map(([k, v]) => ` ${k}="${v}"`).join('');

const path = (d, fill, more) => `<path d="${d}" fill="${fill}"${attrs(more)}/>`;
const line = (d, stroke, w, more) => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${n(w)}"${attrs(more)}/>`;
const circle = (x, y, r, fill, more) => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}"${attrs(more)}/>`;
const ellipse = (x, y, rx, ry, fill, more) => `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" fill="${fill}"${attrs(more)}/>`;
const rect = (x, y, w, h, fill, r = 0, more) => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}"${r ? ` rx="${n(r)}"` : ''} fill="${fill}"${attrs(more)}/>`;
const poly = (pts, fill, more) => path('M' + pts.map(p => pt(...p)).join('L') + 'Z', fill, more);

/* ---------- Round bodies ----------
 * A profile is the right-hand outline of a round body, top to bottom:
 * [y, halfWidth] is a corner; [cy, cHalf, y, halfWidth] curves there through a control point.
 */
function strip(profile, k0, k1) {
  const at = (k, y, w) => pt(k * w, y);
  const end = s => s.slice(-2);
  let d = 'M' + at(k1, ...profile[0]);
  for (const s of profile.slice(1)) d += s.length === 4 ? `Q${at(k1, s[0], s[1])} ${at(k1, s[2], s[3])}` : 'L' + at(k1, ...s);
  d += 'L' + at(k0, ...end(profile[profile.length - 1]));
  for (let i = profile.length - 1; i > 0; i--) {
    const s = profile[i], to = at(k0, ...end(profile[i - 1]));
    d += s.length === 4 ? `Q${at(k0, s[0], s[1])} ${to}` : 'L' + to;
  }
  return d + 'Z';
}
const solid = (profile, fill) => path(strip(profile, -1, 1), fill);
// Light falls from the left. Draw this after a body's markings so that they are lit too.
const light = (profile, hi = 0.5) =>
  path(strip(profile, -0.8, -0.52), '#ffffff', { 'fill-opacity': hi }) +
  path(strip(profile, 0.34, 1), C.dusk, { 'fill-opacity': 0.17 }) +
  path(strip(profile, 0.78, 1), C.dusk, { 'fill-opacity': 0.2 });
const round = (profile, fill, hi) => solid(profile, fill) + light(profile, hi);
const tube = (w, y0, y1) => [[y0, w / 2], [y1, w / 2]];

/* ---------- Organic shapes ---------- */
function random(seed) { // mulberry32: the same seed always draws the same sprite
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// A smooth closed curve through points.
function smooth(pts) {
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], N = pts.length;
  let d = 'M' + pt(...mid(pts[N - 1], pts[0]));
  for (let i = 0; i < N; i++) d += `Q${pt(...pts[i])} ${pt(...mid(pts[i], pts[(i + 1) % N]))}`;
  return d + 'Z';
}
function blob(rand, x, y, rx, ry, rough = 0.35, count = 11) {
  const pts = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2, k = 1 - rough / 2 + rand() * rough;
    pts.push([x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k]);
  }
  return smooth(pts);
}

module.exports = { C, n, pt, path, line, circle, ellipse, rect, poly, strip, solid, light, round, tube, random, smooth, blob };
