// node browser-test.js: builds a rocket with the mouse, launches it, flies to orbit with real
// key presses by following the on-screen guide, and comes back to the builder.
const { chromium } = require('../tools/browser.js'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const shots = process.argv[2] || '/tmp';
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(__dirname, 'dist', path.basename(q.url) || 'index.html'); fs.existsSync(f) ? (r.setHeader('content-type', 'text/html'), r.end(fs.readFileSync(f))) : (r.statusCode = 404, r.end()); }).listen(0);
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 760 } }), bad = [];
  p.on('pageerror', e => bad.push(e.message));
  await p.addInitScript(() => { try { localStorage['rocket-career:mode'] ??= '"sandbox"'; sessionStorage['rocket-career:here'] = 1; } catch {} }); // skip career's start screen
  await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForTimeout(500);
  await p.click('#new'); await p.click('#launch'); assert.match(await p.locator('#toast').innerText(), /engine/);
  const open = (p, t) => p.evaluate(t => { document.querySelector(`#cats [data-group="${document.querySelector(`[data-type="${t}"]`).parentNode.dataset.tiles}"]`).click(); const s = document.querySelector(`[data-type="${t}"]`); if (s.hidden) document.querySelector('#widths [aria-pressed=false]').click(); }, t);
  for (const t of ['chute-s', 'decoupler-s', 'tank-s2', 'engine-s-vac', 'decoupler-s', 'tank-s4', 'tank-s4', 'engine-s', 'fin-s']) {
    const tile = p.locator(`#bin [data-type="${t}"]`); await open(p, t); await tile.scrollIntoViewIfNeeded();
    if (t === 'chute-s' || t === 'fin-s') { await tile.focus(); await p.keyboard.press('Enter'); continue; } // the way without a mouse
    const a = await tile.boundingBox(), all = p.locator('#world .part'), boxes = await all.evaluateAll(els => els.map(e => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.bottom }; }));
    const low = boxes.sort((m, n) => n.y - m.y)[0];
    await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await p.mouse.down(); await p.mouse.move(low.x, low.y + 10, { steps: 6 }); await p.mouse.up();
  }
  assert.equal(await p.locator('#world .part').count(), 11);
  await p.fill('#name', 'Hand built');
  await p.click('#launch'); await p.waitForSelector('#flight:not([hidden])', { timeout: 15000 });
  const f = p.frames().find(x => /flight\.html/.test(x.url()));
  assert.equal(await f.evaluate(() => window.flight.rocket.name), 'Hand built');
  const state = () => f.evaluate(() => { const s = window.flight, o = s.vessel.landed || s.over ? null : s.path()[0].orbit; return { t: s.t, alt: s.alt, lean: (s.up - s.vessel.angle) * 57.2958, want: s.tip?.lean, peri: o && o.peri - 3e5, apo: o && o.apo - 3e5, burn: s.burning(), orbit: s.inOrbit, over: s.over, head: document.getElementById('head').textContent }; });
  const key = k => p.keyboard.press(k);
  await p.waitForTimeout(600); await p.screenshot({ path: shots + '/pad.png' });
  await key('Space'); await p.waitForTimeout(1500);
  // Leave in mid-flight: time must stand still, and Resume must bring it back.
  await key('p'); await p.waitForTimeout(150); await key('b'); await p.waitForSelector('#resume:not([hidden])'); const t0 = (await state()).t; await p.waitForTimeout(1200); assert((await state()).t - t0 < 0.2, 'the flight ran on while hidden');
  assert.equal(await p.locator('#world .part').count(), 11); await p.click('#resume'); await p.waitForTimeout(400); assert(await f.locator('#card').isVisible(), 'the pause was lost'); await key('p'); await p.waitForTimeout(500); assert((await state()).t > t0);
  await key('.'); await key('.');
  let s, held = false;
  for (let n = 0; n < 4000; n++) {
    s = await state(); if (s.over || s.orbit) break;
    if (s.head === 'Out of fuel') { await p.keyboard.up('d'); held = false; await key('Space'); await p.waitForTimeout(250); await key('.'); await key('.'); continue; }
    if (s.head.startsWith('Climb')) { const go = s.lean < s.want - 1; if (go !== held) { await (go ? p.keyboard.down('d') : p.keyboard.up('d')); held = go; } }
    else if (held) { await p.keyboard.up('d'); held = false; }
    if (s.head === 'High enough' && s.burn) { await key('x'); await key('2'); }
    if (s.head.startsWith('Coast')) { await key('n'); await p.waitForTimeout(1200); }
    if (s.head.startsWith('Round') && !s.burn) { await key('2'); await p.waitForTimeout(3000); await key('z'); await p.waitForTimeout(400); }
    await p.waitForTimeout(40);
  }
  await key('x'); await p.waitForTimeout(500); s = await state(); console.log(JSON.stringify(s));
  assert(s.orbit && !s.over, 'no orbit'); await p.screenshot({ path: shots + '/orbit.png' });
  await p.keyboard.press('p'); await p.waitForTimeout(500); await f.click('#builder'); await p.waitForTimeout(300);
  assert.equal(await p.inputValue('#name'), 'Hand built'); await p.screenshot({ path: shots + '/back.png' });
  // Launching again starts from the pad.
  await p.click('#launch'); await p.waitForSelector('#flight:not([hidden])'); for (let i = 0; i < 40 && (await state()).head !== 'Ready to launch'; i++) await p.waitForTimeout(100); assert.equal((await state()).head, 'Ready to launch');
  assert.deepEqual(bad, []); console.log('Built, launched, reached orbit and came back.');
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
