/* Many landings beside a ship on Pim, Rusk and Crumb, flown by a pilot who only does what the guide says: node base-land.js [runs per world] [first] [world] */
const { P, B, D, rockets, stand, orbit, land } = require('./base-kit.js');
const runs = +process.argv[2] || 12, first = +process.argv[3] || 1, only = process.argv[4], LATE = [0.3, 0.5, 1, 1.5], NAMES = ['maker', 'wren', 'room'];
let bad = 0, seed = first; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
for (const world of only ? [only] : ['pim', 'rusk', 'crumb']) {
  const body = P.bodies[world], R = body.radius / 1e3, air = body.atmo ? 35 : 0, high = world === 'crumb' ? 0.8 : 2, miss = [], hit = []; seed = first;
  for (let i = 0; i < runs; i++) {
    const low = air + (0.06 + rnd() * 0.4) * R, top = low + (rnd() < 0.5 ? 0 : rnd() * high * R), at = rnd() * 6.28, site = P.levelNear(body, rnd() * 6.28, 3, 5e3), /* where a ship would stand */ name = NAMES[i % 3], late = LATE[i % 4], way = i % 5 ? -1 : 1;
    const s = orbit(P.Sim.launch(D.fromDesign(rockets[name]), stand('room', world, site)), world, low, top, at, way); s.arrived();
    if (name === 'room') { for (const p of s.vessel.parts) if (p.fuelMax) p.fuel *= 0.4; s.vessel.balance(); } // as it is after the trip
    const log = [], r = land(s, { late, log: x => log.push(x) }), d = Math.abs(B.along(s.body, s.vessel, s.ships[0].v)), ok = r.ok && !r.lost && r.upright && d < 200 && s.baseHere().ships === 2;
    if (ok) { miss.push(d); hit.push(r.down); } else { bad++; console.log(`FAILED ${world} ${i}: ${name}, ${low.toFixed(0)} to ${top.toFixed(0)} km, ${late} s late, way ${way}: ${JSON.stringify(r)}, ${d.toFixed(0)} m off\n${log.slice(-12).join('\n')}`); }
  }
  const mid = a => a.sort((x, y) => x - y)[a.length >> 1] ?? NaN; console.log(`${world}: ${miss.length} of ${runs} landed in the base, usually ${mid(miss).toFixed(0)} m from the other ship and at most ${Math.max(...miss).toFixed(0)} m, touching down at ${mid(hit).toFixed(1)} m/s, at most ${Math.max(...hit).toFixed(1)}`);
}
if (bad) { console.log(bad + ' failed'); process.exit(1); }
