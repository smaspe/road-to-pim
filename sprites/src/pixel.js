/* pixel.js: the palette and the pixel painter that every sprite is made with.
 * Units are centimetres (100 = 1 m), x right, y DOWN. Q is the size of one art pixel in those units.
 */
'use strict';

const INK = '#1b2238';
// Light to dark. Light falls from the left; hulls and suits turn teal in the shade.
const RAMPS = {
  hull: ['#fff6dc', '#f4e2bd', '#86b3a3', '#43868a'], red: ['#ff9468', '#e2532f', '#a83a34', '#64203a'], gold: ['#ffdf85', '#eaa927', '#c25a2c', '#7a2f36'],
  steel: ['#bfe0d2', '#6fb0a6', '#3f7c80', '#264a5c'], glass: ['#fbf3d0', '#7cc9bd', '#3a8088', '#234c62'], char: ['#a86a50', '#7c4438', '#532a34', '#331c30'],
  leaf: ['#b9c97a', '#6f9e6b', '#3d7568', '#25505a'], wood: ['#b87a4e', '#8a5238', '#5c3436', '#3a2234'], sand: ['#fbe6b4', '#efc88a', '#d99a62', '#a8664a'],
  rust: ['#f3936a', '#d2653f', '#a14438', '#6b2c3a'], bone: ['#fff6e0', '#ddd2ba', '#aba99f', '#6d7a86'], stone: ['#dcd3bd', '#aeb0a4', '#78868a', '#4a5a6c'],
  cloud: ['#fffaf0', '#f7e6cc', '#e3c3a4', '#bd9a92'], smoke: ['#fffaf0', '#ecdcc4', '#c4aa9c', '#8f7b82'], soot: ['#8b7a80', '#5f5566', '#3f3c50', '#282a40'],
  ice: ['#fbfdf4', '#cfe9df', '#8fc6c4', '#5795a4'], sea: ['#8fd0bd', '#4fa79f', '#2f7f88', '#235c74'], blue: ['#f4fbff', '#a6dcea', '#5aa6cf', '#3a6fae'],
};
// Colours for skies and grounds that the game paints itself.
const WORLD = {
  day: { high: '#5fb0ac', mid: '#a9d2ba', low: '#fbe3b0' }, dusk: { high: '#2f5f7c', mid: '#e08a5c', low: '#f8cf8e' }, space: { high: '#141a30', low: '#1b2440' }, star: '#fff6dc',
  home: { edge: '#b9c97a', ground: '#6f9e6b', deep: '#3d7568', hills: ['#a9c7a4', '#7fae92'] }, moon: { edge: '#fff6e0', ground: '#ddd2ba', deep: '#aba99f', hills: ['#3f4a60', '#6d7a86'] },
  rusk: { edge: '#f3a67e', ground: '#d2653f', deep: '#a14438', hills: ['#dd9c78', '#b9604a'], sky: { high: '#a8586a', mid: '#e08a6c', low: '#f8cf9a' } }, crumb: { edge: '#fff6e0', ground: '#e3c3a4', deep: '#bd9a92', hills: ['#5f5566', '#8f7b82'] },
  orla: { sky: { high: '#c99a62', mid: '#efc88a', low: '#fbe6b4' } }, sleet: { edge: '#fbfdf4', ground: '#cfe9df', deep: '#8fc6c4', hills: ['#2f5f7c', '#5795a4'] },
};

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
const dither = (share, i, j) => share > BAYER[(((j % 4) + 4) % 4) * 4 + (((i % 4) + 4) % 4)];
// Picks a shade of a ramp for t from 0 (light) to 1 (dark), with dots where two shades meet.
function shade(ramp, t, i, j, soft = 0.35) {
  const r = RAMPS[ramp] || ramp, v = Math.max(0, Math.min(r.length - 1.001, t * r.length)), k = Math.floor(v), f = (v - k - (1 - soft)) / soft;
  return r[Math.min(r.length - 1, f > 0 && dither(f, i, j) ? k + 1 : k)];
}
// The shade across a round body, u from -1 (left edge) to 1.
function round(ramp, u, i, j) {
  const odd = (i + j) % 2, r = RAMPS[ramp];
  return u < -0.62 ? r[1] : u < -0.3 ? r[0] : u < -0.12 ? r[odd ? 0 : 1] : u < 0.3 ? r[1] : u < 0.48 ? r[odd ? 1 : 2] : u < 0.8 ? r[2] : r[3];
}

const seg = (a, b, x, y) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t); };
const inside = (pts, x, y) => { let yes = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [a, b] = pts[i], [c, d] = pts[j]; if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) yes = !yes; } return yes; };
// Shapes: each is a test for a point.
const S = {
  disc: (cx, cy, r) => (x, y) => Math.hypot(x - cx, y - cy) < r,
  oval: (cx, cy, a, b) => (x, y) => ((x - cx) / a) ** 2 + ((y - cy) / b) ** 2 < 1,
  rect: (x0, y0, w, h) => (x, y) => x > x0 && x < x0 + w && y > y0 && y < y0 + h,
  soft: (x0, y0, w, h, q) => (x, y) => { const dx = Math.max(x0 + q - x, 0, x - x0 - w + q), dy = Math.max(y0 + q - y, 0, y - y0 - h + q); return Math.hypot(dx, dy) < q; },
  poly: pts => (x, y) => inside(pts, x, y),
  line: (pts, r) => (x, y) => pts.some((p, i) => i && seg(pts[i - 1], p, x, y) < r),
  any: (...f) => (x, y) => f.some(g => g(x, y)),
};

class Grid {
  constructor([x, y, w, h], Q = 5) {
    Object.assign(this, { x, y, w, h, Q, cols: Math.round(w / Q), rows: Math.round(h / Q) });
    this.px = Array.from({ length: this.rows }, () => Array(this.cols).fill(null));
  }
  each(f) { const { Q } = this; for (let j = 0; j < this.rows; j++) for (let i = 0; i < this.cols; i++) f(this.x + (i + 0.5) * Q, this.y + (j + 0.5) * Q, i, j); return this; }
  // Sets each pixel that colour() gives a value for.
  paint(colour) { return this.each((x, y, i, j) => { const c = colour(x, y, i, j); if (c) this.px[j][i] = c; }); }
  // Fills a shape and, unless edge is null, draws a dark edge around it over what is behind.
  lay(hit, colour, edge = INK) {
    const { Q } = this, c = typeof colour === 'function' ? colour : () => colour;
    return this.each((x, y, i, j) => {
      if (hit(x, y)) this.px[j][i] = c(x, y, i, j);
      else if (edge && (hit(x - Q, y) || hit(x + Q, y) || hit(x, y - Q) || hit(x, y + Q))) this.px[j][i] = edge;
    });
  }
  // A dark edge around everything drawn so far.
  outline(edge = INK) {
    const old = this.px.map(r => r.slice()), on = (i, j) => old[j]?.[i];
    return this.each((x, y, i, j) => { if (!old[j][i] && (on(i - 1, j) || on(i + 1, j) || on(i, j - 1) || on(i, j + 1))) this.px[j][i] = edge; });
  }
  // Rows of pixels become dashes of a line, one path for each colour.
  svg() {
    const paths = new Map(), n = v => +v.toFixed(2);
    this.px.forEach((row, j) => {
      for (let i = 0; i < this.cols;) {
        const c = row[i]; let e = i + 1; while (e < this.cols && row[e] === c) e++;
        if (c) { const p = paths.get(c); if (!p) paths.set(c, { d: `M${i} ${j + 0.5}h${e - i}`, i: e, j }); else { p.d += `m${i - p.i}${j - p.j ? ' ' + (j - p.j) : ' 0'}h${e - i}`; p.i = e; p.j = j; } }
        i = e;
      }
    });
    return `<g shape-rendering="crispEdges" fill="none" transform="translate(${n(this.x)} ${n(this.y)}) scale(${this.Q})">${[...paths].map(([c, p]) => `<path stroke="${c}" d="${p.d}"/>`).join('')}</g>`;
  }
}

function random(seed) { // mulberry32: the same seed always draws the same sprite
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// Smooth noise from 0 to 1, for coastlines and clouds.
function noise(seed, size, octaves = 4) {
  const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const one = (x, y) => { const a = Math.floor(x), b = Math.floor(y), s = v => v * v * (3 - 2 * v), u = s(x - a), v = s(y - b); return (hash(a, b) * (1 - u) + hash(a + 1, b) * u) * (1 - v) + (hash(a, b + 1) * (1 - u) + hash(a + 1, b + 1) * u) * v; };
  return (x, y) => { let t = 0, k = 1, sum = 0; for (let o = 0; o < octaves; o++) { t += one(x / size * 2 ** o + o * 17, y / size * 2 ** o + o * 31) * k; sum += k; k *= 0.5; } return t / sum; };
}

module.exports = { INK, RAMPS, WORLD, Grid, S, seg, inside, dither, shade, round, random, noise };
