/* The tutorials: short flights that each teach one idea, and the whole trip to Pim. No drawing and no page, so a
   scripted pilot can fly them in Node. coach.js puts them on screen.

   A lesson explains why something works and sets a goal. How to get there is up to the pilot. The keys come only as a
   hint, in the words of the ordinary guide, and only when asked for. So never name a key in here.

   A card is read by someone in a hurry: a \n in a text begins a new paragraph, one for each thought, of two lines or three.
   test/lessons.js complains about longer ones.

   A lesson:
     id, name, about, minutes
     start(kit)       the sim to begin with; kit is { ferry, station }, designs that lessons.js does not hold itself
     goals            one after the other. The lesson is won when all are reached; `well` says so on screen
     lost(sim)        why it cannot be finished any more, or nothing
     fuel             false if the lesson can still be finished with empty tanks
     guide(sim)       only where the ordinary guide does not fit: a tip like those of guide.js, for the hints
   A goal. Wherever a text is expected, a function of (sim, tip) may stand; tip is what the ordinary guide says:
     id, head         a heading of at most 24 letters
     why              the idea, on a card, while time stands still
     ask              { q, a: [[answer, right, what to say to it], ...] }: a question to think about before the goal is told
     goal             what to reach, at most 105 letters. It stays on the desk
     meter(sim, tip)  one or two figures that show how far it is: [[label, value], ...], up to 10 and 9 letters
     hint             the first hint: a thought, no key
     done(sim, tip)   true once it is reached
     cut              true if the engine stops by itself at that moment, so that a success is not spoiled
     when(sim, tip)   only for a goal that comes when something happens. It goes before the others and may never come
     moments          the times at which time stops again, each once: { id, when, head, say, slow, sketch }. sketch(sim, tip)
                      gives a drawing for the card, see sketch.js. A moment has a goal's
                      `slow` too: from here on time runs this much slower, until the next goal or a faster time is chosen
     slips            the same, for mistakes: they say what went wrong, and the pilot may take it back
     show, light      what to light up: ids on the page, the first one that is there; or the ship itself, and the station
                      once it is near. With both, show only says where the card goes
     map, ship        true to open the map, or to show the ship
     fast             true where there is only something to watch: the card offers faster time */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(() => ({ P: require('./physics.js'), D: require('./design.js') }));
  else root.Lessons = make(() => ({ P: Physics, D: Design })); // asked for only when flying: the start screen has the list but no physics
})(typeof self !== 'undefined' ? self : this, function (game) {
  'use strict';
  const KEEP = 'flight-lessons', km = 1e3;

  /* ---------- Where lessons start ---------- */
  /* A rocket already in flight, `up` metres high on an orbit from `low` to `high`, on its way up or `sinking`, with `fired` stages gone. */
  function place(design, { body = 'osta', low, high, up = low, sinking = false, at = Math.PI / 2, fired = 0, hold = 'steady', goal = 'pim', from = null }) {
    const { P, D } = game(), s = P.Sim.launch(D.fromDesign(design), from), v = s.vessel, b = P.bodies[body], p = b.radius + low, q = b.radius + high, r = b.radius + up;
    const across = Math.sqrt(2 * b.mu * p * q / (p + q)) / r, rise = Math.sqrt(Math.max(0, b.mu * (2 / r - 2 / (p + q)) - across ** 2)) * (sinking ? -1 : 1), c = Math.cos(at), n = Math.sin(at);
    while (s.stage < fired && s.fireStage());
    s.debris = []; s.events.length = 0; s.launched = true; s.body = b; s.goal = goal; s.maxAlt = high; s.throttle = 0; v.landed = false; v.flew = true; v.spin = 0;
    Object.assign(v, { x: r * c, y: r * n, vx: c * rise + n * across, vy: n * rise - c * across }); // clockwise, the way that leaning right leads
    v.angle = Math.atan2(v.vy, v.vx); s.changed(); s.setHold(hold); return s;
  }
  const fill = (s, id, much) => { const p = s.vessel.part(id); p.fuel = p.fuelMax * much; s.vessel.balance(); };
  const wren = () => game().D.wren;
  const onPad = () => { const { P, D } = game(), s = P.Sim.launch(D.fromDesign(wren()), null); s.throttle = 1; s.goal = 'pim'; return s; };
  function near(kit, gap) { // the ferry, at rest some way in front of one of the station's ports
    const { P } = game(), up = place(kit.station, { low: 100 * km, high: 102 * km, fired: 9 }), s = place(kit.ferry, { low: 100 * km, high: 102 * km, fired: 2, from: up.leave() }), o = s.targetShip.v, u = Math.atan2(o.y, o.x);
    Object.assign(s.vessel, { x: o.x + Math.cos(u) * gap * 0.35 - Math.sin(u) * gap, y: o.y + Math.sin(u) * gap * 0.35 + Math.cos(u) * gap, vx: o.vx, vy: o.vy, angle: u }); s.changed(); s.setHold('steady'); return s;
  }

  /* ---------- What goals look at ---------- */
  const air = 45 * km, home = s => s.body.id === 'osta', atPim = s => s.body.id === 'pim';
  const heights = s => { const o = s.path()[0].orbit; return { top: o.a > 0 ? o.apo - s.body.radius : Infinity, low: o.peri - s.body.radius }; };
  const far = m => !isFinite(m) ? 'escaping' : m < -999.5 * km ? 'far below' : Math.abs(m) < 9950 ? `${Math.round(m).toLocaleString('en')} m` : `${Math.round(m / km).toLocaleString('en')} km`.replace('-', '−');
  const pace = v => `${v < 9.95 ? v.toFixed(1) : Math.round(v).toLocaleString('en')} m/s`, clock = t => `${Math.floor(Math.round(t) / 60)}:${String(Math.round(t) % 60).padStart(2, '0')}`;
  const ends = s => { const { top, low } = heights(s); return [['Apoapsis', far(top)], ['Periapsis', low < 0 ? 'in ground' : far(low)]]; };
  /* How the nose points: 1 along the flight, -1 against it. */
  const along = s => Math.cos(game().P.wrap(s.vessel.angle - Math.atan2(s.vessel.vy, s.vessel.vx)));
  const last = s => !s.vessel.parts.some(p => p.thrust || p.kind === 'tank'), armed = s => s.vessel.parts.some(p => p.chute && p.armed);
  const down = s => s.height, self = s => s.eased !== undefined && s.throttle === s.eased;
  const beside = s => { const t = s.targetShip; return t && t.body === s.body ? s.rel(t) : null; };
  /* The one count-down that matters, from the guide: how long until the burn, or nothing. */
  const due = tip => { const n = (tip.now || []).find(n => /^(Burn|Brake) in$/.test(n[0])); if (!n) return null; if (n[1] === 'now') return 0; const p = n[1].split(':'); return p.length > 1 && p.every(x => /^\d+$/.test(x)) ? p.reduce((a, x) => a * 60 + +x, 0) : null; };
  const wait = (tip, or) => due(tip) !== null ? (tip.now || []).find(n => /^(Burn|Brake) in$/.test(n[0])) : or;
  const ripe = (s, tip) => !s.burning() && (/Press Z now/.test(tip.say) || due(tip) === 0 || tip.head === 'Round out the orbit'); // the guide would burn at this moment
  /* A burn is centred on its place, so it begins some way before. Says so, because otherwise the clock seems to be wrong. */
  const early = (s, t, place) => { const left = Math.round(t - s.t); return left > 3 ? `${place} is still ${left} seconds away.\nBut a burn takes time, so half of it goes before that point and half after.` : `${place} is right here.`; };
  const apoapsis = s => s.path()[0].orbit.nextApo(s.t), periapsis = s => s.path()[0].orbit.nextPeri(s.t);
  const soon = say => ({ id: 'soon', head: 'Nearly there', say, when: (s, tip) => !s.burning() && s.throttle === 0 && due(tip) > 3 && due(tip) < 15 });
  const moment = (say, more) => ({ id: 'now', head: 'This is the moment', say, when: ripe, ...more });

  /* Why the mark on the map is where it is. Comes as soon as there is a mark, and well before its burn. */
  const drawn = () => typeof Sketch === 'object' ? Sketch : null; // only the flight page draws
  const marked = (say, sketch) => ({ id: 'mark', head: 'Why the mark is there', say, sketch: (s, tip) => drawn() && sketch(drawn(), s, tip), light: 'mark', when: (s, tip) => (tip.mark || (s.meetPlan() || {}).t) > s.t + 30 && !s.burning() && due(tip) > 40 });
  const markPim = marked((s, tip) => `The mark on your orbit is where to burn.\nThe autopilot worked it out: you arrive on the far side of Loam, and Pim moves on by ${drawn() ? drawn().moon(s, tip.mark).moves : 75}° during your flight.\nBurn here, and you both arrive together.`, (d, s, tip) => d.moon(s, tip.mark));
  const markHome = marked('The mark on your orbit is where to burn.\nThe autopilot worked it out: your path bends as you climb away from Pim, and from here it ends up pointing backward along Pim’s own way.', (d, s) => d.home(s));
  const markStation = marked('The mark on your orbit is where to burn.\nThe autopilot worked it out: you arrive on the far side of Loam, and the station moves on meanwhile.\nBurn here, and you both arrive together.', (d, s) => d.station(s));

  /* Hints that fit anywhere, for flights that ask for everything at once. They are read off the guide, but name no key. */
  function nudge(s, tip) {
    if (tip.head === 'Out of fuel' || /next stage|drop the/.test(tip.say)) return 'Look at the list of stages on the right.\nWhat is empty is only weight, and the next one is ready.';
    if (tip.push) return 'Which way do you have to go from here?\nEach arrow key pushes the way it points.';
    if (tip.lean !== undefined && s.burning() && !tip.hold) return 'Speed sideways is what keeps you up.\nTip over with the gold marker on the dial.';
    if (/parachute/.test(tip.say)) return 'Below you there is thick air, and in thick air there is a gentler way to stop than an engine.';
    if (tip.plan !== undefined) return 'The guide has worked out a small push in an odd direction.\nThe autopilot has a mode that points at it.';
    if (tip.skip > s.t) return 'There is nothing to do right now but wait for the right moment.\nYou can skip the wait.';
    if (s.burning()) return 'Watch the figures, and stop as soon as you have what you want.';
    if (tip.hold === 'forward' || /face forward/.test(tip.say)) return 'You need more speed here.\nSo push the way you already fly, and watch what happens to the far side of your path.';
    if (tip.hold === 'back' || /backward|brake|power/i.test(tip.say)) return 'You need less speed here.\nSo push against the way you fly, engine first.';
    return 'Look at the map: where does your path lead now, and where do you want it to lead?';
  }

  /* ---------- Goals ---------- */
  const STAGE = { id: 'stage', when: (s, tip) => tip.head === 'Out of fuel' && s.nextStage && s.climbRate > 0, head: 'The engine stops', why: 'The tank is empty. From here on it is only weight that the next engine would have to lift.\nThat is why a rocket comes in stages: it leaves behind what it no longer needs.',
    goal: 'Get rid of the empty stage, and get going again.', hint: 'The list on the right shows your stages.\nFiring the next one drops the old one, and lights the new engine.', show: ['side'], done: s => s.burning() };
  const UP = [
    { id: 'launch', head: 'Get off the ground', why: 'A rocket climbs when its engine pushes harder than its weight pulls.\nThe bar at the right end of this panel shows the push in g.\nAt 1 g the ship would only hang there. Anything more lifts it.',
      goal: 'Fire the first stage, and see how many g it takes to climb.', meter: s => [['Push', `${((s.launched ? s.vessel.accel : s.body.g) / 9.81).toFixed(1)} g`], ['Height', far(Math.max(0, s.above))]],
      hint: 'The list on the right shows the stages.\nThe bottom one goes first, and nobody has fired it yet.', show: ['panel'], done: s => s.launched && s.above > 600 },
    STAGE,
    { id: 'lean', head: 'Turn height into speed', why: s => `You go straight up. If the engine stopped now, you would fall straight back.\nWhat keeps a ship in space is speed sideways: about ${(Math.round(Math.sqrt(s.body.mu / (s.body.radius + 80 * km)) / 100) * 100).toLocaleString('en')} m/s of it.\nBut the air is thickest down here, so tip over little by little.\nAnd go right: Loam itself turns that way, which gives you about 130 m/s for nothing.`,
      goal: 'Climb, and tip over to the right as you go. Reach 400 m/s sideways.', meter: s => [['Sideways', pace(Math.abs(s.sideRate))], ['Height', far(s.above)]],
      hint: 'The gold marker on the dial shows an angle that suits your height.\nKeep the red nose on it, with short presses.', show: ['dial'], done: s => Math.abs(s.sideRate) > 400,
      slips: [{ id: 'straight', head: 'Still going straight up', say: 'Gravity takes 10 m/s from your climb every second, and none of your speed goes sideways. You would come down where you started.\nTip over now, while the engine burns.', when: s => s.alt > 8 * km && Math.abs(s.sideRate) < 90 }] },
    { id: 'cut', head: 'Know when to stop', why: 'Look at your apoapsis. It is the highest point of your path, the height you will reach even with the engine off.\nThe air ends 45 km up, and nothing slows you down beyond that.',
      goal: 'Stop the engine once your apoapsis is about 60 km up.', meter: s => [['Apoapsis', far(heights(s).top)], ['Height', far(s.above)]],
      hint: 'You do not have to burn all the way up. Your speed carries you to the apoapsis for free.', show: ['read'], done: s => !s.throttle && s.climbRate > 0 && heights(s).top > 50 * km,
      slips: [{ id: 'more', head: 'Higher than you need', say: 'Your apoapsis is past 100 km. The fuel you burn now lifts it even more, and you will miss that fuel later.\nLet the ship coast.', when: s => s.burning() && heights(s).top > 100 * km }] }
  ];
  const ROUND = { id: 'round', head: 'Miss the ground', why: 'The engine is off, so you are falling already: up to your apoapsis, and down again.\nAn orbit is a fall that keeps missing the ground.\nFor that, your periapsis, the lowest point of the path, has to come up out of the air.',
    ask: { q: 'Where does a push lift the periapsis the most?', a: [['Right here, while I climb', false, 'Here part of the push would only lift the apoapsis even higher.'], ['At the apoapsis', true, 'Yes. A push changes the opposite side of your path the most, and the periapsis lies opposite the apoapsis.'], ['At the periapsis', false, 'That point is deep in the ground right now. You would not live to push there.']] },
    goal: 'Lift your periapsis above 45 km, with a push around the apoapsis.', meter: (s, tip) => [wait(tip, ['Apoapsis', far(heights(s).top)]), ends(s)[1]],
    hint: 'To miss the ground you have to be faster. So push the way you already fly.\nThe autopilot can hold that direction for you, and you can skip the wait.', show: ['read'], done: s => home(s) && s.inOrbit, cut: true,
    moments: [soon('Your burn begins in a few seconds. Which way does the ship have to point to make you faster?\nTurn it there first.'), moment(s => `${early(s, apoapsis(s), 'Apoapsis')}\nSo now is the time for full power. Watch your periapsis.`)],
    slips: [{ id: 'wrong', head: 'That slows you down', say: 'You are pushing against the way you fly, so your path gets shorter.\nThe arrow on the rim of the dial shows where you are going.', when: s => s.burning() && s.alt > air && along(s) < -0.3 },
      { id: 'high', head: 'The wrong end goes up', say: 'Your apoapsis runs away while your periapsis stays low.\nStop, coast up to the apoapsis, and push there.', when: s => s.burning() && heights(s).top > 200 * km && heights(s).low < 0 }] };

  /* Changing an orbit has no trip behind it, so it has a guide of its own. */
  const WIDE = 300 * km, ALMOST = 285 * km;
  const power = s => s.vessel.engines().reduce((a, e) => a + e.thrust, 0) / s.vessel.mass, speedAt = (s, r, a) => Math.sqrt(s.body.mu * (2 / r - 1 / a));
  /* Burn at the end of the orbit that comes round at t, where it takes dv. */
  function at(s, t, dv, way, name, head, tip) {
    const face = s.hold === way ? '' : way === 'back' ? 'Press 3 to face backward. ' : 'Press 2 to face forward. ', o = s.path()[0].orbit, burn = { at: t, ahead: way === 'back' ? -Math.abs(dv) : Math.abs(dv) }, late = t - s.t > o.period * 0.6, left = late ? 0 : t - Math.abs(dv) / (power(s) || Infinity) / 2 - s.t;
    if (s.burning()) return left > 60 ? { head, say: 'Press X to cut the engine.' } : { head, say: 'Keep burning. The engine stops by itself.', hold: way, ...tip };
    if (left > 45) return { head: `Go to ${name}`, say: 'You burn there. Press N to skip ahead.', now: [['Burn in', clock(left)]], skip: s.t + left - 10, mark: t, burn };
    return { head, say: `${face}${left > 1 ? 'Get ready to press Z.' : 'Press Z now for full power.'} The engine stops by itself.`, now: [['Burn in', left > 1 ? clock(left) : 'now']], mark: t, burn, hold: way, ...tip };
  }
  function reshape(s, goal) {
    const { top, low } = heights(s), R = s.body.radius, o = s.path()[0].orbit, face = (way, key) => s.hold === way ? '' : `Press ${key} to face ${way === 'back' ? 'backward' : 'forward'}. `, on = s.burning();
    if (goal === 'narrow') {
      if (low > 115 * km || (on && top > 200 * km && low > 101 * km)) return { head: 'Lower the far side', say: on ? 'Keep burning. The engine stops by itself.' : `${face('back', 3)}Press Z now for full power. The engine stops by itself.`, hold: 'back', done: s => heights(s).low <= 101 * km, told: 'Periapsis is at 100 km. Engine cut for you' };
      if (top < 118 * km) return { head: 'Down again', say: on ? 'Press X to cut the engine.' : 'You are back where you started.' };
      return at(s, o.nextPeri(s.t), speedAt(s, o.peri, o.a) - Math.sqrt(s.body.mu / o.peri), 'back', 'periapsis', 'Lower your apoapsis', { done: s => heights(s).top <= 112 * km || heights(s).low < 60 * km, told: 'The orbit is round. Engine cut for you' });
    }
    if (top < ALMOST || (on && low < 150 * km && top < WIDE)) return { head: 'Raise your apoapsis', say: on ? 'Keep burning. The engine stops by itself at 300 km.' : `${face('forward', 2)}Press Z now for full power. The engine stops by itself.`, hold: 'forward', done: s => heights(s).top >= WIDE, told: 'Apoapsis is at 300 km. Engine cut for you' };
    if (low >= 280 * km) return { head: 'A round orbit again', say: on ? 'Press X to cut the engine.' : 'You circle Loam 300 km up.' };
    return at(s, o.nextApo(s.t), Math.sqrt(s.body.mu / o.apo) - speedAt(s, o.apo, o.a), 'forward', 'apoapsis', 'Raise your periapsis', { done: s => heights(s).low >= 285 * km || heights(s).top > 420 * km, told: 'The orbit is round. Engine cut for you' });
  }
  const CHANGE = [
    { id: 'up', head: 'Raise one side', why: 'You circle Loam 100 km up, always at the same speed. The map shows your orbit.', map: true,
      ask: { q: 'You speed up here, just for a moment. What happens to the orbit?', a: [['It grows all the way round', false, 'You come back through this very spot on every lap. So the orbit cannot rise here.'], ['The far side rises', true, 'Yes. You leave this spot faster, so you get further out before you turn back.\nBut you still come back through here.'], ['The ship climbs right here', false, 'You are faster, but still going sideways. The climb comes later, on the way to the far side.']] },
      goal: 'Try it: raise your apoapsis to 300 km, and see what the periapsis does.', meter: ends, hint: 'Faster means pushing the way you already fly.\nLet the autopilot turn the ship, and wait until it has turned.', show: ['read'], done: s => heights(s).top >= WIDE, cut: true,
      slips: [{ id: 'slower', head: 'That slows you down', say: 'You are pushing against the way you fly, so the far side sinks towards the air.\nUseful to know for the way down, but not now.', when: s => s.burning() && heights(s).low < 85 * km }] },
    { id: 'round', head: 'Make it round', why: 'The far side is 300 km up now, but this side still is at 100 km.\nThat is where you pushed.', map: true,
      ask: { q: 'Where do you push to lift this low side?', a: [['Here again, at the periapsis', false, 'That lifts the far side once more, and it is high enough.'], ['Over there, at the apoapsis', true, 'Yes. Seen from the apoapsis, this side is the far side.\nSo that is where the autopilot puts its mark on the map.']] },
      goal: 'Raise your periapsis to 300 km as well.', meter: (s, tip) => [wait(tip, ends(s)[0]), ends(s)[1]], hint: 'First you have to get there, and you can skip the wait.\nThen push forward again.', show: ['read'], done: s => heights(s).low >= 280 * km, cut: true,
      moments: [moment(s => `${early(s, apoapsis(s), 'Apoapsis')}`)],
      slips: [{ id: 'side', head: 'The wrong side rises', say: 'You are not at the apoapsis yet, so your apoapsis runs away and the periapsis hardly moves.\nStop, and go on to the apoapsis first.', when: s => s.burning() && heights(s).top > 350 * km && heights(s).low < 200 * km }] },
    { id: 'narrow', head: 'And back down', why: 'You climbed with two burns, and you know why each of them was where it was.\nThe way down needs nothing new.', map: true,
      goal: 'Bring both ends of the orbit below 120 km, and stay above the air.', meter: ends, hint: 'Turn everything round. If you slow down, the far side sinks.\nThen go there, and slow down once more.', show: ['read'], done: s => heights(s).top < 120 * km && heights(s).low > 50 * km, cut: true,
      moments: [{ id: 'low', head: 'Low enough over there', say: 'The far side is down to 100 km. The air begins at 45 km, so this is a good time to stop.\nWhat is left to do, and where?', when: s => s.burning() && heights(s).low < 100 * km && heights(s).top > 200 * km }],
      slips: [{ id: 'deep', head: 'You are getting into the air', say: 'Your periapsis is nearly down to 45 km, where the air begins.\nStop, or speed up again.', when: s => s.burning() && heights(s).low < 60 * km }] }
  ];

  const reaches = s => s.path().some(p => p.to && p.to.id === 'pim') || atPim(s);
  const AIM = { id: 'aim', head: 'Meet the moon', why: 'Pim circles Loam, 4,000 km up. Your flight there takes almost three hours.', map: true,
    ask: { q: 'Where do you aim?', a: [['At Pim, where it is now', false, 'By the time you get there, Pim has moved on.'], ['Ahead of Pim', true, 'Yes. You aim for the place where Pim will be when you arrive.\nSo it matters where on your orbit you burn.']] },
    goal: 'At the mark, stretch your orbit until it reaches Pim.', meter: (s, tip) => [wait(tip, ['Height', far(s.alt)]), ends(s)[0]], hint: 'You know how to make the far side of an orbit rise. This time it has to rise a lot.\nSkip to the mark first.', show: ['skip', 'guide'],
    done: (s, tip) => atPim(s) || (s.burning() ? !!tip.done && tip.done(s) : reaches(s)), cut: true,
    moments: [markPim, soon('Your burn begins in a few seconds. Pim is higher than you, so what has to change: your height, or your speed?\nTurn the ship first.'), moment((s, tip) => `${early(s, tip.mark, 'The mark')}\nWatch your path grow on the map.`)],
    slips: [{ id: 'early', head: 'Pim is not there yet', say: 'Your path will get that far out, but Pim will be somewhere else.\nStop, and wait for the mark.', when: s => s.burning() && heights(s).top > 4300 * km && !reaches(s) }] };
  const FIX = { id: 'fix', when: (s, tip) => tip.plan !== undefined && /correction/.test(tip.head) && !s.burning(), head: 'A small push goes far', why: 'You will miss the best place by a little.\nOut here a tiny push moves the end of your path by many kilometres.\nThe autopilot worked out the smallest push that puts it right, and the mark on the dial shows which way that is.',
    goal: 'Point the ship at the mark on the dial, and push. The engine stops by itself.', meter: (s, tip) => (tip.now || []).slice(0, 1), hint: 'The best direction is an odd one, so the autopilot has a mode for it.', show: ['dial'], done: (s, tip) => !s.burning() && !/correction/.test(tip.head) };
  const STAY = { id: 'stay', head: 'Let Pim keep you', why: 'You are on the way. Soon Pim’s gravity takes over and pulls you in, faster and faster.',
    ask: { q: 'You do nothing. What happens at Pim?', a: [['Its gravity holds me', false, 'It pulls you in, but that also makes you fast enough to get out again, like a ball that rolls through a bowl.'], ['I swing past and leave', true, 'Yes. You leave as fast as you came.\nTo stay, you have to lose speed while you are close to Pim.'], ['I crash into it', false, 'Your path leads past Pim, not into it. The map shows how close.']] },
    goal: 'Go to your closest point to Pim, and slow down there until you are in orbit.', meter: (s, tip) => [wait(tip, ['Height', far(s.alt)]), ['Speed', pace(s.speed)]], hint: 'To lose speed, push against the way you fly, engine first. The autopilot can turn you round.\nUntil then, skip the wait.', show: ['skip', 'guide'],
    done: s => atPim(s) && s.inOrbit && (!s.burning() || heights(s).top < 130 * km), cut: true,
    moments: [soon('Your closest point is near. The engine pushes towards the nose.\nSo where does the nose have to point to make you slower?'), moment(s => `${early(s, periapsis(s), 'Periapsis, your closest point,')}\nNow slow down, or you fly past.`)],
    slips: [{ id: 'past', head: 'You are flying past', say: 'You are behind your closest point, and Pim lets go of you.\nYou can still slow down here, but it costs more.', when: s => atPim(s) && !s.inOrbit && !s.burning() && s.climbRate > 0 && s.alt > 60 * km && !isFinite(heights(s).top) }] };

  /* Planning a burn of one's own. foreseen: the path it would lead to, worked out again only when the plan has changed. */
  const seenPlans = new WeakMap();
  function foreseen(s) {
    const p = s.myBurn; if (!p || !(p.ahead || p.out)) return null; const key = [p.at, p.ahead, p.out, !!p.run].join(), old = seenPlans.get(p); if (old && old.key === key) return old;
    const w = s.planned(); if (!w) return null; const o = w.path[0].orbit, R = w.body.radius, now = { key, time: w.time, top: o.a > 0 ? o.apo - R : Infinity, low: o.peri - R, reaches: w.path.some(q => q.to && q.to.id === 'pim') }; seenPlans.set(p, now); return now;
  }
  const evenly = h => !!h && h.low > 285 * km && h.top < 325 * km;
  /* The guide of this tutorial, which knows where the marks belong. */
  function drafting(s) {
    const p = s.myBurn, o = s.path()[0].orbit; if (s.lesson === 'fly' && p) return null; // the card of the burn says what to do
    if (s.lesson !== 'moon' && s.burning()) return { head: 'Your own burn', say: 'Press X to cut the engine.' };
    if (!p) return { head: 'Place a mark', say: 'Click your orbit on the map. The mark goes there, and a card for the burn opens.' };
    if (s.lesson === 'moon') return { head: 'A way to Pim', say: `Set Forward to ${Math.round((speedAt(s, o.a, (o.a + game().P.bodies.pim.dist) / 2) - Math.sqrt(s.body.mu / o.a)) / 10) * 10} m/s. Then drag the mark along your orbit until the card of the burn names Pim.` };
    if (Math.abs((p.at || 0) - o.nextApo(s.t)) > 60) return { head: 'The right place', say: 'Press “Apoapsis” on the card of the burn.' };
    return { head: 'The right amount', say: `Change Forward to ${Math.round((Math.sqrt(s.body.mu / o.apo) - speedAt(s, o.apo, o.a)) / 5) * 5} m/s, with + or by typing it, and watch the new periapsis.` };
  }
  const PLAN = [
    { id: 'place', head: 'Your own mark', why: 'You can plan a burn before you fly it: where on your path, which way, and how hard.\nA mark on the map stands for that plan. It costs no fuel to try one out.', map: true, show: ['guide'],
      goal: 'Put a mark on your orbit, wherever you like.', meter: ends, hint: 'The map is your drawing board, and the line of your orbit can be clicked.', done: s => !!s.myBurn && s.myBurn.at !== null },
    { id: 'round', head: 'See it before you fly it', why: 'The dashed line is the path that this burn would give you.\nOn the card you choose the place, the direction and the amount, and the line follows.', map: true, show: ['plan'],
      ask: { q: 'Your orbit goes from 100 to 300 km. Where does the mark belong, to make it round at 300 km?', a: [['At the periapsis', false, 'A push there lifts the far side, and that one is at 300 km already.'], ['At the apoapsis', true, 'Yes. From there the low side is the far side, so a push lifts it.']] },
      goal: 'Change the plan until both ends of the new path are near 300 km.', hint: 'Which place does the card offer for the top of your orbit?\nOnce the mark is there, give it more speed, bit by bit, and watch the dashed line.', done: s => evenly(foreseen(s)),
      slips: [{ id: 'deep', head: 'That plan hits the ground', say: 'You would slow down there, so the far side sinks into Loam.\nNo harm done: it is only a plan. Turn the direction round.', when: s => { const w = foreseen(s); return !!w && w.low < 0; } }] },
    { id: 'fly', head: 'Now for real', why: s => { const w = foreseen(s), p = s.myBurn; return `Your plan: ${Math.round(Math.abs(p ? p.ahead : 0))} m/s forward at the apoapsis. The engine needs ${Math.max(1, Math.round(w ? w.time : 0))} seconds for that.\nSo it starts half of that time before the mark, and ends half of it after.`; }, map: true, show: ['plan'],
      goal: 'Fly the burn, and watch your orbit become what you drew.', meter: (s, tip) => [wait(tip, ends(s)[0]), ends(s)[1]], hint: 'You can leave all of it to the ship, or face the mark yourself and burn when it is time.\nEither way you can skip the wait.', done: s => !s.burning() && !s.myBurn && evenly(heights(s)) },
    { id: 'moon', head: 'Draw a way to Pim', why: 'That is how the autopilot finds its marks: it tries places and amounts until the path leads where you want to go.\nNow you do the same for Pim. You need not fly it.', map: true, show: ['guide'],
      goal: 'Plan a burn whose path reaches Pim.', meter: s => { const w = foreseen(s); return w ? [['Reaches up', far(w.top)], ['Pim is at', far(4000 * km)]] : ends(s); }, hint: 'First the amount: the new path has to get as high as Pim.\nThen the place: drag the mark along your orbit, and the whole path swings round with it.', done: s => { const w = foreseen(s); return !!w && w.reaches; } }
  ];

  const descent = [
    { id: 'red', head: 'You reach the red zone', say: 'From here down you need all the room there is.\nSo: full power, against the way you fall.', when: (s, tip) => !s.burning() && s.speed > 40 && /^(Brake now|Slow down$)/.test(tip.head) },
    { id: 'last', slow: 0.5, head: 'The last stretch', say: 'Time runs at half speed from here, so that you can see it happen.\nYour speed has to be gone before the ground comes.', when: s => atPim(s) && s.burning() && !self(s) && down(s) < 350 && s.speed < 90 },
    { id: 'hover', head: 'The ship holds itself', say: 'You have stopped falling.\nThe power is now just below what your weight needs, so the ship sinks gently.\nThe gold line on the power bar is the point where it would hang still.\nYou can take over at any time.', show: ['gauge'], when: s => atPim(s) && self(s) && down(s) > 8 && down(s) < 350 }
  ];
  const LAND = [
    { id: 'turn', head: 'No air to help you', why: s => `Pim has no air, so a parachute is useless.\nOnly the engine can take away your ${Math.round(s.speed / 10) * 10} m/s.`, show: ['land'],
      ask: { q: 'When is the best time to brake?', a: [['Right away', false, 'Safe, but dear. You would hang high above the ground, and burn fuel just to stay up.'], ['As late as the engine allows', true, 'Yes. The less time you spend hanging, the less fuel it takes.\nThe red zone on the gauge is the room your engine needs to stop you.'], ['Just above the ground', false, s => `At ${Math.round(s.speed / 10) * 10} m/s the last 100 metres are gone in a third of a second. The engine needs more room than that.`]] },
      goal: 'Turn the ship so that the engine can slow you down.', meter: (s, tip) => [wait(tip, ['Height', far(down(s))]), ['Speed', pace(s.speed)]], hint: 'The engine pushes towards the nose.\nTo lose speed, the nose has to point back to where you came from.', done: s => along(s) < -0.97 },
    { id: 'brake', head: 'Brake in time', why: 'Now the engine points the way you fall.\nThe gauge shows how far the ground is. The red zone is the room you need to stop with full power.', show: ['land'],
      goal: 'Start to brake when you reach the red zone, and get below 40 m/s.', meter: (s, tip) => [wait(tip, ['Height', far(down(s))]), ['Speed', pace(s.speed)]], hint: 'Let the ship fall until it touches the red on the gauge. Skipping ahead saves time.\nThen use everything the engine has.', done: s => s.speed < 40, moments: [descent[0]] },
    { id: 'down', head: 'Set it down', why: s => `Nearly stopped, but ${Math.round(down(s) / 10) * 10} m up.\nIf you hang here, you burn fuel for nothing. If you fall too long, you are too fast again.\nThe colour of your speed says whether it suits your height.`, show: ['speedbox'],
      goal: s => `Fall a little, brake a little, and touch the ground at less than ${Math.floor(game().P.standsOn(s))} m/s.`, meter: s => [['Height', far(Math.max(0, down(s)))], ['Falling', pace(Math.max(0, -s.climbRate))]], hint: 'As a rule, fall at about a tenth of your height: 20 m/s when you are 200 m up.\nThe gold line on the power bar holds the ship still: just below it you sink, just above it you slow down.',
      done: s => s.vessel.landed && atPim(s) && !toppled(s), moments: [{ ...descent[0], id: 'again', head: 'Time to brake again', say: 'You are in the red zone once more. The lower you are, the less speed you can afford.' }, ...descent.slice(1)],
      slips: [{ id: 'dive', head: 'Too fast for this height', say: 'You let it fall for too long, and the engine needs room to stop you.\nSlow down a little all the way, so that your speed shrinks together with your height.', when: s => atPim(s) && !s.help && down(s) < 160 && down(s) > 3 && -s.climbRate > Math.max(15, down(s) * 0.23) },
        { id: 'bounce', head: 'You are going up again', say: 'The engine pushes harder than the ship weighs, so after stopping the fall it lifts you.\nEase off just before you stop. Then you sink on, slowly.', when: s => atPim(s) && !s.help && s.burning() && down(s) < 1000 && s.climbRate > 5 }] }
  ];
  const drops = s => home(s) || (p => p[0].why === 'exit' && p[1] && p[1].orbit.peri - p[1].orbit.body.radius < (s.burning() ? 27 : 32) * km)(s.path());
  const LEAVE = [
    { id: 'up', head: 'Up without air', why: 'The way up is the same as from Loam: gain speed sideways, and lift your periapsis.\nBut Pim has no air, and pulls only a sixth as hard.',
      ask: { q: 'How soon can you tip over?', a: [['Above 45 km, as at Loam', false, 'There you had to get out of the air first. Here there is none.'], ['Almost at once', true, 'Yes. Nothing slows you down here. Only the hills are in the way.']] },
      goal: 'Get into orbit round Pim, about 20 km up.', meter: ends, hint: (s, tip) => s.vessel.landed ? 'Lift off, and lean over as soon as you are clear of the ground.' : nudge(s, tip), show: ['read'], done: s => atPim(s) && s.inOrbit, cut: true,
      moments: [moment(s => `${early(s, apoapsis(s), 'Apoapsis')}\nYou know what to do here.`)],
      slips: [{ id: 'high', head: 'High enough', say: 'Your apoapsis is past 45 km, and there is no air to climb out of.\nStop, coast up, and round out the orbit there.', when: s => atPim(s) && s.burning() && heights(s).top > 45 * km && heights(s).low < 0 }] },
    { id: 'home', head: 'Fall back to Loam', why: s => `Together with Pim you race round Loam at ${Math.round(Math.sqrt(s.body.up.mu / s.body.dist) / 10) * 10} m/s.`, map: true,
      ask: { q: 'How do you get down to Loam?', a: [['Fly straight at it', false, 'You would still have Pim’s speed round Loam, and miss it by far.'], ['Lose Pim’s speed', true, 'Yes. You leave Pim backward along its own path.\nThen you hardly move round Loam any more, and fall down to it.'], ['Speed up along Pim’s path', false, 'That would lift you further away from Loam.']] },
      goal: 'At the mark, leave Pim so that your path dips into Loam’s air.', meter: (s, tip) => { const p = s.path(); return [wait(tip, ['Height', far(s.alt)]), ['Over Loam', p[1] && p[1].orbit.body.id === 'osta' ? far(p[1].orbit.peri - p[1].orbit.body.radius) : 'not yet']]; },
      hint: 'At the mark, the way you fly round Pim is just the opposite of the way Pim goes round Loam.\nSo speed up there.', show: ['skip', 'guide'], done: drops, cut: true, moments: [markHome, moment((s, tip) => `${early(s, tip.mark, 'The mark')}\nWatch where your path leads once it leaves Pim.`)] }
  ];
  const POD = [
    { id: 'pod', ship: true, head: 'What comes home', why: s => `Soon you hit the air at more than ${Math.floor(s.speed / km)} km a second.\nThe air in front of you cannot get out of the way. It is squeezed together, and gets hot enough to melt metal.\nOnly the pod has a heat shield.`,
      goal: 'Keep only the part of the ship that can take the heat.', hint: 'Everything below the pod has to go. The list on the right shows what each stage does.\nKeep the parachute for later.', show: ['side'], done: last },
    { id: 'shield', ship: true, head: 'Which end first?', why: 'The pod has a wide, flat end and a pointed one.',
      ask: { q: 'Which end should meet the air?', a: [['The pointed end', false, 'That is how to be fast. But now you want to slow down, and the point has no shield.'], ['The wide end', true, 'Yes. It carries the heat shield, and it pushes against far more air, so it slows you down high up where the air is thin.']] },
      goal: 'Turn the wide end of the pod towards the way you fly.', hint: 'The shield is at the bottom of the pod. So the nose has to point back to where you came from.', show: ['dial'], done: s => along(s) < -0.95 },
    { id: 'chute', head: 'The last of the speed', why: 'The air takes nearly all your speed. But near the ground you would still fall far too fast.\nThe parachute opens by itself, once the air is thick and you are slow enough. So you can get it ready now.',
      goal: 'Get the parachute ready.', hint: 'It is the only stage left.', show: ['side'], done: armed },
    { id: 'ride', fast: true, head: 'Let the air work', why: 'There is nothing left to do but watch.\nLook at the g bar: the air soon brakes harder than any of your engines did.',
      goal: 'Ride it down until the parachute is wide open.', meter: s => [['Push', `${(s.vessel.accel / 9.81).toFixed(1)} g`], ['Speed', pace(s.speed)]], hint: 'You really can sit back. The steps beside the clock make time run faster.', show: ['time'], done: s => home(s) && (s.vessel.landed || s.speed < 12 && s.vessel.parts.some(p => p.chute && p.open > 0.9)) }
  ];
  const MEET = [
    { id: 'catch', head: 'Catch up', why: 'The station Rookery flies ahead of you, on a slightly higher orbit.', map: true,
      ask: { q: 'How do you catch up with it?', a: [['Fly at it, faster', false, 'More speed lifts your orbit, and a higher orbit takes longer to go round.\nYou would fall behind.'], ['Stay down here for a while', true, 'Yes. A lower orbit is shorter and quicker, so you gain on the station without burning anything.\nAt the right moment you go up and meet it.']] },
      goal: 'At the mark, raise your orbit until your path meets the station.', meter: (s, tip) => [wait(tip, ['Height', far(s.alt)]), ends(s)[0]], hint: 'Skip to the mark.\nThere, push the way you fly, and the far side of your orbit rises to the station.', show: ['skip', 'guide'],
      done: (s, tip) => !s.burning() && /^(On course for|Meeting|Ready to brake|Brake now|Match speeds|Closing in|Go to)/.test(tip.head), moments: [markStation, moment((s, tip) => 'A little push here is enough. The engine stops by itself when the two paths meet.', { when: (s, tip) => !s.burning() && /^Burn .* now$/.test(tip.head) })] },
    { id: 'stop', ship: true, head: 'Standing still up here', why: 'Your paths meet, but the station flies at another speed than you.\nIn orbit nothing stands still. “Beside it” means: just as fast, in the same direction.\nThe difference is called drift.',
      goal: 'Get within 300 m of the station, and lose your drift.', meter: s => { const r = beside(s); return r ? [['Distance', far(r.d)], ['Drift', pace(r.w)]] : []; }, hint: (s, tip) => /^On course/.test(tip.head) ? 'You are on course. Skip the wait until you are close.' : 'Push against your drift, as if the station were the ground. The autopilot has a mode for that.\nIf you are still far away, point at the station and give a short push.', show: ['meet'],
      done: s => { const r = beside(s); return !!r && r.d < 320 && r.w < 6 && !s.burning(); },
      moments: [{ id: 'now', head: 'This is the moment', say: 'You are about to fly past.\nTake away the drift now, and watch the station come to rest.', when: (s, tip) => !s.burning() && tip.hot && /^(Brake now|Match speeds)/.test(tip.head) }],
      slips: [{ id: 'past', head: 'You are drifting apart', say: 'You have passed the station, and every second takes you further away.\nLose the drift first. Then come back slowly.', when: s => { const r = beside(s); return !!r && r.d < 8e3 && r.d > 900 && r.wx * r.dx + r.wy * r.dy < -3 * r.d && !s.burning(); } }] }
  ];
  const still = s => { const r = beside(s); return !!r && r.w < 0.2 && !s.nudge.x && !s.nudge.y; };
  /* The guide while the pilot brings the ship to rest: the guide of the game would go straight on to the port. */
  function calm(s) {
    const r = beside(s), up = s.viewUp; if (!r || !s.jets) return null;
    const x = r.wx * Math.sin(up) - r.wy * Math.cos(up), y = r.wx * Math.cos(up) + r.wy * Math.sin(up), flat = Math.abs(x) > 0.12; // our drift, as seen on the screen: first sideways, then up and down
    if (!flat && Math.abs(y) < 0.12) return { head: 'At rest', say: 'Hands off. The ship hangs still beside the station.' };
    const push = flat ? { x: -Math.sign(x), y: 0 } : { x: 0, y: -Math.sign(y) }, [key, way] = flat ? x > 0 ? ['←', 'right'] : ['→', 'left'] : y > 0 ? ['↓', 'up'] : ['↑', 'down'];
    return { head: 'Stop the drift', say: `Hold ${key} until you stop drifting ${way}.`, push };
  }
  const fed = s => { const t = s.tanks(); return t.ours > t.oursMax * 0.9; };
  /* The guide for the last goal, one step at a time. */
  function share(s) {
    if (s.docked) return fed(s) ? { head: 'Let go', say: 'Your tank is full. Press U to undock.' } : { head: 'Take on fuel', say: 'Hold G to pump fuel from the station into your tank.' };
    return { head: 'Drift clear', say: 'Hands off. The ports have pushed the two ships apart.' };
  }
  const DOCK = [
    { id: 'rcs', ship: true, head: 'Small pushes', why: 'Next to a station the main engine is far too strong.\nFor this your ship has RCS, a reaction control system: small thrusters that move it up, down, left or right without turning it.',
      goal: 'Switch on the RCS thrusters, and push the ship a little, in any direction.', meter: s => { const r = beside(s); return r ? [['Distance', far(r.d)], ['Drift', pace(r.w)]] : []; }, hint: 'The switch is with your ship’s other controls.\nOnce it is on, each arrow key pushes the ship the way the arrow points.', show: ['rcs', 'jets', 'guide'], done: s => s.jets && !s.nudge.x && !s.nudge.y && beside(s) && beside(s).w > 0.4 },
    { id: 'rest', ship: true, light: true, head: 'It keeps going', why: 'You have let go of the key, but the ship drifts on.\nNothing out here slows it down.\nThe dotted line shows where you will be in ten seconds.',
      goal: 'Bring the ship to rest beside the station.', meter: s => { const r = beside(s); return r ? [['Distance', far(r.d)], ['Drift', pace(r.w)]] : []; }, hint: 'What one push gives, a push the other way takes.\nPush against the dotted line until it is gone.', show: ['guide'], done: still },
    { id: 'line', ship: true, light: true, head: 'Head on', why: 'From now on, the button below the RCS switch can stop the ship for you.\nTwo ports hold only if they meet head on.\nThe gold line runs straight out of the station’s port, and the teal one out of yours.',
      goal: 'Turn your port to face the station’s, and get the ship onto the gold line.', meter: s => { const l = s.lineUp(); return l ? [['Off line', far(Math.abs(l.off)).replace(/^(\d) m$/, `${Math.abs(l.off).toFixed(1)} m`)], ['Drift', pace(beside(s).w)]] : []; }, hint: 'The autopilot can turn you to your target.\nThen move across to the gold line with short pushes, and stop there.', show: ['guide'],
      done: s => { const l = s.lineUp(); return !!l && Math.abs(l.tilt) < 0.12 && Math.abs(l.off) < 1.2 && l.out > 0; } },
    { id: 'in', ship: true, light: true, head: 'Come in gently', why: 'Now it is all about patience.\nWhatever speed you add, you have to take away again before you touch.\nAbove 1 m/s the ports do not catch.',
      goal: 'Drift along the gold line until the ports touch, at less than 1 m/s.', meter: (s, tip) => { const l = s.lineUp(), r = beside(s); return l && r ? [['To go', `${l.gap < 100 ? l.gap.toFixed(1) : Math.round(l.gap)} m`], ['Closing', pace(Math.max(0, (r.wx * r.dx + r.wy * r.dy) / r.d))]] : []; }, hint: 'Push towards the station until you close in at about half a metre per second, then let go.\nIf you slide off the line, push back with a tap.', show: ['guide'], done: s => !!s.docked,
      moments: [{ id: 'near', slow: 0.5, head: 'The last few metres', say: 'Time runs at half speed from here.\nOnly the last metre is done for you: there the ports pull each other in, if you are slow and straight.', when: s => { const l = s.lineUp(); return !!l && l.gap < 9 && Math.abs(l.off) < 3 && l.out > 0; } }],
      slips: [{ id: 'fast', head: 'Too fast', say: 'At this speed you bump into the station.\nPush back now, and come in more slowly.', when: s => { const l = s.lineUp(), r = beside(s); if (!l || !r) return false; const v = (r.wx * r.dx + r.wy * r.dy) / r.d; return l.gap < 25 && v > 2.5 || l.gap < 8 && v > 1.5; } }] },
    { id: 'share', head: 'One ship now', why: 'The ports are locked, and fuel can pass from one ship to the other.\nYour own tank is half empty, and the station’s is full.',
      goal: 'Fill your tank from the station. Then undock, and drift clear.', meter: s => { const t = s.tanks(), r = beside(s); return [['Your tank', `${Math.round(100 * t.ours / t.oursMax)}%`], r ? ['Distance', far(r.d)] : ['Station', `${Math.round(100 * t.rest / t.restMax)}%`]]; }, hint: 'The box about the station shows both tanks.\nThe buttons to move fuel and to let go are right below them.', show: ['meet'], done: s => !s.docked && fed(s) && !!s.targetShip && s.gap(s.targetShip) > 3,
      slips: [{ id: 'dry', head: 'Your tank is not full', say: 'You have let go of the station too early.\nGo back, and take on fuel first.', when: s => !s.docked && !fed(s) }] }
  ];

  /* The whole trip asks for everything that the short tutorials taught, so it explains little, and gives a thought only when asked. */
  const TRIP = [
    { ...ROUND, id: 'orbit', head: 'First, an orbit', why: 'From Loam to the moon Pim, and back. You are the pilot.\nEverything you need is in the short tutorials.\nTime still stops when it matters, and a hint is always there if you want one.', ask: null, goal: 'Get into orbit round Loam.', meter: ends, hint: (s, tip) => s.launched ? nudge(s, tip) : 'Your ship is ready on the pad. Light the first stage.', show: ['guide'],
      moments: [moment(s => `${early(s, apoapsis(s), 'Apoapsis')}\nWhat lifts your periapsis?`)], slips: [...UP[2].slips, ...UP[3].slips, ROUND.slips[0]] },
    STAGE,
    { ...FIX, when: (s, tip) => s.goal === 'pim' && FIX.when(s, tip) },
    { ...FIX, id: 'fix2', when: (s, tip) => s.goal === 'osta' && FIX.when(s, tip), head: 'One more small push', why: 'Your path does not go through the air at the best height yet.\nToo low, and it gets too hot. Too high, and you fly out again.' },
    { ...AIM, ask: null, head: 'On to Pim', why: 'You are in orbit, and Pim is 4,000 km up.\nRemember that it moves.' },
    { ...STAY, ask: null, why: 'You are on course. If you do nothing, you swing past Pim and out again.' },
    { ...LAND[2], id: 'land', head: 'Land on Pim', why: 'Pim has no air.\nOn your orbit, the autopilot marks the place to slow down. It counts back to it from a patch of easy ground further on.\nThen it is up to you and your engine.', show: ['skip', 'guide'], goal: s => `Land on Pim at less than ${Math.floor(game().P.standsOn(s))} m/s, on your legs.`, meter: (s, tip) => [wait(tip, ['Height', far(Math.max(0, down(s)))]), ['Speed', pace(s.speed)]], hint: nudge,
      moments: [{ id: 'leave', head: 'This is the moment', say: 'Slow down here, until your path meets the ground.', when: (s, tip) => s.inOrbit && ripe(s, tip) }, { id: 'turn', ship: true, head: 'You are coming down', say: 'Which way does the engine have to point to stop you?\nGet it there before you reach the red zone.', when: s => atPim(s) && !s.inOrbit && !s.burning() && s.climbRate < 0 && down(s) < 12 * km }, ...LAND[2].moments] },
    { ...LEAVE[0], id: 'lift', ask: null, head: 'Leave Pim', why: 'You made it. Drag the view to look around, as long as you like.\nThen it is time to bring your pilot home, and the first step is an orbit round Pim.', show: ['guide'] },
    { ...LEAVE[1], ask: null, why: 'Loam is waiting.\nWhich way do you have to leave Pim, so that you fall down to it?' },
    { id: 'air', head: 'Back through the air', why: 'You fall towards Loam.\nBefore you reach the air, get everything ready for the heat, and for the landing.', goal: 'Bring your pilot down alive.', meter: s => [['Height', far(Math.max(0, s.above))], ['Speed', pace(s.speed)]], show: ['skip', 'guide'], done: s => home(s) && s.vessel.landed && s.maxAlt > 3000 * km,
      hint: (s, tip) => home(s) && !last(s) && !(tip.skip > s.t) ? 'Only the pod has a heat shield. The rest is only in the way.' : home(s) && last(s) && along(s) > -0.9 && s.alt < 120 * km && !armed(s) ? 'The heat shield is at the bottom of the pod. That end has to go first.' : home(s) && armed(s) ? 'You really can sit back. The steps beside the clock make time run faster.' : nudge(s, tip),
      moments: [{ id: 'heat', ship: true, head: 'The air is close', say: 'In less than a minute it gets very hot.\nWhat do you still have to do before that?', when: s => home(s) && s.climbRate < 0 && s.alt < 90 * km && (!last(s) || along(s) > -0.9) },
        { id: 'ride', fast: true, head: 'Nothing left to do', say: 'The shield is in front and the parachute is ready.\nSit back, and let the air do the work.', when: s => home(s) && last(s) && armed(s) && along(s) < -0.9 && s.climbRate < 0 && s.alt < 40 * km }] }
  ];

  /* ---------- The lessons ---------- */
  const fellBack = s => s.launched && !s.vessel.landed && s.alt < air && s.climbRate < -30 ? 'You did not get high enough, and are falling back.' : s.vessel.landed && s.maxAlt > 100 ? 'You are back on the ground.' : null;
  const toppled = s => s.vessel.landed && Math.abs(game().P.wrap(s.vessel.angle - s.up)) > 0.8 ? 'The ship fell over.' : null;
  const LIST = [
    { id: 'takeoff', name: 'Take off', about: 'Why a rocket leans over, and why it comes in stages.', minutes: 3, start: () => { const s = onPad(); fill(s, 'tank1a', 0.6); return s; } /* so that the first stage runs dry on the way */, goals: UP, fuel: false, lost: fellBack, well: 'You are on the way to space, and most of the fuel is still there.\nNow you know what the first two minutes of a flight are for.' },
    { id: 'orbit', name: 'Reach orbit', about: 'How to fall without ever hitting the ground.', minutes: 2,
      start() { const s = place(wren(), { low: -190 * km, high: 62 * km, up: 47 * km, fired: 2 }); fill(s, 'tank2', 0.75); return s; }, goals: [ROUND], lost: fellBack, well: 'You are still falling, but the ground curves away as fast as you fall.\nThat is an orbit, and it takes no fuel to stay in it.' },
    { id: 'change', name: 'Change your orbit', about: 'What a push does to your path, and where to give it.', minutes: 4, start: () => place(wren(), { low: 100 * km, high: 100.5 * km, fired: 2, goal: 'osta' }), guide: s => reshape(s, s.lesson === 'narrow' ? 'narrow' : 'widen'), goals: CHANGE,
      lost: s => s.inOrbit || s.burning() ? null : 'You are no longer in orbit.', well: 'A push changes the far side, and you come back through the place where you gave it.\nEvery trip in space is built from that.' },
    { id: 'transfer', name: 'Fly to the moon', about: 'How to meet something that moves, and stay with it.', minutes: 4, start: () => place(wren(), { low: 80 * km, high: 80.5 * km, fired: 2 }), goals: [FIX, AIM, STAY],
      well: 'You are in orbit round Pim.\nTrips to the planets work the same way: aim ahead, correct early, and slow down when you are close.' },
    { id: 'plan', name: 'Plan your own burns', about: 'How to place a mark, and see where it leads.', minutes: 4, start: () => { const s = place(wren(), { low: 100 * km, high: 300 * km, up: 101 * km, fired: 2, goal: 'osta' }); s.setHold('forward'); return s; }, guide: drafting, goals: PLAN,
      lost: s => s.inOrbit || s.burning() ? null : 'You are no longer in orbit.', well: 'Every mark of the autopilot is made this way, and you can click one to make it your own.\nPlan first, and burn only once you like what you see.' },
    { id: 'landing', name: 'Land on the moon', about: 'When to brake, where no air helps you.', minutes: 3, start: () => place(wren(), { body: 'pim', low: -30 * km, high: 20 * km, up: 8 * km, sinking: true, at: LANDING, fired: 3 }), goals: LAND, lost: toppled, well: 'The ship stands on its legs.\nBrake late, but not too late: that works on every world without air.' },
    { id: 'leave', name: 'Leave the moon', about: 'Why you go backward to fall home.', minutes: 4,
      start() { const { P } = game(), s = place(wren(), { body: 'pim', low: 100, high: 200, at: LANDED, fired: 3, goal: 'osta', hold: 'up' }); s.vessel.stand(s.body, LANDED, s.t); s.setHold('steady'); s.changed(); return s; },
      goals: LEAVE, lost: s => toppled(s), well: 'Your path now leads all the way back into Loam’s air, and the engine has nothing more to do.' },
    { id: 'return', name: 'Come home', about: 'How air turns speed into heat, and how to live through it.', minutes: 4, fuel: false,
      start() { const s = place(wren(), { low: 20 * km, high: 3900 * km, up: 110 * km, sinking: true, fired: 3, goal: 'osta' }); fill(s, 'tank3', 0.2); return s; }, goals: POD, well: 'The parachute is open, and sets the pod down by itself.\nThe air took away more speed than all your engines together could have.' },
    { id: 'meet', name: 'Meet a station', about: 'Why you slow down to catch up.', minutes: 4,
      start(kit) { const up = place(kit.station, { low: 120 * km, high: 121 * km, at: Math.PI / 2 - 0.55, fired: 9 }); return place(kit.ferry, { low: 80 * km, high: 80.5 * km, fired: 2, from: up.leave() }); }, goals: MEET, well: 'You both race round Loam, and yet the station seems to hang still beside you.\nDocking comes next.' },
    { id: 'dock', name: 'Dock with a station', about: 'Moving a ship where nothing slows it down.', minutes: 5, start(kit) { const s = near(kit, 45), v = s.vessel; for (const p of v.parts) if (p.fuelMax && !p.solid && !p.ownFuel) p.fuel *= 0.5; v.balance(); s.changed(); return s; }, guide: s => s.lesson === 'rest' ? calm(s) : s.lesson === 'share' ? share(s) : null, goals: DOCK, lost: s => s.targetShip && s.rel(s.targetShip).d > 1500 ? 'You drifted too far from the station.' : null, well: 'This is what stations are for: meet, fill up, and let go again.\nA ship that takes on fuel in orbit can go much further.' },
    { id: 'trip', name: 'Road to Pim', about: 'The whole trip on your own: use what the others taught you.', minutes: 20, start: () => Object.assign(onPad(), { help: true }) /* the ship lets itself down at the end */, goals: TRIP, lost: s => home(s) && s.vessel.landed && s.maxAlt > 100 && s.maxAlt < 3000 * km ? 'You are back on Loam, but have not been to Pim.' : toppled(s), well: 'You landed on the moon and brought your pilot home.\nEverything else in this game builds on that.' }
  ];
  const LANDING = 2.2, LANDED = 1.2; // where on Pim, chosen for easy ground

  const lesson = id => LIST.find(l => l.id === id) || null;
  /* Nothing left that could push, in a lesson that needs a burn. */
  const dry = s => !s.vessel.landed && !s.burning() && !s.vessel.engines().length && !s.vessel.parts.some(p => p.thrust && !p.on) && !(s.jetForce > 0);
  function begin(id, kit) { const s = lesson(id).start(kit); s.log = { id: 'lesson' }; return s; }
  /* Why it cannot go on, or null. */
  function trouble(l, s) {
    if (s.over) return s.over.why === 'heat' ? 'The pod burned up.' : 'The ship crashed.';
    return l.lost && l.lost(s) || (l.fuel !== false && !(l.id === 'trip' && home(s) && s.goal === 'osta') && dry(s) ? s.above < 500 ? 'The ship hit the ground too hard.' : 'The tanks are empty.' : null);
  }

  /* ---------- What has been done ---------- */
  const done = () => { try { return new Set(JSON.parse(localStorage.getItem(KEEP)) || []); } catch { return new Set(); } };
  const finish = id => { try { localStorage.setItem(KEEP, JSON.stringify([...done().add(id)])); } catch { /* not kept */ } };
  return { LIST, lesson, begin, trouble, nudge, done, finish };
});
