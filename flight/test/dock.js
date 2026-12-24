/* Rules of docking, with nothing drawn: leaving ships in orbit, joining, undocking, fuel, saves. */
const { P, K, D, C, station, ferry, go, inOrbit, U } = require('./dock-kit.js'), assert = require('assert');
const ok = m => console.log('ok ' + m), near = (a, b, e, m) => assert(Math.abs(a - b) <= e, `${m}: ${a} is not ${b}`), copy = o => JSON.parse(JSON.stringify(o));
const mass = v => v.parts.reduce((a, p) => a + p.dry + p.fuel, 0), F = D.fromDesign(ferry), S = D.fromDesign(station);
const spots = v => Object.fromEntries(v.parts.map(p => { const o = v.offset(p.x, p.y); return [p.id, [v.x + o.x, v.y + o.y]]; }));
const parked = (o = {}) => { const s = inOrbit(new P.Sim(S), 1e5, 1.02e5, 1, -1, 9); s.log = o.log ?? null; return s.leave(); };
/* A ferry beside the station with the given ports a gap apart, drifting together at `speed`. */
function beside(w, { mine = 0, theirs = 0, gap = 1, off = 0, tilt = 0, speed = 0.4 } = {}) {
  const f = P.Sim.launch(F, w); inOrbit(f, 1e5, 1e5, 1); const s = f.targetShip, v = f.vessel, a = K.freePorts(v)[mine], b = K.freePorts(s.v)[theirs]; go(f, 1 / 60);
  const q = K.portAt(s.v, b), n = [Math.cos(q.angle), Math.sin(q.angle)]; v.angle = q.angle + Math.PI - a.face * Math.PI / 2 + tilt; const h = v.offset(...K.facePoint(a));
  Object.assign(v, { x: q.x + n[0] * gap - n[1] * off - h.x, y: q.y + n[1] * gap + n[0] * off - h.y, vx: s.v.vx - n[0] * speed, vy: s.v.vy - n[1] * speed, spin: 0 }); f.changed(); f.setPort(true, mine); f.setPort(false, theirs); f.setHold('steady'); f.events.length = 0; return f;
}
const until = (s, type, t = 40) => { for (let i = 0; i < t * 60; i++) { s.advance(1 / 60); const e = s.events.splice(0).find(e => e.type === type); if (e) return e; } return null; };

{ // Nothing changes for a player with no ships in orbit
  const a = new P.Sim(D.fromDesign(D.wren)), b = P.Sim.launch(D.fromDesign(D.wren), null); for (const s of [a, b]) { s.throttle = 1; s.fireStage(); go(s, 30); }
  assert.deepStrictEqual(copy(a.save()), copy(b.save())); assert.strictEqual(new P.Sim(F).leave(), null, 'a rocket on the pad stays nowhere'); ok('no ships, no change'); }
{ // What stays, and what does not
  const low = inOrbit(new P.Sim(S), 2e4, 1e5, 1, -1, 9); assert.strictEqual(low.leave(), null, 'a path through the air is not kept');
  const w = parked(); assert.strictEqual(w.ships.length, 1); assert(w.t >= 0); const f = P.Sim.launch(F, w); assert.strictEqual(f.t, w.t); assert(f.vessel.landed); assert.strictEqual(f.target, 1, 'a rocket with a port aims for the station');
  const g = P.Sim.launch(D.fromDesign(D.wren), w); assert.strictEqual(g.target, null, 'a rocket without one does not');
  const n = P.Sim.launch(S, w); assert.strictEqual(n.rocket.name, 'Rookery 2'); assert.strictEqual(new Set([...n.vessel.parts, ...n.ships[0].v.parts].map(p => p.id)).size, n.vessel.parts.length + n.ships[0].v.parts.length, 'part ids clash');
  n.throttle = 1; n.fireStage(); go(n, 20); assert(n.alt > 100 && !n.vessel.landed, 'the second launch does not lift off'); n.fireStage(); assert(!n.over); ok('ships stay, new launches start beside them'); }
{ // A parked ship keeps to its orbit at any time step, and saves carry it
  const w = parked(), a = P.Sim.launch(F, w), b = P.Sim.launch(F, w), T = 5e4; a.skipTo(a.t + T); while (a.warpTo !== null) a.advance(1 / 60); while (b.t < a.t - 100) b.run(97.3); b.run(a.t - b.t);
  near(a.ships[0].v.x, b.ships[0].v.x, 0.05, 'x after a long wait'); near(a.ships[0].v.y, b.ships[0].v.y, 0.05, 'y'); const c = P.Sim.load(copy(a.save())); go(a, 5); go(c, 5); near(a.ships[0].v.x, c.ships[0].v.x, 1e-6, 'x after loading'); assert.strictEqual(c.target, a.target); assert.strictEqual(c.ships[0].v.parts[0].own, 1); ok('orbits hold over long waits and saves'); }
{ // Every pair of ports, joined
  const w = parked(), n = K.freePorts(P.Sim.launch(F, w).ships[0].v).length; assert.strictEqual(n, 4);
  for (let theirs = 0; theirs < n; theirs++) for (const [off, tilt] of [[0, 0], [0.3, 0.15], [-0.3, -0.15]]) {
    const f = beside(w, { theirs, off, tilt, gap: 1.2 }), m = mass(f.vessel) + mass(f.ships[0].v), e = until(f, 'docked'); assert(e, `port ${theirs} did not catch at ${off} m, ${tilt} rad`); assert.strictEqual(e.name, 'Rookery');
    const v = f.vessel; assert.strictEqual(f.ships.length, 0); near(mass(v), m, 1, 'mass'); assert.strictEqual(v.links.length, 1); assert.strictEqual(f.target, null); assert.strictEqual(f.nameOf(v), 'Rookery');
    const [a, b] = v.links[0].map(id => v.part(id)), x = K.portAt(v, a), y = K.portAt(v, b); near(Math.hypot(x.x - y.x, x.y - y.y), 0, 1e-6, 'faces'); near(Math.abs(P.wrap(x.angle - y.angle)), Math.PI, 1e-6, 'ports look at each other');
    assert(f.inOrbit); near(v.root.turn || 0, 0, 0, 'the flying pod points up'); assert.strictEqual(v.root.type, 'pod-s');
    // The station's own engine and stages wait; ours still work, and nothing is torn off
    const parts = v.parts.length; f.throttle = 1; f.setHold('steady'); go(f, 3); assert(f.vessel.engines().every(p => p.own === f.own)); assert(!f.over && v.parts.length === parts); f.throttle = 0; go(f, 0.1);
    const spin0 = Math.abs(v.spin); assert(spin0 < 0.5, 'spins wildly under power ' + spin0);
    // Save, load, undock
    const g = P.Sim.load(copy(f.save())), at = spots(g.vessel); assert(g.undock(), 'cannot undock'); const now = { ...spots(g.vessel), ...spots(g.ships[0].v) }; for (const id in at) near(Math.hypot(at[id][0] - now[id][0], at[id][1] - now[id][1]), 0, 1e-6, `${id} jumped on undocking`);
    assert.strictEqual(g.ships.length, 1); assert.strictEqual(g.debris.length, 0); assert.strictEqual(g.nameOf(g.vessel), 'Puffin'); assert.strictEqual(g.nameOf(g.ships[0].v), 'Rookery'); assert(!g.events.some(e => e.type === 'cut')); assert.strictEqual(g.target, 1);
    go(g, 12); assert.strictEqual(g.ships.length, 1, 'caught again straight after undocking'); assert(g.rel(g.targetShip).d > 3, 'did not drift apart');
  } ok(`${n * 3} ways to dock, and undock again`); }
{ // Too fast, too crooked: no catch. Fast enough: parts break, but the world goes on
  const w = parked(); let f = beside(w, { tilt: 0.9, gap: 0.5, speed: 0.1 }); assert(!until(f, 'latch', 3));
  for (const o of [{ gap: 1, speed: 1.2 }, { gap: 0.9, tilt: 0.4 }, { gap: 0.9, off: 0.9 }]) assert(!until(beside(w, o), 'latch', 3), 'caught with ' + JSON.stringify(o)); // the pilot has to line up and slow down
  f = beside(w, { gap: 1.5, speed: 0 }); assert(!f.magnet()); go(f, 5); assert(f.rel(f.targetShip).w < 0.02, 'pulled from too far off'); f = beside(w, { gap: 0.9, speed: 0 }); assert(f.magnet()); assert(until(f, 'docked', 20), 'the last metre is not done for the pilot');
  f = beside(w, { gap: 3, speed: 2.5 }); const e = until(f, 'bump', 5); assert(e && e.speed > 1.5 && e.speed < 3.5, 'no bump'); assert(!f.over && f.vessel.parts.length === 6 + 0 || !f.over); assert.strictEqual(f.ships.length, 1);
  f = beside(w, { gap: 30, speed: 40 }); go(f, 3); assert(f.over || f.vessel.parts.length < 8, 'a 40 m/s crash broke nothing'); for (const o of [...f.vessel.parts]) assert(isFinite(f.vessel.x) && isFinite(o.x)); f.save(); go(f, 5);
  for (let i = 0; i < 40; i++) { const g = beside(w, { theirs: i % 4, gap: 4 + i % 5, off: (i % 7) - 3, tilt: i, speed: 1 + i % 9 }); g.vessel.spin = (i % 5 - 2) / 3; go(g, 20); assert(isFinite(g.vessel.x) && isFinite(g.vessel.angle), 'lost its place'); for (const s of g.ships) assert(isFinite(s.v.x) && s.v.root); P.Sim.load(copy(g.save())); } ok('bumps and crashes'); }
{ // Fuel
  const f = beside(parked(), {}); until(f, 'docked'); const v = f.vessel; for (const p of v.parts) if (p.own === 1) p.fuel *= 0.25; assert.strictEqual(f.pump(100), 0, 'overfilled'); f.recentre(v, v.cx, v.cy); const a = f.tanks(), m = mass(v), at = spots(v); near(f.pump(-500), -500, 1e-6, 'given'); const b = f.tanks(); near(b.ours, a.ours - 500, 1e-6, 'ours'); near(b.rest + b.ours, a.rest + a.ours, 1e-6, 'total'); near(mass(v), m, 1e-6, 'mass'); const now = spots(v); for (const id in at) near(Math.hypot(at[id][0] - now[id][0], at[id][1] - now[id][1]), 0, 1e-6, 'moved while pumping');
  f.pump(1e9); assert(f.tanks().ours <= f.tanks().oursMax + 1e-6); f.pump(-1e9); f.pump(-1e9); const c = f.tanks(); assert(c.ours >= -1e-9 && c.rest <= c.restMax + 1e-6); near(c.ours + c.rest, a.ours + a.rest, 1e-6, 'total after emptying'); assert.strictEqual(f.pump(NaN), 0); ok('fuel moves both ways and none is lost'); }
{ // Changing seats: in a docked ship, and between ships
  const f = beside(parked(), { theirs: 2 }); until(f, 'docked'); const at = spots(f.vessel), pod = f.pods.find(p => p.own === 1); f.flyPod(pod); const now = spots(f.vessel); for (const id in at) near(Math.hypot(at[id][0] - now[id][0], at[id][1] - now[id][1]), 0, 1e-6, `${id} moved when changing pods`);
  assert.strictEqual(f.vessel.root, pod); assert.strictEqual(pod.turn, 0); assert.strictEqual(f.own, 1); f.throttle = 1; assert(!f.vessel.engines().some(p => p.own !== 1)); f.throttle = 0; f.flyPod(f.pods.find(p => p.own === 2)); assert(f.vessel.engines().length === 1, 'our engine did not come back');
  assert(f.undock()); go(f, 5); assert.strictEqual(f.flyShip(1), null); assert.strictEqual(f.nameOf(f.vessel), 'Rookery'); assert.strictEqual(f.ships.length, 1); assert.strictEqual(f.target, 2); go(f, 5); assert.strictEqual(f.flyShip(2), null); assert.strictEqual(f.vessel.engines().length, 1); assert.strictEqual(f.flyShip(99), 'That ship is gone.');
  f.throttle = 1; assert.strictEqual(typeof f.flyShip(1), 'string', 'left a ship under power'); f.throttle = 0; const s = P.Sim.load(copy(f.save())); go(s, 2); assert.strictEqual(s.own, 2); ok('changing pods and ships'); }
{ // From the pad straight to the station; the pad rocket is not kept
  const f = P.Sim.launch(F, parked()); assert.strictEqual(f.flyShip(1), null); assert.strictEqual(f.ships.length, 0); assert(f.inOrbit); assert.deepStrictEqual(Object.keys(f.book), ['1']); go(f, 3); assert.strictEqual(f.leave().ships.length, 1); ok('from the pad to a station'); }
{ // While drifting, the nose points at where the other ship is now. Without puffers the guide says so.
  const f = beside(parked(), { gap: 90 }); f.vessel.parts = f.vessel.parts.filter(p => !p.puff); f.vessel.shape(); f.changed(); f.setHold('target'); go(f, 20); assert(!f.forced); const r = f.rel(f.targetShip);
  assert(Math.abs(P.wrap(Math.atan2(r.dy, r.dx) - f.vessel.angle)) < 0.02, 'aims beside it'); assert(/no RCS thrusters.*press V/.test(K.guide(f, U).say), K.guide(f, U).say); ok('aim, and no puffers'); }
{ // Each launch keeps its own history, and shares only what happens while docked
  const f = beside(parked({ log: { id: 'x', been: { orbit: 0.1, far: 0.2 } } }), {}); f.log = { id: 'x', been: { orbit: 0.3, pim: 0.4 } }; f.maxAlt = 9e6; assert(until(f, 'docked')); go(f, 1);
  // Both have been to the far place before one of them docks. They go there again together, and it counts for both.
  f.log.been.pim = f.log.been.near = f.t; f.save(); go(f, 1); f.log.been.pim = f.t; f.undock(); const mine = f.log.been, theirs = f.book[1].log.been;
  assert.deepStrictEqual(mine, { orbit: 0.3, pim: f.t, near: mine.near }); assert.deepStrictEqual(theirs, { orbit: 0.1, far: 0.2, pim: f.t, near: mine.near });
  assert(f.book[1].maxAlt < 1.1e5, 'height from before they met'); assert(f.book[1].maxAlt > 9e4); f.flyShip(1); assert.strictEqual(f.log.been.far, 0.2); assert.strictEqual(f.log.id, 'x'); ok('histories stay apart'); }
{ // A station of many launches, one on every port, then taken apart again
  let w = parked(), f; for (let i = 0; i < 4; i++) { f = beside(w, { theirs: 0 }); assert(until(f, 'docked'), 'launch ' + (i + 2)); w = f.leave(); assert.strictEqual(w.ships.length, 1); }
  assert.strictEqual(new Set(f.vessel.parts.map(p => p.own)).size, 5); assert.strictEqual(f.vessel.links.length, 4); assert.strictEqual(K.freePorts(f.vessel).length, 0); const text = JSON.stringify(w); console.log(`   five launches: ${(f.vessel.mass / 1e3).toFixed(1)} t, ${f.vessel.parts.length} parts, ${(text.length / 1024).toFixed(0)} KB saved`);
  f.flyPod(f.pods.find(p => p.own === 1)); let n = 0; while (f.undock()) n++; assert.strictEqual(n, 4); assert.strictEqual(f.ships.length, 4); go(f, 30); ok('five launches joined and parted'); }
{ // A pod that a decoupler sets free in orbit is a ship; the same thing on the way up is debris
  const twin = C.build('Twin', ['pod-s', 'chute-s^', 'decoupler-s', 'tank-s2', 'engine-s-vac', 'decoupler-s', 'probe', 'tank-s1', 'engine-s-vac', 'decoupler-s', 'tank-s4', 'tank-s4', 'engine-s']); let s = inOrbit(new P.Sim(D.fromDesign(twin)), 1e5, 1e5, 0, -1, 1); s.fireStage(); s.fireStage(); go(s, 1);
  const free = s.ships.map(x => s.nameOf(x.v)); assert.deepStrictEqual(free, ['Twin B']); assert.strictEqual(s.leave().ships.length, 2); ok('released pods become ships'); }
