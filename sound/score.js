/* The music: written here as chords and tunes, and played by a few simple instruments, so there are no recordings.
   Each scene is a piece of its own, but they share a key (D and its neighbours) and one tune, the theme, so they can follow
   each other at any bar. A scene has a `plan`: which progression and which layers to play in each round, with quiet rounds in between
   so that a long coast does not wear the player out. bar() plays one bar and says how long it is. Nothing here knows the game. */
const Score = (() => {
  'use strict';
  const { hz, dice, noises, clamp } = Voices;
  const NAMES = { C: 0, 'C#': 1, D: 2, Eb: 3, E: 4, F: 5, 'F#': 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 };
  const KINDS = { '': [0, 4, 7], m: [0, 3, 7], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], 7: [0, 4, 7, 10], add9: [0, 4, 7, 14], sus2: [0, 2, 7], sus4: [0, 5, 7], m9: [0, 3, 7, 14], 5: [0, 7, 12] };
  /* 'Bm7' or 'A/G': the bass note near the bottom of a piano, and the chord close together around middle C. */
  function chord(name) {
    const [top, under] = name.split('/'), [, root, kind] = top.match(/^([A-G](?:#|b)?)(.*)$/), r = NAMES[root], low = NAMES[under || root];
    const notes = [...new Set(KINDS[kind].map(i => { let n = r + i; while (n < 57) n += 12; while (n > 68) n -= 12; return n; }))].sort((a, b) => a - b);
    return { name, bass: low + (low < 8 ? 36 : 24), root: r, notes };
  }

  /* Tunes, as [bar, beat, note, beats]. */
  const THEME = [[0, 0, 69, 1], [0, 1, 74, 1], [0, 2, 76, 1], [0, 3, 78, 1], [1, 0, 81, 3], [1, 3, 78, 1], [2, 0, 76, 1.5], [2, 1.5, 74, 0.5], [2, 2, 71, 2], [3, 0, 69, 3], [3, 3, 71, 1],
    [4, 0, 71, 1], [4, 1, 74, 1], [4, 2, 76, 1], [4, 3, 78, 1], [5, 0, 83, 2], [5, 2, 81, 1], [5, 3, 78, 1], [6, 0, 76, 2], [6, 2, 78, 1], [6, 3, 73, 1], [7, 0, 74, 4]];
  const WALTZ = [[0, 0, 78, 2], [0, 2, 81, 1], [1, 0, 78, 2], [1, 2, 74, 1], [2, 0, 83, 2], [2, 2, 81, 1], [3, 0, 79, 1], [3, 1, 76, 2], [4, 0, 78, 2], [4, 2, 74, 1], [5, 0, 73, 2], [5, 2, 69, 1], [6, 0, 71, 1], [6, 1, 74, 1], [6, 2, 79, 1], [7, 0, 76, 2], [7, 2, 73, 1],
    [8, 0, 78, 2], [8, 2, 81, 1], [9, 0, 78, 2], [9, 2, 74, 1], [10, 0, 83, 2], [10, 2, 86, 1], [11, 0, 85, 1], [11, 1, 81, 2], [12, 0, 78, 1], [12, 1, 76, 1], [12, 2, 74, 1], [13, 0, 71, 2], [13, 2, 74, 1], [14, 0, 76, 2], [14, 2, 73, 1], [15, 0, 74, 3]];
  const SANDS = [[0, 0, 69, 2], [0, 2, 70, 0.5], [0, 2.5, 69, 1.5], [1, 0, 67, 2], [1, 2, 70, 2], [2, 0, 69, 1], [2, 1, 67, 0.5], [2, 1.5, 66, 2.5], [3, 0, 67, 1], [3, 1, 63, 3], [4, 0, 74, 2], [4, 2, 72, 1], [4, 3, 70, 1], [5, 0, 70, 2], [5, 2, 67, 2], [6, 0, 72, 1], [6, 1, 70, 0.5], [6, 1.5, 67, 0.5], [6, 2, 63, 2], [7, 0, 66, 1], [7, 1, 62, 3]];
  const FALL = [[0, 0, 78, 2], [0, 2, 74, 2], [1, 0, 73, 1], [1, 1, 71, 3], [2, 0, 71, 2], [2, 2, 67, 2], [3, 0, 66, 4]];

  const SONG = 'D Gadd9 Em7 A Bm Gadd9 A D', PENTA = [62, 64, 66, 69, 71], GIANT = [64, 67, 69, 71, 74];
  /* beats: in a bar. hold: bars for each chord, and for each bar of the tune. */
  const SCENES = {
    yard: { bpm: 92, beats: 4, sets: { a: 'Dmaj7 Bm7 Gmaj7 A7 Dmaj7 F#m7 Gmaj7 A7', b: SONG }, plan: ['a keys bass', 'a keys bass brush pad', 'b keys bass brush theme', 'a keys pad', 'b bass brush keys pad theme', 'a pad drops', 'a pad drops'], lead: 'flute' },
    pad: { bpm: 72, beats: 4, sets: { a: 'Dsus2 Dsus2 Gadd9/D Gadd9/D Dsus2 Dsus2 Bm7 A7' }, plan: ['a pad drops', 'a pad clock drops', 'a pad clock hint', 'a pad'] },
    climb: { bpm: 126, beats: 4, sets: { a: 'Bm Gadd9 D A Bm Gadd9 Em7 A', b: SONG }, plan: ['a drive kick pad', 'a drive kick run pad', 'b drive kick run hats pad theme', 'a drive run hats pad', 'b drive kick run hats pad theme', 'a drive pad'], lead: 'brass' },
    space: { bpm: 66, beats: 4, hold: 2, sets: { a: 'Dmaj7 Bm7 Gmaj7 Dmaj7', b: SONG, c: 'Gmaj7 A/G Bm7 F#m7' }, plan: ['a pad drops', 'b pad sub theme', 'a pad', 'c pad drops', 'c pad arp sub', '- drops', 'b pad theme arp', 'a pad'], lead: 'glass' },
    moon: { bpm: 72, beats: 4, hold: 1, sets: { a: 'Gmaj7 A/G F#m7 Bm7 Gmaj7 A/G Em9 D' }, plan: ['a pad arp', 'a pad arp drops sub', 'a pad drops', '- drops'], },
    ice: { bpm: 58, beats: 4, hold: 2, sets: { a: 'Bm7 Gmaj7 Em7 F#m7' }, plan: ['a pad drops', 'a pad arp drops', 'a pad sub', '- drops'], high: 12 },
    sands: { bpm: 76, beats: 4, sets: { a: 'D Eb D Cm Gm Eb Cm D' }, plan: ['a pad toms', 'a pad toms theme', 'a pad', 'a pad toms theme bass'], tune: SANDS, lead: 'theremin' },
    giant: { bpm: 54, beats: 4, hold: 2, sets: { a: 'Em9 Cmaj7 Am7 Bm7' }, plan: ['a organ', 'a organ drops', 'a organ sub', '- drops'], scale: GIANT },
    fall: { bpm: 108, beats: 4, sets: { a: 'Bm Bm Gmaj7 Gmaj7 Em7 Em7 F#m7 F#m7' }, plan: ['a pulse pad', 'a pulse pad clock'] },
    meet: { bpm: 104, beats: 3, sets: { a: 'D Bm G A7 D F#m G A7 D Bm G A D Bm A D' }, plan: ['a oompah', 'a oompah theme pad', 'a oompah pad', 'a oompah theme bells pad'], tune: WALTZ, lead: 'flute' },
    home: { bpm: 80, beats: 4, sets: { a: SONG, b: 'Gmaj7 A/G D Bm7 Gmaj7 A7 D D' }, plan: ['a pad keys theme', 'b pad keys', 'b pad drops', 'a pad keys theme bass', 'b pad'], lead: 'glass' },
    lost: { bpm: 60, beats: 4, sets: { a: 'Bm Gmaj7 Em7 Bm' }, plan: ['a pad theme', '-'], tune: FALL, lead: 'glass', once: true }
  };

  function make(ctx, out, hall) {
    const N = noises(ctx);
    const node = (kind, set, to) => { const n = ctx['create' + kind](); for (const k in set) { if (n[k] instanceof AudioParam) n[k].value = set[k]; else n[k] = set[k]; } if (to) n.connect(to); return n; };
    /* Two sides of the room, so that chords are wide. Everything also goes to the hall, some of it more than the rest. */
    const side = pan => ctx.createStereoPanner ? node('StereoPanner', { pan }, out) : node('Gain', {}, out), L = side(-0.45), R = side(0.45), far = node('Gain', { gain: 0.7 }, hall), close = node('Gain', { gain: 0.22 }, hall);
    const to = (g, a, b) => { g.connect(a); if (b) g.connect(b); return g; };
    const swell = (t, gain, rise, hold, fall) => { const g = node('Gain', { gain: 0 }); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + rise); g.gain.setValueAtTime(gain, t + rise + hold); g.gain.exponentialRampToValueAtTime(gain * 0.001, t + rise + hold + fall); g.end = t + rise + hold + fall + 0.02; return g; };
    const osc = (type, f, t, g, detune = 0) => { const o = node('Oscillator', { type, frequency: f, detune }, g); o.start(t); o.stop(g.end); return o; };
    const hit = (t, gain, fall, pass, f, a, b) => { const g = to(swell(t, gain, 0.002, 0, fall), a, b), s = node('BufferSource', { buffer: N.white, loop: true }, node('BiquadFilter', { type: pass, frequency: f }, g)); s.start(t, Math.random() * 2); s.stop(g.end); };
    const wobble = (o, t, end, cents, after) => { const g = node('Gain', { gain: 0 }, o.detune), l = node('Oscillator', { frequency: 5.2 }, g); g.gain.setValueAtTime(0, t + after); g.gain.linearRampToValueAtTime(cents, t + after + 0.4); l.start(t); l.stop(end); };

    const I = {
      pad(notes, t, len, gain = 0.05, bright = 750) { notes.forEach((n, i) => { const g = swell(t, gain, Math.min(0.9, len * 0.35), len * 0.6, len * 0.5 + 0.6); to(g, i % 2 ? L : R, far); const f = node('BiquadFilter', { type: 'lowpass', frequency: bright, Q: 0.4 }, g); f.end = g.end; osc('sawtooth', hz(n), t, f, -6); osc('sawtooth', hz(n), t, f, 6); osc('sine', hz(n), t, f); }); },
      organ(notes, t, len, gain = 0.05) { notes.forEach((n, i) => { const g = to(swell(t, gain, 1.4, len * 0.6, len * 0.6), i % 2 ? L : R, far); osc('sine', hz(n), t, g); osc('sine', hz(n - 12), t, node2(g, 0.5), 4); osc('triangle', hz(n + 12), t, node2(g, 0.35)); osc('sine', hz(n + 19), t, node2(g, 0.15)); }); },
      keys(n, t, len, gain = 0.1, where = out) { const g = to(swell(t, gain, 0.004, 0, len), where, close), m = node('Gain', { gain: hz(n) * 1.8 }), o = osc('sine', hz(n), t, g); m.gain.setValueAtTime(hz(n) * 1.8, t); m.gain.exponentialRampToValueAtTime(hz(n) * 0.25, t + 0.35); m.connect(o.frequency); m.end = g.end; osc('sine', hz(n), t, m); },
      glass(n, t, len, gain = 0.07, where = out) { const g = to(swell(t, gain, 0.005, 0, Math.max(1.6, len * 1.3)), where, far); osc('sine', hz(n), t, g); const h = to(swell(t, gain * 0.45, 0.003, 0, 0.8), where, far); osc('sine', hz(n) * 2, t, h); const c = to(swell(t, gain * 0.07, 0.001, 0, 0.12), where); osc('sine', hz(n) * 5.4, t, c); },
      flute(n, t, len, gain = 0.075) { const g = to(swell(t, gain, 0.05, Math.max(0, len - 0.14), 0.22), out, far), o = osc('triangle', hz(n), t, g); wobble(o, t, g.end, 9, 0.3); const h = to(swell(t, gain * 0.12, 0.02, 0, 0.1), out, far), s = node('BufferSource', { buffer: N.white }, node('BiquadFilter', { type: 'bandpass', frequency: hz(n) * 2, Q: 3 }, h)); s.start(t); s.stop(h.end); },
      brass(n, t, len, gain = 0.06) { const g = to(swell(t, gain, 0.035, Math.max(0, len - 0.12), 0.2), out, far), f = node('BiquadFilter', { type: 'lowpass', Q: 0.8 }, g); f.end = g.end; f.frequency.setValueAtTime(600, t); f.frequency.linearRampToValueAtTime(2300, t + 0.09); f.frequency.setTargetAtTime(1300, t + 0.1, 0.3); wobble(osc('sawtooth', hz(n), t, f, -5), t, g.end, 6, 0.35); osc('square', hz(n - 12), t, node2(f, 0.35), 5); },
      theremin(n, t, len, gain = 0.07, from) { const g = to(swell(t, gain, 0.09, Math.max(0, len - 0.1), 0.2), out, far); for (const [type, k] of [['sine', 1], ['triangle', 0.25]]) { const o = osc(type, hz(n), t, node2(g, k)); if (from) { o.frequency.setValueAtTime(hz(from), t); o.frequency.exponentialRampToValueAtTime(hz(n), t + 0.16); } wobble(o, t, g.end, 24, 0.15); } },
      bass(n, t, len, gain = 0.1) { const g = to(swell(t, gain, 0.012, Math.max(0, len * 0.55), len * 0.4 + 0.05), out); osc('sine', hz(n), t, g); osc('triangle', hz(n + 12), t, node2(g, 0.45)); osc('sine', hz(n + 24), t, node2(g, 0.12)); },
      buzz(n, t, len, gain = 0.11) { const g = to(swell(t, gain, 0.006, len * 0.35, len * 0.45), out), f = node('BiquadFilter', { type: 'lowpass', Q: 2 }, g); f.end = g.end; f.frequency.setValueAtTime(1600, t); f.frequency.exponentialRampToValueAtTime(320, t + len * 0.7); osc('sawtooth', hz(n), t, f); osc('sine', hz(n), t, g); },
      kick(t, gain = 0.3) { const g = to(swell(t, gain, 0.002, 0, 0.2), out), o = osc('sine', 120, t, g); o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.09); },
      tom(t, f, gain = 0.2) { const g = to(swell(t, gain, 0.003, 0, 0.32), out, close), o = osc('sine', f, t, g); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.6, t + 0.2); hit(t, gain * 0.15, 0.04, 'lowpass', 1200, out); },
      hat(t, gain = 0.025, fall = 0.045) { hit(t, gain, fall, 'highpass', 7000, R); },
      brush(t, gain = 0.03, fall = 0.12) { hit(t, gain, fall, 'bandpass', 3800, L, close); },
      wood(t, f = 900, gain = 0.06) { const g = to(swell(t, gain, 0.001, 0, 0.06), R, close); osc('sine', f, t, g); osc('sine', f * 2.7, t, node2(g, 0.25)); }
    };
    function node2(g, gain) { const n = node('Gain', { gain }, g); n.end = g.end; return n; }

    /* Layers. s: the scene, c: the chord, t: when the bar starts, b: seconds in a beat, n: bars since the round began, chance: a dice for this bar */
    const arpUp = (c, i) => { const l = c.notes, k = l.length; return l[i % k] + 12 * Math.floor(i / k); };
    const LAYERS = {
      pad: ({ s, c, t, b, first, hold }) => { if (first) I.pad(c.notes, t, b * s.beats * hold, 0.04, 1150); },
      organ: ({ s, c, t, b, first, hold }) => { if (first) I.organ([c.bass + 12, ...c.notes], t, b * s.beats * hold, 0.055); },
      sub: ({ s, c, t, b, first, hold }) => { if (first) I.bass(c.bass, t, b * s.beats * hold * 0.9, 0.075); },
      bass: ({ c, t, b, n }) => { I.bass(c.bass, t, b * 1.4); I.bass(c.bass + (n % 2 ? 7 : 0), t + b * 2, b * 0.9, 0.08); if (n % 2) I.bass(c.bass + 12, t + b * 3.5, b * 0.4, 0.06); },
      keys: ({ c, t, b, n }) => { for (const [at, i] of n % 2 ? [[0, 0], [0.5, 2], [1.5, 1], [2, 3], [3, 2]] : [[0, 0], [1, 1], [1.5, 2], [2.5, 3], [3.5, 1]]) I.keys(arpUp(c, i), t + at * b, b * 1.6, 0.1, at % 1 ? L : R); },
      arp: ({ s, c, t, b }) => { for (let i = 0; i < s.beats * 2; i++) I.glass(arpUp(c, [0, 2, 1, 3, 2, 4, 3, 1][i % 8]) + (s.high || 0), t + i * b / 2, b, 0.021, i % 2 ? L : R); },
      drops: ({ s, t, b, chance }) => { const l = s.scale || PENTA; for (let i = 0; i < s.beats; i++) if (chance() < 0.3) I.glass(l[Math.floor(chance() * l.length)] + 12 + (chance() < 0.3 ? 12 : 0) + (s.high || 0) / 2 * (chance() < 0.5 ? 2 : 0), t + (i + (chance() < 0.4 ? 0.5 : 0)) * b, 2.2, 0.034 + 0.016 * chance(), chance() < 0.5 ? L : R); },
      drive: ({ c, t, b }) => { for (let i = 0; i < 8; i++) I.buzz(c.bass + (i === 3 || i === 6 ? 12 : 0), t + i * b / 2, b / 2, i % 2 ? 0.045 : 0.07); },
      run: ({ c, t, b }) => { for (let i = 0; i < 16; i++) I.keys(arpUp(c, [0, 1, 2, 3, 4, 3, 2, 1][i % 8]) + 12, t + i * b / 4, b * 0.6, i % 4 ? 0.026 : 0.04, i % 2 ? L : R); },
      kick: ({ t, b }) => { for (let i = 0; i < 4; i++) I.kick(t + i * b, i % 2 ? 0.12 : 0.18); },
      hats: ({ t, b, n }) => { for (let i = 0; i < 8; i++) I.hat(t + i * b / 2, i % 2 ? 0.03 : 0.014, i === 7 && n % 2 ? 0.14 : 0.045); for (const i of [1, 3]) I.brush(t + i * b, 0.06, 0.14); },
      brush: ({ t, b }) => { for (let i = 0; i < 4; i++) { I.brush(t + i * b, i % 2 ? 0.032 : 0.014); I.brush(t + (i + 0.62) * b, 0.012, 0.06); } I.wood(t + 2.62 * b, 820, 0.028); },
      clock: ({ s, t, b }) => { for (let i = 0; i < s.beats; i++) I.wood(t + i * b, i % 2 ? 700 : 940, 0.03); },
      hint: ({ t, b, n }) => { if (n % 4 === 2) [69, 74, 76, 78].forEach((x, i) => I.glass(x, t + i * b, b * 2, 0.045)); if (n % 4 === 3) I.glass(81, t, b * 4, 0.05); },
      toms: ({ t, b, n }) => { for (const [at, f, g] of n % 2 ? [[0, 92, 0.2], [1.5, 120, 0.1], [2, 92, 0.13], [3, 150, 0.1], [3.5, 120, 0.09]] : [[0, 92, 0.2], [1.5, 120, 0.12], [2.5, 92, 0.12]]) I.tom(t + at * b, f, g); },
      pulse: ({ c, t, b, n }) => { for (let i = 0; i < 8; i++) I.buzz(c.bass + 12, t + i * b / 2, b * 0.4, i % 4 ? 0.035 : 0.075); I.kick(t, 0.2); I.kick(t + b * 0.5, 0.11); if (n % 4 === 3) for (let i = 0; i < 4; i++) I.wood(t + (3 + i / 4) * b, 600 + 60 * i, 0.02 + 0.006 * i); },
      oompah: ({ c, t, b, n }) => { I.bass(c.bass + (n % 2 ? 7 : 0), t, b * 0.9, 0.1); for (const i of [1, 2]) c.notes.slice(0, 3).forEach((x, j) => I.keys(x, t + i * b, b * 0.9, 0.055, j % 2 ? L : R)); },
      bells: ({ c, t, b, n }) => { if (n % 2) c.notes.slice(0, 3).forEach((x, i) => I.glass(x + 24, t + i * b, b * 2, 0.016)); },
      theme: ({ s, t, b, n, hold }) => {
        const tune = s.tune || THEME, scale = hold; // a slow scene plays the tune slowly
        tune.forEach(([bar, beat, x, len], i) => { const at = (bar * s.beats + beat) * scale - n * s.beats; if (at >= 0 && at < s.beats) I[s.lead](x + (s.lead === 'brass' ? -12 : 0), t + at * b, len * scale * b, { glass: 0.15, brass: 0.1 }[s.lead], i && s.lead === 'theremin' ? tune[i - 1][2] : undefined); });
      }
    };

    /* How a scene is laid out: the round and the bar within it, for the nth bar since the scene began. */
    function place(s, n) {
      const hold = s.hold || 1; let round = 0;
      for (;; round++) {
        const [set, ...layers] = s.plan[s.once ? Math.min(round, s.plan.length - 1) : round % s.plan.length].split(' '), names = set === '-' ? null : s.sets[set].split(' '), bars = (names ? names.length : 4) * hold;
        if (n < bars) return { layers, names, n, bars, round, hold }; n -= bars;
      }
    }
    /* Plays bar number `count` of a scene from time t, and returns how many seconds it lasts. */
    function bar(name, count, t) {
      const s = SCENES[name], b = 60 / s.bpm, p = place(s, count), chance = dice(count * 7919 + name.length * 101), c = p.names && chord(p.names[Math.floor(p.n / p.hold)]);
      for (const l of p.layers) if (LAYERS[l]) LAYERS[l]({ s, c, t, b, n: p.n, first: p.n % p.hold === 0, hold: p.hold, chance });
      return s.beats * b;
    }
    return { bar, place };
  }
  /* A hall to echo in: noise that dies away. */
  function hall(ctx, seconds = 2.6) {
    const random = dice(5), b = ctx.createBuffer(2, Math.floor(seconds * ctx.sampleRate), ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let y = 0; for (let i = 0; i < d.length; i++) { const k = i / d.length; y += (random() * 2 - 1 - y) * (0.9 - 0.6 * k); d[i] = y * (1 - k) ** 2.6 * Math.min(1, i / 200); } }
    const c = ctx.createConvolver(); c.buffer = b; return c;
  }
  return { make, hall, chord, SCENES, THEME, WALTZ, SANDS, FALL };
})();
if (typeof module === 'object') module.exports = Score;
