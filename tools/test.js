/* node tools/test.js            the rules and the flights, without a browser
 * node tools/test.js browser    the pages, with real clicks and keys (needs Playwright, see browser.js)
 * node tools/test.js all        both
 * node tools/test.js dock crew  every test with one of these words in its path
 * It builds the game first. JOBS=2 runs fewer at the same time, which helps when a browser test fails only here. */
const fs = require('fs'), path = require('path'), os = require('os'), { spawn, execFileSync } = require('child_process');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const helpers = ['base-kit.js', 'crew-kit.js', 'dock-kit.js', 'pilot.js'];
const tests = ['career', 'flight/test', 'rocket-builder', 'rocket-format', 'sound', 'space-centre', 'website'].flatMap(dir => fs.readdirSync(path.join(root, dir))
  .filter(f => f.endsWith('.js') && (dir === 'flight/test' ? !helpers.includes(f) : /(^|-)test\.js$/.test(f))).map(f => `${dir}/${f}`)).concat('tools/private.js');
const inPage = f => read(f).includes('tools/browser.js'), words = process.argv.slice(2), first = words[0] || 'rules';
const chosen = tests.filter(f => first === 'all' || (first === 'browser' ? inPage(f) : first === 'rules' ? !inPage(f) : words.some(w => f.includes(w))));
if (!chosen.length) { console.error('No test matches ' + words.join(', ')); process.exit(1); }
execFileSync(process.execPath, [path.join(root, 'rocket-builder/build.js')], { stdio: 'inherit' });

const run = file => new Promise(done => {
  const start = Date.now(), child = spawn(process.execPath, [path.join(root, file)], { cwd: path.dirname(path.join(root, file)) }); let said = '';
  for (const s of [child.stdout, child.stderr]) s.on('data', d => said += d);
  child.on('close', code => { console.log(`${code ? 'FAIL' : 'ok  '} ${file}  ${Math.round((Date.now() - start) / 1000)} s`); done(code ? { file, said } : null); });
});
(async () => {
  const wait = [...chosen], failed = [], jobs = +process.env.JOBS || Math.max(1, Math.min(4, os.cpus().length - 1));
  await Promise.all(Array.from({ length: jobs }, async () => { while (wait.length) { const bad = await run(wait.shift()); if (bad) failed.push(bad); } }));
  for (const { file, said } of failed) console.log(`\n--- ${file}\n${said.trim().split('\n').slice(-25).join('\n')}`);
  console.log(`\n${chosen.length - failed.length} of ${chosen.length} passed.`); process.exitCode = failed.length ? 1 : 0;
})();
