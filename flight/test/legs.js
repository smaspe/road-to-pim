/* Landing on Rusk with an engine as low as the legs, and leaving again after a landing under parachutes. */
const P = require('../src/physics.js'), D = require('../src/design.js'), G = require('../src/guide.js'), C = require('../../career/career-core.js'), { fly } = require('./trip.js'), assert = require('assert');
const rusk = P.bodies.rusk, R = rusk.radius;
function over(design, stages, high) { // on the way down to Rusk, with the first stages gone
  const s = new P.Sim(D.fromDesign(design)), v = s.vessel; v.landed = false; s.launched = true; s.body = rusk; while (s.stage < stages) s.fireStage(); s.debris = []; s.throttle = 0; s.maxAlt = 4e6;
  Object.assign(v, { x: 0, y: R + high, vx: 60, vy: -40, angle: Math.PI / 2 }); s.setHold('back'); s.goal = 'rusk'; s.changed(); return s;
}
for (const leg of ['leg-s', 'leg-m']) {
  const s = over(C.build('Kiln', ['pod-s', 'chute-s^', 'decoupler-s', 'tank-s4', 'engine-s-atom', 'decoupler-s', 'adapter', 'tank-m1', 'tank-m1', 'engine-m'], [[leg, 3, 'low'], ['fin-m', 8, 'low']]), 2, 4000), n = s.vessel.parts.length;
  let fast = 0; fly(s, s => { fast = s.vessel.touching ? fast : -s.climbRate; return s.vessel.landed; }); assert(s.vessel.landed && s.vessel.parts.length === n, leg + ': lost a part'); console.log(`ok ${leg}, touched down at ${fast.toFixed(1)} m/s, takes ${P.standsOn(s)}`);
}
{
  const s = over(C.build('Folding', ['pod-s', 'chute-s^', 'tank-s4', 'engine-s-vac'], [['leg-s', 2, 'low']]), 1, 6000); const chute = s.vessel.parts.find(p => p.chute); while (!chute.armed && s.nextStage) s.fireStage();
  fly(s, s => s.vessel.landed); assert(s.vessel.landed && !s.over, 'no landing'); assert(chute.folded && !chute.open, 'still open on the ground');
  s.goal = 'osta'; fly(s, s => s.inOrbit); assert(s.inOrbit, 'no orbit'); assert(!chute.open, 'opened on the way up'); console.log('ok parachute folded for lift-off, orbit with', Math.round(s.stages().reduce((a, x) => a + x.dv, 0)), 'm/s left');
  { const k = (R + 6000) / Math.hypot(s.vessel.x, s.vessel.y); Object.assign(s.vessel, { x: s.vessel.x * k, y: s.vessel.y * k, vx: 0, vy: 0 }); s.setWarp(0); s.changed(); } while (!s.vessel.landed && s.alt > 100 && !s.over) s.advance(1 / 60); assert(chute.open > 0, 'did not open on the next fall'); console.log('ok opens again on the next fall');
}
