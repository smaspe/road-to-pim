/* node page-test.js [part]: the sound of the built game, with real keys. Checks what plays, and measures what comes out.
   Parts: fly (launch, pause, settings), land (Pim, crash), builder (parts, launch, back). Build the game first. */
const { chromium } = require('../tools/browser.js'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), P = require('../flight/src/physics.js'), D = require('../flight/src/design.js'), only = process.argv[2], save = process.env.WAV;
let bad = 0; const ok = (is, what) => { if (!is) bad++; console.log(is ? '  ok  ' : 'WRONG ', what); };
const spy = () => { // notes every sound and scene, and listens to the output
  addEventListener('DOMContentLoaded', () => {
    if (!window.Sound) return; window.heard = []; window.scenes = []; const play = Sound.play, scene = Sound.scene, tape = window.tape = []; window.level = 0;
    Sound.play = (n, o) => { heard.push(n); play(n, o); }; Sound.scene = (n, q) => { scenes.push(n); scene(n, q); };
    const t = setInterval(() => { if (!Sound.output) return; clearInterval(t); const s = Sound.context.createScriptProcessor(4096, 1, 1); Sound.output.connect(s); s.connect(Sound.context.destination); s.onaudioprocess = e => { const d = e.inputBuffer.getChannelData(0); let q = 0; for (const v of d) q += v * v; window.level = Math.sqrt(q / d.length); if (window.taping) tape.push(new Float32Array(d)); }; }, 20);
  });
};
const db = v => (20 * Math.log10(v + 1e-9)).toFixed(0) + ' dB';
(async () => {
  const server = http.createServer((q, r) => { try { r.setHeader('content-type', 'text/html'); r.end(fs.readFileSync(path.join(root, decodeURI(q.url.split('?')[0])))); } catch { r.statusCode = 404; r.end(); } }).listen(0), url = `http://localhost:${server.address().port}/`;
  const b = await chromium.launch(), part = (name, f) => only && only !== name ? null : (async () => {
    const c = await b.newContext({ viewport: { width: 1280, height: 760 } }), p = await c.newPage(); p.on('pageerror', e => ok(false, `${name}: ${e.message}`)); await p.addInitScript(spy);
    await f(p, c); await c.close();
  })();
  const heard = (p, n) => p.evaluate(n => heard.filter(x => x === n).length, n), level = async (f, ms = 500) => { let s = 0; for (let i = 0; i < 5; i++) { await f.waitForTimeout(ms / 5); s += await f.evaluate(() => level) / 5; } return s; }, scene = p => p.evaluate(() => Sound.playing);
  const until = async (p, f, ms = 15000) => { try { await p.waitForFunction(f, null, { timeout: ms }); return true; } catch { return false; } };

  await part('fly', async p => {
    await p.goto(url + 'flight/dist/index.html'); await p.waitForTimeout(500); ok(await p.evaluate(() => !Sound.context), 'silent until the first key or click');
    await p.keyboard.press('Space'); await p.waitForTimeout(900); ok(await p.evaluate(() => Sound.context?.state === 'running'), 'the first key wakes it'); ok(await heard(p, 'ignite') === 1, 'ignition once');
    ok(await until(p, () => Sound.playing === 'climb'), 'lift-off starts the climbing music'); await p.waitForTimeout(1500); const loud = await level(p); ok(loud > 0.02 && loud < 0.35, `engine and music: ${db(loud)}`);
    await p.keyboard.press('p'); await p.waitForTimeout(500); const hush = await level(p); ok(hush < loud * 0.6 && await heard(p, 'pause') === 1, `paused: ${db(hush)}, only the music far away`); await p.keyboard.press('p'); await p.waitForTimeout(300); ok(await heard(p, 'go') === 1, 'and back');
    await p.keyboard.press('m'); await p.keyboard.press('2'); await p.waitForTimeout(150); ok(await heard(p, 'open') === 1 && await heard(p, 'set') === 1, 'map and autopilot sound'); await p.keyboard.press('m'); await p.waitForTimeout(100); await p.keyboard.press('1');
    await p.keyboard.press('x'); await p.waitForTimeout(150); ok(await heard(p, 'cutoff') === 1, 'engine cut'); await p.keyboard.press('z'); await p.waitForTimeout(150); ok(await heard(p, 'ignite') === 2, 'and lit again');
    await p.keyboard.press('q'); await p.waitForTimeout(700); ok(await level(p) < 1e-3, 'Q silences everything'); ok(await p.evaluate(() => Sound.context.state === 'suspended'), 'and lets the sound engine sleep'); await p.keyboard.press('q'); await p.waitForTimeout(700); ok(await level(p) > 0.01, 'Q again brings it back');
    await p.click('#sound button'); await p.uncheck('[data-on=music]'); await p.waitForTimeout(100); if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/sound-flight.png' }); ok(await p.evaluate(() => { const s = JSON.parse(localStorage.sound); return s.fx && !s.music; }), 'music off by itself');
    await p.locator('[data-level=fxLevel]').evaluate(e => { e.value = 0.2; e.dispatchEvent(new Event('input', { bubbles: true })); }); await p.waitForTimeout(400); const low = await level(p); ok(low < loud * 0.4, `effects turned down: ${db(low)}`);
    await p.keyboard.press('Escape'); ok(await p.isHidden('.sound-box'), 'Escape closes the box'); await p.keyboard.press('Space'); await p.waitForTimeout(200); ok(await heard(p, 'part') === 1, 'Space still works the rocket, and the ring lets go with a bang');
    await p.reload(); await p.waitForTimeout(400); ok(await p.evaluate(() => !Sound.prefs.music && Sound.prefs.fxLevel === 0.2), 'settings are kept');
  });

  await part('land', async p => {
    const { ascend } = require('../flight/test/pilot.js'), orbit = new P.Sim(D.fromDesign(D.wren)); ascend(orbit); const pim = P.Sim.load(orbit.save()); pim.body = P.moon;
    Object.assign(pim.vessel, { x: 0, y: P.groundAt(P.moon, 0, 1, pim.t) + 90, vx: 2, vy: -6, angle: Math.PI / 2, spin: 0 }); while (pim.stage < 3) pim.fireStage(); pim.debris = []; pim.changed(); pim.maxAlt = 4e6; pim.setHold('back'); pim.throttle = pim.hover;
    const fast = P.Sim.load(pim.save()); fast.throttle = 0; fast.vessel.vy = -60; fast.vessel.y += 300;
    const put = async sim => { await p.evaluate(k => localStorage.setItem('flight-save', k), JSON.stringify({ sim: sim.save(), seen: ['space', 'orbit', 'pim'], design: D.wren })); await p.reload(); await p.waitForTimeout(300); await p.keyboard.press('p'); await p.waitForTimeout(450); await p.keyboard.press('l'); await p.keyboard.press('p'); };
    await p.goto(url + 'flight/dist/index.html'); await put(pim); ok(await until(p, () => heard.includes('thud'), 40000), 'feet touch the ground'); ok(await until(p, () => heard.includes('cheer')), 'landing is cheered'); ok(await until(p, () => Sound.playing === 'moon'), 'Pim has its own music'); console.log('       heard', [...new Set(await p.evaluate(() => heard))].join(' '), '| scenes', (await p.evaluate(() => scenes)).join(' '));
    await put(fast); ok(await until(p, () => heard.includes('alarm')), 'alarm when it is too late to brake'); ok(await until(p, () => heard.includes('boom') && heard.includes('sad')), 'crash'); ok(await until(p, () => Sound.playing === 'lost'), 'and a sad tune after it'); await p.waitForTimeout(300); const e = await level(p); ok(e < 0.3, `no roar left over: ${db(e)}`);
    const n = await heard(p, 'alarm'); await p.waitForTimeout(1200); ok(await heard(p, 'alarm') === n, 'the alarm stops');
  });

  await part('builder', async p => {
    await p.goto(url + 'rocket-builder/dist/index.html'); await p.waitForTimeout(500); ok(await p.locator('.sound-up button').first().isVisible(), 'the start screen has a sound button'); if (process.env.SHOTS) { await p.click('.sound-up button'); await p.screenshot({ path: process.env.SHOTS + '/sound-start.png' }); await p.keyboard.press('Escape'); }
    await p.getByText('Every part, from the start.').click(); await p.click('[data-house=hall]'); await p.waitForTimeout(800); ok(await p.isHidden('.sound-up'), 'and it goes when the builder shows'); ok(await until(p, () => Sound.playing === 'yard'), 'builder music');
    await p.click('[data-group=Tanks]'); await p.focus('[data-type=tank-s1]'); await p.keyboard.press('Enter'); await p.waitForTimeout(100); ok(await heard(p, 'snap') === 1, 'a part snaps on'); await p.click('#undo'); await p.waitForTimeout(100); ok(await heard(p, 'drop') === 1, 'undo takes it off'); if (process.env.SHOTS) { await p.click('#sound button'); await p.screenshot({ path: process.env.SHOTS + '/sound-builder.png' }); await p.keyboard.press('Escape'); }
    await p.fill('#name', 'q quiet'); await p.press('#name', 'q'); ok(await p.evaluate(() => Sound.prefs.fx), 'typing a q in the name does not mute'); await p.click('#launch'); const f = await (await p.waitForSelector('#flight', { state: 'attached' })).contentFrame(); await p.waitForFunction(() => !document.getElementById('flight').hidden); await p.waitForTimeout(1500);
    ok(await p.evaluate(() => !Sound.awakeNow && Sound.context.state === 'suspended'), 'the builder goes quiet in flight'); ok(await f.evaluate(() => Sound.context?.state === 'running' && Sound.playing === 'pad'), 'the launch pad has music at once');
    await p.keyboard.press('Space'); await p.waitForTimeout(1500); ok(await level(f) > 0.02, 'engine'); await p.keyboard.press('p'); await p.waitForTimeout(150); await p.keyboard.press('b'); await p.waitForTimeout(1400); ok(await f.evaluate(() => Sound.context.state === 'suspended'), 'back in the builder the engine is quiet'); ok(await p.evaluate(() => Sound.context.state === 'running'), 'and the builder plays'); 
    await p.keyboard.press('q'); await p.waitForTimeout(300); await p.click('#resume'); await p.waitForTimeout(900); ok(await f.evaluate(() => !Sound.prefs.fx), 'both pages share one setting');
  });
  await b.close(); server.close(); console.log(bad ? bad + ' problems' : 'no problems'); process.exitCode = bad ? 1 : 0;
})();
