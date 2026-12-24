// The Pim marker sits on the ship's path, and a burn there meets Pim, on round and stretched orbits.
const P = require('../src/physics.js'), D = require('../src/design.js'), assert = require('assert');
let met = 0, n = 0;
for (const [lo, hi] of [[50, 55], [51, 162], [60, 500], [48, 900]]) for (let k = 0; k < 8; k++) {
  const s = new P.Sim(D.fromDesign(D.wren)), v = s.vessel, a = k * Math.PI / 4, r = 3e5 + lo * 1e3, R = 3e5 + hi * 1e3, sp = Math.sqrt(P.planet.mu * (2 / r - 2 / (r + R)));
  v.landed = false; s.launched = true; v.x = r * Math.cos(a); v.y = r * Math.sin(a); v.vx = sp * Math.sin(a); v.vy = -sp * Math.cos(a); s.changed();
  const w = P.moonWindow(s), o = s.path()[0].orbit, z = o.state(w.t), rr = Math.hypot(z.x, z.y);
  assert(rr >= o.peri - 1 && rr <= o.apo + 1); const e = o.a * (1 - o.e ** 2) / (1 + o.e * Math.cos(Math.atan2(z.y, z.x) - o.w)); assert(Math.abs(e - rr) < 5, 'off the path');
  n++; const q = Math.hypot(z.vx, z.vy); let best = Infinity;
  for (let d = 100; d < 700; d += 5) { const p = P.predict(P.planet, { x: z.x, y: z.y, vx: z.vx * (1 + d / q), vy: z.vy * (1 + d / q) }, w.t); if (p[0].why === 'enter') best = Math.min(best, p[1].orbit.peri - 8e4); }
  if (best < 1e5) met++; else console.log(`   ${lo}x${hi} start ${k * 45}°: closest pass ${(best / 1e3).toFixed(0)} km`);
}
console.log(`ok marker on the path in all ${n}; ${met} of ${n} burns can pass within 100 km of Pim`);
