/* What to do next on a flight from Loam that is not on its way to orbit: up, over the top and safely down again.
   Also the way down after an attempt at orbit that ran out of fuel. No drawing and no page, so a test can follow it in Node.

   Hop.task(sim)       set by whoever keeps score (career): what the player is working on, or null.
                       { say: 'fly above 5 km and land safely', high: 5000 }, or { say, orbit: true }
   Hop.plan(sim)       what this flight is for: { say, high, orbit, short, top }
                         orbit   true when orbit is wanted and the rocket can plausibly get there
                         short   true when the rocket cannot do what the player is working on
                         top     how high it gets straight up, in metres; only known for a rocket that cannot reach orbit
   Hop.next(sim, plan) a tip as in guide.js, or null when there is nothing to say */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(require('./physics.js'));
  else root.Hop = make(root.Physics);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const km = 1e3, AIR = 45 * km, SPACE = 60 * km; // aim a little above the air, which takes some height back
  const ORBIT = 2750; // the least delta-v that has reached orbit from the pad, by a pilot who follows the guide
  const FAST = 320; // the highest speed at which a parachute begins to open, see unfurl() in physics.js
  const known = new WeakMap(); // the figures for a rocket hold for its whole flight, so they are worked out once

  /* What a rocket can do from the pad: reach orbit, or else how high it gets straight up. */
  function reach(rocket) {
    if (known.has(rocket)) return known.get(rocket);
    const s = new P.Sim(rocket), all = s.stages().filter(x => x.dv > 0), lifts = !!all.length && all[0].twr > 1, can = { lifts, orbit: lifts && all.reduce((a, x) => a + x.dv, 0) >= ORBIT, top: 0 };
    if (lifts && !can.orbit) {
      s.throttle = 1; s.fireStage();
      for (let i = 0; i < 30 * 200 && !s.over && !(s.t > 5 && s.climbRate < 0) && s.alt < AIR; i++) {
        if (!s.vessel.engines().length && s.vessel.parts.some(p => p.thrust && !p.on)) s.fireStage();
        s.move(1 / 30); // not advance(), which would tell the career about this trial
      }
      can.top = s.alt < AIR ? s.maxAlt : s.path()[0].orbit.apo - s.body.radius;
    }
    known.set(rocket, can); return can;
  }

  function plan(sim) {
    const can = reach(sim.rocket), task = api.task && api.task(sim), orbit = can.orbit && (!task || !!task.orbit);
    if (!task) return { ...can, orbit, high: 0, say: can.orbit ? 'reach orbit around Loam' : 'fly high, then land safely' };
    const short = !can.orbit && (!!task.orbit || can.top < task.high);
    return { ...can, orbit, short, high: task.high || 0, say: short && sim.launched ? 'see how high it gets, then land' : task.say };
  }

  /* What the next press of Space does. */
  function press(sim) {
    const next = (sim.nextStage || []).map(id => sim.vessel.part(id)).filter(Boolean);
    return next.some(p => p.kind === 'decoupler') ? 'drop' : next.some(p => p.thrust && !p.on) ? 'light' : next.some(p => p.chute && !p.armed) ? 'chute' : next.length ? 'other' : '';
  }

  function next(s, plan) {
    const v = s.vessel, o = s.path()[0].orbit, apo = o.apo - s.body.radius, toApo = o.nextApo(s.t) - s.t, space = press(s), can = v.engines().length > 0, spare = v.parts.some(p => p.thrust && !p.on);
    const chutes = v.parts.filter(p => p.chute), armed = chutes.some(p => p.armed), wide = Math.max(0, ...chutes.map(p => p.open));
    const rising = s.climbRate > 0 && !(wide > 0), dry = !can && v.parts.some(p => p.thrust && p.on); // a ship that touches down under its parachute bounces a little
    // The air takes a little back once the engine stops, so it is not called too low at once
    const high = Math.max(SPACE, plan.high * 1.2), enough = apo > (s.burning() ? high : high * 0.85), slow = s.warp ? '' : ' Press . to speed up time.';
    if (rising && (!armed || can)) {
      if (!can && spare && !enough && (space === 'light' || space === 'drop')) return { head: 'Out of fuel', say: 'Press Space to drop the empty stage and light the next.' };
      if (can && !enough) {
        const tilt = Math.abs(P.wrap(s.up - v.angle)) > 0.09;
        if (!s.burning()) return { head: 'Keep climbing', say: 'Press Z for full power.', lean: 0 };
        const until = plan.top && plan.top < high ? 'Keep the power on until the tank is empty.' : plan.high >= AIR ? 'Keep the power on until apoapsis, the top of your path, is above 60 km.' : 'Keep the power on for now.';
        return { head: s.alt < 600 ? 'Lift-off' : 'Straight up', say: tilt ? 'Bring the red nose back to the gold marker with A and D.' : s.alt < 600 ? 'Go straight up.' : until, lean: 0 };
      }
      if (s.burning()) return { head: 'High enough', say: 'Press X to cut the engine and coast to the top.', lean: 0 };
      const far = s.alt > AIR && toApo > 30 ? o.nextApo(s.t) - 5 : null, head = dry ? 'Out of fuel' : 'Coast to the top';
      if (far) return { head, say: 'Press N to skip ahead to the top.', skip: far };
      if (s.climbRate > 60 || space !== 'drop') return { head, say: armed ? 'The parachute is armed. It opens on the way down.' : chutes.length ? `The parachute comes at the top.${slow}` : `Nothing to do until the ship starts to fall.${slow}` };
    }
    // Over the top. First everything goes that makes the pod heavy, then the parachute.
    if (space === 'drop' && !armed) return { head: rising ? 'Near the top' : 'Now the way down', say: 'Press Space to drop the tank and engine. They are too heavy for the parachute.' };
    if (chutes.length && !armed) {
      if (space !== 'chute') return { head: 'Now the way down', say: 'Press Space until the parachute is armed.', hot: s.alt < 5 * km };
      return { head: 'Now the way down', say: 'Press Space to arm the parachute. It opens by itself once it is safe.', hot: s.alt < 5 * km };
    }
    if (!chutes.length) {
      return can ? { head: 'Falling back', say: 'There is no parachute on this rocket. Slow the fall with the engine.', hot: true } : { head: 'Falling back', say: 'There is no parachute on this rocket. Brace for a hard landing.', hot: true };
    }
    if (rising) return { head: 'Coast to the top', say: 'The parachute is armed. It opens on the way down.' };
    if (wide > 0 && s.burning()) return { head: 'Coming down', say: 'The parachute is opening. Press X to cut the engine.' };
    if (wide > 0.5) return { head: 'Coming down', say: 'The parachute is open. Sit back.' };
    if (wide > 0) return { head: 'Coming down', say: 'The parachute is opening. It opens wide near the ground.' };
    if (s.maxAlt > AIR && s.alt > 10 * km && s.hold !== 'back' && v.parts.some(p => p.kind === 'pod')) return { head: 'Turn the shield forward', say: v.parts.some(p => p.thrust) ? 'Press 3 now. Coming in nose first is much hotter.' : 'Press 3 now. The air gets hot, and the shield is under the pod.', hot: s.alt < AIR };
    // A heavy ship can fall too fast for its parachute all the way down, so what fuel it has must slow it
    if (can && s.alt < 12 * km && s.speed > FAST) return { head: 'Too fast for the parachute', say: s.hold !== 'back' ? 'Press 3 to face backward. Then brake with the engine.' : s.burning() ? 'Keep braking until the parachute opens.' : 'Press Z to brake with the engine.', hot: true };
    return { head: 'Coming down', say: `The parachute is armed. It opens by itself once it is safe.${s.alt > 15 * km ? slow : ''}` };
  }
  const api = { task: null, reach, plan, next };
  return api;
});
