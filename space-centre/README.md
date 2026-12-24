# Space centre

The first screen of a career and of the sandbox: Home Field Space Centre, with a building for each place to go. The assembly building is the builder, Research and development the tech tree, and the tracking station shows the ships that are out there. The launch pad is only scenery: a rocket goes there with Launch in the builder.

| File | What it is |
|---|---|
| `art.js` | The pictures of the buildings, drawn with the painter and palette of `../sprites/`. `node art.js <folder>` writes them as SVG files |
| `centre.js` | `SpaceCentre`: paints the place and holds the buttons. Its header lists what it is told |
| `track.js` | `Tracking`: reads the ships that are out there, and draws their map and portraits. It never changes them |
| `centre.css` | The look of both screens. The bar at the top comes from `../career/career.css` |
| `embed.js` | Packs all of it for the builder's `build.js`, with the parts of the flight's code that it needs |
| `world-kit.js` | A world with six ships in it, for tests and pictures |

- `../career/career-ui.js` opens both screens, fills in the words and gets the clicks.
- Sun, moon, light and clock follow the time in the game, at the launch pad. The rocket in the hall is the one in the builder.
- The scene is painted one pixel for each pixel of the art and enlarged by a whole number. `measure` decides where everything stands. The middles of the buildings are equally far apart, so that the signs below make an even row; in small windows the signs spread out more than the buildings.
- The ships come from the flight that is waiting, or else from what the last flight left in localStorage (`flight-world:<career>` or `flight-world:sandbox`).
- Fly in the tracking station follows the flight's own rules (`flyShip`): nobody leaves a ship that is not safe. The reason stands in the list instead of the button.

`node test.js [folder for pictures]` clicks through all of it in the built game, at six window sizes. Run `node ../rocket-builder/build.js` first.
