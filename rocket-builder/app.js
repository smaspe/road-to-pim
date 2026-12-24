/* app.js: the builder's screen. All rules about rockets live in rocket-core.js and rocket-edit.js. */
{
const C = RocketCore, E = RocketEdit, { PARTS, spec } = C;
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

const GRAVITY = 9.81;
// The categories of the parts list: name, the part that stands for it, its parts.
const GROUPS = [
  ['Pods', 'pod-s', ['pod-s', 'pod-m', 'probe']],
  ['Tanks', 'tank-s2', ['tank-s1', 'tank-s2', 'tank-s4', 'tank-m1', 'tank-m2']],
  ['Engines', 'engine-s', ['engine-s', 'engine-s-vac', 'solid-s', 'engine-m', 'engine-m-vac', 'engine-s-atom', 'engine-s-ion']],
  ['Decouplers', 'decoupler-s', ['decoupler-s', 'decoupler-m', 'decoupler-side']],
  ['Parachutes', 'chute-m', ['chute-s', 'chute-m', 'chute-side']],
  ['Fins, legs', 'fin-s', ['fin-s', 'fin-m', 'leg-s', 'leg-m', 'nose-s', 'adapter']],
  ['Docking', 'dock-s', ['dock-s', 'dock-chute', 'dock-side', 'puffer']],
  ['Base', 'room', ['room', 'maker']]
];

// A game mode, such as career, can set window.GameMode to lock parts and to follow
// launches. It is null in sandbox. See ../career/INTERFACE.md.
const mode = (ask, ...args) => window.GameMode?.[ask]?.(...args);
const locked = type => mode('part', type) || null; // null, or why the part is locked. Locked parts are not in the list

/* ---------- Saving ---------- */
const KEYS = { saved: 'rocket-builder:designs', draft: 'rocket-builder:draft', flight: 'rocket-builder:flight', lesson: 'rocket-builder:lesson' };
const store = {
  read(key, or) { try { return JSON.parse(localStorage.getItem(key)) ?? or; } catch { return or; } },
  write(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); return true; } catch { return false; } }
};
const good = d => !C.validate(d).length;
const savedList = () => { const a = store.read(KEYS.saved, []); return Array.isArray(a) ? a.filter(x => x && good(x.design)) : []; };

/* ---------- State ---------- */
let design, auto = true, sel = null, env = 0, drag = null, group = 'Pods', width = 1.2;
let undo = [], redo = [];
const view = { x: 0, y: 0, z: 40, own: false }; // centre of the view in metres, pixels per metre

const snap = () => ({ design, auto });
function commit(next, nextAuto = auto) {
  undo.push(snap()); if (undo.length > 200) undo.shift();
  redo = [];
  design = next; auto = nextAuto;
  if (sel && !E.find(design, sel)) sel = null;
  changed();
}
function step(from, to) {
  if (!from.length) return;
  to.push(snap());
  ({ design, auto } = from.pop());
  if (sel && !E.find(design, sel)) sel = null;
  changed();
}
function changed() {
  store.write(KEYS.draft, E.tidy(design));
  keepInView();
  render();
}
const edited = d => E.restage(d, auto);
function openDesign(d, note) {
  sel = null; view.own = false;
  commit(JSON.parse(JSON.stringify(d)), E.isAuto(d));
  if (note) toast(note, 'Undo', () => step(undo, redo));
}

/* ---------- Pictures ---------- */
const artOf = type => {
  const s = PARTS[type], src = SPRITES[type];
  return src ? `<image href="${src}" x="${-s.w / 2}" y="${-s.h / 2}" width="${s.w}" height="${s.h}" preserveAspectRatio="none"/>`
    : `<g transform="scale(1,-1)">${C.art(type).map(a => `<path d="${a.d}" fill="${C.COLOURS[a.fill]}"/>`).join('')}</g>`;
};
$('defs').innerHTML = Object.keys(PARTS).map(t => `<g id="art-${t}">${artOf(t)}</g>`).join('');
// Seats that stay free on the way up show in the windows.
function freeSeats(p) {
  const all = window.PANES?.at[p.type], n = C.crewOf(p); if (!all || n === C.seats(p.type)) return '';
  const pane = ([x, y], what, size) => `<image href="${PANES[what]}" x="${x - size / 2}" y="${y - size / 2}" width="${size}" height="${size}"/>`;
  return spec(p).kind === 'room' ? (n ? '' : all.map(at => pane(at, 'dark', 0.4)).join('')) : all.slice(n).map(at => pane(at, 'empty', 0.6)).join('');
}
const icon = (type, flat) => { const s = PARTS[type], h = flat ? Math.max(s.h, s.w) : Math.max(s.h, 0.9); return `<svg viewBox="${-s.w / 2} ${-h / 2} ${s.w} ${h}" aria-hidden="true"><use href="#art-${type}"/></svg>`; };

/* ---------- Numbers ---------- */
const num = (v, d = 0) => v.toLocaleString('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d });
const kg = v => v >= 1000 ? num(v / 1000, v < 99950 ? 2 : 1) + ' t' : num(v) + ' kg';
const kN = v => num(v / 1000) + ' kN';
const secs = v => v < 100 ? num(v) + ' s' : `${Math.floor(Math.round(v) / 60)} min ${Math.round(v) % 60} s`;
function keyFigure(type) {
  const s = PARTS[type];
  return s.solid ? kN(s.thrust) + ' solid' : s.thrust ? kN(s.thrust) : s.propellant ? kg(s.propellant) + ' fuel' : s.kind === 'pod' ? (s.crew ? `${s.crew} crew` : 'No crew') : s.push ? `${num(s.push)} N` : s.beds ? `${s.beds} beds` : s.makes ? `${s.makes} kg/s` : kg(s.mass);
}
// What a player picks this part for, at most two figures, and then everything else.
function mainFigures(type) {
  const s = PARTS[type], full = s.mass + (s.propellant || 0);
  if (s.thrust) return [['Thrust in space', kN(s.thrust)], ['Specific impulse', `${num(s.ispVac)} s`]];
  if (s.propellant) return [['Fuel', kg(s.propellant)], ['Mass when full', kg(full)]];
  const what = s.dragArea ? ['Lands gently', kg(0.5 * 1.2 * 36 * s.dragArea / GRAVITY)] : s.kind === 'pod' ? ['Seats', s.crew || 'None'] : s.push ? ['Push', `${num(s.push)} N`] : s.beds ? ['Beds', s.beds] : s.makes ? ['Fuel made', `${num(s.makes * 60)} kg/min`] : null;
  return [...(what ? [what] : []), ['Mass', kg(full)]];
}
function facts(type, p) {
  const s = PARTS[type], out = [];
  if (s.thrust) { const sea = C.engineAt(type, 1); out.push(['Thrust at sea level', kN(sea.thrust)], ['Impulse at sea level', `${s.ispSea} s`]); }
  if (s.gimbal) out.push(['Steers', `${s.gimbal}°`]);
  if (s.thrust || p) out.push(['Mass', kg(p ? C.massOf(p) : s.mass + (s.propellant || 0))]);
  if (s.push) out.push(['Fuel', 'From its stage']);
  if (s.propellant) out.push([s.thrust ? (s.solid ? 'Solid fuel' : 'Own fuel') : 'Fuel tank alone', kg(s.thrust ? s.propellant : s.mass)]);
  out.push(['Size', `${s.w} × ${s.h} m`], ['Survives landing at', `${s.impact} m/s`], ['Survives heat up to', `${num(s.maxTemp)} K`]);
  return out;
}
const table = list => `<dl>${list.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;

/* ---------- Parts list ---------- */
// First a category, then its parts. Where both widths are open, a switch chooses between them. Locked parts are not shown.
const tile = t => `<button data-type="${t}">${icon(t)}<span>${esc(PARTS[t].name)}<small>${keyFigure(t)}</small></span></button>`;
const WIDTHS = [1.2, 2.4], SIZED = ['Pods', 'Tanks', 'Engines', 'Decouplers'];
const widthOf = t => WIDTHS.includes(PARTS[t].w) ? PARTS[t].w : null; // null: it hangs on the side of either
function drawBin() {
  const open = GROUPS.map(([name, face, types]) => { const t = types.filter(t => !locked(t)); return [name, t.includes(face) ? face : t[0], t]; }).filter(g => g[2].length);
  $('cats').innerHTML = open.map(([name, face]) => `<button data-group="${name}">${`<svg viewBox="${-PARTS[face].w / 2} ${-PARTS[face].h / 2} ${PARTS[face].w} ${PARTS[face].h}" aria-hidden="true"><use href="#art-${face}"/></svg>`}${name}</button>`).join('');
  $('tiles').innerHTML = open.map(([name, , types]) => `<div class="tiles" data-tiles="${name}" role="group" aria-label="${name}">${types.map(tile).join('')}</div>`).join('');
  openGroup(open.some(g => g[0] === group) ? group : open[0][0]);
}
function openGroup(name) {
  if (name !== group) $('bin').scrollTop = $('bin').scrollLeft = 0;
  group = name; sheet(null);
  for (const b of $('cats').children) b.setAttribute('aria-pressed', b.dataset.group === name);
  for (const t of $('tiles').children) t.hidden = t.dataset.tiles !== name;
  const all = [...$('tiles').querySelectorAll(`[data-tiles="${name}"] [data-type]`)], both = SIZED.includes(name) && WIDTHS.every(w => all.some(b => widthOf(b.dataset.type) === w));
  $('widths').hidden = !both;
  for (const b of $('widths').children) b.setAttribute('aria-pressed', +b.dataset.width === width);
  for (const b of all) b.hidden = both && ![null, width].includes(widthOf(b.dataset.type));
}
$('widths').onclick = e => { const b = e.target.closest('button'); if (b) { width = +b.dataset.width; $('bin').scrollTop = 0; openGroup(group); } };
$('cats').onclick = e => { const b = e.target.closest('[data-group]'); if (b) openGroup(b.dataset.group); };

// The data sheet of the part under the pointer, beside the list.
let sheetTimer;
function sheet(b) {
  clearTimeout(sheetTimer); const el = $('sheet'); el.hidden = !b; if (!b) return;
  const type = b.dataset.type, s = PARTS[type], tall = Math.min(1.6 / s.h, 2.6 / s.w);
  el.innerHTML = `<div class="show"><svg style="width:${s.w * tall * 60}px;height:${s.h * tall * 60}px" viewBox="${-s.w / 2} ${-s.h / 2} ${s.w} ${s.h}" aria-hidden="true"><use href="#art-${type}"/></svg></div>
    <h2>${esc(s.name)}</h2><p>${esc(s.about)}</p><dl class="main">${mainFigures(type).map(([k, v]) => `<div><dd>${v}</dd><dt>${k}</dt></div>`).join('')}</dl>${table(facts(type))}`;
  const t = b.getBoundingClientRect(), side = $('binwrap').getBoundingClientRect();
  el.style.left = side.right + 10 + 'px'; el.style.top = Math.max(8, Math.min(t.top - 20, innerHeight - el.offsetHeight - 8)) + 'px';
}

/* ---------- The yard ---------- */
const box = () => $('yard').getBoundingClientRect();
const toWorld = (cx, cy) => { const b = box(); return { x: (cx - b.left - b.width / 2) / view.z + view.x, y: view.y - (cy - b.top - b.height / 2) / view.z }; };
function bounds(d = design) {
  const b = { l: 0, r: 0, t: 0, b: 0 };
  for (const p of C.layout(d).values()) { b.l = Math.min(b.l, p.x - p.w / 2); b.r = Math.max(b.r, p.x + p.w / 2); b.t = Math.max(b.t, p.y + p.h / 2); b.b = Math.min(b.b, p.y - p.h / 2); }
  return b;
}
const MARGIN = { top: 138, bottom: 70, side: 90 };
function fit() {
  // On a narrow screen the part card lies across the bottom, so leave room for it.
  const b = bounds(), r = box(), card = sel && r.width < 560 ? 170 : 0;
  // On a wide one it sits at the right. Step aside only if it would cover the rocket.
  const w = Math.max(b.r - b.l, 3), h = Math.max(b.t - b.b, 4);
  view.z = Math.max(4, Math.min(70, (r.width - 2 * MARGIN.side) / w, (r.height - MARGIN.top - MARGIN.bottom - card) / h));
  view.x = (b.l + b.r) / 2;
  if (sel && !card) view.x += Math.max(0, w / 2 * view.z + 300 - r.width / 2) / view.z;
  view.y = (b.t + b.b) / 2 + (MARGIN.top - MARGIN.bottom - card) / 2 / view.z;
  view.own = false;
}
// Follow the rocket as it grows, unless the player has set the view and still sees it all.
function keepInView() {
  if (!view.own) return fit();
  const b = bounds(), r = box(), hw = r.width / 2 / view.z, hh = r.height / 2 / view.z;
  if (b.r < view.x - hw || b.l > view.x + hw || b.t < view.y - hh || b.b > view.y + hh) fit();
}
const LEAST = 4, MOST = 160; // pixels per metre
function zoom(by, cx, cy) {
  const b = box(); cx ??= b.left + b.width / 2; cy ??= b.top + b.height / 2;
  const at = toWorld(cx, cy);
  // Every step is a whole one, also the last. A limit in the middle of a step left a sliver of one, in which the rocket hardly
  // grows and its rows of pixels only shift about. So the last step may pass the limit, and then it ends.
  if (by > 1 ? view.z >= MOST : view.z <= LEAST) return;
  view.z = by > 1 ? Math.min(view.z * by, Math.max(MOST, view.z * 1.25)) : Math.max(view.z * by, Math.min(LEAST, view.z * 0.8)); view.own = true;
  const now = toWorld(cx, cy);
  view.x += at.x - now.x; view.y += at.y - now.y;
  drawYard();
}
const place = (p, at) => `translate(${at.x} ${-at.y})${p.side === 'left' && spec(p).side ? ' scale(-1 1)' : ''}`;

function drawYard() {
  const r = box(), W = r.width, H = r.height, z = view.z;
  if (!W) return;
  const sx = x => (x - view.x) * z + W / 2, sy = y => (view.y - y) * z + H / 2;
  // While dragging, keep the ground still unless the new part would reach below it.
  const b = bounds(drag?.base || design);
  if (drag?.preview) b.b = Math.min(b.b, bounds(drag.preview).b);
  const floor = sy(b.b);
  // Hills stand on the ground line and scale a little with the view. They climb in square steps, like the pixel sprites.
  const step = 6, hill = pts => { // heights as shares of the hill height, eased from one point to the next
    let i = 0, d = `M0 ${H + 9}`;
    for (let x = 0; x < W; x += step) {
      while (i < pts.length - 2 && x / W > pts[i + 1][0]) i++;
      const [[x0, y0], [x1, y1]] = [pts[i], pts[i + 1]], t = Math.min(1, (x / W - x0) / (x1 - x0));
      const up = (y0 + (y1 - y0) * t * t * (3 - 2 * t)) * Math.min(H * 0.3, 170);
      d += `V${floor - Math.round(up / step) * step}H${x + step}`;
    }
    return d + `V${H + 9}Z`;
  };
  const moon = Math.min(W, H) * 0.16, deep = floor + 9 * step;
  $('land').innerHTML = (window.MOON ? `<image href="${window.MOON}" x="${W * 0.8 - moon / 2}" y="${H * 0.2 - moon / 2}" width="${moon}" height="${moon}"/>` : '') + `
    <path fill="var(--far)" d="${hill([[0, .6], [.2, .95], [.45, .5], [.7, .85], [1, .55]])}"/>
    <path fill="var(--near)" d="${hill([[0, .45], [.14, .3], [.36, .55], [.62, .2], [.85, .42], [1, .3]])}"/>
    <rect y="${floor}" width="${W}" height="${Math.max(0, H - floor) + 9}" fill="var(--ground)"/>
    <rect y="${floor}" width="${W}" height="${step}" fill="var(--edge)"/>
    <rect y="${deep}" width="${W}" height="${Math.max(0, H - deep) + 9}" fill="var(--deep)"/>
    <rect x="${sx(b.l - 1.5)}" y="${floor}" width="${(b.r - b.l + 3) * z}" height="${Math.max(6, 0.5 * z)}" fill="var(--pad)"/>`;
  // Height ruler, in metres above the pad.
  const tall = b.t - b.b, every = z * 1 > 34 ? 1 : z * 2 > 34 ? 2 : z * 5 > 34 ? 5 : 10, x = Math.max(34, sx(b.l) - 44);
  let marks = `<line class="tick" x1="${x}" x2="${x}" y1="${floor}" y2="${sy(b.t)}"/>`;
  for (let m = 0; m <= tall + 1e-6; m += every) marks += `<line class="tick" x1="${x - 6}" x2="${x}" y1="${floor - m * z}" y2="${floor - m * z}"/>` + (m ? `<text x="${x - 10}" y="${floor - m * z + 4}" text-anchor="end">${m} m</text>` : '');
  $('marks').innerHTML = marks;

  const shown = drag?.preview || design, pos = C.layout(shown), focus = document.activeElement?.dataset?.id;
  const fresh = drag?.preview ? new Set(shown.parts.map(p => p.id).filter(id => !drag.rest.parts.some(p => p.id === id))) : null;
  let out = '', rings = '';
  for (const p of shown.parts) {
    const at = pos.get(p.id);
    out += `<g class="part" data-id="${esc(p.id)}" tabindex="0" role="button" aria-label="${esc(spec(p).name)}" transform="${place(p, at)}"><use href="#art-${p.type}"/>${freeSeats(p)}<rect x="${-at.w / 2}" y="${-at.h / 2}" width="${at.w}" height="${at.h}" fill="transparent"/></g>`;
    if (fresh ? fresh.has(p.id) : p.id === sel) rings += `<rect class="ring${fresh ? ' new' : ''}" x="${at.x - at.w / 2}" y="${-at.y - at.h / 2}" width="${at.w}" height="${at.h}" rx=".06"/>`;
  }
  if (drag && !drag.preview) {
    for (const s of drag.open) rings += s.swap ? `<rect class="joint edge" x="${s.x - s.w / 2}" y="${-s.y - s.h / 2}" width="${s.w}" height="${s.h}" rx=".06"/>` : s.h ? `<line class="joint edge" x1="${s.x}" x2="${s.x}" y1="${-s.y - s.h / 2}" y2="${-s.y + s.h / 2}"/>` : `<circle class="joint" cx="${s.x}" cy="${-s.y}" r="${7 / z}"/>`;
    const lay = C.layout({ parts: drag.piece.parts });
    out += `<g class="held loose" transform="translate(${drag.x} ${-drag.y})">${drag.piece.parts.map(p => `<g transform="${place(p, lay.get(p.id))}"><use href="#art-${p.type}"/></g>`).join('')}</g>`;
  }
  $('world').setAttribute('transform', `translate(${W / 2 - view.x * z} ${H / 2 + view.y * z}) scale(${z})`);
  $('world').innerHTML = out + rings;
  if (focus) $('world').querySelector(`[data-id="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
}

/* ---------- Side panel ---------- */
function drawSide() {
  const d = drag ? drag.preview || E.restage(drag.rest, auto) : design;
  const f = C.stageFigures(d, { pressure: env, gravity: GRAVITY }), sea = C.stageFigures(d, { pressure: 1, gravity: GRAVITY });
  const total = f.reduce((t, s) => t + s.deltaV, 0), lift = sea.find(s => s.thrust > 0), b = bounds(d);
  $('totals').innerHTML = `<div><dt>Total delta-v ${env ? 'at sea level' : 'in space'}</dt><dd>${num(total)} m/s</dd></div>
    <div><dt>Mass</dt><dd>${kg(d.parts.reduce((t, p) => t + C.massOf(p), 0))}</dd></div>
    <div title="Thrust divided by weight on the launch pad. Above 1, it lifts off."><dt>Liftoff TWR</dt><dd class="${lift && lift.twr < 1 ? 'bad' : ''}">${lift ? num(lift.twr, 2) : 'None'}</dd></div>
    <div><dt>Height</dt><dd>${num(b.t - b.b, 1)} m</dd></div>
    <div><dt>Parts</dt><dd>${d.parts.length}</dd></div>`;
  $('env0').setAttribute('aria-pressed', !env); $('env1').setAttribute('aria-pressed', !!env);
  $('advice').className = d.stages.length ? '' : 'hint';
  $('advice').innerHTML = C.advice(d, { gravity: GRAVITY }).map(t => `<li>${esc(t)}</li>`).join('');
  $('auto').disabled = auto;
  $('undo').disabled = !undo.length; $('redo').disabled = !redo.length;

  const ids = new Map(d.parts.map(p => [p.id, p])), last = d.stages.length - 1;
  // Listed like the rocket stands: the first to fire at the bottom, the last at the top.
  $('stages').innerHTML = (d.stages.length ? `<div class="stage" data-stage="${d.stages.length}"><span class="foot">Drop here for a new last stage</span></div>` : '<p class="foot">Engines, decouplers and parachutes show up here.</p>') + d.stages.map((stage, i) => {
    // Parts of one type in one stage share a chip.
    const kinds = new Map(); for (const id of stage) { const t = ids.get(id).type; kinds.set(t, [...(kinds.get(t) || []), id]); }
    const s = f[i];
    return `<div class="stage" data-stage="${i}"><header><h3>Stage ${i + 1}${i ? '' : '<small>fires first</small>'}</h3>
      <button class="icon" data-move="${i},${i + 1}" ${i < last ? '' : 'disabled'} aria-label="Fire stage ${i + 1} later" title="Fire later"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 10l5-5 5 5"/></svg></button>
      <button class="icon" data-move="${i},${i - 1}" ${i ? '' : 'disabled'} aria-label="Fire stage ${i + 1} earlier" title="Fire earlier"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6l5 5 5-5"/></svg></button></header>
      <div class="chips">${[...kinds].map(([t, list]) => `<button draggable="true" data-ids="${esc(JSON.stringify(list))}" aria-pressed="${list.includes(sel)}">${icon(t, true)}${esc(PARTS[t].name)}${list.length > 1 ? `<span>× ${list.length}</span>` : ''}</button>`).join('')}</div>
      <dl>${(s.deltaV ? [['Delta-v', num(s.deltaV) + ' m/s'], ['Burn', secs(s.burnTime)], ['TWR', `${num(s.twr, 2)} to ${num(s.twrEnd, 2)}`], ['Mass', `${num(s.massStart / 1000, 1)} to ${num(s.massEnd / 1000, 1)} t`]] : [['Mass', kg(s.massStart)], ...(s.dropped ? [['Drops', kg(s.dropped)]] : [])]).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl></div>`;
  }).reverse().join('');
}

/* ---------- Part card ---------- */
const crewSay = p => { const n = C.seats(p.type) - C.crewOf(p); return n ? `${n} ${n === 1 ? 'seat' : 'seats'} free to pick someone up in space or at a base.` : 'Leave a seat free to bring someone back from a station or a base.'; };
function drawInfo() {
  $('starthint').hidden = design.parts.length > 1 || !!drag;
  const el = $('info'), p = !drag && sel && E.find(design, sel);
  el.hidden = !p;
  if (!p) return;
  const type = p.type, s = PARTS[type], root = p.parent == null, at = design.stages.findIndex(x => x.includes(sel));
  el.innerHTML = `<header>${icon(type, true)}<div><h2>${esc(s.name)}</h2><p>${esc(s.about)}</p></div></header><div class="acts">
    ${s.propellant ? `<label>Fuel <input type="range" id="fuel" min="0" max="100" step="5" value="${Math.round((p.fuel ?? 1) * 100)}"><output id="fuelout">${Math.round((p.fuel ?? 1) * 100)}%</output></label>` : ''}
    ${C.seats(type) > C.leastCrew(p) ? `<div id="crew" role="group" aria-label="Crew"><span>Crew</span><button data-crew="-1" aria-label="One fewer" ${C.crewOf(p) > C.leastCrew(p) ? '' : 'disabled'}>−</button><output>${C.crewOf(p)} of ${C.seats(type)}</output><button data-crew="1" aria-label="One more" ${C.crewOf(p) < C.seats(type) ? '' : 'disabled'}>+</button><small>${crewSay(p)}</small></div>` : ''}
    ${at >= 0 ? `<label>Fires in <select id="infostage">${design.stages.map((_, i) => `<option value="${i}" ${i === at ? 'selected' : ''}>Stage ${i + 1}</option>`).join('')}<option value="${design.stages.length}">New last stage</option></select></label>` : ''}
    ${root ? '<span class="foot" style="margin:0">Drag another pod onto it to swap it.</span>' : '<button id="again">Add another</button><button id="del">Remove</button>'}</div>${table([...mainFigures(type).filter(([k]) => !/^Mass|^Fuel$/.test(k)), ...facts(type, p)])}`;
}
const select = id => { sel = id; if (!view.own) fit(); render(); };
function render() {
  if (document.activeElement !== $('name')) $('name').value = design.name;
  drawYard(); drawSide(); drawInfo();
}
function refresh() { drawBin(); render(); }

/* ---------- Messages ---------- */
let toastTimer;
function toast(text, action, run) {
  const [t, b] = $('toast').children;
  t.textContent = text; b.hidden = !action; b.textContent = action || '';
  b.onclick = () => { $('toast').hidden = true; run(); };
  $('toast').hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('toast').hidden = true; }, action ? 7000 : 3500);
}

/* ---------- Actions ---------- */
const mirror = () => $('mirror').checked;
// With the keyboard there is no pointer to place a part with, so it goes to its usual place.
function addUsual(type) {
  if (locked(type)) return toast(locked(type)); // Add another, on a part of an opened rocket
  const piece = E.pieceOf(design, type);
  for (const spot of E.usualSpots(design, type, sel)) {
    const n = E.attach(design, piece, spot, mirror());
    if (n) { sel = piece.root; return commit(edited(n)); }
  }
  toast(PARTS[type].side ? 'Add a tank with free space on its side first.' : ['nose', 'chute', 'dock'].includes(PARTS[type].kind) ? 'Every top is taken. Remove what is there first.' : 'There is no free joint for that part.');
}
function remove() {
  if (!sel) return;
  const n = E.removeOne(design, sel, mirror());
  if (!n) return toast('The pod is the heart of the rocket. Drag another pod onto it to swap it.');
  const lost = design.parts.length - n.parts.length;
  commit(edited(n));
  if (lost > 2) toast(`Removed ${lost} parts.`, 'Undo', () => step(undo, redo));
}
// Once the player changes the order, it stays theirs until it matches the usual one again.
const stageEdit = next => commit(next, E.isAuto(next));
function save() {
  design = { ...design, name: $('name').value.trim() || 'New rocket' };
  const list = savedList(), old = list.find(x => x.design.name === design.name), before = JSON.stringify(list);
  const next = [{ design: E.tidy(design), at: Date.now() }, ...list.filter(x => x !== old)];
  if (!store.write(KEYS.saved, next)) return toast('This browser will not let the page save.');
  render();
  if (old && JSON.stringify(old.design) !== JSON.stringify(next[0].design)) toast(`Saved over the earlier “${design.name}”.`, 'Undo', () => { store.write(KEYS.saved, JSON.parse(before)); toast('The earlier version is back in your saved rockets.'); });
  else toast(`Saved “${design.name}”.`);
}
// Adds rockets saved in another browser, and never changes one that is here: a different rocket under a name in use gets a number.
// Returns how many are new, or null when the browser has no room for them.
function keepToo(list) {
  const here = savedList(), added = [], same = (a, b) => JSON.stringify(E.tidy({ ...a, name: '' })) === JSON.stringify(E.tidy({ ...b, name: '' }));
  for (const x of Array.isArray(list) ? list : []) {
    let fine = false; try { fine = !!x && typeof x.design.name === 'string' && good(x.design); } catch { /* not a rocket */ } if (!fine) continue;
    const all = [...here, ...added], base = x.design.name.trim().slice(0, 55) || 'New rocket', like = n => all.find(y => y.design.name === n); let name = base, n = 2;
    while (like(name) && !same(like(name).design, x.design)) name = `${base} (${n++})`;
    if (!like(name)) added.push({ design: { ...E.tidy(x.design), name }, at: Number.isFinite(x.at) ? x.at : Date.now() });
  }
  return !added.length || store.write(KEYS.saved, [...here, ...added]) ? added.length : null;
}

/* ---------- Dragging ---------- */
let press = null;
const REACH = 70; // pixels
function startDrag(e) {
  if (press.type) drag = fresh(press.type);
  else {
    const got = E.lift(design, press.id, mirror());
    if (!got) { press = { pan: true, x: press.x, y: press.y, vx: view.x, vy: view.y }; return false; }
    const at = C.layout(design).get(press.id), w = toWorld(press.x, press.y);
    drag = { base: design, rest: got.design, piece: got.piece, moved: true, dx: at.x - w.x, dy: at.y - w.y };
  }
  lifted();
  document.body.style.cursor = 'grabbing';
  return true;
}
const fresh = type => ({ base: design, rest: design, piece: E.pieceOf(design, type), type, dx: 0, dy: 0 });
// Marks every place where the held part can go: joints, sides of tanks, and a pod that it would replace.
// Each is tried, so a mark is always a place that works.
function lifted() {
  const fits = spot => E.attach(drag.rest, drag.piece, spot, mirror()), pos = C.layout(drag.rest), held = PARTS[drag.piece.parts.find(p => p.id === drag.piece.root).type];
  drag.open = E.spotsNear(drag.rest, drag.piece, 0, 0, Infinity).flatMap(s => {
    const { spot } = s;
    if (spot.swap) { const at = pos.get(E.rootOf(drag.rest).id); return fits(spot) ? [{ swap: true, x: at.x, y: at.y, w: at.w, h: at.h }] : []; }
    if (spot.attach !== 'side') return fits(spot) ? [{ x: s.x, y: s.y + (spot.attach === 'top' ? -1 : 1) * held.h / 2 }] : [];
    if (!drag.type) return []; // a booster that is moved keeps its place in mind; marks on every tank would only hide it
    const at = pos.get(spot.parent), tries = [at.y - at.h / 2, at.y, at.y + at.h / 2].flatMap(y => E.spotsNear(drag.rest, drag.piece, s.x, y, Infinity).filter(q => q.spot.parent === spot.parent && q.spot.side === spot.side && q.spot.attach === 'side'));
    return tries.some(q => fits(q.spot)) ? [{ x: at.x + (spot.side === 'left' ? -1 : 1) * at.w / 2, y: at.y, h: at.h }] : [];
  });
  sheet(null);
  $('trash').hidden = !drag.moved;
}
// A click on a part in the list picks it up. It follows the pointer until a click puts it down.
function pick(type, e) {
  const same = drag?.carry && drag.type === type;
  if (drag) endDrag(e, true);
  if (same) return;
  drag = { ...fresh(type), carry: true }; press = null; lifted(); $('toast').hidden = true;
  for (const b of $('tiles').querySelectorAll('[data-type]')) b.setAttribute('aria-pressed', b.dataset.type === type);
  carryHint(drag.open.length ? 'Click where it should go.' : 'This rocket has no free place for it.');
  document.body.style.cursor = 'grabbing';
  moveDrag(e);
}
function carryHint(text) { $('carry').hidden = !drag?.carry; if (drag?.carry) { $('carryname').textContent = PARTS[drag.type].name; $('carrysay').textContent = text; } }
// Puts the held part down where it is shown. With Shift the next one is in the hand at once.
function putDown(e) {
  moveDrag(e);
  if (!drag.preview) return carryHint(drag.open.length ? 'It does not fit there. Choose a gold mark.' : 'This rocket has no free place for it.');
  const { type } = drag; endDrag(e);
  if (e.shiftKey) pick(type, e);
}
let lastMove = null;
const again = () => { if (drag?.carry && lastMove) { lifted(); moveDrag(lastMove); } };
function moveDrag(e) {
  lastMove = { clientX: e.clientX, clientY: e.clientY };
  const w = toWorld(e.clientX, e.clientY), b = box();
  drag.x = w.x + drag.dx; drag.y = w.y + drag.dy;
  drag.over = e.clientX > b.left && e.clientX < b.right && e.clientY > b.top && e.clientY < b.bottom;
  drag.preview = null;
  if (drag.over) for (const s of E.spotsNear(drag.rest, drag.piece, drag.x, drag.y, Math.max(REACH / view.z, 0.8))) {
    const n = E.attach(drag.rest, drag.piece, s.spot, mirror());
    if (n) { drag.preview = E.restage({ ...n, stages: drag.base.stages }, auto); break; }
  }
  // Over the parts list nothing is held in the yard, so float the picture there too.
  render();
  float(e);
}
let ghost;
function float(e) {
  if (!drag || drag.over) { ghost?.remove(); ghost = null; return; }
  const s = PARTS[drag.piece.parts.find(p => p.id === drag.piece.root).type], z = Math.max(18, Math.min(view.z, 40));
  if (!ghost) { ghost = document.createElement('div'); ghost.style.cssText = 'position:fixed;pointer-events:none;z-index:9;opacity:.85'; ghost.innerHTML = `<svg width="${s.w * z}" height="${s.h * z}" viewBox="${-s.w / 2} ${-s.h / 2} ${s.w} ${s.h}"><use href="#art-${drag.piece.parts.find(p => p.id === drag.piece.root).type}"/></svg>`; document.body.append(ghost); }
  ghost.style.left = e.clientX - s.w * z / 2 + 'px'; ghost.style.top = e.clientY - s.h * z / 2 + 'px';
}
function endDrag(e, cancel) {
  const g = drag; drag = null; press = null;
  $('trash').hidden = true; document.body.style.cursor = ''; ghost?.remove(); ghost = null; $('carry').hidden = true;
  for (const b of $('tiles').querySelectorAll('[aria-pressed=true]')) b.setAttribute('aria-pressed', false);
  if (!g) return;
  if (cancel) return render();
  if (g.preview) { if (!g.moved) sel = null; return JSON.stringify(g.preview) === JSON.stringify(g.base) ? render() : commit(g.preview); }
  const b = $('binwrap').getBoundingClientRect(), overBin = e.clientX >= b.left && e.clientX <= b.right && e.clientY >= b.top && e.clientY <= b.bottom;
  if (g.moved && overBin) { commit(edited(g.rest)); const n = g.base.parts.length - design.parts.length; return toast(`Removed ${n} part${n === 1 ? '' : 's'}.`, 'Undo', () => step(undo, redo)); }
  render();
  if (g.over) toast(g.moved ? 'It does not fit there, so it went back.' : 'It does not fit there. Drop it near a joint or the side of a tank.');
}
addEventListener('pointermove', e => {
  if (!press) { if (drag?.carry && e.pointerType !== 'touch') moveDrag(e); return; }
  if (!press.pan && !drag && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 5) startDrag(e);
  if (press.pan) { view.x = press.vx - (e.clientX - press.x) / view.z; view.y = press.vy + (e.clientY - press.y) / view.z; view.own = true; press.went ||= Math.hypot(e.clientX - press.x, e.clientY - press.y) > 5; drawYard(); }
  else if (drag) moveDrag(e);
});
let skipClick = false;
// The click that ends a drag is not a click on the tile.
addEventListener('pointerup', e => {
  if (drag?.carry) { const down = press; press = null; if (down?.pan && !down.went && down.button === 0) putDown(e); else if (down?.went) again(); return; }
  if (drag) { skipClick = true; setTimeout(() => { skipClick = false; }); return endDrag(e); }
  if (press && press.pan && !press.went && !press.id) select(null);
  else if (press && press.id) select(press.id);
  press = null;
});
addEventListener('pointercancel', e => endDrag(e, true));
$('bin').addEventListener('pointerdown', e => { const b = e.target.closest('[data-type]'); if (b && e.button === 0 && !drag) { press = { type: b.dataset.type, x: e.clientX, y: e.clientY }; if (e.pointerType !== 'touch') b.releasePointerCapture?.(e.pointerId); } });
$('bin').addEventListener('click', e => { const b = e.target.closest('[data-type]'); if (!b || skipClick) return; if (e.detail) pick(b.dataset.type, e); else addUsual(b.dataset.type); }); // a click by keyboard has no detail
$('bin').addEventListener('dragstart', e => e.preventDefault());
for (const [on, off] of [['pointerover', 'pointerout'], ['focusin', 'focusout']]) {
  $('bin').addEventListener(on, e => { const b = e.target.closest('[data-type]'); if (b && !drag && e.pointerType !== 'touch' && (on !== 'focusin' || b.matches(':focus-visible'))) sheet(b); });
  $('bin').addEventListener(off, () => { clearTimeout(sheetTimer); sheetTimer = setTimeout(sheet, 90); }); // so that it doesn't blink between two parts
}
$('bin').addEventListener('scroll', () => { if (!$('sheet').hidden) sheet($('bin').querySelector('[data-type]:hover')); });
// While a part is in the hand: any other button on the page puts it back first, and so does a right click.
addEventListener('pointerdown', e => { if (drag?.carry && !e.target.closest('#yard,#binwrap')) endDrag(e, true); }, true);
addEventListener('contextmenu', e => { if (drag?.carry) { e.preventDefault(); endDrag(e, true); } });
$('putback').onclick = e => endDrag(e, true);
$('mirror').addEventListener('change', again);
$('scene').addEventListener('pointerdown', e => {
  if (e.button > 1) return;
  if (drag?.carry) { press = { pan: true, button: e.button, x: e.clientX, y: e.clientY, vx: view.x, vy: view.y }; return e.preventDefault(); }
  const p = e.target.closest('.part');
  press = p && e.button === 0 ? { id: p.dataset.id, x: e.clientX, y: e.clientY } : { pan: true, x: e.clientX, y: e.clientY, vx: view.x, vy: view.y };
  if (document.activeElement !== document.body) document.activeElement.blur?.();
  e.preventDefault();
});
$('scene').addEventListener('wheel', e => { e.preventDefault(); if (drag && !drag.carry) return; zoom(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0015)), e.clientX, e.clientY); again(); }, { passive: false });
$('scene').addEventListener('keydown', e => { const p = e.target.closest('.part'); if (p && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); select(p.dataset.id); } });

/* ---------- Stage list ---------- */
let chip = null;
$('stages').addEventListener('click', e => {
  const m = e.target.closest('[data-move]'), c = e.target.closest('[data-ids]');
  if (m) { const [i, j] = m.dataset.move.split(',').map(Number); stageEdit(E.swapStages(design, i, j)); }
  else if (c) select(JSON.parse(c.dataset.ids)[0]);
});
$('stages').addEventListener('dragstart', e => { const c = e.target.closest('[data-ids]'); if (!c) return; chip = JSON.parse(c.dataset.ids); e.dataTransfer.setData('text/plain', c.textContent); e.dataTransfer.effectAllowed = 'move'; });
$('stages').addEventListener('dragover', e => { const s = e.target.closest('[data-stage]'); for (const x of $('stages').children) x.classList.toggle('over', x === s && !!chip); if (s && chip) e.preventDefault(); });
$('stages').addEventListener('drop', e => { const s = e.target.closest('[data-stage]'); if (!s || !chip) return; e.preventDefault(); const ids = chip; chip = null; stageEdit(E.moveToStage(design, ids, +s.dataset.stage)); });
$('stages').addEventListener('dragend', () => { chip = null; for (const x of $('stages').children) x.classList.remove('over'); });

/* ---------- Part card controls ---------- */
let fuelFrom = null;
$('info').addEventListener('input', e => {
  if (e.target.id !== 'fuel') return;
  fuelFrom ||= snap(); // one undo step for the whole slide
  design = E.setFuel(design, sel, e.target.value / 100, mirror());
  $('fuelout').textContent = e.target.value + '%';
  drawSide();
});
$('info').addEventListener('change', e => {
  if (e.target.id === 'fuel' && fuelFrom) { undo.push(fuelFrom); redo = []; fuelFrom = null; changed(); $('fuel')?.focus(); }
  if (e.target.id === 'infostage') { const t = mirror() && E.twin(design, sel); stageEdit(E.moveToStage(design, t ? [sel, t.id] : [sel], +e.target.value)); }
});
$('info').addEventListener('click', e => { if (e.target.id === 'del') remove(); if (e.target.dataset.crew) {
  const by = e.target.dataset.crew; commit(E.setCrew(design, sel, C.crewOf(E.find(design, sel)) + +by, mirror()));
  ($('info').querySelector(`[data-crew="${by}"]:enabled`) || $('info').querySelector('[data-crew]:enabled'))?.focus();
} if (e.target.id === 'again') pick(E.find(design, sel).type, e); });

/* ---------- Buttons ---------- */
$('undo').onclick = () => step(undo, redo);
$('redo').onclick = () => step(redo, undo);
$('save').onclick = save;
$('new').onclick = () => openDesign(E.blank(), 'Started a new rocket.');
$('auto').onclick = () => stageEdit(E.restage(design, true));
$('env0').onclick = () => { env = 0; drawSide(); };
$('env1').onclick = () => { env = 1; drawSide(); };
$('fit').onclick = () => { fit(); drawYard(); again(); };
$('zin').onclick = () => { zoom(1.25); again(); };
$('zout').onclick = () => { zoom(0.8); again(); };
$('help').onclick = () => $('dlg-help').showModal();
$('name').addEventListener('input', () => { design = { ...design, name: $('name').value }; store.write(KEYS.draft, E.tidy(design)); });
$('name').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); });
$('name').addEventListener('blur', () => { if (!$('name').value.trim()) { design = { ...design, name: 'New rocket' }; $('name').value = design.name; } });

const PURPOSE = { Wren: 'Can land on Pim and come back', 'Two-stage starter': 'Good for a first orbit', 'Boosted starter': 'Side boosters that drop away', Rookery: 'A space station with four ports', Puffin: 'Docks in orbit and brings its pilot home', Egret: 'Lands on Rusk, or far-off Sleet, and comes home', Petrel: 'A probe with an ion engine, for the longest trips', Dovecote: 'A room for four, to start a base with', Woodpecker: 'Makes fuel. Land it beside a room', Aviary: 'A station to live in. Goes up with two, and two beds free' };
const dv = d => num(C.stageFigures(d).reduce((t, s) => t + s.deltaV, 0)) + ' m/s';
function drawOpen() {
  const list = savedList();
  $('nosaved').hidden = !!list.length;
  $('saved').innerHTML = list.map((x, i) => `<li><button class="open" data-i="${i}">${esc(x.design.name)}<span>${dv(x.design)}</span></button><button data-drop="${i}" aria-label="Delete ${esc(x.design.name)}">Delete</button></li>`).join('');
  $('samples').innerHTML = SAMPLES.map((d, i) => `<li><button class="open" data-i="${i}">${esc(d.name)}<small>${esc(PURPOSE[d.name] || '')}</small><span>${dv(d)}</span></button></li>`).join('');
}
$('openlist').onclick = () => { drawOpen(); $('dlg-open').showModal(); };
$('saved').onclick = e => {
  const b = e.target.closest('button'), list = savedList(); if (!b) return;
  if (b.dataset.drop) { const [gone] = list.splice(+b.dataset.drop, 1); store.write(KEYS.saved, list); drawOpen(); $('dlg-open').close(); toast(`Deleted “${gone.design.name}”.`, 'Undo', () => store.write(KEYS.saved, [gone, ...savedList()])); }
  else { $('dlg-open').close(); openDesign(list[+b.dataset.i].design, 'Opened.'); }
};
$('samples').onclick = e => { const b = e.target.closest('button'); if (b) { $('dlg-open').close(); openDesign(SAMPLES[+b.dataset.i], 'Opened.'); } };
for (const b of document.querySelectorAll('[data-close]')) b.onclick = () => b.closest('dialog').close();

/* ---------- Flying ---------- */
// The flight simulator is its own page in a frame, so neither can disturb the other.
// flight-bridge.js is the other end of these messages.
let frame = null, waiting = null, waitTimer, lastFlight = null, lastLesson = null, about = null; // about: what is waiting behind Resume, in a few words
const flying = on => {
  frame.hidden = !on;
  for (const el of document.querySelectorAll('body>header,body>main')) el.inert = on;
  if (on) frame.contentWindow.focus(); else { window.focus(); $('launch').focus(); }
};
function launch() {
  if (waiting) return;
  if (!design.parts.some(p => spec(p).kind === 'engine')) return toast('Add an engine before you launch.');
  const no = mode('check', E.tidy(design));
  if (no) return toast(no);
  toPad({ ...mode('launching', E.tidy(design)), launch: E.tidy(design) });
}
// Opens the flight page if needed, then sends it a rocket or a saved flight.
function toPad(what) {
  waiting = what;
  $('launch').disabled = true;
  clearTimeout(waitTimer);
  waitTimer = setTimeout(() => { waiting = null; $('launch').disabled = false; frame?.remove(); frame = null; toast('The flight page did not load. Check your connection and try again.'); }, 20000);
  if (frame?.ready) send();
  else if (!frame) {
    frame = document.createElement('iframe');
    frame.allow = 'autoplay'; // sound may start as soon as the flight opens, before a key is pressed in it
    frame.id = 'flight'; frame.title = 'Flight'; frame.hidden = true; frame.src = 'flight.html';
    document.body.append(frame);
    toast(what.lesson ? 'Getting the tutorial ready.' : what.restore ? 'Going back to your flight.' : 'Rolling out to the pad.');
  }
}
const send = () => frame.contentWindow.postMessage({ rocket: waiting }, '*');
addEventListener('message', e => {
  const m = e.data?.rocket;
  if (!m || !frame || e.source !== frame.contentWindow) return;
  if (m.ready) { frame.ready = true; if (waiting) send(); }
  if (m.launched || m.refused) { waiting = null; clearTimeout(waitTimer); $('launch').disabled = false; $('toast').hidden = true; }
  if (m.launched) flying(true);
  if ('saved' in m) { lastFlight = m.saved; store.write(KEYS.flight, m.saved); }
  if ('lesson' in m) { lastLesson = m.lesson; store.write(KEYS.lesson, m.lesson); }
  if (m.refused) toast('This rocket cannot fly: ' + m.refused);
  if (m.back) { flying(false); $('resume').hidden = !!m.over; waits(m.about); }
});
const waits = a => { about = a || null; $('resume').title = about ? `${about.name}. ${about.where}` : ''; };
$('launch').onclick = launch;
$('resume').onclick = () => {
  if (!frame) { if (!waiting && lastFlight) toPad({ restore: lastFlight }); return; }
  frame.contentWindow.postMessage({ rocket: { show: true } }, '*'); flying(true);
};

addEventListener('keydown', e => {
  const k = e.key.toLowerCase(), cmd = e.ctrlKey || e.metaKey;
  if (frame && !frame.hidden) return;
  if (cmd && k === 's') { e.preventDefault(); return save(); }
  if (document.querySelector('dialog[open]') || /^(input|textarea|select)$/i.test(e.target.tagName) && !['checkbox', 'range'].includes(e.target.type)) return;
  if (e.key === 'Escape') { if (drag) endDrag(e, true); else select(null); }
  else if (drag) return;
  else if (cmd && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); step(redo, undo); }
  else if (cmd && k === 'z') { e.preventDefault(); step(undo, redo); }
  else if (k === 'delete' || k === 'backspace') { e.preventDefault(); remove(); }
  else if (k === 'f' && !cmd) { fit(); drawYard(); }
});

// For game modes.
window.Builder = { get design() { return E.tidy(design); }, get saved() { return savedList(); }, keepToo, get flight() { return $('resume').hidden ? null : about || {}; }, get lesson() { return lastLesson; }, resume: () => $('resume').click(), get lastFlight() { return lastFlight; },
  // Take over a ship that is out there. keep: from the waiting flight, which goes on without us. If not, from the pad.
  flyShip: (id, keep) => { if (!waiting) toPad(keep ? { restore: lastFlight, fly: id } : { ...mode('launching', E.tidy(design)), launch: E.tidy(design), fly: id }); }, open: openDesign, toast, refresh, teach: (id, at) => { if (!waiting) toPad({ lesson: id, at, restore: lastFlight }); } }; // teach: play a tutorial, see ../flight/src/lessons.js. at: go on where lesson.at left off

// Name the keys the way this keyboard does.
if (/Mac|iPhone|iPad/.test(navigator.platform)) {
  for (const el of document.querySelectorAll('[title*="Ctrl+"]')) el.title = el.title.replace('Ctrl+', '⌘');
  $('cmdkeys').textContent = '⌘Z, ⇧⌘Z, ⌘S';
}

/* ---------- Start ---------- */
const start = kept => {
  const first = [kept?.design, store.read(KEYS.draft, null), SAMPLES[1]].find(d => d && good(d)) || E.blank();
  design = JSON.parse(JSON.stringify(first)); auto = E.isAuto(design);
  const ro = new ResizeObserver(() => { if (!view.own) fit(); drawYard(); });
  ro.observe($('yard'));
  fit(); refresh();
  lastFlight = kept?.flight || store.read(KEYS.flight, null);
  $('resume').hidden = !lastFlight?.sim;
  waits(lastFlight?.about); lastLesson = kept?.lesson || store.read(KEYS.lesson, null);
  if (lastLesson && !(about?.at > lastLesson.about.at)) toast(`You were in the tutorial “${lastLesson.name}”.`, 'Go on', () => Builder.teach(lastLesson.id, lastLesson.at));
  else if (lastFlight?.sim) toast(about ? `${about.name} is waiting. ${about.where}.` : 'Your last flight is still up there.', 'Resume', () => $('resume').click());
  dispatchEvent(new Event('builder-ready'));
};
window.claude?.hot?.snapshot?.(() => ({ design: E.tidy(design), flight: lastFlight, lesson: lastLesson }));
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data);
}
