/* rocket-edit.js: every change the builder can make to a design.
 * No DOM. Each function returns a new design and leaves the old one alone.
 *
 * A "piece" is a part, or a part with everything hanging from it, that is not on the rocket:
 *   { root: id, parts: [...] }   the root has no parent
 * A "spot" is a place a piece can go:
 *   { parent, attach, side?, offset? }   as in the design format
 *   { ..., clamp: {offset} }             put a side clamp in between first
 *   { swap: true }                       replace the root pod
 */
const RocketEdit = (() => {
  'use strict';
  const C = typeof RocketCore !== 'undefined' ? RocketCore : require('../rocket-format/rocket-core.js');
  const { PARTS, spec } = C;
  const copy = o => JSON.parse(JSON.stringify(o));
  const flip = s => s === 'left' ? 'right' : 'left';
  const clamp = (v, [lo, hi]) => Math.min(hi, Math.max(lo, v));
  const isBody = t => PARTS[t].kind === 'tank' || !!PARTS[t].solid;
  const find = (d, id) => d.parts.find(p => p.id === id);
  const rootOf = d => d.parts.find(p => p.parent == null);

  const blank = () => ({ format: C.FORMAT, version: C.VERSION, name: 'New rocket', parts: [{ id: 'p1', type: 'pod-s' }], stages: [] });

  function idMaker(...lists) {
    let n = Math.max(0, ...lists.flat().map(p => +(/^p(\d+)$/.exec(p.id) || [0, 0])[1]));
    return () => 'p' + ++n;
  }
  const pieceOf = (d, type) => { const id = idMaker(d.parts)(); return { root: id, parts: [{ id, type }] }; };

  // The matching part on the other side of the rocket, or undefined.
  function twin(d, id) {
    const p = find(d, id);
    if (!p || p.parent == null) return undefined;
    const up = twin(d, p.parent), side = p.attach === 'side';
    return d.parts.find(q => q !== p && q.parent === (up ? up.id : p.parent) && q.attach === p.attach && q.type === p.type &&
      (up || side) && (!side || (q.side === flip(p.side) && Math.abs(q.offset - p.offset) < 1e-6)));
  }

  /* ---------- Putting on ---------- */

  function attachOne(d, piece, spot) {
    const parts = copy(piece.parts), root = parts.find(p => p.id === piece.root), q = find(d, spot.parent);
    for (const k of ['parent', 'attach', 'side', 'offset']) delete root[k];
    if (!q || !C.canAttach(root.type, q.type, spot.attach)) return null;
    Object.assign(root, { parent: q.id, attach: spot.attach });
    const inside = (id, attach) => parts.find(p => p.parent === id && p.attach === attach);
    if (spot.attach === 'side') {
      root.side = spot.side;
      root.offset = spot.offset;
      for (const p of parts) if (p !== root && p.attach === 'side' && spec(parts.find(x => x.id === p.parent)).side) p.side = root.side;
    } else {
      if (inside(root.id, spot.attach === 'bottom' ? 'top' : 'bottom')) return null; // that joint is in use
      const below = d.parts.find(p => p.parent === q.id && p.attach === spot.attach);
      if (below) { // slide in between, and hang what was there from the far end
        let end = root;
        for (let n; (n = inside(end.id, spot.attach));) end = n;
        if (!C.canAttach(below.type, end.type, spot.attach)) return null;
        d = { ...d, parts: d.parts.map(p => p === below ? { ...p, parent: end.id } : p) };
      }
    }
    return { ...d, parts: [...d.parts, ...parts] };
  }

  function mirrored(d, piece) {
    const next = idMaker(d.parts, piece.parts), ids = new Map(piece.parts.map(p => [p.id, next()]));
    return { root: ids.get(piece.root), parts: piece.parts.map(p => ({ ...p, id: ids.get(p.id), ...(p.parent && { parent: ids.get(p.parent) }), ...(p.side && { side: flip(p.side) }) })) };
  }

  // Returns the new design, or null when the piece does not fit there. Stages are not touched.
  function attach(d, piece, spot, mirror) {
    if (spot.swap) {
      const root = rootOf(d), type = piece.parts[0].type;
      if (piece.parts.length > 1 || PARTS[type].kind !== 'pod') return null;
      if (d.parts.some(p => p.parent === root.id && !C.canAttach(p.type, type, p.attach))) return null;
      return { ...d, parts: d.parts.map(p => { if (p !== root) return p; const { crew: _, ...rest } = p; return { ...rest, type }; }) };
    }
    if (spot.clamp) {
      const id = idMaker(d.parts, piece.parts)(), { clamp: c, ...rest } = spot;
      const parts = piece.parts.map(p => p.id === piece.root ? { ...p, parent: id, attach: 'side', side: spot.side, offset: spot.offset } : p);
      return attach(d, { root: id, parts: [{ id, type: 'decoupler-side' }, ...parts] }, { ...rest, offset: c.offset }, mirror);
    }
    const before = overlaps(d);
    const ok = x => x && ![...overlaps(x)].some(k => !before.has(k)) ? x : null;
    const one = attachOne(d, piece, spot);
    if (!one || !mirror) return ok(one);
    const other = twin(d, spot.parent);
    if (!other && spot.attach !== 'side') return ok(one);
    if (!other && spec(find(d, spot.parent)).side) return ok(one); // a lone clamp has one side only
    const both = attachOne(one, mirrored(d, piece), { ...spot, parent: other ? other.id : spot.parent, ...(spot.side && { side: flip(spot.side) }) });
    return ok(both) || ok(one);
  }

  // Pairs of parts whose boxes overlap.
  function overlaps(d) {
    const pos = [...C.layout(d)], out = new Set(), e = 0.02;
    pos.forEach(([a, p], i) => { for (const [b, q] of pos.slice(i + 1))
      if (Math.abs(p.x - q.x) < (p.w + q.w) / 2 - e && Math.abs(p.y - q.y) < (p.h + q.h) / 2 - e) out.add(a < b ? a + '|' + b : b + '|' + a); });
    return out;
  }

  /* ---------- Finding a spot ---------- */

  // Spots for a piece held with its root's centre at (x, y), nearest first.
  function spotsNear(d, piece, x, y, reach) {
    const pos = C.layout(d), type = piece.parts.find(p => p.id === piece.root).type, t = PARTS[type], out = [];
    // For a stacked part, anywhere from the joint (jy) to where its centre would sit counts as
    // close, so tall parts are as easy to place as short ones. Of two such joints the nearer wins.
    const add = (spot, sx, sy, jy = sy) => { const far = Math.hypot(x - sx, y - clamp(y, [Math.min(sy, jy), Math.max(sy, jy)])) + 0.15 * Math.abs(y - jy); if (far <= reach) out.push({ spot, far, x: sx, y: sy }); };
    // Side parts settle on a 0.1 m grid, and stick to either end.
    const settle = (v, range) => { const w = clamp(v, range); return +(Math.abs(w - range[0]) < 0.15 ? range[0] : Math.abs(w - range[1]) < 0.15 ? range[1] : clamp(Math.round(w * 10) / 10, range)).toFixed(4); };
    for (const q of d.parts) {
      const at = pos.get(q.id), s = spec(q);
      if (q.parent == null && t.kind === 'pod' && piece.parts.length === 1) add({ swap: true }, at.x, at.y);
      for (const attach of ['bottom', 'top']) {
        const back = q.attach && q.attach !== attach && q.attach !== 'side';
        if (!back && C.canAttach(type, q.type, attach)) {
          const dir = attach === 'top' ? 1 : -1;
          add({ parent: q.id, attach }, at.x, at.y + dir * (s.h + t.h) / 2, at.y + dir * s.h / 2);
        }
      }
      for (const side of ['left', 'right']) {
        const dir = side === 'left' ? -1 : 1;
        if (C.canAttach(type, q.type, 'side')) {
          if (s.side && (q.side !== side || d.parts.some(p => p.parent === q.id))) continue;
          const offset = settle(y - at.y, C.offsetRange(type, q.type));
          add({ parent: q.id, attach: 'side', side, offset }, at.x + dir * (s.w + t.w) / 2, at.y + offset);
        } else if (isBody(type) && isBody(q.type)) {
          const ring = PARTS['decoupler-side'];
          const c = settle(y - at.y, C.offsetRange('decoupler-side', q.type)), offset = settle(y - at.y - c, C.offsetRange(type, 'decoupler-side'));
          add({ parent: q.id, attach: 'side', side, offset, clamp: { offset: c } }, at.x + dir * ((s.w + t.w) / 2 + ring.w), at.y + c + offset);
        }
      }
    }
    return out.sort((a, b) => a.far - b.far);
  }

  // Where a part goes when it is clicked rather than dragged: by the selected part if it
  // fits there, else the end of the main stack.
  function usualSpots(d, type, selected) {
    const t = PARTS[type], sel = selected && find(d, selected), out = [];
    const child = (id, attach) => d.parts.find(p => p.parent === id && p.attach === attach);
    const end = (p, attach) => { for (let n; (n = child(p.id, attach));) p = n; return p; };
    const root = rootOf(d), stack = [];
    for (let p = root; p; p = child(p.id, 'bottom')) stack.unshift(p);
    if (t.side) {
      // Legs belong on the stage that lands, and ports and thrusters on the one that stays in
      // orbit, so look from the top. Other side parts go low.
      const high = ['leg', 'dock', 'thruster'].includes(t.kind);
      const bodies = [...(sel ? [sel] : []), ...(high ? [...stack].reverse() : stack)].filter(p => C.canAttach(type, p.type, 'side'));
      for (const p of bodies) {
        const [lo, hi] = C.offsetRange(type, p.type), mid = (lo + hi) / 2;
        for (const o of t.kind === 'thruster' ? [hi, lo, mid] : ['decoupler', 'dock'].includes(t.kind) ? [mid, hi, lo] : [lo, mid, hi]) for (const side of ['right', 'left']) out.push({ parent: p.id, attach: 'side', side, offset: +o.toFixed(4) });
      }
      return out;
    }
    if (sel && spec(sel).side && C.canAttach(type, sel.type, 'side') && !child(sel.id, 'side')) out.push({ parent: sel.id, attach: 'side', side: sel.side, offset: 0 });
    // A port looks for a free top first: the nose of a ship is the easiest place to dock with.
    if (t.top == null || t.kind === 'dock') {
      if (sel && sel.attach !== 'bottom') out.push({ parent: end(sel, 'top').id, attach: 'top' });
      out.push({ parent: end(root, 'top').id, attach: 'top' });
      for (const p of d.parts) if (p.attach === 'side' && !spec(p).side) out.push({ parent: end(p, 'top').id, attach: 'top' });
      if (t.top == null) return out;
    }
    if (sel && !spec(sel).side && sel.attach !== 'top') out.push({ parent: sel.id, attach: 'bottom' });
    out.push({ parent: end(root, 'bottom').id, attach: 'bottom' });
    return out;
  }

  /* ---------- Taking off ---------- */

  // Lifts a part and all that hangs from it. Returns { design, piece }, or null for the root.
  function lift(d, id, mirror) {
    const p = find(d, id);
    if (!p || p.parent == null) return null;
    const ids = new Set(C.subtree(d, id)), t = mirror && twin(d, id);
    const parts = copy(d.parts.filter(q => ids.has(q.id)));
    for (const k of ['parent', 'attach', 'side', 'offset']) delete parts.find(q => q.id === id)[k];
    if (t) for (const x of C.subtree(d, t.id)) ids.add(x);
    return { design: { ...d, parts: d.parts.filter(q => !ids.has(q.id)) }, piece: { root: id, parts } };
  }

  // Removes one part and closes the gap. What cannot close the gap goes too.
  function removeOne(d, id, mirror) {
    const p = find(d, id);
    if (!p || p.parent == null) return null;
    const t = mirror && twin(d, id);
    if (t) d = removeOne(d, t.id, false);
    const q = find(d, p.parent), gone = new Set([id]), moved = new Map();
    for (const c of d.parts.filter(c => c.parent === id)) {
      const closes = c.attach === p.attach && c.attach !== 'side' && C.canAttach(c.type, q.type, c.attach);
      if (closes) moved.set(c.id, q.id); else for (const x of C.subtree(d, c.id)) gone.add(x);
    }
    return { ...d, parts: d.parts.filter(x => !gone.has(x.id)).map(x => moved.has(x.id) ? { ...x, parent: q.id } : x) };
  }

  function setFuel(d, id, fuel, mirror) {
    const t = mirror && twin(d, id);
    return { ...d, parts: d.parts.map(p => {
      if (p.id !== id && p !== t) return p;
      const { fuel: _, ...rest } = p;
      return fuel >= 1 ? rest : { ...rest, fuel };
    }) };
  }

  // How many people go up in a part. Every seat taken is the usual, so it is left out.
  function setCrew(d, id, crew, mirror) {
    const t = mirror && twin(d, id);
    return { ...d, parts: d.parts.map(p => {
      if (p.id !== id && p !== t) return p;
      const { crew: _, ...rest } = p, n = Math.max(C.leastCrew(p), Math.min(C.seats(p.type), crew));
      return n === C.seats(p.type) ? rest : { ...rest, crew: n };
    }) };
  }

  /* ---------- Stages ---------- */

  // Brings the stage list in line with the parts. With auto on it is worked out afresh.
  // Otherwise the player's order stays, and new parts join the parts they would usually fire with.
  function restage(d, auto) {
    const usual = C.autoStages(d);
    if (auto) return { ...d, stages: usual };
    const have = new Set(d.parts.filter(C.activates).map(p => p.id));
    const stages = d.stages.map(s => s.filter(id => have.has(id))).filter((s, i) => s.length || !d.stages[i].length);
    const placed = new Set(stages.flat());
    usual.forEach((group, g) => {
      const fresh = group.filter(id => !placed.has(id));
      if (!fresh.length) return;
      const mates = stages.find(s => s.some(id => group.includes(id)));
      if (mates) mates.push(...fresh);
      else {
        const later = new Set(usual.slice(g + 1).flat()), i = stages.findIndex(s => s.some(id => later.has(id)));
        stages.splice(i < 0 ? stages.length : i, 0, fresh);
      }
      fresh.forEach(id => placed.add(id));
    });
    return { ...d, stages };
  }

  const sameStages = (a, b) => JSON.stringify(a.map(s => [...s].sort())) === JSON.stringify(b.map(s => [...s].sort()));
  const isAuto = d => sameStages(d.stages, C.autoStages(d));

  // Moves parts into stage `to`. `to` equal to the number of stages makes a new last one.
  function moveToStage(d, ids, to) {
    const stages = d.stages.map(s => s.filter(id => !ids.includes(id)));
    while (stages.length <= to) stages.push([]);
    stages[to].push(...ids);
    return { ...d, stages: stages.filter((s, i) => s.length || (i < d.stages.length && !d.stages[i].length)) };
  }
  function swapStages(d, i, j) {
    const stages = [...d.stages];
    if (!stages[i] || !stages[j]) return d;
    [stages[i], stages[j]] = [stages[j], stages[i]];
    return { ...d, stages };
  }

  // The form that is saved and shared: no empty stages, and only fields the format knows.
  function tidy(d) {
    return { format: C.FORMAT, version: C.VERSION, name: d.name.trim() || 'New rocket',
      parts: d.parts.map(p => Object.fromEntries(['id', 'type', 'parent', 'attach', 'side', 'offset', 'fuel', 'crew'].filter(k => p[k] != null).map(k => [k, p[k]]))),
      stages: d.stages.filter(s => s.length).map(s => [...s]) };
  }
  function toText(d) {
    const t = tidy(d), rows = a => a.map(x => '    ' + JSON.stringify(x)).join(',\n');
    return `{\n  "format": ${JSON.stringify(t.format)},\n  "version": ${t.version},\n  "name": ${JSON.stringify(t.name)},\n  "parts": [\n${rows(t.parts)}\n  ],\n  "stages": [\n${rows(t.stages)}\n  ]\n}\n`;
  }

  return { blank, pieceOf, twin, attach, overlaps, spotsNear, usualSpots, lift, removeOne, setFuel, setCrew, restage, isAuto, moveToStage, swapStages, tidy, toText, find, rootOf };
})();
if (typeof module !== 'undefined') module.exports = RocketEdit;
