/* Engine flames, and the fire and smoke they leave. Reads the sim, never changes it.
   Smoke is kept as metres along the ground (s, as Ground.things counts them) and height (h), so it stays with the air. */
const Fire = (() => {
  'use strict';
  const { clamp } = Physics, puffs = [], lit = new WeakMap(), seen = new WeakSet(), MOST = 420, TRENCH = 1.5; // TRENCH: metres deep, and half as wide, under the pad
  let last = null, clock = 0, turn = 0;
  const forget = () => { puffs.length = 0; last = null; };
  const any = n => (Math.random() * 2 - 1) * n;

  /* How big the flame is, against full: it sputters, flares up and settles. age: seconds since the engine was lit. */
  const flare = age => (age < 0.14 ? 0.12 + age * 1.1 : age < 0.36 ? 0.27 + (age - 0.14) * 4.6 : 1 + 0.28 * Math.exp(-(age - 0.36) * 7));
  const long = (e, power, bells) => (e.thrust > 1e5 ? 5.5 : 3.6) * Art.exit(e.type) * (0.35 + 0.65 * power) * (bells > 1 ? 0.75 : 1);

  /* Once for each picture, before anything is drawn. along: metres right of the launch pad. */
  function update(sim, dt, along) {
    const v = sim.vessel, body = sim.body, R = body.radius, step = Math.min(dt * sim.rate, 0.2), press = Physics.density(body, sim.alt) / Physics.planet.atmo.rho0, near = sim.above < 60 && !body.gas;
    clock += Math.min(dt, 0.1); turn++;
    const su = Math.sin(sim.up), cu = Math.cos(sim.up), was = last && last.body === body && Math.abs(last.along - along) < 2000 ? last : null; last = { body, along, alt: sim.alt };
    const slide = was && step ? (along - was.along) / step : 0, rise = was && step ? (sim.alt - was.alt) / step : 0; // the ship's speed over the ground
    const floor = s => Physics.heightAt(body, Math.PI / 2 - s / R), first = !seen.has(sim); seen.add(sim);
    const back = [-(Math.cos(v.angle) * su - Math.sin(v.angle) * cu), -(Math.cos(v.angle) * cu + Math.sin(v.angle) * su)]; // where the exhaust goes: along, up
    const burning = v.drive > 0 ? v.engines() : [];
    for (const e of v.parts) if (e.thrust) {
      const power = burning.includes(e) ? sim.power(e) : 0; let l = lit.get(e); if (!l) lit.set(e, l = { age: first && power > 0 && !v.landed ? 9 : 0, power: 0, left: 0 }); // a flight that was saved in mid burn goes on burning
      if (power <= 0) { l.age = 0; l.power = 0; l.at = null; continue; }
      l.age += step; l.power += (power - l.power) * Math.min(1, step * 10); if (!l.power) l.power = power;
      const o = v.offset(e.x, e.y - e.h / 2), s = along + o.x * su - o.y * cu, h = sim.alt + o.x * cu + o.y * su, bells = Art.bells(e.type).length, wide = Art.exit(e.type), size = Math.min(wide, 0.9);
      l.size = flare(l.age); l.long = long(e, l.power, bells) * l.size * (0.96 + 0.06 * Math.sin(clock * 31 + e.x) + 0.04 * Math.sin(clock * 53)); l.gap = Infinity; l.hit = 0; l.trench = false;
      if (near && back[1] < -0.3) {
        const down = (h - floor(s)) / -back[1], foot = s + back[0] * down; l.trench = body.id === 'osta' && Math.abs(foot) < TRENCH; l.deck = Math.max(0, down); l.gap = l.deck + (l.trench ? TRENCH : 0); l.hit = clamp((l.long * 1.15 - l.deck) / l.long, 0, 1); l.foot = foot;
      }
      // Smoke: a fixed amount each second, and enough of it to leave no gaps when the ship is fast
      if (!(press > 0.025 || near) || !step) { l.at = null; continue; }
      const from = l.at || [s, h]; l.at = [s, h]; const way = Math.hypot(s - from[0], h - from[1]), thick = e.solid ? 1 : 0.55, burst = l.hit && l.age < 0.7 ? 2.5 : 1;
      l.left += Math.min(10, Math.max((l.hit ? 52 : e.solid ? 34 : 24) * burst * step * Math.min(1, l.size) * wide / size, way / (size * (e.solid ? 0.9 : 1.6))));
      const count = Math.floor(l.left); l.left -= count;
      for (let c = 0; c < count; c++) {
        if (puffs.length >= MOST) puffs.shift();
        const q = (c + 0.5 + any(0.3)) / count, x = from[0] + (s - from[0]) * q, y = from[1] + (h - from[1]) * q, p = { age: 0, k: 1 + Math.floor(Math.random() * 3), n: Math.floor(Math.random() * 8) };
        if (l.hit > 0.05 && Math.random() < 0.35 + l.hit) { // it hits the ground and rolls away to both sides
          const side = Math.random() < 0.5 ? -1 : 1, out = l.trench && Math.random() < 0.45, force = (0.4 + 0.6 * l.hit) * (0.5 + 0.5 * l.power) * Math.min(1.2, l.size); // some of it leaves by the ends of the trench
          Object.assign(p, { s: out ? side * (7.2 + Math.random()) : l.foot + side * (l.trench ? 1.3 : size * 0.5), vs: side * (7 + Math.random() * 20) * force, vh: Math.random() * 4 * force, size: size * (1 + Math.random() * 0.7), life: 2.2 + Math.random() * 2.6, strong: 0.85, hot: !body.atmo || out || Math.random() < 0.45 ? 0 : 0.32, low: true, front: Math.random() < 0.3 });
          p.h = floor(p.s) + 0.3; if (!body.atmo) Object.assign(p, { strong: 0.5, size: p.size * 0.6, vh: p.vh * 0.6, life: p.life * 0.6 }); // only dust, thrown out flat
        } else {
          const start = l.long * (e.solid ? 0.55 : 0.85); if (start > l.gap) continue;
          Object.assign(p, { s: x + back[0] * start + any(wide * (e.solid ? 0.15 : 0.4)), h: y + back[1] * start, vs: slide * 0.12 + back[0] * 14 + any(1.5), vh: rise * 0.12 + back[1] * 14 + any(1.5), size: size * (e.solid ? 1.2 : 0.75), life: (e.solid ? 2.4 : 1.3) + Math.random() * 1.2, strong: thick * clamp(press * 5, press > 0.025 ? 0.15 : 0, 1), hot: 0.12 / (1 + way / step / 30) });
          if (!p.strong) continue;
        }
        puffs.push(p);
      }
    }
    const drag = Math.exp(-(body.atmo ? 1.9 : 0.3) * step);
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i]; p.age += step; if (p.age > p.life || Math.abs(p.s - along) > 400 || Math.abs(p.h - sim.alt) > 400) { puffs.splice(i, 1); continue; }
      p.s += p.vs * step; p.h += p.vh * step; p.vs *= drag; p.vh *= drag; if (body.atmo) p.vh += 1.5 * step; else p.vh -= sim.g0 ? sim.g0 * step : 1.6 * step;
      if (near || p.low) { if (p.floor === undefined || (turn + p.n) % 8 === 0) p.floor = floor(p.s); if (p.h < p.floor + 0.3) { if (p.vh < -4) p.vs += (p.n % 2 ? 1 : -1) * -p.vh * 0.7; p.h = p.floor + 0.3; p.vh = Math.max(0, p.vh); } } // spreads out along the ground
    }
  }

  /* Smoke, and the light and fire on the ground. put(s, h): a place on the screen. front: what comes before the ship. */
  function smoke(ctx, W, H, z, put, front) {
    if (z < 1) return;
    for (const p of puffs) if (!!p.front === front) {
      const k = p.age / p.life, w = p.size * (1.1 + (p.low ? 3.4 : 3.6) * Math.sqrt(k)) * z, [x, y] = put(p.s, p.h + (p.low ? w / z * 0.22 : 0)); if (x < -w || x > W + w || y < -w || y > H + w) continue;
      const seen = p.strong * (1 - k * k) * Math.min(1, p.age * 14), warm = p.hot ? clamp(1 - p.age / p.hot, 0, 1) : 0;
      if (warm < 1) { ctx.globalAlpha = seen; Art.draw(ctx, 'smoke-' + p.k, x, y, w, 1); }
      if (warm > 0) { ctx.globalAlpha = Math.min(1, warm * 1.6) * Math.min(1, p.strong + 0.15); Art.draw(ctx, 'smoke-hot-' + p.k, x, y, w, 1); }
    }
    ctx.globalAlpha = 1;
  }
  function ground(ctx, sim, z, put) {
    if (z < 1 || !sim.body.atmo) return; const n = 1 + Math.floor(clock * 15) % 6;
    for (const e of sim.vessel.engines()) {
      const l = lit.get(e); if (!l || !l.power || !l.hit) continue; const size = Art.exit(e.type), h = floorOf(sim, l.foot), force = Math.sqrt(l.hit) * Math.min(1.2, l.size), wide = Math.min(6.5, size * 5.5) * force;
      ctx.globalAlpha = 1;
      for (const side of [-1, 1]) { const [x, y] = put(l.foot + side * (l.trench ? 0.9 : size * 0.2), h); Art.draw(ctx, 'fire-ground-' + (1 + (n + (side > 0 ? 2 : 0)) % 6), x, y + 0.1 * z, wide * z, 1, { flip: side < 0, h: wide * 0.24 * z }); }
    }
  }
  const floorOf = (sim, s) => Physics.heightAt(sim.body, Math.PI / 2 - s / sim.body.radius);

  /* The flame of one engine, with (0, 0) at its lower end and down as +y, in metres. */
  function flame(ctx, sim, e, z) {
    const l = lit.get(e); if (!l || !l.power) return;
    const press = Physics.density(sim.body, sim.alt) / Physics.planet.atmo.rho0, bells = Art.bells(e.type), many = bells.length > 1, n = Math.floor(clock * 20), w = Art.exit(e.type), grown = 0.55 + 0.45 * Math.min(1.25, l.size);
    ctx.save();
    if (l.gap < Infinity) { ctx.beginPath(); ctx.rect(-w * 4, -1, w * 8, l.gap + 1); ctx.clip(); } // it stops at the ground, or at the bottom of the trench
    if (press > 0.02) { ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = clamp(press * 6, 0, 0.9) * Math.min(1, l.size) * (0.85 + 0.15 * Math.sin(clock * 37)); Art.draw(ctx, 'fire-glow', 0, w * 0.8, w * (5.5 + l.hit * 3), z); ctx.globalCompositeOperation = 'source-over'; }
    bells.forEach(([x, b], i) => {
      const own = l.long * (many ? 1 - 0.1 * Math.abs(x) / e.w : 1);
      if (press > 0.02) { ctx.globalAlpha = clamp(press * 12, 0, 1); Art.draw(ctx, 'flame-sea-' + (1 + (n + i * 2) % 6), x, 0, (many ? 1.8 : 1.4) * b * grown, z, { h: own * (1.05 + 0.25 * (1 - clamp(press, 0, 1))), flip: i % 2 === 1 }); }
      if (press < 0.1) { ctx.globalAlpha = 1 - clamp(press * 10, 0, 1); Art.draw(ctx, (e.ownFuel ? 'flame-ion-' : 'flame-vac-') + (1 + (n + i) % 3), x, 0, 2.6 * b * grown, z, { h: own * 0.9 }); }
    });
    ctx.restore();
  }
  /* All the ship's flames, behind its parts. at(x, y): a place on the screen. */
  function flames(ctx, sim, at, z) {
    const v = sim.vessel; if (!v.parts.length || !(v.drive > 0)) return;
    ctx.save(); ctx.translate(...at(v.x, v.y)); ctx.scale(z, z); ctx.rotate(sim.up - v.angle);
    for (const e of v.engines()) { ctx.save(); ctx.translate(e.x - v.cx, v.cy - e.y + e.h / 2 - 0.06); flame(ctx, sim, e, z); ctx.restore(); }
    ctx.restore();
  }
  /* How bright the flames are now, from 0 to about 1. */
  const light = sim => clamp(sim.vessel.engines().reduce((m, e) => { const l = lit.get(e); return l && l.power ? Math.max(m, l.power * Math.min(1, l.size) * (0.9 + 0.1 * Math.sin(clock * 37))) : m; }, 0), 0, 1);
  /* The space that the smoke takes up: [from, bottom, to, top] in metres, or null without any. */
  function smoky(front) {
    let b = null; for (const p of puffs) if (!!p.front === front) { const r = p.size * 3; b ||= [Infinity, Infinity, -Infinity, -Infinity]; b = [Math.min(b[0], p.s - r), Math.min(b[1], p.h - r), Math.max(b[2], p.s + r), Math.max(b[3], p.h + r * 2)]; } return b;
  }
  return { update, smoky, smoke, ground, flames, light, forget };
})();
