/* The stage list says what the parachute is doing, on the first career rocket: Sparrow, with one small engine and a parachute. */
const { chromium } = require('../../tools/browser.js'), Career = require('../../career/career-core.js'), assert = require('assert'), shots = process.argv[2]; // a folder for pictures
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 760 } }), bad = []; p.on('pageerror', e => bad.push(e.message));
  await p.goto('file://' + __dirname + '/../dist/index.html'); await p.waitForTimeout(400); await p.evaluate(d => startFlight(d), Career.example('start').design); await p.waitForTimeout(300);
  let n = 0; const look = async want => {
    await p.waitForTimeout(350); if (shots) await p.screenshot({ path: `${shots}/chute-${++n}.png` });
    const card = p.locator('#chutecard'), there = await card.count(), text = there ? (await card.locator('small').textContent()) + ': ' + (await card.locator('p').textContent()) : 'no card';
    const fits = !there || await card.evaluate(li => [...li.querySelectorAll('small,p')].every(e => e.scrollHeight <= e.clientHeight + 1 && e.scrollWidth <= e.clientWidth)), engine = await p.locator('#stages .used small, #stages .now:not(#chutecard) small').allTextContents();
    console.log('  ', await p.evaluate(() => `${Math.round(flight.above)} m, ${Math.round(flight.speed)} m/s`), '|', text, '|', engine.join()); assert.match(text, want); assert(fits, 'the words do not fit'); return [there ? await card.evaluate(e => e.offsetHeight) : 0, engine.join()];
  };
  const until = test => p.evaluate(`{ const t = ${test}; let n = 0; while (!t(flight) && !flight.over && n++ < 2e5) flight.advance(1 / 60); if (n >= 2e5) throw new Error('never happened'); }`);
  assert.strictEqual((await look(/no card/))[1], '');
  await p.keyboard.press(' '); assert.strictEqual((await look(/no card/))[1], 'Burning now');
  await until('s => s.vessel.engines().length === 0'); assert.strictEqual((await look(/no card/))[1], 'Fuel used up');
  await p.evaluate(() => { const v = flight.vessel, k = Math.hypot(v.x, v.y), f = (3e5 + 20e3) / k; v.x *= f; v.y *= f; v.vx = v.x / k * 450 / f; v.vy = v.y / k * 450 / f; flight.changed(); }); // as a stronger rocket would be: high and fast
  await p.keyboard.press(' '); const [tall] = await look(/armed: Opens by itself below \d+ km and 320 m\/s/); await until('s => s.climbRate < 200 && s.climbRate > -200'); await look(/armed: Opens by itself below \d+ km\./);
  const limit = +(await p.textContent('#chutecard p')).match(/(\d+) km/)[1];
  await p.evaluate(() => { const seen = window.states = [], go = flight.advance; flight.advance = function (dt) { go.call(this, dt); const c = Physics.chutes(this); if (c && c.state !== seen[seen.length - 1]) seen.push(c.state); }; });
  await until('s => s.climbRate < 0 && s.vessel.parts.some(p => p.open > 0)'); assert(await p.evaluate(() => flight.alt / 1000) <= limit + 1, 'it opened higher than it said'); assert.strictEqual((await look(/opening/))[0], tall, 'the card changes its height');
  await until('s => Physics.chutes(s).state === "part"'); await look(/partly open/); await until('s => s.above < 1000 && Physics.chutes(s).state === "opening"'); await look(/opening/);
  await until('s => Physics.chutes(s).state === "open"'); await look(/Parachute open/); await until('s => s.vessel.touching'); await p.waitForTimeout(500); await look(/Parachute down/); await until('s => s.vessel.landed'); await look(/Parachute down/);
  const out = () => p.evaluate(() => Chutes.down(flight.vessel) || Chutes.lying()), icon = () => p.evaluate(() => document.querySelector('#chutecard img').src === Art.url('icon-chute-packed'));
  assert(await out()); assert(!await icon(), 'the small picture is folded too early'); await p.waitForFunction(() => !Chutes.lying(), null, { timeout: 20000 }); assert(await p.evaluate(() => document.getElementById('home').hidden), 'the card after a landing hides the folding'); await p.waitForSelector('#home:not([hidden])', { timeout: 5000 }); await look(/folded/); assert(!await out(), 'cloth still lies there'); assert(await icon(), 'the small picture is not folded'); assert.deepStrictEqual(await p.evaluate(() => states), ['waits', 'opening', 'part', 'opening', 'open', 'folded'], 'it goes back and forth');
  // the next fall: it opens again, comes down again and is folded again
  await p.evaluate(() => { const v = flight.vessel, f = 1 + 900 / Math.hypot(v.x, v.y); v.x *= f; v.y *= f; v.landed = v.touching = false; flight.changed(); }); await until('s => s.vessel.parts.some(p => p.open > 0.3)'); await look(/opening|partly/); await until('s => s.vessel.touching || s.over');
  await p.waitForTimeout(500); await look(/Parachute down/); await until('s => s.vessel.landed'); await p.waitForFunction(() => !Chutes.lying(), null, { timeout: 20000 }); await look(/folded/); assert(await icon());
  await p.evaluate(() => { flight.body = Physics.bodies.pim; flight.changed(); }); const none = await p.evaluate(() => { flight.vessel.parts.forEach(p => { p.folded = false; }); return Physics.chutes(flight); }); assert(none.airless);
  assert.deepStrictEqual(bad, []); console.log('ok parachute card'); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
