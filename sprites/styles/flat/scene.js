/* scene.js: everything that is not a rocket part: effects, places, planets and flight icons.
 * Each entry gives { box: [x, y, w, h], body, meta }. meta.w and meta.h are metres, or null
 * where the game picks the size.
 */
'use strict';
const { C, n, pt, path, line, circle, ellipse, rect, poly, solid, light, round, tube, random, smooth, blob } = require('./draw.js');

const out = {};
const add = (id, box, body, meta) => { if (out[id]) throw new Error('Two sprites named ' + id); out[id] = { box, body, meta }; };

/* ---------- Engine flames: origin at the nozzle, pointing down ---------- */
function plume(half, bulge, len, wob, fill, more) {
  return path(`M${-half} 0C${pt(-bulge, len * 0.22)} ${pt(-bulge * 0.72 + wob, len * 0.6)} ${pt(wob * 0.6, len)}C${pt(bulge * 0.72 + wob, len * 0.6)} ${pt(bulge, len * 0.22)} ${half} 0Z`, fill, more);
}
[[380, 7], [350, -8], [396, -2]].forEach(([len, wob], i) => {
  let b = plume(48, 62, len, wob, '#f0641e', { 'fill-opacity': 0.9 }) + plume(41, 44, len * 0.76, wob * 0.7, '#ffb02e') + plume(31, 27, len * 0.5, wob * 0.4, '#fff3c4');
  for (const k of [0.2, 0.36, 0.5]) b += ellipse(wob * k * 0.5, len * k, 15 * (1 - k), 9 * (1 - k), '#ffffff');
  add(`flame-sea-${i + 1}`, [-70, 0, 140, 400], b, { w: null, h: null, unitWidth: 100, anchor: [0.5, 0], frame: i + 1, frames: 3, note: 'Scale so that unitWidth equals the engine\'s exitWidth. Stretch the height with throttle.' });
});
[[380, 150, 5], [360, 158, -6], [394, 145, 0]].forEach(([len, bulge, wob], i) => {
  const b = plume(48, bulge, len, wob, '#7cc4ff', { 'fill-opacity': 0.28 }) + plume(44, bulge * 0.62, len * 0.72, wob, '#a9dcff', { 'fill-opacity': 0.45 }) +
    plume(36, bulge * 0.3, len * 0.42, wob * 0.5, '#f3fbff', { 'fill-opacity': 0.9 });
  add(`flame-vac-${i + 1}`, [-130, 0, 260, 400], b, { w: null, h: null, unitWidth: 100, anchor: [0.5, 0], frame: i + 1, frames: 3, note: 'For thin air and space. Scale as for flame-sea.' });
});

/* ---------- Smoke, explosion, reentry, debris ---------- */
for (let i = 1; i <= 3; i++) {
  const r = random(40 + i), puffs = [];
  for (let k = 0; k < 7; k++) { const a = k / 7 * 6.283 + r(); puffs.push([Math.cos(a) * 42, Math.sin(a) * 38, 30 + r() * 16]); }
  const all = (dx, dy, dr, fill) => puffs.map(([x, y, q]) => circle(x + dx, y + dy, q + dr, fill)).join('') + circle(dx, dy, 48 + dr, fill);
  add(`smoke-${i}`, [-100, -100, 200, 200], all(0, 0, 0, '#b9b2ad') + all(-5, -7, -7, '#ded8d0') + all(-13, -16, -21, '#f7f2e8'), { w: null, h: null, anchor: [0.5, 0.5], note: 'Grow and fade it over its life.' });
}
function burst(rand, R, inner, spikes, fill, more) {
  const pts = [];
  for (let i = 0; i < spikes * 2; i++) {
    const a = i / (spikes * 2) * 6.283, q = i % 2 ? R * inner : R * (0.82 + rand() * 0.18);
    pts.push([Math.cos(a) * q, Math.sin(a) * q]);
  }
  return poly(pts, fill, more);
}
[1, 2, 3, 4, 5, 6].forEach(f => {
  const r = random(90 + f), R = [40, 72, 94, 98, 98, 98][f - 1];
  let b = '';
  if (f <= 3) b = burst(r, R, 0.62, 12, '#f0641e') + burst(r, R * 0.76, 0.66, 11, '#ffb02e') + burst(r, R * 0.5, 0.7, 9, '#fff3c4');
  else {
    // Smoke rolls outwards in uneven clumps while the fire inside it dies.
    const life = (f - 4) / 2, fire = [0.66, 0.36, 0][f - 4], puffs = [];
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4, d = (18 + 42 * Math.sqrt(i / 12)) * (0.92 + life * 0.22);
      puffs.push([Math.cos(a) * d, Math.sin(a) * d, (22 + r() * 13) * (1 - life * 0.5)]);
    }
    b = puffs.map(([x, y, q]) => circle(x, y, q, C.inkSoft)).join('') + puffs.map(([x, y, q]) => circle(x - q * 0.14, y - q * 0.18, q * 0.8, '#8b8580')).join('');
    if (fire) b += puffs.map(([x, y, q]) => circle(x * 0.86, y * 0.86, q * fire, '#f0641e')).join('') + puffs.slice(0, 8).map(([x, y, q]) => circle(x * 0.8, y * 0.8, q * fire * 0.62, '#ffb02e')).join('');
  }
  add(`explosion-${f}`, [-100, -100, 200, 200], b, { w: null, h: null, anchor: [0.5, 0.5], frame: f, frames: 6, note: 'Play once, about 80 ms a frame.' });
});
add('reentry-glow', [-90, -30, 180, 260],
  path('M-84 230C-92 90 -86 -4 0 -26C86 -4 92 90 84 230C74 130 62 66 0 58C-62 66 -74 130 -84 230Z', '#f0641e', { 'fill-opacity': 0.55 }) +
  path('M-70 150C-76 66 -66 4 0 -14C66 4 76 66 70 150C60 88 48 42 0 36C-48 42 -60 88 -70 150Z', '#ffb02e', { 'fill-opacity': 0.75 }) +
  path('M-54 66C-52 30 -38 6 0 -3C38 6 52 30 54 66C42 38 28 22 0 19C-28 22 -42 38 -54 66Z', '#fff3c4'),
  { w: null, h: null, unitWidth: 100, anchor: [0.5, 0.19], note: 'Origin is the leading face of the craft. Turn it so that up in the sprite is the direction of travel.' });
{
  const bits = [
    poly([[-38, -20], [10, -34], [36, -8], [22, 26], [-14, 18], [-30, 30]], C.hull) + poly([[10, -34], [36, -8], [22, 26], [6, 22]], C.cream) + poly([[-35, -6], [2, -17], [6, 0], [-32, 12]], C.red),
    poly([[-34, 8], [-18, -28], [30, -22], [36, 12], [4, 30]], C.steel) + poly([[30, -22], [36, 12], [4, 30], [10, -2]], C.steelDark) + circle(-10, -6, 5, C.ink) + circle(8, -12, 5, C.ink),
    line('M-34 24L-6 -26L34 10', C.ink, 13, { 'stroke-linejoin': 'round' }) + line('M-34 24L-6 -26L34 10', C.gold, 7, { 'stroke-linejoin': 'round' }),
  ];
  bits.forEach((b, i) => add(`debris-${i + 1}`, [-45, -45, 90, 90], b, { w: 0.9, h: 0.9, anchor: [0.5, 0.5] }));
}

/* ---------- Open parachutes: origin where the lines meet the rocket ---------- */
const canopy = (R, H) => {
  const y = -H + R * 0.86, edges = [-1, -0.68, -0.26, 0.26, 0.68, 1];
  const top = `${n(-H)}`;
  let b = edges.map(k => line(`M${n(k * R)} ${n(y)}L0 0`, C.steelLight, 3.2)).join('');
  for (let i = 0; i < 5; i++) {
    const a = edges[i] * R, c = edges[i + 1] * R, sag = y - R * 0.1;
    b += path(`M0 ${top}C${pt(a * 0.62, -H)} ${pt(a, -H + R * 0.36)} ${pt(a, y)}Q${pt((a + c) / 2, sag - R * 0.06)} ${pt(c, y)}C${pt(c, -H + R * 0.36)} ${pt(c * 0.62, -H)} 0 ${top}Z`, i % 2 ? C.hull : C.red);
  }
  return b + path(`M0 ${top}C${pt(0.68 * R * 0.62, -H)} ${pt(0.68 * R, -H + R * 0.36)} ${pt(0.68 * R, y)}Q${pt(0.84 * R, y - R * 0.16)} ${pt(R, y)}C${pt(R, -H + R * 0.36)} ${pt(R * 0.62, -H)} 0 ${top}Z`, C.dusk, { 'fill-opacity': 0.2 }) +
    ellipse(0, -H + 5, R * 0.1, 6, C.ink);
};
add('canopy-open', [-405, -905, 810, 910], canopy(400, 900), { w: 8.1, h: 9.1, anchor: [0.5, +(905 / 910).toFixed(4)], note: 'For chute-s. Scale by 1.6 for chute-m.' });
{
  const b = [-1, -0.4, 0.4, 1].map(k => line(`M${k * 62} -430L0 0`, C.steelLight, 3.2)).join('') +
    path('M-62 -430C-104 -540 -66 -640 0 -650C66 -640 104 -540 62 -430Q0 -412 -62 -430Z', C.red) +
    path('M-26 -422C-46 -540 -26 -640 0 -650C26 -640 46 -540 26 -422Q0 -418 -26 -422Z', C.hull) +
    path('M40 -425C70 -540 44 -632 0 -650C66 -640 104 -540 62 -430Z', C.dusk, { 'fill-opacity': 0.2 });
  add('canopy-streamer', [-100, -655, 200, 660], b, { w: 2, h: 6.6, anchor: [0.5, +(655 / 660).toFixed(4)], note: 'Just released, not yet full.' });
}

/* ---------- Places: origin on the ground, bottom centre ---------- */
const ground = (id, w, h, body, more = {}) => add(id, [-w * 50, -h * 100, w * 100, h * 100], body, { w, h, anchor: [0.5, 1], ...more });

ground('launch-pad', 16, 1.6,
  poly([[-800, 0], [-690, -110], [690, -110], [800, 0]], C.steel) + poly([[330, -110], [690, -110], [800, 0], [400, 0]], C.steelDark) +
  rect(-700, -160, 1400, 54, '#c9c4b8', 4) + rect(-700, -120, 1400, 14, C.steelDark) +
  Array.from({ length: 12 }, (_, i) => poly([[-690 + i * 116, -160], [-640 + i * 116, -160], [-656 + i * 116, -136], [-706 + i * 116 + 8, -136]], i < 4 || i > 7 ? C.gold : 'none')).join('') +
  path('M-150 -160H150L110 0H-110Z', C.ink) + path('M-110 -160H110L84 0H-84Z', '#141b22'),
  { deck: 1.6, note: 'The rocket stands on the deck, 1.6 m up. The dark opening is the flame trench.' });
{
  const H = 1900, x0 = -110, x1 = 90; let b = '';
  for (let y = -60; y > -H + 160; y -= 200) b += line(`M${x0} ${y}L${x1} ${y - 200}M${x1} ${y}L${x0} ${y - 200}`, '#a8392a', 13) + rect(x0, y - 206, x1 - x0, 14, C.redDark);
  b += rect(x0 - 12, -H + 90, 26, H - 90, C.red) + rect(x1 - 14, -H + 90, 26, H - 90, C.redDark);
  b += rect(x0 - 40, -60, x1 - x0 + 80, 60, C.steelDark, 5) + rect(x0 - 34, -H + 76, x1 - x0 + 68, 26, C.ink, 4);
  b += line(`M-10 ${-H + 80}V${-H + 8}`, C.ink, 9) + circle(-10, -H + 12, 12, C.gold);
  for (const y of [-1440, -860]) b += rect(x1, y, 175, 26, C.steel) + line(`M${x1} ${y + 90}L${x1 + 130} ${y + 26}`, C.steelDark, 11) + rect(x1 + 165, y - 14, 20, 54, C.ink, 4);
  add('launch-tower', [-160, -H, 450, H], b, { w: 4.5, h: 19, anchor: [+(160 / 450).toFixed(4), 1], note: 'Stands to the left of the rocket, arms reaching right.' });
}
ground('hangar', 30, 20,
  rect(-1400, -1500, 2000, 1500, C.hull) + rect(-1400, -1500, 2000, 90, C.red) + rect(600, -1000, 850, 1000, C.cream) + rect(600, -1000, 850, 70, C.redDark) +
  poly([[-1440, -1500], [-1300, -1700], [500, -1700], [640, -1500]], C.steelDark) +
  rect(-1050, -1240, 760, 1240, C.ink) + [0, 1, 2, 3, 4, 5].map(i => rect(-1040, -1230 + i * 150, 740, 138, C.steel)).join('') + rect(-680, -1230, 20, 890, C.steelDark) +
  rect(-1050, -300, 760, 300, '#141b22') +
  circle(150, -960, 200, C.ink) + circle(150, -960, 172, C.gold) + poly([[150, -1090], [235, -850], [150, -910], [65, -850]], C.ink) +
  [0, 1, 2].flatMap(r => [0, 1, 2, 3].map(c => rect(690 + c * 180, -800 + r * 220, 120, 110, (r + c) % 3 ? C.glass : C.goldLight, 6))).join('') +
  line('M1200 -1000V-1960', C.steelDark, 18) + poly([[1200, -1950], [1440, -1880], [1200, -1810]], C.red) + rect(-1500, -34, 3000, 34, C.steelDark),
  { note: 'The assembly building, for the background.' });
ground('tracking-dish', 9, 10,
  poly([[-120, 0], [-50, -440], [50, -440], [120, 0]], C.steel) + poly([[20, -440], [50, -440], [120, 0], [50, 0]], C.steelDark) + rect(-230, -60, 460, 60, C.ink, 6) +
  `<g transform="translate(0 -520) rotate(32)">` + line('M-120 -60L0 -330L120 -60', C.steelDark, 13) + circle(0, -335, 26, C.red) +
  path('M-390 -170C-300 60 300 60 390 -170Z', C.hull) + path('M60 -10C240 -20 350 -80 390 -170H200Z', C.cream) + ellipse(0, -170, 390, 44, C.steelLight) + '</g>' + circle(0, -480, 52, C.ink));
ground('tree-round', 4, 5, rect(-22, -200, 44, 200, '#7a4f38') + rect(4, -200, 18, 200, '#5f3a2a') +
  circle(-80, -250, 100, '#4f9158') + circle(85, -240, 98, '#3b7549') + circle(0, -350, 135, '#4f9158') + circle(-40, -385, 72, '#74b36b'));
ground('tree-pine', 3, 6.5, rect(-18, -120, 36, 120, '#6b4433') +
  [[-90, 145, 220], [-230, 118, 200], [-370, 88, 200]].map(([y, w, h]) => poly([[0, y - h - 60], [w, y], [-w, y]], '#3b7549') + poly([[0, y - h - 60], [w * 0.05, y], [-w, y]], '#4f9158')).join(''));
ground('bush', 2.4, 1.1, circle(-62, -46, 50, '#4f9158') + circle(60, -44, 48, '#3b7549') + circle(0, -58, 52, '#5f9f60') + rect(-112, -20, 222, 20, '#3b7549', 10));
ground('rock-grey', 2.4, 1.4, poly([[-115, 0], [-92, -70], [-30, -132], [44, -118], [100, -56], [116, 0]], '#aaa59d') + poly([[-30, -132], [44, -118], [100, -56], [116, 0], [30, 0], [14, -74]], '#807b76') + poly([[-92, -70], [-30, -132], [14, -74], [-40, -50]], '#cfcac0'));
ground('rock-rust', 2.8, 1.9, poly([[-134, 0], [-112, -96], [-54, -120], [-22, -184], [46, -172], [82, -84], [130, -40], [136, 0]], '#bf6238') + poly([[-22, -184], [46, -172], [82, -84], [130, -40], [136, 0], [24, 0], [6, -96]], '#8e4328') + poly([[-112, -96], [-54, -120], [6, -96], [-50, -74]], '#e08a55'));
ground('flag', 1.5, 2.4, rect(-68, -240, 7, 240, C.steelLight) + circle(-64.5, -234, 6, C.gold) + path('M-61 -226Q-20 -244 12 -226T72 -226V-138Q40 -120 8 -138T-61 -138Z', C.red) +
  circle(4, -182, 26, C.hull) + poly([[4, -201], [16, -167], [4, -176], [-8, -167]], C.ink));
{
  const b = rect(-37, -112, 20, 66, C.steel, 6) + rect(-24, -44, 20, 44, C.hull, 7) + rect(4, -44, 20, 44, C.cream, 7) + rect(-27, -12, 24, 12, C.ink, 4) + rect(3, -12, 24, 12, C.ink, 4) +
    rect(-27, -106, 54, 68, C.hull, 15) + rect(-27, -66, 54, 8, C.red) + rect(-9, -96, 22, 17, C.steelDark, 3) + circle(-3, -88, 3, C.red) + circle(6, -88, 3, C.gold) +
    line('M-24 -92Q-40 -76 -34 -56', C.hull, 15, { 'stroke-linecap': 'round' }) + line('M25 -92Q42 -76 35 -56', C.cream, 15, { 'stroke-linecap': 'round' }) + circle(-34, -53, 8, C.red) + circle(35, -53, 8, C.redDark) +
    circle(0, -137, 35, C.hull) + path('M12 -170A35 35 0 0 1 12 -104Q28 -137 12 -170Z', C.cream) + rect(-23, -157, 50, 38, C.ink, 17) + rect(-19, -153, 42, 30, C.glassDark, 14) + path('M-17 -138Q-17 -152 -3 -152H9Q-10 -148 -12 -132Z', C.glass);
  ground('astronaut', 1, 1.75, b, { note: 'Standing.' });
}
[[1, 11], [2, 17], [3, 26]].forEach(([i, seed]) => {
  const r = random(seed), w = [900, 1300, 700][i - 1], lumps = [];
  for (let k = 0; k < 4 + i; k++) { const t = (k + 0.5) / (4 + i); lumps.push([(-0.5 + t) * w * 0.74, Math.sin(t * 3.14) * w * (0.13 + r() * 0.06) + w * 0.03]); }
  const cloud = (dy, k, fill) => lumps.map(([x, q]) => circle(x - (1 - k) * 60, -q * 0.55 - w * 0.03 + dy, q * k, fill)).join('');
  const h = w * 0.36;
  const body = rect(-w * 0.46, -w * 0.1, w * 0.92, w * 0.1, '#d5e4ea', w * 0.05) + cloud(0, 1, '#d5e4ea') + cloud(-w * 0.02, 0.82, '#ffffff');
  add(`cloud-${i}`, [-w / 2, -h, w, h + w * 0.09], body, { w: null, h: null, anchor: [0.5, 0.5] });
});

/* ---------- Planets: 1000 units across, origin at the centre ---------- */
const world = (id, body, sea, more = {}) => {
  const clip = `clip-${id}`;
  add(id, [-500, -500, 1000, 1000], `<clipPath id="${clip}"><circle r="500"/></clipPath><g clip-path="url(#${clip})">${rect(-500, -500, 1000, 1000, sea)}${body}</g>`,
    { w: null, h: null, anchor: [0.5, 0.5], radius: 0.5, note: 'Turn this with the planet, then draw planet-shade on top, turned so that its bright side faces the sun.', ...more });
};
{
  const r = random(7); let b = circle(0, 0, 440, '#3a8fc0', { 'fill-opacity': 0.6 });
  const lands = [[-210, -150, 230, 170], [190, -230, 150, 105], [240, 130, 190, 210], [-160, 260, 150, 115], [-420, 90, 90, 120], [20, 40, 70, 46]];
  for (const [x, y, a, c] of lands) {
    const s = Math.floor(r() * 1e6);
    b += path(blob(random(s), x, y, a * 1.13, c * 1.13, 0.5, 14), '#6bb6cf') + path(blob(random(s), x, y, a, c, 0.5, 14), '#6aa65c');
    b += path(blob(r, x - a * 0.12, y - c * 0.1, a * 0.52, c * 0.46, 0.6, 9), '#8fc06f') + path(blob(r, x + a * 0.26, y + c * 0.22, a * 0.26, c * 0.24, 0.6, 8), '#d9bd7c');
  }
  b += path(blob(r, 0, -500, 270, 90, 0.5, 14), '#f4f8f6') + path(blob(r, 20, 505, 310, 88, 0.5, 14), '#f4f8f6');
  for (const [x, y, w] of [[-300, -20, 270], [90, -90, 330], [-30, 180, 300], [260, 330, 230], [-90, -330, 240]])
    b += rect(x - w / 2, y, w, 26, '#ffffff', 13, { 'fill-opacity': 0.85 }) + rect(x - w / 2 + 55, y - 24, w * 0.55, 26, '#ffffff', 13, { 'fill-opacity': 0.85 });
  world('planet-home', b, '#2f7bad');
}
function craters(r, count, dark, rim) {
  let b = ''; const placed = [];
  for (let tries = 0; placed.length < count && tries < 900; tries++) {
    const q = 16 + r() ** 2.4 * 88, a = r() * 6.283, d = Math.sqrt(r()) * 480, x = Math.cos(a) * d, y = Math.sin(a) * d;
    if (placed.some(p => Math.hypot(p[0] - x, p[1] - y) < p[2] + q + 12)) continue;
    placed.push([x, y, q]);
    b += circle(x, y, q * 1.14, rim) + circle(x, y, q, dark) + path(`M${pt(x - q, y)}A${n(q)} ${n(q)} 0 0 0 ${pt(x + q, y)}Q${pt(x, y + q * 0.72)} ${pt(x - q, y)}Z`, rim, { 'fill-opacity': 0.5 });
  }
  return b;
}
{
  const r = random(21);
  world('planet-moon', path(blob(r, -170, -130, 250, 190, 0.5), '#aaa59d') + path(blob(r, 210, 190, 200, 170, 0.5), '#aaa59d') + craters(r, 26, '#99938c', '#dad5ca'), '#c2bdb3');
}
{
  const r = random(33); let b = '';
  for (const [y, h, c] of [[-330, 90, '#d9794a'], [-120, 130, '#b3542f'], [110, 80, '#d9794a'], [270, 120, '#a84c2b']])
    b += path(blob(r, -60 + r() * 120, y, 620, h, 0.5, 18), c);
  b += line('M-330 20C-200 -60 -120 60 10 10S210 -50 340 40', '#7d3520', 30, { 'stroke-linecap': 'round' }) + line('M-40 12C0 80 60 90 90 150M150 -8C190 -60 230 -70 270 -120', '#7d3520', 16, { 'stroke-linecap': 'round' });
  world('planet-rust', b + craters(r, 7, '#a84c2b', '#e59a68') + path(blob(r, 0, -505, 190, 62, 0.5), '#f6e8dc'), '#c8663b');
}
{
  const r = random(58);
  world('planet-ice', path(blob(r, -120, -160, 330, 220, 0.5), '#d6eff0') + path(blob(r, 220, 210, 260, 200, 0.5), '#d6eff0') +
    line('M-480 -60L-250 10L-90 -70L120 40L300 -20L490 70M-90 -70L-40 -300L60 -480M120 40L60 260L150 480M-250 10L-300 250L-210 420', '#5fa6b5', 15, { 'stroke-linejoin': 'round' }) +
    line('M300 -20L360 -240M60 260L-120 330M-300 250L-430 290', '#5fa6b5', 8) + craters(r, 5, '#8fc9d0', '#eefafa'), '#b3dfe2');
}
{
  let b = '';
  // Each band has a wavy top edge and reaches down to the bottom; the next one covers the rest.
  for (const [y, c] of [[-380, '#e8cf9f'], [-290, '#c99a63'], [-230, '#f0dcb4'], [-100, '#b9794a'], [-30, '#e8cf9f'], [80, '#d3a56c'], [140, '#f0dcb4'], [260, '#c99a63'], [340, '#b98a5a']]) {
    const x = -760 + (y * 7) % 200;
    b += path(`M${x} ${y}q60 -20 120 0${'t120 0'.repeat(11)}V500H${x}Z`, c);
  }
  b += ellipse(170, 60, 132, 72, '#f0dcb4') + ellipse(170, 60, 108, 54, '#c4573a') + ellipse(158, 54, 64, 27, '#dd7a56');
  world('planet-gas', b, '#b98a5a');
}
add('planet-shade', [-500, -500, 1000, 1000],
  path('M0 -500A500 500 0 0 1 0 500Q270 300 270 0T0 -500Z', '#0c1226', { 'fill-opacity': 0.42 }) + path('M0 -500A500 500 0 0 1 0 500Q400 330 400 0T0 -500Z', '#0c1226', { 'fill-opacity': 0.45 }) +
  path('M0 -500A500 500 0 0 0 0 500Q-420 330 -420 0T0 -500Z', '#ffffff', { 'fill-opacity': 0.16 }),
  { w: null, h: null, anchor: [0.5, 0.5], radius: 0.5, note: 'Lit from the left at angle 0. Same size as the planet under it.' });
{
  const r = random(3);
  add('star-sun', [-500, -500, 1000, 1000], burst(r, 495, 0.8, 24, '#f7a52b', { 'fill-opacity': 0.35 }) + burst(r, 430, 0.86, 20, '#ffbf3f', { 'fill-opacity': 0.7 }) + circle(0, 0, 330, '#ffd55e') + circle(0, 0, 285, '#ffe998') + circle(-30, -34, 210, '#fff7d6'),
    { w: null, h: null, anchor: [0.5, 0.5], radius: 0.33, note: 'radius is the disc without its rays, as a share of the width.' });
}

/* ---------- Flight and map icons: 64 units across ---------- */
const icon = (id, draw, note) => add('icon-' + id, [-32, -32, 64, 64], draw(C.ink, 11, true) + draw(null, 5, false), { w: null, h: null, anchor: [0.5, 0.5], note });
// Each icon is drawn twice: a dark outline first, so that it reads on sky, planets and space.
const stroke = (d, colour) => (dark, w) => line(d, dark || colour, w, { 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
const dot = (x, y, q, colour) => (dark, w, under) => circle(x, y, q + (under ? 3 : 0), dark || colour);
const shape = (pts, colour) => (dark, w, under) => poly(pts, dark || colour, under ? { stroke: C.ink, 'stroke-width': 6, 'stroke-linejoin': 'round' } : {});
const all = (...f) => (...a) => f.map(g => g(...a)).join('');
const ring = 'M-14 0A14 14 0 1 0 14 0A14 14 0 1 0 -14 0Z', sky = '#8fe0ea';
icon('prograde', all(stroke(ring + 'M0 -14V-25M-14 0H-25M14 0H25', C.goldLight), dot(0, 0, 4, C.goldLight)), 'Direction of travel.');
icon('retrograde', all(stroke(ring + 'M-9.9 -9.9L9.9 9.9M9.9 -9.9L-9.9 9.9M0 -14V-25M-12 7L-21.6 12.5M12 7L21.6 12.5', C.goldLight)), 'Against the direction of travel.');
icon('radial-out', all(stroke(ring + 'M9.9 -9.9L18 -18M-9.9 -9.9L-18 -18M9.9 9.9L18 18M-9.9 9.9L-18 18', sky), dot(0, 0, 4, sky)), 'Away from the planet.');
icon('radial-in', all(stroke(ring + 'M9.9 -9.9L4.5 -4.5M-9.9 -9.9L-4.5 -4.5M9.9 9.9L4.5 4.5M-9.9 9.9L-4.5 4.5', sky)), 'Towards the planet.');
icon('burn', all(stroke('M0 -25V-12M0 25V12M-25 0H-12M25 0H12', '#ff8f6b'), dot(0, 0, 8, '#ff8f6b')), 'A planned burn.');
icon('target', all(stroke('M-24 -12V-24H-12M12 -24H24V-12M24 12V24H12M-12 24H-24V12', '#ff8f6b'), dot(0, 0, 5, '#ff8f6b')), 'The chosen target.');
icon('highest', all(shape([[0, 26], [-20, -2], [20, -2]], C.hull), stroke('M-13 -11L0 -20L13 -11', C.hull)), 'Highest point of the orbit. Its tip marks the spot.');
icon('lowest', all(shape([[0, 26], [-20, -2], [20, -2]], C.hull), stroke('M-13 -20L0 -11L13 -20', C.hull)), 'Lowest point of the orbit. Its tip marks the spot.');
icon('ship', shape([[0, -25], [18, 20], [0, 10], [-18, 20]], C.hull), 'Your rocket on the map. Points up.');
icon('engine', all(shape([[-10, -22], [10, -22], [8, -10], [18, 8], [-18, 8], [-8, -10]], C.hull), stroke('M-10 18V20M0 18V26M10 18V20', C.gold)), 'Stage list.');
icon('decoupler', all(stroke('M-20 -5H20M-20 5H20', C.gold), stroke('M0 -13V-26M-6 -20L0 -26L6 -20M0 13V26M-6 20L0 26L6 20', C.hull)), 'Stage list.');
icon('chute', all(path_('M-24 -2C-24 -32 24 -32 24 -2Q16 -9 8 -2Q0 -9 -8 -2Q-16 -9 -24 -2Z', '#ff8f6b'), stroke('M-22 2L0 24L22 2M0 2V22', C.hull)), 'Stage list.');
function path_(d, colour) { return (dark, w, under) => path(d, dark || colour, under ? { stroke: C.ink, 'stroke-width': 6, 'stroke-linejoin': 'round' } : {}); }

module.exports = out;
