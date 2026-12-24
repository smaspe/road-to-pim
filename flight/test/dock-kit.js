/* Rockets and a pilot for the docking tests. The pilot only reads the on-screen guide and presses the keys it names. */
const P = require('../src/physics.js'), K = require('../src/docking.js'), D = require('../src/design.js'), C = require('../../career/career-core.js');
const U = { dist: m => m < 1e4 ? Math.round(m) + ' m' : (m / 1e3).toFixed(1) + ' km', time: s => Math.round(s) + ' s' };
const example = name => JSON.parse(require('fs').readFileSync(`${__dirname}/../../rocket-format/example-${name}.json`, 'utf8'));
const station = example('station'), ferry = example('ferry');
const go = (s, t) => { for (let i = 0; i < t * 60; i++) s.advance(1 / 60); };
/* Put a rocket straight into an orbit of the given heights, with only its last stage left. */
function inOrbit(s, low, high, at = 0, dir = -1, fired = 2) {
  const v = s.vessel, b = s.body, r = b.radius + low, R = b.radius + high, sp = Math.sqrt(b.mu * (2 / r - 2 / (r + R))) * dir;
  v.landed = false; s.launched = true; Object.assign(v, { x: r * Math.cos(at), y: r * Math.sin(at), vx: -sp * Math.sin(at), vy: sp * Math.cos(at), spin: 0, flew: true }); v.angle = Math.atan2(v.vy, v.vx); s.maxAlt = high; s.throttle = 0; s.changed();
  while (s.stage < fired && s.fireStage()); s.debris = []; s.setHold('steady'); s.changed(); return s;
}
/* The words stand in a box of a fixed size, and hold no figure that changes while someone reads them. */
function fits(g) {
  const say = g.head + ' | ' + g.say; if (g.head.length > 28 || g.say.length > 105) throw new Error('too long: ' + say); if (/\d/.test(say.replace(/[Pp]ress \d/g, ''))) throw new Error('a live figure: ' + say);
  for (const [k, x] of g.now || []) if (k.length > 10 || x.length > 9 || g.now.length > 2) throw new Error('too long: ' + JSON.stringify(g.now));
}
/* Does what the guide says, `late` seconds after it says so. Returns what happened. */
function follow(s, { late = 0.4, limit = 60 * 1800, log = () => {}, until = 'docked' } = {}) {
  const queue = []; let burnt = '', last = '', n = 0, tap = 0, spent = s.t, bumps = 0, worst = 0; const fuel = () => s.vessel.parts.reduce((a, p) => a + p.fuel, 0), f0 = fuel();
  while (n++ < limit) {
    const g = K.guide(s, U); queue.push(g); const now = queue.length > late * 60 ? queue.shift() : null;
    if (g) fits(g);
    if (g && g.head !== last) { last = g.head; log(`t=${(s.t - spent).toFixed(0).padStart(6)} ${g.head} | ${g.say}`); }
    s.setNudge(0, 0);
    if (now) {
      const say = now.say, press = k => new RegExp(`[Pp]ress ${k}\\b`).test(say);
      if (press('T') && !s.jets) s.jets = true;
      for (const [k, h] of [['2', 'forward'], ['3', 'back'], ['5', 'match'], ['6', 'target']]) if (press(k) && s.hold !== h) s.setHold(h);
      const a = s.dockAngle && s.holdTarget(), turned = a === null || Math.abs(P.wrap(a - s.vessel.angle)) < 0.06;
      if (press('Z') && (turned || !/turned/.test(say)) && !/Get ready/.test(say) && burnt !== now.head) { s.throttle = 1; burnt = now.head; } // one press for each time it asks
      if (!press('Z')) burnt = '';
      if (press('W') && turned) s.throttle = Math.min(1, s.throttle + 0.8 / 60);
      if (press('X')) s.throttle = 0;
      if (now.push) s.setNudge(now.push.x, now.push.y);
      if (now.skip > s.t && /Press N/.test(say) && !s.forced && s.warpTo === null) s.skipTo(now.skip);
      if (press('Space')) s.fireStage();
    }
    s.advance(1 / 60);
    for (const e of s.events.splice(0)) { if (e.type === 'bump') { bumps++; worst = Math.max(worst, e.speed); } if (/course|matched|bump|docked|latch|boom|lost/.test(e.type)) log(`   * ${JSON.stringify({ ...e, body: undefined })}`); if (e.type === until) return { ok: true, t: s.t - spent, real: n / 60, bumps, worst, fuel: f0 - fuel() }; }
    if (s.over) return { ok: false, why: 'lost', bumps, worst };
  }
  return { ok: false, why: 'time ran out at: ' + last, bumps, worst };
}
module.exports = { P, K, D, C, U, station, ferry, go, inOrbit, follow };
