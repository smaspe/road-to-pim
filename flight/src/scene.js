/* The flight view: the ship close up, with "up" always up the screen. Reads the sim, never changes it. */
const Scene = (() => {
  'use strict';
  const { clamp } = Physics, { world } = SpaceSprites, { hash } = Ground, booms = [], stars = [];
  let zoom = 1, fit = 0, drop = 0, landing = false, away = 0, clock = 0, view = null, look = [0, 0], still = false;
  let pan = [0, 0], from = null, home = false, near = false; // how far the pilot has dragged the view, in pixels on the screen; the last frame's size, height and so on, for its limits; home: on its way back to the ship; near: the zoom too
  for (let i = 0; i < 190; i++) stars.push([hash(i * 3 + 1), hash(i * 3 + 2) * Math.PI * 2, 0.5 + hash(i * 3 + 3) * 1.3]);
  const outer = stars.map((s, i) => [1 + hash(i + 900), hash(i + 1900) * Math.PI * 2, s[2]]); // the ones around those, which come into view when the sky moves
  const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k)), rgb = c => `rgb(${c})`, hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), shades = c => [c.low, c.mid, c.high].map(hex);
  const SPACE = [world.space.low, world.space.low, world.space.high].map(hex);
  const SKY = [[0, shades(world.day)], [9e3, ['#c4dcc0', '#7cbcb2', '#3f8f9a'].map(hex)], [2.2e4, ['#6faeb0', '#3d7189', '#24466a'].map(hex)], [4.5e4, SPACE]];
  const thin = shades(world.rusk.sky), SKIES = { osta: SKY, rusk: [[0, thin], [7e3, thin.map((c, i) => mix(c, SPACE[i], 0.28))], [1.6e4, thin.map((c, i) => mix(c, SPACE[i], 0.72))], [3e4, SPACE]] };
  const haze = shades(world.orla.sky), deep = ['#7a4a30', '#a8703f', '#c99a62'].map(hex);
  SKIES.orla = [[0, deep], [3e4, haze], [6.5e4, haze.map((c, i) => mix(c, SPACE[i], 0.35))], [9.5e4, haze.map((c, i) => mix(c, SPACE[i], 0.8))], [12e4, SPACE]];
  function sky(alt, id = 'osta') {
    const SKY = SKIES[id]; let i = 1; while (i < SKY.length - 1 && alt > SKY[i][0]) i++;
    const a = SKY[i - 1], b = SKY[i], k = clamp((alt - a[0]) / (b[0] - a[0]), 0, 1);
    return a[1].map((c, n) => mix(c, b[1][n], k)); // from the horizon up
  }

  /* Something left behind in the air or on the ground, which turn with the world: its place there. */
  const pin = (sim, x, y) => ({ place: Physics.placeOf(sim.body, x, y, sim.t), r: Math.hypot(x, y) }), pinned = (sim, p) => { const a = p.place + Physics.turnOf(sim.body, sim.t); return [p.r * Math.cos(a), p.r * Math.sin(a)]; };
  function events(sim, list) {
    for (const e of list) {
      if (e.type === 'boom') booms.push({ ...pin(sim, e.x, e.y), size: Math.max(3, e.size * 3), age: 0 });
      if (e.type === 'frame') { Fire.forget(); Chutes.forget(); booms.length = 0; }
    }
  }
  function zoomBy(k) {
    const was = zoom, { H, r, body, slow } = from || {}; if (slow) k **= 2.5; // once the ship is a dot high above a world there is little to see on the way
    zoom = clamp(zoom * k, from ? Math.min(0.002, body.up ? 0.37 * H / (r + body.radius) / fit : 1) : 0.002, 4); near = false; if (!home) limit(pan.map(p => p * (zoom / was) ** (1 - away)));
  } // near the ground it zooms in on the place in the middle, in space on the ship

  /* ---------- Looking around ---------- */
  /* The view is a camera. Dragging moves it over the land, level with the ground there, while the ship stays behind. Far above a world, where a few hundred metres
     change nothing, the world and the ship move over the screen together. `away` says how much of each.
     Limits: near the ground six screens either way and never deep into the rock, in space only just past the ship. */
  function limit([x, y]) {
    if (!from) return; const { W, H, z, body, r } = from, wide = Math.min(W * (6 - 5.45 * away), 0.9 * Math.PI * r * z); x = clamp(x, -wide, wide);
    const low = Math.max(-0.7 * H, 0.3 * H - from.cy - (r - body.radius - Physics.heightAt(body, from.here + x / z / r)) * z); pan = [x, clamp(y, low, Math.max(low, H * (1.5 - away)))];
  }
  function drag(dx, dy) { home = false; limit([pan[0] + dx, pan[1] + dy]); }
  /* Back to the ship. stay: at this zoom, however small the ship is. */
  function back(now, stay) { const tiny = !stay && !!from && from.z < SMALL; if (now || matchMedia('(prefers-reduced-motion:reduce)').matches) { pan = [0, 0]; home = false; if (tiny) zoom = 1; } else { home = pan[0] !== 0 || pan[1] !== 0; near = tiny; } }
  const SMALL = 0.4; // pixels in a metre, below which no ship can be seen

  /* The nearest scale at which every pixel of the art is equally big on the screen, or one at which each covers half as much. */
  function even(scale, ratio) {
    let unit = 20 / ratio; while (unit > 10) unit /= 2;
    const n = Math.min(Math.floor(24 / unit), Math.floor(scale / 0.8 / unit)); return n > 0 ? n * unit : scale;
  }
  function draw(ctx, W, H, sim, dt) {
    clock += dt;
    const v = sim.vessel, body = sim.body, alt = sim.alt, above = sim.above, up = sim.up, here = sim.place, land = Ground.look(body, here), su = Math.sin(up), cu = Math.cos(up);
    const canopy = 9 * Chutes.shown(v);
    let goal = clamp(H * 0.42 / Math.max((v.reach * 2 || 8) + canopy * 1.5, 7), 12, 24); // no closer, so that a short rocket leaves room to see where it is going
    goal = even(goal, devicePixelRatio);
    // Coming down: once the ground fits below a ship of readable size, pull back to show both. Before that the ship stays close up.
    const small = clamp(30 / (v.reach * 2 || 8), 2, Math.min(4, H / 150)), fits = 0.6 * H / small;
    landing = !v.landed && !body.gas && above < fits * (landing ? 1.6 : 1.35) && sim.climbRate < (landing ? 3 : -0.5); // stays on through a hover
    drop += ((landing ? clamp((above - 15) / 40, 0, 1) : 0) - drop) * Math.min(1, dt * 3); // the ship moves up the screen
    const cy = H * (0.5 - 0.22 * drop);
    if (landing) goal = clamp((H * 0.88 - cy) / Math.max(above, 1), small, goal);
    const cam = DockView.camera(sim, W, H, dt, goal, m => even(m, devicePixelRatio)); goal = Math.min(goal, cam.most); // another ship close by: show both
    fit = fit ? fit * (goal / fit) ** Math.min(1, dt * 3) : goal;
    if (near && (zoom *= Math.exp(dt * 9)) >= 1) { zoom = 1; near = false; }
    const z = fit * zoom, cx = W / 2, rise = Math.hypot(v.x, v.y);
    from = { W, H, z, body, r: rise, here, cy }; if (home) { pan = pan.map(p => p * Math.exp(-dt * 7)); if (Math.hypot(...pan) < 1) back(true); } else if (pan[0] || pan[1]) limit(pan);
    view = { z, cy, panned: !home && Math.hypot(...pan) > 12 || !near && z < SMALL };
    const at = (x, y) => { const dx = x - v.x, dy = y - v.y; return [cx + (dx * su - dy * cu) * z, cy - (dx * cu + dy * su) * z]; };

    // Sky and stars
    const wide = alt + Math.max(0, cy / z - 1500) * 0.6; // zoomed far out the sky is seen from its edge
    const air = body.atmo ? 1 : 0, dark = air ? clamp((wide / body.atmo.top - 0.31) / 0.49, 0, 1) : 1;
    const sunHigh = Light.sunAt(body, here, sim.t, alt), day = Light.lightOf(body, sunHigh); let [low, mid, high] = sky(air ? wide : Infinity, air ? body.id : 'osta'); if (air && dark < 1) { const lit = Light.sky([low, mid, high], body, sunHigh); [low, mid, high] = lit.map((c, i) => mix(c, [low, mid, high][i], dark)); }
    const starry = Math.max(dark, air ? clamp((0.45 - day) / 0.45, 0, 1) * 0.9 : 0);
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, rgb(high)); g.addColorStop(0.55, rgb(mid)); g.addColorStop(1, rgb(low));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // Beside another ship the view stops turning with the orbit, and shows both
    const tc = Math.cos(cam.turn), ts = Math.sin(cam.turn), spin = (x, y) => [cx + (x - cx) * tc - (y - cy) * ts, cy + (x - cx) * ts + (y - cy) * tc];
    if (cam.place) { const [x, y] = cam.place(z); look = [(x - cam.aside) / z, (y - cy) / z]; still = true; } // it stands still with the other ship, and ours moves
    else if (cam.ship) { const them = spin(...at(cam.ship.v.x, cam.ship.v.y)); look = [(cx - them[0]) / 2 / z, 0]; still = false; } // a ship on the ground is found by the landing view, which shows the ground anyway
    const mx = (look[0] * z + cam.aside) * cam.near, my = look[1] * z * cam.near;
    // The camera: metres to the right of the ship and above it, and how far the land there leans. The ship, seen from it, sits at `ours`
    const px = pan[0] * tc + pan[1] * ts, py = pan[1] * tc - pan[0] * ts, lean = px / z / rise, camAlt = alt + py / z, camHere = here + lean, camOver = camAlt - Physics.heightAt(body, camHere);
    const ours = [rise * z * Math.sin(lean), py + rise * z * (1 - Math.cos(lean))], lc = Math.cos(lean), ls = Math.sin(lean);
    const on = (x, y) => { const [a, b] = at(x, y), p = spin(cx + ours[0] + (a - cx) * lc - (b - cy) * ls, cy + ours[1] + (a - cx) * ls + (b - cy) * lc); return [p[0] + mx, p[1] + my]; };
    view.ours = on(v.x, v.y); view.theirs = cam.ship ? on(cam.ship.v.x, cam.ship.v.y) : null; // for the tutorials, which light them up
    const layer = (x, y) => { ctx.save(); ctx.translate(cx + x, cy + y); ctx.rotate(cam.turn); ctx.translate(-cx, -cy); };
    const bx = still ? 0 : mx, by = still ? 0 : my, fx = pan[0] * away, fy = pan[1] * away; // the background stays where it is while our ship crosses it. fx, fy: how far the world below moves with a drag
    // gy: where the ground below the ship is on the screen, floor: below the camera. sea: where height 0 is. along: metres over the land to the right of the launch pad, where the camera is
    const gy = cy + above * z, floor = cy + camOver * z, sea = cy + camAlt * z, along = body.radius * Physics.wrap(Math.PI / 2 - camHere), far = globe(W, H, body, camAlt, camOver, z, cy), edge = Math.min(floor + 5, far.y - far.r), wider = d => Math.ceil(Math.abs(d) / 6) * 6;
    const whole = body.up ? clamp(Math.log2(0.4 / z) / 1.5, 0, 1) : 0; from.slow = z < 1 && !far.real; // whole: zoomed out so far that the land shows as a part of the globe
    away += (clamp((gy - H) / H / 2, 0, 1) - away) * (dt ? Math.min(1, dt * 3) : 1); // the land close by takes over near the ground
    layer(bx + fx * 0.25, by + fy * 0.25); // the sky is further off, so it moves less
    if (starry > 0) {
      ctx.fillStyle = world.star; ctx.globalAlpha = starry * 0.85; const reach = Math.hypot(W, H) / 2;
      for (const [r, a, s] of fx || fy ? [...stars, ...outer] : stars) { const q = a + up + lean, d = Math.sqrt(r) * reach; ctx.fillRect(cx + Math.cos(q) * d, H / 2 + Math.sin(q) * d, Math.ceil(s), Math.ceil(s)); }
      ctx.globalAlpha = 1;
    }
    heavens(ctx, W, H, sim, lean, Math.max(dark, starry), cy + above * fit, edge + fy * 0.75);

    // What lies in the dark is drawn on a sheet of its own, which is darkened before it goes on the screen: first the land far off, then the land close by, where the lamps reach
    // Seen as a whole, a globe has its night on the side away from the sun. Closer by, the darkness goes along the horizon. The picture of a world has a night side of its own
    const page = ctx, broad = (far.ball ? 1 : clamp((far.r / W - SMALLEST) / 0.08, 0, 1)) ** 0.4, part = clamp(far.k * 2.5 - 1.5, 0, 1), core = spin(cx, far.y), bands = [];
    if (body.up && part < 1) bands.push({ line: [0, 0, W, 0], dark: Array.from({ length: 10 }, (_, i) => { const d = Math.asin(clamp(((i / 9 - 0.5) * W - bx - fx) / far.r, -1, 1)); return (1 - Light.at(body, camHere - d * (above < 3e3 ? 0 : far.dip), sim.t)) * broad * (1 - part); }) });
    if (body.up && part > 0) { const b = Light.globe(body, W, H, core[0] + bx + fx, core[1] + by + fy, far.r, camHere + Physics.turnOf(body, sim.t) - Physics.sunFrom(body, sim.t) + cam.turn); b.dark = b.dark.map(d => d * broad * part); bands.push(b); }
    const night = bands.some(b => Math.max(...b.dark) > 0.02);
    const dusk = (box, lit, paint) => { if (!night) return paint(); ctx = Light.begin(page, box); paint(); Light.end(page, W, H, bands, Light.DARK, lit); ctx = page; };
    ctx.restore(); layer(bx + fx, by + fy); const rows = clamp(1.6 - alt / body.radius / 0.05, 0, 1) * clamp(Math.log2(z / 0.14) / 1.5, 0, 1), more = wider(bx + fx);
    const drawWorld = high => below(ctx, W, H, sim, body, land, { ...far, r: far.r + high * z, lean }, along, Math.max(away, whole), more, fy < 0 || whole > 0);
    dusk(cam.turn ? null : [0, edge - H * 0.3 + Math.min(0, by + fy), W, H], [], () => {
      if (rows > 0 && !body.gas) { ctx.globalAlpha = rows; Ground.hills(ctx, W, H, body, along, camAlt, edge, far.r, more, dt); ctx.globalAlpha = 1; }
      drawWorld(0);
    });
    ctx.restore(); layer(bx, by); const full = W + 2 * wider(bx), belt = CLOUDS[body.id], cloudy = belt && whole < 1 && camAlt + (cy + Math.abs(by)) / z > belt[0] && camAlt - H / z < belt[1], close = sea - (body.land ? body.peak : 0) * z - H < (W / z) ** 2 / body.radius * z;
    if (cloudy || close) dusk(null, close ? lamps(sim, on, z) : [], () => {
      if (cloudy) { ctx.globalAlpha = 1 - whole; clouds(ctx, full, H, z, camAlt, along, cx, cy, ...belt); ctx.globalAlpha = 1; }
      if (!close) return; ctx.globalAlpha = far.real ? 1 : 1 - whole;
      if (far.real && far.r < SMALLEST * W && !far.ball) LandView.rim(ctx, body, cx, far.y, z, full, H, sim.t, up + lean - Math.PI / 2); else if (ctx.globalAlpha) Ground.draw(ctx, full, H, z, body, along, sea, cx, whole && far.real ? () => drawWorld(Math.max(0, camAlt - camOver)) : null);
      ctx.globalAlpha = 1; Ground.things(ctx, full, z, body, along, sea, cx);
    });

    ctx.restore(); layer(mx, my); ctx.translate(cx + ours[0], cy + ours[1]); ctx.rotate(lean); ctx.translate(-cx, -cy);
    const under = body.radius * Physics.wrap(Math.PI / 2 - here), place = (s, h) => [cx + (s - under) * z, cy + (alt - h) * z], sees = [W + 2 * Math.abs(mx + ours[0]), H + 2 * Math.abs(my + ours[1])];
    // The ships and the smoke are darkened as well, but not as much. Flames never are
    const [x0, y0] = view.ours, gone = 1 - day, level = !cam.turn && !lean, dim = (most, box, paint) => { if (gone < 0.02) return paint(page); paint(Light.begin(page, level ? box : null)); Light.end(page, W, H, [gone, gone], most, glow(sim, z, x0, y0, spot(sim, on)[1])); };
    const around = r => [x0 - r, y0 - r, x0 + r, y0 + r]; // only the part of the screen round the ship, when nothing else is there
    const puffs = front => { const f = Fire.smoky(front); if (f) { const a = place(f[0], f[3]), b = place(f[2], f[1]), dx = x0 - cx, dy = y0 - cy; dim(Light.DARK, [a[0] + dx, a[1] + dy, b[0] + dx, b[1] + dy], c => Fire.smoke(c, ...sees, z, place, front)); } };
    Fire.update(sim, dt, under); if (gone > 0.02) beam(ctx, sim, z, cx, cy, gy, gone);
    puffs(false); Fire.ground(ctx, sim, z, place); Fire.flames(ctx, sim, at, z); Chutes.update(sim, dt, under);
    dim(Light.SHIP, sim.debris.length || Chutes.lying() || sim.ships.some(s => s.body === body) ? null : around((v.reach + canopy * 1.6 + 6) * z), c => {
      Chutes.ground(c, z, place); for (const d of sim.debris) ship(c, sim, d, at, z, false);
      BaseView.behind(c, sim, at, z, dt); DockView.ships(c, sim, at, z); ship(c, sim, v, at, z, true);
    });
    puffs(true);
    for (let i = booms.length - 1; i >= 0; i--) {
      const b = booms[i]; b.age += dt; const f = Math.floor(b.age / 0.09) + 1;
      if (f > 6) { booms.splice(i, 1); continue; }
      const [x, y] = at(...pinned(sim, b)); Art.draw(ctx, 'explosion-' + f, x, y, Math.max(b.size * z, 24), 1);
    }
    if (z < 3 && v.parts.length) { // too small to see: ring the ship
      ctx.strokeStyle = '#ffb02e'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, 16, 0, 7); ctx.stroke();
    }
    ctx.restore();
    DockView.overlay(ctx, W, H, sim, on, z);
  }

  /* ---------- Lamps, for the dark ---------- */
  const LAMP = 600, FLOODS = [[-52, 26], [-14, 13], [0, 24], [34, 12]]; // metres up from where the ship lights the ground; the lamps of the space centre: metres right of the pad, and how far they reach
  /* The place on the screen where the ground is, right below the ship. on(x, y): where a point in the world is on the screen. */
  const spot = (sim, on) => { const { x, y } = sim.vessel, k = 1 - Math.max(0, sim.above) / Math.hypot(x, y); return on(x * k, y * k); };
  /* Places on the screen where light falls: below the ship as it comes down, round every ship that stands there, and at the space centre. */
  function lamps(sim, on, z) {
    const out = [], body = sim.body, v = sim.vessel, h = Math.max(0, sim.above); if (body.gas || !body.up) return out;
    const add = ([x, y], r, tall, power) => out.push({ x, y, r, tall, power }), foot = spot(sim, on);
    if (v.parts.length && !sim.over && h < LAMP) { const p = clamp((LAMP - h) / 250, 0, 1), r = Math.max((14 + h * 0.55) * z, 130); add(foot, r, 0.6, p); add(on(v.x, v.y), Math.max(v.reach * 2.6 * z, 60), 1, 0.7 * p); }
    const f = Fire.light(sim) * clamp(1.4 - h / 900, 0, 1); if (f > 0) add(foot, Math.max((30 + h * 0.8) * z, 200), 0.6, Math.min(1, f)); // the flames light the ground from much higher up
    for (const s of sim.ships) if (s.body === body && s.v.landed && z > 0.8) add(on(s.v.x, s.v.y), Math.max((s.v.reach + 12) * z, 24), 1, 0.85);
    if (body === Physics.planet && z > 0.8) for (const [s, r] of FLOODS) { const a = Physics.PAD - s / body.radius + Physics.turnOf(body, sim.t), d = body.radius + 3; add(on(d * Math.cos(a), d * Math.sin(a)), r * z, 0.7, 0.9); }
    return out;
  }
  /* The light of the flames, on the smoke and the ship. */
  const glow = (sim, z, x, y, gy) => { const f = Fire.light(sim), v = sim.vessel; return f ? [{ x, y: Math.min(y + v.reach * z, gy), r: Math.max(26 * z, 110), power: 0.9 * f }] : []; };
  /* The light of the landing lamp in the air, from the ship to the ground. */
  function beam(ctx, sim, z, cx, cy, gy, dark) {
    const v = sim.vessel, h = sim.above; if (v.landed || sim.over || sim.climbRate > 3 || !v.parts.length || sim.body.gas || h > LAMP || z < 1) return;
    const top = cy + v.reach * 0.6 * z, r = Math.max((9 + h * 0.4) * z, 90), g = ctx.createLinearGradient(0, top, 0, gy + 6), a = 0.22 * dark * clamp((LAMP - h) / 250, 0, 1); if (gy - top < 4) return;
    g.addColorStop(0, `rgba(255,240,200,${a})`); g.addColorStop(1, `rgba(255,240,200,${a * 0.25})`); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(cx - 3, top); ctx.lineTo(cx + 3, top); ctx.lineTo(cx + r * 0.6, gy + 6); ctx.lineTo(cx - r * 0.6, gy + 6); ctx.closePath(); ctx.fill();
  }

  /* How far to turn a world's picture, lit from the left, so that its bright side faces the sun. */
  const toSun = (b, sim) => sim.up - Physics.sunFrom(b, sim.t) + Math.PI / 2;
  const turned = (b, sim) => sim.up - Math.PI / 2 - Physics.turnOf(b, sim.t); // how far its land has turned, as seen here
  /* The sun and the other worlds close by, in their true directions and roughly their true sizes. */
  function heavens(ctx, W, H, sim, lean, dark, gy, edge) { // lean: how far round the world the camera is from the ship; edge: where the horizon is on the screen
    const { x, y } = sim.vessel, body = sim.body, up = sim.up, low = gy < H + 400, list = [...body.kids]; if (body.up) list.push(body.up, ...body.up.kids.filter(k => k !== body && k.up.up));
    const from = b => Physics.changeFrame({ x, y, vx: 0, vy: 0 }, body, b, sim.t); // the ship seen from there
    if (!list.includes(Physics.sun)) list.unshift(Physics.sun);
    const seen = list.filter(b => b !== body).map(b => { const p = from(b); return { b, p, far: Math.hypot(p.x, p.y) }; }).sort((a, b) => b.far - a.far); // nearer ones cover further ones
    for (const { b, p, far } of seen) {
      const a = up + lean - Math.atan2(-p.y, -p.x), high = Math.cos(a); if ((low && high < -0.15) || high < -Math.sqrt(Math.max(0, 1 - (body.radius / Math.hypot(x, y)) ** 2))) continue; // a: + is to the right of straight up. What this world itself hides is left out
      const size = Math.min(b.radius / far * W * 1.9, W * 0.45); if (size < 1.5) continue;
      const id = MapView.LOOK[b.id], w = size / SpaceSprites.sprites[id].radius / 2, px = W / 2 + Math.sin(a) * W * 0.4, py = (H * 0.5 - high * H * 0.36) * away + (edge - high * (edge - H * 0.14)) * (1 - away); // close to the ground it rises and sets behind the hills
      ctx.globalAlpha = b === Physics.sun ? 0.55 + 0.45 * dark : 0.3 + 0.7 * dark; const turn = b.up ? toSun(b, sim) + lean : 0;
      Art.world(ctx, id, px, py, w, turn, turned(b, sim) + lean);
    }
    ctx.globalAlpha = 1;
  }
  /* Patches of land in rows, the far ones flat and close together, and more of them below when the pilot looks down. Each lies at a fixed place on the world, so that it only moves over the screen as the ship does:
     straight down spreads them out from the middle, flying on carries them past. As the ship comes lower they grow, and smaller ones appear between them. */
  function patches(ctx, W, H, body, along, dip, r, y, cx, thick, more, under) {
    const R = body.radius, ring = 2 * Math.PI * R, want = Math.log2(18 * Math.PI / dip / 6), rows = 5, deeper = under ? 4 : 0, n = 6; // want: the ring is cut into 6 * 2^level pieces, and at this level nine reach from here to the horizon
    for (let level = Math.max(0, Math.ceil(want) - 2); level <= Math.ceil(want); level++) {
      const count = 6 * 2 ** level, cell = ring / count, big = 2 ** (want - level), here = along / cell, side = Math.min(count / 2, 9 / big + 2); // big: against the size that fits this height, from 0.5 for new ones to 4 for those on their way out
      for (let j = 0; j < rows + deeper; j++) for (let i = Math.ceil(here - side); i < here + side; i++) {
        const id = (i % count + count) % count + level * 100003, q = hash(id * 31 + j * 1009 + 7); if (q > 0.4) continue;
        const at = ((i + hash(id * 7 + j)) * cell - along) / R / dip; if (Math.abs(at) > 1) continue; const a = Math.asin(clamp(at * (1 + j * 0.25), -1, 1));
        const part = big < 1 ? big * 2 - 1 : big > 2 ? 2 - big / 2 : 1, grown = clamp(part * 1.6 - hash(id * 13 + j) * 0.6, 0, 1); if (!grown) continue;
        const sink = thick * ((j + 0.35) / rows) ** 1.7, high = thick * (0.03 + 0.045 * j) * Math.min(1, 0.4 + 0.6 * grown), wide = W * (0.05 + 0.16 * hash(id * 17 + j * 5)) * (0.6 + 0.4 * j) * Math.cos(a) * big * grown;
        if (sink > r * 0.8) continue; const x = cx + Math.sin(a) * r * Math.min(1, (W * 0.75 + more) / r), u = (x - cx) / r, top = y - Math.sqrt(Math.max(0, 1 - u * u)) * (r - sink), l = Ground.look(body, Math.PI / 2 - (along + at * R * dip) / R); ctx.fillStyle = q < 0.26 ? l.deep : l.edge;
        for (let k = -2; k <= 2; k++) ctx.fillRect(Math.round((x - wide / 2 + Math.abs(k) * wide * 0.09 * (1 + hash(id + k * 3))) / n) * n, Math.round((top + k * high / 5) / n) * n, Math.round(wide * (1 - Math.abs(k) * 0.2) / n) * n, Math.ceil(high / 5 / n) * n); // built from squares, like the sprites
      }
    }
  }
  /* The world far below, seen from space: a curved edge along the bottom, flatter the lower the ship is. Its patches slide by as the ship goes round. */
  const SMALLEST = 0.26; // of the width of the view: a smaller world is its picture, with the same rim as on the map
  function horizon(W, H, body, alt) { const dip = Math.acos(body.radius / (body.radius + Math.max(alt, 1))), r = Math.min(0.95 * W / Math.tan(dip), 60 * W); return { dip, r, y: Math.max(0.86 * H, 0.76 * H + r) }; }
  /* The same edge while the pilot zooms out: it shrinks a little with every step, until it is where the ground really is, and from there on the world is as large as it should be. */
  function globe(W, H, body, alt, above, z, cy) {
    const far = horizon(W, H, body, alt), R = body.radius, meets = Math.max(0.76 * H - cy, 1) / Math.max(above, 1), high = cy + alt * meets, k = z <= meets ? 1 : fit <= meets ? 1 : clamp(Math.log(fit / z) / Math.log(fit / meets), 0, 1); if (!k || !body.up) return { ...far, k: 0 };
    const r = k === 1 ? R * z : far.r * (R * meets / far.r) ** k, flat = Math.min(Math.PI / 2, 0.75 * W / r), top = k === 1 ? cy + alt * z : far.y - far.r + (high - far.y + far.r) * k; return { dip: far.dip + (flat - far.dip) * k, r, y: top + r, k, real: k === 1, ball: body.id === 'crumb' && fit <= meets }; // ball: Crumb's picture has another shape than its ground, so a ship that stands there never sees it
  }
  function below(ctx, W, H, sim, body, land, { dip, r, y, ball, lean }, along, seen, more, under) {
    const R = body.radius; if (!body.up) return;
    if (seen <= 0.01) return;
    const cx = W / 2, near = ball ? 1 : clamp((r / W - SMALLEST) / 0.08, 0, 1); if (r < 3) return;
    if (near < 1) { ctx.globalAlpha = seen; const id = MapView.LOOK[body.id]; Art.world(ctx, id, cx, y, r / SpaceSprites.sprites[id].radius, toSun(body, sim) + lean, turned(body, sim) + lean); ctx.globalAlpha = 1; if (!near) return; } // small enough for its picture, rings and all
    const disc = (sink, fill) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(cx, y, Math.max(0, r - sink), 0, 7); ctx.fill(); };
    seen *= near; ctx.save(); ctx.globalAlpha = seen; const deep = H * 0.24, thick = Math.min(deep, r);
    if (body.atmo) { const air = SKIES[body.id][body.gas ? 1 : 0][1][1]; for (const [out, a] of [[0.05, 0.1], [0.03, 0.18], [0.013, 0.35]]) { ctx.globalAlpha = seen * a; disc(-H * out, rgb(air)); } ctx.globalAlpha = seen; }
    ctx.beginPath(); ctx.arc(cx, y, r, 0, 7); ctx.clip();
    if (land.bands) land.bands.forEach((c, i) => disc(thick * (i / land.bands.length) ** 1.4, c)); // cloud belts
    else {
      disc(0, land.ground);
      patches(ctx, W, H, body, along, dip, r, y, cx, thick, more, under);
      if (ball && r < H / 2) { ctx.translate(cx, y); ctx.rotate(Math.PI); ctx.translate(-cx, -y); patches(ctx, W, H, body, along + Math.PI * R, dip, r, y, cx, thick, more, under); } // the far side of it
    }
    ctx.restore();
  }
  const CLOUDS = { osta: [900, 1.1e4], orla: [500, 7e4] }; // from and to which height
  function clouds(ctx, W, H, z, alt, along, cx, cy, from, to) {
    const faint = ctx.globalAlpha, cell = 110 * 2 ** Math.max(0, Math.ceil(Math.log2(W / z / 110 / 9)));
    const x0 = Math.floor((along - W / 2 / z) / cell) - 1, x1 = Math.ceil((along + W / 2 / z) / cell) + 1;
    const y0 = Math.max(Math.floor((alt - (H - cy) / z) / cell) - 1, Math.ceil(from / cell)), y1 = Math.min(Math.ceil((alt + cy / z) / cell) + 1, Math.floor(to / cell));
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
      const n = i * 7919 + j * 104729, r = hash(n); if (r > 0.3) continue;
      const w = cell * (0.3 + hash(n + 1) * 0.5), x = cx + ((i + hash(n + 2)) * cell - along) * z, y = cy - ((j + hash(n + 3)) * cell - alt) * z;
      ctx.globalAlpha = 0.85 * faint; Art.draw(ctx, 'cloud-' + (1 + Math.floor(r * 10)), x, y, w * z, 1); ctx.globalAlpha = 1;
    }
  }
  function ship(ctx, sim, v, at, z, main) {
    if (!v.parts.length) return;
    const [sx, sy] = at(v.x, v.y); if (sx < -900 || sy < -900 || sx > ctx.canvas.width + 900 || sy > ctx.canvas.height + 900) return;
    const turn = sim.up - v.angle;
    ctx.save(); ctx.translate(sx, sy); ctx.scale(z, z); ctx.rotate(turn); // metres, nose towards -y
    const put = (p, f) => { ctx.save(); ctx.translate(p.x - v.cx, v.cy - p.y); f(); ctx.restore(); };
    if (main) DockView.puffs(ctx, sim, z);
    // Side parts first, then the core from the bottom up
    const order = [...v.parts].sort((a, b) => (Math.abs(b.x) > 0.01) - (Math.abs(a.x) > 0.01) || a.y - b.y);
    for (const p of order) put(p, () => {
      Art.part(ctx, p, z);
      const heat = clamp((p.temp - 700) / (p.maxTemp - 700), 0, 1);
      if (heat > 0) { ctx.globalAlpha = heat * 0.6; ctx.fillStyle = '#ff5a1f'; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); }
    });
    const w = Physics.overLand(sim.body, v), wind = Math.atan2(w.vy, w.vx); // through the air, which turns with the world
    Chutes.draw(ctx, sim, v, z);
    const glow = main ? clamp((v.skin - 750) / 900, 0, 1) * (sim.forced ? 1 : 0) : 0;
    if (glow > 0) {
      const lead = Math.max(...v.parts.map(p => { const o = v.offset(p.x, p.y); return (o.x * Math.cos(wind) + o.y * Math.sin(wind)) + p.h * 0.4; }));
      ctx.rotate(v.angle - wind); ctx.globalAlpha = glow * (0.7 + 0.12 * Math.sin(clock * 40));
      Art.draw(ctx, 'reentry-glow', 0, -lead, 1.8 * Math.max(1.6, v.parts.length > 3 ? 2 : 1.4), z);
    }
    ctx.restore();
  }
  return { draw, events, zoomBy, drag, back, ship, colour: (b, place) => Ground.look(b, place).ground, /* One colour for the sky of a world: by day, or with a place and a time as it is there then. */
    sky(b, place, t) { if (!b.atmo || !SKIES[b.id]) return rgb(SPACE[2]); const c = SKIES[b.id][b.gas ? 1 : 0][1]; return rgb(place === undefined ? c[1] : Light.sky(c, b, Light.sunAt(b, place, t))[1]); }, get zoom() { return zoom; }, view: () => view };
})();
