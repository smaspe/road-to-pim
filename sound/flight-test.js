/* node flight-test.js [there]: a whole trip flown by the scripted pilots, without a page, listing what music plays and every sound.
   Fails if the music flaps between scenes, if a sound repeats too often, or if one that belongs to the trip never comes.
   there: pim (default), rusk, crumb, orla, sleet, or dock for a meeting of two ships in orbit. */
const vm = require('vm'), fs = require('fs'), path = require('path'), Voices = require('./voices.js');
const P = require('../flight/src/physics.js'), D = require('../flight/src/design.js'); require('../flight/src/docking.js'); require('../flight/src/base.js');
const { ascend, step } = require('../flight/test/pilot.js'), Trip = require('../flight/test/trip.js'), Kit = require('../flight/test/dock-kit.js'), C = require('../career/career-core.js');
const there = process.argv[2] || 'pim', V = !!process.env.V; let real = 0, bad = 0; const say = s => { bad++; console.log('WRONG ', s); };
const scenes = [], heard = {}, last = {}, known = new Set([...fs.readFileSync(path.join(__dirname, 'voices.js'), 'utf8').matchAll(/^      (\w+)\(.*\) \{/gm)].map(m => m[1])), clock = () => `${Math.floor(real / 60)}:${String(Math.floor(real % 60)).padStart(2, '0')}`; let paused = false;
const Sound = { awake() {}, paused(on) { paused = on; }, air() {}, loop(n, o) { for (const v of Object.values(o)) if (!Number.isFinite(v)) say(`${n} got ${JSON.stringify(o)} at ${clock()}`); }, button: () => ({}), scene(n) { scenes.push([n, real]); if (V) console.log(clock(), '♪', n); },
  play(n, o) { if (!known.has(n)) say('no sound called ' + n); if (real - (last[n] ?? -9) < 0.05) return; if (real - (last[n] ?? -9) < 0.25) heard[n + ' too soon'] = (heard[n + ' too soon'] || 0) + 1; last[n] = real; heard[n] = (heard[n] || 0) + 1; if (V) console.log(clock(), n, o ? JSON.stringify(o) : '', /alarm|beep/.test(n) && coming ? `${coming.words}, ${coming.t.toFixed(0)} s, ${coming.height.toFixed(0)} m` : ''); } };
const box = { Voices, Physics: P, Sound, DockView: { meeting: s => { const t = s.targetShip; return !!t && t.body === s.body && !t.v.landed && s.rel(t).d < 2e4; } }, document: { hidden: false, querySelectorAll: () => [], getElementById: () => null }, performance: { now: () => real * 1000 }, setInterval() {}, window: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'flight-sound.js'), 'utf8'), box); const F = box.window.FlightSound;
/* Listens to every step the pilots take. */
let coming = null, n = 0; const advance = P.Sim.prototype.advance;
P.Sim.prototype.advance = function (dt) {
  advance.call(this, dt); real += dt; F.news(this, this.events); if (there !== 'dock') this.events.length = 0; if (n++ % 9 === 0) { const a = this.inOrbit ? null : P.approach(this); coming = a && (a.t < 90 || a.height < 1500) ? a : null; } F.tick(this, dt, { coming });
};
const need = [];
if (there === 'dock') {
  const world = Kit.inOrbit(new P.Sim(D.fromDesign(Kit.station)), 9e4, 9e4), next = world.leave(), s = P.Sim.launch(D.fromDesign(Kit.ferry), next); Kit.inOrbit(s, 7e4, 7e4, 0.6); s.setTarget(s.ships[0] && (s.ships[0].v.parts[0].own)); const r = Kit.follow(s); if (!r.ok) say('did not dock: ' + r.why); for (let i = 0; i < 300; i++) s.advance(1 / 60); need.push('latch', 'dock', 'ignite', 'cutoff');
} else {
  const rocket = there === 'pim' ? D.wren : Trip.ROCKETS.rusk, s = new P.Sim(D.fromDesign(there === 'orla' || there === 'sleet' ? C.EXAMPLES?.find(e => /Tern/.test(e.design.name))?.design || rocket : rocket)); for (let i = 0; i < 180; i++) s.advance(1 / 60);
  ascend(s, undefined, 60e3, there === 'pim' ? undefined : 2); if (!s.inOrbit) say('no orbit'); s.goal = there; Trip.fly(s, s => s.body.id === there && (s.vessel.landed || s.body.gas && s.inOrbit && !s.burning())); if (s.over) say('lost: ' + JSON.stringify(s.over)); for (let i = 0; i < 600; i++) s.advance(1 / 60);
  need.push('ignite', 'cutoff', 'part', 'arrive'); if (!s.body.gas) need.push('thud');
  if (there === 'pim') { s.goal = 'osta'; Trip.fly(s, s => s.body.id === 'osta' && s.path()[0].why === 'air' && !s.burning() && s.path()[0].orbit.peri < 3.4e5); s.skipTo(s.path()[0].t1 - 45); while (s.warpTo !== null) s.advance(1 / 60); while (s.nextStage) { s.fireStage(); step(s, 1); } s.setHold('back'); let i = 0; while (!s.vessel.landed && !s.over && i++ < 2e5) { if (s.warp < 2) s.setWarp(2); s.advance(1 / 60); } if (s.over) say('lost on the way home'); need.push('chute'); for (i = 0; i < 300; i++) s.advance(1 / 60); }
}
console.log(there, 'in', clock(), '|', scenes.map(([n, t], i) => `${n} ${Math.round((scenes[i + 1]?.[1] ?? real) - t)}s`).join(', ')); console.log(Object.entries(heard).map(([k, v]) => `${k} ${v}`).join(', '));
scenes.forEach(([n, t], i) => { const len = (scenes[i + 1]?.[1] ?? real) - t; if (i && i < scenes.length - 1 && len < 5 && n !== 'pad') say(`${n} plays for only ${len.toFixed(1)} s at ${t.toFixed(0)} s`); });
for (const k of need) if (!heard[k]) say('never heard ' + k); for (const k in heard) if (/too soon/.test(k) && heard[k] > 3) say(`${k}: ${heard[k]} times`);
console.log(bad ? bad + ' problems' : 'no problems'); process.exitCode = bad ? 1 : 0;
