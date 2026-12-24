/* Rules of the crew, with nothing drawn: who sits where, moving between ships, who can fly, saves. */
const { P, D, K, R, Crew, rockets, station, ferry, stand, orbit, inOrbit, go, copy, with_, dock, parked } = require('./crew-kit.js'), assert = require('assert');
const ok = m => console.log('ok ' + m), names = l => l.map(c => c.name), all = s => [s.vessel, ...s.ships.map(x => x.v)].flatMap(Crew.aboard), home = JSON.parse(require('fs').readFileSync(__dirname + '/../../rocket-format/example-home.json', 'utf8'));
const cabin = (s, name, n = 0) => s.quarters().find(q => q.name === name).parts[n], room = s => cabin(s, 'Aviary');
/* Nobody is lost, copied, or in two places, and no seat holds two. */
const count = (s, n, m) => { const l = names(all(s)); assert.strictEqual(l.length, n, `${m}: ${l.join()}`); assert.strictEqual(new Set(l).size, n, `${m}: a name twice, ${l.join()}`); for (const v of [s.vessel, ...s.ships.map(x => x.v)]) for (const p of Crew.cabins(v)) assert(p.crew.length <= p.seats, m); };
/* Ship `design` standing `m` metres along the ground from the one put there by stand(name, 'pim', 1). */
const beside = (design, m, w, empty) => { const s = P.Sim.launch(D.fromDesign(design), w), b = P.bodies.pim, at = 1 + m / b.radius; orbit(s, 'pim', 5, 5, at); Object.assign(s.vessel, { x: 0, y: 0, vx: 0, vy: 0, landed: true, flew: false }); s.vessel.stand(b, at, s.t); s.setTarget(null); s.changed(); s.events.length = 0; if (empty) for (const p of Crew.cabins(s.vessel)) p.crew = []; return s; };

{ const s = P.Sim.launch(D.fromDesign(home)); assert.strictEqual(room(s).seats, 4); assert.strictEqual(room(s).crew.length, 2); assert(!s.adrift); assert.match(s.seated, /strapped/);
  const w = parked(home), f = P.Sim.launch(D.fromDesign(ferry), w); count(f, 3, 'two launches'); const g = P.Sim.launch(D.fromDesign(ferry), f.ships.length ? inOrbit(f, 9e4, 9e4, 2, -1, 9).leave() : w); count(g, 4, 'three launches');
  let many = null; for (let i = 0; i < 14; i++) many = inOrbit(P.Sim.launch(D.fromDesign(rockets.room), many), 1e5 + i * 1e3, 1.02e5 + i * 1e3, i / 3, -1, 9).leave(); count(P.Sim.launch(D.fromDesign(ferry), many), 57, 'more people than names');
  assert(Crew.NAMES.every(n => n.length <= 7)); assert.strictEqual(new Set(Crew.NAMES).size, Crew.NAMES.length); ok('everybody has a seat and a name of their own'); }

{ // Docked: free seats, full seats, changing places
  const s = dock(ferry, parked(home)), pod = cabin(s, 'Puffin'), ada = pod.crew[0], r = room(s), [x, y] = r.crew; count(s, 3, 'docked');
  assert.deepStrictEqual(s.quarters().map(q => [q.name, q.ours, q.aboard]), [['Puffin', true, true], ['Aviary', false, true]]); assert.strictEqual(s.seated, null);
  assert.strictEqual(s.sendTo(x, pod), 'Every seat there is taken.'); assert.strictEqual(s.swap(x, ada), null); assert.deepStrictEqual(names(pod.crew), [x.name]); assert.deepStrictEqual(names(r.crew), [ada.name, y.name]);
  assert.deepStrictEqual(s.events.splice(0).map(e => [e.type, e.who, e.name, e.walk]), [['moved', x.name, 'Aviary', null], ['moved', ada.name, 'Puffin', null]].map(e => [e[0], e[1], e[1] === x.name ? 'Puffin' : 'Aviary', null]));
  assert.strictEqual(s.sendTo(x, r), null); assert.strictEqual(pod.crew.length, 0); assert(!s.adrift, 'the people in the room fly both'); assert.strictEqual(s.sendTo({ name: 'Nobody' }, pod), 'They cannot get there.'); assert.strictEqual(s.swap(ada, y), null, 'in the same room'); count(s, 3, 'after moving');
  // Undocking with nobody on our side: we go on with the station
  const g = P.Sim.load(copy(s.save())); count(g, 3, 'after loading'); assert.deepStrictEqual(names(room(g).crew), names(r.crew)); g.events.length = 0; assert(g.undock()); assert.deepStrictEqual(g.events.filter(e => e.type === 'handover').map(e => e.name), ['Aviary']); assert.strictEqual(g.nameOf(g.vessel), 'Aviary'); assert(!g.adrift); assert.strictEqual(g.ships.length, 1);
  assert.match(g.flyShip(g.shipId(g.ships[0])), /[Nn]obody/); assert.strictEqual(g.nameOf(g.vessel), 'Aviary'); count(g, 3, 'after undocking');
  const h = P.Sim.load(copy(g.save())); go(h, 5); count(h, 3, 'saved again'); assert.strictEqual(h.nameOf(h.vessel), 'Aviary');
  // With somebody on our side nothing changes hands
  const k = dock(ferry, parked(home)); assert(k.undock()); assert(!k.events.some(e => e.type === 'handover')); assert.strictEqual(k.nameOf(k.vessel), 'Puffin'); ok('docked ships: moving, changing places, undocking'); }

{ // On the ground
  const w = stand('room', 'pim', 1), s = beside({ ...rockets.wren, name: 'Taxi' }, 60, w, true); assert(s.adrift); assert(s.quarters().length === 2);
  const r = cabin(s, 'Dovecote'), pod = cabin(s, 'Taxi'), c = r.crew[2]; s.throttle = 1; go(s, 2); assert(s.vessel.landed, 'lifts off with nobody aboard'); assert.strictEqual(s.fireStage() || null, null); s.throttle = 0;
  assert.strictEqual(s.sendTo(c, pod), null); const e = s.events.find(e => e.type === 'moved'); assert.strictEqual(e.walk[0], s.ships[0].v); assert.strictEqual(e.walk[1], s.vessel); assert(!s.adrift); count(s, 4, 'moved in');
  s.throttle = 1; go(s, 4); assert(!s.vessel.landed, 'does not lift off with a pilot'); assert.strictEqual(s.quarters().length, 1, 'out of reach in flight'); assert.match(s.sendTo(c, r), /cannot get there/);
  const far = beside(rockets.wren, 900, stand('room', 'pim', 1)); assert.strictEqual(far.quarters().length, 1, 'too far to walk');
  // The last one leaves: the view goes with them
  const q = beside(rockets.wren, 60, stand('maker', 'pim', 1)); assert.strictEqual(q.handOver(), null); const t = beside({ ...rockets.wren, name: 'Taxi' }, 60, beside(rockets.wren, 30, stand('maker', 'pim', 1)).leave(), true); count(t, 1, 'one person, two pods');
  assert.strictEqual(t.flyShip(t.shipId(t.ships.find(x => t.nameOf(x.v) === 'Wren'))), null); const wren = cabin(t, 'Wren').crew[0]; assert.strictEqual(t.sendTo(wren, cabin(t, 'Taxi')), null); assert(t.adrift); assert.strictEqual(t.handOver(), 'Taxi'); assert.strictEqual(t.nameOf(t.vessel), 'Taxi'); assert(!t.adrift); assert.strictEqual(t.handOver(), null); count(t, 1, 'handed over');
  ok('a base: crossing the ground, nobody aboard, following the last one out'); }

{ // What a stage leaves behind
  const s = P.Sim.launch(D.fromDesign(home)); assert.strictEqual(s.leavesBehind(), null); s.fireStage(); assert.strictEqual(s.leavesBehind(), null, 'the booster has nobody in it');
  const two = { format: 'rocket-design', version: 1, name: 'Two', parts: [{ id: 'a', type: 'pod-s' }, { id: 'b', type: 'decoupler-s', parent: 'a', attach: 'bottom' }, { id: 'c', type: 'pod-s', parent: 'b', attach: 'bottom' }, { id: 'd', type: 'tank-s1', parent: 'c', attach: 'bottom' }, { id: 'e', type: 'engine-s', parent: 'd', attach: 'bottom' }], stages: [['e'], ['b']] };
  assert.deepStrictEqual(R.validate(two), []); { const t = P.Sim.launch(D.fromDesign(two)); t.fireStage(); const b = t.leavesBehind(); assert.strictEqual(b.people.length, 1); assert.strictEqual(b.pilot, true); t.sendTo(Crew.aboard(t.vessel)[1], t.vessel.root); go(t, 1); }
  const k = dock(ferry, parked(home)); k.swap(cabin(k, 'Puffin').crew[0], room(k).crew[0]); assert.strictEqual(k.leavesBehind()?.people.length ?? 0, 0); ok('a stage says whom it would leave'); }

{ // Flights saved before people had names
  const s = P.Sim.load((() => { const o = copy(dock(ferry, parked(home)).save()), old = v => { for (const p of v.parts) { if (p.seats) p.people = p.seats; delete p.seats; delete p.crew; delete p.goes; } }; const walk = x => { if (!x || typeof x !== 'object') return; if (Array.isArray(x.parts) && x.parts[0] && 'own' in x.parts[0]) old(x); Object.values(x).forEach(walk); }; walk(o); return o; })());
  count(s, 5, 'an old save: every seat was taken'); assert(!s.adrift); assert.strictEqual(s.sendTo(cabin(s, 'Puffin').crew[0], room(s)), 'Every seat there is taken.'); ok('old saves'); }

{ // Any order of moves keeps everybody
  let seed = 7; const rnd = n => (seed = seed * 16807 % 2147483647) % n; const s = dock(ferry, parked(home)); let moves = 0;
  for (let i = 0; i < 2000; i++) { const cabins = s.quarters().flatMap(q => q.parts), who = Crew.aboard(s.vessel); if (rnd(2)) { if (!s.sendTo(who[rnd(3)], cabins[rnd(cabins.length)])) moves++; } else if (!s.swap(who[rnd(3)], who[rnd(3)])) moves++; count(s, 3, 'at random'); }
  assert(moves > 1000); ok('2000 random moves'); }
