/* Landings in every region of every world, by a pilot who picks the region and then only does what the guide says.
   node test/regions.js [landings per region] [first] [world] [region]. V=1 prints the instructions. */
const { P, D, rockets, orbit, land } = require('./base-kit.js'), { ROCKETS, fly } = require('./trip.js'), { step } = require('./pilot.js');
const runs = +process.argv[2] || 4, first = +process.argv[3] || 1, only = process.argv[4], one = process.argv[5], LATE = [0.3, 0.5, 1, 1.5]; let bad = 0;
// A lander that weighs almost half of what its engine lifts on Rusk, so it brakes over a long way
const leg = (id, side) => ({ id, type: 'leg-s', parent: 't', attach: 'side', side, offset: -1.2 }), HEAVY = { format: 'rocket-design', version: 1, name: 'Heavy', parts: [{ id: 'p', type: 'pod-s' }, { id: 'c', type: 'chute-s', parent: 'p', attach: 'top' }, { id: 'd', type: 'decoupler-s', parent: 'p', attach: 'bottom' }, { id: 't', type: 'tank-s4', parent: 'd', attach: 'bottom' }, { id: 'e', type: 'engine-s-vac', parent: 't', attach: 'bottom' }, leg('l', 'left'), leg('m', 'right')], stages: [['e'], ['d'], ['c']] };
/* From an orbit round Loam to the ground by parachute. */
function home(s) {
  fly(s, s => s.path()[0].orbit.peri < P.planet.radius + 27e3 && !s.burning()); s.skipTo(s.path()[0].t1 - 45); while (s.warpTo !== null) s.advance(1 / 60);
  while (s.nextStage) { s.fireStage(); step(s, 1); } s.setHold('back'); const n0 = s.vessel.parts.length; let n = 0, down = 0;
  while (!s.vessel.landed && !s.over && n++ < 2e5) { const w = s.forced ? 2 : 5; if (s.warp < w) s.setWarp(w); if (!s.vessel.touching) down = s.speed; s.advance(1 / 60); }
  return { ok: s.vessel.landed && !s.over, down, lost: n0 - s.vessel.parts.length, upright: true, tilt: 0, why: JSON.stringify(s.over) };
}
for (const world of only ? [only] : ['osta', 'pim', 'rusk', 'crumb', 'sleet']) for (const region of P.bodies[world].regions.filter(r => !one || r.id === one)) {
  const b = P.bodies[world], R = b.radius / 1e3, air = b.atmo ? b.atmo.top / 1e3 + 5 : 0; let seed = first * 7919, good = 0, hard = 0, lean = 0, min = 0, use = []; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647; rnd(); rnd();
  for (let i = 0; i < runs; i++) {
    const low = i % 4 === 2 && air ? air + 5 + rnd() * 8 : air + (0.1 + rnd() * 0.25) * R * (air ? 0.5 : 1), high = low + (i % 2 ? rnd() * R * 0.5 : 0), at = rnd() * 6.28, way = i % 4 === 3 ? 1 : -1;
    const s = orbit(new P.Sim(D.fromDesign(world === 'rusk' ? i % 3 === 2 ? HEAVY : ROCKETS.rusk : i % 3 === 2 && world !== 'osta' ? rockets.maker : D.wren)), world, low, high, at, way, i % 4 === 1 && world !== 'osta' ? 1 : 0); s.aim = region.id;
    const log = [], r = world === 'osta' ? home(s) : land(s, { late: LATE[i % 4], log: x => log.push(x) }), tilt = Math.abs(P.wrap(s.vessel.angle - s.up)) * 57.3, there = s.region.id === region.id, ok = r.ok && !r.lost && (world === 'osta' || tilt < 15) && there;
    if (process.env.V) console.log(log.join('\n'));
    if (ok) { good++; hard = Math.max(hard, r.down); lean = Math.max(lean, tilt); min = Math.max(min, r.real / 60 || 0); use.push(r.fuel || 0); }
    else { bad++; console.log(`FAILED ${region.name} ${i}: ${low.toFixed(0)} to ${high.toFixed(0)} km, way ${way}, landed in ${s.region.name}, tilt ${tilt.toFixed(0)}, ${JSON.stringify(r)}\n  ${log.slice(-9).join('\n  ')}`); }
  }
  console.log(`${good === runs ? 'ok ' : 'BAD'} ${world.padEnd(6)}${region.name.padEnd(17)}${good} of ${runs}, touching down at up to ${hard.toFixed(1)} m/s, tilt up to ${lean.toFixed(0)}°, at most ${min.toFixed(1)} min`);
}
if (bad) process.exit(1);
