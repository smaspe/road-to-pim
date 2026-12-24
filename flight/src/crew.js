/* People: who sits where, and moving them between ships that are docked or stand together on the ground.
   No drawing, no DOM. docking.js and base.js build on it.

   part.seats   how many can sit or live in a part
   part.crew    who does, as a list of { name, face, own, been }
                face  1 to 3, which of the three drawn faces
                own   the launch they went up in
                been  what they have been through: written and read by the career alone
   A ship flies with anybody aboard, wherever they sit, or with a pod that has no seats: a probe. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(require('./physics.js'));
  else root.Crew = make(root.Physics);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { Sim } = P, FACES = 3;
  // No more than 7 letters each, to fit under a seat, and none that is also a world or a rocket.
  const NAMES = 'Ada Kofi Ines Bram Zuri Lena Theo Omar Maya Finn Tariq Cleo Otis Nia Suri Hugo Idris Pia Emil Dara Hana Milo Jonas Yara Luca Amari Vera Nils Rafi Rosa Goran Kwame Gala Pavel Boaz Tove Udo Samir Cora Wim Tunde Anouk Ravi Andre Uma Joost Malik Elif'.split(' ');

  const cabins = v => v.parts.filter(p => p.seats), aboard = v => v.parts.flatMap(p => p.crew || []), people = v => v.parts.reduce((n, p) => n + (p.crew ? p.crew.length : 0), 0);
  const free = p => p.seats - p.crew.length;
  const probe = p => p.kind === 'pod' && !p.seats;
  const flies = parts => parts.some(p => probe(p) || p.crew && p.crew.length > 0);
  const list = names => names.length < 2 ? names.join('') : names.length > 3 ? `${names[0]}, ${names[1]} and ${names.length - 2} others` : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

  const crew = {
    /* Everybody takes a seat on the pad. Names are free again once somebody is home. */
    board() {
      const taken = new Set(this.ships.flatMap(s => aboard(s.v)).map(c => c.name)), all = (function* () { for (let n = 1; ; n++) for (const [i, name] of NAMES.entries()) yield { name: n > 1 ? `${name} ${n}` : name, face: i % FACES + 1 }; })();
      for (const p of cabins(this.vessel)) {
        p.crew = []; while (p.crew.length < (p.goes ?? p.seats)) { const c = all.next().value; if (!taken.has(c.name)) p.crew.push({ ...c, own: p.own, been: {} }); }
      }
    },
    /* Ships saved before people had names: every seat was taken, and everybody had seen what their ship had. */
    enlist() {
      const old = [this.vessel, ...this.ships.map(s => s.v)].flatMap(v => v.parts).filter(p => p.people && !p.seats); if (!old.length) return;
      const names = new Set([this.vessel, ...this.ships.map(s => s.v)].flatMap(aboard).map(c => c.name)); let i = 0;
      for (const p of old) {
        const log = p.own === this.own ? this.log : this.book[p.own] && this.book[p.own].log; p.seats = p.people; p.crew = []; delete p.people;
        while (p.crew.length < p.seats) { const n = i++, name = NAMES[n % NAMES.length] + (n < NAMES.length ? '' : ' ' + (Math.floor(n / NAMES.length) + 1)); if (!names.has(name)) p.crew.push({ name, face: n % NAMES.length % FACES + 1, own: p.own, been: { ...(log && log.been) } }); }
      }
    },

    /* Nobody aboard can fly the ship. It drifts, and answers to nothing. */
    get adrift() { const v = this.vessel; return v.parts.length > 0 && !flies(v.parts); },

    /* --- where people can go --- */
    /* The ships to move between: ours, those docked with it, and those that stand at the same base. Each is
       { own, name, v, parts: its seats, pod, ours: it is the one being flown, aboard: joined to it }. Ours comes first, then the nearest. */
    quarters() {
      const v = this.vessel, base = this.baseHere && this.baseHere(), out = [];
      for (const u of base ? [v, ...base.list.filter(u => u !== v).sort((a, b) => far(this, a) - far(this, b))] : [v]) {
        for (const own of [...new Set(u.parts.map(p => p.own))].sort((a, b) => (b === this.own) - (a === this.own) || a - b)) {
          const parts = u.parts.filter(p => p.own === own); if (parts.some(p => p.seats || p.kind === 'pod')) out.push({ own, name: this.book[own].name, v: u, parts: cabins({ parts }), pod: parts.find(p => p.kind === 'pod') || null, ours: own === this.own, aboard: u === v });
        }
      }
      return out;
    },
    /* Why nobody can move now, or null. */
    get seated() { return this.over ? 'The flight is over.' : !this.launched ? 'Everybody is strapped in for the launch.' : this.latch ? 'Wait until the ports are locked.' : null; },
    where(c) { for (const q of this.quarters()) for (const p of q.parts) if (p.crew.includes(c)) return { q, p }; return null; },
    /* Send somebody to a part with a free seat. Returns null, or the reason it cannot be done. */
    sendTo(c, part) {
      const no = this.seated, from = this.where(c), to = this.quarters().find(q => q.parts.includes(part)); if (no) return no;
      if (!from || !to) return 'They cannot get there.'; if (from.p === part) return null; if (!free(part)) return 'Every seat there is taken.';
      from.p.crew.splice(from.p.crew.indexOf(c), 1); part.crew.push(c); this.went([[c, from.q, to]]); return null;
    },
    /* Two people change places. */
    swap(a, b) {
      const no = this.seated, x = this.where(a), y = this.where(b); if (no) return no; if (!x || !y) return 'They cannot get there.'; if (x.p === y.p) return null;
      x.p.crew[x.p.crew.indexOf(a)] = b; y.p.crew[y.p.crew.indexOf(b)] = a; this.went([[a, x.q, y.q], [b, y.q, x.q]]); return null;
    },
    /* moved: { who, from, to: launches, walk: [ship, ship] when they cross the ground } */
    went(trips) { for (const [c, a, b] of trips) if (a.own !== b.own) { this.lastTo = b.own; this.events.push({ type: 'moved', who: c.name, face: c.face, from: a.own, to: b.own, name: b.name, walk: a.v === b.v ? null : [a.v, b.v] }); } },
    /* Nobody is left to fly our ship, but somebody at the base can fly theirs: go on with that one. Returns its name, or null. */
    handOver() {
      if (!this.adrift || this.over) return null;
      const can = this.quarters().filter(q => !q.aboard && q.v.root && flies(q.v.parts)), q = can.find(q => q.own === this.lastTo) || can[0]; if (!q) return null;
      const s = this.ships.find(s => s.v === q.v); return s && this.flyShip(this.shipId(s)) === null ? this.nameOf(this.vessel) : null;
    },
    /* What the next stage would leave behind: { people: names in what falls away, pilot: false when nobody would be left to fly }, or null when all is well. */
    leavesBehind() {
      const v = this.vessel, stages = this.rocket.stages, ids = stages.slice(this.stage).find(s => s.some(id => v.part(id))); if (!ids || !cabins(v).length) return null;
      const cut = new Set(ids.filter(id => { const p = v.part(id); return p && p.kind === 'decoupler' && p.parent !== null; })); if (!cut.size) return null;
      const near = new Map(v.parts.map(p => [p.id, []])), join = (a, b) => { if (near.has(a) && near.has(b)) { near.get(a).push(b); near.get(b).push(a); } };
      for (const p of v.parts) if (!cut.has(p.id)) join(p.id, p.parent); for (const l of v.links) join(...l);
      const stay = new Set([v.root ? v.root.id : v.parts[0].id]); for (const id of stay) for (const n of near.get(id)) stay.add(n);
      const people = aboard({ parts: v.parts.filter(p => !stay.has(p.id)) }).map(c => c.name), pilot = flies(v.parts.filter(p => stay.has(p.id)));
      return people.length || !pilot ? { people, pilot } : null;
    }
  };
  const far = (sim, v) => Math.hypot(v.x - sim.vessel.x, v.y - sim.vessel.y);
  const HOOKS = ['board', 'enlist', 'adrift']; // placeholders in physics.js that this file fills in
  for (const k of Object.keys(Object.getOwnPropertyDescriptors(crew))) if (k in Sim.prototype && !HOOKS.includes(k)) throw new Error(`crew.js would replace Sim.${k}`);
  Object.defineProperties(Sim.prototype, Object.fromEntries(Object.entries(Object.getOwnPropertyDescriptors(crew)).map(([k, d]) => [k, { ...d, enumerable: false }])));

  return { NAMES, cabins, aboard, people, free, flies, list };
});
