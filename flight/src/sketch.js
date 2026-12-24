/* Small drawings on the cards of the tutorials, which show how the autopilot found the place for a mark. No page code: each returns
   { svg, key: [text, ...] }, and the numbers in the drawing stand for the lines of the key. Angles are the real ones, so a drawing looks like
   the map. Distances from the middle are squeezed, or a low orbit would vanish beside the way to the moon. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(() => require('./physics.js')); else root.Sketch = make(() => Physics);
})(typeof self !== 'undefined' ? self : this, function (physics) {
  'use strict';
  const W = 382, H = 216, X = W / 2, Y = H / 2, GOLD = '#ffb02e', TEAL = '#7fe0d4', PALE = '#8b93a8', turn = 180 / Math.PI;
  const n = x => x.toFixed(1), angle = p => Math.atan2(p.y, p.x), near = a => Math.round(a / 5) * 5;
  const dot = (i, [x, y], colour) => `<circle cx="${n(x)}" cy="${n(y)}" r="11" fill="${colour}"/><text x="${n(x)}" y="${n(y + 5)}">${i}</text>`;
  const line = (ps, style) => `<path d="M${ps.map(p => p.map(n).join(' ')).join('L')}" fill="none" ${style}/>`;
  const ring = (r, style) => `<circle cx="${X}" cy="${Y}" r="${n(r)}" fill="none" ${style}/>`;
  const head = ([x, y], a, colour) => `<path d="M0 0L-11 5.5L-11 -5.5Z" fill="${colour}" transform="translate(${n(x)} ${n(y)}) rotate(${n(-a * turn)})"/>`; // an arrow's head, pointing along a
  const frame = (label, inside) => `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}">${inside}</svg>`;
  const world = (r, fill, name) => `<circle cx="${X}" cy="${Y}" r="${r}" fill="${fill}"/><text class="name" x="${X}" y="${Y + 4.5}">${name}</text>`;
  const after = (o, t, dv) => { const s = o.state(t), k = 1 + dv / Math.hypot(s.vx, s.vy); return new (physics().Orbit)(o.body, { x: s.x, y: s.y, vx: s.vx * k, vy: s.vy * k }, t); }; // the orbit after a push forward

  /* From one orbit up to something on a higher one. t, dv: the burn. arrive: when both get there. other(t): where the other one is. */
  function meet(o, { t, dv, arrive, other, name }) {
    const way = after(o, t, dv), r1 = Math.hypot(...Object.values(o.state(t)).slice(0, 2)), there = other(arrive), r2 = Math.hypot(there.x, there.y), IN = 44, OUT = 88;
    const at = p => { const r = IN + Math.max(0, Math.min(1.1, (Math.hypot(p.x, p.y) - r1) / (r2 - r1))) * (OUT - IN), a = angle(p); return [X + r * Math.cos(a), Y - r * Math.sin(a)]; };
    const path = [], moves = []; for (let i = 0; i <= 60; i++) { path.push(at(way.state(t + (arrive - t) * i / 60))); moves.push(at(other(t + (arrive - t) * i / 60))); }
    const last = moves[60], before = moves[56], from = at(o.state(t));
    return frame(`You burn at 1 and arrive at 3. ${name} moves from 2 to 3 in the same time.`,
      ring(IN, `stroke="${GOLD}" stroke-width="2"`) + ring(OUT, `stroke="${PALE}" stroke-width="1.5" stroke-dasharray="3 5"`) + world(27, '#3d7f8c', 'Loam')
      + line(moves, `stroke="${TEAL}" stroke-width="4"`) + line(path, `stroke="${GOLD}" stroke-width="3" stroke-dasharray="7 5"`) + head(moves[52], Math.atan2(-(before[1] - moves[50][1]), before[0] - moves[50][0]), TEAL)
      + dot(1, from, GOLD) + dot(2, moves[0], TEAL) + dot(3, last, '#f6efe0'));
  }
  /* From a moon back to its planet: out against the way the moon goes. */
  function drop(o, { t, dv }) {
    const { bodyState, Orbit } = physics(), moon = o.body, way = after(o, t, dv), out = way.timeAt(moon.soi, 1, t), m = bodyState(moon, out), r1 = Math.hypot(o.state(t).x, o.state(t).y), IN = 38;
    const at = p => { const r = IN + Math.sqrt(Math.max(0, (Math.hypot(p.x, p.y) - r1) / (moon.soi - r1))) * 62, a = angle(p); return [X + r * Math.cos(a), Y - r * Math.sin(a)]; };
    const path = []; for (let i = 0; i <= 60; i++) path.push(at(way.state(t + (out - t) * (i / 60) ** 2)));
    const go = Math.atan2(m.vy, m.vx), end = path[60], c = Math.cos(go), s = Math.sin(go), side = Math.sign((end[0] - X) * s + (end[1] - Y) * c) || 1, q = [X - s * -side * -62, Y - c * -side * -62]; // the moon's own way, drawn on the other side
    const a = [q[0] - c * 34, q[1] + s * 34], b = [q[0] + c * 34, q[1] - s * 34], p = path[56];
    return frame('You burn at 1 and leave at 2, against the way Pim goes, which is 3.',
      ring(IN, `stroke="${GOLD}" stroke-width="2"`) + world(24, '#a9a59a', moon.name) + line([a, b], `stroke="${TEAL}" stroke-width="4"`) + head([b[0] + c * 9, b[1] - s * 9], go, TEAL)
      + line(path, `stroke="${GOLD}" stroke-width="3" stroke-dasharray="7 5"`) + dot(1, path[0], GOLD) + dot(2, end, '#f6efe0') + dot(3, a, TEAL));
  }

  /* ---------- What the tutorials ask for ---------- */
  function moon(s, t) {
    const { bodies, bodyState } = physics(), pim = bodies.pim, o = s.path()[0].orbit, b = s.body, p = o.state(t), r = Math.hypot(p.x, p.y), a = (r + pim.dist) / 2;
    const flight = Math.PI * Math.sqrt(a ** 3 / b.mu), arrive = t + flight, dv = Math.sqrt(b.mu * (2 / r - 1 / a)) - Math.hypot(p.vx, p.vy), hours = Math.round(flight / 360) / 10;
    return { hours, moves: near(Math.abs(pim.rate) * flight * turn), svg: meet(o, { t, dv, arrive, other: t => bodyState(pim, t), name: 'Pim' }), key: ['You burn here', 'Pim is here at that time', `You both arrive here, ${hours} hours later`] };
  }
  function station(s) {
    const k = s.meetPlan(); if (!k || k.wrong) return null;
    return { svg: meet(s.path()[0].orbit, { t: k.t, dv: k.dv, arrive: k.arrive, other: t => k.T.state(t), name: 'The station' }), key: ['You burn here', 'The station is here at that time', `You both arrive here, ${Math.round((k.arrive - k.t) / 60)} minutes later`] };
  }
  function home(s) {
    const w = physics().homeWindow(s, true); if (!w) return null;
    return { svg: drop(s.path()[0].orbit, w), key: ['You burn here', 'You leave Pim this way', 'Pim itself goes this way, round Loam'] };
  }
  return { moon, station, home };
});
