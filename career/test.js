/* node test.js: the rules of career mode, then a whole career flown by scripted pilots.
 * GAME_ROOT and ROCKET_CORE can point at another copy of the game. */
const { make, Flight, P, Core, Career: C } = require('./bots.js'), assert = require('assert');
const starter = C.example('start').design;
const ok = s => console.log('ok ' + s), eq = assert.deepEqual;

/* ---- The tree covers the catalogue, once ---- */
{
  const all = C.NODES.flatMap(n => n.parts);
  eq([...all].sort(), Object.keys(Core.PARTS).sort(), 'every part has one place in the tree');
  for (const n of C.NODES) for (const id of n.needs) assert(C.NODES.indexOf(C.node(id)) < C.NODES.indexOf(n), n.id + ' comes after what it needs');
  const place = n => C.CHAPTERS.findIndex(c => c.id === n.chapter);
  for (const n of C.NODES) {
    assert(place(n) >= 0, n.id); const row = C.NODES.filter(m => m.chapter === n.chapter);
    for (const x of n.needs) { assert(place(C.node(x)) <= place(n), n.id); if (C.node(x).chapter === n.chapter) assert.equal(row.indexOf(C.node(x)), row.indexOf(n) - 1, n.id + ' stands beside what it needs'); }
  }
  for (const c of C.CHAPTERS) assert.equal(C.goal(c.goal).at, c.id, c.id + ' ends with one of its own achievements');
  for (const g of C.GOALS) assert(C.CHAPTERS.some(c => c.id === g.at), g.id);
  assert.equal(new Set(C.GOALS.map(g => g.id)).size, C.GOALS.length);
  for (const g of C.GOALS) { for (const t of [].concat(g.part || [])) assert(C.nodeOf(t), g.id); assert(!g.after || C.goal(g.after), g.id); }
  ok('tree and achievements are complete');
}

/* ---- Unlocking and the balance ---- */
{
  let s = C.create('a'); assert.equal(C.science(s), 0);
  eq(C.blocked(s, 'staging'), { why: 'science', short: 10 }); assert.equal(C.unlock(s, 'staging'), s);
  eq(C.blocked(s, 'vacuum').missing, ['Bigger tanks']);
  for (const g of ['liftoff', 'air5', 'back5', 'back5', 'nonsense']) s = C.earn(s, g);
  assert.equal(C.science(s), 10, 'pays once'); s = C.unlock(s, 'staging'); assert.equal(C.science(s), 0); assert(C.isOpen(s, 'decoupler-s'));
  assert.equal(C.unlock(s, 'staging'), s, 'cannot pay twice'); assert.equal(C.unlock(s, 'crew'), s); assert.equal(C.unlock(s, 'nonsense'), s);
  eq(C.read(JSON.parse(JSON.stringify(s))), s);
  for (const bad of [null, 3, 'x', [], {}, { ...s, version: 2 }, { ...s, earned: 'x' }, { ...s, id: 5 }]) assert.equal(C.read(bad), null);
  eq(C.read({ ...s, earned: ['air5', 'air5', 'gone', null], unlocked: ['crew', 'start', 'toString'] }), { ...C.create('a'), earned: ['air5'] });
  assert.equal(C.science(C.read({ ...s, earned: [] })), 0, 'never below zero');
  eq(C.next(C.create('a')).map(g => g.id), ['liftoff', 'air5', 'back5']);
  assert.equal(C.next({ ...s, earned: C.GOALS.map(g => g.id) }).length, 0);
  eq(C.next({ ...s, earned: C.GOALS.filter(g => g.at === 'up' && !g.extra || g.id === 'orbit').map(g => g.id) }).at(-1).id, 'orbithigh', 'an extra of the chapter being played comes first');
  assert(C.next({ ...s, unlocked: C.NODES.map(n => n.id), earned: C.GOALS.filter(g => !g.extra && g.at !== 'far').map(g => g.id) }).slice(1).every(g => g.at === 'rusk'), 'then extras of the nearest chapter');
  const { flights, played, ...old } = C.earn(C.create('a'), 'air5'); eq(C.read(old), { ...old, flights: 0, played: 0 }, 'a career from before flights were counted');
  for (const x of [-3, NaN, 'x', null]) eq([C.read({ ...s, flights: x, played: x }).flights, C.read({ ...s, flights: x, played: x }).played], [0, 0]);
  assert.equal(C.chapter(C.create('a')).id, 'up'); assert(!C.finished(C.create('a')));
  const end = C.CHAPTERS.map(c => c.goal).reduce(C.earn, C.create('a')); assert(C.finished(end)); assert.equal(C.chapter(end), C.CHAPTERS[C.CHAPTERS.length - 1]);
  ok('unlocking, balance and reading a saved career');
}

/* ---- A flight that earns nothing ---- */
{
  const s = C.create('a'), f = new Flight(starter, s);
  f.wait(3); eq(f.news, []);                                       // sitting on the pad
  f.sim.throttle = 0.2; f.sim.fireStage(); f.wait(3); eq(f.news, []); // too little thrust to leave it
  const g = new Flight(starter, s); g.sim.log = null; g.hop({ height: 6e3 }); eq(g.news, []); // sandbox
  ok('no reward for sitting still or for sandbox flights');
}

/* ---- Saves, restarts and time warp ---- */
{
  const s = C.create('a'), f = new Flight(starter, s); f.sim.fireStage(); f.until(() => f.sim.alt > 6e3);
  eq(f.news, ['liftoff', 'air5']);
  const back = P.Sim.load(JSON.parse(JSON.stringify(f.sim.save()))); eq(back.log, f.sim.log);
  f.sim = back; f.sim.throttle = 0; f.until(() => f.sim.climbRate < 0); f.sim.fireStage(); f.until(() => { f.fast(); return f.sim.vessel.landed; });
  assert(f.news.includes('back5'), 'a loaded flight still counts'); assert.equal(new Set(f.news).size, f.news.length);
  // Falls on the pod with a dead crew: height counts, coming home does not.
  const d = new Flight(make(['pod-s', 'tank-s1', 'engine-s']), s); d.hop({ height: 9e3, keep: true }); assert(d.sim.over); eq(d.news, ['liftoff', 'air5']);
  ok('saving, loading and crashing');
}

/* ---- Goals that are easier to set up than to fly ---- */
{
  const put = (body, x, y, vx, vy, list = ['pod-s', 'tank-s1', 'engine-s']) => { // a ship already under way
    const f = new Flight(make(list), C.create('a')); Object.assign(f.sim, { launched: true, body, throttle: 0 }); f.sim.log.flew = true;
    Object.assign(f.sim.vessel, { x, y, vx, vy, landed: false }); f.sim.changed(); f.sim.maxAlt = 1e5; return f;
  };
  const R = P.planet.radius + 1.1e6; let f = put(P.planet, R, 0, 0, Math.sqrt(P.planet.mu / R)); f.tick(); assert(f.news.includes('orbithigh') && f.news.includes('orbit'));
  // A path that dips to 10 km above Pim, crossed at full warp.
  const r = 9e4, far = 5e5, v = Math.sqrt(2 * P.moon.mu * (1 / r - 1 / far) / (1 - (r / far) ** 2)), o = new P.Orbit(P.moon, { x: r, y: 0, vx: 0, vy: v }, 0), at = o.state(-900);
  f = put(P.moon, at.x, at.y, at.vx, at.vy); f.tick(); assert(!f.news.includes('pimlow')); for (let i = 0; i < 40 && !f.news.includes('pimlow'); i++) { f.sim.setWarp(6); f.sim.advance(1); f.news.push(...C.watch(f.sim, f.known)); }
  assert(f.news.includes('pimlow'), 'a low pass at high warp'); assert(f.sim.t < 2000);
  // The terrain owns the regions: each one that pays is really there, under the same name, and none on Pim or Rusk is left out.
  for (const r of C.REGIONS) assert.equal(P.bodies[r.at].regions.find(x => x.id === r.id)?.name, r.name, r.id);
  for (const at of ['pim', 'rusk', 'sleet']) eq(P.bodies[at].regions.map(x => x.id).sort(), C.REGIONS.filter(r => r.at === at).map(r => r.id).sort());
  for (const [at, id] of [['osta', 'cloudcomb'], ['crumb', 'smooth-side'], ['crumb', 'knuckle'], ['crumb', 'dimples']]) assert(P.bodies[at].regions.some(x => x.id === id), id);
  // Back from orbit, down beside the pad.
  f = put(P.planet, 0, P.planet.radius + 6e3, 0, -20, ['pod-s', 'chute-s^']); f.sim.log.been.orbit = f.sim.vessel.root.crew[0].been.orbit = 1; f.sim.vessel.parts[1].armed = true; f.until(() => f.sim.vessel.landed); assert(f.news.includes('pad') && f.news.includes('orbitcrew') && !f.news.includes('soft'));
  // The first rocket can land on its engine.
  f = new Flight(starter, C.create('a')); const s = f.sim; s.fireStage(); f.until(() => f.orbit.apo - P.planet.radius > 7500); s.throttle = 0; f.until(() => s.climbRate < 0); s.setHold('back');
  f.until(() => {
    const h = s.height, a = 0.9 * 230e3 / s.vessel.mass, v = s.speed;
    s.throttle = s.climbRate > 0 ? 0 : h < 30 ? P.clamp((9.8 + (v - 0.8 - h * 0.12) * 1.5) / a, 0, 1) : v * v / (2 * Math.max(h - 10, 1)) + 9.8 > 0.75 * a ? 1 : 0;
    return s.vessel.landed;
  });
  assert(f.news.includes('soft'), 'landing on engine power');
  ok('high orbit, low pass, regions, landing by the pad and on engine power');
  // Crews change ships. What counts is where the people have been, not the ship that brings them home.
  const down = (crew, been = {}) => { const f = put(P.planet, 0, P.planet.radius + 6e3, 0, -20, ['pod-m', 'chute-m^']); f.sim.vessel.root.crew = crew; Object.assign(f.sim.log.been, been); f.sim.vessel.parts[1].armed = true; f.until(() => f.sim.vessel.landed); return f.news; };
  const who = (name, been, own = 1) => ({ name, face: 1, own, been: Object.fromEntries(been.map(k => [k, 1])) });
  let got = down([who('Ada', ['orbit', 'pim', 'onPim', 'rusk', 'crumb'], 2)]); for (const id of ['orbitcrew', 'pimhome', 'pimback', 'ruskback', 'twoworlds', 'fetch']) assert(got.includes(id), 'came home in another ship: ' + id);
  got = down([who('Ada', []), who('Kofi', []), who('Ines', [])], { orbit: 1, onPim: 1, rusk: 1 }); for (const id of ['orbitcrew', 'orbit3', 'pim3', 'ruskback', 'rusk3', 'fetch']) assert(!got.includes(id), 'the ship went there with nobody aboard: ' + id); assert(got.includes('pimback'));
  got = down([who('Ada', ['onPim', 'orbit']), who('Kofi', ['onPim', 'orbit']), who('Ines', ['orbit'])]); assert(got.includes('orbit3') && !got.includes('pim3'), 'only two of them were on Pim');
  got = down([who('Ada', ['onPim']), who('Kofi', ['onPim'], 2), who('Ines', ['onPim'], 3)]); assert(got.includes('pim3')); got = down([who('Ada', ['rusk']), who('Kofi', ['crumb'])]); assert(!got.includes('twoworlds'), 'nobody was on both');
  // A room set down by a probe that everybody then leaves is no robot landing.
  const Kit = require('../flight/test/base-kit.js'), land = (rocket, goes) => { const d = JSON.parse(JSON.stringify(rocket)); if (goes !== undefined) d.parts.find(p => p.type === 'room').crew = goes; const s = P.Sim.launch(Kit.D.fromDesign(d)); s.log = C.newLog(C.create('a')); Kit.orbit(s, 'pim', 5, 5, 1); s.log.flew = true; const known = new Set(), v = s.vessel; C.watch(s, known); v.stand(s.body, 1, s.t); v.landed = true; s.changed(); C.watch(s, known); return { s, known }; };
  const full = land(Kit.rockets.room); assert(full.known.has('pimcrew')); full.s.vessel.parts.find(p => p.type === 'room').crew = []; C.watch(full.s, full.known); assert(!full.known.has('pimrobot'), 'people got out'); assert(land(Kit.rockets.room, 0).known.has('pimrobot'), 'an empty room under a probe');
  ok('crews that change ships: people carry what they have done');
}

/* ---- Every example rocket uses only what is open by then, and does what its line says ---- */
const TRIP = { base: f => f.settle() && f.leave(), whole: f => f.hop({ height: 24e3 }) && f.sim.vessel.parts.some(p => p.type === 'engine-s'), rusk: f => f.launch() && f.land('rusk') && f.back(), sleet: f => f.launch() && f.land('sleet') && f.back(), ferry: f => f.launch() && f.toPim() && f.pimOrbit() && f.leavePim() && f.orbitLoam(), hop: f => f.hop({ height: 7e3 }), space: f => f.hop({ height: 1e8, lean: 30 }), orbit: f => f.launch() && f.home(), stay: f => f.launch() && f.leave(), dock: f => f.launch() && f.dock() && f.part() && f.home(), pim: f => f.launch() && f.toPim() && (f.pimOrbit(), f.pimLand()) && f.leavePim() && f.home() };
const SHOWS = { Sparrow: ['hop', 'back5'], Swift: ['space', 'spacecrew'], Starling: ['orbit', 'orbitcrew'], Kestrel: ['orbit', 'orbitcrew'], Jackdaw: ['orbit', 'boost'], Magpie: ['orbit', 'orbitrobot'], Rookery: ['stay', 'orbitrobot'], Puffin: ['dock', 'dockhome'],
  Pelican: ['orbit', 'orbitmass'], Albatross: ['orbit', 'orbitfuel'], Wren: ['pim', 'pimback'], Goose: ['orbit', 'orbit3'],
  Osprey: ['rusk', 'ruskback'], Dovecote: ['base', 'pimland'], Woodpecker: ['base', 'neighbour'], Mallard: ['whole', 'heavyland'], Swallow: ['ferry', 'slowboat'], Tern: ['sleet', 'sleetback'] };
let world = null, count = 0;
for (const { id, rockets } of C.NODES) rockets.forEach(([name], i) => {
  const { design } = C.example(id, i), open = new Set(), add = x => { open.add(x); C.node(x).needs.forEach(add); }, [trip, proof] = SHOWS[name]; add(id);
  eq(Core.validate(design), [], name); eq(Core.advice(design), [], name); eq(C.lockedIn({ unlocked: [...open] }, design), [], name);
  assert(design.parts.some(p => C.node(id).parts.includes(p.type)), name + ' shows a new part');
  const f = new Flight(design, C.create('a'), trip === 'dock' || name === 'Woodpecker' ? world : null), done = TRIP[trip](f); assert(done, name); assert(f.news.includes(proof), `${name}: ${f.news}`);
  if (trip === 'stay' || trip === 'base') world = done; count++;
});
{ const f = new Flight(C.example('wide').design, C.create('a')); assert(f.launch(100e3) && f.news.includes('orbitmass'), 'Pelican has fuel to spare for a careless climb'); }
ok('all ' + count + ' example rockets do what they say');

/* ---- A whole career ---- */
const RIDE = ['engine-s-vac', 'decoupler-s', 'tank-s4', 'tank-s4', 'engine-s'];
const PLAN = [
  { name: 'First hop', rocket: starter, fly: f => f.hop({ height: 7e3 }) },
  { name: 'As high as it goes', rocket: starter, fly: f => f.hop({ height: 1e8 }), buy: ['staging'] },
  { name: 'Space and home, far off', rocket: make(['pod-s', 'chute-s^', 'decoupler-s', 'tank-s1', 'tank-s1', 'engine-s'], [['fin-s', 4, 'low']]), fly: f => f.hop({ height: 1e8, lean: 35 }), buy: ['tanks', 'vacuum'] },
  { name: 'Orbit', rocket: make(['pod-s', 'chute-s^', 'decoupler-s', 'tank-s2', ...RIDE], [['fin-s', 7, 'low']]), fly: f => f.launch() && f.home(), buy: ['legs', 'boosters'] },
  { name: 'Side boosters', rocket: { ...require('../rocket-format/example-boosters.json') }, fly: f => f.launch() },
  { name: 'Pim and back', rocket: make(['pod-s', 'chute-s^', 'decoupler-s', 'tank-s2', 'engine-s-vac', 'decoupler-s', 'tank-s2', ...RIDE], [['leg-s', 3, 'low'], ['fin-s', 10, 'low']]), fly: f => f.launch() && f.toPim() && (f.pimOrbit(), f.pimLand()) && f.leavePim() && f.home(), buy: ['robots', 'wide', 'crew', ...C.node('dock') ? ['dock'] : []] },
  { name: 'Robot to Pim', rocket: make(['probe', 'chute-s^', 'decoupler-s', 'tank-s2', 'engine-s-vac', 'decoupler-s', 'tank-s2', ...RIDE], [['leg-s', 3, 'low'], ['fin-s', 10, 'low']]), fly: f => f.launch() && f.toPim() && (f.pimOrbit(), f.pimLand()), buy: ['heavy'] },
  ...C.node('dock') ? [
    { name: 'A station', rocket: C.example('dock', 0).design, fly: f => f.launch(), stay: true },
    { name: 'A second room', rocket: C.example('dock', 0).design, fly: f => f.launch() && f.dock(), stay: true },
    { name: 'A visitor', rocket: C.example('dock', 1).design, fly: f => f.launch() && f.dock() && (f.wait(1), f.sim.pump(-200), f.wait(1), f.part()) && f.home(), stay: true }
  ] : [],
  { name: 'Heavy fuel', rocket: make(['probe', 'adapter', 'tank-m2', 'engine-m-vac', 'decoupler-m', 'tank-m2', 'tank-m2', 'tank-m1', 'engine-m'], [['fin-m', 7, 'low']]), fly: f => f.launch() },
  { name: 'Three to Pim', rocket: make(['pod-m', 'chute-m^', 'decoupler-m', 'tank-m1', 'engine-m-vac', 'decoupler-m', 'tank-m1', 'engine-m-vac', 'decoupler-m', 'tank-m2', 'tank-m2', 'engine-m'], [['leg-m', 3, 'low'], ['fin-m', 10, 'low']]), fly: f => f.launch() && f.toPim() && (f.pimOrbit(), f.pimLand()) && f.leavePim() && f.home(), buy: C.node('maker') ? ['room', 'maker'] : ['atom', 'chutes'] },
  ...C.node('maker') ? [
    { name: 'A room on Pim', rocket: C.example('room').design, fly: f => f.settle(), stay: true },
    { name: 'A fuel maker beside it', rocket: C.example('maker').design, fly: f => f.settle(), stay: true },
    { name: 'A crew that fills up there', rocket: C.example('legs').design, fly: f => f.settle() && f.fill(300) && (f.wait(1), f.pimRise(), true) && f.leavePim() && f.home(), stay: true, buy: ['atom', 'chutes'] }
  ] : [],
  ...C.node('ion') ? [
    { name: 'Everything back', rocket: C.example('chutes').design, fly: f => f.hop({ height: 15e3 }) },
    { name: 'A shuttle to Pim', rocket: C.example('atom').design, fly: f => f.launch() && f.toPim() && f.pimOrbit() && f.region('cradle') && f.region('quiet-rim') && f.region('old-dune') && f.leavePim() && f.orbitLoam(), buy: ['ion'] },
    { name: 'A slow boat', rocket: C.example('ion').design, fly: f => f.launch() && f.toPim() && f.pimOrbit() && f.leavePim() && f.orbitLoam() }
  ] : [],
  { name: 'Three to Rusk', rocket: make(['pod-m', 'chute-m^', 'decoupler-m', 'tank-m1', 'engine-m-vac', 'decoupler-m', 'tank-m1', 'tank-m1', 'engine-m-vac', 'decoupler-m', 'tank-m2', 'tank-m2', 'engine-m'], [['leg-m', 3, 'low'], ['fin-m', 11, 'low']]), fly: f => f.launch() && f.land('rusk') && f.back() },
  ...C.node('chutes') ? [{ name: 'A robot under parachutes', rocket: make(['probe', 'tank-s4', 'engine-s-vac', 'decoupler-s', 'adapter', 'tank-m1', 'tank-m1', 'engine-m'], [['chute-side', 1, 0.6], ['leg-s', 1, 'low'], ['fin-m', 6, 'low']]), fly: f => f.launch() && f.land('rusk') }] : [],
  { name: 'Rusk, Crumb and home', rocket: make(['pod-s', 'chute-s^', 'decoupler-s', 'tank-s2', 'tank-s1', 'engine-s-vac', 'decoupler-s', 'tank-s4', 'engine-s-vac', 'decoupler-s', 'adapter', 'tank-m1', 'tank-m1', 'tank-m1', 'engine-m'], [['leg-s', 4, 'low'], ['fin-m', 13, 'low']]), fly: f => f.launch() && f.land('rusk') && f.land('crumb') && f.back() },
  ...C.node('ion') ? [
    { name: 'A robot to Sleet', rocket: make(['probe', 'tank-s2', 'engine-s-vac', 'decoupler-s', 'engine-s-ion', 'decoupler-s', 'tank-s4', 'tank-s4', 'engine-s'], [['leg-s', 1, 'low'], ['fin-s', 7, 'low']]), fly: f => f.launch() && f.land('sleet') },
    { name: 'Sleet and home', rocket: C.example('ion', 1).design, fly: f => f.launch() && f.land('sleet') && f.back() }
  ] : []
];
let s = C.create('whole'), up = null; // up: the ships left in orbit
for (const { name, rocket, fly, stay, buy = [] } of PLAN) {
  eq(C.lockedIn(s, rocket), [], name + ' uses only unlocked parts');
  const f = new Flight(rocket, s, stay ? up : null), had = C.science(s); assert(fly(f), name + ' failed'); s = f.news.reduce(C.earn, s); if (stay) up = f.leave();
  console.log(`   ${name}: ${had} + ${C.science(s) - had} science [${f.news.join(' ')}]${buy.length ? `, buys ${buy.map(b => C.node(b).name).join(', ')}` : ''}`);
  for (const b of buy) { const no = C.blocked(s, b); assert(!no, `${b} after ${name}: ${JSON.stringify(no)}`); s = C.unlock(s, b); }
}
assert.equal(s.unlocked.length, C.NODES.length, 'the whole tree is unlocked'); assert(C.finished(s), 'every chapter is complete');
console.log('   Left to do: ' + C.GOALS.filter(g => !s.earned.includes(g.id)).map(g => g.name).join(', '));
ok(`whole career in ${PLAN.length} flights, ${C.science(s)} science to spare`);
