/* Flight physics. No drawing, no DOM: runs the same in a browser and in Node.
   Units are SI. Positions are relative to the centre of the body the vessel is
   orbiting, in a non-rotating frame. Angles are radians, counter-clockwise.

   The worlds turn. So there are two kinds of angle: a direction from the centre, as the stars see it (sim.up), and a
   place on the land (sim.place), which is that direction less turnOf(body, t). At t = 0 the two are the same.
   heightAt, slopeAt, tiltAt, regionAt, levelNear and skyline take a place. groundAt and vessel.height take the time too.

   World     bodies and where they are at time t, and how high their ground is (its shape comes from terrain.js)
   Orbit     a Kepler conic: position at a time, time at a radius
   predict   the chain of conics a coasting vessel will follow
   Vessel    a tree of parts moving as one rigid body
   Sim       the clock, staging, time warp and events. The view talks to this. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(require('./terrain.js'));
  else root.Physics = make(root.Terrain);
})(typeof self !== 'undefined' ? self : this, function (Terrain) {
  'use strict';
  const COLD = 290, G0 = 9.80665, TAU = Math.PI * 2, STEP = 1 / 120;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const wrap = a => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };

  /* ---------- World ---------- */
  /* A tree: moons circle planets, planets circle the sun. Everything circles clockwise, the way a rocket goes
     when it leans right off the pad. dist and phase: how far out, and at what angle at t = 0.
     They turn clockwise as well, so the sun comes up on the right. day: seconds from noon to noon. A moon has none of its own:
     it always shows its planet the same side, so its day is as long as its month.
     radius is where heights are counted from. land: the shape of the ground above that, see terrain.js. Without it the world is a smooth ball. */
  const bodies = {};
  function makeBody(b) {
    const up = b.parent ? bodies[b.parent] : null, o = Object.assign({ mu: b.g * b.radius ** 2, atmo: null, soi: Infinity, parent: null, kids: [], up }, b);
    o.land = b.land ? Terrain.make(o.radius, b.land) : null; o.regions = o.land ? o.land.regions : [];
    Object.defineProperty(o, 'peak', { get: () => o.land ? o.land.peak : 0 }); // no ground is higher than this
    if (up) { o.rate = -Math.sqrt((up.mu + o.mu) / o.dist ** 3); o.soi = o.dist * (o.mu / up.mu) ** 0.4; up.kids.push(o); }
    // spin: how fast it turns, in radians a second. The way round the sun takes a little off every day, or adds it
    const year = !up ? 0 : up.up ? up.rate : o.rate; o.spin = !up ? 0 : o.day ? year - TAU / o.day : o.rate; if (up) o.day = TAU / Math.abs(o.spin - year);
    return bodies[o.id] = o;
  }
  const DAWN = -0.75 * Math.PI; // turns the whole system so that it is nine in the morning at the launch site at t = 0
  const sun = makeBody({ id: 'sun', name: 'the Sun', radius: 5e7, g: 6.4 });
  // The id is from an earlier name. Saved careers and flights use it, so it stays.
  const planet = makeBody({ id: 'osta', name: 'Loam', parent: 'sun', dist: 1e9, phase: DAWN, day: 4 * 3600, radius: 300e3, g: 9.81, atmo: { top: 45e3, rho0: 1.2, scale: 5e3 },
    land: { seed: 3, pad: true, regions: [
      { id: 'home', name: 'Home Fields', kind: 'plains', hard: 0, from: 310 }, { id: 'greenback', name: 'Greenback Hills', kind: 'hills', hard: 1, from: 50 },
      { id: 'cloudcomb', name: 'Cloudcomb Range', kind: 'mountains', hard: 2, from: 120, tall: 3600, wide: 16e3 }, { id: 'saffron', name: 'Saffron Steppe', kind: 'dunes', hard: 0, from: 175 },
      { id: 'tablelands', name: 'Old Tables', kind: 'mesas', hard: 1, from: 250 }] } });
  const moon = makeBody({ id: 'pim', name: 'Pim', radius: 80e3, g: 1.6, parent: 'osta', dist: 4e6, phase: 0.6,
    land: { seed: 11, regions: [
      { id: 'cradle', name: 'Cradle Plain', kind: 'plains', hard: 0, from: 320 }, { id: 'teeth', name: 'The Teeth', kind: 'mountains', hard: 2, from: 45, tall: 2400, wide: 11e3 },
      { id: 'quiet-rim', name: 'Quiet Rim', kind: 'basin', hard: 1, from: 90 }, { id: 'old-dune', name: 'Old Dune', kind: 'dunes', hard: 0, from: 175 },
      { id: 'bowls', name: 'Thousand Bowls', kind: 'craters', hard: 1, from: 250 }] } });
  makeBody({ id: 'rusk', name: 'Rusk', parent: 'sun', dist: 1.6e9, phase: DAWN - 0.935, day: 6 * 3600, radius: 180e3, g: 3.7, atmo: { top: 30e3, rho0: 0.12, scale: 6e3 },
    land: { seed: 7, regions: [
      { id: 'ember-flats', name: 'Ember Flats', kind: 'plains', hard: 0, from: 0 }, { id: 'tables', name: 'Table Country', kind: 'mesas', hard: 1, from: 85 },
      { id: 'long-sands', name: 'Long Sands', kind: 'dunes', hard: 0, from: 150 }, { id: 'gash', name: 'The Gash', kind: 'canyon', hard: 2, from: 235 },
      { id: 'old-smoke', name: 'Old Smoke', kind: 'volcano', hard: 1, from: 280 }] } });
  makeBody({ id: 'crumb', name: 'Crumb', parent: 'rusk', dist: 1.2e6, phase: 2, radius: 15e3, g: 0.1,
    land: { seed: 5, regions: [
      { id: 'smooth-side', name: 'Smooth Side', kind: 'plains', hard: 0, from: 0, tall: 14, wide: 900 }, { id: 'knuckle', name: 'The Knuckle', kind: 'mountains', hard: 2, from: 150, tall: 750, wide: 4200, shelf: 900, base: 40 },
      { id: 'dimples', name: 'Dimples', kind: 'craters', hard: 1, from: 240, wide: 2600, base: 330 }] } });
  // gas: air all the way down. Radius is only the depth at which a ship is crushed.
  makeBody({ id: 'orla', name: 'Orla', parent: 'sun', dist: 4e9, phase: DAWN - 2.64, day: 10 * 3600, radius: 1.2e6, g: 8, gas: true, atmo: { top: 120e3, rho0: 2, scale: 16e3 } });
  makeBody({ id: 'sleet', name: 'Sleet', parent: 'orla', dist: 2e7, phase: 1, radius: 90e3, g: 1.8,
    land: { seed: 23, regions: [
      { id: 'glass', name: 'Glass Plain', kind: 'plains', hard: 0, from: 0, tall: 9, wide: 2600 }, { id: 'cracks', name: 'The Long Cracks', kind: 'cracks', hard: 1, from: 110 },
      { id: 'bluehills', name: 'Blue Hills', kind: 'hills', hard: 0, from: 160, tall: 120 }, { id: 'spires', name: 'The Spires', kind: 'mountains', hard: 2, from: 205, tall: 2100, wide: 7e3 },
      { id: 'whiteshelf', name: 'White Shelf', kind: 'plains', hard: 0, from: 250, base: 520, tall: 22 }, { id: 'frozenbowl', name: 'Frozen Bowl', kind: 'basin', hard: 1, from: 305, tall: 1300 }] } });

  /* Where a body is, seen from the one it circles. */
  function bodyState(b, t) {
    const a = b.phase + b.rate * t, c = Math.cos(a), s = Math.sin(a), v = b.rate * b.dist;
    return { x: b.dist * c, y: b.dist * s, vx: -v * s, vy: v * c };
  }
  const moonState = t => bodyState(moon, t);
  /* How far a world has turned since t = 0. */
  const turnOf = (body, t) => body.spin * t;
  /* The place on the land below a point, as an angle. */
  const placeOf = (body, x, y, t) => wrap(Math.atan2(y, x) - turnOf(body, t));
  /* A speed as the turning land below sees it. The air turns with the land. */
  const overLand = (body, s) => ({ vx: s.vx + body.spin * s.y, vy: s.vy - body.spin * s.x });
  /* Move something that stands on the ground along with it. */
  function carry(v, body, dt) {
    const a = body.spin * dt, c = Math.cos(a), s = Math.sin(a), x = v.x * c - v.y * s, y = v.x * s + v.y * c;
    v.x = x; v.y = y; v.angle = wrap(v.angle + a); v.vx = -body.spin * y; v.vy = body.spin * x; v.spin = 0;
  }
  /* The direction of the sun from a world. */
  function sunFrom(body, t) { const s = changeFrame({ x: 0, y: 0, vx: 0, vy: 0 }, body, sun, t); return Math.atan2(-s.y, -s.x); }
  /* How high the sun stands over a place, as the sine of the angle: 1 overhead, 0 on the horizon, below 0 at night. */
  const sunOver = (body, place, t) => Math.cos(place + turnOf(body, t) - sunFrom(body, t));
  /* The local time at a place, from 0 to 24: noon is when the sun is highest, whatever the length of the day. */
  const hourAt = (body, place, t) => (36 - wrap(place + turnOf(body, t) - sunFrom(body, t)) / TAU * 24) % 24;
  /* The ground at a place on a world: metres above body.radius, never less than 0. */
  const heightAt = (body, angle) => body.land ? body.land.height(angle) : 0;
  function groundAt(body, x, y, t) { // the same as a distance from the centre, below a point at a time
    if (t === undefined) throw new Error('groundAt needs the time, because the land turns'); return body.radius + (body.land ? body.land.height(placeOf(body, x, y, t)) : 0);
  }
  /* How the ground rises towards the right, in metres for each metre. d: over how much ground to either side. */
  const slopeAt = (body, angle, d = 1) => body.land ? body.land.slope(angle, d) : 0;
  const regionAt = (body, angle) => body.land ? body.land.region(angle) : null;
  /* How much a ship standing on a place would tilt: metres of rise for each metre between feet `half` metres to either side. */
  const tiltAt = (body, angle, half = 2) => Math.max(Math.abs(slopeAt(body, angle, half)), 0.7 * Math.abs(slopeAt(body, angle, half * 2.5)));
  const LEVEL = 0.12, STEEP = 0.19; // 7 degrees: every ship stands. 11 degrees: a tall one may fall over
  /* The nearest level place, as an angle, or null if there is none within `far` metres. Better one with a few level metres to either side, if that is hardly further. */
  function levelNear(body, angle, half = 2, far = 700) {
    const level = a => tiltAt(body, a, half) < LEVEL, side = (body.g < 0.5 ? 10 : 6) / body.radius; let near = null, till = far;
    for (let d = 0; d <= till; d += 4) for (const way of d ? [1, -1] : [1]) {
      const a = angle - way * d / body.radius; if (!level(a)) continue;
      if ([1, 0.5, -0.5, -1].every(k => level(a + side * k))) return a;
      if (near === null) { near = a; till = Math.min(far, d + 80); }
    }
    return near;
  }
  /* How far above straight ahead the mountains stand, in radians, seen from `alt` above the radius. way: 1 looks right, -1 left. */
  function skyline(body, angle, alt, way = 1, far = 25e3) {
    let up = -Math.PI / 2; if (body.land) for (let d = 60; d < far; d *= 1.06) up = Math.max(up, Math.atan((heightAt(body, angle - way * d / body.radius) - alt) / d - d / 2 / body.radius));
    return up;
  }
  /* How far from the centre an orbit has to stay to meet neither air nor mountains. */
  const clearOf = body => body.radius + (body.atmo ? body.atmo.top : body.peak);
  function density(body, alt) {
    const a = body.atmo;
    if (!a || alt >= a.top) return 0;
    return a.rho0 * Math.exp(-Math.max(alt, 0) / a.scale) * (1 - Math.max(alt, 0) / a.top);
  }

  /* ---------- Orbit ---------- */
  class Orbit {
    constructor(body, s, t) {
      const mu = body.mu, r = Math.hypot(s.x, s.y), v2 = s.vx ** 2 + s.vy ** 2;
      this.body = body;
      let h = s.x * s.vy - s.y * s.vx;
      // A perfectly vertical path has no conic; give it a sliver of sideways motion.
      const hMin = 1e-4 * Math.sqrt(mu * r);
      let vx = s.vx, vy = s.vy;
      if (Math.abs(h) < hMin) {
        const add = ((h < 0 ? -hMin : hMin) - h) / r;
        vx += -s.y / r * add; vy += s.x / r * add; h = h < 0 ? -hMin : hMin;
      }
      this.dir = h < 0 ? -1 : 1;
      let alpha = 2 / r - v2 / mu;                         // 1/a
      if (Math.abs(alpha) * r < 1e-7) alpha = 1e-7 / r;    // step off the exact parabola
      this.a = 1 / alpha;
      const p = h * h / mu, rv = s.x * vx + s.y * vy;
      const ex = (vy * h) / mu - s.x / r, ey = (-vx * h) / mu - s.y / r;
      this.e = Math.sqrt(Math.max(0, 1 - p * alpha)); if (this.e < 1e-7) this.e = 0; // a circle: rounding would put its lowest point anywhere
      this.w = this.e ? Math.atan2(ey, ex) : Math.atan2(s.y, s.x);
      this.b = Math.sqrt(Math.abs(this.a) * p);
      this.n = Math.sqrt(mu / Math.abs(this.a) ** 3);
      this.peri = p / (1 + this.e);
      this.apo = alpha > 0 ? this.a * (1 + this.e) : Infinity;
      this.period = alpha > 0 ? TAU / this.n : Infinity;
      let M;
      if (!this.e) M = 0;
      else if (alpha > 0) {
        const E = Math.atan2(rv / Math.sqrt(mu * this.a), 1 - r / this.a);
        M = E - rv / Math.sqrt(mu * this.a);
      } else {
        const sh = rv / Math.sqrt(-mu * this.a) / this.e;
        M = this.e * sh - Math.asinh(sh);
      }
      this.tp = t - M / this.n;                            // time of the lowest point
    }
    anomaly(t) {
      const e = this.e;
      let M = this.n * (t - this.tp);
      if (this.a > 0) {
        M = wrap(M);
        let lo = -Math.PI, hi = Math.PI, E = M + e * Math.sin(M);
        for (let i = 0; i < 60; i++) {
          const f = E - e * Math.sin(E) - M;
          if (f > 0) hi = E; else lo = E;
          let next = E - f / (1 - e * Math.cos(E));
          if (!(next > lo && next < hi)) next = (lo + hi) / 2;
          if (Math.abs(next - E) < 1e-14) return next;
          E = next;
        }
        return E;
      }
      let H = Math.asinh(M / e);
      for (let i = 0; i < 80; i++) {
        const d = (e * Math.sinh(H) - H - M) / (e * Math.cosh(H) - 1);
        H -= clamp(d, -1, 1);
        if (Math.abs(d) < 1e-13) break;
      }
      return H;
    }
    /* Position and velocity for an eccentric (or hyperbolic) anomaly. */
    at(E) {
      const { a, b, e, dir } = this, k = Math.sqrt(this.body.mu * Math.abs(a));
      let x, y, r, vx, vy;
      if (a > 0) {
        const c = Math.cos(E), s = Math.sin(E);
        x = a * (c - e); y = b * s; r = a * (1 - e * c);
        vx = -k * s / r; vy = k * (b / a) * c / r;
      } else {
        const c = Math.cosh(E), s = Math.sinh(E);
        x = a * (c - e); y = b * s; r = a * (1 - e * c);
        vx = -k * s / r; vy = k * (b / -a) * c / r;
      }
      y *= dir; vy *= dir;
      const cw = Math.cos(this.w), sw = Math.sin(this.w);
      return { x: x * cw - y * sw, y: x * sw + y * cw, vx: vx * cw - vy * sw, vy: vx * sw + vy * cw };
    }
    state(t) { return this.at(this.anomaly(t)); }
    /* Seconds from the lowest point up to radius r, or null if never reached. */
    climb(r) {
      if (r < this.peri || r > this.apo) return null; if (!this.e) return 0;
      const c = (1 - r / this.a) / this.e;
      if (this.a > 0) { const E = Math.acos(clamp(c, -1, 1)); return (E - this.e * Math.sin(E)) / this.n; }
      const H = Math.acosh(Math.max(1, c)); return (this.e * Math.sinh(H) - H) / this.n;
    }
    /* Next time at or after t that the path crosses r going up (+1) or down (-1). */
    timeAt(r, way, t) {
      const c = this.climb(r);
      if (c === null) return Infinity;
      const when = this.tp + way * c;
      if (this.a < 0) return when >= t ? when : Infinity;
      return when + Math.ceil((t - when) / this.period) * this.period;
    }
    nextApo(t) { return this.a > 0 ? this.timeAt(this.apo * (1 - 1e-12), 1, t) : Infinity; }
    nextPeri(t) {
      if (this.a < 0) return this.tp >= t ? this.tp : Infinity;
      return this.tp + Math.ceil((t - this.tp) / this.period) * this.period;
    }
  }

  /* First time in [t0, t1] that a path round a body enters the pull of `moon`, one of the bodies that circle it. */
  function findEncounter(orbit, t0, t1, moon) {
    const lo = moon.dist - moon.soi, hi = moon.dist + moon.soi;
    if (orbit.apo < lo || orbit.peri > hi) return null;
    const gap = t => { const s = orbit.state(t), m = bodyState(moon, t); return Math.hypot(s.x - m.x, s.y - m.y) - moon.soi; };
    const cuts = [t0];
    for (const r of [lo, hi]) for (const way of [1, -1]) { const c = orbit.timeAt(r, way, t0); if (c < t1) cuts.push(c); }
    if (isFinite(t1)) cuts.push(t1);
    cuts.sort((a, b) => a - b);
    for (let i = 0; i + 1 < cuts.length; i++) {
      const a = cuts[i], b = cuts[i + 1], s = orbit.state((a + b) / 2), r = Math.hypot(s.x, s.y);
      if (r < lo || r > hi || b - a < 1e-3) continue;
      const N = clamp(Math.ceil((b - a) / (TAU / -moon.rate / 440)), 24, 400), dt = (b - a) / N;
      let g0 = gap(a), g1 = gap(a + dt);
      if (g0 < 0 && g1 < g0) return a;
      for (let k = 1; k <= N; k++) {
        const t = a + k * dt, g2 = k < N ? gap(t + dt) : Infinity;
        let inside = null;
        if (g1 < 0 && g0 >= 0) inside = t;
        else if (g0 > 0 && g1 > 0 && g1 <= g0 && g1 <= g2) { // a graze between samples
          let l = t - dt, h = Math.min(t + dt, b);
          for (let j = 0; j < 40; j++) { const m1 = l + (h - l) / 3, m2 = h - (h - l) / 3; if (gap(m1) < gap(m2)) h = m2; else l = m1; }
          if (gap(l) < 0) inside = l;
        }
        if (inside !== null) {
          let l = t - dt, h = inside;
          for (let j = 0; j < 50; j++) { const m = (l + h) / 2; if (gap(m) < 0) h = m; else l = m; }
          return h;
        }
        g0 = g1; g1 = g2;
      }
    }
    return null;
  }

  /* When a path next comes within `gap` metres of the ground, at or after t. Infinity if it never does.
     Steps along the path, each time no further than the ground could come up to meet it. */
  const NEAR = 50; // metres up, where a coasting ship is handed over to the forces
  function touch(orbit, t, gap = 0) {
    const body = orbit.body, top = body.radius + body.peak + gap;
    if (orbit.peri > top) return Infinity;
    const end = t + orbit.period; let high = null;
    for (let n = 0; n < 1500 && t < end; n++) {
      let s = orbit.state(t), r = Math.hypot(s.x, s.y), climb = (s.x * s.vx + s.y * s.vy) / r;
      if (high === null && r <= top) { const h = r - groundAt(body, s.x, s.y, t); if (h < gap * 2) gap = Math.max(0, h / 2); high = h; } // starts close to the ground: only count it once it gets closer still
      if (r > top + 0.01) /* rounding must not take it past its way down */ { const down = orbit.timeAt(top, -1, t); if (!isFinite(down) || down >= end) return Infinity; if (down > t + 1e-6) { t = down; continue; } }
      const clear = r - groundAt(body, s.x, s.y, t) - gap; if (clear < 0.02 * gap + 0.05) return t;
      const side = Math.abs(s.x * s.vy - s.y * s.vx) / r + Math.abs(body.spin) * r; t += Math.max(clear / (Math.max(0, -climb) + 1.3 * side + body.g + 0.2), 1e-3);
    }
    return Infinity;
  }

  /* The same motion seen from another body, however far apart the two are. */
  function changeFrame(s, from, to, t) {
    if (from === to) return s;
    const o = { x: s.x, y: s.y, vx: s.vx, vy: s.vy };
    const shift = (b, k) => { for (; b.up; b = b.up) { const m = bodyState(b, t); o.x += k * m.x; o.y += k * m.y; o.vx += k * m.vx; o.vy += k * m.vy; } };
    if (from.up === to) { const m = bodyState(from, t); o.x += m.x; o.y += m.y; o.vx += m.vx; o.vy += m.vy; }
    else if (to.up === from) { const m = bodyState(to, t); o.x -= m.x; o.y -= m.y; o.vx -= m.vx; o.vy -= m.vy; }
    else { shift(from, 1); shift(to, -1); }
    return o;
  }

  const HEAT = 4e8; // scales air heating: at 1, parts settle at 1200 K
  /* When to burn forward from a round orbit so the far end meets the moon.
     Returns the time and the direction from the planet's centre to burn at. */
  function moonWindow(sim, moon = sim.body.kids[0]) {
    const o = sim.path()[0].orbit;
    if (!moon || sim.body !== moon.up || !(o.apo < moon.dist / 2)) return null;
    const half = Math.PI * Math.sqrt(((o.a + moon.dist) / 2) ** 3 / sim.body.mu), m = bodyState(moon, sim.t);
    const n = o.dir * o.n - moon.rate, gap = wrap(Math.atan2(m.y, m.x) + moon.rate * half - Math.PI - sim.up);
    let wait = gap / n; const lap = TAU / Math.abs(n);
    while (wait < 0) wait += lap;
    return { t: sim.t + wait, angle: sim.up + o.dir * o.n * wait };
  }

  /* When to burn forward from an orbit round a moon to fall back into the air of its planet
     for the least fuel, or to pass just above it when not landing there. Tries every point of the next lap. Returns { t, dv } or null. */
  function homeWindow(sim, land = true, from = sim.t) { // from: not before this time
    const p = sim.path()[0], o = p.orbit, moon = sim.body, home = moon.up;
    if (!home || !home.atmo || p.why !== 'loop' || sim.burning()) return null;
    if (sim.home && sim.home.orbit === o && sim.home.land === land && sim.home.t > sim.t && sim.home.t > from - 1) return sim.home;
    const top = home.atmo.top, most = land ? top * 0.67 : top * 4, least = land ? top * -2.2 : top * 1.2;
    // Roughly what it takes: escape, with enough left over to fall the rest of the way
    const spare = moon.dist * -moon.rate * (1 - Math.sqrt(2 * home.radius / (home.radius + moon.dist))), guess = Math.sqrt(2 * moon.mu / o.a + spare ** 2) - Math.sqrt(moon.mu / o.a);
    let best = null;
    for (let k = 0; k < 90; k++) {
      const t = Math.max(sim.t + 30, from) + o.period * k / 90, s = o.state(t), sp = Math.hypot(s.vx, s.vy);
      for (let dv = 0.28 * guess; dv < 2 * guess && (!best || dv < best.dv); dv += guess / 42) {
        const z = { x: s.x, y: s.y, vx: s.vx * (1 + dv / sp), vy: s.vy * (1 + dv / sp) }, away = new Orbit(moon, z, t);
        if (away.apo < moon.soi * EXIT || away.peri < clearOf(moon)) continue;
        const out = away.timeAt(moon.soi * EXIT, 1, t), low = new Orbit(home, changeFrame(away.state(out), moon, home, out), out).peri - home.radius;
        if (low < most && low > least) best = { t, dv, land, orbit: o };
      }
    }
    sim.home = best;
    return best;
  }

  const SEA = planet.atmo.rho0; // engines feel the air as a share of what it is at Loam's ground
  const thick = body => !!body.atmo && body.atmo.rho0 > 0.4; // enough air to land by parachute alone

  /* Landing without air, or with little: the latest moment to start slowing down. Flies the burn ahead of time,
     with a tenth of the engine held back, and looks for the last start that stops just inside the FINAL metres, where the pilot takes over. */
  const FINAL = 100, SELF = 450; // SELF: a ship that stops falling below this lets itself down the rest of the way
  const pull = sim => sim.vessel.engines().reduce((a, e) => a + (e.solid ? 0 : e.thrust), 0) / sim.vessel.mass; // full power, in m/s2
  /* A good speed to come down with at h metres. To keep to it, the ship never has to push harder than one and a half times its weight. */
  const sinkRate = (body, h, spare) => 3 + Math.min(h * 0.1, Math.sqrt(body.g * h), Math.sqrt(0.5 * Math.max(0, spare) * h)); // slower for an engine with little to spare
  function braking(sim) {
    const v = sim.vessel, body = sim.body, thrust = v.engines().reduce((a, e) => a + (e.solid ? 0 : e.thrust), 0);
    if (thick(body) || v.landed || !thrust) return null;
    if (body.atmo) return brakingInAir(sim, thrust);
    const o = sim.path()[0].orbit, hit = touch(o, sim.t), a = 0.9 * thrust / v.mass;
    if (!isFinite(hit) || a <= body.g) return null;
    const lid = body.radius + body.peak + FINAL, clears = t => {
      const s = o.state(t), dt = Math.max(0.05, Math.hypot(s.vx, s.vy) / a / 60);
      for (let i = 0; i < 400; i++) {
        const w = overLand(body, s), sp = Math.hypot(w.vx, w.vy), r = Math.hypot(s.x, s.y);
        if (r < lid && r < groundAt(body, s.x, s.y, t + i * dt) + FINAL * 0.8) return false;
        if (sp < a * dt) break; // only a stop counts: a fast ship can level off for a moment and still come down
        const g = body.mu / r ** 3;
        s.vx -= (w.vx / sp * a + s.x * g) * dt; s.vy -= (w.vy / sp * a + s.y * g) * dt; s.x += s.vx * dt; s.y += s.vy * dt;
      }
      return { x: s.x, y: s.y };
    };
    let lo = sim.t, hi = hit;
    if (!clears(lo)) for (let i = 1; i < 10; i++) if (clears(sim.t + (hit - sim.t) * i / 10)) lo = sim.t + (hit - sim.t) * i / 10; // a hill may be in the way now but not later
    if (lo === sim.t && !clears(lo)) hi = lo; else for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (clears(m)) lo = m; else hi = m; }
    const height = Math.max(0, v.height(body, sim.t));
    return { hit, start: lo - 3, height, safe: sinkRate(body, height, a - body.g), end: clears(lo) || null }; // safe: a good speed for the final metres. end: where full power from `start` brings it to a stop
  }

  /* The same in thin air, where drag and open parachutes help. Flies the whole fall ahead, then looks for the last point
     on it from which full power still stops the ship. */
  function brakingInAir(sim, thrust) {
    const v = sim.vessel, body = sim.body, p = sim.path()[0], R = body.radius, top = R + body.atmo.top, a = 0.9 * thrust / v.mass, loss = 1 - v.engines().reduce((n, e) => n + (e.solid ? 0 : e.thrust * e.ispSea / e.ispVac), 0) / thrust, up = Math.hypot(v.x, v.y);
    if (a <= body.g || (up > top && p.why !== 'air')) return null;
    const s0 = up > top ? p.orbit.state(p.t1) : v, t0 = up > top ? p.t1 : sim.t, chutes = v.parts.filter(p => p.chute && p.armed && !(p.folded && sim.climbRate > -5));
    const go = (s, push, dt) => { // one step, engine first pointing backward
      const r = Math.hypot(s.x, s.y), w = overLand(body, s), sp = Math.hypot(w.vx, w.vy) || 1e-6, rho = density(body, r - R), g = body.mu / r ** 3; let area = v.rear;
      if (chutes.length) s.open = s.open.map((o, i) => { o = unfurl(body, o, rho, sp, r - groundAt(body, s.x, s.y, s.t), dt); area += chutes[i].chute * o * o; return o; });
      const k = (push * (1 - loss * rho / SEA) + Math.min(0.5 * rho * sp * sp * area / v.mass, 0.4 * sp / dt)) / sp;
      s.vx -= (w.vx * k + s.x * g) * dt; s.vy -= (w.vy * k + s.y * g) * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.t += dt;
    };
    const copy = s => ({ x: s.x, y: s.y, vx: s.vx, vy: s.vy, open: [...s.open], t: s.t }), s = copy({ ...s0, open: chutes.map(p => p.open), t: t0 }), line = [];
    const lid = R + body.peak + FINAL; // nothing to hit above this
    for (let r; (r = Math.hypot(s.x, s.y)) > lid || r > groundAt(body, s.x, s.y, s.t);) { line.push(copy(s)); if (line.length > 1500 || Math.hypot(s.x, s.y) > top + 1) return null; go(s, 0, line.length < 600 ? 0.25 : 1); }
    const clears = i => {
      const s = copy(line[i]), dt = Math.max(0.05, Math.hypot(s.vx, s.vy) / a / 60);
      for (let n = 0; n < 400; n++) {
        { const r = Math.hypot(s.x, s.y); if (r < lid && r < groundAt(body, s.x, s.y, s.t) + FINAL * 0.8) return false; }
        const w = overLand(body, s); if (Math.hypot(w.vx, w.vy) < a * dt) break;
        go(s, a, dt);
      }
      return { x: s.x, y: s.y };
    };
    let lo = 0, hi = line.length - 1;
    if (!clears(0)) for (let i = 1; i < 10; i++) if (clears(Math.floor(hi * i / 10))) lo = Math.floor(hi * i / 10);
    if (!lo && !clears(0)) hi = 0; else while (hi - lo > 1) { const m = (lo + hi) >> 1; if (clears(m)) lo = m; else hi = m; }
    const height = Math.max(0, v.height(body, sim.t)), end = line[line.length - 1], hits = overLand(body, end);
    return { hit: end.t, start: line[lo].t - 3, height, safe: sinkRate(body, height, a - body.g), end: clears(lo) || null, touch: Math.hypot(hits.vx, hits.vy) };
  }

  /* How a parachute opens: not in thin air or too fast, then bunched up so that the fall stays quick, and wide only as late as
     is safe. In air too thin to land by parachute alone it has to work from higher up. The result is how wide it is, from 0 to 1;
     it catches air by the square of that. */
  const OPENS = { rho: 0.02, speed: 320 }; // the thinnest air and the highest speed at which one begins to open
  const bunched = body => thick(body) ? 0.1 : 0.19; // how wide it stays until it is close to the ground
  function unfurl(body, open, rho, sp, high, dt) { // high: metres above the ground
    if (!open && (rho < OPENS.rho || sp > OPENS.speed)) return 0;
    const air = thick(body), full = high < (air ? 200 + 2 * sp : 2500) ? 1 : bunched(body), from = open || 0.001;
    return Math.max(open, from + clamp(full - from, 0, dt / (sp > 150 ? 12 : 2.5)));
  }

  /* What the armed parachutes are doing, for the stage list, or null if none is armed. state: 'waits', 'opening', 'part', 'open' or 'folded'
     (put away on the ground until the next fall). open: how wide, from 0 to 1. While it waits, high and speed are the limits it
     still has to come under, each left out once it is met; airless: there is nothing here to open in. */
  function chutes(sim) {
    const v = sim.vessel, body = sim.body, list = v.parts.filter(p => p.chute && p.armed); if (!list.length) return null;
    const open = list.reduce((m, p) => Math.max(m, p.open), 0), wind = overLand(body, v), sp = Math.hypot(wind.vx, wind.vy);
    if (open) return { open, state: open >= 1 ? 'open' : Math.abs(open - bunched(body)) < 0.001 && sim.above > 200 ? 'part' : 'opening' }; // once past that it may pause on its way, but it is opening
    if (list.every(p => p.folded)) return { open, state: 'folded' };
    if (!body.atmo || density(body, 0) < OPENS.rho) return { open, state: 'waits', airless: true };
    const out = { open, state: 'waits' }; if (sp > OPENS.speed) out.speed = OPENS.speed;
    if (density(body, sim.alt) < OPENS.rho) { let lo = 0, hi = body.atmo.top; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (density(body, m) < OPENS.rho) hi = m; else lo = m; } out.high = lo; }
    return out;
  }

  /* The touchdown speed the ship can take: that of the weakest part it will stand on, legs and any engine that reaches as low. */
  function standsOn(sim) {
    const v = sim.vessel, legs = v.parts.some(p => p.kind === 'leg'); // legs mean it will land upright; otherwise go by how it is turned now
    const foot = legs ? p => p.y - p.h / 2 : p => Math.min(...CORNERS.map(k => { const o = v.offset(p.x + k[0] * p.w / 2, p.y + k[1] * p.h / 2); return Math.hypot(v.x + o.x, v.y + o.y); }));
    const feet = v.parts.map(p => [foot(p), p.impact]), low = Math.min(...feet.map(f => f[0])); return Math.min(...feet.filter(f => f[0] < low + 0.1).map(f => f[1]));
  }

  /* The fall from here to the ground if the pilot changes nothing, flown ahead as a single point with today's throttle.
     t: seconds until it touches or stops. speed: how fast it touches down. angle: at which place on the land. stop: how high it hangs if the engine stops the fall first. */
  function fall(sim, most = 400) {
    const v = sim.vessel, body = sim.body, foot = Math.hypot(v.x, v.y) - groundAt(body, v.x, v.y, sim.t) - v.height(body, sim.t), burn = v.engines().filter(e => sim.power(e) > 0);
    const s = { x: v.x, y: v.y, vx: v.vx, vy: v.vy }, chutes = v.parts.filter(p => p.chute && p.armed).map(p => ({ area: p.chute, open: p.open }));
    const F = burn.reduce((a, e) => a + sim.power(e) * e.thrust, 0), flow = burn.reduce((a, e) => a + sim.power(e) * e.thrust / (e.ispVac * G0), 0);
    let mass = v.mass, fuel = burn.reduce((a, e) => Math.max(a, v.fuelFor(e)), 0);
    for (let t = 0; t < most;) {
      const now = sim.t + t, w = overLand(body, s), r = Math.hypot(s.x, s.y), ux = s.x / r, uy = s.y / r, climb = s.vx * ux + s.vy * uy, side = w.vx * uy - w.vy * ux, sp = Math.hypot(w.vx, w.vy), ground = groundAt(body, s.x, s.y, now), high = r - ground - foot;
      if (high <= 0) return { t, speed: -climb, side: Math.abs(side), angle: placeOf(body, s.x, s.y, now) };
      const push = F && fuel > 0; if (push && climb > -0.3) return { t, stop: high, angle: placeOf(body, s.x, s.y, now) };
      const dt = clamp(high / Math.max(-climb + 0.6 * Math.abs(side), 1) / 30, 0.02, body.atmo ? 0.1 : 0.5), g = body.mu / (r * r), rho = density(body, r - body.radius);
      let ax = -ux * g, ay = -uy * g;
      if (push) {
        const a = sim.hold !== 'back' ? v.angle : r - ground < LOW ? Math.atan2(uy, ux) + Math.atan2(side, Math.max(-climb, 4)) : Math.atan2(-w.vy, -w.vx);
        ax += Math.cos(a) * F / mass; ay += Math.sin(a) * F / mass; fuel -= flow * dt; mass -= flow * dt;
      }
      if (rho > 0 && sp > 0.01) {
        let area = Math.cos(v.angle) * w.vx + Math.sin(v.angle) * w.vy > 0 ? v.front : v.rear;
        for (const c of chutes) { c.open = unfurl(body, c.open, rho, sp, r - ground, dt); area += c.area * c.open ** 2; }
        const D = Math.min(0.5 * rho * sp * area / mass, 0.4 / dt); ax -= w.vx * D; ay -= w.vy * D;
      }
      s.vx += ax * dt; s.vy += ay * dt; s.x += s.vx * dt; s.y += s.vy * dt; t += dt;
    }
    return null;
  }

  /* Everything the landing gauge shows. level: 'good', 'warn' or 'bad'. brake: the height by which braking has to begin.
     Uses the same limits as the guide, so the two never disagree. */
  function approach(sim) {
    const v = sim.vessel; if (sim.body.gas || v.landed || sim.over || !v.parts.length || sim.climbRate > -0.5) return null;
    const end = fall(sim); if (!end) return null;
    const height = Math.max(0, v.height(sim.body, sim.t)), out = { height, ...end, brake: 0 }, side = sim.sideStep;
    out.tilt = side ? 0 : tiltAt(sim.body, end.angle, sim.stance); // the ship moves to level ground by itself
    const say = (level, words) => Object.assign(out, { level, words });
    const limit = out.limit = standsOn(sim);
    const soft = end.speed < limit * 0.7 && !(end.side > limit * 0.9), burning = sim.burning(), engine = v.engines().some(e => !e.solid);
    let wait = Infinity; // seconds until braking has to begin
    if (engine) {
      const b = braking(sim);
      if (b && height > (byHand(sim, b) ? SELF : FINAL)) {
        wait = b.start - sim.t; if (sim.speed <= 15) wait = burning ? Infinity : Math.max(wait, 1); // slow enough to wait
        if (wait <= 0) out.brake = height * 1.1;
        else if (wait < Infinity) { const s = sim.path()[0].orbit.state(b.start); out.brake = clamp(Math.hypot(s.x, s.y) - Math.hypot(v.x, v.y) + height, 0, height); }
      } else if (b) {
        out.brake = Math.max(0, (sim.speed / 1.2 - 2) * 10); wait = sim.speed > b.safe * 1.5 ? 0 : sim.speed > b.safe * 1.2 ? 5 : Infinity;
      } else { // in air: what full power would need, with three seconds to spare
        const F = v.engines().reduce((a, e) => a + (e.solid ? 0 : e.thrust * e.ispSea / e.ispVac), 0), a = 0.9 * F / v.mass - sim.body.g;
        if (a > 0 && !soft) { out.brake = sim.climbRate ** 2 / 2 / a - 3 * sim.climbRate; wait = (height - out.brake) / -sim.climbRate; }
      }
    }
    out.wait = wait;
    if (end.stop !== undefined) return out.tilt > STEEP && height < LOW ? say('warn', 'Steep ground') : say('good', 'Braking well');
    if (soft && out.tilt > STEEP && height < 2 * LOW) return say('warn', 'Steep ground');
    if (soft) return end.side > limit * 0.6 ? say('warn', 'Drifting') : say('good', 'Soft landing');
    if (end.speed < limit * 0.7) return say('bad', 'Too fast sideways');
    if (wait <= 0) return say('bad', burning ? 'More power' : 'Brake now');
    if (wait < 10) return say('warn', burning ? 'More power' : 'Brake soon');
    if (out.brake || (engine && height < FINAL) || wait === Infinity && engine && !sim.body.atmo) return say('good', 'Room to brake');
    return say('bad', v.parts.some(p => p.chute && !p.armed) && sim.body.atmo ? 'Open chute' : 'Too fast to land');
  }

  /* Without landing help, the last stretch is flown by hand as soon as the ship is slow enough for its height. b: from braking */
  const byHand = (sim, b) => !sim.lands && b.height < SELF && sim.speed < b.safe * 1.5;
  const LOW = 1000; // metres above the ground, below which holding backward means landing
  const EXIT = 1.005; // leave the moon's pull slightly further out than you enter it, so the frame never flickers

  /* One stretch of coasting: the conic, and what ends it. */
  function nextPatch(body, s, t) { return patch(new Orbit(body, s, t), t); }
  function patch(orbit, t) {
    const body = orbit.body;
    let end = isFinite(orbit.period) ? t + orbit.period : Infinity, why = 'loop', to = null;
    const down = body.atmo ? orbit.timeAt(clearOf(body), -1, t) : touch(orbit, t, NEAR);
    if (down < end) { end = down; why = body.atmo ? 'air' : 'ground'; }
    if (body.up) {
      const out = orbit.timeAt(body.soi * EXIT, 1, t);
      if (out < end) { end = out; why = 'exit'; to = body.up; }
    }
    for (const kid of body.kids) {
      const hit = findEncounter(orbit, t, end, kid);
      if (hit !== null && hit < end) { end = hit; why = 'enter'; to = kid; }
    }
    return { body, orbit, t0: t, t1: end, why, to };
  }
  function predict(body, s, t, max = 4) {
    const out = [];
    for (let i = 0; i < max; i++) {
      const p = nextPatch(body, s, t);
      out.push(p);
      if (!p.to) break;
      s = changeFrame(p.orbit.state(p.t1), body, p.to, p.t1); body = p.to; t = p.t1;
    }
    return out;
  }

  /* ---------- Vessel ---------- */
  /* Part fields: id, kind, name, x, y (centre, y towards the nose), w, h, dry,
     fuel, solid, ownFuel, thrust, ispVac, ispSea, gimbal, wheel, fin, chute, impact (m/s), maxTemp (K), parent.
     Everything after h is optional. */
  function makePart(p) {
    return Object.assign({ dry: 0, fuel: 0, thrust: 0, ispVac: 0, ispSea: 0, gimbal: 0, wheel: 0, fin: 0, chute: 0,
      impact: 8, maxTemp: 1200, temp: COLD, parent: null, on: false, open: 0, armed: false }, p, { fuelMax: p.fuelMax || p.fuel || 0 });
  }

  class Vessel {
    constructor(parts) {
      this.parts = parts.map(makePart);
      this.links = []; // pairs of part ids joined by docking, on top of the parent tree
      this.x = 0; this.y = 0; this.vx = 0; this.vy = 0; this.angle = Math.PI / 2; this.spin = 0;
      this.landed = false; this.still = 0; this.touching = false; this.astride = false; this.drive = 0; this.q = 0; this.accel = 0;
      this.shape();
    }
    get root() { return this.parts.find(p => p.kind === 'pod'); }
    part(id) { return this.parts.find(p => p.id === id); }

    /* Mass, centre of mass and inertia. Returns how far the centre moved. */
    balance() {
      let m = 0, x = 0, y = 0, I = 0;
      for (const p of this.parts) { const k = p.dry + p.fuel; m += k; x += p.x * k; y += p.y * k; }
      x /= m; y /= m;
      for (const p of this.parts) { const k = p.dry + p.fuel; I += k * ((p.w ** 2 + p.h ** 2) / 12 + (p.x - x) ** 2 + (p.y - y) ** 2); }
      this.mass = m; this.cx = x; this.cy = y; this.inertia = I;
    }
    /* Call when parts come or go: outline, fuel groups and frontal area. */
    shape() {
      this.balance();
      const by = new Map(this.parts.map(p => [p.id, p])), group = new Map();
      const find = p => { while (group.get(p) !== p) p = group.get(p); return p; };
      for (const p of this.parts) group.set(p, p);
      for (const p of this.parts) {
        const up = by.get(p.parent);
        if (up && p.kind !== 'decoupler' && up.kind !== 'decoupler') group.set(find(p), find(up));
      }
      this.tanks = new Map();
      for (const e of this.parts) if (e.thrust || e.puff) this.tanks.set(e.id, e.solid || e.ownFuel ? [e] : this.parts.filter(p => p.fuelMax && !p.solid && !p.ownFuel && find(p) === find(e)));
      const cols = [];
      for (const p of [...this.parts].sort((a, b) => b.w - a.w)) {
        if (p.fin || p.kind === 'leg') continue;
        const c = cols.find(c => Math.abs(c.x - p.x) < (c.w + p.w) / 2 * 0.9);
        if (!c) cols.push({ x: p.x, w: p.w, top: p }); else if (p.y > c.top.y) c.top = p;
      }
      this.front = cols.reduce((s, c) => s + Math.PI / 4 * c.w ** 2 * (/pod|chute|nose/.test(c.top.kind) || c.top.chute ? 0.28 : 0.7), 0);
      this.rear = cols.reduce((s, c) => s + Math.PI / 4 * c.w ** 2 * 0.95, 0);
      this.reach = Math.max(...this.parts.map(p => Math.hypot(Math.abs(p.x - this.cx) + p.w / 2, Math.abs(p.y - this.cy) + p.h / 2)));
    }
    /* A point in part coordinates, as an offset from the centre of mass in world axes. */
    offset(px, py) {
      const c = Math.cos(this.angle), s = Math.sin(this.angle), x = px - this.cx, y = py - this.cy;
      return { x: y * c + x * s, y: y * s - x * c };
    }
    fuelFor(e) { let f = 0; for (const t of this.tanks.get(e.id) || []) f += t.fuel; return f; }
    engines() { return this.parts.filter(p => p.thrust && p.on && this.fuelFor(p) > 0); }
    /* Height of the lowest corner above the surface. */
    height(body, t) {
      const high = Math.hypot(this.x, this.y) - groundAt(body, this.x, this.y, t);
      if (high > this.reach + 2000) return high - this.reach;
      let low = Infinity;
      for (const p of this.parts) for (const k of CORNERS) {
        const o = this.offset(p.x + k[0] * p.w / 2, p.y + k[1] * p.h / 2);
        const x = this.x + o.x, y = this.y + o.y; low = Math.min(low, Math.hypot(x, y) - groundAt(body, x, y, t));
      }
      return low;
    }
    /* Put it on the ground at a place on the land, square to the slope. */
    stand(body, place, t) {
      const wide = Math.max(...this.parts.map(p => Math.abs(p.x - this.cx) + p.w / 2)); const angle = place + turnOf(body, t); this.angle = wrap(angle + Math.atan(slopeAt(body, place, wide)));
      let r = body.radius + heightAt(body, place) + this.reach; for (let i = 0; i < 4; i++) { this.x = r * Math.cos(angle); this.y = r * Math.sin(angle); r -= this.height(body, t); }
      this.x = r * Math.cos(angle); this.y = r * Math.sin(angle); carry(this, body, 0); this.landed = true;
    }
  }
  const CORNERS = [[-1, -1], [1, -1], [-1, 1], [1, 1]];

  /* ---------- Sim ---------- */
  const PAD = Math.PI / 2; // the place of the launch pad on Loam
  /* Saves from before the worlds turned: whatever stood on the land, or flew low over it, goes along with the land to where that is now.
     d: a saved flight, or the ships that are kept between flights. */
  function catchUp(d) {
    if (!d || d.turns) return d; d = JSON.parse(JSON.stringify(d)); d.turns = 1;
    const shift = (m, id) => {
      const b = bodies[id], low = m.landed || Math.hypot(m.x, m.y) < b.radius + nearOf(b), a = !b.up ? DAWN : low ? turnOf(b, d.t) : 0, c = Math.cos(a), s = Math.sin(a); if (b.up && !low) return;
      Object.assign(m, { x: m.x * c - m.y * s, y: m.x * s + m.y * c, vx: m.vx * c - m.vy * s, vy: m.vx * s + m.vy * c, angle: wrap(m.angle + a) }); if (low && b.up) { m.vx -= b.spin * m.y; m.vy += b.spin * m.x; }
    };
    if (d.vessel) { shift(d.vessel.move, d.body); if (d.holdAngle !== undefined) d.holdAngle = d.vessel.move.angle; } for (const x of d.debris || []) shift(x.move, d.body);
    for (const s of (d.dock || d).ships || []) shift(s.v.move, s.body); return d;
  }
  /* Up to this height a ship that is not in orbit has to do with the land below: its speed counts from there. */
  const nearOf = body => body.atmo ? body.atmo.top : Math.max(body.radius * 0.4, body.peak * 1.6);

  const WARPS = [1, 2, 4, 10, 50, 100, 1000, 5000, 20000, 100000], LIVE_WARP = 2; // the fastest index allowed while forces act

  class Sim {
    /* rocket: { name, parts:[…], stages:[[part id, …], …] }, first stage first. */
    constructor(rocket) {
      this.rocket = rocket;
      this.t = 0; this.since = 0; /* when this flight lifted off */ this.body = planet; this.events = []; this.debris = [];
      this.throttle = 0; this.ease = 1; this.turn = 0; this.hold = 'steady'; this.holdAngle = Math.PI / 2;
      this.warp = 0; this.rate = 1; this.warpTo = null; this.stage = 0; this.launched = false; this.over = null; this.maxAlt = 0;
      this.help = false; // landing help: a ship that has stopped falling low over a world without thick air lets itself down
      this.why = null; // why the ship last lost a part: { part, speed, takes, way: 'down', 'side' or 'heat', steep, t }
      this.aim = null; // the id of the region the pilot wants to land in, or null for any easy one
      this.goal = 'pim'; this.markAngle = null; // where the pilot wants to go, and which way the next small burn points
      this.log = null; // for whoever keeps score: plain JSON, saved with the flight and never read here
      const v = this.vessel = new Vessel(rocket.parts);
      this.toPad();
      this.paths = null; this.pathAge = 0; this.rail = null;
      this.unpackDock();
    }
    /* Stand on the launch pad, wherever that has got to by now. */
    toPad() {
      const v = this.vessel, up = PAD + turnOf(planet, this.t), r = planet.radius + v.cy - Math.min(...v.parts.map(p => p.y - p.h / 2));
      v.x = r * Math.cos(up); v.y = r * Math.sin(up); v.angle = this.holdAngle = wrap(up); carry(v, planet, 0); v.landed = true;
    }
    static load(d) {
      d = catchUp(d); const s = new Sim(d.rocket), raise = r => Object.assign(new Vessel(r.parts), r.move);
      const { vessel, debris, body, dock, turns, ...rest } = d;
      Object.assign(s, rest, { body: bodies[body], vessel: raise(vessel), debris: debris.map(raise), events: [] });
      s.unpackDock(dock, raise);
      if (s.vessel.landed && s.vessel.parts.length && Math.abs(s.height) > 0.3) s.vessel.stand(s.body, s.place, s.t); // saved before the ground had its present shape
      return s;
    }
    save() {
      const pack = v => ({ parts: v.parts, move: { x: v.x, y: v.y, vx: v.vx, vy: v.vy, angle: v.angle, spin: v.spin, landed: v.landed, flew: v.flew, links: v.links } });
      const { rocket, t, since, throttle, hold, holdAngle, stage, launched, over, maxAlt, goal, aim, markAngle, log, help, why } = this;
      return JSON.parse(JSON.stringify({ turns: 1, rocket, t, since, throttle, hold, holdAngle, stage, launched, over, maxAlt, goal, aim, markAngle, log, help, why,
        body: this.body.id, vessel: pack(this.vessel), debris: this.debris.map(pack), dock: this.packDock(pack) }));
    }

    /* --- what the view reads --- */
    get alt() { return Math.hypot(this.vessel.x, this.vessel.y) - this.body.radius; }
    /* Metres above the ground right below. alt counts from the world's radius instead, like the air and orbits do. */
    get above() { return Math.hypot(this.vessel.x, this.vessel.y) - groundAt(this.body, this.vessel.x, this.vessel.y, this.t); }
    /* Metres from the ground to the ship's lowest corner. */
    get height() { return this.vessel.height(this.body, this.t); }
    get region() { return regionAt(this.body, this.place); }
    get up() { return Math.atan2(this.vessel.y, this.vessel.x); }
    /* The place on the land below the ship. up is the same direction as the stars see it. */
    get place() { return placeOf(this.body, this.vessel.x, this.vessel.y, this.t); }
    /* Whether speeds count from the turning land and its air: on the ground, in the air, and low over a world without any unless the ship is in orbit there. */
    get overGround() { const v = this.vessel, b = this.body; return v.landed || !!b.up && this.alt < nearOf(b) && (!!b.atmo || new Orbit(b, v, this.t).peri < clearOf(b)); }
    /* The ship's velocity as the pilot sees it. */
    get motion() { const v = this.vessel; return this.overGround ? overLand(this.body, v) : { vx: v.vx, vy: v.vy }; }
    get speed() { const m = this.motion; return Math.hypot(m.vx, m.vy); }
    get climbRate() { const v = this.vessel; return (v.x * v.vx + v.y * v.vy) / Math.hypot(v.x, v.y); }
    get sideRate() { const v = this.vessel, m = this.motion; return (v.y * m.vx - v.x * m.vy) / Math.hypot(v.x, v.y); } // + is clockwise, "right"
    get forced() { return !this.vessel.landed && (this.burning() || density(this.body, this.alt) > 0 || this.vessel.touching || (this.alt < this.body.peak + 200 && this.above < Math.max(NEAR + 10, this.vessel.reach * 1.6 + 8)) || this.tight()); }
    get inOrbit() {
      if (this.vessel.landed || !this.launched || this.over) return false;
      const o = this.path()[0];
      return o.orbit.peri > clearOf(this.body) && o.orbit.apo < this.body.soi;
    }
    burning() { return this.vessel.engines().some(e => this.power(e) > 0); }
    power(e) { return e.solid ? 1 : this.adrift ? 0 : this.throttle * this.ease; } // solid motors cannot be throttled. ease: see easePower in base.js
    path() { return this.paths || (this.paths = predict(this.body, this.vessel, this.t)); }
    holdTarget() {
      const v = this.vessel, m = this.motion, vel = Math.atan2(m.vy, m.vx), up = this.up;
      switch (this.hold) {
        case 'steady': return this.holdAngle;
        case 'forward': return this.speed > 0.5 ? vel : v.angle;
        case 'back':
          // Near the ground this is for landing: lean against any sideways drift, but keep the engine
          // underneath even if the ship stops or starts to rise. Pointing it "backward" then would mean diving.
          if (this.sideStep) return this.leanTo(this.sideStep.off);
          if (this.above < LOW) return up + Math.atan2(this.sideRate, Math.max(-this.climbRate, 4));
          if (this.speed < 1.5) return up;
          return vel + Math.PI;
        case 'up': return up;
        case 'plan': return this.markAngle ?? v.angle; // along the burn the guide has worked out
      }
      return this.dockAngle();
    }

    /* --- finding level ground --- */
    /* Half the distance between the feet. */
    get stance() { const v = this.vessel; return Math.max(1, ...v.parts.map(p => Math.abs(p.x - v.cx) + p.w / 2)); }
    /* How steep the ground may be, for this ship: a tall one on narrow feet falls over sooner, and so does one whose pod is too light to hold it up. */
    get slant() { const v = this.vessel, foot = Math.min(...v.parts.map(p => p.y - p.h / 2)); return v.cy - foot > 1.2 * this.stance || this.control(v, null) < 0.25 * v.mass * this.body.g * this.stance ? LEVEL : STEEP; }
    /* The nearest level place: { angle, off }: where on the land, and how far off in metres, + to the right. null if there is none close by. */
    get level() {
      const R = this.body.radius, old = this.levelWas; // once on the way to a place, stay with it, but never go back to one from an earlier landing
      const past = old && this.stepping && Math.abs(this.sideRate) > 1 && wrap(this.place - old.angle) * R * this.sideRate < 0; // drifted over it, too fast to stop there
      if (!old || old.body !== this.body || past || Math.abs(wrap(old.from - this.place)) * R > (this.stepping ? 1100 : 8)) {
        const v = this.sideRate, ahead = Math.sign(v) * Math.min(300, v * v / 2 / (this.body.g * Math.tan(0.35))); // the ship needs this far to stop drifting, so look around there
        this.levelWas = { body: this.body, from: this.place, angle: levelNear(this.body, this.place - ahead / R, this.stance) };
      }
      const a = this.levelWas.angle; return a === null ? null : { angle: a, off: wrap(this.place - a) * R };
    }
    /* While the ship lets itself down after a landing burn, it moves over to level ground if there is none below. null when that is not going on. */
    get sideStep() {
      if (!this.lands || this.eased === undefined || this.throttle !== this.eased || this.hold !== 'back' || this.vessel.landed) { this.stepping = false; return null; }
      const l = this.level; if (!l) return null;
      if (!this.stepping && tiltAt(this.body, this.place, this.stance) > LEVEL && Math.abs(l.off) > 3) { this.stepping = true; if (Math.abs(l.off) > 12) this.events.push({ type: 'level', off: l.off }); }
      return this.stepping ? l : null;
    }
    /* How fast to drift towards a place that is off metres away and the ground h metres down. */
    driftTo(off, h) { const slide = this.body.g * Math.tan(0.35); return Math.sign(off) * Math.min(Math.abs(off) * 0.12, Math.sqrt(0.6 * slide * Math.abs(off)), 3 + Math.max(0, h) * 0.1); }
    /* The way to point so as to drift there: leaning less and less as the ground comes near, and upright to touch down. */
    leanTo(off) {
      const h = Math.max(0, this.height), g = this.body.g, most = clamp(Math.max(h * 0.5, (h - 4) * 1.5), 0, 25) * Math.PI / 180;
      return this.up - clamp(Math.atan2((this.driftTo(off, h) - this.sideRate) * 0.5, g), -most, most);
    }
    /* Metres down to what the ship has to pass over on its way to a place off metres to the side. */
    clearing(off) { let top = 0; for (let i = 0; i <= 12; i++) top = Math.max(top, heightAt(this.body, this.place - off * i / 12 / this.body.radius)); return this.alt - top; }

    /* --- what the view calls --- */
    setHold(h) { this.hold = h; this.holdAngle = this.vessel.angle; }
    setWarp(i) { this.warpTo = null; this.warp = clamp(i, 0, this.forced ? this.liveWarp : this.topWarp); }
    /* The fastest while something pushes. A long burn of a weak engine out in space may run faster, unless another ship is being met. */
    get liveWarp() {
      const v = this.vessel, F = v.engines().reduce((a, e) => a + this.power(e) * e.thrust, 0);
      return F && F < 15 * v.mass && !this.target && this.alt > 2e4 && density(this.body, this.alt) === 0 && !this.tight() ? 4 : LIVE_WARP;
    }
    get topWarp() { return this.vessel.landed || !(this.path()[0].orbit.period < 2e4) ? WARPS.length - 1 : 7; } // a low orbit would only flicker past
    skipTo(t) { if (!this.forced && t > this.t) { this.warpTo = t; } }
    get nextStage() { return this.rocket.stages[this.stage] || null; }
    fireStage() {
      const v = this.vessel;
      if (this.over || this.adrift) return false;
      // Skip stages whose parts have all gone already (broken off, or dropped early).
      while (this.nextStage && !this.nextStage.some(id => v.part(id))) this.stage++;
      const ids = this.nextStage;
      if (!ids) return false;
      this.stage++; if (!this.launched) this.since = this.t; this.launched = true; this.warp = 0; this.warpTo = null;
      for (const id of ids) {
        const p = v.part(id);
        if (!p) continue;
        if (p.thrust) p.on = true;
        if (p.chute) p.armed = true;
        if (p.kind === 'decoupler' && p.parent !== null) { this.wake(); this.cut(p); }
      }
      this.events.push({ type: 'stage', n: this.stage });
      this.changed();
      return true;
    }
    changed() { this.paths = null; this.rail = null; }
    wake() { this.vessel.landed = false; this.vessel.still = 0; this.vessel.spin = this.body.spin; }

    /* Fire a decoupler: it and everything below it leave. */
    cut(p) {
      const v = this.vessel;
      p.parent = null;
      const off = this.scatter(v);
      const push = 2500, dir = v.offset(p.x, p.y), d = Math.hypot(dir.x, dir.y) || 1;
      for (const o of off) {
        o.vx += dir.x / d * push / o.mass; o.vy += dir.y / d * push / o.mass;
        v.vx -= dir.x / d * push / v.mass; v.vy -= dir.y / d * push / v.mass;
      }
      this.events.push({ type: 'cut' });
    }
    /* Split off every piece no longer joined to the first piece (the pod's, if there is one). */
    scatter(v) {
      const groups = [], seen = new Map();
      const by = new Map(v.parts.map(p => [p.id, p]));
      const top = p => { let q = p; while (by.has(q.parent)) q = by.get(q.parent); return q; };
      const joined = new Map(); // docking joins trees that have no common parent
      const root = p => { let r = top(p); while (joined.has(r)) r = joined.get(r); return r; };
      for (const [a, b] of v.links) if (by.has(a) && by.has(b)) { const x = root(by.get(a)), y = root(by.get(b)); if (x !== y) joined.set(y, x); }
      for (const p of v.parts) { const r = root(p); if (!seen.has(r)) { seen.set(r, []); groups.push(seen.get(r)); } seen.get(r).push(p); }
      if (groups.length < 2) { v.links = v.links.filter(l => l.every(id => by.has(id))); v.shape(); return []; }
      const main = groups.find(g => g.includes(v.root)) || groups[0], links = v.links;
      const old = { x: v.x, y: v.y, vx: v.vx, vy: v.vy, cx: v.cx, cy: v.cy };
      const place = (n, g) => { // same pose, new centre of mass
        n.parts = g; n.links = links.filter(l => l.every(id => g.some(p => p.id === id))); n.balance();
        const c = Math.cos(v.angle), s = Math.sin(v.angle), dx = n.cx - old.cx, dy = n.cy - old.cy;
        const ox = dy * c + dx * s, oy = dy * s - dx * c;
        n.x = old.x + ox; n.y = old.y + oy; n.vx = old.vx - v.spin * oy; n.vy = old.vy + v.spin * ox;
        n.angle = v.angle; n.spin = v.spin; n.shape();
      };
      const out = [];
      for (const g of groups) if (g !== main) {
        const n = new Vessel(g); place(n, g);
        for (const p of n.parts) { p.lit = p.lit || p.on; p.on = false; } // lit: burns again if someone flies this piece
        if (!this.keepShip(n, v)) this.debris.push(n);
        out.push(n);
      }
      place(v, main);
      return out;
    }

    /* Advance by real seconds, at the current warp. */
    advance(real) { this.move(real); if (Sim.watch) Sim.watch(this); }
    move(real) {
      if (this.over) { this.rate = 1; this.run(real); return; }
      let rate = WARPS[this.warp];
      if (this.warpTo !== null) {
        const left = this.warpTo - this.t;
        if (left <= 0.05 || this.forced) { this.warpTo = null; rate = 1; this.warp = 0; } else rate = clamp(left / 0.8, 1, 1e6);
      }
      if (this.forced && this.warp > this.liveWarp) { this.warp = 0; rate = 1; }
      if (!this.forced && !this.vessel.landed && rate > 1) { // ease off before anything happens
        const p = this.path()[0];
        if (p.why !== 'loop') rate = clamp((p.t1 - this.t) / 0.8, 1, rate);
        rate = this.easeForShips(rate);
      }
      this.rate = rate;
      const was = this.body;
      // In a fast burn, ask often whether it is done (judge is set by the guide), so that it ends as exactly as at normal speed
      for (let left = real * rate; left > 0;) { const ask = this.judge && this.warp > 0 && this.burning(), bit = ask ? Math.min(left, 0.1) : left; this.run(bit); left -= bit; if (ask && this.judge(this)) break; }
      if (this.body !== was) { this.warp = 0; this.warpTo = null; }
    }
    run(dt) {
      let guard = 0;
      while (dt > 1e-9 && guard++ < 5000) {
        const v = this.vessel;
        if (v.landed && this.burning()) this.wake();
        let used;
        if (v.landed) used = this.rest(dt);
        else if (this.forced) { used = Math.min(dt, STEP); this.push(v, used, true); this.stopFalling(); this.checkFrame(); this.t += used; this.rail = null; this.pushed = true; }
        else used = this.coast(dt);
        this.moveDebris(used);
        this.moveShips(used);
        dt -= used;
        this.pathAge += used;
        if (this.forced && this.pathAge > 0.1) { this.paths = null; this.pathAge = 0; }
      }
      this.maxAlt = Math.max(this.maxAlt, this.alt);
    }
    /* Throttle that just holds the ship up here, or 0 without an engine to throttle. */
    get hover() { const F = this.vessel.engines().reduce((a, e) => a + (e.solid ? 0 : e.thrust), 0); return F ? Math.min(1, this.vessel.mass * this.body.g / F) : 0; }
    /* How fast W and S change the throttle, per second. Where the power has to be just right, in a landing, they are slower the lower the
       throttle stands: near hovering, one second changes the push by about twice what the ship weighs there. */
    get notch() { const v = this.vessel, near = !thick(this.body) && !v.landed && this.above < SELF && this.climbRate < 3 ? this.hover : this.want || 0; return near ? clamp(1.8 * Math.max(near, this.throttle), 0.03, 0.8) : 0.8; }
    get want() { return null; }
    get lands() { return this.help; } // whether the ship lets itself down here
    /* A feeler on the feet cuts the engine when it touches the ground; after that the pilot may light it again. The rest is landing help, for
       those who switch it on: a landing burn that has stopped the fall is done, before it lifts the ship again. High up the engine
       cuts out. Close to the ground it eases to just under hovering, which sets the ship down gently. The same if a late key press starts it rising. */
    stopFalling() {
      if (!this.lands) { this.fell = false; this.eased = undefined; const v = this.vessel, down = v.touching && v.flew; if (down && !this.felt && !thick(this.body) && this.hover) this.throttle = 0; this.felt = down || this.felt && this.above < v.reach + 3; return; }
      if (!(this.hold === 'back' || (this.hold === 'target' && this.site && this.handed)) || thick(this.body) || this.above > LOW || !this.throttle) { this.fell = false; return; }
      if (this.vessel.touching && this.vessel.flew) { this.fell = false; this.throttle = 0; return; } // touchdown
      if (this.throttle === this.eased) { // lowering itself, until the pilot touches the throttle: slower the closer it gets
        const step = this.sideStep, h = Math.max(0, this.height), far = step && Math.abs(step.off) > 5; // wait 20 m up until the ship is over the place
        const F = this.vessel.engines().reduce((a, e) => a + (e.solid ? 0 : e.thrust), 0) / this.vessel.mass, soft = Math.min(1.5, 0.4 + this.body.g) /* a light bounce goes a long way on a tiny world */, down = Math.min(soft + h * 0.08, soft + Math.sqrt(Math.max(0, F - this.body.g) * 0.7 * h)); // no faster than a weak engine can stop
        const want = far ? clamp((this.clearing(step.off) - this.vessel.reach - 20) * 0.12, -4, down) : down, g = this.body.g, more = clamp((-this.climbRate - want) * 0.5, -0.4 * g, 2); this.throttle = this.eased = clamp(this.hover * (1 + more / g), 0, 1); return;
      }
      this.eased = undefined; if (this.climbRate < -2) this.fell = true;
      else if (this.throttle > this.hover && this.climbRate > (this.fell ? -0.3 : 1) && Math.abs(this.sideRate) < 5) { this.fell = false; const close = this.height < SELF; this.throttle = close ? 0.92 * this.hover : 0; if (close) this.eased = this.throttle; this.events.push({ type: 'stopped', close }); }
    }
    rest(dt) {
      const v = this.vessel; carry(v, this.body, dt); this.holdAngle = wrap(this.holdAngle + this.body.spin * dt); v.accel = this.body.g; this.t += dt; this.paths = null;
      return dt;
    }
    /* No forces but gravity: follow the exact conic, however long the step. */
    coast(dt) {
      const v = this.vessel;
      if (this.pushed) { this.pushed = false; this.paths = null; } // the last path is from before the final push
      if (!this.rail || this.t >= this.rail.t1) this.rail = this.path()[0];
      const p = this.rail, used = Math.min(dt, Math.max(p.t1 - this.t, 1e-6));
      const s = p.orbit.state(this.t + used);
      v.x = s.x; v.y = s.y; v.vx = s.vx; v.vy = s.vy; v.q = 0; v.accel = 0; v.drive = 0;
      this.t += used; this.placeShips(); // so that a target is where it is now, not a step behind
      if (used > 0.1) { // too fast to simulate turning: point where the pilot asked
        const a = this.holdTarget(); if (a !== null) v.angle = a; v.spin = 0;
      } else this.rotate(v, used, this.steer(v, 0), 0);
      if (this.t >= p.t1 - 1e-6) {
        if (p.to) this.moveTo(p.to);
        else if (p.why === 'air' || p.why === 'ground') { // nudge below the line so forces take over
          const r = Math.hypot(v.x, v.y), k = (r - 0.01) / r; v.x *= k; v.y *= k;
          this.events.push({ type: p.why }); this.warp = 0; this.warpTo = null;
        }
        // Another lap keeps the same orbit: working it out afresh thousands of times would let small errors add up
        if (p.why === 'loop') { const next = patch(p.orbit, p.t1); if (next.why === 'loop') { this.paths = [next]; this.rail = null; return used; } }
        this.changed();
      }
      return used;
    }
    moveTo(body) {
      Object.assign(this.vessel, changeFrame(this.vessel, this.body, body, this.t));
      this.body = body; this.debris = []; this.changed();
      this.events.push({ type: 'frame', body }); this.arrived();
    }
    checkFrame() {
      const v = this.vessel;
      if (this.body.up && Math.hypot(v.x, v.y) > this.body.soi * EXIT) return this.moveTo(this.body.up);
      for (const k of this.body.kids) { const m = bodyState(k, this.t); if (Math.hypot(v.x - m.x, v.y - m.y) < k.soi) return this.moveTo(k); }
    }
    moveDebris(dt) {
      if (!this.debris.length) return;
      if (dt > 0.2) { this.debris = []; return; }
      const v = this.vessel;
      for (const d of this.debris) if (d.landed) carry(d, this.body, dt); else this.push(d, dt, false);
      this.debris = this.debris.filter(d => d.parts.length && Math.hypot(d.x - v.x, d.y - v.y) < 25e3);
    }

    /* --- turning --- */
    control(v, thrust) { // the most torque the pilot can call on
      let T = 0;
      for (const p of v.parts) { T += p.wheel; if (thrust && p.on && p.gimbal) T += thrust(p) * Math.sin(p.gimbal) * Math.abs(p.y - v.cy); }
      return T;
    }
    steer(v, thrust) {
      if (!v.root || this.adrift) return 0;
      const T = this.control(v, thrust), top = T / v.inertia;
      if (!T) return 0;
      let want;
      if (this.turn) {
        this.holdAngle = v.angle + v.spin * Math.abs(v.spin) / (2 * Math.max(top, 1e-3)); // where it can actually stop
        if (this.hold === 'off') return -this.turn * T;
        if (this.hold !== 'steady') this.hold = 'steady';
        want = -this.turn * 0.6;
      } else {
        let a = this.holdTarget();
        if (a !== null && !this.turn && (v.touching || this.above < v.reach + 2) && !this.burning()) { const lie = this.up + Math.atan(slopeAt(this.body, this.place, v.reach / 2)); if (Math.abs(wrap(v.angle - lie)) < 0.7) a = lie; } // touching down: settle onto the ground as it lies, slope or not
        if (a === null) return 0;
        const e = wrap(a - v.angle);
        want = Math.sign(e) * Math.min(Math.abs(e) * 2, Math.sqrt(top * Math.abs(e)), 0.9);
      }
      return clamp((want - v.spin) * v.inertia * 8, -T, T);
    }
    rotate(v, dt, torque) { v.spin += torque / v.inertia * dt; v.angle = wrap(v.angle + v.spin * dt); }

    /* --- one short step with every force --- */
    push(v, dt, piloted) {
      const body = this.body, r = Math.hypot(v.x, v.y), ux = v.x / r, uy = v.y / r, alt = r - body.radius;
      const rho = density(body, alt), press = rho / SEA;
      const c = Math.cos(v.angle), s = Math.sin(v.angle); // nose (c,s), right-hand side (s,-c)
      let fx = 0, fy = 0, torque = 0;

      // Engines
      let thrustOf = null;
      if (piloted) {
        v.drive = 0; this.easePower();
        const live = v.engines().filter(e => this.power(e) > 0);
        if (live.length) {
          thrustOf = p => live.includes(p) ? this.power(p) * p.thrust * (1 + (p.ispSea / p.ispVac - 1) * press) : 0;
          for (const e of live) {
            const F = thrustOf(e), flow = this.power(e) * e.thrust / (e.ispVac * G0) * dt, have = v.fuelFor(e);
            const part = Math.min(1, have / flow), keep = Math.max(0, 1 - flow / have);
            for (const t of v.tanks.get(e.id)) t.fuel *= keep;
            fx += c * F * part; fy += s * F * part; torque += (e.x - v.cx) * F * part; v.drive += F;
            if (have <= flow) { for (const t of v.tanks.get(e.id)) t.fuel = 0; this.events.push({ type: 'dry', id: e.id }); }
          }
          v.balance();
        }
        torque += this.steer(v, thrustOf);
        const jet = this.puff(v, dt); fx += jet.x; fy += jet.y;
      }

      // Air
      const wind = overLand(body, v), sp = Math.hypot(wind.vx, wind.vy); // the air turns with the land
      v.q = 0.5 * rho * sp * sp;
      if (rho > 0 && sp > 0.01) {
        const along = wind.vx * c + wind.vy * s, side = wind.vx * s - wind.vy * c;
        const D = 0.5 * rho * sp * along * (along > 0 ? v.front : v.rear);
        fx -= c * D; fy -= s * D;
        for (const p of v.parts) {
          const dy = p.y - v.cy, u = side - v.spin * dy, area = p.w * p.h; // sideways flow at this part
          const k = p.fin ? p.fin * 3 : area * (0.15 + 0.9 * Math.min(1, Math.abs(u) / sp));
          const N = -0.5 * rho * Math.max(sp, Math.abs(u)) * u * k;
          fx += s * N; fy += -c * N; torque -= dy * N;
          if (p.chute && p.armed) {
            if (p.folded) { if ((v.x * v.vx + v.y * v.vy) / r > -5) continue; p.folded = false; } // folded away on the ground: not again before the next fall
            const was = p.open; p.open = unfurl(body, was, rho, sp, r - groundAt(body, v.x, v.y, this.t), dt);
            if (!p.open) continue; // waits until it is safe to open
            if (!was) this.events.push({ type: 'chute' });
            const F = Math.min(0.5 * rho * sp * sp * p.chute * p.open ** 2, 0.4 * v.mass * sp / dt);
            const o = v.offset(p.x, p.y + p.h / 2), ax = -wind.vx / sp * F, ay = -wind.vy / sp * F;
            fx += ax; fy += ay; torque += o.x * ay - o.y * ax - v.spin * v.inertia * 2 * p.open;
          }
        }
      }

      // Air heating grows with the cube of speed, so the last bit of speed matters most
      const flux = Math.sqrt(rho) * sp ** 3 / HEAT, skin = COLD + 910 * Math.sqrt(flux); // the temperature parts drift towards
      v.skin = skin;
      if (skin > COLD + 5 || v.warm) {
        const burnt = new Set(); v.warm = false;
        for (const p of v.parts) {
          p.temp += (skin - p.temp) * dt / 8;
          if (p.temp > COLD + 5) v.warm = true;
          if (p.temp > p.maxTemp) burnt.add(p);
        }
        if (burnt.size) { const p = [...burnt].sort((a, b) => a.maxTemp - b.maxTemp)[0]; this.smash(v, burnt, 'heat', { part: p.name, kind: p.kind, speed: sp, takes: p.maxTemp, way: 'heat', nose: v.vx * c + v.vy * s > 0 }); if (!v.parts.length || this.over) return; }
      }

      // Ground. A steep slope can reach a ship from the side
      if (body.gas) { if (alt < 0) { this.smash(v, new Set(v.parts), 'crush'); return; } v.touching = false; v.flew = true; }
      else if (alt < body.peak + v.reach + 1 + sp * dt && r - groundAt(body, v.x, v.y, this.t) < 2.5 * (v.reach + sp * dt) + 1) { const g = this.ground(v, dt); fx += g.x; fy += g.y; torque += g.t; if (!v.parts.length) return; }
      else { v.touching = false; v.flew = true; if (alt > body.peak || r - groundAt(body, v.x, v.y, this.t) > v.reach + 20) v.met = 0; }

      v.accel = Math.hypot(fx, fy) / v.mass;
      // Velocity Verlet for gravity, so long burns and falls stay accurate
      const g0 = body.mu / (r * r), hx = fx / v.mass, hy = fy / v.mass;
      v.vx += (hx - ux * g0) * dt / 2; v.vy += (hy - uy * g0) * dt / 2;
      v.x += v.vx * dt; v.y += v.vy * dt;
      const r1 = Math.hypot(v.x, v.y), g1 = body.mu / (r1 * r1);
      v.vx += (hx - v.x / r1 * g1) * dt / 2; v.vy += (hy - v.y / r1 * g1) * dt / 2;
      this.rotate(v, dt, torque);
      this.settle(v, dt, piloted);
    }

    /* Springy contact at every part corner, with friction. Hard hits break parts. */
    ground(v, dt) {
      const body = this.body, hits = [], broken = new Set(); let why = null;
      for (const p of v.parts) for (const k of CORNERS) {
        const o = v.offset(p.x + k[0] * p.w / 2, p.y + k[1] * p.h / 2), px = v.x + o.x, py = v.y + o.y, pr = Math.hypot(px, py), under = groundAt(body, px, py, this.t) - pr;
        if (under <= 0) continue;
        const k1 = slopeAt(body, placeOf(body, px, py, this.t)), lie = 1 / Math.sqrt(1 + k1 * k1), ux = px / pr, uy = py / pr; // n points straight out of the ground, which leans away from a slope
        const nx = (ux - k1 * uy) * lie, ny = (uy + k1 * ux) * lie, vx = v.vx - v.spin * o.y + body.spin * py, vy = v.vy + v.spin * o.x - body.spin * px; // as the ground sees it
        const vn = vx * nx + vy * ny, vt = vx * -ny + vy * nx;
        const down = -vn > p.impact, fast = down ? -vn : Math.abs(vt);
        if (fast > p.impact) { // whichever way it hits, a part takes the same
          const more = { part: p.name, kind: p.kind, speed: fast, takes: p.impact, way: down ? 'down' : 'side', steep: Math.abs(k1) > 0.3 };
          broken.add(p); if (!why || more.speed / more.takes > why.speed / why.takes) why = more; continue;
        }
        hits.push({ o, nx, ny, vn, vt, depth: Math.min(under * lie, 0.5) });
      }
      const out = { x: 0, y: 0, t: 0 };
      if (broken.size) { this.smash(v, broken, 'crash', why); v.touching = v.parts.length > 0; return out; }
      if (hits.length && !v.touching && v.flew && !v.met) { const w = overLand(body, v); v.met = Math.hypot(w.vx, w.vy); } // how fast it first met the ground
      v.touching = hits.length > 0; const w = hits.map(h => h.o.y * h.nx - h.o.x * h.ny); v.astride = Math.max(...w) - Math.min(...w) > 0.4; // stands on more than one foot
      for (const h of hits) {
        const arm = h.o.x * h.ny - h.o.y * h.nx, tarm = h.o.x * h.nx + h.o.y * h.ny;
        const m = 1 / (1 / v.mass + arm * arm / v.inertia) / hits.length, mt = 1 / (1 / v.mass + tarm * tarm / v.inertia) / hits.length;
        const N = Math.max(0, m * (900 * h.depth - 54 * h.vn));
        const T = clamp(-mt * 60 * h.vt, -0.9 * N, 0.9 * N);
        const x = h.nx * N - h.ny * T, y = h.ny * N + h.nx * T;
        out.x += x; out.y += y; out.t += h.o.x * y - h.o.y * x;
      }
      return out;
    }
    smash(v, broken, why = 'crash', how = null) { // how: see this.why
      const main = v === this.vessel, hadPod = !!v.root, w = overLand(this.body, v), speed = Math.hypot(w.vx, w.vy);
      if (main && how && !(this.why && this.t - this.why.t < 3)) { this.why = { ...how, t: this.t }; this.events.push({ type: 'broke', ...how }); } // what breaks right after is only the rest of the same crash
      for (const p of broken) { const o = v.offset(p.x, p.y); this.events.push({ type: 'boom', x: v.x + o.x, y: v.y + o.y, size: Math.max(p.w, p.h), main }); }
      const left = v.parts.filter(p => !broken.has(p));
      if (main && hadPod && !left.some(p => p.kind === 'pod')) {
        this.over = { type: why, speed, body: this.body.name, alt: this.maxAlt }; this.throttle = 0; this.warp = 0;
        this.events.push({ type: 'lost', why, speed });
      }
      if (!left.length) { v.parts = []; if (main) { v.landed = true; v.vx = v.vy = v.spin = 0; } return; }
      v.parts = left; this.scatter(v); this.changed();
    }
    /* Ships left in orbit, ports and side thrusters are in docking.js, which replaces these. */
    packDock() {} unpackDock() {} placeShips() {} keepShip() { return false; } moveShips() {} tight() { return false; }
    easeForShips(rate) { return rate; } dockAngle() { return null; } puff() { return { x: 0, y: 0 }; }
    /* Who sits where is in crew.js. adrift: nobody aboard can fly the ship. */
    board() {} enlist() {} get adrift() { return false; }
    /* And ships on the ground are in base.js. */
    brew() {} settled() {} arrived() {} easePower() {} get site() { return null; }

    settle(v, dt, piloted) {
      const w = overLand(this.body, v), quiet = v.touching && Math.hypot(w.vx, w.vy) < 0.15 && Math.abs(v.spin - this.body.spin) < 0.03
        && (!piloted || !this.burning() || (v.flew && v.drive < 0.9 * v.mass * this.body.g)); // idling after touchdown counts as landed
      v.still = quiet ? v.still + dt : 0;
      if (v.still < (v.astride ? 0.7 : 6)) return; // on one foot it may still be about to lean over
      v.landed = true; carry(v, this.body, 0); for (const p of v.parts) if (p.chute && p.armed) { p.open = 0; p.folded = true; }
      if (piloted) { this.throttle = 0; v.flew = false; this.hold = 'steady'; /* or "backward" would flip the ship at the next lift-off */ this.changed(); this.holdAngle = v.angle; this.events.push({ type: 'landed', body: this.body, upright: Math.abs(wrap(v.angle - this.up)) < 0.4, speed: v.met || 0 }); v.met = 0; this.settled(); }
    }

    /* Fuel left, delta-v and thrust-to-weight for each stage still to burn. */
    stages() {
      const v = Object.assign(new Vessel(this.vessel.parts), { links: this.vessel.links }), out = [], ghost = Object.create(Sim.prototype);
      Object.assign(ghost, { vessel: v, debris: [], events: [], body: this.body, rocket: this.rocket });
      const burn = n => {
        const live = v.engines(); let dv = 0, thrust = 0, fuel = 0, max = 0; const seen = new Set();
        for (const e of live) { thrust += e.thrust; for (const t of v.tanks.get(e.id)) seen.add(t); }
        for (const e of v.parts) if (e.thrust && e.on) for (const t of v.tanks.get(e.id)) { seen.add(t); }
        for (const t of seen) { fuel += t.fuel; max += t.fuelMax; }
        if (n >= this.stage && fuel < 1) max = 0; // an earlier stage used it all, so this one has nothing to show
        const twr = thrust / (v.mass * this.body.g);
        // Boosters are dropped when they run dry, even if the core burns on
        const drops = (this.rocket.stages[n + 1] || []).map(id => v.part(id)).filter(p => p && p.kind === 'decoupler');
        const falls = p => { for (; p; p = v.part(p.parent)) if (drops.includes(p)) return true; return false; };
        const boosters = v.parts.filter(p => p.thrust && p.on && falls(p));
        for (let i = 0; i < 20; i++) {
          const on = v.engines(); if (!on.length || (boosters.length && !on.some(falls))) break;
          let F = 0, flow = 0, dt = Infinity;
          for (const e of on) { const f = e.thrust / (e.ispVac * G0); F += e.thrust; flow += f; }
          const rate = new Map();
          for (const e of on) { const k = v.tanks.get(e.id)[0]; rate.set(k, (rate.get(k) || 0) + e.thrust / (e.ispVac * G0)); }
          for (const e of on) dt = Math.min(dt, v.fuelFor(e) / rate.get(v.tanks.get(e.id)[0]));
          const m0 = v.mass;
          for (const e of on) { // one at a time, each from what the last one left, so engines can share a tank
            const have = v.fuelFor(e), use = e.thrust / (e.ispVac * G0) * dt;
            if (have > 0) for (const t of v.tanks.get(e.id)) t.fuel *= Math.max(0, 1 - use / have);
          }
          for (const e of on) if (v.fuelFor(e) < 1e-3) for (const t of v.tanks.get(e.id)) t.fuel = 0;
          v.balance(); dv += F / flow * Math.log(m0 / v.mass);
        }
        out.push({ n, dv, twr, fuel, max, thrust });
      };
      burn(this.stage - 1);
      for (let i = this.stage; i < this.rocket.stages.length; i++) {
        for (const id of this.rocket.stages[i]) {
          const p = v.part(id); if (!p) continue;
          if (p.thrust) p.on = true;
          if (p.kind === 'decoupler' && p.parent !== null) { p.parent = null; ghost.scatter(v); }
        }
        burn(i);
      }
      return out;
    }
  }

  Sim.watch = null; // called as watch(sim) after every advance, while sim.events is still unread

  /* Seconds until an orbit has passed over every place on the land, which turns meanwhile. */
  const lapOver = o => Math.min(4 * o.period, TAU / Math.max(1e-12, Math.abs(TAU / o.period - o.dir * o.body.spin)));
  return { PAD, lapOver, turnOf, placeOf, overLand, carry, sunFrom, sunOver, hourAt, catchUp, nearOf, tiltAt, levelNear, skyline, LEVEL, STEEP, NEAR, unfurl, chutes, heightAt, groundAt, slopeAt, regionAt, clearOf, touch, Sim, Vessel, Orbit, predict, thick, moonWindow, homeWindow, braking, pull, byHand, standsOn, fall, approach, FINAL, SELF, density, moonState, bodyState, changeFrame, findEncounter, bodies, sun, planet, moon, WARPS, LIVE_WARP, G0, wrap, clamp, makePart, STEP };
});
