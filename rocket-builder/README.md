# Road to Pim (working title): the builder and the joined game

The builder is the front page, and Launch opens the flight simulator from `../flight/` in a frame. `node build.js` makes `dist/index.html` (builder) and `dist/flight.html`. Publish both. `node test.js` checks the editing rules; `node browser-test.js` builds a rocket with the mouse, flies it to orbit and comes back; `node ../rocket-format/test.js` checks the figures.

- `../rocket-format/` holds the part catalogue, the design format and all the sums. The flight simulator uses the same file.
- `rocket-edit.js` holds every change to a design (snap, mirror, remove, stages). No page code.
- `app.js` and `builder.html` are the screen. The parts list shows one category at a time (`GROUPS`). A click on a part picks it up and the next click in the drawing places it (`pick`, `putDown`); gold marks show every place that works. The keyboard adds a part in its usual place instead.
- `node pick-test.js [folder for pictures]` checks picking up and placing with a real mouse, a finger and the keyboard, the data sheet, and the order of the stages.
- `node zoom-test.js` checks that zooming is smooth: every step is as large as the others, also the last one, and the view stays under the pointer.
- `node crew-test.js [folder for pictures]` checks seats left free: the card, the windows in the drawing, and who goes up in flight.
- Pictures come from `../sprites/parts/<part id>.svg`. A part with no sprite gets a simple shape from `RocketCore.art`.
- Designs are saved in the browser's localStorage under `rocket-builder:designs`, and the rocket in progress under `rocket-builder:draft`.
- `flight-bridge.js` is added to the flight page at build time. It carries the messages between the two, adds Builder and Space centre to the pause screen (Main menu in a tutorial) and holds the flight still while the builder is showing. It also sends the builder a copy of the flight every few seconds, so a reload can pick it up again (`flight-start.js` hooks into the flight's own save code). The flight source itself is not changed here.
- `Builder.flyShip(id, keep)` takes over a ship that is already out there. The tracking station in `../space-centre/` uses it.
- `node dock-test.js [folder for pictures] [far]` plays the docking loop in the built game: a station goes up, the page reloads, a ferry docks by real key presses, and the ships part again.
- `node fly-test.js` flies random rockets and compares the builder's figures with the flight's.
- Game modes such as career plug in through `window.Builder`, `window.GameMode` and `../career/embed.js`. The interface is in `../career/INTERFACE.md`. With none of it present the game is a sandbox.
