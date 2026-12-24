/* node website/test.js [address]: the website and the game on it, with real clicks. With no address it builds the site and serves it here.
   An address is for a site that is already running, such as the one on Cloudflare. */
const { chromium } = require('../tools/browser.js'), { find } = require('../tools/private.js'), assert = require('assert'), path = require('path'), fs = require('fs'), { spawn, execFileSync } = require('child_process');
(async () => {
  let at = process.argv[2], server; const text = f => fs.readFileSync(path.join(__dirname, 'dist', f), 'utf8');
  if (!at) {
    execFileSync(process.execPath, [path.join(__dirname, 'build.js')]);
    for (const f of ['index.html', '404.html', 'style.css', 'play/index.html', 'play/flight.html']) assert.deepEqual([...find(text(f)), ...(/localhost/.test(text(f)) ? ['localhost'] : [])], [], f + ' holds something private');
    const port = 8300 + process.pid % 600; at = `http://localhost:${port}/`; server = spawn(process.execPath, [path.join(__dirname, '../tools/serve.js'), port, path.join(__dirname, 'dist')]); await new Promise(r => server.stdout.once('data', r));
  }
  at = at.replace(/\/*$/, '/'); const b = await chromium.launch(), bad = [], home = new URL(at).origin;
  const open = async (o, url = at) => { const c = await b.newContext({ viewport: { width: 1280, height: 760 }, ...o }), p = await c.newPage(); p.setDefaultTimeout(10000); p.on('pageerror', e => bad.push(e.message)); p.on('console', m => m.type() === 'error' && bad.push(m.text())); p.on('requestfailed', r => bad.push('failed ' + r.url())); p.on('response', r => r.status() >= 400 && bad.push(r.status() + ' ' + r.url())); p.on('request', r => /^http/.test(r.url()) && new URL(r.url()).origin !== home && bad.push('another site: ' + r.url())); await p.goto(url); return p; };
  try {
    await Promise.all([[1920, 1080], [1280, 760], [1024, 700], [900, 800], [700, 900], [390, 844, true], [320, 640, true]].map(async ([width, height, phone]) => { // every picture is there, nothing sticks out, and no words lie on the ship
      const p = await open({ viewport: { width, height }, hasTouch: !!phone, isMobile: !!phone }), say = width + ' wide: ';
      const q = await p.evaluate(async () => { const lost = []; for (const i of document.images) { i.loading = 'eager'; await i.decode().catch(() => lost.push(i.src)); } await document.fonts.ready; const box = e => e.getBoundingClientRect(), ship = box(document.querySelector('.ship')), moon = box(document.querySelector('.moon')), hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
        const words = [...document.querySelectorAll('.hero h1, .hero p, .hero a')].filter(e => box(e).width).map(e => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); });
        return { lost, over: document.documentElement.scrollWidth - innerWidth, hits: words.filter(w => hit(w, ship) || hit(w, moon)).length, play: [...document.querySelectorAll('.play')].filter(e => box(e).width).length, note: !!box(document.querySelector('.hero .phone')).width, fonts: document.fonts.check('700 20px "Barlow Semi Condensed"') }; });
      assert.deepEqual(q, { lost: [], over: 0, hits: 0, play: phone ? 0 : 2, note: !!phone, fonts: true }, say + JSON.stringify(q)); await p.context().close();
    })); console.log('ok the page at every size');

    const p = await open({ permissions: ['clipboard-read', 'clipboard-write'] }); await p.locator('.play').first().click(); await p.waitForSelector('[data-do=new]'); assert.match(p.url(), /\/play\/$/);
    await p.click('[data-do=new]'); await p.click('[data-house=hall]'); await p.click('#launch'); await p.waitForSelector('#flight:not([hidden])'); await p.waitForTimeout(800); const f = p.frames().find(x => /\/play\/flight/.test(x.url()));
    await p.keyboard.press('Space'); await f.waitForFunction(() => window.flight.alt > 30); await f.waitForFunction(() => document.fonts.check('500 16px Rubik') && document.fonts.size); console.log('ok a career starts and its first rocket flies');
    await f.evaluate(() => { let n = 0; while (!window.flight.over && window.flight.alt < 1500 && n++ < 6000) window.flight.advance(1 / 60); }); await p.waitForTimeout(800); const career = await p.evaluate(() => JSON.parse(localStorage['rocket-career:state'])); assert(career.earned.length > 0, 'nothing earned');
    await p.waitForTimeout(3500); await p.reload(); await p.click('#mainmenu'); await p.click('#career [data-do=menu]'); await p.click('[data-do=copy]'); const copied = await p.locator('#career-text').inputValue(); console.log('ok the career is still there after a reload,', career.earned.length, 'achievements');
    const q = await open({}, at + 'play/'); await q.click('[data-do=load]'); await q.fill('#career-text', copied); await q.click('#career-box .row button >> nth=0'); await q.waitForSelector('#houses'); assert.deepEqual(await q.evaluate(() => JSON.parse(localStorage['rocket-career:state']).earned), JSON.parse(copied).earned); console.log('ok a copied career loads in another browser');
    await q.reload(); await q.click('#career [data-do=menu]'); await q.click('[data-do=lessons]'); await q.click('[data-lesson=landing]'); await q.frameLocator('#flight').locator('#cardhead').waitFor(); console.log('ok a tutorial opens'); assert.deepEqual(bad, []);
  } finally { await b.close(); if (server) server.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
