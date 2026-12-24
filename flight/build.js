/* Joins the source files into one page: node build.js [shared folder] */
const fs = require('fs'), path = require('path');
const shared = process.argv[2] || path.join(__dirname, '..'), read = f => fs.readFileSync(f, 'utf8'), here = f => path.join(__dirname, 'src', f);
const files = [path.join(shared, 'rocket-format/rocket-core.js'), path.join(shared, 'sprites/sprites.js'), here('terrain.js'), here('physics.js'), here('travel.js'), here('landing.js'), here('guide.js'), here('hop.js'), here('arrival.js'), here('crew.js'), here('docking.js'), here('base.js'), here('burn.js'), here('design.js'), here('sketch.js'), here('lessons.js'), here('art.js'), here('ground.js'), here('fire.js'), here('chute.js'), here('light.js'), here('clock.js'), here('scene.js'), here('land-view.js'), here('plan-view.js'), here('map.js'), here('base-view.js'), here('crew-view.js'), here('dock-view.js'), here('coach.js'), ...['voices.js', 'score.js', 'sound.js', 'flight-sound.js'].map(f => path.join(shared, 'sound', f))];
const examples = ['example-two-stage', 'example-boosters', 'example-station', 'example-ferry', 'example-room', 'example-maker', 'example-home'].map(n => JSON.parse(read(path.join(shared, 'rocket-format', n + '.json'))));
for (const f of [...files, here('main.js')]) new (require('vm').Script)(read(f), { filename: f }); // stop on a typing slip
const tag = s => `<script>\n${s.replace(/<\/script/g, '<\\/script')}\n</script>`;
const code = [...files.map(f => tag(read(f))), tag('const EXAMPLES = ' + JSON.stringify(examples) + ';'), tag(read(here('main.js')))].join('\n');
fs.mkdirSync(path.join(__dirname, 'dist'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'dist/index.html'), read(here('page.html')).replace('</head>', () => `<style>\n${read(here('coach.css'))}</style>\n</head>`).replace('<!-- scripts -->', () => code));
console.log('dist/index.html', (fs.statSync(path.join(__dirname, 'dist/index.html')).size / 1024).toFixed(0) + ' KB');
