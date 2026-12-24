/* A pilot who only does what the on-screen guide says, with half a second of reaction time: lands on Pim from many paths. */
const P = require('../src/physics.js'), D = require('../src/design.js'), assert = require('assert');
let worst = 0, n = 0; const used = [];
for (const [hi, lo] of [[164, -3], [20, -1], [60, -40], [590, -20], [590, -79.9], [12, -0.3]]) for (const late of [0, 1, 2]) {
  const s = new P.Sim(D.fromDesign(D.wren)), v = s.vessel, r = 8e4 + hi * 1e3, q = 8e4 + lo * 1e3, sp = Math.sqrt(P.moon.mu * (2 / r - 2 / (r + q)));
  v.landed = false; s.launched = true; s.body = P.moon; v.x = 0; v.y = r; v.vx = sp; v.vy = 0; s.changed(); while (s.stage < 3) s.fireStage(); s.debris = []; s.throttle = 0; s.setHold('back'); s.maxAlt = 4e6;
  const parts = v.parts.length, dv0 = s.stages()[0].dv; let b = P.braking(s), g = 0; assert(b, 'no countdown'); s.skipTo(b.start - 15); while (s.warpTo !== null) s.advance(1 / 60);
  let on = false, queue = [];
  while (!v.landed && !s.over && g++ < 60 * 3000) {
    b = P.braking(s); let want = on;
    if (b) want = b.height > P.FINAL ? s.speed > 15 && s.t > b.start + (on ? -9 : late) : s.speed > b.safe * (on ? 0.8 : 1); else want = false;
    queue.push(want); on = queue.length > 30 ? queue.shift() : false;
    s.throttle = on ? (b && b.height <= P.FINAL && s.speed < b.safe * 1.8 ? 0.35 : 1) : 0; if (s.climbRate > 0) s.throttle = 0; const sp0 = s.speed, air = !v.touching; s.advance(1 / 60); if (air && v.touching) s.down = sp0;
  }
  n++; worst = Math.max(worst, s.down || 99); used.push(dv0 - (s.stages()[0] || { dv: 0 }).dv | 0);
  if (process.env.V) console.log(hi, lo, late, 'touch', (s.down || 0).toFixed(1), 'parts', v.parts.length, 'over', !!s.over, 'tilt', (P.wrap(v.angle - s.up) * 57.3).toFixed(0));
  else { assert(!s.over, `crashed from ${hi} x ${lo}, ${late} s late`); assert(v.landed && v.parts.length >= parts, `lost a part from ${hi} x ${lo}, ${late} s late`); }
}
console.log(`ok ${n} guided landings, hardest touch ${worst.toFixed(1)} m/s, fuel used ${Math.min(...used)} to ${Math.max(...used)} m/s`);
// The way home, from orbits of different shapes and directions
for (const [hi, lo] of [[20, 20], [160, 5], [60, 15]]) for (const way of [1, -1]) for (const a of [0, 2, 4]) {
  const s = new P.Sim(D.fromDesign(D.wren)), v = s.vessel, r = 8e4 + lo * 1e3, R = 8e4 + hi * 1e3, sp = Math.sqrt(P.moon.mu * (2 / r - 2 / (r + R))) * way;
  v.landed = false; s.launched = true; s.body = P.moon; v.x = r * Math.cos(a); v.y = r * Math.sin(a); v.vx = -sp * Math.sin(a); v.vy = sp * Math.cos(a); s.throttle = 0; s.changed(); while (s.stage < 3) s.fireStage(); s.debris = [];
  const c = Date.now(), w = P.homeWindow(s), ms = Date.now() - c; assert(w, 'no way home'); assert(ms < 120, 'slow ' + ms);
  s.setHold('forward'); s.skipTo(w.t - 10); while (s.warpTo !== null) s.advance(1 / 60); s.throttle = 1; let g = 0, low = 1e9;
  while (g++ < 60 * 90) { s.advance(1 / 60); const p = s.path(); if (p[0].why === 'exit' && p[1]) { low = p[1].orbit.peri - 3e5; if (low < 35e3) break; } }
  assert(low < 35e3, `home burn missed: ${low}`);
}
console.log('ok 18 burns for home reach the air');
