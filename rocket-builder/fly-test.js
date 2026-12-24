// node fly-test.js [seed] [seconds]: random rockets fly without breaking the simulator, and the
// flight's own stage figures agree with the builder's.
const C = require('../rocket-format/rocket-core.js'), E = require('./rocket-edit.js'), P = require('../flight/src/physics.js'), D = require('../flight/src/design.js');
let seed = +process.argv[2] || 5; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647, any = a => a[Math.floor(R() * a.length)];
const end = Date.now() + 1000 * (+process.argv[3] || 40), odd = new Map(); let flown = 0, compared = 0;
const note = (what, d) => { const o = odd.get(what) || { n: 0, d: E.toText(d) }; o.n++; odd.set(what, o); };
while (Date.now() < end) {
  let d = E.blank();
  for (let i = 0; i < 4 + R() * 14; i++) {
    const piece = E.pieceOf(d, any(Object.keys(C.PARTS))), at = any([...C.layout(d).values()]);
    for (const s of E.spotsNear(d, piece, at.x + (R() - .5) * 4, at.y - 2 + (R() - .5) * 4, 4)) { const n = E.attach(d, piece, s.spot, true); if (n) { d = E.restage(n, true); break; } }
  }
  if (!d.parts.some(p => C.spec(p).kind === 'engine')) continue;
  flown++;
  try {
    const s = new P.Sim(D.fromDesign(E.tidy(d)));
    const mine = C.stageFigures(d).reduce((t, f) => t + f.deltaV, 0), theirs = s.stages().reduce((t, f) => t + f.dv, 0);
    compared++; if (Math.abs(mine - theirs) > 1 + mine * .002) note('figures differ', d);
    if (Math.abs(s.vessel.mass - d.parts.reduce((t, p) => t + C.massOf(p), 0)) > .01) note('mass differs', d);
    s.throttle = 1; s.fireStage(); s.setHold('up');
    for (let i = 0; i < 60 * 60 && !s.over; i++) { if (i % 300 === 299 && !s.burning() && s.nextStage) s.fireStage(); s.advance(1 / 30); if (!Number.isFinite(s.vessel.x + s.vessel.y + s.vessel.angle)) { note('position lost', d); break; } }
  } catch (e) { note('error: ' + e.message, d); }
}
for (const [k, o] of odd) console.log(k, '×', o.n, '\n' + o.d);
console.log(`${flown} rockets flown, ${compared} compared, ${odd.size ? 'problems above' : 'no problems'}.`);
process.exitCode = odd.size ? 1 : 0;
