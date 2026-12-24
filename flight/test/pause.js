// node test/pause.js [folder for pictures]: the pause and what waits on it: save, load, where to go and restart, by click and by key.
const { chromium } = require('../../tools/browser.js'), assert = require('assert'), dir = process.argv[2];
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: +process.env.WIDE || 1280, height: +process.env.HIGH || 760 } }), bad = []; p.on('pageerror', e => bad.push(e.message));
  const key = async k => { await p.keyboard.press(k); await p.waitForTimeout(450); }, shot = async n => { if (dir) await p.screenshot({ path: `${dir}/pause-${n}.png` }); }, see = id => p.locator('#' + id).isVisible(), t = () => p.evaluate(() => flight.t), card = () => p.evaluate(() => !!Coach.card), foot = () => p.locator('#cardfoot').innerText(), tall = () => p.evaluate(() => document.getElementById('card').offsetHeight);
  const stands = async why => { const a = await t(); await p.waitForTimeout(250); assert.equal(await t(), a, 'time runs ' + why); };
  await p.goto('file://' + __dirname + '/../dist/index.html'); await p.waitForTimeout(400);
  // On the pad the choice of a world is in plain sight, and the list closes back to the pad
  assert(await see('goal')); await shot('1-pad'); await p.click('#goal'); await p.waitForTimeout(200); await shot('2-worlds'); await p.click('#trip-rusk'); assert(await see('trips'), 'the list closed before a region was chosen'); await p.click('#tripsdone'); await p.waitForTimeout(150);
  assert.equal(await p.evaluate(() => flight.goal), 'rusk'); assert(!await card()); await key('Space'); await p.waitForTimeout(1500); assert(await t() > 1, 'time stands still after the list'); assert(!await see('goal')); assert(!await see('trips'));
  // Everything on the pause, by click. Time stands all the while
  await p.click('#pausekey'); await p.waitForTimeout(450); assert(await card()); assert(await p.locator('#pauseload').isDisabled()); assert(!await see('still')); assert.match(await p.locator('#card').innerText(), /^Paused\s+Sandbox flight: Wren\s+Climbing from Loam/); assert.match(await foot(), /look around/); const high = await tall(); await shot('3-pause');
  await p.click('#pausesave'); const at = await t(); await stands('after saving'); assert.match(await foot(), /Flight saved/); assert.equal(await tall(), high, 'the card changes its size when it tells of a save'); await shot('4-saved'); assert(await p.locator('#pauseload').isEnabled());
  await p.click('#pausegoal'); await p.waitForTimeout(200); await shot('5-worlds'); await stands('under the list'); await p.click('#trip-pim'); await p.click('#region-any'); await p.waitForTimeout(200); assert(await card(), 'the list did not lead back to the pause'); assert.match(await p.locator('#pausegoal').innerText(), /Pim/); await stands('after the list');
  await p.click('#pauserestart'); await p.waitForTimeout(200); await shot('6-restart'); await p.keyboard.press('Escape'); await p.waitForTimeout(450); assert(await card(), 'thinking better of a restart did not lead back to the pause'); await stands('after the question');
  await key('p'); await p.waitForTimeout(1200); assert(!await card()); assert(await t() > at + 0.8);
  // The same by key: load leaves time standing at the moment that was saved
  await key('p'); await key('l'); assert.equal(await t(), at); await stands('after loading'); await shot('7-loaded'); await key('z'); assert(await card()); await key('e'); assert(await see('trips')); await key('e'); assert(!await see('trips') && await card());
  await key('e'); await p.keyboard.press('Escape'); await p.waitForTimeout(200); assert(!await see('trips') && await card(), 'Escape closed both');
  await key('r'); await p.click('#undo'); await p.waitForTimeout(300); assert(!await card(), 'a new flight begins under the pause'); assert(await p.evaluate(() => !flight.launched));
  // The keys as shortcuts in flight, and a click beside the list
  await key('Space'); await p.evaluate(() => localStorage.removeItem('flight-save')); await key('k'); assert(!await p.evaluate(() => localStorage['flight-save']), 'K saves in flight'); await key('e'); await stands('under the list, opened in flight'); await p.mouse.click(20, 400); await p.waitForTimeout(500); assert(!await see('trips') && !await card()); const go = await t(); await p.waitForTimeout(400); assert(await t() > go); const on = await t(); await key('l'); assert(await t() >= on, 'L loads in flight');
  // Escape is a pause as well, and carries on, but first it closes whatever is open
  { const more = await p.$('#undo'); if (more && await more.isVisible()) await more.click(); } if (await card()) await key('p');
  await key('Escape'); assert(await card(), 'Escape does not pause'); await stands('after Escape'); await key('Escape'); assert(!await card(), 'Escape does not carry on');
  await key('e'); await key('Escape'); assert(!await see('trips') && !await card(), 'Escape closed the list and paused as well');
  await p.click('.sound>button'); assert(await p.locator('.sound-box').isVisible()); await shot('9-sound'); await key('Escape'); assert(!await p.locator('.sound-box').isVisible() && !await card(), 'Escape closed the sound box and paused as well');
  // In a tutorial there is nothing to save or choose
  await p.evaluate(() => Coach.start('landing')); await p.waitForTimeout(700); await key('2'); await key('Enter'); assert(!await card()); await key('Escape'); assert(await card() && !await see('cardmore')); assert.match(await p.locator('#card').innerText(), /^Paused\s+Tutorial: Land on the moon\s+P/); await shot('8-lesson');
  assert.deepEqual(bad, []); console.log('ok pause'); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
