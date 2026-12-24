/* boards.js: puts the trial styles side by side.   node boards.js <output folder>
 * Writes three boards for each finalist. overview() and detail() drew the first round. They need the
 * longer parts that the catalogue had before the short sizes, so they no longer run as they are.
 */
'use strict';
const fs = require('fs'), path_ = require('path');
const { n, circle, rect, line, path, poly, random, pt } = require('./flat/draw.js');
const styles = require('./styles.js');
const FORMAT = '../../rocket-format/';

// A style may change part heights, so each gets a catalogue of its own.
function core(style) {
  const at = require.resolve(FORMAT + 'rocket-core.js');
  delete require.cache[at];
  const R = require(at);
  for (const [k, h] of Object.entries(style.heights || {})) R.PARTS[k] = { ...R.PARTS[k], h };
  for (const [k, grip] of Object.entries(style.grips || {})) R.PARTS[k] = { ...R.PARTS[k], grip };
  return R;
}
function booster(style) {
  const d = JSON.parse(fs.readFileSync(path_.join(__dirname, FORMAT, 'example-boosters.json')));
  if (style.heights) for (const p of d.parts) if (p.type === 'fin-s') p.offset = -0.5; else if (p.type === 'solid-s') p.offset = -0.6;
  return d;
}
const lander = style => ({ format: 'rocket-design', version: 1, name: 'Lander', parts: [
  { id: 'a', type: 'pod-m' }, { id: 'b', type: 'chute-m', parent: 'a', attach: 'top' }, { id: 'c', type: 'tank-m1', parent: 'a', attach: 'bottom' }, { id: 'd', type: 'engine-m-vac', parent: 'c', attach: 'bottom' },
  ...['left', 'right'].map(side => ({ id: side, type: 'leg-m', parent: 'c', attach: 'side', side, offset: style.heights ? -1 : -1.5 }))], stages: [['d'], ['b']] });

const spec = (R, type) => { const s = R.PARTS[type]; return { ...s, w: s.w ?? Math.max(s.top || 0, s.bottom || 0) }; };
// k is board pixels per centimetre; (x, y) is the bottom centre of the rocket.
function rocket(style, R, d, x, y, k, fire) {
  const bad = R.validate(d);
  if (bad.length) throw new Error(style.name + ': ' + JSON.stringify(bad));
  const L = R.layout(d), low = Math.min(...[...L.values()].map(q => q.y - q.h / 2));
  let parts = '', flames = '';
  for (const p of [...d.parts].sort((a, b) => (b.attach === 'side') - (a.attach === 'side'))) {
    const q = L.get(p.id), s = spec(R, p.type), X = x + q.x * 100 * k, Y = y + (low - q.y) * 100 * k;
    parts += `<g transform="translate(${n(X)} ${n(Y)}) scale(${s.side && p.side === 'left' ? -k : k} ${k})">${style.part(p.type, s)}</g>`;
    if (fire && s.kind === 'engine' && d.stages[0].includes(p.id)) flames += `<g transform="translate(${n(X)} ${n(Y + s.h * 50 * k)}) scale(${k})">${style.flame(s.w * 100 * (s.ispSea < 200 ? 0.88 : 0.66))}</g>`;
  }
  return flames + parts;
}

/* ---------- Backdrops ---------- */
function sky(style, w, h, seed) {
  const r = random(seed); let b = rect(0, 0, w, h, style.sky);
  if (style.grid) for (let i = 0; i <= Math.max(w, h); i += 30) b += line(`M${i} 0V${h}M0 ${i}H${w}`, '#ffffff', i % 150 ? 0.6 : 1.4, { 'stroke-opacity': 0.16 });
  if (style.rays) for (let a = 0; a < 24; a += 2) { const p = q => [w / 2 + Math.cos(q * Math.PI / 12) * 2000, h * 0.62 + Math.sin(q * Math.PI / 12) * 2000]; b += poly([[w / 2, h * 0.62], p(a), p(a + 1)], '#f6e6c6', { 'fill-opacity': 0.55 }); }
  if (style.name === 'Scale model') b = `<linearGradient id="model-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c2c44"/><stop offset="0.6" stop-color="#5f7d99"/><stop offset="1" stop-color="#d9b48f"/></linearGradient>` + rect(0, 0, w, h, 'url(#model-sky)');
  if (style.dither) b += `<g transform="translate(${w / 2} 0) scale(1.2)">` + style.plot(Math.ceil(w / 12 + 1) * 10, 0, Math.ceil(h / 6) * 5, (x, y, i, j) => { const t = y * 1.2 / h; return t > 0.8 ? '#a8dcf4' : t > 0.72 ? ((i + j) % 2 ? '#a8dcf4' : '#7cc4ee') : t > 0.48 ? '#7cc4ee' : t > 0.4 ? ((i + j) % 2 ? '#7cc4ee' : null) : null; }) + '</g>';
  return b;
}
function moon(style, w, h, y) {
  const r = random(5); let b = rect(0, 0, w, h, style.space);
  if (style.grid) b = sky(style, w, h, 1);
  else for (let i = 0; i < 46; i++) { const q = style.dither ? 4 : 1 + r() * 1.8, x = r() * w, v = r() * (y - 30); b += style.dither ? rect(Math.round(x / 4) * 4, Math.round(v / 4) * 4, q, q, '#ffffff') : circle(x, v, q, '#ffffff', { 'fill-opacity': n(0.4 + r() * 0.6) }); }
  const line_ = style.name === 'Cartoon' ? { stroke: style.ink, 'stroke-width': 6 } : style.grid ? { stroke: style.ink, 'stroke-width': 2.4 } : {};
  if (style.dither) return b + `<g transform="translate(${w / 2} ${y}) scale(0.8)">` + style.plot(w / 0.8, 0, Math.ceil((h - y) / 4) * 5, (x, v, i, j) => (v < 5 ? '#d6d2de' : v < 15 ? '#aaa5b6' : (v < 30 && (i + j) % 2) ? '#aaa5b6' : Math.hypot((x + 230) / 3.4, v - 62) < 17 || Math.hypot((x - 210) / 3, v - 92) < 20 ? '#6a6580' : '#8f8a9c')) + '</g>';
  return b + rect(-10, y, w + 20, Math.max(0, h - y + 10), style.ground, 0, line_) + [[0.16, 46, 60, 11], [0.8, 74, 84, 15], [0.5, 104, 46, 8]].map(([x, d, a, c]) => `<ellipse cx="${w * x}" cy="${y + d}" rx="${a}" ry="${c}" fill="${style.grid ? 'none' : style.space}" fill-opacity="0.3"${Object.entries(line_).map(([k, v]) => ` ${k}="${v}"`).join('')}/>`).join('');
}

/* ---------- Boards ---------- */
const frame = (x, y, w, h, body) => `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
function overview() {
  const w = 350, h = 1130, gap = 14;
  const cols = styles.map((s, i) => frame(i * (w + gap), 0, w, h, sky(s, w, h, i + 3) + rocket(s, core(s), booster(s), w / 2, 915, 0.6, true)));
  return { w: styles.length * (w + gap) - gap, h, body: styles.map(s => s.defs || '').join('') + cols.join('') };
}
function detail(style) {
  const R = core(style), w = 1400, h = 780, left = 620;
  let b = (style.defs || '') + frame(0, 0, left, h, moon(style, left, h, 650) + rocket(style, R, lander(style), left / 2, 652, 0.8));
  const at = (type, x, y, k = 1.6) => { const s = spec(R, type); return `<g transform="translate(${x} ${n(y - s.h * 50 * k)}) scale(${k})">${style.part(type, s)}</g>`; };
  b += frame(left, 0, w - left, h, sky(style, w - left, h, 9) + at('pod-s', 130, 340) + at('tank-s2', 370, 340) + at('nose-s', 610, 340) + at('engine-s', 130, 650) + at('engine-s-vac', 370, 650) + at('decoupler-s', 610, 650) + at('fin-s', 610, 565));
  return { w, h, body: b };
}

/* ---------- Finalists: short parts with crew ---------- */
const astronaut = (style, pose, who, x, y, k, turn = 0) => `<g transform="translate(${n(x)} ${n(y)}) rotate(${turn}) scale(${k})">${style.crew(pose, who)}</g>`;
function crewBoard(style) {
  const R = core(style), w = 1600, h = 900, left = 800, floor = 760;
  let b = frame(0, 0, left, h, moon(style, left, h, floor) + rocket(style, R, lander(style), 285, floor + 2, 1) + astronaut(style, 'float', 2, 640, 210, 1, -14) + astronaut(style, 'wave', 0, 590, floor + 12, 1) + astronaut(style, 'stand', 1, 710, floor + 22, 1));
  const at = (type, x, y, k) => { const s = spec(R, type); return `<g transform="translate(${x} ${n(y - s.h * 50 * k)}) scale(${k})">${style.part(type, s)}</g>`; };
  b += frame(left, 0, w - left, h, sky(style, w - left, h, 9) + astronaut(style, 'wave', 0, 140, 430, 2) + astronaut(style, 'stand', 1, 400, 430, 2) + astronaut(style, 'float', 2, 655, 250, 2) + at('pod-m', 270, 850, 2) + at('pod-s', 660, 850, 2));
  return { w, h, body: b };
}
// How big things would be on screen, at k screen pixels per metre: landing, docking, launch.
const upper = () => ({ format: 'rocket-design', version: 1, name: 'Upper', parts: [{ id: 'a', type: 'pod-s' }, { id: 'b', type: 'chute-s', parent: 'a', attach: 'top' }, { id: 'c', type: 'tank-s2', parent: 'a', attach: 'bottom' }, { id: 'd', type: 'engine-s-vac', parent: 'c', attach: 'bottom' }], stages: [['d'], ['b']] });
function gameBoard(style, k = 20) {
  const R = core(style), w = 528, h = 800, c = k / 100, back = d => `<g transform="scale(0.5)">${d}</g>`;
  const ship = (x, turn) => `<g transform="translate(${x} 400) rotate(${turn})">${rocket(style, R, upper(), 0, 0, c)}</g>`;
  return { w: w * 3 + 16, h, body:
    frame(0, 0, w, h, back(moon(style, w * 2, h * 2, 1320)) + rocket(style, R, lander(style), 230, 661, c) + astronaut(style, 'wave', 0, 330, 665, c) + astronaut(style, 'stand', 1, 366, 665, c)) +
    frame(w + 8, 0, w, h, back(moon(style, w * 2, h * 2, 1700)) + ship(170, 90) + ship(358, -90) + astronaut(style, 'float', 2, 264, 340, c, 12)) +
    frame(w * 2 + 16, 0, w, h, back(sky(style, w * 2, h * 2, 3)) + rocket(style, R, booster(style), w / 2, 500, c, true)) };
}
// Every part, to check that none is missing.
function partsBoard(style) {
  const R = core(style); let x = 30, y = 0, row = 0, b = '';
  for (const t of Object.keys(R.PARTS)) { const s = spec(R, t), W = s.w * 100; if (x + W > 1570) { x = 30; y += row + 30; row = 0; } b += `<g transform="translate(${n(x + W / 2)} ${n(y + 30 + s.h * 50)})">${style.part(t, s)}</g>`; x += W + 30; row = Math.max(row, s.h * 100); }
  return { w: 1600, h: Math.ceil(y + row + 60), body: rect(0, 0, 1600, y + row + 60, style.sky) + b };
}

module.exports = { crewBoard, gameBoard, partsBoard, finalists: styles.finalists, styles, overview, detail, core, booster, lander };
if (require.main === module) {
  const dir = process.argv[2]; fs.mkdirSync(dir, { recursive: true });
  const put = (name, { w, h, body }) => { if (/NaN|undefined/.test(body)) throw new Error('Bad number in ' + name); fs.writeFileSync(path_.join(dir, name + '.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}</svg>`); console.log(name, w, h, (body.length / 1024).toFixed(0) + ' KB'); };
  for (const s of styles.finalists) { const f = s.name.replace(' ', '-'); put(f + '-crew', crewBoard(s)); put(f + '-game', gameBoard(s)); put(f + '-parts', partsBoard(s)); }
}
