// node test.js: checks the core against sums worked out separately, and rewrites parts.json.
const fs = require('fs'), path = require('path'), assert = require('assert');
const C = require('./rocket-core.js');
const read = f => JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8'));
const near = (a, b, what) => assert(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${what}: ${a} is not ${b}`);
const g = 9.80665;

// Two stages, by hand from the catalogue masses.
const two = read('example-two-stage.json');
assert.deepEqual(C.validate(two), []);
assert.deepEqual(C.autoStages(two).map(s => [...s].sort()), two.stages.map(s => [...s].sort()));
const top = 800 + 90, upper = top + 50 + 2240 + 320, all = upper + 50 + 2 * 4450 + 950 + 2 * 25;
let f = C.stageFigures(two);
near(f[0].massStart, all, 'launch mass'); near(f[1].massStart, upper, 'upper mass');
near(f[0].deltaV, 310 * g * Math.log(all / (all - 8000)), 'stage 1 delta-v');
near(f[1].deltaV, 345 * g * Math.log(upper / (upper - 2000)), 'stage 2 delta-v');
near(f[0].twr, 230000 / (all * g), 'stage 1 TWR'); near(f[1].burnTime, 2000 * 345 * g / 45000, 'stage 2 burn');
near(f[2].massStart, top, 'pod mass');
f = C.stageFigures(two, { pressure: 1 });
near(f[0].twr, 230000 * 275 / 310 / (all * g), 'sea-level TWR');

// Solid boosters burn beside the core, then drop. Two burns in one stage, then the core alone.
const b = read('example-boosters.json');
assert.deepEqual(C.validate(b), []);
assert.deepEqual(C.autoStages(b).map(s => [...s].sort()), b.stages.map(s => [...s].sort()));
f = C.stageFigures(b);
const core = all, boost = 2 * (60 + 620 + 3800 + 40), m0 = core + boost;
const fs1 = 210000 / (250 * g), fc = 230000 / (310 * g), t = 3800 / fs1, F = 230000 + 420000, flow = fc + 2 * fs1;
near(f[0].massStart, m0, 'boosted mass'); near(f[0].burnTime, t, 'booster burn');
near(f[0].deltaV, F / flow * Math.log(m0 / (m0 - flow * t)), 'boosted delta-v');
const left = core - fc * t;
near(f[1].massStart, left, 'after boosters drop');
near(f[1].deltaV, 310 * g * Math.log(left / (core - 8000)), 'core alone');
near(f[2].deltaV, 345 * g * Math.log(upper / (upper - 2000)), 'upper stage unchanged');

// Docking: what may touch a port, and what the player is told.
for (const n of ['example-station', 'example-ferry', 'example-home']) { const d = read(n + '.json'); assert.deepEqual(C.validate(d), []); assert.deepEqual(C.advice(d), [], n); assert.deepEqual(C.autoStages(d).map(s => [...s].sort()), d.stages.map(s => [...s].sort()), n); }
for (const [child, parent, attach, ok] of [['dock-s', 'pod-s', 'top', true], ['dock-s', 'tank-s2', 'bottom', true], ['decoupler-s', 'dock-s', 'bottom', true], ['tank-s2', 'dock-s', 'bottom', false], ['chute-s', 'dock-s', 'top', false], ['dock-s', 'dock-s', 'top', false], ['dock-s', 'decoupler-s', 'bottom', false], ['dock-s', 'engine-s', 'bottom', false], ['dock-chute', 'pod-s', 'top', true], ['dock-side', 'tank-s1', 'side', true], ['dock-side', 'pod-s', 'side', false], ['puffer', 'solid-s', 'side', true]])
  assert.equal(C.canAttach(child, parent, attach), ok, `${child} on the ${attach} of ${parent}`);
{ const d = structuredClone(read('example-ferry.json')); d.parts = d.parts.filter(p => p.type !== 'puffer'); assert(C.advice(d).some(x => /RCS thrusters/.test(x))); }

// An ion engine burns only what it carries, and its neighbours cannot reach that. A side parachute opens with the rest.
{ const ion = read('example-ion.json'); assert.deepEqual(C.validate(ion), []); assert.deepEqual(C.advice(ion), []);
  assert.deepEqual(C.autoStages(ion).map(s => [...s].sort()), ion.stages.map(s => [...s].sort()));
  const last = C.stageFigures(ion).at(-1), m = 120 + 350 + 250;
  near(last.deltaV, 2400 * g * Math.log(m / (m - 250)), 'ion delta-v'); near(last.burnTime, 250 * 2400 * g / 12000, 'ion burn');
  const both = structuredClone(two); both.parts.find(p => p.type === 'engine-s').type = 'engine-s-ion';
  near(C.stageFigures(both)[0].burnTime, 250 * 2400 * g / 12000, 'tanks do not feed an ion engine'); assert(C.advice(both).some(x => /no engine to feed/.test(x)));
  both.parts.push({ id: 'c', type: 'chute-side', parent: 'p4', attach: 'side', side: 'right', offset: 0 }); assert.deepEqual(C.autoStages(both)[2], ['c'], 'a parachute on a stage opens before that stage is dropped'); assert(!C.advice(both).some(x => /before it can open/.test(x))); }

// The example lander's legs clear its engine. Raised, or under a longer engine, the player is told.
{ const d = read('example-rusk.json'); assert.deepEqual(C.validate(d), []); assert.deepEqual(C.advice(d), []);
  const short = x => C.advice(x).some(t => /do not reach below/.test(t)), change = f => { const x = structuredClone(d); f(x); return x; };
  assert(short(change(x => { for (const p of x.parts) if (p.type === 'leg-s') p.offset += 0.5; })), 'raised legs');
  assert(short(change(x => { x.parts.find(p => p.parent === x.parts.find(q => q.type === 'leg-s').parent && p.type === 'engine-s-vac').type = 'engine-s-atom'; })), 'legs under a long engine'); }

// Bad files are refused in words, not with a crash.
const bad = (change, words) => { const d = structuredClone(two); change(d); const p = C.validate(d); assert(p.some(x => words.test(x)), `${words} not in ${JSON.stringify(p)}`); };
bad(d => { d.version = 2; }, /version 2/);
bad(d => { d.parts[3].type = 'toString'; }, /unknown type/);
bad(d => { d.parts[3].parent = 'p5'; }, /hangs on itself/);
bad(d => { d.parts[4].parent = 'p3'; }, /already taken/);
bad(d => { d.stages.pop(); }, /not in any stage/);
bad(d => { d.stages[0].push('p1'); }, /nothing to switch on/);
bad(d => { d.parts[9].offset = 9; }, /off the end/);
bad(d => { d.parts[3].fuel = 2; }, /from 0 to 1/);
bad(d => { d.parts.shift(); }, /not in the design/);
for (const x of [null, [], 'x', {}, { format: 'rocket-design', version: 1, parts: [null], stages: [] }]) assert(C.validate(x).length);

// Who goes up: every seat, unless the design says fewer. A pod at the top needs its pilot.
{ const home = read('example-home.json'), room = home.parts.find(p => p.type === 'room'); assert.equal(C.crewOf(room), 2); assert.equal(C.crewOf({ type: 'room' }), 4); assert.equal(C.crewOf({ type: 'pod-m', crew: 1 }), 1); assert.equal(C.crewOf({ type: 'tank-s1' }), 0);
  for (const [crew, ok] of [[0, true], [4, true], [5, false], [-1, false], [1.5, false], ['2', false], [null, false]]) { const d = structuredClone(home); d.parts.find(p => p.type === 'room').crew = crew; assert.equal(!C.validate(d).length, ok, `room with ${crew}`); }
  const wren = structuredClone(read('example-ferry.json')); wren.parts[0].crew = 0; assert.match(C.validate(wren)[0], /from 1 to 1/); delete wren.parts[0].crew; wren.parts[1].crew = 0; assert.match(C.validate(wren)[0], /part with seats/); }

// Art stays inside each part's box, so sprites and stand-ins line up.
for (const [type, s] of Object.entries(C.PARTS)) for (const shape of C.art(type)) {
  assert(C.COLOURS[shape.fill], type);
  if (/A/.test(shape.d)) continue;
  const n = shape.d.match(/-?[\d.]+/g).map(Number);
  n.forEach((v, i) => assert(Math.abs(v) <= (i % 2 ? s.h : s.w) / 2 + 0.002, `${type} art leaves its box: ${shape.d}`));
}
fs.writeFileSync(path.join(__dirname, 'parts.json'), JSON.stringify(C.PARTS, null, 1) + '\n');
console.log('All checks passed for', Object.keys(C.PARTS).length, 'parts.');
