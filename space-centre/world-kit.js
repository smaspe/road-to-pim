/* world-kit.js: a world with ships in it, for tests and pictures. */
const { P, orbit, stand } = require('../flight/test/base-kit.js'), { D, station, ferry, inOrbit } = require('../flight/test/dock-kit.js');
const C = require('../career/career-core.js');
module.exports = (hours = 0, career = null) => { // career: the one whose ships these are, or null for the sandbox
  let w = stand('room', 'pim', 1.1); w = stand('maker', 'pim', 1.1 + 45 / 80e3, w); w = stand('wren', 'rusk', 2.2, w);
  let s = inOrbit(P.Sim.launch(D.fromDesign(station), w), 80e3, 82e3, 0.6); w = s.leave();
  s = orbit(P.Sim.launch(D.fromDesign(D.wren), w), 'pim', 20, 60, 2); w = s.leave();
  s = inOrbit(P.Sim.launch(D.fromDesign(ferry), w), 95e3, 240e3, 2.4); w = s.leave(); w.target = null;
  if (hours) { s = P.Sim.launch(D.fromDesign(D.wren), w); inOrbit(s, 2e5, 2e5, 0); s.skipTo(s.t + hours * 3600); for (let i = 0; i < 4e5 && s.warpTo !== null; i++) s.advance(1 / 60); const id = s.own; w = s.leave(); w.ships = w.ships.filter(x => !x.v.parts.some(p => p.own === id)); delete w.book[id]; }
  for (const b of Object.values(w.book)) b.log = career && C.newLog(career);
  return w;
};
if (require.main === module) { const w = module.exports(+process.argv[2] || 0); console.log(w.t, w.ships.map(s => s.body + (s.v.move.landed ? ' down' : ' up')).join(', ')); }
