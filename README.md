# Road to Pim

A 2D space program in the browser. Build a rocket from parts, fly it to orbit, land on the moon Pim and go on to further worlds, as a career or in a sandbox.

**Play it at [road-to-pim.smaspe.workers.dev](https://road-to-pim.smaspe.workers.dev)**, in a browser on a computer.

## Run it

You need [Node.js](https://nodejs.org) 22 or newer. The game itself uses no packages.

    npm start

This builds the game and serves it on http://localhost:8080. Run it again after a change. `npm run build` only builds: the result is `rocket-builder/dist/index.html` and `flight.html`, two pages with everything inside, which can go on any web server.

`npm run site` does the same with the website around the game. [website/README.md](website/README.md) says how to publish it.

Saved rockets, careers and ships in orbit are kept by the browser for each address, so they don't come along from another page.

## Test it

    npm test                          # rules and flights by scripted pilots, about 5 minutes
    npm install                       # once, for the tests in a browser
    npx playwright install chromium   # once
    npm run test:browser              # the real pages, with real clicks and keys
    node tools/test.js dock crew      # only tests with one of these words in their path
    node tools/private.js             # nothing private in the files; part of npm test

`JOBS=2 npm run test:browser` runs fewer at the same time, for when a browser test fails only because the computer is busy.

## Where things are

| Folder | What it is |
|---|---|
| `rocket-builder/` | The builder, and the build that joins everything into the game |
| `flight/` | The flight: physics, worlds, guide, docking, bases, crew, tutorials, map |
| `career/` | Tech tree, science, achievements, the start screen and the ways between all screens |
| `space-centre/` | The space centre, where a game starts, and the tracking station with the ships that are out there |
| `rocket-format/` | The part catalogue and the format of a design. Part numbers are tuned here, in `rocket-core.js` |
| `sprites/` | The pixel art and the code that draws it |
| `sound/` | Effects and music, made in the browser |
| `planets/` | An early draft of a world, not part of the game |
| `website/` | The page around the game, and how it goes on Cloudflare |
| `tools/` | The test runner, the check for private details and the small web server |

Most folders have a README with more. `career/PLAN.md` says where the career is going. `parts/` and `scene/` in `sprites/`, and `rocket-format/parts.json`, are generated: change their source instead.
