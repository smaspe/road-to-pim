/* geometry.js: the outlines of rocket parts. Centimetres, y down, origin at the part's centre. */
'use strict';



function box(s) { return { W: s.w * 100, H: s.h * 100, T: -s.h * 50, B: s.h * 50, R: s.w * 50 }; }

// Right-hand outlines, top to bottom.
const outline = {
  pod: s => { const { H, T, B, R } = box(s); return !s.crew ? [[T, R - 10], [T + 10, R], [B - 12, R], [B, R - 10]] : [[T, s.top * 50], [-H * 0.12, R * 0.84, B - 19, R], [B - 12, R], [B, R * 0.84]]; },
  nose: s => { const { H, T, B, R } = box(s); return [[T, 0], [-H * 0.12, R * 0.94, B, R]]; },
  adapter: s => { const { T, B } = box(s); return [[T, s.top * 50], [T + 12, s.top * 50], [B - 14, s.bottom * 50], [B, s.bottom * 50]]; },
  room: s => { const { H, T, B, R } = box(s); return [[T, s.top * 50], [T + H * 0.05, R * 0.95, T + Math.round(H * 0.4 / 5) * 5, R], [B, R]]; },
  chute: s => { const { T, B, R } = box(s); return [[T, 0], [T, R * 0.98, B - 7, R], [B, R]]; },
  casing: s => { const { H, T, B, R } = box(s); return [[T, R], [B - H * 0.12, R]]; },
  // The bell of an engine or a solid booster.
  bell: s => {
    const { H, T, B, R, W } = box(s), share = s.ispSea < 200 ? 0.88 : 0.66, neck = s.solid ? B - H * 0.12 - 4 : T + (s.ispSea < 200 ? Math.max(25, H * 0.26) : H * 0.42);
    return [[neck, W * (s.solid ? 0.17 : 0.1)], [neck + (B - neck) * (s.ispSea < 200 ? 0.17 : 0.28), R * share * 0.93, B, R * share]];
  },
  mount: s => { const { H, T, R } = box(s), plate = T + (R > 100 ? 20 : 15); return [[T, R], [plate, R], [plate + H * 0.08, R * 0.6]]; },
};

// Half width of an outline at height y.
function half(profile, y) {
  for (let i = 1; i < profile.length; i++) {
    const a = profile[i - 1].slice(-2), s = profile[i], b = s.slice(-2);
    if (y < a[0] || y > b[0]) continue;
    if (s.length === 2) return b[0] === a[0] ? b[1] : a[1] + (b[1] - a[1]) * (y - a[0]) / (b[0] - a[0]);
    let lo = 0, hi = 1;
    for (let k = 0; k < 24; k++) { const t = (lo + hi) / 2; (1 - t) ** 2 * a[0] + 2 * t * (1 - t) * s[0] + t * t * b[0] < y ? lo = t : hi = t; }
    return (1 - lo) ** 2 * a[1] + 2 * lo * (1 - lo) * s[1] + lo * lo * b[1];
  }
  return 0;
}

const fin = s => { const { T, B, R } = box(s); return [[-R, T], [R, B * 0.15], [R, B], [-R, B * 0.6]]; };
// Hip, knee, strut joint and foot of a leg.
const leg = s => {
  const { W, T, B, R } = box(s), k = W / 90, hip = [-R + 8 * k, T + 10 * k], foot = [R - 17 * k, B - 9 * k];
  return { k, hip, foot, knee: [-R + 8 * k, T + s.grip * 100 - 10 * k], on: t => [hip[0] + (foot[0] - hip[0]) * t, hip[1] + (foot[1] - hip[1]) * t] };
};

module.exports = { box, outline, half, fin, leg };
