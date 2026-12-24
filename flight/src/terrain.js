/* The shape of the ground. No drawing, no DOM, and it knows nothing of the rest of the game.

   A world's ground is one height for every direction from its centre, in metres above `radius`, never below 0.
   It is worked out afresh each time from the seed, so nothing is stored and it is the same in every browser.
   A world describes it as a list of named regions, in order, clockwise from the top (where the launch pad is on Loam):

     land: { seed: 11, regions: [
       { id: 'cradle', name: 'Cradle Plain', kind: 'plains', hard: 0, from: 0 },   // degrees; it ends where the next one starts
       { id: 'teeth', name: 'The Teeth', kind: 'mountains', hard: 2, from: 80, tall: 2600, wide: 12e3 } ] }

   id     never change it: saved careers hold it. Unique over all worlds
   hard   0 easy to land in, 1 needs care, 2 difficult
   kind   one of KINDS below. Its numbers (tall, wide, ...) can be set per region
   base   how high the whole region lies, in metres. edge: over how many metres it runs into its neighbours */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.Terrain = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const TAU = Math.PI * 2, DEG = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * x * (x * (6 * x - 15) + 10);
  /* The same number from 0 to 1 for the same whole numbers. */
  function hash(seed, n) { let h = Math.imul(n ^ seed, 0x9E3779B1); h = Math.imul(h ^ (h >>> 15), 2246822519); h = Math.imul(h ^ (h >>> 13), 3266489917); return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32; }
  /* A smooth random line between -1 and 1 that turns about once for each whole step of x. */
  function noise(seed, x) { const i = Math.floor(x), a = hash(seed, i), b = hash(seed, i + 1); return 2 * (a + (b - a) * smooth(x - i)) - 1; }
  const ridge = (seed, x) => { const n = noise(seed, x); return Math.max(0, 1 - Math.sqrt(n * n + 0.004)); }; // sharp tops, but not so sharp that a ship could balance on one

  /* Round craters of one size, about one for each `cell` metres. */
  function craters(seed, s, cell, deep) {
    let h = 0; const i = Math.floor(s / cell);
    for (let n = i - 1; n <= i + 1; n++) {
      if (hash(seed, n) > 0.8) continue;
      const r = cell * (0.16 + 0.24 * hash(seed + 1, n)), x = Math.abs(s - (n + 0.3 + 0.4 * hash(seed + 2, n)) * cell) / r; if (x > 1.7) continue;
      h += deep * r * (x < 1 ? 1.25 * smooth((x - 0.3) / 0.7) - 1 : 0.25 * (1 - smooth((x - 1) / 0.7)));
    }
    return h;
  }
  /* Steep ground gets level shelves to land on, one in each `cell` metres, `half` metres to either side of its middle. */
  function shelves(seed, s, cell, half, line) {
    const h = line(s), i = Math.floor(s / cell), mid = (i + 0.3 + 0.4 * hash(seed, i)) * cell, d = Math.abs(s - mid), run = cell * 0.3 - half;
    return d > half + run ? h : h + (line(mid) - h) * (1 - smooth((d - half) / run));
  }
  /* 0 to 1 in n equal steps: flat, then a wall over `wall` of each step, then flat. */
  const steps = (x, n, wall) => { x = clamp(x, 0, 1) * n; const i = Math.min(n - 1, Math.floor(x)); return (i + smooth((x - i - (1 - wall) / 2) / wall)) / n; };

  /* s: metres from where the region starts. o: its numbers. len: how long it is. */
  const KINDS = {
    plains: { set: { tall: 30, wide: 1500, base: 40 }, at: (s, o, k) => o.tall * noise(k, s / o.wide) + 4 * noise(k + 1, s / 180) },
    dunes: { set: { tall: 15, wide: 280, base: 90 }, at(s, o, k) { // long backs, short steep fronts
      const p = s / o.wide + 0.35 * noise(k, s / 1100), f = p - Math.floor(p), high = 0.55 + 0.45 * noise(k + 2, s / 1700);
      return 50 * noise(k + 1, s / 2600) + o.tall * high * (f < 0.7 ? smooth(f / 0.7) : 1 - smooth((f - 0.7) / 0.3));
    } },
    hills: { set: { tall: 170, wide: 3200, base: 260 }, at: (s, o, k) => o.tall * noise(k, s / o.wide) + o.tall * 0.22 * noise(k + 1, s / o.wide * 4.1) + 4 * noise(k + 2, s / 170) },
    mountains: { set: { tall: 2600, wide: 12e3, base: 100, shelf: 1300, edge: 5e3 }, at(s, o, k) {
      return shelves(k + 9, s, o.shelf, 65, q => o.tall * (0.88 * ridge(k, q / o.wide) ** 1.5 + 0.12 * ridge(k + 1, q / o.wide * 5.7))) + 1.2 * noise(k + 3, s / 90);
    } },
    craters: { set: { tall: 0.22, wide: 7e3, base: 950, edge: 6e3 }, at: (s, o, k) => craters(k, s, o.wide, o.tall) + craters(k + 5, s, o.wide / 5.3, o.tall * 0.7) + craters(k + 10, s, o.wide / 26, o.tall * 0.4) + 3 * noise(k + 15, s / 200) },
    basin: { set: { tall: 1700, wide: 0.36, base: 60, edge: 6e3 }, at(s, o, k, len) { // one huge crater: a level floor, a wall in terraces, a rim
      const x = Math.abs(s - len / 2) / (o.wide * len); return o.tall * (x < 1 ? steps((x - 0.62) / 0.38, 3, 0.45) : 1 - smooth((x - 1) / 0.35)) + 14 * noise(k, s / 1400) + 3 * noise(k + 1, s / 190);
    } },
    mesas: { set: { tall: 460, wide: 4200, base: 40 }, at(s, o, k) { // table mountains
      const m = noise(k, s / o.wide) + 0.35 * noise(k + 1, s / o.wide * 2.7); return o.tall * (0.62 * smooth((m + 0.17) / 0.4) + 0.38 * smooth((m - 0.5) / 0.3)) + 3 * noise(k + 2, s / 210);
    } },
    canyon: { set: { tall: 1900, wide: 9e3, floor: 2200, base: 60, edge: 12e3 }, at(s, o, k, len) { // a high plain with one deep cut
      const d = Math.abs(s - len / 2 - 700 * noise(k + 4, s / 5200)); return o.tall * steps((d - o.floor) / (o.wide - o.floor), 3, 0.5) + 22 * noise(k, s / 1300) + 3 * noise(k + 1, s / 180);
    } },
    cracks: { set: { tall: 230, wide: 2600, base: 300, floor: 70 }, at(s, o, k) { // level ice, split by steep cracks with a flat floor and a raised lip
      const i = Math.floor(s / o.wide); let h = 5 * noise(k + 1, s / 260) + 12 * noise(k + 2, s / 2100);
      for (let n = i - 1; n <= i + 1; n++) {
        const big = 0.35 + 0.65 * hash(k, n), mid = (n + 0.3 + 0.4 * hash(k + 3, n)) * o.wide, d = Math.abs(s - mid) - o.floor * big, wall = o.tall * big * 0.8;
        h -= o.tall * big * (1 - smooth(d / wall)); h += o.tall * big * 0.2 * smooth(d / wall) * (1 - smooth((d - wall) / (wall * 2.2)));
      }
      return h;
    } },
    volcano: { set: { tall: 5200, wide: 24e3, crater: 3200, base: 80 }, at(s, o, k, len) {
      const d = Math.abs(s - len / 2), e = o.crater, cone = o.tall * Math.exp(-Math.sqrt(d * d + e * e) / o.wide) * Math.exp(e / o.wide);
      return cone - 0.13 * o.tall * (1 - smooth((d - e * 0.45) / (e * 0.55))) + 16 * noise(k, s / 900) + 3 * noise(k + 1, s / 170);
    } }
  };

  /* A world's ground. Angles are those of the game: from the centre, anticlockwise from the right, in radians. */
  function make(radius, { seed, regions, pad = false }) {
    const turn = a => { a = (Math.PI / 2 - a) % TAU; return a < 0 ? a + TAU : a; }, n = regions.length;
    const list = regions.map((r, i) => {
      const kind = KINDS[r.kind]; if (!kind) throw new Error('No such ground: ' + r.kind);
      const from = r.from, to = regions[(i + 1) % n].from, wide = (((to - from) % 360 + 360) % 360 || 360) * DEG;
      return { hard: 0, edge: 3e3, ...kind.set, ...r, from, to, start: (from % 360 + 360) % 360 * DEG, wide_: wide, len: wide * radius, seed: seed * 1000 + i * 40, at: kind.at };
    });
    const into = (r, c) => { let d = c - r.start; if (d < 0) d += TAU; return d; };
    const spot = c => { for (const r of list) if (into(r, c) < r.wide_) return r; return list[0]; };
    /* Which region a direction lies in, and near a border the neighbour with its share k. */
    function mix(a) {
      const c = turn(a), r = spot(c), i = list.indexOf(r), s = into(r, c) * radius; if (n < 2) return { a: r, s, b: null, k: 0 };
      const last = list[(i + n - 1) % n], next = list[(i + 1) % n], e0 = Math.min(Math.max(r.edge, last.edge), r.len / 3, last.len / 3), e1 = Math.min(Math.max(r.edge, next.edge), r.len / 3, next.len / 3);
      if (s < e0) return { a: r, s, b: last, sb: last.len + s, k: 0.5 - 0.5 * smooth2(s / e0) };
      if (r.len - s < e1) return { a: r, s, b: next, sb: s - r.len, k: 0.5 - 0.5 * smooth2((r.len - s) / e1) };
      return { a: r, s, b: null, k: 0 };
    }
    const smooth2 = x => 2 * smooth(0.5 + x / 2) - 1; // the second half of `smooth`, so that both sides of a border meet
    const one = (r, s) => r.base + r.at(s, r, r.seed, r.len);
    function height(a) {
      const m = mix(a); let h = one(m.a, m.s); if (m.b) h += (one(m.b, m.sb) - h) * m.k;
      if (pad) { let d = turn(a); d = Math.min(d, TAU - d) * radius; if (d < 4500) h *= smooth((d - 1200) / 3300); } // level ground round the launch pad
      return Math.max(0, h);
    }
    let peak = null;
    return {
      regions: list.map(({ id, name, kind, hard, from, to }) => ({ id, name, kind, hard, from, to })), height, mix,
      /* How the ground rises to the right (clockwise), as metres up for each metre along. */
      slope: (a, d = 1) => (height(a - d / radius) - height(a + d / radius)) / (2 * d),
      region(a) { const r = spot(turn(a)); return this.regions[list.indexOf(r)]; },
      /* No ground is higher than this. */
      get peak() { if (peak === null) { peak = 0; const m = Math.ceil(TAU * radius / 80); for (let i = 0; i < m; i++) peak = Math.max(peak, height(i / m * TAU)); peak = Math.ceil(peak * 1.01 + 20); } return peak; }
    };
  }
  return { make, KINDS, noise, hash, smooth };
});
