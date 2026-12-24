/* Ships that stay in orbit, docking ports, side thrusters and the way to meet another ship.
   No drawing, no DOM. Fills in the docking hooks that physics.js leaves empty.

   sim.ships    other craft: { body, v (a Vessel), rail (the conic it follows, or null when landed) }
   A ship on the ground can be the target too. What that means is in base.js, and the docking code here leaves it alone.
   part.own     the launch a part came from. sim.own is the launch being flown
   sim.book     own -> { name, stages, stage, maxAlt, log } for every launch still in space
   v.links      pairs of port ids joined by docking. Fuel does not cross them by itself
   part.face    on a port: which way it opens, in quarter turns anticlockwise from the nose
   part.turn    quarter turns a part has made since it was built, for drawing. w and h are already swapped */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(require('./physics.js'), require('./crew.js'));
  else root.Docking = make(root.Physics, root.Crew);
})(typeof self !== 'undefined' ? self : this, function (P, Crew) {
  'use strict';
  const { Sim, Vessel, Orbit, predict, changeFrame, planet, moon, bodies, wrap, clamp, G0 } = P;
  const TAU = Math.PI * 2, QUARTER = Math.PI / 2, JET_ISP = 220;
  const CATCH = { gap: 0.4, tilt: 0.17, speed: 1, time: 0.7 }; // how near, straight (rad) and slow (m/s) a port catches, and how long it takes to pull in
  const GENTLE = 0.6;     // how much of the RCS thrust a push uses close to a port, where the ship has to brake
  const MAGNET = { gap: 1, tilt: 0.17, speed: 1, pull: 0.1 }; // ports this near draw together by themselves, with this much pull (m/s2), unless the pilot pushes
  const NEAR = 800;       // metres. Inside this the view stops turning with the orbit
  const ALIGN = 600;      // metres. Inside this, with the thrusters on, "target" lines up the ports instead of pointing at the ship
  const PICK = 60;        // metres. Inside this the choice of ports no longer changes by itself
  const HOME = 'osta';    // a ship that lands here is home, and is not kept
  const kidsOf = b => (b.kids || (b === planet ? [moon] : [])).map(k => bodies[k] || k);
  const len = Math.hypot, floorOf = P.clearOf;

  /* ---------- Quarter turns ---------- */
  const turned = (q, x, y) => [[x, y], [-y, x], [-x, -y], [y, -x]][q & 3];
  function turnPart(p, q) {
    q &= 3; if (!q) return;
    [p.x, p.y] = turned(q, p.x, p.y); p.turn = ((p.turn || 0) + q) & 3;
    if (p.face !== undefined) p.face = (p.face + q) & 3;
    if (q & 1) [p.w, p.h] = [p.h, p.w];
  }
  const facePoint = p => { const [x, y] = turned(p.face, 0, (p.face & 1 ? p.w : p.h) / 2); return [p.x + x, p.y + y]; };
  /* A port's face in the world: where it is and which way it looks. */
  function portAt(v, p) { const o = v.offset(...facePoint(p)); return { x: v.x + o.x, y: v.y + o.y, angle: v.angle + p.face * QUARTER }; }
  const isFree = (v, p) => p.face !== undefined && !v.links.some(l => l.includes(p.id)) && !v.parts.some(q => q.parent === p.id);
  const freePorts = v => v.parts.filter(p => isFree(v, p));
  const owners = v => [...new Set(v.parts.map(p => p.own))];
  const idOf = v => Math.min(...v.parts.map(p => p.own)); // a joined ship goes by its oldest launch
  const patch = (body, s, t) => predict(body, s, t, 1)[0];

  /* ---------- Two orbits ---------- */
  function apart(a, b, t) { const p = a.state(t), q = b.state(t); return { d: len(p.x - q.x, p.y - q.y), w: len(p.vx - q.vx, p.vy - q.vy) }; }
  /* The closest two ships come between t0 and t1. Of several near passes the first that is about as good wins. */
  function closest(a, b, t0, t1, n = 90) {
    const dt = (t1 - t0) / n, d = []; for (let i = 0; i <= n; i++) d.push(apart(a, b, t0 + i * dt).d);
    const lows = [];
    for (let i = 0; i <= n; i++) if ((i === 0 || d[i] <= d[i - 1]) && (i === n || d[i] < d[i + 1])) {
      let l = Math.max(t0, t0 + (i - 1) * dt), h = Math.min(t1, t0 + (i + 1) * dt);
      for (let k = 0; k < 34; k++) { const m = l + (h - l) / 3, q = h - (h - l) / 3; if (apart(a, b, m).d < apart(a, b, q).d) h = q; else l = m; }
      const t = (l + h) / 2, g = apart(a, b, t); lows.push({ t, dist: g.d, speed: g.w });
    }
    const best = Math.min(...lows.map(x => x.dist));
    return lows.find(x => x.dist <= best * 1.5 + 300);
  }
  const radiusAt = (o, angle) => o.a * (1 - o.e * o.e) / (1 + o.e * Math.cos(angle - o.w));

  /* One burn along the path (dv > 0 forward, < 0 backward) that leads to the target. Two ways are tried:
     a half-lap transfer to the target's height, and, at about the same height, a slightly longer or
     shorter lap so that both come back to the same place together. */
  function planBurn(o, T, now, body) {
    const mu = body.mu, floor = floorOf(body) + 3e3, seeds = [];
    const turnOf = (orb, t) => { const s = orb.state(t); return Math.atan2(s.y, s.x); };
    const lap = o.period, syn = TAU / Math.abs(o.n - T.n), far = Math.min(syn * 1.1, lap * 60), N = Math.ceil(far / lap * 40);
    const phase = t => {
      const s = o.state(t), th = Math.atan2(s.y, s.x), r = len(s.x, s.y), q = radiusAt(T, th + Math.PI), a = (r + q) / 2;
      const half = Math.PI * Math.sqrt(a ** 3 / mu);
      return { f: wrap(turnOf(T, t + half) - th - Math.PI), dv: Math.sqrt(mu * (2 / r - 1 / a)) - len(s.vx, s.vy), end: t + half };
    };
    let was = phase(now), t0 = now;
    for (let i = 1; i <= N && seeds.length < 3; i++) {
      const t = now + far * i / N, g = phase(t);
      if (g.f * was.f <= 0 && Math.abs(g.f) + Math.abs(was.f) < 1.5) {
        let l = t0, h = t; for (let k = 0; k < 24; k++) { const m = (l + h) / 2; if (phase(m).f * was.f > 0) l = m; else h = m; }
        const z = phase(h); seeds.push({ t: h, dv: z.dv, end: z.end });
      }
      was = g; t0 = t;
    }
    const loops = [];
    for (let i = 0; i < 12; i++) {
      const t = now + lap * i / 12, s = o.state(t), r = len(s.x, s.y), th = Math.atan2(s.y, s.x);
      if (Math.abs(radiusAt(T, th) - r) > r * 0.02) continue;
      // When the target passes this place next
      const M = (() => { const c = Math.cos(th - T.w), e = T.e, E = Math.atan2(Math.sqrt(1 - e * e) * Math.sin((th - T.w) * T.dir), e + c); return E - e * Math.sin(E); })();
      let first = T.tp + M / T.n; first += Math.ceil((t - first) / T.period) * T.period;
      for (let j = 0; j < 7; j++) for (let k = 1; k < 7; k++) {
        const P2 = (first + j * T.period - t) / k, a = Math.cbrt(mu * (P2 / TAU) ** 2);
        if (!(2 * a - r > floor) || 2 * a - r > r * 1.6) continue;
        loops.push({ t, dv: Math.sqrt(mu * (2 / r - 1 / a)) - len(s.vx, s.vy), end: first + j * T.period });
      }
    }
    loops.sort((a, b) => Math.abs(a.dv) * 60 + a.end - Math.abs(b.dv) * 60 - b.end); seeds.push(...loops.slice(0, 2));

    let best = null;
    for (const seed of seeds) {
      const score = ([t, dv]) => {
        if (t < now) return { v: 1e9 };
        const s = o.state(t), k = 1 + dv / len(s.vx, s.vy), z = { x: s.x, y: s.y, vx: s.vx * k, vy: s.vy * k }, n = new Orbit(body, z, t);
        if (n.peri < floor || !(n.apo < body.soi)) return { v: 1e8 };
        const w = Math.min(0.2 * n.period, (seed.end - t) * 0.6), c = closest(n, T, seed.end - w, seed.end + w, 16);
        return { v: c.dist, c };
      };
      // Walk downhill from the seed (Nelder and Mead's method, in two unknowns)
      let pts = [[seed.t, seed.dv], [seed.t + 15, seed.dv], [seed.t, seed.dv + 2]].map(x => ({ x, ...score(x) }));
      for (let i = 0; i < 70; i++) {
        pts.sort((a, b) => a.v - b.v); if (pts[0].v < 20) break;
        const [a, b, c] = pts, mid = [(a.x[0] + b.x[0]) / 2, (a.x[1] + b.x[1]) / 2], go = k => { const x = [mid[0] + (mid[0] - c.x[0]) * k, mid[1] + (mid[1] - c.x[1]) * k]; return { x, ...score(x) }; };
        let n = go(1); if (n.v < a.v) { const m = go(2); if (m.v < n.v) n = m; } else if (n.v >= b.v) n = go(n.v < c.v ? 0.5 : -0.5);
        if (n.v < c.v) pts[2] = n; else pts = [a, ...[b, c].map(p => { const x = [(p.x[0] + a.x[0]) / 2, (p.x[1] + a.x[1]) / 2]; return { x, ...score(x) }; })];
      }
      pts.sort((a, b) => a.v - b.v); const p = pts[0];
      if (!p.c || p.v > 5e3) continue;
      const cost = Math.abs(p.x[1]) + p.c.speed + (p.c.t - now) / lap * 4; // fuel first, but do not wait for ever
      if (!best || cost < best.cost) best = { t: p.x[0], dv: p.x[1], arrive: p.c.t, dist: p.c.dist, speed: p.c.speed, cost };
    }
    return best;
  }

  /* ---------- What the simulator calls ---------- */
  const hooks = {
    unpackDock(d, raise) {
      this.nudge = { x: 0, y: 0 }; this.jets = false; this.still = false; this.latch = null; this.pick = null; this.fix = null; this.loose = null; this.jolt = 0; this.course = null; this.bestPass = null; this.braking = false; this.moved = 0; this.parted = null; this.brewed = 0; this.park = null; this.handed = false;
      this.ships = []; this.target = null; this.base = d ? d.base : null;
      if (d) {
        this.own = d.own; this.next = d.next; this.book = d.book; this.target = d.target; this.jets = d.jets; this.course = d.course; this.loose = d.loose; this.joined = d.joined; this.parted = d.parted; this.brewed = d.brewed || 0; this.handed = !!d.handed;
        this.ships = d.ships.map(s => ({ body: bodies[s.body], v: raise(s.v), rail: null }));
        for (const { v, body } of this.ships) if (v.landed && v.parts.length && Math.abs(v.height(body, this.t)) > 0.3) v.stand(body, P.placeOf(body, v.x, v.y, this.t), this.t); // saved before the ground had its present shape
        this.enlist();
      } else {
        this.own = 1; this.next = 2; this.book = { 1: { name: this.rocket.name, stages: this.rocket.stages, stage: 0 } };
        for (const p of this.vessel.parts) p.own ??= 1;
        this.board();
      }
    },
    packDock(pack) {
      this.note();
      const { own, next, book, target, jets, course, loose, base, joined, parted, brewed, handed } = this;
      return { own, next, book, target, jets, course, loose, base, joined, parted, brewed, handed, ships: this.ships.map(s => ({ body: s.body.id, v: pack(s.v) })) };
    },
    /* Write the flown launch's page of the book. While ships are docked, whatever they do counts for all of them,
       but what each did before stays its own. log.been is the one part of the log this reads: each entry is
       the last time, as sim.t, that it was true. */
    note() {
      const been = this.log && this.log.been, base = this.base;
      Object.assign(this.book[this.own], { stage: this.stage, maxAlt: this.maxAlt, log: this.log });
      if (base && this.vessel.links.length) for (const own of owners(this.vessel)) if (own !== this.own) {
        const b = this.book[own]; b.maxAlt = Math.max(b.maxAlt || 0, base.top);
        if (been && b.log) for (const k in been) if (been[k] > base.t) (b.log.been ??= {})[k] = been[k];
      }
      this.base = { t: this.t, top: 0 }; // top: the greatest height since then
    },

    /* A piece with its own pod stays as a ship if it is safely in orbit. Otherwise it is debris. */
    keepShip(n, v) {
      if (!this.ships || !n.root) return false;
      const o = new Orbit(this.body, n, this.t);
      if (o.peri < floorOf(this.body) || !(o.apo < this.body.soi)) return false;
      const mine = new Set(n.parts), rest = new Set(v.parts.filter(p => !mine.has(p)).map(p => p.own));
      for (const own of owners(n)) if (rest.has(own)) { // one launch, now two ships: the new one gets its own page in the book
        const b = own === this.own ? (this.note(), this.book[own]) : this.book[own], id = this.next++;
        this.book[id] = { ...JSON.parse(JSON.stringify(b)), name: b.name + ' B' };
        for (const p of n.parts) if (p.own === own) { p.own = id; for (const c of p.crew || []) if (c.own === own) c.own = id; }
      }
      this.ships.push({ body: this.body, v: n, rail: null });
      return true;
    },

    moveShips(dt) {
      for (const s of [...this.ships]) this.moveShip(s, dt);
      this.brew(dt); // now that everything that stands on the same ground has moved with it
      if (this.base) this.base.top = Math.max(this.base.top, this.alt);
      if (!this.ships.length) { this.fix = null; return; }
      const T = this.targetShip, r = T && this.rel(T);
      if (this.target !== null && !T) this.target = null;
      if (this.parted != null && (this.parted !== this.target || this.jets && r && r.d > 30)) this.parted = null;
      if (this.parted != null && r && r.d > 400) { this.parted = null; this.setTarget(null); return; } // gone our own way
      if (r && r.d < NEAR && !T.v.landed || this.latch) this.fix ??= this.up; else this.fix = null;
      if (!(r && r.d < PICK) && !(this.pick && this.pick.byHand)) this.pick = null;
      if (this.over || this.vessel.landed) { this.latch = null; return; }
      if (this.loose && !this.ships.some(s => s.body === this.body && this.gap(s) < MAGNET.gap + 1)) this.loose = null; // clear of each other, so they may join again
      if (dt > 0.1) return;
      if (this.latch) return this.pullIn(dt);
      for (const s of [...this.ships]) if (s.body === this.body && this.gap(s) < 3) { if (!s.v.landed && this.tryCatch(s)) return; this.touch(s); }
      if (this.pushed) this.autoCut(r);
    },
    placeShips() { for (const s of this.ships) if (s.rail && !s.v.landed && this.t < s.rail.t1) { const z = s.rail.orbit.state(this.t); s.v.x = z.x; s.v.y = z.y; s.v.vx = z.vx; s.v.vy = z.vy; } },
    moveShip(s, dt) {
      const v = s.v; if (v.landed) return P.carry(v, s.body, dt);
      if (dt > 0.1) v.spin = 0; else if (v.spin) { v.angle = wrap(v.angle + v.spin * dt); v.spin *= Math.exp(-0.5 * dt); } // its own pilot steadies it
      s.rail ||= patch(s.body, v, this.t - dt);
      while (this.t >= s.rail.t1) {
        const { orbit: o, why, t1 } = s.rail;
        if (why === 'air' || why === 'ground') { this.ships.splice(this.ships.indexOf(s), 1); this.events.push({ type: 'shiplost', name: this.nameOf(v) }); return; }
        if (why === 'loop' && !kidsOf(s.body).some(k => o.apo > k.dist - k.soi)) { s.rail.t1 += Math.max(1, Math.floor((this.t - t1) / o.period)) * o.period; continue; } // nothing out there to meet: the same lap for ever
        let z = o.state(t1);
        if (why !== 'loop') { const to = s.rail.to || (why === 'enter' ? moon : planet); z = changeFrame(z, s.body, to, t1); s.body = to; }
        s.rail = patch(s.body, z, t1); s.rail.t1 = Math.max(s.rail.t1, t1 + 1e-3);
      }
      const z = s.rail.orbit.state(this.t); v.x = z.x; v.y = z.y; v.vx = z.vx; v.vy = z.vy;
    },

    /* Small steps are needed while the thrusters fire and when another ship is within reach. */
    tight() {
      if (!this.ships || !this.vessel.root) return false;
      return !!this.latch || this.jetting || !!this.magnet() || this.ships.some(s => s.body === this.body && this.gap(s) < 2 + this.rel(s).w * 0.2);
    },
    easeForShips(rate) {
      if (!this.ships.length) return rate;
      const m = this.targetShip && this.meeting();
      if (m && m.dist < 2e4 && m.t > this.t) rate = Math.min(rate, Math.max(1, (m.t - this.t) / 0.8));
      for (const s of this.ships) if (s.body === this.body) { const r = this.rel(s); if (r.d < 2000) rate = Math.min(rate, r.w > 0.2 ? 4 : 100); }
      return rate;
    },
    dockAngle() {
      const v = this.vessel, s = this.targetShip, r = s && s.body === this.body && this.rel(s);
      if (!r) return this.holdAngle;
      if (s.v.landed) return this.hold === 'target' ? this.landingAngle() : this.holdAngle;
      if (this.hold === 'match') { if (r.w > 0.5) this.holdAngle = Math.atan2(-r.wy, -r.wx); return this.holdAngle; }
      const p = this.jets && r.d < ALIGN && this.pair();
      return p ? portAt(s.v, p.theirs).angle + Math.PI - p.mine.face * QUARTER : Math.atan2(r.dy, r.dx);
    },
    puff(v, dt) {
      v.jet = null;
      if (!this.ships) return { x: 0, y: 0 };
      if (!this.jetting) { const m = this.magnet(); return m ? { x: m.x * v.mass, y: m.y * v.mass } : { x: 0, y: 0 }; }
      const F = this.jetForce, up = this.viewUp, n = this.nudge; let x, y;
      if (n.x || n.y) {
        const k = F * this.jetPower / Math.max(1, len(n.x, n.y)); x = (n.x * Math.sin(up) + n.y * Math.cos(up)) * k; y = (n.y * Math.sin(up) - n.x * Math.cos(up)) * k;
      } else {
        const r = this.rel(this.targetShip), want = r.w * v.mass / dt, k = Math.min(F, want) / r.w; x = -r.wx * k; y = -r.wy * k;
      }
      const use = len(x, y) / (JET_ISP * G0) * dt, jets = this.puffers();
      for (const p of jets) { const have = v.fuelFor(p), part = use / jets.length; for (const t of v.tanks.get(p.id)) t.fuel *= Math.max(0, 1 - part / Math.max(have, 1e-9)); }
      v.balance(); v.jet = { x: x / F, y: y / F };
      return { x, y };
    }
  };

  /* ---------- What the pilot and the views use ---------- */
  const ports = {
    nameOf(v) { return this.book[idOf(v)].name; },
    shipId(s) { return idOf(s.v); },
    /* sim.view: which way is up on the screen, as an angle. */
    get viewUp() { return this.fix ?? this.up; },
    get targetShip() { return this.target === null || !this.ships ? null : this.ships.find(s => idOf(s.v) === this.target) || null; },
    get docked() { return this.vessel.links.length > 0; },
    /* Me against another ship round the same body: d to it, and w my speed as it sees it. */
    rel(s) { const a = this.vessel, b = s.v, dx = b.x - a.x, dy = b.y - a.y, wx = a.vx - b.vx, wy = a.vy - b.vy; return { dx, dy, d: len(dx, dy), wx, wy, w: len(wx, wy) }; },
    gap(s) { return this.rel(s).d - s.v.reach - this.vessel.reach; },
    puffers() { const v = this.vessel; return v.parts.filter(p => p.puff && p.own === this.own && v.fuelFor(p) > 0); },
    get hasPuffers() { return this.vessel.parts.some(p => p.puff && p.own === this.own); },
    get jetFuel() { const v = this.vessel, tanks = new Set(this.puffers().flatMap(p => v.tanks.get(p.id))); return [...tanks].reduce((a, t) => a + t.fuel, 0); },
    get jetForce() { return this.puffers().reduce((a, p) => a + p.puff, 0); },
    /* The thrusters turn gentle close to a port, where a short tap should move the ship by centimetres. Further off a push has to show on a wide view. */
    get jetPower() { const L = this.lineUp(); return L ? clamp(GENTLE + (L.gap - 10) / 30, GENTLE, 3) : 2; },
    /* The pull between two ports that nearly touch, as an acceleration, or null. A push by the pilot breaks it; `anyway` leaves that push out. */
    magnet(anyway) {
      const s = this.targetShip; if (!s || s.v.landed || s.body !== this.body || this.t < this.jolt || !anyway && (this.nudge.x || this.nudge.y) || this.gap(s) > MAGNET.gap) return null;
      const L = this.lineUp(), r = this.rel(s), p = this.pick;
      if (!L || L.gap > MAGNET.gap || Math.abs(L.tilt) > MAGNET.tilt || L.out < 0 || r.w > MAGNET.speed || (this.loose && this.loose.includes(p.mine.id) && this.loose.includes(p.theirs.id))) return null;
      const dx = L.theirs.x - L.mine.x, dy = L.theirs.y - L.mine.y, v = Math.min(0.6, 0.2 + 0.2 * L.gap) / (L.gap || 1), ax = (dx * v - r.wx) / 0.6, ay = (dy * v - r.wy) / 0.6, k = Math.min(1, MAGNET.pull / len(ax, ay));
      return { x: ax * k, y: ay * k };
    },
    get jetting() {
      if (!this.jets || this.over || this.vessel.landed || !this.jetForce || this.adrift) return false;
      if (this.nudge.x || this.nudge.y) return true;
      const s = this.still && this.targetShip; return !!s && s.body === this.body && this.rel(s).w > 0.004;
    },
    /* Screen directions, -1 to 1. Any push ends "hold still". */
    setNudge(x, y) { this.nudge = { x, y }; if (x || y) this.still = false; },
    setTarget(id) { this.target = id; this.pick = null; this.fix = null; this.course = null; this.plan = null; this.meet = null; this.still = false; if (id === null && /match|target/.test(this.hold)) this.setHold('steady'); },

    /* The two ports to bring together: ours, and theirs that faces us best. nextPort chooses by hand. */
    pair() {
      const s = this.targetShip; if (!s) return null;
      const v = this.vessel, ok = this.pick && [[v, this.pick.mine], [s.v, this.pick.theirs]].every(([u, p]) => u.parts.includes(p) && isFree(u, p));
      if (ok) return this.pick;
      const mine = freePorts(v).filter(p => p.own === this.own).concat(freePorts(v)).sort((a, b) => a.face % 4 - b.face % 4)[0];
      let theirs = null, best = -9;
      for (const p of freePorts(s.v)) { const w = portAt(s.v, p), dx = v.x - w.x, dy = v.y - w.y, k = (dx * Math.cos(w.angle) + dy * Math.sin(w.angle)) / len(dx, dy); if (k > best) { best = k; theirs = p; } }
      return mine && theirs ? this.pick = { mine, theirs } : null;
    },
    nextPort() {
      const s = this.targetShip, now = s && this.pair(); if (!now) return null;
      const all = []; for (const mine of freePorts(this.vessel)) for (const theirs of freePorts(s.v)) all.push({ mine, theirs });
      return this.pick = { ...all[(all.findIndex(p => p.mine === now.mine && p.theirs === now.theirs) + 1) % all.length], byHand: true };
    },
    /* Choose one port by its number in freePorts: ours, or theirs. */
    setPort(own, i) {
      const s = this.targetShip, now = s && this.pair(), p = now && freePorts(own ? this.vessel : s.v)[i]; if (!p) return null;
      return this.pick = { ...now, [own ? 'mine' : 'theirs']: p, byHand: true };
    },
    /* How our port sits in front of theirs: out along its axis, off to the side, and tilt. */
    lineUp() {
      const s = this.targetShip, p = s && s.body === this.body && this.pair(); if (!p) return null;
      const a = portAt(this.vessel, p.mine), b = portAt(s.v, p.theirs), c = Math.cos(b.angle), n = Math.sin(b.angle), dx = a.x - b.x, dy = a.y - b.y;
      return { mine: a, theirs: b, out: dx * c + dy * n, off: -dx * n + dy * c, gap: len(dx, dy), tilt: wrap(a.angle - b.angle - Math.PI) };
    },

    /* --- joining --- */
    tryCatch(s) {
      const v = this.vessel, r = this.rel(s); if (r.w > CATCH.speed + 2 || this.t < this.jolt) return false; // jolt: they have just knocked together, too fast to catch
      for (const mine of freePorts(v)) for (const theirs of freePorts(s.v)) {
        const a = portAt(v, mine), b = portAt(s.v, theirs), gap = len(a.x - b.x, a.y - b.y);
        if (this.loose && this.loose.includes(mine.id) && this.loose.includes(theirs.id)) continue; // just undocked: let it go first
        if (gap > CATCH.gap || r.w > CATCH.speed || Math.abs(wrap(a.angle - b.angle - Math.PI)) > CATCH.tilt) continue;
        this.latch = { s, mine, theirs, age: 0, dx: v.x - s.v.x, dy: v.y - s.v.y, angle: v.angle };
        this.throttle = 0; this.still = false; this.events.push({ type: 'latch' });
        return true;
      }
      return false;
    },
    pullIn(dt) {
      const { s, mine, theirs, dx, dy, angle } = this.latch, v = this.vessel, k = Math.min(1, (this.latch.age += dt) / CATCH.time), e = k * k * (3 - 2 * k);
      const b = portAt(s.v, theirs), end = b.angle + Math.PI - mine.face * QUARTER;
      v.angle = end; const o = v.offset(...facePoint(mine)), fx = b.x - o.x - s.v.x, fy = b.y - o.y - s.v.y; // where we end up, seen from the other ship
      v.angle = wrap(angle + wrap(end - angle) * e); v.x = s.v.x + dx + (fx - dx) * e; v.y = s.v.y + dy + (fy - dy) * e;
      v.vx = s.v.vx; v.vy = s.v.vy; v.spin = 0; this.throttle = 0; this.changed();
      if (k === 1) this.join(s, mine, theirs);
    },
    join(s, mine, theirs) {
      this.note(); // from here on both histories grow together
      const v = this.vessel, u = s.v, name = this.nameOf(u), q = Math.round((u.angle - v.angle) / QUARTER) & 3, m = v.mass + u.mass;
      const vx = (v.vx * v.mass + u.vx * u.mass) / m, vy = (v.vy * v.mass + u.vy * u.mass) / m, cx = v.cx, cy = v.cy;
      for (const p of u.parts) turnPart(p, q);
      const [ax, ay] = facePoint(mine), [bx, by] = facePoint(theirs);
      for (const p of u.parts) { p.x += ax - bx; p.y += ay - by; p.lit = p.lit || p.on; p.on = false; }
      v.parts.push(...u.parts); v.links.push(...u.links, [mine.id, theirs.id]);
      this.recentre(v, cx, cy); v.shape(); v.vx = vx; v.vy = vy; v.spin = 0;
      this.ships.splice(this.ships.indexOf(s), 1);
      this.latch = null; this.setTarget(null); this.jets = false; this.nudge = { x: 0, y: 0 }; this.loose = null; this.moved = 0; this.joined = this.t; this.setHold('steady'); this.changed();
      this.events.push({ type: 'docked', name });
    },
    /* Mass has moved inside the ship: find the new centre and keep every part where it was. */
    recentre(v, cx, cy) { v.balance(); const c = v.offset(cx, cy); v.x -= c.x; v.y -= c.y; },

    /* The parts that stay with this one when the link is undone. */
    halfOf(part, link) {
      const v = this.vessel, near = new Map(v.parts.map(p => [p.id, []])), join = (a, b) => { if (near.has(a) && near.has(b)) { near.get(a).push(b); near.get(b).push(a); } }, half = new Set([part.id]);
      for (const p of v.parts) join(p.id, p.parent); for (const l of v.links) if (l !== link) join(...l);
      for (const id of half) for (const n of near.get(id)) half.add(n); return v.parts.filter(p => half.has(p.id));
    },
    /* The parts on our side of every docked port. */
    module(v = this.vessel) {
      const by = new Map(v.parts.map(p => [p.id, p])), top = p => { while (by.has(p.parent)) p = by.get(p.parent); return p; }, r = top(v.root);
      return v.parts.filter(p => top(p) === r);
    },
    undock() {
      const v = this.vessel; let mine = new Set(this.module().map(p => p.id)), over = null; if (this.latch || this.over) return false;
      const link = [...v.links].reverse().find(l => l.some(id => mine.has(id))); if (!link) return false;
      const near = this.halfOf(v.root, link); if (!Crew.flies(near)) { // nobody would be left on our side: go on with the other one
        const pod = v.parts.find(p => p.kind === 'pod' && !near.includes(p)); if (pod && !this.adrift) { over = this.book[this.own].name; this.flyPod(pod); mine = new Set(this.halfOf(pod, link).map(p => p.id)); }
      }
      const port = v.part(link.find(id => mine.has(id))), [nx, ny] = turned(port.face, 0, 1), o = v.offset(v.cx + nx, v.cy + ny); // the way out of our port
      this.note(); v.links = v.links.filter(l => l !== link); this.throttle = 0; v.landed = false;
      const off = this.scatter(v), it = off.find(n => link.some(id => n.part(id)));
      if (it) { const m = v.mass + it.mass, push = 0.4; v.vx -= o.x * push * it.mass / m; v.vy -= o.y * push * it.mass / m; it.vx += o.x * push * v.mass / m; it.vy += o.y * push * v.mass / m; }
      this.loose = link; this.setHold('steady'); this.changed();
      const s = this.ships.find(x => x.v === it); this.setTarget(s ? idOf(it) : null); this.parted = this.target;
      this.events.push({ type: 'undocked', name: it ? this.nameOf(it) : '' }); if (over) this.events.push({ type: 'handover', from: over, name: this.nameOf(v) });
      return true;
    },
    /* Move fuel between our tanks and the rest of a docked ship. want > 0 takes it, < 0 gives it. Returns kg moved to us. */
    pump(want) {
      const v = this.vessel, mine = new Set(this.module()), ours = [], rest = [];
      for (const p of v.parts) if (p.fuelMax && !p.solid && !p.ownFuel) (mine.has(p) ? ours : rest).push(p);
      const sum = (l, f) => l.reduce((a, p) => a + f(p), 0), room = l => sum(l, p => p.fuelMax - p.fuel), have = l => sum(l, p => p.fuel);
      const [from, to] = want > 0 ? [rest, ours] : [ours, rest], kg = Math.min(Math.abs(want), have(from), room(to));
      if (!(kg > 1e-6)) return 0;
      const a = have(from), b = room(to), cx = v.cx, cy = v.cy;
      for (const p of from) p.fuel -= kg * p.fuel / a;
      for (const p of to) p.fuel += kg * (p.fuelMax - p.fuel) / b;
      this.recentre(v, cx, cy); this.changed();
      if (v.links.length && this.moved < 100 && (this.moved += kg) >= 100) this.events.push({ type: 'fuel', own: this.own }); // once for each time they dock
      return want > 0 ? kg : -kg;
    },
    tanks() {
      const mine = new Set(this.module()), out = { ours: 0, oursMax: 0, rest: 0, restMax: 0 };
      for (const p of this.vessel.parts) if (p.fuelMax && !p.solid && !p.ownFuel) { const k = mine.has(p) ? 'ours' : 'rest'; out[k] += p.fuel; out[k + 'Max'] += p.fuelMax; }
      return out;
    },

    /* --- whose pod is flying --- */
    get pods() { return this.vessel.parts.filter(p => p.kind === 'pod'); },
    flyPod(pod) {
      const v = this.vessel; if (this.latch) return;
      if (this.book[this.own]) this.note();
      const b = this.book[pod.own];
      for (const p of v.parts) if (p.thrust) { if (p.own !== pod.own) { p.lit = p.lit || p.on; p.on = false; } else if (p.lit) { p.on = true; p.lit = false; } }
      v.parts.sort((a, c) => (c === pod) - (a === pod) || (c.own === pod.own) - (a.own === pod.own));
      const q = pod.turn || 0; if (q) { const cx = v.cx, cy = v.cy, [nx, ny] = turned(-q, cx, cy); for (const p of v.parts) turnPart(p, -q); v.angle = wrap(v.angle + q * QUARTER); this.recentre(v, nx, ny); }
      v.shape();
      this.own = pod.own; this.stage = b.stage; this.rocket = { ...this.rocket, name: b.name, stages: b.stages };
      this.maxAlt = b.maxAlt ?? this.maxAlt; if (b.log !== undefined) this.log = b.log;
      this.throttle = 0; this.jets = false; this.nudge = { x: 0, y: 0 }; this.pick = null; this.setHold('steady'); this.changed();
    },
    /* Can this ship be left where it is? */
    get canStay() { const v = this.vessel; return !this.over && this.launched && !!v.root && !this.latch && !this.burning() && (v.landed ? this.body.id !== HOME : this.inOrbit); },
    /* Leave this ship and fly another one. Returns null, or the reason it cannot be done. */
    flyShip(id) {
      const s = this.ships.find(x => idOf(x.v) === id); if (!s) return 'That ship is gone.'; if (!Crew.flies(s.v.parts)) return `Nobody is aboard ${this.nameOf(s.v)} to fly it. Go there with another ship and send someone over.`;
      const home = this.vessel.landed && this.body.id === HOME, gone = this.over || !this.launched || home;
      if (!gone && !this.canStay) return this.burning() ? 'Cut the engine first.' : 'This ship is not in a safe orbit yet. If you leave it now, it is lost.';
      this.note(); this.setTarget(null);
      let old = null; if (!gone) { old = { body: this.body, v: this.vessel, rail: this.vessel.landed ? null : patch(this.body, this.vessel, this.t) }; this.ships.push(old); }
      this.ships.splice(this.ships.indexOf(s), 1);
      this.vessel = s.v; this.body = s.body; this.debris = []; this.over = null; this.launched = true; this.warp = 0; this.warpTo = null; this.loose = null; this.latch = null; this.fix = null; this.home = null;
      if (gone) delete this.book[this.own];
      this.flyPod(s.v.root);
      if (old && old.body === this.body && !old.v.landed && !s.v.landed) this.setTarget(idOf(old.v));
      this.events.push({ type: 'switched', name: this.nameOf(this.vessel) });
      return null;
    },

    /* --- meeting --- */
    /* Our closest pass to the target on the present path, or null. */
    meeting() {
      const s = this.targetShip; if (!s || s.body !== this.body || this.vessel.landed || !s.rail) return null;
      const p = this.path()[0], o = p.orbit, T = s.rail.orbit, m = this.meet;
      if (m && m.o === o && m.T === T && (m.t > this.t - 0.5 || m.until > this.t)) return m;
      const lap = isFinite(o.period) ? o.period : 6000, arrive = this.course && this.course.arrive > this.t - 60 ? this.course.arrive : 0;
      const t1 = Math.min(p.why === 'loop' ? Infinity : p.t1, Math.max(this.t + lap * 1.05, arrive + lap * 0.25)), from = arrive ? Math.max(this.t, arrive - lap * 0.4) : this.t;
      if (!(t1 > from)) return null;
      const c = closest(o, T, from, t1, 80);
      return this.meet = { ...c, o, T, until: this.t + (c.t <= this.t + 0.5 ? 2 : 0) };
    },
    /* The burn that leads to the target: { t, dv, arrive, dist, speed }, { wrong: true } when it circles the other way, or null. */
    meetPlan() {
      const s = this.targetShip; if (!s || s.body !== this.body || !s.rail || !this.inOrbit) return null;
      const p = this.path()[0], T = s.rail.orbit; if (p.why !== 'loop') return null;
      if (p.orbit.dir !== T.dir) return { wrong: true };
      const k = this.plan; if (k && k.o === p.orbit && k.T === T && k.t > this.t - 40) return k.none ? null : k;
      if (this.burning()) return null;
      const b = planBurn(p.orbit, T, this.t + 30, this.body);
      if (b && Math.abs(b.dv) < 3) { // a burn this small is hardly worth it: see how near we come without
        const c = closest(p.orbit, T, Math.max(this.t, b.arrive - 300), b.arrive + 300, 8); if (c.dist < 8e3) { this.course = { arrive: c.t }; this.meet = null; }
      }
      this.plan = b ? { ...b, o: p.orbit, T } : { none: true, o: p.orbit, T, t: this.t + 600 };
      return b ? this.plan : null;
    },
    /* The engine stops itself when the paths meet, and when a braking burn has matched the target's speed. */
    autoCut(r) {
      const s = this.targetShip, v = this.vessel, going = this.throttle > 0 && v.engines().some(e => !e.solid);
      if (!going || !s || s.v.landed || s.body !== this.body) { this.bestPass = null; this.braking = false; return; }
      const nose = -(r.wx * Math.cos(v.angle) + r.wy * Math.sin(v.angle)); // speed that this burn still takes away
      if (this.hold === 'match') {
        if (nose > 0.7 * r.w && r.w > 0.3) this.braking = true;
        if (this.braking && nose <= 0.04) { this.braking = false; this.throttle = 0; this.events.push({ type: 'matched', d: r.d, w: r.w }); }
        return;
      }
      if (!/forward|back/.test(this.hold)) { this.bestPass = null; return; }
      if (!this.bestPass) {
        const k = this.plan; if (!k || k.none || k.wrong || Math.abs(k.t - this.t) > 90) return;
        this.course = { arrive: k.arrive }; this.bestPass = { arrive: k.arrive, t: k.arrive, first: null, low: Infinity, from: this.speed, most: Math.abs(k.dv) * 1.3 + 15 };
      }
      // The distance may grow before it shrinks, so look round the planned meeting until it is close.
      const o = new Orbit(this.body, v, this.t), b = this.bestPass, near = b.low < 3e4, mid = near ? b.t : b.arrive, w = near ? 120 : o.period * 0.2;
      const c = closest(o, s.rail.orbit, Math.max(this.t, mid - w), mid + w, near ? 8 : 30);
      b.first ??= c.dist; b.t = c.t; b.low = Math.min(b.low, c.dist);
      if (c.dist > b.low + 0.5 && b.low < Math.max(1500, Math.min(3e4, b.first * 0.7))) { this.throttle = 0; this.course = { arrive: c.t }; this.bestPass = null; this.meet = null; this.events.push({ type: 'course', dist: b.low }); }
      else if (Math.abs(this.speed - b.from) > b.most) { this.throttle = 0; this.bestPass = this.plan = null; this.events.push({ type: 'miss' }); } // well past the planned burn: stop, and plan again
    },

    /* --- bumping --- */
    touch(s) {
      const v = this.vessel, u = s.v; let hit = null;
      const box = (a, p) => { const o = a.offset(p.x, p.y); return { p, x: a.x + o.x, y: a.y + o.y, c: Math.cos(a.angle), s: Math.sin(a.angle), w: p.w / 2, h: p.h / 2 }; };
      const mine = v.parts.map(p => box(v, p)), theirs = u.parts.map(p => box(u, p));
      const half = (b, x, y) => Math.abs(b.c * x + b.s * y) * b.h + Math.abs(b.s * x - b.c * y) * b.w;
      for (const a of mine) for (const b of theirs) {
        const dx = a.x - b.x, dy = a.y - b.y; if (len(dx, dy) > len(a.w, a.h) + len(b.w, b.h)) continue;
        let low = null;
        for (const [x, y] of [[a.c, a.s], [a.s, -a.c], [b.c, b.s], [b.s, -b.c]]) {
          const d = dx * x + dy * y, deep = half(a, x, y) + half(b, x, y) - Math.abs(d); if (deep <= 0.01) { low = null; break; }
          if (!low || deep < low.deep) { const k = d < 0 ? -1 : 1; low = { deep, nx: x * k, ny: y * k, a, b }; }
        }
        if (low && (!hit || low.deep > hit.deep)) hit = low;
      }
      if (!hit) return;
      const { nx, ny, a, b, deep } = hit, inside = [], put = (q, r) => { for (const i of [-1, 1]) for (const j of [-1, 1]) { const x = q.x + q.c * q.h * j + q.s * q.w * i, y = q.y + q.s * q.h * j - q.c * q.w * i, ex = x - r.x, ey = y - r.y; if (Math.abs(ex * r.c + ey * r.s) <= r.h + 0.02 && Math.abs(ex * r.s - ey * r.c) <= r.w + 0.02) inside.push([x, y]); } };
      put(a, b); put(b, a);
      const px = inside.length ? inside.reduce((t, i) => t + i[0], 0) / inside.length : (a.x + b.x) / 2, py = inside.length ? inside.reduce((t, i) => t + i[1], 0) / inside.length : (a.y + b.y) / 2;
      const ax = px - v.x, ay = py - v.y, bx = px - u.x, by = py - u.y;
      const fixed = u.landed ? 0 : 1; // a ship on the ground does not budge
      const vn = (v.vx - v.spin * ay - u.vx + u.spin * by) * nx + (v.vy + v.spin * ax - u.vy - u.spin * bx) * ny;
      v.x += nx * deep; v.y += ny * deep;
      if (vn < 0) {
        const broke = [[v, a.p], [u, b.p]].filter(([, p]) => -vn > p.impact);
        const ra = ax * ny - ay * nx, rb = bx * ny - by * nx, j = -1.15 * vn / (1 / v.mass + ra * ra / v.inertia + fixed * (1 / u.mass + rb * rb / u.inertia));
        v.vx += j * nx / v.mass; v.vy += j * ny / v.mass; v.spin += j * ra / v.inertia; if (fixed) { u.vx -= j * nx / u.mass; u.vy -= j * ny / u.mass; u.spin -= j * rb / u.inertia; }
        if (vn < -0.2) this.events.push({ type: 'bump', speed: -vn, x: px, y: py });
        if (vn < -CATCH.speed) this.jolt = this.t + 3; // or else a knock would slow them down enough to dock at once
        for (const [w, p] of broke) this.smash(w, new Set([p]));
        if (!fixed && u.parts.length) { const r = len(u.x, u.y), k = (r - u.height(s.body, this.t)) / r; u.x *= k; u.y *= k; } // it stands on what is left
        if (!u.root) { this.ships.splice(this.ships.indexOf(s), 1); if (u.parts.length) this.debris.push(u); this.events.push({ type: 'shiplost', name: this.book[b.p.own].name }); }
        if (v.root && v.root.own !== this.own) this.flyPod(v.root);
      }
      s.rail = fixed && this.ships.includes(s) ? patch(s.body, u, this.t) : null; this.changed();
    }
  };
  for (const set of [hooks, ports]) Object.defineProperties(Sim.prototype, Object.fromEntries(Object.entries(Object.getOwnPropertyDescriptors(set)).map(([k, d]) => [k, { ...d, enumerable: false }])));

  /* ---------- The world between flights ---------- */
  /* What is still in space if this flight ends now. Plain JSON, or null when nothing is. */
  Sim.prototype.leave = function () {
    const d = this.save(), list = [...d.dock.ships]; if (this.canStay) list.push({ body: d.body, v: d.vessel });
    if (!list.length) return null;
    const live = new Set(list.flatMap(s => s.v.parts.map(p => p.own)));
    return { turns: 1, t: d.t, next: d.dock.next, book: Object.fromEntries(Object.entries(d.dock.book).filter(([k]) => live.has(+k))), ships: list, target: this.target };
  };
  /* A new flight from the pad, in a world where other ships may be in orbit. */
  Sim.launch = function (rocket, world) {
    if (!world || !world.ships.length) return new Sim(rocket);
    world = P.catchUp(JSON.parse(JSON.stringify(world)));
    const n = world.next, names = Object.values(world.book).map(b => b.name), id = x => n + ':' + x;
    let name = rocket.name; for (let k = 2; names.includes(name); k++) name = `${rocket.name} ${k}`;
    const stages = rocket.stages.map(s => s.map(id)), parts = rocket.parts.map(p => ({ ...p, id: id(p.id), parent: p.parent == null ? null : id(p.parent), own: n }));
    const s = new Sim({ name, parts, stages }), raise = r => Object.assign(new Vessel(r.parts), r.move);
    s.t = world.t; s.toPad(); // the pad has turned on with the land
    s.unpackDock({ own: n, next: n + 1, book: { ...world.book, [n]: { name, stages, stage: 0 } }, target: null, jets: false, course: null, loose: null, ships: world.ships }, raise); s.board();
    if (freePorts(s.vessel).length) { // someone who brings a port probably wants to use it
      const can = s.ships.filter(x => freePorts(x.v).length && !x.v.landed), last = can.find(x => idOf(x.v) === world.target) || can.sort((a, b) => b.v.parts.length - a.v.parts.length)[0];
      if (last) s.target = idOf(last.v);
    }
    return s;
  };

  /* ---------- What to do next ---------- */
  /* The step-by-step guide on the way to the target: { head, say, now, skip, hot, push }, or null when it has nothing to say.
     head and say hold no figure that changes while someone reads; those are in now, up to two pairs of [label, value], shown in boxes of a fixed size.
     push is the arrow key to hold, as a screen direction. U turns metres and seconds into words. */
  const ARROW = { '0,1': '↑', '0,-1': '↓', '1,0': '→', '-1,0': '←' }, SIDE = { '0,1': 'up', '0,-1': 'down', '1,0': 'right', '-1,0': 'left' };
  const pace = v => `${v < 10 ? v.toFixed(1) : Math.round(v)} m/s`;
  const APPROACH = 300; // metres. From here the side thrusters do the work

  /* The speed we would like, as { x, y } in the world, to bring our port in front of theirs and then in. It counts on the gentle thrusters near the port to brake. */
  function wanted(sim, L) {
    const s = sim.targetShip, R = s.v.reach + 2, a = sim.jetForce * GENTLE / sim.vessel.mass, side = L.off < 0 ? -1 : 1, off = Math.abs(L.off);
    let out = 0, over = -L.off, slow = false; // how far to go along their port's axis and across it
    if (L.out < 5 && off > 0.6 && !(L.out > 0.4 && off < 1.2)) { if (off < R && L.out < 3) over = side * (R + 3) - L.off; else out = 12 - L.out, over = L.out < 0 ? 0 : over; } // beside or behind: swing round the ship first
    else if (off < Math.max(0.6, Math.min(4, L.out * 0.12))) { out = -L.out; slow = true; }
    else out = clamp(L.out, 6, 14) - L.out;
    const d = len(out, over), v = slow ? clamp(0.25 + 0.07 * L.out, 0.4, 3) : Math.min(0.15 + 0.08 * d, Math.sqrt(a * d), 4);
    const c = Math.cos(L.theirs.angle), n = Math.sin(L.theirs.angle), k = d ? v / d : 0;
    return { x: (out * c - over * n) * k, y: (out * n + over * c) * k, v };
  }

  const home = sim => sim.body.id === HOME && sim.vessel.parts.some(p => p.chute) && sim.vessel.engines().length > 0;
  const short = (name, or, most = 11) => name.length > most ? or : name; // a heading has room for 28 letters, a sentence for 105
  function guide(sim, U) {
    const s = sim.targetShip, v = sim.vessel;
    if (sim.over || !sim.launched || v.landed) return null;
    const none = !v.parts.some(p => p.thrust); // a bare station
    if (sim.docked && !s && !(sim.t - sim.joined > 120 && !none)) return { head: `Docked${short(' at ' + sim.nameOf(v), '', 21)}`, say: 'Hold G to take on fuel, or J to give some. Press C to move the crew, U to undock.' };
    if (none && sim.inOrbit && (!s || s.body !== sim.body || sim.rel(s).d > 2e4)) return { head: `${short(sim.nameOf(v), 'Your ship', 16)} is in orbit`, say: s ? `It has no engine, so ${short(sim.nameOf(s.v), 'your target')} has to come to it. Press V to fly that one.` : freePorts(v).length ? 'It stays here while you launch other rockets to dock with it.' : 'It stays here while you launch other rockets.' };
    if (!s || s.v.landed || s.body !== sim.body) return null;
    const name = short(sim.nameOf(s.v), 'your target'), r = sim.rel(s);
    if (sim.parted === sim.target && !sim.jets && sim.hold !== 'target') return { head: `Free of ${name}`, say: home(sim) ? 'To go home, press 3, let the ship turn, and burn until periapsis is in the air. To dock again, press T.' : 'Fly on when you are clear. To dock again, press T.' };
    if (sim.latch) return { head: 'Contact', say: 'The ports are pulling together.' };
    if (!sim.inOrbit && r.d > 5e3 && !(r.d < 2e4 && r.w < 100)) return null; // matching speeds some way off can leave us on a dipping path: carry on, it is soon mended
    const F = v.engines().reduce((a, e) => a + (e.solid ? 0 : e.thrust), 0), acc = F / v.mass, jets = sim.jetForce > 0, on = sim.throttle > 0 && F > 0;
    const close = (r.wx * r.dx + r.wy * r.dy) / r.d, cross = Math.sqrt(Math.max(0, r.w ** 2 - close ** 2)); // speed towards it, and past it
    const going = d => [['To go', d], [close < -0.05 ? 'Apart' : 'Closing', pace(Math.abs(close))]];
    if (!F && !jets) return r.d < 2e4 ? { head: `Near ${name}`, say: sim.nextStage ? 'You have no working engine. Press Space for the next stage.' : 'There is no fuel left to steer with.' } : null;

    if (r.d < APPROACH && r.w < (sim.jets && sim.hold === 'target' ? 10 : 6) && jets) { // once the pilot is on RCS, a push that lasts a little too long must not send them back to the main engine
      if (on) return { head: 'Engine off', say: 'Press X. The RCS thrusters take over from here.', hot: true };
      const L = sim.lineUp();
      if (!sim.jets) return { head: `Beside ${name}`, say: 'Press T to switch on RCS, your small thrusters. The arrow keys then move the ship.' };
      if (!L) return { head: `Beside ${name}`, say: freePorts(v).length ? 'It has no free port. Press Y to stop beside it.' : 'This ship has no free port, so it cannot dock. Press Y to stop beside it.' };
      if (sim.hold !== 'target') return { head: 'Turn to the port', say: 'Press 6. The ship lines up with the gold port by itself.' };
      const gap = `${L.gap < 100 ? L.gap.toFixed(1) : Math.round(L.gap)} m`;
      if (sim.magnet(true)) return { head: 'Bring the ports together', say: 'Hands off. The ports are drawing together.', now: going(gap) };
      const w = wanted(sim, L), c = Math.cos(L.theirs.angle), n = Math.sin(L.theirs.angle), up = sim.viewUp;
      let dx = w.x - r.wx, dy = w.y - r.wy; const fore = dx * c + dy * n, over = dy * c - dx * n; // how far off the wanted speed we are, along their port's axis and across it
      if (Math.abs(fore) < Math.max(0.1, w.v * 0.3)) { dx = -over * n; dy = over * c; } // close enough along: put the sideways part right, long before it shows
      const sx = dx * Math.sin(up) - dy * Math.cos(up), sy = dx * Math.cos(up) + dy * Math.sin(up);
      const head = L.gap < 25 ? 'Bring the ports together' : 'Move to the port', now = going(gap);
      if (Math.abs(L.tilt) > 0.2) return { head, say: 'Wait while the ship turns.', now };
      const key = Math.abs(sx) > Math.abs(sy) ? [Math.sign(sx), 0] : [0, Math.sign(sy)], same = sim.asked === key + '';
      const react = Math.min(sim.jetForce * sim.jetPower / v.mass * 0.5, w.v * 0.2), least = Math.max(0.08, react); // a pilot lets go half a second or more after we say so
      if (len(sx, sy) < (same ? least : least * 1.75)) { sim.asked = null; return { head, say: 'Good. Hands off, and let it drift.', now }; } // it takes more to ask for a push than to carry on with one, so that the words don't flicker
      sim.asked = key + '';
      const px = key[0] * Math.sin(up) + key[1] * Math.cos(up), py = -key[0] * Math.cos(up) + key[1] * Math.sin(up), along = px * r.wx + py * r.wy, way = SIDE[key]; // our speed that way
      const say = along < -0.1 ? `slow down. You are drifting ${SIDE[key.map(n => -n || 0)]}.` : `move ${way}, ${(px * r.dx + py * r.dy) / r.d > 0.7 ? 'towards the port' : 'in line with the port'}.`;
      return { head, say: `Tap ${ARROW[key]} to ${say}`, now, push: { x: key[0], y: key[1] } };
    }
    if (!jets && r.d < 160 && r.w < 3 && !on) return { head: `Beside ${name}`, say: `${sim.hasPuffers ? 'No fuel is left for the RCS thrusters' : 'This ship has no RCS thrusters'}, so it cannot dock. ${s.v.parts.some(p => p.puff) ? 'Your target has them: press V to fly it here.' : 'Bring a ship that has some.'}` };
    const m = sim.meeting(), left = m ? m.t - sim.t : Infinity, here = r.d < 1.5e4 && r.w < 90 || r.d < APPROACH * 2;
    if (here && !(m && m.dist < r.d * 0.25 && left > 40 && m.dist < 1500 && !on && r.d > 3e3)) {
      if (!F) return { head: `Near ${name}`, say: sim.nextStage ? 'You need the main engine. Press Space for the next stage.' : `Only the RCS thrusters can take you there. Press T, then use the arrow keys.` };
      const best = clamp(r.d / 40, 2, 60), stop = close > 0 ? close * close / (1.8 * acc) + close * 6 : 0;
      const wild = r.w > 90 || (close < 0 && r.w > 1.5) || cross > Math.max(1.5, best * 0.5) || (close > 1.5 && r.d - (jets ? APPROACH * 0.7 : 60) < stop);
      const drift = [['To go', U.dist(r.d)], ['Drift', pace(r.w)]];
      if (sim.hold === 'match' && r.w > 1 || wild) {
        if (sim.hold !== 'match') return { head: 'Match speeds', say: `Press 5 to face against your drift past ${name}.`, now: drift, hot: true };
        return on ? { head: 'Match speeds', say: 'Keep burning. The engine stops by itself when you do.', now: drift } : { head: 'Match speeds', say: 'Once the ship has turned, press Z. The engine stops by itself.', now: drift, hot: true };
      }
      const aim = [['Closing', pace(Math.max(0, close))], ['Aim for', pace(Math.round(best))]];
      if (close < best * (on ? 0.9 : 0.5)) {
        if (sim.hold !== 'target') return { head: `Go to ${name}`, say: 'Press 6 to face it.', now: going(U.dist(r.d)) };
        return on ? { head: `Go to ${name}`, say: 'Burn until you close in at the speed to aim for.', now: aim } : { head: `Go to ${name}`, say: 'Once you face it, press W briefly to close in.', now: aim };
      }
      if (on) return { head: `Go to ${name}`, say: 'Press X. That is fast enough.' };
      return { head: `Closing in on ${name}`, say: 'Let it drift. Wait, or press . to speed up time.', now: going(U.dist(r.d)) };
    }
    if (on && sim.bestPass) return { head: `Burn to meet ${name}`, say: 'Keep burning. The engine stops by itself when the paths meet.' };
    if (m && m.dist < 1.2e4) {
      const burn = acc ? m.speed / acc / 2 + 2 : 30, wait = left - burn;
      if (wait > 45) return { head: `On course for ${name}`, say: 'The two paths meet. Press N to skip ahead.', now: [['Meet in', U.time(left)], ['Within', U.dist(m.dist)]], skip: m.t - burn - 25 };
      if (sim.hold !== 'match') return { head: `Meeting ${name}`, say: 'Press 5 to face against your drift, ready to brake.', now: [['Brake in', U.time(Math.max(0, wait))], ['Drift', pace(m.speed)]] };
      if (wait > 1.5) return { head: 'Ready to brake', say: 'Get ready to press Z.', now: [['Brake in', U.time(wait)], ['Drift', pace(m.speed)]] };
      return on ? { head: 'Match speeds', say: 'Keep burning. The engine stops by itself when you do.' } : { head: 'Brake now', say: 'Press Z. The engine stops by itself when your speeds match.', hot: true };
    }
    if (on) return { head: 'Changing the orbit', say: 'Press X, and the next burn is worked out.' };
    const k = sim.meetPlan();
    if (!k) return { head: `Finding a way to ${name}`, say: sim.path()[0].why === 'loop' ? 'No single burn leads there. A rounder orbit at another height will help.' : 'Get into a closed orbit first.' };
    if (k.wrong) return { head: 'Wrong way round', say: 'Your target circles the other way. Launch again and lean to the other side.', hot: true };
    const time = acc ? Math.abs(k.dv) / acc / 2 : 5, wait = k.t - time - sim.t, way = k.dv > 0 ? ['forward', '2'] : ['back', '3'], face = way[0] === 'back' ? 'backward' : 'forward', due = [['Burn in', U.time(Math.max(0, wait))]];
    if (wait > 45) return { head: `The way to ${name}`, say: 'The burn is at the mark on the map. Press N to skip there.', now: due, skip: sim.t + wait - 25 };
    if (!acc) return { head: `The way to ${name}`, say: 'You need a working engine. Press Space for the next stage.' };
    if (sim.hold !== way[0]) return { head: `Turn to burn ${face}`, say: `Press ${way[1]} to face ${face}.`, now: due };
    if (wait > 1.5) return { head: `Ready to burn ${face}`, say: 'Get ready to press Z. The engine stops by itself.', now: due };
    return { head: `Burn ${face} now`, say: 'Press Z. The engine stops by itself when the paths meet.', hot: true };
  }

  return { guide, wanted, MAGNET, APPROACH, portAt, facePoint, freePorts, isFree, owners, idOf, closest, planBurn, turned, turnPart, NEAR, ALIGN, CATCH };
});
