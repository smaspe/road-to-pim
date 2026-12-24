/* The way to the start screen: on every new visit, and through the space centre from the builder and from a flight, and back to the flight again.
   Run: node menu-test.js [folder for pictures]. Needs ../rocket-builder/dist. */
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert'), dist = path.join(__dirname, '../rocket-builder/dist'), out = process.argv[2];
const { chromium } = require('../tools/browser.js');
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(dist, path.basename(q.url) || 'index.html'); r.setHeader('content-type', 'text/html'); fs.existsSync(f) ? r.end(fs.readFileSync(f)) : (r.statusCode = 404, r.end()); }).listen(0);
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 1280, height: 760 } }), bad = [];
  const visit = async () => { const p = await ctx.newPage(); p.on('pageerror', e => bad.push(e.message)); await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForTimeout(500); return p; };
  let p = await visit(); const shot = n => out && p.screenshot({ path: `${out}/m-${n}.png` }), menu = () => p.locator('#career.start').isVisible(), centre = () => p.locator('#career.base').isVisible(), leave = async () => { assert(await centre()); await p.click('#career .tomain'); assert(await menu()); };
  const frame = async () => { await p.waitForSelector('#flight:not([hidden])'); return p.frames().find(x => /flight\.html/.test(x.url())); };
  assert(await menu()); assert.equal(await p.locator('[data-do=flight]').count(), 0);
  // From the builder, in the sandbox and in a career
  await p.keyboard.press('Escape'); assert(await menu(), 'Esc on a first visit'); await p.click('[data-do=sandbox]'); assert(await centre()); await p.click('[data-house=hall]'); assert.equal(await p.locator('#mode').innerText(), 'Sandbox'); await shot('1-sandbox'); await p.click('#mainmenu'); await leave();
  await p.click('[data-do=new]'); await p.click('[data-house=hall]'); await p.waitForTimeout(300); await shot('2-career'); for (const w of [1440, 1100, 1000, 800]) { await p.setViewportSize({ width: w, height: 760 }); await p.waitForTimeout(150); await shot('2-career-' + w); assert(await p.locator('#mainmenu').isVisible()); }
  // The bar at the top stays put between the builder, the tech tree, the achievements and the tutorials
  const at = async s => { const r = await p.locator(s).boundingBox(); return [r.x, r.y, r.width, r.height, r.x + r.width].map(Math.round); };
  for (const w of [1800, 1280, 1100, 1000, 820, 700]) {
    await p.setViewportSize({ width: w, height: 760 }); await p.waitForTimeout(100); const [x, y, wide, high] = await at('#mainmenu'), go = await at('#launch');
    await p.click('#career-bar button'); for (const v of ['tree', 'feats']) { await p.click(`[data-view=${v}]`); assert.deepEqual((await at('#career .tomain')).slice(0, 4), [x, y, wide, high], `Space centre moves in ${v} at ${w}`); const b = await at('#career>header .go'); assert.deepEqual([b[1], b[3], b[4]], [go[1], go[3], go[4]], `Build a rocket is not where Launch was in ${v} at ${w}`); }
    await p.click('#career .tomain'); await leave(); await p.click('[data-do=lessons]'); { const b = await at('#career .tomain'); assert.deepEqual([b[0], b[1], b[3]], [x, y, high], `Main menu moves in the tutorials at ${w}`); }
    // Esc goes back one screen, but the space centre and the main menu wait for a choice
    await p.keyboard.press('Escape'); assert(await menu(), 'Esc in the tutorials'); await p.keyboard.press('Escape'); await p.waitForTimeout(50); assert(await menu(), 'Esc closes the main menu');
    await p.click('[data-do=continue]'); await p.click('[data-house=lab]'); await p.keyboard.press('Escape'); assert(await centre(), 'Esc in the tech tree'); await p.keyboard.press('Escape'); assert(await centre(), 'Esc closes the space centre'); await p.click('[data-house=hall]'); assert.equal(await p.locator('#mode').innerText(), 'Career'); assert(await p.locator('#mode').isVisible());
  }
  await p.setViewportSize({ width: 1280, height: 760 });
  // From a flight, and back to it at the same moment
  await p.click('#launch'); let f = await frame(); await p.waitForTimeout(300); await p.keyboard.press('Space'); await p.waitForTimeout(3600);
  await p.keyboard.press('b'); await p.waitForTimeout(200); assert(await p.locator('#flight').isVisible(), 'B leaves a flight that is not paused');
  await p.keyboard.press('p'); await p.waitForTimeout(500); await shot('3-pause');
  assert(await f.locator('#builder').isVisible()); await f.click('#builder'); await p.waitForTimeout(300); assert(!await menu()); assert(await p.locator('#flight').isHidden()); await p.click('#resume'); await p.waitForTimeout(300);
  await f.click('#tomenu');
  await p.waitForTimeout(400); assert(await centre()); assert(await p.locator('#flight').isHidden()); await shot('4-centre'); const t = await f.evaluate(() => flight.t); await p.waitForTimeout(500); assert.equal(await f.evaluate(() => flight.t), t, 'the flight ran on');
  await p.click('[data-do=flight]'); await p.waitForTimeout(400); assert(await p.locator('#flight').isVisible()); assert(!await menu()); assert(await f.evaluate(() => Coach.holding), 'the pause was lost'); await p.keyboard.press('p'); await p.waitForTimeout(400); assert(await f.evaluate(() => flight.t) > t);
  // A reload stays, a new visit starts at the start screen, and both still have the flight
  await p.waitForTimeout(3200); await p.reload(); await p.waitForTimeout(500); assert(!await menu()); await p.close(); p = await visit(); assert(await menu()); await shot('5-new-visit');
  await p.click('[data-do=flight]'); f = await frame(); await p.waitForTimeout(400); assert(await f.evaluate(() => flight.launched && flight.rocket.name === 'Sparrow'));
  // Out of a tutorial it goes to the start screen, not to the list it was opened from
  await f.evaluate(() => window.toMenu()); await p.waitForTimeout(300); await leave(); await p.click('[data-do=lessons]'); await p.click('[data-lesson=landing]'); await p.waitForSelector('#flight:not([hidden])'); await p.waitForTimeout(400); await f.evaluate(() => window.toMenu()); await p.waitForSelector('#career.start'); // a busy machine takes its time
  await p.waitForTimeout(200); assert(await menu());
  await p.click('[data-do=flight]'); await p.waitForTimeout(300); assert.equal(await f.evaluate(() => flight.rocket.name), 'Sparrow');
  assert.deepEqual(bad, []); console.log('The start screen can be reached from everywhere.'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
