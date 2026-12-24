/* In the page: to another world and home, pressing only the keys the guide names. node test/trip-page.js [goals] (pim, or pim/teeth for a region there, and osta/saffron for the way home) takes pictures of each new instruction when SHOTS names a folder. */
const { chromium } = require('../../tools/browser.js');
const P = require('../src/physics.js'), D = require('../src/design.js'), { ascend } = require('./pilot.js'), { ROCKETS } = require('./trip.js');
const route = (process.argv[2] || 'rusk').split(','), dir = process.env.SHOTS, design = ROCKETS[process.argv[3] || 'rusk'], o = new P.Sim(D.fromDesign(design)); ascend(o, undefined, 60e3, process.argv[3] === 'ion' ? 1 : 2);
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: +process.env.WIDE || 1280, height: +process.env.HIGH || 760 } }), errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(k => { localStorage.setItem('flight-save', k); window.requestAnimationFrame = f => { window.nextFrame = f; return 0; }; }, JSON.stringify({ sim: o.save(), seen: ['space', 'orbit'], design }));
  await p.goto('file://' + __dirname + '/../dist/index.html'); await p.waitForTimeout(500);
  await p.evaluate(() => {
    let now = 0; const key = (k, type = 'keydown') => window.dispatchEvent(new KeyboardEvent(type, { key: k, bubbles: true }));
    window.tap = k => { key(k); key(k, 'keyup'); }; window.run = (n, ms = 50) => { for (let i = 0; i < n; i++) nextFrame(now += ms); };
    window.words = () => [document.getElementById('head').textContent, document.getElementById('say').textContent];
    let held = false, last = '', idle = 0;
    window.letGo = () => { if (held) key('d', 'keyup'); held = false; };
    /* Fly on until the words change in kind, or something ends. Returns the new words. */
    window.fly = most => {
      for (let i = 0; i < most; i++) {
        run(1); const [head, say] = words(), s = flight, kind = head.replace(/\d+:\d+/g, '') + say.replace(/[\d.,:]+/g, '').replace(/(days|h|km|m) /g, '');
        const lean = Physics.wrap(s.up - s.vessel.angle) * 57.3, go = s.tip.lean !== undefined && s.tip.lean < 90 && !s.tip.hold && s.burning() && lean < s.tip.lean - 1.5; if (go !== held) { key('d', go ? 'keydown' : 'keyup'); held = go; }
        if (kind !== last) { last = kind; idle = 10; return { head, say, end: s.over || ((s.vessel.landed || (s.body.gas && s.goal === s.body.id && s.inOrbit && !s.burning())) && s.body.id), t: s.t, dv: Math.round(s.stages().reduce((a, x) => a + x.dv, 0)), hold: s.hold, goal: s.goal, body: s.body.id, down: (a => a == null ? '' : Physics.regionAt(s.body, a)?.id + ' ' + (Physics.wrap(Math.PI / 2 - a) * 57.3).toFixed(1))(LandView.down(s)) }; }
        if (s.over || s.warpTo !== null || idle-- > 0) continue; idle = 10;
        const m = say.match(/Press ([237])\b/);
        if (m && s.hold !== { 2: 'forward', 3: 'back', 7: 'plan' }[m[1]]) tap(m[1]);
        else if (/Press Space/.test(say)) tap(' ');
        else if (/Press X/.test(say)) { if (s.burning()) tap('x'); }
        else if (/[Pp]ress Z|^Z for full/.test(say) && !/In \d+:\d+, press Z|ready to press Z/.test(say)) { if (!s.burning()) tap('z'); }
        else if (/Press N/.test(say) && !s.burning()) tap('n');
        else if ((/Press \. to speed/.test(say) || s.body.id === 'osta' && s.stage > 2 && s.forced) && s.warp < 2) tap('.');
      }
      return null;
    };
    tap('p'); run(12); tap('l'); run(2); tap('p'); run(3); // loading is on the pause
  });
  let n = 0; const shot = async name => { if (dir) { await p.evaluate(m => { letGo(); run(m ? 50 : 6, 50); }, /^map/.test(name)); await p.screenshot({ path: `${dir}/${String(++n).padStart(2, '0')}-${name.replace(/\W+/g, '-').slice(0, 40)}.png` }); } };
  const seen = new Set();
  for (const stop of [...route, ...route.at(-1).startsWith('osta') ? [] : ['osta']]) {
    const [goal, region] = stop.split('/'); if (region || goal !== 'osta' || (await p.evaluate(() => flight.body.gas))) { await p.evaluate(g => { tap('e'); run(2); }, goal); if (!n) await shot('choose'); await p.click('#trip-' + goal); if (region) await p.click('#region-' + region); else await p.evaluate(() => { if (document.getElementById('trips').open) tap('e'); }); }
    let r, stuck = 0;
    for (;;) {
      r = await p.evaluate(() => fly(2500)); if (!r) { if (++stuck > 4) break; continue; } stuck = 0;
      if (process.env.V) console.log(`${(r.t / 3600).toFixed(1).padStart(7)} h ${r.body.padEnd(5)} dv ${String(r.dv).padStart(5)} | ${r.head} | ${r.say}${r.down ? ' | down in ' + r.down : ''}`);
      const id = r.body + r.head.replace(/[\d:]+/g, ''); if (dir && !seen.has(id)) { seen.add(id); await shot(r.body + '-' + r.head); if (/Next stop|On the way|course|Small|Slow down at|orbit round|Burn for/.test(r.head)) { await p.evaluate(() => tap('m')); await shot('map-' + r.head); await p.evaluate(() => { tap('f'); tap('f'); }); await shot('map2-' + r.head); await p.evaluate(() => { while (!/your ship/.test(document.getElementById('toast').textContent)) tap('f'); tap('m'); }); } }
      if (r.end && (r.end === goal || r.end.type)) break;
    }
    const down = await p.evaluate(() => flight.region?.id); if (region && down !== region) { console.log('BAD', stop, 'came down in', down); process.exitCode = 1; }
    if (dir) await shot('down-' + down);
    console.log(r && r.end === goal ? 'ok ' : 'BAD', stop, down, r ? JSON.stringify(r) : 'stuck: ' + (await p.evaluate(() => words().join(' | ')))); if (!r || r.end !== goal) { process.exitCode = 1; break; }
  }
  console.log('page errors', errors); if (errors.length) process.exitCode = 1; await b.close();
})();
