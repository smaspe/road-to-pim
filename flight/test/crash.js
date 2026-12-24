/* What a crash looks like in the page: the card says what broke and how fast, the landing can be tried again, and landing help can be switched on there and on the pause.
   node test/crash.js [folder for pictures] */
const { chromium } = require('../../tools/browser.js'), assert = require('assert'), folder = process.argv[2];
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: +process.env.W || 1280, height: +process.env.H || 760 } }), bad = []; p.on('pageerror', e => bad.push(e.message));
  await p.addInitScript(() => { window.requestAnimationFrame = f => { window.nextFrame = f; return 0; }; }); // the test moves time on itself
  await p.goto('file://' + __dirname + '/../dist/index.html'); await p.waitForTimeout(300);
  const shot = n => folder && p.screenshot({ path: `${folder}/${n}.png` });
  await p.evaluate(() => {
    let now = 0; const $ = id => document.getElementById(id); window.frames = n => { while (n--) nextFrame(now += 1000 / 60); };
    window.tap = key => { for (const t of ['keydown', 'keyup']) document.body.dispatchEvent(new KeyboardEvent(t, { key, bubbles: true })); frames(3); };
    window.put = (high, climb, side, hold = 'back', body = Physics.moon) => { // the last stage of Wren over easy ground
      startFlight(Design.wren); const s = flight, v = s.vessel, a = Math.PI / 2; s.launched = true; v.landed = false; s.body = body; while (s.stage < (body === Physics.moon ? 3 : 4) && s.fireStage()); s.debris = [];
      const r = Physics.groundAt(body, 0, 1, s.t) + high; Object.assign(v, { x: 0, y: r, vx: side - body.spin * r, vy: climb, angle: a, spin: 0, flew: true }); s.throttle = 0; s.maxAlt = 4e6; s.events.length = 0; s.changed(); s.setHold(hold); frames(3);
    };
    window.end = () => { for (let i = 0; i < 90 && !flight.over && !flight.vessel.landed; i++) frames(60); frames(30); return look(); };
    window.look = () => ({ over: !!flight.over, landed: flight.vessel.landed, t: flight.t, help: flight.help, card: $('end').hidden ? null : ['endhead', 'endsay', 'endtip'].map(i => $(i).textContent), buttons: [...$('end').querySelectorAll('button')].filter(e => !e.hidden).map(e => e.textContent), at: document.activeElement?.id, toast: $('toast').className ? $('toast').textContent : '' });
  });
  let r = await p.evaluate(() => { put(4000, -60, 20); return end(); }); await shot('hard');
  assert(r.over && r.card[0] === 'Too hard a landing' && /(leg|engine) hit Pim in .* at 1\d\d m\/s\. It can take \d+ m\/s\.$/.test(r.card[1]) && /brake/.test(r.card[2]), JSON.stringify(r)); assert.deepStrictEqual(r.buttons, ['Try the landing again', 'Back to the pad', 'Turn on landing help']); assert(r.at === 'endretry' && !r.toast); console.log('ok a hard landing:', r.card.join(' | '));
  const t = r.t; r = await p.evaluate(() => { document.getElementById('endretry').click(); frames(5); return { ...look(), high: flight.height, wait: Physics.braking(flight).start - flight.t }; });
  assert(!r.over && !r.card && r.t < t - 20 && r.high > 1000 && r.wait > 5 && r.wait <= 40, JSON.stringify(r)); console.log(`ok trying again starts ${r.wait.toFixed(0)} s before the time to brake`);
  r = await p.evaluate(() => { end(); document.getElementById('endhelp').click(); const on = look(); document.getElementById('endretry').click(); frames(5); return { on, ...look() }; }); assert(r.on.buttons.includes('Landing help is on') && r.help && !r.over); console.log('ok landing help can be switched on from the card, and counts at once');
  r = await p.evaluate(() => { localStorage.setItem('flight-help', 'off'); put(3, -2, 15, 'up'); return end(); }); await shot('sideways'); assert(r.card[0] === 'Too fast sideways' && r.at === 'again' && !r.buttons.includes('Try the landing again'), JSON.stringify(r)); console.log('ok sideways:', r.card.join(' | '));
  r = await p.evaluate(() => { put(20, -3, 0, 'up'); return end(); }); assert(r.landed && !r.over && /^Landed on Pim at \d\.\d m\/s$/.test(r.toast), JSON.stringify(r)); console.log('ok', r.toast);
  r = await p.evaluate(() => { put(3000, -150, 0, 'back', Physics.planet); return end(); }); await shot('air'); assert(r.over && !r.buttons.some(x => /landing/.test(x)) && /parachute/.test(r.card[2]), JSON.stringify(r)); console.log('ok on Loam:', r.card.join(' | '));
  r = await p.evaluate(() => { put(300, -20, 0); const size = () => { const q = document.getElementById('card').getBoundingClientRect(); return [q.width, q.height].join(); }, one = () => [document.getElementById('pausehelp').textContent, flight.help, size()], out = []; tap('p'); frames(60); out.push(one()); tap('h'); out.push(one()); tap('h'); out.push(one()); return out; }); await shot('pause');
  assert(/is off/.test(r[0][0]) && !r[0][1] && /is on/.test(r[1][0]) && r[1][1] && /is off/.test(r[2][0]) && !r[2][1], JSON.stringify(r)); assert(r[0][2] === r[1][2] && r[1][2] === r[2][2], 'the pause changes its size: ' + JSON.stringify(r)); console.log('ok the switch on the pause');
  assert.deepStrictEqual(bad, []); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
