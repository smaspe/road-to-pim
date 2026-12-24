# How career mode plugs in

Career adds a tech tree around the builder and the flight. Parts are unlocked with science, the only currency. Science comes from one-time achievements, such as the first orbit. There is no money and there are no contracts. In sandbox nothing here is active and the game behaves as before.

**Every achievement pays once, the moment it happens.** So nothing can be farmed, restarting a flight is free, and there is nothing to settle when a flight ends. A career is two lists, what was achieved and what was unlocked, and the science balance is worked out from them. It also counts flights and time played, which decide nothing.

Everything about the tree and the achievements is in `career/career-core.js`. The part catalogue does not change. `node career/test.js` fails if a catalogue part has no place in the tree.

`career/embed.js` exports `{ builder, flight }`, two strings of HTML (style, markup, scripts). `builder` goes before the `app.js` script, `flight` after the `flight-bridge.js` script.

## Needed from the builder (`app.js`, `flight-bridge.js`, `build.js`)

1. `window.Builder = { design (getter), open(design, note), toast(text, action, run), refresh(), saved (getter), keepToo(list) }`. `refresh` draws the parts list and side panel again. `saved` is the list of saved rockets, and `keepToo` adds such a list from another browser without changing what is here. Copy career and Load career use both.
2. `window.GameMode`, an object that career sets, or null in sandbox. `app.js` asks it, always as `window.GameMode?.name?.(...)`:
   - `part(type)`: null, or a sentence such as "Unlock Staging first." when the part is locked. The parts list leaves locked parts out. Add another, on a locked part of an opened rocket, shows the sentence as a toast
   - `check(design)`: null, or a sentence that stops the launch and shows as a toast
   - `launching(design)`: extra fields for the launch message, `{ log }`
3. An empty slot in the header, before Launch: `<span id="career-bar" hidden></span>`.
4. `flight-bridge.js` calls `startFlight(launch, log)`.

Career talks to its own script in the flight frame with `{ career: ... }` messages, which the bridge can ignore. It finds the frame by its id, `flight`.

## Needed from the flight (`physics.js`, `main.js`)

1. `sim.log`: any plain JSON or null. `save()` and `Sim.load()` carry it.
2. `Physics.Sim.watch`: null, or a function called as `watch(sim)` at the end of every `advance()`, while `sim.events` still holds the new events.
3. `startFlight(design, log = null)` puts a fresh copy of `log` on the new sim. Restart (R, Fly again) starts with the same fresh copy.
4. Load (L) refuses a save whose `log?.id` differs from the current one, with a short toast, such as "That save is from another game". This keeps a sandbox flight out of a career.
5. `Hop.task(sim)`: null, or a function that says what the player is working on: `{ say, high }` or `{ say, orbit: true }`, or null. The guide names it and works towards it. The career settles it on the pad and keeps it in `log.step`.
6. `Arrival.report(sim)`: null, or a function that fills the card after a safe landing: `{ won, next, short, unlock }`, see `../flight/src/arrival.js`. What this flight earned is kept in `log.won`.

The flight page has its own copy of the career. The builder sends it again when the mode or what is unlocked changes.
