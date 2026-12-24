/* centre.js: Home Field Space Centre, the place between the main menu and everything else. Draws it and lets the player
 * walk in: the assembly building, R&D and the tracking station. career-ui.js opens it, says what is going on, and gets the clicks.
 * Everything is painted on a small canvas, one pixel for each pixel of the art, and shown enlarged by a whole number. */
const SpaceCentre = (() => {
  'use strict';
  const { clamp, planet, PAD } = Physics, art = window.CENTRE_ART, pics = {}, still = matchMedia('(prefers-reduced-motion: reduce)');
  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), sheet = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
  let loaded = false; const ready = Promise.all(Object.entries(art).map(([id, a]) => new Promise(ok => { const i = new Image(); i.onload = () => { const c = sheet(a.w, a.h); c.getContext('2d').drawImage(i, 0, 0); pics[id] = c; ok(); }; i.onerror = ok; i.src = 'data:image/svg+xml,' + encodeURIComponent(a.svg); }))).then(() => SpaceSprites.load(['cloud-1', 'cloud-2', 'cloud-3'])).then(all => { for (const [id, i] of Object.entries(all)) { const v = SpaceSprites.sprites[id], c = sheet(v.viewBox[2] / v.pixel, v.viewBox[3] / v.pixel); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); pics[id] = c; } loaded = true; });
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), W = SpaceSprites.world, BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
  const rand = seed => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  /* ---------- What the page shows ---------- */
  const HOUSES = { lab: { do: 'tree', name: 'Research and development' }, station: { do: 'track', name: 'Tracking station' }, hall: { do: 'builder', name: 'Assembly building' } }; // from left to right, with the launch pad after them
  let info = null, box = null, hot = null, warm = {}, timer = 0, size = null, sky = null, land = null, rocket = null, began = performance.now();
  /* info: { career, t, design, says: { hall, lab, station }, go: the house to go to next, badge: { house: text } } */
  function html(i) {
    info = i; const list = Object.keys(HOUSES).filter(h => h !== 'lab' || i.career);
    return `<canvas id="grounds" aria-hidden="true"></canvas><section id="houses" tabindex="-1">${list.map(h => `<button type="button" class="house${i.go === h ? ' next' : ''}" data-do="${HOUSES[h].do}" data-house="${h}"><span class="card"><b>${HOUSES[h].name}</b><span>${esc(i.says[h])}</span></span></button>`).join('')}</section>`;
  }

  /* ---------- Where everything stands, in art pixels ---------- */
  const WIDE = { hall: 188, lab: 152, station: 132, pad: 100 };
  function measure() {
    const c = box.querySelector('#grounds'), dpr = devicePixelRatio || 1, cw = box.clientWidth, ch = box.clientHeight, real = [Math.round(cw * dpr), Math.round(ch * dpr)];
    const zoom = Math.max(1, Math.floor(Math.min(real[0] / 596, real[1] / 318))), w = Math.ceil(real[0] / zoom), h = Math.ceil(real[1] / zoom), css = zoom / dpr, key = [w, h, css, info.career].join();
    if (size?.key === key && size.c === c) return size;
    c.width = w; c.height = h; c.style.width = w * css + 'px'; c.style.height = h * css + 'px';
    // The middles of the houses are equally far apart, so that their signs make an even row
    const names = info.career ? ['lab', 'station', 'hall'] : ['station', 'hall'], n = names.length, near = (WIDE.station + WIDE.hall) / 2, ends = (WIDE[names[0]] + WIDE.hall) / 2 + WIDE.pad, foot = h - 30 - Math.ceil(96 / css);
    const gap = clamp((w - ends - near * (n - 1)) / (n + 2), 1, info.career ? 44 : 84), step = Math.floor(near + gap), left = Math.round(Math.max(gap, (w - ends - step * (n - 1) - gap) / 2) + WIDE[names[0]] / 2), at = {};
    names.forEach((k, i) => { at[k] = left + i * step; }); at.pad = Math.round(at.hall + (WIDE.hall + WIDE.pad) / 2 + gap);
    size = { key, c, w, h, css, at, foot, edge: foot - 14, step }; land = sky = null; setHouses(); return size;
  }
  const TALL = { hall: 160, lab: 124, station: 124 };
  function setHouses() {
    const list = [...box.querySelectorAll('.house')], cards = list.map(b => b.firstChild), cw = box.clientWidth, s = size.css, room = Math.min(Math.max(size.step * s, 274), cw / list.length), tight = Math.abs(room - size.step * s) > 0.5; // where the houses stand too close for their signs, or run out of the window, the signs keep to their own row
    const mid = list.reduce((n, b) => n + size.at[b.dataset.house] * s, 0) / list.length, from = clamp(mid - room * list.length / 2, 0, cw - room * list.length);
    list.forEach((b, i) => { const k = b.dataset.house, wide = tight ? room - 6 : Math.min(room, Math.max(WIDE[k] * s, 260)), x = tight ? from + (i + 0.5) * room : size.at[k] * s; Object.assign(b.style, { left: x - wide / 2 + 'px', width: wide + 'px', top: (size.foot - TALL[k]) * s + 'px', height: (TALL[k] + 28) * s + 88 + 'px' }); });
    // All signs are as large as the one that needs the most
    for (const [side, most] of [['width', Math.min(room - 12, 300)], ['height', Infinity]]) { for (const c of cards) c.style[side] = ''; const need = Math.min(most, Math.max(...cards.map(c => Math.ceil(c.getBoundingClientRect()[side])))); for (const c of cards) c.style[side] = need + 'px'; }
  }
  document.fonts.ready.then(() => { if (box && size) setHouses(); });

  /* ---------- The sky and the hills, painted once for each time of day ---------- */
  const light = () => { const high = Light.sunAt(planet, PAD, info.t); return { high, day: Light.lightOf(planet, high) }; };
  function paintSky({ w, edge }, { high, day }) {
    const c = sheet(w, edge + 2), x = c.getContext('2d'), im = x.createImageData(c.width, c.height), stops = Light.sky([W.day.low, W.day.mid, W.day.high].map(rgb), planet, high), N = 22;
    for (let j = 0; j < c.height; j++) { const q = clamp((1 - j / edge) * 1.12, 0, 1) * N; for (let i = 0; i < c.width; i++) { const n = clamp(Math.floor(q) + (q % 1 > BAYER[(j % 4) * 4 + i % 4] ? 1 : 0), 0, N) / N * 2, a = Math.min(1, Math.floor(n)), k = n - a, o = (j * c.width + i) * 4; for (let e = 0; e < 3; e++) im.data[o + e] = stops[a][e] + (stops[a + 1][e] - stops[a][e]) * k; im.data[o + 3] = 255; } }
    x.putImageData(im, 0, 0);
    const r = rand(7), n = 1 - day; x.fillStyle = W.star; if (n > 0.3) for (let i = 0; i < w * edge / 900; i++) { x.globalAlpha = n * (0.3 + 0.7 * r()); x.fillRect(Math.floor(r() * w), Math.floor(r() * edge * 0.92), 1, 1); }
    return c;
  }
  const hump = (x, seed) => 0.5 + 0.28 * Math.sin(x / 61 + seed) + 0.16 * Math.sin(x / 27 + seed * 2.3) + 0.06 * Math.sin(x / 11 + seed * 5);
  function paintLand({ w, h, foot, edge, at }) {
    const c = sheet(w, h), x = c.getContext('2d'), G = W.home, r = rand(11);
    [[G.hills[0], 62, 24, 2.2], [G.hills[1], 34, 10, 5.1]].forEach(([col, tall, base, seed]) => { x.fillStyle = col; for (let i = 0; i < w; i++) { const y = Math.round((base + tall * hump(i, seed)) / 2) * 2; x.fillRect(i, edge - y, 1, y + 2); } });
    x.fillStyle = G.edge; x.fillRect(0, edge, w, 2); x.fillStyle = '#7aa870'; x.fillRect(0, edge + 2, w, foot - edge + 4); x.fillStyle = G.ground; x.fillRect(0, foot + 4, w, h);
    // The road past every door, with a branch to the pad
    x.fillStyle = '#d9c49a'; x.fillRect(0, foot + 7, w, 13); x.fillStyle = '#b89a72'; x.fillRect(0, foot + 19, w, 2); x.fillStyle = '#efdcb4'; x.fillRect(0, foot + 7, w, 1); x.fillStyle = '#b89a72'; for (let i = 4; i < w; i += 16) x.fillRect(i, foot + 13, 7, 1);
    x.fillStyle = '#d9c49a'; for (const [k, a, b] of [['hall', -12, 70], ['lab', 20, 38], ['station', 34, 48]]) if (at[k]) x.fillRect(at[k] + a, foot + 1, b - a, 7);
    if (at.pad) for (let j = 0; j < 20; j++) { x.fillRect(at.pad - 12 - Math.round(j * 0.3), edge + 3 + j, 24 + Math.round(j * 0.6), 1); }
    // Grass and flowers
    for (let i = 0; i < w * 0.9; i++) { const gx = Math.floor(r() * w), gy = Math.floor(foot + 24 + r() * (h - foot - 26)); x.fillStyle = r() < 0.12 ? ['#fff6dc', '#ffdf85', '#ff9468'][Math.floor(r() * 3)] : r() < 0.5 ? '#5c8c62' : '#86b077'; x.fillRect(gx, gy, 1, r() < 0.5 ? 2 : 1); }
    for (let j = 0; j < 3; j++) { x.fillStyle = G.deep; x.globalAlpha = 0.25; x.fillRect(0, h - 10 + j * 4, w, 10); x.globalAlpha = 1; }
    return c;
  }
  /* The rocket on the builder's stand, small enough for the hall. */
  const parts = new Map(), partOf = t => parts.get(t) || parts.set(t, new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = window.SPRITES[t] || ''; })).get(t);
  async function paintRocket(d) {
    const key = JSON.stringify(d?.parts); if (rocket?.key === key) return; rocket = { key }; if (!d?.parts.length) return;
    const at = [...RocketCore.layout(d)].map(([id, p]) => ({ ...p, part: d.parts.find(q => q.id === id) })), l = Math.min(...at.map(p => p.x - p.w / 2)), r = Math.max(...at.map(p => p.x + p.w / 2)), b = Math.min(...at.map(p => p.y - p.h / 2)), t = Math.max(...at.map(p => p.y + p.h / 2));
    const imgs = await Promise.all(at.map(p => partOf(p.part.type))), big = sheet((r - l) * 20, (t - b) * 20), x = big.getContext('2d'); x.imageSmoothingEnabled = false;
    at.forEach((p, i) => { if (!imgs[i]) return; x.save(); x.translate((p.x - l) * 20, (t - p.y) * 20); if (p.part.side === 'left') x.scale(-1, 1); x.drawImage(imgs[i], -p.w * 10, -p.h * 10, p.w * 20, p.h * 20); x.restore(); });
    const k = Math.min(1, 80 / big.height, 56 / big.width), small = sheet(big.width * k, big.height * k), s = small.getContext('2d'); s.imageSmoothingQuality = 'high'; s.imageSmoothingEnabled = k < 1; s.drawImage(big, 0, 0, small.width, small.height);
    if (k < 1) { const im = s.getImageData(0, 0, small.width, small.height); for (let i = 3; i < im.data.length; i += 4) im.data[i] = im.data[i] > 110 ? 255 : 0; s.putImageData(im, 0, 0); } // whole pixels only
    if (rocket.key === key) rocket.pic = small;
  }

  /* ---------- One frame ---------- */
  const glow = new Map(); function rim(id) { let c = glow.get(id); if (!c) { const p = pics[id]; c = sheet(p.width + 2, p.height + 2); const x = c.getContext('2d'); for (const [a, b] of [[0, 1], [2, 1], [1, 0], [1, 2]]) x.drawImage(p, a, b); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#ffdf85'; x.fillRect(0, 0, c.width, c.height); glow.set(id, c); } return c; }
  let front = null;
  function frame() {
    if (!box || !loaded) return; const s = measure(), { w, h, foot, edge, at } = s, ctx = s.c.getContext('2d'), now = still.matches ? 4 : (performance.now() - began) / 1000, L = light(), night = 1 - L.day;
    sky ||= paintSky(s, L); land ||= paintLand(s); ctx.imageSmoothingEnabled = false; ctx.globalAlpha = 1; ctx.drawImage(sky, 0, 0);
    // The sun and the moon stand where they really are at this moment of the game
    const up = PAD + Physics.turnOf(planet, info.t), hang = (dir, id, wide, alpha) => { const a = Physics.wrap(up - dir), high = Math.cos(a); if (high < -0.12) return; const x = w / 2 + Math.sin(a) * w * 0.42, y = edge - high * (edge - 58); ctx.globalAlpha = alpha; Art.world(ctx, id, Math.round(x), Math.round(y), wide, id === 'star-sun' ? 0 : up - Physics.sunFrom(planet, info.t) + Math.PI / 2); ctx.globalAlpha = 1; };
    const m = Physics.moonState(info.t); hang(Physics.sunFrom(planet, info.t), 'star-sun', 54, 0.9); hang(Math.atan2(m.y, m.x), 'planet-moon', 46, 0.4 + 0.6 * night); ctx.imageSmoothingEnabled = false;

    if (!front || front.width !== w || front.height !== h) front = sheet(w, h); const f = front.getContext('2d'); f.globalCompositeOperation = 'source-over'; f.globalAlpha = 1; f.clearRect(0, 0, w, h); f.imageSmoothingEnabled = false;
    const put = (id, x, y, c = f) => { const a = art[id]; if (pics[id]) c.drawImage(pics[id], Math.round(x) - a.x, Math.round(y) - a.y); };
    for (const [i, y, v] of [[1, 0.2, 1.6], [2, 0.36, 1], [3, 0.12, 0.7]]) { const p = pics['cloud-' + i]; if (p) { const cw = Math.round(p.width * 0.5), ch = Math.round(p.height * 0.5), span = w + cw * 2; f.drawImage(p, Math.round((i * 0.37 * span + now * v) % span - cw), Math.round(edge * y), cw, ch); } }
    f.drawImage(land, 0, 0);
    put('pad', at.pad, edge + 4);
    // Trees between the houses and on both sides. With wide gaps, as in the sandbox, there is room for a few more
    const names = Object.keys(WIDE).filter(k => at[k]).sort((a, b) => at[a] - at[b]), edgeOf = (k, side) => at[k] + side * WIDE[k] / 2, first = edgeOf(names[0], -1);
    names.slice(1, -1).forEach((k, i) => { const l = edgeOf(names[i], 1), r = edgeOf(k, -1), x = (l + r) / 2; if (r - l > 14) put(i ? 'tree-small' : 'pine', x, foot - 7); if (r - l > 60) { put('tree', x - 22, foot - 5); put('bush', x + 16, foot); } });
    for (let x = at.pad + 74, i = 0; x < w + 20; x += 31, i++) put(['tree', 'pine', 'tree-small'][i % 3], x, foot - 9 + i % 2 * 5); for (let x = first - 14, i = 0; x > -20; x -= 27, i++) put(['pine', 'tree', 'tree-small'][i % 3], x, foot - 8 + i % 2 * 5);
    const turn = still.matches ? 3 : Math.round(3 + 3 * Math.sin(now * 0.12 + warm.spin)), houses = Object.keys(HOUSES).filter(k => at[k]);
    for (const k of houses) { if (hot === k) f.drawImage(rim(k), at[k] - art[k].x - 1, foot - art[k].y - 1); put(k, at[k], foot); }
    const stand = a => { if (rocket?.pic && a > 0.02) { f.globalAlpha = a; f.drawImage(rocket.pic, Math.round(at.hall + 29 - rocket.pic.width / 2), foot - 3 - rocket.pic.height); f.globalAlpha = 1; } }; stand(1);
    put('flag-' + (still.matches ? 1 : Math.floor(now * 5) % 4 + 1), at.hall - 73, foot - 126);
    if (hot === 'station') f.drawImage(rim('dish-' + (turn + 1)), at.station - 10 - art['dish-1'].x - 1, foot - 74 - art['dish-1'].y - 1); put('dish-' + (turn + 1), at.station - 10, foot - 74);
    if (at.lab && !still.matches) for (let i = 0; i < 4; i++) { const q = (now * 0.22 + i / 4) % 1, z = Math.round(2 + q * 5); f.globalAlpha = 0.75 * (1 - q); f.fillStyle = '#fffaf0'; f.beginPath(); f.fillRect(at.lab + 58 - z / 2 + q * 14 + Math.sin(q * 6 + i) * 2 | 0, foot - 92 - q * 30 | 0, z, z); f.globalAlpha = 1; }
    // Life on the road
    const walk = (who, x0, x1, speed, off, dy) => { const span = (x1 - x0) * 2, q = (now * speed + off * span) % span, back = q > x1 - x0, x = Math.round(back ? x1 - (q - (x1 - x0)) : x0 + q), id = `${who}-${still.matches ? 2 : Math.floor(now * 4 + off * 7) % 2 + 1}`, a = art[id]; f.save(); f.translate(x, foot + dy); if (back) f.scale(-1, 1); f.drawImage(pics[id], -a.x, -a.y); f.restore(); };
    walk('engineer', at.hall - 20, at.pad, 7, 0.1, 11); walk('crew', at.station - 20, at.hall + 30, 6, 0.55, 14); if (at.lab) walk('scientist', at.lab - 60, at.lab + 60, 5, 0.3, 10); walk('engineer', at.station - 50, at.station + 50, 7, 0.75, 12);
    put('truck', (now * 15 + w * 0.42) % (w + 160) - 80, foot + 19);
    for (const [x, id] of [[0.03, 'bush'], [0.985, 'bush'], [0.36, 'bush'], [0.71, 'bush']]) put(id, w * x, foot + 32);
    // Night falls on all of it, and then the lamps come on
    if (night > 0.02) { f.globalCompositeOperation = 'source-atop'; f.fillStyle = `rgba(${Light.NIGHT},${(night * Light.DARK).toFixed(3)})`; f.fillRect(0, 0, w, h); f.globalCompositeOperation = 'source-over'; }
    for (const k of houses) { warm[k] = clamp((warm[k] || 0) + (hot === k ? 0.2 : -0.12), 0, 1); const a = Math.max(night, warm[k]); if (a > 0.02) { f.globalAlpha = a; put(k + '-lit', at[k], foot); f.globalAlpha = 1; if (k === 'hall') stand(a); } }
    if (night > 0.02) { // light that falls out of the doors
      for (const [k, dx, r] of [['hall', 29, 60], ['lab', 29, 24], ['station', 41, 20]]) if (at[k]) for (let j = 0; j < 20; j++) for (let i = -r; i <= r; i++) { const d = Math.hypot(i / r, j / 20); if (d < 1 && (1 - d) * night * 0.9 > BAYER[(j % 4) * 4 + ((i % 4) + 4) % 4]) { f.fillStyle = 'rgba(255,223,133,.42)'; f.fillRect(at[k] + dx + i, foot + 1 + j, 1, 1); } }
    }
    const on = still.matches || Math.floor(now * 1.1) % 2; if (on) { f.fillStyle = '#ff9468'; for (const [x, y] of [[at.pad - 18, edge - 106], [at.station + 43, foot - 73]]) { f.fillRect(x - 1, y - 1, 3, 3); f.fillStyle = 'rgba(255,148,104,.35)'; f.fillRect(x - 2, y - 2, 5, 5); f.fillStyle = '#ff9468'; } }
    ctx.drawImage(front, 0, 0);
  }

  /* ---------- Starting and stopping ---------- */
  function show(el) {
    box = el; size = sky = land = null; hot = null; warm = { spin: Math.random() * 6 }; paintRocket(info.design); const pick = e => { const b = e.target.closest?.('.house'); hot = b ? b.dataset.house : null; frame(); };
    const h = el.querySelector('#houses'); h.addEventListener('pointerover', pick); h.addEventListener('pointerleave', () => { hot = null; }); h.addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) pick(e); }); h.addEventListener('focusout', () => { hot = null; });
    clearInterval(timer); timer = setInterval(() => { if (!document.hidden && box && !box.hidden && box.dataset.view === 'base' && document.getElementById('flight')?.hidden !== false) frame(); }, 80); ready.then(() => Art.ready).then(frame); measure();
  }
  new ResizeObserver(() => { if (box && box.dataset.view === 'base' && !box.hidden) frame(); }).observe(document.body);
  return { html, show, stop() { clearInterval(timer); box = null; } };
})();
