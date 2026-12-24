/* A whole base from the pad, flown by scripted pilots: a room, a fuel maker beside it, then a crew that fills up there and comes home.
   node base-launch.js [world] prints each new instruction with V=1. */
const { P, B, D, G, rockets, travel, go } = require('./base-kit.js'), { fly, ROCKETS, dv } = require('./trip.js'), assert = require('assert');
const goal = process.argv[2] || 'pim', log = process.env.V ? console.log : () => {}; rockets.crew = goal === 'pim' ? D.wren : ROCKETS.rusk; let world = null, n = 0;
for (const name of goal === 'pim' ? ['room', 'maker', 'crew'] : ['maker', 'room', 'crew']) {
  const s = P.Sim.launch(D.fromDesign(rockets[name]), world), r = travel(s, goal, { log }), b = s.baseHere(); assert(r.ok && r.upright && !r.lost, `${name}: ${JSON.stringify(r)}`);
  console.log(`${name} landed on ${s.body.name}, ${dv(s)} m/s left, ${(s.t / 3600).toFixed(1)} h in. ${b.ships} at ${b.name}, ${b.people} people`); assert.strictEqual(b.ships, ++n);
  if (name !== 'crew') { world = JSON.parse(JSON.stringify(s.leave())); continue; }
  const had = dv(s); s.skipTo(s.t + s.fillTime + 1); while (s.warpTo !== null) s.advance(1 / 60); assert(dv(s) > had + 200); console.log(`filled up: ${had} to ${dv(s)} m/s, ${s.brewed.toFixed(0)} kg`);
  s.goal = 'osta'; fly(s, s => s.body.id === 'osta' && s.path()[0].orbit.peri < 3.45e5 && !s.burning()); assert(!s.over && s.body.id === 'osta', 'the crew is not on the way home'); assert.strictEqual(s.ships.length, 2); console.log('ok crew on the way home');
}
