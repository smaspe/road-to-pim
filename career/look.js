// node look.js [folder]: pictures of the career screens at several window sizes and in both themes, and a check that nothing sticks out.
const { chromium } = require('../tools/browser.js'), http = require('http'), fs = require('fs'), path = require('path');
const shots = process.argv[2] || '/tmp', dist = path.join(process.env.GAME_ROOT || path.join(__dirname, '..'), 'rocket-builder/dist'), C = require('./career-core.js');
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(dist, path.basename(q.url) || 'index.html'); r.setHeader('content-type', 'text/html'); fs.existsSync(f) ? r.end(fs.readFileSync(f)) : (r.statusCode = 404, r.end()); }).listen(0), b = await chromium.launch();
  const s = C.GOALS.slice(0, 13).map(g => g.id).reduce(C.earn, C.create('t')); s.unlocked.push('staging', 'tanks', 'vacuum', ...C.node('dock') ? ['robots', 'dock'] : []);
  await Promise.all([[1920, 1000, 'dark'], [1024, 640, 'light'], [760, 720, 'dark'], [400, 800, 'light']].map(async ([w, h, colorScheme]) => {
    const p = await (await b.newContext({ viewport: { width: w, height: h }, colorScheme })).newPage(), shot = n => p.screenshot({ path: `${shots}/e-${w}-${n}.png` }), wide = async n => { const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (o > 0) console.log(`${w} ${n}: page is ${o}px too wide`); };
    p.on('pageerror', e => console.log(w, e.message));
    await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForTimeout(400); await shot('start'); await wide('start');
    await p.evaluate(s => { localStorage['rocket-career:state'] = s; localStorage['rocket-career:mode'] = '"career"'; sessionStorage['rocket-career:here'] = 1; }, JSON.stringify(s)); await p.reload(); await p.waitForTimeout(400); await shot('builder'); await wide('builder');
    await p.click('#career-bar button'); await p.waitForTimeout(150); await shot('tree'); await p.click('[data-view=feats]'); await p.waitForTimeout(100); await shot('feats'); await wide('career');
    await p.click('[data-do=build]'); await p.evaluate(d => Builder.open(d), C.example('vacuum').design); await p.click('#launch'); await p.waitForSelector('#flight:not([hidden])'); await p.waitForTimeout(700); await shot('flight');
  }));
  await b.close(); srv.close();
})();
