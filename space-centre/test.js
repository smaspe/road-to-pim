/* The space centre and the tracking station in the built game, with real clicks and keys.
   Run: node test.js [folder for pictures]. Needs ../rocket-builder/dist. */
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert'), dist = path.join(__dirname, '../rocket-builder/dist'), out = process.argv[2];
const { chromium } = require('../tools/browser.js'), C = require('../career/career-core.js'), kit = require('./world-kit.js');
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(dist, path.basename(q.url) || 'index.html'); r.setHeader('content-type', 'text/html'); fs.existsSync(f) ? r.end(fs.readFileSync(f)) : (r.statusCode = 404, r.end()); }).listen(0), b = await chromium.launch(), bad = [];
  const visit = async (keep = {}, size = [1280, 760]) => { const c = await b.newContext({ viewport: { width: size[0], height: size[1] } }), p = await c.newPage(); p.on('pageerror', e => bad.push(e.message)); await p.addInitScript(k => { if (!localStorage.seeded) { localStorage.seeded = 1; for (const [a, v] of Object.entries(k)) localStorage[a] = JSON.stringify(v); } }, keep); await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForTimeout(400); return p; };
  const at = async (p, v) => { await p.waitForFunction(v => { const c = document.getElementById('career'), f = document.getElementById('flight'); return f && !f.hidden ? v === 'flight' : c.hidden ? v === 'builder' : c.dataset.view === v; }, v, { timeout: 20000 }).catch(() => assert.fail('never got to ' + v)); await p.waitForTimeout(150); };
  const frame = p => p.frames().find(f => /flight\.html/.test(f.url())), shot = (p, n) => out && p.screenshot({ path: `${out}/sc-${n}.png` }), card = (p, h) => p.locator(`[data-house=${h}] .card span`).innerText();
  const career = () => { const s = C.GOALS.slice(0, 13).map(g => g.id).reduce(C.earn, C.create('t')); s.unlocked.push('staging', 'tanks', 'vacuum', 'robots', 'dock'); s.flights = 9; return s; };
  await Promise.all([
    (async () => { // a new career: base, builder, flight, and back
      const p = await visit(); await p.click('[data-do=new]'); await at(p, 'base'); assert.match(await card(p, 'hall'), /Sparrow/); assert.match(await card(p, 'station'), /Nothing/);
      await p.keyboard.press('Escape'); await at(p, 'base');
      const heard = () => p.evaluate(() => Sound.prefs.fx || Sound.prefs.music), hush = async where => { for (const on of [false, true]) { await p.keyboard.press('q'); assert.equal(await heard(), on, 'Q does nothing in ' + where); } }; await hush('the space centre');
      for (const [h, v] of [['lab', 'tree'], ['station', 'track']]) { await p.click(`[data-house=${h}]`); await at(p, v); await hush(v); await p.click('#soundcorner button'); await p.keyboard.press('Escape'); await at(p, v); assert(!await p.locator('#soundcorner .sound-box').isVisible(), 'Esc leaves the sound box open'); await p.keyboard.press('Escape'); await at(p, 'base'); await p.click(`[data-house=${h}]`); await p.click('#career .tomain'); await at(p, 'base'); }
      await p.locator('[data-house=hall]').click({ position: { x: 80, y: 60 } }); await at(p, 'builder'); // on the building itself, not on its sign
      await p.click('#mainmenu'); await at(p, 'base'); await p.keyboard.press('Tab'); await p.focus('[data-house=hall]'); await p.keyboard.press('Enter'); await at(p, 'builder');
      await p.reload(); await p.waitForTimeout(500); await at(p, 'builder'); await p.click('#mainmenu'); await p.reload(); await p.waitForTimeout(500); await at(p, 'base'); await p.click('[data-house=hall]');
      await p.click('#launch'); await at(p, 'flight'); const f = frame(p); await p.waitForTimeout(300); await p.keyboard.press('Space'); await p.waitForTimeout(3600); await p.keyboard.press('p'); await p.waitForTimeout(300);
      assert.equal(await f.locator('#tomenu').innerText(), 'Space centre'); await f.click('#tomenu'); await at(p, 'base'); assert.match(await card(p, 'station'), /Sparrow is waiting/); await shot(p, 'waiting');
      await p.click('[data-house=station]'); await at(p, 'track'); await p.waitForTimeout(200); await shot(p, 'mine'); assert.equal(await p.locator('.ship').count(), 1); await p.click('[data-fly]'); await at(p, 'flight');
      await f.evaluate(() => toMenu()); await at(p, 'base'); await p.click('header [data-do=flight]'); await at(p, 'flight'); await f.evaluate(() => toMenu()); await at(p, 'base');
      await p.click('[data-do=menu]'); await at(p, 'start'); await p.click('[data-do=lessons]'); await p.click('[data-lesson=landing]'); await at(p, 'flight'); await p.waitForTimeout(300); assert.equal(await f.locator('#tomenu').textContent(), 'Main menu'); await f.evaluate(() => toMenu()); await at(p, 'start');
      await p.click('[data-do=sandbox]'); await at(p, 'base'); assert.equal(await p.locator('[data-house=lab]').count(), 0); assert.match(await card(p, 'station'), /Nothing/, 'a career flight shows in the sandbox');
    })(),
    (async () => { // ships that are out there can be flown, with no flight waiting and with one
      const p = await visit({ 'rocket-career:state': career(), 'flight-world:t': kit(0, career()) }); await p.click('[data-do=continue]'); await at(p, 'base'); assert.match(await card(p, 'station'), /6 ships/); assert.match(await card(p, 'lab'), /to unlock/);
      await p.click('[data-house=station]'); await at(p, 'track'); await p.waitForTimeout(200); assert.equal(await p.locator('.ship').count(), 6); await shot(p, 'ships');
      const row = n => p.locator('.ship', { has: p.locator('.name', { hasText: new RegExp(`^${n}$`) }) });
      await row('Dovecote').locator('.name').click(); assert.equal(await p.locator('[data-world=pim]').getAttribute('aria-pressed'), 'true');
      await row('Puffin').locator('[data-fly]').click(); await at(p, 'flight'); const f = frame(p), now = () => f.evaluate(() => ({ name: flight.nameOf(flight.vessel), n: flight.ships.length, up: flight.launched, body: flight.body.id, held: !!Coach.holding }));
      let s = await now(); assert.deepEqual([s.name, s.n, s.up, s.body], ['Puffin', 5, true, 'osta']); await p.waitForTimeout(600); await shot(p, 'puffin');
      await f.evaluate(() => toMenu()); await at(p, 'base'); assert.match(await card(p, 'station'), /Puffin is waiting for you, and 5 other ships/);
      await p.click('[data-house=station]'); await at(p, 'track'); assert.equal(await p.locator('.ship').count(), 6); await row('Dovecote').locator('[data-fly]').click(); await at(p, 'flight'); await p.waitForTimeout(400); s = await now(); assert.deepEqual([s.name, s.n, s.body], ['Dovecote', 5, 'pim']); await shot(p, 'dovecote');
      await p.waitForTimeout(3300); await p.reload(); await p.waitForTimeout(500); await at(p, 'builder'); await p.click('#mainmenu'); await p.click('[data-house=station]'); await at(p, 'track'); assert.equal(await p.locator('.ship').count(), 6); await row('Rookery').locator('[data-fly]').click(); await at(p, 'flight'); await p.waitForTimeout(300); assert.equal(await frame(p).evaluate(() => flight.nameOf(flight.vessel) + flight.ships.length), 'Rookery5');
      // On the way up nobody can leave: the reason stands in the list, and there is no button
      await frame(p).evaluate(() => { flight.vessel.vx *= 0.8; flight.vessel.vy *= 0.8; flight.changed(); }); await frame(p).evaluate(() => toMenu()); await at(p, 'base'); await p.click('[data-house=station]'); await at(p, 'track'); assert.match(await row('Rookery').innerText(), /Rookery is not in a safe orbit/); assert.equal(await p.locator('.no').count(), 1); assert.equal(await row('Puffin').locator('[data-fly]').count(), 0); await shot(p, 'refused');
    })(),
    ...[[1920, 970], [1440, 780], [1100, 700], [1024, 640], [800, 600], [420, 800]].map(async size => { // every sign can be read and reached, in every window
      const p = await visit({ 'rocket-career:state': career(), 'flight-world:t': kit(size[0] / 1000, career()) }, size); await p.click('[data-do=continue]'); await at(p, 'base'); await p.waitForTimeout(500); await shot(p, 'size-' + size[0]);
      const boxes = await p.$$eval('.house .card, #career>header>*:not(.line), #aims, #soundcorner', l => l.map(e => { const r = e.getBoundingClientRect(); return [e.innerText.slice(0, 20) || e.id, r.left, r.top, r.right, r.bottom]; }).filter(r => r[3] > r[1] && r[0]));
      for (const r of boxes) if (r[1] < 0 || r[2] < 0 || r[3] > size[0] || r[4] > size[1]) bad.push(`${size}: ${r[0]} sticks out`);
      for (const r of boxes) for (const q of boxes) if (r !== q && r[1] < q[3] && q[1] < r[3] && r[2] < q[4] && q[2] < r[4]) bad.push(`${size}: ${r[0]} lies over ${q[0]}`);
      const signs = await p.$$eval('.house .card', l => l.map(e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })), steps = signs.slice(1).map((r, i) => r[0] - signs[i][0]); // one even row
      if (signs.some(r => [1, 2, 3].some(i => Math.abs(r[i] - signs[0][i]) > 0.6)) || Math.max(...steps) - Math.min(...steps) > 1) bad.push(`${size}: the signs are uneven, ${JSON.stringify(signs)}`);
      const bar = sel => p.$eval(sel, e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.height].join(); }), top = await bar('#career .tomain'); // the first button is in the same place on every screen
      for (const [h, v, sel] of [['lab', 'tree', '#career .tomain'], ['station', 'track', '#career .tomain'], ['hall', 'builder', '#mainmenu']]) { await p.click(`[data-house=${h}]`); await at(p, v); const now = await bar(sel); if (now !== top) bad.push(`${size}: the bar moves from ${top} to ${now} in ${v}`); await p.click(sel); await at(p, 'base'); }
      await p.click('[data-house=station]'); await at(p, 'track'); await p.waitForTimeout(200); await shot(p, 'track-' + size[0]); if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) bad.push(size + ': too wide');
    })
  ]);
  assert.deepEqual([...new Set(bad)], []); console.log('The space centre leads everywhere, and ships out there can be flown.'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
