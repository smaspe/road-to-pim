/* career-ui.js: career mode in the builder page. Start screen, tech tree and achievements.
 * The rules are in career-core.js. The builder is reached only through window.Builder,
 * and asks window.GameMode, as INTERFACE.md describes. */
{
const C = Career, PARTS = RocketCore.PARTS, KEYS = { state: 'rocket-career:state', mode: 'rocket-career:mode', here: 'rocket-career:here' };
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const $ = id => document.getElementById(id);
const FLASK = '<svg class="flask" viewBox="0 0 20 20" aria-hidden="true"><path d="M7 2h6M8 2v5.5L3.4 15a2 2 0 001.7 3h9.8a2 2 0 001.7-3L12 7.5V2" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><path d="M6.4 12.5h7.2l2 3.6H4.4z" fill="currentColor"/></svg>';

/* ---------- Keeping it ---------- */
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
  drop(k) { try { localStorage.removeItem(k); } catch { /* nothing was kept */ } }
};
// Ships left in space. The flight page keeps them, one entry per career. Here they only travel with a copied career.
const shipsOf = s => 'flight-world:' + s.id;
let state = C.read(store.get(KEYS.state)), mode = store.get(KEYS.mode), keeps = true, view = 'tree';
if (mode === 'career' && !state) mode = null;
// Another tab may have moved the career on, so take the stored one before changing it.
function change(fn) { state = fn(C.read(store.get(KEYS.state)) || state); keeps = store.set(KEYS.state, state); }
addEventListener('storage', e => { if (e.key === KEYS.state) { state = C.read(store.get(KEYS.state)) || state; tellFlight(); draw(); } });
const inCareer = () => mode === 'career' && !!state;
const affordable = () => C.NODES.filter(n => !C.blocked(state, n.id));

/* ---------- What the builder asks ---------- */
const names = types => types.map(t => PARTS[t].name).join(', ');
const rules = {
  part: type => C.isOpen(state, type) ? null : `Unlock ${C.nodeOf(type).name} in the tech tree first.`,
  check: design => { const no = C.lockedIn(state, design); return no.length ? `Not unlocked yet: ${names(no)}.` : null; },
  launching: () => ({ log: C.newLog(state) })
};
function setMode(m) {
  mode = m; store.set(KEYS.mode, m);
  window.GameMode = inCareer() ? rules : null;
  window.Builder?.refresh();
  tellFlight();
  drawBar();
}
// The flight page shows goals only while it has a career. It asks when it has loaded, and is told when the mode or what is unlocked changes.
// What is earned in flight it knows first.
const tellFlight = () => $('flight')?.contentWindow.postMessage({ career: { state: inCareer() ? state : null } }, '*');

/* ---------- What the flight tells ---------- */
let gained = 0;
addEventListener('message', e => {
  if (e.source !== $('flight')?.contentWindow || !e.data) return;
  const m = e.data.career;
  if (m?.hello) tellFlight();
  if (e.data.rocket?.menu) { gained = 0; return setTimeout(() => open(mode && !e.data.rocket.taught ? 'base' : 'start')); } // once the builder has its screen back
  if (e.data.rocket?.back && !box.hidden) return setTimeout(() => open(view)); // back from a tutorial, to the screen it was started from
  if (!inCareer()) return;
  if (m && m.id === state.id && Array.isArray(m.earned)) {
    const before = C.total(state); change(s => m.earned.reduce(C.earn, { ...s, flights: s.flights + (m.flights || 0), played: s.played + (m.played || 0) })); gained += C.total(state) - before;
    drawBar();
  }
  if (m?.tree) return open('tree'); // the player asked for it in the flight page, which is on its way back here
  if (e.data.rocket?.back && gained) {
    const text = `You earned ${gained} science.${affordable().length ? ' You can unlock new parts.' : ''}`;
    gained = 0;
    setTimeout(() => { if (box.hidden) Builder.toast(text, 'Tech tree', () => open('tree')); }); // once the builder has its screen back
  }
});

// Time in the builder counts while the player is doing something there. The flight page reports its own.
let touched = -1e9; const TICK = 5;
for (const e of ['pointermove', 'pointerdown', 'keydown', 'wheel']) addEventListener(e, () => { touched = performance.now(); }, { capture: true, passive: true });
setInterval(() => { if (inCareer() && !document.hidden && $('flight')?.hidden !== false && performance.now() - touched < 60e3) change(s => ({ ...s, played: s.played + TICK })); }, TICK * 1000);
const clock = s => s < 3600 ? `${Math.max(1, Math.round(s / 60))} min` : `${Math.floor(s / 3600)} h ${Math.floor(s % 3600 / 60)} min`;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/* ---------- The screens ---------- */
const box = document.createElement('div');
box.id = 'career'; box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Career');
document.body.append(box);
// A new visit begins at the start screen. A reload, such as an update of the page, stays where the player was.
const here = on => { try { if (on) sessionStorage.setItem(KEYS.here, on); else sessionStorage.removeItem(KEYS.here); } catch { /* then every load begins at the start screen */ } };
const wasHere = () => { try { return sessionStorage.getItem(KEYS.here); } catch { return null; } };
const behind = () => document.querySelectorAll('body>header,body>main');
function open(v) { view = v; here(v !== 'start' && v); box.hidden = false; box.innerHTML = ''; $('toast').hidden = true; for (const el of behind()) el.inert = true; draw(); (box.querySelector('.go') || box.querySelector('button:not(:disabled)'))?.focus({ preventScroll: true }); }
function close() { here('builder'); SpaceCentre.stop(); box.hidden = true; for (const el of behind()) el.inert = false; $('launch').focus(); }

function drawBar() {
  const bar = $('career-bar'), can = inCareer() && affordable().length;
  $('mode').textContent = mode === 'career' ? 'Career' : 'Sandbox';
  bar.hidden = !inCareer();
  if (bar.hidden) return;
  bar.innerHTML = `<button type="button" class="${can ? 'new' : ''}" title="${can ? 'You can unlock new parts' : 'Tech tree and achievements'}" aria-label="Tech tree, ${C.science(state)} science">${FLASK}${C.science(state)}<span class="word"> Tech tree</span></button>`;
  bar.firstChild.onclick = () => open('tree');
}

function draw() {
  drawBar();
  if (box.hidden) return;
  if (!inCareer() && view !== 'lessons' && !(mode && /^(base|track)$/.test(view))) view = 'start';
  const same = box.dataset.view === view && box.querySelector('section'), at = same ? same.scrollTop : null;
  box.className = view === 'start' ? 'start' : view === 'lessons' ? 'learn' : /^(base|track)$/.test(view) ? view : ''; box.dataset.view = view; SpaceCentre.stop();
  if (view === 'base') { box.innerHTML = base(); return SpaceCentre.show(box); }
  if (view === 'track') { box.innerHTML = track(); return chart(); }
  box.innerHTML = view === 'start' ? startScreen() : view === 'lessons' ? lessons() : frame(view === 'tree' ? tree() : feats());
  if (view === 'tree') lines();
  const pane = box.querySelector('section'); pane.scrollTop = at ?? 0;
  if (at !== null || view === 'start' || view === 'lessons' || C.finished(state)) return; // a redraw stays where it was, and the end is told at the top
  // A new visit starts at the first chapter with something to unlock, or else at the one being played.
  const here = view === 'tree' && affordable()[0]?.chapter || C.chapter(state).id;
  if (here !== C.CHAPTERS[0].id) pane.scrollTop = pane.querySelector(`[data-chapter="${here}"]`).getBoundingClientRect().top - pane.getBoundingClientRect().top - 8;
}

// app.js starts after this file, so at first there is no Builder.
const ago = at => { const m = Math.round((Date.now() - at) / 6e4), h = Math.round(m / 60), d = Math.round(h / 24); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : h < 24 ? `${plural(h, 'hour')} ago` : `${plural(d, 'day')} ago`; };
// What was going on, the latest first. Each says what it is, because days may have passed.
function waiting() {
  const f = window.Builder?.flight, l = window.Builder?.lesson, list = [];
  if (f) list.push({ at: f.at || 0, do: 'flight', title: f.name ? `Back to your flight: ${f.name}` : 'Back to your flight', say: f.name ? `${f.where}. ${!f.career ? 'Sandbox' : f.career === state?.id ? 'Career' : 'From an earlier career'}, ${ago(f.at)}.` : 'It is waiting where you left it.' });
  if (l) list.push({ at: l.about.at, do: 'lesson', title: `Back to the tutorial: ${l.name}`, say: `You were ${l.n && l.of > 1 ? `at step ${l.n} of ${l.of}` : 'halfway'}, ${ago(l.about.at)}.` });
  return list.sort((a, b) => b.at - a.at);
}
const startScreen = (flying = waiting()) => `<img class="moon" src="${CAREER_ART.moon}" alt=""><div class="land"></div><img class="ship" src="${CAREER_ART.ship}" alt="">
  <section><main><h1><img src="${CAREER_ART.icon}" alt="">Road to Pim</h1>
  ${flying.map((w, i) => `<button type="button" class="${i ? '' : 'go'}" data-do="${w.do}"><b>${esc(w.title)}</b><span>${esc(w.say)}</span></button>`).join('')}
  ${state ? `<button type="button" class="${flying.length ? '' : 'go'}" data-do="continue"><b>Continue career</b><span>${C.science(state)} science to spend, ${state.earned.length} of ${C.GOALS.length} achievements${state.played > 60 ? `, ${clock(state.played)} played` : ''}</span></button>`
    : `<button type="button" class="${flying.length ? '' : 'go'}" data-do="new"><b>Start a career</b><span>Begin with five parts. Fly to earn science, and unlock the rest.</span></button>`}
  <button type="button" data-do="sandbox"><b>Sandbox</b><span>Every part, from the start.</span></button>
  <button type="button" data-do="lessons"><b>Tutorials</b><span>${learnt() ? `${learnt()} of ${Lessons.LIST.length} done.` : 'New here? Learn to fly, one short step at a time.'}</span></button>
  <div class="row">${state ? '<button type="button" data-do="restart">Start over</button><button type="button" data-do="copy">Copy career</button>' : ''}<button type="button" data-do="load">Load career</button></div></main></section>`;

// The way to the main menu: the same button, in the same place, on every screen that has one
const MENU = '<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12.5 4l-6 6 6 6"/></svg><span class="wide">Main menu</span><span class="slim">Menu</span>';
const toMenu = `<button type="button" class="tomain" data-do="menu">${MENU}</button>`;
const CENTRE = MENU.replace('Main menu', 'Space centre').replace('>Menu<', '>Centre<'), toCentre = `<button type="button" class="tomain" data-do="base">${CENTRE}</button>`;

// The tutorials are flown in the flight page, which also keeps what was done. ../flight/src/lessons.js has them all.
const learnt = () => { const did = Lessons.done(); return Lessons.LIST.filter(l => did.has(l.id)).length; };
const lessons = () => {
  const did = Lessons.done(), next = Lessons.LIST.find(l => !did.has(l.id));
  return `<header>${toMenu}<h1>Tutorials</h1><span class="purse"><small>${learnt()} of ${Lessons.LIST.length} done</small></span><span class="gap"></span></header>
  <section tabindex="-1"><p class="lead">Each one starts right where it gets interesting, and stops time to explain. Do them in any order.</p><ol id="course">${Lessons.LIST.map(l => `<li><button type="button" class="${l === next ? 'go' : ''}${did.has(l.id) ? ' own' : ''}" data-lesson="${l.id}"><b>${esc(l.name)}</b><i>${did.has(l.id) ? '✓ Done' : `${l.minutes} min`}</i><span>${esc(l.about)}</span></button></li>`).join('')}</ol></section>`;
};
const frame = body => `<header>${toCentre}<h1>R&amp;D</h1>
  <div class="tabs"><button type="button" data-view="tree" aria-pressed="${view === 'tree'}">Tech tree</button><button type="button" data-view="feats" aria-pressed="${view === 'feats'}">Achievements ${state.earned.length}/${C.GOALS.length}</button></div>
  <span class="purse">${FLASK}${C.science(state)} <small>science</small></span><span class="gap"></span>
  <button type="button" class="go" data-do="build">Build a rocket</button>${view === 'tree' ? aims() : ''}</header><section tabindex="-1">${keeps ? '' : '<p>This browser will not keep your career. Use Copy career in the main menu before you leave.</p>'}${body}</section>`;

const aims = () => { const list = C.next(state); return list.length ? `<p id="aims"><b>Earn science next:</b>${list.map(g => `<span>${esc(g.how)} <i>+${g.science}</i></span>`).join('')}</p>` : ''; };
const ending = () => {
  const list = C.next(state), tally = `${plural(state.flights, 'flight')} and ${clock(state.played)}`;
  return C.finished(state) ? `<p id="done"><b>You finished the career</b><span>It took ${tally}.${list.length ? ' There is more to achieve if you like.' : ' Every achievement is yours.'}</span></p>` : '';
};
const title = (c, more) => { const g = C.goal(c.goal), own = state.earned.includes(c.goal); return `<header><h2>${esc(c.name)}</h2>${more}<p class="${own ? 'own' : ''}">${own ? `✓ <b>${esc(g.name)}</b>` : `<b>Goal:</b> ${esc(g.how)}`}</p></header>`; };
const card = n => {
  const no = C.blocked(state, n.id), own = no?.why === 'done';
  const act = own ? `<div class="try">${n.rockets.map(([name], i) => `<button type="button" data-try="${n.id}" data-i="${i}">Try ${esc(name)}</button>`).join('')}</div>`
    : !no ? `<button type="button" class="go" data-unlock="${n.id}">Unlock for ${FLASK}${n.cost}</button>`
    : `<button type="button" disabled>${no.why === 'needs' ? `Needs ${esc(no.missing.join(' and '))}` : `${FLASK}Costs ${n.cost}, ${no.short} to go`}</button>`;
  return `<article data-node="${n.id}" class="${own ? 'own' : !no ? 'can' : no.why === 'needs' ? 'far' : ''}"><h3>${esc(n.name)}</h3>
    <div class="kit">${n.parts.map(t => `<img src="${SPRITES[t] || ''}" alt="" title="${esc(PARTS[t].name)}">`).join('')}</div><p class="names">${esc(names(n.parts))}</p><p>${esc(n.about)}</p>${act}</article>`;
};
const tree = () => `${ending()}<div id="tree"><svg aria-hidden="true"></svg>${C.CHAPTERS.map(c => `<section data-chapter="${c.id}">${title(c, `<span>${esc(c.about)}</span>`)}<div class="row">${C.NODES.filter(n => n.chapter === c.id).map(card).join('')}</div></section>`).join('')}</div>`;
// Links between cards of one chapter, drawn from where the cards ended up. Not where a row has wrapped.
function lines() {
  const t = $('tree'); if (!t) return;
  const o = t.getBoundingClientRect(), at = id => { const r = t.querySelector(`[data-node="${id}"]`).getBoundingClientRect(); return { l: r.left - o.left, r: r.right - o.left, y: r.top - o.top + r.height / 2 }; };
  t.querySelector('svg').innerHTML = C.NODES.flatMap(n => n.needs.filter(x => C.node(x).chapter === n.chapter).map(from => {
    const a = at(from), b = at(n.id);
    return b.l > a.r ? `<path class="${C.has(state, n.id) ? 'on' : ''}" d="M${a.r} ${a.y}L${b.l} ${b.y}"/>` : '';
  })).join('');
}
new ResizeObserver(() => { if (!box.hidden && view === 'tree') lines(); }).observe(box);

const feats = () => `<div id="feats">${C.CHAPTERS.map(c => {
  const list = C.GOALS.filter(g => g.at === c.id), got = list.filter(g => state.earned.includes(g.id));
  return `<section data-chapter="${c.id}">${title(c, `<span>${got.length} of ${list.length}</span>`)}<ul>${list.map(g => { const own = got.includes(g); return `<li class="${own ? 'own' : ''}"><b>${esc(g.name)}</b><i>${own ? '✓' : FLASK} ${g.science}</i><span>${esc(g.how)}${g.tip ? ' ' + esc(g.tip) : ''}</span></li>`; }).join('')}</ul></section>`;
}).join('')}</div>`;

/* ---------- The space centre ---------- */
// What is out there, from the waiting flight if it belongs to this game, or else as the last flight left it
const minded = () => { const f = window.Builder?.lastFlight; return f?.sim && (f.about?.career ?? null) === (inCareer() ? state.id : null) ? f : null; };
const outThere = () => { const f = minded(); return { keep: !!f, ...Tracking.look(f, store.get(inCareer() ? shipsOf(state) : 'flight-world:sandbox'), f?.about) }; };
const hour = t => { const h = Physics.hourAt(Physics.planet, Physics.PAD, t), m = Math.floor(h * 60) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
function base() {
  const { t, ships } = outThere(), can = inCareer() ? affordable().length : 0, own = ships.find(s => s.mine), rest = ships.length - (own ? 1 : 0), d = window.Builder?.design, first = inCareer() && !state.flights;
  const says = {
    hall: d?.parts.length ? (own ? `Next rocket: ${d.name}` : first ? `${d.name}, your first rocket, is ready` : `${d.name} is on the stand`) : 'The stand is empty',
    lab: inCareer() ? (can ? `${plural(can, 'thing')} to unlock` : `${C.science(state)} science to spend`) : '',
    station: !ships.length ? 'Nothing in space yet' : own ? `${own.name} is waiting for you${rest ? `, and ${plural(rest, 'other ship')}` : ''}` : `${plural(rest, 'ship')} out there`
  };
  const next = inCareer() ? C.next(state)[0] : null;
  return `<header>${toMenu}<h1><small>Home Field Space Centre</small>${inCareer() ? 'Career' : 'Sandbox'}</h1>${inCareer() ? `<span class="purse">${FLASK}<span>${C.science(state)} <small>science</small></span></span>` : ''}
    <span class="hour" title="A day on Loam lasts 4 hours. Time goes on while you fly."><span>${hour(t)} <small>local time</small></span></span><span class="gap"></span>${own ? `<button type="button" class="go" data-do="flight">Back to ${esc(own.name)}</button>` : ''}
    ${next ? `<div class="line"><p id="aims"><b>Next goal:</b><span>${esc(next.how)} <i>+${next.science} science</i></span></p></div>` : ''}</header>${SpaceCentre.html({ career: inCareer(), t, design: d, says, go: own ? null : can ? 'lab' : 'hall' })}`;
}
/* ---------- The tracking station ---------- */
let seen = null, on = null, chosen = null;
function track() {
  seen = outThere(); const { ships } = seen, groups = [...new Set(ships.map(s => s.body))];
  if (!ships.some(s => s.id === chosen)) chosen = ships[0]?.id ?? null; on = ships.find(s => s.id === chosen)?.body || Physics.planet;
  const views = [...new Set([Physics.planet, ...groups])].filter(b => b.up).sort((a, b) => Object.values(Physics.bodies).indexOf(a) - Object.values(Physics.bodies).indexOf(b));
  return `<header>${toCentre}<h1><small>Tracking station</small>${ships.length ? plural(ships.length, 'ship') : 'No ships yet'}</h1><span class="gap"></span></header><section tabindex="-1">
    <div id="chart"><canvas aria-label="Map"></canvas><div class="worlds">${[...views, Physics.sun].map(b => `<button type="button" data-world="${b.id}">${b.up ? esc(b.name) : 'All worlds'}</button>`).join('')}</div></div>
    ${ships.length ? `<ul id="ships">${groups.map(b => `<li><h2>${b.up ? esc(b.name) : 'Round the Sun'}</h2></li>${ships.filter(s => s.body === b).map(s => `<li class="ship" data-ship="${s.id}"><canvas></canvas><button type="button" class="name">${esc(s.name)}</button>${s.why || seen.stuck && !s.mine ? '' : `<button type="button" class="fly${s.mine ? ' go' : ''}" data-fly="${s.id}">${s.mine ? 'Back to it' : 'Fly'}</button>`}<p>${esc(s.where)}</p><p>${esc(s.what)}</p>${s.why || s.mine && seen.stuck ? `<p class="no">${esc(s.why || seen.stuck)}</p>` : ''}</li>`).join('')}`).join('')}</ul>`
      : '<div class="none"><h2>Nothing out there yet</h2><p>Leave a ship in orbit, or on the ground of another world, and it shows up here. You can come back and fly it from this room.</p><button type="button" class="go" data-do="builder">Build a rocket</button></div>'}</section>`;
}
let spots = [];
function chart() {
  const c = box.querySelector('#chart canvas'); if (!c) return; const { clientWidth: w, clientHeight: h } = c, k = devicePixelRatio || 1; c.width = w * k; c.height = h * k;
  const ctx = c.getContext('2d'); ctx.scale(k, k); spots = Tracking.map(ctx, w, h, seen, on, chosen);
  for (const b of box.querySelectorAll('[data-world]')) b.setAttribute('aria-pressed', b.dataset.world === on.id);
  for (const li of box.querySelectorAll('[data-ship]')) {
    const s = seen.ships.find(x => String(x.id) === li.dataset.ship), p = li.querySelector('canvas'); li.classList.toggle('on', s.id === chosen); li.querySelector('.name').setAttribute('aria-pressed', s.id === chosen);
    p.width = 64 * k; p.height = 76 * k; const x = p.getContext('2d'); x.scale(k, k); Tracking.portrait(x, 64, 76, s.v, k);
  }
}
Art.ready.then(() => { if (!box.hidden && view === 'track') chart(); });
new ResizeObserver(() => { if (!box.hidden && view === 'track') chart(); }).observe(box);
const shipAt = id => seen.ships.find(s => String(s.id) === String(id));
const choose = s => { chosen = s.id; on = s.body; chart(); };
box.addEventListener('click', e => {
  if (view !== 'track') return; const fly = e.target.closest('[data-fly]'), world = e.target.closest('[data-world]'), li = e.target.closest('[data-ship]');
  if (fly) { const s = shipAt(fly.dataset.fly); close(); return s.mine ? Builder.resume() : Builder.flyShip(s.id, seen.keep); }
  if (world) { on = Physics.bodies[world.dataset.world]; return chart(); }
  if (li) return choose(shipAt(li.dataset.ship));
  if (e.target.closest('#chart canvas')) { const r = e.target.getBoundingClientRect(), near = spots.map(p => ({ p, d: Math.hypot(p.x - e.clientX + r.left, p.y - e.clientY + r.top) - p.r })).filter(q => q.d < 6).sort((a, b) => !!b.p.ship - !!a.p.ship || a.d - b.d)[0]; if (near) { if (near.p.ship) choose(near.p.ship); else { on = near.p.world; chart(); } } }
});
box.addEventListener('dblclick', e => { const li = view === 'track' && e.target.closest('[data-ship]'); if (li) li.querySelector('[data-fly]')?.click(); });

/* ---------- Copying, loading and starting over ---------- */
const dlg = document.createElement('dialog'); dlg.id = 'career-box'; document.body.append(dlg);
function ask(title, text, buttons, area) {
  dlg.innerHTML = `<h2>${title}</h2><p>${text}</p>${area == null ? '' : `<textarea id="career-text" spellcheck="false" aria-label="Career as text">${esc(area)}</textarea><p class="bad" role="alert"></p>`}<div class="row">${buttons.map(([label], i) => `<button type="button" class="${i ? '' : 'main'}">${label}</button>`).join('')}<button type="button">${buttons.length ? 'Cancel' : 'Close'}</button></div>`;
  dlg.querySelectorAll('.row button').forEach((b, i) => { b.onclick = () => { if (!buttons[i] || buttons[i][1](b) !== false) dlg.close(); }; });
  dlg.showModal();
}
const fresh = () => {
  if (state) store.drop(shipsOf(state));
  // A new career must not be brought back from storage by change(), so it is written directly.
  state = C.create(Date.now().toString(36) + Math.random().toString(36).slice(2, 6)); keeps = store.set(KEYS.state, state);
  setMode('career'); tryOut('start'); open('base');
};
const tryOut = (id, i) => { const { design, about } = C.example(id, i); close(); Builder.open(design, about); };
const DO = {
  new: fresh,
  continue() { setMode('career'); open('base'); },
  sandbox() { setMode('sandbox'); open('base'); },
  menu() { open('start'); },
  base() { open('base'); },
  tree() { open('tree'); },
  track() { open('track'); },
  builder() { close(); },
  flight() { close(); Builder.resume(); },
  lesson() { const l = Builder.lesson; Builder.teach(l.id, l.at); },
  lessons() { open('lessons'); },
  build: close,
  restart() { ask('Start over?', 'Your science, achievements, unlocked parts and ships in space will be gone. Saved rockets stay.', [['Start over', fresh]]); },
  copy() {
    const rockets = Builder.saved;
    ask('Copy career', `This text is your whole career${rockets.length ? `, with your ${plural(rockets.length, 'saved rocket')}` : ''}. Keep it somewhere safe, or load it in another browser.`, [['Copy', b => {
      const t = $('career-text'); navigator.clipboard.writeText(t.value).then(() => { b.textContent = 'Copied'; }, () => { t.select(); dlg.querySelector('.bad').textContent = 'The browser refused. The text is selected, so press Ctrl+C.'; }); return false;
    }]], JSON.stringify({ ...state, ships: store.get(shipsOf(state)) || undefined, rockets: rockets.length ? rockets : undefined }));
  },
  load() {
    ask('Load career', state ? 'Paste a copied career here. It replaces the one in this browser. Your saved rockets stay.' : 'Paste a copied career here.', [['Load', () => {
      let d = null, ships = null, rockets = null; try { const all = JSON.parse($('career-text').value); d = C.read(all); ships = all.ships; rockets = all.rockets; } catch { /* reported below */ }
      if (!d) { dlg.querySelector('.bad').textContent = 'That is not a career. Check that all of it was pasted.'; return false; }
      if (state) store.drop(shipsOf(state));
      state = d; keeps = store.set(KEYS.state, d); if (ships) store.set(shipsOf(d), ships); setMode('career'); open('base');
      const came = Builder.keepToo(rockets); if (came === 0) return; dlg.close();
      ask('Career loaded', came ? `${plural(came, 'saved rocket')} came with it. In the builder, Open shows ${came > 1 ? 'them' : 'it'}.` : 'Its saved rockets did not fit in this browser. Delete some that you don’t need, then load the career again.', []); return false;
    }]], '');
  }
};
box.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.do) DO[b.dataset.do]();
  else if (b.dataset.view) open(b.dataset.view);
  else if (b.dataset.lesson) Builder.teach(b.dataset.lesson);
  else if (b.dataset.try) tryOut(b.dataset.try, +b.dataset.i);
  else if (b.dataset.unlock) {
    change(s => C.unlock(s, b.dataset.unlock)); tellFlight(); Builder.refresh(); draw();
    box.querySelector(`[data-try="${b.dataset.unlock}"]`)?.focus({ preventScroll: true });
  }
});
// The builder listens for keys on the window. While a career screen is open they stay here, except Q, which turns the sound off and on everywhere.
addEventListener('keydown', e => {
  if (box.hidden || dlg.open || e.key.toLowerCase() === 'q') return;
  if (e.key === 'Escape' && document.querySelector('.sound-box:not([hidden])')) return; // Esc closes that first, see ../sound/sound.js
  if (e.key === 'Escape' && view !== 'start') view === 'lessons' ? open('start') : view !== 'base' && open('base'); // the main menu waits for a choice
  e.stopImmediatePropagation();
}, true);

/* ---------- Start ---------- */
window.GameMode = inCareer() ? rules : null;
$('top').insertAdjacentHTML('afterbegin', `<button type="button" class="tomain" id="mainmenu">${CENTRE}</button>`);
$('mainmenu').onclick = () => open('base');
if (mode && wasHere() && !/^(base|track|tree|feats|lessons)$/.test(wasHere())) drawBar(); else open(mode && wasHere() || 'start');
addEventListener('builder-ready', () => draw()); // only now is it known whether a flight is waiting
}
