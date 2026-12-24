// node dock-test.js [pictures folder] [far]: a station and a ferry in the built game, with real clicks and keys.
// Ships are put into orbit by script. Everything after that is flown by doing what the on-screen guide says.
// With "far" the ferry starts on another orbit and flies the whole way, about 4 minutes.
const { chromium } = require('../tools/browser.js'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const shots = process.argv[2] || '/tmp', far = process.argv[3] === 'far';
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(__dirname, 'dist', path.basename(q.url) || 'index.html'); fs.existsSync(f) ? (r.setHeader('content-type', 'text/html'), r.end(fs.readFileSync(f))) : (r.statusCode = 404, r.end()); }).listen(0);
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 760 } }), bad = [];
  p.on('pageerror', e => bad.push(e.stack));
  await p.addInitScript(() => { try { localStorage['rocket-career:mode'] ??= '"sandbox"'; sessionStorage['rocket-career:here'] = 1; } catch {} });
  await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForTimeout(500);
  const key = k => p.keyboard.press(k), shot = n => p.screenshot({ path: `${shots}/dock-${n}.png` });
  let f;
  const at = fn => f.evaluate(fn), button = t => f.locator(`button:text-is("${t}")`);
  const open = async name => { await p.click('#openlist'); await p.locator('#samples button', { hasText: name }).click(); };
  const launch = async () => { await p.click('#launch'); await p.waitForSelector('#flight:not([hidden])', { timeout: 15000 }); f = p.frames().find(x => /flight\.html/.test(x.url())); await p.waitForTimeout(500); };
  // Puts the ship into an orbit with only its last stages left: heights in km, and where it is, in radians.
  const orbit = (low, high, angle, fired) => f.evaluate(([low, high, angle, fired]) => {
    const s = window.flight, v = s.vessel, B = s.body, r = B.radius + low * 1e3, R = B.radius + high * 1e3, sp = -Math.sqrt(B.mu * (2 / r - 2 / (r + R)));
    v.landed = false; s.launched = true; Object.assign(v, { x: r * Math.cos(angle), y: r * Math.sin(angle), vx: -sp * Math.sin(angle), vy: sp * Math.cos(angle), spin: 0, flew: true });
    v.angle = Math.atan2(v.vy, v.vx); s.maxAlt = high * 1e3; s.throttle = 0; s.changed(); while (s.stage < fired && s.fireStage()); s.debris = []; s.setHold('steady'); s.changed();
  }, [low, high, angle, fired]);
  const ships = () => at(() => window.flight.ships.map(s => window.flight.nameOf(s.v)));

  // A station goes up and stays there while the player goes back to the builder.
  await open('Rookery'); await shot('builder-station'); await launch();
  assert(!await f.locator('#ships').isVisible(), 'no ships to list yet');
  await orbit(100, 100, 1, 9); await p.waitForTimeout(300); await shot('station'); await key('p'); await p.waitForTimeout(150); await key('b'); await p.waitForTimeout(300);

  // The page is closed and opened again. The station is still there for the next rocket.
  await p.reload(); await p.waitForTimeout(500);
  await open('Puffin'); await shot('builder-ferry'); await launch();
  assert.deepEqual(await ships(), ['Rookery']); assert.equal(await at(() => window.flight.nameOf(window.flight.targetShip.v)), 'Rookery');
  await shot('pad'); assert.match(await f.locator('#ships').innerText(), /1/);
  const place = await at(() => { const s = window.flight, t = s.targetShip.v; return Math.atan2(t.y, t.x); });
  if (far) await orbit(65, 70, place + 2, 2); else await orbit(100, 100.2, place + 0.003, 2);
  await p.waitForTimeout(400);

  // The meeting, by the guide alone.
  let down = null, last = '', done = false; const t0 = Date.now(), hold = async k => { if (k === down) return; if (down) await p.keyboard.up(down); down = k; if (k) await p.keyboard.down(k); };
  const ARROW = (x, y) => y > 0 ? 'ArrowUp' : y < 0 ? 'ArrowDown' : x > 0 ? 'ArrowRight' : x < 0 ? 'ArrowLeft' : null;
  let burnt = '';
  while (Date.now() - t0 < (far ? 420e3 : 200e3)) {
    const s = await at(() => { const s = window.flight, a = s.holdTarget(); return { ...s.tip, docked: s.docked, over: !!s.over, jets: s.jets, hold: s.hold, t: s.t, throttle: s.throttle, skipping: s.warpTo !== null, turned: a === null || Math.abs(Physics.wrap(a - s.vessel.angle)) < 0.06 }; });
    if (s.docked) { done = true; break; } assert(!s.over, 'lost the ship');
    if (s.head !== last) { last = s.head; console.log(((Date.now() - t0) / 1e3).toFixed(0).padStart(4), s.head, '|', s.say); await shot('step-' + s.head.toLowerCase().replace(/[^a-z]+/g, '-')); }
    const asks = k => new RegExp(`[Pp]ress ${k}\\b`).test(s.say);
    await hold(s.push ? ARROW(s.push.x, s.push.y) : null);
    if (asks('T') && !s.jets) await key('t');
    for (const [k, h] of [['2', 'forward'], ['3', 'back'], ['5', 'match'], ['6', 'target']]) if (asks(k) && s.hold !== h) await key(k);
    if (asks('Z') && (s.turned || !/turned/.test(s.say)) && !/Get ready/.test(s.say) && burnt !== s.head) { await key('z'); burnt = s.head; } if (!asks('Z')) burnt = '';
    if (asks('W') && s.turned) { await p.keyboard.down('w'); await p.waitForTimeout(150); await p.keyboard.up('w'); }
    if (asks('X') && (s.throttle || s.jets)) await key('x');
    if (asks('N') && !s.skipping) await key('n');
    await p.waitForTimeout(60);
  }
  await hold(null); assert(done, 'did not dock: ' + last); console.log('docked after', ((Date.now() - t0) / 1e3).toFixed(0), 's');
  await p.waitForTimeout(1200); await shot('docked'); assert.deepEqual(await ships(), []);

  // Fuel moves only while the key is down. Then a reload in mid-flight, and the pair is still together.
  const fuel = () => at(() => window.flight.tanks().ours), before = await fuel(); await p.keyboard.down('j'); await p.waitForTimeout(800); await p.keyboard.up('j'); const after = await fuel();
  assert(after < before - 50 || await at(() => window.flight.tanks().rest >= window.flight.tanks().restMax - 1), `gave no fuel: ${before} to ${after}`); await p.keyboard.down('g'); await p.waitForTimeout(500); await p.keyboard.up('g'); assert(await fuel() > after || after > before - 1);
  await p.waitForTimeout(3500); await p.reload(); await p.waitForTimeout(500); await p.click('#resume'); await p.waitForSelector('#flight:not([hidden])', { timeout: 15000 }); f = p.frames().find(x => /flight\.html/.test(x.url())); await p.waitForTimeout(600); await key('p'); await p.waitForTimeout(200); // it comes back paused
  assert(await at(() => window.flight.docked), 'came apart on reload');
  // The crew window: who flies the pair. The station has a probe and no seats, so nobody can move over.
  const pilot = async () => { await key('c'); await shot('crew'); await f.click('#crewlist button:text-is("Fly this")'); await p.waitForTimeout(400); }; await pilot(); assert.equal(await at(() => window.flight.vessel.root.type), 'probe'); await pilot(); assert.equal(await at(() => window.flight.vessel.root.type), 'pod-s');
  await key('u'); await p.waitForTimeout(2500); assert.deepEqual(await ships(), ['Rookery']); await shot('undocked');

  // The ship list: rename, fly the station, and see the ferry left behind.
  await key('v'); await f.locator('#fleet input').fill('Nest'); await key('Enter'); await shot('ships'); await button('Fly it').click(); await p.waitForTimeout(400);
  assert.equal(await at(() => window.flight.nameOf(window.flight.vessel)), 'Nest'); assert.deepEqual(await ships(), ['Puffin']); await shot('flying-station');

  // Restarting puts back what was there before this launch. A new launch finds both ships.
  await key('p'); await p.waitForTimeout(150); await key('b'); await p.waitForTimeout(300); await open('Puffin'); await launch();
  assert.deepEqual((await ships()).sort(), ['Nest', 'Puffin']); assert.equal(await at(() => window.flight.nameOf(window.flight.vessel)), 'Puffin 2');
  await key('Space'); await p.waitForTimeout(1500); await key('r'); await f.click('#undo'); await p.waitForTimeout(500); assert.deepEqual((await ships()).sort(), ['Nest', 'Puffin']);
  await orbit(80, 80, 2, 2); await p.waitForTimeout(300); await key('r'); await shot('restart'); await f.click('#leave'); await p.waitForTimeout(500); assert.deepEqual((await ships()).sort(), ['Nest', 'Puffin', 'Puffin 2']);
  await key('m'); await p.waitForTimeout(500); await shot('map'); await key('m');
  await key('v'); for (const n of [3, 2, 1]) { assert.equal(await f.locator('#fleet li').count(), n); await f.locator('#fleet li button.quiet').first().click(); await f.locator('#fleet li button.quiet').first().click(); await p.waitForTimeout(100); }
  assert(await f.locator('#nofleet').isVisible()); await key('Escape');
  assert.deepEqual(bad, []); console.log('Station, meeting, docking, fuel, reload, undocking and ship list all work.');
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
