/* A base in the page, by real key presses and clicks: aim for a ship on Pim, follow the guide down to it, make fuel, leave, and launch again.
   node base-page.js [folder for pictures] */
const { P, D, rockets, stand, orbit } = require('./base-kit.js'), { chromium } = require('../../tools/browser.js'), assert = require('assert'), path = require('path');
const out = process.argv[2], page = 'file://' + path.join(__dirname, '../dist/index.html');
(async () => {
  const s = P.Sim.launch(D.fromDesign(rockets.maker), stand('room', 'pim', 1)); orbit(s, 'pim', 15, 15, 1.9); s.goal = 'osta';
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 760 } }), errors = []; p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && !/net::|Failed to load/.test(m.text()) && errors.push(m.text()));
  await p.addInitScript(d => { window.claude = { hot: { data: d, snapshot() {} } }; }, { sim: s.save(), seen: ['space', 'orbit', 'pim'], design: rockets.maker }); await p.goto(page); await p.waitForTimeout(500);
  const text = id => p.locator('#' + id).innerText(), pic = async n => { if (out) await p.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 80 }); };
  await p.keyboard.press('v'); assert.match(await text('fleet'), /On Pim\. 4 people/); await p.click('#fleet button:has-text("Aim for it")'); await p.waitForTimeout(300);
  assert.strictEqual(await text('goalname'), 'Pim'); assert.match(await text('head'), /Down to Dovecote/); assert.match(await text('meet'), /to the landing spot/); assert(await p.locator('#hold-match').isHidden()); console.log('ok aiming for a ship on the ground');
  let last = '', burnt = '', held = ''; const lines = [], end = Date.now() + 200e3; const key = async (k, down) => { if (held && held !== k) { await p.keyboard.up(held); held = ''; } if (k && down && held !== k) { await p.keyboard.down(k); held = k; } };
  while (Date.now() < end) {
    const q = await p.evaluate(() => { const s = window.flight, v = s.vessel; return { head: document.getElementById('head').textContent, say: document.getElementById('say').textContent, hold: s.hold, fall: -s.climbRate, landed: v.landed, over: s.over, forced: s.forced, warp: s.warpTo, h: v.height(s.body, s.t), throttle: s.throttle, hover: s.hover, want: s.want, aim: parseFloat((/Aim for\D*([\d.]+)/.exec(document.getElementById('row').innerText) || [])[1]) }; });
    if (q.landed || q.over) break; const now = q.head.replace(/ in .*/, ''); if (now !== last) { lines.push(`${Math.round(q.h)} m: ${q.head} | ${q.say}`); await pic(String(lines.length).padStart(2, '0') + '-' + now.replace(/\W+/g, '-')); last = now; }
    const press = k => new RegExp(`[Pp]ress ${k}\\b`).test(q.say), hold = { back: '3', target: '6' };
    for (const h in hold) if (press(hold[h]) && q.hold !== h) await p.keyboard.press(hold[h]);
    const full = (press('Z') || /^Z for full/.test(q.say)) && !/Get ready|In \d+:\d+, press Z/.test(q.say); if (full && burnt !== q.head) { await key(''); await p.keyboard.press('z'); burnt = q.head; } if (!full) burnt = '';
    if (press('X')) await p.keyboard.press('x'); if (press('N') && q.warp === null && !q.forced) { await p.keyboard.press('n'); await p.waitForTimeout(200); }
    let hand = ''; // W and S, held until the next look
    if (/Hold W/.test(q.say)) hand = 'w'; else if (/Hold S/.test(q.say)) hand = 's';
    else if (/W slows/.test(q.say)) hand = q.fall > q.aim * 1.1 && q.throttle < 1.8 * q.hover ? 'w' : q.fall < q.aim * 0.7 && q.throttle > 0.4 * q.hover ? 's' : '';
    else if (/gold line/.test(q.say) && q.want) hand = q.throttle < q.want * 0.96 ? 'w' : q.throttle > q.want * 1.04 ? 's' : '';
    await key(hand, true);
    await p.waitForTimeout(30);
  }
  await key(''); await p.waitForTimeout(600); console.log(lines.join('\n')); const at = await p.evaluate(() => { const s = window.flight, b = s.baseHere(); return { over: s.over, up: Math.abs(s.up - s.vessel.angle), parts: s.vessel.parts.length, ships: b && b.ships, target: s.target }; }); await pic('20-landed');
  assert(!at.over && at.up < 0.3 && at.ships === 2 && at.target === null, JSON.stringify(at)); assert.match(await text('meetname'), /Base at Dovecote/); assert.match(await text('meet'), /2 ships, 4 people/); console.log('ok landed beside it');
  await p.keyboard.press('n'); await p.waitForFunction(() => window.flight.fillTime === 0, null, { timeout: 30e3 }); await p.waitForTimeout(400); assert.match(await text('say'), /tanks are full/); assert.match(await text('meet'), /2,000 of 2,000 kg/); await pic('21-full'); console.log('ok the tanks fill up');
  await p.keyboard.press('m'); await p.waitForTimeout(1500); await pic('22-map'); await p.keyboard.press('m'); await p.keyboard.press('r'); await p.waitForTimeout(500); assert.match(await text('ships'), /\(2\)/); assert.match(await text('head'), /Ready to launch/); await p.keyboard.press('v'); assert.match(await text('fleet'), /On Pim, with 1 other/); await pic('23-list');
  await p.click('#fleet li:has-text("Makes fuel") button:has-text("Fly it")'); await p.waitForTimeout(700); assert.match(await text('meet'), /Base at Dovecote/); await p.keyboard.press('4'); await p.keyboard.press('z'); await p.waitForTimeout(6000); assert(await p.evaluate(() => !window.flight.vessel.landed && window.flight.alt > 100)); assert(await p.locator('#meetbase').isHidden()); await pic('24-off'); console.log('ok the next launch finds the base, and its ships still fly');
  assert.deepStrictEqual(errors, []); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
