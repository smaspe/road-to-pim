/* career-core.js: the rules of career mode. No DOM: runs the same in a page and in Node.
 *
 * Science is the only currency. Each achievement pays once, the moment it happens.
 * A career is what was achieved and what was unlocked. The balance is worked out from
 * those two lists, so it can never drift.
 *
 *   CHAPTERS   the road outwards, with the achievement that completes each chapter
 *   NODES      the tech tree, one row per chapter
 *   GOALS      the achievements
 *   watch      looks at a flight after each step and says what was just achieved
 */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(require(process.env.ROCKET_CORE || '../rocket-format/rocket-core.js'));
  else root.Career = make(root.RocketCore || RocketCore);
})(typeof self !== 'undefined' ? self : this, function (Core) {
  'use strict';
  const { PARTS } = Core;

  /* ---------- The tech tree ---------- */
  const CHAPTERS = [
    { id: 'up', name: 'Up and back', about: 'From the first hop to orbit.', goal: 'orbitcrew' },
    { id: 'orbit', name: 'Living in orbit', about: PARTS['dock-s'] ? 'Ships that meet, and a station to come back to.' : 'Bigger ships, with or without a crew.', goal: PARTS['dock-s'] ? 'station' : 'orbitmass' },
    { id: 'pim', name: 'Pim', about: 'To the moon, and home again.', goal: PARTS.room ? 'base' : 'pim3' },
    { id: 'rusk', name: 'Rusk', about: 'To another planet, and home again.', goal: 'ruskback' },
    { id: 'far', name: 'The far moon', about: 'To Orla, the ringed giant, and its icy moon Sleet.', goal: 'sleetback' }
  ];
  /* Listed chapter by chapter, left to right. What a step needs is earlier in the list. Within a chapter
   * it is the step just before, so that one short line can join them.
   * rockets are examples made only from parts open at that point: the arguments of build, and
   * a line about it. test.js flies every one and checks what its line says.
   * A step, and an achievement, is left out while the catalogue does not have its parts. */
  const known = type => !!PARTS[type];
  const NODES = [
    { id: 'start', name: 'First flights', cost: 0, needs: [], chapter: 'up', parts: ['pod-s', 'chute-s', 'tank-s1', 'engine-s', 'fin-s'], about: 'A seat, a small tank, an engine and a parachute.',
      rockets: [['Sparrow', ['pod-s', 'chute-s^', 'tank-s1', 'engine-s'], [['fin-s', 2, 'low']], 'Sparrow is your first rocket. Launch it, and try to land it again.']] },
    { id: 'staging', name: 'Staging', cost: 10, needs: ['start'], chapter: 'up', parts: ['decoupler-s'], about: 'Drop what is empty. It is also how a pod comes home from space.',
      rockets: [['Swift', ['pod-s', 'chute-s^', 'decoupler-s', 'tank-s1', 'tank-s1', 'engine-s'], [['fin-s', 4, 'low']], 'Swift reaches space. Drop the engine before you fall back into the air.']] },
    { id: 'tanks', name: 'Bigger tanks', cost: 12, needs: ['staging'], chapter: 'up', parts: ['tank-s2', 'tank-s4'], about: 'More fuel in fewer pieces.',
      rockets: [['Starling', ['pod-s', 'chute-s^', 'decoupler-s', 'tank-s2', 'engine-s', 'decoupler-s', 'tank-s4', 'tank-s1', 'engine-s'], [['fin-s', 7, 'low']], 'Starling has two stages and can reach orbit.']] },
    { id: 'vacuum', name: 'Vacuum engine', cost: 20, needs: ['tanks'], chapter: 'up', parts: ['engine-s-vac'], about: 'Weak on the ground and thrifty in space. Made for reaching orbit.',
      rockets: [['Kestrel', ['pod-s', 'chute-s^', 'decoupler-s', 'tank-s2', 'engine-s-vac', 'decoupler-s', 'tank-s4', 'tank-s2', 'engine-s'], [['fin-s', 7, 'low']], 'Kestrel reaches orbit with fuel to spare.']] },
    { id: 'boosters', name: 'Side boosters', cost: 15, needs: ['vacuum'], chapter: 'up', parts: ['solid-s', 'decoupler-side', 'nose-s'], about: 'Solid motors clamped to the sides for a stronger start.',
      rockets: [['Jackdaw', ['pod-s', 'chute-s^', 'decoupler-s', 'tank-s1', 'tank-s1', 'tank-s1', 'engine-s'], [['decoupler-side', 4, 0, ['solid-s', -0.5, ['nose-s'], ['fin-s', 'low']]]], 'Jackdaw lifts off with two solid boosters. Drop them when they burn out.']] },
    { id: 'robots', name: 'Robot pilot', cost: 20, needs: ['vacuum'], chapter: 'orbit', parts: ['probe'], about: 'Flies without a crew, and weighs far less.',
      rockets: [['Magpie', ['probe', 'chute-s^', 'decoupler-s', 'tank-s1', 'tank-s1', 'engine-s', 'decoupler-s', 'tank-s1', 'tank-s1', 'tank-s1', 'engine-s'], [['fin-s', 9, 'low']], 'Magpie flies to orbit with nobody aboard.']] },
    { id: 'dock', name: 'Meeting in orbit', cost: 35, needs: ['robots'], chapter: 'orbit', parts: ['dock-s', 'dock-side', 'dock-chute', 'puffer'], about: 'Ports that join two ships, and RCS thrusters to line them up.',
      rockets: [
        ['Rookery', ['probe', 'dock-s^', 'tank-s2', 'dock-s', 'decoupler-s', 'tank-s2', 'engine-s-vac', 'decoupler-s', 'tank-s4', 'tank-s4', 'engine-s'], [['dock-side', 2, 0], ['puffer', 2, 0.4], ['puffer', 2, -0.4], ['fin-s', 9, 'low']], 'Rookery is the start of a station. Leave it in orbit, then send Puffin to meet it.'],
        ['Puffin', ['pod-s', 'dock-chute^', 'decoupler-s', 'tank-s2', 'engine-s-vac', 'decoupler-s', 'tank-s4', 'tank-s2', 'engine-s'], [['puffer', 3, 0.4], ['fin-s', 7, 'low']], 'Puffin carries one person to a station and home again.']
      ] },
    { id: 'wide', name: 'Wide rockets', cost: 50, needs: ['vacuum'], chapter: 'orbit', parts: ['tank-m1', 'engine-m', 'decoupler-m', 'adapter'], about: 'Twice as wide, with five times the thrust.',
      rockets: [['Pelican', ['pod-s', 'chute-s^', 'decoupler-s', 'tank-s4', 'engine-s-vac', 'decoupler-s', 'adapter', 'tank-m1', 'tank-m1', 'tank-m1', 'engine-m'], [['fin-s', 9, 'low']], 'Pelican can put 10 tonnes in orbit.']] },
    { id: 'heavy', name: 'Heavy lifting', cost: 70, needs: ['wide'], chapter: 'orbit', parts: ['tank-m2', 'engine-m-vac', 'fin-m'], about: 'The biggest tank and an upper stage to match.',
      rockets: [['Albatross', ['pod-s', 'chute-s^', 'decoupler-s', 'adapter', 'tank-m2', 'engine-m-vac', 'decoupler-m', 'tank-m2', 'tank-m2', 'tank-m1', 'engine-m'], [['fin-m', 9, 'low']], 'Albatross reaches orbit with 8 tonnes of fuel left.']] },
    { id: 'legs', name: 'Landing legs', cost: 25, needs: ['vacuum'], chapter: 'pim', parts: ['leg-s'], about: 'Feet for places where a parachute is no use.',
      rockets: [['Wren', ['pod-s', 'chute-s^', 'decoupler-s', 'tank-s2', 'engine-s-vac', 'decoupler-s', 'tank-s2', 'engine-s-vac', 'decoupler-s', 'tank-s4', 'tank-s4', 'engine-s'], [['leg-s', 3, 'low'], ['fin-s', 10, 'low']], 'Wren can land on Pim and come home.']] },
    { id: 'crew', name: 'Crew of three', cost: 80, needs: ['wide', 'legs'], chapter: 'pim', parts: ['pod-m', 'chute-m', 'leg-m'], about: 'Room for three, with a parachute and legs to match.',
      rockets: [['Goose', ['pod-m', 'chute-m^', 'decoupler-m', 'tank-m1', 'engine-m', 'decoupler-m', 'tank-m1', 'tank-m1', 'tank-m1', 'engine-m'], [['fin-s', 8, 'low']], 'Goose takes three people to orbit and back.']] },
    { id: 'room', name: 'Moon base', cost: 70, needs: ['robots', 'crew'], chapter: 'pim', parts: ['room'], about: 'A room for four, and a reason to land in the same place twice.',
      rockets: [['Dovecote', ['probe', 'room', 'tank-m1', 'engine-s-vac', 'decoupler-m', 'tank-m1', 'tank-m1', 'tank-m1', 'engine-m'], [['leg-m', 2, 'low'], ['fin-s', 7, 'low']], 'Dovecote takes four people to live on Pim. Land the next ship beside it.']] },
    { id: 'maker', name: 'Fuel maker', cost: 60, needs: ['room'], chapter: 'pim', parts: ['maker'], about: 'Makes fuel for ships parked nearby, while people live at the base.',
      rockets: [['Woodpecker', ['probe', 'maker', 'tank-s2', 'engine-s-vac', 'decoupler-s', 'tank-s2', 'engine-s-vac', 'decoupler-s', 'tank-s4', 'tank-s4', 'engine-s'], [['leg-s', 2, 'low'], ['fin-s', 9, 'low']], 'Woodpecker brings the fuel maker. Land it within 200 m of the room.']] },
    { id: 'chutes', name: 'Side parachutes', cost: 25, needs: ['boosters'], chapter: 'rusk', parts: ['chute-side'], about: 'Parachutes for the sides of a tank, to land heavier things.',
      rockets: [['Mallard', ['pod-s', 'chute-s^', 'tank-s4', 'tank-s1', 'engine-s'], [['chute-side', 2, 0.5], ['chute-side', 2, -0.5], ['fin-s', 3, 'low']], 'Mallard lands whole, engine and all. Keep it below 20 km.']] },
    { id: 'atom', name: 'Atomic engine', cost: 90, needs: ['heavy', 'crew'], chapter: 'rusk', parts: ['engine-s-atom'], about: 'Heavy, but it goes more than twice as far on the same fuel.',
      rockets: [['Osprey', ['pod-s', 'chute-s^', 'decoupler-s', 'tank-s4', 'engine-s-atom', 'decoupler-s', 'adapter', 'tank-m1', 'tank-m1', 'engine-m'], [['leg-m', 3, 'low'], ['fin-m', 8, 'low']], 'Osprey can land on Rusk and come home on one small tank.']] },
    { id: 'ion', name: 'Ion engine', cost: 150, needs: ['robots', 'atom'], chapter: 'far', parts: ['engine-s-ion'], about: 'A gentle push that lasts and lasts. For light ships in space.',
      rockets: [['Swallow', ['probe', 'engine-s-ion', 'decoupler-s', 'tank-s4', 'engine-s'], [['fin-s', 3, 'low']], 'Swallow reaches orbit, then its ion engine takes it to Pim and back.'],
        ['Tern', ['pod-s', 'chute-s^', 'decoupler-s', 'tank-s2', 'engine-s-vac', 'decoupler-s', 'engine-s-ion', 'decoupler-s', 'adapter', 'tank-m1', 'tank-m1', 'tank-m1', 'engine-m'], [['leg-s', 3, 'low'], ['fin-m', 11, 'low']], 'Tern takes a pilot to Sleet and home. Its ion engine does the long middle part.']] }
  ].filter(n => n.parts.every(known));
  const node = id => NODES.find(n => n.id === id);
  const nodeOf = type => NODES.find(n => n.parts.includes(type));

  /* ---------- The achievements ---------- */
  const AIR = 45e3, KM = 1e3;
  /* Regions that pay for a landing. The flight's terrain owns the ids and the names: Physics.bodies[...].regions.
   * The first three on Pim had an achievement before there was terrain, so theirs keep the ids plain0 to plain2. */
  const REGIONS = [
    { at: 'pim', id: 'cradle', goal: 'plain0', name: 'Cradle Plain', how: 'Land on Cradle Plain, open ground on Pim.', science: 15 },
    { at: 'pim', id: 'quiet-rim', goal: 'plain1', name: 'Quiet Rim', how: 'Land in Quiet Rim, a huge crater on Pim.', science: 15 },
    { at: 'pim', id: 'old-dune', goal: 'plain2', name: 'Old Dune', how: 'Land on Old Dune, open ground on Pim.', science: 15 },
    { at: 'pim', id: 'bowls', name: 'Thousand Bowls', how: 'Land among the craters of Thousand Bowls on Pim.', science: 25 },
    { at: 'pim', id: 'teeth', name: 'The Teeth', how: 'Land in The Teeth, the mountains of Pim.', science: 40 },
    { at: 'rusk', id: 'ember-flats', name: 'Ember Flats', how: 'Land on Ember Flats, open ground on Rusk.', science: 20 },
    { at: 'rusk', id: 'long-sands', name: 'Long Sands', how: 'Land on Long Sands, open ground on Rusk.', science: 20 },
    { at: 'rusk', id: 'tables', name: 'Table Country', how: 'Land among the table mountains of Rusk.', science: 30 },
    { at: 'rusk', id: 'old-smoke', name: 'Old Smoke', how: 'Land on Old Smoke, the volcano of Rusk.', science: 30 },
    { at: 'rusk', id: 'gash', name: 'The Gash', how: 'Land in The Gash, a deep canyon on Rusk.', science: 50 },
    { at: 'sleet', id: 'glass', name: 'Glass Plain', how: 'Land on Glass Plain, open ice on Sleet.', science: 25 },
    { at: 'sleet', id: 'bluehills', name: 'Blue Hills', how: 'Land in the Blue Hills of Sleet.', science: 25 },
    { at: 'sleet', id: 'whiteshelf', name: 'White Shelf', how: 'Land on White Shelf, open ice on Sleet.', science: 25 },
    { at: 'sleet', id: 'cracks', name: 'The Long Cracks', how: 'Land among The Long Cracks in the ice of Sleet.', science: 35 },
    { at: 'sleet', id: 'frozenbowl', name: 'Frozen Bowl', how: 'Land in Frozen Bowl, a crater on Sleet.', science: 35 },
    { at: 'sleet', id: 'spires', name: 'The Spires', how: 'Land between The Spires, the ice mountains of Sleet.', science: 60 }
  ];
  const regions = (at, after, chapter = at) => REGIONS.filter(r => r.at === at).map(r => ({ id: r.goal || r.id, at: chapter, name: r.name, how: r.how, science: r.science, after, extra: true, done: f => f.on === at && f.region === r.id }));
  const PLAINS = ['cradle', 'quiet-rim', 'old-dune'], SIDES = ['smooth-side', 'knuckle', 'dimples'];

  /* done(f) gets the facts from factsOf below. how says what counts, tip helps.
   * The rest only decides when a goal is suggested: part once those parts are unlocked,
   * after once that goal is reached, and extra for goals off the main road to Pim. */
  const needs = g => [].concat(g.part || []);
  const GOALS = [
    { id: 'liftoff', at: 'up', name: 'Liftoff', how: 'Leave the launch pad.', science: 2, done: f => f.flew },
    { id: 'air5', at: 'up', name: 'Above the hills', how: 'Fly higher than 5 km.', science: 3, done: f => f.flew && f.high > 5 * KM },
    { id: 'back5', at: 'up', name: 'Back in one piece', how: 'Fly above 5 km and land safely.', tip: 'Open the parachute near the top, while you are slow.', science: 5, done: f => f.home && f.high > 5 * KM },
    { id: 'air20', at: 'up', name: 'Thin air', how: 'Fly higher than 20 km.', science: 4, done: f => f.flew && f.high > 20 * KM },
    { id: 'drop', at: 'up', name: 'Shed some weight', how: 'Drop a stage in flight.', science: 4, part: 'decoupler-s', done: f => f.dropped.stage },
    { id: 'space', at: 'up', name: 'Edge of space', how: 'Leave the air, which ends at 45 km.', science: 8, done: f => f.flew && f.high > AIR },
    { id: 'spacecrew', at: 'up', name: 'First person in space', how: 'Bring a crew home from above 45 km.', tip: 'Drop the engine first, or the pod falls too fast for its parachute.', science: 10, part: 'decoupler-s', done: f => f.home && f.crew && f.high > AIR },
    { id: 'far', at: 'up', name: 'Long hop', how: 'Land safely 100 km or more from the launch pad.', science: 8, after: 'space', extra: true, done: f => f.home && f.fromPad >= 100 * KM },
    { id: 'boost', at: 'up', name: 'Twin candles', how: 'Drop side boosters in flight.', science: 6, part: 'decoupler-side', extra: true, done: f => f.dropped.side },
    { id: 'soft', at: 'up', name: 'Look, no parachute', how: 'Fly above 5 km, then land on engine power alone.', science: 15, after: 'spacecrew', extra: true, done: f => f.home && f.high > 5 * KM && !f.chute },
    { id: 'heavyland', at: 'up', name: 'Bring it all back', how: 'Fly above 10 km, then land 5 tonnes or more.', tip: 'Stay below 20 km, and open the parachutes near the top. From higher up you fall too fast for them.', science: 20, part: 'chute-side', extra: true, done: f => f.home && f.high > 10 * KM && f.mass >= 5e3 },
    { id: 'cloudcomb', at: 'up', name: 'Mountain air', how: 'Bring a crew down in Cloudcomb Range, the mountains of Loam.', tip: 'Get into orbit first, then choose Cloudcomb Range for the landing.', science: 20, after: 'orbitcrew', extra: true, done: f => f.home && f.crew && f.region === 'cloudcomb' },
    { id: 'pad', at: 'up', name: 'Doorstep delivery', how: 'Return from orbit and land within 20 km of the launch pad.', science: 20, after: 'orbitcrew', extra: true, done: f => f.home && f.been.orbit && f.fromPad <= 20 * KM },

    { id: 'orbit', at: 'up', name: 'First orbit', how: 'Circle Loam with the engine off and the periapsis (the lowest point) above 45 km.', science: 20, after: 'space', done: f => f.orbit === 'osta' },
    { id: 'orbitcrew', at: 'up', name: 'First person in orbit', how: 'Bring a crew home from orbit.', science: 20, after: 'space', done: f => f.home && f.who('orbit') },
    { id: 'orbitrobot', at: 'orbit', name: 'First robot in orbit', how: 'Reach orbit with no crew aboard.', science: 15, part: 'probe', extra: true, done: f => f.orbit === 'osta' && f.robot && !f.been.crew },
    { id: 'meet', at: 'orbit', name: 'Good neighbours', how: 'Come within 100 m of another ship in orbit, no faster than 2 m/s.', science: 15, part: 'dock-s', after: 'orbit', done: f => f.meets },
    { id: 'dock', at: 'orbit', name: 'Handshake', how: 'Dock two ships.', science: 30, part: 'dock-s', after: 'orbit', done: f => f.ships >= 2 },
    { id: 'dockhome', at: 'orbit', name: 'Shift change', how: 'Dock with another ship, then bring a crew home.', tip: 'A Canopy port has its own parachute.', science: 25, part: 'dock-s', after: 'dock', done: f => f.home && f.crew && f.been.dock },
    { id: 'station', at: 'orbit', name: 'A place to stay', how: 'Join three ships into one station.', science: 40, part: 'dock-s', after: 'dock', done: f => f.orbit && f.ships >= 3 },
    { id: 'pump', at: 'orbit', name: 'Top up', how: 'Move 100 kg of fuel between docked ships.', science: 15, part: 'dock-s', after: 'dock', extra: true, done: f => f.pumped },
    { id: 'orbit3', at: 'orbit', name: 'Full house', how: 'Bring three people home from orbit.', science: 25, part: 'pod-m', done: f => f.home && f.who('orbit') >= 3 },
    { id: 'crew4', at: 'orbit', name: 'Dinner for four', how: 'Have four people aboard one station.', science: 30, part: ['dock-s', 'pod-m'], after: 'dock', extra: true, done: f => f.orbit && f.ships >= 2 && f.crew >= 4 },
    { id: 'move', at: 'orbit', name: 'Room to stretch', how: 'Send someone over to another ship in orbit.', tip: 'Dock with a ship that has seats, then press C. If all are taken, two people can change places.', science: 10, part: 'dock-s', after: 'dock', extra: true, done: f => f.orbit && f.moved },
    { id: 'fetch', at: 'orbit', name: 'A lift home', how: 'Bring someone home who went up in another rocket.', tip: 'In the builder, a pod for three can go up with a seat free.', science: 30, part: 'dock-s', after: 'dock', extra: true, done: f => f.home && f.fetched },
    { id: 'orbithigh', at: 'orbit', name: 'High road', how: 'Orbit Loam with the periapsis (the lowest point) above 1,000 km.', science: 15, after: 'orbit', extra: true, done: f => f.orbit === 'osta' && f.low > 1000 * KM },
    { id: 'orbitmass', at: 'orbit', name: 'Heavy lifter', how: 'Put 10 tonnes in orbit in one piece.', science: 20, part: 'engine-m', extra: true, done: f => f.orbit === 'osta' && f.ships === 1 && f.mass >= 10e3 },
    { id: 'orbitfuel', at: 'orbit', name: 'Filling station', how: 'Reach orbit with 8 tonnes of liquid fuel left.', science: 25, part: 'engine-m', extra: true, done: f => f.orbit === 'osta' && f.ships === 1 && f.fuel >= 8e3 },

    { id: 'pim', at: 'pim', name: 'Pim calls', how: 'Fly far enough for Pim’s gravity to take over.', science: 15, after: 'orbit', done: f => f.at === 'pim' },
    { id: 'pimlow', at: 'pim', name: 'Low pass', how: 'Pass less than 20 km above Pim.', science: 15, after: 'pim', extra: true, done: f => f.lowPass },
    { id: 'pimdock', at: 'pim', name: 'Meeting at Pim', how: 'Dock two ships in orbit round Pim.', science: 40, part: 'dock-s', after: 'pimorbit', extra: true, done: f => f.orbit === 'pim' && f.ships >= 2 },
    { id: 'pimhome', at: 'pim', name: 'The long way round', how: 'Visit Pim and land back on Loam.', science: 20, after: 'orbit', done: f => f.home && f.did('pim') },
    { id: 'pimorbit', at: 'pim', name: 'Round Pim', how: 'Get into orbit round Pim.', science: 25, after: 'pim', done: f => f.orbit === 'pim' },
    { id: 'pimland', at: 'pim', name: 'Touchdown on Pim', how: 'Land on Pim in one piece.', science: 40, after: 'pim', done: f => f.onPim },
    { id: 'pimcrew', at: 'pim', name: 'First footsteps', how: 'Land a crew on Pim.', science: 25, after: 'pim', done: f => f.onPim && f.crew },
    { id: 'pimback', at: 'pim', name: 'There and back', how: 'Land on Pim, then land back on Loam.', science: 40, after: 'pim', done: f => f.home && f.did('onPim') },
    { id: 'pimrobot', at: 'pim', name: 'Robot on Pim', how: 'Land on Pim with no crew aboard.', science: 20, part: 'probe', after: 'pim', extra: true, done: f => f.onPim && f.robot },
    ...regions('pim', 'pimland'),
    { id: 'shuttle', at: 'pim', name: 'Ready to go again', how: 'Land on Pim, then return to orbit round Loam.', tip: 'On the way back, keep the periapsis above 45 km and slow down there.', science: 45, part: 'engine-s-atom', after: 'pimland', extra: true, done: f => f.orbit === 'osta' && f.been.onPim },
    { id: 'tour', at: 'pim', name: 'Grand tour', how: 'Land on Cradle Plain, Quiet Rim and Old Dune in one flight.', science: 45, part: 'engine-s-atom', after: 'pimland', extra: true, done: f => f.onPim && PLAINS.every(id => f.been['region ' + id]) },
    { id: 'slowboat', at: 'pim', name: 'Slow boat', how: 'Orbit Pim, then return to orbit round Loam. Burn 25 kg of an ion engine’s gas on the way.', tip: 'Drop the launch engine once in orbit.', science: 35, part: 'engine-s-ion', after: 'pimorbit', extra: true, done: f => f.orbit === 'osta' && f.been.pimorbit && f.gas >= 25 },
    { id: 'pim3', at: 'pim', name: 'Three on Pim', how: 'Land three people on Pim and bring them all home.', science: 50, part: 'pod-m', done: f => f.home && f.who('onPim') >= 3 },
    { id: 'neighbour', at: 'pim', name: 'Next door', how: 'Land on Pim within 200 m of another ship.', science: 25, part: 'room', after: 'pimland', done: f => f.onPim && f.base?.ships >= 2 },
    { id: 'base', at: 'pim', name: 'Pim Base', how: 'Bring three launches together on Pim, with a room for people to live in.', science: 60, part: 'room', after: 'neighbour', done: f => f.onPim && f.base?.launches >= 3 && f.base.rooms >= 1 },
    { id: 'basehome', at: 'pim', name: 'Home leave', how: 'Land at a base, then bring a crew home.', science: 40, part: 'room', after: 'neighbour', done: f => f.home && f.who('base') },
    { id: 'brew', at: 'pim', name: 'First brew', how: 'Make 100 kg of fuel on Pim.', science: 30, part: 'maker', after: 'neighbour', done: f => f.at === 'pim' && f.brewed >= 100 },
    { id: 'brewup', at: 'pim', name: 'Home brew', how: 'Take on 300 kg of fuel made on Pim, then reach orbit round Pim.', science: 35, part: 'maker', after: 'brew', extra: true, done: f => f.orbit === 'pim' && f.brewed >= 300 },

    { id: 'sun', at: 'rusk', name: 'Leaving home', how: 'Fly far enough from Loam to circle the Sun.', tip: 'Choose Rusk as your goal in flight, and the guide says when to leave.', science: 20, after: 'pimback', done: f => f.at === 'sun' },
    { id: 'rusk', at: 'rusk', name: 'Red horizon', how: 'Fly far enough for Rusk’s gravity to take over.', science: 30, after: 'pimback', done: f => f.at === 'rusk' },
    { id: 'ruskorbit', at: 'rusk', name: 'Round Rusk', how: 'Get into orbit round Rusk.', science: 30, after: 'sun', done: f => f.orbit === 'rusk' },
    { id: 'ruskland', at: 'rusk', name: 'Red dust', how: 'Land on Rusk in one piece.', science: 45, after: 'sun', done: f => f.on === 'rusk' },
    { id: 'ruskcrew', at: 'rusk', name: 'Boots on Rusk', how: 'Land a crew on Rusk.', science: 30, after: 'rusk', done: f => f.on === 'rusk' && f.crew },
    { id: 'ruskback', at: 'rusk', name: 'Home from another world', how: 'Land a crew on Rusk and bring them home.', science: 70, after: 'rusk', done: f => f.home && f.who('rusk') },
    { id: 'crumb', at: 'rusk', name: 'Small world', how: 'Land on Crumb, the moon of Rusk.', science: 35, after: 'rusk', extra: true, done: f => f.on === 'crumb' },
    { id: 'crumbtour', at: 'rusk', name: 'All the way round', how: 'Land on Smooth Side, The Knuckle and Dimples, the three sides of Crumb, in one flight.', tip: 'Crumb is so small that a short hop takes you far.', science: 45, after: 'crumb', extra: true, done: f => f.on === 'crumb' && SIDES.every(id => f.been['region ' + id]) },
    { id: 'twoworlds', at: 'rusk', name: 'While we are here', how: 'Land on both Rusk and Crumb in one flight, then bring a crew home.', science: 60, after: 'ruskland', extra: true, done: f => f.home && f.who('rusk', 'crumb') },
    ...regions('rusk', 'ruskland'),
    { id: 'ruskrobot', at: 'rusk', name: 'Robot on Rusk', how: 'Land on Rusk with no crew aboard.', science: 20, part: 'probe', after: 'rusk', extra: true, done: f => f.on === 'rusk' && f.robot },
    { id: 'ruskchute', at: 'rusk', name: 'Every little helps', how: 'Land on Rusk with a parachute open.', tip: 'The air is thin, so the engine has to help.', science: 25, part: 'chute-side', after: 'rusk', extra: true, done: f => f.on === 'rusk' && f.hung },
    { id: 'rusk3', at: 'rusk', name: 'Three on Rusk', how: 'Land three people on Rusk and bring them all home.', science: 60, part: 'pod-m', after: 'ruskland', extra: true, done: f => f.home && f.who('rusk') >= 3 },
    { id: 'ruskshuttle', at: 'rusk', name: 'No need to stop', how: 'Land on Rusk, then return to orbit round Loam.', science: 60, part: 'engine-s-atom', after: 'ruskland', extra: true, done: f => f.orbit === 'osta' && f.been.rusk },

    { id: 'orla', at: 'far', name: 'Giant ahead', how: 'Fly far enough for Orla’s gravity to take over.', tip: 'Choose Orla or Sleet as your goal in flight.', science: 40, after: 'ruskback', done: f => f.at === 'orla' },
    { id: 'orlaorbit', at: 'far', name: 'Among the rings', how: 'Get into orbit round Orla.', tip: 'Orla has no ground. Do not sink into it.', science: 40, after: 'orla', extra: true, done: f => f.orbit === 'orla' },
    { id: 'sleetorbit', at: 'far', name: 'Round Sleet', how: 'Get into orbit round Sleet, the icy moon of Orla.', science: 40, after: 'orla', done: f => f.orbit === 'sleet' },
    { id: 'sleetland', at: 'far', name: 'On thin ice', how: 'Land on Sleet in one piece.', science: 60, after: 'orla', done: f => f.on === 'sleet' },
    { id: 'sleetcrew', at: 'far', name: 'Cold feet', how: 'Land a crew on Sleet.', science: 40, after: 'orla', done: f => f.on === 'sleet' && f.crew },
    { id: 'sleetback', at: 'far', name: 'As far as it goes', how: 'Land a crew on Sleet and bring them home.', science: 100, after: 'orla', done: f => f.home && f.who('sleet') },
    { id: 'sleetrobot', at: 'far', name: 'Robot on Sleet', how: 'Land on Sleet with no crew aboard.', science: 25, part: 'probe', after: 'orla', extra: true, done: f => f.on === 'sleet' && f.robot },
    { id: 'longbreath', at: 'far', name: 'One long breath', how: 'Reach orbit round Orla or Sleet after burning 100 kg of an ion engine’s gas.', science: 50, part: 'engine-s-ion', after: 'orla', extra: true, done: f => (f.orbit === 'orla' || f.orbit === 'sleet') && f.gas >= 100 },
    ...regions('sleet', 'sleetland', 'far')
  ].filter(g => needs(g).every(known));
  const goal = id => GOALS.find(g => g.id === id);

  /* ---------- The state of a career ---------- */
  const FORMAT = 'rocket-career', VERSION = 1;
  const create = id => ({ format: FORMAT, version: VERSION, id, earned: [], unlocked: ['start'], flights: 0, played: 0 }); // played is in seconds
  const sum = (list, f) => list.reduce((t, x) => t + f(x), 0);
  const total = s => sum(s.earned, id => goal(id).science);
  const science = s => Math.max(0, total(s) - sum(s.unlocked, id => node(id).cost));
  const has = (s, id) => s.unlocked.includes(id);
  const earn = (s, id) => !goal(id) || s.earned.includes(id) ? s : { ...s, earned: [...s.earned, id] };
  const finished = s => CHAPTERS.every(c => s.earned.includes(c.goal));
  // The chapter to work on: the first without its goal. After the last one, the last one.
  const chapter = s => CHAPTERS.find(c => !s.earned.includes(c.goal)) || CHAPTERS[CHAPTERS.length - 1];
  const isOpen = (s, type) => s.unlocked.some(id => node(id).parts.includes(type));

  // What stops a node being unlocked: null when nothing does.
  function blocked(s, id) {
    const n = node(id), missing = n.needs.filter(x => !has(s, x));
    if (has(s, id)) return { why: 'done' };
    if (missing.length) return { why: 'needs', missing: missing.map(x => node(x).name) };
    if (science(s) < n.cost) return { why: 'science', short: n.cost - science(s) };
    return null;
  }
  const unlock = (s, id) => node(id) && !blocked(s, id) ? { ...s, unlocked: [...s.unlocked, id] } : s;

  // Part types in a design that are still locked.
  const lockedIn = (s, design) => [...new Set(design.parts.map(p => p.type))].filter(t => !isOpen(s, t));

  // Achievements worth aiming at now: mostly the main road, with one extra when there is one.
  function next(s, count = 3) {
    const can = GOALS.filter(g => !s.earned.includes(g.id) && needs(g).every(t => isOpen(s, t)) && (!g.after || s.earned.includes(g.after)));
    const far = g => Math.abs(CHAPTERS.findIndex(c => c.id === g.at) - CHAPTERS.indexOf(chapter(s)));
    const main = can.filter(g => !g.extra), extra = can.filter(g => g.extra).sort((a, b) => far(a) - far(b)); // extras of this chapter first, then of the nearest one
    const room = extra.length ? Math.min(main.length, count - 1) : count;
    return [...main.slice(0, room), ...extra].slice(0, count);
  }

  /* What the guide in flight works towards, see ../flight/src/hop.js: from height to height, and then to orbit.
   * Null once these are done: from then on the player chooses where to go.
   * It is settled on the pad and kept in the log, so passing 20 km on the way up doesn't turn a good flight into one that falls short. */
  const STEPS = [
    { ids: ['liftoff', 'air5', 'back5'], high: 5 * KM, say: 'fly above 5 km and land safely' },
    { ids: ['air20'], high: 20 * KM, say: 'fly above 20 km and land safely' },
    { ids: ['space', 'spacecrew'], high: AIR, say: 'fly above 45 km and land safely' },
    { ids: ['orbit', 'orbitcrew'], orbit: true, say: 'reach orbit and come home' }
  ];
  const step = s => STEPS.findIndex(x => x.ids.some(id => !s.earned.includes(id) && needs(goal(id)).every(t => isOpen(s, t))));
  function task(s, sim) {
    if (!sim.launched || sim.log.step === undefined) sim.log.step = step(s);
    return STEPS[sim.log.step] || null;
  }

  /* Reads a saved or pasted career. Returns null if it is not one.
   * Unknown names are dropped, and so is any node that sits on one that is missing. */
  function read(d) {
    if (!d || d.format !== FORMAT || d.version !== VERSION || typeof d.id !== 'string' || !Array.isArray(d.earned) || !Array.isArray(d.unlocked)) return null;
    const count = x => Number.isFinite(x) && x > 0 ? x : 0;
    const s = { ...create(d.id), earned: [...new Set(d.earned)].filter(goal), flights: Math.floor(count(d.flights)), played: count(d.played) };
    for (const n of NODES) if (d.unlocked.includes(n.id) && !has(s, n.id) && n.needs.every(x => has(s, x))) s.unlocked.push(n.id);
    return s;
  }

  /* ---------- Watching a flight ---------- */
  /* The log rides on the sim, so saving, loading and restarting a flight keep it right.
   * It holds only what the sim itself forgets. id says which career the flight is for. */
  const newLog = s => ({ id: s.id, flew: false, chute: false, t: 0, been: {} });

  function factsOf(sim) {
    const log = sim.log, v = sim.vessel, alive = !sim.over && !!v.root, at = sim.body.id, events = sim.events.map(e => e.type);
    if (alive && sim.launched && !v.landed && at === 'osta' && sim.alt > 100) log.flew = true;
    if (v.parts.some(p => p.open > 0)) log.chute = true;
    const gas = sum(v.parts, p => p.ownFuel ? p.fuelMax - p.fuel : 0); log.gas ??= gas; // an engine may be filled only part of the way
    const down = alive && v.landed && log.flew, o = alive && !v.landed ? sim.path()[0].orbit : null;
    const people = alive ? v.parts.flatMap(p => p.crew || []) : [];
    if (!alive || !v.landed) log.bare = !people.length; // whether it came down with nobody aboard: people may get out later
    const f = {
      flew: log.flew, high: sim.maxAlt, chute: log.chute, been: log.been, at,
      crew: people.length, robot: alive && !people.length && log.bare !== false,
      who: (...what) => people.filter(c => what.every(k => c.been[k] !== undefined)).length, // how many aboard have been through all of this, in whichever ship
      did: what => log.been[what] !== undefined || people.some(c => c.been[what] !== undefined), // this ship, or somebody aboard
      moved: events.includes('moved'), fetched: people.some(c => c.own !== sim.own),
      ships: new Set(v.parts.map(p => p.own)).size, gas: gas - log.gas, mass: v.mass, fuel: sum(v.parts, p => p.solid || p.ownFuel ? 0 : p.fuel),
      orbit: alive && !sim.burning() && sim.inOrbit ? at : null, low: o ? o.peri - sim.body.radius : 0,
      home: down && at === 'osta', onPim: down && at === 'pim', on: down ? at : null, hung: sim.t - log.been.hung < 10, // parachutes fold as soon as a ship is at rest
      region: sim.region ? sim.region.id : null,
      fromPad: at === 'osta' ? Math.abs(turn(sim.place - Math.PI / 2)) * sim.body.radius : 0,
      pumped: events.includes('fuel'), brewed: sim.brewed || 0, base: down && at === 'pim' && sim.baseHere ? sim.baseHere() : null, meets: false, dropped: {}, lowPass: false
    };
    if (f.orbit && sim.ships) f.meets = sim.ships.some(s => { if (s.body !== sim.body) return false; const { d, w } = sim.rel(s); return d < 100 && w <= 2; });
    if (log.flew && events.includes('cut')) for (const d of sim.debris) for (const p of d.parts)
      if (p.kind === 'decoupler' && p.parent === null) f.dropped[p.type === 'decoupler-side' ? 'side' : 'stage'] = true;
    // Time warp can jump over the lowest point, so ask the path whether it was passed.
    if (at === 'pim' && alive) f.lowPass = sim.alt < 20e3 || (log.been.pim && o && o.peri > sim.body.radius && f.low < 20e3 && o.nextPeri(log.t) <= sim.t);
    // been holds when each thing was last true. A ship that parts from another keeps what is later than their docking.
    const been = (what, now) => { if (now) { log.been[what] = sim.t; for (const c of people) c.been[what] = sim.t; } };
    if (at !== 'osta' && at !== 'pim') been(at, f.on === at); // landed there
    if (f.on && f.region) been('region ' + f.region, true);
    been('hung', v.parts.some(p => p.open > 0));
    been('crew', people.length > 0);
    been('orbit', f.orbit === 'osta'); been('pimorbit', f.orbit === 'pim');
    been('pim', at === 'pim' && alive); been('onPim', f.onPim); been('base', f.base?.ships >= 2 && f.base.rooms >= 1); been('dock', alive && f.ships >= 2);
    log.t = sim.t;
    return f;
  }
  const turn = a => Math.atan2(Math.sin(a), Math.cos(a));

  /* Call after every step of a flight. known: a Set of achievement ids already earned.
   * Adds the new ones to it and returns them. A flight with no log is not a career flight. */
  function watch(sim, known) {
    if (!sim.log) return [];
    const f = factsOf(sim), out = [];
    if (sim.over || !sim.launched) return out;
    for (const g of GOALS) if (!known.has(g.id) && g.done(f)) { known.add(g.id); out.push(g.id); }
    return out;
  }

  /* ---------- Example rockets ---------- */
  /* A design from a short list, nose to tail. '^' puts a part on top of the pod, ':0.5' half fills it.
   * Each pair goes on both sides: [type, place of its parent in the list, offset, ...what hangs on it].
   * What hangs on it is [type, offset, ...] at the side, or [type] on top. The offset 'low' is as far down as it goes. */
  function build(name, list, pairs = []) {
    const parts = []; let up = null, n = 0;
    const add = p => (parts.push({ id: 'p' + ++n, ...p }), 'p' + n);
    const ids = list.map(t => {
      const top = t.endsWith('^'), [type, fuel] = t.replace('^', '').split(':');
      const id = add({ type, ...(n && { parent: top ? 'p1' : up, attach: top ? 'top' : 'bottom' }), ...(fuel && { fuel: +fuel }) });
      if (!top) up = id;
      return id;
    });
    const hang = (parent, side, [type, offset, ...kids]) => {
      const id = add(offset === undefined ? { type, parent, attach: 'top' } : { type, parent, attach: 'side', side, offset: offset === 'low' ? Core.offsetRange(type, parts.find(p => p.id === parent).type)[0] : offset });
      for (const k of kids) hang(id, side, k);
    };
    for (const [type, at, ...rest] of pairs) for (const side of ['left', 'right']) hang(ids[at], side, [type, ...rest]);
    const d = { format: Core.FORMAT, version: Core.VERSION, name, parts, stages: [] };
    return { ...d, stages: Core.autoStages(d) };
  }
  const example = (id, i = 0) => { const [name, list, pairs, about] = node(id).rockets[i]; return { design: build(name, list, pairs), about }; };

  return { CHAPTERS, NODES, GOALS, REGIONS, node, nodeOf, goal, create, read, total, science, has, earn, blocked, unlock, isOpen, finished, chapter, lockedIn, next, task, newLog, watch, build, example };
});
