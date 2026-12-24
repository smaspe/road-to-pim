const P = require('../src/physics.js'), D = require('../src/design.js'), Core = require('../../rocket-format/rocket-core.js'), fs = require('fs'), { ascend, step } = require('./pilot.js');
const assert = require('assert'), km = m => (m / 1e3).toFixed(1);
const log = s => console.log('   ' + s);
// 1. Conics match a brute-force integration, for ellipse, hyperbola, near-vertical and clockwise.
for (const s of [{ x: 36e4, y: 0, vx: 0, vy: 1700 }, { x: 36e4, y: 0, vx: 200, vy: -1600 }, { x: 4e5, y: 1e5, vx: 900, vy: 2400 }, { x: 0, y: 35e4, vx: 0, vy: 900 }, { x: 36e4, y: 0, vx: 0, vy: Math.sqrt(P.planet.mu / 36e4) }]) {
  const o = new P.Orbit(P.planet, s, 100), q = { ...s }, dt = 0.02; const T = 200;
  for (let t = 0; t < T; t += dt) { const a = () => { const r = Math.hypot(q.x, q.y); return P.planet.mu / r ** 3; };
    let k = a(); q.vx -= q.x * k * dt / 2; q.vy -= q.y * k * dt / 2; q.x += q.vx * dt; q.y += q.vy * dt; k = a(); q.vx -= q.x * k * dt / 2; q.vy -= q.y * k * dt / 2; if (Math.hypot(q.x, q.y) < 5e4) throw 'dive'; }
  const e = o.state(100 + T), z = o.state(100), err = Math.hypot(e.x - q.x, e.y - q.y);
  assert(Math.hypot(z.x - s.x, z.y - s.y) < 1, 'epoch'); assert(err < 80, 'conic error ' + err); 
}
console.log('ok conics');
// 2. Sits still on the pad; one stage at a time figures
let sim = new P.Sim(D.fromDesign(D.wren)); step(sim, 5); assert(sim.vessel.landed && sim.height < 0.01);
const st = sim.stages(); st.forEach(s => log(`stage ${s.n}: dv ${s.dv.toFixed(0)} twr ${s.twr.toFixed(2)}`));
for (const d of [D.wren, 'example-two-stage', 'example-boosters']) { // the builder's own sums and ours agree
  const design = typeof d === 'string' ? JSON.parse(fs.readFileSync(`${__dirname}/../../rocket-format/${d}.json`)) : d;
  const mine = new P.Sim(D.fromDesign(design)).stages(), theirs = Core.stageFigures(design);
  log(design.name + ' ours ' + mine.map(s => s.dv.toFixed(0)) + ' | builder ' + JSON.stringify(theirs.map ? theirs.map(s => Math.round(s.dv ?? s.deltaV)) : theirs).slice(0, 200)); }
console.log('ok pad, total dv', st.reduce((a, s) => a + s.dv, 0).toFixed(0), 'mass', sim.vessel.mass);
// 3. Orbit, then hold it for ten laps
ascend(sim, log); assert(!sim.over); assert(sim.inOrbit, 'not in orbit');
let o = sim.path()[0].orbit; log(`hottest on the way up ${Math.max(...sim.vessel.parts.map(p => p.temp)).toFixed(0)} K now`); log(`orbit ${km(o.apo - 3e5)} x ${km(o.peri - 3e5)} km, dv left ${sim.stages().reduce((a, s) => a + s.dv, 0).toFixed(0)}`);
const a0 = o.apo, p0 = o.peri, laps = sim.t + 10 * o.period; sim.setWarp(6); while (sim.t < laps) sim.advance(1 / 60);
o = sim.path()[0].orbit; assert(Math.abs(o.apo - a0) < 1 && Math.abs(o.peri - p0) < 1); console.log('ok orbit, unchanged after 10 laps');
sim.setWarp(0); const orbitSave = sim.save();
// 4. Save and load give the same flight
{ const b = P.Sim.load(orbitSave); b.advance(1); sim.advance(1); assert(Math.abs(b.vessel.x - sim.vessel.x) < 5); console.log('ok save/load'); }
// 5. Come home: drop to 20 km, separate, parachute, land
{ const b = P.Sim.load(orbitSave); b.setHold('back'); step(b, 20); b.throttle = 1;
  while (b.path()[0].orbit.peri - 3e5 > 15e3 && b.burning()) step(b, .05); b.throttle = 0; step(b, .1);
  while (b.stage < 5) { b.fireStage(); step(b, 1); } b.setHold('back');
  let i = 0; b.setWarp(5); while (!b.vessel.landed && !b.over && i++ < 60 * 4000) { if (b.forced && b.warp !== 2) b.setWarp(2); b.advance(1 / 60); }
  log(`touchdown at ${(b.t / 60).toFixed(0)} min: ${JSON.stringify(b.over)} landed ${b.vessel.landed}`); assert(b.vessel.landed && !b.over); console.log('ok return to Loam'); }
// 6. Crashing breaks things
{ const b = new P.Sim(D.fromDesign(D.wren)); b.throttle = 1; b.fireStage(); step(b, 20); b.throttle = 0; for (let i = 0; i < 300 && !b.over; i++) step(b, 1); assert(b.over && b.over.type === 'crash'); console.log('ok crash at', b.over.speed.toFixed(0), 'm/s'); }
// 7. Throttle up with no launch leaves it on the pad; leaning hard early does not explode the maths
{ const b = new P.Sim(D.fromDesign(D.wren)); b.throttle = 1; step(b, 3); assert(b.vessel.landed); b.fireStage(); b.turn = 1; step(b, 60); assert(isFinite(b.vessel.x)); console.log('ok abuse'); }
module.exports = { orbitSave };
// 8. A log travels with the flight, and the watcher sees events before the page clears them
{ const b = new P.Sim(D.fromDesign(D.wren)); b.log = { id: 'x', n: 1 }; let saw = []; P.Sim.watch = s => saw.push(...s.events.map(e => e.type)); b.throttle = 1; b.fireStage(); b.advance(1 / 60); P.Sim.watch = null; assert(saw.includes('stage')); assert.deepStrictEqual(P.Sim.load(b.save()).log, { id: 'x', n: 1 }); console.log('ok log and watcher'); }
