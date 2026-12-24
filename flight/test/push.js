/* The side thrusters in the page: each arrow key must move the ship over the screen the way it points, whichever way the ship and the
   station are turned, while the station stands still. Then a whole docking by the guide: how often the view moves on, and that no words flicker.
   node test/push.js [folder for pictures]   WIDE and HIGH set the window */
const { chromium } = require('../../tools/browser.js'), assert = require('assert'), dir = process.argv[2];
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: +process.env.WIDE || 1280, height: +process.env.HIGH || 760 } }), errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(() => { window.requestAnimationFrame = f => { window.nextFrame = f; return 0; }; });
  await p.goto('file://' + require('path').join(__dirname, '../dist/index.html')); await p.waitForTimeout(300);
  await p.evaluate(() => {
    let now = 0; window.frames = n => { for (let i = 0; i < n; i++) nextFrame(now += 50); }; window.key = (k, t = 'keydown') => document.body.dispatchEvent(new KeyboardEvent(t, { key: k, bubbles: true, cancelable: true }));
    const draw = DockView.overlay; DockView.overlay = (ctx, W, H, sim, on, z) => { const v = sim.vessel, t = sim.targetShip; window.seen = { me: on(v.x, v.y), them: t ? on(t.v.x, t.v.y) : null, z }; return draw(ctx, W, H, sim, on, z); };
    const art = Art.draw; Art.draw = (ctx, id, ...a) => { if (/^puff-/.test(id)) { const m = ctx.getTransform(), d = Math.hypot(m.a, m.b); window.gas = [m.a / d, -m.b / d]; } return art(ctx, id, ...a); }; // the picture blows to the right
    window.pass = () => { for (let i = 0; i < 12 && Coach.card; i++) { const k = Coach.card.buttons[0].key || 'Enter'; key(k); key(k, 'keyup'); frames(12); } };
    // Beside the station: `far` metres off in direction `side`, with the ship turned to `turn`, both at rest
    window.beside = (far, side, turn) => { const s = flight, v = s.vessel, t = s.targetShip.v; Object.assign(v, { x: t.x + Math.cos(side) * far, y: t.y + Math.sin(side) * far, vx: t.vx, vy: t.vy, spin: 0 }); s.changed(); s.jets = true; s.setHold('steady'); v.angle = turn; s.holdAngle = turn; frames(60); };
  });
  const DIRS = { ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowLeft: [-1, 0], ArrowDown: [0, -1] }; let n = 0, least = Infinity;
  const shot = async name => { if (dir) await p.screenshot({ path: `${dir}/push-${name}.png` }); };
  const push = async (say, still) => {
    for (const [k, [x, y]] of Object.entries(DIRS)) {
      const r = await p.evaluate(k => { Coach.card && pass(); const s = flight, t = s.targetShip; if (t) { s.vessel.vx = t.v.vx; s.vessel.vy = t.v.vy; } frames(1); const a = JSON.parse(JSON.stringify(seen)); key(k); window.gas = null; frames(20); key(k, 'keyup'); return { gas, a, b: seen, turned: Math.abs(Physics.wrap(s.vessel.angle - s.holdAngle)) }; }, k);
      const d = q => [r.b[q][0] - r.a[q][0], -(r.b[q][1] - r.a[q][1])], me = d('me'), them = d('them'), rel = [me[0] - them[0], me[1] - them[1]], along = rel[0] * x + rel[1] * y, across = Math.abs(rel[0] * y) + Math.abs(rel[1] * x);
      assert(along > 0 && across < along * 0.12 + 0.3, `${say}, ${k}: moved ${rel.map(v => v.toFixed(1))}`); assert(r.turned < 0.02, `${say}, ${k}: the ship turned`);
      assert(r.gas && r.gas[0] * x + r.gas[1] * y < -0.98, `${say}, ${k}: the gas blows ${r.gas}, not the other way`);
      if (still) { assert(Math.hypot(...them) < 0.5, `${say}, ${k}: the station moved ${them.map(v => v.toFixed(1))}`); least = Math.min(least, along); }
      n++;
    }
  };
  await p.evaluate(() => { Coach.start('dock'); frames(20); pass(); frames(100); pass(); });
  await p.evaluate(() => { window.teach = Coach.tick; Coach.tick = () => {}; }); // no cards about mistakes while the keys are measured
  for (const [i, [far, side]] of [[45, 0.4], [60, 2.3], [30, 4], [90, 5.5]].entries()) for (const turn of [0, 1.1, 2.5, 4.4]) { await p.evaluate(a => beside(...a), [far, side, turn + i]); await push(`${far} m away, turned ${turn + i}`, true); }
  // The ports are chosen by number or with O, and the numbers follow. RCS stands with our own ship, as a switch.
  const port = () => p.evaluate(() => { frames(2); const all = Docking.freePorts(flight.targetShip.v); return { at: all.indexOf(flight.pair().theirs) + 1, shown: +document.querySelector('#portlist [aria-pressed=true]').textContent, all: document.querySelectorAll('#portlist button').length, has: all.length }; });
  await p.evaluate(() => beside(45, 1, 1)); const first = await port(); assert.equal(first.all, first.has); assert.equal(first.at, first.shown);
  for (const n of [3, 1]) { await p.evaluate(n => document.querySelectorAll('#portlist button')[n - 1].click(), n); const q = await port(); assert.equal(q.at, n); assert.equal(q.shown, n); }
  await p.evaluate(() => { key('o'); key('o', 'keyup'); }); assert.equal((await port()).at, 2);
  // Arrows never steer or set the engine, and do nothing at all while RCS is off, except to say so. W, A, S and D fly, with RCS on as well.
  const fly = (k, jets) => p.evaluate(([k, jets]) => { const s = flight; s.jets = jets; s.throttle = 0.5; s.setHold('off'); s.vessel.spin = 0; frames(1); key(k); frames(3); const r = { turn: s.turn, throttle: s.throttle, jets: s.jets, push: Math.abs(s.nudge.x) + Math.abs(s.nudge.y) }; key(k, 'keyup'); frames(1); s.throttle = 0; return r; }, [k, jets]);
  for (const k of Object.keys(DIRS)) for (const on of [false, true]) assert.deepEqual(await fly(k, on), { turn: 0, throttle: 0.5, jets: on, push: on ? 1 : 0 }, k);
  assert.equal(await p.evaluate(() => { flight.jets = false; key('ArrowUp'); key('ArrowUp', 'keyup'); return document.getElementById('toast').textContent; }), 'RCS is off. Press T to switch it on');
  for (const on of [false, true]) { assert.equal((await fly('a', on)).turn, -1); assert.equal((await fly('d', on)).turn, 1); assert((await fly('w', on)).throttle > 0.5); const q = await fly('s', on); assert(q.throttle < 0.5); assert.equal(q.jets, on); assert.equal(q.push, 0); }
  await p.evaluate(() => beside(45, 1, 1)); console.log('ok  arrows only push, W, A, S and D only fly');
  const rcs = () => p.evaluate(() => { frames(2); return [document.getElementById('jets').getAttribute('aria-checked') === 'true', flight.jets, !!document.getElementById('jets').closest('#side')]; });
  assert.deepEqual(await rcs(), [true, true, true]); await p.evaluate(() => document.getElementById('jets').click()); assert.deepEqual(await rcs(), [false, false, true]); await p.evaluate(() => document.getElementById('jets').click()); assert.deepEqual(await rcs(), [true, true, true]);
  console.log('ok  ports by number and with O, and the RCS switch');
  // X only cuts the engine. Y, or its button, brings the ship to rest beside the target, and a push ends that.
  const drift = (k, on = true) => p.evaluate(([k, on]) => { beside(45, 1, 1); const s = flight, t = s.targetShip; s.jets = on; s.vessel.vx = t.v.vx + 1; s.vessel.vy = t.v.vy; s.changed(); s.throttle = k === 'x' ? 0.5 : 0; key(k); key(k, 'keyup'); const cut = s.throttle === 0; frames(100); return { cut, w: s.rel(t).w, still: s.still, shown: !document.getElementById('stay').hidden, lit: document.getElementById('stay').getAttribute('aria-pressed') === 'true' }; }, [k, on]);
  let q = await drift('x'); assert(q.cut && q.w > 0.9 && !q.still && q.shown && !q.lit, JSON.stringify(q)); q = await drift('y', false); assert(q.w > 0.9 && !q.still && !q.shown, JSON.stringify(q));
  q = await drift('y'); assert(q.w < 0.05 && q.still && q.lit, JSON.stringify(q)); await shot('stopped');
  assert.deepEqual(await p.evaluate(() => { const s = flight, b = document.getElementById('stay'), on = []; b.click(); on.push(s.still); b.click(); on.push(s.still); key('ArrowUp'); frames(3); key('ArrowUp', 'keyup'); on.push(s.still); return on; }), [false, true, false]);
  await p.evaluate(() => { flight.jets = false; frames(3); }); await shot('off'); await p.evaluate(() => { flight.jets = true; });
  console.log('ok  X only cuts the engine, and Y stops the ship beside the other one');
  await shot('turned'); await p.evaluate(() => { beside(500, 1, 2); beside(500, 1, 2); }); await push('500 m away', false);
  console.log(`ok  ${n} pushes went the way of the arrow. The smallest moved the ship ${least.toFixed(1)} pixels in a second`);

  // One whole docking, with the guide's words in sight all the time. The pilot taps for as long as the guide asks, 0.3 s late.
  await p.evaluate(() => { Coach.tick = teach; Coach.view = (s, tip) => tip; Coach.leave(); Coach.start('dock'); frames(20); pass(); });
  const r = await p.evaluate(() => {
    const out = { moves: 0, words: 0, short: 0, t: 0, docked: false, tall: new Set(), figures: [] }; let held = '', last = '', since = 0, spot = null, steady = true; const late = [];
    window.go = (gap) => {
      for (let i = 0; i < 6000; i++) {
        if (Coach.card) { if (held) key(held, 'keyup'); held = ''; if (Coach.card.kind) { out.docked = true; return out; } pass(); }
        const s = flight, g = s.tip, asks = k => g && g.say.includes('Press ' + k); if (asks('T') && !s.jets) { key('t'); key('t', 'keyup'); } if (asks(6) && s.hold !== 'target') { key('6'); key('6', 'keyup'); out.short = -2; } // this pilot presses at once, so those two sentences don't count
        late.push(g && g.push); const w = late.length > 6 ? late.shift() : null, k = w ? w.x > 0 ? 'ArrowRight' : w.x < 0 ? 'ArrowLeft' : w.y > 0 ? 'ArrowUp' : 'ArrowDown' : '';
        if (k !== held) { if (held) key(held, 'keyup'); if (k) key(k); held = k; }
        frames(1); out.t += 0.05; if (s.docked) { out.docked = true; return out; } const L = s.lineUp();
        const say = g ? g.head + g.say : ''; if (say !== last) { out.words++; if (out.t - since < 0.25) out.short++; since = out.t; last = say; if (/\d/.test(say.replace(/[Pp]ress \d/, ''))) out.figures.push(say); }
        out.tall.add(document.getElementById('desk').offsetHeight); const a = seen.them; if (spot && a) { const m = Math.hypot(a[0] - spot[0], a[1] - spot[1]) > 0.3; if (m && steady) out.moves++; steady = !m; } spot = a;
        if (L && L.gap < gap) return { near: true };
      } return out;
    }; return go(20);
  });
  for (const gap of [12, 7, 4, 0]) { await shot('gap-' + gap); const q = await p.evaluate(g => { const o = go(g); return o.near ? null : { ...o, tall: [...o.tall] }; }, gap); if (q) { Object.assign(r, q); break; } }
  await shot('docked'); assert(r.docked, 'did not dock: ' + JSON.stringify(r)); assert.deepEqual(r.figures, [], 'live figures in the words'); assert.equal(r.tall.length, 1, 'the bar below changed height: ' + r.tall);
  assert(r.moves <= 6, `the view moved on ${r.moves} times`); assert(r.short <= 3, `${r.short} sentences stood there for less than a quarter of a second`); assert.deepEqual(errors, []);
  console.log(`ok  docked after ${r.t.toFixed(0)} s. The view moved on ${r.moves} times, the words changed ${r.words} times, ${r.short} of them in a flash`);
  // Docked, during a tutorial: J gives fuel, G takes it, and H, the hint, does neither.
  const pump = await p.evaluate(() => { const s = flight, fuel = () => s.tanks().ours, use = k => { const was = fuel(); key(k); frames(12); key(k, 'keyup'); frames(1); pass(); return Math.sign(Math.round(fuel() - was)); }; for (const p of s.vessel.parts) p.fuel *= 0.5; pass(); return { j: use('j'), g: use('g'), h: use('h') }; });
  assert.deepEqual(pump, { j: -1, g: 1, h: 0 }); console.log('ok  G takes fuel, J gives it, H does neither');
  await b.close();
})().catch(e => { console.error('BAD', e.message); process.exit(1); });
