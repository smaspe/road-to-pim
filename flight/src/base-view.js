/* Everything on screen about bases: the panel, the landing spot, the drill, names in the flight view and bases on
   the map. Called from dock-view.js, which shows all other ships. Reads the sim and calls the methods of base.js. */
const BaseView = (() => {
  'use strict';
  const { clamp } = Physics, $ = id => document.getElementById(id), GOLD = '#ffb02e', PAPER = '#f6efe0', NIGHT = '#171d3a';
  const set = (id, s) => { const e = $(id); if (e.textContent !== s) e.textContent = s; }, show = (id, on) => { if ($(id).hidden === !!on) $(id).hidden = !on; };
  const count = (n, one, more = one + 's') => `${n} ${n === 1 ? one : more}`;
  let clock = 0;

  /* The base we stand in, if there is something to say about it. */
  const here = sim => { const b = sim.baseHere(); return b && (b.ships > 1 || b.makers || b.rooms) ? b : null; };
  /* The nearest ship that stands beside ours. */
  const neighbour = sim => { const b = sim.baseHere(); return b && b.list.slice(1).map(v => ({ v, body: sim.body, d: Math.abs(Base.along(sim.body, v, sim.vessel)) })).sort((a, b) => a.d - b.d)[0] || null; };
  const working = (sim, v, body) => { const b = sim.baseOf(v, body); return !!b && b.makers > 0 && b.people > 0 && b.list.some(u => Base.roomIn(u) > 1); };

  /* ---------- The panel ---------- */
  function panel(sim) { // true when it has something to show
    const b = sim.launched && !sim.over && here(sim); show('meetbase', b); if (!b) return false;
    const v = sim.vessel, most = Base.tanksOf(v).reduce((n, p) => n + p.fuelMax, 0), have = most - Base.roomIn(v), made = b.list.reduce((n, u) => n + Base.makers(u), 0);
    set('meetname', b.ships > 1 ? `Base at ${b.name}` : sim.nameOf(v));
    set('baseships', `${count(b.ships, 'ship')}, ${b.people ? count(b.people, 'person', 'people') : 'no people'}`);
    set('basemaker', !b.makers ? 'No Brewer' : !b.people ? 'Brewer waits for people' : b.list.some(u => Base.roomIn(u) > 1) ? `Brewing ${made} kg of fuel/s` : 'Every tank is full');
    show('basefuel', most); if (most) { set('basekg', `${Math.round(have).toLocaleString('en')} of ${Math.round(most).toLocaleString('en')} kg`); $('basebar').style.width = 100 * have / most + '%'; }
    return true;
  }
  /* The rows about a target that stands on the ground: [how far, what that is, more]. */
  const rows = sim => { const off = sim.toSpot; return off === null || sim.vessel.landed ? null : [Units.dist(Math.abs(off)), 'to the landing spot', sim.handed ? `${Math.abs(sim.steerTo(sim.vessel, sim.footing).vr).toFixed(1)} m/s sideways` : '']; };
  const placeOf = (sim, body, v) => { const b = sim.baseOf(v, body), n = b ? b.ships - 1 : 0; return `On ${body.name}${n ? `, with ${count(n, 'other')}` : ''}`; };

  /* What a ship on the ground has to offer, for the list. */
  const what = v => { const most = Base.tanksOf(v).reduce((n, p) => n + p.fuelMax, 0), n = Base.people(v); return [Base.makers(v) ? 'Makes fuel' : '', n ? count(n, 'person', 'people') : 'nobody aboard', !most ? 'no tanks' : Base.roomIn(v) < 1 ? 'tanks full' : `tanks ${Math.floor(100 * (1 - Base.roomIn(v) / most))}% full`].filter(Boolean).join(', '); };

  /* ---------- Messages ---------- */
  const NEWS = {
    settled: e => [`Base at ${e.name}`, true], aimed: e => [`Aiming for ${e.name}. V to choose another ship`],
    brewed: () => ['The Brewer is filling your tanks'], handed: e => [e.help ? 'Letting itself down from here' : 'Over the spot. Set it down by hand'], level: e => [`Steep ground. Moving ${Units.dist(Math.abs(e.off))} to a level place`]
  };

  /* ---------- In the flight view ---------- */
  /* The drill and the steam of a working Brewer. at: world to screen, z: pixels per metre. */
  function behind(ctx, sim, at, z, dt) {
    clock += dt; if (z < 1.5) return; CrewView.walkers(ctx, sim, at, z);
    for (const v of sim.grounded()) {
      const rigs = v.parts.filter(p => p.makes); if (!rigs.length || !working(sim, v, sim.body)) continue;
      const [x, y] = at(v.x, v.y), feet = v.height(sim.body, sim.t); if (x < -900 || x > ctx.canvas.width + 900) continue;
      ctx.save(); ctx.translate(x, y); ctx.rotate(sim.up - v.angle); ctx.scale(z, z); // metres, nose towards -y
      const low = Math.max(...v.parts.map(p => v.cy - (p.y - p.h / 2))) + Math.max(0, feet), beat = 0.12 * Math.sin(clock * 7);
      for (const p of rigs) {
        const side = p.x < -0.1 ? -1 : 1, px = p.x - v.cx + side * (p.w / 2 + 0.2), top = v.cy - p.y, len = low - top + 0.25 + beat;
        Art.draw(ctx, 'drill', px, top, 0.3, z, { h: len }); Art.draw(ctx, 'drill-tip', px, top + len, 0.5, z);
        for (let n = 0; n < 3; n++) { const k = (clock * 0.35 + n / 3) % 1; ctx.globalAlpha = 0.55 * (1 - k) * Math.min(1, k * 6); Art.draw(ctx, 'smoke-' + (n + 1), p.x - v.cx - side * (p.w / 2 + k * 1.2), v.cy - p.y - p.h / 2 - k * 3.5, 0.5 + k * 1.3, z); }
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    }
  }
  /* Gold words on a dark plate, for where the ground is pale. Returns how wide it is. x null: only measures. */
  function plate(ctx, draw, say, x, y) {
    ctx.font = '500 14px Rubik, sans-serif'; const wide = ctx.measureText(say).width + 18; if (x === null) return wide;
    ctx.fillStyle = NIGHT; ctx.beginPath(); ctx.roundRect(x - wide / 2, y - 12, wide, 24, 6); ctx.fill(); draw.tag(ctx, say, x, y, GOLD); return wide;
  }
  /* Marks on top of the view: the landing spot on the way down, and names on the ground. on: world to screen; draw: the pens of dock-view.js. */
  function overlay(ctx, W, H, sim, on, z, draw) {
    const v = sim.vessel, R = sim.spotRadius, low = 46, top = 74;
    if (v.landed) {
      const b = here(sim); if (!b || b.ships < 2) return;
      const side = $('side').getBoundingClientRect(), out = { '-1': [], 1: [] }; let ground = 0;
      for (const u of b.list) {
        const [x, y] = on(u.x, u.y); if (u === v) ground = y; if (x < 60 || x > W - 60) { if (u !== v) out[x < 60 ? -1 : 1].push(u); continue; }
        draw.tag(ctx, sim.nameOf(u), x, Math.max(x > side.left - 40 ? side.bottom + 14 : top, y - u.reach * z - 18), u === v ? PAPER : GOLD); // clear of the stage list
      }
      for (const way of [-1, 1]) { // those off the screen, in one line at the edge
        const all = out[way]; if (!all.length) continue; const say = all.length > 1 ? `${all.length} more ships` : `${sim.nameOf(all[0])}, ${Units.dist(Math.abs(Base.along(sim.body, all[0], v)))}`, wide = plate(ctx, draw, say, null), x = way > 0 ? W - 22 : 22, y = Math.min(ground + 26, H - low);
        plate(ctx, draw, say, x - way * (34 + wide / 2), y); draw.arrow(ctx, x - way * 26, y, way, 0, 26, GOLD, 4);
      }
      return;
    }
    const a = sim.spot; if (a === null || Physics.thick(sim.body)) return;
    const off = sim.toSpot, now = a + Physics.turnOf(sim.body, sim.t), [x, y] = on(R * Math.cos(now), R * Math.sin(now)), words = `${sim.nameOf(sim.site.v)}, ${Units.dist(Math.abs(off))}`;
    if (x < 24 || x > W - 24 || y > H - 8 || y < top) return draw.edge(ctx, W, H, on(v.x, v.y), [x, y], words, low, top);
    const wide = clamp(5 * z, 16, 90), beat = 3 * Math.sin(clock * 5); // a bracket on the ground and a pointer above it
    ctx.strokeStyle = GOLD; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x - wide, y - 8); ctx.lineTo(x - wide, y + 2); ctx.lineTo(x + wide, y + 2); ctx.lineTo(x + wide, y - 8); ctx.stroke();
    ctx.fillStyle = GOLD; if (v.height(sim.body, sim.t) * z > 34) { ctx.beginPath(); ctx.moveTo(x, y - 8 - beat); ctx.lineTo(x - 10, y - 24 - beat); ctx.lineTo(x + 10, y - 24 - beat); ctx.fill(); }
    plate(ctx, draw, `Land here, ${Units.dist(Math.abs(off))}`, x, y + 26 < H - 10 ? y + 26 : y - 42);
  }

  /* ---------- On the map ---------- */
  /* Ships that stand together share one mark. */
  function map(ctx, sim, at, label, centreOf, side) {
    const done = new Set(), aim = sim.targetShip;
    for (const { v, body } of sim.ships) {
      if (!v.landed || done.has(v)) continue; const all = body === Physics.planet ? [v] : sim.company(v, body); for (const u of all) done.add(u);
      const c = centreOf(body), [x, y] = at(v.x + c.x, v.y + c.y), b = sim.baseOf(v, body), mine = aim && all.includes(aim.v), name = b && b.ships > 1 ? `${b.name}, ${b.ships} ships` : sim.nameOf(v);
      if (mine) { ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 17, 0, 7); ctx.stroke(); }
      Art.draw(ctx, 'icon-base', x, y, 26, 1, { turn: Math.PI / 2 - Math.atan2(v.y, v.x) }); label(x, y, name, side(x));
    }
  }
  return { panel, rows, placeOf, what, neighbour, NEWS, behind, overlay, map };
})();
