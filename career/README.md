# Career mode

A tech tree unlocked with science, the only currency. Science comes from one-time achievements that pay the moment they happen. How it plugs into the builder and the flight is in `INTERFACE.md`.

| File | What it is |
|---|---|
| `career-core.js` | All the rules and numbers: tree, achievements, example rockets, and what counts in a flight. No page code. Tune here |
| `career-ui.js`, `career.css` | Start screen, tech tree and achievements, in the builder page. Opens the space centre and the tracking station of `../space-centre/` too, and says what stands on their signs |
| `career-flight.js`, `career-flight.css` | Goals and rewards, in the flight page |
| `embed.js` | Packs both for the builder's `build.js` |
| `bots.js` | Scripted pilots, using only the player's controls |

The tree and the achievements are grouped in chapters (`CHAPTERS` in `career-core.js`). Each chapter names the achievement that completes it, and the career is finished when all of them are. `PLAN.md` says where this is going and how long it should take.

## Tests

- `node test.js`: the rules, every example rocket, and a whole career flown from an empty save. A few seconds.
- `node guide-test.js`: flies 16 rockets by nothing but the guide's words, in the career and in the sandbox. `TALK=1` prints them.
- `node browser-test.js`, `node orbit-test.js`: real clicks and keys in the built game. Run `node ../rocket-builder/build.js` first.
- `node chute-test.js [folder]`: every career rocket with a parachute shows its card in the stage list once it is armed. Build first, like the ones above.
- `node resume-test.js`: a flight picked up again pays only into its own career. Needs the built game too.
- `node regions-test.js [world]`: lands in every region that pays, by the on-screen guide. About two minutes. Run it after a change to terrain, landing or the guide.
- `node dock-test.js`: docking pays over two launches in the built game, and a copied career takes its ships along.
- `node menu-test.js [folder]`: the start screen and the ways to it, through the space centre. It opens on every new visit; a reload in the same tab stays in place (sessionStorage `rocket-career:here` holds the name of the screen; tests set it to 1 to begin in the builder). The builder's Space centre button is added by career-ui.js, the flight's by ../rocket-builder/flight-bridge.js (`window.toMenu`), which leads to the main menu only after a tutorial.
- `node waiting-test.js [folder]`: what waits on the start screen, by name, place and time: the real flight, and a tutorial that was left halfway. Neither replaces the other.
- `node tutorial-test.js [folder]`: the tutorials in the built game: the list on the start screen (`lessons` in career-ui.js), the pause, and a real flight that waits and comes back.
- `node look.js <folder>`: pictures of every screen at four window sizes, light and dark.

## Changing things

- What a step needs comes earlier in `NODES`. Inside a chapter it is the step just before, so the two can be joined by a line.
- A step or achievement whose parts are not in the catalogue is left out, so it can be written before its parts arrive.
- A new part must be added to a step in `NODES`, or `test.js` fails. A step or achievement is left out while the catalogue lacks its parts, so write it before the part goes in.
- Every step has an example rocket made only of parts open by then. `test.js` flies it and checks what its line says.
- Saved careers hold only the ids of achievements and steps. Keep ids when renaming, and costs can change freely.
- The save is in the browser's localStorage under `rocket-career:state`, and the chosen mode under `rocket-career:mode`.
