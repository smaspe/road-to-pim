# The website

One page that says what the game is, with the game itself under `play/`. Plain HTML and CSS, no scripts of its own, no cookies, and nothing loaded from other sites.

    npm run site          # builds it and serves it on http://localhost:8080
    npm run site:build    # only builds: the result is website/dist/
    node website/test.js  # the page at seven sizes, then a flight, a career and a tutorial in the built site
    node website/shots.js # takes the screenshots again from the real game, after its looks have changed

| File | What it is |
|---|---|
| `index.html`, `style.css`, `404.html` | The page |
| `shots/` | Screenshots, and pictures of the worlds. Made by `shots.js` |
| `fonts/` | The typefaces of the page and the game, with their licences |
| `_headers` | Rules for Cloudflare: what the pages may load, and how long browsers keep the typefaces |
| `build.js` | Puts everything in `dist/`. The game comes from `rocket-builder/build.js` and only gets its typefaces from here instead of Google |
| `../wrangler.jsonc` | Tells Cloudflare how to build and what to upload |

## Putting it on Cloudflare

The site is live at https://road-to-pim.smaspe.workers.dev. After a change, `npx wrangler deploy` from the main folder publishes it again.

The site is a Worker with only static files. Once it is connected to GitHub, every push to the main branch publishes it.

1. Push this repository to GitHub.
2. In the [Cloudflare dashboard](https://dash.cloudflare.com), open Workers & Pages, choose Create application, then GitHub, and pick the repository.
3. Name it `road-to-pim`. It must be the same as `name` in `wrangler.jsonc`, or the build fails. Leave the build command empty and the deploy command as `npx wrangler deploy`: `wrangler.jsonc` has the rest.
4. Save and Deploy. The address stays the same.

**Your own domain:** in the Worker's settings, add it under Domains & Routes. The domain has to use Cloudflare's name servers.

**A picture when someone shares the link:** this needs the full address. Add a build variable `SITE` with the address, such as `https://example.com`, and deploy again.

Without GitHub: `npx wrangler login`, then `npx wrangler deploy`, from the main folder.

Saved rockets and careers belong to one address. When the address changes, Copy career and Load career in the game's main menu carry a career over, with its ships in space and all saved rockets.
