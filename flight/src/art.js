/* Pictures. Everything the views draw as a sprite goes through here, so art can be swapped in one place. */
const Art = (() => {
  'use strict';
  let img = {};
  const cache = new Map(), info = SpaceSprites.sprites;
  const ready = SpaceSprites.load().then(all => { img = all; }, e => console.warn(e)); // without them the stand-in shapes show

  /* The sprite as a bitmap with one pixel for each pixel of the art. */
  function bitmap(id) {
    let c = cache.get(id);
    if (!c && img[id]) {
      const { viewBox: [, , w, h], pixel } = info[id];
      c = document.createElement('canvas'); c.width = w / pixel; c.height = h / pixel;
      c.getContext('2d').drawImage(img[id], 0, 0, c.width, c.height); cache.set(id, c);
    }
    return c;
  }
  /* Draw a sprite with its anchor at (x, y), `w` wide, in the context's current units.
     `scale` is how many real pixels one such unit covers. */
  function draw(ctx, id, x, y, w, scale, { turn = 0, flip = false, h } = {}) {
    const s = info[id]; if (!s) return;
    const [, , vw, vh] = s.viewBox, high = h || w * vh / vw, b = bitmap(id);
    if (!b) return;
    ctx.save(); ctx.translate(x, y); if (turn) ctx.rotate(turn); if (flip) ctx.scale(-1, 1);
    ctx.imageSmoothingEnabled = w * scale * devicePixelRatio < b.width * 0.9; // sharp squares, but blend when there are more of them than screen pixels
    ctx.drawImage(b, -s.anchor[0] * w, -s.anchor[1] * high, w, high);
    ctx.restore();
  }
  /* A world, `w` wide, with its rings and its night side. sun: how far to turn the picture so that its lit side faces the sun. spin: how far its land has turned. */
  function world(ctx, id, x, y, w, sun = 0, spin = 0) {
    const small = id === 'planet-crumb', ring = half => { if (id === 'planet-gas') draw(ctx, half, x, y, w * info[half].viewBox[2] / info[half].unitWidth, 1); }; // Crumb is no ball, so it turns as a whole and has a shade of its own. Orla's belts lie level with its rings
    ring('ring-back'); draw(ctx, id, x, y, w, 1, { turn: small ? sun : id === 'planet-gas' ? 0 : spin }); if (id !== 'star-sun') draw(ctx, small ? 'planet-crumb-shade' : 'planet-shade', x, y, w, 1, { turn: sun }); ring('ring-front');
  }
  const shapes = {};
  /* One rocket part, centred on (0, 0), nose towards -y, in metres. */
  function part(ctx, p, scale) {
    if (p.turn) { // turned when it docked: w and h are as it lies now, so draw it as built and turn it
      const q = p.turn, odd = q & 1; ctx.save(); ctx.rotate(-q * Math.PI / 2); part(ctx, { ...p, turn: 0, w: odd ? p.h : p.w, h: odd ? p.w : p.h }, scale); ctx.restore(); return;
    }
    if (img[p.type]) {
      draw(ctx, p.type, 0, 0, p.w, scale, { flip: p.flip, h: p.h }); const panes = p.crew && info[p.type].windows; if (!panes) return;
      if (p.kind === 'room') { if (!p.crew.length) for (const [x, y] of panes) draw(ctx, 'window-dark', x, y, info['window-dark'].w, scale); return; } // nobody home
      panes.forEach(([x, y], n) => { const c = p.crew[n]; if (!c || c.face !== n % 3 + 1) draw(ctx, 'window-' + (c ? c.face : 'empty'), x, y, info['window-empty'].w, scale); }); return; // the picture has the first three faces in it already
    }
    const list = shapes[p.type] || (shapes[p.type] = RocketCore.art(p.type).map(s => [RocketCore.COLOURS[s.fill], new Path2D(s.d)]));
    ctx.save(); ctx.scale(p.flip ? -1 : 1, -1);
    for (const [fill, path] of list) { ctx.fillStyle = fill; ctx.fill(path); }
    ctx.restore();
  }
  const exit = type => (info[type] && info[type].exitWidth) || RocketCore.PARTS[type].w * 0.66;
  /* Where an engine's flames start: [metres from the middle, width] for each bell. */
  const bells = type => (info[type] && info[type].bells ? info[type].bells.at.map(x => [x, info[type].bells.w]) : [[0, exit(type)]]);
  return { ready, draw, world, part, exit, bells, url: SpaceSprites.url };
})();
