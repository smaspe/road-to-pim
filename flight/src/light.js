/* Day and night, as the real position of the sun makes them: how light it is at a place, the colours of the sky at dusk
   and at night, and the darkness laid over the land and the ships, with the lamps that shine through it.
   Reads the sim, never changes it. */
const Light = (() => {
  'use strict';
  const { clamp } = Physics, DEG = Math.PI / 180;
  const ease = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  const NIGHT = [9, 13, 34], DARK = 0.6, SHIP = 0.34; // how much of the light goes at midnight: from the land, and from a ship, which has to stay easy to see
  const LATE = [[46, 62, 98], [25, 37, 70], [13, 20, 45]]; // the sky at midnight, from the horizon up
  const WARM = [[246, 158, 92], [206, 112, 118], [92, 78, 128]]; // the sky at sunset, from the horizon up

  /* How high the sun stands over a place, in degrees, seen from `alt` metres up: from there one sees further round the world. */
  function sunAt(body, place, t, alt = 0) { return (Math.asin(clamp(Physics.sunOver(body, place, t), -1, 1)) + Math.acos(body.radius / (body.radius + Math.max(alt, 0)))) / DEG; }
  /* 1 by day, 0 at night. Air keeps some light for a while after sunset. Without air it goes quickly. */
  const lightOf = (body, high) => !body.up ? 1 : body.atmo ? ease((high + 8) / 14) : ease((high + 2) / 5);
  const at = (body, place, t, alt) => lightOf(body, sunAt(body, place, t, alt));

  /* The colours of the sky by the light of the hour. colours: by day, from the horizon up; high: the sun's height in degrees. */
  function sky(colours, body, high) {
    const day = lightOf(body, high), red = body.gas ? 0.5 : 0.85, warm = ease((high + 9) / 8) * ease((13 - high) / 11) * red; // strongest just after sunset
    return colours.map((c, i) => mix(mix(mix(LATE[i], c, 0.12), c, day), WARM[i], warm * [0.9, 0.6, 0.35][i]).map(Math.round));
  }

  /* ---------- Darkness ---------- */
  const sheet = () => { const c = document.createElement('canvas'); return { c, x: c.getContext('2d') }; }, layer = sheet(), veil = sheet(), SMALL = 4;
  let part = null; // the part of the canvas in use, in its own pixels
  /* A second canvas like that of ctx, empty, to draw on before the darkness is laid over it. box: [left, top, right, bottom] on the screen, when only that part is needed, which saves time. */
  function begin(ctx, box) {
    const { width, height } = ctx.canvas, { c, x } = layer, m = ctx.getTransform(), k = Math.hypot(m.a, m.b); if (c.width !== width || c.height !== height) { c.width = width; c.height = height; }
    const [l, t, r, b] = box ? [box[0] * k, box[1] * k, box[2] * k, box[3] * k].map((v, i) => clamp(i < 2 ? Math.floor(v) : Math.ceil(v), 0, i % 2 ? height : width)) : [0, 0, width, height]; part = [l, t, Math.max(0, r - l), Math.max(0, b - t)];
    x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(...part); x.beginPath(); x.rect(...part); x.clip(); x.setTransform(m); x.globalAlpha = 1; x.imageSmoothingEnabled = ctx.imageSmoothingEnabled; return x;
  }
  /* The darkness over a whole globe with its middle at (x, y) on the screen: it lies across it, away from the sun. sun: which way the sun is on the screen, clockwise from straight up. Gives a band for end(). */
  function globe(body, W, H, x, y, r, sun) {
    const dx = Math.sin(sun), dy = -Math.cos(sun), all = [[0, 0], [W, 0], [0, H], [W, H]].map(([a, b]) => ((a - x) * dx + (b - y) * dy) / r), from = clamp(Math.min(...all), -1, 0.99), to = Math.max(from + 0.01, Math.min(1, Math.max(...all))); // only the part on the screen, so that a huge globe is as exact as a small one
    return { line: [x + dx * r * from, y + dy * r * from, x + dx * r * to, y + dy * r * to], dark: Array.from({ length: 32 }, (_, i) => 1 - lightOf(body, Math.asin(clamp(from + (to - from) * i / 31, -1, 1)) / DEG)) };
  }
  /* Darkens what was drawn since begin() and puts it on ctx. dark: from 0 to 1 at even steps from the left of the screen to the right, or a list of bands { line: [x, y, x, y], dark } that each go their own way.
     most: how dark 1 is. lamps: { x, y, r, tall, power } in the units of ctx, places where light falls. */
  function end(ctx, W, H, dark, most, lamps) {
    const { c, x } = layer, v = veil.x, w = Math.ceil(c.width / SMALL), h = Math.ceil(c.height / SMALL), k = w / W; if (veil.c.width !== w || veil.c.height !== h) { veil.c.width = w; veil.c.height = h; }
    v.setTransform(1, 0, 0, 1, 0, 0); v.globalCompositeOperation = 'copy';
    for (const b of dark[0].line ? dark : [{ line: [0, 0, W, 0], dark }]) { const g = v.createLinearGradient(...b.line.map(n => n * k)); b.dark.forEach((d, i) => g.addColorStop(i / (b.dark.length - 1), `rgba(${NIGHT},${(d * most).toFixed(3)})`)); v.fillStyle = g; v.fillRect(0, 0, w, h); v.globalCompositeOperation = 'source-over'; }
    v.globalCompositeOperation = 'destination-out'; for (const l of lamps) {
      if (!(l.power > 0.01) || !(l.r > 1)) continue; v.setTransform(k * l.r, 0, 0, k * l.r * (l.tall || 1), l.x * k, l.y * k); const p = v.createRadialGradient(0, 0, 0, 0, 0, 1);
      p.addColorStop(0, `rgba(0,0,0,${l.power})`); p.addColorStop(0.45, `rgba(0,0,0,${l.power * 0.7})`); p.addColorStop(1, 'rgba(0,0,0,0)'); v.fillStyle = p; v.beginPath(); v.arc(0, 0, 1, 0, 7); v.fill();
    }
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-atop'; x.drawImage(veil.c, 0, 0, w * SMALL, h * SMALL); x.restore();
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; if (part[2] && part[3]) ctx.drawImage(c, ...part, ...part); ctx.restore();
  }
  return { sunAt, lightOf, at, sky, globe, begin, end, DARK, SHIP, NIGHT };
})();
