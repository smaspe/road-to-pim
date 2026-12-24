/* What a flight sounds like. Watches the sim once a frame and never changes it.
   main.js calls tick() every frame, news() with the events of that frame, and toast() with every message, big for a milestone. */
const FlightSound = (() => {
  'use strict';
  const { clamp } = Voices, P = Physics, AIR = P.planet.atmo.rho0;
  let was = null, engineAge = 9, seen = 0, beepAt = 0, thudAt = 0, clock = 0, sinceNew = 0, scene = null, sceneAge = 0, lastScene = null, quietUntil = 0;
  const look = (sim, map) => ({ sim, id: sim.rocket, warp: sim.warpTo !== null ? 'skip' : sim.warp, hold: sim.hold, target: sim.target, jets: sim.jets, map, drive: 0, touching: true, fall: 0, moved: sim.moved, over: !!sim.over });

  function tick(sim, dt, { paused = false, map = false, coming = null } = {}) {
    seen = performance.now(); Sound.awake(!document.hidden); clock += dt;
    if (!was || was.sim !== sim) { was = { ...look(sim, map), paused }; engineAge = 9; }
    if (paused !== was.paused) { Sound.play(paused ? 'pause' : 'go'); was.paused = paused; }
    Sound.paused(paused); if (paused) { music(sim, dt, coming); return; }

    const v = sim.vessel, air = clamp((P.density(sim.body, sim.alt) / AIR) ** 0.4, 0, 1); Sound.air(air);
    engines(sim, v, dt, air);
    const flying = !v.landed && !sim.over && v.parts.length;
    Sound.loop('wind', { push: flying ? clamp((v.q / 3e4) ** 0.55, 0, 1) : 0, speed: sim.speed });
    Sound.loop('heat', { glow: flying && sim.forced ? clamp(((v.skin || 0) - 700) / 1500, 0, 1) : 0 });
    Sound.loop('jet', { power: flying && sim.jets && !sim.over && (sim.nudge.x || sim.nudge.y) && sim.jetForce ? 1 : 0 });
    Sound.loop('pump', { power: sim.docked && Math.abs(sim.moved - was.moved) > 0 && sim.moved > 0 ? 1 : 0 });

    // Feet meeting the ground. `fall` is from the frame before, when the ship was still falling
    if (v.touching && !was.touching && was.fall > 0.4 && clock - thudAt > 0.35) { thudAt = clock; Sound.play('thud', { size: was.fall / 9 }); }
    warnings(sim, v, coming, flying);
    controls(sim, map);
    was.touching = !!v.touching || v.landed; was.fall = Math.max(0, -sim.climbRate); was.moved = sim.moved;
    music(sim, dt, coming);
  }

  function engines(sim, v, dt, air) {
    let liquid = 0, solid = 0, ion = 0;
    if (!sim.over) for (const e of v.engines()) { const F = sim.power(e) * e.thrust; if (e.ownFuel && !e.solid) ion += F; else if (e.solid) solid += F; else liquid += F * (e.type === 'engine-s-atom' ? 0.8 : 1); }
    const F = liquid + solid, max = v.engines().reduce((a, e) => a + (e.ownFuel ? 0 : e.thrust), 0) || 1, size = clamp((max / 2.3e5) ** 0.5, 0.35, 2.4);
    engineAge = F ? (was.drive ? engineAge + dt : 0) : engineAge;
    if (F && !was.drive && !(engineAge > 0 && engineAge < 0.3)) Sound.play('ignite', { size: clamp(0.35 + 0.4 * size * (F / max), 0.2, 1.1) });
    if (!F && was.drive && !sim.over) Sound.play('cutoff', { size: clamp(0.4 + 0.35 * size, 0.3, 1) });
    // Loud at first, then it steps back: nobody wants minutes of full roar
    const settle = 0.62 + 0.38 * Math.exp(-engineAge / 5), share = F / max;
    Sound.loop('engine', { power: F ? clamp(0.35 + 0.45 * size, 0.4, 1.2) * (0.35 + 0.65 * share) * settle * (0.75 + 0.25 * air) : 0, bright: share, size, crackle: F ? clamp(air * (solid ? 0.9 : 0.45 * size) * settle, 0, 1) : 0 });
    Sound.loop('ion', { power: ion ? clamp(ion / 12000, 0.4, 1) : 0 });
    was.drive = F;
  }

  function warnings(sim, v, coming, flying) {
    const hot = flying ? v.parts.reduce((m, p) => Math.max(m, p.temp / p.maxTemp), 0) : 0, bad = coming && coming.level === 'bad' && !coming.rising, soon = coming && coming.level === 'warn' && !coming.rising;
    const now = hot > 0.9 || bad && coming.t < 12, gap = now ? 0.55 : hot > 0.78 || soon || bad ? 1.3 : 0; if (!gap) { beepAt = Math.min(beepAt, clock + 0.1); return; }
    if (clock >= beepAt) { beepAt = clock + gap; Sound.play(now || bad ? 'alarm' : 'beep'); } else beepAt = Math.min(beepAt, clock + gap);
  }

  /* Sounds for what the pilot switches, whether by key, by button or by the ship itself. */
  function controls(sim, map) {
    const now = look(sim, map); if (sim.over) { was.map = map; was.warp = now.warp; was.hold = now.hold; was.target = now.target; was.jets = now.jets; return; }
    if (now.map !== was.map) Sound.play(map ? 'open' : 'close');
    if (now.warp !== was.warp) { const step = now.warp === 'skip' ? 9 : now.warp, old = was.warp === 'skip' ? 9 : was.warp; if (sim.launched) Sound.play(step > old ? 'faster' : 'slower', { step }); }
    if (now.hold !== was.hold) Sound.play(now.hold === 'off' ? 'unset' : 'set');
    if (now.jets !== was.jets) Sound.play(now.jets ? 'set' : 'unset');
    if (now.target !== was.target && now.target != null) Sound.play('set');
    Object.assign(was, { map: now.map, warp: now.warp, hold: now.hold, jets: now.jets, target: now.target });
  }

  const SAYS = {
    cut: () => Sound.play('part', { size: 0.9 }), chute: () => Sound.play('chute'), latch: () => Sound.play('latch'), docked: () => Sound.play('dock'), undocked: () => Sound.play('undock'), bump: e => Sound.play('bump', { size: e.speed / 2 }),
    boom: e => Sound.play('boom', { size: (e.main ? 0.55 : 0.3) + e.size / 5 }), shiplost: () => Sound.play('sad'), lost: () => { quietUntil = clock + 2.6; Sound.play('sad'); }, frame: () => Sound.play('arrive'), fuel: () => Sound.play('note')
  };
  function news(sim, list) {
    if (list.some(e => e.type === 'dry') && !sim.burning() && sim.launched) Sound.play('sputter');
    for (const e of list) SAYS[e.type]?.(e);
  }
  const toast = big => Sound.play(big ? 'cheer' : 'note');

  /* ---------- Music ---------- */
  const PLACES = { pim: 'moon', crumb: 'moon', sleet: 'ice', rusk: 'sands', orla: 'giant' };
  function choose(sim, coming) {
    const v = sim.vessel, home = sim.body === P.planet, thick = P.thick(sim.body), chute = v.parts.some(p => p.open > 0.3), here = PLACES[sim.body.id] || 'space';
    if (sim.over) return clock < quietUntil ? null : 'lost';
    if (!sim.launched) return 'pad';
    if (v.landed) return home ? sim.maxAlt > 1000 ? 'home' : 'pad' : here;
    if (chute && sim.climbRate < 0) return 'home';
    if (DockView.meeting(sim) || sim.docked && sim.t - sim.joined < 60) return 'meet';
    if (home && lastScene === 'climb' && sim.burning() && sim.alt > 2e4) return 'climb'; // rounding out the orbit, even just past the top
    const falling = sim.climbRate < -5 && !sim.inOrbit;
    if (thick && sim.alt < sim.body.atmo.top && home) return falling ? 'fall' : sim.burning() || lastScene === 'climb' || sim.maxAlt < 1e5 ? 'climb' : 'space'; // a ship may also skip off the air on its way home
    if (coming && !coming.rising && !sim.inOrbit) return 'fall';
    if (home && sim.burning() && !sim.inOrbit && sim.maxAlt < 3e5) return 'climb';
    if (!home && !sim.inOrbit && sim.burning() && sim.above < 2e4 && sim.climbRate > 5) return 'climb'; // taking off again
    return lastScene === 'climb' && home && !sim.inOrbit && sim.alt < 2e5 && sim.climbRate > 0 ? 'climb' : here; // the short coast before the last burn belongs to the climb
  }
  function music(sim, dt, coming) {
    const want = choose(sim, coming); sceneAge = want === scene ? sceneAge + dt : 0; scene = want;
    const quick = want === null || (want === 'climb' && lastScene === 'pad') || lastScene === null; // lift-off does not wait
    sinceNew += dt; if (want !== lastScene && (quick || sceneAge > 1.2 && (sinceNew > 12 || want === 'lost' || want === 'fall' && coming))) { sinceNew = 0; lastScene = want; Sound.scene(want, quick); }
  }

  for (const b of document.querySelectorAll('[data-key]')) if (/^[ ,.mt0-7]$/.test(b.dataset.key)) b.dataset.hush = ''; // what these switch has a sound of its own
  Sound.button(document.getElementById('menu')).id = 'sound';
  // The builder holds this page still while it is in front, and then no more frames come
  setInterval(() => { if (performance.now() - seen > 450) Sound.awake(false); }, 200);
  return { tick, news, toast, get scene() { return lastScene; } };
})();
window.FlightSound = FlightSound;
