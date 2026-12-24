/* Every sound effect, made on the spot from tones and noise, so there are no audio files to load or license.
   Knows nothing of the game or the page: give it an audio context (a live one, or an offline one in tests) and where to send
   the sound. `world` is for things that happen outside the ship, `near` for buttons and warnings, `hall` adds an echo.
   play[name](options) makes a sound once. loop(name, options) changes one that goes on until its level is 0. */
const Voices = (() => {
  'use strict';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), hz = note => 440 * 2 ** ((note - 69) / 12);
  const dice = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  /* Noise, made once for each context. white hisses, brown rumbles, crackle is the tearing of a big rocket heard from close by. */
  const made = new WeakMap();
  function noises(ctx) {
    if (made.has(ctx)) return made.get(ctx);
    const rate = ctx.sampleRate, random = dice(7), buffer = (seconds, level, fill) => {
      const n = Math.floor(seconds * rate), seam = Math.floor(0.1 * rate), raw = fill(new Float32Array(n + seam)), b = ctx.createBuffer(1, n, rate), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) { const k = i < seam ? i / seam : 1; d[i] = raw[i] * Math.sqrt(k) + (k < 1 ? raw[n + i] * Math.sqrt(1 - k) : 0); } // the end runs over into the start, so it repeats without a click
      let sum = 0; for (const v of d) sum += v * v; const by = level / Math.sqrt(sum / n); for (let i = 0; i < n; i++) d[i] = clamp(d[i] * by, -1, 1);
      return b;
    };
    const white = a => { for (let i = 0; i < a.length; i++) a[i] = random() * 2 - 1; return a; };
    const out = {
      white: buffer(2.3, 0.3, white),
      brown: buffer(4.7, 0.25, a => { white(a); let y = 0; for (let i = 0; i < a.length; i++) a[i] = y = y * 0.985 + a[i] * 0.1; return a; }),
      crackle: buffer(3.1, 0.12, a => { for (let i = 0; i < a.length;) { i += Math.floor(rate * (0.004 + 0.05 * random() ** 2)); const peak = (0.2 + random() ** 3) * (random() < 0.5 ? -1 : 1), fall = 1 / (rate * (0.0008 + 0.004 * random())); for (let j = 0; j < rate * 0.02 && i + j < a.length; j++) a[i + j] += peak * Math.exp(-j * fall) * (0.6 + 0.8 * random()); } return a; })
    };
    made.set(ctx, out); return out;
  }

  function make(ctx, { world, near, hall }) {
    const N = noises(ctx), random = dice(99);
    const node = (kind, set, to) => { const n = ctx['create' + kind](); for (const k in set) { if (n[k] instanceof AudioParam) n[k].value = set[k]; else n[k] = set[k]; } if (to) n.connect(to); return n; };
    /* A gain that rises to `gain`, stays for `hold` and dies away over `fall` seconds. */
    function shape(to, t, { gain = 0.3, rise = 0.003, hold = 0, fall = 0.2 }) {
      const g = node('Gain', { gain: 0 }, to); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + rise);
      if (hold) g.gain.setValueAtTime(gain, t + rise + hold); g.gain.exponentialRampToValueAtTime(gain * 0.001, t + rise + hold + fall); return [g, t + rise + hold + fall];
    }
    const slide = (p, t, from, to, over) => { p.setValueAtTime(from, t); if (to) p.exponentialRampToValueAtTime(to, t + over); };
    function tone(to, o) {
      const t = ctx.currentTime + (o.at || 0), [g, end] = shape(to, t, o), s = node('Oscillator', { type: o.type || 'sine' }, g);
      slide(s.frequency, t, o.f, o.to, o.over || o.fall || 0.2); s.start(t); s.stop(end + 0.02);
    }
    function hiss(to, o) {
      const t = ctx.currentTime + (o.at || 0), [g, end] = shape(to, t, o), f = node('BiquadFilter', { type: o.pass || 'lowpass', Q: o.q ?? 0.7 }, g), s = node('BufferSource', { buffer: N[o.of || 'white'], loop: true }, f);
      slide(f.frequency, t, o.f, o.to, o.over || o.fall || 0.2); s.start(t, random() * 2); s.stop(end + 0.02);
    }
    /* Struck metal: a few tones that do not belong to one chord, the high ones dying first. */
    const metal = (to, f, gain, fall, at = 0) => [1, 1.58, 2.24, 2.92, 4.16].forEach((k, i) => tone(to, { at, f: f * k * (0.99 + 0.02 * random()), gain: gain / (1 + i * 0.6), rise: 0.001, fall: fall / (1 + i * 0.5) }));
    const bell = (to, note, gain, fall, at = 0) => { tone(to, { at, f: hz(note), gain, rise: 0.004, fall }); tone(to, { at, f: hz(note) * 2, gain: gain * 0.35, rise: 0.003, fall: fall * 0.6 }); tone(to, { at, f: hz(note) * 5.4, gain: gain * 0.07, rise: 0.001, fall: fall * 0.2 }); };
    const both = node('Gain', { gain: 1 }, near); if (hall) both.connect(hall); // for chimes

    const play = {
      /* Buttons and settings */
      click() { tone(near, { f: 1250, to: 820, gain: 0.09, rise: 0.001, fall: 0.035, type: 'triangle' }); hiss(near, { pass: 'highpass', f: 3500, gain: 0.03, rise: 0.001, fall: 0.012 }); },
      set() { tone(near, { f: 660, gain: 0.07, fall: 0.07, type: 'triangle' }); tone(near, { at: 0.05, f: 990, gain: 0.07, fall: 0.1, type: 'triangle' }); },
      unset() { tone(near, { f: 880, gain: 0.07, fall: 0.07, type: 'triangle' }); tone(near, { at: 0.05, f: 587, gain: 0.07, fall: 0.1, type: 'triangle' }); },
      note() { tone(near, { f: hz(81), gain: 0.05, rise: 0.006, fall: 0.22 }); },
      open() { hiss(near, { pass: 'bandpass', q: 1.4, f: 500, to: 2600, gain: 0.5, rise: 0.05, fall: 0.17, over: 0.2 }); },
      close() { hiss(near, { pass: 'bandpass', q: 1.4, f: 2400, to: 450, gain: 0.5, rise: 0.03, fall: 0.17, over: 0.2 }); },
      faster({ step = 1 } = {}) { const n = 69 + [0, 2, 4, 7, 9, 12, 14, 16, 19, 21][clamp(step, 0, 9)]; tone(near, { f: hz(n - 2), to: hz(n), over: 0.05, gain: 0.08, fall: 0.13, type: 'triangle' }); },
      slower({ step = 0 } = {}) { const n = 69 + [0, 2, 4, 7, 9, 12, 14, 16, 19, 21][clamp(step, 0, 9)]; tone(near, { f: hz(n + 3), to: hz(n), over: 0.06, gain: 0.08, fall: 0.15, type: 'triangle' }); },
      pause() { tone(near, { f: hz(74), gain: 0.09, fall: 0.14, type: 'triangle' }); tone(near, { at: 0.1, f: hz(67), gain: 0.09, fall: 0.3, type: 'triangle' }); },
      go() { tone(near, { f: hz(67), gain: 0.09, fall: 0.12, type: 'triangle' }); tone(near, { at: 0.09, f: hz(74), gain: 0.09, fall: 0.25, type: 'triangle' }); },

      /* Warnings */
      beep() { tone(near, { f: 880, gain: 0.13, hold: 0.05, fall: 0.03, type: 'triangle' }); },
      alarm() { for (const at of [0, 0.11]) { tone(near, { at, f: 1175, gain: 0.17, hold: 0.05, fall: 0.03, type: 'triangle' }); tone(near, { at, f: 1180, gain: 0.035, hold: 0.05, fall: 0.03, type: 'square' }); } },

      /* The rocket. size is about 1 for a small engine or part */
      ignite({ size = 1 } = {}) {
        hiss(world, { f: 300, to: 3600, over: 0.12, gain: 0.6 * size, rise: 0.05, fall: 0.8 }); hiss(world, { of: 'brown', f: 1600, to: 200, over: 1.1, gain: 0.7 * size, rise: 0.02, fall: 1.3 });
        tone(world, { f: 105, to: 34, over: 0.35, gain: 0.55 * size, rise: 0.004, fall: 0.5 });
      },
      cutoff({ size = 1 } = {}) { hiss(world, { f: 2600, to: 160, over: 0.35, gain: 0.45 * size, rise: 0.004, fall: 0.45 }); tone(world, { f: 80, to: 38, gain: 0.25 * size, fall: 0.22 }); },
      sputter() { let at = 0; for (let i = 0; i < 6; i++) { const g = 0.36 * (1 - i / 7); hiss(world, { at, f: 2400 - i * 250, to: 300, gain: g * 1.3, rise: 0.004, fall: 0.09 }); tone(world, { at, f: 95 - i * 6, to: 45, gain: g * 0.7, fall: 0.08 }); at += 0.09 + 0.05 * i * random() + 0.012 * i; } },
      part({ size = 1 } = {}) { // a decoupler: a small charge, then ringing metal
        hiss(world, { f: 6000, to: 300, over: 0.12, gain: 0.55 * size, rise: 0.001, fall: 0.2 }); tone(world, { f: 150, to: 42, over: 0.16, gain: 0.6 * size, rise: 0.002, fall: 0.26 });
        metal(world, 330, 0.1 * size, 0.5, 0.01); hiss(world, { at: 0.05, pass: 'bandpass', f: 2600, to: 900, q: 0.8, gain: 0.12 * size, rise: 0.02, fall: 0.5 });
      },
      chute() { // cloth streams out, then catches the air
        hiss(world, { pass: 'bandpass', q: 0.9, f: 700, to: 2300, over: 0.3, gain: 0.3, rise: 0.22, fall: 0.12 });
        hiss(world, { at: 0.33, f: 2600, to: 260, over: 0.3, gain: 0.75, rise: 0.012, fall: 0.4 }); tone(world, { at: 0.33, f: 120, to: 55, gain: 0.32, rise: 0.01, fall: 0.35 });
        for (let i = 0; i < 7; i++) hiss(world, { at: 0.55 + i * 0.085, pass: 'bandpass', q: 1, f: 900 - i * 40, gain: 0.16 * (1 - i / 8), rise: 0.02, fall: 0.06 });
      },
      boom({ size = 1 } = {}) {
        const g = clamp(size, 0.3, 1.3); hiss(world, { f: 6500, to: 160, over: 1.2, gain: 0.95 * g, rise: 0.003, fall: 1.4 }); hiss(world, { of: 'brown', f: 900, to: 90, over: 1.6, gain: 0.7 * g, rise: 0.02, fall: 1.9 });
        tone(world, { f: 150, to: 32, over: 0.7, gain: 0.6 * g, rise: 0.004, fall: 0.95 });
        for (let i = 0; i < 8; i++) hiss(world, { at: 0.25 + random() * 1.1, pass: 'bandpass', q: 2, f: 700 + 2600 * random(), gain: 0.14 * g * random(), rise: 0.001, fall: 0.05 }); // bits coming down
      },
      thud({ size = 0.5 } = {}) { // feet on the ground. size 1 is about as hard as legs can take
        const g = clamp(size, 0.12, 1.1); tone(world, { f: 85 + 60 * g, to: 42, over: 0.16, gain: 0.75 * g, rise: 0.003, fall: 0.28 }); hiss(world, { f: 900 + 1500 * g, to: 160, gain: 1.1 * g, rise: 0.003, fall: 0.3 });
        for (let i = 0; i < 5; i++) hiss(world, { at: 0.04 + 0.06 * i * random(), pass: 'bandpass', q: 1.2, f: 900 + 1300 * random(), gain: 0.22 * g, rise: 0.002, fall: 0.05 }); // grit
        if (g > 0.5) metal(world, 210, 0.05 * g, 0.3, 0.02);
      },
      bump({ size = 0.5 } = {}) { const g = clamp(size, 0.2, 1); tone(world, { f: 170, to: 65, gain: 0.5 * g, rise: 0.002, fall: 0.16 }); metal(world, 260, 0.13 * g, 0.4); },
      latch() { tone(near, { f: 92, to: 210, over: 0.45, gain: 0.07, rise: 0.03, hold: 0.3, fall: 0.12, type: 'sawtooth' }); tone(near, { f: 184, to: 420, over: 0.45, gain: 0.05, rise: 0.03, hold: 0.3, fall: 0.12 }); metal(near, 420, 0.05, 0.25); },
      dock() { tone(near, { f: 140, to: 48, gain: 0.5, rise: 0.002, fall: 0.25 }); metal(near, 290, 0.1, 0.6); tone(near, { at: 0.19, f: 110, to: 45, gain: 0.4, rise: 0.002, fall: 0.22 }); metal(near, 247, 0.08, 0.7, 0.19); },
      undock() { metal(near, 350, 0.09, 0.35); tone(near, { f: 130, to: 55, gain: 0.35, rise: 0.002, fall: 0.18 }); hiss(near, { at: 0.03, pass: 'highpass', f: 1800, to: 4200, gain: 0.14, rise: 0.01, fall: 0.7 }); },

      /* Building */
      lift() { tone(near, { f: 320, to: 560, over: 0.06, gain: 0.08, fall: 0.07, type: 'triangle' }); hiss(near, { pass: 'highpass', f: 2600, gain: 0.03, rise: 0.001, fall: 0.03 }); },
      snap({ size = 1 } = {}) { tone(near, { f: 210 / size, to: 85 / size, gain: 0.3, rise: 0.001, fall: 0.1 }); hiss(near, { f: 6000, to: 1200, gain: 0.32, rise: 0.001, fall: 0.045 }); metal(near, 620 / size, 0.075, 0.18, 0.006); },
      drop() { tone(near, { f: 300, to: 110, gain: 0.16, fall: 0.13, type: 'triangle' }); hiss(near, { f: 1600, to: 300, gain: 0.1, rise: 0.002, fall: 0.12 }); },

      /* Good news and bad. All in D, like the music */
      cheer() { [62, 66, 69, 74, 78].forEach((n, i) => bell(both, n + 12, 0.1, 0.9 + i * 0.12, i * 0.095)); [62, 69, 74].forEach(n => tone(both, { at: 0.38, f: hz(n), gain: 0.05, rise: 0.03, hold: 0.2, fall: 0.9, type: 'triangle' })); },
      prize() { [74, 76, 78, 81, 86].forEach((n, i) => bell(both, n + 12, 0.055, 0.5, i * 0.06)); },
      unlock() { [[62, 69], [66, 74], [69, 78], [74, 81]].forEach((c, i) => c.forEach(n => bell(both, n + 12, 0.075, 0.6 + i * 0.25, i * 0.13))); },
      arrive() { bell(both, 62, 0.14, 2.6); bell(both, 69, 0.09, 2.4, 0.16); bell(both, 76, 0.07, 2.2, 0.34); },
      sad() { [74, 73, 69, 66].forEach((n, i) => tone(both, { at: 0.25 + i * 0.3, f: hz(n), to: i === 3 ? hz(n) * 0.97 : 0, gain: 0.1, rise: 0.02, hold: 0.12, fall: i === 3 ? 1.1 : 0.3, type: 'triangle' })); }
    };

    /* ---------- Sounds that go on ---------- */
    const run = (buffer, to, speed = 1) => { const s = node('BufferSource', { buffer, loop: true }, to); s.playbackRate.value = speed; s.start(0, random() * 2); return s; };
    const wave = (type, f, to) => { const o = node('Oscillator', { type, frequency: f }, to); o.start(); return o; };
    const ease = (p, v, over = 0.07) => p.setTargetAtTime(v, ctx.currentTime, over);
    const sway = (p, f, by) => { const g = node('Gain', { gain: by }, p); wave('sine', f, g); }; // keeps a steady noise from sounding like a recording
    const build = {
      /* power: 0 to about 1.3, how loud. bright: 0 to 1, more throttle. size: 1 is a small lift-off engine, bigger is deeper. crackle: 0 to 1 */
      engine() {
        const all = node('Gain', { gain: 0 }, world), roar = node('BiquadFilter', { type: 'lowpass', Q: 0.6 }, node('Gain', { gain: 0.75 }, all)), jet = node('Gain', { gain: 0 }, all), tear = node('Gain', { gain: 0 }, all), deep = node('Gain', { gain: 0.6 }, all);
        run(N.brown, roar); run(N.white, node('Gain', { gain: 0.3 }, roar)); run(N.white, node('BiquadFilter', { type: 'bandpass', frequency: 1100, Q: 0.4 }, jet));
        run(N.crackle, node('BiquadFilter', { type: 'lowpass', frequency: 3200 }, tear), 0.8); run(N.brown, node('BiquadFilter', { type: 'lowpass', frequency: 75, Q: 2 }, deep), 0.7); sway(roar.frequency, 0.53, 40); sway(roar.frequency, 7.3, 30);
        return ({ power = 0, bright = 1, size = 1, crackle = 0 }) => { ease(all.gain, power * 0.62, power ? 0.09 : 0.06); ease(roar.frequency, (420 + 1300 * bright) / size ** 0.4); ease(jet.gain, 0.05 + 0.2 * bright); ease(tear.gain, crackle * 0.8); };
      },
      /* The ion engine: a steady chord, more felt than heard */
      ion() {
        const all = node('Gain', { gain: 0 }, near), soft = node('BiquadFilter', { type: 'lowpass', frequency: 1400 }, all);
        for (const [f, g] of [[73.4, 0.25], [146.8, 0.35], [220.6, 0.3], [293.1, 0.24], [440.9, 0.12], [587, 0.06]]) wave('triangle', f, node('Gain', { gain: g }, soft));
        const shine = node('Gain', { gain: 0.012 }, all); wave('sine', 2349, shine); sway(shine.gain, 5.1, 0.008); run(N.white, node('BiquadFilter', { type: 'bandpass', frequency: 5200, Q: 1.5 }, node('Gain', { gain: 0.05 }, all)));
        return ({ power = 0 }) => ease(all.gain, power * 0.2, 0.25);
      },
      /* Air rushing past. push: 0 to 1, how hard it presses. speed in m/s */
      wind() {
        const all = node('Gain', { gain: 0 }, world), band = node('BiquadFilter', { type: 'bandpass', Q: 0.9 }, all), low = node('BiquadFilter', { type: 'lowpass', frequency: 260 }, node('Gain', { gain: 0.45 }, all));
        run(N.white, band, 0.9); run(N.brown, low, 0.9); run(N.white, node('BiquadFilter', { type: 'bandpass', frequency: 2400, Q: 0.6 }, node('Gain', { gain: 0.15 }, all))); sway(band.frequency, 0.31, 90); sway(band.frequency, 0.83, 50);
        return ({ push = 0, speed = 0 }) => { ease(all.gain, push * 0.42, 0.2); ease(band.frequency, clamp(260 + speed * 1.1, 260, 1500), 0.3); };
      },
      /* The fire around a ship that comes in too fast */
      heat() {
        const all = node('Gain', { gain: 0 }, near), a = node('BiquadFilter', { type: 'bandpass', frequency: 300, Q: 0.7 }, all); run(N.brown, node('Gain', { gain: 1.3 }, a), 0.8); run(N.white, node('BiquadFilter', { type: 'bandpass', frequency: 900, Q: 0.5 }, node('Gain', { gain: 0.35 }, all))); run(N.crackle, node('BiquadFilter', { type: 'lowpass', frequency: 1300 }, node('Gain', { gain: 0.8 }, all)), 0.45); sway(a.frequency, 0.7, 60); sway(a.frequency, 3.1, 35);
        return ({ glow = 0 }) => ease(all.gain, glow * 0.5, 0.25);
      },
      jet() { const all = node('Gain', { gain: 0 }, near); run(N.white, node('BiquadFilter', { type: 'bandpass', frequency: 3300, Q: 0.7 }, all)); run(N.brown, node('BiquadFilter', { type: 'lowpass', frequency: 420 }, node('Gain', { gain: 0.5 }, all))); return ({ power = 0 }) => ease(all.gain, power * 0.17, 0.025); },
      pump() { const all = node('Gain', { gain: 0 }, near), wet = node('BiquadFilter', { type: 'bandpass', frequency: 420, Q: 5 }, all); run(N.brown, node('Gain', { gain: 3 }, wet)); sway(wet.frequency, 6.3, 170); sway(wet.frequency, 2.7, 90); wave('triangle', 73.4, node('Gain', { gain: 0.25 }, all)); return ({ power = 0 }) => ease(all.gain, power * 0.22, 0.08); }
    };
    const loops = {};
    /* Built when first heard, so a flight without an ion engine never pays for one. */
    function loop(name, o) { if (!loops[name]) { if (!(o.power || o.push || o.glow)) return; loops[name] = build[name](); } loops[name](o); }
    return { play, loop, names: Object.keys(play), loops: Object.keys(build) };
  }
  return { make, noises, dice, hz, clamp };
})();
if (typeof module === 'object') module.exports = Voices;
