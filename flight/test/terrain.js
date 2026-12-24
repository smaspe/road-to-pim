/* The ground itself: its shape, its regions, standing and falling on it, and flights saved before there was any. */
const P = require('../src/physics.js'), D = require('../src/design.js'), Terrain = require('../src/terrain.js'), assert = require('assert');
const ok = m => console.log('ok ' + m), DEG = Math.PI / 180, dir = clockwise => Math.PI / 2 - clockwise * DEG, worlds = Object.values(P.bodies).filter(b => b.land), long = r => ((r.to - r.from) % 360 + 360) % 360 || 360;
/* A lander, let go just above the ground. */
function lander(b, a, high = 0.3, speed = 0) {
  const s = new P.Sim(D.fromDesign(D.wren)), v = s.vessel; while (s.stage < 3) s.fireStage(); Object.assign(s, { launched: true, body: b, goal: b.id, debris: [], throttle: 0, maxAlt: 4e6 });
  v.stand(b, a, s.t); v.landed = false; v.x += high * Math.cos(a); v.y += high * Math.sin(a); v.vx -= speed * Math.cos(a); v.vy -= speed * Math.sin(a); s.setHold('off'); s.changed(); return s;
}
const settle = (s, most) => { let n = 0; while (!s.vessel.landed && !s.over && n++ < most * 60) s.advance(1 / 60); return s; };
/* The first place in a region with a slope between lo and hi. */
const find = (b, id, lo, hi) => { const r = b.regions.find(q => q.id === id); for (let d = r.from + 0.15 * long(r); d < r.from + 0.85 * long(r); d += 0.002) { const a = dir(d); if ([-3, 0, 3].every(m => { const t = Math.abs(P.slopeAt(b, a + m / b.radius, 3)); return t > lo && t < hi; })) return a; } throw new Error('no such slope'); };

{ const ids = worlds.flatMap(b => b.regions.map(r => r.id)); assert.strictEqual(new Set(ids).size, ids.length, 'an id is used twice');
  for (const b of worlds) for (const r of b.regions) { assert(r.name && [0, 1, 2].includes(r.hard)); assert.strictEqual(P.regionAt(b, dir(r.from + long(r) / 2)).id, r.id); }
  for (const b of worlds) { const easy = b.regions.filter(r => !r.hard).reduce((n, r) => n + long(r), 0); assert(easy >= 90, `${b.name} has only ${easy} degrees of easy ground`); } ok(`${ids.length} regions, each where it says`); }
for (const b of worlds) { // Never below 0 or above the peak, no gaps, not even where two regions meet
  let top = 0; const n = 2e5; for (let i = 0; i < n; i++) { const h = P.heightAt(b, i / n * 2 * Math.PI); assert(h >= 0 && h <= b.peak, `${b.name}: ${h}`); top = Math.max(top, h); }
  for (const r of b.regions) for (let m = -2000; m < 2000; m++) { const a = dir(r.from) + m / b.radius, d = Math.abs(P.heightAt(b, a) - P.heightAt(b, a + 1 / b.radius)); assert(d < 3, `a step of ${d} m at the edge of ${r.name}`); }
  const share = r => { let k = 0; for (let i = 0; i < 4000; i++) k += P.tiltAt(b, dir(r.from + long(r) * (i + 0.5) / 4000), 2) < P.LEVEL; return k / 4000; }, parts = b.regions.map(r => [r, share(r)]);
  for (const [r, k] of parts) assert(k > [0.8, 0.4, 0.15][r.hard], `${r.name} is level over only ${(k * 100).toFixed(0)}%`);
  ok(`${b.name}: up to ${top.toFixed(0)} m. Level enough to stand on: ${parts.map(([r, k]) => `${r.name} ${(k * 100).toFixed(0)}%`).join(', ')}`);
}
{ const b = P.planet; for (let m = -1200; m <= 1200; m += 5) assert(P.heightAt(b, Math.PI / 2 + m / b.radius) < 1e-6); ok('the launch site is level for 1,200 m either way'); }
{ const spec = { seed: 5, regions: [{ id: 'a', name: 'A', kind: 'mountains', from: 0 }] }, one = Terrain.make(5e4, spec), two = Terrain.make(5e4, spec); for (let i = 0; i < 100; i++) assert.strictEqual(one.height(i), two.height(i)); assert.throws(() => Terrain.make(1, { seed: 1, regions: [{ kind: 'cheese' }] })); ok('the same seed gives the same ground'); }
{ // When a path meets the ground, against taking tiny steps along it
  const b = P.moon; let worst = 0; for (let i = 0; i < 24; i++) { const a = i / 24 * 6.28, r = b.radius + 6e3, sp = Math.sqrt(b.mu / r) * 0.96, o = new P.Orbit(b, { x: r * Math.cos(a), y: r * Math.sin(a), vx: sp * Math.sin(a), vy: -sp * Math.cos(a) }, 0), t = P.touch(o, 0); let q = 0; const clear = t => { const s = o.state(t); return Math.hypot(s.x, s.y) - P.groundAt(b, s.x, s.y, t); }; while (clear(q) > 0 && q < 5000) q += 0.02; worst = Math.max(worst, Math.abs(q - t)); assert(Math.abs(q - t) < 1, `${t} is not ${q}`); }
  for (const b of worlds.filter(b => !b.atmo)) for (let i = 0; i < 4000; i++) { // paths that dip well below the ground always end on it
    const a = i * 2.4, r = b.radius + b.peak * (1.2 + i % 7), t = 4e6 + i * 997.13, low = b.radius * (0.7 + i % 5 * 0.06), sp = Math.sqrt(2 * b.mu * low / (r * (r + low))) * (i % 2 ? 1 : -1), o = new P.Orbit(b, { x: r * Math.cos(a), y: r * Math.sin(a), vx: -sp * Math.sin(a), vy: sp * Math.cos(a) }, t);
    assert(P.touch(o, t + 1) < t + o.period && P.touch(o, t + 1, 50) < t + o.period, `a path on ${b.name} passes through the ground (${i})`);
  }
  { const t = 4320564.21131657, o = new P.Orbit(P.bodies.crumb, { x: -18773.645265378083, y: 3335.625857445234, vx: -9.242625387930632, vy: -30.431793991968064 }, t); assert(P.touch(o, t) < t + 1500, 'rounding took a path past its way down'); }
  ok(`a path's end on the ground is right to ${worst.toFixed(2)} s`); }
{ // Standing, sliding, falling over
  const b = P.moon, tilt = s => Math.abs(P.wrap(s.vessel.angle - s.up)) / DEG, soft = settle(lander(b, find(b, 'teeth', 0.1, 0.13)), 30); assert(soft.vessel.landed && soft.vessel.parts.length === 7 && tilt(soft) < 10, 'fell over on 7 degrees'); assert(Math.abs(soft.height) < 0.1, 'it floats or sinks');
  const at = soft.place; soft.setWarp(5); for (let i = 0; i < 600; i++) soft.advance(1 / 60); assert(Math.abs(P.wrap(soft.place - at)) * b.radius < 0.01, 'it slides while time runs fast');
  const steep = settle(lander(b, find(b, 'teeth', 0.4, 0.5), 10, 3), 90); assert(steep.vessel.landed || steep.over, 'never comes to rest'); assert(tilt(steep) > 40, `still upright on 25 degrees: ${tilt(steep)}`); ok('stands on 7 degrees, falls over on 25'); }
{ // The level place looked for on one landing is no use on the next
  const b = P.moon, down = id => find(b, id, 0.3, 0.5), s = lander(b, down('teeth'), 60), v = s.vessel, off = a => { v.x = (b.radius + P.heightAt(b, a) + 60) * Math.cos(a); v.y = (b.radius + P.heightAt(b, a) + 60) * Math.sin(a); v.angle = a; s.changed(); };
  s.setHold('back'); s.throttle = s.eased = 0.3; assert(!s.sideStep, 'moves by itself without landing help'); s.help = true; assert(s.sideStep, 'does not move over to level ground'); v.landed = true; assert.strictEqual(s.sideStep, null); v.landed = false;
  off(down('bowls')); const l = s.sideStep; assert(l && Math.abs(l.off) <= 1010, `sets off for a place ${l && l.off} m away`); ok('every landing looks for its own level place'); }
{ // Flying into a mountain
  const b = P.moon, s = lander(b, find(b, 'teeth', 0.4, 0.6), 400), v = s.vessel, side = Math.sign(P.slopeAt(b, s.up, 3)); v.vx = Math.sin(s.up) * 300 * side; v.vy = -Math.cos(s.up) * 300 * side; s.changed(); const e = s.path()[0]; assert.strictEqual(e.why, 'ground'); assert(P.approach(s) || s.climbRate > -0.5); settle(s, 120); assert(s.over, 'flew through the mountain'); ok('a mountain in the way is hit'); }
{ // A flight saved before there was terrain stood at the height of the mean surface
  const s = settle(lander(P.moon, dir(200)), 30), d = JSON.parse(JSON.stringify(s.save())), low = d.vessel || d; const v = s.vessel, k = P.moon.radius / Math.hypot(v.x, v.y); const text = JSON.stringify(d).replace(JSON.stringify(v.x), JSON.stringify(v.x * k)).replace(JSON.stringify(v.y), JSON.stringify(v.y * k)); assert(low); const c = P.Sim.load(JSON.parse(text)); assert(c.vessel.landed); assert(Math.abs(c.vessel.height(P.moon, c.t)) < 0.1, 'an old save is inside the ground: ' + c.vessel.height(P.moon, c.t)); c.aim = 'teeth'; assert.strictEqual(P.Sim.load(JSON.parse(JSON.stringify(c.save()))).aim, 'teeth'); ok('old saves stand on the new ground, and the chosen region is saved'); }
