/* Planned burns: a place on the path, how much to change the speed there, and an engine that stops by itself once it is
   spent. No page code.

   sim.myBurn          the burn, or null: { at, ahead, out, auto, run }
                       at: when, or null for right now; ahead: m/s forward (backward when negative);
                       out: m/s away from the world, square to the path (inward when negative);
                       auto: the ship flies it by itself; run: { left, angle } once some of it has been burned
   sim.setPlan(p)      a new burn, or null for none
   sim.planned()       what it would do: { t, angle, dv, start, time, path, body, state }, or null
   sim.flyPlan()       turn, wait for the right moment and burn. Returns why not, or nothing
   sim.haltPlan()      engine off, and the rest of it waits

   The autopilot's 'plan' points the ship along it. With that on, power by hand counts too: the engine stops at the end all the same. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(require('./physics.js'));
  else root.Burn = make(Physics);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { Sim, predict, wrap, WARPS } = P, { advance, push, save } = Sim.prototype, { load } = Sim, G0 = 9.80665, STRAIGHT = 0.03, TURN = 20; // how far off, in radians, a burn may start; seconds kept free before one, to turn in

  const live = s => s.vessel.engines().filter(e => !e.solid);
  /* The engines that would do it: those that are lit, or else the next stage's. */
  const engines = s => { const now = live(s); return now.length ? now : s.vessel.parts.filter(p => p.thrust && !p.solid && !p.on && (s.nextStage || []).includes(p.id)); };
  /* Seconds of full power for dv. The ship gets lighter on the way. */
  function lasts(s, dv) {
    let F = 0, flow = 0; for (const e of engines(s)) { F += e.thrust; flow += e.thrust / (e.ispVac * G0); }
    return F ? s.vessel.mass / flow * (1 - Math.exp(-dv * flow / F)) : 0;
  }
  const size = p => Math.hypot(p.ahead, p.out);
  /* The way a burn points, at a place on a path. */
  function aim(p, { x, y, vx, vy }) {
    const v = Math.hypot(vx, vy) || 1, side = -vy * x + vx * y >= 0 ? 1 : -1; // which way round the path is "out"
    return Math.atan2(p.ahead * vy + p.out * side * vx, p.ahead * vx - p.out * side * vy);
  }
  /* The stretch of the path that the ship is on at time t, or null. A closed orbit goes on for ever. */
  const piece = (s, t) => s.path().find((p, i, all) => t >= (i ? p.t0 : -Infinity) && (t < p.t1 || (p.why === 'loop' && i === all.length - 1))) || null;

  function planned(s, p = s.myBurn) {
    if (!p || s.over || s.vessel.landed) return null;
    const v = s.vessel, now = p.run || p.at === null || p.at <= s.t, dv = p.run ? p.run.left : size(p), t = now ? s.t : p.at, on = now ? null : piece(s, t); if (!now && !on) return null;
    const body = now ? s.body : on.body, st = now ? { x: v.x, y: v.y, vx: v.vx, vy: v.vy } : on.orbit.state(t), angle = p.run ? p.run.angle : aim(p, st);
    return { t, angle, dv, start: now ? s.t : t - lasts(s, dv / 2), time: lasts(s, dv), body, state: st, path: predict(body, { ...st, vx: st.vx + dv * Math.cos(angle), vy: st.vy + dv * Math.sin(angle) }, t) };
  }
  /* Only the way it points, which the autopilot asks for all the time. */
  function heading(s) { const p = s.myBurn; if (p.run) return p.run.angle; if (p.at === null || p.at <= s.t) return aim(p, s.vessel); const on = piece(s, p.at); return on && aim(p, on.orbit.state(p.at)); }

  const more = {
    setPlan(p) { if (this.myBurn && this.myBurn.auto) this.haltPlan(); this.myBurn = p && { at: null, ahead: 0, out: 0, auto: false, run: null, ...p }; if (!p && this.hold === 'plan') this.setHold('steady'); },
    planned() { return planned(this); },
    flyPlan() {
      const p = this.myBurn; if (!p || !(p.run ? p.run.left : size(p))) return 'Set how much to burn first';
      if (this.over || this.vessel.landed) return 'You can burn once you are flying';
      if (!live(this).length) return this.nextStage ? 'No engine is lit. Press Space for the next stage' : 'No fuel left for a burn';
      this.throttle = 0; p.auto = true; p.set = 0; this.setHold('plan'); this.markAngle = heading(this);
    },
    haltPlan() { this.throttle = 0; if (this.myBurn) this.myBurn.auto = false; },
    advance(real) {
      const p = this.myBurn; if (p) this.tendPlan(p, real);
      advance.call(this, real);
    },
    tendPlan(p, real) {
      if (this.over || this.vessel.landed) { this.myBurn = null; return; }
      if (p.auto && (this.hold !== 'plan' || this.throttle !== p.set)) { p.auto = false; if (this.hold !== 'plan') this.throttle = 0; } // the pilot has taken over
      const a = heading(this); if (a === null) { this.myBurn = null; if (this.hold === 'plan') { this.setHold('steady'); this.throttle = 0; } this.events.push({ type: 'planlost' }); return; } // the path no longer goes there
      if (this.hold === 'plan') this.markAngle = a;
      if (p.run || p.at === null) { if (p.auto && !p.set) this.begin(p, a); return; }
      const start = p.at - lasts(this, size(p) / 2), wait = start - this.t;
      if (!p.auto) { // nobody flies it: on a closed orbit the ship comes by again
        if (wait > 0 && this.warp > 0 && this.warpTo === null && this.hold === 'plan') this.brake(wait, real);
        if (this.t > p.at + lasts(this, size(p) / 2) + 5 && !this.burning()) { const on = this.path()[0]; if (on.why === 'loop') p.at += on.orbit.period; else { this.myBurn = null; this.events.push({ type: 'planlost' }); } }
        return;
      }
      if (this.warpTo > start - TURN / 2) this.warpTo = Math.max(this.t, start - TURN);
      if (wait > 0) this.brake(wait, real); else this.begin(p, a);
    },
    /* Fast time ends early enough to turn. */
    brake(wait, real) { if (this.warp > 0 && this.warpTo === null && wait < TURN + WARPS[this.warp] * real * 2) this.setWarp(0); },
    begin(p, a) {
      if (this.warp > 0) this.setWarp(0);
      if (Math.abs(wrap(a - this.vessel.angle)) < STRAIGHT && Math.abs(this.vessel.spin) < 0.1) this.throttle = p.set = 1;
    },
    push(v, dt, piloted) {
      const p = v === this.vessel && piloted ? this.myBurn : null, F = p && this.hold === 'plan' && this.throttle > 0 ? live(this).reduce((n, e) => n + e.thrust, 0) : 0;
      if (!F) return push.call(this, v, dt, piloted);
      if (!p.run) p.run = { left: size(p), angle: heading(this) }; // from here on it points one way, however the path bends
      const r = p.run, hand = this.throttle, full = F / v.mass * dt, last = hand * full >= r.left; if (last) this.throttle = r.left / full; // the last step takes just what is left
      const mass = v.mass, out = push.call(this, v, dt, piloted); if (this.myBurn !== p) return out;
      r.left -= v.drive / mass * dt * Math.cos(v.angle - r.angle);
      if (last || r.left < 0.005) { this.myBurn = null; this.throttle = 0; this.setHold('steady'); this.events.push({ type: 'burned', dv: size(p) }); }
      return out;
    },
    save() { return { ...save.call(this), myBurn: this.myBurn ? JSON.parse(JSON.stringify(this.myBurn)) : null }; }
  };
  Sim.prototype.myBurn = null;
  for (const [k, value] of Object.entries(more)) Object.defineProperty(Sim.prototype, k, { value, writable: true, configurable: true });
  return { planned, piece, size, lasts, engines };
});
