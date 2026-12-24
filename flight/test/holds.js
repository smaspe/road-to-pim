/* The autopilot buttons: pointing at one shows its words and changes nothing about the flight; choosing one shows them for a moment. */
const { chromium } = require('../../tools/browser.js'), assert = require('assert');
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 760 } }), bad = []; p.on('pageerror', e => bad.push(e.message));
  await p.goto('file://' + __dirname + '/../dist/index.html'); await p.waitForTimeout(400);
  assert(!await p.isVisible('#holdtip')); assert.match(await p.textContent('#place'), /Space Centre/);
  await p.evaluate(() => { const s = flight, v = s.vessel; while (s.stage < 3) s.fireStage(); s.debris = []; s.launched = true; v.landed = false; s.throttle = 0; Object.assign(v, { x: 0, y: 36e4, vx: 1660, vy: 0, angle: 1 }); s.changed(); s.setHold('steady'); });
  await p.waitForTimeout(4500); assert(!await p.isVisible('#holdtip'), 'the words stay up');
  const now = () => p.evaluate(() => ({ hold: flight.hold, angle: flight.vessel.angle, want: flight.holdAngle }));
  for (const id of ['off', 'steady', 'forward', 'back', 'up']) {
    const was = await now(); await p.hover('#hold-' + id); await p.waitForTimeout(250); assert(await p.isVisible('#holdtip')); console.log((await p.textContent('#holdtip b')).padEnd(10), await p.textContent('#holdtip span'));
    const is = await now(); assert.strictEqual(is.hold, was.hold); assert.strictEqual(is.want, was.want); assert(Math.abs(is.angle - was.angle) < 0.01, 'the ship turned');
  }
  await p.mouse.move(600, 200); await p.waitForTimeout(200); assert(!await p.isVisible('#holdtip')); await p.keyboard.press('3'); await p.waitForTimeout(250); assert.match(await p.textContent('#holdtip'), /Backward/); assert(await p.isVisible('#holdtip')); await p.waitForTimeout(4200); assert(!await p.isVisible('#holdtip'));
  assert.deepStrictEqual(bad, []); console.log('ok autopilot buttons'); await b.close();
})();
