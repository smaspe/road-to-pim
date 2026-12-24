# Sprites

Pixel art in the colours of a 1960s space travel poster. It covers every rocket part, plus effects, places, planets, astronauts and icons.

| Path | What it is |
|---|---|
| `parts/<part id>.svg` | One per part in `rocket-format/parts.json`. Fills the part's `w` x `h` exactly, nose up, origin at the centre |
| `scene/<id>.svg` | Everything else |
| `manifest.json` | Size in metres, anchor, pixel size, frames and notes for each sprite, and `world`: colours for skies and grounds |
| `sprites.js` | All of the above in one script, with no other files to fetch |
| `preview/` | Pictures of the set at game size |
| `src/` | The generator. `node src/build.js` rebuilds everything |
| `icon/` | The game's icon, `to-pim.svg`, on the start screen and in the page. `node icon/make.js` draws it and two other versions, which the game does not use |
| `styles/` | Other looks that were tried first, and the old flat set in `styles/flat/`. The game does not use it |

`sprites.js`, `manifest.json`, `parts/` and `scene/` are generated, so change `src/` and not those files. Rebuild after `parts.json` changes. A new kind of part stops the build until it has a drawing in `src/parts.js`. `PARTS=<file> OUT=<folder> node src/build.js` builds a private copy.

## Drawing on a canvas

Draw each SVG once at its own size, one canvas pixel for each art pixel. Then scale that bitmap with smoothing off.

```js
const img = await SpaceSprites.load(), bitmaps = {};
function bitmap(id) {
  if (bitmaps[id]) return bitmaps[id];
  const s = SpaceSprites.sprites[id], c = document.createElement('canvas');
  c.width = s.viewBox[2] / s.pixel; c.height = s.viewBox[3] / s.pixel;
  c.getContext('2d').drawImage(img[id], 0, 0, c.width, c.height);
  return bitmaps[id] = c;
}
function draw(ctx, id, x, y, scale, angle = 0, mirror = false) {   // scale: screen pixels per metre
  const s = SpaceSprites.sprites[id], w = s.viewBox[2] / 100 * scale, h = s.viewBox[3] / 100 * scale;
  ctx.save(); ctx.imageSmoothingEnabled = false;
  ctx.translate(x, y); ctx.rotate(angle); if (mirror) ctx.scale(-1, 1);
  ctx.drawImage(bitmap(id), -s.anchor[0] * w, -s.anchor[1] * h, w, h);
  ctx.restore();
}
```

- **Zoom:** parts and places have 5 cm pixels, 20 to a metre. They are even and sharp when the scale is a multiple of 20 real screen pixels per metre. In between, some art pixels come out wider than others.
- `anchor` is the sprite's origin as a share of its width and height: a part's centre, a flame's nozzle, a building's foot.
- `w` and `h` are metres. They are `null` where the game chooses the size.
- **Side parts** are drawn for the right. Mirror them for the left.
- **Flames:** put the origin at the bottom centre of the engine and use a scale of `exitWidth` x pixels per metre. An engine with `bells` has a row of them: draw a flame at each `bells.at` (metres from the middle), using `bells.w` as its exit width. Swap the frames at 15 to 20 a second (`flame-sea` has six that loop, the others three). `fire-ground-1` to `-6` is flame running along the ground to the right, `fire-glow` its light, and `smoke-hot-1` to `-3` the smoke puffs lit by it. Use `flame-sea` low down and `flame-vac` in thin air. The ion engine always uses `flame-ion`.
- **Planets:** `radius` is a share of the sprite's width. Turn the planet with its own spin, then draw `planet-shade` on top, turned so that its light side faces the sun.
- **Which world is which:** `planet-home` is Loam, `planet-moon` is Pim (pale, so that it differs from Rusk), `planet-rust` is Rusk, `planet-crumb` is Rusk's moon Crumb, `planet-gas` is Orla and `planet-ice` is Sleet. `world` has ground and sky colours for each, except that Orla has no ground.
- **Crumb** is lumpy, so use `planet-crumb-shade` on it and not `planet-shade`.
- **Rings:** draw `ring-back`, then the planet and its shade, then `ring-front`, all with the same centre.
- **Parachute:** `canopy-pack` comes out of the rocket, then `canopy-streamer`, then the two `canopy-bunched` frames while it is held half folded, `canopy-fill-1` to `-3` as it opens, and `canopy-open`. The pictures hold only the cloth. The game draws the cords from the rocket to the points in `lines` (metres from the origin), so that they never get too thin to see. `parachute` in `flight/src/scene.js` does all of this. Scale everything by the square root of dragArea / 450.
- **Drill:** hang `drill` under a working Brewer and stretch it downwards to any height, then put `drill-tip` at its lower end without stretching it.
- **Icons** are 16 pixels wide, so draw them 16, 32 or 48 real pixels wide.
- **Astronauts:** `astronaut-<1 to 3>-<stand, wave or float>`. The faces in pod windows are the same three people, in the same order. To show who is really aboard, draw `window-<1 to 3>` or `window-empty` over a pod's windows, and `window-dark` over a room with nobody in it. `windows` in the info of a part says where, in metres from its middle, y down.
- **Launch pad:** the deck is 1.6 m above the ground (`deck`).

## How parts are marked

Follow these when adding a part. A band is 4 pixels high, or 3 on pods.

| Marking | Meaning |
|---|---|
| Dark ring | A joint |
| One red band under the top joint | Hull: tanks, crewed pods, adapter. On legs it sits above the knee |
| One gold band, same place | Solid fuel |
| Gold and dark stripes | Comes apart: decouplers and side clamp only |
| Pale strip with dark latches | Docking face |
| Red roof, lit windows and a door | The crew room of a base |
| Copper still in an open teal frame | Makes fuel from the ground |
| One long gold bell | Engine for space |
| Two or three teal bells side by side | Engine for the ground. It is always shorter than the space engine of its width |
| Flat glowing grid under three bottles | Ion engine, with its own propellant |
| Long grey core with glowing slots | Atomic engine |
| Solid red | Nose and fins |
| Red and cream stripes | Parachutes |
| Gold box with a lens | Probe, no crew |

Parts carry no logos or patterns. Versions of a part differ by size only.

Hulls turn teal in the shade. The palette is `RAMPS` in `src/pixel.js`; use only those colours.
