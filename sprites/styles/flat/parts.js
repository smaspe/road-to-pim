/* parts.js: one sprite per rocket part, sized from the part catalogue.
 * Every sprite fills its part's box exactly, nose up, with the origin at the centre.
 *
 * One set of markings, so that any two parts look like they belong together. A marking says
 * what a part is; size alone tells the versions of a part apart.
 *   dark ring      a joint: every end where another part can sit
 *   red band       hull: once, just under the top joint, on tanks, pods and the adapter;
 *                  above the knee on legs
 *   gold band      solid fuel, in the red band's place
 *   gold stripes   comes apart: decouplers and the side clamp, nothing else
 *   gold bell      engine for space; a steel bell is for the ground
 *   solid red      shapes the air: nose and fins (chutes are red and cream, like their canopy)
 * No logos or patterns on parts. Sizes in M are real, the same on small and wide parts.
 */
'use strict';
const { C, pt, path, line, circle, rect, poly, strip, solid, light, round, tube } = require('./draw.js');

const M = { ring: 7, gap: 10, band: 28, podBand: 15, seam: 60, window: 17, stripe: 17, shine: 0.35 };

const porthole = (x, y, r) =>
  circle(x, y, r * 1.42, C.ink) + circle(x, y, r * 1.22, C.steelLight) + circle(x, y, r, C.glassDark) +
  path(`M${x - r} ${y}A${r} ${r} 0 0 1 ${x + r} ${y}Q${x} ${y - r * 0.35} ${x - r} ${y}Z`, C.glass) +
  circle(x - r * 0.38, y - r * 0.42, r * 0.2, C.white);

// Bolts at an even spacing, however wide the part is.
const bolts = (w, y) => {
  const count = Math.round((w - 12) / 18), step = (w - 12) / count;
  return Array.from({ length: count + 1 }, (_, i) => circle(-w / 2 + 6 + i * step, y, 2.2, C.ink)).join('');
};
const ring = (w, y) => round(tube(w, y, y + M.ring), C.ink, 0.16);

function pod(s, W, H) {
  const top = s.top * 50, bot = W / 2, T = -H / 2;
  const shield = H / 2 - 12, brim = shield - M.ring;
  const hull = [[-H / 2, top], [-H * 0.12, bot * 0.84, brim, bot]];
  const at = y => { // half width of the hull at y
    let lo = 0, hi = 1;
    for (let i = 0; i < 30; i++) {
      const t = (lo + hi) / 2, yy = (1 - t) ** 2 * (-H / 2) + 2 * t * (1 - t) * (-H * 0.12) + t * t * brim;
      yy < y ? lo = t : hi = t;
    }
    return (1 - lo) ** 2 * top + 2 * lo * (1 - lo) * bot * 0.84 + lo * lo * bot;
  };
  const band = (a, b, fill) => solid([[a, at(a)], [(a + b) / 2, (at(a) + at(b)) / 2, b, at(b)]], fill);
  const bandTop = T + M.ring + M.gap, seats = s.crew, gap = W / 4;
  let out = solid(hull, C.hull) + band(T, T + M.ring, C.ink) + band(bandTop, bandTop + M.podBand, C.red) + light(hull, M.shine);
  for (let i = 0; i < seats; i++) out += porthole((i - (seats - 1) / 2) * gap, H * 0.08, M.window); // one window a seat
  out += round([[brim, bot], [shield, bot]], C.ink, 0.16);
  return out + round([[shield, bot * 0.98], [H / 2 - 1, bot * 0.93, H / 2, bot * 0.8]], C.char, 0.14);
}

function probe(s, W, H) {
  const lip = M.ring, core = [[-H / 2 + lip, W * 0.45], [H / 2 - lip, W * 0.45]];
  let out = solid(core, C.gold);
  const y0 = -H / 2 + lip, y1 = H / 2 - lip; // crinkled foil
  for (let i = 0; i < 6; i++) {
    const x = -W * 0.45 + i * W * 0.15;
    out += poly([[x, y0], [x + W * 0.15, y0], [x + W * 0.05, y1]], i % 2 ? C.goldDark : C.goldLight, { 'fill-opacity': 0.55 });
  }
  out += light(core, M.shine);
  out += rect(-17, -13, 34, 26, C.ink, 5) + circle(0, 0, 9, C.steelLight) + circle(0, 0, 6.5, C.glassDark) + circle(-2, -2, 2, C.white);
  out += circle(33, 0, 3.4, C.red);
  return out + ring(W, -H / 2) + ring(W, y1);
}

function chute(s, W, H) {
  const base = H / 2 - M.ring, hw = W / 2;
  const dome = [[-H / 2, 0], [-H / 2, hw * 0.98, base, hw]];
  return solid(dome, C.red) + path(strip(dome, -0.62, -0.24), C.hull) + path(strip(dome, 0.24, 0.62), C.hull) +
    light(dome, M.shine) + ring(W, base);
}

function tank(s, W, H) {
  const all = tube(W, -H / 2, H / 2), T = -H / 2, B = H / 2, bandTop = T + M.ring + M.gap;
  let out = solid(all, C.hull) + rect(-W / 2, bandTop, W, M.band, C.red);
  for (let y = bandTop + M.band + M.seam; y < B - M.seam / 2; y += M.seam) out += rect(-W / 2, y - 1.2, W, 2.4, C.cream);
  out += light(all, M.shine);
  // The fuel line, down the shaded side.
  out += rect(W * 0.27, T + M.ring, 7, H - M.ring * 2, C.steel) + rect(W * 0.27, T + M.ring, 2.4, H - M.ring * 2, C.steelLight);
  return out + ring(W, T) + ring(W, B - M.ring);
}

function engine(s, W, H) {
  const vac = s.ispSea < 200, big = W > 200, bell = W * exitShare(s) / 2;
  const T = -H / 2, plate = T + (big ? 20 : 15), neck = T + H * 0.4, throat = W * 0.1;
  const mount = [[T, W / 2], [plate, W / 2], [plate + H * 0.07, W * 0.36]];
  const cup = [[neck, throat], [neck + H * (vac ? 0.1 : 0.17), bell * 0.93, H / 2, bell]];
  const pipe = (d, w) => line(d, C.ink, w + 3) + line(d, C.steelLight, w);
  const w = big ? 9 : 5;
  let out = '';
  for (const k of [-1, 1]) out += pipe(`M${k * W * 0.27} ${plate}V${neck - H * 0.02}Q${k * W * 0.27} ${neck + H * 0.07} ${k * W * 0.1} ${neck + H * 0.07}`, w);
  out += round([[plate, W * 0.2], [plate + H * 0.13, W * 0.2], [neck, throat]], C.ink, 0.18);
  out += rect(-W * 0.155, plate + H * 0.075, W * 0.12, H * 0.07, C.gold, 2) + circle(W * 0.07, plate + H * 0.1, W * 0.035, C.red);
  out += solid(cup, vac ? C.gold : C.steel);
  for (const [t, wd] of [[0.3, 3], [0.55, 3], [0.78, 3]]) { // stiffening hoops follow the curve
    const y = (1 - t) ** 2 * neck + 2 * t * (1 - t) * cup[1][0] + t * t * H / 2;
    const x = (1 - t) ** 2 * throat + 2 * t * (1 - t) * cup[1][1] + t * t * bell;
    out += rect(-x, y, x * 2, wd, vac ? C.goldDark : C.steelDark);
  }
  out += light(cup, M.shine);
  out += round([[H / 2 - 5, bell], [H / 2, bell]], vac ? C.char : C.ink, 0.15);
  return out + round(mount, C.steel, M.shine) + ring(W, T) + bolts(W, (T + M.ring + plate) / 2 + 0.5);
}
// Width of the bell's open end as a share of the part's width.
const exitShare = s => (s.ispSea < 200 ? 0.88 : 0.66);

// Slanted warning stripes across a box, at the same pitch everywhere.
function hazard(x0, y0, w, h) {
  const count = Math.round(w / M.stripe), step = w / count, lean = Math.min(step * 0.4, h * 0.6);
  let out = rect(x0, y0, w, h, C.gold);
  for (let i = 0; i < count; i++) {
    const x = x0 + i * step + step * 0.06;
    out += poly([[x + lean, y0], [x + lean + step * 0.46, y0], [x + step * 0.46, y0 + h], [x, y0 + h]], C.ink);
  }
  return out;
}

function decoupler(s, W, H) {
  const lip = 5, T = -H / 2;
  return hazard(-W / 2, T + lip, W, H - lip * 2) + light(tube(W, T + lip, H / 2 - lip), M.shine) +
    round(tube(W, T, T + lip), C.steel, M.shine) + round(tube(W, H / 2 - lip, H / 2), C.steel, M.shine);
}

function adapter(s, W, H) {
  const a = s.top * 50, b = W / 2, all = [[-H / 2, a], [-H * 0.36, a], [H * 0.36, b], [H / 2, b]];
  const at = y => a + (b - a) * (y + H * 0.36) / (H * 0.72);
  const y = -H / 2 + M.ring + M.gap, low = y + M.band;
  return solid(all, C.hull) + solid([[y, Math.max(a, at(y))], [low, at(low)]], C.red) + light(all, M.shine) +
    ring(a * 2, -H / 2) + ring(W, H / 2 - M.ring);
}

// Drawn as the right-hand fin. Its left edge touches the tank.
function fin(s, W, H) {
  const x = -W / 2, e = W / 2, t = H / 2;
  const edge = k => [x + W * k, -t + (t * 1.15) * k];         // leading edge
  const foot = k => [x + W * k, t * 0.6 + t * 0.4 * k];       // trailing edge
  return poly([edge(0), edge(1), [e, t], foot(0)], C.red) +
    poly([edge(0.8), edge(1), [e, t], foot(0.8)], C.redDark) +
    poly([edge(0), edge(1), [e, t * 0.15 + H * 0.06], [x, -t + H * 0.08]], C.dusk, { 'fill-opacity': 0.22 }) +
    rect(x, -t + H * 0.12, W * 0.09, H * 0.66, C.ink);
}

// Solid booster: a painted casing with a short fixed nozzle.
function booster(s, W, H) {
  const T = -H / 2, skirt = H / 2 - H * 0.12, all = tube(W, T, skirt), bell = W * exitShare(s) / 2;
  const cup = [[skirt - 8, W * 0.17], [skirt + H * 0.04, bell * 0.86, H / 2, bell]];
  let out = round(cup, C.steel, M.shine) + round([[H / 2 - 5, bell], [H / 2, bell]], C.ink, 0.15);
  const bandTop = T + M.ring + M.gap;
  out += solid(all, C.hull) + rect(-W / 2, bandTop, W, M.band, C.gold);
  // Steel hoops where the casing's segments bolt together, in place of a tank's thin seams.
  for (let k = 1; k <= 3; k++) out += rect(-W / 2, bandTop + M.band + (skirt - bandTop - M.band) * k / 4 - 3.5, W, 7, C.steel);
  return out + light(all, M.shine) + ring(W, T) + ring(W, skirt - M.ring);
}

function nose(s, W, H) {
  const base = H / 2 - M.ring, tip = [[-H / 2, 0], [-H * 0.12, W * 0.47, base, W / 2]];
  return round(tip, C.red, M.shine) + ring(W, base);
}

/* ---------- Side parts ----------
 * Drawn for the right-hand side: the left edge touches the rocket. The game mirrors them, so
 * shading runs from the root to the tip or from top to bottom, never from one side of the sky.
 */
function clamp(s, W, H) {
  const x = -W / 2, e = W / 2, T = -H / 2, plate = M.ring;
  // Stripes run down the clamp, so they are the ring's stripes turned on their side.
  return `<g transform="rotate(90)">${hazard(T + 12, -W / 2 + plate, H - 24, W - plate * 2)}</g>` +
    rect(x, T, plate, H, C.ink) + rect(e - plate, T, plate, H, C.ink);
}

function leg(s, W, H) {
  const x = -W / 2, e = W / 2, T = -H / 2, B = H / 2, k = W / 90, grip = s.grip * 100;
  const foot = [e - 17 * k, B - 9 * k], hip = [x + 8 * k, T + 10 * k], knee = [x + 8 * k, T + grip - 10 * k];
  const on = t => [hip[0] + (foot[0] - hip[0]) * t, hip[1] + (foot[1] - hip[1]) * t], seg = (a, b) => `M${pt(...a)}L${pt(...b)}`;
  const strut = (d, w, fill) => line(d, C.ink, w + 3) + line(d, fill, w);
  return strut(seg(knee, on(0.6)), 6 * k, C.steel) + strut(seg(on(0.45), foot), 6.5 * k, C.steelLight) + strut(seg(hip, on(0.62)), 12 * k, C.hull) +
    line(seg(on(0.5), on(0.57)), C.red, 12 * k) + circle(...on(0.62), 5.5 * k, C.ink) +
    rect(x, T, 9 * k, grip, C.ink, 0) + circle(...hip, 5 * k, C.gold) + circle(...knee, 4.4 * k, C.gold) +
    poly([[foot[0] - 9 * k, B - 9 * k], [foot[0] + 9 * k, B - 9 * k], [e, B], [e - 34 * k, B]], C.ink) + circle(...foot, 5 * k, C.steelLight);
}

function drawPart(type, s) {
  const W = s.w * 100, H = s.h * 100;
  const draw = {
    pod: () => (s.crew ? pod(s, W, H) : probe(s, W, H)), chute: () => chute(s, W, H), tank: () => tank(s, W, H),
    engine: () => (s.solid ? booster(s, W, H) : engine(s, W, H)), nose: () => nose(s, W, H),
    decoupler: () => (s.side ? clamp : decoupler)(s, W, H), leg: () => leg(s, W, H), adapter: () => adapter(s, W, H), fin: () => fin(s, W, H),
  }[s.kind];
  if (!draw) throw new Error(`No drawing for part kind "${s.kind}" (${type})`);
  const meta = { name: s.name, w: W / 100, h: H / 100, anchor: [0.5, 0.5] };
  if (s.kind === 'engine') meta.exitWidth = +(W / 100 * exitShare(s)).toFixed(3);
  if (s.side) meta.note = 'Drawn for the right-hand side. Mirror it for the left.';
  return { box: [-W / 2, -H / 2, W, H], body: draw(), meta };
}

module.exports = { drawPart, porthole };
