// node orbit-test.js [folder for pictures]: a career with four steps unlocked. Tries Kestrel, flies it to orbit with real keys and the on-screen guide, and crashes one.
const { chromium } = require('../tools/browser.js'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const shots = process.argv[2] || '/tmp', dist = path.join(process.env.GAME_ROOT || path.join(__dirname, '..'), 'rocket-builder/dist'), C = require('./career-core.js');
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(dist, path.basename(q.url) || 'index.html'); r.setHeader('content-type', 'text/html'); fs.existsSync(f) ? r.end(fs.readFileSync(f)) : (r.statusCode = 404, r.end()); }).listen(0);
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 760 } }), bad = [];
  p.on('pageerror', e => bad.push(e.message));
  const state = ['liftoff', 'air5', 'back5', 'air20', 'space', 'drop', 'spacecrew', 'far'].reduce(C.earn, C.create('t')); state.unlocked.push('staging', 'tanks', 'vacuum');
  await p.addInitScript(s => { if (!localStorage['rocket-career:mode']) { localStorage['rocket-career:state'] = s; localStorage['rocket-career:mode'] = '"career"'; sessionStorage['rocket-career:here'] = 1; } }, JSON.stringify(state));
  const shot = n => p.screenshot({ path: `${shots}/${n}.png` }), key = k => p.keyboard.press(k);
  await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForTimeout(400);
  await p.click('#career-bar button'); await p.waitForTimeout(200); await shot('d1-tree'); await p.click('[data-try=vacuum]'); await p.waitForTimeout(300); await shot('d2-kestrel');
  await p.click('#launch'); await p.waitForSelector('#flight:not([hidden])'); const f = p.frames().find(x => /flight\.html/.test(x.url())); await p.waitForTimeout(300);
  const look = () => f.evaluate(() => { const s = window.flight, o = s.vessel.landed || s.over ? null : s.path()[0].orbit; return { alt: s.alt, lean: (s.up - s.vessel.angle) * 57.2958, want: s.tip?.lean, burn: s.burning(), orbit: s.inOrbit, over: s.over, head: document.getElementById('head').textContent }; });
  const run = n => f.evaluate(n => { for (let i = 0; i < n * 60; i++) window.flight.advance(1 / 60); }, n);
  await key('Space'); let s, held = false;
  for (let n = 0; n < 1500; n++) {
    s = await look(); if (s.over || s.orbit) break;
    if (s.head === 'Out of fuel') { await key('Space'); await f.waitForFunction(() => document.getElementById('head').textContent !== 'Out of fuel', null, { timeout: 5000 }); continue; } // a second Space would drop the next stage too
    if (s.head.startsWith('Climb')) { const go = s.lean < s.want - 1; if (go !== held) { await (go ? p.keyboard.down('d') : p.keyboard.up('d')); held = go; } await p.waitForTimeout(20); await run(0.15); continue; }
    if (held) { await p.keyboard.up('d'); held = false; }
    if (s.head === 'High enough' && s.burn) { await key('x'); await key('2'); }
    if (s.head.startsWith('Coast')) { await key('n'); await p.waitForTimeout(100); await f.waitForFunction(() => window.flight.warpTo === null, null, { timeout: 15000 }); } // burning before the skip is over can miss the orbit
    if (s.head.startsWith('Round') && !s.burn) { await key('2'); await run(3); await key('z'); }
    await run(0.3); await p.waitForTimeout(20);
  }
  await key('x'); await p.waitForTimeout(700); await shot('d3-orbit'); s = await look(); assert(s.orbit && !s.over, 'no orbit: ' + JSON.stringify(s));
  assert.match(await f.locator('#prize').innerText(), /First orbit/);
  // Straight down into the ground: the crash screen has to work beside the goals.
  await f.evaluate(() => { const v = window.flight.vessel, k = 300200 / Math.hypot(v.x, v.y); v.x *= k; v.y *= k; v.vx = -v.x / 1000; v.vy = -v.y / 1000; window.flight.changed(); });
  await p.waitForTimeout(1500); await shot('d4-crash'); assert((await look()).over);
  await p.evaluate(() => { document.getElementById('toast').hidden = true; }); await f.getByText('Unlock new parts', { exact: true }).last().click(); await p.waitForSelector('#tree'); await shot('d5-back');
  assert.match(await p.locator('.purse').innerText(), /22/);
  await p.click('[data-view=feats]'); await p.waitForTimeout(100); await shot('d6-feats');
  assert.deepEqual(bad, []); console.log('Kestrel reached orbit by hand and the career kept the reward.');
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
