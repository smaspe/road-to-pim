// node browser-test.js [folder for pictures]: plays the start of a career in the built game with real clicks and keys.
const { chromium } = require('../tools/browser.js'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const shots = process.argv[2] || '/tmp', dist = path.join(process.env.GAME_ROOT || path.join(__dirname, '..'), 'rocket-builder/dist');
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(dist, path.basename(q.url) || 'index.html'); r.setHeader('content-type', 'text/html'); fs.existsSync(f) ? r.end(fs.readFileSync(f)) : (r.statusCode = 404, r.end()); }).listen(0);
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 760 } }), bad = [];
  p.on('pageerror', e => bad.push(e.message));
  const shot = n => p.screenshot({ path: `${shots}/${n}.png` }), key = k => p.keyboard.press(k), bar = () => p.locator('#career-bar').innerText();
  await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForTimeout(500); await shot('c1-start');
  // A new career: five parts open, and only those are listed.
  await p.click('[data-do=new]'); await p.click('[data-house=hall]'); await p.waitForTimeout(300); await shot('c2-builder');
  assert.equal(await p.locator('.tiles button').count(), 5);
  assert.equal(await p.inputValue('#name'), 'Sparrow');
  await p.click('[data-group=Tanks]'); assert(!await p.locator('#widths').isVisible(), 'a width switch with one width'); await shot('c2b-tanks');
  await p.click('#career-bar button'); await p.waitForTimeout(200); await shot('c3-tree');
  await key('Delete'); await p.click('[data-view=feats]'); await shot('c4-feats'); await p.click('[data-do=build]');
  assert.equal(await p.locator('#world .part').count(), 6, 'a key press reached the builder behind the screen');
  // Fly the first rocket: straight up, arm the parachute, come down.
  const fly = async () => { await p.click('#launch'); await p.waitForSelector('#flight:not([hidden])', { timeout: 15000 }); return p.frames().find(x => /flight\.html/.test(x.url())); };
  const f = await fly(), sim = fn => f.evaluate(fn);
  // Runs the flight faster than the clock, through the same steps the page takes, until test(sim) holds.
  const ff = (frame, test) => frame.evaluate(`{ const test = ${test}, s = window.flight; let n = 0; while (!test(s) && !s.over && n++ < 2e5) s.advance(1 / 60); if (n >= 2e5) throw new Error('never happened'); }`);
  await p.waitForTimeout(600); await shot('c5-pad'); assert(await f.locator('#goals').isVisible());
  await key('Space'); await p.waitForTimeout(3500); await shot('c6-prize');
  await ff(f, s => s.alt > 5200); await key('x');
  await ff(f, s => s.climbRate < 0); await key('Space'); await p.waitForTimeout(300);
  await ff(f, s => s.vessel.landed); await p.waitForTimeout(800); await shot('c7-landed');
  assert.equal(await sim(() => window.flight.over), null);
  const got = await sim(() => window.flight.log); assert.equal(got.flew, true);
  await f.waitForFunction(() => !document.getElementById('prize').className, null, { timeout: 20000 });
  // A card says that the flight went well, what it earned and what comes next. Staying is possible, and the card can be called back.
  await f.waitForSelector('#home:not([hidden])'); await p.waitForTimeout(700); await shot('c7b-card');
  const card = () => f.locator('#home').innerText(), first = () => f.evaluate(() => document.activeElement.textContent);
  assert.match(await card(), /^Safely down\s+Landed in Home Fields after \d:\d\d\. Highest point: \d+\.\d km\.\s+Earned: Liftoff, Above the hills.* and .*, \+1\d science\.\s+Next: fly above \d+ km and land safely\./); assert.equal(await first(), 'Unlock Staging');
  await key('Escape'); await p.waitForTimeout(100); assert(!await f.locator('#home').isVisible()); await p.waitForTimeout(2500); assert(!await f.locator('#home').isVisible(), 'the card came back by itself'); await f.click('#after'); await p.waitForTimeout(100); assert(await f.locator('#home').isVisible());
  await p.waitForTimeout(700); await key('b'); await p.waitForTimeout(400); const kept = await p.evaluate(() => JSON.parse(localStorage['rocket-career:state'])); assert.equal(kept.flights, 1); assert(kept.played >= 5 && kept.played < 60, 'time played: ' + kept.played); await shot('c8-back'); assert.match(await p.locator('#toast').innerText(), /You earned 1\d science/);
  // The unlock button in the flight page leads straight to the tree. Science must still be there after a reload.
  await p.click('#resume'); await p.waitForTimeout(400); await key('p'); await f.click('#goals button'); await p.waitForSelector('#tree'); await p.waitForTimeout(200); await shot('c9-can');
  await p.click('[data-unlock=staging]'); await p.waitForTimeout(200); await shot('c9-unlocked');
  // The flight must know at once what is unlocked, or its goals would go on offering it.
  assert.match(await f.evaluate(() => { Physics.Sim.watch(window.flight); return document.getElementById('goals').textContent; }), /^\s*[0-5] science(?![^]*Unlock)[^]*Shed some weight/, 'the goals in flight still offer Staging');
  await p.click('[data-do=build]'); assert.equal(await p.locator('.tiles button').count(), 6);
  // The new part goes between pod and tank from the keyboard, and more tanks below.
  for (const [g, t] of [['Decouplers', 'decoupler-s'], ['Tanks', 'tank-s1']]) { await p.click(`[data-group=${g}]`); await p.focus(`[data-type="${t}"]`); await key('Enter'); } await p.waitForTimeout(200); await shot('c9b-second');
  // Time in the builder counts too, but only while the player is there.
  const played = () => p.evaluate(() => JSON.parse(localStorage['rocket-career:state']).played), t0 = await played(); await p.mouse.move(300, 300); await p.waitForTimeout(5200); assert(await played() >= t0 + 5, 'time in the builder');
  const before = await bar(); await p.reload(); await p.waitForTimeout(500);
  assert.equal(await bar(), before); assert.equal(await p.locator('.tiles button').count(), 6);
  // A rocket with locked parts opens but does not launch.
  await p.click('#openlist'); await p.locator('#samples .open').first().click(); await p.click('#launch'); assert.match(await p.locator('#toast').innerText(), /Not unlocked yet: Quart tank/);
  // Copy it, start over, load it back.
  await p.click('#mainmenu'); await p.click('#career [data-do=menu]'); await p.waitForTimeout(200); await shot('c10-menu');
  await p.click('[data-do=copy]'); const text = await p.inputValue('#career-text'); await p.click('#career-box .row button:last-child');
  await p.click('[data-do=restart]'); await p.click('#career-box .main'); await p.click('[data-house=hall]'); assert.equal(await p.locator('.tiles button').count(), 5);
  await p.click('#mainmenu'); await p.click('#career [data-do=menu]'); await p.click('[data-do=load]'); await p.fill('#career-text', 'nope'); await p.click('#career-box .main'); assert.match(await p.locator('#career-box .bad').innerText(), /not a career/);
  await p.fill('#career-text', text); await p.click('#career-box .main'); await p.click('[data-house=hall]'); assert.equal(await bar(), before);
  // Sandbox: everything open, nothing earned, no goals in flight.
  await p.click('#mainmenu'); await p.click('#career [data-do=menu]'); await p.click('[data-do=sandbox]'); await p.click('[data-house=hall]'); assert.equal(await p.locator('.tiles button').count(), await p.evaluate(() => Object.keys(RocketCore.PARTS).length));
  const g = await fly(); await key('Space'); await p.waitForTimeout(2500); assert(!await g.locator('#goals').isVisible()); assert.equal(await g.evaluate(() => window.flight.log), null);
  await key('p'); await p.waitForTimeout(150); await key('b'); await p.waitForTimeout(300);
  assert(!await p.locator('#career-bar').isVisible()); await p.click('#mainmenu'); assert(await p.locator('[data-do=flight]').isVisible()); await p.click('#career [data-do=menu]'); assert(await p.locator('[data-do=flight]').isVisible()); await p.click('[data-do=continue]'); await p.click('[data-house=hall]'); assert.equal(await bar(), before);
  // The end: the last headline finishes the career, in the flight and in the tree.
  await p.evaluate(() => { const s = JSON.parse(localStorage['rocket-career:state']); localStorage['rocket-career:state'] = JSON.stringify({ ...s, earned: Career.CHAPTERS.map(c => c.goal).filter(g => g !== 'orbitcrew'), flights: 13, played: 9000 }); }); await p.reload(); await p.waitForTimeout(400);
  await p.evaluate(() => Builder.open(Career.example('start').design)); const h = await fly(); await p.waitForTimeout(300); await key('Space'); await ff(h, s => s.alt > 5200); await key('x');
  await h.evaluate(() => { window.flight.log.been.orbit = window.flight.vessel.root.crew[0].been.orbit = 1; }); await ff(h, s => s.climbRate < 0); await key('Space'); await p.waitForTimeout(200); await ff(h, s => s.vessel.landed);
  await h.waitForFunction(() => /You finished the career/.test(document.getElementById('prize').innerText), null, { timeout: 20000 }); await p.waitForTimeout(400); await p.waitForTimeout(1500); await shot('c11-finish'); assert.match(await h.locator('#home').innerText(), /Home from orbit|Safely down[^]*You finished the career!/);
  await key('b'); await p.waitForTimeout(300); await p.click('#career-bar button'); assert.match(await p.locator('#done').innerText(), /finished the career[^]*14 flights and 2 h 3\d min/); await p.waitForTimeout(200); await shot('c12-end');
  assert.deepEqual(bad, []); console.log('Career plays from the start: earn, unlock, reload, copy, load, sandbox.');
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
