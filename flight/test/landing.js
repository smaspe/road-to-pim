/* The last kilometre to Pim with landing help, flown by slow pilots who press only the keys the hints name. For landings by hand see hand.js.
   steer: Z when told, W and S in the last 100 m. fussy: the same, but always correcting. keys: only Z and X, as told. */
const P = require('../src/physics.js'), D = require('../src/design.js'), assert = require('assert');
const rocket = D.fromDesign(D.wren); let bad = 0;
for (const pilot of process.argv[2] ? [process.argv[2]] : ['steer', 'fussy', 'keys']) for (const delay of [0.3, 0.5, 0.8, 1.2, 1.6]) {
  let lost = 0, over = 0, stuck = 0, hard = 0; const N = 12;
  for (let i = 0; i < N; i++) {
    const s = new P.Sim(rocket), v = s.vessel; v.landed = false; s.launched = true; s.body = P.moon;
    Object.assign(v, { x: 0, y: P.groundAt(P.moon, 0, 1, s.t) + 500 + i * 70, vx: (i % 4) * 20, vy: -15 - (i % 3) * 10, angle: Math.PI / 2 }); s.changed(); while (s.stage < 3) s.fireStage(); s.debris = []; s.throttle = 0; s.setHold('back'); s.maxAlt = 4e6; s.help = true;
    const parts = v.parts.length, q = [], L = Math.round(delay * 60); let g = 0, most = 0, down = 0, b = null, last = '';
    while (!v.landed && !s.over && g++ < 60 * 240) {
      if (g % 3 === 1) b = P.braking(s);
      let act = '';
      if (b) {
        const wait = b.start - s.t, fall = -s.climbRate;
        if (b.height > P.FINAL) act = s.speed > 15 && (wait <= 0 || (s.burning() && wait < 9)) ? 'z' : s.burning() ? 'x' : '';
        else if (s.speed > b.safe * 1.8) act = 'z';
        else if (pilot !== 'keys' && s.throttle <= s.hover * 1.6) { const k = pilot === 'fussy' ? 0.1 : 0.4; act = fall > b.safe * (1 + k) ? 'w' : fall < b.safe * (1 - k) - 1 ? 's' : ''; }
      }
      if ((act === 'z' || act === 'x') && act === last) act = ''; else if (act) last = act; // a key is pressed once, not over and over
      q.push(act); const rate = s.above < 200 ? 0.25 : 0.8, a = q.length > L ? q.shift() : '';
      if (a === 'z') s.throttle = 1; else if (a === 'x') s.throttle = 0; else if (a === 'w') s.throttle = Math.min(1, s.throttle + rate / 60); else if (a === 's') s.throttle = Math.max(0, s.throttle - rate / 60);
      if (process.env.T && i === 3 && g % 60 === 0) console.log(g / 60, 'h', v.height(s.body, s.t).toFixed(0), 'fall', (-s.climbRate).toFixed(1), 'side', s.sideRate.toFixed(1), 'thr', s.throttle.toFixed(2), a, b ? 'safe ' + b.safe.toFixed(1) : 'no braking', 'hold', s.hold, 'touch', v.touching);
      const air = !v.touching, sp = s.speed; s.advance(1 / 60); if (air && v.touching) down = Math.max(down, sp);
      if (s.above < 1000 && air) most = Math.max(most, Math.abs(P.wrap(v.angle - s.up)) * 57.3);
    }
    if (s.over || v.parts.length < parts) lost++; else if (!v.landed) stuck++;
    if (most > 100) over++; hard = Math.max(hard, down);
  }
  console.log(`${pilot.padEnd(9)} ${delay} s late: lost ${lost}, turned over ${over}, still up ${stuck} of ${N}, hardest touch ${hard.toFixed(1)} m/s`); bad += over + lost + stuck;
}
assert.strictEqual(bad, 0); console.log('ok slow landings');
