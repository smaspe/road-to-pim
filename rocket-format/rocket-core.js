/* rocket-core.js: part catalogue, design format, layout and stage figures.
 *
 * No DOM and no dependencies, so the builder and the flight simulator can share it.
 * Browser: <script src="rocket-core.js"></script> gives the global RocketCore.
 * Node:    const RocketCore = require('./rocket-core.js')
 *
 * Units are SI everywhere: metres, kilograms, newtons, seconds.
 * Axes: x to the right, y UP. The root pod's centre is (0, 0).
 * The format is described in DESIGN-FORMAT.md.
 */
const RocketCore = (() => {
  'use strict';

  const FORMAT = 'rocket-design';
  const VERSION = 1;
  const G0 = 9.80665; // standard gravity; Isp is defined against it

  /* ---------- Part catalogue ----------
   * kind       pod | chute | nose | tank | engine | decoupler | adapter | fin | leg | dock | thruster | room | maker
   * mass       dry mass, kg. propellant is extra, kg
   * w, h       width and height of the part, m (w is filled in below)
   * top/bottom width of the joint there, m. null or missing means nothing can join there
   * side       true: this part goes on the side of a tank or solid motor
   * grip       side parts: how much of h, from the top, must rest against the parent
   * impact     fastest touchdown it survives, m/s
   * maxTemp    hottest it can get before it breaks off, K
   * Engines    thrust = vacuum thrust N, ispVac / ispSea in s, gimbal = degrees each way
   *            solid = true: burns only its own propellant, and cannot be throttled
   *            ownFuel = true: burns only its own propellant, but can be throttled
   * Chutes     dragArea = Cd x A when open, m2. A port can have one too
   * Ports      kind dock. The outer face takes nothing but a decoupler, and any two ports fit each other in space
   * Thrusters  push = N, in any direction. They burn liquid fuel from their own section
   * Fins       area = m2 of one fin
   * Seats      crew on a pod, beds in a room. How many go up is set on the part of a design, see crewOf
   * Makers     makes = kg of liquid fuel a second, standing on the ground, while people are at the base
   */
  const PARTS = {
    'pod-s':     { name: 'Thimble pod',   kind: 'pod', mass: 800,  h: 1.0, top: 0.6, bottom: 1.2, crew: 1, impact: 14, maxTemp: 2100, about: 'One seat and a round window.' },
    'pod-m':     { name: 'Kettle pod',    kind: 'pod', mass: 2600, h: 1.7, top: 1.2, bottom: 2.4, crew: 3, impact: 14, maxTemp: 2100, about: 'Room for three.' },
    'probe':     { name: 'Pebble probe',  kind: 'pod', mass: 120,  h: 0.5, top: 1.2, bottom: 1.2, crew: 0, impact: 12, maxTemp: 2100, about: 'Flies itself. No seats.' },

    'chute-s':   { name: 'Thistle chute', kind: 'chute', mass: 90,  h: 0.4, top: null, bottom: 0.6, dragArea: 450, impact: 10, maxTemp: 2100,  about: 'Lands about 1 t gently.' },
    'chute-m':   { name: 'Dandelion chute', kind: 'chute', mass: 260, h: 0.7, top: null, bottom: 1.2, dragArea: 1400, impact: 10, maxTemp: 2100, about: 'Lands about 3 t gently.' },
    'chute-side': { name: 'Sycamore chute', kind: 'chute', mass: 120, h: 0.8, w: 0.4, side: true, grip: 0.8, dragArea: 600, impact: 10, maxTemp: 1600, about: 'Packed on the side of a tank. Best in pairs.' },

    'tank-s1':   { name: 'Pint tank',     kind: 'tank', mass: 125,  propellant: 1000,  h: 0.6, top: 1.2, bottom: 1.2, impact: 7, maxTemp: 1200, about: 'A top-up for small stages.' },
    'tank-s2':   { name: 'Quart tank',    kind: 'tank', mass: 240,  propellant: 2000,  h: 1.1, top: 1.2, bottom: 1.2, impact: 7, maxTemp: 1200, about: 'The everyday small tank.' },
    'tank-s4':   { name: 'Gallon tank',   kind: 'tank', mass: 450,  propellant: 4000,  h: 2.0, top: 1.2, bottom: 1.2, impact: 7, maxTemp: 1200, about: 'The longest small tank.' },
    'tank-m1':   { name: 'Barrel tank',   kind: 'tank', mass: 900,  propellant: 8000,  h: 1.2, top: 2.4, bottom: 2.4, impact: 7, maxTemp: 1200, about: 'Wide and short.' },
    'tank-m2':   { name: 'Silo tank',     kind: 'tank', mass: 1700, propellant: 16000, h: 2.2, top: 2.4, bottom: 2.4, impact: 7, maxTemp: 1200, about: 'The big one.' },

    'engine-s-vac': { name: 'Ember engine',   kind: 'engine', mass: 320,  h: 0.9, top: 1.2, bottom: 1.2, thrust: 45000,   ispVac: 345, ispSea: 120, impact: 8, maxTemp: 1450, gimbal: 3, about: 'Frugal, but only high up.' },
    'engine-s':     { name: 'Hearth engine',  kind: 'engine', mass: 950,  h: 0.75, top: 1.2, bottom: 1.2, thrust: 230000,  ispVac: 310, ispSea: 275, impact: 8, maxTemp: 1450, gimbal: 4, about: 'Lifts small rockets off the pad.' },
    'engine-m-vac': { name: 'Beacon engine',  kind: 'engine', mass: 1500, h: 1.5, top: 2.4, bottom: 2.4, thrust: 240000,  ispVac: 350, ispSea: 140, impact: 8, maxTemp: 1450, gimbal: 3, about: 'Wide bell for heavy upper stages.' },
    'engine-m':     { name: 'Furnace engine', kind: 'engine', mass: 4400, h: 1.25, top: 2.4, bottom: 2.4, thrust: 1250000, ispVac: 312, ispSea: 282, impact: 8, maxTemp: 1450, gimbal: 4, about: 'Lifts big rockets off the pad.' },
    'engine-s-atom': { name: 'Kiln engine', kind: 'engine', mass: 2200, h: 1.4, top: 1.2, bottom: 1.2, thrust: 90000, ispVac: 800, ispSea: 180, impact: 8, maxTemp: 1450, gimbal: 2, about: 'Atomic. Heavy, but goes far on ordinary fuel.' },
    'engine-s-ion':  { name: 'Glimmer engine', kind: 'engine', ownFuel: true, mass: 350, propellant: 250, h: 0.7, top: 1.2, bottom: 1.2, thrust: 12000, ispVac: 2400, ispSea: 100, impact: 8, maxTemp: 1300, gimbal: 1, about: 'Weak and very frugal. Space only, on its own gas.' },

    'solid-s':      { name: 'Bonfire booster', kind: 'engine', solid: true, mass: 620, propellant: 3800, h: 2.6, top: 1.2, bottom: 1.2, thrust: 210000, ispVac: 250, ispSea: 225, impact: 7, maxTemp: 1450, gimbal: 0, about: 'Solid fuel. Cannot be throttled or stopped.' },

    'decoupler-s': { name: 'Snap ring',   kind: 'decoupler', mass: 50,  h: 0.25, top: 1.2, bottom: 1.2, impact: 8, maxTemp: 1300, about: 'Lets go of everything below it.' },
    'decoupler-m': { name: 'Wide ring',   kind: 'decoupler', mass: 180, h: 0.35, top: 2.4, bottom: 2.4, impact: 8, maxTemp: 1300, about: 'Lets go of everything below it.' },
    'decoupler-side': { name: 'Side clamp', kind: 'decoupler', mass: 60, h: 0.5, w: 0.3, side: true, grip: 0.5, impact: 8, maxTemp: 1300, about: 'Holds a booster on a tank, then lets it go.' },
    'nose-s':      { name: 'Acorn nose',  kind: 'nose', mass: 40, h: 0.8, top: null, bottom: 1.2, impact: 8, maxTemp: 1600, about: 'A smooth tip for boosters.' },
    'adapter':     { name: 'Shoulder',    kind: 'adapter',   mass: 160, h: 0.7,  top: 1.2, bottom: 2.4, impact: 8, maxTemp: 1300, about: 'Joins small parts to wide ones.' },

    'dock-s':      { name: 'Handshake port', kind: 'dock', mass: 60, h: 0.3, top: 1.2, bottom: 1.2, impact: 8, maxTemp: 1300, about: 'Joins ships in orbit. Fits every other port.' },
    'dock-chute':  { name: 'Canopy port', kind: 'dock', mass: 220, h: 0.5, top: null, bottom: 0.6, dragArea: 700, impact: 14, maxTemp: 2100, about: 'A port with a parachute packed round it.' },
    'dock-side':   { name: 'Side port', kind: 'dock', mass: 80, h: 0.6, w: 0.4, side: true, grip: 0.6, impact: 8, maxTemp: 1300, about: 'A port on the side of a tank, for stations.' },
    'puffer':      { name: 'RCS thruster', kind: 'thruster', mass: 30, h: 0.3, w: 0.2, side: true, grip: 0.3, push: 800, impact: 8, maxTemp: 1450, about: 'Moves the ship any way in space without turning it. Burns fuel from its stage’s tanks. Works in pairs.' },

    'room':        { name: 'Burrow room', kind: 'room', mass: 1500, h: 1.5, top: 1.2, bottom: 2.4, beds: 4, impact: 8, maxTemp: 1300, about: 'Up to four people live here and look after a base.' },
    'maker':       { name: 'Brewer', kind: 'maker', mass: 900, h: 1.0, top: 1.2, bottom: 1.2, makes: 2, impact: 8, maxTemp: 1300, about: 'Makes fuel on the ground for ships parked nearby. Needs people at the base.' },

    'fin-s':     { name: 'Minnow fin',    kind: 'fin', mass: 25, h: 0.6, w: 0.6, side: true, grip: 0.6, area: 0.35, impact: 10, maxTemp: 1450, about: 'Keeps small rockets pointing forwards.' },
    'fin-m':     { name: 'Marlin fin',    kind: 'fin', mass: 90, h: 1.2, w: 1.2, side: true, grip: 1.2, area: 1.4, impact: 10, maxTemp: 1450, about: 'Keeps big rockets pointing forwards.' },
    'leg-s':     { name: 'Heron leg',     kind: 'leg', mass: 40,  h: 1.5, w: 0.9, side: true, grip: 0.5, impact: 12, maxTemp: 1400, about: 'Reaches below a small engine.' },
    'leg-m':     { name: 'Stork leg',     kind: 'leg', mass: 150, h: 2.4, w: 1.6, side: true, grip: 0.8, impact: 12, maxTemp: 1400, about: 'Reaches below a wide engine.' }
  };
  for (const s of Object.values(PARTS)) s.w ??= Math.max(s.top || 0, s.bottom || 0);

  const ACTIVATES = { engine: 1, decoupler: 1, chute: 1 };
  const spec = p => PARTS[p.type];
  const activates = p => !!ACTIVATES[spec(p).kind] || !!spec(p).dragArea;
  const seats = type => PARTS[type].crew || PARTS[type].beds || 0;
  const leastCrew = p => (p.parent == null && spec(p).crew ? 1 : 0); // somebody has to fly it
  const crewOf = p => p.crew ?? seats(p.type); // how many go up in this part
  const byId = d => new Map(d.parts.map(p => [p.id, p]));

  /* ---------- What can join what ---------- */

  // Can a part of childType hang on parentType at this joint?
  function canAttach(childType, parentType, attach) {
    const c = PARTS[childType], q = PARTS[parentType];
    if (!c || !q) return false;
    const body = s => s.kind === 'tank' || !!s.solid; // has a straight wall
    if (attach === 'side') return c.side ? body(q) && c.grip <= q.h : q.side && q.kind === 'decoupler' && body(c);
    if (c.side || q.side) return false;
    // A port's outer face stays clear, except for a decoupler that frees it later.
    if (q.kind === 'dock' && c.kind !== 'decoupler') return false;
    if (c.kind === 'dock' && (q.kind === 'decoupler' || q.kind === 'engine')) return false;
    if (attach === 'bottom') return q.bottom != null && c.top != null;
    // An engine on top would fire into the parts below it.
    if (attach === 'top') return q.top != null && c.bottom != null && c.kind !== 'engine';
    return false;
  }

  // Lowest and highest offset for a side joint, m. See "offset" in DESIGN-FORMAT.md.
  function offsetRange(childType, parentType) {
    const c = PARTS[childType], q = PARTS[parentType];
    if (!c.side) return [-(c.h - q.h) / 2, (c.h - q.h) / 2]; // a booster on a side clamp
    return [c.grip - (q.h + c.h) / 2, (q.h - c.h) / 2];
  }

  /* ---------- Checking a design ---------- */

  // Returns a list of problems in plain words. An empty list means the design is valid.
  function validate(d) {
    if (!d || typeof d !== 'object' || Array.isArray(d)) return ['This is not a rocket design.'];
    if (d.format !== FORMAT) return [`"format" must be "${FORMAT}".`];
    if (d.version !== VERSION) return [`This design is format version ${d.version}. Only version ${VERSION} can be read.`];
    const out = [];
    if (typeof d.name !== 'string') out.push('"name" must be text.');
    if (!Array.isArray(d.parts) || !d.parts.length) return [...out, '"parts" must list at least one part.'];
    if (!Array.isArray(d.stages) || d.stages.some(s => !Array.isArray(s))) return [...out, '"stages" must be a list of lists of part ids.'];

    const ids = new Map();
    for (const p of d.parts) {
      if (!p || typeof p !== 'object' || typeof p.id !== 'string' || !p.id) return [...out, 'Every part needs an "id".'];
      if (ids.has(p.id)) return [...out, `Two parts share the id "${p.id}".`];
      if (!Object.hasOwn(PARTS, p.type)) return [...out, `Part "${p.id}" has the unknown type "${p.type}".`];
      ids.set(p.id, p);
    }
    const roots = d.parts.filter(p => p.parent == null);
    if (roots.length !== 1) out.push(`There must be exactly one part with no parent, but there are ${roots.length}.`);
    else if (spec(roots[0]).kind !== 'pod') out.push('The part with no parent must be a pod.');

    const used = new Set();
    for (const p of d.parts) {
      if (p.fuel !== undefined && !(spec(p).propellant && typeof p.fuel === 'number' && p.fuel >= 0 && p.fuel <= 1))
        out.push(`"fuel" on "${p.id}" must be a number from 0 to 1, on a part that holds fuel.`);
      if (p.crew !== undefined && !(seats(p.type) && Number.isInteger(p.crew) && p.crew >= leastCrew(p) && p.crew <= seats(p.type)))
        out.push(`"crew" on "${p.id}" must be a whole number from ${leastCrew(p)} to ${seats(p.type)}, on a part with seats.`);
      if (p.parent == null) continue;
      const q = ids.get(p.parent);
      if (!q) { out.push(`Part "${p.id}" hangs on "${p.parent}", which is not in the design.`); continue; }
      if (!canAttach(p.type, q.type, p.attach)) { out.push(`"${p.id}" (${spec(p).name}) cannot join the ${p.attach} of "${q.id}" (${spec(q).name}).`); continue; }
      if (p.attach === 'side') {
        if (p.side !== 'left' && p.side !== 'right') out.push(`"side" on "${p.id}" must be "left" or "right".`);
        const [lo, hi] = offsetRange(p.type, q.type);
        if (!(p.offset >= lo - 1e-6 && p.offset <= hi + 1e-6)) out.push(`"offset" on "${p.id}" puts it off the end of "${q.id}".`);
      } else {
        if (p.side !== undefined || p.offset !== undefined) out.push(`"side" and "offset" on "${p.id}" only go with "attach": "side".`);
        // A part's own top joint is taken by its parent when it hangs below, and the other way round.
        const back = q.parent != null && ((q.attach === 'bottom' && p.attach === 'top') || (q.attach === 'top' && p.attach === 'bottom'));
        const key = q.id + '|' + p.attach;
        if (back || used.has(key)) out.push(`The ${p.attach} of "${q.id}" is already taken.`);
        used.add(key);
      }
      if (p.attach === 'side' && spec(q).kind === 'decoupler') {
        if (used.has(q.id)) out.push(`"${q.id}" already holds a booster.`);
        if (p.side !== q.side) out.push(`"${p.id}" must be on the same side as "${q.id}".`);
        used.add(q.id);
      }
      for (let a = q, n = 0; a; a = ids.get(a.parent)) if (a === p || ++n > d.parts.length) { out.push(`"${p.id}" hangs on itself.`); break; }
    }

    const staged = new Set();
    for (const id of d.stages.flat()) {
      const p = ids.get(id);
      if (!p) out.push(`A stage names "${id}", which is not in the design.`);
      else if (!activates(p)) out.push(`"${id}" is in a stage, but a ${spec(p).kind} has nothing to switch on.`);
      else if (staged.has(id)) out.push(`"${id}" is in the stage list twice.`);
      staged.add(id);
    }
    for (const p of d.parts) if (activates(p) && !staged.has(p.id)) out.push(`"${p.id}" (${spec(p).name}) is not in any stage.`);
    return out;
  }

  /* ---------- Layout ---------- */

  // Map of id -> {x, y, w, h}: centre and size in metres, y up, root at (0, 0).
  function layout(d) {
    const pos = new Map(), kids = childMap(d);
    const root = d.parts.find(p => p.parent == null);
    const walk = p => {
      const s = spec(p), here = pos.get(p.id);
      for (const c of kids.get(p.id) || []) {
        const t = spec(c);
        if (c.attach === 'side') {
          const dir = c.side === 'left' ? -1 : 1;
          pos.set(c.id, { x: here.x + dir * (s.w + t.w) / 2, y: here.y + c.offset, w: t.w, h: t.h });
        } else {
          const dir = c.attach === 'bottom' ? -1 : 1;
          pos.set(c.id, { x: here.x, y: here.y + dir * (s.h + t.h) / 2, w: t.w, h: t.h });
        }
        walk(c);
      }
    };
    const s = spec(root);
    pos.set(root.id, { x: 0, y: 0, w: s.w, h: s.h });
    walk(root);
    return pos;
  }

  function childMap(d) {
    const m = new Map();
    for (const p of d.parts) if (p.parent != null) m.has(p.parent) ? m.get(p.parent).push(p) : m.set(p.parent, [p]);
    return m;
  }

  // Ids of a part and everything that hangs from it. This is what a decoupler drops.
  function subtree(d, id) {
    const kids = childMap(d), out = [];
    const walk = i => { out.push(i); for (const c of kids.get(i) || []) walk(c.id); };
    walk(id);
    return out;
  }

  // Map of id -> section id. A section is a set of parts not split by a decoupler.
  // Liquid engines burn from the tanks in their own section only.
  // A decoupler belongs to the section it carries away.
  function sections(d) {
    const kids = childMap(d), out = new Map();
    const walk = (p, sec) => {
      const mine = spec(p).kind === 'decoupler' ? p.id : sec;
      out.set(p.id, mine);
      for (const c of kids.get(p.id) || []) walk(c, mine);
    };
    const root = d.parts.find(p => p.parent == null);
    walk(root, root.id);
    return out;
  }

  /* ---------- Stage order ---------- */

  // The usual order. Each core section lights together with the boosters clamped to it,
  // spent boosters drop next, then the core section drops as the one above lights.
  // Parachutes open last, except those on a core section that will be dropped: they open just before that.
  function autoStages(d) {
    const ids = byId(d);
    const count = (p, test) => { let n = 0; for (; p; p = ids.get(p.parent)) if (spec(p).kind === 'decoupler' && test(spec(p))) n++; return n; };
    const rank = p => count(p, s => !s.side), clamps = p => count(p, s => s.side);
    const pick = test => d.parts.filter(test).map(p => p.id), out = [];
    const is = (p, kind) => spec(p).kind === kind;
    const deepest = Math.max(...d.parts.map(clamps));
    for (let k = Math.max(...d.parts.map(rank)); k >= 0; k--) {
      out.push(pick(p => (is(p, 'decoupler') && !spec(p).side && rank(p) === k + 1) || (is(p, 'engine') && rank(p) === k)));
      for (let c = deepest; c > 0; c--) out.push(pick(p => is(p, 'decoupler') && spec(p).side && rank(p) === k && clamps(p) === c));
      if (k) out.push(pick(p => spec(p).dragArea && rank(p) === k && !clamps(p)));
    }
    out.push(pick(p => spec(p).dragArea && (!rank(p) || clamps(p))));
    return out.filter(s => s.length);
  }

  /* ---------- Figures ---------- */

  const fuelOf = p => (spec(p).propellant || 0) * (p.fuel ?? 1);
  const massOf = p => spec(p).mass + fuelOf(p);

  // Where propellant is shared: solid motors and ownFuel engines keep their own, tanks share with their section.
  const pools = d => { const sec = sections(d); return new Map(d.parts.map(p => [p.id, spec(p).solid || spec(p).ownFuel ? 'own ' + p.id : sec.get(p.id)])); };

  // Engine numbers at an air pressure from 0 (vacuum) to 1 (sea level).
  // Propellant flow is constant; Isp, and so thrust, falls as pressure rises.
  function engineAt(type, pressure) {
    const s = PARTS[type], isp = s.ispVac + (s.ispSea - s.ispVac) * pressure;
    const flow = s.thrust / (s.ispVac * G0);
    return { isp, flow, thrust: flow * isp * G0 };
  }

  /* Walks through the stages and burns each one with the rocket equation.
   * A stage ends when its burning engines run dry, or earlier, when everything
   * the next stage would drop has run dry.
   * Returns one entry per stage:
   *   massStart, massEnd   kg, after this stage's decouplers fire / after its burn
   *   dropped              kg shed by this stage's decouplers
   *   deltaV m/s, burnTime s, thrust N and twr at ignition, twrEnd at burnout, isp s
   */
  function stageFigures(d, { pressure = 0, gravity = G0 } = {}) {
    const ids = byId(d), sec = pools(d);
    const on = new Set(ids.keys()), lit = new Set();
    const fuel = new Map(d.parts.map(p => [p.id, fuelOf(p)]));
    const mass = () => { let m = 0; for (const id of on) m += spec(ids.get(id)).mass + fuel.get(id); return m; };
    const tanks = e => [...on].filter(id => sec.get(id) === sec.get(e) && fuel.get(id) > 1e-9);
    const drops = stage => (stage || []).filter(id => spec(ids.get(id)).kind === 'decoupler' && on.has(id)).flatMap(id => subtree(d, id));

    return d.stages.map((stage, i) => {
      const before = mass();
      for (const id of drops(stage)) { on.delete(id); lit.delete(id); }
      for (const id of stage) if (on.has(id) && spec(ids.get(id)).kind === 'engine') lit.add(id);
      const massStart = mass(), next = new Set(drops(d.stages[i + 1]));
      let deltaV = 0, burnTime = 0, twr = 0, thrust = 0, isp = 0, twrEnd = 0, first = true;

      for (;;) {
        const burning = [...lit].filter(e => tanks(e).length);
        if (!burning.length) break;
        const leaving = [...lit].filter(e => next.has(e));
        if (leaving.length && !leaving.some(e => burning.includes(e))) break;

        let F = 0, flow = 0; const bySec = new Map();
        for (const e of burning) {
          const a = engineAt(ids.get(e).type, pressure), s = sec.get(e);
          F += a.thrust; flow += a.flow; bySec.set(s, (bySec.get(s) || 0) + a.flow);
        }
        // Burn until the first pool of fuel runs dry.
        const have = s => [...on].reduce((t, id) => t + (sec.get(id) === s ? fuel.get(id) : 0), 0);
        const dt = Math.min(...[...bySec].map(([s, f]) => have(s) / f));
        const m0 = mass();
        if (first) { twr = F / (m0 * gravity); thrust = F; isp = F / (flow * G0); first = false; }
        for (const [s, f] of bySec) {
          const total = have(s), left = Math.max(0, 1 - f * dt / total);
          for (const id of on) if (sec.get(id) === s) fuel.set(id, left < 1e-9 ? 0 : fuel.get(id) * left);
        }
        const m1 = mass();
        deltaV += (F / flow) * Math.log(m0 / m1);
        burnTime += dt;
        twrEnd = F / (m1 * gravity);
      }
      return { massStart, massEnd: mass(), dropped: before - massStart, deltaV, burnTime, thrust, isp, twr, twrEnd };
    });
  }

  // Things worth telling the player. None of these make a design invalid.
  function advice(d, opts) {
    const out = [], ids = byId(d), sec = pools(d), kids = childMap(d);
    const engines = d.parts.filter(p => spec(p).kind === 'engine');
    const gone = new Set();
    const fuelled = new Set(d.parts.filter(p => fuelOf(p) > 0).map(p => sec.get(p.id)));
    if (!engines.length) return ['Add a tank, then an engine under it, to get moving.']; // the rest can wait
    // Fuel beside a port is there for other ships to take.
    const drawn = new Set(d.parts.filter(p => ['engine', 'dock'].includes(spec(p).kind)).map(p => sec.get(p.id)));
    const idle = d.parts.filter(p => fuelOf(p) > 0 && !drawn.has(sec.get(p.id))).length;
    if (engines.length && idle) out.push(`${idle === 1 ? 'One tank has' : idle + ' tanks have'} no engine to feed. Fuel does not cross a decoupler.`);
    d.stages.forEach((stage, i) => {
      for (const id of stage) if (spec(ids.get(id)).kind === 'decoupler') for (const x of subtree(d, id)) gone.add(x);
      for (const id of stage) {
        const p = ids.get(id), n = spec(p).name, kind = spec(p).kind;
        if (kind === 'engine' && gone.has(id)) out.push(`${n} is dropped before it can fire. Move it to an earlier stage.`);
        else if (kind === 'engine' && !fuelled.has(sec.get(id))) out.push(`${n} has no fuel in its section.`);
        else if (kind === 'engine' && (kids.get(id) || []).some(c => c.attach === 'bottom' && !gone.has(c.id))) out.push(`${n} fires in stage ${i + 1} into the parts still below it.`);
        else if (spec(p).dragArea && gone.has(id)) out.push(`${n} is dropped before it can open.`);
      }
    });
    const f = stageFigures(d, { ...opts, pressure: 1 }).find(s => s.thrust > 0);
    if (f && f.twr < 1) out.push(`Too heavy to leave the ground: thrust is only ${f.twr.toFixed(2)} times its weight.`);
    else if (f && f.twr < 1.2) out.push('Liftoff will be slow. Aim for a thrust-to-weight ratio of 1.2 or more.');
    const root = d.parts.find(p => p.parent == null);
    if (spec(root).crew && !d.parts.some(p => spec(p).dragArea)) out.push('There is no parachute, so the crew cannot land.');
    // Legs and what they stand under land together when they share a section.
    const at = layout(d), low = p => at.get(p.id).y - spec(p).h / 2, all = sections(d);
    for (const leg of d.parts.filter(p => spec(p).kind === 'leg')) {
      const deep = d.parts.find(p => spec(p).kind !== 'leg' && all.get(p.id) === all.get(leg.id) && low(p) < low(leg) - 0.01);
      if (deep) out.push(`${spec(leg).name}s do not reach below the ${spec(deep).name}. Move them down or use longer ones.`);
    }
    const thrusters = d.parts.filter(p => spec(p).kind === 'thruster');
    if (thrusters.some(p => !fuelled.has(sec.get(p.id)))) out.push('An RCS thruster has no liquid fuel in its section.');
    else if (!thrusters.length && d.parts.some(p => spec(p).kind === 'dock')) out.push('Add a pair of RCS thrusters. Docking without them is hard.');
    return [...new Set(out)];
  }

  /* ---------- Art ----------
   * Flat shapes in metres, y up, centred on the part. Each is {d, fill}, where d is an
   * SVG path that also works with canvas: ctx.fill(new Path2D(shape.d)).
   * fill is a key of COLOURS. Side parts are drawn for the right-hand side, with the
   * parent at their left edge. Mirror them for the left: scale(-1, 1).
   */
  const COLOURS = { hull: '#fbf6ea', shade: '#d9cfbd', red: '#e2492f', redShade: '#b63420', ink: '#26323d', steel: '#7d8a94', steelShade: '#5a6771', glass: '#7fd0dc', gold: '#f2b632', goldShade: '#c98d17' };
  const r = n => +n.toFixed(3);
  const poly = pts => 'M' + pts.map(p => p.map(r).join(' ')).join('L') + 'Z';
  // Four-sided slab: widths wt at yt, wb at yb. The shade plane covers its right-hand part.
  const slab = (wt, yt, wb, yb) => poly([[-wt / 2, yt], [wt / 2, yt], [wb / 2, yb], [-wb / 2, yb]]);
  const side = (wt, yt, wb, yb, k = 0.24) => poly([[wt * k, yt], [wt / 2, yt], [wb / 2, yb], [wb * k, yb]]);
  const disc = (x, y, q) => `M${r(x - q)} ${r(y)}A${r(q)} ${r(q)} 0 1 0 ${r(x + q)} ${r(y)}A${r(q)} ${r(q)} 0 1 0 ${r(x - q)} ${r(y)}Z`;

  function art(type) {
    const s = PARTS[type], H = s.h / 2, out = [];
    const put = (fill, d) => out.push({ d, fill });
    const box = (a, b, ...g) => { put(a, slab(...g)); put(b, side(...g)); };
    if (s.kind === 'pod' && s.crew === 0) {
      box('steel', 'steelShade', s.top, H, s.bottom, -H);
      box('gold', 'goldShade', s.top * 0.84, H * 0.6, s.top * 0.84, -H * 0.6);
      put('ink', disc(0, 0, H * 0.4));
    } else if (s.kind === 'pod') {
      const y = -H + s.h * 0.14, w = s.bottom;
      const curve = (x0, x1) => `M${r(x0 * s.top)} ${r(H)}L${r(x1 * s.top)} ${r(H)}Q${r(x1 * w * 0.92)} ${r(H * 0.35)} ${r(x1 * w)} ${r(y)}L${r(x0 * w)} ${r(y)}Q${r(x0 * w * 0.92)} ${r(H * 0.35)} ${r(x0 * s.top)} ${r(H)}Z`;
      put('hull', curve(-0.5, 0.5)); put('shade', curve(0.24, 0.5));
      box('ink', 'ink', w, y, w * 0.94, -H);
      const holes = s.crew > 1 ? [-0.24, 0.1] : [-0.06];
      for (const x of holes) { put('red', disc(x * w, -H * 0.08, s.h * 0.17)); put('glass', disc(x * w, -H * 0.08, s.h * 0.115)); }
    } else if (s.kind === 'chute' && s.side) {
      const x = -s.w / 2, e = s.w / 2;
      put('red', poly([[x, H], [e * 0.4, H * 0.8], [e, H * 0.4], [e, -H * 0.6], [x, -H]]));
      put('hull', poly([[x, H * 0.3], [e, H * 0.2], [e, -H * 0.2], [x, -H * 0.3]]));
      put('steel', poly([[x, H], [x + 0.08, H * 0.95], [x + 0.08, -H * 0.92], [x, -H]]));
    } else if (s.kind === 'chute') {
      const w = s.bottom, b = -H + s.h * 0.3;
      const dome = (x0, x1) => `M${r(x0 * w)} ${r(b)}Q${r(x0 * w)} ${r(H)} 0 ${r(H)}Q${r(x1 * w)} ${r(H)} ${r(x1 * w)} ${r(b)}Z`;
      put('red', dome(-0.5, 0.5));
      put('hull', dome(-0.2, 0.2));
      box('steel', 'steelShade', w, b, w, -H);
    } else if (s.kind === 'tank') {
      const band = Math.min(0.32, s.h * 0.16);
      box('hull', 'shade', s.top, H, s.bottom, -H);
      box('red', 'redShade', s.top, H - 0.1, s.top, H - 0.1 - band);
      box('ink', 'ink', s.top, -H + 0.09, s.top, -H);
      if (s.propellant >= 4000) box('red', 'redShade', s.top, -H + 0.1 + band, s.top, -H + 0.1);
    } else if (s.solid) {
      const b = -H + s.h * 0.14;
      box('hull', 'shade', s.top, H, s.top, b);
      box('ink', 'ink', s.top, H, s.top, H - 0.12);
      for (const y of [0.5, 0, -0.5]) box('gold', 'goldShade', s.top, H * y + 0.13, s.top, H * y - 0.13);
      box('steel', 'steelShade', s.top * 0.4, b, s.top * 0.74, -H);
    } else if (s.kind === 'nose') {
      const w = s.bottom, tip = (x0, x1) => `M${r(x0 * w)} ${r(-H)}Q${r(x0 * w)} ${r(H * 0.4)} 0 ${r(H)}Q${r(x1 * w)} ${r(H * 0.4)} ${r(x1 * w)} ${r(-H)}Z`;
      put('red', tip(-0.5, 0.5)); put('redShade', `M${r(0.24 * w)} ${r(-H)}Q${r(0.24 * w)} ${r(H * 0.4)} 0 ${r(H)}Q${r(0.5 * w)} ${r(H * 0.4)} ${r(0.5 * w)} ${r(-H)}Z`);
    } else if (s.kind === 'decoupler' && s.side) {
      const w = s.w / 2;
      put('gold', poly([[-w, H], [w, H * 0.8], [w, -H * 0.8], [-w, -H]]));
      put('ink', slab(s.w, H * 0.3, s.w, H * 0.1)); put('ink', slab(s.w, -H * 0.1, s.w, -H * 0.3));
    } else if (s.kind === 'leg') {
      const x = -s.w / 2, e = s.w / 2, t = s.w * 0.14;
      put('steel', poly([[x, H], [x + t, H], [e - t * 0.6, -H + t], [e - t * 1.9, -H + t]]));
      put('steelShade', poly([[x, H - s.grip], [x, H - s.grip + t], [x + s.w * 0.52, -H * 0.12], [x + s.w * 0.46, -H * 0.12 - t]]));
      put('ink', slab(t * 1.6, H, t * 1.6, H - s.grip).replace(/-?[\d.]+(?= )/g, v => r(+v + x + t * 0.8)));
      put('ink', poly([[e - t * 3, -H + t], [e, -H + t], [e, -H], [e - t * 3, -H]]));
    } else if (s.ownFuel) {
      const w = s.top;
      box('steel', 'steelShade', w, H, w, H * 0.4);
      box('hull', 'shade', w * 0.8, H * 0.4, w * 0.8, -H * 0.5);
      box('ink', 'ink', w * 0.92, -H * 0.5, w * 0.92, -H);
      for (const k of [-0.3, 0, 0.3]) put('glass', slab(w * 0.2, -H * 0.62, w * 0.2, -H * 0.88).replace(/-?[\d.]+(?= )/g, v => r(+v + k * w)));
    } else if (s.kind === 'engine') {
      const vac = s.ispSea < 200, w = s.top, neck = H - s.h * 0.42, bell = w * (vac ? 0.88 : 0.66);
      box('steel', 'steelShade', w, H, w * 0.8, H - s.h * 0.2);
      box('ink', 'ink', w * 0.46, H - s.h * 0.2, w * 0.3, neck);
      const cup = (x0, x1) => `M${r(x0 * w * 0.3)} ${r(neck)}L${r(x1 * w * 0.3)} ${r(neck)}Q${r(x1 * bell * 0.95)} ${r(neck - s.h * 0.2)} ${r(x1 * bell)} ${r(-H)}L${r(x0 * bell)} ${r(-H)}Q${r(x0 * bell * 0.95)} ${r(neck - s.h * 0.2)} ${r(x0 * w * 0.3)} ${r(neck)}Z`;
      put(vac ? 'gold' : 'steel', cup(-0.5, 0.5)); put(vac ? 'goldShade' : 'steelShade', cup(0.24, 0.5));
      put('ink', slab(bell * 0.99, -H + s.h * 0.05, bell, -H));
    } else if (s.kind === 'decoupler') {
      box('gold', 'goldShade', s.top, H, s.bottom, -H);
      const n = 5, w = s.top / n;
      for (let i = 0; i < n; i++) { const x = -s.top / 2 + i * w; put('ink', poly([[x + w * 0.1, -H * 0.7], [x + w * 0.45, -H * 0.7], [x + w * 0.9, H * 0.7], [x + w * 0.55, H * 0.7]])); }
    } else if (s.kind === 'adapter') {
      box('hull', 'shade', s.top, H, s.bottom, -H);
      box('ink', 'ink', s.bottom * 0.96, -H + 0.09, s.bottom, -H);
    } else if (s.kind === 'dock' && s.side) {
      const x = -s.w / 2, e = s.w / 2;
      put('steelShade', poly([[x, H * 0.7], [e - 0.12, H], [e - 0.12, -H], [x, -H * 0.7]]));
      put('gold', poly([[e - 0.12, H], [e, H * 0.8], [e, -H * 0.8], [e - 0.12, -H]]));
    } else if (s.kind === 'dock') {
      const w = s.top || s.bottom;
      if (s.dragArea) { box('red', 'redShade', w * 0.9, H - 0.1, w, -H); put('hull', slab(w * 0.3, H - 0.1, w * 0.34, -H)); }
      else box('steel', 'steelShade', w * 0.8, H - 0.1, w, -H);
      put('gold', slab(w * 0.8, H, w, H - 0.1));
    } else if (s.kind === 'room') {
      box('hull', 'shade', s.bottom, H * 0.2, s.bottom, -H);
      box('red', 'redShade', s.top, H, s.bottom, H * 0.2);
      put('ink', slab(s.bottom * 0.2, H * 0.1, s.bottom * 0.2, -H));
      for (const x of [-0.32, 0.32]) { put('ink', disc(x * s.bottom, -H * 0.4, 0.26)); put('gold', disc(x * s.bottom, -H * 0.4, 0.18)); }
    } else if (s.kind === 'maker') {
      box('steel', 'steelShade', s.top, H, s.bottom, -H);
      put('goldShade', slab(s.top * 0.3, H * 0.4, s.top * 0.4, -H * 0.8).replace(/-?[\d.]+(?= )/g, v => r(+v - s.top * 0.22)));
      put('hull', disc(s.top * 0.24, -H * 0.1, 0.17)); put('red', disc(s.top * 0.24, -H * 0.1, 0.07));
    } else if (s.kind === 'thruster') {
      const x = -s.w / 2, e = s.w / 2;
      put('steel', poly([[x, H * 0.5], [e * 0.2, H * 0.5], [e * 0.2, -H * 0.5], [x, -H * 0.5]]));
      put('ink', poly([[x + 0.02, H], [e * 0.4, H], [0, H * 0.4], [0, -H * 0.4], [e * 0.4, -H], [x + 0.02, -H], [x + 0.06, -H * 0.4], [x + 0.06, H * 0.4]]));
      put('ink', poly([[0, H * 0.2], [e, H * 0.6], [e, -H * 0.6], [0, -H * 0.2]]));
    } else if (s.kind === 'fin') {
      const x = -s.w / 2, e = s.w / 2;
      put('red', poly([[x, H], [e, -H * 0.15], [e, -H], [x, -H * 0.6]]));
      put('redShade', poly([[x + s.w * 0.72, -H * 0.15 + H * 0.32], [e, -H * 0.15], [e, -H], [x + s.w * 0.72, -H * 0.89]]));
    }
    return out;
  }

  return { FORMAT, VERSION, G0, PARTS, COLOURS, spec, activates, canAttach, seats, leastCrew, crewOf, validate, layout, childMap, subtree, sections, pools, offsetRange, autoStages, fuelOf, massOf, engineAt, stageFigures, advice, art };
})();
if (typeof module !== 'undefined') module.exports = RocketCore;
