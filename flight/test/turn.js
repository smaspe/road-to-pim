/* The worlds turn: what stands on them goes along, the sun rises on the right, clocks tell the hour, and falls end where they were said to. */
const P = require('../src/physics.js'), D = require('../src/design.js'), L = require('../src/landing.js'), assert = require('assert'); require('../src/docking.js'); require('../src/base.js');
const ok = m => console.log('ok ' + m), near = (a, b, e, m) => assert(Math.abs(a - b) <= e, `${m}: ${a} is not ${b}`), copy = o => JSON.parse(JSON.stringify(o)), DEG = Math.PI / 180;
const worlds = Object.values(P.bodies).filter(b => b.up), wren = () => D.fromDesign(D.wren), go = (s, n) => { for (let i = 0; i < n * 60; i++) s.advance(1 / 60); };
/* The last stage of the Wren at a place on a world, `alt` metres up, moving over the land. */
function over(b, place, alt, { right = 0, up = 0, t = 0 } = {}) {
  const s = new P.Sim(wren()), v = s.vessel, a = place + P.turnOf(b, t); while (s.stage < 3) s.fireStage(); s.debris = []; s.throttle = 0; s.t = t; s.body = b; s.goal = b.id; v.landed = false; s.maxAlt = 4e6;
  const r = b.radius + P.heightAt(b, place) + alt, x = r * Math.cos(a), y = r * Math.sin(a); Object.assign(v, { x, y, vx: -b.spin * y + right * Math.sin(a) + up * Math.cos(a), vy: b.spin * x - right * Math.cos(a) + up * Math.sin(a), angle: a, spin: 0 }); s.setHold('steady'); s.changed(); return s;
}

{ // The hour of the day
  for (const b of worlds) {
    assert(b.spin < 0, b.name + ' turns the wrong way'); const t = 4321, noon = P.sunFrom(b, t) - P.turnOf(b, t); near(P.hourAt(b, noon, t) % 24, 12, 1e-6, 'noon on ' + b.name); near(P.sunOver(b, noon, t), 1, 1e-9, 'the sun at noon');
    near(P.hourAt(b, noon, t + b.day / 4), 18, 0.02, 'a quarter of a day later on ' + b.name); near(P.hourAt(b, noon, t + b.day), 12, 0.05, 'a day later on ' + b.name);
    for (const p of [noon + 80 * DEG, noon - 80 * DEG]) if (P.hourAt(b, p, t) < 12) assert(P.wrap(p + P.turnOf(b, t) - P.sunFrom(b, t)) > 0, 'the sun rises on the left of ' + b.name);
  }
  near(P.hourAt(P.planet, P.PAD, 0), 9, 0.01, 'the hour of the first launch'); for (const id of ['pim', 'crumb', 'sleet']) { const b = P.bodies[id]; near(b.spin, b.rate, 1e-12, `${b.name} does not keep one face to its planet`); } ok('noon, sunrise and the length of a day'); }
{ // Standing still on turning land, at any speed of time
  for (const b of worlds.filter(b => b.land)) {
    const s = over(b, 0.4, 0); s.vessel.stand(b, P.levelNear(b, 0.4, 3, 9e3), s.t); s.vessel.landed = true; s.changed(); const at = s.place, up = P.wrap(s.vessel.angle - s.up), x = s.vessel.x; s.setWarp(5); go(s, 20); s.setWarp(0); go(s, 1);
    assert(s.t > 900 && Math.abs(s.vessel.x - x) > 100, 'time or the land stood still'); near(P.wrap(s.place - at) * b.radius, 0, 0.05, 'metres moved on ' + b.name); near(P.wrap(s.vessel.angle - s.up), up, 1e-6, 'lean'); near(s.height, 0, 0.05, 'height'); near(s.speed, 0, 1e-6, 'speed over the land');
    const c = P.Sim.load(copy(s.save())); near(P.wrap(c.place - s.place), 0, 1e-12, 'place after loading');
  } ok('a ship on the ground goes round with the land'); }
{ // The air turns too: a fall under a parachute goes straight down, and the lift-off is not blown over
  const s = over(P.planet, P.PAD, 3000, { up: -40 }); s.fireStage(); s.fireStage(); s.setHold('up'); const at = s.place; for (let i = 0; i < 60 * 400 && !s.vessel.landed && !s.over; i++) s.advance(1 / 60); assert(s.vessel.landed && !s.over, 'did not land'); near(P.wrap(s.place - at) * P.planet.radius, 0, 60, 'metres blown aside'); ok('a parachute comes down where it opened'); }
{ // Falls end where they were said to
  for (const id of ['pim', 'crumb', 'sleet']) { const b = P.bodies[id], v = Math.sqrt(b.mu / b.radius), s = over(b, 2, b.radius * 0.05 + b.peak, { right: v * 0.5, t: 5e5 }); const o = s.path()[0].orbit, hit = P.touch(o, s.t), z = o.state(hit), said = P.placeOf(b, z.x, z.y, hit); while (s.t < hit - 0.02 && !s.over) s.advance(1 / 60); near(P.wrap(s.place - said) * b.radius, 0, v * 0.1 + 1, 'metres from the place on ' + b.name); near(L.when(s) ?? hit, hit, 1, 'when'); }
  ok('a path is said to end where the land will be by then'); }
{ // Leaning right off the pad starts with a push, leaning left against it
  near(P.overLand(P.planet, { x: 0, y: P.planet.radius, vx: 0, vy: 0 }).vx, P.planet.spin * P.planet.radius, 1e-9, 'the wind on a ship that does not turn along'); const s = new P.Sim(wren()); near(s.vessel.vx, -P.planet.spin * P.planet.radius, 0.2, 'the start from the pad'); assert(s.vessel.vx > 100); ok(`the pad moves right at ${s.vessel.vx.toFixed(0)} m/s`); }
{ // Saves from before the worlds turned
  const s = over(P.moon, 1.1, 0, { t: 7e5 }); s.vessel.stand(P.moon, P.levelNear(P.moon, 1.1, 3, 9e3), s.t); s.vessel.landed = true; const d = copy(s.save()), a = Math.atan2(s.vessel.y, s.vessel.x) - P.turnOf(P.moon, s.t), k = Math.hypot(s.vessel.x, s.vessel.y); delete d.turns; Object.assign(d.vessel.move, { x: k * Math.cos(a), y: k * Math.sin(a), vx: 0, vy: 0, angle: d.vessel.move.angle - P.turnOf(P.moon, s.t) });
  const c = P.Sim.load(d); near(P.wrap(c.place - a) * P.moon.radius, 0, 0.1, 'the place of an old landing'); near(c.height, 0, 0.1, 'height'); near(P.wrap(c.vessel.angle - c.up), 0, 0.2, 'lean'); go(c, 2); assert(c.vessel.landed && !c.over); ok('ships that landed before the worlds turned stand where they stood'); }
{ // Left to the guide, a landing is by daylight
  let day = 0, all = 0; for (const id of ['pim', 'rusk', 'crumb', 'sleet']) for (let i = 0; i < 6; i++) {
    const b = P.bodies[id], s = over(b, i, (b.atmo ? b.atmo.top : b.peak) + b.radius * 0.15, { t: 1e5 * i }), v = s.vessel, r = Math.hypot(v.x, v.y), q = Math.sqrt(b.mu / r); Object.assign(v, { vx: v.y / r * q, vy: -v.x / r * q }); s.changed(); const plan = L.plan(s); assert(plan, 'no plan on ' + b.name); all++;
    const o = s.path()[0].orbit; if (P.sunOver(b, plan.angle, plan.t + o.period * 0.3) > 0) day++; } assert(day >= all * 0.9, `only ${day} of ${all} by day`); ok(`${day} of ${all} landings planned by daylight`); }
{ // A base can be reached from any orbit within one pass over all of the turning land, whichever way the ship flies Where hills stand in the way the burn is longer than planned, so it may begin with a path that leads too far
  const { rockets, stand, orbit } = require('./base-kit.js'), D = require('../src/design.js'); let all = 0;
  for (const id of ['pim', 'rusk', 'crumb']) for (let i = 0; i < 16; i++) {
    const b = P.bodies[id], low = (b.atmo ? 35 : 0) + (0.1 + 0.05 * (i % 4)) * b.radius / 1e3, s = orbit(P.Sim.launch(D.fromDesign(rockets.wren), stand('room', id, P.levelNear(b, i, 3, 5e3))), id, low, low * (i % 3 ? 1.5 : 1), i * 0.7, i % 2 ? 1 : -1); s.arrived();
    const w = s.wayDown; assert(w, `no way down to the base on ${b.name}, start ${i}`); const o = s.path()[0].orbit, z = o.state(w.t), k = 1 - w.dv / Math.hypot(z.vx, z.vy), c = { x: z.x, y: z.y, vx: z.vx * k, vy: z.vy * k };
    const past = s.past(new P.Orbit(b, c, w.t), w.t, c); assert(past > -200 && past < 0.2 * b.radius, `${b.name}, start ${i}: comes down ${past} m past the base`); all++;
  } ok(`a way down to the base from all ${all} orbits`); }
