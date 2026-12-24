/* Odd starts and wrong turns: from random orbits, with random mistakes on the way, can a pilot who then follows the guide still get there?
   Fuel is topped up, so only the guide is on trial. node test/wander.js [flights] [first seed] */
const P = require('../src/physics.js'), D = require('../src/design.js'), G = require('../src/guide.js'), { fly, ROCKETS } = require('./trip.js');
const many = +process.argv[2] || 24, first = +process.argv[3] || 1, only = process.env.V; let bad = 0;
for (let seed = first; seed < first + many; seed++) {
  let r = seed * 2654435761 >>> 0; const rnd = () => (r = Math.imul(r ^ r >>> 15, 2246822519) + 0x9e3779b9 >>> 0) / 2 ** 32, pick = a => a[Math.floor(rnd() * a.length)];
  const s = new P.Sim(D.fromDesign(ROCKETS.rusk)), v = s.vessel, B = P.bodies, from = pick(['osta', 'osta', 'pim', 'rusk', 'crumb', 'orla', 'sleet', 'sleet'].filter(g => B[g])), b = B[from], goal = pick(['pim', 'rusk', 'crumb', 'osta', 'orla', 'sleet', 'sleet'].filter(g => B[g]).filter(g => g !== from || g === 'osta'));
  v.landed = false; s.launched = true; s.body = b; while (s.stage < 3) s.fireStage(); s.debris = []; s.throttle = 0; s.t = rnd() * 4e6; s.maxAlt = 4e6;
  const top = (b.atmo ? b.atmo.top : 0) + b.radius, low = top + 3e3 + rnd() * b.radius * 0.4, high = low + rnd() ** 3 * (b.kids[0] ? b.kids[0].dist * 1.3 : b.soi * 0.8), a = (low + high) / 2, w = rnd() * 6.283, way = rnd() < 0.8 ? -1 : 1, q = Math.sqrt(b.mu * (2 / low - 1 / a));
  Object.assign(v, { x: low * Math.cos(w), y: low * Math.sin(w), vx: -Math.sin(w) * q * way, vy: Math.cos(w) * q * way, angle: 1 }); s.goal = goal; s.changed();
  const tanks = v.parts.filter(p => p.fuel > 0), full = tanks.map(p => p.fuel); let next = 200 + rnd() * 4000, slips = Math.floor(rnd() * 3), i = 0, busy = 0;
  const title = `seed ${seed} ${from} ${((low - b.radius) / 1e3).toFixed(0)}x${((high - b.radius) / 1e3).toFixed(0)} km ${way > 0 ? 'against the turn' : ''} to ${goal}, ${slips} slips`;
  const done = s => {
    i++; if (i % 50 === 0 && s.path()[0].orbit.peri > s.body.radius && !s.burning()) tanks.forEach((p, k) => { if (p.fuel < full[k] / 2) p.fuel = full[k]; });
    if (slips && i > next && s.alt > (s.body.atmo ? s.body.atmo.top : 0) + 5e3 && !s.vessel.landed) { slips--; next = i + 500 + rnd() * 4000; s.warpTo = null; s.setWarp(0); s.setHold(pick(['forward', 'back', 'up'])); s.throttle = 1; busy = 60 * (1 + rnd() * 12); while (busy-- > 0 && !s.over) s.advance(1 / 60); s.throttle = 0; }
    const o = s.path()[0]; return s.body.id === goal && (goal === 'orla' ? s.inOrbit && !s.burning() && o.why === 'loop' : goal === 'osta' ? o.orbit.peri < s.body.radius + 45e3 && !s.burning() && !G.next(s) : s.vessel.landed);
  };
  let end; const t0 = s.t; try { const { real } = fly(s, done, { limit: 9e4 }); end = s.over ? 'LOST ' + JSON.stringify(s.over) : i >= 9e4 ? 'STUCK' : `ok ${(real / 60).toFixed(0)} min, ${((s.t - t0) / 86400).toFixed(0)} days`; } catch (e) { end = 'STUCK ' + e.message.split('\n')[0].slice(0, 200); }
  if (!/^ok/.test(end)) bad++; console.log(title, '|', end);
}
console.log(bad ? `BAD ${bad} of ${many}` : `ok all ${many}`); if (bad) process.exitCode = 1;
