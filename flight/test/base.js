/* Rules of bases, with nothing drawn: who stands together, fuel, people, the landing spot, messages, saves. */
const { P, B, D, rockets, go, orbit, stand, tipOf } = require('./base-kit.js'), assert = require('assert');
const ok = m => console.log('ok ' + m), near = (a, b, e, m) => assert(Math.abs(a - b) <= e, `${m}: ${a} is not ${b}`), copy = o => JSON.parse(JSON.stringify(o));
const R = P.bodies.pim.radius, fuel = v => v.parts.reduce((n, p) => n + p.fuel, 0), drain = (v, k = 0) => { for (const p of v.parts) if (p.fuelMax) p.fuel *= k; v.balance(); };
/* The named rocket, just put down on a world at `at`, with its tanks at k. Pass the ships before it as `before`. */
function down(name, at, { before = null, world = 'pim', k = 1 } = {}) {
  const s = P.Sim.launch(D.fromDesign(rockets[name]), before), v = s.vessel, b = P.bodies[world]; orbit(s, world, 5, 5, at); s.setTarget(null);
  Object.assign(v, { x: 0, y: 0, vx: 0, vy: 0, angle: at }); v.stand(b, at, s.t); v.landed = false; v.x += 0.3 * Math.cos(s.up); v.y += 0.3 * Math.sin(s.up); if (k < 1) drain(v, k);
  s.changed(); for (let i = 0; i < 1200 && !v.landed; i++) s.advance(1 / 60); assert(v.landed && !s.over, name + ' did not come to rest'); return s;
}
const m = metres => 1 - metres / R; // metres to the right of the place where the others stand

{ // Who stands together
  const w = stand('room', 'pim', 1), s = down('maker', m(150), { before: w }), b = s.baseHere(); assert.strictEqual(b.ships, 2); assert.strictEqual(b.name, 'Dovecote'); assert.deepStrictEqual([b.people, b.rooms, b.makers, b.launches], [4, 1, 1, 2]);
  assert.deepStrictEqual(s.events.filter(e => e.type === 'settled').map(e => [e.name, e.launches]), [['Dovecote', 2]]);
  const far = down('maker', m(260), { before: w, k: 0.5 }); assert.strictEqual(far.baseHere().ships, 1); assert(!far.events.some(e => e.type === 'settled')); assert.strictEqual(far.fillTime, Infinity);
  const chain = down('wren', m(330), { before: s.leave() }); assert.strictEqual(chain.baseHere().ships, 3, 'a ship in the middle joins two'); assert.strictEqual(chain.baseHere().people, 5);
  assert.strictEqual(down('maker', m(150), { before: stand('room', 'rusk', 1) }).baseHere().ships, 1, 'a base spans two worlds');
  const home = new P.Sim(D.fromDesign(rockets.room)); assert.strictEqual(home.baseHere(), null); ok('ships within 200 m of each other are one base, never at home'); }
{ // Fuel is made while people are there, our ship first, then the nearest, and never more than fits
  const s = down('maker', m(40), { before: stand('room', 'pim', 1), k: 0 }), v = s.vessel, other = s.ships[0].v; drain(other, 0.5); const o0 = fuel(other), t = s.t; assert(fuel(v) < 30); s.events.length = 0;
  go(s, 100); near(fuel(v), 2 * (s.t - t), 30, 'fuel after 100 s'); assert.strictEqual(fuel(other), o0); near(s.brewed, fuel(v), 30, 'brewed'); go(s, 0.2); assert.strictEqual(s.events.filter(e => e.type === 'brewed').length, s.brewed >= 100 ? 1 : 0);
  const wait = s.fillTime, max = v.parts.reduce((n, p) => n + p.fuelMax, 0); near(wait, (max - fuel(v)) / 2, 1, 'time to fill'); s.skipTo(s.t + wait + 1); while (s.warpTo !== null) s.advance(1 / 60); near(fuel(v), max, 0.01, 'full'); assert.strictEqual(s.fillTime, 0);
  go(s, 60); near(fuel(v), max, 1e-6, 'over full'); assert(fuel(other) > o0 + 50, 'the neighbour gets the rest'); assert(v.mass > 0 && Math.abs(v.height(s.body, s.t)) < 0.05, 'the ship sinks or floats as it fills: ' + v.height(s.body, s.t));
  const near0 = v.parts.reduce((a, p) => a + p.dry + p.fuel, 0); near(v.mass, near0, 0.01, 'mass follows the fuel'); ok('fuel: 2 kg a second, ours first, then the neighbours'); }
{ // Without people nothing is made
  const s = down('maker', 1, { k: 0.2 }), f = fuel(s.vessel); go(s, 60); assert.strictEqual(fuel(s.vessel), f); assert(/needs people/.test(tipOf(s).say)); assert.strictEqual(tipOf(s).skip, undefined);
  const crew = down('wren', m(50), { before: s.leave(), k: 0.2 }), g = fuel(crew.vessel); go(crew, 50); near(fuel(crew.vessel) - g, 100, 3, 'a pod with a pilot counts'); assert.strictEqual(crew.baseHere().people, 1); ok('a Brewer needs people, and a pilot in a pod will do'); }
{ // A far step of time gives the same as many small ones, and time goes on for a base nobody looks at
  const w = down('maker', m(40), { before: stand('room', 'pim', 1), k: 0 }).leave(), a = P.Sim.launch(D.fromDesign(D.wren), w), b = P.Sim.launch(D.fromDesign(D.wren), w), of = s => s.ships.map(x => fuel(x.v)).reduce((p, q) => p + q);
  const f0 = of(a); a.throttle = b.throttle = 0; for (let i = 0; i < 600; i++) a.brew(1); b.brew(600); near(of(a), of(b), 1e-6, 'fuel in one step or many'); assert(of(a) > f0 + 1000); ok('time makes fuel at a base that nobody flies'); }
{ // Saves, and the world between flights
  const s = down('maker', m(40), { before: stand('room', 'pim', 1), k: 0.1 }); go(s, 30); const c = P.Sim.load(copy(s.save())); assert.strictEqual(c.brewed, s.brewed); go(s, 20); go(c, 20); near(fuel(c.vessel), fuel(s.vessel), 1e-6, 'fuel after loading'); assert.deepStrictEqual({ ...c.baseHere(), list: 0 }, { ...s.baseHere(), list: 0 });
  const w = copy(s.leave()), n = P.Sim.launch(D.fromDesign(rockets.maker), w); assert.strictEqual(n.ships.length, 2); assert(n.ships.every(x => x.v.landed && x.body.id === 'pim')); assert.strictEqual(n.nameOf(n.vessel), 'Woodpecker 2'); assert.strictEqual(new Set([n.vessel, ...n.ships.map(x => x.v)].flatMap(v => v.parts.map(p => p.id))).size, [n.vessel, ...n.ships.map(x => x.v)].flatMap(v => v.parts).length, 'part ids clash');
  const k = n.ships.findIndex(x => n.nameOf(x.v) === 'Woodpecker'); assert.strictEqual(n.flyShip(n.shipId(n.ships[k])), null); assert(n.vessel.landed); assert.strictEqual(n.body.id, 'pim'); assert.strictEqual(n.baseHere().ships, 2); near(n.vessel.x, s.vessel.x, 1e-6, 'x'); ok('saves and the next launch keep the base, and its ships can be flown again'); }
{ // Up and away with the fuel made there
  const s = down('maker', m(40), { before: stand('room', 'pim', 1), k: 0.3 }), v = s.vessel; s.skipTo(s.t + s.fillTime + 1); while (s.warpTo !== null) s.advance(1 / 60); const kg = s.brewed; assert(kg > 500);
  s.setHold('up'); s.throttle = 1; go(s, 20); assert(!v.landed && v.height(s.body, s.t) > 300, 'no lift-off'); assert.strictEqual(s.brewed, kg, 'what was brewed is remembered in flight'); assert.strictEqual(s.baseHere(), null); assert.strictEqual(s.company(s.ships[0].v).length, 1); ok('lifts off with the new fuel'); }
{ // The world we head for: aim for its base by itself, but only there, and only when nothing else was chosen
  const w = stand('room', 'pim', 2), s = orbit(P.Sim.launch(D.fromDesign(rockets.maker), w), 'pim', 20, 20, 0); s.arrived(); assert.strictEqual(s.nameOf(s.targetShip.v), 'Dovecote'); assert(s.site); assert.deepStrictEqual(s.events.map(e => e.type), ['aimed']); assert(/Down to Dovecote/.test(tipOf(s).head));
  const r = orbit(P.Sim.launch(D.fromDesign(rockets.maker), w), 'rusk', 60, 60, 0); r.arrived(); assert.strictEqual(r.target, null); const o = orbit(P.Sim.launch(D.fromDesign(rockets.maker), w), 'pim', 20, 20, 0); o.goal = 'osta'; o.arrived(); assert.strictEqual(o.target, null);
  const big = down('maker', m(40), { before: stand('room', 'pim', 1) }).leave(), two = stand('wren', 'pim', 3, big), q = orbit(P.Sim.launch(D.fromDesign(rockets.maker), two), 'pim', 20, 20, 0); q.arrived(); assert.strictEqual(q.nameOf(q.targetShip.v), 'Dovecote', 'the larger base wins'); ok('a ship that reaches its goal aims for the base there'); }
{ // The landing spot is free, on our side, and stays where it is
  let w = stand('room', 'pim', 1); for (let n = 0; n < 5; n++) {
    const s = orbit(P.Sim.launch(D.fromDesign(rockets.maker), w), 'pim', 20, 20, 0); s.arrived(); const a = s.spot, all = s.ships.map(x => x.v); for (const v of all) { const d = Math.abs(P.wrap(P.placeOf(P.moon, v.x, v.y, s.t) - a)) * R; assert(d > v.reach + s.vessel.reach + 10, `spot ${n} is ${d} m from a ship`); assert(d < 200); }
    if (!n) assert(a > 1, 'coming from the left it is on the left'); go(s, 5); assert.strictEqual(s.spot, a); near(P.Sim.load(copy(s.save())).spot, a, 1e-9, 'spot after loading'); w = stand('maker', 'pim', a, w); }
  const last = P.Sim.launch(D.fromDesign(D.wren), w); assert.strictEqual(last.baseOf(last.ships[0].v, P.bodies.pim).ships, 6); ok('six ships, each with room to land'); }
{ // Bumping into a ship that stands there
  const w = stand('room', 'pim', 1), s = P.Sim.launch(D.fromDesign(rockets.maker), w); orbit(s, 'pim', 5, 5, 1); s.setTarget(null); const u = s.ships[0].v, v = s.vessel, x0 = P.placeOf(P.moon, u.x, u.y, s.t) * P.moon.radius, out = -7, n = [Math.cos(1), Math.sin(1)], h = u.height(s.body, s.t);
  Object.assign(v, { x: u.x - n[1] * out + n[0] * 4, y: u.y + n[0] * out + n[1] * 4, vx: u.vx - n[1] * 3, vy: u.vy + n[0] * 3, angle: 1, spin: 0 }); s.changed(); s.setHold('up'); let hit = false; for (let i = 0; i < 60 * 12 && !hit; i++) { s.advance(1 / 60); hit = s.events.some(e => e.type === 'bump' || e.type === 'boom'); }
  assert(hit, 'they pass through each other'); near(P.placeOf(P.moon, u.x, u.y, s.t) * P.moon.radius, x0, 0.01, 'the ship that stands there was pushed'); near(u.height(s.body, s.t), h, 1e-3, 'it no longer stands on the ground'); go(s, 5); assert(isFinite(v.x)); assert(u.parts.length === 6, 'a slow bump broke it'); ok('a bump leaves the other ship standing'); }
{ // What the guide says on the ground
  const room = down('room', 1); assert(/Home for 4/.test(tipOf(room).say)); assert(/stays here/.test(tipOf(room).say)); const full = down('maker', m(40), { before: room.leave() }); full.skipTo(full.t + full.fillTime + 1); while (full.warpTo !== null) full.advance(1 / 60); assert(/tanks are full/.test(tipOf(full).say)); assert(/Press Z to lift off/.test(tipOf(full).say));
  const alone = down('wren', 2); assert(!B.guide(alone), 'an ordinary landing keeps its own words'); const miss = down('maker', m(900), { before: room.leave() }); miss.setTarget(miss.shipId(miss.ships[0])); assert(/make one base/.test(tipOf(miss).say)); assert.deepStrictEqual(tipOf(miss).now, [['Distance', '900 m']]); ok('the guide on the ground'); }
