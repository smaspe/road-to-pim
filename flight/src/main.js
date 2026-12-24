/* Controls, instruments, the flight guide and the clock. */
const { Units } = Guide;
{
  'use strict';
  const $ = id => document.getElementById(id), { clamp, wrap } = Physics, DEG = Math.PI / 180;
  const canvas = $('view'), ctx = canvas.getContext('2d'), dial = $('dial'), dctx = dial.getContext('2d');
  const text = (id, s) => { const e = $(id); if (e.textContent !== s) e.textContent = s; };
  const store = { get() { try { return JSON.parse(localStorage.getItem('flight-save')); } catch { return null; } }, set(d) { try { localStorage.setItem('flight-save', JSON.stringify(d)); return true; } catch { return false; } } };
  let sim, design = Design.wren, freshLog = null, freshWorld = null, showMap = false, paused = false, going = 'pim', keys = new Set(), figures = [], figureAge = 1, seen = new Set(), kept = store.get(), before = null, toastTimer = 0, tidyKeys = () => {};

  /* ---------- Starting ---------- */
  function startFlight(d, log = null) {
    const rocket = Design.fromDesign(d); // throws, with a plain reason, if the design is broken
    const world = DockView.next(sim, log);
    Coach.unpause(); design = d; freshLog = JSON.stringify(log); freshWorld = JSON.stringify(world); use(Physics.Sim.launch(rocket, world)); sim.log = JSON.parse(freshLog); sim.help = helping.get(); sim.throttle = 1; sim.goal = going; showMap = false; seen = new Set(); DockView.keep(sim); DockView.welcome(sim);
  }
  /* Landing help: the player's own choice for every flight. A tutorial decides for itself. */
  const helping = { get() { try { return localStorage.getItem('flight-help') === 'on'; } catch { return helping.now; } }, set(on) { helping.now = on; try { localStorage.setItem('flight-help', on ? 'on' : 'off'); } catch { /* until the page closes */ } if (!Coach.on) sim.help = on; }, now: false };
  function use(s) { sim = s; Arrival.reset(); Scene.back(true); MapView.back(); paused = false; figureAge = 1; chosen = null; $('end').hidden = true; before = null; keys.clear(); }
  // Giving up in mid-flight goes back to the world as it was on the pad. After a landing or a crash, what was done in orbit stands.
  const restart = () => { if (sim.launched && !sim.over && !sim.vessel.landed) { sim = null; DockView.world.write(JSON.parse(freshLog), JSON.parse(freshWorld)); } startFlight(design, JSON.parse(freshLog)); };
  /* A tutorial takes the screen, and the flight that was going on is put aside until it is over. */
  function lessonFlight(s) { use(s); figureAge = 1; showMap = false; seen = new Set(s.launched ? ['space', 'orbit'] : []); fold(false); }
  function putBack(d) { DockView.world.write({ id: 'lesson' }, null); fold(keysOpen()); if (d.sim.over) { sim = null; startFlight(d.design, JSON.parse(d.fresh)); } else loadFlight(d); }
  const saveFlight = () => ({ sim: sim.save(), seen: [...seen], design, fresh: freshLog, world: freshWorld });
  function loadFlight(d) { use(Physics.Sim.load(d.sim)); if (d.sim.log?.id !== 'lesson') sim.help = helping.get(); seen = new Set(d.seen); design = d.design || design; freshLog = d.fresh || JSON.stringify(sim.log ?? null); freshWorld = d.world || 'null'; }
  window.startFlight = startFlight; // what the builder and career mode call
  /* This flight in a few words, for the pause and the start screen: which ship, where it is, and which career it belongs to (null in the sandbox). */
  function about() {
    const s = sim, career = s.log ? s.log.id : null; if (s.over) return { name: s.rocket.name, where: 'The flight is over', career }; // there may be no ship left to ask
    const b = s.body, next = Physics.bodies[s.goal], high = `${Units.dist(Math.max(0, s.height))} up`;
    const where = !s.launched ? 'On the launch pad' : s.vessel.landed ? `On the ground in ${s.region.name}, ${b.name}` : b !== next && s.path().some(p => p.orbit.body === next) ? `On the way to ${next.name}`
      : s.inOrbit ? `In orbit round ${b.name}` : !isFinite(s.path()[0].orbit.apo) ? `Flying past ${b.name}, ${high}` : `${s.climbRate < 0 ? 'Coming down to' : 'Climbing from'} ${b.name}, ${high}`;
    return { name: s.nameOf(s.vessel), where, career };
  }
  window.aboutFlight = about;

  /* ---------- What to do next ---------- */
  const lean = alt => alt < 600 ? 0 : Math.min(85, 80 * ((alt - 600) / 34000) ** 0.55); // degrees from straight up; the test pilot flies this too
  const guide = () => { const tip = words(), w = sim.myBurn && PlanView.seen; return w ? { ...tip, plan: w.angle, dv: undefined, mark: undefined, burn: undefined } : tip; }; // the pilot's own burn takes the place of the guide's
  const words = () => Coach.on ? Coach.view(sim, Coach.guide(sim) || advice()) : advice(); // a tutorial says what to reach, and not at once how
  function advice() {
    if (sim.adrift && !sim.over) return { head: 'Nobody is aboard', say: sim.quarters().some(q => !q.ours && q.parts.some(p => p.crew.length)) ? 'This ship cannot fly by itself. Press C to send somebody over.' : `This ship cannot fly by itself. ${sim.ships.length ? 'Press V to fly another one, or R' : 'Press R'} for the next rocket.`, hot: true };
    const mine = PlanView.tip(sim); if (mine) return mine;
    const base = Base.guide(sim); if (base) return base; // on the ground at a base, or on the way down to one
    const meet = sim.launched && !sim.over && !sim.vessel.landed && Docking.guide(sim, Units); if (meet) return meet; // on the way to another ship
    const plan = Coach.on ? { orbit: true } : Hop.plan(sim), aim = seen.has('orbit') ? '' : plan.say; // a tutorial has goals of its own
    const away = Guide.next(sim); if (away) return sim.body === Physics.planet && !sim.inOrbit ? { aim, ...away } : away; // everything but the way up from Loam and the last part of the way down
    const s = sim, v = s.vessel, dry = !s.burning() && v.parts.some(p => p.thrust && p.on) && !v.engines().length;
    if (s.over) return { head: 'Flight over', say: 'Fly again, or load a saved flight.' };
    if (!s.launched) {
      const now = plan.short && plan.lifts ? [['Goal', plan.high ? Units.dist(plan.high) : 'Orbit'], ['Can reach', Units.dist(plan.top)]] : null, tip = { head: 'Ready to launch', aim, now };
      if (plan.lifts === false) return { ...tip, head: 'Too heavy to lift off', say: 'Give it a stronger engine, or take out some fuel.', hot: true };
      if (plan.short) return { ...tip, head: 'This rocket falls short', say: 'Add fuel or a stage in the builder. Or press Space and see how high it gets.' };
      return Clock.dark(s) ? { ...tip, say: `Press Space to light the engine. It is night here.${aim ? '' : ' Press N to wait for the morning.'}`, skip: Clock.morning(s) } : { ...tip, say: 'Press Space to light the engine.' };
    }
    if (v.landed) {
      return s.maxAlt > 1000 ? { head: `Safely down in ${s.region.name}`, say: Coach.on ? 'Press R to fly again.' : Arrival.open ? '' : `${Arrival.flies(s) ? 'Raise the throttle with W to take off again. ' : ''}Press Enter to see what comes next.` } : { head: 'On the ground', say: 'Raise the throttle with W to lift off, or press R to start again.' };
    }
    return { aim, ...aloft(plan, dry) };
  }
  /* On the way up from Loam, and the last part of the way down to it. */
  function aloft(plan, dry) {
    const s = sim, v = s.vessel, o = s.path()[0].orbit, R = s.body.radius, apo = o.apo - R, peri = o.peri - R, toApo = o.nextApo(s.t) - s.t, engineLeft = v.parts.some(p => p.thrust);
    {
      const top = 45e3, chute = v.parts.find(p => p.chute);
      if (seen.has('orbit') || s.maxAlt > 1e6) {
        if (peri < top && (s.climbRate < 0 || s.goal === 'osta' && s.alt > top) || !engineLeft) {
          const air = s.path()[0].t1 - s.t;
          if (s.alt > top && air > 90) return { head: 'On the way home', say: 'Press N to skip ahead to the air.', now: [['Air in', Units.time(air)]], skip: s.t + air - 45 };
          if (engineLeft) return { head: 'Coming home', say: 'Press Space until only the pod is left. Only the pod has a heat shield.' };
          if (s.hold !== 'back' && !(chute && chute.open)) return { head: 'Turn the shield forward', say: 'Press 3 now. Coming in nose first is much hotter.', hot: true };
          if (chute && !chute.armed) return { head: 'Coming home', say: 'Press Space to arm the parachute. It opens by itself once it is safe.' };
          return { head: 'Coming home', say: chute && chute.open > 0.5 ? 'Parachute open. Sit back.' : 'Riding down with the shield forward.' };
        }
      }
      const spare = v.parts.some(p => p.thrust && !p.on);
      // Up and down again, or nothing left to reach orbit with
      if (!s.inOrbit && (!plan.orbit || !v.engines().length && !spare || chute && chute.armed && (s.climbRate < 0 || chute.open > 0))) return Hop.next(s, plan);
      if (dry && spare && s.nextStage) return { head: 'Out of fuel', say: 'Press Space to drop the empty stage and light the next.' };
      if (s.inOrbit) return { head: 'In orbit', say: 'Open the map with M. Burn forward to raise the far side, or backward to lower it.' };
      if (apo < (s.burning() && !(s.alt > top && toApo < 60) ? 60e3 : 50e3) && s.climbRate > -20 && peri < top) { // the air takes a little back after the engine stops, so it is not called too low at once
        if (s.alt < 600) return { head: 'Lift-off', say: 'Go straight up for now.', lean: 0 };
        if (!s.burning() && s.alt > 600) return { head: 'Not high enough yet', say: 'Press Z for full power, until apoapsis is above 60 km.', lean: lean(s.alt) };
        return { head: 'Climb and lean right', say: 'Hold D to keep the red nose on the gold marker.', lean: lean(s.alt) };
      }
      if (peri < top && s.climbRate > -60 && isFinite(o.apo)) {
        if (s.alt < top) return { head: 'High enough', say: 'Press X to cut the engine and coast out of the air.', lean: 90 };
        const early = roundOut(o), ahead = toApo < o.period / 2 ? toApo - early : 0; // half the burn before apoapsis, half after
        if (s.burning() && ahead > 30 && apo > 1.2e5) return { head: 'Coast to apoapsis', say: 'Press X to cut the engine. You burn again up there.', lean: 90 };
        if (!s.burning() && ahead > 0) return { head: 'Coast to apoapsis', say: ahead > 25 ? 'You burn there. Press N to skip ahead.' : 'Press 2 to face forward. Get ready to press Z for full power.', now: [['Burn in', Units.time(ahead)]], skip: ahead > 25 ? s.t + ahead - 10 : null, lean: 90 };
        return { head: 'Round out the orbit', say: `${s.hold === 'forward' ? 'Press Z' : 'Press 2 to face forward. Then press Z'} for full power, until periapsis is above 45 km.`, lean: 90 };
      }
      if (!seen.has('orbit') && s.climbRate < 0) return { head: 'Falling back', say: chute ? 'Burn forward to stay up, or press Space until the parachute is armed.' : 'Burn forward to stay up.' };
      return { head: 'Free flight', say: 'Open the map with M to see where you are going.' };
    }
  }

  /* How long before apoapsis to start the burn that makes an orbit there: half of what the burn takes.
     Much earlier, and a strong stage pushes apoapsis away faster than it lifts periapsis. */
  function roundOut(o) {
    const mu = o.body.mu; let need = Math.sqrt(mu / o.apo) - Math.sqrt(mu * Math.max(0, 2 / o.apo - 1 / o.a)), t = 0;
    for (const f of figures) if (f.twr > 0 && need > 0) { const part = Math.min(need, f.dv); t += part / (f.twr * sim.body.g); need -= part; } // a nearly empty stage hands over to the next
    return clamp(t / 2, 3, 120);
  }

  /* ---------- Instruments ---------- */
  /* The attitude dial: a needle with a red nose that turns as the ship does, against sky and ground. The arrow on the rim is the way it travels. */
  function drawDial(tip) {
    const s = sim, v = s.vessel, W = 124, H = 130, c = W / 2, r = 44, up = s.up, k = devicePixelRatio, d = dctx, ink = '#26323d';
    if (dial.width !== Math.round(W * k)) { dial.width = Math.round(W * k); dial.height = Math.round(H * k); }
    d.setTransform(k, 0, 0, k, 0, 0); d.clearRect(0, 0, W, H); d.lineJoin = 'round';
    const mid = 57, turned = (a, f) => { d.save(); d.translate(c, mid); d.rotate(a); f(); d.restore(); }, shape = (...p) => { d.beginPath(); p.forEach(([x, y], i) => i ? d.lineTo(x, y) : d.moveTo(x, y)); d.closePath(); };
    d.save(); d.beginPath(); d.arc(c, mid, r, 0, 7); d.clip();
    d.fillStyle = Scene.sky(s.body); d.fillRect(0, 0, W, mid); d.fillStyle = Scene.colour(s.body, s.place); d.fillRect(0, mid, W, H);
    d.fillStyle = ink; d.fillRect(0, mid - 1, W, 2); d.restore();
    for (let a = 0; a < 360; a += 30) turned(a * DEG, () => { d.fillStyle = ink; d.fillRect(-1, -r, 2, a % 90 ? 5 : 9); });
    const lean = wrap(up - v.angle);
    turned(lean, () => { d.strokeStyle = ink; d.lineWidth = 2; d.fillStyle = '#fbf6ea'; shape([-6, -8], [6, -8], [6, 26], [-6, 26]); d.fill(); d.stroke(); d.fillStyle = '#e2492f'; shape([0, -35], [-9, -8], [9, -8]); d.fill(); d.stroke(); });
    const would = over && !v.landed ? wouldPoint(s, over) : null; if (would !== null) turned(up - would, () => { d.strokeStyle = '#fbf6ea'; d.lineWidth = 2; d.setLineDash([4, 3]); shape([0, -37], [-9, -8], [-6, -8], [-6, 26], [6, 26], [6, -8], [9, -8]); d.stroke(); }); // where the button under the mouse would turn it
    if (tip.lean !== undefined) turned(tip.lean * DEG, () => { d.fillStyle = '#ffb02e'; shape([0, -r + 5], [-9, -r - 11], [9, -r - 11]); d.fill(); }); // where the guide wants the nose
    if (tip.plan !== undefined) { const a = up - tip.plan; Art.draw(d, 'icon-burn', c + Math.sin(a) * (r + 1), mid - Math.cos(a) * (r + 1), 24, 1); }
    if (s.speed > 1 && !v.landed) turned(up - Math.atan2(s.motion.vy, s.motion.vx), () => { d.strokeStyle = ink; d.lineWidth = 2; d.fillStyle = '#7fe0d4'; shape([0, -r - 13], [10, -r + 3], [0, -r - 2], [-10, -r + 3]); d.fill(); d.stroke(); });
    const deg = Math.round(Math.abs(lean) / DEG); d.font = '500 14px Rubik,sans-serif'; d.textAlign = 'center'; d.textBaseline = 'middle'; d.fillStyle = '#c9d2d4';
    d.fillText(deg < 1 ? 'upright' : deg > 179 ? 'nose down' : `${deg}° ${lean > 0 ? 'right' : 'left'}`, c, 122);
  }
  const HOLDS = ['off', 'steady', 'forward', 'back', 'up', 'match', 'target', 'plan'];
  /* The autopilot buttons: a picture of the ship and what it goes by, and words that show while the mouse is on one or just after it was chosen.
     Teal is the way the ship flies, as on the dial. */
  const SHIP = a => `<g transform="rotate(${a} 11 11)"><path d="M8.5 9.5h5v9h-5z" fill="#fbf6ea"/><path d="M11 2.5 15 9.5H7z" fill="#e2492f"/></g>`, SIDE = (d, fill) => `<path d="${d}" fill="${fill}"/>`, FLY = SIDE('M21 1v7l-7-7z', '#4fc4b5');
  const PICTURE = {
    off: SHIP(-20) + '<path d="M3 8a9 9 0 0 1 3-5M19 8a9 9 0 0 0-3-5" fill="none"/>', steady: SHIP(30) + '<path d="M2.5 7v8M19.5 7v8" fill="none"/>', forward: FLY + '<g transform="translate(-2 2)">' + SHIP(45) + '</g>', back: FLY + '<g transform="translate(-2 2)">' + SHIP(225) + '</g>',
    up: '<g transform="translate(0 -2)">' + SHIP(0) + '</g>' + SIDE('M2 18.5h18v3H2z', '#6fa06b'), match: SIDE('M17.5 1 21 4.5 17.5 8 14 4.5z', '#ffb02e') + '<g transform="translate(-2 2)">' + SHIP(225) + '</g>', target: SIDE('M17.5 1 21 4.5 17.5 8 14 4.5z', '#ffb02e') + '<g transform="translate(-2 2)">' + SHIP(45) + '</g>',
    plan: '<circle cx="17.5" cy="4.5" r="3" fill="#ff7a5c"/><g transform="translate(-2 2)">' + SHIP(45) + '</g>'
  };
  const MEANS = {
    off: 'The autopilot is off. Only A and D turn the ship.', steady: 'Keeps the nose where it points now. A and D still turn it.', forward: 'Fly nose first (prograde). A burn makes you faster.', back: 'Fly tail first (retrograde). A burn slows you down.', up: 'Nose straight up, away from the ground.',
    match: 'Turns the engine against your drift. A burn then brings you to rest beside the target.', target: s => s.targetShip && s.targetShip.v.landed ? 'Steers for the landing spot.' : s.jets ? 'Lines your port up with the port you want to dock with.' : 'Nose at the ship you want to meet.', plan: s => s.myBurn ? 'Nose along your planned burn.' : 'Nose along the burn that the guide has worked out for you.'
  };
  let over = null, chosen = null, chosenFor = 0; // the button under the mouse; the last one chosen, and how long its words still show
  for (const h of HOLDS) {
    const b = $('hold-' + h); b.querySelector('i').innerHTML = `<svg viewBox="0 0 22 22" width="22" height="22" stroke="#26323d" stroke-width="1.3" stroke-linejoin="round" aria-hidden="true">${PICTURE[h]}</svg>`;
    b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') over = h; }); b.addEventListener('pointerleave', () => { over = null; });
  }
  const nameOf = h => $('hold-' + h).lastChild.textContent;
  function holdWords(s, dt) {
    text('holdname', nameOf(s.hold));
    if (s.hold !== chosen) { chosenFor = chosen === null || !s.launched || s.loose || s.docked && s.t - s.joined < 2 ? 0 : 3.5; /* docking and undocking set it too, and nobody asked then */ chosen = s.hold; } else chosenFor -= dt;
    const h = over && !$('hold-' + over).hidden ? over : chosenFor > 0 ? chosen : null, box = $('holdtip'); box.hidden = !h; if (!h) return;
    const say = MEANS[h], put = (e, t) => { if (e.textContent !== t) e.textContent = t; }; put(box.firstChild, nameOf(h)); put(box.lastChild, typeof say === 'string' ? say : say(s));
  }
  /* Where a button would point the ship, or null. */
  function wouldPoint(s, h) {
    if (h === 'off' || h === 'steady' || h === s.hold || s.eased !== undefined) return null;
    const was = [s.hold, s.holdAngle]; s.hold = h; const a = s.holdTarget(); [s.hold, s.holdAngle] = was; return a;
  }
  /* The steps of fast time: lit up to the present speed, dark beyond what is allowed right now. A skip runs at whatever speed gets there. */
  const STEPS = Physics.WARPS.map((x, i) => Object.assign(document.createElement('button'), { type: 'button', title: `${x.toLocaleString('en')}× time`, ariaLabel: `${x.toLocaleString('en')} times normal speed`, onclick: e => { e.currentTarget.blur(); if (i && Coach.hurry()) return toast('Normal speed'); sim.setWarp(i); } })); $('steps').append(...STEPS);
  function timeSpeed(s) {
    const rate = s.rate * Coach.slow, still = paused || Coach.holding, skips = s.warpTo !== null && !still, most = s.forced ? s.liveWarp : s.topWarp; $('warp').className = skips ? 'skips' : '';
    text('rate', still ? 'Paused' : (rate < 10 && rate % 1 ? rate.toFixed(1) : rate < 99999 ? Math.round(rate).toLocaleString('en') : rate < 999500 ? Math.round(rate / 1000) + 'k' : (rate / 1e6).toFixed(0) + 'M') + '×'); text('ratename', skips ? 'Skipping' : rate < 1 && !still ? 'Slowed down' : 'Time speed');
    STEPS.forEach((b, i) => { b.className = !still && Physics.WARPS[i] <= Math.max(1, s.rate * 1.001) ? 'on' : ''; b.disabled = i > most; });
  }
  const short = t => t.replace(/ days? /, 'd ').replace(/(\dd \d+) h/, '$1h'); // days and hours, in a box of fixed width
  let stageKey = '', push = 1;
  function instruments(dt) {
    const s = sim, v = s.vessel, tip = guide(), live = !v.landed && !s.over, o = live && s.path()[0].orbit, R = s.body.radius;
    $('aim').hidden = !tip.aim; if (tip.aim) text('aim', `Goal: ${tip.aim}`);
    text('head', tip.head); text('say', tip.say); for (const i of [0, 1]) { const n = tip.now && tip.now[i]; $('now' + i).hidden = !n; if (n) { text('nowname' + i, n[0]); text('now' + i + 'is', short(n[1])); } } $('guide').className = tip.hot ? 'hot' : ''; $('skip').hidden = s.forced || s.warpTo !== null || !(tip.skip > s.t && isFinite(tip.skip)); s.tip = tip; $('after').hidden = !Arrival.can(s) || Arrival.open;
    const [far, unit] = Units.dist(Math.max(0, v.parts.length ? v.height(s.body, s.t) : 0)).split(' '); text('alt', far); text('altunit', unit); text('speed', s.speed < 9.95 ? s.speed.toFixed(1) : Math.round(s.speed).toLocaleString('en'));
    text('speedname', s.overGround ? 'Ground speed' : 'Orbital speed'); const side = s.sideRate; text('across', v.landed || s.over || Math.abs(side) < 0.5 ? '' : `${Math.abs(side) < 10 ? Math.abs(side).toFixed(1) : Math.round(Math.abs(side)).toLocaleString('en')} ${side > 0 ? 'right' : 'left'} ${side > 0 ? '▶' : '◀'}`);
    $('speedbox').className = 'figure ' + (coming && !coming.rising ? coming.level : ''); // the same colours as the landing gauge
    const c = s.climbRate; text('climb', v.landed ? 'at rest' : `${c < 0 ? '▼' : '▲'} ${Math.abs(c) < 10 ? Math.abs(c).toFixed(1) : Math.round(Math.abs(c)).toLocaleString('en')} ${c < 0 ? 'down' : 'up'}`);
    const row = r => !o ? 'none yet' : r < 0 ? s.body.gas ? 'too deep' : 'below ground' : isFinite(r) ? Units.dist(r) : 'escaping';
    const when = (t, rising) => !o ? '' : !isFinite(t) || (rising && s.climbRate < 0 && t > s.path()[0].t1) ? 'gone by' : t > s.path()[0].t1 ? 'not reached' : 'in ' + Units.time(t - s.t); // shown while the mouse is on it
    text('apo', row(o && o.apo - R)); text('peri', row(o && o.peri - R)); text('apotime', when(o && o.a > 0 ? o.nextApo(s.t) : Infinity, true)); text('peritime', when(o && o.nextPeri(s.t)));
    push += ((sim.launched ? v.accel : s.body.g) / 9.81 - push) * Math.min(1, dt * 8); text('gees', push.toFixed(1)); $('geebar').style.height = Math.min(100, 100 * Math.sqrt(push / 12)) + '%'; // what the pilot feels, so nothing while coasting
    text('where', s.body.name); text('clock', short(Units.time(s.launched ? s.t - s.since : 0))); Clock.show(s); timeSpeed(s);
    $('power').style.height = s.throttle * 100 + '%'; text('powertext', Math.round(s.throttle * 100) + '%');
    const low = !Physics.thick(s.body) && s.above < 1000 && !v.landed && s.hover > 0, gold = s.want ?? (low ? s.hover : null); $('hover').hidden = gold === null; if (gold !== null) $('hover').style.bottom = `calc(${gold * 100}% - 1px)`; // where to keep the throttle: to brake for a landing beside a ship, or to hang still
    $('hold-plan').hidden = tip.plan === undefined; text('goalname', Physics.bodies[s.goal].name); $('goal').hidden = s.launched; // in flight it is on the pause
    PlanView.tick(s, dt); DockView.panel(s, dt); LandView.place(s, showMap);
    for (const h of HOLDS) $('hold-' + h).setAttribute('aria-pressed', s.hold === h); holdWords(s, dt);
    const hot = v.parts.reduce((m, p) => Math.max(m, p.temp / p.maxTemp), 0), bad = v.parts.find(p => p.temp / p.maxTemp === hot);
    $('heat').hidden = hot < 0.62; if (hot >= 0.62) { text('heattext', `${bad.name} ${Math.round(bad.temp).toLocaleString('en')} K of ${bad.maxTemp.toLocaleString('en')}`); $('heatbar').style.width = Math.min(100, hot * 100) + '%'; }
    figureAge += dt; if (figureAge > 0.25) { figureAge = 0; figures = s.over ? [] : s.stages(); stages(); }
    drawDial(tip); landing(dt);
  }
  /* The landing gauge: ship and ground on a scale that stretches near the ground, so it reads the same at any zoom. */
  const gauge = $('landview'), gctx = gauge.getContext('2d'), TOP = 3000, TICKS = [10, 30, 100, 300, 1000, 3000];
  let coming = null, comingAge = 1, brakeAt = 0, shown = 0, sunk = 0;
  function landing(dt) {
    const s = sim; comingAge += dt;
    if (comingAge > 0.15) {
      comingAge = 0; const near = coming ? 1.3 : 1, high = s.inOrbit || DockView.meeting(s), a = high ? null : Physics.approach(s), rising = coming && !a && !high && !s.vessel.landed && !s.over && s.climbRate < 4 && s.above < 2000;
      keepBefore(a);
      coming = a && (a.t < 90 * near || a.height < 1500 * near) ? a : rising ? { rising, height: Math.max(0, s.height), brake: 0, level: 'good', words: 'Not falling' } : null;
      if (coming && a && Base.inHand(s)) coming = { ...coming, stop: Base.GATE, level: 'good', words: 'Under control' }; // the ship picks the power itself
      $('land').hidden = !coming; if (!coming) { brakeAt = 0; shown = Infinity; LandView.ahead(s, null, dt); return; }
      const stops = coming.stop !== undefined; $('land').className = coming.level + (stops ? ' stops' : ''); text('landwords', coming.words);
      text('landwhat', coming.rising ? 'Height' : stops ? 'You will stop' : coming.words === 'Soft landing' ? 'Touchdown in' : 'Impact in');
      text('landtime', coming.rising || stops ? Units.dist(stops ? coming.stop : coming.height) + (stops ? ' up' : '') : coming.t < 60 ? Math.ceil(coming.t) + ' s' : Units.time(coming.t));
    }
    if (coming) drawGauge(dt); LandView.ahead(s, showMap || coming?.rising ? null : coming, dt);
  }
  function drawGauge(dt) {
    const W = 106, H = 200, k = devicePixelRatio, v = sim.vessel, floor = H - 16, c = gctx, h = Math.max(0, v.height(sim.body, sim.t)), ease = r => Math.min(1, dt * r);
    if (gauge.width !== Math.round(W * k)) { gauge.width = Math.round(W * k); gauge.height = Math.round(H * k); }
    const y = m => floor - (floor - 44) * Math.min(1, Math.log1p(m / 10) / Math.log1p(TOP / 10));
    c.setTransform(k, 0, 0, k, 0, 0); c.fillStyle = '#11181f'; c.fillRect(0, 0, W, H);
    if (shown === Infinity) sunk = sim.above - h; shown = Math.min(h, shown === Infinity ? h : shown + (h - shown) * ease(sim.climbRate < 0 ? 1.5 : 8)); sunk += (sim.above - h - sunk) * ease(3); // hills passing below, and the ship turning, must not make it hop
    brakeAt += (coming.brake - brakeAt) * ease(6);
    if (brakeAt > 1) { // from here down it is too late to start braking
      const top = Math.max(0, y(brakeAt)); c.fillStyle = 'rgba(226,73,47,.42)'; c.fillRect(0, top, W, floor - top); c.fillStyle = '#ff7a5c'; c.fillRect(0, top, W, 2);
      if (floor - top > 24) { c.font = '500 11px Rubik,sans-serif'; c.textAlign = 'right'; c.textBaseline = 'middle'; c.fillStyle = '#ffd9cf'; c.fillText('brake zone', W - 6, floor - 10); }
    }
    c.font = '500 11px Rubik,sans-serif'; c.textAlign = 'left'; c.textBaseline = 'middle';
    for (const m of TICKS) { c.fillStyle = 'rgba(251,246,234,.35)'; c.fillRect(0, y(m), 7, 1); c.fillStyle = 'rgba(251,246,234,.8)'; c.fillText(m < 1000 ? m : m / 1000 + ' km', 10, y(m) + 0.5); }
    c.fillStyle = Scene.colour(sim.body, sim.place); c.fillRect(0, floor, W, H - floor);
    if (coming.stop !== undefined && coming.stop > 2) { const at = y(coming.stop); c.fillStyle = '#7fe0d4'; c.fillRect(0, at - 1, W, 2); if (at - y(shown) > 14) { c.textAlign = 'right'; c.fillText('stop', W - 6, at + 9); c.textAlign = 'left'; } }
    // The ship itself, standing on the line that marks its height
    const open = v.parts.reduce((m, p) => Math.max(m, p.chute ? p.open : 0), 0), z = Math.min(34 / (v.reach * 2 + Math.min(1, open * 12) * 9), 9), feet = y(shown);
    c.strokeStyle = '#fbf6ea'; c.lineWidth = 1; c.setLineDash([3, 3]); c.beginPath(); c.moveTo(42, feet); c.lineTo(W, feet); c.stroke(); c.setLineDash([]);
    const up = sim.up, su = Math.sin(up), cu = Math.cos(up), mid = feet - sunk * z;
    if (sim.burning()) { // a steady flame: the flickering one looks like the ship hopping at this size
      const e = v.engines()[0], low = v.cy - e.y + e.h / 2; c.save(); c.translate(74, mid); c.rotate(up - v.angle); c.fillStyle = '#ffb02e'; c.beginPath(); c.moveTo(-4, low * z - 1); c.lineTo(4, low * z - 1); c.lineTo(0, low * z + 5 + 11 * sim.throttle); c.fill(); c.restore();
    }
    Scene.ship(c, sim, v, (px, py) => { const dx = px - v.x, dy = py - v.y; return [74 + (dx * su - dy * cu) * z, mid - (dx * cu + dy * su) * z]; }, z);
  }
  /* The card of an armed parachute: what it is doing, and what it waits for. */
  function chuteWords(c) { // the small picture, then the words
    if (Chutes.down(sim.vessel)) return ['chute-down', 'Parachute down', 'The ship folds it up again.'];
    if (c.state === 'open') return ['chute', 'Parachute open', 'Slows your fall.'];
    if (c.state === 'opening') return ['chute', 'Parachute opening', 'Takes a few seconds.'];
    if (c.state === 'part') return ['chute', 'Parachute partly open', 'Opens wide close to the ground.'];
    if (c.state === 'folded') return ['chute-packed', 'Parachute folded', 'Opens again on the next fall.'];
    if (c.airless) return ['chute-packed', 'Parachute armed', `No air on ${sim.body.name} to open in.`];
    const km = c.high && Math.floor(c.high / 1000) + ' km';
    return ['chute-packed', 'Parachute armed', !km && !c.speed ? 'Opens by itself now.' : `Opens by itself below ${[km, c.speed && c.speed + ' m/s'].filter(Boolean).join(' and ')}.`];
  }
  function stages() {
    const s = sim, rows = figures.filter(f => f.n >= s.stage || (f.n === s.stage - 1 && f.max > 0));
    const chute = s.over ? null : Physics.chutes(s), key = rows.map(f => f.n).join() + '|' + s.stage + '|' + s.rocket.name + '|' + !!chute;
    if (key !== stageKey) {
      stageKey = key; const list = $('stages'); list.textContent = '';
      for (const f of rows) {
        const kinds = f.n < s.stage ? ['engine'] : [...new Set(s.rocket.stages[f.n].map(id => s.vessel.part(id)).filter(Boolean).map(p => p.chute ? 'chute' : p.kind))].sort();
        const li = document.createElement('li'); li.className = f.n < s.stage ? chute ? 'used' : 'now' : f.n === s.stage ? 'next' : '';
        const icons = document.createElement('span'); for (const k of kinds) { const i = new Image(32, 32); i.src = Art.url('icon-' + k); i.alt = k; icons.append(i); }
        const tag = document.createElement('small'); if (f.n < s.stage) tag.textContent = 'In use'; else if (f.n === s.stage) tag.append('Next', Object.assign(document.createElement('kbd'), { textContent: 'Space' }));
        const what = document.createElement('b'); const bar = document.createElement('i'); bar.append(document.createElement('u')); if (tag.firstChild) li.append(tag); li.append(icons, what); if (f.max) li.append(bar); list.append(li);
      }
      if (chute) { // the last thing that was started, so it comes first
        const li = document.createElement('li'), i = new Image(32, 32); li.id = 'chutecard'; li.className = 'now'; i.alt = '';
        li.append(i, document.createElement('small'), document.createElement('p'), document.createElement('i')); li.lastChild.append(document.createElement('u')); list.prepend(li);
      }
    }
    if (chute) { const li = $('chutecard'), put = (e, t) => { if (e.textContent !== t) e.textContent = t; }, [icon, head, say] = chuteWords(chute), pic = li.children[0]; if (pic.dataset.is !== icon) { pic.dataset.is = icon; pic.src = Art.url('icon-' + icon); } put(li.children[1], head); put(li.children[2], say); li.querySelector('u').style.width = 100 * chute.open + '%'; }
    [...$('stages').children].slice(chute ? 1 : 0).forEach((li, i) => {
      const f = rows[i], t = f.max ? Math.round(f.dv).toLocaleString('en') + ' m/s' : (li.querySelector('img')?.alt === 'chute' ? 'Parachute' : 'Separate'); li.querySelector('b').textContent = t; if (f.n < s.stage) li.firstChild.textContent = s.burning() ? 'Burning now' : f.fuel < 1 ? 'Fuel used up' : chute ? 'Engine off' : 'In use, engine off';
      if (f.max) li.querySelector('u').style.width = 100 * f.fuel / f.max + '%';
    });
    $('fire').disabled = !s.nextStage;
  }
  function toast(s, big) { FlightSound.toast(big); text('toast', s); $('toast').className = big ? 'big show' : 'show'; toastTimer = big ? 5 : 2.6; }

  /* A landing. The next place to go is home, and from there wherever the pilot chose before. */
  const pace = v => `${v < 9.95 ? v.toFixed(1) : Math.round(v).toLocaleString('en')} m/s`;
  function landed({ body, upright, speed }) {
    if (body !== Physics.planet) { seen.add('on-' + body.id); toast((upright ? `Landed on ${body.name}` : `On ${body.name}, but not upright,`) + (speed ? ` at ${pace(speed)}` : ''), true); if (sim.goal === body.id) { sim.goal = 'osta'; sim.aim = null; } return; }
    if (sim.maxAlt > 1000) toast(homeWords(), true);
  }
  function homeWords() {
    const far = ['orla', 'sleet', 'rusk', 'crumb', 'pim'].find(id => seen.has('on-' + id)) || ['orla', 'rusk', 'pim'].find(id => seen.has(id));
    return far ? `Home from ${Physics.bodies[far].name}!` : seen.has('orbit') ? 'Home from orbit!' : 'Safely down';
  }

  /* Why the flight ended, in two sentences: what happened, and what to do about it. */
  function lostWords(e) {
    const w = e.why === 'crush' ? null : sim.why, name = sim.body.name, air = Physics.thick(sim.body), over = sim.region ? ` in ${sim.region.name}` : '';
    if (e.why === 'crush') return ['Crushed', `${name} has no ground, only air that gets thicker and thicker.`, 'Stay above the air, or climb out of it at once.'];
    if (e.why === 'heat') return ['The pod burned up', `The air heated the ${w.part} past the ${w.takes.toLocaleString('en')} K it can take, at ${pace(w.speed)}.`, w.nose ? 'It flew nose first. Turn the heat shield at the bottom of the pod forward before you meet the air.' : 'Come in at a flatter angle, with only the pod left.'];
    const hit = w.way === 'side' ? `slid over the ground at ${pace(w.speed)}` : `hit ${name}${over} at ${pace(w.speed)}`, limit = `The ${w.part} ${hit}. It can take ${w.takes} m/s.`;
    if (w.steep && w.speed > 40) return ['Into the mountainside', limit, 'Mountains stand in the way of a low path. Stay higher until you are past them, or brake sooner.'];
    if (w.way === 'side') return ['Too fast sideways', limit, 'Get rid of the sideways speed first. Facing backward, the engine works against it.'];
    if (air) return ['Too hard a landing', limit, sim.vessel.parts.some(p => p.chute) || sim.rocket.parts.some(p => p.chute) ? 'Arm the parachute on the way down. It opens by itself as soon as that is safe.' : 'Without a parachute there is only the engine to slow you down. A parachute weighs less.'];
    return ['Too hard a landing', limit, w.speed > 40 ? 'Start to brake at full power before the ship reaches the red zone on the landing gauge.' : 'Come down slower near the ground. The colour of your speed says whether it suits your height.'];
  }
  /* A hard landing need not cost the whole trip: the flight is kept once on each way down, shortly before it is time to brake. */
  function keepBefore(a) {
    if (sim.over || Coach.on) return;
    if (sim.vessel.landed || sim.inOrbit || a && a.wait > 40 && a.wait < Infinity) before = null;
    else if (a && !before && !Physics.thick(sim.body) && a.wait > 10 && a.wait <= 40) before = saveFlight();
  }
  function wreck(e) {
    const [head, what, tip] = lostWords(e); toastTimer = 0; $('toast').className = ''; $('end').hidden = false; text('endhead', head); text('endsay', what); text('endtip', tip); $('endload').hidden = !kept || other();
    const offer = e.why === 'crash' && !Physics.thick(sim.body) && !sim.body.gas && !helping.get(); $('endhelp').hidden = !offer; text('endhelp', 'Turn on landing help'); $('endhelp').disabled = false; 
    $('endretry').hidden = !before; $('again').className = before ? 'plain' : 'go'; text('again', before ? 'Back to the pad' : 'Fly again'); $(before ? 'endretry' : 'again').focus();
  }

  function news() {
    const list = sim.events.splice(0); Scene.events(sim, list); FlightSound.news(sim, list);
    for (const e of list) {
      DockView.news(sim, e);
      if (e.type === 'dry' && sim.nextStage) toast('Fuel gone');
      if (e.type === 'stopped') toast(e.close ? 'Fall stopped. Power eased for a soft landing' : 'Fall stopped. Engine cut for you');
      if (e.type === 'burned') toast(`Burn done: ${Math.round(e.dv).toLocaleString('en')} m/s`);
      if (e.type === 'planlost') toast('Your path no longer passes that mark, so the burn is gone');
      if (e.type === 'chute') toast('Parachute out');
      if (e.type === 'frame') toast(e.body.up ? `${e.body.name}’s gravity has you now` : 'You are circling the Sun now');
      if (e.type === 'air' && seen.has('space')) toast('Entering the air');
      if (e.type === 'landed' && sim.maxAlt > 50 && !sim.over) landed(e);
      if (e.type === 'broke' && !sim.over && !Coach.on) toast(e.way === 'heat' ? `${e.part} burned up. It takes ${e.takes.toLocaleString('en')} K` : `${e.part} broke at ${pace(e.speed)}${e.way === 'side' ? ' sideways' : ''}. It can take ${e.takes} m/s`, true);
      if (e.type === 'lost' && !Coach.on) wreck(e);
    }
    if (sim.over) return;
    const first = (id, ok, msg) => { if (!seen.has(id) && ok) { seen.add(id); toast(msg, true); } };
    if (sim.body === Physics.planet) { if (!seen.has('space') && sim.alt > 45e3) tidyKeys(); first('space', sim.alt > 45e3, 'You are in space'); if (!sim.burning()) first('orbit', sim.inOrbit, 'Stable orbit reached!'); } else if (sim.body.up) first(sim.body.id, true, `You reached ${sim.body.name}`);
  }

  /* ---------- Input ---------- */
  const other = () => kept.sim.log?.id !== sim.log?.id; // a save of another flight
  const save = () => { if (Coach.on) return toast('A tutorial keeps your place by itself. Press P to go back a step'); if (sim.over) return; kept = saveFlight(); const told = store.set(kept) ? 'Flight saved. Press L to come back here' : 'Saved until you close this page'; toast(told); return told; };
  const load = () => { if (Coach.on) return Coach.pause(); if (!kept) return toast('No saved flight yet'); if (other()) return toast('That save is from another flight'); try { loadFlight(kept); return true; } catch { toast('That save no longer loads'); } };
  const skip = () => { const to = guide().skip; if (to > sim.t && isFinite(to) && !sim.forced) sim.skipTo(to); else toast(sim.forced ? 'Cannot skip while the engine or air is pushing' : 'Nothing to skip to'); };
  const warp = d => { if (d > 0 && Coach.hurry()) return toast('Normal speed'); if (sim.warpTo !== null) { sim.setWarp(0); return; } if (d > 0 && sim.forced && sim.warp >= sim.liveWarp) toast(`${Physics.WARPS[sim.liveWarp]}× is the limit in air or under power`); const was = sim.warp; sim.setWarp(sim.warp + d); if (d > 0 && !sim.forced && sim.warp === was) toast(was < Physics.WARPS.length - 1 ? '5,000× is the limit in a low orbit. N skips faster' : '100,000× is the limit. N skips faster'); };
  const act = {
    ' ': () => { if (CrewView.ask(sim)) return; if (lost()) Scene.back(false, true); if (!sim.fireStage()) toast('No stages left'); figureAge = 1; }, z: () => { if (sim.adrift && !sim.over) return toast('Nobody is aboard to fly this ship'); if (lost()) Scene.back(false, true); sim.throttle = 1; }, x: () => { sim.throttle = 0; },
    m: () => { onMap(!showMap); tidyKeys(); }, ',': () => warp(-1), '.': () => warp(1), n: skip, Enter: () => Arrival.show(sim), p: () => Coach.pause(), Escape: () => Coach.pause(), r: () => Coach.on ? Coach.pause() : sim.launched && !sim.over && !sim.vessel.landed ? ask() : restart(),
    f: () => { if (!showMap) Scene.back(); else if (MapView.panned) MapView.back(); else toast('Map centre: ' + MapView.nextFocus(sim)); }, '+': () => zoomBy(1.25), '=': () => zoomBy(1.25), '-': () => zoomBy(0.8),
    0: () => sim.setHold('off'), 1: () => sim.setHold('steady'), 2: () => sim.setHold('forward'), 3: () => sim.setHold('back'), 4: () => sim.setHold('up'), 7: () => { if (sim.tip && sim.tip.plan !== undefined) sim.setHold('plan'); }, b: () => PlanView.press(), e: () => trips(true), q: () => toast(Sound.toggle() ? 'Sound on' : 'Sound off. Press Q to turn it back on')
  };
  /* What is only needed now and then waits on the pause. Saving and loading leave time standing. */
  const pauseKeys = () => [
    { id: 'pausegoal', key: 'e', label: 'Where to go', note: `Now: ${Physics.bodies[sim.goal].name}`, stay: true, run: act.e },
    { id: 'pauserestart', key: 'r', label: 'Restart', note: 'Back to the pad', stay: true, run: act.r },
    { id: 'pausesave', key: 'k', label: 'Save', note: 'This moment', off: !!sim.over, stay: true, run() { Coach.renew(save() + '.'); } },
    { id: 'pauseload', key: 'l', label: 'Load', note: !kept ? 'Nothing saved yet' : other() ? 'Saved in another flight' : `Back to ${Units.time(kept.sim.t)}`, off: !kept || other(), stay: true, run() { Coach.renew(load() ? `You are back at ${Units.time(sim.t)}. Carry on when you are ready.` : 'That save no longer loads.'); } },
    { id: 'pausehelp', key: 'h', label: `Landing help is ${helping.get() ? 'on' : 'off'}`, note: helping.get() ? 'The ship sets itself down, where there is no air' : 'You set the ship down yourself', stay: true, run() { helping.set(!helping.get()); Coach.renew(helping.get() ? 'A ship that has stopped falling, low over ground without air, now lets itself down.' : 'The ship no longer lets itself down. You set it down with the throttle.'); } }
  ];
  const onMap = on => { if (on && !showMap) MapView.back(); showMap = on; };
  const zoomBy = f => (showMap ? MapView : Scene).zoomBy(f);
  const open = () => document.querySelector('dialog[open]');
  const ask = () => {
    const stay = sim.canStay; paused = true; $('leave').hidden = !stay; $('undo').className = stay ? 'plain' : 'go'; text('undo', stay ? 'Undo this launch' : 'Start again');
    text('lose', stay ? 'This ship is in a safe orbit, so it can stay there for the next launch. Undoing puts every ship back to where it was before this one.' : 'This flight will be lost, unless you saved it.');
    $('restart').showModal();
  };
  const OTHER = /^[ev]$/; // choosing another trip or ship would lead out of a tutorial
  addEventListener('keydown', e => {
    if ($('trips').open && /^e$/i.test(e.key) && !e.repeat) { e.preventDefault(); return trips(false); }
    if (open() || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key, held = Coach.key(k, e.repeat); if (held) { if (held !== 'page') e.preventDefault(); return; }
    if (Coach.on && OTHER.test(k)) return;
    if (Arrival.open && !e.repeat && Arrival.key(k)) { e.preventDefault(); return; }
    if (Arrival.open || !$('end').hidden && k !== 'r') return; // let Enter and Space work the buttons
    if (/^[adwsgj]$/.test(k) || DockView.RCS[k]) { keys.add(k); if (!e.repeat) DockView.rcsKey(sim, k); e.preventDefault(); return; }
    if (document.activeElement?.tagName === 'SUMMARY') document.activeElement.blur();
    if (!e.repeat && DockView.press(sim, k)) { e.preventDefault(); return; }
    if (act[k]) { e.preventDefault(); if (!e.repeat || k === '+' || k === '-' || k === '=') act[k](); }
  });
  addEventListener('keyup', e => keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key));
  addEventListener('blur', () => keys.clear());
  const wheel = e => { e.preventDefault(); zoomBy(Math.exp(-clamp(e.deltaY, -120, 120) / 280)); };
  canvas.addEventListener('wheel', wheel, { passive: false }); canvas.addEventListener('pointermove', e => { MapView.point(e.offsetX, e.offsetY); if (!drag?.far) PlanView.move(e.offsetX, e.offsetY); canvas.style.cursor = showMap && PlanView.hot(e.offsetX, e.offsetY) ? 'pointer' : ''; });
  canvas.addEventListener('pointerleave', () => PlanView.move(null)); let dragged = false, mark = false; // dragged: the click that follows chooses nothing; mark: the pointer holds the mark of a burn
  canvas.addEventListener('pointerdown', e => { dragged = false; mark = showMap && PlanView.down(e.offsetX, e.offsetY); if (mark) canvas.setPointerCapture(e.pointerId); }); canvas.addEventListener('pointerup', () => { dragged = PlanView.up(); mark = false; });
  /* Looking around: drag the flight view or the map, also through the dark sheet of a pause or a tutorial card. A press that hardly moves is a click. */
  let drag = null; // { id, x, y: where the pointer was, far: it has moved enough to count }
  function draggable(e) {
    e.addEventListener('pointerdown', p => { if (p.target.closest('#card') || p.button > 1 || drag || mark) return; drag = { id: p.pointerId, x: p.clientX, y: p.clientY, far: false }; if (p.button) p.preventDefault(); });
    e.addEventListener('pointermove', p => {
      if (!drag || p.pointerId !== drag.id) return; if (!p.buttons) return letGo(p); const dx = p.clientX - drag.x, dy = p.clientY - drag.y; if (!drag.far && Math.hypot(dx, dy) < 5) return;
      if (!drag.far) { drag.far = true; PlanView.move(null); e.setPointerCapture(p.pointerId); document.body.classList.add('dragging'); }
      (showMap ? MapView : Scene).drag(dx, dy); drag.x = p.clientX; drag.y = p.clientY;
    });
    const letGo = p => { if (!drag || p.pointerId !== drag.id) return; dragged = drag.far; drag = null; document.body.classList.remove('dragging'); };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) e.addEventListener(t, letGo);
  }
  draggable(canvas);
  /* Is our ship out of the picture? Then flying it brings it back. */
  const lost = () => { const at = !showMap && Scene.view()?.ours; return !!at && (at[0] < 100 || at[1] < 40 || at[0] > canvas.clientWidth - 100 || at[1] > canvas.clientHeight - 30); };
  /* The way back to the ship, clear of whatever stands along the lower edge. */
  function wayBack() {
    const b = $('back'), on = !drag?.far && !sim.over && (showMap ? MapView.panned : Scene.view()?.panned); b.hidden = !on; if (!on) return;
    text('backword', showMap ? 'Back to the middle' : 'Back to the ship'); const at = lost() && Scene.view().ours, W = canvas.clientWidth, H = canvas.clientHeight; $('backway').style.display = at ? '' : 'none'; if (at) $('backway').style.rotate = Math.atan2(at[1] - H / 2, at[0] - W / 2) + 'rad';
    const w = b.offsetWidth, h = b.offsetHeight, taken = ['mapkeys', 'heat', 'hint', 'place', 'keys', 'land', 'meet', 'plan'].map(id => $(id)).filter(e => e.offsetParent).map(e => e.getBoundingClientRect());
    const free = (x, y) => !taken.some(r => r.left < x + w + 8 && r.right > x - 8 && r.top < y + h + 8 && r.bottom > y - 8), low = H - h - 14, spots = [low, low - 36].flatMap(y => [(W - w) / 2, W * 0.75 - w / 2, W * 0.25 - w / 2, W - w - 14, 14].map(x => [x, y]));
    const [x, y] = spots.find(s => free(...s)) || spots[0]; b.style.left = x + 'px'; b.style.top = y + 'px';
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-key]'); if (!b) return;
    if (!DockView.press(sim, b.dataset.key)) act[b.dataset.key]?.(); b.blur(); // so Space goes back to staging
  });
  $('again').onclick = restart; $('endload').onclick = load; $('endretry').onclick = () => { loadFlight(before); toast('Back to just before the landing'); }; $('endhelp').onclick = () => { helping.set(true); text('endhelp', 'Landing help is on'); $('endhelp').disabled = true; $(before ? 'endretry' : 'again').focus(); };
  $('restart').addEventListener('close', () => { paused = false; const say = $('restart').returnValue; if (say === 'yes') restart(); if (say === 'leave') startFlight(design, JSON.parse(freshLog)); $('restart').returnValue = ''; });

  DockView.init({ sim: () => sim, toast, port: (own, i) => DockView.choose(sim, own, i), goTo: id => goTo(id), tidy: () => tidyKeys(), pause: on => { paused = on; keys.clear(); } });

  PlanView.init({ sim: () => sim, toast, tidy: () => tidyKeys() });
  Arrival.init({ title: homeWords, again: restart, choose: () => $('rockets').click(), quiet() { keys.clear(); toastTimer = 0; $('toast').className = ''; } });
  Coach.init({
    kit: { ferry: EXAMPLES.find(d => d.name === 'Puffin'), station: EXAMPLES.find(d => d.name === 'Rookery') }, wheel, halt: on => { paused = on; }, quiet: () => keys.clear(), map: on => { onMap(on); }, draggable, away: () => (showMap ? MapView.panned : Scene.view()?.panned) || !!drag?.far, home: () => (showMap ? MapView : Scene).back(), keep: saveFlight, goBack: loadFlight, about, sim: () => sim, more: pauseKeys, fly: lessonFlight, putBack, left: () => window.toBuilder?.(),
    setAside: () => { DockView.keep(sim); return saveFlight(); }, press: k => { if (/^[adws]$/.test(k)) return; if (!DockView.press(sim, k)) act[k]?.(); }
  });

  /* Choosing where to go. The figures are speed changes from the pad to the ground there and home again, flown by the test pilot. */
  const TRIPS = [['pim', 'Loam’s moon. No air.', 4750], ['rusk', 'A small red planet. Thin air.', 6200], ['crumb', 'Rusk’s tiny moon. Hardly any gravity.', 4700], ['orla', 'A giant with rings. No ground, so go into orbit.', 4200], ['sleet', 'Orla’s icy moon. Far and cold.', 6000], ['osta', 'Home.', 0]];
  { const p = document.createElement('p'); p.innerHTML = '<span>Where to go</span><span>there and back</span>'; $('trips').append(p); }
  $('trips').append(...TRIPS.map(([id, about, cost]) => {
    const b = document.createElement('button'), i = new Image(40, 40), w = document.createElement('span'), n = document.createElement('b'), a = document.createElement('small');
    i.src = Art.url(MapView.LOOK[id]); i.alt = ''; n.append(Physics.bodies[id].name, Object.assign(document.createElement('i'), { textContent: cost ? `${cost.toLocaleString('en')} m/s` : '' })); a.textContent = about; w.append(n, a); b.type = 'button'; b.id = 'trip-' + id; b.append(i, w); b.onclick = () => { goTo(id); }; return b;
  }), Object.assign(document.createElement('div'), { id: 'regions' }));
  $('trips').append(Object.assign(document.createElement('button'), { type: 'button', id: 'tripsdone', textContent: 'Done', onclick: () => trips(false) }));
  function trips(show) { if (!show) return $('trips').close(); paused = true; keys.clear(); if (!$('trips').open) $('trips').showModal(); { LandView.chooser($('regions'), sim, land); for (const [id] of TRIPS) $('trip-' + id).setAttribute('aria-pressed', sim.goal === id); $('trip-' + sim.goal).focus(); } }
  $('trips').addEventListener('close', () => { paused = false; if (!Coach.holding) document.activeElement?.blur(); Coach.renew(); }); // back to the pause, if that is where it was opened
  function goTo(id) { if (sim.goal !== id) sim.aim = null; sim.goal = id; if (id !== 'osta') going = id; if ($('trips').open) trips(Physics.bodies[id].regions.length > 0); toast(`Next stop: ${Physics.bodies[id].name}`); } // the list stays open, to choose a region there
  function land(id) { // the region to come down in
    const s = sim.targetShip; if (s && s.v.landed) sim.setTarget(null); sim.aim = id; trips(false); toast(id ? `Landing in ${Physics.bodies[sim.goal].regions.find(r => r.id === id).name}` : `Landing anywhere easy on ${Physics.bodies[sim.goal].name}`);
  }
  $('trips').addEventListener('pointerdown', e => { const r = $('trips').getBoundingClientRect(); if (e.target === $('trips') && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) trips(false); });
  canvas.addEventListener('click', e => { if (dragged || (showMap && PlanView.click(e.offsetX, e.offsetY))) return; const w = showMap && !Coach.on && MapView.pick(e.offsetX, e.offsetY); if (w && w.up && w.id !== sim.goal && TRIPS.some(t => t[0] === w.id)) goTo(w.id); });

  /* Choosing a rocket */
  const HANGAR = [[Design.wren, 'Three stages. Enough to land on Pim and come back.'], [EXAMPLES[0], 'Two stages. Good for orbit.'], [EXAMPLES[1], 'Two stages with solid side boosters.'], [EXAMPLES[2], 'A space station with four ports. Leave it in orbit.'], [EXAMPLES[3], 'Docks with a station and brings its pilot home.'], [EXAMPLES[4], 'Lands a room for four on Pim or Rusk, and stays there.'], [EXAMPLES[5], 'Lands a fuel maker. Put it down beside a room.'], [EXAMPLES[6], 'A station to live in. Goes up with two people, and two beds free.']];
  $('ready').append(...HANGAR.map(([d, about]) => { const b = document.createElement('button'), n = document.createElement('b'), a = document.createElement('span'); n.textContent = d.name; a.textContent = about; b.type = 'button'; b.append(n, a); b.onclick = () => { $('hangar').close(); startFlight(d); }; return b; }));
  $('rockets').onclick = e => { e.currentTarget.blur(); paused = true; text('wrong', ''); $('hangar').showModal(); };
  $('hangar').addEventListener('close', () => { paused = false; });
  $('flypaste').onclick = () => { try { startFlight(JSON.parse($('paste').value)); $('hangar').close(); } catch (e) { text('wrong', e instanceof SyntaxError ? 'That is not a rocket design. Copy the whole JSON from the builder.' : 'This rocket cannot fly: ' + e.message); } };

  /* ---------- The clock ---------- */
  const has = (...k) => k.some(x => keys.has(x));
  let last = 0, stood = false;
  function frame(now) {
    requestAnimationFrame(frame); tick(Math.min(0.1, (now - last) / 1000 || 0)); last = now;
  }
  function tick(dt) {
    const k = devicePixelRatio, W = canvas.clientWidth, H = canvas.clientHeight;
    if (canvas.width !== Math.round(W * k) || canvas.height !== Math.round(H * k)) { canvas.width = Math.round(W * k); canvas.height = Math.round(H * k); }
    Coach.tick(sim, dt); const still = paused || Coach.holding; if ((stood && !still || !still && keys.size) && lost()) Scene.back(false, true); stood = still; // time goes on, or the pilot steers
    if (!still) {
      sim.turn = (has('d') ? 1 : 0) - (has('a') ? 1 : 0);
      const t = (has('w') ? 1 : 0) - (has('s') ? 1 : 0);
      DockView.tick(sim, dt, keys);
      if (t && !sim.over) sim.throttle = clamp(sim.throttle + t * dt * sim.notch, 0, 1);
      sim.advance(dt * Coach.slow); const cut = Guide.tend(sim, sim.tip); if (cut) toast(cut); news();
      Arrival.tick(sim, dt, () => showMap || !!open() || !!Base.guide(sim) || Chutes.down(sim.vessel));
    }
    if (toastTimer > 0 && (toastTimer -= dt) <= 0) $('toast').className = '';
    ctx.setTransform(k, 0, 0, k, 0, 0);
    (showMap ? MapView : Scene).draw(ctx, W, H, sim, dt); $('mapkey').setAttribute('aria-pressed', showMap); $('mapkeys').hidden = !showMap; wayBack();
    instruments(dt); FlightSound.tick(sim, dt, { paused: paused || Coach.holding, map: showMap, coming });
  }
  // The key list opens for a first flight, folds away once you are in space, and then stays as you leave it
  const panel = { get: () => { try { return localStorage.getItem('flight-keys'); } catch { return null; } }, set: v => { try { localStorage.setItem('flight-keys', v); } catch { /* not kept */ } } };
  const fold = open => { $('keys').open = open; };
  const keysOpen = () => panel.get() ? panel.get() === 'open' : innerWidth >= 800;
  fold(keysOpen());
  $('keys').querySelector('summary').addEventListener('click', () => panel.set($('keys').open ? 'closed' : 'open')); // runs before it toggles
  tidyKeys = () => { if (!panel.get()) fold(false); };
  Object.defineProperty(window, 'flight', { get: () => sim }); // for tests and the builder
  const start = d => { try { if (d && d.sim) loadFlight(d); else startFlight(design); } catch { startFlight(Design.wren); } if (d && d.lesson) Coach.start(d.lesson); requestAnimationFrame(frame); };
  window.claude?.hot?.snapshot(() => { if (Coach.on) return { ...Coach.aside, lesson: Coach.lesson.id }; DockView.keep(sim); return saveFlight(); }); // also asked when the player goes back to the builder
  if (window.claude?.hot?.ready) window.claude.hot.ready(start); else start(window.claude?.hot?.data ?? {});
}
