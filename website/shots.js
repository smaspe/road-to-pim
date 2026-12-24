/* node website/shots.js [names]: takes the website's screenshots again, from the real game, into website/shots/.
   Ships are put where the picture needs them by the same helpers as the tests. Needs Playwright, see tools/browser.js. */
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), out = path.join(__dirname, 'shots'), page = f => 'file://' + path.join(root, f);
require('child_process').execFileSync(process.execPath, [path.join(root, 'rocket-builder/build.js')], { stdio: 'inherit' });
const { chromium } = require('../tools/browser.js'), { P, D, rockets, station, ferry, orbit, go, dock, parked } = require('../flight/test/crew-kit.js'), { land } = require('../flight/test/base-kit.js'), K = require('../flight/src/docking.js');
require('../flight/src/burn.js');
const size = { width: 1280, height: 720 }, example = n => JSON.parse(fs.readFileSync(path.join(root, `rocket-format/example-${n}.json`), 'utf8'));

let browser;
const tab = async () => { const p = await browser.newPage({ viewport: size, deviceScaleFactor: 2 }); p.setDefaultTimeout(8000); p.on('pageerror', e => { console.error(e); process.exitCode = 1; }); return p; };
/* The flight page with a ship already in the middle of something. */
async function flight(sim, design, keys = []) {
  const p = await tab(); await p.addInitScript(d => { try { localStorage['flight-keys'] = 'closed'; } catch { /* only looks */ } window.claude = { hot: { data: d, snapshot() {} } }; }, { sim: sim.save ? sim.save() : sim, seen: ['space', 'orbit', 'pim', 'home'], design });
  await p.goto(page('flight/dist/index.html')); await p.addStyleTag({ content: '#rockets{display:none!important}' }); await p.waitForTimeout(500); // the joined game has no such button
  for (const k of keys) { await p.keyboard.press(k); await p.waitForTimeout(120); } return p;
}
async function game() {
  const p = await tab(); await p.addInitScript(() => { localStorage['rocket-career:mode'] = '"sandbox"'; sessionStorage['rocket-career:here'] = 1; });
  await p.goto(page('rocket-builder/dist/index.html')); await p.waitForTimeout(500); return p;
}

const SCENES = {
  async build() {
    const p = await game(); await p.click('#openlist'); await p.locator('#samples button', { hasText: 'Boosted starter' }).click(); await p.click('button:has-text("Engines")');
    await p.getByText('Opened.').waitFor({ state: 'hidden', timeout: 15000 }); return p;
  },
  async launch() {
    const d = example('boosters'), p = await flight(P.Sim.launch(D.fromDesign(d)), d, ['+', '+']); await p.keyboard.press('Space'); await p.waitForFunction(() => window.flight.alt > 9); return p;
  },
  async landing() {
    const s = P.Sim.launch(D.fromDesign(rockets.wren)); orbit(s, 'pim', 12, 12, 2.7); let kept = null;
    land(s, { watch: s => { if (!kept && s.vessel.height(s.body, s.t) < 13) kept = JSON.parse(JSON.stringify(s.save())); } });
    return flight(kept, rockets.wren, ['+', '+', '+']);
  },
  async dock() {
    const first = dock(ferry, parked(station)), s = P.Sim.launch(D.fromDesign(ferry), first.leave()), v = s.vessel; orbit(s, 'osta', 100, 100, 1); const t = s.targetShip; go(s, 1 / 60);
    const a = K.freePorts(v)[0], q = K.freePorts(t.v).map(b => K.portAt(t.v, b)).sort((a, b) => Math.sin(b.angle) - Math.sin(a.angle))[0], n = [Math.cos(q.angle), Math.sin(q.angle)];
    v.angle = q.angle + Math.PI - a.face * Math.PI / 2; const h = v.offset(...K.facePoint(a)); Object.assign(v, { x: q.x + n[0] * 5 - h.x, y: q.y + n[1] * 5 - h.y, vx: t.v.vx - n[0] * 0.3, vy: t.v.vy - n[1] * 0.3, spin: 0 }); s.jets = true; s.changed(); s.setHold('target');
    return flight(s, ferry, ['+', '+', '+']);
  },
  async map() {
    const s = P.Sim.launch(D.fromDesign(rockets.wren)); orbit(s, 'osta', 100, 100, 1); s.goal = 'pim'; const home = P.bodies.osta, r = home.radius + 1e5, far = P.bodies.pim.dist, round = 2 * Math.PI * Math.sqrt(r ** 3 / home.mu);
    const ahead = Math.round(Math.sqrt(home.mu * (2 / r - 2 / (r + far))) - Math.sqrt(home.mu / r)); // just enough to reach as high as Pim
    for (let k = 0.1; k < 1.1; k += 0.004) { s.setPlan({ at: s.t + k * round, ahead, out: 0 }); const w = s.planned(); if (w && w.path.some(l => l.body && l.body.id === 'pim' && l.orbit.peri > P.bodies.pim.radius + 1e4)) break; }
    const p = await flight(s, rockets.wren, ['m', '-']); return p;
  }
};

(async () => {
  browser = await chromium.launch(); const names = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
  const wait = names.length ? names.filter(n => SCENES[n]) : Object.keys(SCENES);
  await Promise.all([0, 1, 2].map(async () => { while (wait.length) {
    const n = wait.shift(), p = await SCENES[n](); await p.waitForTimeout(150); const png = (await p.screenshot()).toString('base64');
    // Chromium makes the WebP too, so that no other program is needed
    const webp = await p.evaluate(async s => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d').drawImage(i, 0, 0); return c.toDataURL('image/webp', 0.86).split(',')[1]; }, png);
    fs.writeFileSync(path.join(out, n + '.webp'), Buffer.from(webp, 'base64')); console.log(n, Math.round(webp.length * 0.75 / 1024) + ' KB'); await p.close();
  } }));
  // The worlds, one picture dot for each dot of the art: a browser leaves lines in the SVGs when it makes them small
  if (!names.length || names.includes('worlds')) {
    const p = await browser.newPage(); for (const id of ['planet-home', 'planet-moon', 'planet-rust', 'planet-crumb', 'planet-gas', 'planet-ice', 'ring-back', 'ring-front']) {
      const s = require('../sprites/sprites.js'), i = s.sprites[id], png = await p.evaluate(async ([src, w, h]) => { const i = new Image(); i.src = src; await i.decode(); const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(i, 0, 0, w, h); return c.toDataURL('image/png').split(',')[1]; }, [s.url(id), i.viewBox[2] / i.pixel, i.viewBox[3] / i.pixel]);
      fs.writeFileSync(path.join(out, id + '.png'), Buffer.from(png, 'base64'));
    } await p.close(); console.log('worlds');
  }
  // The picture that goes with a link to the site: its own first screen
  if (!names.length || names.includes('card')) {
    require('child_process').execFileSync(process.execPath, [path.join(__dirname, 'build.js')], { stdio: 'inherit' });
    const p = await browser.newPage({ viewport: { width: 1200, height: 630 } }); await p.goto(page('website/dist/index.html')); await p.addStyleTag({ content: '.hero{min-height:630px!important}.go,.needs{display:none}' }); await p.waitForTimeout(400);
    await p.screenshot({ path: path.join(out, 'card.jpg'), type: 'jpeg', quality: 88 }); console.log('card');
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
