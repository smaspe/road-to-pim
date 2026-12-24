/* Rockets and a pilot for the base tests. The pilot only reads the on-screen guide and presses the keys it names. */
const P = require('../src/physics.js'), K = require('../src/docking.js'), G = require('../src/guide.js'), B = require('../src/base.js'), D = require('../src/design.js');
const design = name => JSON.parse(require('fs').readFileSync(`${__dirname}/../../rocket-format/example-${name}.json`, 'utf8'));
const rockets = { room: design('room'), maker: design('maker'), wren: D.wren };
const go = (s, t) => { for (let i = 0; i < t * 60; i++) s.advance(1 / 60); };
const tipOf = s => B.guide(s) || (s.vessel.landed || !s.launched ? null : K.guide(s, G.Units)) || G.next(s); // the order the page asks in
/* The last stage of a rocket in orbit round a world. Heights in km, at: where, way: -1 is clockwise. */
function orbit(s, world, low, high, at = 0, way = -1, spare = 0) { // spare: stages with an engine still to come
  const v = s.vessel, b = P.bodies[world], r = b.radius + low * 1e3, R = b.radius + high * 1e3, sp = Math.sqrt(b.mu * (2 / r - 2 / (r + R))) * way;
  v.landed = false; s.launched = true; s.body = b; s.goal = world; Object.assign(v, { x: r * Math.cos(at), y: r * Math.sin(at), vx: -sp * Math.sin(at), vy: sp * Math.cos(at), spin: 0, flew: true }); v.angle = Math.atan2(v.vy, v.vx);
  const more = () => s.rocket.stages.slice(s.stage).filter(l => l.some(id => (v.part(id) || {}).thrust)).length; while (more() > spare) s.fireStage();
  s.maxAlt = 4e6; s.throttle = 0; s.debris = []; s.setHold('steady'); s.changed(); s.events.length = 0; return s;
}
/* A ship that already stands on a world, left there by an earlier launch. Returns the world to launch into. */
function stand(name, world, at, before = null) {
  const s = P.Sim.launch(D.fromDesign(rockets[name]), before), v = s.vessel, b = P.bodies[world]; orbit(s, world, 5, 5, at);
  Object.assign(v, { x: 0, y: 0, vx: 0, vy: 0, angle: at, landed: true, flew: false }); v.stand(b, at, s.t);
  s.setTarget(null); s.changed(); return s.leave();
}
/* Does what the guide says, `late` seconds after it says so, until the ship stands on the ground. */
function land(s, { late = 0.5, limit = 60 * 1500, log = () => {}, watch = () => {}, help = !process.env.HAND } = {}) { // help: with landing help. HAND=1 switches it off for a whole test, and the pilot lands by hand
  s.help = help;
  const v = s.vessel, queue = [], fuel = () => v.parts.reduce((a, p) => a + p.fuel, 0), f0 = fuel(); let parts = v.parts.length, last = '', burnt = '', n = 0, down = 0, most = 0, pressed = -90, tap = 0, look = 0;
  while (n++ < limit) {
    const tip = n % 4 === 1 || !s.tip ? tipOf(s) : s.tip, fall = -s.climbRate; s.tip = tip; queue.push(tip && { ...tip, fall, want: s.want, power: s.throttle }); const now = queue.length > late * 60 ? queue.shift() : null;
    if (tip && tip.head.replace(/ in .*/, '') !== last) { last = tip.head.replace(/ in .*/, ''); log(`t=${s.t.toFixed(0).padStart(6)} h=${v.height(s.body, s.t).toFixed(0)} v=${s.speed.toFixed(0)} off=${s.site ? s.toSpot.toFixed(0) : '-'} ${tip.head} | ${tip.say}`); }
    if (now) {
      const say = now.say, press = k => new RegExp(`[Pp]ress ${k}\\b`).test(say) || new RegExp(`(^|\\. )${k} for full`).test(say);
      for (const [k, h] of [['2', 'forward'], ['3', 'back'], ['6', 'target'], ['7', 'plan']]) if (press(k) && s.hold !== h) s.setHold(h);
      const full = press('Z') && !/Get ready|In \d+:\d+, press Z/.test(say);
      if (full && burnt !== now.head) { s.throttle = 1; burnt = now.head; } if (!full) burnt = '';
      if (press('X')) s.throttle = 0;
      if (/gold line/.test(say) && now.want && n > look) { tap = Math.round(P.clamp((now.want - now.power) / s.notch, -1, 1) * 60); look = n + Math.abs(tap) + 60 * late + 6; if (Math.abs(tap) < 3) tap = 0; } // looks at the line, presses for as long as it seems to need, and looks again
      const aim = (now.now || []).find(n => n[0] === 'Aim for'); let hands = /Hold W/.test(say) ? 1 : /Hold S/.test(say) ? -1 : /W slows/.test(say) && aim ? (now.fall > parseFloat(aim[1]) * 1.1 && now.power < 1.8 * s.hover ? 1 : now.fall < parseFloat(aim[1]) * 0.7 && now.power > 0.4 * s.hover ? -1 : 0) : /gold line/.test(say) && now.want ? Math.sign(tap) : 0; if (tap) tap -= Math.sign(tap);
      const lean = /Lean (right|left)/.exec(say), way = lean && (lean[1] === 'right' ? 1 : -1); // over to level ground by hand: lean, with a little more power than hovering takes, until it drifts fast enough
      if (lean) { s.setHold('steady'); s.holdAngle = s.up - way * (s.sideRate * way < 5 ? 0.35 : 0); if (s.warpTo === null) hands = now.power < s.hover * (now.fall > 2 ? 1.5 : 1.05) ? 1 : -1; }
      s.throttle = P.clamp(s.throttle + hands * s.notch / 60, 0, 1); // W and S
      if (now.skip > s.t && /Press N/.test(say) && !s.forced && s.warpTo === null) s.skipTo(now.skip);
      if (press('Space') && n > pressed + 90) { s.fireStage(); pressed = n; parts = v.parts.length; }
    }
    const air = !v.touching, sp = s.speed; s.advance(1 / 60); if (air && v.touching) down = Math.max(down, sp);
    const cut = G.tend(s, tip); if (cut) log('   * ' + cut);
    if (s.site && v.height(s.body, s.t) < 100) most = Math.max(most, Math.abs(P.wrap(v.angle - s.up)) * 57.3);
    watch(s);
    if (s.over) return { ok: false, why: 'lost ' + JSON.stringify(s.over) };
    if (v.landed) return { ok: true, down, lost: parts - v.parts.length, real: n / 60, fuel: f0 - fuel(), tilt: most, upright: Math.abs(P.wrap(v.angle - s.up)) < 0.3 };
  }
  return { ok: false, why: 'time ran out at: ' + last + ' ' + (tipOf(s) || {}).say };
}
/* From the pad to the ground of a world, beside the ship that s.target or s.goal leads to. Returns what land() does. */
function travel(s, world, opts = {}) {
  const { ascend } = require('./pilot.js'), { fly } = require('./trip.js'), { log = () => {} } = opts, here = () => s.body.id === world && s.inOrbit && !s.burning();
  ascend(s, log, 60e3, s.rocket.stages.length); if (!s.inOrbit) return { ok: false, why: 'no orbit' }; s.goal = world; fly(s, s => here() && s.site || s.body.id === world && s.vessel.landed);
  return s.over || s.body.id !== world ? { ok: false, why: 'lost on the way' } : s.vessel.landed ? { ok: true, upright: Math.abs(P.wrap(s.vessel.angle - s.up)) < 0.3, lost: 0 } : land(s, opts);
}
module.exports = { P, K, G, B, D, rockets, go, orbit, stand, land, travel, tipOf };
