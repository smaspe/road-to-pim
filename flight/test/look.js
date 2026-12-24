/* In the page, with a real mouse: dragging the view and the map to look around, in flight, on a pause, on a tutorial card and beside a station,
   and the ways back to the ship. node test/look.js */
const { chromium } = require('../../tools/browser.js'), assert = require('assert');
const P = require('../src/physics.js'), D = require('../src/design.js');
/* A ship at a place on a world, landed (above 0) or on a round orbit. */
function ship(world, deg, above) {
  const s = new P.Sim(D.fromDesign(D.wren)), v = s.vessel, b = P.bodies[world], a = P.wrap(Math.PI / 2 - deg * Math.PI / 180), r = b.radius + P.heightAt(b, a) + (above || 3), sp = above ? Math.sqrt(b.mu / r) : -b.spin * r; // on the ground it moves with the land
  v.landed = false; s.launched = true; s.body = b; while (s.stage < 3) s.fireStage(); s.debris = []; s.throttle = 0; s.maxAlt = 4e6;
  Object.assign(v, { x: r * Math.cos(a), y: r * Math.sin(a), vx: sp * Math.sin(a), vy: -sp * Math.cos(a), angle: a }); s.changed(); return s.save();
}
(async () => {
  const br = await chromium.launch(), errors = [];
  const open = async sim => {
    const p = await br.newPage({ viewport: { width: 1280, height: 760 } }); p.on('pageerror', e => errors.push(e.message));
    if (sim) await p.addInitScript(k => localStorage.setItem('flight-save', k), JSON.stringify({ sim, seen: ['space', 'orbit', 'pim'], design: D.wren }));
    await p.goto('file://' + __dirname + '/../dist/index.html'); await p.waitForTimeout(400);
    const q = {
      p, key: async k => { await p.keyboard.press(k); await p.waitForTimeout(450); }, wait: ms => p.waitForTimeout(ms), ours: () => p.evaluate(() => Scene.view().ours), back: () => p.locator('#back').isVisible(), card: () => p.locator('#card').isVisible(),
      drag: async (x, y, dx, dy, held) => { await p.mouse.move(x, y); await p.mouse.down(); for (let i = 1; i <= 6; i++) await p.mouse.move(x + dx * i / 6, y + dy * i / 6); if (!held) await p.mouse.up(); await p.waitForTimeout(120); },
    };
    if (sim) { await q.key('p'); await q.key('l'); await q.key('p'); } return q;
  };
  const near = (a, b, say, by = 3) => assert(Math.abs(a - b) <= by, `${say}: ${a}, expected ${b}`);

  { // on the ground, with time running
    const q = await open(ship('pim', 20)); await q.wait(800); const a = await q.ours(); assert(!await q.back(), 'a way back with nothing to go back to');
    await q.drag(600, 100, 3, 2); near((await q.ours())[0], a[0], 'a press that hardly moves drags'); assert(!await q.back());
    await q.drag(700, 100, -300, 60); let b = await q.ours(); near(b[0], a[0] - 300, 'the ship moves with the mouse', 6); near(b[1], a[1] + 60, 'and down', 6); assert(await q.back(), 'no way back');
    const s = await q.p.evaluate(() => { const v = flight.vessel, b = flight.body; return Physics.heightAt(b, Math.atan2(v.y, v.x)); });
    await q.wait(600); near((await q.ours())[0], b[0], 'it stays where it was put', 1);
    for (let i = 0; i < 30; i++) await q.drag(1000, 300, -700, 0); b = await q.ours(); assert(b[0] < -1280 * 4 && b[0] > -1280 * 7, 'six screens to the side, not ' + b[0]);
    await q.drag(600, 90, 0, 400); await q.drag(600, 500, 0, -470); await q.drag(600, 500, 0, -470); await q.drag(600, 500, 0, -470); // down into the ground: there is always some of the land above the rock
    const top = await q.p.evaluate(() => { const c = document.getElementById('view'), d = c.getContext('2d').getImageData(c.width / 2, 0, 1, c.height).data; let n = 0; while (n < c.height && d[n * 4] < 90) n++; return n / c.height; }); assert(top > 0.1 && top < 0.6, 'the ground starts at ' + top);
    await q.key('f'); await q.wait(1200); b = await q.ours(); near(b[0], a[0], 'F brings the ship back', 1.5); near(b[1], a[1], 'and its height', 1.5); assert(!await q.back()); assert(Number.isFinite(s));
    // the button does the same; so does steering, once the ship is out of the picture
    await q.drag(1000, 300, -700, 0); await q.p.click('#back'); await q.wait(1200); near((await q.ours())[0], a[0], 'the button', 1.5);
    await q.drag(700, 300, -200, 0); await q.key('a'); near((await q.ours())[0], a[0] - 200, 'steering leaves a ship in view where it is', 6);
    await q.drag(1000, 300, -700, 0); await q.p.keyboard.down('d'); await q.wait(1300); await q.p.keyboard.up('d'); near((await q.ours())[0], a[0], 'steering brings back a ship out of view', 6);
    // zooming in keeps the place in the middle
    await q.drag(800, 300, -300, 0); b = await q.ours(); await q.key('-'); near((await q.ours())[0] - a[0], (b[0] - a[0]) * 0.8, 'zooming out', 6); await q.key('+'); await q.key('f'); await q.wait(1200);
    // on the pause the card makes room, and any key of the card brings it back first
    await q.key('p'); assert(await q.card()); await q.drag(200, 480, 350, -200, true); assert(!await q.card(), 'the card is in the way'); await q.p.mouse.up(); await q.wait(300); assert(!await q.card()); assert(await q.back());
    near((await q.ours())[0], a[0] + 350, 'dragging on a pause', 6); await q.key('p'); await q.wait(900); assert(await q.card(), 'P brings the card back'); near((await q.ours())[0], a[0], 'and the ship', 1.5); await q.key('p'); assert(!await q.card(), 'P carries on');
    await q.key('p'); await q.drag(200, 480, 350, -200); await q.p.click('#back'); await q.wait(500); assert(await q.card(), 'the button works through the sheet'); assert(await q.p.evaluate(() => !!document.activeElement.closest('#card')), 'the keys are back on the card'); await q.key('Enter'); assert(!await q.card(), 'Enter carries on');
    await q.p.close();
  }
  { // the darkness over a globe is a number wherever it lies and however far the view is zoomed out (rounding once took it past the edge)
    const q = await open(ship('osta', 70)), bad = await q.p.evaluate(() => { let n = 0; for (let i = 0; i < 20000; i++) if (Light.globe(flight.body, 1280, 595, (i * 37) % 1280, (i * 53) % 900, 60 + (i * 17) % 900, i / 100).dark.some(d => !(d >= 0 && d <= 1))) n++; return n; }); assert(bad === 0, `no darkness in ${bad} of 20000 views`); await q.p.close();
  }
  for (const [world, above] of [['osta', 0], ['pim', 0], ['crumb', 0], ['osta', 9e4], ['pim', 3000]]) { // zooming out until the whole world is in view, and back with one key
    const q = await open(ship(world, 70, above)), say = `${world}, ${above} m up`, z = () => q.p.evaluate(() => Scene.view().z), a = await z(), R = P.bodies[world].radius;
    for (let i = 0; i < 70; i++) await q.p.keyboard.press('-'); await q.wait(300); const b = await z(), H = 595; assert(b * (2 * R + above) < 0.45 * H && b * (2 * R + above) > 0.25 * H, `${say}: the world is ${Math.round(b * 2 * R)} pixels wide`);
    const row = await q.p.evaluate(([R, z]) => { const c = document.getElementById('view'), y = Math.round(Scene.view().cy + (flight.alt + R) * z), d = c.getContext('2d').getImageData(0, y, c.width, 6).data, lit = (x, row) => { const i = (row * c.width + x) * 4; return d[i] + d[i + 1] + d[i + 2] > 190; }, on = []; for (let x = 260; x < 1020; x++) if (lit(x, 0) && lit(x, 5)) on.push(x); /* two rows, as a star is in one of them at most */ return [on[0], on[on.length - 1]]; }, [R, b]);
    assert(row[0] > 640 - R * b * 1.12 - 8 && row[1] < 640 + R * b * 1.12 + 8 && row[1] - row[0] > R * b, `${say}: seen from ${row}, and it should be ${Math.round(2 * R * b)} wide round 640`); assert(await q.back(), say);
    for (const [i, off] of (await q.p.evaluate(() => { // the night on a whole globe ends on its edge just where it does on the ground
      const b = flight.body, W = 1280, H = 595, r = 200, x = 640, y = 330, sun = 0.7, { line: [x0, y0, x1, y1], dark } = Light.globe(b, W, H, x, y, r, sun), out = [];
      for (let i = 0; i < 24; i++) { const a = i / 24 * 2 * Math.PI, k = ((x + r * Math.sin(a) - x0) * (x1 - x0) + (y - r * Math.cos(a) - y0) * (y1 - y0)) / ((x1 - x0) ** 2 + (y1 - y0) ** 2), n = Math.min(30.999, Math.max(0, k * 31)), j = Math.floor(n); out.push([i, Math.abs(dark[j] + (dark[j + 1] - dark[j]) * (n - j) - 1 + Light.lightOf(b, Math.asin(Math.cos(a - sun)) * 180 / Math.PI))]); }
      return out; }))) assert(off < 0.2, `${say}: the night is off by ${off.toFixed(2)} at ${i * 15} degrees`);
    await q.key('f'); await q.wait(1500); near(await z(), a, say, a * 0.02); assert(!await q.back(), say); await q.p.close();
  }
  { // in orbit the world below moves too, and stays in view
    const q = await open(ship('pim', 30, 3e4)); const a = await q.ours(); await q.drag(700, 100, -250, 80); const b = await q.ours(); near(b[0], a[0] - 250, 'in orbit', 6); near(b[1], a[1] + 80, 'in orbit', 6);
    for (let i = 0; i < 4; i++) await q.drag(1000, 300, -700, 0); assert((await q.ours())[0] > -200, 'too far to the side in orbit'); await q.key('f'); await q.wait(1200); near((await q.ours())[0], a[0], 'back in orbit', 1.5);
    // the map: a drag moves it and chooses nothing, a click still chooses
    await q.key('m'); const goal = () => q.p.evaluate(() => flight.goal), find = () => q.p.evaluate(() => { for (let y = 60; y < 560; y += 6) for (let x = 60; x < 1000; x += 6) { const w = MapView.pick(x, y); if (w && w.id === 'osta') return [x, y]; } }), was = await goal();
    for (let i = 0; i < 24 && !await find(); i++) await q.key('-'); const w = await find(); assert(w, 'Loam is not on the map');
    const dx = w[0] > 500 ? -120 : 120, dy = w[1] > 300 ? -90 : 90; await q.drag(w[0] + 6, w[1] + 6, dx, dy); assert.strictEqual(await goal(), was, 'a drag chose a world'); assert(await q.back()); const m = await find(); near(m[0], w[0] + dx, 'the map moves with the mouse', 12); near(m[1], w[1] + dy, 'the map moves with the mouse', 12);
    await q.key('f'); assert(!await q.back()); const c = await find(); near(c[0], w[0], 'F centres the map', 12);
    for (let i = 0; i < 70; i++) await q.p.keyboard.press('-'); await q.wait(200); const all = await q.p.evaluate(() => { const s = new Set(); for (let y = 6; y < 590; y += 6) for (let x = 6; x < 1000; x += 6) { const w = MapView.pick(x, y); if (w) s.add(w.id); } return [...s]; }); for (const id of ['sun', 'rusk']) assert(all.includes(id), `the map shows only ${all}`); for (let i = 0; i < 6 && !await find(); i++) await q.key('f'); assert(await find(), 'F does not lead back to Loam');
    const spot = await q.p.evaluate(() => { for (let y = 60; y < 560; y += 6) for (let x = 60; x < 1000; x += 6) { const w = MapView.pick(x, y); if (w && w.id === 'osta' && !PlanView.hot(x, y)) return [x, y]; } });
    await q.p.mouse.click(...spot); await q.wait(200); assert.strictEqual(await goal(), 'osta', 'a click no longer chooses');
    await q.p.close();
  }
  { // on the cards of the tutorials, and beside a station
    const q = await open(); for (const id of ['takeoff', 'change', 'dock']) {
      await q.p.evaluate(i => Coach.start(i), id); await q.wait(1500); assert(await q.card(), id); const t = await q.p.evaluate(() => flight.t); await q.drag(640, 160, 160, 60); assert(!await q.card(), id + ': the card is in the way'); assert(await q.back(), id);
      await q.key('Enter'); await q.wait(600); assert(await q.card(), id + ': the card is gone'); assert.strictEqual(await q.p.evaluate(() => flight.t), t, 'time went on'); assert(!await q.back());
    }
    await q.p.evaluate(() => document.querySelector('#cardkeys button').click()); await q.wait(600); const at = () => q.p.evaluate(() => [Scene.view().ours, Scene.view().theirs]), a = await at(); assert(a[1], 'no station'); await q.drag(640, 160, 160, 60); const b = await at();
    near(b[0][0], a[0][0] + 160, 'our ship beside the station', 5); near(b[1][0], a[1][0] + 160, 'the station', 5); near(b[1][1], a[1][1] + 60, 'the station', 5); await q.key('f'); await q.wait(1000); near((await at())[1][0], a[1][0], 'back beside the station', 5);
    await q.p.close();
  }
  assert.deepStrictEqual(errors, []); await br.close(); console.log('Looking around works: flight, pause, tutorials, docking and map');
})().catch(e => { console.error(e.message || e); process.exit(1); });
