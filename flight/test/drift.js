/* In the page: does the land move over the screen the way the ship travels?
   A ship that falls straight down must see it spread out from the middle and not slide sideways, at any height and over any place.
   A ship that flies level must see it go by the other way. The movement is measured in the pictures themselves.
   Close to the ground the pictures cannot tell a slope that comes up from one that goes sideways, so the last metres are left out. So are heights with clouds.
   node test/drift.js [world]. V=1 prints every step. */
const { chromium } = require('../../tools/browser.js');
const P = require('../src/physics.js'), D = require('../src/design.js'), only = process.argv[2];
const s = new P.Sim(D.fromDesign(D.wren)); s.vessel.landed = false; s.launched = true; s.body = P.moon; while (s.stage < 3) s.fireStage(); s.debris = []; s.throttle = 0; s.maxAlt = 4e6;
Object.assign(s.vessel, { x: 0, y: P.moon.radius + 2e4, vx: 0, vy: -1 }); s.changed();
/* Runs in the page. Draws pairs of pictures and finds how far the land has moved between them, left and right of the middle. */
function measure([world, deg, level]) {
  const W = 900, H = 560, c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d', { willReadFrequently: true }), sim = flight, v = sim.vessel, b = Physics.bodies[world], out = [];
  const picture = (deg, above, n) => {
    const a = Physics.wrap(Math.PI / 2 - deg * Math.PI / 180), r = b.radius + Physics.heightAt(b, a) + above; sim.body = b; Object.assign(v, { x: r * Math.cos(a), y: r * Math.sin(a), vx: -3 * Math.cos(a), vy: -3 * Math.sin(a), angle: a, landed: false }); sim.changed();
    for (let i = 0; i < n; i++) Scene.draw(ctx, W, H, sim, 0.05); const y0 = Math.round(H * 0.7), h = Math.round(H * 0.28), d = ctx.getImageData(0, y0, W, h).data, g = new Float32Array(W * h);
    for (let i = 0; i < W * h; i++) g[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.5 + d[i * 4 + 2] * 0.2; return { g, h };
  };
  /* The sideways movement that makes one part of the picture fit the next one best. Rows are free to move up or down a little. */
  const moved = (p, q, from, to) => {
    let best = null, still = 0; for (let m = 0; m <= 48; m++) for (const dx of m ? [m, -m] : [0]) {
      let e = 0, n = 0; for (let y = 6; y < p.h - 6; y += 3) { let least = Infinity; for (const dy of [0, 4, -4]) { let k = 0; for (let x = from; x < to; x += 3) k += Math.abs(p.g[y * W + x] - q.g[(y + dy) * W + x + dx]); least = Math.min(least, k); } e += least; n++; }
      if (!m) still = e; if (!best || e < best.e * 0.98) best = { dx, e };
    }
    return still < 1500 ? null : best.dx; // nothing to see there, or nothing moved
  };
  let high = b.radius * 0.22 + (b.atmo ? b.atmo.top : 0);
  while (high > 12) {
    const next = level ? high : high * 0.985, z = (picture(deg, high, 90), Scene.view().z), side = level ? Math.max(12 / z, 0.02 * Math.sqrt(2 * b.radius * high)) : 0;
    const p = picture(deg, high, 1), q = picture(deg + side / b.radius * 180 / Math.PI, next, 3), l = moved(p, q, 60, W / 2 - 40), r = moved(p, q, W / 2 + 40, W - 60);
    out.push({ high, l, r, side }); high *= 0.72;
  }
  return out;
}
(async () => {
  const br = await chromium.launch(); let bad = 0;
  const jobs = Object.values(P.bodies).filter(b => b.land && (!only || b.id === only)).flatMap(b => [20, 100, 171, 250, 340].map(d => [b.id, d]));
  const work = async () => {
    const p = await br.newPage({ viewport: { width: 900, height: 600 } }); await p.addInitScript(k => localStorage.setItem('flight-save', k), JSON.stringify({ sim: s.save(), seen: ['space', 'orbit', 'pim'], design: D.wren }));
    await p.goto('file://' + __dirname + '/../dist/index.html'); await p.waitForTimeout(300); await p.keyboard.press('p'); await p.waitForTimeout(450); await p.keyboard.press('l');
    for (let j; (j = jobs.shift());) for (const level of [false, true]) {
      const rows = await p.evaluate(measure, [...j, level]), wrong = rows.filter(({ high, l, r }) => high < (level ? 110 : 60) || (j[0] === 'osta' && high > 500 && high < 1.2e4) ? false : level ? (l ?? 0) + (r ?? 0) > 2 : Math.abs((l ?? 0) + (r ?? 0)) / 2 > 6 && l !== null && r !== null); if (wrong.length) bad++;
      console.log(wrong.length ? 'BAD' : 'ok ', j[0], j[1] + '°', level ? 'flying to the right' : 'falling straight down', wrong.length ? `the land goes the wrong way at ${wrong.map(w => `${w.high.toFixed(0)} m (${w.l}, ${w.r})`).join(', ')}` : '');
      if (process.env.V) console.log(rows.map(w => `${w.high.toFixed(0)}:${w.l},${w.r}`).join('  '));
    }
  };
  await Promise.all([work(), work(), work()]); await br.close(); if (bad) process.exitCode = 1;
})();
