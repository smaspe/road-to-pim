/* Everything on screen about other ships: the meeting panel, the list of ships, the marks in the flight view and
   on the map, and the store that keeps ships in orbit between flights. Reads the sim and calls the methods of docking.js. */
const DockView = (() => {
  'use strict';
  const { clamp, wrap } = Physics, $ = id => document.getElementById(id), GOLD = '#ffb02e', TEAL = '#7fe0d4', PAPER = '#f6efe0', NIGHT = '#171d3a', PUMP = 250; // kg of fuel moved each second
  const set = (id, s) => { const e = $(id); if (e.textContent !== s) e.textContent = s; }, show = (id, on) => { if ($(id).hidden === !!on) $(id).hidden = !on; };
  let api = null, held = 0, age = 0, clock = 0, twist = 0, near = 0, aside = 0, tip = null, marks = 0; // marks: until when the ports are marked from further off
  const CLOSE = 330; // metres. From here ports are marked, and the view stands still with the other ship

  /* ---------- Ships between flights ---------- */
  const keyFor = log => 'flight-world:' + (log && log.id || 'sandbox');
  const world = {
    read(log) { try { return JSON.parse(localStorage.getItem(keyFor(log))); } catch { return null; } },
    write(log, w) { try { if (w) localStorage.setItem(keyFor(log), JSON.stringify(w)); else localStorage.removeItem(keyFor(log)); } catch { /* not kept */ } }
  };
  const keep = sim => world.write(sim.log, sim.leave());
  /* The world a new flight starts in: this one as it stands now, or the stored one if this flight belongs to another game. */
  const next = (sim, log) => sim && (sim.launched || sim.ships.length) && keyFor(sim.log) === keyFor(log) ? sim.leave() : world.read(log);

  function welcome(sim) { // on the pad
    const n = sim.ships.length, s = sim.targetShip; if (n) api?.toast(s ? `${sim.nameOf(s.v)} is up there. You are aiming for it` : `${count(n, 'ship')} up there`);
  }

  /* ---------- Words ---------- */
  const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
  function placeOf(sim, body, v, rail) {
    if (v.landed) return BaseView.placeOf(sim, body, v);
    const o = rail ? rail.orbit : new Physics.Orbit(body, v, sim.t), km = r => Math.round((r - body.radius) / 1e3).toLocaleString('en'), a = km(o.peri), b = km(o.apo);
    return !isFinite(o.apo) ? `Leaving ${body.name}` : `${body.name}, ${a === b ? a : a + ' to ' + b} km up`;
  }
  const what = v => { if (v.landed) return BaseView.what(v); const n = Docking.owners(v).length, f = Docking.freePorts(v).length; return [n > 1 ? `${n} launches joined` : count(v.parts.length, 'part'), ...(Crew.cabins(v).length ? [Crew.people(v) ? `${Crew.people(v)} aboard` : 'nobody aboard'] : []), f ? count(f, 'free port') : 'no free port'].join(', '); };

  /* ---------- The panel ---------- */
  function panel(sim, dt) {
    const s = sim.targetShip, live = !sim.over && sim.launched, docked = live && sim.docked, r = s && s.body === sim.body && sim.rel(s), ground = s && s.v.landed, base = BaseView.panel(sim), on = live && (docked || s || base) && !$('land').offsetParent;
    show('meet', on); show('hold-match', s && live && !ground); show('hold-target', s && live);
    set('ships', sim.ships.length ? `Ships (${sim.ships.length})` : 'Ships'); show('ships', sim.ships.length);
    show('dockkeys', sim.ships.length || Docking.freePorts(sim.vessel).length || sim.hasPuffers);
    rcs(sim, live); if (!on) return;
    show('meetfar', s && !base); show('meetfuel', docked && !s && !base);
    if (base) return;
    if (s) {
      set('meetname', sim.nameOf(s.v));
      const down = r && ground && BaseView.rows(sim);
      if (!r) { set('meetdist', s.body.name); set('meetrow1', ground ? 'on the ground there' : 'in orbit there'); set('meetrow2', ''); }
      else if (down) ['meetdist', 'meetrow1', 'meetrow2'].forEach((id, i) => set(id, down[i]));
      else {
        const L = r.d < (sim.jets ? 600 : CLOSE) && sim.lineUp(), close = (r.wx * r.dx + r.wy * r.dy) / r.d, speed = Math.abs(close);
        set('meetdist', L ? (L.gap < 100 ? L.gap.toFixed(1) + ' m' : Math.round(L.gap) + ' m') : Units.dist(r.d));
        set('meetrow1', r.w < 0.05 ? 'Holding still' : `${speed < 10 ? speed.toFixed(1) : Math.round(speed)} m/s ${close < 0 ? 'apart' : 'closer'}`);
        const side = Math.sqrt(Math.max(0, r.w ** 2 - close ** 2)); set('meetrow2', r.d < 2e4 && side >= 0.05 ? `${side < 10 ? side.toFixed(1) : Math.round(side)} m/s sideways` : '');
      }
      ports(sim, ground ? [] : Docking.freePorts(sim.vessel), Docking.freePorts(s.v), r && r.d < 600);
    } else {
      const t = sim.tanks(); set('meetname', sim.nameOf(sim.vessel)); const bar = (id, a, b) => { $(id).style.width = b ? 100 * a / b + '%' : '0'; set(id + 'kg', b ? `${Math.round(a).toLocaleString('en')} kg` : 'no tanks'); };
      bar('ours', t.ours, t.oursMax); bar('rest', t.rest, t.restMax); $('take').disabled = !(t.rest > 0.5 && t.ours < t.oursMax - 0.5); $('give').disabled = !(t.ours > 0.5 && t.rest < t.restMax - 0.5);
      set('ourname', sim.book[sim.own].name);
    }
  }
  /* The switch for the thrusters stands with our own ship's stages, because it is about our ship, wherever we are. */
  const inAir = sim => !!sim.body.atmo && sim.alt < sim.body.atmo.top;
  function rcs(sim, live) {
    show('jets', live && sim.hasPuffers && !sim.vessel.landed && (!inAir(sim) || sim.jets)); $('jets').setAttribute('aria-checked', sim.jets); $('jets').disabled = !sim.jetForce;
    set('jetsay', !sim.jetForce ? 'No fuel is left for the small thrusters' : sim.jets ? 'On. The arrow keys move your ship' : 'Off. Small thrusters that move your ship');
    set('jetkg', `${Math.round(sim.jetFuel).toLocaleString('en')} kg`);
    const stop = live && sim.jets && sim.jetForce > 0 && (sim.still || beside(sim)); show('stay', stop); if (stop) { set('staysay', 'Stop beside ' + sim.nameOf(sim.targetShip.v)); $('stay').setAttribute('aria-pressed', sim.still); }
  }
  /* The ports to choose from, numbered as in the view. Theirs if there is a choice, or else ours. O goes through every pair. */
  let made = '';
  function ports(sim, ours, theirs, near) {
    show('ports', ours.length * theirs.length > 1); if (ours.length * theirs.length < 2) return;
    const own = theirs.length < 2, list = own ? ours : theirs, now = near && sim.pair(), at = now ? list.indexOf(own ? now.mine : now.theirs) : -1, key = `${own} ${list.length} ${at} ${near}`; if (key === made) return; made = key;
    set('portsay', own ? 'Use your port' : 'Dock at port'); $('ports').className = near ? '' : 'off'; $('ports').title = near ? 'The chosen port is gold in the view' : 'Choose a port once you are within 600 m';
    $('portlist').replaceChildren(...list.map((_, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = i + 1; b.disabled = !near; b.setAttribute('aria-pressed', i === at); b.setAttribute('aria-label', `Port ${i + 1}`); b.onclick = () => { api.port(own, i); b.blur(); }; return b; }));
  }
  /* Which ports are to meet, in words. */
  function choice(sim) {
    const { mine, theirs } = sim.pair() || {}; if (!mine) return '';
    const a = Docking.freePorts(sim.vessel), b = Docking.freePorts(sim.targetShip.v), i = a.indexOf(mine) + 1, j = b.indexOf(theirs) + 1;
    return a.length < 2 ? `Docking port ${j} of ${b.length}` : b.length < 2 ? `Using your port ${i} of ${a.length}` : `Your port ${i} of ${a.length} goes to their port ${j} of ${b.length}`;
  }
  function choose(sim, own, i) { const p = sim.setPort(own, i); if (p) { marks = clock + 4; api.toast(choice(sim)); } }
  /* The list of ships. Built when it opens, so that names can be typed over in peace. */
  function list(sim) {
    const box = $('fleet'); box.textContent = '';
    for (const s of [...sim.ships].sort((a, b) => sim.shipId(a) - sim.shipId(b))) {
      const id = sim.shipId(s), li = document.createElement('li'), name = document.createElement('input'), about = document.createElement('span'), row = document.createElement('div');
      name.value = sim.nameOf(s.v); name.maxLength = 28; name.setAttribute('aria-label', 'Name of this ship'); name.onchange = () => { const n = name.value.trim(); if (n) sim.book[id].name = n; name.value = sim.nameOf(s.v); keep(sim); };
      name.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); name.blur(); } };
      about.textContent = `${placeOf(sim, s.body, s.v, s.rail)}. ${what(s.v)[0].toUpperCase()}${what(s.v).slice(1)}.`;
      const b = (label, run, cls) => { const e = document.createElement('button'); e.type = 'button'; e.textContent = label; if (cls) e.className = cls; e.onclick = () => run(e); row.append(e); return e; };
      const aimed = sim.target === id;
      if (!s.v.landed || s.body !== Physics.planet && !(sim.baseHere()?.list || []).includes(s.v)) b(aimed ? 'Stop aiming' : 'Aim for it', () => { sim.setTarget(aimed ? null : id); close(); if (!aimed && s.v.landed && sim.goal !== s.body.id) api.goTo(s.body.id); if (!aimed) api.toast(`Aiming for ${sim.nameOf(s.v)}`); }, aimed ? '' : 'main');
      b('Fly it', () => { const no = sim.flyShip(id); if (no) { set('fleetsay', no); return; } if (sim.vessel.landed && sim.goal === sim.body.id) sim.goal = 'osta'; keep(sim); close(); api.toast(`You are flying ${sim.nameOf(sim.vessel)}`, true); });
      b('Remove', e => { if (e.dataset.sure) { sim.ships.splice(sim.ships.indexOf(s), 1); if (aimed) sim.setTarget(null); keep(sim); list(sim); set('fleetsay', ''); } else { e.dataset.sure = 1; e.textContent = 'Really remove?'; } }, 'quiet');
      li.append(name, about, row); box.append(li);
    }
    show('nofleet', !sim.ships.length);
  }
  const close = () => $('fleetbox').close();

  /* ---------- Keys ---------- */
  /* The keys that RCS has to itself, and the way each moves the ship on the screen. To use others, change them here, in the Controls list and in WAY in lessons.js. */
  const RCS = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
  const act = {
    t(sim) {
      if (sim.jets) { sim.jets = false; sim.still = false; return api.toast('RCS off'); }
      if (!sim.hasPuffers) return api.toast('This ship has no RCS thrusters');
      if (!sim.jetForce) return api.toast('No fuel for the RCS thrusters');
      if (sim.vessel.landed) return api.toast('RCS thrusters are for space');
      sim.jets = true; if (innerWidth < 1200) api.tidy(); api.toast('RCS on. The arrow keys move your ship');
    },
    y(sim) { // the thrusters bring us to rest beside the target and keep us there, until the pilot pushes or presses it again
      if (!sim.jets) return sim.hasPuffers && beside(sim) ? api.toast('RCS is off. Press T to switch it on') : undefined;
      if (!sim.still && !beside(sim)) return api.toast('No ship is near enough to stop beside');
      sim.still = !sim.still; api.toast(sim.still ? `Stopping beside ${sim.nameOf(sim.targetShip.v)}` : 'Drifting freely again');
    },
    v(sim) { api.pause(true); set('fleetsay', ''); list(sim); $('fleetbox').showModal(); $('fleetbox').querySelector('li button, .plain').focus(); },
    u(sim) { if (!sim.undock()) api.toast('Nothing is docked'); },
    o(sim) { if (!sim.targetShip) return api.toast('No ship to aim for'); if (!sim.nextPort()) return api.toast('No free port'); marks = clock + 4; api.toast(choice(sim)); },
    c(sim) { CrewView.open(sim); },
    5(sim) { if (sim.targetShip) sim.setHold('match'); }, 6(sim) { if (sim.targetShip) sim.setHold('target'); }
  };
  /* RCS that is off stays off: its keys then only say why nothing happens. */
  function rcsKey(sim, k) {
    if (!RCS[k] || sim.jets || sim.over) return;
    if (!sim.hasPuffers) return api.toast('Arrow keys are for RCS, which this ship lacks. A and D turn it');
    if (!sim.launched || sim.vessel.landed || inAir(sim)) return api.toast('Arrow keys are for RCS, in space. A and D turn the ship');
    api.toast(sim.jetForce ? 'RCS is off. Press T to switch it on' : 'No fuel for the RCS thrusters');
  }
  function press(sim, k) { // true when the key was ours
    if (!act[k] || sim.over) return false;
    act[k](sim); return true;
  }

  /* ---------- Each frame, before time moves ---------- */
  function tick(sim, dt, keys) {
    let x = 0, y = 0; if (sim.jets) for (const k in RCS) if (keys.has(k)) { x += RCS[k][0]; y += RCS[k][1]; }
    sim.setNudge(x, y);
    const dir = held || (keys.has('g') ? 1 : 0) - (keys.has('j') ? 1 : 0); if (dir && sim.docked && !sim.over) sim.pump(dir * PUMP * dt);
    if ((age += dt) > 3) { age = 0; keep(sim); }
  }
  const NEWS = {
    docked: e => [`Docked at ${e.name}!`, true], undocked: e => [`Undocked${e.name ? ' from ' + e.name : ''}`], latch: () => ['Contact'], handover: e => [`Nobody is left in ${e.from}. You are flying ${e.name}`, true],
    bump: e => [`Bump, at ${e.speed.toFixed(1)} m/s${e.speed > Docking.CATCH.speed ? '. Too fast for the ports to catch' : ''}`], shiplost: e => [`${e.name} is lost`],
    course: e => [`On course. You pass within ${Units.dist(e.dist)}. Engine cut for you`], miss: () => ['Engine cut for you. The next burn is worked out'], matched: () => ['Speeds matched. Engine cut for you'], ...BaseView.NEWS
  };
  function news(sim, e) { if (e.type === 'moved') CrewView.news(sim, e); const n = NEWS[e.type]; if (!n) return; api.toast(...n(e)); if (/docked|shiplost|settled/.test(e.type)) keep(sim); }

  /* ---------- In the flight view ---------- */
  /* Close to a ship in flight, where a landing is not what the pilot is busy with. */
  const meeting = sim => { const s = sim.targetShip; return !!s && s.body === sim.body && !s.v.landed && sim.rel(s).d < 2e4; };
  const beside = sim => meeting(sim) && sim.rel(sim.targetShip).d < 1000; // near enough for the small thrusters to stop there
  /* Where the camera looks: turned by `turn`, no closer than `most` pixels per metre, and with our ship moved on the screen by place(z).
     Beside a ship in flight the view stands still with that ship, and ours moves through it. If the view followed ours, a push
     would seem to move the other one. It moves on only when ours comes near the edge, or when both fit at the next larger size. */
  const EDGE = 58; // pixels round our ship that stay free, for the arrow keys
  let frame = null; // { s: the other ship, size, x, y: the middle of the view, in metres from it, to the right and up; gx, gy: where that middle is going }
  function camera(sim, W, H, dt, cap, even) {
    clock += dt; const s = BaseView.neighbour(sim) || sim.targetShip, r = s && s.body === sim.body && sim.rel(s), goal = wrap(sim.viewUp - sim.up);
    twist = sim.fix != null ? goal : twist * Math.exp(-dt * 2);
    const both = r && r.d < (sim.jets ? CLOSE : 260), fresh = near < 0.05; near += ((both ? 1 : 0) - near) * Math.min(1, dt * 2.5);
    if (!both) { frame = null; return { turn: twist, near, aside, most: Infinity, ship: null }; }
    const box = $($('land').hidden ? 'meet' : 'land').getBoundingClientRect(), keys = $('keys'), to = box.width && box.left > W / 2 ? box.left : W; if (fresh && innerWidth < 1200) api.tidy();
    const list = keys.open ? keys.getBoundingClientRect().right : 0, from = to - list > 400 ? list : 0, room = to - from; aside = (from + to - W) / 2; // the middle of what the panels leave free
    const a = Math.atan2(r.dy, r.dx) - sim.viewUp, right = -Math.sin(a) * r.d, ahead = Math.cos(a) * r.d, wide = Math.abs(right), tall = Math.abs(ahead), size = 2 * (s.v.reach + sim.vessel.reach); // the way to it on the screen
    if (s.v.landed) { frame = null; const most = Math.min(room * (room < W ? 0.7 : 0.46) / (wide + size), H * 0.62 / (tall + size)); return { turn: twist, near, aside, most: Math.max(most > 12 ? even(most * 0.8) : most, 1.2), ship: s }; }
    const top = 70, low = H - 62, mid = (top + low) / 2, reach = s.v.reach + sim.vessel.reach;
    const step = m => { const e = even(m * 0.8); return Math.min(cap, e >= 10 ? e : 10 / 1.6 ** Math.ceil(Math.log(10 / m) / Math.log(1.6))); }, fits = step(Math.max(1.2, Math.min((room - 2 * EDGE) / (wide + reach), (low - top - 2 * EDGE) / (tall + reach)))); // steps, so that the size holds still too
    const off = frame && (Math.abs(-right - frame.gx) * frame.size > room / 2 - EDGE || Math.abs(-ahead - frame.gy) * frame.size > (low - top) / 2 - EDGE);
    if (!frame || frame.s !== s) frame = { s, size: fits, x: -right / 2, y: -ahead / 2, gx: -right / 2, gy: -ahead / 2 };
    else if (off || fits > frame.size * 1.01) Object.assign(frame, { size: fits, gx: -right / 2, gy: -ahead / 2 });
    const k = 1 - Math.exp(-dt * 2.5), f = frame; f.x += (f.gx - f.x) * k; f.y += (f.gy - f.y) * k;
    return { turn: twist, near, aside, most: f.size, ship: s, place: z => [clamp((from + to) / 2 + (-right - f.x) * z, from + EDGE, to - EDGE) - W / 2, clamp(mid - (-ahead - f.y) * z, top + EDGE / 2, low - EDGE / 2)] };
  }
  function ships(ctx, sim, at, z) { for (const s of sim.ships) if (s.body === sim.body) Scene.ship(ctx, sim, s.v, at, z, false); }
  function puffs(ctx, sim, z) { // called inside the ship's own drawing frame: metres, nose up
    const v = sim.vessel, j = v.jet; if (!j || !sim.jetting) return;
    const c = Math.cos(v.angle), s = Math.sin(v.angle), up = -(j.x * c + j.y * s), right = -(j.x * s - j.y * c), n = 1 + Math.floor(clock * 14) % 3, k = Math.min(1, Math.hypot(up, right)); if (k < 0.03) return;
    for (const p of sim.puffers()) { const out = Math.sign(p.x - v.cx) || 1; if (right * out < -0.3 && Math.abs(right) > Math.abs(up)) continue; // gas never blows through the ship
      ctx.save(); ctx.translate(p.x - v.cx + out * 0.1, v.cy - p.y); ctx.rotate(Math.atan2(-up, right)); ctx.globalAlpha = 0.9; Art.draw(ctx, 'puff-' + n, 0, 0, Math.max(0.5 + 0.5 * k, 22 / z), z); ctx.restore(); } // the picture blows to the right. Never too small to see
  }
  function tag(ctx, text, x, y, colour = PAPER, align = 'center') { ctx.font = '500 14px Rubik, sans-serif'; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = NIGHT; ctx.strokeText(text, x, y); ctx.fillStyle = colour; ctx.fillText(text, x, y); }
  function arrow(ctx, x, y, dx, dy, len, colour, w = 3) {
    ctx.strokeStyle = ctx.fillStyle = colour; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + dx * (len - 6), y + dy * (len - 6)); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + dx * len, y + dy * len); ctx.lineTo(x + dx * (len - 10) - dy * 6, y + dy * (len - 10) + dx * 6); ctx.lineTo(x + dx * (len - 10) + dy * 6, y + dy * (len - 10) - dx * 6); ctx.fill();
  }
  /* Something off the screen: an arrow to it at the edge, with words beside it, clear of our own speed arrow. */
  function edge(ctx, W, H, [mx, my], [tx, ty], words, low, top) {
    const a = Math.atan2(ty - my, tx - mx), c = Math.cos(a), n = Math.sin(a), k = Math.min((c > 0 ? W - 40 - mx : mx - 40) / Math.abs(c || 1e-9), (n > 0 ? H - low - my : my - top) / Math.abs(n || 1e-9), 260), x = mx + c * k, y = my + n * k, left = n < 0 ? 1 : -1;
    arrow(ctx, x - c * 26, y - n * 26, c, n, 26, GOLD, 4); if (words) tag(ctx, words, clamp(x - c * 13 - (words.length * 3.8 + 18) * Math.min(1, Math.abs(n) * 1.6), 90, W - 90), clamp(y - n * 13 - left * c * 22, top, H - low), GOLD);
  }
  /* Marks on top of the view. on(x, y) turns a place in the world into a place on the screen. */
  function overlay(ctx, W, H, sim, on, z) {
    const s = sim.targetShip; tip = sim.tip; if (sim.over || !sim.launched) return;
    if (sim.vessel.landed || sim.site) return BaseView.overlay(ctx, W, H, sim, on, z, { tag, edge, arrow });
    if (!s || s.body !== sim.body) { if (sim.jets) pad(ctx, sim, on, z); return; }
    const r = sim.rel(s), v = sim.vessel, [tx, ty] = on(s.v.x, s.v.y), [mx, my] = on(v.x, v.y), name = sim.nameOf(s.v), low = 46, top = 74;
    if (tx < 24 || tx > W - 24 || ty < top || ty > H - low) edge(ctx, W, H, [mx, my], [tx, ty], r.d < 1e6 ? `${name}, ${Units.dist(r.d)}` : '', low, top);
    else if (z * s.v.reach < 14) { ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(tx, ty, 15, 0, 7); ctx.stroke(); tag(ctx, name, tx, ty - 28, GOLD); }
    const L = (r.d < CLOSE || r.d < 600 && (sim.jets || clock < marks)) && sim.lineUp();
    if (L) {
      for (const p of Docking.freePorts(s.v)) port(ctx, on, Docking.portAt(s.v, p), p, z, 'rgba(255,176,46,.55)');
      const { mine, theirs } = sim.pick, go = Math.min(L.gap, 14), end = on(L.theirs.x + Math.cos(L.theirs.angle) * go, L.theirs.y + Math.sin(L.theirs.angle) * go), a = on(L.theirs.x, L.theirs.y);
      ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.setLineDash([5, 6]); ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...end); ctx.stroke(); ctx.setLineDash([]);
      port(ctx, on, L.theirs, theirs, z, GOLD, true); port(ctx, on, L.mine, mine, z, TEAL, true);
      for (const [u, chosen, colour] of [[s.v, theirs, GOLD], [v, mine, TEAL]]) { const all = Docking.freePorts(u); if (all.length > 1) all.forEach((p, i) => { const q = Docking.portAt(u, p), [x, y] = on(q.x, q.y), [ex, ey] = on(q.x + Math.cos(q.angle), q.y + Math.sin(q.angle)), d = Math.hypot(ex - x, ey - y) || 1, k = p === chosen ? 15 : 12; number(ctx, x + (ex - x) / d * k, y + (ey - y) / d * k, i + 1, p === chosen ? colour : null); }); } // which is which, when there is a choice
    }
    if (L && sim.magnet()) pull(ctx, on, L);
    if (r.d < 3000 && r.w > 0.03) drift(ctx, sim, on, z, r, L);
    if (sim.jets) pad(ctx, sim, on, z, s);
  }
  /* The ports draw together by themselves: rings close in on them for as long as it lasts. */
  function pull(ctx, on, L) {
    const [x, y] = on((L.mine.x + L.theirs.x) / 2, (L.mine.y + L.theirs.y) / 2);
    for (let i = 0; i < 3; i++) { const k = (clock * 1.3 + i / 3) % 1; ctx.globalAlpha = Math.min(1, 3 * k); ctx.strokeStyle = GOLD; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, 58 - 44 * k, 0, 7); ctx.stroke(); }
    ctx.globalAlpha = 1; tag(ctx, 'The ports pull together', x, y - 74, GOLD);
  }
  /* Where we are heading, as the other ship sees it. Close by, the line ends where our port will be in ten seconds, or when it gets to theirs, so each push visibly moves its tip. */
  const LOOK = 10;
  function drift(ctx, sim, on, z, r, L) {
    const v = sim.vessel, [mx, my] = on(v.x, v.y);
    if (!L || r.d > CLOSE) { const [ex, ey] = on(v.x + r.wx, v.y + r.wy), d = Math.hypot(ex - mx, ey - my) || 1, c = (ex - mx) / d, n = (ey - my) / d, from = Math.max(z * v.reach, 16) + 6; arrow(ctx, mx + c * from, my + n * from, c, n, clamp(12 + r.w * 14, 14, 90), TEAL); return; }
    const close = (r.wx * (L.theirs.x - L.mine.x) + r.wy * (L.theirs.y - L.mine.y)) / (L.gap || 1), far = Math.min(LOOK, close > 0 ? L.gap / close : LOOK), to = { x: L.mine.x + r.wx * far, y: L.mine.y + r.wy * far, angle: L.mine.angle }, a = on(L.mine.x, L.mine.y), b = on(to.x, to.y), d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d < 5) return;
    const c = (b[0] - a[0]) / d, n = (b[1] - a[1]) / d; for (const [colour, w, dash] of [['rgba(23,29,58,.6)', 6, []], [TEAL, 3, [2, 5]]]) { ctx.setLineDash(dash); ctx.strokeStyle = colour; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); } ctx.setLineDash([]); // dark below, to show against land
    port(ctx, on, to, sim.pick.mine, z, 'rgba(127,224,212,.6)'); if (d > 16) arrow(ctx, b[0] - c * 14, b[1] - n * 14, c, n, 14, TEAL);
  }
  /* The four arrow keys round our ship, each on the side to which it moves it. The one the guide asks for beats, the one held down lights up and steps out. */
  function pad(ctx, sim, on, z, s) {
    if (sim.latch || sim.magnet()) return; // hands off
    const v = sim.vessel, [mx, my] = on(v.x, v.y), g = tip && tip.push, from = Math.max(z * v.reach, 18) + 25, [tx, ty] = s ? on(s.v.x, s.v.y) : [0, 0], wide = s ? z * s.v.reach + 20 : 0;
    for (const [x, y] of Object.values(RCS)) {
      const down = x && sim.nudge.x === x || y && sim.nudge.y === y, ask = g && g.x === x && g.y === y, d = from + (down ? 7 : ask ? 3 + 3 * Math.sin(clock * 6) : 0), px = mx + x * d, py = my - y * d;
      if (!down && !ask && Math.hypot(px - tx, py - ty) < wide) continue; // the other ship is in the way
      keycap(ctx, px, py, x, y, down ? TEAL : ask ? GOLD : null);
      if (down) for (let i = 0; i < 3; i++) { const k = (clock * 2.4 + i / 3) % 1, q = d + 20 + k * 26, ux = mx + x * q, uy = my - y * q; ctx.globalAlpha = 1 - k; ctx.strokeStyle = TEAL; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(ux - x * 5 - y * 8, uy + y * 5 - x * 8); ctx.lineTo(ux, uy); ctx.lineTo(ux - x * 5 + y * 8, uy + y * 5 + x * 8); ctx.stroke(); ctx.globalAlpha = 1; }
    }
  }
  function port(ctx, on, at, p, z, colour, strong) {
    const half = (p.face & 1 ? p.h : p.w) / 2, c = Math.cos(at.angle), n = Math.sin(at.angle), a = on(at.x - n * half, at.y + c * half), b = on(at.x + n * half, at.y - c * half);
    ctx.strokeStyle = colour; ctx.lineWidth = strong ? 4 : 3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); ctx.lineCap = 'butt';
  }
  function number(ctx, x, y, n, colour) { ctx.fillStyle = colour || NIGHT; ctx.beginPath(); ctx.arc(x, y, colour ? 9 : 8, 0, 7); ctx.fill(); if (!colour) { ctx.strokeStyle = 'rgba(246,239,224,.5)'; ctx.lineWidth = 1.5; ctx.stroke(); } ctx.font = '700 12px Rubik, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = colour ? '#26323d' : PAPER; ctx.fillText(n, x, y + 0.5); }
  function keycap(ctx, x, y, gx, gy, lit) {
    const h = lit ? 14 : 11; ctx.fillStyle = lit || 'rgba(38,50,61,.92)'; ctx.beginPath(); ctx.roundRect(x - h, y - h, 2 * h, 2 * h, 6); ctx.fill(); if (!lit) { ctx.strokeStyle = 'rgba(246,239,224,.5)'; ctx.lineWidth = 1.5; ctx.stroke(); }
    const n = lit ? 17 : 14; arrow(ctx, x - gx * n / 2, y + gy * n / 2, gx, -gy, n, lit ? '#26323d' : PAPER, lit ? 3.5 : 2.5);
  }

  /* ---------- On the map ---------- */
  /* at(x, y) places a point seen from Loam's centre. hub is where the ship's world is. Returns true when it has marked the way to a target. */
  function map(ctx, sim, at, label, centreOf, side) { // side says which way a name points
    const s = sim.targetShip; BaseView.map(ctx, sim, at, label, centreOf, side);
    for (const u of sim.ships) {
      if (u.v.landed) continue;
      const c = centreOf(u.body), aim = u === s, colour = aim ? GOLD : 'rgba(246,239,224,.5)';
      if (u.rail) { const o = u.rail.orbit; if (o.a > 0) { ctx.strokeStyle = aim ? 'rgba(246,239,224,.85)' : 'rgba(246,239,224,.25)'; ctx.lineWidth = 1.5; ctx.setLineDash(aim ? [2, 5] : []); ctx.beginPath(); for (let i = 0; i <= 160; i++) { const p = o.at(i / 160 * Math.PI * 2); ctx.lineTo(...at(p.x + c.x, p.y + c.y)); } ctx.stroke(); ctx.setLineDash([]); } }
      const [x, y] = at(u.v.x + c.x, u.v.y + c.y); ctx.fillStyle = colour; ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4); ctx.fillRect(-5, -5, 10, 10); ctx.restore(); label(x, y, sim.nameOf(u.v), side(x));
    }
    if (!s || s.v.landed || s.body !== sim.body || sim.vessel.landed || sim.over) return false;
    const c = centreOf(sim.body), o = sim.path()[0].orbit, spot = (p, id, text) => { const [x, y] = at(p.x + c.x, p.y + c.y); Art.draw(ctx, id, x, y, 26, 1); label(x, y, text, side(x)); };
    const m = sim.meeting(), k = !(m && m.dist < 1.2e4) && sim.meetPlan();
    if (m && m.dist < 1.2e4 && m.t > sim.t && sim.rel(s).d > 3e3) spot(o.state(m.t), 'icon-target-ship', `${sim.nameOf(s.v)} within ${Units.dist(m.dist)}, in ${Units.time(m.t - sim.t)}`);
    else if (k && !k.wrong && k.t > sim.t) spot(o.state(k.t), 'icon-burn', `Burn ${k.dv > 0 ? 'forward' : 'backward'} here for ${sim.nameOf(s.v)}`);
    return true;
  }

  function init(a) {
    api = a; CrewView.init({ ...a, keep: () => keep(a.sim()) });
    const hold = (id, d) => { const e = $(id), off = () => { held = 0; }; e.addEventListener('pointerdown', () => { held = d; }); for (const t of ['pointerup', 'pointerleave', 'pointercancel', 'blur']) e.addEventListener(t, off); };
    hold('take', 1); hold('give', -1); addEventListener('blur', () => { held = 0; });
    $('fleetbox').addEventListener('close', () => api.pause(false));
  }
  return { init, welcome, press, tick, news, panel, camera, ships, puffs, meeting, overlay, map, world, keep, next, act, choose, RCS, rcsKey };
})();
