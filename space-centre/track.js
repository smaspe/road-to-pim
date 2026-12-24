/* track.js: the ships that are out there, for the tracking station. Reads the waiting flight, or else the ships that the
 * last one left behind, with the flight's own code. Never changes them. */
const Tracking = (() => {
  'use strict';
  const P = Physics, count = (n, one, more = one + 's') => `${n} ${n === 1 ? one : more}`;
  /* flight: the waiting flight as the builder keeps it, if it belongs to this game. world: what is stored between flights. */
  const sim = (flight, world) => flight ? P.Sim.load(JSON.parse(JSON.stringify(flight.sim))) : P.Sim.launch(Design.fromDesign(Design.wren), world);
  const km = r => Math.round(r / 1e3).toLocaleString('en');
  function placeOf(body, v, t) {
    if (v.landed) { const r = P.regionAt(body, P.placeOf(body, v.x, v.y, t)); return `On the ground${r ? ' in ' + r.name : ''}`; }
    const o = new P.Orbit(body, v, t), a = km(o.peri - body.radius), b = km(o.apo - body.radius);
    return !isFinite(o.apo) || o.apo > body.soi ? `Leaving ${body.name}` : o.peri < P.clearOf(body) ? `Not in orbit` : `In orbit, ${a === b ? a : `${a} to ${b}`} km up`;
  }
  function what(s, v, body) {
    const tanks = Base.tanksOf(v), most = tanks.reduce((n, p) => n + p.fuelMax, 0), people = Crew.people(v), ports = Docking.freePorts(v).length, base = v.landed && s.baseOf(v, body);
    return [people ? `${people} aboard` : Crew.flies(v.parts) ? 'Flies by itself' : 'Nobody aboard', most ? `fuel ${Math.round(100 * (1 - Base.roomIn(v) / most))}%` : '', ports ? count(ports, 'free port') : '', base && base.ships > 1 ? `base of ${base.ships} ships` : ''].filter(Boolean).map(w => w.replace(/ /g, '\u00a0')).join(', ');
  }
  /* { t, stuck, ships: [{ id, name, body, v, where, what, mine, why }] }. mine: the one being flown. why: the reason it cannot be flown now, or null. */
  function look(flight, world, about) {
    let s; try { if (!flight && !world) return { t: 0, ships: [] }; s = sim(flight, world); } catch (e) { console.warn(e); return { t: 0, ships: [] }; }
    const why = id => { try { return sim(flight, world).flyShip(id); } catch { return 'It cannot be reached now.'; } };
    const ships = s.ships.map(x => ({ id: s.shipId(x), name: s.nameOf(x.v), body: x.body, v: x.v, where: placeOf(x.body, x.v, s.t), what: what(s, x.v, x.body), mine: false, why: why(s.shipId(x)) }));
    if (flight && s.launched && !s.over && s.vessel.root) ships.unshift({ id: 'mine', name: s.nameOf(s.vessel), body: s.body, v: s.vessel, where: s.inOrbit || s.vessel.landed ? placeOf(s.body, s.vessel, s.t) : about?.where || 'In flight', what: what(s, s.vessel, s.body), mine: true, why: null });
    // When it is our own ship that cannot be left, that is said once, on that ship
    const stuck = flight && s.launched && !s.over && !s.canStay && !(s.vessel.landed && s.body === P.planet) && ships.length > 1 ? s.burning() ? `${s.nameOf(s.vessel)} has its engine on. Cut it before you fly another ship.` : `${s.nameOf(s.vessel)} is not in a safe orbit. If you left it now, it would be lost.` : null;
    if (stuck) for (const x of ships) if (x.why && !/^Nobody/.test(x.why)) x.why = null;
    const order = Object.values(P.bodies); ships.sort((a, b) => b.mine - a.mine || order.indexOf(a.body) - order.indexOf(b.body));
    return { t: s.t, ships, stuck };
  }

  /* ---------- The map ---------- */
  const LOOK = { sun: 'star-sun', osta: 'planet-home', pim: 'planet-moon', rusk: 'planet-rust', crumb: 'planet-crumb', orla: 'planet-gas', sleet: 'planet-ice' };
  const NIGHT = '#141a30', GOLD = '#ffb02e', TEAL = '#7fe0d4', PALE = 'rgba(246,239,224,.28)', TEXT = '#f6efe0', TAU = Math.PI * 2;
  function place(b, t) { let x = 0, y = 0; for (; b.up; b = b.up) { const m = P.bodyState(b, t); x += m.x; y += m.y; } return { x, y }; }
  const within = (b, hub) => { for (; b; b = b.up) if (b === hub) return true; return false; };
  const farKid = b => b.kids.reduce((m, k) => Math.max(m, k.dist), 0);
  /* How many metres from the middle of a world to the edge of the map. */
  function reach(on, data) {
    if (on === P.sun) return 1.12 * Math.max(...on.kids.filter(k => k.dist < 2e9 || data.ships.some(s => within(s.body, k))).map(k => k.dist));
    const here = data.ships.filter(s => s.body === on).map(s => s.v.landed ? 0 : Math.min(new P.Orbit(on, s.v, data.t).apo, on.soi || 1e9)), kids = !here.length;
    return Math.max(on.radius * 1.7, ...here.map(r => r * 1.2), kids ? farKid(on) * 1.15 : 0);
  }
  /* Draws the map with world `on` in the middle, and returns where the ships and the worlds are on it, to click on. */
  function map(ctx, W, H, data, on, chosen) {
    ctx.fillStyle = NIGHT; ctx.fillRect(0, 0, W, H); ctx.fillStyle = 'rgba(255,246,224,.5)';
    for (let i = 0; i < 130; i++) { const r = Math.sin(i * 127.1) * 43758.5, q = Math.sin(i * 311.7) * 24634.6; ctx.fillRect((r - Math.floor(r)) * W, (q - Math.floor(q)) * H, 1.4, 1.4); }
    const t = data.t, k = Math.min(W, H) / 2 / reach(on, data), mid = place(on, t), at = (x, y) => [W / 2 + (x - mid.x) * k, H / 2 - (y - mid.y) * k], hits = [], taken = [];
    const label = (x, y, text, colour = TEXT, gap = 14, bold = false) => {
      ctx.font = `${bold ? 700 : 500} 15px Barlow, sans-serif`; ctx.textBaseline = 'middle'; const w = ctx.measureText(text).width, left = x + gap + w > W - 8, l = left ? x - gap - w : x + gap;
      for (let n = 0; n < 12 && taken.some(u => l < u[0] + u[1] && u[0] < l + w && Math.abs(u[2] - y) < 19); n++) y += 7; taken.push([l, w, y]);
      ctx.textAlign = 'left'; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.strokeStyle = NIGHT; ctx.strokeText(text, l, y); ctx.fillStyle = colour; ctx.fillText(text, l, y);
    };
    const worlds = Object.values(P.bodies).map(b => ({ b, p: place(b, t) })).filter(({ b }) => b === on || within(b, on) && b.dist * k > 14 || on.up && b === on.up);
    for (const { b } of worlds) if (b !== on && b.up === on) { const c = at(mid.x, mid.y); ctx.strokeStyle = PALE; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(...c, b.dist * k, 0, TAU); ctx.stroke(); }
    // The paths go under the worlds, the chosen one last
    const list = [...data.ships].sort((a, b) => (a.id === chosen) - (b.id === chosen));
    for (const s of list) if (within(s.body, on) && !s.v.landed && (s.body === on || s.body.dist * k > 14)) {
      const o = new P.Orbit(s.body, s.v, t), m = place(s.body, t); ctx.strokeStyle = s.id === chosen ? GOLD : TEAL; ctx.lineWidth = s.id === chosen ? 3 : 2; ctx.globalAlpha = s.id === chosen ? 1 : 0.7; ctx.beginPath();
      if (o.a > 0) { const e0 = o.anomaly(t); for (let i = 0; i <= 240; i++) { const q = o.at(e0 + TAU * i / 240); if (o.apo > s.body.soi && Math.hypot(q.x, q.y) > s.body.soi) { ctx.stroke(); ctx.beginPath(); continue; } ctx.lineTo(...at(q.x + m.x, q.y + m.y)); } }
      ctx.stroke(); ctx.globalAlpha = 1;
    }
    for (const { b, p } of worlds) {
      const [x, y] = at(p.x, p.y), r = Math.max(b.radius * k, b === P.sun ? 14 : b.up === P.sun ? 7 : 5); if (x < -r || x > W + r || y < -r || y > H + r) continue;
      if (b.atmo && r > 20) { ctx.fillStyle = 'rgba(112,190,222,.22)'; ctx.beginPath(); ctx.arc(x, y, (b.radius + b.atmo.top) * k, 0, TAU); ctx.fill(); }
      Art.world(ctx, LOOK[b.id], x, y, r / (SpaceSprites.sprites[LOOK[b.id]].radius || 0.5), b.up ? -Math.atan2(p.y, p.x) : 0, -P.turnOf(b, t));
      hits.push({ world: b, x, y, r: Math.max(r, 16) }); if (r < 60) label(x, y, b === P.sun ? 'Sun' : b.name, TEXT, r + 8); else { ctx.font = '600 18px Barlow, sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 5; ctx.strokeStyle = NIGHT; ctx.strokeText(b.name, x, y); ctx.fillStyle = TEXT; ctx.fillText(b.name, x, y); }
    }
    const far = new Map();
    for (const s of list) {
      const m = place(s.body, t); if (!within(s.body, on)) continue;
      if (s.body !== on && s.body.dist * k <= 14 || s.body.radius * k < 14) { const top = [...worlds].filter(w => within(s.body, w.b)).pop(); if (top) { const f = far.get(top.b) || []; f.push(s); far.set(top.b, f); } continue; } // too small to show one by one
      const [x, y] = at(m.x + s.v.x, m.y + s.v.y); Art.draw(ctx, 'icon-ship', x, y, s.id === chosen ? 32 : 24, 1, { turn: s.v.landed ? Math.PI / 2 - Math.atan2(s.v.y, s.v.x) : Math.PI / 2 - Math.atan2(s.v.vy, s.v.vx) });
      hits.push({ ship: s, x, y, r: 18 }); label(x, y, s.name, s.id === chosen ? GOLD : TEXT, 18, s.id === chosen);
    }
    for (const [b, f] of far) { const [x, y] = at(...Object.values(place(b, t))); label(x, y + 18, f.length > 1 ? count(f.length, 'ship') : f[0].name, f.some(s => s.id === chosen) ? GOLD : TEAL, 16, true); }
    return hits;
  }
  /* A ship as it is now, standing up, in a box of w by h. */
  function portrait(ctx, w, h, v, scale) {
    const l = Math.min(...v.parts.map(p => p.x - p.w / 2)), r = Math.max(...v.parts.map(p => p.x + p.w / 2)), b = Math.min(...v.parts.map(p => p.y - p.h / 2)), t = Math.max(...v.parts.map(p => p.y + p.h / 2)), k = Math.min(w / (r - l), h / (t - b), 26);
    for (const p of v.parts) { ctx.save(); ctx.translate(w / 2 + (p.x - (l + r) / 2) * k, h / 2 - (p.y - (b + t) / 2) * k); ctx.scale(k, k); Art.part(ctx, p, k * scale); ctx.restore(); }
  }
  return { look, map, portrait, count, within };
})();
