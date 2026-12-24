# Sound

Effects and music for the whole game. Everything is made on the spot with the browser's Web Audio, so there are no audio files and nothing to license.

| File | What it is |
|---|---|
| `voices.js` | Every effect: `play` for sounds that happen once, `build` for those that go on (engine, ion, wind, heat, jet, pump) |
| `score.js` | The music: chords, tunes, instruments and `SCENES`, one piece for each part of the game |
| `sound.js` | `Sound`: volumes, settings (localStorage `sound`), the sound button, and which music plays. Its header lists the calls |
| `flight-sound.js` | `FlightSound`: watches the sim and decides what a flight sounds like. `choose` picks the music |
| `builder-sound.js` | The same for the builder and the career screens |

Hooks elsewhere: `flight/src/main.js` calls `FlightSound.tick`, `.news` and `.toast`, and has the key Q; `flight/build.js` and `rocket-builder/build.js` add the files; `career/career-flight.js` plays `prize`; `career/career-ui.js` lets the key Q through to `builder-sound.js`.

- From any other code: `Sound.play('note')`. The names are in `voices.js`. Every button already clicks; put `data-hush` on one that has a sound of its own.
- Pausing: pass `paused` to `FlightSound.tick`. Effects stop and the music goes on, far away.
- With no air, effects lose their high tones instead of going silent (`Sound.air`).
- Warnings follow the landing gauge (`coming.level`) and the hottest part.
- Music changes at a bar line, only once the new scene has been wanted for a moment, and rests now and then on long coasts.

Tests, after building the game: `node score-test.js` (tunes against chords), `node flight-test.js pim|rusk|crumb|orla|sleet|dock` (whole trips by the scripted pilots, what is heard and which music; `V=1` lists it all), `node page-test.js [fly|land|builder]` (real pages and keys, and the level that comes out).
