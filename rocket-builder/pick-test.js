// Picking up and placing parts with a mouse, a finger and the keyboard, the data sheet, and the order of the stages.
// Run: node pick-test.js [folder for pictures]. Needs dist.
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const { chromium } = require('../tools/browser.js'), out = process.argv[2];
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(__dirname, 'dist', path.basename(q.url) || 'index.html'); fs.existsSync(f) ? (r.setHeader('content-type', 'text/html'), r.end(fs.readFileSync(f))) : (r.statusCode = 404, r.end()); }).listen(0);
  const b = await chromium.launch(), bad = [];
  const visit = async (o = {}) => { const p = await (await b.newContext({ viewport: { width: 1280, height: 760 }, ...o })).newPage(); p.setDefaultTimeout(5000); p.on('pageerror', e => bad.push(e.message)); await p.addInitScript(() => { localStorage['rocket-career:mode'] ??= '"sandbox"'; sessionStorage['rocket-career:here'] = 1; }); await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForTimeout(500); return p; };
  const p = await visit(), shot = n => out && p.screenshot({ path: `${out}/p-${n}.png` });
  const list = q => q.evaluate(() => Builder.design.parts.map(x => x.type)), n = async () => (await list(p)).length, held = () => p.locator('#carry').isVisible();
  const marks = () => p.locator('.joint').evaluateAll(a => a.map(m => { const r = m.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, side: m.tagName === 'line' }; }));
  const part = async (q, t, i = 0) => { const r = await q.locator(`#world .part:has(use[href="#art-${t}"])`).nth(i).boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, h: r.height, w: r.width }; };
  const yard = await p.locator('#yard').boundingBox(), sky = { x: yard.x + 60, y: yard.y + 400 }, group = g => p.click(`#cats [data-group="${g}"]`);
  await p.evaluate(() => Builder.open(SAMPLES.find(d => d.name === 'Two-stage starter'))); await p.waitForTimeout(200); let had = await n();
  // One category at a time
  for (const g of ['Tanks', 'Engines', 'Base']) { await group(g); const seen = await p.locator('#bin .tiles:visible').evaluateAll(a => a.map(x => x.dataset.tiles)); assert.deepEqual(seen, [g]); }
  assert.equal(await p.locator('#bin [data-type]').count(), await p.evaluate(() => Object.keys(RocketCore.PARTS).length), 'a part is in no category');
  // The width switch: one width at a time, and only where both are to be had
  const seen = () => p.locator('#bin [data-type]:visible').evaluateAll(a => a.map(x => x.dataset.type)), wide = w => p.click(`[data-width="${w}"]`);
  await group('Tanks'); assert.deepEqual(await seen(), ['tank-s1', 'tank-s2', 'tank-s4']); await wide(2.4); assert.deepEqual(await seen(), ['tank-m1', 'tank-m2']); await p.click('[data-type=tank-m1]'); assert.equal(await p.locator('[data-width="2.4"]').getAttribute('aria-pressed'), 'true'); await p.keyboard.press('Escape');
  assert.equal(await p.locator('[data-width="2.4"]').getAttribute('aria-pressed'), 'true'); await group('Decouplers'); assert.deepEqual(await seen(), ['decoupler-m', 'decoupler-side']); await group('Docking'); assert(!await p.locator('#widths').isVisible()); assert.equal((await seen()).length, 4); await group('Engines'); if (out) await shot('0-wide'); await wide(1.2);
  // The sheet: on hover only, inside the window, beside the list, for every part
  for (const g of await p.locator('#cats button').evaluateAll(a => a.map(x => x.dataset.group))) {
    await group(g); assert(!await p.locator('#sheet').isVisible());
    for (const w of await p.locator('#widths button:visible').evaluateAll(a => a.map(x => x.dataset.width)).then(a => a.length ? a : [0])) { if (w) await wide(w);
    for (const t of await p.locator('#bin [data-type]:visible').all()) { await t.hover(); const s = await p.locator('#sheet').boundingBox(), bin = await p.locator('#binwrap').boundingBox(); assert(s && s.x >= bin.x + bin.width && s.y >= 0 && s.y + s.height <= 760, 'sheet out of place'); assert(!/NaN|undefined/.test(await p.locator('#sheet').innerText())); } }
  }
  await group('Tanks'); await wide(1.2);
  await p.mouse.move(sky.x, sky.y); await p.waitForTimeout(150); assert(!await p.locator('#sheet').isVisible());
  // A click picks up and adds nothing. The sheet goes. Then a click on a mark places it, and nothing is selected.
  await group('Tanks'); const tile = p.locator('[data-type=tank-s1]'); await tile.click(); assert.equal(await n(), had); assert(await held()); assert(!await p.locator('#sheet').isVisible()); await p.mouse.move(sky.x, sky.y, { steps: 3 }); await shot('1-held'); assert.equal(await n(), had);
  const all = await marks(); assert(all.length > 4 && all.some(m => m.side)); const low = all.filter(m => !m.side).sort((a, c) => c.y - a.y)[1]; // above the lowest engine
  await p.mouse.move(low.x, low.y, { steps: 4 }); await shot('2-shown'); assert.equal(await n(), had, 'only shown, not placed'); await p.mouse.click(low.x, low.y); assert.equal(await n(), had + 1); assert(!await held()); assert(!await p.locator('#info').isVisible(), 'the card covers the rocket'); await p.keyboard.press('Control+z'); assert.equal(await n(), had);
  // Ways to put it back
  for (const back of [() => p.keyboard.press('Escape'), () => tile.click(), () => p.click('#putback'), () => p.mouse.click(sky.x, sky.y, { button: 'right' }), () => p.click('#undo', { force: true })]) { await tile.click(); assert(await held()); await back(); assert(!await held(), String(back)); assert.equal(await n(), had, String(back)); }
  assert.equal(await p.evaluate(() => document.body.style.cursor), '');
  // A click where nothing fits keeps it in the hand; another part swaps it
  await tile.click(); await p.mouse.click(sky.x, sky.y); assert(await held()); assert.match(await p.locator('#carrysay').innerText(), /does not fit/); await p.click('[data-type=tank-s4]'); assert.equal(await p.locator('#carryname').innerText(), 'Gallon tank');
  // The view can be zoomed and moved with a part in the hand
  const was = await part(p, 'pod-s'); await p.mouse.move(sky.x, sky.y); await p.mouse.wheel(0, 240); await p.waitForTimeout(60); const small = await part(p, 'pod-s'); assert(small.h < was.h * 0.9 && await held());
  await p.mouse.down(); await p.mouse.move(sky.x + 80, sky.y + 10, { steps: 4 }); await p.mouse.up(); assert(await held()); assert(Math.abs((await part(p, 'pod-s')).x - small.x - 80) < 3); assert.equal(await n(), had); await p.click('#fit'); assert(await held()); await p.keyboard.press('Escape');
  // Shift places several, and side parts come in pairs only while Mirror is on
  await tile.click(); await p.keyboard.down('Shift'); for (let i = 0; i < 3; i++) { const m = (await marks()).filter(m => !m.side).sort((a, c) => c.y - a.y)[1] || low; await p.mouse.move(m.x, m.y, { steps: 2 }); await p.mouse.click(m.x, m.y); } await p.keyboard.up('Shift'); assert.equal(await n(), had + 3); assert(await held()); await p.keyboard.press('Escape'); for (let i = 0; i < 3; i++) await p.keyboard.press('Control+z'); assert.equal(await n(), had);
  await group('Fins, legs'); await p.click('[data-type=leg-s]'); await p.mouse.move(sky.x, sky.y); await shot('3-side'); assert((await marks()).every(m => m.side)); let s = (await marks())[0]; await p.mouse.click(s.x, s.y); assert.equal(await n(), had + 2); await p.keyboard.press('Control+z');
  await p.click('[data-type=leg-s]'); await p.click('#mirror'); assert(await held()); s = (await marks())[0]; await p.mouse.click(s.x, s.y); assert.equal(await n(), had + 1); await p.keyboard.press('Control+z'); await p.click('#mirror');
  // A pod swaps the pod
  await group('Pods'); await p.click('[data-type=probe]'); s = await part(p, 'pod-s'); await p.mouse.click(s.x, s.y); assert((await list(p)).includes('probe') && !(await list(p)).includes('pod-s')); await p.keyboard.press('Control+z');
  // Dragging from the list still works in one move, and so does moving a part on the rocket
  await group('Tanks'); let a = await tile.boundingBox(); await p.mouse.move(a.x + 40, a.y + 30); await p.mouse.down(); await p.mouse.move(low.x, low.y, { steps: 6 }); await p.mouse.up(); assert.equal(await n(), had + 1); assert(!await held()); await p.keyboard.press('Control+z');
  // The card of a part on the rocket, and Add another from it
  s = await part(p, 'tank-s2'); await p.mouse.click(s.x, s.y); assert(await p.locator('#info').isVisible()); await shot('4-card'); await p.click('#again'); assert(await held() && !await p.locator('#info').isVisible()); await p.keyboard.press('Escape');
  // Keyboard: Enter adds in the usual place
  await tile.focus(); await p.keyboard.press('Enter'); assert.equal(await n(), had + 1); assert(!await held()); await p.keyboard.press('Control+z');
  // Launch and a dialog put the part back first
  await tile.click(); await p.click('#openlist'); assert(!await held()); await p.keyboard.press('Escape');
  // Stages stand as on the rocket: the first at the bottom. The up arrow fires a stage later.
  const names = () => p.locator('#stages h3').evaluateAll(l => l.map(x => parseInt(x.textContent.slice(6)))), order = await names(); assert.deepEqual(order, order.map((_, i) => order.length - i)); assert(order.length > 2);
  const first = () => p.evaluate(() => JSON.stringify(Builder.design.stages[0])), one = await first(); await p.click('[aria-label="Fire stage 1 later"]'); assert.equal(await p.evaluate(() => JSON.stringify(Builder.design.stages[1])), one); await p.click('[aria-label="Fire stage 2 earlier"]'); assert.equal(await first(), one); assert(await p.locator('[aria-label="Fire stage 1 earlier"]').isDisabled());
  await p.locator('#stages [data-stage="0"]').scrollIntoViewIfNeeded(); await shot('5-stages');
  // A finger: tap the part, tap the place
  const q = await visit({ hasTouch: true, isMobile: true, viewport: { width: 1024, height: 700 } }); had = (await list(q)).length; await q.tap('#cats [data-group=Tanks]'); await q.tap('[data-type=tank-s1]'); assert(await q.locator('#carry').isVisible()); assert(!await q.locator('#sheet').isVisible()); s = await part(q, 'engine-s'); await q.touchscreen.tap(s.x, s.y - s.h / 2); assert.equal((await list(q)).length, had + 1); assert(!await q.locator('#carry').isVisible());
  // Smaller windows and the dark theme
  for (const [w, h] of [[1000, 640], [820, 700], [420, 800]]) { const r = await visit({ viewport: { width: w, height: h }, colorScheme: 'dark' }); await r.click('#cats [data-group=Engines]'); await r.hover('[data-type=engine-s]'); if (out) await r.screenshot({ path: `${out}/p-w${w}.png` }); await r.click('[data-type=engine-s]'); if (out) await r.screenshot({ path: `${out}/p-w${w}-held.png` }); assert(await r.locator('#carry').isVisible()); }
  assert.deepEqual(bad, []); console.log('Parts are picked up and placed by hand.'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
