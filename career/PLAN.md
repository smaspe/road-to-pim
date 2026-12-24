# A longer career

Target: at least a couple of hours to complete, with advanced engines such as ion, missions to further planets, docking, and possibly a moon base. The time should come from new things to do, not from repeating flights.

"Complete" means the last headline achievement: a crew home from Sleet, the far moon. Doing every achievement takes longer.

## Where we start

Measured with scripted pilots that never fail and never build: the nine flights that unlock today's tree take about 60 minutes of screen time. Only a little over a third of that is flying under power. The rest is falling through air at 4× speed or coasting. So today's career is short on things to do, and some of its time is waiting. We should cut the waiting and add content.

**With docking:** the scripted career takes 12 flights and 81 minutes of screen time. The three station flights add 20 of those minutes. At about 3 minutes of building per rocket, a practised player who never fails would need just under two hours for the career as it was at that point.

**With the new engines and Rusk:** the scripted career takes 17 flights and 155 minutes of screen time. With 3 minutes of building per rocket that is about 3 hours 25 minutes for a player who never fails and tries nearly everything. The shortest road through the four chapters is 10 of those flights: 84 minutes, or just under two hours with building.

**With the moon base:** the scripted career takes 21 flights and 180 minutes of screen time. With 3 minutes of building per rocket that is about 4 hours for a player who never fails and does nearly everything.

**With real terrain:** the same 21 flights take 172 minutes. They reach five of the ten regions on Pim and Rusk that pay for a landing. The other five are more to do, and are not in that figure.

**With the far moon:** the scripted career takes 23 flights and 196 minutes of screen time, and completes all five chapters. With 3 minutes of building per rocket that is about 4 hours 25 minutes for a player who never fails. A robot reaches Sleet in 9 minutes, and a pilot gets there and home in 16.

## Five chapters

Each chapter teaches one or two new skills. The tech tree and the achievements are grouped by chapter, one row each, so the page scrolls down as the career goes outwards.

| Chapter | New to do | Steps in the tree | Headline achievement |
|---|---|---|---|
| 1. Up and back | Staging, parachutes, first orbit | First flights, Staging, Bigger tanks, Side boosters, Vacuum engine | First person in orbit |
| 2. Living in orbit | Meeting, docking, building a station | Robot pilot, Wide rockets, **Meeting in orbit**, **Station rooms** | A station made from three launches |
| 3. Pim | Landing without air, then landing next to something | Landing legs, Crew of three, **Moon base**, **Fuel maker** | A base of three modules with a crew |
| 4. Rusk | Leaving Loam for another planet, landing in thin air | Heavy lifting, **Side parachutes**, **Atomic engine** | A crew home from Rusk |
| 5. The far moon | Long, gentle burns, a fly-past to save fuel | **Ion engine** | A crew home from Sleet |

Bold steps are new. The "Deep space kit" was a placeholder and turned out not to be needed.

Rules that stay: one currency, science. Each achievement pays once, at once. No money, no contracts. Restarts are free. Every step has an example rocket that a scripted pilot has flown.

## Achievements to add

- **Docking:** meet another ship within 100 m; dock; undock and dock again with a different ship; move fuel to another ship; a station from three launches; four people aboard a station; bring home a crew that has been docked.
- **Moon base:** land within 200 m of another ship on Pim; a base of two modules; a base of three with a crew; make fuel on Pim; leave Pim on fuel made there; visit the base and come home.
- **Rusk:** leave Loam's pull; reach Rusk; orbit it; slow down using only its air; land a robot; land a crew; land on its moon Crumb; a crew home from Rusk.
- **Far:** reach Orla, the ringed giant; gain speed from a fly-past; ion burn of 1,000 m/s; orbit Sleet; land on Sleet; a crew home from Sleet.

That makes about 57 achievements, up from 30.

## Play time

Minutes, for one pass through each chapter's main road. "Practised" is someone who knows KSP. Chapters 1 to 3, apart from the base, build on measured flights plus about 3 minutes of building per rocket, and some failures. Everything else is a guess until those parts can be flown.

| Chapter | Practised | New to this kind of game |
|---|---|---|
| 1. Up and back | 35 | 90 |
| 2. Living in orbit | 40 | 75 |
| 3. Pim, landing and coming home | 50 | 110 |
| 3. Pim, the base | 35 | 70 |
| 4. Rusk | 50 | 100 |
| 5. The far moon | 45 | 90 |
| **Total** | **about 4¼ hours** | **about 9 hours** |

Chapters 1 to 3 alone come to about 2 h 40 min for a practised player, so the target holds even if the far moon comes later.

To check these guesses, the career will count its own flights and time played, and show both when the last headline is reached.

## What other parts of the game must provide

This was written before the work began.

**Planets.** The flight code knows exactly one planet and one moon. It needs a star, more than one planet and moon, travel between them, and a guide and map that cover it. Suggested worlds, as starting points:

| Body | Radius | Gravity | Air | Orbit |
|---|---|---|---|---|
| Rusk, a small red planet | 180 km | 3.7 m/s² | thin, up to 30 km | 1.6 million km from the star |
| Crumb, a tiny moon of Rusk | 15 km | 0.1 m/s² | none | to be tuned |
| Orla, a ringed giant | 1,200 km | 8 m/s² | deep, no ground | 4 million km from the star |
| Sleet, an icy moon of Orla | 90 km | 1.8 m/s² | none | to be tuned |

With Loam 1 million km from a star it circles at 4 km/s, leaving low orbit costs about 690 m/s for Rusk and 890 m/s for Orla. These come from the standard transfer formulas, not from a flight. The trips take 1.2 and 3.1 million seconds, so time warp must reach about 100,000×. It stops at 5,000× today.

**Moon base.** Ships left on the ground stay between launches, as docking already does for orbit. Modules: a room for crew and a fuel maker that fills ships parked close by. Modules count as one base when they stand within 200 m of each other. The flight needs a marker and distance to a chosen landing spot.

**Docking.** Ports, thrusters and stations, with steps and achievements of their own.

**New parts.** Numbers are starting points:

| Part | Mass | Thrust | Isp in space / at sea level | Notes |
|---|---|---|---|---|
| Ion engine, small | 350 kg | 12 kN | 2,400 / 100 s | Carries its own 250 kg of propellant, but can be throttled |
| Atomic engine, small | 2,200 kg | 90 kN | 800 / 180 s | Burns ordinary fuel |
| Side parachute | 120 kg | | | Fits the side of a tank, for landing heavier things on Rusk |

**Time warp.** Faster time warp while an open parachute carries the ship down, because that wait teaches nothing.

## Order of work

1. Done: career in chapters, flight count and time played, an ending.
2. Done: docking steps and achievements.
3. Done: new engines, and the moon base.
4. Done: Rusk. 
5. Done: named regions, with real terrain.
6. Done: the far moon. The deep space kit was left out: the trip needs no new part.

Each step ships on its own, with tests and UX review. A chapter whose world does not exist yet is not shown as playable.
