/* A scripted pilot that uses only the controls a player has. */
const P = require('../src/physics.js');
const step = (sim, s) => { for (let t = 0; t < s; t += 1 / 60) sim.advance(1 / 60); };
const pitchFor = alt => alt < 600 ? 0 : Math.min(85, 80 * Math.pow((alt - 600) / 34000, 0.55)); // degrees from vertical
function ascend(sim, log = () => {}, target = 60e3, last = 3) { // last: the stage never to go past
  sim.throttle = 1; sim.fireStage();
  let maxQ = 0;
  for (let i = 0; i < 60 * 900 && !sim.over; i++) {
    const o = sim.path()[0].orbit, ap = o.apo - sim.body.radius;
    if (sim.throttle && !sim.burning() && sim.nextStage && sim.stage < last) { sim.fireStage(); log(`stage ${sim.stage} at ${(sim.alt / 1e3).toFixed(1)} km, ${sim.speed.toFixed(0)} m/s, t=${sim.t.toFixed(0)}`); }
    sim.setHold('steady'); sim.holdAngle = sim.up - pitchFor(sim.alt) * Math.PI / 180;
    maxQ = Math.max(maxQ, sim.vessel.q);
    if (ap > target) break;
    sim.advance(1 / 60);
  }
  sim.throttle = 0; log(`cutoff ${(sim.alt / 1e3).toFixed(1)} km, t=${sim.t.toFixed(0)}, maxQ ${(maxQ / 1e3).toFixed(1)} kPa`);
  while (sim.alt < 45e3 && !sim.over) step(sim, 1);
  circularise(sim, log, last);
}
function circularise(sim, log = () => {}, last = 3) {
  let o = sim.path()[0].orbit, ta = o.nextApo(sim.t);
  sim.setHold('forward');
  if (ta - sim.t > 30) { sim.skipTo(ta - 18); while (sim.warpTo !== null) step(sim, 0.1); }
  sim.hold = 'steady'; const side = -Math.PI / 2;
  sim.throttle = 1;
  for (let i = 0; i < 60 * 200 && !sim.over; i++) {
    o = sim.path()[0].orbit;
    if (sim.throttle && !sim.burning() && sim.nextStage && sim.stage < last) { sim.fireStage(); log(`stage ${sim.stage} during circularising`); }
    sim.holdAngle = sim.up + side + P.clamp(-sim.climbRate / 100, -0.3, 0.3);
    if (o.peri - sim.body.radius > 55e3 || o.apo - o.peri < 1500) break;
    sim.advance(1 / 60);
  }
  sim.throttle = 0; step(sim, 0.1);
}
module.exports = { ascend, circularise, step };
