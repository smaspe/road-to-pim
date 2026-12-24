/* The end of a flight that came home: a card that says so, what it brought, and what to do next.
   It opens by itself once a ship stands still on Loam and cannot take off again. For any other ship, and after "Stay here",
   it waits behind a button in the guide. Nothing stops meanwhile, so a player who stays loses nothing.

   Arrival.report(sim)  set by whoever keeps score (career), or null:
     { won: 'Earned: ...', next: 'fly above 20 km and land safely', short: this rocket cannot do that,
       unlock: { label, run } when there is something to unlock } */
const Arrival = (() => {
  'use strict';
  const $ = id => document.getElementById(id), REST = 1.6, GUARD = 0.6; // seconds: standing still before it opens, and deaf to keys after that
  const { Units } = Guide;
  let api = null, still = 0, done = false, shown = null; // done: this landing has had its card; shown: seconds it has been open
  const home = s => !s.over && s.launched && s.vessel.landed && s.body === Physics.planet && s.maxAlt > 1000 && !Coach.on;
  const flies = s => s.vessel.engines().length > 0; // it could take off again
  function close() { if (shown === null) return; shown = null; $('home').hidden = true; document.activeElement?.blur(); }
  function open(sim) {
    const r = Arrival.report && Arrival.report(sim), put = (id, t) => { $(id).textContent = t || ''; $(id).hidden = !t; };
    put('homehead', api.title()); put('homesay', `Landed in ${sim.region.name} after ${Units.time(sim.t - sim.since)}. Highest point: ${Units.dist(sim.maxAlt)}.`);
    put('homewon', r && r.won); put('homenext', r && r.next && `Next: ${r.next}.${r.short ? ' This rocket is too weak for that.' : ''}`);
    const again = { id: 'homeagain', label: 'Fly again', run: api.again }, build = window.toBuilder ? { id: 'homebuild', label: 'Back to builder', run: window.toBuilder } : { id: 'homebuild', label: 'Choose a rocket', run: api.choose };
    const list = [...(r && r.unlock ? [{ id: 'homeunlock', ...r.unlock }] : []), ...(r && r.short ? [build, again] : [again, build]), { id: 'homestay', label: 'Stay here', run() {} }];
    $('homedo').replaceChildren(...list.map((b, i) => Object.assign(document.createElement('button'), { type: 'button', id: b.id, className: i ? 'plain' : 'go', textContent: b.label, onclick() { if (shown === null || shown < GUARD) return; close(); b.run(); } })));
    done = true; shown = 0; $('home').hidden = false; api.quiet(); $('homedo').firstChild.focus({ preventScroll: true });
  }
  return {
    report: null, init(a) { api = a; }, get open() { return shown !== null; }, can: home, flies,
    show(sim) { if (home(sim) && shown === null) open(sim); },
    reset() { close(); still = 0; done = false; }, // another flight begins
    /* busy(): something else has the player's attention, such as a base nearby or the map */
    tick(sim, dt, busy) {
      if (!home(sim)) { close(); still = 0; done = false; return; }
      if (shown !== null) { shown += dt; return; }
      if (done || flies(sim)) return;
      still = busy() ? 0 : still + dt; if (still > REST) open(sim);
    },
    /* Keys while it is open. True when the key has done its work here. */
    key(k) {
      if (shown === null) return false;
      if (k === 'Escape' || k === 'p') { close(); return true; }
      if (k === 'b') { $('homebuild').click(); return true; }
      if (k === 'r') { $('homeagain').click(); return true; }
      return k !== 'Tab' && (shown < GUARD || k !== 'Enter' && k !== ' '); // Enter and Space work the buttons
    }
  };
})();
