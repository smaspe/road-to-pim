/* Checks the parts of the page that a flight to orbit does not touch. */
const { chromium } = require('../../tools/browser.js');
const P = require('../src/physics.js'), D = require('../src/design.js'), { ascend } = require('./pilot.js');
const orbit = new P.Sim(D.fromDesign(D.wren)); ascend(orbit); const kept = { sim: orbit.save(), seen: ['space', 'orbit'], design: D.wren };
const pim = P.Sim.load(orbit.save()); pim.body = P.moon; Object.assign(pim.vessel, { x: 0, y: P.groundAt(P.moon, 0, 1, pim.t) + 60, vx: 3, vy: -6, angle: Math.PI / 2, spin: 0 }); while (pim.stage < 3) pim.fireStage(); pim.debris = []; pim.changed(); pim.maxAlt = 4e6; pim.setHold('back');
const re = P.Sim.load(orbit.save()); while (re.stage < 5) re.fireStage(); re.debris = []; Object.assign(re.vessel, { x: 0, y: 332e3, vx: 1900, vy: -350, angle: Math.PI }); re.setHold('back'); re.changed();
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 760 } }), bad = []; p.on('pageerror', e => bad.push(e.message));
  await p.addInitScript(() => { const r = requestAnimationFrame.bind(window); let c = 0; window.requestAnimationFrame = f => r(() => f(c += 40)); }); // a bit over twice real speed
  const at = async (sim, seen) => { await p.addInitScript(k => localStorage.setItem('flight-save', k), JSON.stringify({ sim: sim.save(), seen, design: D.wren })); await p.goto('file://' + __dirname + '/../dist/index.html'); await p.waitForTimeout(700); await p.keyboard.press('p'); await p.waitForTimeout(450); await p.keyboard.press('l'); await p.keyboard.press('p'); };
  const shot = n => p.screenshot({ path: `/tmp/g-${n}.png` }), key = k => p.keyboard.press(k), say = () => p.evaluate(() => document.getElementById('head').textContent + ' | ' + document.getElementById('say').textContent + ' | ' + document.getElementById('toast').textContent + ' | land ' + flight.vessel.landed + ' over ' + JSON.stringify(flight.over));
  await at(orbit, ['space', 'orbit']); await key('n'); await p.waitForTimeout(4500); console.log(await say()); await key('2'); await p.waitForTimeout(600);
  await p.evaluate(() => { flight.advance = (a => function (dt) { return a.call(this, dt); })(flight.advance); }); await key('m'); await key('z'); let n = 0; while (n++ < 250 && !(await p.evaluate(() => flight.path().some(q => q.why === 'enter')))) await p.waitForTimeout(50); await key('x'); await p.waitForTimeout(1600); await shot('transfer'); console.log(await say());
  await key('n'); await p.waitForTimeout(6000); await shot('pim-arrive'); console.log(await say());
  await at(pim, ['space', 'orbit', 'pim']); await p.waitForTimeout(4500); await shot('pim-near'); await p.waitForTimeout(5000); await shot('pim-land'); console.log(await say());
  await at(re, ['space', 'orbit']); await key('.'); await key('.'); await p.waitForTimeout(6000); await shot('reentry'); console.log(await say()); await key('.'); await key('.'); n = 0; while (n++ < 200 && !(await p.evaluate(() => flight.vessel.parts.some(q => q.open > 0.5) || flight.over))) { await p.waitForTimeout(400); if (await p.evaluate(() => flight.warp < 2)) { await key('.'); await key('.'); } } await shot('chute'); await p.waitForTimeout(3000); console.log(await say());
  await key('r'); await p.waitForTimeout(400); await shot('ask'); await p.keyboard.press('Escape'); await p.click('#rockets'); await p.waitForTimeout(300); await p.fill('#paste', '{"a":1}'); await p.click('#flypaste'); await shot('hangar'); console.log('paste error:', await p.textContent('#wrong'));
  await p.click('#ready button:nth-child(3)'); await p.waitForTimeout(300); await key('Space'); await p.waitForTimeout(2500); await shot('boosters'); await key('.'); await key('.'); await p.waitForTimeout(5000); console.log(await say()); await key('Space'); await p.waitForTimeout(600); await shot('boosters-off');
  await key('x'); n = 0; while (n++ < 60 && !(await p.evaluate(() => flight.over || flight.vessel.landed))) { await p.waitForTimeout(300); await p.evaluate(() => flight.setWarp(2)); } await p.waitForTimeout(300); await shot('crash'); console.log(await say());
  await p.setViewportSize({ width: 720, height: 700 }); await p.waitForTimeout(200); await key('r'); await p.waitForTimeout(500); await shot('narrow');
  await p.setViewportSize({ width: 390, height: 780 }); await p.waitForTimeout(400); await shot('phone');
  console.log('page errors', bad); await b.close();
})();
