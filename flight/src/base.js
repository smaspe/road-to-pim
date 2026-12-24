/* Bases: ships that stand on the ground together, the fuel they make, and the way down to them.
   No drawing, no DOM. Fills in the base hooks that physics.js and docking.js leave empty.

   A base is every ship on the ground within REACH of another one, on any world but home.
   sim.target   may be a ship on the ground. Then this file guides the landing beside it
   sim.handed   the braking burn is over, and the ship hangs over the spot. With landing help (sim.help) it lets itself down from
                there until the pilot touches the throttle
   sim.want     the share of the engine's power that the braking burn needs now, or null. Without help the pilot follows it by hand
   sim.brewed   kg of fuel made on the ground that went into the flown ship at its last stop
   part.makes   on a fuel maker: kg a second

   The way down, on a world with thin air or none: one burn backward so that the path meets the ground at the
   landing spot, then one long braking burn that the ship steers by itself, with the "target" autopilot, while the
   pilot holds the power on. The last hundred metres are the pilot's, and the ship leans towards the spot. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(require('./physics.js'), require('./docking.js'), require('./guide.js'), require('./crew.js'));
  else root.Base = make(root.Physics, root.Docking, root.Guide, root.Crew);
})(typeof self !== 'undefined' ? self : this, function (P, Docking, Guide, Crew) {
  'use strict';
  const { Sim, Orbit, wrap, clamp } = P, { idOf, owners } = Docking, { dist, time } = Guide.Units, len = Math.hypot;
  const REACH = 200;   // most metres between two ships of one base
  const GAP = 20;      // metres kept free between two ships
  const GATE = 60;     // metres up, where the long braking burn ends and the pilot takes over
  const HARD = 0.78;   // share of the engine that the braking burn is planned with, so that a late start can still be made good
  const END = 0.7;     // the same for the end of the burn, when the ship is lighter
  const SLOW = 25;     // seconds that it takes at the least, or on a tiny world a moment's delay would matter too much
  const FAR = 200;     // metres past the spot that the path may meet the ground
  const HOME = P.planet;
  const angleOf = v => Math.atan2(v.y, v.x), standsAt = (sim, v) => P.placeOf(sim.body, v.x, v.y, sim.t) /* its place on the land */, topOf = b => b.radius + (b.atmo ? b.atmo.top : 0);
  const { people } = Crew, makers = v => v.parts.reduce((n, p) => n + (p.makes || 0), 0);
  const tanksOf = v => v.parts.filter(p => p.fuelMax && !p.solid && !p.ownFuel), roomIn = v => tanksOf(v).reduce((n, p) => n + p.fuelMax - p.fuel, 0);
  const along = (body, a, b) => wrap(angleOf(a) - angleOf(b)) * body.radius; // metres over the ground from a to b, + to the right

  const base = {
    /* ---------- Who stands together ---------- */
    /* Every ship on the ground of a world, the flown one included. */
    grounded(body = this.body) {
      const out = this.ships.filter(s => s.body === body && s.v.landed).map(s => s.v);
      if (this.body === body && this.vessel.landed && this.launched && !this.over && this.vessel.root) out.unshift(this.vessel);
      return out;
    },
    /* The base that ship v stands in, as a list of ships with v first. */
    company(v, body = this.body) {
      const left = new Set(this.grounded(body)), out = [v]; left.delete(v);
      for (const a of out) for (const b of left) if (Math.abs(along(body, a, b)) <= REACH) { left.delete(b); out.push(b); }
      return out;
    },
    /* What a base has. null on the home world and in the air. */
    baseOf(v, body = this.body) {
      if (body === HOME || !v.landed || !v.parts.length) return null;
      const ships = this.company(v, body), has = kind => ships.reduce((n, u) => n + u.parts.filter(p => p.kind === kind).length, 0), first = ships.reduce((a, b) => idOf(b) < idOf(a) ? b : a);
      return { name: this.nameOf(first), list: ships, ships: ships.length, launches: ships.reduce((n, u) => n + owners(u).length, 0), people: ships.reduce((n, u) => n + people(u), 0), rooms: has('room'), makers: has('maker') };
    },
    baseHere() { return this.launched && !this.over ? this.baseOf(this.vessel) : null; },

    /* ---------- Making fuel ---------- */
    /* Called with every step of time. The flown ship is filled first, then its neighbours, the nearest one first. */
    brew(dt) {
      const done = new Set();
      for (const { v, body } of [{ v: this.vessel, body: this.body }, ...this.ships]) {
        if (body === HOME || !v.landed || done.has(v) || !v.parts.length || (v === this.vessel && (this.over || !this.launched))) continue;
        const all = this.company(v, body); for (const u of all) done.add(u);
        let kg = all.reduce((n, u) => n + makers(u), 0) * dt; if (!kg || !all.some(people)) continue;
        for (const u of all.sort((a, b) => Math.abs(along(body, v, a)) - Math.abs(along(body, v, b)))) {
          const free = roomIn(u), take = Math.min(free, kg); if (!(take > 1e-9)) continue;
          const cx = u.cx, cy = u.cy; for (const p of tanksOf(u)) p.fuel += take * (p.fuelMax - p.fuel) / free;
          this.recentre(u, cx, cy); kg -= take;
          if (u === this.vessel) { const was = this.brewed; this.brewed += take; if (was < 100 && this.brewed >= 100) this.events.push({ type: 'brewed' }); }
        }
      }
    },
    /* Seconds until the flown ship is full, 0 when it is, Infinity when nothing is being made. */
    get fillTime() {
      const b = this.baseHere(), free = roomIn(this.vessel); if (!b) return Infinity; if (free < 1) return 0;
      return b.people && b.makers ? free / b.list.reduce((n, u) => n + makers(u), 0) : Infinity;
    },
    /* The ship has come to rest. */
    settled() {
      this.brewed = 0; this.handed = false; const b = this.baseHere(), s = this.site; if (!b) return;
      if (s && b.list.includes(s.v)) this.setTarget(null); // arrived
      if (b.ships > 1) this.events.push({ type: 'settled', name: b.name, launches: b.launches });
    },
    /* The ship has reached another world. If it is the one we want to land on and has a base, aim for that. */
    arrived() {
      if (this.body === HOME || this.target !== null || this.goal !== this.body.id || !this.vessel.parts.some(p => p.thrust && !p.solid)) return;
      const all = this.grounded(); if (!all.length) return;
      const best = all.map(v => this.baseOf(v)).sort((a, b) => b.launches - a.launches || b.people - a.people)[0], v = best.list.reduce((a, b) => idOf(b) < idOf(a) ? b : a);
      this.setTarget(idOf(v)); this.events.push({ type: 'aimed', name: best.name });
    },

    /* ---------- The way down ---------- */
    /* The target, when it stands on the ground of the world we are at. */
    get site() { const s = this.targetShip; return s && s.v.landed && s.body === this.body ? s : null; },
    /* Where to come down: the free place beside the target that lies on our side of it. A place on the land, as an angle. */
    get spot() {
      const s = this.site; if (!s) return null;
      const old = this.park, n = this.ships.length; if (old && old.v === s.v && old.n === n) return old.angle;
      const R = this.body.radius, all = this.grounded().filter(v => v !== this.vessel), here = v => along(this.body, s.v, v), way = this.inOrbit ? this.path()[0].orbit.dir : along(this.body, s.v, this.vessel) > 0 ? 1 : -1; // way < 0: we come from the left
      const free = x => all.every(v => Math.abs(here(v) - x) > v.reach + this.vessel.reach + GAP * 0.8);
      const at = standsAt(this, s.v), lie = x => P.tiltAt(this.body, at - x / R, this.stance); // how it would stand there
      let x = null, best = Infinity; for (let k = 1; k < 130; k++) { const d = Math.ceil(k / 2) * 5 + s.v.reach + this.vessel.reach + GAP - 5, side = (k % 2 ? 1 : -1) * (way < 0 ? -1 : 1), t = lie(d * side); if (d > REACH - 15 && x !== null) break; if (!free(d * side) || t >= best) continue; x = d * side; best = t; if (t < P.LEVEL) break; } // the first level one, or else the least steep
      const angle = wrap(at - x / R); if (this.launched && !this.vessel.landed) this.park = { v: s.v, n, angle };
      return angle;
    },
    /* The ground at the spot, from the world's centre. */
    get spotRadius() { const a = this.spot, b = this.body, s = this.site; return b.radius + (a === null ? s ? P.heightAt(b, standsAt(this, s.v)) : 0 : P.heightAt(b, a)); },
    /* Metres over the ground to the spot, + to the right. */
    get toSpot() { const a = this.spot; return a === null ? null : wrap(this.place - a) * this.body.radius; },

    /* The push that brings a ship to rest GATE metres above the spot, both ways at the same moment.
       z: where it is at time t, and how fast. Returns { right, up, size } in m/s2, and last: true when it is there, still: true when it hardly moves over the ground any more. */
    steerTo(z, foot = 0, air = true, t = this.t) {
      const b = this.body, r = len(z.x, z.y), off = wrap(P.placeOf(b, z.x, z.y, t) - this.spot) * b.radius, h = r - this.spotRadius - foot - GATE - this.ridge(z, off, foot);
      const m = P.overLand(b, z), vr = (z.y * m.vx - z.x * m.vy) / r /* over the land, which turns */, round = (z.y * z.vx - z.x * z.vy) / r, vu = (z.x * z.vx + z.y * z.vy) / r, g = b.mu / (r * r) - round * round / r, T = 2 * off / vr;
      if (Math.abs(vr) < clamp(3 * b.g, 0.5, 5) || !(T > 0.5)) { // there: come to a halt, hang still and turn upright
        const want = this.driftTo(off, h + GATE), right = clamp((want - vr) / 1.5, -0.45 * g, 0.45 * g), up = Math.max(0.3 * g, g + (-clamp(h * 0.1, -12, Math.max(5, Math.min(40, Math.sqrt(Math.max(0, 0.5 * (this.pullNow - g) * h))))) - vu) / 2);
        return { right, up, size: len(right, up), off, vr, vu, h, last: true, still: Math.abs(want - vr) < 1 };
      }
      const wind = air && b.atmo ? this.airPush() : { right: 0, up: 0 }; // the air does a part of it, or works against it
      const right = 6 * off / (T * T) - 4 * vr / T - wind.right, V = h < 0 ? Math.min(Math.max(4, T), 8) : Math.max(4, vu < 0 ? Math.min(T, -3 * h / vu) : T); // a steep fall has to stop sooner than the drift, and never dips under the height of the spot
      const up = clamp(Math.max(-6 * h / (V * V) - 4 * vu / V, z === this.vessel ? this.dodge(vr, vu, foot) : 0) + g - wind.up, g * 0.3, 1e3);
      const end = len(2 * vr / T - 6 * off / (T * T), g + 6 * h / (V * V) + 2 * vu / V); // the push it takes just before it stops: more than now if it comes down steeply
      return { right, up, size: len(right, up), end, off, vr, vu, h, T };
    },
    /* How hard a falling ship has to brake now to stay clear of the ground it flies over in the next seconds, m/s2: hills can hide between the places that ridge() looks at. */
    dodge(vr, vu, foot) {
      if (vu > -2) return 0; const b = this.body, here = this.place; let top = 0; for (let i = 0; i <= 8; i++) top = Math.max(top, P.heightAt(b, here - vr * i / 2 / b.radius));
      return vu * vu / 2 / Math.max(this.alt - top - foot - 25, 5);
    },
    /* How much higher than that the ship has to aim, so that the straight line from where it is passes over the mountains between it and the spot. */
    ridge(z, off, foot) {
      const b = this.body; if (!b.peak || Math.abs(off) < 30) return 0;
      const base = this.spotRadius, a = this.spot, high = len(z.x, z.y) - base; if (high > b.peak * 3 + 5e3) return 0;
      let more = 0; for (let i = 1; i <= 26; i++) { const f = 0.85 * (i / 26) ** 1.5; more = Math.max(more, (b.radius + P.heightAt(b, a + off * f / b.radius) - base + foot + 45 - high * f) / (1 - f) - GATE - foot); }
      for (const f of [0.89, 0.93, 0.97, 1]) { // what is right in front of the ship and under it: climb over that, no higher
        const top = P.heightAt(b, a + off * f / b.radius) + b.radius - base + foot + 45; if (high * f < top) more = Math.max(more, Math.min(top + 30, f < 1 ? (top - high * f) / (1 - f) : 1e4) - GATE - foot);
      }
      return Math.min(more, 3000);
    },
    get footing() { const v = this.vessel; return Math.max(0, this.above - v.height(this.body, this.t)); }, // from the ground to the middle of the ship when it stands
    get pullNow() { const v = this.vessel; return v.engines().reduce((a, e) => a + (e.solid ? 0 : e.thrust), 0) / v.mass; },
    /* What the air does to the ship as it flies now, in m/s2: it slows it, and pushes it sideways when it points away from its path. The same sums as in physics.js. */
    airPush() {
      const v = this.vessel, up = this.up, c = Math.cos(v.angle), n = Math.sin(v.angle), m = P.overLand(this.body, v), sp = len(m.vx, m.vy) || 1, half = 0.5 * P.density(this.body, this.alt) * sp, ahead = m.vx * c + m.vy * n, side = m.vx * n - m.vy * c;
      const D = -half * ahead * (ahead > 0 ? v.front : v.rear) / v.mass, N = -half * side * v.parts.reduce((k, p) => k + (p.fin ? p.fin * 3 : p.w * p.h * (0.15 + 0.9 * Math.min(1, Math.abs(side) / sp))), 0) / v.mass;
      const x = c * D + n * N, y = n * D - c * N; return { right: x * Math.sin(up) - y * Math.cos(up), up: x * Math.cos(up) + y * Math.sin(up) };
    },
    /* How hard the air slows a ship that falls engine first, m/s2. */
    dragOn(z) { const b = this.body, m = P.overLand(b, z); return b.atmo ? 0.5 * P.density(b, len(z.x, z.y) - b.radius) * (m.vx ** 2 + m.vy ** 2) * this.vessel.rear / this.vessel.mass : 0; },
    /* The fall from here to the ground without the engine: { hit, x, y, at(t) }, or null when the path misses the ground.
       Without air it is the orbit itself. With air the last part is flown ahead in short steps. */
    dive(o = this.path()[0].orbit, t = this.t, now = this.vessel) {
      const b = this.body, foot = this.spotRadius + this.footing, r0 = len(now.x, now.y), top = topOf(b);
      if (!b.atmo) { const hit = o.timeAt(foot, -1, t); return o.peri < foot && isFinite(hit) ? { hit, ...o.state(hit), at: q => o.state(q) } : null; }
      const enter = r0 < top ? t : o.timeAt(top, -1, t); if (!isFinite(enter) || o.peri > b.radius) return null;
      const z = r0 < top ? { x: now.x, y: now.y, vx: now.vx, vy: now.vy } : o.state(enter), line = [{ ...z }], dt = 0.5; let q = enter;
      while (len(z.x, z.y) > foot && line.length < 1500) {
        const r = len(z.x, z.y), m = P.overLand(b, z), k = this.dragOn(z) / (len(m.vx, m.vy) || 1), g = b.mu / r ** 3;
        z.vx -= (m.vx * k + z.x * g) * dt; z.vy -= (m.vy * k + z.y * g) * dt; z.x += z.vx * dt; z.y += z.vy * dt; q += dt; line.push({ ...z });
      }
      const at = u => { if (u <= enter) return o.state(u); const i = clamp(Math.floor((u - enter) / dt), 0, line.length - 2), f = clamp((u - enter) / dt - i, 0, 1), m = line[i], n = line[i + 1], c = {}; for (const w of ['x', 'y', 'vx', 'vy']) c[w] = m[w] + (n[w] - m[w]) * f; return c; };
      return { hit: q, ...z, at };
    },
    /* When to start braking for the spot, on the path as it is now, or null. past: see below. */
    get brakeAt() {
      const o = this.path()[0].orbit, a = this.pullNow, old = this.brakePlan; if (!a || !this.site || o.peri > this.body.radius) return null;
      if (old && old.a === a && (old.o === o || (this.body.atmo && this.t < old.made + 0.4 && this.t >= old.made))) return old;
      const d = this.dive(o); if (!d) return null;
      const on = this.vessel.engines().filter(e => !e.solid), jet = 9.81 * on.reduce((k, e) => k + e.thrust, 0) / on.reduce((k, e) => k + e.thrust / e.ispVac, 0); // how fast the exhaust leaves
      const need = t => { const z = d.at(t), m = P.overLand(this.body, z), n = this.steerTo(z, this.footing, false /* its help fades as the ship slows */, t); return n.last ? Infinity : Math.max(n.size / Math.min(HARD * a, len(m.vx, m.vy) / SLOW), n.end / (END * a * Math.exp(Math.min(1, (n.size + n.end) / 2 * n.T / jet)))); };
      const from = Math.max(this.t, d.hit - Math.max(90, 5 * this.speed / a)); let lo = from, hi = null;
      for (let i = 0; i <= 90; i++) { const t = from + (d.hit - from) * i / 90; if (need(t) > 1) { hi = t; break; } lo = t; }
      if (hi === null) hi = d.hit; else if (hi > from) for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2; if (need(m) > 1) hi = m; else lo = m; }
      return this.brakePlan = { o, a, t: hi, hit: d.hit, past: this.beyond(d, o.dir), made: this.t };
    },
    /* How far past the spot a fall meets the ground, in the direction of travel, in metres. */
    beyond(d, dir) { return wrap(P.placeOf(this.body, d.x, d.y, d.hit) - this.spot) * dir * this.body.radius; },
    past(o, t, z) { const d = this.dive(o, t, z); return d ? this.beyond(d, o.dir) : null; },
    /* Whether a path runs into something well before it gets to the height of the spot. */
    blocked(o, t) {
      const b = this.body, end = o.timeAt(this.spotRadius, -1, t), from = o.timeAt(b.radius + b.peak + 200, -1, t); if (!isFinite(end) || !(from < end)) return false;
      for (let i = 0; i < 40; i++) { const q = from + (end - from) * 0.96 * i / 40, s = o.state(q), h = len(s.x, s.y), left = Math.abs(wrap(P.placeOf(b, s.x, s.y, q) - this.spot)) * b.radius; if (left > 400 && h < P.groundAt(b, s.x, s.y, q) + 60 + left * 0.06) return true; }
      return false;
    },
    get reachPast() { return Math.min(FAR, this.body.radius / 400); },
    /* The burn backward that brings the path down at the spot, somewhere in the next lap: { t, dv } or null. */
    get wayDown() {
      const p = this.path()[0], o = p.orbit, old = this.downPlan; if (!this.site || p.why !== 'loop' || o.peri < this.body.radius) return null;
      const spot = this.spot; if (old && old.o === o && old.spot === spot && old.t > this.t - 60) return old;
      if (this.burning()) return null;
      const R = this.body.radius;
      const at = t => { // drop the low end to 0.82 of the world's radius, steep enough to keep clear of the ground while braking
        const s = o.state(t), sp = len(s.vx, s.vy), cut = dv => new Orbit(this.body, { x: s.x, y: s.y, vx: s.vx * (1 - dv / sp), vy: s.vy * (1 - dv / sp) }, t);
        for (const low of this.body.land ? [0.82, 0.7, 0.55, 0.4] : [0.82]) { // steeper still if mountains stand in the way
          let lo = 0, hi = sp * 0.98; for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (cut(m).peri > R * low) lo = m; else hi = m; }
          const o = cut(hi), off = this.past(o, t, s); if (low > 0.4 && off !== null && this.blocked(o, t)) continue;
          return { dv: hi, off };
        }
      };
      const first = this.t + 30, lap = P.lapOver(o), N = Math.ceil(72 * lap / o.period), far = this.reachPast; let was = null, best = null;
      for (let i = 0; i <= N; i++) {
        const t = first + lap * i / N, now = { t, ...at(t) };
        if (was && was.off < far && now.off >= far && now.off - was.off < R) {
          let lo = was.t, hi = t; for (let k = 0; k < 20; k++) { const m = (lo + hi) / 2; if (at(m).off < far) lo = m; else hi = m; }
          best = { t: hi, dv: at(hi).dv }; break;
        }
        was = now;
      }
      return this.downPlan = best && { ...best, o, spot };
    },

    /* The "target" autopilot with a target on the ground. */
    landingAngle() {
      const v = this.vessel, up = this.up, m = this.motion, back = Math.atan2(-m.vy, -m.vx), a = this.pullNow, n = this.steerTo(v, this.footing);
      if (this.over || v.landed) return up;
      if (!this.handed && (!n.last || this.burning())) {
        if (!a || (!this.burning() && n.size < 0.5 * a)) return back; // still coasting
        const lift = Math.min(n.up, a), side = Math.sign(n.right) * Math.min(Math.abs(n.right), Math.sqrt(Math.max(0, a * a - lift * lift))); // staying up comes first
        const to = up - Math.atan2(side, lift), off = wrap(to - back), most = this.windLimit(); // in the air, no further from the wind than the ship can hold
        return this.speed > 60 && Math.abs(off) > most ? back + Math.sign(off) * most : to;
      }
      if (this.above - this.footing > 1000 && this.speed > 60) return back;
      // The last part: lean towards the spot, less and less as the ground comes near, and stay upright to touch down
      return this.leanTo(n.off);
    },
    /* How far from its path the ship can point, in radians, before the air turns it over. */
    windLimit() {
      const b = this.body, v = this.vessel; if (!b.atmo) return Math.PI;
      const q = 0.5 * P.density(b, this.alt) * this.speed ** 2, arm = Math.abs(v.parts.reduce((n, p) => n + (p.fin ? p.fin * 3 : p.w * p.h) * (p.y - v.cy), 0)), hold = 0.45 * this.control(v, p => this.power(p) * p.thrust);
      return Math.asin(Math.min(1, (Math.sqrt(0.0225 + 3.6 * hold / (q * arm + 1e-9)) - 0.15) / 1.8)); // the push of the air on a side grows as k (0.15 + 0.9 k), k the sine of the angle
    },
    /* How much of the pilot's power the braking burn uses: only what it takes to stop at the spot. */
    easePower() {
      this.ease = 1; const v = this.vessel; if (!this.throttle || v.landed) return;
      const d = this.descent; if (this.hold === 'back' && d && !this.site && this.body === d.body && Math.abs(this.t - d.t) < 60) this.ease = clamp(d.dv / (this.pullNow || 1) / 4, 0.03, 1); // the same for a landing without a base
      if (!this.site) return;
      if (this.hold === 'back' && this.downPlan && Math.abs(this.t - this.downPlan.t) < 60) this.ease = clamp(this.downPlan.dv / (this.pullNow || 1) / 4, 0.03, 1); // a tiny burn takes 4 seconds, so that it can stop in time
      if (this.hold !== 'target' || P.thick(this.body)) return;
      const n = this.steerTo(v, this.footing), a = this.pullNow, tilt = Math.abs(wrap(v.angle - this.up)); if (this.speed > 80) this.handed = false;
      if (this.handed || !a) return;
      if (n.last && n.still && tilt < 0.3 && n.h > -GATE) { this.handed = true; if (this.lands) this.throttle = this.eased = 0.92 * this.hover; this.events.push({ type: 'handed', help: this.lands }); return; } // from here it lowers itself, until the pilot touches the throttle
      if (this.lands) this.ease = this.need(n, a);
    },
    get lands() { return this.help || !!this.site && this.hold === 'target' && this.body.g < 0.5; }, // round a tiny world an engine is far too strong to be held just right by hand
    need(n, a) { return clamp(Math.max(n.size, n.last ? 0 : n.up / Math.max(0.2, Math.cos(wrap(this.vessel.angle - this.up)))) / a, 0.02, 1); }, // not falling comes before not drifting
    get want() {
      if (!this.site || this.lands || this.hold !== 'target' || this.handed || this.vessel.landed || P.thick(this.body)) return null;
      const n = this.steerTo(this.vessel, this.footing), a = this.pullNow; return a && (this.burning() || n.last || n.size > 0.5 * a) ? this.need(n, a) : null;
    }
  };
  const HOOKS = ['want', 'lands', 'brew', 'settled', 'arrived', 'easePower', 'site']; // placeholders in physics.js that this file fills in
  for (const k of Object.keys(Object.getOwnPropertyDescriptors(base))) if (k in Sim.prototype && !HOOKS.includes(k)) throw new Error(`base.js would replace Sim.${k}`); // the same name chosen in two files is easy to miss
  Object.defineProperties(Sim.prototype, Object.fromEntries(Object.entries(Object.getOwnPropertyDescriptors(base)).map(([k, d]) => [k, { ...d, enumerable: false }])));

  /* ---------- What to do next ---------- */
  const canLeave = v => v.engines().length > 0 || v.parts.some(p => p.thrust);
  /* On the ground, or on the way down to a ship that stands there. A tip like those of Guide.next, or null. */
  function guide(s) {
    if (s.over || !s.launched || !s.vessel.parts.length) return null;
    return s.vessel.landed ? standing(s) : s.site ? descend(s) : null;
  }
  function standing(s) {
    const b = s.baseHere(); if (!b) return null;
    const v = s.vessel, me = s.nameOf(v), head = b.ships > 1 ? `Base at ${b.name}` : `${me} is on ${s.body.name}`, full = roomIn(v) < 1, tanks = tanksOf(v), site = s.site;
    const stay = 'Press R for the next rocket. This one stays here.', go = canLeave(v) ? 'Press Z to lift off.' : '';
    if (site) return { head, now: [['Distance', dist(Math.abs(along(s.body, v, site.v)))]], say: `Ships within ${REACH} m make one base. ${stay}` };
    if (b.makers && !b.people) return { head, say: `The Brewer needs people: land a crew or a room nearby. ${stay}` };
    if (b.makers && !full && tanks.length) {
      const have = 100 * (1 - roomIn(v) / tanks.reduce((n, p) => n + p.fuelMax, 0)), left = s.fillTime;
      return { head, now: [['Tanks', Math.floor(have) + '%']], say: `The Brewer is filling your tanks. ${left > 20 ? 'Press N to skip until they are full, or R for the next rocket.' : ''}`, skip: left > 20 ? s.t + left + 0.5 : null };
    }
    if (b.makers) return { head, say: `Your tanks are full. ${go} ${stay}` };
    if (v.parts.some(p => p.kind === 'room')) return { head, say: `${people(v) ? `Home for ${people(v)}.` : 'Nobody lives here yet.'} A Brewer beside it would make fuel. ${stay}` };
    if (b.ships > 1) return { head, say: `${b.people ? 'Press C to move people between ships.' : 'Nobody is here.'} ${go} ${stay}` };
    return null; // an ordinary landing
  }
  function descend(s) {
    const v = s.vessel, name = s.nameOf(s.site.v), b = s.body, p = s.path()[0], o = p.orbit, on = s.burning(), a = s.pullNow, top = b.atmo ? b.atmo.top : 0;
    if (P.thick(b) || a < 1.3 * b.g || v.parts.some(p => p.open > 0)) return null; // too weak an engine cannot land at all
    const down = `Down to ${name}`, told = `On the way down to ${name}. Engine cut for you`, six = s.hold === 'target' ? '' : 'Press 6, and the ship steers for the landing spot. ', k = s.downPlan;
    if (on && s.hold === 'back' && k && Math.abs(s.t - k.t) < 60 && !comesDown(s)) return { head: down, say: 'Keep burning. The engine stops by itself when the path leads to the landing spot.', hold: 'back', done: comesDown, told };
    if (s.inOrbit) {
      if (s.goal !== b.id) return null;
      if (on) return { head: down, say: 'Press X to cut the engine.' };
      const w = s.wayDown; if (!w) return null;
      const start = w.t - Math.max(w.dv / a, 4) / 2, wait = start - s.t;
      if (wait > 45) return { head: down, say: 'You burn at the mark on the map. Press N to skip there.', now: [['Burn in', time(wait)]], skip: start - 20, mark: w.t, way: 'back', burn: { at: w.t, ahead: -w.dv } };
      return { head: down, say: `${s.hold === 'back' ? '' : 'Press 3 to face backward. '}${wait > 2 ? 'Get ready to press Z.' : 'Press Z now for full power.'} The engine stops by itself.`, now: [['Burn in', wait > 2 ? time(wait) : 'now']], hold: 'back', done: comesDown, told, mark: w.t, way: 'back', burn: { at: w.t, ahead: -w.dv } };
    }
    const n = s.steerTo(v, s.footing), mine = s.hold === 'target' && !s.handed && (on || !s.lands && n.last), plan = s.brakeAt; if (!mine && (!plan || s.handed || n.last)) return null; // the last part is the same as any landing
    if (mine) return { head: `Brake for ${name}`, say: s.lands ? 'Keep the power on. The ship steers, and uses only what it needs.' : 'The ship steers. You keep the power on the gold line, with W and S.', hold: 'target' };
    if (Math.abs(plan.past) > 0.2 * b.radius) return null; // nowhere near: land as anywhere else
    const clear = plan.t - s.t > 5 && Guide.clearLegs(s); if (clear) return clear;
    const wait = plan.t - s.t, into = s.alt > top ? p.t1 - s.t : 0, head = 'Get ready to brake', now = [['Brake in', time(Math.max(0, wait))]];
    if (on) return { head: `Brake for ${name}`, say: wait > 5 ? 'Press X to cut the engine.' : six || 'Keep the power on.', hot: wait <= 5 };
    if (top && into > 60) return { head: down, say: `${six}Press N to skip ahead to the thin air.`, now: [['Air in', time(into)]], skip: s.t + into - 10 };
    if (wait > 25) return { head, now, say: `${six}You come down beside ${name}. ${s.forced ? 'Press . to speed up time.' : 'Press N to skip to just before the burn.'}`, skip: s.forced ? null : plan.t - 12 };
    if (wait > 1) return { head, now, say: `${six}Get ready to press Z.` };
    return { head: 'Brake now', say: `${six}Press Z for full power.`, hot: true };
  }
  const comesDown = s => { const o = new Orbit(s.body, s.vessel, s.t), m = o.peri < s.body.radius * 0.97 ? s.past(o, s.t, s.vessel) : null; return m !== null && m < s.reachPast && m > -s.body.radius / 2; }; // far behind the spot means almost a whole lap past it: the burn has only begun

  /* The braking burn is on, the ship does it by itself, and it has the power for it. */
  const inHand = s => { if (!s.site || s.hold !== 'target' || !s.burning() || s.handed || P.thick(s.body)) return false; const n = s.steerTo(s.vessel, s.footing); return (n.last || n.size < s.pullNow * 1.05) && (s.lands || s.throttle > 0.85 * s.want); };

  return { guide, inHand, REACH, GAP, GATE, along, people, makers, roomIn, tanksOf };
});
