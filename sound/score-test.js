/* node score-test.js: tunes and layers against the chords. Finds long notes a half step above a note of the chord, which sound wrong,
   and makes sure that every scene names real layers and chords and that the tunes fill their bars. */
global.Voices = require('./voices.js'); const S = require('./score.js'); let bad = 0; const say = s => { bad++; console.log(s); };
const fake = () => { const p = { value: 0 }; for (const k of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime']) p[k] = (v, t) => { if (!Number.isFinite(v) || !Number.isFinite(t) || t < 0) throw new Error(`${k}(${v}, ${t})`); if (k[0] === 'e' && !(v > 0)) throw new Error('exponential to ' + v); }; return p; };
global.AudioParam = class {}; let nodes = 0;
const ctx = new Proxy({ sampleRate: 8000, currentTime: 0, createBuffer: (c, n) => { const d = [...Array(c)].map(() => new Float32Array(n)); return { getChannelData: i => d[i] }; } }, { get: (o, k) => o[k] ?? (/^create(Gain|Oscillator|BiquadFilter|BufferSource|StereoPanner)$/.test(k) ? () => { nodes++; return new Proxy({ connect() {}, start() {}, stop(t) { if (!(t > 0)) throw new Error('stop at ' + t); } }, { get: (n, q) => q in n ? n[q] : (n[q] = fake()), set: (n, q, v) => { n[q] = v && v.setValueAtTime ? v : typeof v === 'number' && q !== 'end' ? Object.assign(fake(), { value: v }) : v; return true; } }); } : undefined) });
const score = S.make(ctx, {}, {});
for (const [name, s] of Object.entries(S.SCENES)) {
  let t = 0, bars = 0, most = 0; const rounds = s.once ? 3 : s.plan.length;
  for (let i = 0; score.place(s, i).round < rounds; i++, bars++) { nodes = 0; try { t += score.bar(name, i, t); } catch (e) { say(`${name} bar ${i}: ${e.message}`); break; } most = Math.max(most, nodes); }
  console.log(name.padEnd(6), `${bars} bars, ${Math.round(t)} s before it repeats, at most ${most} nodes in a bar`);
  const tune = s.tune || S.THEME;
  for (const p of new Set(s.plan.filter(p => / theme/.test(p)).map(p => p[0]))) {
    const chords = s.sets[p].split(' ').map(S.chord); if (Math.max(...tune.map(x => x[0])) >= chords.length) say(`${name}: tune longer than ${p}`);
    for (const [bar, beat, note, len] of tune) {
      if (beat + len > s.beats) say(`${name} ${p}: note over the bar line in bar ${bar}`); const c = chords[bar], all = [...c.notes, c.bass].map(n => n % 12);
      if (len >= 1 && !all.includes(note % 12) && all.includes((note + 11) % 12)) say(`${name} ${p} bar ${bar + 1}: ${note} grates over ${c.name}`);
      if (beat === 0 && len >= 2 && !all.includes(note % 12) && ![2, 9].includes((note - c.root + 120) % 12)) console.log(`  ${name} ${p} bar ${bar + 1}: ${note} leans on ${c.name}`);
    }
  }
}
console.log(bad ? bad + ' problems' : 'no problems'); process.exitCode = bad ? 1 : 0;
