/* A one-stage rocket in the page: the hints must never throw the parachute out on the climb, and the stage list must name it. */
const { chromium } = require('../../tools/browser.js'), assert = require('assert');
const small = { format: 'rocket-design', version: 1, name: 'Hop', parts: [{ id: 'a', type: 'pod-s' }, { id: 'c', type: 'chute-s', parent: 'a', attach: 'top' }, { id: 't', type: 'tank-s1', parent: 'a', attach: 'bottom' }, { id: 'e', type: 'engine-s', parent: 't', attach: 'bottom' }], stages: [['e'], ['c']] };
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 760 } }), bad = []; p.on('pageerror', e => bad.push(e.message));
  await p.addInitScript(() => { const r = requestAnimationFrame.bind(window); let c = 0; window.requestAnimationFrame = f => r(() => f(c += 90)); });
  await p.goto('file://' + __dirname + '/../dist/index.html'); await p.waitForTimeout(400); await p.evaluate(d => startFlight(d), small); await p.waitForTimeout(400);
  assert.match(await p.textContent('#stages'), /Parachute/); await p.keyboard.press('Space'); await p.waitForTimeout(500); await p.keyboard.press('.'); await p.keyboard.press('.');
  let last = '', t0 = Date.now();
  while (Date.now() - t0 < 45e3) {
    const g = await p.evaluate(() => ({ head: document.getElementById('head').textContent, say: document.getElementById('say').textContent, up: flight.climbRate > 0, landed: flight.vessel.landed, over: flight.over, alt: flight.alt | 0, armed: flight.vessel.parts.some(q => q.armed), rows: document.getElementById('stages').textContent, warp: flight.warp }));
    if (g.head !== last) { last = g.head; console.log(g.alt, 'm |', g.head, '|', g.say, '|', g.rows); }
    if (/^Press Space/.test(g.say) && !g.armed && g.alt > 5) { assert(!g.up, 'told to open the parachute while climbing'); await p.keyboard.press('Space'); }
    assert(!/0 m\/s.*0 m\/s/.test(g.rows.replace(/[1-9][\d,]* m\/s/g, '')), 'empty row');
    if (g.over || (g.landed && g.armed)) break; if (g.warp < 2) await p.keyboard.press('.'); await p.waitForTimeout(80);
  }
  const end = await p.evaluate(() => ({ over: flight.over, landed: flight.vessel.landed, parts: flight.vessel.parts.length })); console.log(JSON.stringify(end)); assert(end.landed && !end.over); 
  await p.setViewportSize({ width: 400, height: 780 }); await p.waitForTimeout(400); await p.screenshot({ path: '/tmp/s-phone.png' });
  assert.deepStrictEqual(bad, []); console.log('ok small rocket'); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
