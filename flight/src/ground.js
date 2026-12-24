/* How the ground looks: the colours of every region, the land close by in cross-section, and the hills far off.
   The shape comes from terrain.js by way of physics.js. Bare rock is drawn exactly where it is too steep to land on. */
const Ground = (() => {
  'use strict';
  const { world } = SpaceSprites, { clamp, STEEP } = Physics, TAU = Math.PI * 2;
  const hash = n => { n = Math.imul(n ^ (n >>> 15), 2246822519); n = Math.imul(n ^ (n >>> 13), 3266489917); return ((n ^ (n >>> 16)) >>> 0) / 2 ** 32; };
  const WIDE = { 'tree-round': 4, 'tree-pine': 3, bush: 2.4, 'rock-grey': 2.4, 'rock-rust': 2.8, 'rock-dust': 1.8, 'rock-ice': 2.2, 'ice-spike': 2.6, mesa: 14, arch: 9 };

  /* edge, ground, deep: from the surface down. rock: the surface where it is steep. hills: far off, the further ones first.
     items: small things on level ground (few: how many places have one). big: large things, far apart. snow: above this height. strata: layers in the rock */
  const LAND = {
    osta: { ...world.home, rock: '#8f9a78', items: ['tree-round', 'tree-pine', 'bush', 'bush'], few: 0.6, regions: {
      greenback: { edge: '#9dbb72', ground: '#5c9468', deep: '#2f6560', rock: '#78868a', hills: ['#8fbba0', '#5f9a80'], items: ['tree-pine', 'tree-pine', 'tree-round', 'bush'], few: 0.8 },
      cloudcomb: { edge: '#a9b98a', ground: '#78868a', deep: '#4a5a6c', rock: '#aeb0a4', hills: ['#a8c4c8', '#6f8f98'], items: ['tree-pine', 'tree-pine', 'rock-grey', 'rock-grey'], few: 0.45, snow: 1300 },
      saffron: { edge: '#ffdf85', ground: '#e8bd6c', deep: '#c98a52', rock: '#a8664a', hills: ['#e6cf9c', '#d9b070'], items: ['bush', 'bush', 'rock-dust', 'tree-round'], few: 0.25 },
      tablelands: { edge: '#c9c078', ground: '#d99a62', deep: '#a8664a', rock: '#efc88a', hills: ['#dcb48c', '#b97a58'], items: ['bush', 'bush', 'rock-dust', 'tree-pine'], few: 0.35, strata: ['#a8664a', '#b9764f', '#96563f', '#c98a5c'] }
    } },
    pim: { ...world.moon, rock: '#8d9294', items: ['rock-grey', 'rock-grey', 'crater', 'crater'], few: 0.6, regions: {
      teeth: { edge: '#e6ece2', ground: '#9fb0b0', deep: '#5f7480', rock: '#7d9098', hills: ['#3a4a66', '#62788a'], items: ['rock-grey'], few: 0.45 },
      'quiet-rim': { edge: '#c9c4b4', ground: '#9a9a96', deep: '#6d7a86', rock: '#7a7f86', hills: ['#363f58', '#565f74'], items: ['rock-grey', 'crater'], few: 0.3, strata: ['#6d7a86', '#75818b', '#626e7b'] },
      'old-dune': { edge: '#fbe6b4', ground: '#e0c594', deep: '#b8966e', rock: '#a07e62', hills: ['#4a4458', '#8a7868'], items: ['rock-dust', 'rock-grey', 'crater'], few: 0.2 },
      bowls: { edge: '#efe6d6', ground: '#c3b8ac', deep: '#8f8688', rock: '#8f8688', hills: ['#443f58', '#726b78'], items: ['rock-grey', 'crater', 'crater'], few: 0.55 }
    } },
    rusk: { ...world.rusk, rock: '#8a3a38', items: ['rock-rust', 'rock-dust', 'rock-dust', 'crater'], few: 0.6, regions: {
      tables: { edge: '#fbc88a', ground: '#d2653f', deep: '#a14438', rock: '#e58a5e', hills: ['#dd9c78', '#a9513f'], big: ['mesa', 'arch', 'mesa'], strata: ['#a14438', '#b9553f', '#8a3a38', '#d2734e'] },
      'long-sands': { edge: '#fbe6b4', ground: '#f0b87e', deep: '#d98a58', rock: '#c2764c', hills: ['#ecb990', '#d6875c'], items: ['rock-dust'], few: 0.15 },
      gash: { edge: '#f3936a', ground: '#a14438', deep: '#6b2c3a', rock: '#c2553f', hills: ['#c98070', '#8a3a44'], items: ['rock-rust', 'rock-dust'], few: 0.4, big: ['arch', null, null], strata: ['#6b2c3a', '#7f3540', '#5a2434', '#94433f'] },
      'old-smoke': { edge: '#a8949a', ground: '#5f5566', deep: '#3f3c50', rock: '#4a4458', hills: ['#a06a74', '#5f4a60'], items: ['rock-dust', 'crater'], few: 0.4 }
    } },
    crumb: { ...world.crumb, rock: '#9c7f7c', items: ['rock-grey', 'crater', 'crater', 'crater'], few: 0.6, regions: {
      knuckle: { edge: '#f0cfa8', ground: '#c08f80', deep: '#8a6470', rock: '#a87468', hills: ['#54405a', '#84606c'], items: ['rock-dust', 'rock-grey'], few: 0.5 },
      dimples: { edge: '#fbf3d0', ground: '#d8d4b4', deep: '#a3a894', rock: '#8f9484', hills: ['#4c5562', '#7e8788'] }
    } },
    orla: { bands: ['#fbe6b4', '#efc88a', '#d9a86c', '#efc88a', '#c98f5a', '#fbe6b4', '#d9a86c', '#a8703f'], edge: '#c99a62', ground: '#a8703f', deep: '#7a4a30', hills: [], items: [] }, // the depths, where no ship holds
    sleet: { ...world.sleet, rock: '#5795a4', items: ['rock-ice', 'rock-ice', 'ice-spike', 'crater'], few: 0.6, regions: {
      cracks: { edge: '#e6f6f0', ground: '#a9d6d6', deep: '#3f7f9a', rock: '#4f93ad', hills: ['#28506e', '#4a8aa0'], items: ['rock-ice', 'ice-spike', 'ice-spike'], few: 0.35, strata: ['#3f7f9a', '#4c8ea6', '#336e8b', '#5fa3b5'] },
      bluehills: { edge: '#cfe9f4', ground: '#8fbedb', deep: '#5587b3', rock: '#48739c', hills: ['#2c4a78', '#5382ab'], few: 0.45 },
      spires: { edge: '#fbfdf4', ground: '#9fc3d4', deep: '#4d6f93', rock: '#6f9bb8', hills: ['#33486e', '#6790ad'], items: ['ice-spike', 'ice-spike', 'rock-ice'], few: 0.7 },
      whiteshelf: { edge: '#ffffff', ground: '#e9f3ec', deep: '#b3d3d0', rock: '#8fb9c0', hills: ['#48708a', '#8db4bd'], items: ['rock-ice'], few: 0.2 },
      frozenbowl: { edge: '#dff3ea', ground: '#9ccabf', deep: '#5a938f', rock: '#4d8286', hills: ['#23505c', '#4c8784'], items: ['rock-ice', 'crater'], few: 0.35, strata: ['#5a938f', '#66a09a', '#4e8583'] }
    } },
    sun: { edge: '#fff2c0', ground: '#ffcf5a', deep: '#f39a3c', hills: [], items: [] }
  };
  for (const w of Object.values(LAND)) { const { regions = {}, ...own } = w; w.rock ||= w.deep; for (const id in regions) regions[id] = { ...own, strata: null, ...regions[id] }; }

  /* ---------- Colours ---------- */
  const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), blend = (a, b, k) => { a = hex(a); b = hex(b); return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k))})`; };
  const of = (body, id) => { const w = LAND[body.id] || LAND.pim; return (w.regions && w.regions[id]) || w; }, mixed = new Map();
  /* The look of the land in a direction from the world's centre. Where two regions meet it changes over in eight steps. */
  function look(body, angle) {
    if (!body.land) return of(body);
    const m = body.land.mix(angle), a = of(body, m.a.id), n = m.b ? Math.round(m.k * 8) : 0; if (!n) return a;
    const key = body.id + m.a.id + m.b.id + n; let c = mixed.get(key); if (c) return c;
    const b = of(body, m.b.id), k = n / 8; c = { ...a, strata: null }; for (const p of ['edge', 'ground', 'deep', 'rock']) c[p] = blend(a[p], b[p], k); c.hills = a.hills.map((h, i) => blend(h, b.hills[i], k)); mixed.set(key, c); return c;
  }

  /* ---------- Close by ---------- */
  /* The land around the ship, cut open. cx: where the ship is on the screen; inside: draws what fills the land; gy: where height 0 is under it; along: metres clockwise from the top. */
  function draw(ctx, W, H, z, body, along, gy, cx, inside) {
    const R = body.radius, cell = 0.2 * 2 ** Math.round(Math.log2(20 / z)) /* about 4 pixels. Doubling keeps the steps in place on the land while the view zooms, where a free size would run them along every slope */, span = Math.min(Math.PI, W / z * 0.75 / R + 1e-9), ball = span > 0.5, i0 = Math.floor((along - span * R) / cell), n = Math.ceil(2 * span * R / cell) + 1;
    const raw = new Float64Array(n + 2), at = s => Math.PI / 2 - s / R; for (let i = 0; i < n + 2; i++) raw[i] = Physics.heightAt(body, at((i0 + i - 0.5) * cell));
    // Columns, as wide as a square of the sprites. Neighbours that look the same are drawn as one piece.
    const runs = []; let run = null, a0 = null, base = null;
    for (let i = 0; i < n; i++) {
      const s = (i0 + i + 0.5) * cell, h = raw[i + 1]; if (!(i % 8) || !base) base = look(body, at(s));
      const steep = Math.abs(raw[i + 2] - raw[i]) / 2 / cell > STEEP, snow = !steep && base.snow && h > base.snow;
      if (!run || run.base !== base || run.steep !== steep || run.snow !== snow) { run = { base, steep, snow, from: i, to: i }; runs.push(run); } run.to = i;
    }
    const top = i => Math.round(raw[clamp(i, 0, n - 1) + 1] / cell) * cell, low = Math.max(H, gy) + H + 50;
    const point = (s, h) => { const a = (s - along) / R; return [cx + (R + h) * Math.sin(a) * z, gy + (2 * R * Math.sin(a / 2) ** 2 - h * Math.cos(a)) * z]; };
    const shape = (r, sink) => {
      const last = Math.min(n - 1, r.to + (r === runs[runs.length - 1] ? 0 : 1)), x0 = (i0 + r.from) * cell, x1 = (i0 + last + 1) * cell; let p = point(x0, top(r.from) - sink), q; const first = p;
      ctx.moveTo(...p); for (let i = r.from; i <= last; i++) { const h = top(i) - sink; p = point((i0 + i) * cell, h); q = point((i0 + i + 1) * cell, h); ctx.lineTo(...p); ctx.lineTo(...q); }
      if (ball) ctx.lineTo(cx, gy + R * z); else { ctx.lineTo(q[0], low); ctx.lineTo(first[0], low); } ctx.closePath();
    };
    const layer = (sink, colour) => { for (const r of runs) { ctx.fillStyle = colour(r); ctx.beginPath(); shape(r, sink); ctx.fill(); } };
    layer(0, r => r.steep ? r.base.rock : r.snow ? '#fbfdf4' : r.base.edge); layer(0.5 + 3 / z, r => r.base.ground); const deep = ball ? 24 / z * clamp(R * z / W, 0.3, 1) : 5 + 24 / z; layer(deep, r => r.base.deep);
    const striped = runs.filter(r => r.base.strata); if (striped.length && !ball && !body.gas) bands(ctx, W, H, z, striped, shape, along, gy, R, cx);
    if (inside) { ctx.save(); ctx.beginPath(); for (const r of runs) shape(r, deep); ctx.clip(); inside(); ctx.restore(); } // zoomed far out: the world as it looks from space
  }
  /* Layers in the rock, level all the way through, so that walls and steps show how the land was cut. */
  function bands(ctx, W, H, z, runs, shape, along, gy, R, cx) {
    let tall = 14; while (tall * z < 12) tall *= 2; const colours = runs[0].base.strata;
    ctx.save(); ctx.beginPath(); for (const r of runs) shape(r, 5 + 24 / z); ctx.clip();
    const first = Math.floor((gy - H) / z / tall) - 1, last = Math.ceil((gy + (W / 2 / z) ** 2 / 2 / R * z) / z / tall) + 1;
    for (let j = Math.max(first, -40); j <= Math.min(last, first + 120); j++) {
      const c = colours[Math.floor(hash(j * 37 + 11) * colours.length)]; if (c === colours[0]) continue; ctx.fillStyle = c; const h = j * tall + hash(j) * tall * 0.4;
      for (let x = 0; x < 32; x++) { const l = cx - W / 2 + W * x / 32, m = (l + W / 64 - cx) / z; ctx.fillRect(l, Math.round((gy + (m * m / 2 / R - h) * z) / 4) * 4, W / 32 + 1, Math.max(4, tall * z * 0.6)); }
    }
    ctx.restore();
  }
  const CENTRE = 'Home Field Space Centre';
  /* The board beside the pad. x, y: its foot. */
  function sign(ctx, z, x, y) {
    if (z < 6) return; const w = 11.4 * z, h = 1.05 * z, top = y - 2 * z; ctx.save(); ctx.fillStyle = '#26323d';
    for (const p of [-0.36, 0.36]) ctx.fillRect(x + p * w - 0.1 * z, top, 0.2 * z, 2.1 * z);
    ctx.fillRect(x - w / 2, top, w, h); ctx.fillStyle = '#fbf6ea'; ctx.fillRect(x - w / 2 + 0.1 * z, top + 0.1 * z, w - 0.2 * z, h - 0.2 * z); ctx.fillStyle = '#e2492f'; ctx.fillRect(x - w / 2 + 0.1 * z, top + h - 0.22 * z, w - 0.2 * z, 0.12 * z);
    ctx.fillStyle = '#26323d'; ctx.font = `700 ${0.62 * z}px Rubik,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(CENTRE.toUpperCase(), x, top + h * 0.47, w - 0.6 * z); ctx.restore();
  }
  /* What stands on it. */
  function things(ctx, W, z, body, along, gy, cx) {
    if (z < 0.8 || body.gas) return; const R = body.radius, ground = s => Physics.heightAt(body, Math.PI / 2 - s / R), tilt = (s, d) => Math.abs(ground(s + d) - ground(s - d)) / 2 / d;
    const put = (id, s, w, sink = 0) => { const x = s - along; if (Math.abs(x) * z < W / 2 + w * z) Art.draw(ctx, id, cx + x * z, gy + (x * x / 2 / R + sink - ground(s)) * z, w * z, 1); };
    if (body.id === 'osta') { put('hangar', -52, 30); put('tracking-dish', 34, 9); put('launch-tower', -3.4, 4.5); put('launch-pad', 0, 16, 1.6); put('flag', 11, 1.5); sign(ctx, z, cx + (-14.2 - along) * z, gy - ground(-14.2) * z); }
    const lo = along - W / 2 / z, hi = along + W / 2 / z, wide = 46;
    if (z > 1.5) for (let i = Math.floor(lo / wide) - 1; i <= Math.ceil(hi / wide) + 1; i++) {
      const s = (i + hash(i + 31)) * wide, q = hash(i * 13 + 5), big = look(body, Math.PI / 2 - s / R).big, id = big && q < 0.3 && big[Math.floor(q / 0.1)]; if (id && tilt(s, WIDE[id] / 2) < 0.12) put(id, s, WIDE[id] * (0.8 + q), 0.3);
    }
    const cell = 9, a = Math.floor(lo / cell) - 1, b = Math.ceil(hi / cell) + 1; if (b - a > 400) return;
    for (let i = a; i <= b; i++) {
      const r = hash(i + 77777), s = (i + hash(i + 5)) * cell; if (body.id === 'osta' && s > -74 && s < 44) continue;
      const l = look(body, Math.PI / 2 - s / R); if (r > l.few) continue; const id = l.items[Math.floor(r / l.few * l.items.length)], k = 0.7 + hash(i + 9) * 0.7, lean = tilt(s, 1.5);
      if (id === 'crater') { if (lean > 0.06) continue; const x = cx + (s - along) * z; ctx.fillStyle = l.deep; ctx.beginPath(); ctx.ellipse(x, gy + (1.1 - ground(s)) * z, 2.6 * k * z, 0.45 * k * z, 0, 0, 7); ctx.fill(); }
      else if (lean < (id.startsWith('tree') || id === 'ice-spike' ? 0.45 : 0.3) && !(l.snow && id === 'bush')) put(id, s, WIDE[id] * k, 0.08 + lean * WIDE[id] * 0.3);
    }
  }

  /* ---------- Far off ---------- */
  /* The same land seen from the side, drawn small: a mountain here is one the ship can fly to. Two rows, the further one first.
     base: where the horizon is on the screen; r: how round it is there, in pixels; more: how far the view is moved sideways. */
  const ROWS = [{ scale: 0.013, tall: 0.05, roll: 26 }, { scale: 0.05, tall: 0.06, roll: 13 }];
  let level = null, levelOf = null;
  function hills(ctx, W, H, body, along, alt, base, r, more, dt) {
    const R = body.radius, ground = s => Physics.heightAt(body, Math.PI / 2 - s / R), l = look(body, Math.PI / 2 - along / R); if (!l.hills.length) return;
    let mean = 0; for (let i = -4; i <= 4; i++) mean += ground(along + i * 700) / 9; level = levelOf === body && level !== null ? level + (mean - level) * Math.min(1, dt * 1.5) : mean; levelOf = body;
    const shrink = 1 / (1 + Math.max(0, alt - level) / 9000), px = 6;
    ROWS.forEach(({ scale, tall, roll }, n) => {
      const cell = px / scale, i0 = Math.floor((along - (W / 2 + more) / scale) / cell) - 1, count = Math.ceil((W + 2 * more) / px) + 3, off = more + W / 2; let colour = null, open = false;
      const close = x => { if (!open) return; ctx.lineTo(x + 1, H + 60); ctx.closePath(); ctx.fill(); open = false; };
      for (let i = 0; i < count; i++) {
        const s = (i0 + i + 0.5) * cell, x = W / 2 + ((i0 + i) * cell - along) * scale, dx = x - W / 2, bend = r > Math.abs(dx) ? r - Math.sqrt(r * r - dx * dx) : r, q = s * scale;
        const rise = (ground(s) - level) * tall + roll * (0.55 + 0.28 * Math.sin(q * 0.011 * (n + 1)) + 0.17 * Math.sin(q * 0.026 * (n + 1) + n * 2)) + (n ? 0 : 16), y = base + bend - Math.round(rise * shrink / px) * px;
        const c = i % 4 && colour ? colour : look(body, Math.PI / 2 - s / R).hills[n];
        if (c !== colour) { close(x); colour = c; ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x, H + 60); open = true; } ctx.lineTo(x, y); ctx.lineTo(x + px, y);
      }
      close(W / 2 + off + 2 * px);
    });
  }
  return { CENTRE, LAND, look, draw, things, hills, hash };
})();
