// Leaving seats free in the builder: the stepper on the card, the windows in the yard, undo, and who goes up in flight.
// Run: node crew-test.js [folder for pictures]. Needs dist.
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const { chromium } = require('../tools/browser.js'), out = process.argv[2];
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(__dirname, 'dist', path.basename(q.url) || 'index.html'); fs.existsSync(f) ? (r.setHeader('content-type', 'text/html'), r.end(fs.readFileSync(f))) : (r.statusCode = 404, r.end()); }).listen(0);
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 760 } }), bad = []; p.setDefaultTimeout(8000); p.on('pageerror', e => bad.push(e.stack));
  await p.addInitScript(() => { localStorage['rocket-career:mode'] = '"sandbox"'; sessionStorage['rocket-career:here'] = 1; }); await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForTimeout(500);
  const shot = n => out && p.screenshot({ path: `${out}/builder-${n}.png` }), crew = () => p.locator('#crew output').innerText(), step = d => p.click(`#crew [data-crew="${d}"]`), panes = t => p.locator(`#world .part:has(use[href="#art-${t}"]) image`).count(), click = async t => { const r = await p.locator(`#world .part:has(use[href="#art-${t}"])`).first().boundingBox(); await p.mouse.click(r.x + r.width / 2, r.y + r.height / 2); await p.waitForTimeout(100); };
  // A station with two beds free
  await p.click('#openlist'); await p.locator('#samples button', { hasText: 'Aviary' }).click(); await p.waitForTimeout(300); await click('room'); assert.equal(await crew(), '2 of 4'); await shot('room');
  const box = await p.locator('#info').boundingBox(); await step(-1); await step(-1); assert.equal(await crew(), '0 of 4'); assert(await p.locator('#crew [data-crew="-1"]').isDisabled()); assert(await panes('room') > 0, 'no dark windows'); await shot('nobody'); assert.deepEqual(await p.locator('#info').boundingBox(), box, 'the card changes size');
  await p.locator('#crew [data-crew="1"]').press('Enter'); await p.keyboard.press('Enter'); await p.keyboard.press('Enter'); assert.equal(await crew(), '3 of 4', 'the keyboard loses its place'); assert.equal(await panes('room'), 0);
  await p.keyboard.press('Control+z'); assert.equal(await p.evaluate(() => RocketCore.crewOf(Builder.design.parts.find(x => x.type === 'room'))), 2);
  // A wide pod in place of the probe: three seats, one always taken
  await p.click('#new').catch(() => {}); await p.evaluate(() => Builder.open({ format: 'rocket-design', version: 1, name: 'Taxi', parts: [{ id: 'p1', type: 'pod-m' }, { id: 'p2', type: 'tank-m1', parent: 'p1', attach: 'bottom' }, { id: 'p3', type: 'engine-m', parent: 'p2', attach: 'bottom' }], stages: [['p3']] })); await p.waitForTimeout(200);
  await click('pod-m'); assert.equal(await crew(), '3 of 3'); await step(-1); await step(-1); assert.equal(await crew(), '1 of 3'); assert(await p.locator('#crew [data-crew="-1"]').isDisabled(), 'a pod at the top needs a pilot'); assert.equal(await panes('pod-m'), 2); await shot('pod');
  await p.click('#launch'); await p.waitForSelector('#flight:not([hidden])', { timeout: 15000 }); const f = p.frames().find(x => /flight\.html/.test(x.url())); await p.waitForTimeout(600); assert.deepEqual(await f.evaluate(() => { const r = flight.vessel.root; return [r.crew.length, r.seats]; }), [1, 3]); await shot('pad');
  // A small pod has one seat, and no choice
  await f.press('body', 'p'); await p.waitForTimeout(150); await f.press('body', 'b'); await p.waitForTimeout(300); await p.evaluate(() => Builder.open(SAMPLES.find(d => d.name === 'Puffin'))); await p.waitForTimeout(200); await click('pod-s'); assert.equal(await p.locator('#crew').count(), 0);
  assert.deepEqual(bad, []); console.log('Seats can be left free, and stay free in flight.'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
