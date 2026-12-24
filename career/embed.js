/* embed.js: career mode as two pieces of HTML for the builder's build.js.
 * builder goes before the app.js script, flight after the flight-bridge.js script. */
const fs = require('fs'), path = require('path');
const Core = require('../rocket-format/rocket-core.js'), Career = require('./career-core.js');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const script = s => `<script>\n${s.replace(/<\/script/gi, '<\\/script')}</script>\n`, style = s => `<style>\n${s}</style>\n`;
const uri = svg => 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');

// The first rocket as one picture, for the start screen. Each part keeps its own ids to itself.
function ship(design) {
  const at = [...Core.layout(design)].map(([id, p]) => ({ ...p, part: design.parts.find(x => x.id === id) }));
  const l = Math.min(...at.map(p => p.x - p.w / 2)), r = Math.max(...at.map(p => p.x + p.w / 2)), b = Math.min(...at.map(p => p.y - p.h / 2)), t = Math.max(...at.map(p => p.y + p.h / 2));
  const parts = at.map(({ x, y, w, h, part }) => `<g transform="translate(${x} ${-y})${part.side === 'left' ? ' scale(-1 1)' : ''}"><image href="${uri(read(`../sprites/parts/${part.type}.svg`))}" x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" preserveAspectRatio="none"/></g>`);
  return uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${l} ${-t} ${r - l} ${t - b}" width="${(r - l) * 100}" height="${(t - b) * 100}">${parts.join('')}</svg>`);
}
const art = { icon: uri(read('../sprites/icon/to-pim.svg')), moon: uri(read('../sprites/scene/planet-moon.svg')), ship: ship(Career.example('start').design) };

// The sky and ground colours that the sprites were drawn for, as --dusk-high and so on.
const { world } = JSON.parse(read('../sprites/manifest.json')), { edge, ground, deep } = world.home;
const palette = Object.entries({ space: world.space, dusk: world.dusk, home: { edge, ground, deep } }).flatMap(([k, set]) => Object.entries(set).map(([n, c]) => `--${k}-${n}:${c}`)).join(';');

module.exports = {
  builder: style(`#career{${palette}}\n` + read('career.css')) + script(read('career-core.js')) + script(read('../flight/src/lessons.js')) + script(`window.CAREER_ART = ${JSON.stringify(art)};\n`) + script(read('career-ui.js')),
  flight: style(read('career-flight.css')) + script(read('career-core.js')) + script(read('career-flight.js')),
  art
};
