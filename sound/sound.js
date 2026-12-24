/* The sound of a page: settings, volumes, which music plays, and the button to change it all.
   Browsers allow no sound before the first key press or click, so everything starts then.
     Sound.play(name, options), Sound.loop(name, options)   effects, listed in voices.js
     Sound.scene(name)      the music to play from the next bar on, or null for silence. The names are in score.js
     Sound.air(0 to 1)      how much air there is to carry sound: without any, only the hum through the hull is left
     Sound.paused(on)       effects stop, the music goes on far away
     Sound.awake(on)        off when another page has the floor, or this one is hidden
     Sound.button(host)     puts the sound button into an element */
const Sound = (() => {
  'use strict';
  const { clamp } = Voices, KEY = 'sound', FIRST = { fx: true, music: true, fxLevel: 0.7, musicLevel: 0.6 }, Context = window.AudioContext || window.webkitAudioContext;
  let prefs = FIRST, ctx = null, bus = null, voices = null, score = null, waiting = [], up = false, stopped = false, sleep = 0;
  const read = () => { try { const p = JSON.parse(localStorage.getItem(KEY)); prefs = { ...FIRST, ...(p && typeof p === 'object' ? p : {}) }; } catch { /* keep what we have */ } for (const k of ['fxLevel', 'musicLevel']) prefs[k] = clamp(+prefs[k] || 0, 0, 1); };
  read();
  const quiet = () => !prefs.fx && !prefs.music;

  /* ---------- Volumes ---------- */
  function build() {
    ctx = new Context({ latencyHint: 'interactive' });
    const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; }, low = (f, to) => { const n = ctx.createBiquadFilter(); n.type = 'lowpass'; n.frequency.value = f; n.Q.value = 0.5; n.connect(to); return n; };
    const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -10; limit.knee.value = 8; limit.ratio.value = 12; limit.attack.value = 0.003; limit.release.value = 0.2; limit.connect(ctx.destination);
    const all = gain(0, limit), fx = gain(0, all), music = gain(0, all), veil = low(18000, music), echo = Score.hall(ctx); echo.connect(veil);
    const ring = gain(0.35, fx), chimes = ctx.createDelay(1); chimes.delayTime.value = 0.19; const back = gain(0.42, chimes); chimes.connect(back); chimes.connect(ring); // a small echo for chimes
    const run = gain(1, fx), hull = low(18000, run); // everything that stops with a pause goes through run
    bus = { all, fx, music, veil, run, hull, tune: gain(1, veil), limit };
    voices = Voices.make(ctx, { world: hull, near: gain(1, fx), hall: chimes }); score = Score.make(ctx, bus.tune, echo); mix(0.01);
  }
  const glide = (p, v, over = 0.08) => p.setTargetAtTime(v, ctx.currentTime, over);
  const loud = v => 1.9 * v * v; // so that the middle of the slider sounds like half
  function mix(over) {
    if (!ctx) return;
    glide(bus.all.gain, up ? 1 : 0, over); glide(bus.fx.gain, prefs.fx ? loud(prefs.fxLevel) : 0, over); glide(bus.music.gain, prefs.music ? loud(prefs.musicLevel) * (stopped ? 0.55 : 1) : 0, over);
    glide(bus.veil.frequency, stopped ? 520 : 18000, stopped ? 0.12 : 0.05); glide(bus.run.gain, stopped ? 0 : 1, 0.03);
  }
  /* Called on key presses and clicks. */
  function wake() {
    if (!Context || !up || document.hidden || !(prefs.fx || prefs.music)) return;
    if (!ctx) try { build(); } catch { ctx = null; return; }
    if (ctx.state !== 'running') ctx.resume().then(() => { const list = waiting; waiting = []; for (const [name, o, at] of list) if (performance.now() - at < 400) play(name, o); }).catch(() => {});
  }
  for (const e of ['pointerdown', 'keydown', 'pointerup']) addEventListener(e, wake, { capture: true, passive: true });

  function awake(on) {
    if (on === up) return; up = on; clearTimeout(sleep); mix(0.06);
    if (on) { if (ctx || window.parent !== window) wake(); } // a page of its own has to wait for a key or a click
    else if (ctx) sleep = setTimeout(() => ctx.suspend(), 500);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) awake(false); }); // whoever calls awake(true) again brings it back

  /* ---------- Effects ---------- */
  let last = {}, lastTap = 0;
  const TAPS = new Set(['click', 'note', 'set', 'unset']); // one key press makes one sound, even if it is a click and also changes something
  function play(name, o) {
    if (!prefs.fx || !up) return;
    if (!ctx || ctx.state !== 'running') { waiting.push([name, o, performance.now()]); waiting = waiting.slice(-3); return; }
    const now = ctx.currentTime; if (now - (last[name] ?? -9) < 0.05 || (TAPS.has(name) && now - lastTap < 0.12)) return;
    last[name] = now; if (name !== 'note') lastTap = now; voices.play[name](o);
  }
  const loop = (name, o) => { if (ctx) voices.loop(name, o); };
  let thick = 1;
  function air(k) { if (!ctx || k === thick || (Math.abs(k - thick) < 0.005 && k > 0 && k < 1)) return; thick = k; glide(bus.hull.frequency, 420 * 40 ** k, 0.1); }
  const paused = on => { if (on !== stopped) { stopped = on; mix(on ? 0.05 : 0.1); } };

  /* ---------- Music ---------- */
  /* Bars are written a little ahead of time. A new scene waits for the bar line, unless it is in a hurry: then it comes in on the next beat. */
  let playing = null, wanted = null, count = 0, next = 0;
  function scene(name, hurry = false) {
    if (name === wanted) return; wanted = name;
    if (ctx && hurry && playing) { const g = bus.tune.gain, t = ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(0, t, 0.12); g.setTargetAtTime(1, t + 0.55, 0.02); next = Math.min(next, t + 0.6); }
  }
  setInterval(() => {
    if (!ctx || ctx.state !== 'running' || !up) return;
    if (!prefs.music) { playing = null; return; }
    const t = ctx.currentTime; if (!playing || next < t) next = Math.max(next, t + 0.12);
    while (next < t + 0.35) {
      if (wanted !== playing) { playing = wanted; count = 0; }
      if (!playing) return;
      next += score.bar(playing, count++, next);
    }
  }, 100);

  /* ---------- Settings ---------- */
  const watchers = new Set();
  function set(change) { prefs = { ...prefs, ...change }; try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* lasts until the page closes */ } mix(0.03); clearTimeout(sleep); if (quiet() && ctx) sleep = setTimeout(() => ctx.suspend(), 500); else wake(); for (const w of watchers) w(); }
  addEventListener('storage', e => { if (e.key === KEY) { read(); mix(0.05); for (const w of watchers) w(); } }); // the builder and the flight are two pages with one setting
  /* Everything off, or back to what was on before. Says which. */
  let before = { fx: true, music: true };
  function toggle() { if (quiet()) set(before); else { before = { fx: prefs.fx, music: prefs.music }; set({ fx: false, music: false }); } return !quiet(); }

  const CSS = `.sound{position:relative;display:inline-flex}.sound>button{padding-inline:9px;display:inline-grid;place-items:center;line-height:0}.sound svg{display:block}
.sound-box{position:absolute;right:0;top:calc(100% + 8px);z-index:30;width:252px;padding:12px 14px;border-radius:11px;background:#fbf6ea;color:#26323d;box-shadow:0 3px 0 #e6dcc8,0 8px 30px #171d3a66;display:grid;gap:10px;font-size:15px;line-height:1.3;font-weight:500;text-align:left}
.sound-box[hidden]{display:none}.sound-box kbd{font:700 13px Rubik,sans-serif;background:#26323d;color:#fbf6ea;border-radius:5px;padding:2px 7px;margin:0 3px 0 0;display:inline-block;min-width:22px;text-align:center}.sound-box div{display:grid;grid-template-columns:86px 1fr;align-items:center;gap:10px}.sound-box label{display:flex;align-items:center;gap:8px;cursor:pointer;margin:0}.sound-box input{accent-color:#e2492f;margin:0;cursor:pointer}.sound-box input[type=checkbox]{width:18px;height:18px;flex:none}.sound-box input[type=range]{width:100%;min-height:28px}.sound-box input[type=range]:disabled{opacity:.4;cursor:default}.sound-box p{margin:0;font-weight:400;font-size:14px;color:#5a6771}.sound-up .sound-box{top:auto;bottom:calc(100% + 8px)}`;
  const ICON = '<svg width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8.5v5h3.2L11 17.5v-13L6.2 8.5z" fill="currentColor"/>', ON = '<path d="M14 8.2a4 4 0 010 5.6M16.6 5.6a7.6 7.6 0 010 10.8"/></svg>', OFF = '<path d="M14.5 8.5l5 5M19.5 8.5l-5 5"/></svg>';
  let styled = false;
  function button(host, { above = false } = {}) {
    if (!styled) { styled = true; document.head.append(Object.assign(document.createElement('style'), { textContent: CSS })); }
    const wrap = document.createElement('span'); wrap.className = 'sound' + (above ? ' sound-up' : '');
    wrap.innerHTML = `<button type="button" aria-expanded="false" aria-label="Sound" title="Sound (Q turns it all off)"></button><div class="sound-box" hidden role="group" aria-label="Sound">
<div><label><input type="checkbox" data-on="fx">Effects</label><input type="range" min="0" max="1" step="0.05" data-level="fxLevel" aria-label="Effects volume"></div>
<div><label><input type="checkbox" data-on="music">Music</label><input type="range" min="0" max="1" step="0.05" data-level="musicLevel" aria-label="Music volume"></div><p><kbd>Q</kbd> turns all sound off and on.</p></div>`;
    const b = wrap.firstChild, box = wrap.children[1], inputs = [...box.querySelectorAll('input')];
    const draw = () => { b.innerHTML = ICON + (quiet() ? OFF : ON); for (const i of inputs) if (i.dataset.on) i.checked = prefs[i.dataset.on]; else { i.value = prefs[i.dataset.level]; i.disabled = !prefs[i.dataset.level.replace('Level', '')]; } };
    const show = on => { box.hidden = !on; b.setAttribute('aria-expanded', on); };
    b.onclick = () => { show(box.hidden); if (document.activeElement === b) b.blur(); }; // so Space goes back to the rocket
    box.addEventListener('input', e => { const i = e.target; if (i.dataset.on) { set({ [i.dataset.on]: i.checked }); play(i.checked ? 'set' : 'unset'); } else set({ [i.dataset.level]: +i.value }); });
    box.addEventListener('change', e => { if (e.target.dataset.level === 'fxLevel') play('snap'); });
    box.addEventListener('pointerup', () => setTimeout(() => { if (box.contains(document.activeElement)) document.activeElement.blur(); })); // and so do the arrow keys
    addEventListener('pointerdown', e => { if (!box.hidden && !wrap.contains(e.target)) show(false); }, true);
    addEventListener('keydown', e => { if (e.key === 'Escape' && !box.hidden) { show(false); e.stopImmediatePropagation(); } }, true);
    watchers.add(draw); draw(); host.append(wrap); return wrap;
  }
  /* Any button on the page clicks, except those whose effect has a sound of its own: mark them data-hush. */
  document.addEventListener('click', e => { const b = e.target.closest?.('button,summary,[role=button],label.tog'); if (b && !b.disabled && !b.closest('[data-hush]')) play('click'); }, true);

  return { play, loop, air, paused, awake, wake, scene, button, toggle, set, get prefs() { return { ...prefs }; }, get context() { return ctx; }, get output() { return bus && bus.limit; }, get playing() { return playing; }, get awakeNow() { return up; } };
})();
window.Sound = Sound; // for the other parts of the game, which may be built without it
