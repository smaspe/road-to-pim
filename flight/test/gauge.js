/* The landing gauge: its forecast against what the flight then does, and its words against the guide's. */
const assert = require('assert'), P = require('../src/physics.js'), D = require('../src/design.js');
function falling(body, height, right, climb, stage, hold = 'steady') {
  const s = new P.Sim(D.fromDesign(D.wren)), v = s.vessel; v.landed = false; s.launched = true; s.body = body; while (s.stage < stage) s.fireStage();
  Object.assign(v, { x: 0, y: P.groundAt(body, 0, 1, s.t) + height, vx: right - body.spin * body.radius, vy: climb, angle: Math.PI / 2, flew: true }); s.debris = []; s.throttle = 0; s.hold = hold; s.changed(); return s;
}
function check(name, s, words, power = 0) {
  s.throttle = power; const a = P.approach(s), t0 = s.t; let last = 0;
  assert(a, name + ': no forecast'); assert.strictEqual(a.words, words, name);
  while (!s.over && !s.vessel.touching && !s.vessel.landed && s.t - t0 < 500) { last = -s.climbRate; s.run(1 / 60); if (a.stop !== undefined && s.climbRate > -0.3) break; }
  const t = s.t - t0; assert(Math.abs(t - a.t) < 1 + 0.04 * t, `${name}: said ${a.t} s, was ${t}`);
  if (a.stop !== undefined) assert(Math.abs(a.stop - s.height) < 0.05 * a.height, `${name}: said it stops at ${a.stop}`);
  else assert(Math.abs(a.speed - last) < 1 + 0.05 * last, `${name}: said ${a.speed} m/s, was ${last}`);
  console.log('ok', name.padEnd(28), a.words.padEnd(18), `${a.t.toFixed(1)} s ahead, really ${t.toFixed(1)} s`);
}
const { moon, planet } = P;
check('Pim, high and slow', falling(moon, 800, 20, -5, 3), 'Room to brake');
check('Pim, fast sideways', falling(moon, 8000, 350, -60, 3), 'Room to brake');
check('Pim, too late', falling(moon, 300, 0, -80, 3), 'Brake now');
check('Pim, full power', falling(moon, 800, 0, -60, 3, 'back'), 'Braking well', 1);
check('Pim, a little power', falling(moon, 800, 0, -40, 3, 'back'), 'Soft landing', 0.2);
check('Loam, parachute armed', falling(planet, 2000, 0, -80, 5), 'Soft landing');
check('Loam, parachute folded', falling(planet, 3000, 0, -80, 4), 'Open chute');
{ const s = falling(planet, 2000, 0, -80, 5); s.run(40); check('Loam, parachute open', s, 'Soft landing'); }
// On the way down the colour only gets worse until the pilot acts, and is red before it is too late to stop.
for (const [h, right, climb] of [[3000, 100, -30], [900, 10, -10], [300, 5, -5]]) {
  const s = falling(moon, h, right, climb, 3, 'back'), seen = [];
  while (!s.over && seen.at(-1) !== 'bad') { const a = P.approach(s); if (a && a.level !== seen.at(-1)) seen.push(a.level); s.run(0.1); }
  s.run(1); s.throttle = 1; while (!s.over && s.climbRate < -1) s.run(0.1);
  assert(!s.over, `from ${h} m: red came too late to stop`); assert(/^(good,)?warn,bad$/.test(seen.join()), seen.join());
  console.log(`ok from ${h} m: ${seen.join(', ')}, and full power a second after red still stops ${s.height.toFixed(0)} m up`);
}
{ const s = falling(planet, 500, 0, 40, 1); assert.strictEqual(P.approach(s), null); console.log('ok nothing shown while climbing'); }
