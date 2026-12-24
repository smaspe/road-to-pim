/* A pilot who only does what the guide says, half a second late: to another world and home again.
   node test/trip.js [goal] [rocket] prints each new instruction with V=1. */
const P = require('../src/physics.js'), D = require('../src/design.js'), G = require('../src/guide.js'), C = require('../../career/career-core.js'), { ascend, step } = require('./pilot.js'), assert = require('assert');
const ROCKETS = {
  rusk: C.build('Swallow', ['pod-s', 'chute-s^', 'decoupler-s', 'tank-s2', 'tank-s1', 'engine-s-vac', 'decoupler-s', 'tank-s4', 'engine-s-vac', 'decoupler-s', 'adapter', 'tank-m1', 'tank-m1', 'tank-m1', 'engine-m'], [['leg-s', 4, 'low'], ['fin-m', 13, 'low']]),
  // The long burns on a weak engine, at up to 50x
  ion: C.build('Firefly', ['pod-s', 'chute-s^', 'decoupler-s', 'tank-s2', 'engine-s-vac', 'decoupler-s', 'engine-s-ion', 'decoupler-s', 'adapter', 'tank-m1', 'tank-m1', 'tank-m1', 'engine-m'], [['leg-s', 3, 'low'], ['fin-m', 11, 'low']])
};
const dv = s => Math.round(s.stages().reduce((a, x) => a + x.dv, 0)), V = !!process.env.V;

/* Fly until stop(sim), doing what each tip says. */
function fly(s, stop, { late = 0.5, limit = 1e5 } = {}) {
  let tip = null, queue = [], last = '', real = 0, n = 0; const told = [];
  const press = (k, f) => { if (!queue.some(q => q.k === k)) queue.push({ k, at: real + late, f }); };
  s.help = true; // landing by hand is what test/hand.js is for
  while (!stop(s) && !s.over && n++ < limit) {
    assert(n < limit, `stuck at ${s.body.name}: ${tip && tip.head} | ${tip && tip.say}`);
    const word = G.tend(s, tip); if (word) { told.push(word); if (V) console.log(`        "${word}"`); queue = []; }
    if (n % 6 === 1 || s.burning() || word) tip = G.next(s); // the page asks every frame; coasting need not
    if (tip) {
      const key = tip.head.replace(/\d+:\d+/g, '') + tip.say.replace(/[\d.,:]+/g, '');
      if (key !== last) { last = key; if (V) console.log(`${(s.t / 3600).toFixed(1).padStart(7)} h ${s.body.name.padEnd(6)} dv ${String(dv(s)).padStart(5)} | ${tip.head} | ${tip.say}`); }
      const t = tip.say, m = t.match(/Press ([237])\b/); if (m) press(m[1], () => s.setHold({ 2: 'forward', 3: 'back', 7: 'plan' }[m[1]]));
      if (/Press Space/.test(t)) { if (real > (s.pressed || 0) + 1.5) press('space', () => { s.fireStage(); s.pressed = real; }); }
      else if (/Press X/.test(t)) press('x', () => { s.throttle = 0; });
      else if (/[Pp]ress Z( now)?|Then press Z|^Z for full|then Z/.test(t) && !/In \d+:\d+, press Z|ready to press Z/.test(t) && !s.burning() && s.warpTo === null && !m) press('z', () => { s.throttle = 1; });
      if (tip.lean !== undefined && s.burning() && !tip.hold) { s.setHold('steady'); s.holdAngle = s.up - tip.lean * Math.PI / 180; }
      if (tip.skip > s.t && isFinite(tip.skip) && !s.forced && s.warpTo === null && !s.burning() && !m) press('n', () => { if (tip && tip.skip) s.skipTo(tip.skip); });
      if (s.burning() && tip.done && s.liveWarp > 2 && s.warp < 4) s.setWarp(4);
      if (/Press \. to speed/.test(t) && s.warp < 2) s.setWarp(2);
    }
    real += 1 / 60; const due = queue.filter(q => q.at <= real); queue = queue.filter(q => q.at > real); for (const q of due) q.f();
    s.advance(1 / 60); s.events.length = 0;
  }
  return { told, real };
}
module.exports = { fly, ROCKETS, dv };
if (require.main === module) {
  const route = (process.argv[2] || 'rusk').split(','), s = new P.Sim(D.fromDesign(ROCKETS[process.argv[3] || 'rusk']));
  console.log('pad', dv(s)); ascend(s, V ? console.log : undefined, 60e3, process.argv[3] === 'ion' ? 1 : 2); assert(s.inOrbit, 'no orbit'); console.log(`orbit, dv ${dv(s)}, stage ${s.stage}`);
  let r; for (const goal of route) {
    s.goal = goal; r = fly(s, s => s.body.id === goal && (s.vessel.landed || (s.body.gas && s.inOrbit && !s.burning()))); assert(!s.over, JSON.stringify(s.over)); assert(s.body.id === goal && (s.vessel.landed || s.body.gas), 'did not reach ' + goal);
    console.log(`${s.vessel.landed ? 'landed on' : 'in orbit round'} ${s.body.name}, dv ${dv(s)}, ${(s.t / 3600).toFixed(0)} h in, ${(r.real / 60).toFixed(0)} min at the keys, ${s.vessel.parts.length} parts, tilt ${((s.up - s.vessel.angle) * 57.3).toFixed(0)}`);
  }
  s.goal = 'osta'; r = fly(s, s => s.body.id === 'osta' && s.path()[0].orbit.peri < 3.4e5 && s.path()[0].orbit.peri > 3.1e5 && s.path()[0].why === 'air' && !s.burning() && !G.next(s)); assert(!s.over, JSON.stringify(s.over)); 
  console.log(`back at Loam, lowest ${((s.path()[0].orbit.peri - 3e5) / 1e3).toFixed(0)} km, dv ${dv(s)}, ${(s.t / 3600).toFixed(0)} h in, ${(r.real / 60).toFixed(0)} min at the keys`);
  s.skipTo(s.path()[0].t1 - 45); while (s.warpTo !== null) s.advance(1 / 60); // letting go of the stages far out would change the path
  while (s.nextStage) { s.fireStage(); step(s, 1); } s.setHold('back'); if (V) console.log('    parts', s.vessel.parts.map(p => p.type).join(' '), 'arriving with', Math.sqrt(Math.max(0, -s.body.mu / s.path()[0].orbit.a)).toFixed(0), 'm/s to spare, lowest', ((s.path()[0].orbit.peri - 3e5) / 1e3).toFixed(1)); let hot = 0, n = 0;
  while (!s.vessel.landed && !s.over && n++ < 3e5) { if (V && n % 2000 === 0) console.log('   ', s.alt / 1e3 | 0, 'km', s.speed | 0, 'm/s', s.warp, s.path()[0].why); if (s.warp < (s.forced ? 2 : 5)) s.setWarp(s.forced ? 2 : 5); s.advance(1 / 60); hot = Math.max(hot, ...s.vessel.parts.map(p => p.temp)); }
  assert(s.vessel.landed && !s.over && s.body.id === 'osta', 'not home: ' + JSON.stringify(s.over)); console.log(`ok home from ${route}, hottest ${hot.toFixed(0)} K`);
}
