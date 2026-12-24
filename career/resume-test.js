// node resume-test.js: a flight that is picked up again pays only into the career it belongs to.
const { chromium } = require('../tools/browser.js'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const dist = path.join(process.env.GAME_ROOT || path.join(__dirname, '..'), 'rocket-builder/dist');
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(dist, path.basename(q.url) || 'index.html'); r.setHeader('content-type', 'text/html'); fs.existsSync(f) ? r.end(fs.readFileSync(f)) : (r.statusCode = 404, r.end()); }).listen(0), b = await chromium.launch(), bad = [];
  const play = async (name, first, change, pays) => {
    const p = await (await b.newContext({ viewport: { width: 1280, height: 760 } })).newPage(); p.on('pageerror', e => bad.push(name + ': ' + e.message));
    const frame = async () => { await p.waitForSelector('#flight:not([hidden])'); return p.frames().find(x => /flight\.html/.test(x.url())); };
    const earned = () => p.evaluate(() => JSON.parse(localStorage['rocket-career:state'] || '{"earned":[]}').earned);
    await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForTimeout(300); await p.click(`[data-do=${first}]`); await p.click('[data-house=hall]');
    if (first === 'sandbox') await p.evaluate(() => Builder.open(Career.example('start').design));
    await p.click('#launch'); await (await frame()).waitForFunction(() => window.flight); await p.waitForTimeout(300); await p.keyboard.press('Space'); await p.waitForTimeout(3800); // long enough to be saved
    if (first === 'new') { for (let i = 0; i < 60 && !(await earned()).length; i++) await p.waitForTimeout(100); assert.deepEqual(await earned(), ['liftoff'], name); } // a busy machine flies slower than the clock
    await change(p); const before = await earned();
    await p.click('#resume'); const f = await frame(); await p.waitForTimeout(400); if (await f.locator('#card').isVisible()) await p.keyboard.press('p');
    for (let i = 0; i < 20 && await f.locator('#goals').isVisible() !== pays; i++) await p.waitForTimeout(100); // five pages at once are slow to draw
    assert.equal(await f.locator('#goals').isVisible(), pays, name + ': goals');
    await f.evaluate(() => { for (let i = 0; i < 3000 && window.flight.alt < 5500; i++) window.flight.advance(1 / 60); }); await p.waitForTimeout(300);
    assert.equal((await earned()).includes('air5') && !before.includes('air5'), pays, name + ': reward'); if (!pays) assert.deepEqual(await earned(), before);
  };
  const reload = async p => { await p.reload(); await p.waitForTimeout(400); }, menu = async (p, go) => { await p.click('#mainmenu'); await p.click('#career [data-do=menu]'); await p.click(`[data-do=${go}]`); if (go === 'restart') await p.click('#career-box .main'); await p.click('[data-house=hall]'); };
  await Promise.all([
    play('career, reloaded', 'new', reload, true),
    play('career, then sandbox', 'new', async p => { await reload(p); await menu(p, 'sandbox'); }, false),
    play('career, then sandbox without a reload', 'new', async p => { await p.keyboard.press('p'); await p.waitForTimeout(150); await p.keyboard.press('b'); await menu(p, 'sandbox'); }, false),
    play('career, then a new career', 'new', async p => { await reload(p); await menu(p, 'restart'); }, false),
    play('sandbox, then career', 'sandbox', async p => { await reload(p); await menu(p, 'new'); }, false)
  ]);
  assert.deepEqual(bad, []); console.log('A flight picked up again pays only into its own career.'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
