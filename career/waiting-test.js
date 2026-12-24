/* What waits on the start screen says what it is: the real flight, and a tutorial that was left halfway. Neither takes the other's place.
   Run: node waiting-test.js [folder for pictures]. Needs ../rocket-builder/dist. */
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert'), dist = path.join(__dirname, '../rocket-builder/dist'), out = process.argv[2];
const { chromium } = require('../tools/browser.js');
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(dist, path.basename(q.url) || 'index.html'); r.setHeader('content-type', 'text/html'); fs.existsSync(f) ? r.end(fs.readFileSync(f)) : (r.statusCode = 404, r.end()); }).listen(0);
  const b = await chromium.launch(), bad = [];
  const player = async () => {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 760 } }), me = { p: null };
    me.visit = async () => { await me.p?.close(); me.p = await ctx.newPage(); me.p.on('pageerror', e => bad.push(e.message)); await me.p.goto(`http://localhost:${srv.address().port}/`); await me.p.waitForTimeout(500); };
    me.frame = async () => { await me.p.waitForSelector('#flight:not([hidden])'); const f = me.p.frames().find(x => /flight\.html/.test(x.url())); await f.waitForFunction(() => window.flight); await me.p.waitForTimeout(400); return f; };
    me.shot = n => out && me.p.screenshot({ path: `${out}/w-${n}.png` });
    me.offers = async () => (await me.p.locator('[data-do=flight],[data-do=lesson]').allInnerTexts()).map(t => t.replace(/\s+/g, ' '));
    me.start = async () => { await me.p.click('#career.base [data-do=menu]'); await me.p.waitForSelector('#career.start'); }; // a flight leads back to the space centre
    me.kept = () => me.p.waitForTimeout(3300); // the flight is saved every three seconds
    await me.visit(); return me;
  };

  const both = async () => {
    const me = await player(); assert.deepEqual(await me.offers(), []);
    // A rocket on the pad, and then in the air
    await me.p.click('[data-do=sandbox]'); await me.p.click('[data-house=hall]'); await me.p.click('#launch'); let f = await me.frame(); await f.evaluate(() => window.toMenu()); await me.start();
    assert.match((await me.offers())[0], /^Back to your flight: Two-stage starter On the launch pad\. Sandbox, just now\.$/);
    await me.p.click('[data-do=flight]'); await me.p.waitForTimeout(300); assert(!await f.evaluate(() => Coach.holding), 'nothing to say on the pad'); await me.p.keyboard.press('Space'); await me.kept(); await me.visit(); await me.shot('1-flight');
    assert.match((await me.offers()).join(), /^Back to your flight: Two-stage starter Climbing from Loam, [\d.,]+ k?m up\. Sandbox, just now\.$/);
    await me.p.click('[data-do=flight]'); f = await me.frame(); assert.match(await f.locator('#card').innerText(), /Paused\s+Sandbox flight: Two-stage starter\s+Climbing from Loam/); { const card = (await f.locator('#card').innerText()).match(/([\d.,]+ k?m) up/)[1], desk = `${await f.locator('#alt').innerText()} ${await f.locator('#altunit').innerText()}`; assert.equal(card, desk, 'the card and the desk disagree about the height'); } await me.shot('2-back'); const t = await f.evaluate(() => flight.t); await me.p.waitForTimeout(300); assert.equal(await f.evaluate(() => flight.t), t, 'time runs before the player is ready');
    await f.click('#tomenu'); await me.start();
    // A tutorial, two steps in, and the page is closed
    await me.p.click('[data-do=lessons]'); await me.p.click('[data-lesson=takeoff]'); f = await me.frame(); await me.p.keyboard.press('Enter'); await me.p.waitForTimeout(400); await me.p.keyboard.press('Space');
    for (let i = 0; i < 60 && await f.evaluate(() => Coach.goal?.id !== 'lean'); i++) { await f.evaluate(() => { if (!Coach.holding) for (let i = 0; i < 60 && flight.alt < 900; i++) flight.advance(1 / 60); else document.querySelector('#cardkeys button').click(); }); await me.p.waitForTimeout(150); }
    const was = await f.evaluate(() => ({ goal: Coach.goal.id, t: flight.t, name: flight.rocket.name })); assert.equal(was.goal, 'lean'); await me.kept(); await me.visit(); await me.shot('3-both');
    const [first, second, ...rest] = await me.offers(); assert.match(first, /^Back to the tutorial: Take off You were at step 2 of 3, just now\.$/); assert.match(second, /^Back to your flight: Two-stage starter/); assert.equal(rest.length, 0);
    await me.p.click('[data-do=lesson]'); f = await me.frame(); await me.shot('4-tutorial'); const now = await f.evaluate(() => ({ goal: Coach.goal?.id, t: flight.t, name: flight.rocket.name, lesson: Coach.lesson?.id, card: document.querySelector('#card').innerText })); assert.equal(now.lesson, 'takeoff'); assert.equal(now.goal, was.goal); assert(now.t >= was.t && now.t < was.t + 5, `${was.t} ${now.t}`); assert.equal(now.name, was.name); assert.match(now.card, /Turn height into speed/);
    // Leaving it on purpose brings the real flight back, at the same moment, and nothing is left of the tutorial
    await f.evaluate(() => Coach.list()); await f.click('#lessonsoff'); await me.p.waitForTimeout(400); await me.visit(); const left = await me.offers(); assert.equal(left.length, 1); assert.match(left[0], /^Back to your flight: Two-stage starter/);
    await me.p.click('[data-do=flight]'); f = await me.frame(); assert(Math.abs(await f.evaluate(() => flight.t) - t) < 0.1, 'the real flight moved on');
    // A crash leaves nothing to go back to, but the way out still works, also from the pause
    await me.p.keyboard.press('p'); await me.p.waitForTimeout(300); await f.evaluate(() => { const v = flight.vessel, r = Math.hypot(v.x, v.y), k = (Physics.groundAt(flight.body, v.x, v.y, flight.t) + 200) / r; v.x *= k; v.y *= k; v.vx = -v.x / 1000; v.vy = -v.y / 1000; flight.changed(); }); await f.waitForFunction(() => flight.over); await me.p.keyboard.press('p'); await me.p.waitForTimeout(500);
    if (await f.evaluate(() => Coach.holding)) { assert.match(await f.locator('#card').innerText(), /The flight is over/); await f.click('#tomenu'); } else await f.evaluate(() => window.toMenu()); await me.start(); assert.deepEqual(await me.offers(), [], 'a crashed flight is offered');
    // The same words in a career
    await me.p.click('[data-do=new]'); await me.p.click('[data-house=hall]'); await me.p.click('#launch'); f = await me.frame(); await me.p.keyboard.press('Space'); await me.kept(); await f.evaluate(() => window.toMenu()); await me.start(); assert.match((await me.offers())[0], /Sparrow .*Career, just now/);
    await me.p.click('[data-do=restart]'); await me.p.click('#career-box .main'); await me.start(); assert.match((await me.offers())[0], /Sparrow .*From an earlier career, just now/);
  };

  // Every tutorial comes back as it was. Along the way: the words for every kind of place
  const all = async () => {
    const me = await player(); await me.p.click('[data-do=lessons]'); await me.p.click('[data-lesson=takeoff]'); const f = await me.frame();
    const got = await f.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms)), list = [];
      for (const l of Lessons.LIST) {
        Coach.start(l.id); for (let i = 0; i < 40 && !Coach.card; i++) await wait(100);
        const a = JSON.parse(JSON.stringify(Coach.save())), where = aboutFlight().where, t = flight.t, x = flight.vessel.x; Coach.leave(); await wait(50); Coach.start(a.id, a.at); await wait(150);
        list.push({ id: l.id, where, step: `${a.n} of ${a.of} ${a.step}`, same: Coach.lesson.id === l.id && (Coach.goal?.id ?? null) === (a.at.goal ?? null) && Math.abs(flight.t - t) < 0.5 && Math.abs(flight.vessel.x - x) < 5e3 && !!Coach.card, ships: flight.ships.length });
      }
      return list;
    });
    if (out) console.log(got.map(g => `${g.id}: ${g.where} | ${g.step}`).join('\n')); for (const g of got) assert(g.same, g.id + ' did not come back as it was');
    const said = Object.fromEntries(got.map(g => [g.id, g.where])); assert.equal(said.takeoff, 'On the launch pad'); assert.equal(said.change, 'In orbit round Loam'); assert.match(said.landing, /^Coming down to Pim, [\d.,]+ k?m up$/); assert.match(said.leave, /^On the ground in .+, Pim$/); assert(got.find(g => g.id === 'dock').ships === 1, 'the station is gone');
    // Lost: it goes on from just before. Won: nothing is left
    const lost = await f.evaluate(async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); Coach.start('landing'); await wait(700); const t = flight.t; document.querySelectorAll('#cardask button')[1]?.click(); await wait(100); document.querySelector('#cardkeys button').click(); flight.over = { type: 'crash', speed: 90, body: 'Pim', alt: 0 }; for (let i = 0; i < 40 && Coach.card?.kind !== 'lose'; i++) await wait(100); const s = Coach.save(); return { kind: Coach.card?.kind, over: s.at.flight.sim.over, t: s.at.flight.sim.t - t }; });
    assert.equal(lost.kind, 'lose'); assert(!lost.over && lost.t < 1, 'a lost tutorial comes back lost');
    const won = await f.evaluate(async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); Coach.start('return'); for (let i = 0; i < 20 && !Coach.goal; i++) await wait(100); for (const g of Coach.lesson.goals) { g.was = g.done; g.done = () => true; } for (let i = 0; i < 120 && Coach.card?.kind !== 'win'; i++) { if (Coach.card && !Coach.card.kind) { document.querySelectorAll('#cardask button').forEach(b => b.click()); document.querySelector('#cardkeys button').click(); } await wait(100); } return [Coach.card?.kind, Coach.save()]; });
    assert.deepEqual(won, ['win', null]);
  };
  await Promise.all([both(), all()]);
  assert.deepEqual(bad, []); console.log('What waits on the start screen says what it is, and comes back as it was.'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
