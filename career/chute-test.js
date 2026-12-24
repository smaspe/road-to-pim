// node career/chute-test.js [folder for pictures]: in the built game, every career rocket with a parachute shows its card once it is armed,
// also after everything below the pod is gone.
const { chromium } = require('../tools/browser.js'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert'), Career = require('./career-core.js');
const shots = process.argv[2], dist = path.join(process.env.GAME_ROOT || path.join(__dirname, '..'), 'rocket-builder/dist');
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(dist, path.basename(q.url) || 'index.html'); r.setHeader('content-type', 'text/html'); fs.existsSync(f) ? r.end(fs.readFileSync(f)) : (r.statusCode = 404, r.end()); }).listen(0);
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 760 } }), bad = []; p.on('pageerror', e => bad.push(e.message));
  await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForTimeout(500); await p.click('[data-do=new]'); await p.click('[data-house=hall]'); await p.waitForTimeout(300);
  for (const node of Career.NODES) for (let i = 0; i < (node.rockets || []).length; i++) {
    const { design } = Career.example(node.id, i); if (!JSON.stringify(design).includes('chute')) continue;
    if (!p.frames().some(x => /flight\.html/.test(x.url()))) { await p.click('#launch'); await p.waitForSelector('#flight:not([hidden])', { timeout: 15000 }); await p.waitForTimeout(600); }
    const f = p.frames().find(x => /flight\.html/.test(x.url())); await f.waitForFunction(() => window.flight && window.startFlight); await f.evaluate(d => startFlight(d), design); await p.waitForTimeout(200);
    // High and fast enough for every state, then Space until nothing is left to start
    await p.keyboard.press('Space'); await p.waitForTimeout(300); await f.evaluate(() => { const s = flight, v = s.vessel, k = 1 + 2e4 / Math.hypot(v.x, v.y); v.landed = false; v.x *= k; v.y *= k; s.throttle = 0; s.changed(); });
    for (let n = 0; n < 12 && await f.evaluate(() => !!flight.nextStage); n++) { await p.keyboard.press('Space'); await p.waitForTimeout(80); }
    await p.waitForTimeout(500); const got = await f.evaluate(() => ({ parts: flight.vessel.parts.length, over: flight.over, armed: flight.vessel.parts.filter(p => p.chute && p.armed).length, card: document.getElementById('chutecard')?.innerText.replace(/\s+/g, ' '), seen: !!document.getElementById('chutecard')?.offsetHeight }));
    if (shots) await p.screenshot({ path: `${shots}/card-${design.name}.png` }); console.log(design.name.padEnd(11), JSON.stringify(got)); assert(got.seen && /Parachute/.test(got.card), design.name + ' shows no parachute card');
  }
  assert.deepEqual(bad, []); console.log('ok parachute card on every career rocket'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
