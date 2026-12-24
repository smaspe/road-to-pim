# Style trials (not used by the game)

Seven looks drawn on the same sample rockets, to compare them. The game uses `../sprites.js`, which grew out of the Pixel look with the colours of Travel poster.

- `node boards.js <output folder>` writes three SVG boards for each finalist. The first-round boards needed the old, longer parts and can no longer be drawn.
- `styles.js` holds the styles, `geometry.js` the outlines they share. Cartoon, Blueprint and Scale model do not draw the `adapter`.
- `short.heights` in `styles.js` lists the shorter part heights. They are a mock-up: real sizes live in `rocket-format/rocket-core.js`.

## Finalists
Travel poster and Pixel went on to a second round, with shorter parts, so that a rocket does not fill the screen when it lands or docks, and with astronauts.
- `styles.finalists` holds both looks with short parts. They draw all 24 parts, but no planets, places or effects yet.
- `crew.js` draws three astronauts (stand, wave, float) and the same three faces in pod windows.
- Pixel uses 5 cm pixels. It is sharp when one art pixel is a whole number of screen pixels: 20, 40 or 60 screen pixels per metre.

## What real shorter parts would change (tested on a copy)
- The two example rockets go from 14.0 m to 8.7 m. Delta-v is the same.
- Offsets of fins, boosters and legs in existing designs fall outside the shorter parts, so the examples, the career rockets and players' saved rockets need re-placing.
- The small fin (0.9 m) does not fit a 0.6 m tank-s1, nor does the side clamp. The test below kept tank-s1 at 0.9 m.
- With offsets moved into range, flight/test/run.js and moon.js pass. career/test.js fails: the Pelican example no longer meets its goal with the scripted pilot. Cause not investigated.
