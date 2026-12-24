/* node website/build.js: the whole site in website/dist/, ready for any web server: the front page, and the game under play/.
   SITE=https://example.com node website/build.js also gives links to the site a picture, which needs the full address. */
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), here = (...p) => path.join(__dirname, ...p), dist = here('dist'), read = f => fs.readFileSync(f, 'utf8');
const site = (process.env.SITE || '').replace(/\/+$/, ''), put = (text, a, b) => { if (!text.includes(a)) throw new Error('missing ' + a); return text.replace(a, () => b); };
if (site && !/^https:\/\/[\w.-]+$/.test(site)) throw new Error('SITE must look like https://example.com');
const write = (f, text) => { fs.mkdirSync(path.dirname(path.join(dist, f)), { recursive: true }); fs.writeFileSync(path.join(dist, f), text); };
fs.rmSync(dist, { recursive: true, force: true });

// The game, with its typefaces from this site and not from Google
require('child_process').execFileSync(process.execPath, [path.join(root, 'rocket-builder/build.js')], { stdio: 'inherit' });
for (const f of ['index.html', 'flight.html']) {
  const html = read(path.join(root, 'rocket-builder/dist', f)), links = html.match(/<link[^>]*fonts\.g[^>]*>/g) || [], sheet = links.find(l => l.includes('/css2?')); if (!sheet) throw new Error(f + ' has no typefaces to replace');
  const own = links.reduce((h, l) => put(h, l, l === sheet ? '<link rel="stylesheet" href="../fonts/fonts.css">' : ''), html); if (/https?:\/\/(?!www\.w3\.org\/)/.test(own)) throw new Error(f + ' loads something from another site');
  write('play/' + f, own);
}

// The front page and what it shows
const page = read(here('index.html')), lost = read(here('404.html')), css = read(here('style.css'));
write('index.html', put(page, '<!-- address -->', site ? `<link rel="canonical" href="${site}/">\n<meta property="og:url" content="${site}/">\n<meta property="og:image" content="${site}/shots/card.jpg">\n<meta name="twitter:card" content="summary_large_image">` : ''));
write('404.html', lost); write('style.css', css); write('_headers', read(here('_headers')));
for (const dir of ['fonts', 'shots']) for (const f of fs.readdirSync(here(dir))) { fs.mkdirSync(path.join(dist, dir), { recursive: true }); fs.copyFileSync(here(dir, f), path.join(dist, dir, f)); }

// The land between two bands: steps of 8 pixels that go up and down and end where they began, so that it can repeat
const ridge = (colour, seed, top = 6) => { let h = Math.min(3, top), r = seed; const next = () => (r = r * 16807 % 2147483647) / 2147483647, n = 40, up = Array.from({ length: n }, (_, i) => h = i > n - 4 ? Math.round((h + Math.min(3, top)) / 2) : Math.max(1, Math.min(top, h + Math.round(next() * 2.6 - 1.3))));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="48" viewBox="0 0 120 6" shape-rendering="crispEdges"><path fill="${colour}" d="M0 6${up.map((y, i) => `V${6 - y}H${i * 3 + 3}`).join('')}V6Z"/></svg>`; };
const made = { 'ridge-day': ridge('#a9d2ba', 11), 'ridge-space': ridge('#141a30', 23), 'ridge-moon': ridge('#ddd2ba', 5, 2), 'ridge-hull': ridge('#fbf6ea', 42),
  'first-rocket': Buffer.from(require('../career/embed.js').art.ship.split(',')[1], 'base64').toString(), 'to-pim': read(path.join(root, 'sprites/icon/to-pim.svg')) };
for (const id of new Set([page, lost, css].flatMap(t => [...t.matchAll(/art\/([\w-]+)\.svg/g)].map(m => m[1]))))
  write(`art/${id}.svg`, (made[id] || read(path.join(root, `sprites/scene/${id}.svg`))).replace(/<metadata[\s\S]*?<\/metadata>/g, ''));
const all = fs.readdirSync(dist, { recursive: true }).map(f => path.join(dist, f)).filter(f => fs.statSync(f).isFile());
console.log(`website/dist, ${all.length} files, ${Math.round(all.reduce((n, f) => n + fs.statSync(f).size, 0) / 1024)} KB`);
