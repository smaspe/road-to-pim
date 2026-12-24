/* Trips between planets: when to leave, how hard to burn, and small corrections on the way.
   No drawing and no page, so it runs in Node. Reads the sim, never changes it.

   sendoff  the burn that leaves one planet for another: when, where on the orbit, how much
   sally    when to leave a moon, so that the fall past its planet ends at the right place and time for a sendoff
   hop      the burn that reaches a moon from a long, narrow orbit
   miss     how far from a world a path will pass, and on which side
   trim     the smallest burn, in any direction, that makes the path pass at a chosen height */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(require('./physics.js'));
  else root.Travel = make(root.Physics || Physics);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const TAU = Math.PI * 2, { wrap, Orbit, bodyState, changeFrame } = P, EXIT = 1.005, PRICE = 7e5; // a miss costs fuel later, about 1 m/s for each 700 km

  /* Closest pass of a path to one of the worlds that circle the same body, between t0 and t1.
     d: the distance, + when the ship passes so that the world's pull bends it clockwise. */
  function pass(orbit, world, t0, t1, N = 48) {
    const rel = t => { const s = orbit.state(t), m = bodyState(world, t); return { x: s.x - m.x, y: s.y - m.y, vx: s.vx - m.vx, vy: s.vy - m.vy }; };
    const gap = t => { const r = rel(t); return Math.hypot(r.x, r.y); }, dt = (t1 - t0) / N;
    let best = t0, low = Infinity;
    for (let i = 0; i <= N; i++) { const g = gap(t0 + i * dt); if (g < low) { low = g; best = t0 + i * dt; } }
    let a = Math.max(t0, best - dt), b = Math.min(t1, best + dt);
    for (let i = 0; i < 44 && b - a > 0.5; i++) { const m = a + (b - a) * 0.382, n = b - (b - a) * 0.382; if (gap(m) < gap(n)) b = n; else a = m; }
    const t = (a + b) / 2, r = rel(t), v = Math.hypot(r.vx, r.vy);
    return { t, d: (r.y * r.vx - r.x * r.vy) / v, gap: Math.hypot(r.x, r.y), v };
  }
  /* How far out to aim, far away, to pass at radius r once the world's pull has bent the path. */
  const aimFor = (world, r, v) => r * Math.sqrt(1 + 2 * world.mu / (r * v * v));
  const flight = (hub, from, to) => Math.PI * Math.sqrt(((from + to) / 2) ** 3 / hub.mu); // half an ellipse between two rings round the hub

  /* Where a ship that leaves `home` now, with state s round it, will pass `world`. Null if it does not leave. */
  function missFrom(home, s, t, world) {
    const o = new Orbit(home, s, t), out = o.timeAt(home.soi * EXIT, 1, t);
    if (!isFinite(out) || o.apo < home.soi * EXIT) return null;
    const c = new Orbit(home.up, changeFrame(o.state(out), home, home.up, out), out), T = flight(home.up, home.dist, world.dist);
    return pass(c, world, out + T * 0.55, out + T * 1.35);
  }

  /* The lowest value of f between a and b. */
  function least(f, a, b, n) { for (let i = 0; i < n; i++) { const m = a + (b - a) * 0.382, k = b - (b - a) * 0.382; if (f(m) < f(k)) b = k; else a = m; } const x = (a + b) / 2; return { x, f: f(x) }; }

  /* An escape from `home` towards `world`, starting low at radius r and going round in direction dir.
     spare: speed to have left at the edge of the pull. leave: how long it takes to get there. bend: how far round it turns.
     low: where the lowest point has to be, as an angle, for a burn at time t. */
  function escape(home, world, r, dir) {
    const S = home.up, out = world.dist > home.dist, edge = home.soi * EXIT, spare = Math.abs(Math.sqrt(S.mu * (2 / home.dist - 2 / (home.dist + world.dist))) - home.dist * -home.rate);
    const v = Math.sqrt(Math.max(spare ** 2 + 2 * home.mu * (1 / r - 1 / edge), 2.0001 * home.mu / r)), o = new Orbit(home, { x: r, y: 0, vx: 0, vy: dir * v }, 0), leave = o.timeAt(edge, 1, 0), end = o.state(leave), bend = Math.atan2(end.vy, end.vx);
    return { spare, leave, speed: v, low: t => home.phase + home.rate * (t + leave) - Math.PI / 2 + (out ? 0 : Math.PI) - bend };
  }
  /* Seconds from t until the two planets stand right for a burn at radius r, and how long until they do again.
     The textbook answer takes no notice of how far out a planet's pull reaches, so it is put right once with trial burns. */
  const late = {};
  function season(home, world, r, dir, t) {
    const T = flight(home.up, home.dist, world.dist), n = world.rate - home.rate, again = TAU / Math.abs(n), key = home.id + world.id + dir, e = escape(home, world, r, dir);
    const plain = t => { const gap = wrap(world.phase - home.phase + n * (t + e.leave) + world.rate * T - Math.PI); let w = -gap / n; while (w < 0) w += again; return w; };
    if (late[key] === undefined) {
      const miss = t => { const a = e.low(t), c = Math.cos(a), s = Math.sin(a); return least(v => { const m = missFrom(home, { x: r * c, y: r * s, vx: -s * dir * v, vy: c * dir * v }, t, world); return m ? v + m.gap / PRICE : 1e9; }, e.speed * 0.99, e.speed * 1.03, 24); };
      const t0 = plain(0), day = 86400; let best = 0; for (let i = -10; i <= 10; i++) if (miss(t0 + i * day).f < miss(t0 + best * day).f) best = i;
      late[key] = least(d => miss(t0 + d).f, (best - 1) * day, (best + 1) * day, 14).x;
    }
    let wait = plain(t) + late[key]; if (wait < 0) wait += again; if (wait > again) wait -= again; return { wait, again };
  }

  /* The moon whose path this orbit crosses or comes close to, if any. */
  const crosses = (o, home) => home.kids.find(k => o.apo > k.dist - k.soi * 1.5 && o.peri < k.dist + k.soi * 1.5);

  /* The burn, forward along the orbit, that leaves for `world` at the next good time. Null if there is none from here.
     { t: middle of the burn, dv, arrive, orbit } */
  function sendoff(sim, world) {
    const home = sim.body, S = home.up, p = sim.path()[0], o = p.orbit;
    if (!S || world.up !== S || world === home || p.why !== 'loop' || o.apo > home.soi / 4) return null;
    const old = sim.trip; if (old && old.world === world && old.orbit === o && old.t > sim.t) return old;
    const edge = home.soi * EXIT, { spare, low } = escape(home, world, o.peri, o.dir);
    let { wait, again } = season(home, world, o.peri, o.dir, sim.t); if (wait > again - 2 * o.period) wait -= again; // this lap is still good enough
    // The point of the orbit from which an escape ends up pointing along (or against) the planet's own path
    const spot = t => {
      const nu = wrap(o.dir * (low(t) - o.w));
      const E = 2 * Math.atan(Math.sqrt((1 - o.e) / (1 + o.e)) * Math.tan(nu / 2)), when = o.tp + (E - o.e * Math.sin(E)) / o.n;
      return when + Math.round((t - when) / o.period) * o.period;
    };
    const shot = (t, dv) => { const s = o.state(t), k = 1 + dv / Math.hypot(s.vx, s.vy); return missFrom(home, { x: s.x, y: s.y, vx: s.vx * k, vy: s.vy * k }, t, world); };
    const tune = t => { // the best strength for a burn at t
      const s = o.state(t), r = Math.hypot(s.x, s.y), guess = Math.sqrt(Math.max(0, spare ** 2 - 2 * home.mu / edge) + 2 * home.mu / r) - Math.hypot(s.vx, s.vy);
      let lo = guess * 0.96, hi = guess * 1.05; const f = dv => { const m = shot(t, dv); return m ? m.gap : Infinity; };
      for (let i = 0; i < 26; i++) { const m = lo + (hi - lo) * 0.382, n = hi - (hi - lo) * 0.382; if (f(m) < f(n)) hi = n; else lo = m; }
      const dv = (lo + hi) / 2, m = shot(t, dv), k = 1 + dv / Math.hypot(s.vx, s.vy), way = new Orbit(home, { x: s.x, y: s.y, vx: s.vx * k, vy: s.vy * k }, t);
      if (!m || home.kids.some(kid => P.findEncounter(way, t, way.timeAt(edge, 1, t), kid) !== null)) return null; // a moon is in the way
      return { t, dv, gap: m.gap, arrive: m.t };
    };
    // Choose the lap, then the moment within it
    const rush = crosses(o, home) ? 80 / o.period : 0; // on an orbit that crosses a moon's, every lap is a risk
    const cost = c => c.dv + c.gap / PRICE + (c.t - sim.t) * (rush || 10 / again), first = spot(sim.t + wait), soonest = sim.t + 20; let best = null;
    const attempt = t => { const c = t >= soonest && tune(t); if (c && (!best || cost(c) < cost(best))) best = c; };
    for (let k = -3; k <= 3; k++) attempt(first + k * o.period);
    // A long orbit only points the right way in some seasons, and a burn anywhere but at its lowest point is dear
    if (o.e > 0.3 && !rush) for (let i = 1; i < 8; i++) { const f = spot(sim.t + wait + i * again); for (let k = -1; k <= 1; k++) attempt(f + k * o.period); }
    if (!best) attempt(first + Math.ceil((soonest - first) / o.period) * o.period);
    for (let step = o.period / 24; best && step > o.period / 400; step /= 2.5) { const t = best.t; attempt(t - step); attempt(t + step); }
    return sim.trip = best && Object.assign(best, { world, orbit: o, spare });
  }

  /* From round a moon to another planet: the cheap way is to fall past the moon's own planet and burn there, deep in its pull, at radius r.
     That only works when the moon, the planet and the goal all stand right. The time to leave the moon, or null. */
  function sally(sim, world, r) {
    const moon = sim.body, home = moon.up, old = sim.sally; if (!home || !home.up || home.up !== world.up) return null;
    if (old && old.world === world && old.moon === moon && old.t > sim.t - 2 * sim.path()[0].orbit.period) return old.t; // a lap late still does
    const { low } = escape(home, world, r, -1), fall = flight(home, moon.dist, r) + moon.soi / Math.sqrt(home.mu / moon.dist), { wait, again } = season(home, world, r, -1, sim.t), turn = moon.rate - home.rate; let best = null;
    for (let i = 0; i < 8; i++) { // a later season may suit the moon better
      const t = sim.t + wait + i * again, off = wrap(moon.phase + moon.rate * (t - fall) - low(t) - Math.PI) / turn;
      for (const go of [t - fall - off, t - fall - off + Math.sign(off) * TAU / -turn]) { const cost = Math.abs(go - t + fall) + i * 7200; if (go > sim.t + 60 && (!best || cost < best.cost)) best = { t: go, cost, world, moon }; }
    }
    sim.sally = best; return best && best.t;
  }

  /* From a long, narrow orbit to a moon: a burn at the lowest point, forward (+) or backward (-), some laps from now, so that the far end of the orbit meets it. { t, dv } */
  function hop(sim, moon) {
    const p = sim.path()[0], o = p.orbit, old = sim.hop; if (p.why !== 'loop' || moon.up !== sim.body) return null;
    if (old && old.moon === moon && old.orbit === o && old.t > sim.t) return old;
    const at = o.at(0), v0 = Math.hypot(at.vx, at.vy), mu = sim.body.mu, need = apo => Math.sqrt(mu * (2 / o.peri - 2 / (o.peri + apo))) - v0, hard = 2 * moon.mu / (moon.radius * 1.2);
    let best = null, t = o.nextPeri(sim.t); if (t < sim.t + 40) t += o.period;
    for (let lap = 0; lap < 14; lap++, t += o.period) {
      const shot = apo => { const dv = need(apo), k = 1 + dv / v0, n = new Orbit(sim.body, { x: at.x, y: at.y, vx: at.vx * k, vy: at.vy * k }, t), m = pass(n, moon, t + n.period * 0.1, t + n.period * 0.98); return { dv, gap: m.gap, v: m.v }; };
      const N = 24, lo = moon.dist * 0.98, step = moon.dist / N, row = Array.from({ length: N + 1 }, (_, i) => shot(lo + i * step));
      for (let i = 0; i <= N; i++) {
        if ((i && row[i - 1].gap < row[i].gap) || (i < N && row[i + 1].gap < row[i].gap)) continue;
        let a = lo + Math.max(0, i - 1) * step, b = lo + Math.min(N, i + 1) * step; for (let j = 0; j < 22; j++) { const m = a + (b - a) * 0.382, n = b - (b - a) * 0.382; if (shot(m).gap < shot(n).gap) b = n; else a = m; }
        const c = shot((a + b) / 2); if (c.gap > moon.soi * 0.5) continue;
        const cost = Math.abs(c.dv) + Math.sqrt(c.v ** 2 + hard) + lap * 4; // the burn, slowing down there, and the wait
        if (!best || cost < best.cost) best = { t, dv: c.dv, cost, moon, orbit: o, apo: (a + b) / 2 };
      }
    }
    return sim.hop = best;
  }

  /* The miss of the present path, before the world's pull takes hold or inside it already. */
  function miss(sim, world, s = sim.vessel, near = null) { // near: a pass of a path much like this one, which saves searching
    if (sim.body === world) { // already in its pull: read it off the orbit
      const o = new Orbit(world, s, sim.t), v = Math.sqrt(Math.max(0, -world.mu / o.a));
      return o.a < 0 ? { t: o.tp, d: -o.dir * o.b, v, low: o.peri } : null;
    }
    if (sim.body !== world.up) return null;
    const o = new Orbit(sim.body, s, sim.t), T = flight(sim.body, Math.hypot(s.x, s.y), world.dist), span = isFinite(o.period) ? Math.min(o.period * 0.98, T * (sim.body.up ? 4 : 1.6)) : T * 1.6;
    // Already moving away from it: the pass that counts is the next one, not this moment
    const w = bodyState(world, sim.t), u = sim.vessel, off = (u.x - w.x) * (u.vx - w.vx) + (u.y - w.y) * (u.vy - w.vy) > 0, next = () => pass(o, world, sim.t + T * 0.3, sim.t + T * 0.3 + span);
    let m = near ? pass(o, world, Math.max(sim.t, near.t - span / 100), near.t + span / 100, 4) : off && Math.hypot(u.x - w.x, u.y - w.y) < world.dist * 0.15 ? next() : pass(o, world, sim.t, sim.t + span);
    if (!near && off && m.t < sim.t + 60) m = next(); const b = Math.abs(m.d), e = world.mu / m.v ** 2; // e turns the straight-line miss into a lowest point
    return { ...m, low: b > world.soi * 0.8 ? b : Math.sqrt(b * b + e * e) - e };
  }

  /* The smallest burn right now that makes the path pass `world` at radius r. { x, y, dv, arrive, low } */
  function trim(sim, world, r) {
    const v = sim.vessel, at = (x, y, near) => miss(sim, world, { x: v.x, y: v.y, vx: v.vx + x, vy: v.vy + y }, near), old = sim.aimed;
    if (old && old.world === world && sim.burning() && sim.t - old.at < 5) { // under way: see the same burn through, rather than chase a new answer at every step
      const g = -sim.body.mu / Math.hypot(v.x, v.y) ** 3 * (sim.t - old.at); old.vx += v.x * g; old.vy += v.y * g; old.at = sim.t;
      const x = old.vx - v.vx, y = old.vy - v.vy; return { ...old.found, x, y, dv: Math.hypot(x, y), angle: Math.atan2(y, x) };
    }
    const now = at(0, 0); sim.aimed = null; if (!now) return null;
    let x = 0, y = 0, m = now; const side = sim.body === world && Math.abs(now.d) > world.radius ? Math.sign(now.d) : 1, h = 0.01;
    for (let i = 0; i < 40; i++) {
      const want = side * aimFor(world, r, m.v), a = at(x + h, y, m), b = at(x, y + h, m); if (!a || !b) return null;
      const gx = (a.d - m.d) / h, gy = (b.d - m.d) / h, g2 = gx * gx + gy * gy; if (!g2) return null;
      let k = (want - m.d) / g2; const most = 40 / Math.sqrt(g2); k = P.clamp(k, -most, most); x += gx * k; y += gy * k;
      m = at(x, y, Math.abs(k) * Math.sqrt(g2) < 5 ? m : null); if (!m) return null; if (Math.abs(want - m.d) < 50) break;
    }
    const found = { x, y, dv: Math.hypot(x, y), angle: Math.atan2(y, x), arrive: m.t, low: now.low, end: m.low };
    sim.aimed = { world, at: sim.t, vx: v.vx + x, vy: v.vy + y, found }; return found;
  }
  return { sendoff, season, crosses, sally, hop, miss, trim, pass, missFrom, flight, EXIT };
});
