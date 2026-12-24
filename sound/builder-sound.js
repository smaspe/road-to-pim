/* The sound of the builder page and the career screens. Looks at the design after each action, so the builder needs to know nothing of it. */
if (window.Sound) {
  const $ = id => document.getElementById(id), flying = () => { const f = $('flight'); return !!f && !f.hidden; };
  const shape = () => { const d = window.Builder?.design; return d && { n: d.parts.length, key: JSON.stringify(d.parts), name: d.name }; };
  let was = null;
  function look() {
    const now = shape(); if (!now) return;
    if (was && now.key !== was.key) { const more = now.n - was.n; Sound.play(more < 0 ? 'drop' : 'snap', { size: Math.abs(more) > 2 ? 1.3 : 1 }); }
    was = now;
  }
  const later = () => setTimeout(look);
  for (const e of ['pointerup', 'click', 'keydown', 'drop']) addEventListener(e, later, true);
  setTimeout(() => { was = shape(); });
  let held = false; addEventListener('pointermove', () => { const now = document.body.style.cursor === 'grabbing'; if (now !== held && (held = now)) Sound.play('lift'); });
  addEventListener('click', e => { if (e.target.closest?.('[data-unlock]')) Sound.play('unlock'); }, true);

  Sound.scene('yard');
  const check = () => Sound.awake(!document.hidden && !flying()); check(); setInterval(check, 200);
  addEventListener('keydown', e => { if (e.key.toLowerCase() === 'q' && !e.ctrlKey && !e.metaKey && !e.altKey && !flying() && !/^(textarea|select)$/i.test(e.target.tagName) && !(e.target.tagName === 'INPUT' && !/checkbox|range/.test(e.target.type))) Sound.toggle(); }, true);

  Sound.button($('help').parentNode).id = 'sound'; $('help').before($('sound'));
  // The career screens cover the header, so they get a button of their own: in their bar, where the builder has its own, or in the corner below on the start screen, which has no bar
  const corner = document.createElement('div'), own = Sound.button(corner, { above: true }); corner.id = 'soundcorner';
  const career = $('career'), show = () => {
    const bar = career?.querySelector(':scope>header'), go = bar?.querySelector(':scope>.go'), gap = bar?.querySelector(':scope>.gap');
    corner.hidden = !career || career.hidden; corner.style.cssText = bar ? 'display:flex' : 'position:fixed;right:16px;bottom:16px;z-index:11'; own.classList.toggle('sound-up', !bar);
    if (go) go.before(corner); else if (gap) gap.after(corner); else (bar || document.body).append(corner);
  };
  show(); if (career) new MutationObserver(show).observe(career, { attributes: true, attributeFilter: ['hidden'], childList: true }); // each screen is written anew
}
