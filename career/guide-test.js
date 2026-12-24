// node guide-test.js [names]: a new player flies by the guide's words alone, and does nothing else. TALK=1 prints them all.
// The guide must work towards what the career asks for, never ask a rocket for more than it can do, and bring the crew home.
const { chromium } = require('../tools/browser.js'), path = require('path'), assert = require('assert'), C = require('./career-core.js');
const root = process.env.GAME_ROOT || path.join(__dirname, '..'), make = (list, pairs = []) => C.build('Test', list, pairs), example = id => C.example(id).design;
const after = (earned, unlocked = 'start') => ({ ...C.create('test'), earned: earned ? earned.split(' ') : [], unlocked: unlocked.split(' ') });
const HOPS = 'liftoff air5 back5 air20', SPACE = HOPS + ' space spacecrew', simple = ['pod-s', 'chute-s^', 'decoupler-s'], fins = [['fin-s', 3, 'low']];
// name: [rocket, career or null for the sandbox, what the goal line must say, lowest and highest top in km, how it ends]
const FLIGHTS = {
  'Sparrow, first flight': [example('start'), after(''), /above 5 km and land safely/, 15, 45, 'home'],
  'Sparrow for 20 km': [example('start'), after('liftoff air5 back5'), /above 20 km and land safely/, 20, 45, 'home'],
  'Sparrow for space': [example('start'), after(HOPS), /above 45 km and land safely|see how high it gets/, 20, 45, 'home', 'This rocket falls short'],
  'Swift for 20 km': [example('staging'), after('liftoff air5 back5', 'start staging'), /above 20 km/, 45, 90, 'home'],
  'Swift for space': [example('staging'), after(HOPS, 'start staging'), /above 45 km and land safely/, 46, 90, 'home'],
  'Swift for orbit': [example('staging'), after(SPACE, 'start staging'), /reach orbit and|see how high it gets/, 46, 400, 'home', 'This rocket falls short'],
  'Starling for space': [example('tanks'), after(HOPS, 'start staging tanks'), /above 45 km and land safely/, 46, 90, 'home'],
  'Kestrel for orbit': [example('vacuum'), after(SPACE, 'start staging tanks vacuum'), /reach orbit and/, 46, 400, 'orbit'],
  'Sparrow in the sandbox': [example('start'), null, /fly high/, 15, 45, 'home'],
  'Swift in the sandbox': [example('staging'), null, /fly high/, 46, 90, 'home'],
  'Two weak stages in the sandbox': [make([...simple, 'tank-s1', 'engine-s', 'decoupler-s', 'tank-s1', 'engine-s'], [['fin-s', 6, 'low']]), null, /./, 46, 400, 'home'],
  'One stage, no decoupler': [make(['pod-s', 'chute-s^', 'tank-s2', 'engine-s'], [['fin-s', 2, 'low']]), null, /fly high/, 46, 400, 'home'],
  'No parachute in the sandbox': [make(['pod-s', 'tank-s1', 'engine-s'], [['fin-s', 1, 'low']]), null, /fly high/, 10, 60, 'lost'],
  'Too heavy in the sandbox': [make([...simple, 'tank-s4', 'tank-s4', 'tank-s4', 'tank-s4', 'engine-s-vac']), null, /./, 0, 1, 'stays', 'Too heavy to lift off'],
  'One big stage in the sandbox': [make([...simple, 'tank-s4', 'engine-s'], fins), null, /reach orbit/, 46, 400, 'orbit'],
  'Kestrel in the sandbox': [example('vacuum'), null, /reach orbit/, 46, 400, 'orbit']
};
/* Runs in the page. */
function obey({ design, state, wide }) {
  let now = 0, held = false, last = '', idle = 0; const said = [], bad = [], $ = id => document.getElementById(id), shown = id => $(id).hidden ? '' : $(id).textContent;
  if (state) Hop.task = sim => Career.task(state, sim);
  startFlight(design, state ? Career.newLog(state) : null);
  const key = (k, type = 'keydown') => window.dispatchEvent(new KeyboardEvent(type, { key: k, bubbles: true })), tap = k => { key(k); key(k, 'keyup'); }, run = n => { for (let i = 0; i < n; i++) nextFrame(now += 50); };
  run(2); const s = flight; let wait = 0, deskHigh = $('desk').offsetHeight;
  while (!s.over && !s.inOrbit && !(s.launched && s.vessel.landed && s.t > 20) && ++wait < 9000) {
    run(2); const head = $('head').textContent, say = $('say').textContent, words = [head, shown('aim'), say, s.launched ? '' : shown('now0'), s.launched ? '' : shown('now1')].filter(Boolean).join(' | ');
    if (state && s.log.flew) for (const id of Career.watch(s, new Set(state.earned))) state.earned.push(id); // the career moves on during the flight
    if (words !== last) {
      last = words; said.push({ t: s.t, words, head, say, where: `${s.t.toFixed(0).padStart(4)} s ${(s.alt / 1e3).toFixed(1).padStart(6)} km ${s.climbRate.toFixed(0).padStart(5)} m/s` });
      for (const id of ['head', 'aim', 'say']) if (!$(id).hidden && ($(id).scrollHeight > $(id).clientHeight + 1 || $(id).scrollWidth > $(id).clientWidth + 1)) bad.push(`does not fit at ${wide}: ${$(id).textContent}`);
      if ($('desk').offsetHeight !== deskHigh) bad.push('the desk changes height: ' + words);
      if (/Press Z|full power/.test(say) && s.launched && !s.vessel.engines().length) bad.push('asks an empty rocket for power: ' + words);
    }
    if (s.warpTo !== null) continue;
    const tilt = (s.up - s.vessel.angle) * 57.3, go = /Hold D/.test(say) && tilt < s.tip.lean - 1; if (go !== held) { key('d', go ? 'keydown' : 'keyup'); held = go; }
    if (!s.launched && wait > 200) break; if (idle-- > 0) continue; idle = 8;
    if (/Press N/.test(say)) tap('n'); else if (/Press \./.test(say)) tap('.'); else if (/press Space/i.test(say)) tap(' '); else if (/Press X/.test(say)) { if (s.burning()) tap('x'); } else if (/Press 2/.test(say) && s.hold !== 'forward') tap('2'); else if (/Press 3/.test(say) && s.hold !== 'back') tap('3'); else if (/Press Z|full power/i.test(say) && !s.burning()) tap('z');
  }
  const pod = s.vessel.parts.some(p => p.kind === 'pod');
  return { said, bad, top: s.maxAlt / 1e3, t: s.t, end: s.over || !pod ? 'lost' : s.inOrbit ? 'orbit' : s.maxAlt < 100 ? 'stays' : s.vessel.landed ? 'home' : 'still flying', g: s.why, plan: Hop.plan(s) };
}
(async () => {
  const b = await chromium.launch(), only = process.argv.slice(2), WIDTHS = [1280, 1000, 1440]; let n = 0, failed = 0;
  const jobs = Object.entries(FLIGHTS).filter(([name]) => !only.length || only.some(x => name.includes(x)));
  assert(jobs.length, 'no flight has such a name');
  await Promise.all([0, 1, 2, 3].map(async () => {
    while (jobs.length) {
      const [name, [design, state, goal, low, high, end, first]] = jobs.shift(), wide = WIDTHS[n++ % 3], p = await b.newPage({ viewport: { width: wide, height: 720 } }), bad = [];
      p.on('pageerror', e => bad.push(e.message));
      await p.addInitScript(() => { window.requestAnimationFrame = f => { window.nextFrame = f; return 0; }; });
      await p.goto('file://' + path.join(root, 'flight/dist/index.html')); await p.addScriptTag({ path: path.join(__dirname, 'career-core.js') });
      const r = await p.evaluate(obey, { design, state, wide }); await p.close(); bad.push(...r.bad);
      const say = (ok, text) => { if (!ok) bad.push(text); }, up = r.said.filter(x => !/Safely down|On the ground|Flight over/.test(x.head));
      say(r.end === end, `ends ${r.end}, not ${end}`); say(r.top >= low && r.top <= high, `top at ${r.top.toFixed(1)} km`);
      const lost = up.find(x => !goal.test(x.words) && !(end === 'orbit' && x === r.said.at(-1))); say(!lost, 'the goal is missing or wrong: ' + lost?.words); if (first) say(r.said[0].head === first, 'starts with ' + r.said[0].head);
      if (end !== 'orbit') say(!r.said.some(x => /round out|periapsis/i.test(x.head + x.say) || (low < 45 && /apoapsis/.test(x.say))), 'orbit advice for a hop');
      for (const [i, x] of r.said.entries()) { say(x.head.length <= 28 && x.say.length <= 105 && !/\d/.test(x.say.replace(/Press \d|above \d+ km/g, '')), 'words: ' + x.words); const back = r.said.slice(i + 2).find(y => y.words === x.words && y.t - x.t < 5); say(!back, 'flickers: ' + x.words); }
      if (bad.length) failed++;
      console.log(`${bad.length ? 'FAIL' : 'ok  '} ${name.padEnd(32)} top ${r.top.toFixed(1).padStart(6)} km, ${r.end} after ${r.t.toFixed(0)} s${r.plan.top ? `, could reach ${(r.plan.top / 1e3).toFixed(0)} km` : ''}`);
      for (const x of [...new Set(bad)]) console.log('       ' + x); if (process.env.TALK || bad.length) for (const x of r.said.slice(0, 40)) console.log(`     ${x.where}: ${x.words}`);
    }
  }));
  await b.close(); assert.equal(failed, 0, `${failed} flights went wrong`); console.log('The guide leads every rocket to what it can do, and home again.');
})().catch(e => { console.error(e.message); process.exit(1); });
