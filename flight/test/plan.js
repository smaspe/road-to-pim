/* The card for a planned burn and its marks on the map, by mouse and keys as a player would. */
const { chromium } = require('../../tools/browser.js'), assert = require('assert');
const ORBIT = `(() => { startFlight(Design.wren); const s = flight, v = s.vessel; v.landed = false; v.flew = true; s.launched = true; while (s.stage < 3) s.fireStage(); s.debris = []; const r = 4e5; Object.assign(v, { x: 0, y: r, vx: Math.sqrt(Physics.planet.mu / r), vy: 0, angle: 0 }); s.setHold('forward'); s.throttle = 0; s.maxAlt = 4e5; s.changed(); })()`;
(async () => {
  const b = await chromium.launch();
  for (const [w, h] of [[1280, 760], [1000, 640]]) {
    const p = await b.newPage({ viewport: { width: w, height: h } }), bad = []; p.on('pageerror', e => bad.push(e.message)); p.setDefaultTimeout(5000);
    await p.goto('file://' + __dirname + '/../dist/index.html'); await p.waitForTimeout(400); const wait = ms => p.waitForTimeout(ms), plan = () => p.evaluate(() => flight.myBurn && { ...flight.myBurn, t: flight.t }), text = id => p.textContent('#' + id);
    await p.keyboard.press('b'); await wait(150); assert(!await p.isVisible('#plan')); assert.match(await text('toast'), /once you are flying/);
    await p.evaluate(ORBIT); await wait(300);
    // From right here, by keys
    await p.keyboard.press('b'); await wait(200); assert(await p.isVisible('#plan')); assert.match(await text('planapo'), /158\.\d km/); assert.strictEqual((await plan()).at, null);
    await p.click('#row-ahead [data-by="1"]'); await wait(200); assert.strictEqual((await plan()).ahead, 55); await p.click('#row-ahead [data-by="-1"]'); await p.click('#way-ahead'); await wait(200); assert.strictEqual((await plan()).ahead, -50); assert.strictEqual(await text('way-ahead'), 'Backward'); assert.match(await text('planperi'), /50\.\d km/);
    await p.fill('#dv-ahead', '30'); await wait(100); assert.strictEqual((await plan()).ahead, -30, 'a typed number keeps its direction'); await p.fill('#dv-ahead', ''); await wait(100); await p.fill('#dv-ahead', '12.5'); await p.keyboard.press('Enter'); await wait(200); assert.strictEqual((await plan()).ahead, -12.5); assert.strictEqual(await p.inputValue('#dv-ahead'), '12.5');
    await p.click('#way-ahead'); await p.hover('#row-out'); await p.mouse.wheel(0, 100); await wait(150); assert.strictEqual((await plan()).out, -1); assert.strictEqual(await text('way-out'), 'Inward'); await p.mouse.wheel(0, -100); await wait(150);
    await p.fill('#dv-ahead', '9000'); await wait(200); assert.match(await text('plancost'), /Only .* of fuel left/); await p.fill('#dv-ahead', '20'); await p.keyboard.press('Enter');
    const before = await p.evaluate(() => flight.stages().reduce((n, f) => n + f.dv, 0)); await p.keyboard.press('b'); await wait(400); assert((await plan()).auto); assert(await p.isDisabled('#dv-ahead'));
    await p.waitForFunction(() => !flight.myBurn, null, { timeout: 20000 }); await wait(200); const used = before - await p.evaluate(() => flight.stages().reduce((n, f) => n + f.dv, 0)); assert(Math.abs(used - 20) < 0.3, used); assert(!await p.isVisible('#plan')); assert.match(await text('toast'), /Burn done: 20 m\/s/); console.log('ok', w, 'burned', used.toFixed(2), 'm/s of 20');
    // On the map: click the path, drag the mark, let the ship fly it
    await p.evaluate(ORBIT); await p.keyboard.press('m'); await wait(1800);
    const at = async a => p.evaluate(a => { const o = flight.path()[0].orbit, s = o.state(flight.t + o.period * a); return MapView.spot(s); }, a), from = await at(0.4), to = await at(0.55);
    await p.mouse.move(...from); await wait(100); assert.strictEqual(await p.evaluate(() => document.getElementById('view').style.cursor), 'pointer'); await p.mouse.click(...from); await wait(300); let q = await plan(); const T = await p.evaluate(() => flight.path()[0].orbit.period); assert(q && Math.abs(q.at - q.t - 0.4 * T) < 0.02 * T, 'mark at ' + (q && (q.at - q.t) / T));
    await wait(1200); const mark = await at((q.at - (await plan()).t) / T), end = await at(0.55); await p.mouse.move(...mark); await p.mouse.down(); await p.mouse.move((mark[0] + end[0]) / 2, (mark[1] + end[1]) / 2, { steps: 4 }); await p.mouse.move(...end, { steps: 4 }); await p.mouse.up(); await wait(200); q = await plan(); assert(Math.abs(q.at - q.t - 0.55 * T) < 0.03 * T, 'dragged to ' + (q.at - q.t) / T); console.log('ok', w, 'placed and dragged');
    await p.keyboard.press('b'); await wait(200); await p.keyboard.press('n'); await p.waitForFunction(() => flight.warpTo === null && flight.t > flight.myBurn.at - 40, null, { timeout: 20000 }); const want = await p.evaluate(() => PlanView.seen.path[0].orbit.apo); await p.waitForFunction(() => !flight.myBurn, null, { timeout: 40000 }); const got = await p.evaluate(() => flight.path()[0].orbit.apo); assert(Math.abs(want - got) < 3000, want - got); console.log('ok', w, 'flown to', ((got - 3e5) / 1e3).toFixed(1), 'km, foretold', ((want - 3e5) / 1e3).toFixed(1));
    // The guide's own mark can be taken over
    await p.evaluate(ORBIT); await p.keyboard.press('m'); await wait(1800); const g = await p.evaluate(() => { const s = flight.path()[0].orbit.state(flight.tip.burn.at); return [MapView.spot(s), flight.tip.burn]; }); await p.mouse.click(...g[0]); await wait(300); q = await plan(); assert(Math.abs(q.ahead - g[1].ahead) < 0.1 && Math.abs(q.at - g[1].at) < 1); assert.match(await text('planleads'), /Pim/); assert.match(await text('head'), /own burn/);
    await p.click('#planoff'); await wait(200); assert.strictEqual(await plan(), null); assert.match(await text('head'), /Pim/); console.log('ok', w, 'guide’s mark taken over and given back');
    assert.deepStrictEqual(bad, []); await p.close();
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
