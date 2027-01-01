/* Ak@sh · js/canvas.js
   Canvas: pan, zoom, drawing items, toolbar, locks, undo.
   Plain scripts loaded in order by index.html: top-level names are shared between the files. */
'use strict';

/* ── View: pan, zoom, drawing items ── */
const NOTE_COLORS = [{ id: null, color: null }, { id: 'cream', color: '#FFF4D6' }, { id: 'peach', color: '#FFE0CC' }, { id: 'pink', color: '#FFD6D6' }, { id: 'sage', color: '#E0F0E0' }, { id: 'sky', color: '#D6E5FF' }, { id: 'lavender', color: '#E5D6F0' }];
const hexToRgba = (h, a) => `rgba(${parseInt(h.slice(1, 3), 16)},${parseInt(h.slice(3, 5), 16)},${parseInt(h.slice(5, 7), 16)},${a})`;
const screenToWorld = (sx, sy) => ({ x: (sx - state.pan.x) / state.zoom, y: (sy - state.pan.y) / state.zoom });
let rasterizeTimer = null, viewAnim = null;
function applyTransform() {
  world.style.willChange = 'transform';
  world.style.transform = `translate(${state.pan.x}px, ${state.pan.y}px) scale(${state.zoom})`;
  world.style.setProperty('--hz', clamp(1 / state.zoom, 0.5, 3));
  $('zoom-display').textContent = Math.round(state.zoom * 100) + '%';
  const g = 28 * state.zoom * (state.zoom < 0.35 ? 4 : 1);
  viewport.style.backgroundSize = g + 'px ' + g + 'px'; viewport.style.backgroundPosition = state.pan.x + 'px ' + state.pan.y + 'px';
  cullItems(); clearTimeout(rasterizeTimer);
  rasterizeTimer = setTimeout(() => { world.style.willChange = 'auto'; }, 250);
  if (scaleMode) positionScaleOverlay(selectedItems());
  if (Popup.open) Popup.place();
  scheduleMinimap();
}
viewport.addEventListener('scroll', () => { viewport.scrollTop = viewport.scrollLeft = 0; });
function setView(pan, zoom, animate = true) {
  cancelAnimationFrame(viewAnim);
  if (!animate || matchMedia('(prefers-reduced-motion: reduce)').matches) { state.pan = pan; state.zoom = zoom; applyTransform(); scheduleViewSave(); return; }
  const a = { ...state.pan }, z0 = state.zoom; let t0 = null;
  const step = (t) => { if (t0 === null) t0 = t; const k = Math.min(1, (t - t0) / 180), e = 1 - (1 - k) ** 3; state.zoom = z0 + (zoom - z0) * e; state.pan = { x: a.x + (pan.x - a.x) * e, y: a.y + (pan.y - a.y) * e }; applyTransform(); if (k < 1) viewAnim = requestAnimationFrame(step); else scheduleViewSave(); };
  viewAnim = requestAnimationFrame(step);
}
function panBy(dx, dy) { cancelAnimationFrame(viewAnim); state.pan.x += dx; state.pan.y += dy; applyTransform(); scheduleViewSave(); }
function zoomAt(sx, sy, z) { cancelAnimationFrame(viewAnim); const w = screenToWorld(sx, sy); state.zoom = clamp(z, 0.1, 5); state.pan.x = sx - w.x * state.zoom; state.pan.y = sy - w.y * state.zoom; applyTransform(); scheduleViewSave(); }
const zoomCenter = (z) => zoomAt(innerWidth / 2, innerHeight / 2, z);
// Area of the window not covered by the sidebar or bars
const barTop = () => settings.bar === 'top' && !smallLayout();
const smallLayout = () => document.body.classList.contains('phone') || document.body.classList.contains('compact');
const clearArea = () => { const top = $('topbar').getBoundingClientRect().bottom, bar = $('context-toolbar').offsetHeight; if (smallLayout()) return { l: 10, t: top + 56, r: innerWidth - 10, b: innerHeight - 74 - bar }; return { l: ($('sidebar').classList.contains('visible') ? 316 : 16) + 50, t: top + (barTop() ? bar + 22 : 16), r: innerWidth - 16, b: innerHeight - (barTop() ? 84 : Math.max(84, 34 + bar)) }; };
function placeBar() { document.body.classList.toggle('bar-top', barTop()); document.body.style.setProperty('--bar-top', $('topbar').offsetTop + $('topbar').offsetHeight + 10 + 'px'); }
new ResizeObserver(placeBar).observe($('topbar'));   // the search row wraps in narrow windows
function setBar(v) { setSetting('bar', v); hideTagSuggest(); placeBar(); }
function bounds(items) { return { l: Math.min(...items.map(i => i.x)), t: Math.min(...items.map(i => i.y)), r: Math.max(...items.map(i => i.x + i.width)), b: Math.max(...items.map(i => i.y + i.height)) }; }
function zoomToSelection(items, max = 1.5) {
  if (!items.length) return; closeSmallOutline(); const b = bounds(items), a = clearArea();
  const z = clamp(Math.min((a.r - a.l - 40) / (b.r - b.l), (a.b - a.t - 40) / (b.b - b.t)), 0.1, max);
  setView({ x: (a.l + a.r) / 2 - (b.l + b.r) / 2 * z, y: (a.t + a.b) / 2 - (b.t + b.b) / 2 * z }, z);
}
const zoomToFitAll = () => zoomToSelection(state.items);
function flyTo(item) {
  closeSmallOutline();
  const z = state.zoom < 0.5 ? 1 : state.zoom, a = clearArea(), tall = item.height * z > a.b - a.t;
  selectItem(item.id);
  setView({ x: (a.l + a.r) / 2 - (item.x + item.width / 2) * z, y: tall ? a.t + 10 - item.y * z : (a.t + a.b) / 2 - (item.y + item.height / 2) * z }, z);
}
const navigateToItem = (item) => { pushNavHistory(); flyTo(item); };
// --- Minimap: bird's-eye overview of the whole canvas with a draggable viewport rectangle ---
function scheduleMinimap() {
  if (mmRaf != null || !minimapVisible) return;
  mmRaf = requestAnimationFrame(() => { mmRaf = null; try { drawMinimap(); } catch (e) {} });
}
function mmColorFor(t) {
  if (t === 'image') return 'rgba(90,140,200,0.9)';
  if (t === 'frame') return 'rgba(180,168,140,0.35)';
  if (t === 'file') return 'rgba(150,120,190,0.9)';
  if (t === 'canvaslink') return 'rgba(80,175,150,0.9)';
  if (t === 'shape') return 'rgba(120,116,108,0.55)';
  return 'rgba(70,68,64,0.75)'; // text
}
function drawMinimap() {
  const cvs = $('minimap'); if (!cvs || !minimapVisible) return;
  const ctx = cvs.getContext('2d');
  const cssW = cvs.clientWidth, cssH = cvs.clientHeight;
  const dpr = window.devicePixelRatio || 1;
  if (cvs.width !== Math.round(cssW * dpr) || cvs.height !== Math.round(cssH * dpr)) { cvs.width = Math.round(cssW * dpr); cvs.height = Math.round(cssH * dpr); }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  // World bounds = union of all items and the current viewport (so the viewport rect is always shown)
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const it of state.items) {
    minX = Math.min(minX, it.x); minY = Math.min(minY, it.y);
    maxX = Math.max(maxX, it.x + (it.width || 200)); maxY = Math.max(maxY, it.y + (it.height || 100));
  }
  const vw = viewport.clientWidth, vh = viewport.clientHeight;
  const tl = screenToWorld(0, 0), br = screenToWorld(vw, vh);
  minX = Math.min(minX, tl.x); minY = Math.min(minY, tl.y);
  maxX = Math.max(maxX, br.x); maxY = Math.max(maxY, br.y);
  if (!isFinite(minX)) { minX = tl.x; minY = tl.y; maxX = br.x; maxY = br.y; }
  const pad = Math.max(40, (maxX - minX) * 0.05);
  minX -= pad; minY -= pad; maxX += pad; maxY += pad;
  const worldW = Math.max(1, maxX - minX), worldH = Math.max(1, maxY - minY);
  const scale = Math.min(cssW / worldW, cssH / worldH);
  const offX = (cssW - worldW * scale) / 2, offY = (cssH - worldH * scale) / 2;
  mmTransform = { minX, minY, scale, offX, offY };
  const w2m = (wx, wy) => ({ x: offX + (wx - minX) * scale, y: offY + (wy - minY) * scale });

  // Frames first (background), then everything else
  for (const it of state.items) {
    if (it.type !== 'frame') continue;
    const a = w2m(it.x, it.y);
    ctx.fillStyle = mmColorFor('frame');
    ctx.fillRect(a.x, a.y, Math.max(1, (it.width || 200) * scale), Math.max(1, (it.height || 100) * scale));
  }
  for (const it of state.items) {
    if (it.type === 'frame' || isInk(it)) continue;
    const a = w2m(it.x, it.y);
    ctx.fillStyle = mmColorFor(it.type);
    ctx.fillRect(a.x, a.y, Math.max(2, (it.width || 200) * scale), Math.max(2, (it.height || 100) * scale));
  }

  // Viewport rectangle
  const va = w2m(tl.x, tl.y), vb = w2m(br.x, br.y);
  ctx.fillStyle = 'rgba(70,130,200,0.12)';
  ctx.fillRect(va.x, va.y, vb.x - va.x, vb.y - va.y);
  ctx.strokeStyle = 'rgba(70,130,200,0.95)'; ctx.lineWidth = 1.5;
  ctx.strokeRect(va.x, va.y, vb.x - va.x, vb.y - va.y);
}
function mmPanTo(clientX, clientY) {
  const cvs = $('minimap'); const t = mmTransform; if (!cvs || !t) return;
  const r = cvs.getBoundingClientRect();
  const wx = (clientX - r.left - t.offX) / t.scale + t.minX;
  const wy = (clientY - r.top - t.offY) / t.scale + t.minY;
  state.pan.x = viewport.clientWidth / 2 - wx * state.zoom;
  state.pan.y = viewport.clientHeight / 2 - wy * state.zoom;
  applyTransform();
}
function toggleMinimap() {
  minimapVisible = !minimapVisible;
  $('minimap-wrap').classList.toggle('hidden', !minimapVisible);
  if (minimapVisible) drawMinimap();
}
$('minimap').addEventListener('mousedown', (e) => {
  e.preventDefault(); e.stopPropagation();
  mmPanTo(e.clientX, e.clientY);
  const onMove = (ev) => mmPanTo(ev.clientX, ev.clientY);
  const onUp = () => { window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); };
  window.addEventListener('mousemove', onMove); window.addEventListener('mouseup', onUp);
});
function cullItems() {
  const vW = innerWidth, vH = innerHeight, pad = 300;
  for (const item of state.items) {
    const el = itemElements.get(item.id); if (!el) continue;
    const x = item.x * state.zoom + state.pan.x, y = item.y * state.zoom + state.pan.y;
    const show = item.id === Ed.id || (x + item.width * state.zoom + pad > 0 && x - pad < vW && y + item.height * state.zoom + pad > 0 && y - pad < vH);
    const want = show ? '' : 'none'; if (el.style.display !== want) el.style.display = want;   // most items stay as they are from one step to the next
    if (item.type === 'image' && show) { const img = el.querySelector('img'); if (!img.src) { const url = storage.getImageUrl(item.file); if (url) img.src = url; } }
  }
}
function makeElement(item) {
  const el = el_('div', 'item ' + item.type); el.dataset.id = item.id;
  if (item.type === 'image') { const i = document.createElement('img'); i.draggable = false; i.decoding = 'async'; el.appendChild(i); }
  else if (item.type === 'text') { const g = el_('div', 'note-grip', '⠿ Move'); g.title = 'Drag to move this note while you keep writing'; el.append(el_('div', 'text-content'), g); }
  else if (item.type === 'file') el.innerHTML = `<div class="file-icon">${docIcon(item.originalName || item.file)}</div><div class="file-info"><div class="file-name"></div><div class="file-meta"></div></div>`;
  else if (item.type === 'canvaslink') el.innerHTML = '<div class="canvaslink-icon">\u{1F517}</div><div class="canvaslink-info"><div class="canvaslink-title"></div><div class="canvaslink-meta"></div></div><div class="canvaslink-arrow">→</div>';
  else if (item.type === 'frame') el.appendChild(el_('div', 'frame-title'));
  else if (item.type === 'shape') { el.appendChild(document.createElementNS(SVGNS, 'svg')); el.appendChild(el_('div', 'shape-text')); }
  else if (isInk(item)) { const svg = document.createElementNS(SVGNS, 'svg'); svg.innerHTML = '<path class="hit"/><path class="ink"/>' + (item.type === 'line' ? '<polygon class="head"/><polygon class="head"/>' : ''); el.appendChild(svg); }
  return el;
}
function renderAll() {
  nameImages();
  emptyState.style.display = state.items.length ? 'none' : 'block';
  syncLines();
  const gone = new Set(itemElements.keys()), lockedFrames = state.items.filter(f => f.type === 'frame' && f.locked), minute = Math.floor(Date.now() / 60000), ids = new Set(state.items.map(i => i.id)); let prev = null;
  for (const item of state.items) {
    gone.delete(item.id); let el = itemElements.get(item.id);
    if (!el) { el = makeElement(item); itemElements.set(item.id, el); }
    // DOM order is stacking order. The note being edited is never re-inserted, which would drop its caret.
    const should = prev ? prev.nextSibling : $('links').nextSibling;
    if (el !== should && !(item.id === Ed.id && el.parentNode)) world.insertBefore(el, should);
    // Everything updateItemElement draws comes from the item, plus: is it being edited, does its linked note exist, and the clock (for "5m ago" and overdue)
    const sig = JSON.stringify(item) + (item.id === Ed.id ? 'E' : '') + (item.noteItemId && ids.has(item.noteItemId) ? 'N' : '') + minute;
    prev = el; if (el._sig !== sig) { updateItemElement(el, item); el._sig = sig; }
    el.classList.toggle('locked', !!item.locked); el.classList.toggle('in-locked-frame', !item.locked && lockedFrames.some(f => f.id !== item.id && encloses(f, item)));
  }
  gone.forEach(id => { itemElements.get(id).remove(); itemElements.delete(id); state.selectedIds.delete(id); });
  updateSelectionVisuals(); updateContextToolbar(); applyTransform(); drawLinks();
  if (state.searchQuery) applySearchFilter(false);
  if ($('sidebar').classList.contains('visible')) renderSidebar();
}
function place(el, item) {
  el.style.left = item.x + 'px'; el.style.top = item.y + 'px'; el.style.width = item.width + 'px';
  if (item.id === Ed.id) { el.style.height = 'auto'; el.style.minHeight = (item.manualH ? item.height : 44) + 'px'; }
  else { el.style.minHeight = ''; el.style.height = (item.type === 'text' && item.collapsed ? 38 : item.height) + 'px'; }
  if (item.type === 'line') placeLine(el, item);
}
// Move/resize without re-rendering every note
function placeItems(items) { [...items, ...syncLines(items)].forEach(i => { const el = itemElements.get(i.id); if (el) place(el, i); }); drawLinks(); scheduleMinimap(); Share.changed(); }
function badge(el, cls, on, make) { let b = el.querySelector(':scope > .' + cls); if (!on) { if (b) b.remove(); return null; } if (!b) { b = el_('div', cls); if (make) make(b); el.appendChild(b); } return b; }
function updateItemElement(el, item) {
  place(el, item);
  if (item.type === 'text') {
    setCols(el, item.cols); const tc = el.querySelector('.text-content'), src = item.contentHtml || '\0' + (item.content || '');
    if (item.id !== Ed.id) {
      if (el._src !== src) { tc.innerHTML = item.contentHtml ? normalizeHtml(item.contentHtml) : renderMarkdown(item.content); showMentions(tc); el._src = src; }
      el.toggleAttribute('data-empty', !(item.content || '').trim() && !(item.contentHtml || '').includes('cb-line'));
    }
    el.style.fontFamily = item.fontFamily || "'Inter Tight', sans-serif"; el.style.fontSize = (item.fontSize || 14) + 'px';
    const c = NOTE_COLORS.find(c => c.id === (item.bgColor || null)); el.style.background = c && c.color || '';
    el.classList.toggle('collapsed', !!item.collapsed);
    const todos = noteTodos(item).filter(t => !t.q), done = todos.filter(t => t.done).length, p = badge(el, 'todo-progress', todos.length > 1);
    if (p) { p.textContent = done + '/' + todos.length; p.classList.toggle('all', done === todos.length); }
  } else if (item.type === 'frame') {
    const c = NOTE_COLORS.find(c => c.id === (item.bgColor || 'cream')); el.style.background = c && c.color ? hexToRgba(c.color, 0.75) : 'rgba(27,26,23,0.04)';
    const t = el.querySelector('.frame-title'); if (t.contentEditable !== 'true') { t.textContent = item.title || 'Double-click to name'; t.classList.toggle('untitled', !item.title); }
  } else if (item.type === 'shape' || isInk(item)) { drawInk(el, item);
  } else if (item.type === 'file') {
    el.querySelector('.file-name').textContent = item.originalName || item.file;
    el.querySelector('.file-meta').textContent = (item.originalName || item.file || '').split('.').pop().toUpperCase() + ' document';
  } else if (item.type === 'canvaslink') {
    el.querySelector('.canvaslink-title').textContent = item.targetItemPreview || 'Linked item';
    el.querySelector('.canvaslink-meta').textContent = '\u{1F4C1} ' + (item.targetWorkspaceName || 'Unknown workspace');
  }
  badge(el, 'lock-icon', item.locked, b => { b.textContent = '\u{1F512}'; });
  const nm = badge(el, 'img-name', item.type === 'image' && item.name); if (nm) nm.textContent = item.name;
  badge(el, 'note-badge', item.type === 'image' && byId(item.noteItemId), b => { b.textContent = '\u{1F4AC}'; b.title = 'Open the note for this image'; });
  badge(el, 'item-pin', item.pinned, b => { b.innerHTML = '<svg viewBox="0 0 14 14" fill="currentColor"><path d="M3 1.5h8a.5.5 0 01.5.5v10.5a.5.5 0 01-.8.4L7 10l-3.7 2.9a.5.5 0 01-.8-.4V2a.5.5 0 01.5-.5z"/></svg>'; });
  const tags = badge(el, 'item-tags', (item.tags || []).length);
  if (tags) { tags.innerHTML = ''; item.tags.forEach(t => {
    const l = t.toLowerCase(), due = /^due:\d{4}-/.test(l), chip = el_('span', 'tag-chip' + (['p1', 'p2', 'done'].includes(l) ? ' tag-' + l : due ? (isOverdue(item) ? ' overdue' : ' due') : l[0] === '@' && l.length > 1 ? ' person' : ''), due ? 'due ' + dueLabel(t.slice(4)) : t); tags.appendChild(chip); }); }
  const ts = badge(el, 'item-timestamp', item.createdAt);
  if (ts) ts.textContent = 'Created ' + timeAgo(item.createdAt) + (item.modifiedAt && item.modifiedAt - item.createdAt > 60000 ? ' · Edited ' + timeAgo(item.modifiedAt) : '');
  const act = isActionItem(item), ab = badge(el, 'action-badge', act); if (ab) { const p = getActionPriority(item); ab.className = 'action-badge' + (p < 3 ? ' p' + p : ''); }
  const fu = hasTag(item, 'followup'), fb = badge(el, 'follow-flag', fu); if (fb) { const d = isActionDone(item); fb.textContent = d ? '\u2713' : '?'; fb.classList.toggle('done', d); }
  if (item.type === 'image') { const key = JSON.stringify(item.marks || []) + (item.height / item.width).toFixed(3); if (el._marks !== key) { el._marks = key; let box = el.querySelector(':scope > .marks'); if (!box) { box = el_('div', 'marks'); el.querySelector('img').after(box); } drawMarks(box, item); } }
  el.classList.toggle('action-done', (act || fu) && isActionDone(item));
}
const SVGNS = 'http://www.w3.org/2000/svg';
const markAnchor = (m) => (m.k === 'box' || m.k === 'hi') && m.p.length > 3 ? [Math.min(m.p[0], m.p[2]), Math.min(m.p[1], m.p[3])] : [m.p[0], m.p[1]];
// Points are fractions of the picture (0..1), so marks follow it when it is resized. all = number every mark (the editor); the canvas numbers only those that say something.
function drawMarks(box, item, { all = false, ratio = item.height / item.width, hot = null } = {}) {
  box.innerHTML = ''; const marks = item.marks || []; if (!marks.length) return; const W = 1000, H = W * ratio, svg = document.createElementNS(SVGNS, 'svg'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('preserveAspectRatio', 'none');
  const add = (tag, attrs, m) => { const e = document.createElementNS(SVGNS, tag); Object.entries(attrs).forEach(([k, v]) => { if (k !== 'class') e.setAttribute(k, v); }); if (attrs.class) e.classList.add(attrs.class); if (m.done) e.classList.add('done'); if (m.id === hot) e.classList.add('hot'); svg.appendChild(e); };
  marks.forEach((m, i) => { const p = m.p.map((v, j) => v * (j % 2 ? H : W));
    if (m.k === 'pen') add('polyline', { points: p.join(' ') }, m);
    else if (m.k === 'box' && p.length > 3) add('rect', { x: Math.min(p[0], p[2]), y: Math.min(p[1], p[3]), width: Math.abs(p[2] - p[0]), height: Math.abs(p[3] - p[1]), rx: 6 }, m);
    else if (m.k === 'hi' && p.length > 3) add('rect', { class: 'hi', x: Math.min(p[0], p[2]), y: Math.min(p[1], p[3]), width: Math.abs(p[2] - p[0]), height: Math.abs(p[3] - p[1]), rx: 3 }, m);
    else if (m.k === 'arrow' && p.length > 3) { const a = Math.atan2(p[3] - p[1], p[2] - p[0]), L = 26, k = 0.45; add('line', { x1: p[0], y1: p[1], x2: p[2], y2: p[3] }, m); add('polyline', { points: [p[2] - L * Math.cos(a - k), p[3] - L * Math.sin(a - k), p[2], p[3], p[2] - L * Math.cos(a + k), p[3] - L * Math.sin(a + k)].join(' ') }, m); }
    if (all || m.ask || m.text) { const [x, y] = markAnchor(m), n = el_('span', 'mark-n' + (m.done ? ' done' : m.ask ? '' : ' plain'), i + 1); n.style.left = x * 100 + '%'; n.style.top = y * 100 + '%'; n.dataset.mark = m.id; box.appendChild(n); } });
  box.prepend(svg);
}
function drawLinks() {   // dotted line between an image and its note
  let d = '';
  for (const n of state.items) { if (n.type !== 'text' || !n.linkedImageId) continue; const i = byId(n.linkedImageId); if (!i) continue;
    const right = n.x + n.width / 2 > i.x + i.width / 2, x1 = right ? i.x + i.width : i.x, x2 = right ? n.x : n.x + n.width, y1 = clamp(n.y + 20, i.y, i.y + i.height), y2 = n.y + 20, m = (x1 + x2) / 2;
    d += `M${x1} ${y1}C${m} ${y1} ${m} ${y2} ${x2} ${y2}`; }
  const box = $('links'); box.textContent = ''; if (d) { const p = document.createElementNS(SVGNS, 'path'); p.setAttribute('d', d); box.appendChild(p); }   // set as a value, never as markup: the positions come from canvas.json
}
function updateSelectionVisuals() {
  itemElements.forEach((el, id) => {
    const on = state.selectedIds.has(id); if (!on && !el._on) return;   // was not selected and still isn't: nothing to redraw
    el._on = on; el.classList.toggle('selected', on);
    let h = el.querySelector(':scope > .handles');
    if (on && state.selectedIds.size === 1) { if (!h) { const line = el.classList.contains('line'); h = el_('div', 'handles'); (line ? ['a', 'b'] : ['n', 's', 'w', 'e', 'nw', 'ne', 'sw', 'se']).forEach(d => { const k = el_('div', 'handle ' + d); k.dataset.dir = d; h.appendChild(k); }); el.appendChild(h); if (line) placeLine(el, byId(id)); } }
    else if (h) h.remove();
  });
}
function selectItem(id, toggle = false) {
  if (scaleMode) exitScaleMode();
  if (!id) state.selectedIds.clear();
  else if (toggle) state.selectedIds.has(id) ? state.selectedIds.delete(id) : state.selectedIds.add(id);
  else { state.selectedIds.clear(); state.selectedIds.add(id); }
  updateSelectionVisuals(); updateContextToolbar();
}

/* ── Bottom toolbar ── */
function updateContextToolbar() {
  const sel = selectedItems().filter(notLocked()), one = sel.length === 1 ? sel[0] : null, editing = !!Ed.id, bar = $('context-toolbar');
  bar.classList.toggle('visible', sel.length > 0); if (!sel.length) { hideTagSuggest(); return; }
  const show = (id, on) => { $(id).style.display = on ? 'inline-flex' : 'none'; };
  const colorable = sel.filter(i => i.type === 'text' || i.type === 'frame' || i.type === 'shape');
  show('edit-controls', editing); show('tag-controls', !editing && !sel.every(isInk)); show('item-buttons', !editing); show('done-btn', editing);
  show('text-controls', sel.every(i => i.type === 'text' || i.type === 'shape')); show('frame-controls', !editing && colorable.length === sel.length);
  updateDrawControls(sel, editing);
  if (one && (one.type === 'text' || one.type === 'shape')) { $('font-family').value = one.fontFamily || "'Inter Tight', sans-serif"; $('font-size').value = one.fontSize || 14; }
  if (colorable.length) fillSwatches($('color-swatches'), colorable);
  const input = $('tag-input');
  if (document.activeElement !== input) { input.value = one ? (one.tags || []).join(', ') : ''; input.placeholder = one ? 'comma, separated' : 'add to all ' + sel.length; }
}
function fillSwatches(row, items, after) {
  row.innerHTML = ''; const frames = items.some(i => i.type === 'frame');
  NOTE_COLORS.filter(c => c.id || !frames).forEach(c => {
    const b = el_('button', 'swatch' + (c.id ? '' : ' default') + (items.every(i => (i.bgColor || (i.type === 'frame' ? 'cream' : null)) === c.id) ? ' active' : ''));
    b.title = c.id || 'no colour'; if (c.color) b.style.background = c.color; b.onmousedown = e => e.preventDefault();
    b.onclick = () => { pushUndo(); items.forEach(i => { i.bgColor = c.id; i.modifiedAt = Date.now(); }); renderAll(); scheduleSave(); if (after) after(); };
    row.appendChild(b);
  });
}
let tagEditIds = [];
function commitTagInput() {
  const input = $('tag-input'), items = tagEditIds.map(byId).filter(Boolean); if (!items.length) return;
  const tags = parseTags(input.value);
  const next = items.map(i => items.length === 1 ? tags : parseTags([...(i.tags || []), ...tags].join(',')));
  if (items.every((i, k) => JSON.stringify(i.tags || []) === JSON.stringify(next[k]))) return;
  pushUndo(); items.forEach((i, k) => { i.tags = next[k]; i.modifiedAt = Date.now(); });
  if (items.length > 1) input.value = '';
  renderAll(); scheduleSave();
}
function allExistingTags() { const c = new Map(); state.items.forEach(i => (i.tags || []).forEach(t => c.set(t, (c.get(t) || 0) + 1))); return [...c].sort((a, b) => b[1] - a[1]).map(e => e[0]).filter(t => !/^due:/i.test(t)); }
function showTagSuggest() {
  const box = $('tag-suggest'), input = $('tag-input'), parts = input.value.split(','), last = parts.pop().trim().toLowerCase(), have = parts.map(p => p.trim().toLowerCase());
  const base = ['action', 'followup', 'p1', 'p2', 'due:today', 'due:tomorrow', 'done'], all = [...new Set([...allExistingTags(), ...base])];
  const list = all.filter(t => !have.includes(t.toLowerCase()) && t.toLowerCase() !== last && (have.length && !last || !last || t.toLowerCase().includes(last))).slice(0, 18);
  box.innerHTML = ''; if (!list.length) { hideTagSuggest(); return; }
  box.appendChild(el_('div', 'ts-label', 'Add a tag'));
  list.forEach(t => { const b = el_('button', '', t); b.onmousedown = (e) => {
    e.preventDefault(); const full = all.some(x => x.toLowerCase() === last); // keep a complete tag, replace a half-typed one
    input.value = [...parts.map(p => p.trim()), ...(full && last ? [last] : []), t].filter(Boolean).join(', ') + ', '; commitTagInput(); showTagSuggest(); }; box.appendChild(b); });
  box.classList.add('visible'); const r = input.getBoundingClientRect();
  box.style.left = r.left + 'px'; box.style.top = (barTop() ? r.bottom + 12 : r.top - box.offsetHeight - 12) + 'px';
}
function hideTagSuggest() { $('tag-suggest').classList.remove('visible'); }
$('tag-input').addEventListener('focus', () => { tagEditIds = selectedItems().filter(notLocked()).map(i => i.id); const t = $('tag-input'); if (t.value.trim()) t.value = t.value.replace(/[,\s]*$/, ', '); t.setSelectionRange(t.value.length, t.value.length); showTagSuggest(); });
$('tag-input').addEventListener('input', showTagSuggest);
$('tag-input').addEventListener('blur', () => { commitTagInput(); hideTagSuggest(); updateContextToolbar(); });
$('tag-input').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); e.target.blur(); } });

/* ── Locks ── */
const encloses = (f, i) => i.x >= f.x && i.y >= f.y && i.x + i.width <= f.x + f.width && i.y + i.height <= f.y + f.height;
function isContainedInLockedFrame(id) { const item = byId(id); return !!item && state.items.some(f => f.type === 'frame' && f.locked && f.id !== id && encloses(f, item)); }
// For filtering many items at once: finds the locked frames a single time
const notLocked = () => { const lf = state.items.filter(f => f.type === 'frame' && f.locked); return (i) => !i.locked && !lf.some(f => f.id !== i.id && encloses(f, i)); };
function isItemInLockedFrame(id) { const item = byId(id); return !!item && (!!item.locked || isContainedInLockedFrame(id)); }
const isPointInLockedFrame = (x, y) => state.items.some(f => f.type === 'frame' && f.locked && x >= f.x && x <= f.x + f.width && y >= f.y && y <= f.y + f.height);
const frameContents = (f) => state.items.filter(i => i.id !== f.id && encloses(f, i));
function withFrameContents(items) { const s = new Set(items); items.forEach(i => { if (i.type === 'frame') frameContents(i).forEach(c => s.add(c)); }); return state.items.filter(i => s.has(i)); }
let scaleMode = null;

function positionScaleOverlay(items) {
  if (!items.length) return;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  items.forEach(i => {
    minX = Math.min(minX, i.x);
    minY = Math.min(minY, i.y);
    maxX = Math.max(maxX, i.x + (i.width || 200));
    maxY = Math.max(maxY, i.y + (i.height || 100));
  });
  const overlay = $('scale-overlay');
  const sl = minX * state.zoom + state.pan.x;
  const st = minY * state.zoom + state.pan.y;
  const sw = (maxX - minX) * state.zoom;
  const sh = (maxY - minY) * state.zoom;
  overlay.style.left = sl + 'px';
  overlay.style.top = st + 'px';
  overlay.style.width = sw + 'px';
  overlay.style.height = sh + 'px';
}

function enterScaleMode(items) {
  const movable = items.filter(notLocked());
  if (movable.length < 2) return;
  pushUndo();
  const originals = movable.map(i => ({ id: i.id, x: i.x, y: i.y, width: i.width || 200, height: i.height || 100 }));
  // Bounding box in world coords
  let bMinX = Infinity, bMinY = Infinity, bMaxX = -Infinity, bMaxY = -Infinity;
  originals.forEach(o => {
    bMinX = Math.min(bMinX, o.x); bMinY = Math.min(bMinY, o.y);
    bMaxX = Math.max(bMaxX, o.x + o.width); bMaxY = Math.max(bMaxY, o.y + o.height);
  });
  const bboxW = bMaxX - bMinX;
  const bboxH = bMaxY - bMinY;
  const centerX = (bMinX + bMaxX) / 2;
  const centerY = (bMinY + bMaxY) / 2;

  const overlay = $('scale-overlay');
  positionScaleOverlay(movable);
  overlay.classList.add('active');

  const onHandleDown = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const startMX = e.clientX;
    const startMY = e.clientY;
    // Anchor is the opposite corner in screen coords
    const corner = e.target.dataset.corner;
    const anchorWX = (corner.includes('e') ? bMinX : bMaxX);
    const anchorWY = (corner.includes('s') ? bMinY : bMaxY);
    const cornerWX = (corner.includes('e') ? bMaxX : bMinX);
    const cornerWY = (corner.includes('s') ? bMaxY : bMinY);
    const startDistX = (cornerWX - anchorWX) * state.zoom;
    const startDistY = (cornerWY - anchorWY) * state.zoom;
    const startDist = Math.sqrt(startDistX * startDistX + startDistY * startDistY);

    const onMove = (ev) => {
      const dx = ev.clientX - startMX;
      const dy = ev.clientY - startMY;
      const newDistX = startDistX + dx;
      const newDistY = startDistY + dy;
      const newDist = Math.sqrt(newDistX * newDistX + newDistY * newDistY);
      let scale = newDist / startDist;
      scale = Math.max(0.1, Math.min(5, scale));
      const newBboxW = bboxW * scale;
      const newBboxH = bboxH * scale;
      // Anchor stays fixed in world coords
      const newMinX = corner.includes('e') ? anchorWX : anchorWX - newBboxW;
      const newMinY = corner.includes('s') ? anchorWY : anchorWY - newBboxH;
      movable.forEach((item, idx) => {
        const o = originals[idx];
        const relX = (o.x - bMinX) / bboxW;
        const relY = (o.y - bMinY) / bboxH;
        const relW = o.width / bboxW;
        const relH = o.height / bboxH;
        item.x = newMinX + relX * newBboxW;
        item.y = newMinY + relY * newBboxH;
        item.width = relW * newBboxW;
        item.height = relH * newBboxH; if (item.type === 'text') { item.autoSize = false; delete item.layout; if (!(item.cols > 1)) item.manualH = true; }
        item.modifiedAt = Date.now();
      });
      positionScaleOverlay(movable);
      placeItems(movable);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      movable.forEach(i => { if (i.cols > 1) { const el = itemElements.get(i.id); el.style.width = i.width + 'px'; fitNote(i, el); } });   // columns refit their height
      exitScaleMode(); renderAll(); scheduleSave(); enterScaleMode(movable);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handles = overlay.querySelectorAll('.scale-handle');
  handles.forEach(h => h.addEventListener('mousedown', onHandleDown));

  scaleMode = {
    cleanup: () => {
      overlay.classList.remove('active');
      handles.forEach(h => h.removeEventListener('mousedown', onHandleDown));
      scaleMode = null;
    }
  };
}

function exitScaleMode() {
  if (scaleMode) scaleMode.cleanup();
}
/* ── Undo / redo ── */
const undoStack = [], redoStack = [];
const snapshot = () => JSON.stringify(state.items);
const UNDO_CHARS = 48e6;   // about 100 MB. A step is a copy of every item, so big canvases keep fewer steps (never less than 10)
function pushUndo(snap = snapshot()) {
  if (undoStack[undoStack.length - 1] === snap) return; undoStack.push(snap); redoStack.length = 0;
  let size = 0; for (const u of undoStack) size += u.length;
  while (undoStack.length > 100 || (size > UNDO_CHARS && undoStack.length > 10)) size -= undoStack.shift().length;
}
function timeTravel(from, to) {
  Ed.finish(); const now = snapshot(); let s; do { s = from.pop(); } while (s === now && from.length);
  if (!s || s === now) { toast('Nothing to ' + (from === undoStack ? 'undo' : 'redo'), 1200); return; }
  to.push(now); const keep = [...state.selectedIds]; state.items = uniqueIds(JSON.parse(s)); state.selectedIds = new Set(keep.filter(byId)); renderAll(); scheduleSave();
}
const performUndo = () => timeTravel(undoStack, redoStack), performRedo = () => timeTravel(redoStack, undoStack);
