/* Choosing where to come down: which region, and when to burn for it. No drawing and no page. Reads the sim; keeps its plan in sim.descent.

   sim.aim   the id of the region the pilot wants, or null: then any region that is easy to land in will do
   plan      the burn backward out of orbit that leads there: { t, dv, region }
   where     the place on the land where the ship comes down if it follows its path and brakes as late as it can */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(require('./physics.js'));
  else root.Landing = make(root.Physics);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { Orbit, wrap, clamp } = P, len = Math.hypot;
  /* How far below the ground a path out of orbit aims. Deep enough to come in over the mountains. */
  const depth = b => b === P.planet ? -25e3 : b.atmo ? Math.min(b.radius * 0.03, 5e3) : Math.min(b.radius * 0.08, 8e3);

  /* The parts that stay with the ship when some of its decouplers let go. */
  function rest(sim, goes) {
    const v = sim.vessel, by = new Map(v.parts.map(p => [p.id, p])), mine = p => { for (; p; p = by.get(p.parent)) { if (p === v.root) return true; if (p.kind === 'decoupler' && goes(p)) return false; } return false; };
    return v.parts.filter(mine);
  }
  /* Whether a used stage hangs below the legs, which the next stage drops. */
  function stageBelowLegs(sim) {
    const v = sim.vessel, next = (sim.nextStage || []).map(id => v.part(id) || {}), low = p => p.y - p.h / 2, foot = v.parts.filter(p => p.kind === 'leg').reduce((m, p) => Math.min(m, low(p)), Infinity);
    return isFinite(foot) && v.parts.some(p => low(p) < foot - 0.3) && next.some(p => p.kind === 'decoupler') && next.some(p => p.thrust);
  }
  /* What is left of the ship once every stage is dropped, for a landing by parachute. */
  function capsule(sim) {
    const parts = rest(sim, () => true), wide = Math.max(...parts.map(p => p.w)); return { mass: parts.reduce((a, p) => a + p.dry + p.fuel, 0), area: Math.PI / 4 * wide ** 2 * 0.95, chute: parts.reduce((a, p) => a + p.chute, 0) };
  }
  /* Follows a path to the ground. Returns { place, t, vx, vy } there, or null when it misses. */
  function fall(sim, o, t, line = []) { // line: every step through air is added to it
    const b = o.body; if (!b.atmo) { const hit = P.touch(o, t); if (!isFinite(hit)) return null; const s = o.state(hit); return { ...s, t: hit, place: P.placeOf(b, s.x, s.y, hit) }; }
    const top = b.radius + b.atmo.top, now = o.state(t), into = len(now.x, now.y) < top ? t : o.timeAt(top, -1, t); if (!isFinite(into)) return null;
    const c = P.thick(b) ? capsule(sim) : { mass: sim.vessel.mass, area: sim.vessel.rear, chute: 0 }, s = o.state(into); let open = 0; t = into;
    for (let n = 0; n < 4000; n++) {
      const w = P.overLand(b, s), r = len(s.x, s.y), sp = len(w.vx, w.vy), ground = P.groundAt(b, s.x, s.y, t); if (r <= ground) return { ...s, t, place: P.placeOf(b, s.x, s.y, t) };
      if (r > top + 1) return null;
      if (r < top) line.push({ x: s.x, y: s.y, vx: s.vx, vy: s.vy, t });
      const dt = open || sp > 1500 || r - ground < 3000 ? 0.25 : 0.5, rho = P.density(b, r - b.radius), g = b.mu / r ** 3; if (c.chute) open = P.unfurl(b, open, rho, sp, r - ground, dt);
      if (open > 0.05 && sp < 90) return { ...s, vx: 0, vy: 0, t, place: P.placeOf(b, s.x, s.y, t), slow: r - ground }; // straight down from here
      const k = Math.min(0.5 * rho * sp * (c.area + c.chute * open ** 2) / c.mass, 0.4 / dt);
      s.vx -= (w.vx * k + s.x * g) * dt; s.vy -= (w.vy * k + s.y * g) * dt; s.x += s.vx * dt; s.y += s.vy * dt; t += dt;
    }
    return null;
  }
  /* How hard the ship can brake with the stage it lands on. */
  function power(sim) {
    const v = sim.vessel, next = sim.nextStage || []; if (!P.thick(sim.body) && stageBelowLegs(sim)) { const left = rest(sim, p => next.includes(p.id)); return left.reduce((a, p) => a + (next.includes(p.id) && !p.solid && p.thrust || 0), 0) / left.reduce((a, p) => a + p.dry + p.fuel, 0); }
    const now = v.engines().filter(e => !e.solid), use = now.length ? now : v.parts.filter(p => p.thrust && !p.solid && !p.on && next.includes(p.id)); return use.reduce((a, e) => a + e.thrust, 0) / v.mass;
  }
  /* Where full power from here on, against the motion, brings the ship to a stop. Null when it hits the ground first. */
  function stop(b, from, push, drag) {
    const s = { x: from.x, y: from.y, vx: from.vx, vy: from.vy }; let t = from.t; const lid = b.radius + b.peak + 100, dt = Math.max(0.1, len(s.vx, s.vy) / push / 40);
    for (let n = 0; n < 300; n++) {
      const w = P.overLand(b, s), r = len(s.x, s.y), sp = len(w.vx, w.vy); if (r < lid && r < P.groundAt(b, s.x, s.y, t) + 80) return null; if (sp < push * dt) break;
      const k = push / sp + (b.atmo ? 0.5 * P.density(b, r - b.radius) * sp * drag : 0), g = b.mu / r ** 3; s.vx -= (w.vx * k + s.x * g) * dt; s.vy -= (w.vy * k + s.y * g) * dt; s.x += s.vx * dt; s.y += s.vy * dt; t += dt;
    }
    return P.placeOf(b, s.x, s.y, t);
  }
  /* Braking stops the ship short of where the path meets the ground: how far short depends on how hard it can push and on the pull of the world. */
  function where(sim, o = sim.path()[0].orbit, t = sim.t) {
    const b = o.body, line = [], end = fall(sim, o, t, line); if (!end) return null; const a = 0.9 * power(sim); if (P.thick(b) || a <= b.g) return end.place;
    if (!b.atmo) for (let i = 0, from = Math.max(t, end.t - 4 * len(end.vx, end.vy) / a - 10); i <= 200; i++) { const q = from + (end.t - from) * i / 200; line.push({ ...o.state(q), t: q }); }
    let lo = 0, hi = line.length - 1; const from = i => stop(b, line[i], a, sim.vessel.rear / sim.vessel.mass); if (hi < 1) return end.place;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (from(m) !== null) lo = m; else hi = m; } // the last moment from which it still stops
    for (const last = line[lo].t; lo > 0 && last - line[lo].t < 3; lo--); // less the seconds that the guide keeps in hand
    return from(lo) ?? end.place;
  }
  /* When the ship meets the ground if nothing is done, or null. */
  function when(sim) { const p = sim.path()[0], end = fall(sim, p.orbit, sim.t); return end ? end.t + (end.slow || 0) / 9 : null; }
  const wanted = sim => sim.body.regions.find(r => r.id === sim.aim) || null;
  /* How good a place is to aim for: 0 when the region will not do, or is about to end, and else up to 1 for level ground all round. */
  function suits(sim, angle) {
    const b = sim.body, want = wanted(sim), r = P.regionAt(b, angle), long = ((r.to - r.from + 360) % 360 || 360) / 57.3 * b.radius; if (want ? r.id !== want.id : r.hard) return 0;
    const edge = Math.min(P.thick(b) ? 2e4 : 8e3, 0.12 * long) / b.radius; if ([edge, -edge].some(d => P.regionAt(b, angle + d) !== r)) return 0;
    let level = 0; for (let i = -10; i <= 10; i++) level += P.tiltAt(b, angle + i * edge / 20, sim.stance) < P.LEVEL; return 0.05 + 0.95 * level / 21;
  }
  const DAY = 45; // what landing in daylight is worth, in m/s. A pilot who picks a region gets the first good moment, day or night
  function plan(sim) {
    const b = sim.body, p = sim.path()[0], o = p.orbit, old = sim.descent; if (!b.land || p.why !== 'loop' || o.peri < P.clearOf(b)) return null;
    if (old && old.body === b && old.aim === sim.aim && (sim.burning() || Math.abs(o.a - old.a) < 50 && Math.abs(o.peri - old.peri) < 50) && sim.t < old.t + 20) return old;
    if (sim.burning()) return null;
    const low = b.radius - depth(b) - (P.thick(b) ? 1100 : 0) /* the burn ends a little late, and dropping the stages costs some way too */, at = t => { // the burn at time t that brings the lowest point down to `low`
      const s = o.state(t), sp = len(s.vx, s.vy), cut = dv => new Orbit(b, { x: s.x, y: s.y, vx: s.vx * (1 - dv / sp), vy: s.vy * (1 - dv / sp) }, t);
      let lo = 0, hi = sp * 0.95; for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2; if (cut(m).peri > low) lo = m; else hi = m; }
      return { dv: hi, angle: where(sim, cut(hi), t) };
    };
    // Every place the orbit passes over: soon, cheap, and level ground
    const dark = (a, t) => P.sunOver(b, a, t + o.period * 0.4) < 0.1; // about when it lands: almost half a lap after the burn at time t
    const lap = P.lapOver(o), N = wanted(sim) ? 90 : 48, first = sim.t + 15; let best = null;
    for (let i = 0; i < N; i++) {
      const wait = lap * i / N, c = at(first + wait), good = c.angle === null ? 0 : suits(sim, c.angle); if (!good) continue;
      const cost = c.dv + 50 * i / N + 90 * (1 - good) + (wanted(sim) || dark(c.angle, first + wait) ? 0 : -DAY); if (!best || cost < best.cost) best = { t: first + wait, dv: c.dv, angle: c.angle, cost };
      if (!wanted(sim) && good > 0.8 && o.e < 0.05 && !dark(c.angle, first + wait)) break;
    }
    return sim.descent = best && { ...best, body: b, aim: sim.aim, a: o.a, peri: o.peri, region: P.regionAt(b, best.angle) };
  }
  /* While burning towards the planned place on a world with thick air, where a little speed moves it a long way: whether the ship now comes down there. */
  function reached(sim) {
    const o = sim.path()[0].orbit, a = where(sim, o); return o.peri < o.body.radius + 27e3 && a !== null && wrap(a - sim.descent.angle) * o.dir <= 0 || o.peri < o.body.radius + 8e3;
  }
  const EASE = ['easy ground', 'needs care', 'difficult'];
  return { plan, where, when, wanted, depth, stageBelowLegs, reached, EASE };
});
