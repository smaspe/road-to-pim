// Passive stability: fins at the back should pull the nose into the wind; without them the same rocket should be worse.
const P = require('../src/physics.js'), D = require('../src/design.js');
function wobble(parts, tip = 5) {
  const design = JSON.parse(JSON.stringify(D.wren)); design.parts = parts(design.parts);
  const s = new P.Sim(D.fromDesign(design)), v = s.vessel; v.landed = false; s.hold = 'off';
  for (const p of v.parts) if (p.id.startsWith('tank1')) p.fuel *= 0.6;
  v.shape(); v.y = 305e3; v.vx = 0; v.vy = 400; v.angle = Math.PI / 2 + tip * Math.PI / 180;
  let max = 0; for (let i = 0; i < 60 * 5; i++) { s.advance(1 / 60); max = Math.max(max, Math.abs(P.wrap(v.angle - Math.atan2(v.vy, v.vx)))); }
  return max * 180 / Math.PI;
}
console.log('fins', wobble(p => p).toFixed(1), 'no fins', wobble(p => p.filter(q => !q.id.startsWith('fin'))).toFixed(1));
