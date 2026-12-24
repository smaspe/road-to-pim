/* embed.js: the space centre as HTML for the builder's build.js. It goes before career-ui.js, which opens it.
 * It reads the ships that are out there with the flight's own code, so that part comes along too. */
const fs = require('fs'), path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8'), script = s => `<script>\n${s.replace(/<\/script/gi, '<\\/script')}</script>\n`;
const all = require('../sprites/sprites.js'), Core = require('../rocket-format/rocket-core.js');
const wanted = Object.keys(all.svg).filter(id => /^(planet-|ring-|cloud-|window-|star-sun|icon-ship)/.test(id)), pick = (from, ids) => Object.fromEntries(ids.filter(id => from[id]).map(id => [id, from[id]]));
// The same shape as ../sprites/sprites.js, with only what is used here. The parts are on the page already, as SPRITES.
const some = `const SpaceSprites = (() => {
  const svg = ${JSON.stringify(pick(all.svg, wanted))}, sprites = ${JSON.stringify(pick(all.sprites, [...wanted, ...Object.keys(Core.PARTS)]))}, world = ${JSON.stringify(all.world)};
  const url = id => svg[id] ? 'data:image/svg+xml,' + encodeURIComponent(svg[id]) : window.SPRITES[id];
  const load = (ids = Object.keys(sprites)) => Promise.all(ids.map(id => new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok([id, i]); i.onerror = () => fail(new Error('Sprite did not load: ' + id)); i.src = url(id); }))).then(Object.fromEntries);
  return { sprites, world, svg, url, load };
})();
`;
const flight = ['terrain', 'physics', 'travel', 'landing', 'guide', 'crew', 'docking', 'base', 'design', 'light', 'art'].map(f => script(read(`../flight/src/${f}.js`))).join('');
module.exports = `<style>\n${read('centre.css')}</style>\n` + script(some) + flight + script(`window.CENTRE_ART = ${JSON.stringify(require('./art.js'))};\n`) + script(read('track.js')) + script(read('centre.js'));
