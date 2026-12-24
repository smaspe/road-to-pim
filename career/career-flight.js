/* career-flight.js: career mode in the flight page. Watches the flight, tells the builder page
 * what was achieved, and shows goals and rewards. A flight with no log is sandbox: all hidden. */
if (window.parent !== window) {
  const C = Career, sky = document.getElementById('sky');
  const FLASK = '<svg viewBox="0 0 20 20" width="1em" height="1em" aria-hidden="true"><path d="M7 2h6M8 2v5.5L3.4 15a2 2 0 001.7 3h9.8a2 2 0 001.7-3L12 7.5V2" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><path d="M6.4 12.5h7.2l2 3.6H4.4z" fill="currentColor"/></svg>';
  let state = null, known = new Set(), queue = [], drawn = '', played = 0, last = 0;
  const tell = more => window.parent.postMessage({ career: { id: state.id, earned: [], ...more } }, '*');

  const panel = document.createElement('details'); panel.id = 'goals'; panel.hidden = true; panel.open = true;
  const prize = document.createElement('div'); prize.id = 'prize'; prize.setAttribute('role', 'status');
  // The goals share the left side with the list of controls, which scrolls when there is little room.
  const left = document.createElement('div'); left.id = 'left'; document.getElementById('end').before(left, prize);
  left.append(document.getElementById('keys'), panel);
  // Keep keys such as Space for the rocket after a click on the panel.
  panel.addEventListener('click', e => { if (e.target.closest('button')) toTree(); setTimeout(() => document.activeElement?.blur()); });
  const toTree = () => { window.toBuilder(); window.parent.postMessage({ career: { tree: true } }, '*'); };
  // After a crash the goals are behind the message, so the message gets the button too.
  const after = document.createElement('button'); after.type = 'button'; after.onclick = toTree; after.hidden = true;
  document.getElementById('again').parentNode.append(after);

  addEventListener('message', e => {
    if (e.source !== window.parent || e.data?.career?.state === undefined) return;
    state = C.read(e.data.career.state); known = new Set(state?.earned); queue = []; drawn = '';
  });
  window.parent.postMessage({ career: { hello: true } }, '*');

  Physics.Sim.watch = sim => {
    const on = !!(sim.log && state && sim.log.id === state.id);
    panel.hidden = !on;
    if (!on) { after.hidden = true; return; }
    // Time at the controls, by the clock on the wall. Time warp does not count, and nor does a page that stood still.
    const now = performance.now(); played += Math.min(now - last, 500) / 1000; last = now;
    if (played >= 5) { tell({ played }); played = 0; }
    const flew = sim.log.flew, got = C.watch(sim, known);
    if (sim.log.flew && !flew) tell({ flights: 1 });
    if (got.length) {
      state = got.reduce(C.earn, state); sim.log.won = [...(sim.log.won || []), ...got];
      tell({ earned: got });
      queue.push(...got); if (!prize.className) show();
    }
    draw(sim);
  };

  // What the guide in flight works towards. The flight page asks for it.
  Hop.task = sim => sim.log && state && sim.log.id === state.id ? C.task(state, sim) : null;

  // The card after a safe landing: what the flight earned, and what comes next.
  const list = a => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`;
  Arrival.report = sim => {
    if (!sim.log || !state || sim.log.id !== state.id) return null;
    const won = (sim.log.won || []).map(C.goal).filter(Boolean), chapter = C.CHAPTERS.find(c => won.some(g => g.id === c.goal)), step = C.task(state, { launched: false, log: {} }), can = Hop.reach(sim.rocket), goal = C.next(state)[0], open = C.NODES.filter(n => !C.blocked(state, n.id));
    return {
      won: won.length ? `Earned: ${list(won.map(g => g.name))}, +${won.reduce((t, g) => t + g.science, 0)} science.${chapter ? C.finished(state) ? ' You finished the career!' : ` Chapter complete: ${chapter.name}.` : ''}` : '',
      next: step ? step.say : goal && !C.finished(state) ? goal.how.replace(/\.$/, '').replace(/^./, x => x.toLowerCase()) : '',
      short: !!step && !can.orbit && (step.orbit || can.top < step.high),
      unlock: open.length ? { label: `Unlock ${open.length > 1 ? 'new parts' : open[0].name}`, run: toTree } : null
    };
  };

  function show() {
    const g = C.goal(queue.shift());
    if (!g) { prize.className = ''; return; }
    const c = C.CHAPTERS.find(x => x.goal === g.id), done = !c ? '' : C.finished(state) ? 'You finished the career!' : `Chapter complete: ${c.name}`;
    prize.innerHTML = `<b>${g.name}</b><span>${FLASK} +${g.science}</span>${done ? `<em>${done}</em>` : ''}`; prize.className = 'show'; window.Sound?.play('prize');
    setTimeout(show, done ? 5000 : queue.length ? 1600 : 4200);
  }

  function draw(sim) {
    const can = C.NODES.filter(n => !C.blocked(state, n.id)), done = sim.over || (sim.log.flew && sim.vessel.landed && sim.body.id === 'osta');
    const key = [state.earned.length, !!done].join();
    if (key === drawn) return;
    drawn = key;
    const offer = can.length > 1 ? 'new parts' : can[0]?.name;
    after.hidden = !can.length; after.textContent = `Unlock ${offer}`;
    panel.innerHTML = `<summary>${FLASK} ${C.science(state)} science</summary>
      ${can.length && done ? `<button type="button">Unlock ${offer}</button>` : ''}
      <ul>${C.next(state).map(g => `<li><b>${g.name}<span>+${g.science}</span></b>${g.how}</li>`).join('')}</ul>`;
  }
}
