/* Zooming is smooth: every turn of the wheel changes the size by the same share, up to the very last one, what is under the
   pointer stays there, and the rocket keeps its proportions on the screen.
   Run: node zoom-test.js. Needs dist. */
const path = require('path'), assert = require('assert'), { chromium } = require('../tools/browser.js');
(async () => {
  const b = await chromium.launch(), bad = [];
  for (const dpr of [1, 2]) for (const height of [760, 861]) {
    const p = await (await b.newContext({ viewport: { width: 1440, height }, deviceScaleFactor: dpr })).newPage(); p.on('pageerror', e => bad.push(e.message));
    await p.addInitScript(() => { localStorage['rocket-career:mode'] = '"sandbox"'; sessionStorage['rocket-career:here'] = 1; });
    await p.goto('file://' + path.join(__dirname, 'dist/index.html')); await p.waitForTimeout(400);
    const see = () => p.evaluate(() => { const [x, y, z] = document.getElementById('world').getAttribute('transform').match(/-?[\d.]+(?:e-?\d+)?/g).map(Number), r = document.getElementById('yard').getBoundingClientRect(), q = document.querySelector('#world .part').getBoundingClientRect(); return { x: x + r.x, y: y + r.y, z, shape: q.width / q.height }; });
    const at = { x: 700, y: 400 }, like = (a, c, what) => assert(Math.abs(a / c - 1) < 1e-3, `${what}: ${a}, not ${c}`), first = await see();
    // One way until nothing changes any more. Every step on the way is a full one.
    const through = async (step, by, what) => {
      let v = await see(), n = 0; for (; n < 600; n++) {
        await step(); await p.waitForTimeout(12); const w = await see(); if (w.z === v.z) break;
        like(w.z / v.z, by, `${what}, step ${n + 1} from ${v.z.toFixed(1)}`); like(w.shape, first.shape, `${what}, proportions`);
        if (/wheel/.test(what)) assert(Math.abs((at.x - v.x) / v.z - (at.x - w.x) / w.z) * w.z < 0.1 && Math.abs((at.y - v.y) / v.z - (at.y - w.y) / w.z) * w.z < 0.1, 'the view slips from under the pointer'); v = w;
      }
      assert(n > 3 && n < 600, `${what}: ${n} steps`); await step(); await p.waitForTimeout(20); assert.deepEqual(await see(), v, `${what}: it moves on at the end`); return v.z;
    };
    for (const turn of [100, 37, 6]) { // a mouse, and a trackpad pushed fast and slowly. This browser divides what it is told by dpr
      await p.click('#fit'); await p.mouse.move(at.x, at.y); const by = Math.exp(turn * 0.0015);
      const near = await through(() => p.mouse.wheel(0, -turn * dpr), by, `wheel in by ${turn}`); assert(near >= 160 && near < 160 * by * 1.001, `ends at ${near}`);
      const far = await through(() => p.mouse.wheel(0, turn * dpr), 1 / by, `wheel out by ${turn}`); assert(far <= 4 && far > 4 / by / 1.001, `ends at ${far}`);
    }
    await p.click('#fit'); await through(() => p.click('#zin'), 1.25, 'button in'); await through(() => p.click('#zout'), 0.8, 'button out');
    await p.close();
  }
  assert.deepEqual(bad, []); console.log('Every step of the zoom is like the others, up to the last.'); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
