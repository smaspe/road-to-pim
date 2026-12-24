/* The Crew window in the page, by real clicks and keys: docked at a station, at a base, with nobody aboard, and before a stage.
   node crew-page.js [folder for pictures] */
const { P, D, Crew, rockets, ferry, stand, orbit, dock, parked, open, with_ } = require('./crew-kit.js'), { chromium } = require('../../tools/browser.js'), assert = require('assert');
const out = process.argv[2], home = JSON.parse(require('fs').readFileSync(__dirname + '/../../rocket-format/example-home.json', 'utf8'));
const beside = (design, m, w, empty) => { const s = P.Sim.launch(D.fromDesign(design), w), b = P.bodies.pim, at = 1 + m / b.radius; orbit(s, 'pim', 5, 5, at); Object.assign(s.vessel, { x: 0, y: 0, vx: 0, vy: 0, landed: true, flew: false }); s.vessel.stand(b, at, s.t); s.setTarget(null); s.changed(); if (empty) for (const p of Crew.cabins(s.vessel)) p.crew = []; return s; };
const two = { format: 'rocket-design', version: 1, name: 'Double', parts: [{ id: 'a', type: 'pod-s' }, { id: 'b', type: 'decoupler-s', parent: 'a', attach: 'bottom' }, { id: 'c', type: 'pod-s', parent: 'b', attach: 'bottom' }, { id: 'd', type: 'tank-s1', parent: 'c', attach: 'bottom' }, { id: 'e', type: 'engine-s', parent: 'd', attach: 'bottom' }], stages: [['e'], ['b']] };
const kit = (p, tag) => { const text = id => p.locator('#' + id).innerText(); return { text, pic: async n => { if (out) await p.screenshot({ path: `${out}/${tag}-${n}.png` }); }, seat: (ship, name) => p.locator(`#crewlist li:has(h3:text-is("${ship}")) .seat`, { hasText: name }).first(), key: async k => { await p.keyboard.press(k); await p.waitForTimeout(150); }, at: fn => p.evaluate(fn), toast: () => p.locator('#toast').innerText() }; };
const runs = {
  async docked(b) {
    const { p, errors } = await open(b, dock(ferry, parked(home))), { text, pic, seat, key, at } = kit(p, 'docked'); await pic('0'); assert.match(await text('say'), /C to\s+move the crew/);
    await p.click('#meetdock [data-key="c"], [data-key="c"]:visible'); await p.waitForTimeout(200); assert(await p.locator('#crewbox').isVisible()); assert.match(await text('crewsay'), /Pick somebody/); await pic('1'); const box = await p.locator('#crewbox').boundingBox();
    const who = (await seat('Puffin', '').innerText()).trim(); await seat('Puffin', who).click(); assert.match(await text('crewsay'), new RegExp(`free seat for ${who}`)); assert.equal(await p.locator('.seat.open').count(), 2); await pic('2');
    await seat('Aviary', 'free').click(); assert.match(await text('crewsay'), new RegExp(`${who} is in Aviary now`)); await pic('3'); assert.deepEqual(await p.locator('#crewbox').boundingBox(), box, 'the window jumps');
    assert.equal(await seat('Puffin', 'free').count(), 1); await key('Escape'); assert(await p.locator('#crewbox').isHidden()); const t0 = await at(() => flight.t); await p.waitForTimeout(400); assert(await at(() => flight.t) > t0, 'time stands still after the window closes');
    await key('u'); await p.waitForTimeout(500); assert.equal(await at(() => flight.nameOf(flight.vessel)), 'Aviary'); assert.match(await p.locator('#toast').innerText(), /flying Aviary/); await pic('4');
    await key('v'); assert.match(await text('fleet'), /nobody aboard/); await pic('5'); await p.click('#fleet button:has-text("Fly it")'); await p.waitForTimeout(200); assert.equal(await at(() => flight.nameOf(flight.vessel)), 'Aviary'); await pic('6'); return errors;
  },
  async base(b) {
    const { p, errors } = await open(b, beside({ ...rockets.wren, name: 'Taxi' }, 60, stand('room', 'pim', 1), true)), { text, pic, seat, key, at, toast } = kit(p, 'base'); await pic('0'); assert.match(await text('head'), /Nobody is aboard/); assert.match(await text('say'), /Press C/);
    await key('z'); assert.match(await toast(), /Nobody is aboard/); await key(' '); assert.match(await toast(), /Nobody is aboard/); assert(await at(() => flight.vessel.landed && flight.throttle === 0));
    await key('c'); await key('c'); assert(await p.locator('#crewbox').isHidden(), 'C again closes it'); await key('c'); await pic('1'); await key('Enter'); await pic('2'); assert.match(await text('crewsay'), /Pick a free seat for/); await seat('Taxi', 'free').click(); assert.match(await text('crewsay'), /is in Taxi now/); await p.click('#crewdone'); await p.waitForTimeout(1500); await pic('3'); await p.waitForTimeout(2500); await pic('4');
    assert(!await at(() => flight.adrift)); await key('c'); const pilot = (await seat('Taxi', '').innerText()).trim(); await seat('Dovecote', '').click(); await seat('Taxi', pilot).click(); assert.match(await text('crewsay'), /and .* in /); assert.equal(await at(() => Crew.people(flight.vessel)), 1);
    await seat('Taxi', '').click(); await seat('Dovecote', 'free').click(); assert.match(await text('crewsay'), /Nobody is left to fly Taxi, so you go on with Dovecote/); await pic('5'); await key('Escape'); assert.equal(await at(() => flight.nameOf(flight.vessel)), 'Dovecote'); assert.match(await toast(), /flying Dovecote/); await p.waitForTimeout(800); await pic('6');
    await key('c'); await p.click('#crewlist button:has-text("Fly this")', { force: true, timeout: 500 }).catch(() => {}); assert(await p.locator('#crewbox').isVisible(), 'flies an empty ship'); await key('Escape'); return errors;
  },
  async crowd(b) { // a small screen, and more ships than fit in the window
    let w = stand('room', 'pim', 1); for (let i = 1; i < 6; i++) w = beside({ ...(i % 2 ? rockets.wren : home), name: ['', 'Finch', 'Long Name Station Nine', 'Robin', 'Heron', 'Plover'][i] }, i * 40, w).leave();
    const s = beside({ ...rockets.wren, name: 'Taxi' }, -40, w), { p, errors } = await open(b, s, { width: 800, height: 600 }), { text, pic, seat, key } = kit(p, 'crowd'); await key('c'); await pic('1');
    const box = await p.locator('#crewbox').boundingBox(); assert(box.y >= 0 && box.y + box.height <= 600 && box.x >= 0 && box.x + box.width <= 800, JSON.stringify(box)); assert.equal(await p.locator('#crewlist li').count(), 7); assert(await p.locator('#crewdone').isVisible());
    assert(await p.evaluate(() => crewlist.scrollWidth <= crewlist.clientWidth), 'too wide'); await seat('Taxi', '').click(); await seat('Heron', 'free').click(); assert.match(await text('crewsay'), /is in Heron now/); await pic('2'); await key('Escape'); await p.waitForTimeout(700); await pic('3'); return errors;
  },
  async stage(b) {
    const s = P.Sim.launch(D.fromDesign(two)); s.vessel.y += 0; const { p, errors } = await open(b, orbit(s, 'pim', 30, 30)), { pic, key, at, toast, seat } = kit(p, 'stage'); await pic('0'); const n = await at(() => flight.vessel.parts.length), who = await at(() => Crew.aboard(flight.vessel).map(c => c.name));
    await key(' '); assert.match(await toast(), new RegExp(`${who[1]} sits in the part`)); assert.equal(await at(() => flight.vessel.parts.length), n); await pic('1'); await p.waitForTimeout(500);
    await key(' '); await p.waitForTimeout(300); assert(await at(() => flight.vessel.parts.length) < n, 'the second press drops it'); return errors;
  }
};
(async () => {
  const b = await chromium.launch(), only = process.argv[3];
  await Promise.all(Object.entries(runs).filter(([n]) => !only || n === only).map(async ([n, f]) => { const errors = await f(b).catch(e => { throw new Error(n + ': ' + e.stack); }); assert.deepStrictEqual(errors, [], n); console.log('ok ' + n); })); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
