/* In the page: falls to the ground on Pim and checks that the ship stays readable and the ground shows, in several window sizes. */
const { chromium } = require('../../tools/browser.js');
const P = require('../src/physics.js'), D = require('../src/design.js');
const start = (design, height, fall) => { // a ship over Pim, engine first in line, falling
  const s = new P.Sim(D.fromDesign(design)), v = s.vessel; v.landed = false; s.launched = true; s.body = P.moon; while (s.stage < 3) s.fireStage();
  Object.assign(v, { x: 0, y: P.groundAt(P.moon, 0, 1, s.t) + height, vx: 0, vy: -fall }); s.debris = []; s.throttle = 0; s.maxAlt = 4e6; s.changed(); return s.save();
};
(async () => {
  const b = await chromium.launch(); let bad = 0;
  for (const [width, height] of [[1024, 640], [1280, 760], [1920, 1000]]) for (const fall of [12, 25]) {
    const p = await b.newPage({ viewport: { width, height } }), errors = []; p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(k => localStorage.setItem('flight-save', k), JSON.stringify({ sim: start(D.wren, 300, fall), seen: ['space', 'orbit', 'pim'], design: D.wren }));
    // Scene.view() is the scale and the ship's height on screen, as last drawn.
    await p.goto('file://' + __dirname + '/../dist/index.html'); await p.waitForTimeout(300); await p.keyboard.press('p'); await p.waitForTimeout(450); await p.keyboard.press('l'); await p.keyboard.press('p');
    const rows = []; let shots = 0;
    for (let i = 0; i < 400; i++) {
      const g = await p.evaluate(() => { const v = Scene.view(), s = flight; return { alt: s.above, z: v.z, ground: (v.cy + s.above * v.z) / document.getElementById('view').clientHeight, px: 2 * s.vessel.reach * v.z, done: s.over || s.vessel.landed || s.above < 9 }; });
      if (g.done) break; rows.push(g);
      if (shots < 3 && g.alt < [170, 95, 30][shots]) await p.screenshot({ path: `/tmp/f-${width}-${fall}-${shots++}.png` });
      await p.waitForTimeout(30);
    }
    const seen = rows.filter(r => r.ground < 0.97), first = seen[0]?.alt | 0, lost = rows.filter(r => r.alt < first && r.ground >= 1).length, tiny = Math.min(...rows.map(r => r.px)) | 0;
    const ok = first >= 80 && !lost && tiny >= 15 && !errors.length; if (!ok) bad++;
    console.log(ok ? 'ok ' : 'BAD', `${width}x${height}, falling ${fall} m/s: ground in view from ${first} m, lost again ${lost} times, ship never under ${tiny} px`, errors.join());
    await p.close();
  }
  await b.close(); process.exitCode = bad ? 1 : 0;
})();
