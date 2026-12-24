/* Everything on screen while a flight stands still: the pause, and the tutorials with their cards, results and list.
   The lessons themselves are in lessons.js. main.js owns the clock and asks Coach whether it may run. */
const Coach = (() => {
  'use strict';
  const $ = id => document.getElementById(id), NAMES = { ' ': 'Space', Enter: 'Enter', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' }, STEADY = 0.35, BREATH = 0.5, STUCK = 25; // seconds: a card ignores keys this long after it opens; the next one waits this long; after this long without a card the hint button lights up
  let api = null, lesson = null, card = null, shown = 0, rest = 0, slow = 1, ending = null, aside = null, burned = false;

  /* ---------- The dark sheet ---------- */
  /* c: { kind, still, head, say, ask, goal, buttons: [{ label, key, run }], more, show, light, pass }. A button with a key but no run does what that key always does.
     ask: a question { q, a: [[answer, right, reason], ...] }. The goal and the buttons come once it is answered.
     sketch: a drawing { svg, key }, see sketch.js.
     pass: the keys of the flight work through the card: time goes on, and the key does its work.
     more: a second set of buttons, which leave the card open. They may also have `off`, when there is nothing to do, and `note`, a few words below the label. */
  const button = (b, main) => {
    const e = document.createElement('button'), l = document.createElement('span'); e.type = 'button'; if (main) e.className = 'main'; e.disabled = !!b.off; if (b.id) e.id = b.id;
    if (b.key) e.append(Object.assign(document.createElement('kbd'), { textContent: NAMES[b.key] || b.key.toUpperCase() })); l.textContent = b.label;
    if (b.note) l.append(Object.assign(document.createElement('small'), { textContent: b.note })); e.append(l); e.onclick = () => press(b); return e;
  };
  /* Text in paragraphs: a line break in it begins a new one. */
  function write(e, text) { e.replaceChildren(...text.split('\n').map(t => Object.assign(document.createElement('span'), { textContent: t }))); return e; }
  function open(c) {
    card = c; shown = 0; api.quiet();
    $('still').hidden = !!c.pause; $('still').textContent = c.still || 'Paused'; $('cardhead').textContent = c.head; write($('cardsay'), c.say); drawing(c.sketch); $('card').className = c.pause ? 'paused' : c.kind || ''; foot(c.pause ? LOOK : '');
    $('cardkeys').replaceChildren(...c.buttons.map((b, i) => button(b, !i))); $('cardmore').replaceChildren(...(c.more || []).map(b => button(b))); $('cardmore').hidden = !c.more; $('pausemore').hidden = !c.pause; question();
    $('coach').hidden = false; lay(); $(c.ask ? 'cardask' : 'cardkeys').querySelector('button').focus({ preventScroll: true });
  }
  /* The last line of the pause: how to look around, or for once what a button has just done. It keeps its height, so that nothing moves. */
  const LOOK = 'Drag the view to look around, zoom with the wheel, or open the map with M.';
  function foot(text, news) { const e = $('cardfoot'); e.hidden = !text; e.className = news ? 'news' : ''; e.textContent = text; }
  /* The question on a card, or the goal once there is none left to answer. */
  function question(right) {
    const { ask, goal } = card, box = $('cardask'), p = (text, name) => Object.assign(write(document.createElement('p'), text), { className: name });
    $('cardkeys').hidden = !!ask; $('cardgoal').hidden = !!ask || !goal; $('cardgoal').textContent = goal || ''; box.hidden = !ask && !right; box.replaceChildren();
    if (right) box.append(p(right, 'right'));
    if (ask) box.append(p(ask.q, 'q'), ...ask.a.map(([text], i) => { const e = button({ label: text, key: String(i + 1) }); e.onclick = () => answer(i); return e; }));
  }
  function answer(i) {
    const [, right, reason] = card.ask.a[i], e = $('cardask').querySelectorAll('button')[i]; if (!e || e.disabled) return;
    if (right) { card.ask = null; shown = 0; question(reason); lay(); $('cardkeys').firstChild.focus({ preventScroll: true }); return; }
    e.disabled = true; e.lastChild.append(write(document.createElement('small'), reason)); lay(); [...$('cardask').querySelectorAll('button')].find(e => !e.disabled)?.focus({ preventScroll: true });
  }
  /* While the pilot drags the view the light stays on the ship or the mark. The card makes room, and comes back when the view does. */
  const lit = () => card.light === 'mark' ? mark() : ships();
  const shine = r => Object.assign($('spot').style, { left: r.left - 5 + 'px', top: r.top - 5 + 'px', width: r.width + 10 + 'px', height: r.height + 10 + 'px' });
  function follow() {
    const c = $('coach').classList, on = api.away(); if (on !== c.contains('looking')) { c.toggle('looking', on); if (!on) [...$('card').querySelectorAll('button')].find(e => e.offsetParent && !e.disabled)?.focus({ preventScroll: true }); } const r = card.light && lit(); if (r) shine(r);
  }
  function shut() { card = null; rest = BREATH; $('coach').hidden = true; document.activeElement?.blur(); }
  function press(b) { if (b.off) return; if (b.stay) return b.run(); shut(); if (b.run) b.run(); else if (b.key) api.press(b.key); }

  /* Our ship on the screen, with the arrow keys round it, and the station as well once it is close by. */
  /* The mark on the map where the next burn belongs. */
  function mark() {
    const s = api.sim(), t = advice.mark || (s.meetPlan() || {}).t, m = t && MapView.spot(s.path()[0].orbit.state(t));
    return m && m[0] > 0 && m[0] < innerWidth && m[1] > 0 && m[1] < innerHeight ? { left: m[0] - 30, top: m[1] - 30, width: 60, height: 60 } : null;
  }
  /* A drawing with its key, below the words. */
  function drawing(d) {
    const fig = $('cardsketch'); fig.hidden = !d; if (!d) return fig.replaceChildren();
    const key = document.createElement('ol'); key.append(...d.key.map(text => Object.assign(document.createElement('li'), { textContent: text }))); fig.innerHTML = d.svg; fig.append(key);
  }
  function ships() {
    const { ours, theirs } = Scene.view() || {}; if (!ours) return null;
    const all = theirs && Math.hypot(theirs[0] - ours[0], theirs[1] - ours[1]) < 300 ? [ours, theirs] : [ours], xs = all.map(p => p[0]), ys = all.map(p => p[1]), left = Math.min(...xs) - 70, top = Math.min(...ys) - 70;
    return { left, top, width: Math.max(...xs) + 70 - left, height: Math.max(...ys) + 70 - top };
  }
  /* Light up the thing the card is about, and put the card beside it, off the middle where the ship is. */
  function lay() {
    if (!card) return;
    const W = innerWidth, H = innerHeight, box = $('card'), w = box.offsetWidth, h = box.offsetHeight, on = (card.show || []).map($).find(e => e && e.offsetParent), r = on && on.getBoundingClientRect(), glow = card.light && lit(), around = glow || r, s = $('spot'), keep = (x, most) => Math.max(12, Math.min(x, most - 12));
    s.className = around ? '' : 'none'; let x = (W - w) / 2, y = Math.max(12, H * 0.42 - h / 2);
    if (around) shine(around); else s.removeAttribute('style');
    if (r) {
      const left = r.left - w - 28, right = r.right + 28, above = r.top - h - 28, below = r.bottom + 28;
      if (above >= 48 && r.top > H / 2) { y = above; x = r.left + r.width / 2 - w / 2; if (r.left < W / 2 && r.right > W / 2) x = Math.min(x, W / 2 - w - 40); } // something on the desk
      else if (left >= 12) { x = Math.max(12, Math.min(left, W / 2 - w - 70)); y = r.top + r.height / 2 - h / 2; } else if (right + w <= W - 12) { x = right; y = r.top + r.height / 2 - h / 2; } else y = below + h < H ? below : above;
    }
    if (glow && card.light === 'mark') { x = glow.left - w - 24; if (x < 12) x = glow.left + glow.width + 24; y = H * 0.45 - h / 2; }
    else if (around && around !== r && y < around.top + around.height + 12 && x < around.left + around.width) y = around.top + around.height + 16; // rather over the desk than over the ship
    const them = $('meet').getBoundingClientRect(); if (!r && them.width && x + w > them.left - 16 && them.left - 16 - w >= 12) x = them.left - 16 - w; // the box about the other ship stays in sight
    box.style.left = keep(x, W - w) + 'px'; box.style.top = Math.max(52, keep(y, H - h)) + 'px';
  }
  addEventListener('resize', lay);

  /* A key while the card is up. True when it goes no further. */
  function key(k, again) {
    if (!card && lesson && !ending && k === 'h') { if (!again) help(); return true; }
    if (!card) return !!ending && !/^[mpqf+=-]$/.test(k); // it is over: what the pilot presses now would only spoil the picture
    if (api.away() && !/^([mqf+=-]|Shift|Control|Alt|Meta)$/.test(k)) { if (!again) api.home(); return true; } // first back to the card, and then its keys
    if (card.ask && /^[1-9]$/.test(k)) { if (!again && shown >= STEADY && +k <= card.ask.a.length) answer(k - 1); return true; }
    if (k === ' ' && card.pass && !card.ask) k = 'Enter'; // both go on, but the rocket hears neither
    const b = card.ask ? null : [...card.buttons, ...card.more || []].find(b => b.key === k);
    if (!b && card.pass && !card.ask && !again && shown >= STEADY && /^([0-7zxwasdtm,.]|Arrow.*)$/.test(k)) { shut(); return false; } // the pilot knows what to do
    if (b && !b.run && !again && shown >= STEADY) { shut(); return false; } // the key does its own work as well
    if (b && !again && shown >= STEADY) { press(b); return true; }
    if ((k === 'p' || k === 'Escape') && card.pause && !again) { press(card.buttons[0]); return true; }
    if (k === 'm' && card.look && !again || /^[qf+=-]$/.test(k)) return false; // looking around, and the sound key, are always fine
    if (k === 'Enter' && document.activeElement?.closest('#card') && !again) { if (shown < STEADY) return true; document.activeElement.click(); return true; }
    if (k === 'Tab') return 'page';
    if (!again) { const c = $('card').classList; c.remove('no'); void $('card').offsetWidth; c.add('no'); }
    return true;
  }

  /* ---------- The pause ---------- */
  const flying = us => `${us.career ? 'Career' : 'Sandbox'} flight: ${us.name}\n${us.where}`;
  function pause() {
    if (card) return;
    const on = { label: 'Carry on', key: 'p', run() {} };
    const us = lesson ? null : api.about();
    open({ pause: true, look: true, head: 'Paused', say: lesson ? `Tutorial: ${lesson.name}` : flying(us), buttons: lesson ? [on, ...retry(), { label: 'All tutorials', run: list }] : [on, { label: 'Tutorials', run: list }], more: lesson ? null : api.more() });
  }
  /* What the second set of buttons says has changed. words: something to tell, in place of the hint below them. */
  function renew(words) { if (!card || !card.pause || !card.more) return; card.more = api.more(); const at = document.activeElement?.id; $('cardmore').replaceChildren(...card.more.map(b => button(b))); if (at && $(at) && $(at) !== document.activeElement) $(at).focus(); if (words) { write($('cardsay'), flying(api.about())); foot(words, true); } }
  const unpause = () => { if (card && card.pause) shut(); }; // another flight begins

  /* ---------- A lesson ---------- */
  let goal = null, before = null, done = new Set(), seen = new Set(), keys = false, idle = 0, advice = null; // goal: what the pilot is after; before: the goal until now; keys: the guide's own words instead of the goal
  let spotted = null; // the last moment from which a new attempt makes sense: { flight, card, goal, done, seen }
  const retry = () => [...spotted ? [{ label: `Back to “${spotted.card.head}”`, run: again }] : [], { label: 'Start this tutorial again', run: () => start(lesson.id) }];
  const words = (x, sim) => typeof x === 'function' ? x(sim, advice || {}) : x;
  function clear() { goal = before = spotted = ending = advice = null; done = new Set(); seen = new Set(); keys = false; idle = rest = 0; slow = 1; }
  /* at: where an earlier visit left off, from save() below. */
  function start(id, at) {
    if (card) shut();
    if (!lesson) aside = api.setAside();
    lesson = Lessons.lesson(id); clear(); document.body.classList.add('lesson'); $('lesson').hidden = false; $('hint').hidden = false;
    api.fly(Lessons.begin(id, api.kit)); label(); if (at) try { pickUp(at); } catch { start(id); } // it no longer loads, so begin again
  }
  function pickUp(at) {
    api.goBack(at.flight); done = new Set(at.done); seen = new Set(at.seen); slow = at.slow; goal = before = lesson.goals.find(g => g.id === at.goal) || null; label(); if (!goal) return;
    look(goal); stop(api.sim(), { head: goal.head, say: words(goal.why, api.sim()), goal: words(goal.goal, api.sim()), show: goal.show, light: goal.light, buttons: [{ label: 'Let me try', key: 'Enter', run() {} }] }, true);
  }
  /* The lesson as it stands, so that another visit can go on with it. After a failure, from just before it. Null when there is nothing to go on with. */
  function save() {
    if (!lesson || ending && ending.won) return null;
    const now = ending ? spotted : { flight: api.keep(), goal, slow, done: [...done], seen: [...seen] }, g = now && now.goal, all = lesson.goals.filter(g => !g.when), i = all.indexOf(g);
    return { id: lesson.id, name: lesson.name, step: g ? g.head : '', n: i + 1, of: all.length, at: now && { flight: now.flight, goal: g && g.id, slow: now.slow, done: now.done, seen: now.seen } };
  }
  function again() { const s = spotted; ending = null; slow = s.slow; keys = false; idle = 0; goal = s.goal; done = new Set(s.done); seen = new Set(s.seen); api.goBack(s.flight); label(); look(s.goal); open({ ...s.card, ask: null }); }
  /* The name of the lesson, and how far it is. */
  function label() { const all = lesson.goals.filter(g => !g.when), i = all.indexOf(goal); $('lessonname').textContent = lesson.name + (all.length > 1 && i >= 0 ? `, ${i + 1} of ${all.length}` : ''); $('hintword').textContent = keys ? 'Hide keys' : 'Hint'; }
  const look = g => { if (g.map) api.map(true); if (g.ship) api.map(false); };
  /* Stop time for a card of this lesson. back: a new attempt may start here. */
  function stop(sim, c, back) {
    if (sim.warp) sim.setWarp(0);
    const full = { still: `Paused: ${lesson.name}`, pass: true, buttons: [{ label: 'Carry on', key: 'Enter', run() {} }], ...c };
    if (back) spotted = { flight: api.keep(), card: full, goal, slow, done: [...done], seen: [...seen] };
    open({ ...full, ...(back === false && spotted ? { buttons: [...full.buttons, { label: 'Take it back', run: again }] } : {}) });
  }
  const FAST = { label: 'Watch it faster', key: '.', run() { api.press('.'); api.press('.'); } };
  function aim(g, sim) {
    goal = g; before = g; keys = false; idle = 0; slow = 1; label(); if (seen.has(g.id)) return; // back to it after something came between
    seen.add(g.id); look(g);
    const ask = g.ask && { q: g.ask.q, a: g.ask.a.map(([text, right, why]) => [text, right, words(why, sim)]) };
    stop(sim, { head: g.head, say: words(g.why, sim), ask, goal: words(g.goal, sim), show: g.show, light: g.light, buttons: [{ label: 'Let me try', key: 'Enter', run() {} }, ...g.fast ? [FAST] : []] }, true);
  }
  /* A hint: first a thought, and then the words of the guide, which name the keys. */
  function help() {
    if (!goal || card) return; if (keys) { keys = false; idle = 0; return label(); }
    idle = 0; open({ still: 'Paused: a hint', head: 'A thought', say: words(goal.hint, api.sim()), show: ['guide'], pass: true, buttons: [{ label: 'Let me try', key: 'Enter', run() {} }, { label: 'Show me the keys', key: 'h', run() { keys = true; label(); } }] });
  }
  /* What the desk says in a lesson: the goal and how far it is, or the guide's own words once the pilot has asked for the keys. */
  function view(sim, tip) {
    advice = tip; const g = goal || before; if (!g || keys || sim.over) return tip;
    return { head: g.head, say: words(g.goal, sim), now: g.meter && (g.meter(sim, tip) || []).slice(0, 2), skip: tip.skip, lean: tip.lean, mark: tip.mark, way: tip.way, burn: tip.burn, plan: tip.plan, dv: tip.dv, told: tip.plan === undefined ? undefined : tip.told, hot: tip.hot };
  }
  /* Back to the flight that was going on before. */
  function leave() { if (!lesson) return; lesson = null; clear(); if (card) shut(); document.body.classList.remove('lesson'); $('lesson').hidden = $('hint').hidden = true; api.putBack(aside); aside = null; }

  /* Called every frame, before time moves. */
  function tick(sim, dt) {
    if (card) { shown += dt; if (shown < 1) lay(); follow(); return; } // the desk may still change its shape under it
    if (!lesson) return;
    rest -= dt; if (burned && !sim.burning()) rest = Math.max(rest, BREATH); burned = sim.burning(); // let the pilot see and hear the engine stop
    if (ending) { if (sim.warpTo !== null || sim.warp) sim.setWarp(0); if ((ending.wait -= dt) <= 0) result(ending); return; }
    const lost = Lessons.trouble(lesson, sim); if (lost) { slow = 1; ending = { lost, wait: 1.5 }; return; }
    if (!advice) return; sim.lesson = goal ? goal.id : null;
    if (goal && goal.done(sim, advice)) {
      done.add(goal.id); if (goal.cut) sim.throttle = 0; if (sim.warp || sim.warpTo !== null) sim.setWarp(0); goal = null; slow = 1; rest = Math.max(rest, BREATH);
      if (lesson.goals.every(g => g.when || done.has(g.id))) { ending = { won: true, wait: 1.5 }; Lessons.finish(lesson.id); } else Sound.play('note');
      return;
    }
    if (rest > 0 || sim.warpTo !== null) return;
    const open = lesson.goals.filter(g => !done.has(g.id)), next = open.find(g => g.when && (g === goal || g.when(sim, advice))) || open.find(g => !g.when);
    if (next !== goal) return aim(next, sim);
    for (const [list, back] of [[goal.moments, true], [goal.slips, false]]) for (const m of list || []) {
      const id = goal.id + '/' + m.id; if (seen.has(id) || !m.when(sim, advice)) continue;
      seen.add(id); slow = m.slow || slow; if (m.ship) api.map(false); return stop(sim, { head: m.head, say: words(m.say, sim), sketch: m.sketch && m.sketch(sim, advice), show: m.light ? null : m.show || goal.show, light: m.light || goal.light, ...m.fast ? { buttons: [{ label: 'Carry on', key: 'Enter', run() {} }, FAST] } : {} }, back);
    }
    idle = advice.skip > sim.t || sim.warp ? 0 : idle + dt; $('hint').classList.toggle('glow', idle > STUCK && !keys);
  }
  function result({ won, lost }) {
    const i = Lessons.LIST.indexOf(lesson), next = Lessons.LIST[i + 1], more = { label: 'All tutorials', run: list }, redo = { label: 'Do it again', run: () => start(lesson.id) };
    if (won) Sound.play('cheer');
    if (won) open({ kind: 'win', still: `Tutorial ${i + 1} of ${Lessons.LIST.length} done`, head: `Well done: ${lesson.name}`, say: lesson.well, buttons: [...next ? [{ label: `Next: ${next.name}`, key: 'Enter', run: () => start(next.id) }] : [], ...next ? [redo, more] : [more, redo]] });
    else open({ kind: 'lose', still: lesson.name, head: 'That did not work', say: `${lost} It happens to everyone.\n${spotted ? 'You can go back to just before it went wrong.' : 'Have another go.'}`, buttons: [...retry(), more] });
    if (!lost) return; const first = $('cardkeys').firstChild; first.prepend(Object.assign(document.createElement('kbd'), { textContent: 'Enter' }));
  }

  /* ---------- The list ---------- */
  function list() {
    if (card) shut(); const did = Lessons.done(), next = Lessons.LIST.find(l => !did.has(l.id));
    $('lessonlist').replaceChildren(...Lessons.LIST.map(l => {
      const li = document.createElement('li'), b = document.createElement('button'), n = document.createElement('b'), i = document.createElement('i'), a = document.createElement('span');
      i.textContent = did.has(l.id) ? '✓ Done' : `${l.minutes} min`; if (did.has(l.id)) i.className = 'did'; n.append(l.name, i); a.textContent = l.about; b.type = 'button'; b.id = 'lesson-' + l.id; if (l === next) b.className = 'next'; b.append(n, a); b.onclick = () => { $('lessons').close('go'); start(l.id); }; li.append(b); return li;
    }));
    $('lessonsoff').textContent = lesson ? 'Leave the tutorials' : 'Close'; api.halt(true); $('lessons').returnValue = ''; $('lessons').showModal(); (next && $('lesson-' + next.id) || $('lessonsoff')).focus();
  }

  function init(a) {
    api = a; $('cardsay').after(Object.assign(document.createElement('figure'), { id: 'cardsketch', hidden: true }));
    $('coach').addEventListener('wheel', e => api.wheel(e), { passive: false }); api.draggable($('coach'));
    $('hint').onclick = e => { e.currentTarget.blur(); help(); };
    $('lessonquit').onclick = e => { e.currentTarget.blur(); list(); };
    $('lessons').addEventListener('close', () => { api.halt(false); if ($('lessons').returnValue === 'off' && lesson) { leave(); api.left(); } });
  }
  return { init, tick, key, pause, renew, unpause, start, save, leave, list, get on() { return !!lesson; }, get holding() { return !!card; }, get slow() { return slow; }, hurry() { const was = slow < 1; slow = 1; return was; },
    guide: sim => lesson && lesson.guide && !sim.over ? lesson.guide(sim) : null, view, get advice() { return advice; }, get goal() { return goal; }, get card() { return card; }, get lesson() { return lesson; }, get aside() { return aside; } };
})();
