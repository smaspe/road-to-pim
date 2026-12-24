// node dock-test.js [folder for pictures]: docking pays into a career, over two launches in the built game, and ships in space travel with a copied career.
// The ships are put in place by script. The docking itself is flown in docking's own tests. Does nothing while the catalogue has no ports.
const { chromium } = require('../tools/browser.js'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const shots = process.argv[2] || '/tmp', dist = path.join(process.env.GAME_ROOT || path.join(__dirname, '..'), 'rocket-builder/dist'), C = require('./career-core.js');
if (!C.node('dock')) { console.log('No docking ports yet, nothing to test.'); process.exit(); }
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(dist, path.basename(q.url) || 'index.html'); r.setHeader('content-type', 'text/html'); fs.existsSync(f) ? r.end(fs.readFileSync(f)) : (r.statusCode = 404, r.end()); }).listen(0);
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 760 } }), bad = []; p.on('pageerror', e => bad.push(e.message));
  const s = C.GOALS.filter(g => g.at === 'up').map(g => g.id).reduce(C.earn, C.create('dock')); s.unlocked.push('staging', 'tanks', 'vacuum', 'robots', 'dock');
  await p.addInitScript(s => { if (!localStorage['rocket-career:mode']) { localStorage['rocket-career:state'] = s; localStorage['rocket-career:mode'] = '"career"'; sessionStorage['rocket-career:here'] = 1; } }, JSON.stringify(s));
  const key = k => p.keyboard.press(k), shot = n => p.screenshot({ path: `${shots}/k${n}.png` }), earned = () => p.evaluate(() => JSON.parse(localStorage['rocket-career:state']).earned), kept = id => p.evaluate(id => localStorage['flight-world:' + id] || null, id);
  await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForTimeout(400);
  const fly = async i => { await p.click('#career-bar button'); await p.click(`[data-try=dock][data-i="${i}"]`); await p.click('#launch'); await p.waitForSelector('#flight:not([hidden])'); await p.waitForTimeout(400); return p.frames().find(x => /flight\.html/.test(x.url())); };
  const orbit = (f, fired) => f.evaluate(fired => { const s = window.flight, v = s.vessel, r = s.body.radius + 1e5, sp = -Math.sqrt(s.body.mu / r); v.landed = false; s.launched = true; s.log.flew = true; Object.assign(v, { x: r, y: 0, vx: 0, vy: sp, spin: 0, flew: true }); v.angle = -Math.PI / 2; s.maxAlt = 1e5; s.throttle = 0; s.changed(); while (s.stage < fired && s.fireStage()); s.debris = []; s.setHold('steady'); s.changed(); }, fired);
  let f = await fly(0); await orbit(f, 2); await p.waitForTimeout(400); assert((await earned()).includes('orbitrobot')); await key('p'); await p.waitForTimeout(150); await key('b'); await p.waitForTimeout(300);
  f = await fly(1); await orbit(f, 2); await p.waitForTimeout(200);
  await f.evaluate(() => { // our port a metre in front of theirs, drifting in
    const f = window.flight, s = f.targetShip, v = f.vessel, a = Docking.freePorts(v)[0], q = Docking.portAt(s.v, Docking.freePorts(s.v)[0]), n = [Math.cos(q.angle), Math.sin(q.angle)]; v.angle = q.angle + Math.PI - a.face * Math.PI / 2; const h = v.offset(...Docking.facePoint(a));
    Object.assign(v, { x: q.x + n[0] - h.x, y: q.y + n[1] - h.y, vx: s.v.vx - n[0] * 0.4, vy: s.v.vy - n[1] * 0.4, spin: 0 }); f.changed(); f.setHold('steady');
  });
  await f.waitForFunction(() => window.flight.docked, null, { timeout: 20000 }); await p.waitForTimeout(2200); await shot('1-docked');
  const now = await earned(); assert(now.includes('meet') && now.includes('dock'), String(now)); assert(!now.includes('station'));
  await key('p'); await p.waitForTimeout(150); await key('b'); await p.waitForTimeout(400);
  // The copied career carries the station. Starting over leaves nothing behind, and loading brings it back.
  const station = await kept('dock'); assert(JSON.parse(station).ships.length === 1); const menu = async go => { await p.click('#career-bar button'); await p.waitForTimeout(100); if (go === 'copy') await shot('2-tree'); await p.click('#career .tomain'); await p.click('#career [data-do=menu]'); await p.click(`[data-do=${go}]`); };
  await menu('copy'); const text = await p.inputValue('#career-text'); await p.click('#career-box .row button:last-child'); await p.click('[data-do=continue]'); await p.click('[data-house=hall]');
  await menu('restart'); await p.click('#career-box .main'); await p.click('[data-house=hall]'); assert.equal(await kept('dock'), null); await menu('load'); await p.fill('#career-text', text); await p.click('#career-box .main'); assert.deepEqual(JSON.parse(await kept('dock')), JSON.parse(station));
  await p.click('[data-house=hall]'); f = await fly(1); assert.equal(await f.evaluate(() => window.flight.ships.length), 1);
  assert.deepEqual(bad, []); console.log('Docking pays, and a copied career takes its ships along.'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
