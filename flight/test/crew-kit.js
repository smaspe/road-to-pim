/* Ships with people in them, put where the crew tests need them: a station with a room, a taxi with a free seat, and a base on the ground. */
const { P, D, rockets, stand, orbit } = require('./base-kit.js'), Crew = require('../src/crew.js'), K = require('../src/docking.js'), R = require('../../rocket-format/rocket-core.js');
const { station, ferry, inOrbit, go } = require('./dock-kit.js'), copy = o => JSON.parse(JSON.stringify(o));
/* The same rocket with its pods and rooms holding `crew` people at launch. */
const with_ = (design, crew, name = design.name) => { const d = copy(design); d.name = name; for (const p of d.parts) if (R.seats(p.type)) p.crew = crew; return d; };
/* A ferry docked to a ship that is already in orbit. Ports: the nth free one on each side. */
function dock(design, world, theirs = 0) {
  const f = P.Sim.launch(D.fromDesign(design), world); inOrbit(f, 1e5, 1e5, 1); const s = f.targetShip, v = f.vessel, a = K.freePorts(v)[0], b = K.freePorts(s.v)[theirs]; go(f, 1 / 60);
  const q = K.portAt(s.v, b), n = [Math.cos(q.angle), Math.sin(q.angle)]; v.angle = q.angle + Math.PI - a.face * Math.PI / 2; const h = v.offset(...K.facePoint(a));
  Object.assign(v, { x: q.x + n[0] - h.x, y: q.y + n[1] - h.y, vx: s.v.vx - n[0] * 0.4, vy: s.v.vy - n[1] * 0.4, spin: 0 }); f.changed(); f.setHold('steady');
  for (let i = 0; i < 1800 && !f.docked; i++) f.advance(1 / 60); if (!f.docked) throw new Error('did not dock'); go(f, 1); f.events.length = 0; return f;
}
const parked = (design, world = null) => inOrbit(P.Sim.launch(D.fromDesign(design), world), 1e5, 1.02e5, 1, -1, 9).leave();
/* The page, opened on a flight. */
async function open(b, sim, { width = 1280, height = 760, design = null } = {}) {
  const p = await b.newPage({ viewport: { width, height } }), errors = []; p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && !/net::|Failed to load/.test(m.text()) && errors.push(m.text()));
  await p.addInitScript(d => { window.claude = { hot: { data: d, snapshot() {} } }; }, { sim: sim.save(), seen: ['space', 'orbit', 'pim'], design }); await p.goto('file://' + require('path').join(__dirname, '../dist/index.html')); await p.waitForTimeout(500); return { p, errors };
}
module.exports = { P, D, K, R, Crew, rockets, station, ferry, stand, orbit, inOrbit, go, copy, with_, dock, parked, open };
