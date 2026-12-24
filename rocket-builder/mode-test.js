// node mode-test.js: checks the hooks a game mode uses, with a stand-in mode.
const { chromium } = require('../tools/browser.js'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(__dirname, 'dist', path.basename(q.url) || 'index.html'); r.setHeader('content-type', 'text/html'); fs.existsSync(f) ? r.end(fs.readFileSync(f)) : (r.statusCode = 404, r.end()); }).listen(0);
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 760 } }), bad = [];
  p.on('pageerror', e => bad.push(e.message));
  await p.addInitScript(() => { try { localStorage['rocket-career:mode'] ??= '"sandbox"'; sessionStorage['rocket-career:here'] = 1; } catch {} }); // skip career's start screen
  await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForTimeout(400);
  await p.evaluate(() => {
    window.calls = []; window.answer = null;
    window.GameMode = { part: t => t === 'engine-m' ? 'Not researched yet.' : null, check: () => answer, launching: d => { calls.push(d.name); return { log: { id: 7 } }; } };
    Builder.refresh();
  });
  const n = () => p.locator('#world .part').count(), had = await n(), tile = p.locator('[data-type="engine-m"]'), said = () => p.locator('#toast span').innerText();
  assert.equal(await tile.count(), 0, 'a locked part is listed'); assert.equal(await p.locator('[data-type]').count(), await p.evaluate(() => Object.keys(RocketCore.PARTS).length) - 1);
  await p.click('[data-group=Tanks]'); await p.focus('[data-type="tank-s1"]'); await p.keyboard.press('Enter'); assert.equal(await n(), had + 1); await p.keyboard.press('Control+z');
  await p.evaluate(() => { answer = 'Not yet.'; }); await p.click('#launch'); assert.equal(await said(), 'Not yet.'); assert.equal(await p.locator('#flight').count(), 0);
  await p.evaluate(() => { answer = null; }); await p.click('#launch'); await p.waitForSelector('#flight:not([hidden])');
  await p.evaluate(() => { const f = document.getElementById('flight').contentWindow; f.startFlight = (d, log) => { window.got = [d.name, log.id]; }; });
  await p.keyboard.press('p'); await p.waitForTimeout(150); await p.keyboard.press('b'); await p.waitForSelector('#resume:not([hidden])'); await p.click('#launch'); await p.waitForSelector('#flight:not([hidden])');
  assert.deepEqual(await p.evaluate(() => got), ['Two-stage starter', 7]); assert.equal(await p.evaluate(() => calls.length), 2);
  assert.deepEqual(bad, []); console.log('Game mode hooks work.'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
