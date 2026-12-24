/* Station and ferry both flown up from the pad, with waits in between, then a guided meeting: node dock-launch.js [runs] [first]
   These start on nearly equal orbits, where the best meeting can be many laps away. */
const { P, D, station, ferry, follow } = require('./dock-kit.js'), { ascend } = require('./pilot.js');
const runs = +process.argv[2] || 12, first = +process.argv[3] || 0, bad = []; let longest = 0, n = 0;
for (let i = first; i < first + runs; i++) {
  const a = new P.Sim(D.fromDesign(station)); ascend(a, undefined, [60e3, 80e3, 120e3][i % 3]); while (a.nextStage) a.fireStage(); a.setWarp(5); for (const end = a.t + i * 173; a.t < end;) a.advance(1 / 60);
  const f = P.Sim.launch(D.fromDesign(ferry), a.leave()); ascend(f, undefined, [60e3, 75e3][i % 2]); f.events.length = 0;
  const lines = [], r = follow(f, { log: x => lines.push(x) }); n++; longest = Math.max(longest, r.real || 0);
  if (!r.ok || r.worst >= 2) bad.push([i, r.why || 'bumped at ' + r.worst.toFixed(2)]); if (process.env.V) console.log(i, JSON.stringify(r), process.env.V > 1 ? lines.join('\n') : '');
}
console.log(`${n - bad.length} of ${n} docked after two launches. Longest: ${longest.toFixed(0)} s at the screen`, bad.length ? 'not: ' + JSON.stringify(bad) : ''); process.exitCode = bad.length ? 1 : 0;
