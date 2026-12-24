/* Flies the built page with real key presses, following the on-screen guide, and takes pictures. */
const { chromium } = require('../../tools/browser.js');
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: +process.argv[2] || 1280, height: +process.argv[3] || 760 } });
  const bad = []; p.on('pageerror', e => bad.push(e.message)); p.on('console', m => m.type() === 'error' && !/ERR_|Failed to load/.test(m.text()) && bad.push(m.text()));
  await p.goto('file://' + __dirname + '/../dist/index.html'); await p.waitForTimeout(800);
  const shot = n => p.screenshot({ path: `/tmp/f-${n}.png` }), get = f => p.evaluate(f), key = k => p.keyboard.press(k);
  const state = () => get(() => { const s = window.flight, o = s.vessel.landed || s.over ? null : s.path()[0].orbit; return { t: s.t, alt: s.alt, lean: (s.up - s.vessel.angle) * 57.2958, want: s.tip.lean, apo: o && o.apo - 3e5, peri: o && o.peri - 3e5, stage: s.stage, burn: s.burning(), orbit: s.inOrbit, over: s.over, head: document.getElementById('head').textContent }; });
  await shot('pad'); await key('Space'); await p.waitForTimeout(2500); await shot('liftoff');
  await key('.'); await key('.');
  let s, held = false, n = 0, mid = false;
  while (n++ < 3000) {
    s = await state(); if (s.over || s.orbit) break;
    if (s.head === 'Out of fuel') { await p.keyboard.up('d'); held = false; await key('Space'); await p.waitForTimeout(250); await shot('staging'); await key('.'); await key('.'); continue; }
    if (s.head.startsWith('Climb')) { const go = s.lean < s.want - 1; if (go !== held) { await (go ? p.keyboard.down('d') : p.keyboard.up('d')); held = go; } if (!mid && s.alt > 8e3) { mid = true; await shot('climb'); } }
    else if (held) { await p.keyboard.up('d'); held = false; }
    if (s.head === 'High enough' && s.burn) { await key('x'); await key('2'); console.log('cut', JSON.stringify(s)); }
    if (s.head.startsWith('Coast')) { await key('n'); await p.waitForTimeout(1500); await key('m'); await p.waitForTimeout(400); await shot('map-coast'); await key('m'); }
    if (s.head.startsWith('Round') && !s.burn) { await key('2'); await p.waitForTimeout(3000); await key('z'); await p.waitForTimeout(500); await shot('burn'); }
    await p.waitForTimeout(40);
  }
  await key('x'); await p.waitForTimeout(700); console.log('end', JSON.stringify(await state())); await shot('orbit');
  await key('m'); await p.waitForTimeout(1200); await shot('map-orbit');
  console.log('page errors', bad); await b.close();
})();
