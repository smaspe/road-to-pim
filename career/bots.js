/* Scripted pilots for testing career mode. They use only the controls a player has. */
const path = require('path'), root = process.env.GAME_ROOT || path.join(__dirname, '..');
process.env.ROCKET_CORE ||= path.join(root, 'rocket-format/rocket-core.js');
const Core = require(process.env.ROCKET_CORE), P = require(path.join(root, 'flight/src/physics.js')), D = require(path.join(root, 'flight/src/design.js')), Career = require('./career-core.js');
// The docking pilot belongs to the flight's own tests. It does what the on-screen guide says.
const Kit = Core.PARTS['dock-s'] && require(path.join(root, 'flight/test/dock-kit.js'));

// The base pilot lands beside a ship that is already there. Also from the flight's own tests.
const Base = Core.PARTS.room && require(path.join(root, 'flight/test/base-kit.js'));
const Trip = require(path.join(root, 'flight/test/trip.js'));

function make(list, pairs) {
  const d = Career.build('Test', list, pairs), bad = Core.validate(d);
  if (bad.length) throw new Error(bad.join(' '));
  return d;
}

/* One flight with career watching. */
class Flight {
  // world: what leave() of an earlier flight returned, with the ships that are up there.
  constructor(design, state, world = null) {
    this.sim = world ? P.Sim.launch(D.fromDesign(design), world) : new P.Sim(D.fromDesign(design)); this.sim.log = Career.newLog(state);
    this.known = new Set(state.earned); this.news = []; this.sim.throttle = 1;
  }
  tick() { this.sim.advance(1 / 60); this.news.push(...Career.watch(this.sim, this.known)); this.sim.events.length = 0; }
  wait(s) { const end = this.sim.t + s; while (this.sim.t < end && !this.sim.over) this.tick(); }
  until(test, max = 5e5) { let n = 0; while (!test() && !this.sim.over && n++ < max) this.tick(); return !this.sim.over && n < max; }
  // Speeds time up as far as the game allows.
  fast() { const s = this.sim, w = s.forced ? P.LIVE_WARP : 6; if (s.warp !== w && s.warpTo === null) s.setWarp(w); }
  dead() { const s = this.sim; return s.throttle > 0 && !s.burning() && s.nextStage; }
  // Straight up, cut the engine once the path reaches a height, then ride down.
  hop({ height, lean = 0, keep = false, chuteFirst = true }) {
    const s = this.sim; s.fireStage();
    this.until(() => { s.setHold('steady'); s.holdAngle = s.up - (s.alt > 400 ? lean : 0) * Math.PI / 180; return s.path()[0].orbit.apo - s.body.radius > height || !s.burning(); });
    s.throttle = 0; this.until(() => s.climbRate < 0 || s.vessel.landed);
    if (!keep) { while (s.nextStage) { s.fireStage(); this.wait(0.5); } }
    s.setHold('back'); this.until(() => { this.fast(); return s.vessel.landed; });
    return this;
  }

  /* ---- Longer trips. The method is that of the test pilot in flight/test. ---- */
  get path() { return this.sim.path(); }
  get orbit() { return this.path[0].orbit; }
  // Drop an empty stage, but only while the next one brings a new engine.
  feed() {
    const s = this.sim, parts = s.vessel.parts, next = s.nextStage?.map(id => s.vessel.part(id)).filter(Boolean) || [];
    if (next.some(p => p.type === 'decoupler-side') && !parts.some(p => p.solid && p.on && p.fuel > 0)) s.fireStage(); // spent side boosters
    else if (this.dead() && (next.some(p => p.thrust) || parts.filter(p => p.thrust).length > 1)) s.fireStage();
  }
  burn(hold, until, throttle = 1) {
    const s = this.sim; s.throttle = 0; s.setHold(hold); this.wait(12); s.throttle = throttle;
    const ok = this.until(() => { this.feed(); return until() || (!s.burning() && !s.nextStage); }, 60 * 900); s.throttle = 0; this.tick(); return ok;
  }
  skip(t) { const s = this.sim; if (t <= s.t) return; s.skipTo(t); this.until(() => s.warpTo === null); }
  launch(height = 60e3) {
    const s = this.sim, R = s.body.radius, pitch = alt => alt < 600 ? 0 : Math.min(85, 80 * ((alt - 600) / 34000) ** 0.55) * Math.PI / 180;
    s.fireStage(); s.setHold('steady');
    this.until(() => {
      this.feed(); s.holdAngle = s.up - pitch(s.alt);
      return this.orbit.apo - R > height || !s.burning() && !this.dead();
    });
    s.throttle = 0; this.until(() => s.alt > 45e3 || s.climbRate < 0);
    s.setHold('forward'); const top = this.orbit.nextApo(s.t); if (top - s.t > 30) this.skip(top - 18);
    s.setHold('steady'); s.throttle = 1;
    this.until(() => { this.feed(); s.holdAngle = s.up - Math.PI / 2 + P.clamp(-s.climbRate / 100, -0.3, 0.3); return this.orbit.peri - R > height - 5e3 || this.orbit.apo - this.orbit.peri < 1500 || !s.burning() && !this.dead(); }, 60 * 900);
    s.throttle = 0; this.wait(0.1); return s.inOrbit;
  }
  toPim() {
    const s = this.sim; let w = P.moonWindow(s);
    while (w.t - s.t < 60) { this.skip(w.t + 60); this.tick(); w = P.moonWindow(s); }
    this.skip(w.t - 25);
    const hit = () => this.path[0].why === 'enter' && this.path[1];
    this.burn('forward', () => { if (hit() && s.throttle) s.throttle = 0.15; return (hit() && hit().orbit.peri < 1.4e5) || this.orbit.apo > P.moon.dist * 1.15; }); // gently at the end: the path is worked out ten times a second
    if (!hit()) return false;
    this.skip(this.path[0].t1 + 1); return this.until(() => s.body === P.moon, 1e5);
  }
  pimOrbit() {
    const s = this.sim; if (this.orbit.peri < 9e4) this.burn('out', () => this.orbit.peri > 1e5, 0.3); // aimed too low
    const o = this.orbit; if (o.peri > 8.2e4) this.skip(o.nextPeri(s.t) - 20);
    this.burn('back', () => this.orbit.apo < 2.5e5 || this.orbit.peri < 8e4);
    if (this.orbit.peri > 8e4) { this.wait(0.5); this.skip(this.orbit.nextApo(s.t) - 20); return true; }
    return false;
  }
  pimLand() {
    const s = this.sim; if (this.orbit.peri > 7.95e4) this.burn('back', () => this.orbit.peri < 7.95e4);
    s.setHold('back');
    this.until(() => {
      const h = s.height, a = s.vessel.engines().reduce((t, e) => t + e.thrust, 0) / s.vessel.mass, v = s.speed, g = 1.6;
      this.feed(); if (!a) s.throttle = 1;
      else if (h < 40) s.throttle = P.clamp((g + (v - (0.8 + h * 0.12)) * 1.2) / a, 0, 1);
      else s.throttle = v * v / (2 * Math.max(h - 15, 1)) + g * Math.abs(s.climbRate) / Math.max(v, 0.1) > 0.75 * a ? 1 : 0;
      if (s.climbRate > 0) s.throttle = 0;
      if (h > 5e3 && !s.forced && s.warp < 3) s.setWarp(3);
      return s.vessel.landed;
    });
    return !s.over && s.vessel.landed;
  }
  // From the ground of Pim into orbit round it.
  pimRise() {
    const s = this.sim; if (!s.vessel.landed) return;
    s.setHold('up'); s.throttle = 1; this.wait(4); s.setHold('steady');
    this.until(() => { s.holdAngle = s.up - 1.1; return this.orbit.apo > 9.5e4 || !s.burning(); }); s.throttle = 0;
    this.skip(this.orbit.nextApo(s.t) - 15); s.setHold('steady'); s.throttle = 1;
    this.until(() => { s.holdAngle = s.up - Math.PI / 2; return this.orbit.peri > 8.8e4 || !s.burning(); }); s.throttle = 0; this.tick();
  }
  leavePim() {
    const s = this.sim; this.pimRise();
    const o = this.orbit, T = o.period; let best = null;
    for (let k = 0; k < 60; k++) {
      const t = s.t + 40 + T * k / 60, q = o.state(t), sp = Math.hypot(q.vx, q.vy);
      for (let d = 60; d < 400; d += 10) { const p = P.predict(P.moon, { ...q, vx: q.vx * (1 + d / sp), vy: q.vy * (1 + d / sp) }, t); if (p[1] && p[1].orbit.peri < 3.2e5 && (!best || d < best.d)) best = { d, t }; }
    }
    if (!best) return false;
    this.skip(best.t - 13); this.burn('forward', () => { const p = this.path[1]; return p && p.orbit.peri < 3.25e5; });
    return this.until(() => { this.fast(); return s.body === P.planet; }, 1e5);
  }
  // Coming back from Pim: stay above the air and slow down into orbit round Loam.
  orbitLoam() {
    const s = this.sim, low = () => this.orbit.peri - 3e5;
    if (low() < 60e3) this.burn('out', () => low() > 60e3, 0.3);
    this.skip(this.orbit.nextPeri(s.t) - 60); this.burn('back', () => this.orbit.apo - 3e5 < 4e5); return s.inOrbit;
  }
  // From the ground of another world into orbit round it.
  rise() { const s = this.sim, b = s.body; s.goal = 'osta'; const ok = this.guided(() => s.body !== b || s.inOrbit && !s.burning()); s.goal = b.id; return ok && s.body === b; }
  // From orbit round a world, or standing on it: choose a region and come down there by the guide.
  region(id) {
    const s = this.sim; if (s.vessel.landed && !this.rise() || !s.inOrbit) return false;
    s.aim = id; const r = this.watched(s => Base.land(s)); s.aim = null; return r.ok && r.upright && !r.lost && s.region.id === id;
  }
  // From orbit round Loam: choose a region, brake when the guide says, and ride the pod down.
  comeDown(id) {
    const s = this.sim, low = () => this.orbit.peri - 3e5; s.goal = 'osta'; s.aim = id;
    if (!this.guided(() => low() < 27e3 && !s.burning())) return false;
    this.skip(this.path[0].t1 - 45); return this.home() && s.region.id === id;
  }
  // From orbit, or already falling: drop everything but the pod and ride down.
  home() {
    const s = this.sim, low = () => this.orbit.peri - 3e5;
    if (low() > 30e3) this.burn('back', () => low() < 15e3);
    while (s.nextStage) { s.fireStage(); this.wait(1); }
    s.setHold('back'); this.until(() => { this.fast(); return s.vessel.landed; }); return !s.over;
  }
  // To another world, doing only what the guide says. The pilot belongs to the flight's own tests.
  watched(fly) { const s = this.sim, step = s.advance; s.advance = dt => { step.call(s, dt); this.news.push(...Career.watch(s, this.known)); }; try { return fly(s); } finally { delete s.advance; } }
  guided(stop) { this.watched(s => Trip.fly(s, stop)); return !this.sim.over; }
  land(goal) { const s = this.sim; s.goal = goal; return this.guided(() => s.body.id === goal && s.vessel.landed); }
  // From the pad to the ground beside the ships that stand on a world, and then fuel from the base.
  settle(world = 'pim') { const r = this.watched(s => Base.travel(s, world)); return r.ok && r.upright && !r.lost; }
  fill(kg) { const s = this.sim; return this.until(() => { this.fast(); return s.brewed >= kg; }); }
  // Back from another world: to Loam, low enough to meet its air, then down.
  back() {
    const s = this.sim, low = () => this.orbit.peri - 3e5; s.goal = 'osta';
    if (!this.guided(() => s.body.id === 'osta' && low() > 1e4 && low() < 4e4 && !s.burning())) return false;
    this.skip(this.path[0].t1 - 45); return this.home();
  }
  // From orbit to docked with the ship that is aimed for.
  dock() {
    this.sim.events.length = 0; P.Sim.watch = sim => this.news.push(...Career.watch(sim, this.known));
    const { ok } = Kit.follow(this.sim); P.Sim.watch = null; this.wait(0.1); return ok;
  }
  part() { const ok = this.sim.undock(); this.wait(20); return ok; }
  leave() { return this.sim.leave(); }
  dv() { return this.sim.stages().reduce((t, x) => t + x.dv, 0); }
}
module.exports = { make, Flight, Base, P, D, Core, Career };
