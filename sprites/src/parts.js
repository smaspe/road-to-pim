/* parts.js: one drawing for each kind of rocket part, filling its box in rocket-format/parts.json exactly.
 * README.md says what each marking means. Side parts are drawn for the right.
 */
'use strict';
const { INK: K, RAMPS: R, Grid, S, seg, inside, round } = require('./pixel.js');
const { box, outline, half, fin, leg } = require('./geometry.js');
const crew = require('./crew.js');

const Q = 5, BAND = 20;                        // one art pixel; the height of a coloured band
const exitShare = s => (s.ispSea < 200 ? 0.88 : 0.66); // the width of the nozzle, as a share of the part's
const bells = s => (s.w > 2 ? { at: [-75, 0, 75], w: 80 } : { at: [-30, 30], w: 60 }); // of an engine for the ground, in centimetres
const hull = (p, x, y, i, j, ramp) => { const w = Math.round(half(p, y) / Q) * Q; return Math.abs(x) > w ? null : Math.abs(x) > w - Q ? K : round(ramp, x / w, i, j); };
const joint = (p, x, y) => (half(p, y) > Math.abs(x) ? K : null);
const band = (y, top, h = BAND) => y > top + 15 && y < top + 15 + h;

const draw = {
  pod(s) {
    const { H, T, B } = box(s), p = outline.pod(s), middle = Math.round(H * 0.06 / Q) * Q;
    return (x, y, i, j) => {
      for (let q = 0; q < s.crew; q++) { const c = crew.window(q, x - (q - (s.crew - 1) / 2) * 65, y - middle); if (c) return c; }
      return y < T + Q || (y > B - 20 && y < B - 15) ? joint(p, x, y) : hull(p, x, y, i, j, y > B - 15 ? 'char' : band(y, T, 15) ? 'red' : 'hull');
    };
  },
  camera(s) { // no seats: a gold box with a camera
    const { T, B, R: W } = box(s), p = [[T, W], [B, W]];
    return (x, y, i, j) => {
      const d = Math.hypot(x, y); if (d < 15) return d > 10 ? K : R.glass[x + y < -5 ? 0 : x + y > 5 ? 3 : 1];
      if (y < T + Q || y > B - Q) return K;
      if (Math.abs(x) > W - 10 && (y < T + 10 || y > B - 10)) return R.steel[2];
      return Math.abs(x - 35) < 5 && Math.abs(y) < 5 ? R.red[1] : hull(p, x, y, i, j, 'gold');
    };
  },
  chute(s) { const { B } = box(s), p = outline.chute(s); return (x, y, i, j) => (y > B - 10 ? K : hull(p, x, y, i, j, Math.floor((x / Math.max(20, half(p, y)) + 1) * 2.5) % 2 ? 'hull' : 'red')); },
  nose(s) { const { B } = box(s), p = outline.nose(s); return (x, y, i, j) => (y > B - Q ? K : hull(p, x, y, i, j, 'red')); },
  adapter(s) { const { T, B } = box(s), p = outline.adapter(s); return (x, y, i, j) => (y < T + Q || y > B - Q ? joint(p, x, y) : hull(p, x, y, i, j, band(y, T) ? 'red' : 'hull')); },
  tank(s) { // also the case of a solid booster, which has a gold band and a nozzle
    const { T, B, W } = box(s), p = [[T, W / 2], [B, W / 2]], foot = s.solid ? B - Math.round(s.h * 12 / Q) * Q : B, bell = s.solid && outline.bell(s);
    return (x, y, i, j) => {
      if (y > foot) return hull(bell, x, y, i, j, y > B - Q ? 'char' : 'steel');
      if (y < T + Q || y > foot - Q) return K;
      if (band(y, T)) return hull(p, x, y, i, j, s.solid ? 'gold' : 'red');
      const row = Math.round((y - T - 15 - BAND - Q / 2) / Q); // a seam every 12 pixels, unless it would touch the joint
      return row % 12 === 11 && y < foot - 25 && Math.abs(x) < W / 2 - Q ? R.hull[x > W * 0.15 ? 3 : 2] : hull(p, x, y, i, j, 'hull');
    };
  },
  cluster(s) { // an engine for the ground: two or three bells side by side under one plate
    const { T, B, R: W } = box(s), { at, w } = bells(s), top = T + (W > 100 ? 30 : 20), g = new Grid([-W, T, 2 * W, B - T], Q);
    const one = [[top, w * 0.2], [top + (B - top) * 0.3, w * 0.42, B, w / 2]], out = [...at].sort((a, b) => Math.abs(b) - Math.abs(a)); // the middle one is in front
    g.paint((x, y, i, j) => (y > top ? null : y < T + Q || y > top - Q || Math.abs(x) > W - Q || (y > T + 8 && y < T + 13 && i % 4 === 2) ? K : round('steel', x / W, i, j)));
    for (const c of out) g.paint((x, y, i, j) => (y < top ? null : y > B - Q && Math.abs(x - c) < half(one, y) ? K : hull(one, x - c, y, i, j, 'steel')));
    return (x, y, i, j) => g.px[j][i];
  },
  engine(s) {
    const { T, B, R: W } = box(s), m = outline.mount(s), b = outline.bell(s), vac = s.ispSea < 200, plate = T + (W > 100 ? 20 : 15);
    return (x, y, i, j) => {
      if (y < T + Q) return K;
      if (y > b[0][0]) return y > B - Q && half(b, y) > Math.abs(x) ? K : hull(b, x, y, i, j, vac ? 'gold' : 'steel');
      const c = half(m, y) && hull(m, x, y, i, j, 'steel'); if (c) return y < plate && y > T + 8 && y < T + 13 && i % 4 === 2 ? K : c;
      return Math.abs(x) < W * 0.36 ? (Math.abs(x) > W * 0.36 - Q ? K : x < -W * 0.05 ? R.gold[2] : R.steel[3]) : Math.abs(Math.abs(x) - W * 0.52) < 3.5 ? R.steel[1] : null;
    };
  },
  decoupler(s) { const { T, B, R: W } = box(s); return (x, y, i, j) => (y < T + Q || y > B - Q ? R.steel[x > W * 0.4 ? 2 : 1] : (i + j) % 6 < 3 ? K : round('gold', x / W, i, j)); },
  clamp(s) { // two steel plates and a striped bar; the steel edges keep it readable on dark backgrounds
    const { B, R: W } = box(s);
    return (x, y, i, j) => {
      if (Math.abs(x) > W - Q) return R.steel[x < 0 ? 1 : 2];
      if (Math.abs(y) > B - 5) return null;
      return Math.abs(y) > B - 10 ? R.steel[y < 0 ? 1 : 2] : (i + j) % 4 < 2 ? K : R.gold[1];
    };
  },
  fin(s) { const { R: W } = box(s), f = fin(s); return (x, y, i, j) => (!inside(f, x, y) ? null : x < -W + Q || !inside(f, x + Q, y) || !inside(f, x, y - Q) || !inside(f, x, y + Q) ? K : R.red[x > W * 0.3 ? 2 : (x > W * 0.05 && (i + j) % 2) ? 2 : 1]); },
  leg(s) { // a thick cream strut, red above the knee, on a wide gold foot: light enough to see in space, edged to show on pale ground
    const { T, B, R: W } = box(s), l = leg(s), k = Math.max(l.k, 1.15), foot = l.on(1), g = new Grid([-W, T, 2 * W, B - T], Q);
    const along = (x, y) => (y - l.hip[1]) / (foot[1] - l.hip[1]), sole = B - Math.round(3 * k) * Q;
    g.lay(S.line([l.knee, l.on(0.6)], 4.5 * k), R.steel[1]);
    g.lay(S.line([l.on(0.4), [foot[0], sole]], 5.5 * k), (x, y) => R.hull[(x - l.hip[0]) / (foot[0] - l.hip[0]) > along(x, y) ? 1 : 0]);
    g.lay(S.line([l.hip, l.on(0.55)], 8.5 * k), (x, y) => R[along(x, y) > 0.34 && along(x, y) < 0.48 ? 'red' : 'hull'][(x - l.hip[0]) / (foot[0] - l.hip[0]) > along(x, y) + 0.08 ? 2 : 1]);
    g.lay((x, y) => y > sole && y < B - Q && x > foot[0] - 24 * k && x < W - Q, (x, y) => R.gold[y < sole + Q ? 0 : 1]);
    g.each((x, y, i, j) => { if (x < -W + 2 * Q && y < T + s.grip * 100) g.px[j][i] = R.steel[x < -W + Q ? 2 : 1]; });
    return (x, y, i, j) => g.px[j][i];
  },
  'engine-s-ion'(s) { // three bottles of propellant above a flat, glowing grid
    const { T, B, R: W } = box(s), rim = B - 25, g = new Grid([-W, T, 2 * W, B - T], Q), w = W - Q;
    g.paint((x, y) => (y < T + Q ? K : y < T + 15 ? R.steel[x > W * 0.4 ? 2 : 1] : y < rim && Math.abs(x) < W * 0.75 ? R.steel[3] : null));
    for (const at of [-30, 0, 30]) g.lay(S.soft(at - 10, T + 20, 20, rim - T - 20, 6), (x, y) => (y > T + 30 && y < T + 35 ? R.red[x < at + 5 ? 1 : 2] : R.hull[x < at - 5 ? 0 : x < at + 5 ? 1 : 2]));
    return (x, y, i, j) => (y < rim ? g.px[j][i] : Math.abs(x) > w ? null : y < rim + Q || Math.abs(x) > w - Q ? K : y < rim + 15 ? round('gold', x / w, i, j) : y < B - Q ? R.glass[i % 2 ? 1 : 0] : R.glass[i % 2 ? 2 : 1]);
  },
  'engine-s-atom'(s) { // a long grey core with glowing slots, then a bell
    const { T, B, R: W } = box(s), neck = B - 65, core = W * 0.75, bell = [[neck, W * 0.3], [neck + 14, W * exitShare(s) * 0.93, B, W * exitShare(s)]];
    return (x, y, i, j) => {
      if (y < T + Q) return K;
      if (y < T + 20) return y > T + 15 ? K : R.steel[x > W * 0.4 ? 2 : 1];
      if (y > neck) return y > B - Q && half(bell, y) > Math.abs(x) ? K : hull(bell, x, y, i, j, s.ispSea < 200 ? 'gold' : 'steel');
      const row = Math.round((y - T - 22.5) / Q), part = row % 5;
      if (Math.abs(x) > core && y > neck - 10 && y < neck - Q && Math.abs(x) < W - Q) return R.rust[2];
      if (Math.abs(x) > core) return y < neck - 10 && Math.abs(x) > W - 10 && Math.abs(x) < W - Q + 1 ? R.rust[x < 0 ? 1 : 2] : null;
      if (y > neck - Q || Math.abs(x) > core - Q) return K;
      if (part === 4) return round('steel', x / core, i, j);
      if ((part === 1 || part === 2) && Math.abs(x) < 30 && Math.floor((x + 30) / Q) % 4 > 0 && Math.floor((x + 30) / Q) % 4 < 3) return part === 1 ? R.gold[0] : R.red[1];
      return round('stone', x / core, i, j);
    };
  },
  'chute-side'(s) { // a packed parachute strapped to the tank on its left
    const { T, B, R: W } = box(s), pack = S.soft(-W + Q, T, 2 * W - Q, B - T, 14), edge = (x, y) => !pack(x - Q, y) || !pack(x + Q, y) || !pack(x, y - Q) || !pack(x, y + Q);
    return (x, y) => {
      if (x < -W + Q) return Math.abs(y) < B - 10 ? R.steel[2] : null;
      if (!pack(x, y)) return null;
      return edge(x, y) ? K : Math.abs(y + 20) < Q || Math.abs(y - 20) < Q ? R.steel[y < -20 || (y > 0 && y < 20) ? 1 : 2] : Math.floor((x + W - 10) / 10) % 2 ? R.hull[1] : R.red[x > W * 0.4 ? 2 : 1];
    };
  },
  room(s) { // a small house: a red roof, two lit windows and a door
    const { T, B, R: W } = box(s), p = outline.room(s), eaves = p[1][2], g = new Grid([-W, T, 2 * W, B - T], Q);
    g.paint((x, y, i, j) => (y < T + Q || y > B - Q ? joint(p, x, y) : y > B - 15 ? hull(p, x, y, i, j, 'steel') : y < eaves ? hull(p, x, y, i, j, 'red') : y < eaves + Q ? joint(p, x, y) : hull(p, x, y, i, j, 'hull')));
    for (const side of [-1, 1]) {
      const at = side * W * 0.6, up = eaves + 35;
      g.lay(S.disc(at, up, 20), (x, y) => (Math.hypot(x - at, y - up) > 15 ? R.steel[x - at + y - up < 0 ? 0 : 2] : y > up + 5 ? R.gold[2] : x - at + y - up < 0 ? R.gold[0] : R.gold[1]));
    }
    g.lay((x, y) => Math.abs(x) < 20 && y > eaves - 5 && y < B - 5 && !(Math.abs(x) > 15 && y < eaves), (x, y) => (Math.abs(x) < 10 && y > eaves + 10 && y < eaves + 25 ? R.gold[0] : x > 10 && y > eaves + 40 && y < eaves + 45 ? R.gold[1] : R.steel[x > 10 ? 3 : 2]));
    return (x, y, i, j) => g.px[j][i];
  },
  maker(s) { // a copper still that drips into a drum with a gauge, in an open frame
    const { T, B, R: W } = box(s), g = new Grid([-W, T, 2 * W, B - T], Q), copper = x => R.rust[x < -35 ? 0 : x < -20 ? 1 : x < -10 ? 2 : 3];
    g.paint((x, y) => (y < T + Q || y > B - Q ? K : y < T + 10 || y > B - 10 ? R.steel[x > W * 0.4 ? 2 : 1] : Math.abs(x) > W - Q ? R.steel[x < 0 ? 1 : 2] : R.steel[3]));
    g.lay(S.line([[-22, -10], [-22, -29], [32, -29], [32, 0]], 3), (x, y) => R.rust[y < -28 ? 0 : 1]);
    g.lay((x, y) => Math.abs(x + 25) < (y > 0 ? 25 : 25 - (y + 0) ** 2 / 20) && y > -20 && y < 40, copper);
    g.lay((x, y) => x > 10 && x < 50 && y > -10 && y < 40, x => R.hull[x < 20 ? 0 : x < 40 ? 1 : 2]);
    g.lay(S.disc(30, 12.5, 11), (x, y) => (Math.abs(x - 32) < 3 && y < 14 ? R.red[1] : R.hull[0]));
    g.each((x, y, i, j) => { if (y > 25 && y < 35 && x < -5 && x > -45) g.px[j][i] = y < 30 ? R.gold[0] : R.gold[1]; });
    return (x, y, i, j) => g.px[j][i];
  },
  // Docking ports: every docking face is the same pale strip with dark latches. They are lit flat,
  // because docked ships can be drawn turned.
  'dock-s'(s) { const { T, B, R: W } = box(s); return (x, y, i) => (y < T + 10 ? face_(i, x, W) : y > B - Q || Math.abs(x) > W - Q ? K : y < T + 15 ? K : R.steel[y > B - 10 ? 2 : 1]); },
  'dock-chute'(s) {
    const { T, B, R: W } = box(s);
    return (x, y, i) => (y < T + 10 ? (Math.abs(x) < W - 5 ? face_(i, x, W - 5) : null) : y < T + 15 || y > B - Q || Math.abs(x) > W - Q ? K : Math.floor((x / W + 1) * 2.5) % 2 ? R.hull[1] : R.red[1]);
  },
  'dock-side'(s) {
    const { T, B, R: W } = box(s);
    return (x, y, i, j) => { const h = B - 15 * (x + W < 15 ? 1 : 0); return x > W - 10 ? face_(j, y, B) : x > W - 15 ? K : Math.abs(y) > h ? null : Math.abs(y) > h - Q || x < -W + Q ? K : R.steel[x < -W + 15 ? 2 : 1]; };
  },
  puffer(s) { // a block on the hull with a nozzle up, down and out
    const { T, B, R: W } = box(s);
    return (x, y) => (Math.abs(y) < 10 ? (x < -W + Q ? K : x > W - Q ? R.steel[3] : Math.abs(y) > 5 ? K : R.hull[1]) : x < -W + 5 || x > W - 5 ? null : Math.abs(y) > B - Q ? R.steel[3] : x > -W + 10 && x < W - 10 ? R.steel[1] : null);
  },
};
const face_ = (i, at, end) => (Math.abs(at) > end - 5 ? K : i % 6 === 2 || i % 6 === 3 ? R.glass[3] : R.glass[1]);

function drawPart(type, s) {
  const { W, H } = box(s), kind = draw[type] ? type : s.solid ? 'tank' : s.kind === 'pod' && !s.crew ? 'camera' : s.kind === 'decoupler' && s.side ? 'clamp' : s.kind === 'engine' && s.ispSea >= 200 ? 'cluster' : s.kind;
  if (!draw[kind]) throw new Error(`No drawing for part kind "${s.kind}" (${type})`);
  if ((W % Q) + (H % Q) > 1e-6 && Math.abs(W / Q - Math.round(W / Q)) + Math.abs(H / Q - Math.round(H / Q)) > 1e-6) throw new Error(`${type} is not a whole number of ${Q} cm pixels`);
  const area = [-W / 2, -H / 2, W, H].map(v => +v.toFixed(2)), meta = { name: s.name, w: s.w, h: s.h, anchor: [0.5, 0.5] };
  if (s.kind === 'engine') meta.exitWidth = +(s.w * exitShare(s)).toFixed(3);
  if (kind === 'cluster') { const { at, w } = bells(s); meta.bells = { at: at.map(x => x / 100), w: w / 100 }; }
  const middle = Math.round(H * 0.06 / Q) * Q;
  if (kind === 'pod') meta.windows = Array.from({ length: s.crew }, (_, q) => [(q - (s.crew - 1) / 2) * 0.65, middle / 100]); // one for each seat, from the middle of the part, y down
  if (kind === 'room') { const up = outline.room(s)[1][2] + 35; meta.windows = [-1, 1].map(side => [side * s.w * 0.3, up / 100]); }
  if (s.side) meta.note = 'Drawn for the right-hand side. Mirror it for the left.';
  return { grid: new Grid(area, Q).paint(draw[kind](s)), meta };
}
module.exports = { drawPart };
