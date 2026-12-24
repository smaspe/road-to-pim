/* Turns a rocket design (the builder's JSON format) into the parts Physics.Sim flies.
   All part numbers come from rocket-core.js; only flight-only traits live here. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(require(process.env.ROCKET_CORE || '../../rocket-format/rocket-core.js'));
  else root.Design = make(root.RocketCore || RocketCore);
})(typeof self !== 'undefined' ? self : this, function (Core) {
  'use strict';
  // Used only if the catalogue gives a part no maxTemp. Pods carry a heat shield.
  const MAX_TEMP = { pod: 2100, chute: 2100, nose: 1600, engine: 1450, leg: 1400, fin: 1450, decoupler: 1300, adapter: 1300, tank: 1200 };
  const WHEEL = 6; // turning torque of a pod's reaction wheels, N·m per kg of pod

  function fromDesign(design) {
    const problems = Core.validate(design);
    if (problems.length) throw new Error(problems[0].message || String(problems[0]));
    const at = Core.layout(design);
    const parts = design.parts.map(p => {
      const s = Core.PARTS[p.type], { x, y } = at.get(p.id), full = s.propellant || 0;
      return { id: p.id, type: p.type, kind: s.kind, name: s.name, x, y, w: s.w, h: s.h, parent: p.parent ?? null, flip: p.side === 'left',
        dry: s.mass, fuel: full * (p.fuel ?? 1), fuelMax: full, solid: !!s.solid, ownFuel: !!s.ownFuel,
        thrust: s.thrust || 0, ispVac: s.ispVac || 0, ispSea: s.ispSea || 0, gimbal: (s.gimbal || 0) * Math.PI / 180,
        wheel: s.kind === 'pod' ? s.mass * WHEEL : 0, ...(s.push && { puff: s.push }), ...(s.makes && { makes: s.makes }),
        ...(Core.seats(p.type) && { seats: Core.seats(p.type), goes: Core.crewOf(p) }), // goes: how many get in on the pad
        ...(s.kind === 'dock' && { face: { top: 0, bottom: 2, side: p.side === 'left' ? 1 : 3 }[p.attach], turn: p.attach === 'bottom' ? 2 : 0 }),
        fin: s.area || 0, chute: s.dragArea || 0, impact: s.impact, maxTemp: s.maxTemp || MAX_TEMP[s.kind] || 1200 };
    });
    return { name: design.name, parts, stages: design.stages };
  }

  const wren = {
    format: 'rocket-design', version: 1, name: 'Wren',
    parts: [
      { id: 'pod', type: 'pod-s' },
      { id: 'chute', type: 'chute-s', parent: 'pod', attach: 'top' },
      { id: 'ring3', type: 'decoupler-s', parent: 'pod', attach: 'bottom' },
      { id: 'tank3', type: 'tank-s2', parent: 'ring3', attach: 'bottom' },
      { id: 'legL', type: 'leg-s', parent: 'tank3', attach: 'side', side: 'left', offset: -0.8 },
      { id: 'legR', type: 'leg-s', parent: 'tank3', attach: 'side', side: 'right', offset: -0.8 },
      { id: 'engine3', type: 'engine-s-vac', parent: 'tank3', attach: 'bottom' },
      { id: 'ring2', type: 'decoupler-s', parent: 'engine3', attach: 'bottom' },
      { id: 'tank2', type: 'tank-s2', parent: 'ring2', attach: 'bottom' },
      { id: 'engine2', type: 'engine-s-vac', parent: 'tank2', attach: 'bottom' },
      { id: 'ring1', type: 'decoupler-s', parent: 'engine2', attach: 'bottom' },
      { id: 'tank1a', type: 'tank-s4', parent: 'ring1', attach: 'bottom' },
      { id: 'tank1b', type: 'tank-s4', parent: 'tank1a', attach: 'bottom' },
      { id: 'engine1', type: 'engine-s', parent: 'tank1b', attach: 'bottom' },
      { id: 'finL', type: 'fin-s', parent: 'tank1b', attach: 'side', side: 'left', offset: -0.7 },
      { id: 'finR', type: 'fin-s', parent: 'tank1b', attach: 'side', side: 'right', offset: -0.7 }
    ],
    stages: [['engine1'], ['ring1', 'engine2'], ['ring2', 'engine3'], ['ring3'], ['chute']]
  };
  return { fromDesign, wren };
});
