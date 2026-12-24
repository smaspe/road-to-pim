/* What to do next, anywhere but on the way up from Loam: trips to other worlds, landing there and coming home.
   No drawing and no page, so a scripted pilot can follow it in Node.

   Guide.next(sim) returns null when it has nothing to say, or a tip:
     head, say    the words on screen
     skip         a time worth skipping to
     lean         where to hold the nose, in degrees from straight up
     hot          true when it is urgent
     hold         the direction this burn needs
     done(sim)    true at the moment to cut the engine, which the page then does by itself
     told         what the page says when it does
     mark, way    the time of the next big burn and which way to face, for the map
     plan         direction of a small burn, for the "plan" autopilot; dv is what is left of it */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(require('./physics.js'), require('./travel.js'), require('./landing.js'));
  else root.Guide = make(root.Physics || Physics, root.Travel || Travel, root.Landing);
})(typeof self !== 'undefined' ? self : this, function (P, Travel, Landing) {
  'use strict';
  const { bodies, clamp } = P, km = 1e3;
  const Units = {
    dist(m) { const a = Math.abs(m); return a < 1e4 ? Math.round(m).toLocaleString('en') + ' m' : a < 1e6 ? (m / 1e3).toFixed(1) + ' km' : a < 1e10 ? Math.round(m / 1e3).toLocaleString('en') + ' km' : (m / 1e9).toFixed(1) + ' million km'; },
    time(s) {
      if (!isFinite(s)) return 'never'; s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, p = n => String(n).padStart(2, '0');
      if (h >= 48) { const d = Math.floor(h / 24); return `${d} days ${h % 24} h`; }
      return h ? `${h}:${p(m)}:${p(s % 60)}` : `${m}:${p(s % 60)}`;
    },
    speed(v) { return (v < 10 ? v.toFixed(1) : Math.round(v).toLocaleString('en')) + ' m/s'; }
  };
  const { dist, time, speed } = Units;
  const airTop = b => b.atmo ? b.atmo.top : 0;
  const low = b => b.atmo ? airTop(b) + 12 * km : Math.max(clamp(b.radius / 4, 4 * km, 20 * km), b.peak * 1.6); // a good low orbit
  const lid = b => P.clearOf(b) - b.radius; // nothing to hit above this: no air and no mountains
  const planetOf = b => { while (b.up && b.up.up) b = b.up; return b; }; // the planet a moon belongs to
  const within = (b, hub) => { for (; b; b = b.up) if (b === hub) return true; return false; };
  /* The next world on the way from here to the goal: one that circles the present body, or null to climb out. */
  const stepTo = (body, goal) => { let b = goal; while (b.up && b.up !== body) b = b.up; return b.up === body ? b : null; };

  /* Acceleration at full power, of the engines alight or else of the next stage that has some. */
  function pull(s) {
    const v = s.vessel, now = v.engines(), next = now.length ? now : v.parts.filter(p => p.thrust && !p.on && (s.nextStage || []).includes(p.id));
    return next.reduce((a, e) => a + e.thrust, 0) / v.mass;
  }
  const half = (s, dv) => { const a = pull(s); return a ? Math.min(dv / a / 2, s.path()[0].orbit.period / 8 || Infinity) : 0; }; // a burn is centred on its mark
  const face = (s, hold) => s.hold === hold || (hold === 'back' && s.hold === 'target' && s.site) /* that one lands too */ ? '' : { forward: 'Press 2 to face forward. ', back: 'Press 3 to face backward. ', plan: 'Press 7 to face the mark. ' }[hold];
  const spent = s => !s.burning() && s.vessel.parts.some(p => p.thrust && p.on) && !s.vessel.engines().length;

  /* A burn to be made round time t. go: what to say while it is due. */
  function burnAt(s, t, dv, head, hold, why, more) {
    const start = t - half(s, dv), wait = start - s.t;
    if (wait > 45) return { head, say: `${why} Press N to skip to the mark on the map.`, now: [['Burn in', time(wait)], ...(more && more.near || [])], skip: start - 20, mark: t, way: hold, burn: { at: t, ahead: hold === 'back' ? -dv : dv } };
    return { head, say: `${face(s, hold)}${wait > 2 ? 'Get ready to press Z.' : 'Press Z now for full power.'} The engine stops by itself.`, now: [['Burn in', wait > 2 ? time(wait) : 'now'], ['Takes', speed(dv)]], hold, mark: t, way: hold, burn: { at: t, ahead: hold === 'back' ? -dv : dv }, ...more };
  }
  /* A small burn, in whatever direction is cheapest, to pass a world at radius r. */
  function correct(s, world, r, slack) {
    const c = Travel.trim(s, world, r); if (!c) return null;
    const off = Math.abs(c.low - r); if (off < (s.warpTo === null ? slack : slack * 4) && /* not worth stopping a skip for */ !(s.hold === 'plan' && s.burning())) return null;
    if (!s.burning() && (c.dv < 0.02 || (c.dv < 1 && off < world.soi * 0.1 && s.body !== world))) return null; // cheap enough to leave for later
    return { head: 'Small correction', say: `${face(s, 'plan')}${s.burning() ? 'Keep burning' : 'Then press Z'}. The engine stops by itself.`, now: [['Takes', speed(c.dv)]], hold: 'plan', plan: c.angle, dv: c.dv, told: 'On course. Engine cut for you' };
  }

  /* ---------- Between worlds ---------- */
  /* Leave a planet for another one. */
  function leavePlanet(s, goal) {
    const body = s.body, to = stepTo(body.up, goal), p = s.path()[0], o = p.orbit, name = to.name;
    if (s.burning() && s.trip && s.trip.world === to && s.hold === 'forward' && s.t > s.trip.t - half(s, s.trip.dv) - 40) return { head: `Burn for ${name}`, say: `Keep burning. The engine stops by itself when the path reaches ${name}.`, hold: 'forward', done: leaving, told: `On course for ${name}. Engine cut for you` };
    if (p.why === 'exit') {
      if (s.climbRate < 0) return { head: `Passing ${body.name}`, say: `You will swing past ${body.name} and out again. To stay, burn backward at periapsis.`, skip: p.t1 };
      return { head: `On the way to ${name}`, say: s.burning() ? 'Press X to cut the engine.' : `Next comes a small correction, once you have left ${body.name} behind. Press N to skip ahead.`, skip: p.t1 + 5 };
    }
    if (p.why === 'enter') return { head: `${p.to.name} is in the way`, say: `This path runs into ${p.to.name}. Press N to skip there, or burn a little to miss it.`, skip: p.t1 };
    const near = Travel.crosses(o, body);
    const w = Travel.sendoff(s, to);
    if (near && !(w && w.t < s.t + o.period * 1.5)) return lower(s, near.dist / 3, `This orbit crosses the path of ${near.name}, so lower it first.`);
    if (!w) return lower(s, body.soi / 5, 'This orbit is too wide to leave from.');
    return burnAt(s, w.t, w.dv, `Next stop ${name}`, 'forward', `Wait until ${name} is well placed.`, { head: `Burn for ${name}`, done: leaving });
  }
  /* Bring the highest point down to `most` from the centre, at the lowest point where it is cheapest. */
  function lower(s, most, why) {
    const o = s.path()[0].orbit, b = s.body, old = s.lowering, first = s.burning() && s.hold === 'back' && old && old.body === b ? old.first : o.peri > most * 0.95; s.lowering = { body: b, most, first };
    const done = first ? s => s.path()[0].orbit.peri < most * 0.8 : s => s.path()[0].orbit.apo < most, tip = { head: 'Lower your orbit', hold: 'back', done, told: 'Low enough. Engine cut for you' };
    if (s.burning() && s.hold === 'back') return { ...tip, say: 'Keep burning. The engine stops by itself when apoapsis is low enough.' };
    if (first) return burnAt(s, o.nextApo(s.t), Math.sqrt(b.mu * (2 / o.apo - 1 / o.a)) - Math.sqrt(b.mu * (2 / o.apo - 2 / (o.apo + most * 0.8))), 'Lower your orbit', 'back', why, tip); // both ends are too high: the far one first
    return burnAt(s, o.nextPeri(s.t), Math.sqrt(b.mu * (2 / o.peri - 1 / o.a)) - Math.sqrt(b.mu * (2 / o.peri - 2 / (o.peri + most))), 'Lower your orbit', 'back', why, tip);
  }
  /* The moment to stop: the path passes close enough to the planet we are bound for, or has begun to pass further off again. */
  function leaving(s) {
    const t = s.trip; if (!t) return false;
    const m = Travel.missFrom(s.body, s.vessel, s.t, t.world); if (!m) return false;
    const left = s.speed ** 2 - 2 * s.body.mu * (1 / Math.hypot(s.vessel.x, s.vessel.y) - 1 / s.body.soi); if (left > (t.spare * 1.15) ** 2) return true; // fast enough, wherever it leads: the rest is for the correction
    if (t.near === undefined || m.gap < t.near) t.near = m.gap;
    return m.gap < 2e6 || (t.near < t.world.dist / 6 && m.gap > t.near + 1e6);
  }
  /* Coasting towards `to`, which circles the present body. */
  function onTheWay(s, to, goal) {
    const p = s.path().find(p => p.to === to), first = s.path()[0], r = to.radius + arrive(to, goal);
    const back = turnBack(s, to, goal); if (back) return back;
    const fix = correct(s, to, r, to.soi * 0.03);
    if (fix) {
      if (s.burning() && s.hold !== 'plan') return { head: `On the way to ${to.name}`, say: 'Press X to cut the engine.' };
      if (fix.dv > 150) fix.say = `This path misses ${to.name}. ${fix.say}`;
      return fix;
    }
    if (s.burning()) return { head: `On course for ${to.name}`, say: 'Press X to cut the engine.' };
    if (p && p === first) return { head: `On course for ${to.name}`, say: `Its pull takes over when you get there. Press N to skip ahead.`, now: [['Arrive in', time(p.t1 - s.t)]], skip: p.t1 + 2 };
    const m = Travel.miss(s, to); return { head: `On course for ${to.name}`, say: 'Press N to skip ahead, to where you come closest.', now: [['Closest in', time(m.t - s.t)]], skip: Math.min(m.t - 60, first.t1) };
  }
  /* The speed sideways that makes a path pass at radius `low`, for a ship at distance r moving in or out at `along`. */
  const sideways = (b, r, along, want, low = Math.min(want, r * 0.9)) => Math.sqrt((along ** 2 + 2 * b.mu * (1 / low - 1 / r)) / (r * r / low ** 2 - 1));
  /* Drifting off from the very world we want to be at, just inside or outside the edge of its pull: straight back is far quicker than another lap. */
  function turnBack(s, to, goal) {
    const v = s.vessel, inside = s.body === to, w = inside ? { x: 0, y: 0, vx: 0, vy: 0 } : P.bodyState(to, s.t), x = v.x - w.x, y = v.y - w.y, r = Math.hypot(x, y), u = v.vx - w.vx, q = v.vy - w.vy, out = (x * u + y * q) / r;
    const mine = s.burning() && s.hold === 'plan' && s.turning === to; // once begun, see it through
    if (!inside && to.up !== P.sun || r > to.soi * 2 || (!mine && out < 0)) return s.turning = null;
    const back = -r / (0.05 * 2 * Math.PI / Math.abs(to.rate)), round = (x * q - y * u < 0 ? -1 : 1) * sideways(to, r, back, to.radius + arrive(to, goal));
    const dx = x / r * back - y / r * round - u, dy = y / r * back + x / r * round - q, dv = Math.hypot(dx, dy); s.turning = to;
    return { head: `Turn back to ${to.name}`, say: `You are leaving ${to.name} behind. ${face(s, 'plan')}${s.burning() ? 'Keep burning' : 'Then press Z'}. The engine stops by itself.`, now: [['Takes', speed(dv)]], hold: 'plan', plan: Math.atan2(dy, dx), dv, told: `On the way back to ${to.name}. Engine cut for you` };
  }
  /* How high to pass on arrival: into Loam's air to come home, just above it elsewhere. */
  const arrive = (b, goal) => b === goal && b === P.planet ? 26 * km : low(b);

  /* ---------- Round a world other than Loam ---------- */
  function arriving(s, goal) { // falling in from outside
    const b = s.body, p = s.path()[0], o = p.orbit, wait = o.nextPeri(s.t) - s.t, want = arrive(b, goal) - (goal === P.planet && b === goal && o.a < 0 ? clamp((Math.sqrt(-b.mu / o.a) - 900) / 900, 0, 1.2) * 4.5 * km : 0); // faster needs thicker air, or the ship flies out again
    if (p.why === 'exit' && (s.climbRate > 0 || s.turning === b) && Math.hypot(s.vessel.x, s.vessel.y) > b.soi * 0.15) { const back = turnBack(s, b, goal); if (back) return back; }
    if (wait > 240 && s.alt > want * 2 && (o.a < 0 || o.apo > b.soi)) {
      const slack = b === goal && b === P.planet ? 1.5 * km : want > airTop(b) && airTop(b) ? (want - airTop(b)) * 0.7 : Math.max(want * 0.25, 2 * km); let fix = Math.abs(o.peri - b.radius - want) > slack || (s.burning() && s.hold === 'plan') ? lift(s, want, 'Small correction') : null; if (fix && fix.dv < 0.25 && !s.burning()) return { head: `Falling towards ${b.name}`, say: 'Press N to skip ahead. The last correction is easier to make closer in.', skip: s.t + wait * 0.6 }; if (fix) return s.burning() && s.hold !== 'plan' ? { head: `Falling towards ${b.name}`, say: 'Press X to cut the engine.' } : fix;
    }
    if (b === goal && p.why === 'enter' && !s.burning()) return { head: `You pass ${p.to.name}`, say: `${p.to.name} is in the way and will bend your path. Press N to skip there. The guide puts it right afterwards.`, skip: p.t1 + 2 };
    if (b === P.planet && (b === goal || o.peri < b.radius + airTop(b))) return null; // the last part of the way home is the same from everywhere
    if (p.why === 'ground' || o.peri < b.radius + airTop(b) * 0.6) return falling(s); // a brush with the thin top of the air does no harm
    const at = Math.hypot(...Object.values(o.at(0)).slice(2)), dv = at - Math.sqrt(b.mu * (2 / o.peri - 2 / (o.peri + held(b, goal)))), name = b.name;
    if (s.burning() && s.hold === 'back') { s.slowing = b; return { head: `Slow down at ${name}`, say: `Keep burning. The engine stops by itself once you are in orbit round ${name}.`, hold: 'back', done: caught, told: `In orbit round ${name}. Engine cut for you` }; }
    if (!isFinite(wait)) return { head: `Leaving ${name}`, say: `${s.hold === 'back' ? 'Press Z' : 'Press 3, then Z,'} to turn back, or you will fly away from ${name}.`, hold: 'back', done: caught, hot: true };
    return burnAt(s, s.t + wait, dv, `Slow down at ${name}`, 'back', `Burn backward where you come closest, or you fly past ${name}.`, { near: [['Closest', dist(o.peri - b.radius)]], done: caught, told: `In orbit round ${name}. Engine cut for you` });
  }
  /* How far out an orbit may reach to count as held on arrival: as far as the moon we are bound for, or well inside the moon's orbit where nothing can land. */
  const held = (b, goal) => { const on = stepTo(b, goal); return on ? on.dist * 1.1 : b.gas ? b.kids[0].dist * 0.6 : b.radius + low(b) * 2.5; };
  const caught = s => { const o = s.path()[0].orbit, b = s.body; return o.a > 0 && (o.apo < held(b, bodies[s.goal]) || o.peri < b.radius + airTop(b)); };

  function round(s, goal) { // in orbit
    const b = s.body, p = s.path()[0], o = p.orbit, name = b.name, there = `In orbit round ${name}`;
    if (goal === b && b.gas) return { head: there, say: s.burning() ? 'Press X to cut the engine.' : `You made it. ${name} has no ground to land on. Press E to choose ${b.kids.map(k => `its moon ${k.name}`).join(', ')} or the way home.` };
    if (goal === b) {
      const tip = { head: there, hold: 'back', done: dips, told: 'The path now meets the ground. Engine cut for you' };
      return s.burning() ? { ...tip, say: 'Keep burning. The engine stops by itself when the path meets the ground.' } : comeDown(s, tip) || { ...tip, say: `${face(s, 'back')}To land, press Z. The engine stops by itself when the path meets the ground.` };
    }
    const to = stepTo(b, goal);
    if (to) { // one of its moons
      const j = s.hopping; if (s.burning() && j && j.to === to && s.hold === (j.back ? 'back' : 'forward')) return { head: `Burn for ${to.name}`, say: `Keep burning. The engine stops by itself when the path reaches ${to.name}.`, hold: s.hold, done: j.end, told: `On course for ${to.name}. Engine cut for you` };
      s.hopping = null;
      if (s.burning() && s.hold === 'forward') return { head: `Burn for ${to.name}`, say: `Keep burning. The engine stops by itself when the path reaches ${to.name}.`, hold: 'forward', done: s => meets(s, to), told: `On course for ${to.name}. Engine cut for you` };
      if (p.why === 'enter' || (o.apo > to.dist * 0.6 && Travel.miss(s, to).gap < to.dist * 0.15)) return onTheWay(s, to, goal);
      s.near = undefined;
      const w = P.moonWindow(s, to), h = !w && Travel.hop(s, to);
      if (h) {
        const back = h.dv < 0, name = to.name, end = back ? s => s.path()[0].orbit.apo <= h.apo : s => s.path()[0].orbit.apo >= h.apo; s.hopping = { to, back, end };
        return burnAt(s, h.t, Math.abs(h.dv), `Next stop ${name}`, back ? 'back' : 'forward', `Wait until ${name} is well placed.`, { head: `Burn for ${name}`, done: end, told: `On course for ${name}. Engine cut for you` });
      }
      if (!w) return lower(s, to.dist / 3, `This orbit is too wide to meet ${to.name}.`);
      const r = o.a, dv = Math.sqrt(b.mu * (2 / r - 2 / (r + to.dist))) - Math.sqrt(b.mu / r);
      return burnAt(s, w.t, dv, `Next stop ${to.name}`, 'forward', `Wait until ${to.name} is well placed.`, { done: s => meets(s, to), told: `On course for ${to.name}. Engine cut for you` });
    }
    if (planetOf(b) === b) return leavePlanet(s, goal);
    const land = goal === b.up && !goal.gas; // from a moon, back to its planet
    if (s.burning() && s.hold === 'forward') return outward(s, land);
    const next = !land && stepTo(b.up.up, goal), go = next ? Travel.sally(s, next, b.up.radius + low(b.up)) : null; // on to another planet: wait here until everything stands right for it
    const w = P.homeWindow(s, land, go ? Math.max(s.t, go - o.period / 2) : s.t); if (!w) return { head: there, say: 'Burn forward to leave. The map shows where the path goes.' };
    return burnAt(s, w.t, w.dv, there, 'forward', next ? `Next, fall past ${b.up.name}, and burn again there for ${next.name}.` : `Next, back to ${b.up.name}.`, { head: `Burn for ${b.up.name}`, done: s => drops(s, land), told: `On course for ${b.up.name}. Engine cut for you` });
  }
  /* Out of orbit at the moment that leads to good ground, or to the region the pilot chose. */
  function comeDown(s, tip) {
    const early = Math.sqrt(s.body.mu / s.body.radius) < 100 && clearLegs(s); if (early) return early; // round a tiny world the push of a dropped stage would move the landing by kilometres
    const w = Landing.plan(s); if (!w) return null;
    const to = w.region.name; return burnAt(s, w.t, w.dv, tip.head, 'back', `Next, down to ${to} (${Landing.EASE[w.region.hard]}).`, { ...tip, head: `Down to ${to}` });
  }
  const dips = s => { const o = s.path()[0].orbit, b = s.body; return o.peri < b.radius - Landing.depth(b); };
  const meets = (s, to) => {
    const m = Travel.miss(s, to), first = s.path()[0]; if (first.orbit.apo > to.dist * 2) return true; // well past it: stop, and let the correction sort it out
    if (!m || first.orbit.apo < to.dist - to.soi) return false;
    if (s.near === undefined || m.gap < s.near) s.near = m.gap;
    return (first.to === to && m.low < to.radius + low(to)) || m.gap > s.near + to.soi * 0.1;
  };
  const drops = (s, land) => { const p = s.path(), b = s.body.up; return p[0].why === 'exit' && p[1].orbit.peri - b.radius < (land ? 0.6 * airTop(b) : 4 * airTop(b)); };
  function outward(s, land) {
    const b = s.body.up, p = s.path();
    if (p[0].why === 'exit' && !s.burning()) return { head: `On the way to ${b.name}`, say: 'Press N to skip ahead.', skip: p[0].t1 + 2 };
    return { head: `Leaving ${s.body.name}`, say: `Keep burning. The engine stops by itself when the path drops to ${b.name}.`, hold: 'forward', done: s => drops(s, land), told: `On course for ${b.name}. Engine cut for you` };
  }

  /* ---------- Up and down ---------- */
  /* In or near the air of a world without ground. */
  function sinking(s) {
    const b = s.body, up = s.alt > airTop(b); if (up) return lift(s, low(b), `Stay out of ${b.name}’s air`);
    const o = s.path()[0].orbit, out = s.climbRate > 0 && o.apo > b.radius + airTop(b);
    if (out) return { head: `In ${b.name}’s air`, say: s.burning() ? 'You are on the way out. Press X to cut the engine.' : 'You are on the way out again. Wait until you are clear of the air.' };
    return { head: `In ${b.name}’s air`, say: `There is no ground, only air that crushes the ship. ${s.speed > 500 ? face(s, 'forward') : 'Press 4 to point up. '}Z for full power, to climb out.`, hot: true };
  }
  /* Land on the legs, not on an empty stage below them. */
  function clearLegs(s) {
    return !s.burning() && Landing.stageBelowLegs(s) ? { head: 'Clear the legs', say: 'Press Space to drop the stage below them, so that you land on your legs.' } : null;
  }
  function falling(s) {
    if (s.body.gas) return sinking(s);
    const b = s.body, v = s.vessel, o = s.path()[0].orbit, name = b.name, facing = face(s, 'back'), into = airTop(b) && s.alt > airTop(b) ? s.path()[0].t1 - s.t : 0;
    const chutes = v.parts.filter(p => p.chute), ready = b.atmo && !chutes.some(p => p.armed) && (s.nextStage || []).length && s.nextStage.every(id => !v.part(id) || v.part(id).chute) && s.nextStage.some(id => v.part(id));
    if (ready && !into) return { head: `Falling to ${name}`, say: 'Press Space to arm the parachute. It opens by itself, and the engine does the rest.' };
    if (s.burning() && s.alt > Math.max(airTop(b), low(b) / 2) && s.hold !== 'back') return { head: `Falling to ${name}`, say: 'Press X to cut the engine.' };
    const clear = clearLegs(s); if (clear) return clear;
    const a = P.braking(s);
    if (!a) return into > 60 ? { head: `Falling to ${name}`, say: 'Press N to skip ahead to the air.', now: [['Air in', time(into)]], skip: s.t + into - 30 } : { head: `Falling to ${name}`, say: s.nextStage && !v.engines().length ? 'You need an engine to slow down. Press Space for the next stage.' : 'Slow down before you touch the ground.', hot: !v.engines().length };
    const limit = P.standsOn(s), wait = a.start - s.t, hung = chutes.some(p => p.open > 0.3), self = s.eased !== undefined && s.throttle === s.eased;
    if (a.height <= P.FINAL || wait < 18) { if (!s.calm && s.warp > 0) s.setWarp(0); s.calm = true; } else s.calm = false; // back to normal time for the landing, once: after that it is the pilot's choice
    if (a.height < 5 && s.speed < 8 && !s.burning() && !self && P.tiltAt(b, s.place, s.stance) > P.STEEP) return { head: 'Too steep to stand', say: 'The ship slides and may fall over. Press 4 to point up, then Z to lift off and try level ground.', hot: true };
    if ((v.touching || v.met && a.height < 3) && s.speed < 6 && !s.burning()) return { head: 'Touchdown', say: 'Let the ship settle on its feet.' };
    if (!s.lands && s.climbRate > 1 && a.height < 2 * P.SELF) return s.burning() ? { head: 'Rising again', say: 'Press X, and let the ship sink.', hot: true } : { head: 'Rising again', say: `${facing}The ship comes down again by itself.` };
    if (a.height > P.FINAL && !self && !P.byHand(s, a)) {
      if (s.speed > 15 && (wait <= 0 || (s.burning() && wait < 15))) return { head: 'Brake now', say: `${facing}Z for full power, until this says to let it fall.`, hot: true };
      if (s.lands && s.burning() && a.height < P.SELF && s.hold === 'back') return { head: 'Nearly down', say: 'Keep braking. Once you stop falling, the ship lets itself down.' };
      if (s.burning()) return { head: 'Let it fall', say: 'Press X. You are slow enough for now.', hot: true };
      if (into > 60) return { head: `Falling to ${name}`, say: `${facing}The thin air helps only a little. You brake with the engine. Press N to skip ahead.`, now: [['Air in', time(into)]], skip: s.t + into - 10 };
      return { head: 'Get ready to brake', now: isFinite(wait) ? [['Brake in', time(wait)]] : null, say: `${facing}${hung ? 'The parachute is helping. ' : ''}${wait > 25 ? s.forced ? 'Press . to speed up time.' : 'Press N to skip to just before the burn.' : 'Get ready to press Z.'}`, skip: wait > 25 && !s.forced ? a.start - 15 : null };
    }
    const aim = [['Aim for', `${Math.max(2, Math.round(a.safe))} m/s`], ['Can take', `${limit} m/s`]];
    if (!s.lands && s.speed > Math.max(a.safe * 1.5, limit * 0.5) && s.speed ** 2 / 2 / Math.max(a.height, 1) + b.g < 0.4 * P.pull(s)) return { head: 'Slow down', now: aim, say: `${facing}Hold W, until you are close to the speed to aim for.`, hot: true };
    if (s.speed > Math.max(a.safe * 1.5, limit * 0.5)) return { head: 'Slow down', say: `${facing}Z for full power, until you are slow enough.`, now: [['Aim for', `${Math.round(a.safe)} m/s`]], hot: true };
    if (!s.lands && s.throttle > Math.min(3 * s.hover, 0.5 + 0.5 * s.hover) && (s.speed - 0.5 * Math.max(0, s.throttle * P.pull(s) - b.g) /* half a second to react */ < a.safe * 0.9 || s.climbRate > -1)) return { head: 'Slow enough', now: aim, say: `${s.throttle > 0.6 ? 'Press X' : 'Hold S'} before the ship rises again. Then let it sink, near the speed to aim for.`, hot: true };
    if (s.lands && !self && s.throttle > s.hover * 1.6) return { head: 'Last 100 metres', say: 'Keep braking. The power eases by itself once you stop falling.' };
    const step = s.sideStep, way = off => [['Level at', off > 0 ? `${dist(off)} ▶` : `◀ ${dist(-off)}`]];
    if (step && Math.abs(step.off) > 5) return { head: 'Steep ground', now: way(step.off), say: `The ship is moving over to level ground. ${Math.abs(step.off) > 60 && !s.warp && b.g < 0.5 ? 'That takes a while. Press . for faster time.' : 'To land by hand, press W or S.'}` };
    const l = P.tiltAt(b, s.place, s.stance) > (s.lands ? P.STEEP : s.slant) && s.eased === undefined && a.height > 15 ? s.level : null;
    if (l && Math.abs(l.off) > 5 && s.speed <= a.safe * 1.5 && s.throttle <= s.hover * 1.6) return { head: 'Steep ground below', now: way(l.off), say: s.lands ? 'A tall ship falls over on it. Press Z, and the ship stops and moves to level ground.' : `A tall ship falls over on it. Lean ${l.off > 0 ? 'right with D' : 'left with A'}, add power with W, then stop with 3.` };
    if (self) return { head: a.height > P.FINAL ? 'Nearly down' : 'Last 100 metres', say: 'The ship is letting itself down. To land by hand, W slows the fall and S lets it speed up.' };
    return { head: s.lands ? 'Last 100 metres' : 'The last stretch', now: aim, say: `${facing}W slows the fall, S lets it speed up. At the gold line you hover.`, hot: s.speed > a.safe * 1.2 };
  }
  /* A long loop that would dip into the air or the ground: lift its low end with a sideways push, from high up where that is cheap. */
  function lift(s, high = low(s.body), head = 'Raise periapsis') {
    const b = s.body, v = s.vessel, o = s.path()[0].orbit, r = Math.hypot(v.x, v.y), apo = o.nextApo(s.t);
    if (s.climbRate > 0 && apo - s.t > 60 && !s.burning()) return { head, now: [['Burn in', time(apo - s.t)]], say: 'This path comes down again. Raise it at apoapsis. Press N to skip there.', skip: apo - 20, mark: apo };
    const vt = Math.abs(v.x * v.vy - v.y * v.vx) / r, want = sideways(b, r, s.climbRate, b.radius + high), dv = Math.abs(want - vt), way = want > vt ? 1 : -1;
    return { head, say: `${face(s, 'plan')}${s.burning() ? 'Keep burning' : 'Then press Z'}. The engine stops by itself.`, now: [['Takes', speed(dv)]], hold: 'plan', plan: Math.atan2(v.y, v.x) + o.dir * way * Math.PI / 2, dv, told: 'On course. Engine cut for you' };
  }
  /* Round enough to count as an orbit, with a little to spare */
  const settled = s => { const o = s.path()[0].orbit, b = s.body, clear = o.peri - P.clearOf(b); return clear > low(b) * 0.15 || (clear > 0 && o.apo - b.radius > low(b) * 2); };
  function rising(s) {
    if (s.body.gas && s.alt < airTop(s.body)) return sinking(s);
    const b = s.body, o = s.path()[0].orbit, top = low(b), apo = o.apo - b.radius, toApo = o.nextApo(s.t) - s.t, head = `Up from ${b.name}`;
    const clear = 90 - P.skyline(b, s.place, s.alt) * 180 / Math.PI - 14; // lean no further than the mountains ahead allow
    const lean = s.above < Math.max(top * 0.0075, 40) ? 0 : clamp(b.atmo ? Math.min(85, 25 + 60 * (s.alt / (top * 0.6)) ** 0.6) : 60, 0, Math.max(0, clear));
    if (apo < (s.burning() && s.hold !== 'forward' ? top : airTop(b) + (top - airTop(b)) * 0.5)) return { head, say: 'Keep the red nose on the gold marker and keep burning. The engine stops by itself.', lean, done: s => s.path()[0].orbit.apo - s.body.radius >= top, told: 'High enough. Engine cut for you' };
    const speedThere = Math.sqrt(Math.max(0, b.mu * (2 / o.apo - 1 / o.a))), dv = Math.sqrt(b.mu / o.apo) - speedThere, start = o.nextApo(s.t) - half(s, dv);
    const v = s.vessel, r = Math.hypot(v.x, v.y), mine = s.burning() && s.hold === 'plan' && s.levelling === b;
    if (mine || (speedThere < dv * 0.25 && start - s.t < 40)) { // straight up and hardly moving at the top, so "forward" would point nowhere: push level instead
      const turn = (v.x * v.vy - v.y * v.vx) / r, way = Math.abs(turn) < 2 ? -1 : Math.sign(turn), side = turn * way, left = Math.sqrt(b.mu / r) - side, wait = start - s.t; s.levelling = b;
      return { head: 'Round out the orbit', say: `${face(s, 'plan')}${mine ? 'Keep burning' : wait > 2 ? 'Get ready to press Z' : 'Press Z now'}. The engine stops by itself in orbit.`, now: mine ? null : [['Burn in', wait > 2 ? time(wait) : 'now']], hold: 'plan', plan: Math.atan2(v.y, v.x) + way * Math.PI / 2, dv: Math.max(0, left), told: `In orbit round ${b.name}. Engine cut for you` };
    }
    if (s.burning() && s.hold === 'forward' || start - s.t < 3 || toApo > o.period / 2) return { head: 'Round out the orbit', say: `${face(s, 'forward')}${s.burning() ? 'Keep burning' : 'Press Z'}. The engine stops by itself in orbit.`, hold: 'forward', lean: 90, done: settled, told: `In orbit round ${b.name}. Engine cut for you` };
    return { head, say: s.burning() ? 'Press X and coast to apoapsis.' : `${face(s, 'forward')}Coast to apoapsis. You burn there.${start - s.t > 40 && s.alt > airTop(b) ? ' Press N to skip ahead.' : ''}`, now: s.burning() ? null : [['Burn in', time(start - s.t)]], skip: start - s.t > 40 ? start - 15 : null, lean: 90 };
  }

  /* From an orbit round Loam into its air: straight away, or timed for the region the pilot chose. */
  function goHome(s) {
    const tip = { head: 'Going home', hold: 'back', done: s => Landing.wanted(s) && s.descent ? Landing.reached(s) : dips(s), told: 'On the way down. Engine cut for you' };
    if (s.burning()) return { ...tip, say: 'Keep burning. The engine stops by itself when the path drops into the air.' };
    return Landing.wanted(s) && comeDown(s, tip) || { ...tip, say: `${face(s, 'back')}Then press Z. The engine stops by itself when the path drops into the air.` };
  }
  /* Nothing left that could push: every engine is lit and has run dry. */
  const dry = s => !s.vessel.engines().length && !s.vessel.parts.some(p => p.thrust && !p.on);
  function next(s) {
    const tip = advise(s); if (!tip) return tip;
    if (s.burning() && tip.skip && !tip.hold) return { head: tip.head, say: 'Press X to cut the engine.' };
    if (!dry(s)) return tip;
    const p = s.path()[0], b = s.body;
    if (s.vessel.landed) return { head: tip.head, say: `The tanks are empty, so this ship stays on ${b.name}. Press R to fly again.` };
    if (!tip.hold && tip.plan === undefined && !tip.mark) return tip;
    return { head: 'No fuel left', say: `This ship can only follow its path now. ${isFinite(p.t1) && p.why !== 'loop' ? 'Press N to see where it leads, or R' : 'Press R'} to fly again.`, skip: isFinite(p.t1) && p.why !== 'loop' && p.t1 - s.t > 60 ? p.t1 + 2 : null };
  }
  function advise(s) {
    const v = s.vessel, b = s.body, goal = bodies[s.goal] || P.moon, home = b === P.planet;
    if (s.over || !s.launched || !v.parts.length) return null;
    if (v.landed) {
      if (home) return null;
      const on = goal === b ? null : goal.name;
      const here = s.region; return { head: here ? `You landed in ${here.name}` : `You landed on ${b.name}`, say: `Drag the view to look around, or press P to save. To ${on ? `leave for ${on}` : 'lift off'}, press Z.` };
    }
    if (spent(s) && s.nextStage && v.parts.some(p => p.thrust && !p.on) && !(home && s.alt < airTop(b))) return { head: 'Out of fuel', say: 'Press Space to drop the empty stage and light the next.' };
    const p = s.path()[0], o = p.orbit, down = o.peri < b.radius + (goal === b && !P.thick(b) ? 0 : lid(b));
    if (!b.up) { // round the sun
      const to = stepTo(b, goal) || P.planet; if (o.peri < b.radius) return { head: 'Falling into the sun', say: `${face(s, 'forward')}Burn forward to miss it.`, hot: true };
      return onTheWay(s, to, goal);
    }
    const d = s.descent; if (d && d.body === b && goal === b && s.burning() && s.hold === 'back' && Math.abs(s.t - d.t) < 90 + 2 * half(s, d.dv) && !dips(s)) return home ? goHome(s) : round(s, goal); // that burn is on
    const l = s.lowering; if (l && l.body === b && s.burning() && s.hold === 'back' && o.a > 0 && o.apo >= l.most) return lower(s, l.most);
    if (!s.burning()) { s.slowing = null; if (s.hold !== 'plan') s.levelling = null; } else if (s.slowing === b && s.hold === 'back' && within(goal, b) && !caught(s)) return arriving(s, goal);
    if (home) {
      if (goal === b) return o.a < 0 || o.apo > b.soi ? arriving(s, goal) : s.inOrbit || (s.burning() && s.hold === 'back' && s.alt > airTop(b)) ? goHome(s) : null;
      if ((o.a < 0 || o.apo > b.soi) && within(goal, b) && (p.why !== 'enter' || (o.a < 0 && s.climbRate < 0 && p.t1 > o.nextPeri(s.t))) /* a moon met on the way out again is only chance */ && !(s.burning() && s.hold === 'forward')) return arriving(s, goal);
      if (goal !== b && down && o.a > 0 && o.apo < b.soi && o.apo - b.radius > low(b) * 5 && s.alt > low(b) * 2 && (s.climbRate > 0 || o.nextPeri(s.t) - s.t > 300)) return lift(s);
      if (stepTo(b, goal)) return s.inOrbit || p.why === 'enter' || o.apo > 1e6 && s.alt > airTop(b) && (!down || s.climbRate > 0) ? round(s, goal) : null;
      return s.inOrbit || p.why === 'exit' || (p.why === 'enter' && s.alt > airTop(b)) || (s.burning() && s.trip && s.hold === 'forward' && s.alt > airTop(b)) ? leavePlanet(s, goal) : null;
    }
    if (s.burning() && s.hold === 'plan' && s.levelling === b && goal !== b) return rising(s);
    // A burn that has only just cleared or met the ground still has a little way to go
    const o1 = o.peri - P.clearOf(b);
    if (s.burning() && goal !== b && s.hold === 'forward' && o1 >= 0 && !settled(s) && o.apo - b.radius < low(b) * 2 && s.climbRate > -60) return rising(s);
    if (s.burning() && goal === b && s.hold === 'back' && down && !dips(s) && s.above > low(b) / 3 && s.alt > airTop(b) && o.a > 0 && o.apo < b.soi) return round(s, goal);
    if (o.a < 0 || o.apo > b.soi) { // not held by this world
      if (within(goal, b)) return arriving(s, goal);
      if (down && s.climbRate < 0 && s.above > 1e3) return lift(s, low(b), `Steer clear of ${b.name}`);
      return planetOf(b) === b ? leavePlanet(s, goal) : outward(s, goal === b.up && !goal.gas);
    }
    if (goal === b && s.burning() && s.hold === 'back' && !down && o.apo - b.radius > low(b) * 2.5) return arriving(s, goal);
    if (!down) return round(s, goal);
    if (goal !== b && o.apo - b.radius > low(b) * 5 && s.alt > low(b) * 2 && (s.climbRate > 0 || o.nextPeri(s.t) - s.t > 300)) return lift(s);
    return goal !== b && s.alt < low(b) * 1.5 && (s.climbRate > -5 || (s.burning() && s.hold === 'forward')) ? rising(s) : falling(s);
  }

  /* The engine's own part, called every frame after the sim has moved. Small burns ease off, and every burn with an end
     stops there, at normal time speed. Returns what to tell the pilot when it has cut the engine. */
  function tend(s, tip) {
    if (s.myBurn && (s.hold === 'plan' || s.myBurn.auto)) { s.judge = null; s.least = undefined; return null; } // the pilot's own burn ends by itself: burn.js
    if (tip && tip.plan !== undefined && s.burning() && s.least !== undefined && s.least < 2 && Math.cos(tip.plan - s.markAngle) < 0) { s.least = undefined; s.throttle = 0; return tip.told; } // it now points the other way: just past the end
    if (tip && tip.plan !== undefined) { if (!(s.burning() && tip.dv < 0.3)) s.markAngle = tip.plan; } // a nearly finished burn points nowhere in particular
    else if (s.hold === 'plan') { const on = s.burning(); s.setHold('steady'); if (on) { s.throttle = 0; return 'On course. Engine cut for you'; } } // that burn has done its work
    if (!s.burning()) s.least = undefined;
    s.judge = null; if (!tip || !s.burning() || s.over || (tip.hold && s.hold !== tip.hold)) return null;
    const small = tip.plan !== undefined && tip.dv !== undefined; if (!small && !tip.done) return null; // without dv it is the pilot's own burn, only pointed at
    s.paths = null; // judge by this instant, not by a path a few frames old
    if (tip.done) s.judge = s => { s.paths = null; return tip.done(s); };
    if (small) {
      if (s.warp > 0) s.setWarp(0);
      const left = tip.dv, a = s.vessel.engines().reduce((n, e) => n + (e.solid ? 0 : e.thrust), 0) / s.vessel.mass;
      const off = Math.abs(P.wrap(s.vessel.angle - s.markAngle));
      if (left < 0.012 || (s.least !== undefined && left > s.least + 0.3 && off < 0.1)) { s.least = undefined; s.throttle = 0; return tip.told; }
      if (off > 0.1) { s.throttle = 0.004; return null; } // wait for the nose to come round
      s.least = Math.min(s.least ?? Infinity, left);
      if (a) s.throttle = clamp(left / a / 0.6, 0.004, s.throttle > 0.99 || s.throttle < 0.02 ? 1 : s.throttle);
      return null;
    }
    if (tip.done(s)) { s.throttle = 0; if (!s.vessel.landed) s.setWarp(0); return tip.told || 'Engine cut for you'; }
    return null;
  }
  return { next, tend, clearLegs, Units, stepTo, planetOf, low, arrive };
});
