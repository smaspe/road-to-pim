/* The map: the worlds and the path ahead. Reads the sim, never changes it. */
const MapView = (() => {
  'use strict';
  const { planet, sun, bodies, bodyState } = Physics, TAU = Math.PI * 2;
  const LOOK = { sun: 'star-sun', osta: 'planet-home', pim: 'planet-moon', rusk: 'planet-rust', crumb: 'planet-crumb', orla: 'planet-gas', sleet: 'planet-ice' };
  const share = id => (SpaceSprites.sprites[id] || {}).radius || 0.5; // a world's radius as a share of its picture's width
  let spot = null, mouse = [-99, -99], zoom = 1, least = 0.02, focus = 0, scale = 0, seen = [];
  let pan = [0, 0], per = 1; // how far the pilot has dragged the middle, in metres; metres in a pixel
  const COLOURS = ['#ffb02e', '#7fe0d4', '#ff8f6b', '#c9a7ff'], TEXT = '#f6efe0', PALE = 'rgba(246,239,224,.28)', EDGE = 'rgba(127,224,212,.35)', PLAN = '#ff7a5c'; // PLAN: the path after a burn that is still to come

  const REACH = 1.5 * Math.max(...sun.kids.map(b => b.dist));
  /* Where a world is, seen from the sun. */
  function place(b, t) { let x = 0, y = 0; for (; b.up; b = b.up) { const m = bodyState(b, t); x += m.x; y += m.y; } return { x, y }; }
  /* What F steps through: the ship, the worlds close by, the whole system, and where the pilot is going. */
  function views(sim) {
    const b = sim.body, home = Guide.planetOf(b), goal = bodies[sim.goal], list = ['ship'];
    const add = w => { if (w && !list.includes(w)) list.push(w); };
    if (b !== sun) { add(home); if (b !== home) add(b); else if (goal && goal.up === home) add(goal); } add(sun); add(goal);
    return list;
  }

  function draw(ctx, W, H, sim, dt) {
    const v = sim.vessel, t = sim.t, body = sim.body, path = sim.over || v.landed ? [] : sim.path(), here = place(body, t), tip = sim.tip || {}, own = sim.over || v.landed ? null : PlanView.seen, plan = own || PlanView.guides(sim);
    ctx.fillStyle = SpaceSprites.world.space.high; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,246,224,.5)'; for (let i = 0; i < 130; i++) { const r = Math.sin(i * 127.1) * 43758.5, q = Math.sin(i * 311.7) * 24634.6; ctx.fillRect((r - Math.floor(r)) * W, (q - Math.floor(q)) * H, 1.4, 1.4); }

    // What to show, and how much of it
    const list = views(sim), view = list[focus % list.length], mine = view === 'ship', on = mine ? body : view;
    const middle0 = mine ? { x: here.x + v.x, y: here.y + v.y } : place(on, t), centre = { x: middle0.x + pan[0], y: middle0.y + pan[1] }, o = path[0] && path[0].orbit;
    const farKid = b => b.kids.reduce((m, k) => Math.max(m, k.dist), 0);
    let want;
    if (on === sun && !mine) want = Math.max(planet.dist, body === sun ? 0 : Guide.planetOf(body).dist, planet.dist && bodies[sim.goal] ? Guide.planetOf(bodies[sim.goal]).dist : 0, bodies.rusk.dist, o && body === sun && isFinite(o.apo) ? Math.min(o.apo, 6e9) : 0) * 1.12;
    else if (on === body) { // the ship's own orbit
      const most = body === sun ? 6e9 : body.up === sun ? Math.max(farKid(body) * 1.25, 5e6) : body.soi;
      // Seen from the ship the far side of the orbit is a whole orbit's length away, wherever the ship is on it
      const far = o ? Math.min(isFinite(o.apo) ? o.apo + (mine ? Math.max(o.peri, 0) : 0) : most, most * (mine ? 1.6 : 1)) : 0;
      if (mine && o && !isFinite(o.apo)) want = Math.hypot(v.x, v.y) * 1.5; // passing by: keep the world itself in view
      want = Math.max(want || 0, on.radius * (mine ? 1.6 : 1.5), far * 1.1);
      if (!mine && o && o.apo > farKid(on) * 0.35) want = Math.max(want, farKid(on) * 1.2);
      if (own && mine && own.body === body) { const far = own.path[0].orbit.apo; want = Math.max(want, Math.min(want * 2.5, ((isFinite(far) ? far : 9e12) + Math.max(o.peri, 0)) * 1.1)); } // room for the planned path, but not so much that the mark is lost
    } else want = on.kids.length ? farKid(on) * 1.2 : on.radius * 3.2;
    const goal = Math.min(W, H) / 2 / want;
    scale = scale ? scale * (goal / scale) ** Math.min(1, dt * 5) : goal;
    const k = scale * zoom, cx = W / 2, cy = H / 2, reach = Math.hypot(W, H) / 2, at = (x, y) => [cx + (x - centre.x) * k, cy - (y - centre.y) * k];
    spot = p => at(p.x + here.x, p.y + here.y); per = 1 / k; least = Math.min(0.02, Math.min(W, H) / 2 / REACH / scale); // far enough out for every planet
    /* A circle, or only the piece of it on screen when it is far larger than the screen. */
    const ring = (p, r, style, w, dash) => {
      const [a, b] = at(p.x, p.y), R = r * k, away = Math.hypot(a - cx, b - cy); if (Math.abs(away - R) > reach && away + reach < R || away > R + reach) return;
      ctx.strokeStyle = style; ctx.lineWidth = w; ctx.setLineDash(dash || []); ctx.beginPath();
      if (R < 4000) ctx.arc(a, b, R, 0, TAU);
      else { const mid = Math.atan2(cy - b, cx - a), span = Math.min(Math.PI, 1.6 * reach / R); for (let i = 0; i <= 80; i++) { const q = mid + span * (i / 40 - 1); ctx.lineTo(a + Math.cos(q) * R, b + Math.sin(q) * R); } }
      ctx.stroke(); ctx.setLineDash([]);
    };
    const used = []; // label rows already taken, so names never sit on each other
    ctx.font = '500 14px Rubik, sans-serif'; ctx.textBaseline = 'middle';
    const panels = ['meet', 'side'].map(id => document.getElementById(id).getBoundingClientRect()).filter(b => b.width && b.left > W / 2), edge = y => panels.reduce((m, b) => y < b.bottom + 10 && y > b.top - 10 ? Math.min(m, b.left) : m, W); // names stay clear of the panels over the map
    const card = !document.getElementById('plan').hidden && document.getElementById('plan').getBoundingClientRect();
    const label = (x, y, text, side = 1) => {
      if (x < -40 || x > W + 40 || y < -20 || y > H + 20) return;
      const w = ctx.measureText(text).width + 8; if (x + 14 + w > edge(y) && side > 0) side = -1; else if (x - 14 - w < (card && y > card.top - 10 && y < card.bottom + 10 ? card.right : 0) && side < 0) side = 1;
      const l = side > 0 ? x + 14 : x - 14 - w;
      while (used.some(u => l < u[0] + u[1] && u[0] < l + w && Math.abs(u[2] - y) < 18)) y += 6;
      used.push([l, w, y]); ctx.globalAlpha = 0.72; ctx.fillStyle = SpaceSprites.world.space.high; ctx.fillRect(l - 4, y - 10, w, 20); ctx.globalAlpha = 1; // readable over a planet too
      ctx.textAlign = side > 0 ? 'left' : 'right'; ctx.lineWidth = 4; ctx.strokeStyle = SpaceSprites.world.space.high; ctx.strokeText(text, x + side * 14, y); ctx.fillStyle = TEXT; ctx.fillText(text, x + side * 14, y);
    };

    // Rings: where each world travels, and how far its pull reaches
    const worlds = Object.values(bodies).map(b => ({ b, p: place(b, t), shown: !b.up || b.dist * k > 16 }));
    for (const { b, p, shown } of worlds) if (b.up && shown) {
      ring(place(b.up, t), b.dist, PALE, 1.5); const s = b.soi * k; if (s > 9) ring(p, b.soi, EDGE, 1.5, [3, 6]);
    }
    for (const { b, p } of worlds) if (b.atmo && b.radius * k > 3) { const [a, c] = at(p.x, p.y); if (b.radius * k < 2e4) { ctx.fillStyle = { osta: 'rgba(112,190,222,.25)', orla: 'rgba(251,230,180,.25)' }[b.id] || 'rgba(240,160,120,.22)'; ctx.beginPath(); ctx.arc(a, c, (b.radius + b.atmo.top) * k, 0, 7); ctx.fill(); } }

    // Paths go under the planets, so the part below ground is hidden. A world ahead is drawn where it will be on arrival.
    const marks = [], track = [];
    const ghosts = [], aim = bodies[sim.goal] && Guide.planetOf(bodies[sim.goal]); let past = false, off; // past: what happens after swinging by the goal, which is only a hint
    const trace = (planned, list) => { off = new Map(); past = false; const from = list[0]; for (let b = from ? from.body : null; b; b = b.up) off.set(b, planned && b !== body && !within(body, b) ? place(b, from.t0) : place(b, t)); list.forEach((p, i) => stretch(p, i, planned)); };
    const stretch = (p, i, planned) => {
      if (!off.has(p.body)) { const up = off.get(p.body.up) || place(p.body.up, p.t0), m = bodyState(p.body, p.t0); off.set(p.body, { x: up.x + m.x, y: up.y + m.y }); }
      const o = p.orbit, R = p.body.radius, f = off.get(p.body), edge = p.body.up ? p.body.soi : 8e9; let t1 = p.t1; const hit = o.peri < R + p.body.peak ? Physics.touch(o, p.t0) : Infinity, lands = isFinite(hit) || o.peri < R;
      if (lands) t1 = Math.min(p.why === 'air' ? Infinity : t1, isFinite(hit) ? hit : o.timeAt(R, -1, p.t0)); else if (p.why === 'air') t1 = o.a > 0 ? p.t0 + o.period : o.timeAt(Math.min(edge, R * 6), 1, p.t0);
      if (!isFinite(t1)) t1 = Math.max(p.t0, o.timeAt(edge, 1, p.t0)); if (!isFinite(t1)) t1 = p.t0 + 1e5;
      const from = i ? p.t0 : Math.max(p.t0, Math.min(t, t1 - 1)), e0 = o.anomaly(from), mean = E => o.a > 0 ? E - o.e * Math.sin(E) : o.e * Math.sinh(E) - E; let e1 = o.anomaly(t1); if (o.a > 0) while (e1 <= e0 + 1e-6) e1 += TAU;
      if (p.why === 'loop') e1 = e0 + TAU;
      if (i > 0 && p.body.up && !within(body, p.body)) { const [a, b] = at(f.x, f.y), r = Math.max(R * k, 4); ring(f, r / k, planned ? PLAN : COLOURS[i % 4], 2); if (p.body.soi * k > 9) ring(f, p.body.soi, EDGE, 1.5, [3, 6]); if (p.body.dist * k > 40) { label(a, b + r + 8, `${p.body.name} when you arrive`); ghosts.push([a, b]); } }
      ctx.globalAlpha = past ? 0.35 : 1;
      ctx.strokeStyle = planned ? PLAN : COLOURS[i % 4]; ctx.lineWidth = 2.5; if (i || planned) ctx.setLineDash(planned ? [4, 5] : [8, 5]); ctx.beginPath();
      // Closely spaced points near both ends, where the map may be zoomed right in
      for (let j = 0; j <= 280; j++) { const u = j / 280, q = u < 0.5 ? 4 * u ** 3 : 1 - 4 * (1 - u) ** 3, E = e0 + (e1 - e0) * q, s = o.at(E), xy = at(s.x + f.x, s.y + f.y); ctx.lineTo(...xy); if (!planned && !past && Math.max(o.peri, p.why === 'loop' ? 0 : edge / 8) * k > 6) track.push([...xy, from + (mean(E) - mean(e0)) / o.n]); }
      ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
      const faint = past || (o.a < 0 && o.peri * k < 5 && edge * k < 60); if (p.body !== sun && Guide.planetOf(p.body) === aim && p.why === 'exit' && (i > 0 || aim !== planet)) past = true;
      // Labels stop after the second stretch; further ahead is only clutter
      const spot = (q, id, name) => { if (i > 1 || q > (p.why === 'loop' || p.why === 'air' ? Infinity : p.t1)) return; const s = o.state(q), r = Math.hypot(s.x, s.y) - R; if (planned && !i && Math.min(Math.abs(q - p.t0), Math.abs(q - p.t0 - o.period)) * 50 < o.period) return; /* that is where it burns */ if (r > 0) marks.push([s.x + f.x, s.y + f.y, id, `${planned ? 'New ' + name.toLowerCase() : name} ${Units.dist(r)}`, `, in ${Units.time(q - t)}`]); };
      if (!faint && o.e > 1e-4 && (o.apo - o.peri) * k > 14 && (i === 0 || o.peri * k > 5)) { if (o.a > 0) spot(o.nextApo(Math.max(p.t0, t)), 'icon-highest', 'Apoapsis'); spot(o.nextPeri(Math.max(p.t0, t)), 'icon-lowest', 'Periapsis'); }
    };
    trace(false, path); if (plan) trace(true, plan.path);

    seen = [];
    const lit = (b, p) => { const s = Math.atan2(p.y, p.x); return b.up ? -s : 0; }; // pictures are lit from the left, so turn that side to the sun
    for (const { b, p, shown } of worlds) {
      if (!shown) continue;
      const [a, c] = at(p.x, p.y), id = LOOK[b.id], r = Math.max(b.radius * k, b === sun ? 12 : b.up === sun ? 6 : 3.5), w = r / share(id); if (a < -r * 2 || a > W + r * 2 || c < -r * 2 || c > H + r * 2) continue;
      if (r < LandView.near(b)) { const cut = b.land && b.id !== 'crumb' && r >= 60; if (cut) { ctx.save(); ctx.beginPath(); ctx.arc(a, c, r, 0, 7); ctx.clip(); } Art.world(ctx, id, a, c, w, lit(b, p), -Physics.turnOf(b, t)); if (cut) ctx.restore(); } // the squares of the rim close the edge
      else if (!b.land) { ctx.fillStyle = Scene.colour(b, Math.PI / 2); ctx.beginPath(); ctx.arc(a, c, r, 0, 7); ctx.fill(); }
      LandView.rim(ctx, b, a, c, k, W, H, t);
      seen.push({ b, x: a, y: c, r }); if (r < 60) label(a + Math.min(r, 40) * 0.8, c, b === sun ? 'Sun' : b.name);
    }

    const middle = at(here.x, here.y)[0], away = a => a >= middle - 1 ? 1 : -1; // names point away from the world the ship is at
    const ship = v.parts.length && at(v.x + here.x, v.y + here.y); if (ship) for (const d of [-9, 9]) used.push([ship[0] - 18, 36, ship[1] + d]);
    { const [a, c] = at(here.x, here.y); LandView.mark(ctx, sim, a, c, k, label); }
    const aimed = DockView.map(ctx, sim, at, label, b => place(b, t), away);
    const spotOf = w => { if (!w) return null; let b = w.body, x = w.state.x, y = w.state.y; for (; b; b = b.up) if (within(body, b)) { const m = place(b, t); return at(x + m.x, y + m.y); } else { const m = bodyState(b, w.t); x += m.x; y += m.y; } };
    PlanView.draw(ctx, track, own && sim.myBurn ? spotOf(own) : null, own ? null : spotOf(plan), label, away);
    if (!aimed && !plan && !own && tip.mark > t && path[0] && Math.max(o.peri, path[0].why === 'loop' ? 0 : body.soi / 8) * k > 6) {
      const s = path[0].orbit.state(tip.mark), [a, b] = at(s.x + here.x, s.y + here.y); // where the ship itself will be, so always on the path
      Art.draw(ctx, 'icon-burn', a, b, 32, 1); label(a, b, `Burn ${tip.way === 'back' ? 'backward ' : tip.way ? 'forward ' : ''}here`, away(a));
    }
    for (const [x, y, id, text, when] of marks) { const [a, b] = at(x, y); if (ghosts.some(g => Math.hypot(g[0] - a, g[1] - b) < 90)) continue; Art.draw(ctx, id, a, b - 14, 32, 1); const s = away(a), dx = (mouse[0] - a) * s; label(a, b - 12, dx > -20 && dx < 150 && Math.abs(mouse[1] - b + 13) < 17 ? text + when : text, s); }
    for (const { b, p, shown } of worlds) if (shown) LandView.names(ctx, sim, b, ...at(p.x, p.y), k, label);
    if (ship) { Art.draw(ctx, 'icon-ship', ...ship, o && body.up && body.soi * k < 40 ? 16 : 32, 1, { turn: Math.PI / 2 - v.angle }); }
  }
  const within = (b, hub) => { for (; b; b = b.up) if (b === hub) return true; return false; };
  return {
    draw, LOOK, point(x, y) { mouse = [x, y]; }, spot: p => spot && spot(p) /* where a place near the present world is on the screen */, // the time to a mark shows when the mouse is on it
    zoomBy: f => { zoom = Math.max(least, Math.min(3000, zoom * f)); },
    /* Dragging moves the paper, up to the outermost planet and a bit. */
    drag(dx, dy) { const x = pan[0] - dx * per, y = pan[1] + dy * per, far = Math.min(1, REACH / Math.hypot(x, y)); pan = [x * far, y * far]; },
    back() { pan = [0, 0]; }, get panned() { return Math.hypot(...pan) > 12 * per; },
    nextFocus(sim) { const list = views(sim); focus = (focus % list.length + 1) % list.length; zoom = 1; pan = [0, 0]; const v = list[focus]; return v === 'ship' ? 'your ship' : v === sun ? 'the Sun and its planets' : v.name; },
    /* The world under a point on the map, or null. */
    pick(x, y) { let best = null, near = 1; for (const s of seen) { const d = Math.hypot(s.x - x, s.y - y) / Math.max(s.r + 6, 20); if (d < near) { near = d; best = s.b; } } return best; }
  };
})();
