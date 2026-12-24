/* The time speed control: a click on a step goes to that speed, steps that are not allowed right now stay dark, and a skip shows as one. */
const { chromium } = require('../../tools/browser.js'), assert = require('assert');
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 760 } }), bad = []; p.on('pageerror', e => bad.push(e.message));
  await p.goto('file://' + __dirname + '/../dist/index.html'); await p.waitForTimeout(400);
  const lit = () => p.locator('#steps .on').count(), dark = () => p.locator('#steps button:disabled').count(), rate = () => p.textContent('#rate'), step = i => p.locator('#steps button').nth(i), width = () => p.evaluate(() => document.getElementById('time').offsetWidth);
  assert.strictEqual(await lit(), 1); const wide = await width();
  await p.evaluate(() => { const s = flight, v = s.vessel, r = 6e5; v.landed = false; s.launched = true; Object.assign(v, { x: 0, y: r, vx: Math.sqrt(Physics.planet.mu / r), vy: 0 }); s.throttle = 0; s.changed(); }); await p.waitForTimeout(200);
  assert(await dark() === 2, 'a low orbit has a limit'); await step(5).click(); await p.waitForTimeout(200); assert.strictEqual(await rate(), '100×'); assert.strictEqual(await lit(), 6); assert.strictEqual(await width(), wide, 'it changes its size');
  await p.keyboard.press(','); await p.waitForTimeout(150); assert.strictEqual(await rate(), '50×'); await p.click('#warp [data-key="."]'); await p.waitForTimeout(150); assert.strictEqual(await rate(), '100×'); await step(0).click(); await p.waitForTimeout(150); assert.strictEqual(await rate(), '1×');
  await p.evaluate(() => { flight.skipTo(flight.t + 5e5); }); await p.waitForTimeout(150); assert.strictEqual(await p.textContent('#ratename'), 'Skipping'); assert.strictEqual(await width(), wide); await step(0).click(); await p.waitForTimeout(150); assert.strictEqual(await rate(), '1×');
  await p.evaluate(() => { flight.setHold('forward'); flight.fireStage(); flight.throttle = 1; }); await p.waitForTimeout(300); assert(await dark() >= 5, 'a burn has a limit'); await p.keyboard.press('x'); await p.keyboard.press('p'); await p.waitForTimeout(200); assert.strictEqual(await rate(), 'Paused'); assert.strictEqual(await lit(), 0);
  assert.deepStrictEqual(bad, []); console.log('ok time speed'); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
