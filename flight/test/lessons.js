/* Plays the tutorials in the page. The pilot answers every question, the wrong way first, reads the goal, and then does one of two things:
   asks for the keys at every goal and presses only what the hint names, or, with ALONE=1, flies without any hint, as a pilot who has understood it.
   Also measures that the desk, the heading and the box about the other ship stay as they are, whatever the words.
   node test/lessons.js [lesson, lesson ...]   V=1 prints every instruction, SHOTS=folder takes a picture of every card, WIDE and HIGH set the window, SLOW=seconds before each key, TRIP=1 adds the whole trip.
   WRONG=1 makes the mistakes below instead: each must be noticed, "Take it back" must return to before it, and the tutorial must still be won. */
const { chromium } = require('../../tools/browser.js'), L = require('../src/lessons.js'), V = process.env.V, dir = process.env.SHOTS, slow = +process.env.SLOW || 1, alone = !!process.env.ALONE;
const 
  /* [tutorial, the card after which the pilot goes wrong, the card that must notice it, what the pilot does in every frame] */
  WRONG = [
    ['takeoff', 'Turn height into speed', 'Still going straight up', () => {}],
    ['takeoff', 'The engine stops', 'Higher than you need', s => { if (!s.burning()) tap(' '); }],
    ['orbit', 'Miss the ground', 'That slows you down', s => { if (s.hold !== 'back') tap('3'); else if (!s.burning() && s.vessel.angle && turned(s)) tap('z'); }],
    ['orbit', 'Miss the ground', 'The wrong end goes up', s => { if (s.hold !== 'up') tap('4'); else if (!s.burning() && turned(s)) tap('z'); }],
    ['change', 'Raise one side', 'That slows you down', s => { if (s.hold !== 'back') tap('3'); else if (!s.burning() && turned(s)) tap('z'); }],
    ['change', 'Make it round', 'The wrong side rises', s => { if (s.hold !== 'forward') tap('2'); else if (!s.burning() && turned(s)) tap('z'); }],
    ['change', 'And back down', 'You are getting into the air', s => { if (s.hold !== 'back') tap('3'); else if (!s.burning() && turned(s)) tap('z'); }],
    ['plan', 'See it before you fly it', 'That plan hits the ground', s => { if (s.myBurn.ahead > 0) document.getElementById('way-ahead').click(); else document.querySelector('#row-ahead [data-by="-1"]').click(); }],
    ['transfer', 'Meet the moon', 'Pim is not there yet', s => { if (s.hold !== 'forward') tap('2'); else if (!s.burning() && turned(s)) tap('z'); }],
    ['transfer', 'Nearly there#2', 'You are flying past', s => { if (s.warpTo === null && s.warp < 2) tap('.'); }],
    ['landing', 'Set it down', 'Too fast for this height', s => { if (s.burning()) tap('x'); }],
    ['landing', 'Set it down', 'You are going up again', s => { if (s.hold !== 'back') tap('3'); else if (!s.burning() && s.above < 300) tap('z'); }],
    ['leave', 'Up without air', 'High enough', s => { if (!s.burning()) tap('z'); }],
    ['meet', 'Standing still up here', 'You are drifting apart', s => { const r = s.targetShip && s.rel(s.targetShip); if (r && r.d > 3e4 && s.warpTo === null) tap('n'); }],
    ['dock', 'Come in gently', 'Too fast', () => hold('ArrowRight')],
    ['dock', 'One ship now', 'Your tank is not full', s => { if (s.docked) tap('u'); }],
  ].filter(w => !process.argv[2] || process.argv[2].split(',').includes(w[0]));
const only = process.env.WRONG ? WRONG.slice() : process.argv[2] ? process.argv[2].split(',') : L.LIST.map(l => l.id).filter(id => id !== 'trip' || process.env.TRIP);
(async () => {
  const b = await chromium.launch(); let bad = 0;
  await Promise.all([0, 1, 2, 3].map(async w => {
    for (let id; (id = only.shift());) {
      let wrong = null; if (Array.isArray(id)) { wrong = id; id = wrong[0]; } let part = 0, before = 0, back = 0;
      const p = await b.newPage({ viewport: { width: +process.env.WIDE || 1280, height: +process.env.HIGH || 760 } }), errors = []; p.on('pageerror', e => errors.push(e.message)); if (V) p.on('console', m => console.log('   ', m.text()));
      await p.addInitScript(() => { window.requestAnimationFrame = f => { window.nextFrame = f; return 0; }; });
      await p.goto('file://' + __dirname + '/../dist/index.html'); await p.waitForTimeout(300);
      await p.evaluate(({ id, slow, alone, V }) => {
        let now = 0, held = '', wait = slow; const key = (k, type = 'keydown') => (document.activeElement || document.body).dispatchEvent(new KeyboardEvent(type, { key: k, bubbles: true, cancelable: true }));
        window.tap = k => { key(k); key(k, 'keyup'); }; window.frames = n => { for (let i = 0; i < n; i++) nextFrame(now += 50); };
        const hold = k => { if (k === held) return; if (held) key(held, 'keyup'); if (k) key(k); held = k; };
        const MODE = { 2: 'forward', 3: 'back', 4: 'up', 5: 'match', 6: 'target', 7: 'plan' }; let last = '', real = 0;
        window.hold = hold; window.turned = s => Math.abs(Physics.wrap((s.holdTarget() ?? 0) - s.vessel.angle)) < 0.06; window.V = V; window.finger = k => { window.pressed = k; tap(k === 'Enter' ? 'Enter' : k); held = ''; wait = slow; };
        /* Where things are, and the words when they were first there. Docking for good changes the box by its nature, so that is left out. */
        window.places = {}; const measure = () => {
          const box = id => document.getElementById(id).getBoundingClientRect(), words = `${document.getElementById('head').textContent} | ${document.getElementById('say').textContent}`, note = (what, at) => { (places[what] = places[what] || {})[at] ||= words; };
          const over = (id, side) => { const e = document.getElementById(id); return e['scroll' + side] > e['client' + side] + 1 && !e.hidden; }; for (const [id, side] of [['head', 'Width'], ['say', 'Height'], ['row', 'Width']]) note(`#${id} too small for its words`, over(id, side));
          if (flight.docked) return; note('the desk, height', Math.round(box('desk').height)); note('the heading, from the top', Math.round(box('head').top)); if (box('meet').height) note('the box about the other ship, height', Math.round(box('meet').height));
        };
        /* A card has to fit the window, and its paragraphs are short. */
        window.cramped = {}; window.check = () => {
          const c = document.getElementById('card'), at = c.getBoundingClientRect(), head = document.getElementById('cardhead').textContent; if (!c.offsetParent && !at.height) return;
          if (at.top < 0 || at.left < 0 || at.right > innerWidth || at.bottom > innerHeight || c.scrollHeight > c.clientHeight + 1) cramped[`${head}: ${Math.round(at.height)} px high, from ${Math.round(at.top)}, does not fit`] = 1;
          for (const e of c.querySelectorAll('p span, small span')) if (e.offsetHeight / parseFloat(getComputedStyle(e).lineHeight) > 3.5) cramped[`${head}: more than three lines in one paragraph: ${e.textContent}`] = 1;
        };
        /* Fly on until a card opens, the words change (with V) or `most` frames have gone by. */
        window.fly = (most, talk) => {
          for (let i = 0; i < most; i++) {
            nextFrame(now += 50); real += 0.05; if (i % 4 === 0) measure(); const c = Coach.card; if (c) { hold(''); frames(12); check(); return { card: { still: document.getElementById('still').textContent, head: c.head, say: c.say, kind: c.kind || '', goal: c.goal, ask: c.ask && c.ask.a.map(a => !!a[1]), key: (c.buttons.find(b => b.key === '.') || c.buttons[0]).key || 'Enter' }, real, t: flight.t, speed: flight.speed, h: flight.height }; }
            if (window.slipUp) { slipUp(flight); if (V && i % 100 === 0) console.log(JSON.stringify([flight.t, flight.speed, flight.alt, flight.tip.head, flight.burning(), flight.warp, Coach.goal && Coach.goal.id, flight.lineUp && flight.lineUp() && flight.lineUp().gap])); continue; }
            if (!alone && Coach.goal && document.getElementById('hintword').textContent === 'Hint') { hold(''); tap('h'); frames(12); if (Coach.card) { check(); tap('h'); frames(1); } }
            const s = flight, tip = alone ? Coach.advice || s.tip : s.tip, say = alone ? tip.say : document.getElementById('say').textContent, head = alone ? tip.head : document.getElementById('head').textContent, kind = head.replace(/\d+:\d+/g, '') + say.replace(/[\d.,:]+/g, '');
            const lean = Physics.wrap(s.up - s.vessel.angle) * 57.3;
            if (tip.push) { hold(tip.push.x > 0 ? 'ArrowRight' : tip.push.x < 0 ? 'ArrowLeft' : tip.push.y > 0 ? 'ArrowUp' : 'ArrowDown'); }
            else if (tip.lean !== undefined && tip.lean < 90 && !tip.hold && s.burning()) hold(lean < tip.lean - 1.5 ? 'd' : ''); else if (/Hold G/.test(say)) hold('g'); else if (/press W briefly/.test(say) && s.dockAngle && Math.abs(Physics.wrap((s.holdTarget() ?? 0) - s.vessel.angle)) < 0.08) hold('w'); else if (/Hold W/.test(say)) hold('w'); else if (/Hold S/.test(say)) hold('s');
            else if (/W slows/.test(say) && (tip.now || []).some(n => n[0] === 'Aim for')) { const aim = parseFloat(tip.now.find(n => n[0] === 'Aim for')[1]), fall = -s.climbRate; hold(fall > aim * 1.1 && s.throttle < 1.8 * s.hover ? 'w' : fall < aim * 0.7 && s.throttle > 0.4 * s.hover ? 's' : ''); }
            else hold('');
            if (kind !== last) { last = kind; wait = slow; if (talk) return { head, say, t: s.t, dv: Math.round(s.stages().reduce((a, x) => a + x.dv, 0)), real }; }
            if (alone && s.burning() && tip.done && tip.plan === undefined && tip.done(s)) { tap('x'); continue; }
            if (s.warpTo !== null || (wait -= 0.05) > 0) continue; wait = slow;
            if (id === 'plan') { // a card to fill in and a map to click, with the buttons a player would use
              const at = Coach.goal && Coach.goal.id, on = i => document.getElementById(i), b = s.myBurn; if (!at) continue;
              if (at === 'place' || (at === 'moon' && !b)) { PlanView.open(s.t + 300); continue; }
              if (at === 'round') { if (Math.abs(b.at - s.path()[0].orbit.nextApo(s.t)) > 60) on('at-apo').click(); else document.querySelector('#row-ahead [data-by="1"]').click(); continue; }
              if (at === 'moon') { if (b.ahead < 300) { on('dv-ahead').value = 390; on('dv-ahead').dispatchEvent(new Event('input')); } else b.at += 20; wait = 0; continue; } // dragging it along
              if (/Press B/.test(say) && b && !b.auto) { tap('b'); continue; }
            }
            const m = say.match(/[Pp]ress ([234567])\b/), turning = /turned/.test(say) && Math.abs(Physics.wrap((s.holdTarget() ?? 0) - s.vessel.angle)) > 0.06;
            if (m && s.hold !== MODE[m[1]]) tap(m[1]);
            else if (/Press T/.test(say) && !s.jets) tap('t');
            else if (/Press U/.test(say)) { if (s.docked) tap('u'); }
            else if (/[Pp]ress Space/.test(say)) tap(' ');
            else if (/Press X/.test(say)) { if (s.burning()) tap('x'); }
            else if (/[Pp]ress Z|^Z for full/.test(say) && !turning && !/In \d+:\d+, press Z|ready to press Z/.test(say)) { if (!s.burning()) tap('z'); }
            else if (/Press N/.test(say) && !s.burning()) tap('n');
            else if (/ress \. (to speed|for faster)/.test(say) && s.warp < 2) tap('.');
          }
          return null;
        };
        Coach.start(id); const draw = [Scene.draw, MapView.draw]; let turn = 0; [Scene, MapView].forEach((o, i) => { o.draw = (...a) => { if (window.look || turn++ % 5 === 0) draw[i](...a); }; }); // most frames need no picture
      }, { id, slow, alone, V });
      const lesson = L.lesson(id), seen = []; let end = null, stuck = 0, real = 0, n = 0;
      while (!end) {
        const r = await p.evaluate(V => fly(1200, V), !!V); if (!r) { if (V) console.log(id, 'waiting:', await p.evaluate(() => `${Math.round(flight.t)} s, ${Math.round(flight.alt)} m up, ${Math.round(flight.speed)} m/s, time ${flight.rate} x, over ${JSON.stringify(flight.over)}, landed ${flight.vessel.landed}, parts ${flight.vessel.parts.map(p => p.id)}`)); if (++stuck > (id === 'trip' ? 12 : 6)) break; continue; } real = r.real;
        if (!r.card) { if (V) console.log(`${id} ${r.t.toFixed(0).padStart(7)} dv ${String(r.dv).padStart(5)} | ${r.head} | ${r.say}`); continue; }
        stuck = 0; seen.push(r.card.head); if (V) console.log(`${id} ${r.t.toFixed(0).padStart(7)}  ${r.card.head}${r.card.goal ? ' > ' + r.card.goal : ''} (${r.speed.toFixed(1)} m/s, ${r.h.toFixed(0)} m)`);
        if (dir) { await p.evaluate(() => { look = true; frames(1); look = false; }); await p.screenshot({ path: `${dir}/${id}-${String(++n).padStart(2, '0')}-${r.card.head.replace(/\W+/g, '-')}.png` }); }
        if (wrong && part === 1 && (r.card.kind || r.card.head === wrong[2])) { // the mistake was made; was it noticed?
          if (r.card.head !== wrong[2]) { end = { ...r.card, kind: 'lose' }; continue; } part = 2; before = r.t;
          back = await p.evaluate(() => { window.slipUp = null; const b = [...document.querySelectorAll('#card button')].find(b => b.textContent === 'Take it back'); if (!b) return null; b.click(); hold(''); frames(12); return flight.t; }); if (back === null) break; continue;
        }
        if (r.card.kind) { end = r.card; continue; }
        if (r.card.ask) { const right = r.card.ask.indexOf(true); for (const i of [...r.card.ask.keys()].filter(i => i !== right).concat(right)) { await p.evaluate(k => { tap(k); frames(1); check(); }, String(i + 1)); if (dir && i !== right) await p.screenshot({ path: `${dir}/${id}-${String(n).padStart(2, '0')}-answer-${i + 1}.png` }); } await p.evaluate(() => frames(10)); if (dir) await p.screenshot({ path: `${dir}/${id}-${String(n).padStart(2, '0')}-right.png` }); }
        await p.evaluate(k => finger(k), r.card.key);
        if (wrong && !part && seen.filter(h => h === wrong[1].split('#')[0]).length === +(wrong[1].split('#')[1] || 1) && r.card.head === wrong[1].split('#')[0]) { part = 1; await p.evaluate(f => { window.slipUp = eval(f); }, wrong[3].toString()); }
      }
      const cramped = Object.keys(await p.evaluate(() => window.cramped)), tight = cramped.map(c => `\n      ${c}`).join('');
      if (wrong) { const ok = !tight && part === 2 && back < before && end && end.kind === 'win' && !errors.length; if (!ok) bad++; console.log(ok ? 'ok ' : 'BAD', id.padEnd(9), wrong[2], part === 2 ? `noticed, and taken back from ${before.toFixed(0)} to ${back === null ? 'nowhere' : back.toFixed(0)} s;` : 'never noticed;', end ? `${end.head}. ${end.say}` : 'stuck', tight, errors.join(' | ')); await p.close(); continue; }
      const missed = lesson.goals.filter(g => !g.when && !seen.includes(g.head)).map(g => g.id), slips = lesson.goals.flatMap(g => g.slips || []).filter(m => seen.includes(m.head)).map(m => m.head), moves = Object.entries(await p.evaluate(() => places)).filter(([, at]) => Object.keys(at).length > 1), ok = end && end.kind === 'win' && !moves.length && !missed.length && !slips.length && !tight && !errors.length; if (!ok) bad++;
      console.log(ok ? 'ok ' : 'BAD', id.padEnd(9), `${(real / 60).toFixed(1)} min`, `${seen.length - 1} cards`, end ? `${end.head}. ${end.say}` : 'stuck at: ' + await p.evaluate(() => document.getElementById('head').textContent + ' | ' + document.getElementById('say').textContent), missed.length ? 'never came: ' + missed : '', slips.length ? 'called a mistake: ' + slips : '', moves.map(([what, at]) => `\n      ${what} changes: ` + Object.entries(at).map(([px, words]) => `\n        ${px} px at ${words}`).join('')).join(''), tight, errors.join(' | '));
      await p.close();
    }
  }));
  await b.close(); process.exitCode = bad ? 1 : 0;
})();
