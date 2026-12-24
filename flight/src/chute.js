/* Parachutes: open ones trailing behind the ship, their fall to the ground after touchdown, and how the ship folds them away again. Reads the sim, never changes it.
   A falling one is cloth: two chains of points from the crown to the hem, one for each side, kept as metres along the ground (s)
   and height (h). The stripes are filled in between, on a grid as coarse as the art. */
const Chutes = (() => {
  'use strict';
  const { clamp, wrap } = Physics, FILL = [[0.3, 'canopy-fill-1'], [0.52, 'canopy-fill-2'], [0.78, 'canopy-fill-3']];
  const flying = new WeakMap(), fallen = new Map(), N = 12, EDGES = [-1, -0.55, 0, 0.55, 1], CUTS = [-1, -0.775, -0.55, -0.275, 0, 0.275, 0.55, 0.775, 1];
  const RGB = ['#1b2238', '#64203a', '#ff9468', '#e2532f', '#a83a34', '#fffaf0', '#f7e6cc', '#e3c3a4'].map(c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))); // ink, seam, then light, middle and shade of each stripe
  const LIES = 3.2, FOLDS = 2, HURRY = 1; // seconds: on the ground before the ship takes it in, how long that takes, and how long when it lifts off
  let owner = null, clock = 0;
  const forget = () => fallen.clear();

  /* ---------- Open, behind the ship ---------- */
  const open = v => v.parts.filter(p => p.chute && p.open > 0).sort((a, b) => a.x - b.x);
  /* How far it leans from straight up. It trails behind the motion, but floats above a ship that hardly moves: it never points at the ground. */
  function lean(sim, v) {
    const up = Math.atan2(v.y, v.x), w = Physics.overLand(sim.body, v), sp = Math.hypot(w.vx, w.vy), off = wrap(Math.atan2(4 * Math.sin(up) - w.vy, 4 * Math.cos(up) - w.vx) - up); // through the air, which turns with the world
    return sp < 30 ? clamp(off, -1.3, 1.3) : off;
  }
  /* The picture follows p.open, but the bundle always takes a moment to come out and the cloth a moment to fill, however fast the numbers change. */
  function trail(sim, v, p, all) {
    const t = sim.t, want = lean(sim, v) + (all.indexOf(p) - (all.length - 1) / 2) * -0.4 * Math.min(1, p.open * 2); // several spread out
    let c = flying.get(p); if (!c || t < c.t) flying.set(p, c = { t, out: p.open > 0.06 ? 1 : 0, full: p.open, lean: want }); // one that was open already, as in a saved flight, just hangs there
    const dt = Math.min(t - c.t, 0.25); c.t = t; c.out = Math.min(1, c.out + dt / 1.1); if (c.out === 1) c.full += clamp(p.open - c.full, -dt, dt / 0.9);
    c.lean += wrap(want - c.lean) * Math.min(1, dt * 5); c.held = c.full < 0.2; c.away = c.out < 0.6 ? 4.2 * (1 - (1 - c.out / 0.6) ** 2) : 0;
    c.id = c.away ? 'canopy-pack' : c.out < 1 ? 'canopy-streamer' : c.held ? 'canopy-bunched-' + (1 + Math.floor(t * 5) % 2) : (FILL.find(f => c.full < f[0]) || [0, 'canopy-open'])[1];
    return c;
  }
  const cords = (ctx, thick, path) => { ctx.lineCap = 'round'; for (const [w, c] of [[2.2, '#1b2238'], [1, '#fff6dc']]) { ctx.strokeStyle = c; ctx.lineWidth = thick * w; ctx.beginPath(); path(); ctx.stroke(); } };
  /* All of a ship's open parachutes, in the ship's own frame: metres, nose up, (0, 0) at its middle. */
  function draw(ctx, sim, v, z) {
    const all = open(v), up = Math.atan2(v.y, v.x);
    for (const p of all) if (!v.landed && !(fallen.get(p) || {}).tied) {
      const c = trail(sim, v, p, all), t = sim.t, k = Math.sqrt(p.chute / 450), { lines, w } = SpaceSprites.sprites[c.id];
      ctx.save(); ctx.translate(p.x - v.cx, v.cy - p.y - p.h / 2); ctx.rotate(v.angle - up - c.lean); ctx.scale(k, k); ctx.rotate(c.held ? 0.035 * Math.sin(t * 9) : 0.025 * Math.sin(t * 1.7));
      cords(ctx, Math.max(0.09, 1.6 / (z * k)), () => { for (const [x, y] of lines) { ctx.moveTo(0, 0); ctx.lineTo(x, y - c.away); } }); // never too thin to see
      Art.draw(ctx, c.id, 0, -c.away, w, z * k); ctx.restore();
    }
  }

  /* ---------- Falling, and lying on the ground ---------- */
  /* Cloth in the shape and place of the picture shown last. at: where the lines meet the ship. */
  function drop(p, c, at, side, n) {
    const { lines, viewBox } = SpaceSprites.sprites[c.id], k = Math.sqrt(p.chute / 450), hem = Math.abs(lines[lines.length - 1][0]) / 0.97, foot = -lines[0][1] - 0.03 + c.away, long = (viewBox[3] - 15) / 100;
    const turn = c.lean, spot = (x, y) => { const s = x * k * Math.cos(turn) - y * k * Math.sin(turn), h = x * k * Math.sin(turn) + y * k * Math.cos(turn); return { s: at[0] + s, h: at[1] + h, vs: 0, vh: 0 }; };
    const half = t => hem * (t < 0.94 ? Math.sqrt(1 - (1 - t / 0.94) ** 2) : 1), chain = e => Array.from({ length: N + 1 }, (_, j) => { const t = (j / N) ** 1.5; return Object.assign(spot(e * half(t), foot + long * (1 - t)), { t }); });
    const cloth = { k, side, n, age: 0, tied: true, air: 0, fold: 0, floor: new Map(), at, chains: [chain(-1), chain(1)] }; cloth.chains[1][0] = cloth.chains[0][0]; // one crown
    cloth.seg = cloth.chains[0].map((q, j, l) => j ? Math.hypot(q.s - l[j - 1].s, q.h - l[j - 1].h) : 0); cloth.wide = cloth.chains[0].map((q, j) => Math.hypot(q.s - cloth.chains[1][j].s, q.h - cloth.chains[1][j].h));
    cloth.line = Math.hypot(hem, foot) * k; return cloth;
  }
  function pull(a, b, most, least, wa = 0.5, wb = 0.5) { // keep two points between least and most apart
    const x = b.s - a.s, y = b.h - a.h, d = Math.hypot(x, y) || 1e-6, to = clamp(d, least, most); if (to === d) return;
    const f = (d - to) / d; a.s += x * f * wa; a.h += y * f * wa; b.s -= x * f * wb; b.h -= y * f * wb;
  }
  /* Taking it in: the lines get shorter and the cloth gathers, until nothing is left outside the ship. */
  function gather(c, dt, hurry) {
    if (!c.full) c.full = { seg: c.seg, wide: c.wide, line: c.line };
    c.fold = Math.min(1, c.fold + dt / (hurry ? HURRY : FOLDS)); const f = c.fold, slim = 1 - 0.8 * f * (2 - f);
    c.seg = c.full.seg.map(n => n * slim); c.wide = c.full.wide.map(n => n * (1 - 0.7 * f * (2 - f))); c.line = c.full.line * (1 - f * f * (3 - 2 * f)); c.roll = Math.min(0.42, f); // a roll with some body to it, never a flat line
  }
  function step(c, dt, body) {
    const ground = s => { const i = Math.floor(s * 2), at = j => { let h = c.floor.get(j); if (h === undefined) c.floor.set(j, h = Physics.heightAt(body, Math.PI / 2 - j / 2 / body.radius)); return h; }, f = s * 2 - i; return at(i) * (1 - f) + at(i + 1) * f; };
    c.age += dt; const [L, R] = c.chains, air = clamp(1 - c.age / 1.1, 0, 1), over = c.side > 0 ? L : R, all = [...L, ...R.slice(1)], breeze = (1.5 + 0.5 * Math.sin(c.age * 2.3 + c.n)) * c.side * Math.min(1, c.age * 2);
    for (const q of all) {
      const low = q.lies ? 0 : 1; q.s0 = q.s; q.h0 = q.h; // the air goes out, and the wind takes the crown first
      q.vs += (breeze * (0.8 + 2.4 * (1 - q.t)) * low - q.vs) * Math.min(1, dt * (low ? 2.2 : 9)); q.vh += (-(1.2 + 2.6 * (1 - air) + 0.5 * Math.sin(q.t * 9 + c.n)) - q.vh) * Math.min(1, dt * 3);
      q.s += q.vs * dt; q.h += q.vh * dt;
    }
    for (let i = 0; i < 6; i++) {
      for (const l of c.chains) for (let j = 1; j <= N; j++) pull(l[j - 1], l[j], c.seg[j], c.seg[j] * 0.8);
      for (let j = 1; j <= N; j++) pull(L[j], R[j], c.wide[j], c.wide[j] * Math.max(air * 0.96, c.roll || 0));
      if (c.tied) for (const l of c.chains) pull({ s: c.at[0], h: c.at[1] }, l[N], c.line, 0, 0, 1);
      for (const l of c.chains) for (const q of l) { // the upper side lies on what air is left under it
        const least = ground(q.s) + 0.06 + (l === over ? c.k * (1 - 0.6 * c.fold) * (0.15 + 0.8 * Math.sin(Math.PI * Math.min(1, q.t + 0.12)) * (0.72 + 0.2 * Math.sin(q.t * 17 + c.n) + 0.08 * Math.sin(clock * 2.6 - q.t * 8))) : 0);
        q.lies = q.h <= least + 0.02; if (q.h < least) q.h = least;
      }
    }
    for (const q of all) { q.vs = clamp((q.s - q.s0) / dt, -8, 8); q.vh = clamp((q.h - q.h0) / dt, -8, 8); }
  }

  /* Once for each picture. along: metres right of the launch pad. */
  function update(sim, dt, along) {
    if (owner !== sim) { owner = sim; forget(); } const body = sim.body, dtSim = Math.min(dt * sim.rate, 0.25); clock += Math.min(dt, 0.1);
    const su = Math.sin(sim.up), cu = Math.cos(sim.up), here = new Set();
    for (const v of [sim.vessel, ...sim.debris]) {
      const all = open(v);
      for (const p of v.parts) if (p.chute) {
        const o = v.offset(p.x, p.y + p.h / 2), dx = v.x + o.x - sim.vessel.x, dy = v.y + o.y - sim.vessel.y, at = [along + dx * su - dy * cu, sim.alt + dx * cu + dy * su]; let c = fallen.get(p); here.add(p);
        if (!c && v.touching && p.open > 0.05 && flying.get(p)) {
          const i = all.indexOf(p), mid = i - (all.length - 1) / 2, w = Physics.overLand(body, v), drift = (w.vx * su - w.vy * cu) || 1, slope = Physics.heightAt(body, Math.PI / 2 - (at[0] + 4) / body.radius) - Physics.heightAt(body, Math.PI / 2 - (at[0] - 4) / body.radius);
          fallen.set(p, c = drop(p, flying.get(p), at, Math.abs(mid) > 0.1 ? Math.sign(mid) : Math.abs(slope) > 0.8 ? -Math.sign(slope) : Math.sign(drift), i * 1.9 + 1)); // several go both ways, one goes downhill or with its drift
        }
        if (!c || !c.tied) continue;
        c.at = at; c.air = v.touching || v.landed ? 0 : c.air + dtSim;
        if (c.air > 2 && p.open > 0.05) { fallen.delete(p); flying.delete(p); } // up in the air again, and falling
        else if (v.landed && c.age > LIES || c.air > 0.3 && v.drive > 0 || c.fold) { gather(c, dtSim, !v.landed); if (c.fold === 1) { fallen.delete(p); flying.delete(p); } } // folded, ready for the next fall
      }
    }
    for (const [p, c] of fallen) {
      if (!here.has(p)) c.tied = false; if (Math.abs(c.at[0] - along) > 3000 || body !== sim.body) { fallen.delete(p); continue; }
      for (let left = dtSim; left > 1e-4; left -= 1 / 60) step(c, Math.min(left, 1 / 60), body);
    }
  }

  /* The cloth as a small picture, one pixel for each of the art's: [canvas, s of its left, h of its top, size of a pixel]. */
  function picture(c) {
    const [L, R] = c.chains, px = 0.05 * c.k, all = [...L, ...R]; let s0 = Infinity, s1 = -Infinity, h0 = Infinity, h1 = -Infinity;
    for (const q of all) { s0 = Math.min(s0, q.s); s1 = Math.max(s1, q.s); h0 = Math.min(h0, q.h); h1 = Math.max(h1, q.h); }
    s0 = Math.floor(s0 / px) - 2; h1 = Math.ceil(h1 / px) + 2; const W = Math.min(600, Math.ceil(s1 / px) - s0 + 3), H = Math.min(600, h1 - Math.floor(h0 / px) + 3), cell = new Uint8Array(W * H);
    const bow = u => { const i = EDGES.findIndex((e, n) => n && u <= e) - 1; return Math.sin(Math.PI * (u - EDGES[i]) / (EDGES[i + 1] - EDGES[i])); };
    const node = (u, j) => { let a = L[j], b = R[j], f = (1 + u) / 2, s = a.s + (b.s - a.s) * f, h = a.h + (b.h - a.h) * f; if (j === N) { const q = 0.6 * bow(u), a1 = L[N - 1], b1 = R[N - 1]; s += (a1.s + (b1.s - a1.s) * f - s) * q; h += (a1.h + (b1.h - a1.h) * f - h) * q; } return [s / px - s0, h1 - h / px]; };
    const fill = (a, b, d, u, panel) => {
      const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], d[0]))), x1 = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], d[0]))), y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], d[1]))), y1 = Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], d[1])));
      const side = (p, q, x, y) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]), way = Math.sign(side(a, b, d[0], d[1])); if (!way) return;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (side(a, b, x, y) * way >= -0.4 && side(b, d, x, y) * way >= -0.4 && side(d, a, x, y) * way >= -0.4) cell[y * W + x] = 2 + (panel % 2) * 3 + (u < -0.55 ? 1 : u < -0.2 ? (x + y) % 2 : u < 0.4 ? 1 : (x + y) % 2 ? 2 : 1) + (panel > 1 ? 8 : 0);
    };
    for (let i = 0; i < 8; i++) for (let j = 0; j < N; j++) {
      const u = (CUTS[i] + CUTS[i + 1]) / 2, a = node(CUTS[i], j), b = node(CUTS[i + 1], j), d = node(CUTS[i + 1], j + 1), e = node(CUTS[i], j + 1), panel = i >> 1; fill(a, b, d, u, panel); fill(a, d, e, u, panel);
    }
    const can = c.can || (c.can = document.createElement('canvas')); can.width = W; can.height = H; const g = can.getContext('2d'), img = g.createImageData(W, H), look = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : cell[y * W + x]);
    const stripe = n => (n ? ((n & 7) >= 5 ? 1 : 0) + (n & 8 ? 2 : 0) + 1 : 0);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const n = look(x, y); let col = -1;
      if (n) col = look(x + 1, y) && stripe(look(x + 1, y)) !== stripe(n) || look(x, y + 1) && stripe(look(x, y + 1)) !== stripe(n) ? 1 : n & 7; else if (look(x - 1, y) || look(x + 1, y) || look(x, y - 1) || look(x, y + 1)) col = 0;
      if (col >= 0) img.data.set([...RGB[col], 255], (y * W + x) * 4);
    }
    g.putImageData(img, 0, 0); return [can, s0 * px, h1 * px, px];
  }
  /* Behind the ship. put(s, h): a place on the screen. */
  function ground(ctx, z, put) {
    if (z < 1) return;
    for (const c of fallen.values()) {
      const [L, R] = c.chains, [can, s, h, px] = picture(c), [x, y] = put(s - px / 2, h + px / 2), a = put(...c.at);
      if (c.tied) cords(ctx, Math.max(0.09 * z, 1.6), () => { for (const f of [0, 0.5, 1]) { const q = put(L[N].s + (R[N].s - L[N].s) * f, L[N].h + (R[N].h - L[N].h) * f), slack = clamp(c.line - Math.hypot(q[0] - a[0], q[1] - a[1]) / z, 0, 1.2) * 0.8 * z; ctx.moveTo(...a); ctx.quadraticCurveTo((a[0] + q[0]) / 2, Math.min((a[1] + q[1]) / 2 + slack, Math.max(a[1], q[1])), ...q); } });
      ctx.imageSmoothingEnabled = px * z * devicePixelRatio < 0.9; ctx.drawImage(can, x, y, can.width * px * z, can.height * px * z);
    }
  }
  /* How open the widest of a ship's parachutes looks, from 0 to 1, for the camera: a falling one counts until it lies down. */
  const shown = v => v.parts.reduce((m, p) => { const c = p.chute && fallen.get(p); return Math.max(m, c && c.tied ? clamp(3.6 - c.age, 0, 1) : p.chute ? p.open : 0); }, 0);
  /* One of the ship's parachutes is still outside after a landing, and on its way back in. */
  const down = v => v.parts.some(p => p.chute && (fallen.get(p) || {}).tied);
  return { down, draw, update, ground, shown, forget, lying: () => fallen.size > 0 };
})();
