// node test.js: random editing never makes an invalid design, plus the cases worth naming.
const assert = require('assert'), C = require('../rocket-format/rocket-core.js'), E = require('./rocket-edit.js');
let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, any = a => a[Math.floor(rnd() * a.length)];
const add = (d, type, sel, mirror = true) => { const piece = E.pieceOf(d, type); for (const s of E.usualSpots(d, type, sel)) { const n = E.attach(d, piece, s, mirror); if (n) return [E.restage(n, true), piece.root]; } return [null]; };

// Clicking parts in order gives the two-stage starter's figures.
let d = E.blank(), id;
for (const t of ['chute-s', 'decoupler-s', 'tank-s2', 'engine-s-vac', 'decoupler-s', 'tank-s4', 'tank-s4', 'engine-s', 'fin-s']) { [d, id] = add(d, t); assert(d, t); }
assert.deepEqual(C.validate(d), []);
const want = C.stageFigures(require('../rocket-format/example-two-stage.json')), got = C.stageFigures(d);
got.forEach((g, i) => { for (const k in g) assert(Math.abs(g[k] - want[i][k]) < 1e-6, k); });
assert(E.isAuto(d));

// A clamp then a motor builds a mirrored pair, and they burn with the core.
let b, clampId, m; const low = C.childMap(d); 
[b, clampId] = add(d, 'decoupler-side', d.parts.find(p => p.type === 'tank-s4').id);
[b, m] = add(b, 'solid-s', clampId); assert(b);
assert.equal(b.parts.filter(p => p.type === 'solid-s').length, 2);
[b] = add(b, 'nose-s', m); assert.equal(b.parts.filter(p => p.type === 'nose-s').length, 2);
assert.equal(b.stages[0].length, 3); assert.deepEqual(C.validate(b), []);
assert.equal(E.removeOne(b, m, true).parts.length, d.parts.length + 2); // clamps stay, noses go
assert.equal(E.lift(b, clampId, true).design.parts.length, d.parts.length);

// Clicking parts puts ports on a free top, then on the bottom, and thrusters in pairs up high.
for (const [name, root, clicks] of [['station', 'probe', ['tank-s2', 'dock-s', 'dock-s', 'puffer', 'dock-side', 'decoupler-s', 'tank-s2', 'engine-s-vac', 'decoupler-s', 'tank-s4', 'tank-s4', 'engine-s', 'fin-s']], ['ferry', 'pod-s', ['dock-chute', 'decoupler-s', 'tank-s2', 'engine-s-vac', 'puffer', 'decoupler-s', 'tank-s4', 'tank-s2', 'engine-s', 'fin-s']]]) {
  let s = E.blank(); s = E.attach(s, E.pieceOf(s, root), { swap: true });
  for (const t of clicks) { [s] = add(s, t); assert(s, `${name}: ${t}`); }
  assert.deepEqual(C.validate(s), []); assert.deepEqual(C.advice(s), [], name);
  const like = require(`../rocket-format/example-${name}.json`), count = d => d.parts.map(p => p.type + (p.attach || '')).filter(t => !/^puffer/.test(t)).sort().join();
  assert.equal(count(s), count(like)); assert(E.isAuto(like), name);
  assert.equal(s.parts.filter(p => p.type === 'puffer').length, 2);
}

// Seats left free: never below a pilot, forgotten when all are taken or the pod is swapped, and kept in a saved design.
{ let d = E.attach(E.blank(), E.pieceOf(E.blank(), 'pod-m'), { swap: true }); const id = E.rootOf ? d.parts[0].id : 0, of = x => C.crewOf(E.find(x, id));
  assert.equal(of(d), 3); d = E.setCrew(d, id, 2); assert.equal(of(d), 2); assert.equal(E.tidy(d).parts[0].crew, 2); assert.equal(of(E.setCrew(d, id, 0)), 1); assert.equal(of(E.setCrew(d, id, 9)), 3); assert(!('crew' in E.find(E.setCrew(d, id, 3), id))); assert.deepEqual(C.validate(E.setCrew(d, id, 1)).filter(x => /crew/.test(x)), []);
  const s = E.attach(d, E.pieceOf(d, 'pod-s'), { swap: true }); assert(!('crew' in s.parts[0]), 'a new pod goes up full'); }

let tried = 0, done = 0;
for (let run = 0; run < 400; run++) {
  let d = E.blank(), auto = true;
  for (let step = 0; step < 30; step++) {
    const before = JSON.stringify(d), mirror = rnd() < 0.7, roll = rnd(); let n = null; tried++;
    if (roll < 0.6) {
      const piece = E.pieceOf(d, any(Object.keys(C.PARTS))), pos = [...C.layout(d).values()], p = any(pos);
      for (const s of E.spotsNear(d, piece, p.x + (rnd() - 0.5) * 5, p.y + (rnd() - 0.5) * 5, 3)) if ((n = E.attach(d, piece, s.spot, mirror))) break;
    } else if (roll < 0.7) n = E.removeOne(d, any(d.parts).id, mirror);
    else if (roll < 0.85) {
      const l = E.lift(d, any(d.parts).id, mirror);
      if (l) { const p = any([...C.layout(l.design).values()]); for (const s of E.spotsNear(l.design, l.piece, p.x + (rnd() - 0.5) * 4, p.y + (rnd() - 0.5) * 4, 4)) if ((n = E.attach(l.design, l.piece, s.spot, mirror))) break; }
    } else if (roll < 0.95 && d.stages.length) { auto = false; n = E.moveToStage(d, [any(d.stages.flat())].filter(Boolean), Math.floor(rnd() * (d.stages.length + 1))); }
    else { const t = d.parts.filter(p => C.spec(p).propellant); if (t.length) n = E.setFuel(d, any(t).id, Math.round(rnd() * 20) / 20, mirror); }
    assert.equal(JSON.stringify(d), before, 'the old design was changed');
    if (!n) continue;
    done++;
    d = E.restage(n, auto);
    assert.deepEqual(C.validate(d), [], JSON.stringify(d));
    assert.deepEqual(C.validate(JSON.parse(E.toText(d))), []);
    assert.equal(JSON.stringify(E.tidy(JSON.parse(E.toText(d)))), JSON.stringify(E.tidy(d)), 'save and reload changed the design');
    const f = C.stageFigures(d), dry = d.parts.reduce((t, p) => t + C.massOf(p), 0);
    if (f.length) assert(f[0].massStart <= dry + 1e-6);
    for (const s of f) for (const k in s) assert(Number.isFinite(s[k]) && s[k] >= -1e-6, `${k} is ${s[k]}`);
    C.advice(d);
  }
}
console.log(`All checks passed. ${done} of ${tried} random edits applied.`);
