/* The card for a planned burn, and the marks of burns on the map: the pilot's own and the guide's. The burn itself is in burn.js. */
const PlanView = (() => {
  'use strict';
  const $ = id => document.getElementById(id), text = (id, s) => { const e = $(id); if (e.textContent !== s) e.textContent = s; };
  const ROWS = { ahead: ['Forward', 'Backward'], out: ['Outward', 'Inward'] }, MOST = 9999, START = 50, sign = { ahead: 1, out: 1 }; // the way a row goes while its number is 0
  let api = null, shownFor = null, seen = null, age = 1, key = '', guideSeen = null, guideKey = '';

  const say = s => api.toast(s), sim = () => api.sim();
  const speed = v => (v < 9.95 && v % 1 ? v.toFixed(1) : Math.round(v).toLocaleString('en')) + ' m/s', height = m => m < 0 ? 'below ground' : isFinite(m) ? Units.dist(m) : 'escaping';
  const words = p => { const a = []; for (const k in ROWS) if (Math.abs(p[k]) >= 0.05) a.push(`${ROWS[k][p[k] < 0 ? 1 : 0].toLowerCase()} ${speed(Math.abs(p[k]))}`); return a.join(', ') || 'nothing yet'; };

  /* A new burn. A pilot who faces backward most likely wants to slow down. */
  function open(at = null, burn = null) {
    const s = sim(); if (s.over || s.vessel.landed) return say('You can plan a burn once you are flying');
    sign.ahead = s.hold === 'back' ? -1 : 1; sign.out = 1; s.setPlan({ at, ahead: sign.ahead * START, ...burn }); api.tidy(); age = 1;
  }
  function close() { const s = sim(); if (s.myBurn && s.myBurn.auto && s.burning()) s.throttle = 0; s.setPlan(null); }
  /* B: first the card, then the burn. */
  function press() {
    const s = sim(), p = s.myBurn; if (!p) return open(); if (p.auto) return say(s.burning() ? 'X stops the engine' : 'The ship waits for the right moment. N skips there');
    const no = s.flyPlan(); if (no) say(no);
  }
  const locked = p => p.auto || p.run;
  const step = v => v < 20 ? 1 : v < 100 ? 5 : v < 500 ? 10 : 50;
  function change(k, by) { // whole steps, so that the number stays round
    const p = sim().myBurn; if (!p || locked(p)) return; const v = p[k], n = step(Math.abs(v) - (v * by < 0 ? 0.5 : 0)); set(k, Math.round((v + by * n) / n) * n);
  }
  function set(k, v) { const p = sim().myBurn; if (!p || locked(p) || !isFinite(v)) return; p[k] = Math.max(-MOST, Math.min(MOST, v)); if (p[k]) sign[k] = Math.sign(p[k]); age = 1; }
  function place(at) { const p = sim().myBurn; if (p && !locked(p)) { p.at = at; age = 1; } }

  /* What a burn leads to, in a few words. */
  function leads(w) {
    const p = w.path[0], to = w.path.find(q => q.why === 'enter'), next = to && w.path[w.path.indexOf(to) + 1];
    if (to) { const h = next && next.orbit.peri - to.to.radius; return h === undefined ? `Reaches ${to.to.name}` : h < 0 ? `Hits ${to.to.name}` : `Passes ${to.to.name} at ${Units.dist(h)}`; }
    if (p.why === 'loop' && p.orbit.peri < p.body.radius + (p.body.atmo ? p.body.atmo.top : 0)) return `Comes down on ${p.body.name}`; if (p.why === 'exit') return `Leaves ${p.body.name} behind`; if (p.why === 'air') return `Comes down on ${p.body.name}`; if (p.why === 'ground') return `Hits the ground of ${p.body.name}`; return `Stays in orbit of ${p.body.name}`;
  }
  /* Foretelling a path takes a moment, so it is done again only when something has changed, and a few times a second for a burn from right here. */
  function look(s, dt) {
    const p = s.myBurn; age += dt; if (!p) { seen = null; return; }
    const k = [p.at, p.ahead, p.out, !!p.run].join(); if (seen && k === key && age < (p.at === null || p.run ? 0.15 : 1)) return;
    key = k; age = 0; seen = Burn.planned(s);
  }
  /* The guide's mark, foretold in the same way. */
  function guides(s) {
    const b = s.myBurn ? null : s.tip && s.tip.burn; if (!b) return guideSeen = null;
    const k = [Math.round(b.at), Math.round(b.ahead)].join(); if (k !== guideKey || !guideSeen) { guideKey = k; guideSeen = Burn.planned(s, { out: 0, run: null, ...b }); } return guideSeen;
  }

  function tick(s, dt) {
    look(s, dt); const p = s.myBurn, w = seen; $('plan').hidden = !p || !w; $('planburn').setAttribute('aria-pressed', !!p); if (!p || !w) { shownFor = null; return; }
    const o = s.path()[0], closed = o.why === 'loop' || o.orbit.a > 0, soon = t => isFinite(t) && t > s.t && (o.why === 'loop' || t < o.t1), ends = { now: null, apo: closed ? o.orbit.nextApo(s.t) : Infinity, peri: o.orbit.nextPeri(s.t) }, off = locked(p);
    for (const e in ends) { const b = $('at-' + e); b.disabled = off || (e !== 'now' && !soon(ends[e])); b.setAttribute('aria-pressed', e === 'now' ? p.at === null : p.at !== null && Math.abs(p.at - ends[e]) < 1); }
    text('planwhen', p.auto && s.burning() ? 'Burning' : p.auto && p.at === null ? 'Turning' : p.at === null || p.run ? 'From right here' : 'In ' + Units.time(Math.max(0, w.start - s.t)));
    for (const k in ROWS) {
      const v = p[k] || 0, row = $('row-' + k); text('way-' + k, ROWS[k][(v || sign[k]) < 0 ? 1 : 0]); row.querySelectorAll('button,input').forEach(b => { b.disabled = off; });
      const i = $('dv-' + k); if (document.activeElement !== i || p !== shownFor) { const t = String(Math.round(Math.abs(v) * 10) / 10); if (i.value !== t) i.value = t; }
    }
    shownFor = p; const q = w.path[0], R = q.body.radius; text('planapo', height(q.orbit.apo - R)); text('planperi', height(q.orbit.peri - R)); text('planleads', leads(w));
    const list = s.stages(), now = list.find(f => f.n === s.stage - 1), all = list.reduce((n, f) => n + f.dv, 0), short = w.dv > all + 0.5, more = !short && now && now.dv > 0 && w.dv > now.dv + 0.5;
    text('plancost', short ? `Only ${speed(all)} of fuel left` : more ? `This stage has only ${speed(now.dv)}` : p.run ? `${speed(w.dv)} left, ${Units.time(w.time)}` : `Engine on for ${w.time < 9.95 ? w.time.toFixed(1) + ' s' : Units.time(w.time)}`); $('plancost').className = short || more ? 'warn' : '';
    text('planword', p.auto ? s.burning() ? 'Stop the engine' : 'Wait, not yet' : p.run ? 'Burn the rest' : 'Fly this burn'); text('plankey', p.auto ? 'X' : 'B');
  }

  /* What the desk says while a burn is planned for later or going on. */
  function tip(s) {
    const p = s.myBurn, w = seen; if (!p || !w || (p.at === null && !p.auto && !p.run)) return null;
    const head = 'Your own burn', wait = w.start - s.t, left = ['Left', speed(w.dv)];
    if (s.burning() && s.hold === 'plan') return { head, say: 'The engine stops by itself. X stops it now.', now: [left, ['Time', Units.time(w.time)]] };
    if (p.run) return { head, say: 'The engine is off before the burn is done. Press B to burn the rest.', now: [left] };
    if (wait <= 2) return { head, say: p.auto ? 'The ship turns first. Then the engine starts by itself.' : 'Press B, and the ship turns and burns by itself.', now: [['Burn in', 'now'], ['Takes', speed(w.dv)]] };
    return { head, say: p.auto ? `The ship does it all by itself.${wait > 45 ? ' Press N to skip there.' : ''}` : 'Press B to let the ship do it. Or press 7 to face the mark, and Z when it is time.', now: [['Burn in', Units.time(wait)], ['Takes', speed(w.dv)]], skip: wait > 45 ? w.start - 20 : undefined };
  }

  /* ---------- On the map ---------- */
  let drag = false, track = [], own = null, theirs = null, pointed = null; // track: points of the present path on the screen, as [x, y, t]
  const near = (a, x, y, r) => a && Math.hypot(a[0] - x, a[1] - y) < r;
  /* The moment the path passes closest to a point of the screen, within r pixels. */
  function along(x, y, r) {
    let best = null, d = r; for (let i = 1; i < track.length; i++) {
      const [ax, ay, at] = track[i - 1], [bx, by, bt] = track[i], ux = bx - ax, uy = by - ay, u = Math.max(0, Math.min(1, ((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy || 1))), q = Math.hypot(ax + ux * u - x, ay + uy * u - y);
      if (q < d) { d = q; best = [ax + ux * u, ay + uy * u, at + (bt - at) * u]; }
    } return best;
  }
  const free = () => { const s = sim(); return !s.over && !s.vessel.landed && !(s.myBurn && locked(s.myBurn)); };
  /* Called by the map with what it has drawn. Draws the marks, and what a click would do. */
  function draw(ctx, points, own2, theirs2, label, away) {
    track = points; own = own2; theirs = theirs2; const s = sim();
    const mark = (at, name) => { Art.draw(ctx, 'icon-burn', at[0], at[1], 32, 1); label(at[0], at[1], name, away(at[0])); };
    if (own) mark(own, s.myBurn.run ? 'The rest of your burn' : 'Burn ' + words(s.myBurn)); else if (theirs) { mark(theirs, `Burn ${words({ out: 0, ...s.tip.burn })}${near(theirs, ...(pointed || [-99, -99]), 18) ? ': click to change it' : ''}`); const to = leads(guideSeen).replace(/^(Hits (?!the)|Passes )(\w+).*/, 'Reaches $2'); if (!/^Stays/.test(to)) label(theirs[0], theirs[1] + 20, to, away(theirs[0])); }
    if (!pointed || drag || !free() || near(own, ...pointed, 18) || near(theirs, ...pointed, 18)) return; const on = along(...pointed, 11); if (!on) return;
    ctx.fillStyle = '#ff7a5c'; ctx.strokeStyle = '#f6efe0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(on[0], on[1], 6, 0, 7); ctx.fill(); ctx.stroke(); label(on[0], on[1] - 16, s.myBurn ? 'Move the burn here' : 'Plan a burn here', 1);
  }
  const hot = (x, y) => free() && !!(near(own, x, y, 18) || near(theirs, x, y, 18) || along(x, y, 11));
  function down(x, y) { drag = free() && !!near(own, x, y, 18); return drag; }
  function move(x, y) { pointed = x === null ? null : [x, y]; if (!drag) return; const on = along(x, y, Infinity); if (on) place(Math.max(sim().t + 1, on[2])); }
  const up = () => { const was = drag; drag = false; return was; };
  /* A click on the map. True when it was meant for a burn. */
  function click(x, y) {
    if (!free()) return false; const s = sim(); if (near(own, x, y, 18)) return true;
    if (near(theirs, x, y, 18)) { open(null, { out: 0, ...s.tip.burn, ahead: Math.round(s.tip.burn.ahead * 10) / 10 }); return true; }
    const on = along(x, y, 11); if (!on) return false; if (s.myBurn) place(on[2]); else open(on[2]); return true;
  }

  function init(a) {
    api = a;
    for (const k in ROWS) {
      const i = $('dv-' + k), row = $('row-' + k), flip = () => { const p = sim().myBurn; if (!p) return; sign[k] = -(Math.sign(p[k]) || sign[k]); set(k, -p[k]); };
      const read = () => { const v = parseFloat(i.value.replace(/[\s,]/g, '')); if (isFinite(v)) set(k, v < 0 ? v : v * (Math.sign(sim().myBurn?.[k]) || sign[k])); };
      i.addEventListener('input', read); i.addEventListener('focus', () => i.select()); i.addEventListener('blur', () => { shownFor = null; });
      i.addEventListener('keydown', e => { const d = { ArrowUp: 1, ArrowDown: -1 }[e.key]; if (d) { e.preventDefault(); change(k, d * (Math.sign(sim().myBurn?.[k]) || sign[k])); shownFor = null; } if (e.key === 'Enter' || e.key === 'Escape') i.blur(); });
      row.addEventListener('wheel', e => { e.preventDefault(); change(k, e.deltaY < 0 ? 1 : -1); shownFor = null; }, { passive: false }); $('way-' + k).onclick = flip;
      for (const b of row.querySelectorAll('[data-by]')) { // goes on while it is held down
        let timer = 0; const by = +b.dataset.by, stop = () => clearTimeout(timer), go = wait => { change(k, by); timer = setTimeout(go, wait, 60); };
        b.addEventListener('pointerdown', () => { stop(); go(380); }); for (const e of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(e, stop); b.addEventListener('click', e => { if (!e.detail) change(k, by); b.blur(); });
      }
    }
    $('at-now').onclick = () => place(null); $('at-apo').onclick = () => place(sim().path()[0].orbit.nextApo(sim().t)); $('at-peri').onclick = () => place(sim().path()[0].orbit.nextPeri(sim().t));
    $('plango').onclick = e => { e.currentTarget.blur(); if (sim().myBurn?.auto) sim().haltPlan(); else press(); }; $('planoff').onclick = close; $('planburn').onclick = e => { e.currentTarget.blur(); const p = sim().myBurn; if (p && p.auto) press(); else if (p) close(); else open(); }; for (const e of ['now', 'apo', 'peri']) $('at-' + e).addEventListener('click', ev => ev.currentTarget.blur());
  }
  return { init, press, open, close, tick, tip, get seen() { return seen; }, guides, draw, hot, down, move, up, click, leads, words };
})();
