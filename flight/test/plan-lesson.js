// node test/plan-lesson.js [folder for pictures]: the tutorial about planning burns, in real time and with a real mouse: clicking the orbit, the card, and dragging the mark.
const { chromium } = require('../../tools/browser.js'), assert = require('assert'), dir = process.argv[2];
(async () => {
  const b = await chromium.launch();
  for (const [w, h] of [[1280, 760], [1000, 640], [700, 800]]) {
    const p = await b.newPage({ viewport: { width: w, height: h } }), bad = []; p.on('pageerror', e => bad.push(e.message)); p.setDefaultTimeout(8000); let n = 0;
    const wait = ms => p.waitForTimeout(ms), shot = async () => { if (dir) await p.screenshot({ path: `${dir}/${w}-${++n}.png` }); }, head = t => p.waitForFunction(t => Coach.card && Coach.card.head === t, t).then(() => wait(600)), spot = a => p.evaluate(a => { const o = flight.path()[0].orbit; return MapView.spot(o.state(flight.t + o.period * a)); }, a);
    await p.goto('file://' + __dirname + '/../dist/index.html'); await wait(400); await p.evaluate(() => Coach.start('plan')); await head('Your own mark'); await wait(1500); await shot(); await p.keyboard.press('Enter'); await wait(300);
    // The card of the burn and the hint button must not lie on each other
    let free = null; for (const a of [0.2, 0.3, 0.4, 0.6, 0.7, 0.8]) { const [x, y] = await spot(a); if (await p.evaluate(([x, y]) => document.elementFromPoint(x, y)?.id === 'view', [x, y])) { free = [x, y]; break; } } assert(free, 'nowhere on the orbit to click'); await p.mouse.move(...free); await wait(150); await shot(); await p.mouse.click(...free);
    await head('See it before you fly it'); await shot(); await p.keyboard.press('2'); await wait(500); await p.keyboard.press('Enter'); await wait(400); await shot();
    const apart = await p.evaluate(() => { const a = document.getElementById('plan').getBoundingClientRect(), b = document.getElementById('hint').getBoundingClientRect(); return a.bottom <= b.top || b.bottom <= a.top || a.right <= b.left; }); assert(apart, 'the card lies on the hint button');
    await p.click('#at-apo'); await p.fill('#dv-ahead', '130'); await head('Now for real'); await shot(); await p.keyboard.press('Enter'); await wait(400); await p.keyboard.press('b'); await wait(300); await p.keyboard.press('n');
    await p.waitForFunction(() => Coach.card && Coach.card.head === 'Draw a way to Pim', null, { timeout: 90000 }); await wait(1500); await shot(); await p.keyboard.press('Enter'); await wait(500);
    free = null; for (const a of [0.15, 0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.85]) { const [x, y] = await spot(a); if (await p.evaluate(([x, y]) => document.elementFromPoint(x, y)?.id === 'view', [x, y])) { free = a; break; } } assert(free !== null, 'nowhere on the orbit to click');
    await p.mouse.click(...await spot(free)); await wait(400); await p.fill('#dv-ahead', '390'); await p.keyboard.press('Enter'); await wait(1500); await shot();
    // Drag it round until the path meets Pim
    let done = false; const from = await p.evaluate(() => MapView.spot(flight.path()[0].orbit.state(flight.myBurn.at))); await p.mouse.move(...from); await p.mouse.down();
    for (let a = free; a < free + 1.05 && !done; a += 0.012) { await p.mouse.move(...await spot(a % 1)); await wait(60); done = await p.evaluate(() => !Coach.goal); } await p.mouse.up(); assert(done, 'no place on the orbit leads to Pim');
    await head('Well done: Plan your own burns'); await shot(); assert.deepEqual(bad, []); console.log('ok', w, h); await p.close();
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
