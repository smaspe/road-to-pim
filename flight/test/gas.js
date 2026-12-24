/* A world without ground: what falls in is crushed, nothing lands, and the guide says how to stay out. node test/gas.js */
const P = require('../src/physics.js'), D = require('../src/design.js'), G = require('../src/guide.js'), { ROCKETS } = require('./trip.js'), assert = require('assert');
const orla = P.bodies.orla;
function at(alt, across, stages = 3) {
  const s = new P.Sim(D.fromDesign(ROCKETS.rusk)), v = s.vessel; v.landed = false; s.launched = true; s.body = orla; while (s.stage < stages) s.fireStage(); s.debris = []; s.throttle = 0; s.maxAlt = 1e6; s.goal = 'orla';
  Object.assign(v, { x: 0, y: orla.radius + alt, vx: across, vy: 0, angle: Math.PI / 2 }); s.changed(); return s;
}
{ // a pod under its parachute sinks slowly, and is crushed at the bottom
  const s = at(30e3, 100, 5); let n = 0; assert(P.thick(orla)); while (!s.over && n++ < 60 * 4000) { assert(!s.vessel.landed); assert.equal(P.approach(s), null); s.advance(1 / 60); }
  assert.equal(s.over.type, 'crush'); assert.equal(s.over.body, 'Orla'); console.log(`ok crushed after ${(n / 3600).toFixed(0)} min, at ${s.over.speed.toFixed(0)} m/s`);
}
{ const s = at(60e3, 1500), t = G.next(s); assert(/air/.test(t.head) && /climb out/.test(t.say), JSON.stringify(t)); console.log('ok warned in the air'); }
{ const s = at(4e6, 900), t = G.next(s); assert(t && /air|orbit/.test(t.head) && !/land/i.test(t.say), JSON.stringify(t)); console.log('ok', t.head, '|', t.say); }
{ const s = at(132e3, Math.sqrt(orla.mu / (orla.radius + 132e3))), t = G.next(s); assert(/no ground/.test(t.say)); console.log('ok nothing to land on'); }
