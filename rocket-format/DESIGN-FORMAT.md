# Rocket design format, version 1

A design is one plain JSON object. It says which parts there are, how they join, and what each stage switches on. It holds no positions, masses or thrusts: those come from the part catalogue, `PARTS` in `rocket-core.js`, so there is one source for each number. `parts.json` is a copy of that catalogue, written by `node test.js`.

`example-two-stage.json` is a complete example.

## Top level

| Field | Type | Meaning |
|---|---|---|
| `format` | text | Always `"rocket-design"` |
| `version` | number | `1`. A reader must refuse a version it does not know |
| `name` | text | The player's name for the rocket |
| `parts` | list | Every part. Order has no meaning |
| `stages` | list of lists | Part ids to switch on, first stage first |

Readers ignore fields they do not know.

## A part

| Field | Type | Meaning |
|---|---|---|
| `id` | text | Unique in this design |
| `type` | text | A key of `RocketCore.PARTS`, such as `"tank-s2"` |
| `parent` | text | The id of the part it hangs on. Left out on the root only |
| `attach` | text | Where on the parent: `"bottom"`, `"top"` or `"side"` |
| `side` | text | `"left"` or `"right"`. Only with `attach: "side"` |
| `offset` | number | Metres from the parent's centre to this part's centre, up is positive. Only with `attach: "side"`. Limits: `RocketCore.offsetRange` |
| `fuel` | number | Optional, on every part with `propellant`: how full, 0 to 1. Left out means full |
| `crew` | number | Optional, on every part with seats (`crew` or `beds` in the catalogue): how many people go up in it. Left out means every seat is taken. At least 1 in the root pod, unless it has no seats (`RocketCore.leastCrew`) |

There is exactly one root, and it is a pod. Each `top` and `bottom` joint holds one part. Fins, legs, side clamps, side ports, side thrusters and side parachutes go on the side of a tank or solid motor. A left and right pair is two separate entries.

A side booster is a side clamp on the core, then a tank or solid motor with `attach: "side"` on that clamp and the same `side`. The rest of the booster hangs from that tank's `top` and `bottom`. `example-boosters.json` shows one.

A docking port has `kind: "dock"`. Its outer face, the one away from its parent, stays clear: only a decoupler may hang there, so that dropping the decoupler opens the port. A port does not hang on a decoupler or an engine. Any port fits any other in space. `example-station.json` and `example-ferry.json` show ports and side thrusters. A design is always one rocket as it stands on the pad: ships that have docked are part of a saved flight, not of a design.

## Stages

`stages[0]` fires on the first press of the stage key, `stages[1]` on the second, and so on. Engines already lit keep burning when a later stage fires. All parts in a stage switch on together: decouplers let go first, then engines light and parachutes open. Every engine, decoupler and part with a parachute (`dragArea`) is in exactly one stage (`RocketCore.activates`). Other parts are in none.

## Rules a simulator must share

- **Units:** metres, kilograms, newtons, seconds. x is right, y is up.
- **Decouplers:** the joint between a decoupler and its parent breaks. The decoupler and everything hanging from it fall away (`RocketCore.subtree`).
- **Fuel:** an engine burns only from tanks in its own section, meaning the parts not split from it by a decoupler (`RocketCore.sections`). Those tanks drain in proportion to what they hold. A solid motor burns only its own propellant and cannot be throttled. An engine with `ownFuel: true`, such as the ion engine, also burns only its own propellant, but can be throttled. No other engine, thruster or docked ship can take that propellant (`RocketCore.pools`). `example-ion.json` shows one.
- **RCS thrusters:** a part with `push` gives up to that many newtons in any direction, and burns liquid fuel from its own section at a specific impulse of 220 s. It is switched on by the player, not by a stage.
- **Crew:** each part has seats for as many people as its `crew` or `beds` in the catalogue. People move between the seats of ships that are docked, and of ships that stand within 200 m of each other. A ship needs somebody aboard, or a pod without seats, to fly.
- **Bases:** a part with `beds` is home to that many people. A part with `makes` turns ground into fuel, that many kilograms a second for all ships on the ground within 200 m, as long as somebody lives or sits in one of them. `example-room.json` and `example-maker.json` show both. Neither is switched on by a stage.
- **Docked ships:** fuel does not cross a port by itself. Each ship keeps its own sections.
- **Thrust:** propellant flow is constant at full throttle. Isp goes in a straight line from `ispVac` at pressure 0 to `ispSea` at pressure 1, and thrust = flow × Isp × 9.80665 (`RocketCore.engineAt`).

## Sprites

One picture per part type, `<type>.svg`, nose up, its viewBox filled exactly by the part's `w` × `h`. Side parts (`"side": true`) are drawn for the right-hand side with the parent at the left edge, and mirrored for the left. `RocketCore.art` gives simple stand-in shapes to the same rules.

## Reading a design

```js
const design = JSON.parse(text);
const problems = RocketCore.validate(design);   // [] when it is good
const places   = RocketCore.layout(design);     // Map id -> {x, y, w, h}, centres, root at 0,0
const figures  = RocketCore.stageFigures(design, { pressure: 0 });
for (const shape of RocketCore.art('pod-s'))    // flat shapes, metres, y up
  { ctx.fillStyle = RocketCore.COLOURS[shape.fill]; ctx.fill(new Path2D(shape.d)); }
```
