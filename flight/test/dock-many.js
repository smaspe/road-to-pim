/* Many meetings, flown by a pilot who only does what the guide says: node dock-many.js [runs] [first] */
const { P, D, station, ferry, inOrbit, follow } = require('./dock-kit.js'), assert = require('assert');
const runs = +process.argv[2] || 24, first = +process.argv[3] || 0; let good = 0; const real = [], fuel = [], bad = [];
for (let i = first; i < first + runs; i++) {
  const rnd = k => { const x = Math.sin(i * 78.233 + k * 37.719) * 43758.5453; return x - Math.floor(x); }, km = (a, b, k) => (a + (b - a) * rnd(k)) * 1e3;
  const pim = i % 4 === 3, dir = rnd(9) < 0.8 ? -1 : 1, low = pim ? km(12, 60, 1) : km(55, 300, 1), mine = pim ? km(12, 60, 2) : i % 3 ? km(55, 300, 2) : low + km(-3, 3, 2);
  const a = new P.Sim(D.fromDesign(station)); if (pim) a.body = P.moon; inOrbit(a, low, low + km(0, 15, 3), rnd(4) * 6.28, dir, 9);
  const w = a.leave(), f = P.Sim.launch(D.fromDesign(ferry), w); if (pim) f.body = P.moon; inOrbit(f, Math.max(mine, pim ? 1e4 : 5e4), Math.max(mine, pim ? 1e4 : 5e4) + km(0, 15, 5), rnd(6) * 6.28, dir); f.targetShip.v.angle = rnd(7) * 6.28;
  const lines = [], r = follow(f, { late: 0.2 + rnd(8) * 1.3, log: x => lines.push(x) });
  if (r.ok && r.worst < 2) good++; else bad.push([i, r.why || 'bumped at ' + r.worst.toFixed(2)]);
  real.push(r.real || 0); fuel.push(-r.fuel || 0);
  if (process.env.V) console.log(i, pim ? 'Pim' : 'Loam', (low / 1e3) | 0, (mine / 1e3) | 0, JSON.stringify(r)); if (process.env.V > 1) console.log(lines.filter(x => !/Get ready to brake|in \d+ s \|/.test(x)).join('\n'));
}
const mid = l => l.sort((a, b) => a - b)[l.length >> 1];
console.log(`${good} of ${runs} docked, bumping at less than 2 m/s. Real time: middle ${mid(real).toFixed(0)} s, longest ${Math.max(...real).toFixed(0)} s`, bad.length ? 'not: ' + JSON.stringify(bad) : '');
process.exitCode = good >= runs * 0.95 ? 0 : 1;
