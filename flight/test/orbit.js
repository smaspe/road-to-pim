/* In the page: flies the ready-made rockets to orbit doing only what the guide says, with and without skipping ahead. */
const { chromium } = require('../../tools/browser.js');
const C = require('../../career/career-core.js'), W = require('../src/design.js').wren, only = process.argv[2];
const rockets = [['Wren', W], ['Aviary', require('../../rocket-format/example-home.json')], ...['Magpie', 'Pelican', 'Starling', 'Goose', 'Kestrel', 'Albatross'].map(n => [n, (C.NODES).map(s => { try { return C.example(s.id).design; } catch { return null; } }).find(d => d && d.name === n)])];
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1000, height: 640 } }), errors = []; let bad = 0; p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(() => { window.requestAnimationFrame = f => { window.nextFrame = f; return 0; }; }); // this test turns the clock itself
  await p.goto('file://' + __dirname + '/../dist/index.html');
  for (const [name, design] of rockets) for (const [skip, slow] of [[true, 8], [false, 8], [true, 40]]) { // slow: a pilot who takes four seconds over each key
    if (only && only !== name) continue; if (!design) { console.log('BAD no design for', name); bad++; continue; }
    const r = await p.evaluate(({ design, skip, slow }) => {
      let now = window.clockNow || 0; const el = id => document.getElementById(id).textContent, log = []; startFlight(design);
      const key = (k, type = 'keydown') => window.dispatchEvent(new KeyboardEvent(type, { key: k, bubbles: true })), tap = k => { key(k); key(k, 'keyup'); };
      const run = n => { for (let i = 0; i < n; i++) nextFrame(now += 50); };
      run(2); tap(' '); let held = false, last = '', idle = 0;
      for (let i = 0; i < 9000 && !flight.over && !flight.inOrbit; i++) {
        run(2); const head = el('head'), say = el('say'), s = flight;
        if (head !== last) { last = head; log.push(`${s.t | 0}s ${head}`); }
        if (s.warpTo !== null) continue;
        const lean = (s.up - s.vessel.angle) * 57.3, go = /Hold D/.test(say) && lean < s.tip.lean - 1; if (go !== held) { key('d', go ? 'keydown' : 'keyup'); held = go; }
        if (idle-- > 0) continue; idle = s.alt > 45e3 ? slow : 8; // tenths of a second between key presses
        if (/press Space/i.test(say)) tap(' ');
        else if (/Press X/.test(say)) { if (s.burning()) tap('x'); }
        else if (/^Coast/.test(head)) { if (/Press 2/.test(say) && s.hold !== 'forward') tap('2'); else if (skip && /Press N/.test(say)) tap('n'); }
        else if (/^Not high/.test(head)) { if (!s.burning()) tap('z'); }
        else if (/^Round/.test(head)) { if (s.hold !== 'forward') tap('2'); else if (!s.burning()) tap('z'); }
      }
      window.clockNow = now; const o = flight.vessel.landed || flight.over ? null : flight.path()[0].orbit;
      return { ok: flight.inOrbit, over: flight.over, peri: o && (o.peri - 3e5) / 1e3, apo: o && (o.apo - 3e5) / 1e3, log };
    }, { design, skip, slow });
    const ok = r.ok && r.apo < 400; if (!ok) bad++;
    console.log(ok ? 'ok ' : 'BAD', name.padEnd(10), skip ? 'with N   ' : 'without N', slow > 8 ? 'slow' : '    ', r.peri === null ? JSON.stringify(r.over) : `${r.peri.toFixed(0)} x ${r.apo.toFixed(0)} km`, ok ? '' : r.log.join(' | '));
  }
  console.log('page errors', errors); await b.close(); process.exitCode = bad || errors.length ? 1 : 0;
})();
