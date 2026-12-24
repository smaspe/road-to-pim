/* Regions on the screen: the name of the land below, the ground ahead of a landing seen from the side, the list to
   choose a region from, and the rims of the worlds on the map. Reads the sim, never changes it. */
const LandView = (() => {
  'use strict';
  const { clamp, wrap, LEVEL, STEEP } = Physics, $ = id => document.getElementById(id), GOLD = '#ffb02e', PAPER = '#fbf6ea', NIGHT = '#11181f', DEG = Math.PI / 180, TAU = Math.PI * 2;
  const set = (id, s) => { const e = $(id); if (e.textContent !== s) e.textContent = s; }, show = (id, on) => { if ($(id).hidden === !!on) $(id).hidden = !on; };
  const middle = r => Math.PI / 2 - (r.from + (((r.to - r.from) % 360 + 360) % 360 || 360) / 2) * DEG; // the place in the middle of a region, as an angle

  /* The land the ship is over, in the corner of the view. */
  function place(sim, hidden) {
    const r = !hidden && !sim.over && sim.rate < 60 && sim.alt < sim.body.radius && sim.region; show('place', r); if (!r) return;
    if (sim.body === Physics.planet && sim.above < 600 && Math.abs(Physics.wrap(sim.place - Math.PI / 2)) * sim.body.radius < 80) { set('placename', Ground.CENTRE); set('placehow', sim.body.name); return; } // at the launch pad
    set('placename', r.name); set('placehow', sim.vessel.landed ? sim.body.name : Landing.EASE[r.hard]);
  }

  /* Where the ship comes down if it brakes in time, or by parachute: a place on the land as an angle, or null. Worked out a few times a second. */
  let spotOf = null, spotAt = -1, spot = null, due = 0; // due: when it gets there
  function down(sim) {
    if (sim === spotOf && Math.abs(performance.now() - spotAt) < 250) return spot; spotOf = sim; spotAt = performance.now(); const p = !sim.vessel.landed && !sim.over && sim.launched && sim.path()[0];
    spot = p && p.body.land && p.orbit.peri < p.body.radius + p.body.peak && (p.orbit.apo > Physics.clearOf(p.body) || sim.climbRate < 0) ? sim.spot ?? Landing.where(sim) : null; if (spot !== null) due = Landing.when(sim) ?? sim.t; return spot;
  }

  /* ---------- The ground ahead ---------- */
  const canvas = $('aheadview'), c = canvas.getContext('2d'), W = 214, H = 112;
  let on = false, wide = 0, high = 0, from = 0;
  /* coming: what the landing gauge shows, with the place on the land where the ship comes down. */
  function ahead(sim, coming, dt) {
    const b = sim.body, R = b.radius, v = sim.vessel, end = !coming || !b.land || v.landed || coming.angle === undefined ? null : sim.burning() && sim.spot === null ? coming.angle : down(sim);
    const here = sim.place, dist = end === null ? 0 : wrap(here - end) * R, far = Math.abs(dist), was = on; on = end !== null && far > (on ? 60 : 120) && far < R; show('ahead', on); if (!on) return;
    // The view reaches from behind the ship to beyond the landing place, and as high as the ship or the mountains between
    const way = Math.sign(dist) || 1, past = coming.stop === undefined && coming.angle !== undefined ? way * wrap(here - coming.angle) * R : 0, reach = clamp(past, far, far * 2.5), span = reach * 1.3 + 60, start = -way * (reach * 0.13 + 30), N = 107, h = i => Physics.heightAt(b, here - (start + way * span * i / N) / R), land = Array.from({ length: N + 1 }, (_, i) => h(i));
    const low = Math.min(...land), top = Math.max(sim.alt, ...land), k = was ? Math.min(1, dt * 4) : 1; wide += (span - wide) * k; high += (Math.max(top - low, span * 0.12) * 1.12 - high) * k; from += (low - from) * k;
    const pix = devicePixelRatio; if (canvas.width !== Math.round(W * pix)) { canvas.width = Math.round(W * pix); canvas.height = Math.round(H * pix); }
    const floor = H - 12, X = d => W / 2 + way * ((d - start) * way / wide - 0.5) * W, Y = m => floor - (m - from) / high * (floor - 8); // d: metres to the right of the ship
    c.setTransform(pix, 0, 0, pix, 0, 0); c.fillStyle = Scene.sky(b, here, sim.t); c.fillRect(0, 0, W, H);
    const step = 2, half = Math.max(sim.stance, wide / W);
    for (let x = 0; x < W; x += step) { // ground too steep to land on is red on top
      const d = start + way * ((way > 0 ? x : W - x) / W) * wide, a = here - d / R, y = Math.round(Y(Physics.heightAt(b, a)) / step) * step, l = Ground.look(b, a), t = Physics.tiltAt(b, a, half);
      c.fillStyle = l.ground; c.fillRect(x, y, step, H - y); c.fillStyle = t > STEEP ? '#e2492f' : t > LEVEL ? GOLD : '#7fd08a'; c.fillRect(x, y, step, 4);
    }
    const path = !v.landed && sim.path()[0]; if (path && !Physics.thick(b)) { // the way down if nothing is done
      c.strokeStyle = PAPER; c.lineWidth = 1.5; c.setLineDash([2, 4]); c.beginPath(); const o = path.orbit, t1 = Math.min(path.t1, sim.t + (coming.t || 0) * 1.5 + 5);
      for (let i = 0; i <= 40; i++) { const t = sim.t + (t1 - sim.t) * i / 40, s = o.state(t), r = Math.hypot(s.x, s.y); c.lineTo(X(wrap(here - Physics.placeOf(b, s.x, s.y, t)) * R), Y(r - R)); } c.stroke(); c.setLineDash([]);
    }
    const x = X(dist), y = Y(Physics.heightAt(b, end)); c.fillStyle = PAPER; c.strokeStyle = NIGHT; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y - 1); c.lineTo(x - 6, y - 12); c.lineTo(x + 6, y - 12); c.closePath(); c.stroke(); c.fill();
    const sx = X(0), sy = clamp(Y(sim.alt), 9, H); c.save(); c.translate(sx, sy); c.rotate(sim.up - v.angle); c.fillStyle = GOLD; c.beginPath(); c.moveTo(0, -8); c.lineTo(5, 6); c.lineTo(-5, 6); c.closePath(); c.stroke(); c.fill(); c.restore();
    const r = Physics.regionAt(b, end), tilt = Physics.tiltAt(b, end, sim.stance); set('aheadwords', r.name); set('aheadfar', `Landing place, ${Units.dist(far)} ahead`); set('aheadhow', tilt > STEEP ? 'Steep there' : tilt > LEVEL ? 'Sloping there' : 'Level there'); $('ahead').className = tilt > STEEP ? 'bad' : tilt > LEVEL ? 'warn' : 'good';
  }

  /* ---------- Choosing a region ---------- */
  /* Fills the list for the world the ship is going to. pick(id) is called with a region's id, or null for any easy one. */
  function chooser(box, sim, pick) {
    const b = Physics.bodies[sim.goal]; box.textContent = ''; box.hidden = !b.regions.length; if (box.hidden) return;
    const head = document.createElement('h2'); head.textContent = `Where on ${b.name}`; box.append(head);
    if (Physics.thick(b) && !(sim.body === b && sim.inOrbit)) { const p = document.createElement('p'); p.textContent = `You can choose once you are in orbit round ${b.name}.`; return box.append(p); } // on the way in from another world the path decides
    const row = (id, name, how, look) => {
      const e = document.createElement('button'), s = document.createElement('i'), n = document.createElement('b'), h = document.createElement('small'), want = b.regions.some(r => r.id === sim.aim) ? sim.aim : null;
      e.type = 'button'; e.id = 'region-' + (id || 'any'); e.setAttribute('aria-pressed', want === id); n.textContent = name; h.textContent = how; if (look) s.style.background = `linear-gradient(${look.edge} 5px,${look.ground} 5px 13px,${look.deep} 13px)`; e.append(s, n, h); e.onclick = () => pick(id); box.append(e);
    };
    row(null, 'Anywhere easy', '', null); for (const r of b.regions) row(r.id, r.name, Landing.EASE[r.hard], Ground.look(b, middle(r)));
  }

  /* ---------- On the map ---------- */
  /* From this many pixels on, the world's picture would be nothing but large squares, so the map shows it cut open. Crumb's picture is no ball, though its ground is. */
  const near = b => b.land ? b.id === 'crumb' ? 200 : 1000 : 4500, PIXELS = 125; // so many squares go across a world's picture
  /* The height and colours of the ground in steps as wide as one square, kept from one picture to the next. */
  const kept = new Map();
  function outline(b, cell) {
    let o = kept.get(b); if (!o || o.cell !== cell || o.list.size > 3e4) kept.set(b, o = { cell, list: new Map() }); const { list } = o, step = cell / b.radius;
    return a => { const i = Math.round(a / step); let g = list.get(i); if (!g) list.set(i, g = { h: Physics.heightAt(b, i * step), look: Ground.look(b, i * step) }); return g; };
  }
  /* The real outline of a world, coloured by region and built from squares, turned as the world is at time t: the same ones as its picture has, or small ones once it is cut open.
     x, y: its middle on the screen; k: pixels per metre; tilt: how far the picture is turned, when the top is not up on the map. */
  function rim(ctx, b, x, y, k, W, H, t, tilt = 0) {
    const R = b.radius, r = R * k, open = r >= near(b); if (!b.land || r < 60 || b.id === 'crumb' && !open) return;
    const cell = open ? 2 ** Math.round(Math.log2(4 / k)) : 2 * R / PIXELS, c = cell * k, mid = open ? 0 : 0.5; // cell: metres, c: pixels. The picture has a square in its very middle
    const thick = open ? 24 / k : Math.max(1.5 * cell, 6 / k), inner = Math.max(0, R - thick), outer = R + b.peak, dot = devicePixelRatio, X = i => Math.round((x + (i - mid) * c) * dot) / dot, Y = j => Math.round((y + (j - mid) * c) * dot) / dot; // whole dots of the screen, so that no gaps show
    if (open) { ctx.fillStyle = Ground.LAND[b.id].deep; ctx.beginPath(); ctx.arc(x, y, inner * k + 2 * c, 0, 7); ctx.fill(); ctx.globalAlpha = 0.45; ctx.fillStyle = NIGHT; ctx.fill(); ctx.globalAlpha = 1; } // the dark inside
    const most = Math.ceil(outer / cell) + 1, i0 = Math.max(-most, Math.floor(-x / c)), i1 = Math.min(most, Math.ceil((W - x) / c)), j1 = Math.min(most, Math.ceil((H - y) / c)), low = inner * inner, high = outer * outer, ground = outline(b, cell), turn = Physics.turnOf(b, t);
    for (let j = Math.max(-most, Math.floor(-y / c)); j <= j1; j++) {
      const v = (j + 0.5 - mid) * cell; if (Math.abs(v) > outer) continue; const out = Math.sqrt(high - v * v) / cell + 1, hole = Math.abs(v) < inner ? Math.sqrt(low - v * v) / cell - 1 : 0;
      let from = 0, colour = null; const end = i => { if (colour) { ctx.fillStyle = colour; ctx.fillRect(X(from), Y(j), X(i) - X(from), Y(j + 1) - Y(j)); } colour = null; };
      for (let i = Math.max(i0, Math.floor(-out)), last = Math.min(i1, Math.ceil(out)); i <= last; i++) {
        if (Math.abs(i) < hole) { end(i); i = Math.max(i, Math.ceil(hole) - 1); continue; } // nothing to draw in the middle
        const u = (i + 0.5 - mid) * cell, d = Math.sqrt(u * u + v * v); let now = null;
        if (d >= inner && d <= outer) { const g = ground(Physics.wrap(Math.atan2(-v, u) + tilt - turn)), l = g.look, deep = R + g.h - d; if (deep >= 0) now = open && deep < 1.2 * cell ? l.edge : open && deep > 14 / k ? l.deep : l.ground; }
        if (now !== colour) { end(i); colour = now; from = i; }
      }
      end(Math.min(i1, Math.ceil(out)) + 1);
    }
    if (b.up) { const a = tilt - Physics.sunFrom(b, t), lid = (outer + cell) * k, side = (r0, w, dark) => { ctx.globalAlpha = dark; ctx.beginPath(); ctx.arc(x, y, r0, a + Math.PI / 2 + w, a - Math.PI / 2 - w); ctx.arc(x, y, Math.max(0, (inner - cell) * k), a - Math.PI / 2 - w, a + Math.PI / 2 + w, true); ctx.fill(); }; ctx.fillStyle = NIGHT; side(lid, 0.05, 0.3); side(lid, -0.05, 0.35); ctx.globalAlpha = 1; } // the half that has night
  }
  /* Names round the world, and the region the pilot wants marked in gold. */
  function names(ctx, sim, b, x, y, k, label) {
    const r = b.radius * k; if (!b.land || r < 90 || r > 4500) return; const want = b.id === sim.goal || b === sim.body ? b.regions.find(q => q.id === sim.aim) : null;
    const turn = Physics.turnOf(b, sim.t); if (want) { const a = middle(want) + turn, w = (((want.to - want.from) % 360 + 360) % 360 || 360) / 2 * DEG; ctx.strokeStyle = GOLD; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(x, y, r + b.peak * k + 6, -a - w, -a + w); ctx.stroke(); }
    if (r > 130) for (const q of b.regions) { const a = middle(q) + turn, far = r + b.peak * k + 10; label(x + Math.cos(a) * far, y - Math.sin(a) * far, q.name, Math.cos(a) < 0 ? -1 : 1); }
  }
  /* Where the ship comes down. The land turns while it falls, so the mark stands where that place will be by then, on the path, with dots from where it is now. */
  function mark(ctx, sim, x, y, k, label) {
    const at = down(sim); if (at === null || !Number.isFinite(at)) return; const b = sim.body, r = Physics.regionAt(b, at), a = at + Physics.turnOf(b, due), now = at + Physics.turnOf(b, sim.t), h = (b.radius + Physics.heightAt(b, at)) * k, px = x + Math.cos(a) * h, py = y - Math.sin(a) * h;
    const out = (b.radius + b.peak) * k + 5; if ((now - a) * out * Math.sign(-b.spin) > 24) { ctx.save(); ctx.strokeStyle = PAPER; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.setLineDash([0.1, 7]); ctx.beginPath(); ctx.arc(x, y, out, -now, -a, b.spin > 0); ctx.stroke(); ctx.restore(); }
    ctx.save(); ctx.translate(px, py); ctx.rotate(Math.PI / 2 - a); ctx.fillStyle = PAPER; ctx.strokeStyle = NIGHT; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-7, -13); ctx.lineTo(7, -13); ctx.closePath(); ctx.stroke(); ctx.fill(); ctx.restore();
    label(px + Math.cos(a) * 14, py - Math.sin(a) * 14, `Down in ${r.name}`, Math.cos(a) < 0 ? -1 : 1);
  }
  return { near, place, ahead, chooser, rim, names, mark, down };
})();
