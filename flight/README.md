# Flight

The flying half of the game. `node build.js` joins everything into `dist/index.html`, using `../rocket-format/rocket-core.js` and `../sprites/sprites.js`.

- `src/physics.js`: worlds, orbits, forces, staging, heat, time warp. No drawing and no page, so it runs in Node.
- `src/terrain.js`: the shape of the ground: mountains, craters, canyons and so on, from a seed. Knows nothing of the rest of the game. Its header explains how a world lists its regions.
- `src/travel.js`: trips between planets: when to leave, how hard to burn, and the smallest correction on the way. Also when to leave a moon so that the fall past its planet ends in a burn for another planet (`sally`), and how to meet a moon from a long, narrow orbit (`hop`).
- `src/landing.js`: when to burn to come down in a region (`plan`), and where the ship comes down as things stand (`where`). No page code.
- `src/guide.js`: what to do next, anywhere but on the way up from Loam: the words, the burn to make and when to cut it. `Guide.next(sim)` gives the tip, `Guide.tend(sim, tip)` cuts the engine. No page code.
- `src/hop.js`: what to do next on a flight from Loam that is not bound for orbit, and on the way down after an orbit that failed. It first works out what the rocket can reach. Advice about orbit, in `main.js`, is only for a rocket with enough delta-v. `Hop.task`, set by the career, says what the player is working on. No page code.
- `src/arrival.js`: the card after a safe landing on Loam, with what comes next. `Arrival.report`, set by the career, adds what was earned.
  A tip has `head` (one line, about 28 characters) and `say` (about 105 characters), neither with a number that changes while it is read. Live numbers go in `now`, at most two pairs of `[label, value]`, such as `now: [['Burn in', '0:42']]`; each has a box of fixed size. The desk has one height at each window size, so the view above it never shifts: `node test/lessons.js` fails if it moves or if words do not fit.
- Parachutes: `Physics.unfurl` says how wide one is (`part.open`, 0 to 1), and drag goes with the square of that. In thick air it stays half folded until `200 m + 2 s of falling` above the ground, so a fall from 7 km takes about 2 minutes.
- `src/crew.js`: the people: who sits where, moving them between ships, and who can fly. Adds its methods to `Sim` in the same way as docking.js, which builds on it. No page code.
- `src/crew-view.js`: the Crew window (C), those who cross the ground from ship to ship, and the question before a stage leaves somebody behind.
- `src/docking.js`: ships left in orbit, docking ports, RCS thrusters, moving fuel, and the guide to another ship. It adds its methods to `Sim`, which calls them through a few hooks. No page code.
- `src/dock-view.js`: the screen for all that, and the store that keeps ships between flights.
- `src/base.js`: ships on the ground that stand together, the fuel they make, the landing spot beside them, and the guide down to it. Adds its methods to `Sim` in the same way. No page code.
- `src/burn.js`: planned burns, wrapped round `Sim` from outside. `sim.setPlan({ at, ahead, out })` plans one (`at`: a time, or null for right now; `ahead`, `out`: m/s forward and outward, negative for backward and inward), `sim.myBurn` holds it, `sim.planned()` foretells it, `sim.flyPlan()` flies it, and the event `burned` tells that it is done. Not to be confused with `sim.plan`, which belongs to docking.js.
- `src/plan-view.js`: the card for a planned burn, its marks on the map, and what a click or drag there does. `PlanView.open(at, { ahead, out })` opens it. A guide's tip with `burn: { at, ahead }` gets a mark with its result and dashed path, and a click makes it the pilot's own.
- `src/base-view.js`: the screen for bases, called by `dock-view.js`.
- `src/design.js`: turns a builder design into flight parts. Holds the ready-made rocket, Wren.
- `src/art.js`, `scene.js`, `map.js`: sprites, the flight view (`below` draws the world seen from orbit), the map. They read the sim and never change it.
- `src/light.js`: how light it is at a place, the colour of the sky at every height of the sun, and the darkness over the land at night with the lamps that lift it. Called by `scene.js`.
- `src/clock.js`: the local time box, and `Clock.morning(sim)`, when it next gets light where the ship is.
- `src/ground.js`: the colours of every region (`LAND`), the land close by in cross-section, and the hills on the horizon. Called by `scene.js`.
- `src/chute.js`: parachutes. `Chutes.draw` shows the open ones behind a ship. At touchdown they become cloth, which `Chutes.update` lets fall and `Chutes.ground` draws. After a few seconds, or at once when it lifts off, the ship takes it in and folds it (`gather`). `Chutes.down` says that this is still going on, for the stage list.
- `src/fire.js`: the engine flames, and the fire and smoke they leave. `Fire.update` once for each picture, then `smoke` (behind and in front of the ship), `ground` and `flames`. `Fire.light(sim)` is how bright the flames are, from 0 to 1. Smoke is kept as metres along the ground and height, so it stays with the air.
- `src/land-view.js`: regions on the screen: the name of the land below, the ground ahead of a landing seen from the side, the list to choose a region from, and the outline of worlds on the map.
- `src/lessons.js`: the tutorials: where each starts, its goals, questions, hints and typical mistakes, and when it is lost. Its header explains how to write one. No page code; the start screen uses the same list.
- `src/sketch.js`: the small drawings on cards that show how the autopilot found the place for a mark, from the real numbers of the flight.
- `src/coach.js`, `coach.css`: the pause and the tutorials on the screen: the dark sheet, the cards, the results and the list. `main.js` asks `Coach.holding` whether time may run and multiplies it by `Coach.slow`.
- `src/main.js`, `page.html`: keys, instruments, the choice of destination, and the guide for the way up from Loam and the last part of the way down.

Sound is in `../sound` (README there). `main.js` calls `FlightSound.tick` every frame, `.news` with the events and `.toast` with each message. Any other code can call `Sound.play('note')`.

Worlds, in `Physics.bodies` by id: `sun`, `osta` (the home planet, Loam on screen; it was once called Osta, and saved careers and flights use the id) with moon `pim`, `rusk` (small, thin air) with moon `crumb`, `orla` (a ringed giant) with moon `sleet`. A world with `gas: true` has air all the way down and no ground: its `radius` is the depth at which a ship is crushed. Each has `up` (what it circles), `kids`, `dist`, `soi` (how far its pull reaches), `mu`, `radius`, and `atmo` if it has air. To add one, call `makeBody`, then give it a picture in `map.js` (`LOOK`), colours for its ground in `ground.js` (`LAND`, with one entry for each region), a sky in `scene.js` (`SKIES`; without one it is black) and a line in `TRIPS` in `main.js`. Code should walk `up` and `kids`, not name Loam and Pim. `sim.goal` is the id of the world the pilot is going to. Air is "thick" (`Physics.thick`) when a parachute alone can land a ship.

Worlds that turn:

- Every world but the sun turns clockwise, `body.spin` radians a second (negative, since angles grow the other way). Loam's day lasts 4 hours, Rusk's 6 and Orla's 10. Moons turn once for each trip round their planet, so they always show it the same side. The ground on Loam's equator moves at 132 m/s, so a lift-off that leans right needs about 140 m/s less.
- Orbits, paths, burns and ships keep to axes that do not turn. The land does. So a place has two angles: `sim.up` is the direction from the centre as the stars see it, and `sim.place` is the place on the land, which stays the same while the ship stands. They agree at t = 0. `Physics.placeOf(body, x, y, t)` and `Physics.turnOf(body, t)` go from one to the other.
- Anything about regions, hills, bases or the pad needs the place. Anything about orbits, or where to draw, needs the direction. `heightAt`, `slopeAt` and `regionAt` take a place. `groundAt(body, x, y, t)` and `vessel.height(body, t)` take the time as well.
- `v.vx` and `v.vy` of a ship at rest on Loam are 132 m/s, not 0. Use `Physics.overLand(body, v)`, or `sim.motion`, `sim.speed` and `sim.sideRate`, which count over the land when `sim.overGround` is true (low over a world with air, or low on a path that meets the ground of one without) and against the stars otherwise.
- Day and night come from where the sun is. `Physics.sunOver(body, place, t)` is the sine of its height over the horizon, `hourAt` the time of day there. A flight begins at 9:00 on the pad. `sim.t` counts from the start of the world, and `sim.since` is the moment of lift-off, so mission time is their difference.
- Flights saved before the worlds turned are put right on loading (`catchUp`; new ones carry `turns: 1`).

The ground:

- A world with `land` has hills and mountains above `radius`, in named regions. `Physics.bodies.pim.regions` lists `{ id, name, kind, hard, from, to }`: `hard` is 0 for easy ground, 1 for ground that needs care and 2 for difficult ground, `from` and `to` are degrees clockwise from the top. Never change an `id`: careers and saved flights hold it. Keep plenty of `hard: 0` on every world for new players.
- `Physics.heightAt(body, angle)` is the height above `radius`, never below 0. `groundAt(body, x, y, t)` is the distance of the ground from the centre, `slopeAt` how it rises to the right, `regionAt` the region, and `body.peak` a height that no ground exceeds. A world without `land` is a smooth ball, or has no ground at all if it has `gas`.
- `sim.alt` counts from `radius`, like orbits and air. `sim.above` counts from the ground right below, and `vessel.height(body, t)` from the ground to the ship's feet. `sim.region` is the region below the ship. Anything about landing should use these, not `alt`.
- `Physics.clearOf(body)` is how far from the centre an orbit has to stay to miss air and mountains. `Physics.touch(orbit, t)` is when a path meets the ground.
- A ship stands safely on up to 7 degrees (`LEVEL`). From about 11 degrees (`STEEP`) a tall one may fall over. The flight view draws bare rock exactly where the ground is steeper than `STEEP`. `vessel.stand(body, place, t)` puts a ship down square on the ground.
- `sim.aim` is the id of the region the pilot wants, or null for any easy one. The guide then times the burn out of orbit for it. On Loam this works from an orbit round Loam only. With landing help, a ship moves over to level ground first (`sim.sideStep`, event `level`).
- The launch site is at height 0, level for 1,200 m either way (`pad`).

For other parts of the game: `window.startFlight(design, log = null)`, `window.flight` (the sim), `sim.log` (plain JSON saved with the flight), `Physics.Sim.watch` (called after every advance, before events are cleared). The builder's bridge also uses the ids `rockets`, `again` and `keys`, and the global `requestAnimationFrame`.

Landing by hand, crashes and landing help:

- The pilot lands the ship. After the braking burn nothing eases the engine or moves the ship. The engine is only cut, once, when the feet touch the ground.
- `sim.help` is landing help: a ship that has stopped falling low over a world without thick air lets itself down. It is off, unless the player switches it on (the pause, or the card after a crash; localStorage `flight-help`) or a tutorial does. Use `sim.lands` to ask whether the ship lands itself here: that is `help`, or a landing beside a base on a world as light as Crumb.
- A part breaks when it meets the ground faster than its `impact`, down or sideways, counted over the land. `sim.why` says what broke first: `{ part, kind, speed, takes, way: 'down' | 'side' | 'heat', steep, nose, t }`. The event `broke` carries the same, `landed` has the `speed` of the first touch. The card after a crash is written from it (`lostWords` in main.js).
- `Physics.braking(sim).safe` is a good speed for the height. `sim.notch` is how fast W and S move the throttle: finer near the ground, so that a tap is a small step. The gold line on the throttle is `sim.want` (the power a landing beside a base needs) or else `sim.hover`.
- On the way down to a world without thick air the page keeps the flight once, 10 to 40 seconds before the time to brake. After a crash, "Try the landing again" goes back there. Tutorials have their own way back.

Ships in orbit:

- `sim.ships` holds every other ship as `{ body, v, rail }`. They follow exact orbits at any time warp. `sim.leave()` gives the world to keep, or null, and `Physics.Sim.launch(rocket, world)` starts the next flight in it. The page stores it in localStorage as `flight-world:<career id>`, or `flight-world:sandbox`.
- Every part carries `own`, the number of the launch it came from. `sim.book[own]` holds that launch's name, stages, greatest height and log. `sim.log` is the log of the launch whose pod is flying.
- `log.been` is shared while ships are docked: each entry is the last time it was true, and what was true after docking counts for every launch aboard.
- Events: `docked`, `undocked`, `latch`, `bump`, `shiplost`, `matched`, `course`, `miss`, and `fuel` once 100 kg have been moved.
- Within 330 m of another ship the view stands still with that ship (`DockView.camera`), so that ours is the one that moves. It moves on only when ours comes near the edge or the next larger size fits. The background stays put as well.
- W, A, S and D always fly the ship. The arrow keys belong to RCS alone (`RCS` in dock-view.js). While RCS is off they do nothing and say so: only T or its switch turns it on. X only ever cuts the engine. Y (`sim.still`) lets the thrusters bring the ship to rest beside its target and keep it there, until a push or another Y.
- With the RCS thrusters on, `sim.nudge` is a direction on the screen, wherever the nose points. The keys drawn round the ship show the four of them. `node test/push.js` measures that each push goes the way of its arrow.
- The guide's `now` holds up to two pairs of [label, value] with live figures. `head` (28 letters) and `say` (105) never hold one, so that the text doesn't flicker or change its height. `test/dock-kit.js` checks this.
- Docking joins two part trees with a pair in `vessel.links`. The other ship's parts are turned by quarter turns, and `part.turn` says how many, for drawing.

Bases:

- A ship on the ground of any world but Loam stays there, like one in orbit. Ships within 200 m of each other are one base. `sim.baseHere()` gives `{ name, list, ships, launches, people, rooms, makers }` for the base the flown ship stands in, or null. `people` counts those who are really there.
- Parts with `makes` turn out that many kg of fuel a second while there are people at the base, at any time warp and also when nobody flies a ship there. The flown ship is filled first, then the nearest. `sim.brewed` is what went into the flown ship at its last stop. It never fills solid motors or engines with their own fuel.
- `sim.target` may be a ship on the ground, then `sim.site` is set and hold `'target'` lands beside it: the ship steers, and the pilot keeps the power on the gold line (`sim.want`) until the ship hangs 60 m above the spot. From there (`sim.handed`) the pilot sets it down, and the ship only leans towards the spot. Where `sim.lands` is true, full power is enough: the ship eases the engine (`sim.ease`) and lets itself down (`sim.eased`) until the pilot touches the throttle. A ship that arrives at `sim.goal` aims for the largest base there by itself.
- Events: `settled` (came to rest beside another ship), `brewed` (100 kg made), `aimed`, `handed`.

Crew:

- `part.seats` says how many a pod or a room holds, and `part.crew` who they are: `{ name, face, own, been }`. `own` is the launch they went up in, `been` belongs to the career. A design may send fewer than fit (`crew` on its part, see `../rocket-format/DESIGN-FORMAT.md`). Never count seats to find out how many people there are: use `Crew.people(vessel)`.
- `sim.quarters()` lists the ships people can move between: those docked together, and those of one base. `sim.sendTo(person, part)` moves somebody to a free seat, `sim.swap(a, b)` lets two change places. Both return null, or the reason why not.
- A ship flies with somebody aboard, in any seat, or with a probe. With neither, `sim.adrift` is true and it answers to nothing. `sim.handOver()` goes on with a ship at the same base that somebody can fly. Undocking from a side with nobody in it goes on with the other side.
- `sim.leavesBehind()` says who sits in the part that the next stage drops.
- Events: `moved` (`who`, `from`, `to`: launches, `walk`: the two ships when it was over the ground), `handover` (`from`, `name`).
- Flights saved before people had names get them on loading, with every seat taken (`enlist`).

Crew tests: `node test/crew.js` (the rules) and `node test/crew-page.js [folder for pictures] [docked, base, crowd or stage]` (the window, with real clicks and keys). `test/crew-kit.js` sets up the ships.

Tutorials:

- A tutorial explains an idea and sets a goal. It never names a key: the pilot works it out. H gives a thought, and H again shows the words of the guide, which do name keys. A card about a mistake (`slips`) explains what went wrong and offers to take it back.
- A card lights up a part of the page by its id (`show` in lessons.js), so ids are part of the interface. Goals are measured on the flight itself. A few events look at the guide's headings (`tip.head`): after changing those words run `node test/lessons.js`.
- A tutorial runs on a sim of its own, with `sim.log.id` set to `lesson`. The flight that was going on is put aside and comes back afterwards. Nothing of it reaches a career, the saved flight or the ships in orbit. What was done is kept in localStorage as `flight-lessons`.
- `Coach.start(id)` starts one, `Coach.leave()` goes back. `Coach.save()` gives a half-done tutorial as plain JSON, and `Coach.start(id, saved.at)` goes on with it, at the card of its last goal. In the joined game a tutorial that was left by closing the page is offered on the start screen.
- `window.aboutFlight()` says in a few words which ship is flying, where it is and whose career it belongs to. The pause and the start screen show it.

Tutorial tests: `node test/lessons.js [ids]` plays them in the page with real keys, asking for the hint at every goal. `ALONE=1` flies without hints, and `WRONG=1` makes typical mistakes, each of which must be explained and taken back. Every card must fit the window (`WIDE`, `HIGH`; try 1024 by 560) with paragraphs of at most three lines; `\n` in a text begins a new one. `V=1` prints, `SHOTS=folder` takes pictures, `SLOW=seconds` waits before each key, `TRIP=1` adds the whole trip. `node test/plan-lesson.js [folder]` does the tutorial about planned burns with a real mouse. `node ../career/tutorial-test.js [folder]` checks the start screen, the pause and the way back in the built game.

Tests for landing by hand: `node test/hand.js [landings] [first] [world]` (what breaks a ship, and landings without help by a pilot who only follows the guide), `node test/crash.js` (the card after a crash, trying again, the switch on the pause). The other landing tests fly with landing help; `HAND=1` switches it off for `base-land.js` and `regions.js`.

Tests for turning worlds: `node test/turn.js` (standing still for days, sunrise and sunset, the free speed at lift-off, landing where planned, old saves).

Terrain tests: `node test/terrain.js` (the ground, standing and falling over, old saves), `node test/regions.js [runs] [first] [world] [region]` (landings in every region, flown only by the guide), and `node test/trip-page.js pim/teeth,osta` (choosing a region in the page with real keys).

Base tests: `node test/base.js` (the rules), `node test/base-land.js [runs] [first] [world]` (landings from random orbits on Pim, Rusk and Crumb, flown only by the guide), `node test/base-launch.js [world]` (a room, a fuel maker and a crew, all from the pad, then home with the new fuel), and `node test/base-page.js [folder for pictures]` (the loop in the page with real keys, about 2 minutes). `test/base-kit.js` holds the pilot.

Burn tests: `node test/burn.js` (the amount, the place and what was foretold, in Node) and `node test/plan.js` (the card and the map, by mouse and keys). `node test/time.js` checks the time speed control. `node test/chute-card.js [folder for pictures]` checks what the stage list says about the parachute (`Physics.chutes(sim)`), from armed to folded.

Docking tests: `node test/dock.js` (the rules), `node test/dock-many.js [runs] [first]` (meetings from random orbits, flown only by the guide), `node test/dock-launch.js [runs] [first]` (both ships flown up from the pad), and `../rocket-builder/dock-test.js` (the whole loop in the built game with real keys), and `node test/push.js [folder]` (the arrow keys beside a station). `test/dock-kit.js` holds the pilot that obeys the guide.

Looking around: dragging the canvas, or the dark sheet over it, calls `Scene.drag` or `MapView.drag`; `back()` returns to the ship and F does the same. In `scene.js` the land is drawn for a camera (`camHere`, `camAlt`, `along`), and everything placed with `at` moves with the ship's own layer, so draw new things in the layer they belong to. While a card is up and the view is away, the card hides (`#coach.looking`) and any of its keys brings it back. Zooming out goes on until the whole world is in view: `globe` in `scene.js` shrinks the edge seen from orbit until it is where the ground really is, and near the ground `whole` turns the cut-open land into the world seen from space. `node test/look.js` checks all this with a real mouse. Its night is a band from `Light.globe`, away from the sun; closer by the darkness goes along the horizon.

Other tests: `node test/drift.js [world]` (the land moves over the screen the way the ship travels), `node test/run.js` (physics), `node test/moon.js` (whole Pim mission), `node test/aero.js` (fins), `node test/browser.js` (key presses to orbit), `browser2.js` (the rest of the page), `node test/orbit.js [rocket]` (ready-made rockets to orbit by the guide), `node test/gauge.js` (landing gauge forecast), `node test/frame.js` (ground and ship both in view), `node test/landing.js` (slow pilots landing on Pim), `node test/small.js` (a one-stage rocket), `node test/marker.js` (burn marker), `node test/guided.js` (Pim landings and burns home by the guide).

Tests for trips: `node test/gas.js` (Orla, where nothing can land), `node test/trip.js rusk,crumb` (from the pad to those worlds in turn and home, doing only what the guide says; `V=1` prints every instruction), `node test/trip-page.js rusk` (the same in the real page with real keys; `SHOTS=folder` takes pictures, `WIDE` and `HIGH` set the window), `node test/trip.js crumb ion` (the same with the ion engine at 50x), `node test/legs.js` (landing on low engines, and lift-off after a landing under parachutes), and `node test/wander.js [flights] [first]` (odd orbits and random mistakes; must still arrive).
