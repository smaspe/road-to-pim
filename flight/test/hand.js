/* Landings by hand, without landing help, by a pilot who only does what the guide says: what a player can do, and what happens to one who does nothing.
   node test/hand.js [landings for each reaction time] [first] [world]. V=1 prints the instructions of those that went wrong. */
const { P, D, rockets, orbit, land } = require('./base-kit.js'), { ROCKETS } = require('./trip.js'), assert = require('assert');
const runs = +process.argv[2] || 3, first = +process.argv[3] || 1, only = process.argv[4], LATE = [0.2, 0.35, 0.5, 0.8]; let bad = 0;
function above(climb, side, high = 8, hold = 'up', body = P.moon) { // the last stage of Wren, a few metres over level ground
  const s = new P.Sim(D.fromDesign(D.wren)), v = s.vessel; v.landed = false; s.launched = true; s.body = body; while (s.stage < 3) s.fireStage();
  Object.assign(v, { x: 0, y: P.groundAt(body, 0, 1, s.t) + high, vx: side - body.spin * (body.radius + high), vy: climb, angle: Math.PI / 2, flew: true }); s.debris = []; s.events.length = 0; s.throttle = 0; s.setHold(hold); s.changed(); return s;
}
const down = (s, act = () => {}) => { const n = s.vessel.parts.length; for (let i = 0; i < 60 * 400 && !s.over && !s.vessel.landed; i++) { act(s); s.advance(1 / 60); } return { whole: !s.over && s.vessel.landed && s.vessel.parts.length === n, why: s.why, s }; };
if (!only) {
  assert(down(above(-3, 0)).whole && down(above(-8, 0)).whole && down(above(-3, 8)).whole); console.log('ok a gentle touch leaves everything whole, also at 8 m/s down or sideways');
  { const r = down(above(-14, 0)); assert(!r.whole && r.why.way === 'down' && /leg|engine/i.test(r.why.kind) && r.why.speed > r.why.takes); console.log(`ok 14 m/s down is too much: ${r.why.part}, ${r.why.speed.toFixed(1)} m/s of ${r.why.takes}`); }
  { const r = down(above(-3, 16)); assert(!r.whole && r.why.way === 'side'); console.log(`ok 16 m/s sideways is too much: ${r.why.part}, ${r.why.speed.toFixed(1)} m/s of ${r.why.takes}`); }
  { let on = false; const r = down(above(-60, 40, 2000, 'back'), s => { const b = P.braking(s); if (!on && b && s.t >= b.start) { on = true; s.throttle = 1; } }); assert(r.s.over && r.s.eased === undefined); console.log('ok braking in time and then doing nothing ends in a crash'); }
  { const s = above(-60, 0, 600, 'back'); s.throttle = 1; for (let i = 0; i < 60 * 12; i++) s.advance(1 / 60); assert(s.throttle === 1 && s.climbRate > 5); console.log('ok the engine keeps the power the pilot gave it'); }
  { const s = above(-60, 0, 600, 'back'); s.help = true; s.throttle = 1; assert(down(s).whole); console.log('ok with landing help the same ship lands itself'); }
  { const s = above(-3, 0, 6, 'back'); s.throttle = 0.5 * s.hover; while (!s.vessel.touching) s.advance(1 / 60); s.advance(1 / 60); assert.strictEqual(s.throttle, 0); s.throttle = 1; for (let i = 0; i < 60; i++) s.advance(1 / 60); assert(s.climbRate > 2, 'cannot lift off again'); console.log('ok touching the ground cuts the engine once, and it can be lit again'); }
  { const s = above(-3, 0), t = P.Sim.load(Object.assign(s.save(), { help: true })); assert(!s.help && t.help); console.log('ok a saved flight keeps the choice'); }
}
for (const world of only ? [only] : ['pim', 'rusk', 'crumb', 'sleet']) {
  let seed = first * 7919; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, b = P.bodies[world], R = b.radius / 1e3, air = b.atmo ? b.atmo.top / 1e3 + 5 : 0, hit = [], real = []; let good = 0; rnd();
  for (let i = 0; i < runs; i++) for (const late of LATE) {
    const low = air + (0.1 + rnd() * 0.25) * R * (air ? 0.5 : 1), log = [], s = orbit(new P.Sim(D.fromDesign(world === 'rusk' ? ROCKETS.rusk : i % 3 === 2 ? rockets.maker : D.wren)), world, low, low, rnd() * 6.28), r = land(s, { late, help: false, log: x => log.push(x), limit: 60 * 900 });
    if (r.ok && !r.lost && r.upright) { good++; hit.push(r.down); real.push(r.real / 60); } else { console.log(`FAILED ${world} ${i}, ${late} s late: ${JSON.stringify(r)} ${JSON.stringify(s.why)}`); if (process.env.V) console.log(log.slice(-12).join('\n')); }
  }
  const fine = good >= 0.9 * runs * LATE.length; if (!fine) bad++; // the slowest pilot may tip over now and then
  console.log(`${fine ? 'ok ' : 'BAD'} ${world}: ${good} of ${runs * LATE.length} landed by hand on easy ground, touching down at up to ${Math.max(...hit).toFixed(1)} m/s, at most ${Math.max(...real).toFixed(1)} min`);
}
if (bad) process.exit(1);
