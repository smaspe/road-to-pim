/* styles.js: trial looks for the rocket parts, for choosing between. The game does not use these.
 * Each style is { name, part(type, spec), flame(width), sky, ground, ink }.
 * part() draws in the part's own box, like the real set. flame() starts at the nozzle, pointing down.
 */
'use strict';
const { C, n, pt, path, line, circle, ellipse, rect, poly, strip, solid, light, random, smooth } = require('./flat/draw.js');
const { drawPart } = require('./flat/parts.js');
const { M, box, outline, half, fin, leg } = require('./geometry.js');
const { pixelCrew, posterCrew } = require('./crew.js');

const seg = (a, b) => `M${pt(...a)}L${pt(...b)}`;
const windows = (s, H, draw) => { const g = s.w * 25; return Array.from({ length: s.crew }, (_, i) => draw((i - (s.crew - 1) / 2) * g, H * 0.08)).join(''); };
const slice = (profile, y0, y1, k0 = -1, k1 = 1) => { // part of a round body between two heights
  const steps = 8, at = i => y0 + (y1 - y0) * i / steps, r = [], l = [];
  for (let i = 0; i <= steps; i++) { const w = half(profile, at(i)); r.push([w * k1, at(i)]); l.unshift([w * k0, at(i)]); }
  return 'M' + [...r, ...l].map(p => pt(...p)).join('L') + 'Z';
};

/* ---------- Current ---------- */
const flat = {
  name: 'Current', sky: '#8fc4dc', ground: '#aaa59d', space: '#1a2438', ink: '#26323d',
  part: (type, s) => drawPart(type, s).body,
  flame: w => { const k = w / 100; return ['#f0641e', '#ffb02e', '#fff3c4'].map((c, i) => { const a = [48, 41, 31][i] * k, b = [62, 44, 27][i] * k, l = [300, 228, 150][i] * k; return path(`M${n(-a)} 0C${pt(-b, l * 0.22)} ${pt(-b * 0.7, l * 0.6)} 0 ${n(l)}C${pt(b * 0.7, l * 0.6)} ${pt(b, l * 0.22)} ${n(a)} 0Z`, c); }).join(''); },
};

/* ---------- Cartoon: fat outlines, balloon shapes, faces in the windows ---------- */
const cartoon = (() => {
  const O = '#2b1d3a', SW = 6, P = { hull: '#fffdf5', red: '#ff4b4b', gold: '#ffc928', steel: '#9fb6d8', blue: '#7fdcff', shade: '#6a4c93' };
  const ink = d => line(d, O, SW, { 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
  const shape = (d, fill, more = '') => path(d, fill) + more + ink(d);
  const thin = p => p.map(s => s.map((v, i) => (i % 2 ? Math.max(0, v - SW / 2) : v)));
  const pill = (R, T, B, q) => { const k = R - SW / 2, t = T + SW / 2, b = B - SW / 2; return [[t, k * 0.84], [t, k, t + q, k], [b - q, k], [b, k, b, k * 0.84]]; };
  const shade = p => path(strip(p, 0.42, 1), P.shade, { 'fill-opacity': 0.2 });
  const gloss = (x, y0, y1, w = 9) => line(`M${n(x)} ${n(y0)}V${n(y1)}`, '#ffffff', w, { 'stroke-linecap': 'round', 'stroke-opacity': 0.95 });
  // A band that sags in the middle, which makes the body look round.
  const sash = (k, y, h, fill) => { const d = `M${n(-k)} ${n(y)}Q0 ${n(y + 12)} ${n(k)} ${n(y)}V${n(y + h)}Q0 ${n(y + h + 12)} ${n(-k)} ${n(y + h)}Z`; return path(d, fill) + line(`M${n(-k)} ${n(y)}Q0 ${n(y + 12)} ${n(k)} ${n(y)}M${n(-k)} ${n(y + h)}Q0 ${n(y + h + 12)} ${n(k)} ${n(y + h)}`, O, 4); };
  const skins = ['#ffd3a8', '#a8663f', '#e8a878'];
  const face = (x, y, r, i) => circle(x, y, r, '#3a6ea8') + circle(x, y + r * 0.26, r * 0.7, skins[i % 3]) +
    circle(x - r * 0.27, y + r * 0.1, r * 0.17, '#ffffff') + circle(x + r * 0.27, y + r * 0.1, r * 0.17, '#ffffff') + circle(x - r * 0.24, y + r * 0.12, r * 0.09, O) + circle(x + r * 0.3, y + r * 0.12, r * 0.09, O) +
    line(`M${n(x - r * 0.24)} ${n(y + r * 0.45)}Q${pt(x, y + r * 0.7)} ${pt(x + r * 0.24, y + r * 0.45)}`, O, r * 0.1, { 'stroke-linecap': 'round' }) +
    path(`M${pt(x - r * 0.8, y - r * 0.2)}Q${pt(x - r * 0.6, y - r * 0.8)} ${pt(x, y - r * 0.84)}Q${pt(x - r * 0.5, y - r * 0.55)} ${pt(x - r * 0.8, y - r * 0.2)}Z`, '#ffffff', { 'fill-opacity': 0.8 }) +
    line(`M${pt(x - r, y)}A${n(r)} ${n(r)} 0 1 1 ${pt(x + r, y)}A${n(r)} ${n(r)} 0 1 1 ${pt(x - r, y)}Z`, O, SW + 5) + line(`M${pt(x - r, y)}A${n(r)} ${n(r)} 0 1 1 ${pt(x + r, y)}A${n(r)} ${n(r)} 0 1 1 ${pt(x - r, y)}Z`, P.gold, 4);
  const draw = {
    pod(s) {
      const { H, T, B, R } = box(s), b = B - 14, k = R - SW / 2, p = [[T + 3, s.top * 50 - 3], [T + H * 0.16, k * 0.98, b, k]];
      const foot = `M${-k} ${b}H${k}Q${k} ${B - 3} ${n(k * 0.8)} ${B - 3}H${n(-k * 0.8)}Q${-k} ${B - 3} ${-k} ${b}Z`;
      return shape(foot, '#b0673f') + shape(strip(p, -1, 1), P.hull, path(slice(p, T + 3, T + 22), P.red) + shade(p)) + line(`M${n(-half(p, T + 22))} ${T + 22}H${n(half(p, T + 22))}`, O, 4) +
        (s.crew > 1 ? [-1, 0, 1].map((i, j) => face(i * 63, H * 0.1, 26, j)).join('') : face(0, H * 0.08, 31, 0));
    },
    chute(s) { const { T, B, R } = box(s), p = [[T + 3, 0], [T + 3, R, B - 9, R - 3]]; return shape(strip(p, -1, 1), P.red, path(strip(p, -0.36, 0.36), P.hull) + shade(p) + line(strip(p, -0.36, 0.36), O, 3.5)) + shape(`M${3 - R} ${B - 9}H${R - 3}V${B - 3}H${3 - R}Z`, P.steel); },
    nose(s) { const { H, T, B, R } = box(s), p = [[T + 3, 0], [T + 3, R * 0.5, T + H * 0.4, R * 0.76], [T + H * 0.7, R, B - 3, R - 3]]; return shape(strip(p, -1, 1), P.red, shade(p) + gloss(-R * 0.42, -H * 0.06, H * 0.2)); },
    tank(s) {
      const { W, H, T, B, R } = box(s), p = pill(R, T, B, Math.min(26, H * 0.24)), k = R - SW / 2;
      return rect(-W * 0.38, T, W * 0.76, H, O) + shape(strip(p, -1, 1), P.hull, sash(k, T + 28, 30, P.red) + shade(p) + (H > 150 ? gloss(-R * 0.66, T + 92, Math.min(B - 34, T + 160)) : ''));
    },
    solid(s) {
      const { W, H, T, B, R } = box(s), b = B - H * 0.12, p = pill(R, T, b, 26), k = R - SW / 2;
      return draw.bell(s) + rect(-W * 0.38, T, W * 0.76, 20, O) + shape(strip(p, -1, 1), P.hull, sash(k, T + 28, 30, P.gold) + shade(p) + gloss(-R * 0.66, T + 92, T + 190));
    },
    bell(s) { const { B } = box(s), q = thin(outline.bell(s)), w = q[q.length - 1].at(-1), p = [q[0], [q[1][0], w * 0.86, B - 10, w - 3]], vac = s.ispSea < 200; return shape(strip(p, -1, 1), vac ? P.gold : P.steel, shade(p) + gloss(-w * 0.5, B - (B - q[0][0]) * 0.42, B - 24, 7)) + shape(`M${n(3 - w)} ${B - 13}H${n(w - 3)}Q${n(w)} ${B - 3} ${n(w - 3)} ${B - 3}H${n(3 - w)}Q${n(-w)} ${B - 3} ${n(3 - w)} ${B - 13}Z`, vac ? '#e07b2e' : '#6d80a6'); },
    engine(s) {
      const { H, T, R } = box(s), k = R - 3, y = T + (R > 100 ? 30 : 22), neck = T + H * 0.42;
      return shape(`M${-R * 0.34} ${y}H${R * 0.34}V${n(neck + 4)}H${-R * 0.34}Z`, '#6d80a6') + draw.bell(s) + shape(`M${-k} ${T + 3}H${k}Q${k} ${y} ${n(k * 0.72)} ${y}H${n(-k * 0.72)}Q${-k} ${y} ${-k} ${T + 3}Z`, P.steel);
    },
    decoupler(s) {
      const { W, H, T, R } = box(s);
      if (s.side) return rect(-R, -13, W, 26, O) + rect(-R, -7, W, 14, P.gold) + shape(`M${3 - R} ${T + 3}H${6 - R}V${-T - 3}H${3 - R}Z`, P.gold) + shape(`M${R - 3} ${T + 3}H${R - 6}V${-T - 3}H${R - 3}Z`, P.gold);
      const count = Math.round(W / 24), step = (W - 6) / count; let d = '';
      for (let i = 0; i < count; i++) d += `M${n(3 - R + step * (i + 0.28))} ${-T - 5}L${n(3 - R + step * (i + 0.72))} ${T + 5}`;
      return shape(`M${8 - R} ${T + 3}H${R - 8}Q${R - 3} ${T + 3} ${R - 3} 0Q${R - 3} ${-T - 3} ${R - 8} ${-T - 3}H${8 - R}Q${3 - R} ${-T - 3} ${3 - R} 0Q${3 - R} ${T + 3} ${8 - R} ${T + 3}Z`, P.gold, line(d, O, 7));
    },
    fin(s) { const { T, B, R, W } = box(s); const d = `M${-R} ${T + 4}Q${n(-R + W * 0.8)} ${n(T + W * 0.35)} ${R - 4} ${n(B * 0.55)}Q${R + 1} ${B + 2} ${n(R - W * 0.3)} ${B - 4}Q${n(-R + W * 0.35)} ${n(B * 0.6)} ${-R} ${n(B * 0.62)}Z`; return shape(d, P.red, line(`M${n(-R + W * 0.22)} ${n(T * 0.35)}Q${n(W * 0.12)} ${n(T * 0.1)} ${n(W * 0.26)} ${n(B * 0.28)}`, '#ffffff', 6, { 'stroke-linecap': 'round', 'stroke-opacity': 0.8 })); },
    leg(s) { const { T, B, R } = box(s), g = leg(s), k = g.k, st = (d, w, c) => line(d, O, w + SW * 2, { 'stroke-linecap': 'round' }) + line(d, c, w, { 'stroke-linecap': 'round' }); return st(seg(g.knee, g.on(0.55)), 6 * k, P.steel) + st(seg(g.on(0.4), g.foot), 7 * k, P.steel) + st(seg(g.hip, g.on(0.56)), 13 * k, P.hull) + st(seg(g.on(0.4), g.on(0.46)), 13 * k, P.red) + shape(`M${n(g.foot[0] - 17 * k)} ${B - 3}Q${n(g.foot[0] - 15 * k)} ${n(B - 17 * k)} ${n(g.foot[0])} ${n(B - 17 * k)}T${R - 3} ${B - 3}Z`, P.gold) + rect(-R, T, 8, s.grip * 100, O); },
  };
  return {
    name: 'Cartoon', sky: '#57c7ff', ground: '#c9b8e8', space: '#3b2a63', ink: O,
    part: (type, s) => draw[s.solid ? 'solid' : s.kind](s),
    flame: w => { const k = w / 100, f = (a, l, c) => `M${n(-a * k)} 0Q${pt(-a * 1.7 * k, l * 0.42 * k)} ${pt(-a * 0.5 * k, l * 0.66 * k)}Q${pt(-a * 0.42 * k, l * 0.86 * k)} ${pt(0, l * k)}Q${pt(a * 0.42 * k, l * 0.86 * k)} ${pt(a * 0.5 * k, l * 0.66 * k)}Q${pt(a * 1.7 * k, l * 0.42 * k)} ${n(a * k)} 0Z`; return shape(f(46, 270), '#ff6b2c') + path(f(31, 200), P.gold) + path(f(17, 125), '#ffffff'); },
  };
})();

/* ---------- Pixel: 5 cm pixels, four shades of each colour, dithered shading ---------- */
const pixel = (() => {
  const Q = 5, K = '#1c1a2e';
  const R4 = { hull: ['#fffbe8', '#e9dcc0', '#b9a48e', '#7a6470'], red: ['#ff8f63', '#e23f2c', '#a22039', '#611638'], gold: ['#ffe884', '#f3b12f', '#c0702a', '#6e3a30'], steel: ['#d8e4ea', '#94a5b5', '#5d6c82', '#383f58'], glass: ['#e6ffff', '#5fd0e0', '#2b87a8', '#1d4a78'], char: ['#a0685a', '#74463f', '#4e2c34', '#321d2b'] };
  const tone = (ramp, u, i, j) => { // light from the left, with a checkerboard where two shades meet
    const odd = (i + j) % 2, r = R4[ramp];
    if (u < -0.62) return r[1];
    if (u < -0.3) return r[0];
    if (u < -0.12) return r[odd ? 0 : 1];
    if (u < 0.3) return r[1];
    if (u < 0.48) return r[odd ? 1 : 2];
    if (u < 0.8) return r[2];
    return r[3];
  };
  // Draws w x h pixels from colour(x, y, i, j), joining runs of one colour.
  function plot(W, T, H, colour, cx = 0) {
    const runs = {}, cols = Math.round(W / Q), rows = Math.round(H / Q);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols;) {
      const at = q => colour((q + 0.5) * Q - W / 2 + cx, T + (j + 0.5) * Q, q, j), c = at(i); let e = i + 1;
      while (e < cols && at(e) === c) e++;
      if (c) (runs[c] ||= []).push(`M${n(i * Q - W / 2 + cx)} ${n(T + j * Q)}h${(e - i) * Q}v${Q}h${-(e - i) * Q}z`);
      i = e;
    }
    return `<g shape-rendering="crispEdges">${Object.entries(runs).map(([c, d]) => path(d.join(''), c)).join('')}</g>`;
  }
  const inside = (pts, x, y) => { let yes = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [a, b] = pts[i], [c, d] = pts[j]; if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) yes = !yes; } return yes; };
  const away = (a, b, x, y) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t); };
  const solidRound = (p, x, y, i, j, ramp) => { const w = Math.round(half(p, y) / Q) * Q; return Math.abs(x) > w ? null : Math.abs(x) > w - Q ? K : tone(ramp, x / w, i, j); };
  const crew = pixelCrew({ plot, Q, ink: K, ramps: R4 });
  const art = {
    pod(s) { const { H, T, B } = box(s), p = outline.pod(s); return (x, y, i, j) => {
      for (let q = 0; q < s.crew; q++) { const c = crew.window(q, x - (q - (s.crew - 1) / 2) * 65, y - Math.round(H * 0.06 / Q) * Q); if (c) return c; }
      if (!s.crew && Math.hypot(x, y + 2.5) < 14) return Math.hypot(x, y + 2.5) > 9 ? K : R4.glass[x + y < -4 ? 0 : 1];
      return y < T + Q || (y > B - 20 && y < B - 15) ? (half(p, y) > Math.abs(x) ? K : null) : solidRound(p, x, y, i, j, y > B - 15 ? 'char' : s.crew && y > T + 15 && y < T + 30 ? 'red' : 'hull'); }; },
    chute(s) { const { B, R } = box(s), p = outline.chute(s); return (x, y, i, j) => (y > B - 10 ? K : solidRound(p, x, y, i, j, Math.floor((x / Math.max(20, half(p, y)) + 1) * 2.5) % 2 ? 'hull' : 'red')); },
    adapter(s) { const { T, B } = box(s), p = outline.adapter(s); return (x, y, i, j) => (y < T + Q || y > B - Q ? (half(p, y) > Math.abs(x) ? K : null) : solidRound(p, x, y, i, j, y > T + 15 && y < T + 30 ? 'red' : 'hull')); },
    nose(s) { const { B } = box(s), p = outline.nose(s); return (x, y, i, j) => (y > B - Q ? K : solidRound(p, x, y, i, j, 'red')); },
    tank(s) { const { T, B, W } = box(s), p = [[T, W / 2], [B, W / 2]], foot = s.solid ? B - Math.round(s.h * 12 / Q) * Q : B, bell = outline.bell; return (x, y, i, j) => {
      if (y > foot) return solidRound(bell(s), x, y, i, j, y > B - Q ? 'char' : 'steel');
      if (y < T + Q || y > foot - Q) return K;
      if (y > T + 15 && y < T + 45) return solidRound(p, x, y, i, j, s.solid ? 'gold' : 'red');
      const row = Math.round((y - T - 45) / Q) % 12 === 11; return row && Math.abs(x) < W / 2 - Q ? R4.hull[x > W * 0.15 ? 3 : 2] : solidRound(p, x, y, i, j, 'hull'); }; },
    engine(s) { const { H, T, B, R } = box(s), m = outline.mount(s), b = outline.bell(s), vac = s.ispSea < 200, plate = T + (R > 100 ? 20 : 15); return (x, y, i, j) => {
      if (y < T + Q) return K;
      if (y > b[0][0]) return y > B - Q && half(b, y) > Math.abs(x) ? K : solidRound(b, x, y, i, j, vac ? 'gold' : 'steel');
      const c = half(m, y) && solidRound(m, x, y, i, j, 'steel'); if (c) return y < plate && y > T + 8 && y < T + 13 && i % 4 === 2 ? K : c;
      return Math.abs(x) < R * 0.36 ? (Math.abs(x) > R * 0.36 - Q ? K : x < -R * 0.05 ? R4.gold[2] : R4.steel[3]) : Math.abs(Math.abs(x) - R * 0.52) < 3.5 ? R4.steel[1] : null; }; },
    decoupler(s) { const { T, B, R } = box(s); return s.side ? (x, y, i, j) => (Math.abs(x) > R - Q ? K : Math.abs(y) > B - 10 ? null : (Math.floor(y / Q) + i + 40) % 6 < 3 ? K : R4.gold[1]) : (x, y, i, j) => (y < T + Q || y > B - Q ? R4.steel[x > R * 0.4 ? 2 : 1] : (i + j) % 6 < 3 ? K : tone('gold', x / R, i, j)); },
    fin(s) { const { R } = box(s), f = fin(s); return (x, y, i, j) => (!inside(f, x, y) ? null : x < -R + Q || !inside(f, x + Q, y) || !inside(f, x, y - Q) || !inside(f, x, y + Q) ? K : R4.red[x > R * 0.3 ? 2 : (x > R * 0.05 && (i + j) % 2) ? 2 : 1]); },
    leg(s) { const { T, B, R } = box(s), g = leg(s), k = g.k; return (x, y, i, j) => {
      if (x < -R + 2 * Q && y < T + s.grip * 100) return R4.steel[x < -R + Q ? 2 : 1];
      if (y > B - 2 * Q) return Math.abs(x - g.foot[0]) < 16 * k ? K : null;
      const a = away(g.hip, g.on(0.6), x, y), b = away(g.on(0.5), g.foot, x, y), c = away(g.knee, g.on(0.6), x, y), t = (y - g.hip[1]) / (g.foot[1] - g.hip[1]);
      if (a < 7 * k) return a > 7 * k - Q ? K : R4[t > 0.44 && t < 0.53 ? 'red' : 'hull'][1]; if (b < 4 * k) return R4.steel[x > (g.foot[0] - 2) ? 2 : 1]; return c < 3.4 * k ? R4.steel[2] : null; }; },
  };
  return {
    name: 'Pixel', sky: '#5aa9e6', ground: '#8f8a9c', space: '#14122a', ink: K, plot, Q, dither: true, crew: crew.figure,
    part: (type, s) => { const { W, H, T } = box(s); return plot(W, T, H, art[s.solid ? 'tank' : s.kind](s)); },
    flame: w => { const W = Math.round(w / 10) * 10, L = Math.round(w * 2.7 / Q) * Q; return plot(W, 0, L, (x, y, i, j) => { const t = y / L, u = Math.abs(x) / (W / 2), e = (t < 0.15 ? 0.92 + t : 1.07 - (t - 0.15) * 1.2) * (1 - 0.12 * (Math.floor(y / 15) % 2)); return u > e ? null : u > e * 0.72 || t > 0.8 ? '#e8502c' : u > e * 0.4 || t > 0.55 ? ((i + j) % 2 && t > 0.42 ? '#e8502c' : '#ffb52e') : '#fff6c8'; }); },
  };
})();

/* ---------- Short parts: the current look on shorter parts ---------- */
const sizes = { heights: {
  'tank-s1': 0.6, 'tank-s2': 1.1, 'tank-s4': 2.0, 'tank-m1': 1.2, 'tank-m2': 2.2, 'solid-s': 2.6, 'engine-s-vac': 0.8, 'engine-s': 0.9, 'engine-m-vac': 1.4, 'engine-m': 1.5,
  'nose-s': 0.8, adapter: 0.7, 'pod-m': 1.7, 'pod-s': 1.0, 'leg-s': 1.5, 'leg-m': 2.4, 'fin-s': 0.6, 'fin-m': 1.2, 'decoupler-side': 0.5 }, grips: { 'leg-s': 0.5, 'leg-m': 0.8, 'fin-s': 0.6, 'fin-m': 1.2, 'decoupler-side': 0.5 } };
const short = { ...flat, name: 'Short parts', ...sizes };

/* ---------- Blueprint: an engineer's drawing ---------- */
const blueprint = (() => {
  const L = '#e4f1ff', F = '#1f5597', D = '#9cc4ee';
  const body = d => path(d, F, { stroke: L, 'stroke-width': 2.6, 'stroke-linejoin': 'round' }), fine = (d, more) => line(d, D, 1.3, more), dash = d => fine(d, { 'stroke-dasharray': '6 5' });
  const across = (p, y) => `M${n(-half(p, y))} ${n(y)}H${n(half(p, y))}`;
  const hatch = (p, y0, y1) => { let d = ''; const w = half(p, (y0 + y1) / 2), h = y1 - y0; for (let x = -w; x < w - h * 0.5; x += 7) d += `M${n(x)} ${n(y1)}l${n(h * 0.5)} ${n(-h)}`; return fine(d + across(p, y0) + across(p, y1)); };
  const bell = s => { const p = outline.bell(s), [a, b] = [p[0][0], box(s).B]; return body(strip(p, -1, 1)) + fine([0.25, 0.5, 0.75].map(t => across(p, a + (b - a) * t)).join('')) + fine(strip(p, -0.5, 0.5)); };
  const draw = {
    pod(s) { const { H, T, B } = box(s), p = outline.pod(s); return body(strip(p, -1, 1)) + hatch(p, T + 17, T + 32) + fine(across(p, B - 19) + across(p, B - 12)) + windows(s, H, (x, y) => circle(x, y, 20, F, { stroke: L, 'stroke-width': 2.2 }) + circle(x, y, 14, 'none', { stroke: D, 'stroke-width': 1.3 }) + fine(`M${x - 26} ${n(y)}H${x + 26}M${x} ${n(y - 26)}V${n(y + 26)}`)); },
    chute(s) { const { B } = box(s), p = outline.chute(s); return body(strip(p, -1, 1)) + fine(strip(p, -0.62, 0.62) + strip(p, -0.24, 0.24) + across(p, B - 7)); },
    nose(s) { const { H, B } = box(s), p = outline.nose(s); return body(strip(p, -1, 1)) + fine(strip(p, -0.55, 0.55) + across(p, B - 7) + across(p, -H * 0.1)); },
    tank(s) { const { W, T, B, R } = box(s), p = [[T, R], [B, R]], i = R - 10, a = T + 52, b = B - 14, d = Math.min(26, (b - a) * 0.3), m = a + (b - a) * 0.56;
      return body(strip(p, -1, 1)) + hatch(p, T + 17, T + 45) + fine(across(p, T + 7) + across(p, B - 7)) + dash(`M${-i} ${n(a + d)}Q${-i} ${a} 0 ${a}Q${i} ${a} ${i} ${n(a + d)}V${n(b - d)}Q${i} ${b} 0 ${b}Q${-i} ${b} ${-i} ${n(b - d)}Z` + (b - a > 90 ? `M${-i} ${n(m)}Q0 ${n(m + d)} ${i} ${n(m)}` : '')); },
    solid(s) { const { W, H, T, B, R } = box(s), p = outline.casing(s), e = p[1][0]; return bell(s) + body(strip(p, -1, 1)) + hatch(p, T + 17, T + 45) + fine(across(p, T + 7) + across(p, e - 7) + [0.33, 0.66].map(t => across(p, T + 45 + (e - T - 45) * t)).join('')) + dash(`M${-R * 0.3} ${T + 60}V${n(e - 14)}M${R * 0.3} ${T + 60}V${n(e - 14)}M${-R * 0.3} ${T + 60}Q0 ${T + 46} ${R * 0.3} ${T + 60}`); },
    engine(s) { const { H, T, R } = box(s), m = outline.mount(s), pl = m[1][0]; return body(`M${-R * 0.36} ${pl}H${R * 0.36}L${n(R * 0.2)} ${n(T + H * 0.4)}H${n(-R * 0.2)}Z`) + body(strip([[pl, R * 0.56], [T + H * 0.4, R * 0.56]], 0.9, 1)) + body(strip([[pl, R * 0.56], [T + H * 0.4, R * 0.56]], -1, -0.9)) + bell(s) + body(strip(m, -1, 1)) + fine(across(m, T + 7) + across(m, pl)); },
    decoupler(s) { const { W, T, B, R } = box(s); if (s.side) return body(`M${-R} ${T}h7V${B}h-7ZM${R} ${T}h-7V${B}h7Z`) + body(`M${7 - R} ${T + 12}H${R - 7}V${B - 12}H${7 - R}Z`) + fine(`M${7 - R} ${T + 12}L${R - 7} ${B - 12}M${R - 7} ${T + 12}L${7 - R} ${B - 12}`); const p = [[T, R], [B, R]]; return body(strip(p, -1, 1)) + hatch(p, T + 5, B - 5); },
    fin(s) { const { W, R } = box(s), f = fin(s), at = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; return body('M' + f.map(p => pt(...p)).join('L') + 'Z') + fine([0.2, 0.45, 0.7].map(t => seg(at(f[0], f[1], t), at(f[3], f[2], t))).join('') + seg(at(f[0], f[3], 0.5), at(f[1], f[2], 0.5))); },
    leg(s) { const { T, B, R } = box(s), g = leg(s), k = g.k, bar = (a, b, w) => { const dx = b[0] - a[0], dy = b[1] - a[1], q = Math.hypot(dx, dy), x = -dy / q * w, y = dx / q * w; return body('M' + [[a[0] + x, a[1] + y], [b[0] + x, b[1] + y], [b[0] - x, b[1] - y], [a[0] - x, a[1] - y]].map(p => pt(...p)).join('L') + 'Z'); };
      return bar(g.knee, g.on(0.6), 2.5 * k) + bar(g.on(0.45), g.foot, 3 * k) + bar(g.hip, g.on(0.62), 6 * k) + dash(seg(g.hip, g.foot)) + body(`M${-R} ${T}h${n(7 * k)}v${s.grip * 100}h${n(-7 * k)}Z`) + [g.hip, g.knee, g.on(0.62), g.foot].map(p => circle(...p, 4 * k, F, { stroke: L, 'stroke-width': 2 })).join('') + body(`M${n(R - 32 * k)} ${B}H${R - 2}L${n(R - 8 * k)} ${n(B - 8 * k)}H${n(R - 26 * k)}Z`); },
  };
  return {
    name: 'Blueprint', sky: '#174682', ground: '#1f5597', space: '#174682', ink: L, grid: true,
    part: (type, s) => draw[s.solid ? 'solid' : s.kind](s),
    flame: w => { const k = w / 100, f = (a, l) => `M${n(-a * k)} 0Q${pt(-a * 1.35 * k, l * 0.4 * k)} 0 ${n(l * k)}Q${pt(a * 1.35 * k, l * 0.4 * k)} ${n(a * k)} 0`; return line(f(46, 290), L, 2.2) + dash(f(32, 210)) + dash(f(18, 130)); },
  };
})();

/* ---------- Travel poster: four inks on cream paper, hard shadows, halftone dots ---------- */
const poster = (() => {
  const P = { paper: '#f6e6c6', navy: '#1d3148', coral: '#e2532f', mustard: '#eaa927', teal: '#4d9a94' };
  const dots = (p, y0, y1, ink, from = -0.42, to = 0.12) => { // dots grow towards the shadow
    let out = ''; const R = Math.max(...p.map(s => s.at(-1))), g = 8;
    for (let j = 0, y = y0 + 5; y < y1 - 4; y += g * 0.87, j++) for (let x = Math.ceil(R * from / g) * g + (j % 2) * g / 2; x < R * to; x += g) { const u = x / Math.max(1, half(p, y)); if (u > from && u < to) out += `M${n(x - 3.3 * (u - from) / (to - from))} ${n(y)}a${n(3.3 * (u - from) / (to - from))} ${n(3.3 * (u - from) / (to - from))} 0 1 0 ${n(6.6 * (u - from) / (to - from))} 0a${n(3.3 * (u - from) / (to - from))} ${n(3.3 * (u - from) / (to - from))} 0 1 0 ${n(-6.6 * (u - from) / (to - from))} 0Z`; }
    return path(out, ink);
  };
  const crew = posterCrew(P);
  const body = (p, y0, y1, fill = P.paper, dark = P.teal) => path(strip(p, -1, 1), fill) + dots(p, y0, y1, dark) + path(strip(p, 0.12, 1), dark);
  const ring = (p, y, h, c) => path(slice(p, y, y + h), c), shadeRing = (p, y, h, c) => path(slice(p, y, y + h, 0.12, 1), c);
  const bell = s => { const p = outline.bell(s), vac = s.ispSea < 200; return path(strip(p, -1, 1), vac ? P.mustard : '#a83a2c') + path(strip(p, vac ? 0.12 : -0.72, vac ? 1 : -0.5), vac ? P.coral : P.paper); };
  const draw = {
    pod(s) { const { H, T, B } = box(s), p = outline.pod(s); if (!s.crew) return body(p, T, B - 12) + ring(p, B - 12, 12, P.navy) + circle(0, -3, 13, P.navy) + circle(0, -3, 8, P.mustard);
      return body(p, T + 40, B - 14) + ring(p, T, 34, P.coral) + shadeRing(p, T, 34, '#a83a2c') + ring(p, B - 12, 12, P.navy) + Array.from({ length: s.crew }, (_, i) => crew.window(i, (i - (s.crew - 1) / 2) * 60, H * 0.08, 27)).join(''); },
    chute(s) { const p = outline.chute(s); return path(strip(p, -1, 1), P.coral) + path(strip(p, -0.45, -0.1), P.paper) + path(strip(p, 0.12, 1), '#a83a2c') + path(strip(p, 0.4, 0.7), P.teal); },
    adapter(s) { const { T, B } = box(s), p = outline.adapter(s); return body(p, T + 24, B) + ring(p, T, 20, P.coral) + shadeRing(p, T, 20, '#a83a2c') + ring(p, B - 4, 4, P.navy); },
    nose(s) { const { T, B } = box(s), p = outline.nose(s); return body(p, T + 10, B, P.coral, '#a83a2c'); },
    tank(s) { const { T, B, R } = box(s), p = [[T, R], [B, R]]; return body(p, T + 40, B) + ring(p, T, 34, P.coral) + shadeRing(p, T, 34, '#a83a2c') + ring(p, B - 4, 4, P.navy); },
    solid(s) { const { T, R } = box(s), p = outline.casing(s), e = p[1][0]; return bell(s) + body(p, T + 40, e) + ring(p, T, 34, P.mustard) + shadeRing(p, T, 34, '#b87420') + ring(p, e - 4, 4, P.navy); },
    engine(s) { const { H, T, R } = box(s), m = outline.mount(s); return poly([[-R * 0.42, T + 12], [R * 0.42, T + 12], [R * 0.2, T + H * 0.42], [-R * 0.2, T + H * 0.42]], '#2f6f73') + bell(s) + path(strip(m, -1, 1), P.teal) + path(strip(m, 0.12, 1), '#2f6f73'); },
    decoupler(s) { const { W, T, B, R } = box(s); if (s.side) return rect(-R, T, W, B - T, P.navy) + rect(-R + 8, T + 10, W - 16, B - T - 20, P.mustard); const q = W / Math.round(W / 30); let o = rect(-R, T, W, B - T, P.navy); for (let x = -R; x < R - 1; x += q) o += poly([[x + q * 0.12, B - 4], [x + q * 0.5, T + 4], [x + q * 0.88, B - 4]], P.mustard); return o; },
    fin(s) { const { T, B, R, W } = box(s); return path(`M${-R} ${T}Q${n(-R + W * 0.2)} ${n(B * 0.2)} ${R} ${B}Q${n(-R + W * 0.4)} ${n(B * 0.55)} ${-R} ${n(B * 0.7)}Z`, P.coral) + path(`M${-R} ${n(B * 0.2)}Q${n(-R + W * 0.25)} ${n(B * 0.5)} ${R} ${B}Q${n(-R + W * 0.4)} ${n(B * 0.55)} ${-R} ${n(B * 0.7)}Z`, '#a83a2c'); },
    leg(s) { const { T, B, R } = box(s), g = leg(s), k = g.k, w = 6 * k; return line(seg(g.knee, g.on(0.6)), P.navy, 5 * k) + poly([[g.hip[0] - w, g.hip[1] - w], [g.hip[0] + w, g.hip[1] - w], [g.foot[0] + 2, g.foot[1]], [g.foot[0] - 3 * k, g.foot[1]]], P.paper) + poly([[g.hip[0] + 1, g.hip[1] - w], [g.hip[0] + w, g.hip[1] - w], [g.foot[0] + 2, g.foot[1]]], P.teal) + rect(-R, T, 7 * k, s.grip * 100, '#2f6f73') + ellipse(g.foot[0], B - 4 * k, 16 * k, 4 * k, P.coral); },
  };
  return {
    name: 'Travel poster', sky: '#f0c58a', ground: '#e2532f', space: '#1d3148', ink: P.navy, rays: true, crew: crew.figure,
    part: (type, s) => draw[s.solid ? 'solid' : s.kind](s),
    flame: w => { const k = w / 100; return poly([[-44 * k, 0], [44 * k, 0], [0, 300 * k]], P.coral) + poly([[-28 * k, 0], [28 * k, 0], [0, 215 * k]], P.mustard) + poly([[-12 * k, 0], [12 * k, 0], [0, 130 * k]], P.paper); },
  };
})();

/* ---------- Scale model: soft metal shading, panels and rivets ---------- */
const model = (() => {
  const G = { white: ['#8b9096', '#e9ebea', '#ffffff', '#e3e5e5', '#a3a8ae', '#5f656d', '#858b93'], red: ['#5e130e', '#c43a2c', '#ea6a58', '#b92c20', '#7c1a14', '#430c0a', '#64150f'], steel: ['#33383e', '#9aa2aa', '#e6eaee', '#8f979f', '#4d545c', '#23272c', '#454b52'], gold: ['#4e3512', '#c79543', '#ffe3a1', '#c48e35', '#7a5419', '#3b270b', '#6a4a18'], dark: ['#0f1215', '#3b4249', '#69727b', '#2b3137', '#15181c', '#07090a', '#1d2125'], char: ['#1c120d', '#5d4331', '#8c6b52', '#4a3324', '#22160f', '#110a06', '#2a1b12'] };
  const at = [0, 0.16, 0.28, 0.46, 0.7, 0.9, 1];
  const defs = '<defs>' + Object.entries(G).map(([k, c]) => `<linearGradient id="model-${k}">${c.map((v, i) => `<stop offset="${at[i]}" stop-color="${v}"/>`).join('')}</linearGradient>`).join('') +
    '<linearGradient id="model-heat" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#20140c" stop-opacity="0.75"/><stop offset="0.35" stop-color="#7a4bb0" stop-opacity="0.18"/><stop offset="0.75" stop-color="#d9822b" stop-opacity="0.12"/><stop offset="1" stop-color="#0c0c0e" stop-opacity="0.6"/></linearGradient><linearGradient id="model-down" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0.45"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient><radialGradient id="model-glass" cx="0.35" cy="0.3" r="0.8"><stop offset="0" stop-color="#9fd3e6"/><stop offset="0.35" stop-color="#2d5f78"/><stop offset="1" stop-color="#05090d"/></radialGradient><linearGradient id="model-fire" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="0.18" stop-color="#ffe9a8"/><stop offset="0.5" stop-color="#ff9a2e" stop-opacity="0.8"/><stop offset="1" stop-color="#ff4a12" stop-opacity="0"/></linearGradient></defs>';
  const f = k => `url(#model-${k})`, body = (p, k) => path(strip(p, -1, 1), f(k)), under = (p, y, h = 9) => path(slice(p, y, y + h), f('down'));
  const groove = (p, y) => { const w = half(p, y); return rect(-w, y - 0.8, w * 2, 1.6, '#20252b', 0, { 'fill-opacity': 0.4 }) + rect(-w, y + 0.8, w * 2, 1.1, '#ffffff', 0, { 'fill-opacity': 0.45 }); };
  const rivets = (p, y) => { const w = half(p, y); let o = ''; for (let a = -80; a <= 80; a += 10) o += circle(w * Math.sin(a * Math.PI / 180), y, 1.1, '#1b2026', { 'fill-opacity': 0.5 }); return o; };
  const ring = (p, y, h = 7, k = 'dark') => path(slice(p, y, y + h), f(k));
  const bell = s => { const { B } = box(s), p = outline.bell(s), a = p[0][0]; let o = body(p, s.ispSea < 200 ? 'gold' : 'steel') + path(strip(p, -1, 1), f('heat')); for (const t of [0.3, 0.5, 0.7, 0.88]) o += groove(p, a + (B - a) * t); return o + ring(p, B - 4, 4); };
  const draw = {
    pod(s) { const { H, T, B } = box(s), p = outline.pod(s); return body(p, 'white') + ring(p, T) + under(p, T + 7) + path(slice(p, T + 17, T + 32), f('red')) + [0.42, 0.62].map(t => groove(p, T + H * t) + rivets(p, T + H * t + 5)).join('') + ring(p, B - 19) + ring(p, B - 12, 12, 'char') + windows(s, H, (x, y) => circle(x, y + 1.5, 21, '#000000', { 'fill-opacity': 0.3 }) + circle(x, y, 20, f('steel')) + circle(x, y, 14.5, '#0a0d10') + circle(x, y, 13, f('glass'))); },
    chute(s) { const { B } = box(s), p = outline.chute(s); return body(p, 'red') + path(strip(p, -0.62, -0.24), '#ffffff', { 'fill-opacity': 0.8 }) + path(strip(p, 0.24, 0.62), '#ffffff', { 'fill-opacity': 0.55 }) + ring(p, B - 7); },
    nose(s) { const { H, B } = box(s), p = outline.nose(s); return body(p, 'red') + groove(p, H * 0.05) + ring(p, B - 7); },
    tank(s) { const { T, B, R } = box(s), p = [[T, R], [B, R]]; let o = body(p, 'white') + ring(p, T) + under(p, T + 7) + path(slice(p, T + 17, T + 45), f('red')); for (let y = T + 105; y < B - 25; y += 60) o += groove(p, y) + rivets(p, y + 5); return o + rect(R * 0.5, T + 7, 8, B - T - 14, f('steel')) + ring(p, B - 7); },
    solid(s) { const { T } = box(s), p = outline.casing(s), e = p[1][0]; let o = bell(s) + body(p, 'white') + ring(p, T) + under(p, T + 7) + path(slice(p, T + 17, T + 45), f('gold')); for (const t of [0.25, 0.5, 0.75]) { const y = T + 45 + (e - T - 45) * t; o += ring(p, y - 4, 8, 'steel') + under(p, y + 4, 6); } return o + ring(p, e - 7); },
    engine(s) { const { H, T, R } = box(s), m = outline.mount(s), pl = m[1][0], c = [[pl, R * 0.36], [T + H * 0.26, R * 0.36], [T + H * 0.42, R * 0.2]]; const pipe = k => `<g transform="translate(${n(k * R * 0.54)} 0)">${rect(-R * 0.05, pl, R * 0.1, H * 0.3, f('steel'))}</g>`; return pipe(-1) + pipe(1) + body(c, 'dark') + rect(-R * 0.6, T + H * 0.3, R * 1.2, H * 0.05, f('steel')) + bell(s) + body(m, 'steel') + ring(m, T) + rivets(m, T + 11); },
    decoupler(s) { const { W, T, B, R } = box(s); if (s.side) return rect(-R, T, 7, B - T, f('steel')) + rect(R - 7, T, 7, B - T, f('steel')) + rect(7 - R, T + 14, W - 14, 14, '#c48e35') + rect(7 - R, B - 28, W - 14, 14, '#c48e35') + line(`M${7 - R} ${T + 28}L${R - 7} ${B - 28}`, '#4d545c', 4); const p = [[T, R], [B, R]]; let o = body(p, 'gold'), q = W / Math.round(W / 17); for (let x = -R; x < R - 1; x += q) o += poly([[x + 4, T + 5], [x + 4 + q * 0.45, T + 5], [x + q * 0.45, B - 5], [x, B - 5]], '#111417', { 'fill-opacity': 0.85 }); return o + ring(p, T, 5, 'steel') + ring(p, B - 5, 5, 'steel'); },
    fin(s) { const { W, B, R } = box(s), q = fin(s); return poly(q, '#b92c20') + poly([q[0], q[1], [R, B * 0.15 + 8], [-R, q[0][1] + 10]], '#ea6a58') + poly([[R - W * 0.2, B * 0.0], [R, B * 0.15], [R, B], [R - W * 0.2, B * 0.92]], '#7c1a14') + poly([q[3], q[2], [R, B - 7], [-R, B * 0.6 - 7]], '#430c0a', { 'fill-opacity': 0.6 }) + rect(-R, q[0][1] + 12, 6, (B - q[0][1]) * 0.66, '#2b3137'); },
    leg(s) { const { T, B, R } = box(s), g = leg(s), k = g.k, tube = (a, b, w, c) => line(seg(a, b), c[0], w) + line(seg(a, b), c[1], w * 0.55) + line(seg(a, b), c[2], w * 0.18); return tube(g.knee, g.on(0.6), 6 * k, ['#3b4249', '#8f979f', '#e6eaee']) + tube(g.on(0.45), g.foot, 7 * k, ['#4d545c', '#b9c0c6', '#ffffff']) + tube(g.hip, g.on(0.62), 13 * k, ['#7d838a', '#dfe2e2', '#ffffff']) + tube(g.on(0.5), g.on(0.57), 13 * k, ['#7c1a14', '#c43a2c', '#ea6a58']) + rect(-R, T, 8 * k, s.grip * 100, '#2b3137') + [g.hip, g.knee, g.on(0.62), g.foot].map(p => circle(...p, 5 * k, '#23272c') + circle(p[0] - k, p[1] - k, 2 * k, '#9aa2aa')).join('') + path(`M${n(g.foot[0] - 17 * k)} ${B}Q${n(g.foot[0])} ${n(B - 14 * k)} ${R} ${B}Z`, '#4d545c'); },
  };
  return {
    name: 'Scale model', sky: '#51708f', ground: '#77736d', space: '#07090f', ink: '#0f1215', defs,
    part: (type, s) => draw[s.solid ? 'solid' : s.kind](s),
    flame: w => { const k = w / 100, g = (a, l, o) => path(`M${n(-a * k)} 0C${pt(-a * 1.3 * k, l * 0.25 * k)} ${pt(-a * 0.7 * k, l * 0.7 * k)} 0 ${n(l * k)}C${pt(a * 0.7 * k, l * 0.7 * k)} ${pt(a * 1.3 * k, l * 0.25 * k)} ${n(a * k)} 0Z`, f('fire'), { 'fill-opacity': o }); return g(54, 330, 0.45) + g(44, 290, 0.7) + g(26, 220, 1); },
  };
})();

const shortOf = (style, name) => ({ ...style, name, ...sizes });
module.exports = [flat, cartoon, pixel, short, blueprint, poster, model];
module.exports.finalists = [shortOf(poster, 'Travel poster'), shortOf(pixel, 'Pixel')];
