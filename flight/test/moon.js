// Whole mission: orbit, Pim landing, return. Uses only the player's controls.
const P = require('../src/physics.js'), D = require('../src/design.js'), { ascend, step } = require('./pilot.js');
const assert = require('assert'), km = m => (m / 1e3).toFixed(1), log = s => console.log('   ' + s);
const s = new P.Sim(D.fromDesign(D.wren)), dv = () => s.stages().reduce((a, x) => a + x.dv, 0).toFixed(0);
let maxHot = 0, auto = 3;
const tick = () => { if (s.throttle && !s.burning() && s.stage < auto) s.fireStage(); s.advance(1 / 60); for (const p of s.vessel.parts) maxHot = Math.max(maxHot, p.temp); };
const skip = t => { s.skipTo(t); let i = 0; while (s.warpTo !== null && i++ < 1e5) tick(); };
const burn = (hold, until, thr = 1) => { s.throttle = 0; s.setHold(hold); for (let i = 0; i < 60 * 12; i++) tick(); s.throttle = thr; let i = 0; while (!until() && !s.over && i++ < 60 * 400) tick(); s.throttle = 0; tick(); };
ascend(s); assert(s.inOrbit); log('orbit, dv ' + dv());
// Burn when Pim is the right angle ahead
let w = P.moonWindow(s); while (w.t - s.t < 40) { s.skipTo(w.t + 60); tick(); w = P.moonWindow(s); } skip(w.t - 25);
const hit = () => { const p = s.path(); return p[0].why === 'enter' ? p[1] : null; };
burn('forward', () => { const h = hit(); return (h && h.orbit.peri < 1.4e5) || s.path()[0].orbit.apo > P.moon.dist * 1.15; });
log(`after transfer burn: ${s.path().map(p => p.body.name + ':' + p.why)} pim peri ${hit() && km(hit().orbit.peri - 8e4)} dv ${dv()}`); assert(hit());
skip(s.path()[0].t1 + 1); let g = 0; while (s.body !== P.moon && g++ < 1e5) tick(); assert(s.body === P.moon);
let q = s.path()[0].orbit; log(`at Pim, low point ${km(q.peri - 8e4)} km dv ${dv()}`);
if (q.peri > 8.2e4) { skip(q.nextPeri(s.t) - 20); burn('back', () => { const o = s.path()[0].orbit; return o.apo < 2.5e5 || o.peri < 8e4; }); q = s.path()[0].orbit; log(`Pim orbit ${km(q.apo - 8e4)} x ${km(q.peri - 8e4)} dv ${dv()}`);
  if (q.peri > 8e4) { skip(q.nextApo(s.t) - 20); burn('back', () => s.path()[0].orbit.peri < 7.95e4); } }
// Land: fall, then slow so that speed is always stoppable
s.setHold('back'); g = 0;
while (!s.vessel.landed && !s.over && g++ < 60 * 20000) {
  const h = s.height, a = s.vessel.engines().reduce((t, e) => t + e.thrust, 0) / s.vessel.mass, gg = 1.6, v = s.speed;
  const need = v * v / (2 * Math.max(h - 15, 1)) + gg * Math.abs(s.climbRate) / Math.max(v, .1);
  if (h < 40) s.throttle = P.clamp((gg + (v - (0.8 + h * 0.12)) * 1.2) / a, 0, 1); else s.throttle = need > 0.75 * a ? 1 : 0;
  if (s.climbRate > 0) s.throttle = 0;
  if (process.env.DBG && g % 1200 === 0) log([h.toFixed(0), s.climbRate.toFixed(1), v.toFixed(1), s.throttle.toFixed(2), dv(), s.stage].join(' '));
  if (h > 5e3 && !s.forced && s.warp < 3) s.setWarp(3);
  tick();
}
log(`landed ${s.vessel.landed} over ${JSON.stringify(s.over)} dv ${dv()}, upright ${(P.wrap(s.vessel.angle - s.up) * 57.3).toFixed(0)}°`); assert(s.vessel.landed && !s.over);
const pimSave = s.save();
// Return: up, then burn along the path until it falls back into Loam's air
s.setHold('up'); s.throttle = 1; step(s, 4); s.setHold('steady');
g = 0; while (s.path()[0].orbit.apo < 9.5e4 && g++ < 1e4) { s.holdAngle = s.up - 1.1; tick(); } s.throttle = 0;
skip(s.path()[0].orbit.nextApo(s.t) - 15); s.setHold('steady'); s.throttle = 1; g = 0; while (s.path()[0].orbit.peri < 8.8e4 && s.burning() && g++ < 1e5) { s.holdAngle = s.up - Math.PI / 2; tick(); } s.throttle = 0; tick();
log(`back in Pim orbit dv ${dv()}`);
// Try each point round the orbit and leave when it drops furthest towards Loam
const T = s.path()[0].orbit.period;
let best = null; for (let k = 0; k < 60; k++) { const c = P.Sim.load(s.save()), t = s.t + 40 + T * k / 60, st = s.path()[0].orbit.state(t), sp = Math.hypot(st.vx, st.vy);
  for (let d = 100; d < 330; d += 10) { const z = { x: st.x, y: st.y, vx: st.vx * (1 + d / sp), vy: st.vy * (1 + d / sp) }, p = P.predict(P.moon, z, t); if (p[1] && p[1].orbit.peri < 3.2e5 && (!best || d < best.d)) best = { d, t }; } }
log('return burn ' + JSON.stringify(best)); assert(best);
skip(best.t - 13); burn('forward', () => { const p = s.path()[1]; return p && p.orbit.peri < 3.25e5; }); log(`leaving: ${s.path().map(p => p.body.name + ':' + p.why)} low ${km(s.path()[1].orbit.peri - 3e5)} dv ${dv()}`);
g = 0; while (s.body !== P.planet && g++ < 1e5) { if (s.warp < 6) s.setWarp(6); tick(); }
while (s.stage < 5) { s.fireStage(); step(s, 1); } s.setHold('back'); maxHot = 0;
g = 0; while (!s.vessel.landed && !s.over && g++ < 3e5) { const w = s.forced ? 2 : 6; if (s.warp < w) s.setWarp(w); tick(); }
log(`home ${s.body.name} landed ${s.vessel.landed} over ${JSON.stringify(s.over)} at ${(s.t / 3600).toFixed(1)} h, hottest ${maxHot.toFixed(0)} K`); assert(s.vessel.landed && !s.over && s.body === P.planet);
console.log('ok whole Pim mission'); module.exports = { pimSave };
