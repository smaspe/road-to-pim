/* crew.js: astronauts for the Pixel and Travel poster looks, as faces in windows and as whole figures.
 * Figures are 1.75 m tall. Origin on the ground between the feet ('float' is centred on the chest).
 * Three people, always in this order, so a crew looks the same in its pod and outside it.
 */
'use strict';
const { n, pt, path, line, circle, ellipse, rect, poly } = require('./flat/draw.js');

const PEOPLE = [
  { skin: ['#ffd9b0', '#e8a878'], hair: '#d9622b', style: 'short', trim: 'red', blush: '#ff9d86' },
  { skin: ['#b8774c', '#8a5036'], hair: '#241c2c', style: 'curls', trim: 'gold', blush: '#d9704e' },
  { skin: ['#eebb84', '#c98a58'], hair: '#4a2c3a', style: 'bob', trim: 'glass', blush: '#e88a6a' },
];

/* Limbs are [from, joint, to]; the head and backpack follow the body. All in centimetres. */
const POSES = {
  stand: { head: [0, -138], chest: [0, -84], arms: [[[-23, -98], [-34, -82], [-32, -62]], [[23, -98], [34, -82], [32, -62]]], legs: [[[-11, -56], [-12, -32], [-13, -9]], [[11, -56], [12, -32], [13, -9]]] },
  wave: { head: [0, -138], chest: [0, -84], arms: [[[-23, -98], [-34, -82], [-32, -62]], [[23, -98], [43, -104], [50, -128]]], legs: [[[-11, -56], [-13, -32], [-15, -9]], [[11, -56], [13, -32], [15, -9]]] },
  float: { head: [4, -52], chest: [0, 2], arms: [[[-23, -12], [-44, -14], [-58, -30]], [[23, -12], [42, 0], [56, -14]]], legs: [[[-11, 30], [-20, 50], [-38, 62]], [[11, 30], [20, 52], [10, 72]]] },
};
const BOX = { stand: [-50, -180, 100, 180], wave: [-65, -180, 130, 180], float: [-75, -95, 150, 190] };

/* ---------- Pixel ---------- */
function pixelCrew(px) {
  const { plot, Q, ink: K, ramps: R } = px;
  const seg = (a, b, x, y) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t); };
  // Faces are drawn by hand, a letter a pixel: h hair, s skin, d shaded skin, e eye, b blush.
  // No mouth: at this size it reads as a grimace.
  const FACES = {
    short: ['.hhhhhh.', 'hhhhhhhh', 'hhhhsssh', 'sssssssd', 'ssessesd', 'ssessesd', 'sbssssbd', '.sssssd.'],
    curls: ['hhhhhhhh', 'hhhhhhhh', 'hhhhhhhh', 'hhsssshh', 'ssessesd', 'ssessesd', 'sbssssbd', '.sssssd.'],
    bob: ['.hhhhhh.', 'hhhhhhhh', 'hhhhsshh', 'hhssssdh', 'hsessedh', 'hsessedh', 'hbssssbh', 'hhssssdh'],
  };
  const face = (who, i, j) => { const p = PEOPLE[who % 3], c = (FACES[p.style][j] || '')[i]; return !c || c === '.' ? null : { h: p.hair, s: p.skin[0], d: p.skin[1], e: K, b: p.blush }[c]; };
  // A lit cabin window, 12 pixels across, with someone in it. dx, dy from its centre.
  function window_(who, dx, dy) {
    const d = Math.hypot(dx, dy);
    if (d > 30) return undefined;
    if (d > 25.5) return K;
    if (d > 20.5) return R.steel[dx + dy < 0 ? 0 : 2];
    return face(who, Math.floor(dx / Q) + 4, Math.floor(dy / Q) + 4) || (dy > 14 ? R[PEOPLE[who % 3].trim][1] : dx + dy < -14 ? '#7fb8c9' : '#2b5f86');
  }
  function figure(pose, who) {
    const P = POSES[pose], [bx, by, bw, bh] = BOX[pose], p = PEOPLE[who], trim = R[p.trim], [hx, hy] = P.head, [cx, cy] = P.chest;
    const cols = bw / Q, rows = bh / Q, grid = Array.from({ length: rows }, () => Array(cols).fill(null));
    const lay = (hit, colour) => { // paints a shape and gives it a dark edge against what is behind it
      const on = (i, j) => hit(bx + (i + 0.5) * Q, by + (j + 0.5) * Q);
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        if (on(i, j)) grid[j][i] = colour(bx + (i + 0.5) * Q, by + (j + 0.5) * Q, i, j);
        else if (on(i - 1, j) || on(i + 1, j) || on(i, j - 1) || on(i, j + 1)) grid[j][i] = K;
      }
    };
    const limb = ([a, b, c], r, side, end) => {
      lay((x, y) => Math.min(seg(a, b, x, y), seg(b, c, x, y)) < r, (x, y, i, j) => (side > 0 ? R.hull[(i + j) % 2 && x < b[0] ? 1 : 2] : R.hull[x < b[0] - 1 ? 0 : 1]));
      end(c, side);
    };
    const round = (x0, y0, x1, y1, q) => (x, y) => { const dx = Math.max(x0 + q - x, 0, x - x1 + q), dy = Math.max(y0 + q - y, 0, y - y1 + q); return Math.hypot(dx, dy) < q; };
    lay(round(cx - 33, cy - 27, cx + 33, cy + 16, 8), x => R.steel[x < cx ? 1 : 2]); // backpack
    const boot = ([x, y], side) => lay(round(x - 10, y - 4, x + 10, y + 9, 3), () => (side < 0 ? '#5d6c82' : '#383f58'));
    P.legs.forEach((l, i) => limb(l, 9, i ? 1 : -1, boot));
    const glove = ([x, y], side) => lay((a, b) => Math.hypot(a - x, b - y) < 7.5, () => trim[side < 0 ? 1 : 2]);
    lay(round(cx - 24, cy - 26, cx + 24, cy + 34, 9), (x, y, i, j) => {
      if (y > cy + 14 && y < cy + 20) return trim[x > cx + 9 ? 2 : 1];
      if (x > cx - 13 && x < cx + 12 && y > cy - 11 && y < cy + 4) return y < cy - 5 ? R.steel[3] : x < cx - 6 ? R.red[1] : x < cx + 2 ? R.gold[1] : R.glass[1];
      return R.hull[x < cx - 9 ? 0 : x < cx + 9 ? 1 : (i + j) % 2 && x < cx + 15 ? 1 : 2];
    });
    P.arms.forEach((a, i) => limb(a, 7.5, i ? 1 : -1, glove));
    lay((x, y) => Math.hypot(x - hx, y - hy) < 34, (x, y) => R.hull[x - hx + y - hy < -26 ? 0 : x - hx + (y - hy) * 0.6 > 22 ? 2 : 1]);
    const ox = Math.round((hx - bx) / Q), oy = Math.round((hy - by) / Q);
    for (let j = -5; j < 5; j++) for (let i = -5; i < 5; i++) { // visor with the face behind it
      if ((i === -5 || i === 4) && (j === -5 || j === 4)) continue;
      const edge = i === -5 || i === 4 || j === -5 || j === 4;
      grid[oy + j][ox + i] = edge ? K : face(who, i + 4, j + 4) || '#2b5f86';
    }
    grid[oy - 3][ox - 4] = grid[oy - 4][ox - 3] = '#e6ffff';
    lay(round(hx - 40, hy - 6, hx - 34, hy + 9, 2), () => trim[1]);
    return plot(bw, by, bh, (x, y, i, j) => grid[j]?.[i], bx + bw / 2);
  }
  return { window: window_, figure };
}

/* ---------- Travel poster ---------- */
function posterCrew(P) {
  const DARK = { [P.coral]: '#a83a2c', [P.mustard]: '#b87420', [P.teal]: '#2f6f73' }, trims = { red: P.coral, gold: P.mustard, glass: P.teal };
  const hairs = { short: P.coral, curls: '#14202f', bob: '#6b3a2e' };
  // A face in two flat tones with a hard shadow, r across from the middle to an ear.
  function face(who, x, y, r) {
    const p = PEOPLE[who % 3], h = hairs[p.style], at = (a, b) => pt(x + a * r, y + b * r), [lit, dim] = p.style === 'short' ? ['#f3c9a0', '#cf8d66'] : p.style === 'curls' ? ['#9c5c3c', '#6f3c2c'] : ['#e0a670', '#b27448'];
    let o = '';
    if (p.style === 'bob') o += path(`M${at(-1.08, 0.75)}V${n(y - 0.15 * r)}A${n(r * 1.08)} ${n(r * 1.08)} 0 0 1 ${at(1.08, -0.15)}V${n(y + 0.75 * r)}Z`, h);
    if (p.style === 'curls') o += [[-0.75, -0.45], [-0.35, -0.85], [0.2, -0.95], [0.7, -0.6], [-0.95, 0], [0.95, -0.1]].map(([a, b]) => circle(x + a * r, y + b * r, r * 0.42, h)).join('');
    o += ellipse(x, y + r * 0.08, r * 0.82, r * 0.95, lit) + path(`M${at(0.16, -0.86)}A${n(r * 0.82)} ${n(r * 0.95)} 0 0 1 ${at(0.16, 1.02)}Q${at(0.42, 0.1)} ${at(0.16, -0.86)}Z`, dim);
    o += p.style === 'short' ? path(`M${at(-0.86, -0.05)}Q${at(-1, -0.98)} ${at(0, -1)}Q${at(1, -0.98)} ${at(0.86, -0.05)}Q${at(0.7, -0.5)} ${at(0.1, -0.5)}Q${at(-0.5, -0.42)} ${at(-0.86, -0.05)}Z`, h)
      : p.style === 'curls' ? path(`M${at(-0.82, -0.1)}Q${at(-0.8, -0.95)} ${at(0, -0.95)}Q${at(0.8, -0.95)} ${at(0.82, -0.1)}Q${at(0.4, -0.55)} ${at(0, -0.5)}Q${at(-0.4, -0.55)} ${at(-0.82, -0.1)}Z`, h)
      : path(`M${at(-0.9, 0.05)}Q${at(-0.95, -0.95)} ${at(0, -0.98)}Q${at(0.95, -0.95)} ${at(0.9, 0.05)}Q${at(0.75, -0.4)} ${at(0.3, -0.55)}Q${at(-0.3, -0.3)} ${at(-0.9, 0.05)}Z`, h);
    return o + [-0.32, 0.32].map(a => ellipse(x + a * r, y + r * 0.12, r * 0.1, r * 0.13, P.navy)).join('') + line(`M${at(-0.24, 0.52)}Q${at(0, 0.7)} ${at(0.24, 0.52)}`, P.navy, r * 0.09, { 'stroke-linecap': 'round' });
  }
  function window_(who, x, y, r = 25) {
    const id = `pw-${who}-${n(x)}-${n(y)}-${n(r)}`.replace(/[.-]/g, '_'), t = trims[PEOPLE[who % 3].trim];
    return circle(x, y, r, P.navy) + `<clipPath id="${id}"><circle cx="${n(x)}" cy="${n(y)}" r="${n(r - 4)}"/></clipPath><g clip-path="url(#${id})">` + circle(x, y, r, '#2f6f73') +
      path(`M${n(x - r)} ${n(y + r)}V${n(y + r * 0.72)}Q${n(x)} ${n(y + r * 0.4)} ${n(x + r)} ${n(y + r * 0.72)}V${n(y + r)}Z`, t) + face(who, x, y + r * 0.02, r * 0.6) + '</g>';
  }
  function figure(pose, who) {
    const q = POSES[pose], [hx, hy] = q.head, [cx, cy] = q.chest, t = trims[PEOPLE[who].trim], d = DARK[t], round = { 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
    const limb = ([a, b, c], w, side) => line(`M${pt(...a)}L${pt(...b)}L${pt(...c)}`, side > 0 ? P.teal : P.paper, w, round);
    const boot = ([x, y], side) => path(`M${n(x - 10)} ${n(y - 5)}H${n(x + 9)}V${n(y + 2)}Q${n(x + 13)} ${n(y + 3)} ${n(x + 13)} ${n(y + 9)}H${n(x - 12)}Z`, side > 0 ? d : t);
    const id = `pf_${pose}_${who}`;
    return rect(cx - 31, cy - 27, 62, 44, '#2f6f73', 7) +
      q.legs.map((l, i) => limb([l[0], l[1], [l[2][0], l[2][1] - 6]], 19, i ? 1 : -1) + boot(l[2], i ? 1 : -1)).join('') +
      rect(cx - 24, cy - 27, 48, 62, P.paper, 11) + path(`M${n(cx + 5)} ${n(cy - 27)}H${n(cx + 13)}Q${n(cx + 24)} ${n(cy - 27)} ${n(cx + 24)} ${n(cy - 16)}V${n(cy + 24)}Q${n(cx + 24)} ${n(cy + 35)} ${n(cx + 13)} ${n(cy + 35)}H${n(cx + 5)}Z`, P.teal) +
      rect(cx - 24, cy + 14, 48, 7, t) + rect(cx + 5, cy + 14, 19, 7, d) + rect(cx - 15, cy - 11, 24, 15, P.navy, 2) + circle(cx - 8, cy - 4, 3.2, P.coral) + circle(cx + 1, cy - 4, 3.2, P.mustard) +
      q.arms.map((a, i) => limb(a, 15, i ? 1 : -1) + circle(...a[2], 8.5, i ? d : t)).join('') +
      circle(hx, hy, 35, P.paper) + path(`M${n(hx + 6)} ${n(hy - 34.5)}A35 35 0 0 1 ${n(hx + 6)} ${n(hy + 34.5)}Z`, P.teal) + rect(hx - 40, hy - 8, 8, 18, t, 3) + rect(hx + 32, hy - 8, 8, 18, d, 3) +
      circle(hx, hy + 1, 27, P.navy) + `<clipPath id="${id}"><circle cx="${n(hx)}" cy="${n(hy + 1)}" r="24"/></clipPath><g clip-path="url(#${id})">` + circle(hx, hy + 1, 25, '#2f6f73') + face(who, hx, hy + 4, 18) + '</g>' +
      path(`M${n(hx - 20)} ${n(hy - 5)}A22 22 0 0 1 ${n(hx - 5)} ${n(hy - 20)}`, 'none', { stroke: P.paper, 'stroke-width': 4, 'stroke-linecap': 'round' });
  }
  return { window: window_, face, figure };
}

module.exports = { PEOPLE, POSES, BOX, pixelCrew, posterCrew };
