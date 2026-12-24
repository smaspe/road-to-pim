/* The crew on the screen: the window in which people move between ships, those who cross the ground to another one, and the
   questions asked before somebody is left behind. Reads the sim and calls the methods of crew.js.
   One click picks somebody up, the next puts them down: on a free seat, or in the place of somebody else. */
const CrewView = (() => {
  'use strict';
  const $ = id => document.getElementById(id), make = (tag, to, more = {}) => { const e = Object.assign(document.createElement(tag), more); to?.append(e); return e; };
  const seatsOf = p => `${p.name}, ${p.crew.length || 'nobody'} in ${p.seats} ${p.seats === 1 ? 'seat' : 'seats'}`;
  let api = null, sim = null, held = null, empty = false, trips = [], warned = null; // empty: nobody was aboard when the window opened; held: who has been picked up; trips: who is out on the ground; warned: the stage we have asked about

  /* ---------- The window ---------- */
  const everybody = all => all.flatMap(q => q.parts.flatMap(p => p.crew));
  function say(words, bad) { $('crewsay').textContent = words; $('crewsay').className = bad ? 'bad' : ''; }
  function hint(all) {
    const room = all.some(q => q.parts.some(Crew.free)), places = all.reduce((n, q) => n + q.parts.length, 0);
    if (held) return `Pick a ${room ? 'free seat' : 'seat'} for ${held.name}${everybody(all).length > 1 ? ', or somebody to change places with' : ''}.`;
    if (places < 2) return `There is nowhere else to sit. ${all.length > 2 ? 'The other ships have' : 'The other ship has'} no seats.`;
    return room ? 'Pick somebody, then the seat they should take.' : 'Every seat is taken, but two people can change places: pick one, then the other. In the builder, a rocket can go up with a seat free.';
  }
  function draw(note, focus) {
    const all = sim.quarters(), places = all.reduce((n, q) => n + q.parts.length, 0), list = $('crewlist'), top = list.scrollTop; list.textContent = ''; if (held && !everybody(all).includes(held)) held = null;
    for (const q of all) {
      const li = make('li', list), head = make('header', li), flies = Crew.flies(q.v.parts); li.className = q.ours ? 'ours' : '';
      make('h3', head, { textContent: q.name });
      if (q.ours) make('span', head, { textContent: 'You are flying this' });
      else if (q.pod) { const b = make('button', head, { type: 'button', textContent: 'Fly this', disabled: !flies, title: flies ? '' : 'Somebody has to be aboard' }); b.onclick = () => fly(q); }
      for (const p of q.parts) {
        const row = make('div', li, { className: 'cabin' }); row.setAttribute('role', 'group'); row.setAttribute('aria-label', `${q.name}: ${seatsOf(p)}`);
        make('canvas', row, { className: 'pic', width: 120, height: 88 }).setAttribute('aria-hidden', 'true'); picture(row.firstChild, p);
        make('small', row, { textContent: p.name }); const seats = make('div', row, { className: 'seats' });
        for (let n = 0; n < p.seats; n++) seat(seats, p, p.crew[n], places, focus);
      }
      if (!q.parts.length) make('p', li, { textContent: 'No seats. The probe flies by itself.' });
      else if (!flies) make('p', li, { textContent: 'Nobody is aboard, so it cannot fly.', className: 'bad' });
    }
    list.scrollTop = top; say(note || hint(all));
  }
  /* The part itself, with those who sit in it at its windows. */
  function picture(canvas, p) {
    const c = canvas.getContext('2d'), odd = (p.turn || 0) & 1, w = odd ? p.h : p.w, h = odd ? p.w : p.h, z = Math.min(20 * Math.floor(Math.min(canvas.width / w, canvas.height / h) / 20 * 2) / 2, 60);
    c.translate(canvas.width / 2, canvas.height / 2); c.scale(z, z); Art.part(c, { ...p, turn: 0, w, h }, z);
  }
  function seat(to, p, c, places, focus) { // places: how many cabins there are to choose from
    const b = make('button', to, { type: 'button', className: 'seat' }), here = held && p.crew.includes(held); b.dataset.hush = '';
    make('img', b, { alt: '', src: Art.url('window-' + (c ? c.face : 'empty')) }); make('span', b, { textContent: c ? c.name : 'free' });
    if (c) b.setAttribute('aria-pressed', c === held); b.classList.toggle('open', !!held && !here && !c); b.classList.toggle('trade', !!held && !here && !!c);
    b.disabled = places < 2 || (!c && !held); b.title = !held || here ? '' : c ? `${held.name} and ${c.name} change places` : `${held.name} goes here`;
    b.setAttribute('aria-label', c ? c.name + (held && !here ? `, change places with ${held.name}` : '') : `Free seat${held ? ` for ${held.name}` : ''}`);
    b.onclick = () => click(p, c); if (focus && focus === c) { b.focus({ preventScroll: true }); requestAnimationFrame(() => b.focus({ preventScroll: true })); }
  }
  function click(p, c) {
    if (!held || (c && p.crew.includes(held))) { held = held === c ? null : c; Sound.play(held ? 'lift' : 'set'); return draw('', c); } // pick up, put back, or somebody else from the same cabin
    const who = held, no = c ? sim.swap(who, c) : sim.sendTo(who, p); held = null; if (no) { draw('', who); return say(no, true); }
    Sound.play('set'); warned = null; draw(told(who, c), who); api.keep();
  }
  /* What has just happened, and what it means for the ship that somebody left. */
  function told(who, other) {
    const all = sim.quarters(), at = sim.where(who).q; if (other) return `${who.name} is in ${at.name} now, and ${other.name} in ${sim.where(other).q.name}.`;
    const next = sim.adrift && !empty && all.find(q => q.own === sim.lastTo && q.pod && Crew.flies(q.v.parts)); return `${who.name} is in ${at.name} now.${sim.adrift ? ` Nobody is left to fly ${sim.nameOf(sim.vessel)}${next ? `, so you go on with ${next.name}` : ''}.` : ''}`;
  }
  const homeward = () => { if (sim.vessel.landed && sim.goal === sim.body.id) sim.goal = 'osta'; }; // it has arrived already, so it can only leave
  function fly(q) {
    if (q.aboard) sim.flyPod(q.pod); else { const s = sim.ships.find(s => s.v === q.v), no = s ? sim.flyShip(sim.shipId(s)) : 'That ship is gone.'; if (no) return say(no, true); if (q.pod.own !== sim.own) sim.flyPod(q.pod); }
    held = null; homeward(); api.keep(); $('crewbox').close(); api.toast(`You are flying ${sim.book[sim.own].name}`, true);
  }
  /* Opens the window, or says why there is nothing to do. */
  function open(s) {
    sim = s; held = null; empty = s.adrift; const no = sim.seated, all = no ? [] : sim.quarters(); if (no) return api.toast(no);
    if (all.length < 2 && all.reduce((n, q) => n + q.parts.length, 0) < 2) return api.toast(all[0]?.parts.length ? 'Nobody can change ships here. Dock with one, or land beside one' : 'Nobody is aboard');
    api.pause(true); draw(); $('crewbox').showModal(); ($('crewlist').querySelector('.seat:enabled') || $('crewdone')).focus();
  }
  function closed() {
    held = null; const from = sim.adrift && !empty && sim.nameOf(sim.vessel), to = from && sim.handOver(); api.pause(false);
    if (to) { homeward(); api.keep(); api.toast(`Nobody is left in ${from}. You are flying ${to}`, true); }
  }

  /* ---------- Before a stage ---------- */
  /* True when the pilot has to think again: the stage would leave somebody behind. The second press goes ahead. */
  function ask(s) {
    if (s.adrift && !s.over) { api.toast('Nobody is aboard to fly this ship'); return true; }
    const left = s.launched && s.leavesBehind(), key = left && `${s.own}:${s.stage}:${left.people}`; if (!left || warned === key) { warned = null; return false; }
    warned = key; api.toast(`${left.people.length ? `${Crew.list(left.people)} ${left.people.length > 1 ? 'sit' : 'sits'} in the part you are about to drop` : 'Nobody would be left to fly the ship'}. C moves people, Space drops it anyway`); return true;
  }

  /* ---------- In the flight view ---------- */
  function news(s, e) { if (e.walk) trips.push({ ...e, t: null, n: trips.length }); }
  const PACE = 9, HOP = 2.6; // metres a second, metres from one hop to the next. The ground is far too light to walk on
  /* Those who cross the ground, in long hops. at: world to screen, z: pixels per metre. */
  function walkers(ctx, s, at, z) {
    trips = trips.filter(w => {
      const [a, b] = w.walk; if (s.over || !a.landed || !b.landed || ![s.vessel, ...s.ships.map(x => x.v)].includes(a) || s.t < (w.t ?? 0) - 1) return false;
      w.t ??= s.t + 0.35 * w.n; const go = s.t - w.t; if (go < 0) return true;
      const A = Physics.placeOf(s.body, a.x, a.y, s.t), B = Physics.placeOf(s.body, b.x, b.y, s.t), R = s.body.radius, d = Physics.wrap(B - A) * R, way = Math.sign(d), all = Math.abs(d), done = go * PACE; if (done >= all) return false;
      const place = A + way * done / R, up = place + Physics.turnOf(s.body, s.t), k = done / HOP % 1, r = R + Physics.heightAt(s.body, place) + 3.2 * k * (1 - k), [x, y] = at(r * Math.cos(up), r * Math.sin(up));
      Art.draw(ctx, `astronaut-${w.face}-${k > 0.12 && k < 0.88 ? 'wave' : 'stand'}`, x, y, Math.max(1, 9 / z) * z * (k > 0.12 && k < 0.88 ? 1.3 : 1), 1, { turn: s.up - up, flip: way > 0 }); return true;
    });
  }

  function init(a) { api = a; $('crewbox').addEventListener('close', closed); $('crewbox').addEventListener('keydown', e => { if (e.key.toLowerCase() === 'c' && !e.repeat) { e.stopPropagation(); $('crewbox').close(); } }); } // C again closes it
  return { init, open, ask, news, walkers };
})();
