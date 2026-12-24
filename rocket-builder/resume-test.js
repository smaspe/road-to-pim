// node resume-test.js: a flight survives reloading the page.
const { chromium } = require('../tools/browser.js'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(__dirname, 'dist', path.basename(q.url) || 'index.html'); r.setHeader('content-type', 'text/html'); fs.existsSync(f) ? r.end(fs.readFileSync(f)) : (r.statusCode = 404, r.end()); }).listen(0);
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 760 } }), bad = [];
  p.on('pageerror', e => bad.push(e.message));
  const fly = () => p.frames().find(f => /flight\.html/.test(f.url())), up = () => fly().evaluate(() => ({ t: flight.t, alt: flight.alt, name: flight.rocket.name, stage: flight.stage }));
  await p.addInitScript(() => { try { localStorage['rocket-career:mode'] ??= '"sandbox"'; sessionStorage['rocket-career:here'] = 1; } catch {} }); // skip career's start screen
  await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForTimeout(400); assert(await p.isHidden('#resume'));
  await p.click('#launch'); await p.waitForSelector('#flight:not([hidden])'); await p.keyboard.press('Space'); await p.waitForTimeout(7000);
  const size = await p.evaluate(() => localStorage.getItem('rocket-builder:flight').length), was = await up();
  await p.reload(); await p.waitForTimeout(500); assert(await p.isVisible('#resume')); await p.click('#toast button');
  await p.waitForSelector('#flight:not([hidden])'); const now = await up(); console.log(was, now, size + ' bytes');
  assert(now.t > was.t - 4 && now.t < was.t + 2 && now.alt > 20 && now.stage === was.stage);
  assert(await fly().evaluate(() => Coach.holding), 'it says which flight this is, and waits'); await p.keyboard.press('p'); await p.waitForTimeout(800); assert((await up()).t > now.t); await p.keyboard.press('p'); await p.waitForTimeout(150); await p.keyboard.press('b'); await p.click('#resume'); await p.waitForTimeout(150); await p.keyboard.press('b');
  await p.click('#launch'); await p.waitForSelector('#flight:not([hidden])'); assert((await up()).t < 2, 'a new launch starts at the pad');
  await p.waitForTimeout(3300); assert.equal(await p.evaluate(() => localStorage.getItem('rocket-builder:flight')), 'null');
  assert.deepEqual(bad, []); console.log('A flight survives a reload.'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
