// node move-test.js [folder for pictures]: a career with saved rockets moves to another browser with Copy career and Load career, and nothing saved there is lost.
const { chromium } = require('../tools/browser.js'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const shots = process.argv[2], dist = path.join(process.env.GAME_ROOT || path.join(__dirname, '..'), 'rocket-builder/dist');
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(dist, path.basename(q.url) || 'index.html'); r.setHeader('content-type', 'text/html'); fs.existsSync(f) ? r.end(fs.readFileSync(f)) : (r.statusCode = 404, r.end()); }).listen(0);
  const b = await chromium.launch(), bad = [], shot = async (p, n) => { if (shots) await p.screenshot({ path: `${shots}/${n}.png` }); };
  const open = async () => { const p = await (await b.newContext({ viewport: { width: 1280, height: 760 } })).newPage(); p.setDefaultTimeout(10000); p.on('pageerror', e => bad.push(e.message)); await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForSelector('[data-do=sandbox]'); return p; };
  const save = async (p, sample, name) => { await p.click('#openlist'); await p.locator('#samples .open', { hasText: sample }).click(); await p.fill('#name', name); await p.keyboard.press('Tab'); await p.click('#save'); };
  const names = p => p.evaluate(() => Builder.saved.map(x => x.design.name).sort()), say = p => p.locator('#career-box').innerText(), shut = p => p.click('#career-box .row button:last-child');
  const copy = async p => { await p.click('#mainmenu'); await p.click('#career [data-do=menu]'); await p.click('[data-do=copy]'); const t = await p.inputValue('#career-text'), s = await say(p); await shut(p); return [t, s]; };
  const load = async (p, text) => { await p.click('[data-do=load]'); await p.fill('#career-text', text); await p.click('#career-box .main'); };

  const p = await open(); await p.click('[data-do=new]'); await p.click('[data-house=hall]'); const [plain, none] = await copy(p); assert.doesNotMatch(none, /saved rocket/); assert(!('rockets' in JSON.parse(plain))); await p.click('[data-do=continue]'); await p.click('[data-house=hall]');
  await save(p, 'Wren', 'Mine <1>'); await save(p, 'Puffin', 'Same name'); await save(p, 'Rookery', 'Third'); const [text, words] = await copy(p); assert.match(words, /with your 3 saved rockets/); await p.click('[data-do=copy]'); await shot(p, 'copy'); await shut(p);

  // Another browser that has rockets too: one of the same name but different, and one that is the same
  const q = await open(); await q.click('[data-do=sandbox]'); await q.click('[data-house=hall]'); await save(q, 'Egret', 'Same name'); await save(q, 'Rookery', 'Third'); await save(q, 'Petrel', 'Only here'); const before = await q.evaluate(() => Builder.saved);
  await q.click('#mainmenu'); await q.click('#career [data-do=menu]'); await load(q, text); assert.match(await say(q), /2 saved rockets came with it/); await shot(q, 'loaded'); await shut(q); assert.deepEqual(await names(q), ['Mine <1>', 'Only here', 'Same name', 'Same name (2)', 'Third']);
  const now = await q.evaluate(() => Builder.saved); for (const x of before) assert(now.some(y => JSON.stringify(y) === JSON.stringify(x)), x.design.name + ' was changed'); const was = await p.evaluate(() => Builder.saved.find(x => x.design.name === 'Same name').design); assert.deepEqual({ ...now.find(x => x.design.name === 'Same name (2)').design, name: '' }, { ...was, name: '' });
  assert(!('rockets' in await q.evaluate(() => JSON.parse(localStorage['rocket-career:state'])))); await q.waitForSelector('#houses');
  await q.click('[data-do=menu]'); await load(q, text); assert.equal((await names(q)).length, 5, 'a second load adds them again'); assert(!await q.locator('#career-box').isVisible()); // nothing new to tell
  await q.reload(); await q.click('[data-house=hall]'); await q.click('#openlist'); await shot(q, 'open'); await q.locator('#saved .open', { hasText: 'Mine <1>' }).click(); assert.equal(await q.inputValue('#name'), 'Mine <1>');

  // Text from before this, and text with rubbish in place of rockets, still loads
  const all = JSON.parse(text), z = await open(); await load(z, plain); await z.waitForSelector('#houses'); assert.deepEqual(await names(z), []);
  for (const rockets of [7, 'x', [null, 3, {}, { design: null }, { design: { name: 'No parts' } }, { design: { ...all.rockets[0].design, name: 5 } }]]) { await z.click('[data-do=menu]'); await load(z, JSON.stringify({ ...all, rockets })); await z.waitForSelector('#houses'); assert.deepEqual(await names(z), []); }
  // No room: said so, and what was saved is still there
  await z.click('[data-do=menu]'); await z.evaluate(() => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'rocket-builder:designs') throw new Error('full'); return set.call(this, k, v); }; }); await load(z, text); assert.match(await say(z), /did not fit/);
  assert.deepEqual(bad, []); console.log('A career moves to another browser with its saved rockets.'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
