// node build.js: makes the game in dist/. index.html is the builder with its sprites and examples.
// flight.html is the flight simulator, built by its own build.js, with flight-bridge.js added.
const fs = require('fs'), path = require('path');
const here = (...p) => path.join(__dirname, ...p), read = p => fs.readFileSync(p, 'utf8');
// Every SVG carries a large block of metadata, its content credentials. The page does not need it.
const svg = p => read(p).replace(/<metadata[\s\S]*?<\/metadata>/g, '');
const C = require('../rocket-format/rocket-core.js');
const sprites = {};
for (const type of Object.keys(C.PARTS)) {
  const f = here('../sprites/parts', type + '.svg');
  if (fs.existsSync(f)) sprites[type] = 'data:image/svg+xml;base64,' + Buffer.from(svg(f)).toString('base64');
}
// Windows of a seat that nobody takes: a free one, and a room that stays dark. And where they are on each part.
const all = require('../sprites/sprites.js'), panes = { empty: all.url('window-empty'), dark: all.url('window-dark'), at: Object.fromEntries(Object.keys(sprites).filter(t => all.sprites[t].windows).map(t => [t, all.sprites[t].windows])) };
const moon = svg(here('../sprites/scene/planet-moon.svg'));
const samples = ['example-two-stage', 'example-boosters', 'example-station', 'example-ferry', 'example-rusk', 'example-ion', 'example-room', 'example-maker', 'example-home'].map(n => JSON.parse(read(here('../rocket-format', n + '.json'))));
samples.unshift(require('../flight/src/design.js').wren);
for (const d of samples) if (C.validate(d).length) throw new Error(d.name + ': ' + C.validate(d));
const safe = s => s.replace(/<\/script/gi, '<\\/script');
const put = (html, a, b) => { if (!html.includes(a)) throw new Error('missing ' + a); return html.replace(a, () => b); };
// Career mode adds its own HTML to both pages, once it exists.
const embedFile = here('../career/embed.js'), embed = fs.existsSync(embedFile) ? require(embedFile) : { builder: '', flight: '' };
let html = read(here('builder.html'));
html = put(html, '</title>', `</title>\n<link rel="icon" type="image/svg+xml" href="data:image/svg+xml;base64,${Buffer.from(svg(here('../sprites/icon/to-pim.svg'))).toString('base64')}">`);
html = put(html, '<script src="../rocket-format/rocket-core.js"></script>', `<script>\n${safe(read(here('../rocket-format/rocket-core.js')))}</script>`);
html = put(html, '<script src="rocket-edit.js"></script>', `<script>\n${safe(read(here('rocket-edit.js')))}</script>`);
html = put(html, '<script>window.SPRITES = {}; window.SAMPLES = [];</script>', `<script>window.SPRITES = ${JSON.stringify(sprites)};\nwindow.PANES = ${JSON.stringify(panes)};\nwindow.MOON = 'data:image/svg+xml;base64,${Buffer.from(moon).toString('base64')}';\nwindow.SAMPLES = ${JSON.stringify(samples).replace(/</g, '\\u003c')};</script>`);
const centre = require('../space-centre/embed.js'); // the space centre, which career-ui.js opens
html = put(html, '<script src="app.js"></script>', `${centre}${embed.builder}\n<script>\n${safe(read(here('app.js')))}</script>\n${['voices', 'score', 'sound', 'builder-sound'].map(f => `<script>\n${safe(read(here(`../sound/${f}.js`)))}</script>`).join('\n')}`);
fs.mkdirSync(here('dist'), { recursive: true });
fs.writeFileSync(here('dist/index.html'), html);
require('child_process').execFileSync(process.execPath, [here('../flight/build.js')], { stdio: 'inherit' });
const flight = put(read(here('../flight/dist/index.html')), '</head>', `<script>\n${safe(read(here('flight-start.js')))}</script>\n</head>`), end = flight.lastIndexOf('</body>');
if (end < 0) throw new Error('flight page has no </body>');
fs.writeFileSync(here('dist/flight.html'), flight.slice(0, end) + `<script>\n${safe(read(here('flight-bridge.js')))}</script>\n${embed.flight}\n` + flight.slice(end));
console.log(`dist/index.html, ${Math.round(html.length / 1024)} KB, ${Object.keys(sprites).length} of ${Object.keys(C.PARTS).length} sprites.`);
