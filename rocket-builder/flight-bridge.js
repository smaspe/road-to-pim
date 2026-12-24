/* flight-bridge.js: added to the flight page when it runs inside the builder.
 * The two pages only talk through these messages:
 *   builder to flight:  { launch: design, log }  { restore: saved }  { lesson: id, at, restore: saved }  { show: true }
 *                      { fly: ship } beside launch or restore: go on with that ship instead
 *   flight to builder:  { ready }  { launched }  { refused: reason }  { back: true, over: true|false }  with menu: true to go on to the space centre, or after a tutorial (taught) to the main menu
 *                      { saved: flight }  every few seconds, or null once there is nothing to go back to
 *                      { lesson: tutorial }  the same for a tutorial that is not finished. Its `at` goes back to the flight to carry on with it
 * `saved.about`, and `about` beside `back`, say in a few words which flight it is, see aboutFlight in ../flight/src/main.js.
 * `log` belongs to the game mode and is passed along unread.
 */
if (window.parent !== window) {
  const tell = m => window.parent.postMessage({ rocket: m }, '*');
  const busy = () => document.querySelector('dialog[open]');
  // Browsers may keep drawing a hidden frame, which would let the flight run on by itself.
  // So hold its next frame until it is shown again. No time passes in between.
  const draw = window.requestAnimationFrame.bind(window);
  let away = true, held = [];
  window.requestAnimationFrame = fn => away ? held.push(fn) : draw(fn);
  const show = () => { away = false; held.splice(0).forEach(fn => draw(fn)); window.focus(); };
  // Keep the builder's copy of the flight fresh, so that closing or updating the page loses little.
  // A tutorial is kept beside the real flight, never in its place.
  const now = () => ({ at: Date.now() }), about = () => ({ ...window.aboutFlight(), ...now() });
  const keep = () => {
    if (!Hot.save || !window.flight) return;
    const lesson = Coach.save(); if (Coach.on) return tell({ lesson: lesson && { ...lesson, about: now() } });
    tell({ lesson: null, saved: window.flight.launched && !window.flight.over ? { ...Hot.save(), about: about() } : null });
  };
  // Coming back to a flight, first say which one it is.
  const remind = () => { if (!Coach.on && !Coach.holding && window.flight.launched && !window.flight.over) Coach.pause(); };
  setInterval(() => { if (!away) keep(); }, 3000);
  const begin = saved => { Hot.start?.(saved || {}); Hot.start = null; };
  const back = menu => { const taught = Coach.on; Coach.leave(); away = true; keep(); tell({ back: true, menu, taught, about: about(), over: !!window.flight.over || (taught && !window.flight.launched) }); };
  window.toBuilder = () => back(false); // for buttons that a game mode adds
  window.toMenu = () => back(true); // for the pause screen
  const button = label => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.onclick = () => { b.blur(); back(false); }; return b; };
  addEventListener('message', e => {
    if (e.source !== window.parent || !e.data?.rocket) return;
    if (e.data.rocket.show) { show(); return remind(); }
    const { launch, log, restore, lesson, at, fly } = e.data.rocket; const out = document.getElementById('tomenu'); if (out) out.textContent = lesson ? 'Main menu' : 'Space centre';
    if (!launch && !restore && !lesson) return;
    try { if (Hot.start || !lesson) begin(restore); if (launch) window.startFlight(launch, log); if (lesson) Coach.start(lesson, at); if (fly !== undefined) take(fly); tell({ launched: true }); show(); if (!launch && fly === undefined) remind(); }
    catch (err) { tell({ refused: err.message }); }
  });
  // From the tracking station: leave this ship, or the pad, and fly another one.
  const take = id => { const s = window.flight, no = s.flyShip(id); if (no) throw new Error(no); if (s.vessel.landed && s.goal === s.body.id) s.goal = 'osta'; DockView.keep(s); if (Coach.holding) Coach.unpause(); };
  // The builder is where rockets are chosen, so its button takes the place of the rocket list.
  const pick = document.getElementById('rockets');
  pick.hidden = true;
  document.getElementById('again').parentNode.append(button('Back to builder'));
  const more = document.getElementById('pausemore'); // the pause screen's place for buttons that lead out of the flight
  const way = (id, html, go) => more?.append(Object.assign(document.createElement('button'), { type: 'button', id, innerHTML: html, onclick: go }));
  way('builder', '<kbd>B</kbd>Builder', () => back(false)); way('tomenu', 'Space centre', () => back(true));
  const keys = document.querySelector('#keys dl');
  keys.insertAdjacentHTML('beforeend', '<dt><kbd>P</kbd> <kbd>B</kbd></dt><dd>Back to the builder</dd>');
  // B leads out only from the pause, like its button, and once the flight is over. It comes first, so that the pause doesn't refuse it.
  addEventListener('keydown', e => {
    if (e.key.toLowerCase() !== 'b' || e.ctrlKey || e.metaKey || e.altKey || busy() || Coach.on || !(Coach.card?.pause || window.flight?.over)) return;
    e.stopImmediatePropagation(); back(false);
  }, true);
  tell({ ready: true });
}
