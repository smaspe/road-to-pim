/* node regions-test.js [world]: a pilot chooses each region that pays, lands there by the guide, and is paid for it.
 * Slow, about ten seconds a landing. With no world it flies all of them at once. */
const { make, Flight, Base, Career: C } = require('./bots.js'), assert = require('assert'), { spawn } = require('child_process');
const ORBIT = { osta: [60, 60], pim: [20, 30], rusk: [40, 50], crumb: [4, 5], sleet: [20, 30] }, world = process.argv[2]; // lowest and highest point, km
const LANDER = make(['pod-s', 'chute-s^', 'decoupler-s', 'tank-s4', 'engine-s-vac'], [['leg-s', 3, 'low']]);
const over = at => { const f = new Flight(LANDER, C.create('a')); Base.orbit(f.sim, at, ...ORBIT[at]); f.sim.log.flew = true; return f; };
if (!world) for (const at in ORBIT) spawn(process.execPath, [__filename, at], { stdio: 'inherit' }).on('exit', code => { if (code) process.exitCode = 1; });
else {
  for (const r of C.REGIONS.filter(r => r.at === world)) { const f = over(world); assert(f.region(r.id), 'cannot land in ' + r.name); assert(f.news.includes(r.goal || r.id), r.name + ' does not pay: ' + f.news); }
  if (world === 'crumb') { const f = over(world); for (const id of ['smooth-side', 'knuckle', 'dimples']) { assert(!f.news.includes('crumbtour')); assert(f.region(id), 'cannot land in ' + id); } assert(f.news.includes('crumbtour')); }
  if (world === 'osta') { const f = over(world); assert(f.comeDown('cloudcomb'), 'came down in ' + f.sim.region?.id); assert(f.news.includes('cloudcomb')); }
  console.log(`ok every region that pays on ${world} can be reached by the guide`);
}
