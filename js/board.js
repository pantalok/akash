/* Ak@sh · js/board.js
   Board: the tabs of a workspace, and what makes a tab a whiteboard: shapes, arrows, pen strokes and the tools that draw them.
   Plain scripts loaded in order by index.html: top-level names are shared between the files. */
'use strict';

/* ── Tabs of a workspace ──
   Every tab is a canvas of its own with its own view and undo history. They are all saved in canvas.json (see docText in core.js). */
const newBoard = (o) => ({ id: 'b_' + uid(), name: 'Whiteboard', items: [], pan: { x: 0, y: 0 }, zoom: 1, undo: [], redo: [], ...o });
let tabDrag = null;   // the tab being dragged to a new place
function renderTabs() {
  const box = $('tabs'); box.innerHTML = '';
  const mark = (t, side) => { box.querySelectorAll('.drop-before, .drop-after').forEach(x => x.classList.remove('drop-before', 'drop-after')); if (t) t.classList.add(side); };
  syncBoard().forEach((b, n) => {
    const t = el_('button', 'tab' + (b.id === boardId ? ' active' : '') + (b.temp && Share.on ? ' shared' : ''), b.name); t.setAttribute('role', 'tab'); t.setAttribute('aria-selected', b.id === boardId); t.dataset.id = b.id;
    const key = n < 9 && (CMD.goTab.keys || [])[n]; t.title = b.name + (key ? ' (' + prettyKey(key) + ')' : '') + ' · double-click to rename, drag to move, right-click for more';
    t.onclick = (e) => { if (e.detail > 1) { editTabName(b); return; } if (b.id !== boardId) { pushNavHistory(); switchBoard(b.id); } };
    t.oncontextmenu = (e) => { e.preventDefault(); tabMenu(e.clientX, e.clientY, b); };
    // Drag a tab along the strip to move it. The first tab stays first: it is the one older copies of the app open.
    t.draggable = n > 0;
    t.ondragstart = (e) => { tabDrag = b; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', b.name); };
    t.ondragend = () => { tabDrag = null; mark(null); };
    t.ondragover = (e) => { if (!tabDrag || !boards.includes(tabDrag)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; const r = t.getBoundingClientRect(); mark(t, n > 0 && e.clientX < r.left + r.width / 2 ? 'drop-before' : 'drop-after'); };
    t.ondrop = (e) => { if (!tabDrag) return; e.preventDefault(); const d = tabDrag, after = t.classList.contains('drop-after'); tabDrag = null; if (d === b || !boards.includes(d)) { mark(null); return; }
      boards.splice(boards.indexOf(d), 1); boards.splice(boards.indexOf(b) + (after ? 1 : 0), 0, d); renderTabs(); scheduleSave(); };
    box.appendChild(t);
  });
  const add = el_('button', 'tab add', '+'); add.title = CMD.newTab.label; add.setAttribute('aria-label', CMD.newTab.label); add.onclick = () => newTab(); box.appendChild(add);
  document.body.classList.toggle('on-whiteboard', boardId !== 'main');   // shows the "clear this whiteboard" button
  const on = box.querySelector('.active'); if (on) on.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
// The name of a tab is typed where it stands. Enter or a click elsewhere keeps it, Esc leaves it as it was.
function editTabName(b) {
  const t = [...$('tabs').querySelectorAll('.tab')].find(x => x.dataset.id === b.id); if (!t) return;
  const box = el_('span', t.className + ' editing'), inp = el_('input'); let over = false;
  inp.type = 'text'; inp.value = b.name; inp.maxLength = 60; inp.spellcheck = false; inp.setAttribute('aria-label', 'Name of this tab');
  const fit = () => { inp.style.width = clamp(inp.value.length + 2, 6, 40) + 'ch'; }; fit(); inp.oninput = fit;
  const done = (keep) => { if (over) return; over = true; const v = inp.value.trim().slice(0, 60); if (keep && v && v !== b.name && boards.includes(b)) { b.name = v; scheduleSave(); } renderTabs(); };
  inp.onkeydown = (e) => { e.stopPropagation(); if (e.isComposing) return; if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); done(e.key === 'Enter'); } };
  inp.onblur = () => done(true);
  box.appendChild(inp); t.replaceWith(box); inp.focus(); inp.select();
}
function switchBoard(id) {
  if (id === boardId || !boards.some(b => b.id === id)) return false;
  Ed.finish(); closeMenu(); exitScaleMode(); setTool('select'); if (state.searchQuery) clearSearch();
  const from = curBoard(); syncBoard(); from.undo = undoStack.splice(0); from.redo = redoStack.splice(0);
  boardId = id; const b = curBoard();
  state.items = b.items; state.pan = b.pan; state.zoom = b.zoom; state.selectedIds.clear();
  (b.undo || []).forEach(u => undoStack.push(u)); (b.redo || []).forEach(u => redoStack.push(u)); b.undo = []; b.redo = [];
  itemElements.forEach(e => e.remove()); itemElements.clear();
  renderAll(); renderTabs(); scheduleViewSave(); return true;
}
function stepBoard(d) { const n = boards.length, i = boards.indexOf(curBoard()); if (n < 2) { toast('This workspace has one tab. “+” beside it adds another.', 2600); return; } pushNavHistory(); switchBoard(boards[(i + d + n) % n].id); }
const goBoard = (n) => { const b = boards[n]; if (!b) { toast(boards.length < 2 ? 'This workspace has one tab. “+” beside it adds another.' : 'There is no tab ' + (n + 1), 2000); return; } if (b.id !== boardId) { pushNavHistory(); switchBoard(b.id); } };
const freeTabName = () => { const names = new Set(boards.map(b => b.name)); let n = boards.length + 1, name; do name = 'Tab ' + n++; while (names.has(name)); return name; };
function addBoard(src) {
  const b = newBoard({ ...(src || {}), name: (src && src.name) || freeTabName(), ...(src && src.id ? {} : { id: 'b_' + uid() }) });
  pushNavHistory(); boards.push(b); switchBoard(b.id); scheduleSave(); return b;
}
// A new tab asks for its name straight away, in the tab itself
function newTab() { const b = addBoard(); setTimeout(() => { if (boards.includes(b) && b.id === boardId) editTabName(b); }, 60); return b; }
function duplicateBoard(b) {
  syncBoard(); const map = new Map(b.items.map(i => [i.id, uid()]));
  const items = clone(b.items).map(c => { c.id = map.get(c.id); ['noteItemId', 'linkedImageId', 'fromId', 'toId'].forEach(k => { if (c[k]) { if (map.has(c[k])) c[k] = map.get(c[k]); else delete c[k]; } }); return c; });
  if (b.temp && Share.holds()) Share.persistImages(b);   // the copy is a normal tab, so its pictures go into the folder
  addBoard({ name: b.name + ' copy', items, pan: { ...b.pan }, zoom: b.zoom });
}
function moveBoard(b, d) { const i = boards.indexOf(b), j = i + d; if (i < 1 || j < 1 || j >= boards.length) return; boards.splice(i, 1); boards.splice(j, 0, b); renderTabs(); scheduleSave(); }
async function deleteBoard(b) {
  if (b.temp && Share.on) { Share.end(); return; }
  syncBoard(); const n = b.items.length, st = storage;
  if (n && !await dialog({ title: 'Delete the tab “' + b.name + '”?', message: `It has ${n === 1 ? '1 item' : n + ' items'}. A copy goes into the backups folder; “Restore a backup…” in the File menu brings it back.`, buttons: [{ label: 'Cancel', value: null }, { label: 'Delete', value: true, primary: true }] })) return;
  if (st !== storage || !boards.includes(b) || b.id === 'main') return;
  if (n) { try { await st.writeTo('backups', 'tab-' + (b.name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 40) || 'whiteboard') + '-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json', JSON.stringify({ tab: { id: b.id, name: b.name, items: b.items, pan: b.pan, zoom: b.zoom } }, null, 2)); } catch (e) { toast('Could not write the backup, so the tab was kept: ' + e.message, 6000); return; } }
  if (b.id === boardId) switchBoard(boards[boards.indexOf(b) - 1].id);
  boards = boards.filter(x => x !== b); renderTabs(); scheduleSave(); toast('Tab deleted');
}
// Start a whiteboard again from empty. Whiteboard tabs only: the Notes tab keeps "Clear the canvas…" in the File menu.
async function clearBoard() {
  if (boardId === 'main') { toast('This clears a whiteboard tab. Open one first; the Notes tab is not touched.', 3200); return; }
  const b = curBoard(), n = state.items.length; if (!n) { toast('This whiteboard is already empty', 1600); return; }
  if (!await dialog({ title: 'Clear “' + b.name + '”?', message: `Removes ${n === 1 ? 'the 1 item' : 'all ' + n + ' items'} on this whiteboard: shapes, arrows, pen strokes and notes. Other tabs are not touched. ${prettyKey('Mod+Z')} brings it back until you close the page.`, buttons: [{ label: 'Cancel', value: null }, { label: 'Clear', value: true, primary: true }] })) return;
  if (curBoard() !== b) return;
  Ed.finish(); setTool('select'); pushUndo(); state.items = []; state.selectedIds.clear(); setView({ x: 0, y: 0 }, 1, false); renderAll(); scheduleSave(); toast('Whiteboard cleared · ' + prettyKey('Mod+Z') + ' to undo');
}
/* Move items to another tab (to = null: to a new one). They keep their ids, so links to them still arrive.
   Undo here brings them back; the tab they went to keeps its own undo step for their arrival. */
const LINK_KEYS = ['noteItemId', 'linkedImageId', 'fromId', 'toId'];
function sendToBoard(picked, to) {
  const from = curBoard(); if (!picked.length || to === from || (to && !boards.includes(to))) return;
  Ed.finish(); exitScaleMode(); const moving = withFrameContents(picked.filter(i => state.items.includes(i))), ids = new Set(moving.map(i => i.id)); if (!moving.length) return;
  pushUndo(); const fresh = !to; if (fresh) { to = newBoard({ name: freeTabName() }); boards.push(to); }
  state.items = state.items.filter(i => !ids.has(i.id));
  state.items.forEach(i => LINK_KEYS.forEach(k => { if (ids.has(i[k])) delete i[k]; })); moving.forEach(i => LINK_KEYS.forEach(k => { if (i[k] && !ids.has(i[k])) delete i[k]; }));   // an arrow or an image's note cannot reach across tabs
  if (to.items.length) { (to.undo = to.undo || []).push(JSON.stringify(to.items)); to.redo = []; const b = bounds(moving), tb = bounds(to.items), dx = Math.round(tb.l - b.l), dy = Math.round(tb.b + 80 - b.t); moving.forEach(i => { i.x += dx; i.y += dy; }); }   // below what is there
  else { to.pan = { ...state.pan }; to.zoom = state.zoom; }   // an empty tab shows them where they were
  to.items = [...to.items, ...moving]; state.selectedIds.clear(); renderAll(); renderTabs(); scheduleSave();
  toast(`Moved ${moving.length === 1 ? '1 item' : moving.length + ' items'} to “${to.name}” · ${prettyKey('Mod+Z')} brings ${moving.length === 1 ? 'it' : 'them'} back here`, 3600);
  if (fresh) { pushNavHistory(); switchBoard(to.id); setTimeout(() => { if (boards.includes(to) && to.id === boardId) editTabName(to); }, 60); }
}
const sendTargets = () => syncBoard().filter(b => b !== curBoard() && !b.temp);
const sendEntries = (picked) => [{ header: 'Move to tab' }, ...sendTargets().map(b => ({ label: b.name, run: () => sendToBoard(picked, b) })), '-', { label: 'A new tab', run: () => sendToBoard(picked, null) }];
// Undo can bring back items that have since been moved to another tab: those get a new id, so no two items share one
function uniqueIds(items) {
  const taken = new Set(boards.filter(b => b !== curBoard()).flatMap(b => b.items.map(i => i.id))), map = new Map(items.filter(i => taken.has(i.id)).map(i => [i.id, uid()])); if (!map.size) return items;
  items.forEach(i => { LINK_KEYS.forEach(k => { if (map.has(i[k])) i[k] = map.get(i[k]); }); if (map.has(i.id)) i.id = map.get(i.id); }); return items;
}
function tabMenu(x, y, b) {
  const i = boards.indexOf(b);
  openMenu(x, y, [{ label: 'Rename', run: () => editTabName(b) }, { label: 'Duplicate', run: () => duplicateBoard(b) }, '-', i > 1 && { label: 'Move left', run: () => moveBoard(b, -1) }, i > 0 && i < boards.length - 1 && { label: 'Move right', run: () => moveBoard(b, 1) }, '-', { cmd: 'newTab' }, b.id !== 'main' && { label: 'Clear…', run: () => { switchBoard(b.id); clearBoard(); } }, b.id !== 'main' && { label: b.temp && Share.on ? 'End shared session…' : 'Delete tab…', danger: true, run: () => deleteBoard(b) }]);
}
// An item on any tab: switches to its tab first
function findItem(id) { const b = syncBoard().find(b => b.items.some(i => i.id === id)); if (!b) return null; if (b.id !== boardId) switchBoard(b.id); return byId(id); }

/* ── Shapes, arrows and pen strokes ──
   Three more kinds of item. Like every other item they have x, y, width and height, so moving, resizing, frames, copy and undo treat them the same.
   shape  kind (rect · round · ellipse · diamond · cylinder), text, bgColor
   line   the diagonal of its box: flip says which corner it starts in (1 = right, 2 = bottom). head: end · both · none.
          fromId / toId join an end to another item; that end then follows the item's edge.
   draw   pts: the stroke as fractions of its box (0..1), so it follows the box when resized.
   All three: stroke (an id from STROKES), sw (line width), and for shape and line dash (dashed · dotted). */
const STROKES = [{ id: 'ink', color: '#1B1A17' }, { id: 'gray', color: '#8A867C' }, { id: 'red', color: '#D0402B' }, { id: 'orange', color: '#D9822B' }, { id: 'green', color: '#2F8F5B' }, { id: 'blue', color: '#2F6FD0' }, { id: 'purple', color: '#7B4FC4' }];
const WIDTHS = [[1.5, 'Thin'], [2.5, 'Medium'], [4, 'Thick'], [8, 'Marker']];
const SHAPE_NAMES = { rect: 'Rectangle', round: 'Rounded rectangle', ellipse: 'Ellipse', diamond: 'Diamond', cylinder: 'Cylinder' };
const SHAPE_SVG = {
  rect: '<rect width="100%" height="100%" rx="2"/>', round: '<rect width="100%" height="100%" rx="16"/>', ellipse: '<ellipse cx="50%" cy="50%" rx="50%" ry="50%"/>',
  diamond: '<polygon points="50,0 100,50 50,100 0,50"/>', cylinder: '<path d="M0,14A50,14 0 0 1 100,14V86A50,14 0 0 1 0,86Z"/><path class="open" d="M0,14A50,14 0 0 0 100,14"/>' };
const SHAPE_SIZE = { rect: [170, 90], round: [170, 90], ellipse: [150, 96], diamond: [150, 120], cylinder: [120, 140] };
const isInk = (i) => i.type === 'line' || i.type === 'draw';
const inkStyle = { stroke: 'ink', sw: 2.5 };   // what the next thing drawn gets
const strokeColor = (i) => (STROKES.find(c => c.id === i.stroke) || STROKES[0]).color;
const dashOf = (i) => { const w = i.sw || 2.5; return i.dash === 'dashed' ? `${w * 3.4} ${w * 2.8}` : i.dash === 'dotted' ? `0.1 ${w * 2.6}` : ''; };
const r1 = (v) => Math.round(v * 10) / 10;
const newInk = (type, o) => ({ id: uid(), type, x: 0, y: 0, width: 0, height: 0, stroke: inkStyle.stroke, sw: inkStyle.sw, tags: [], createdAt: Date.now(), modifiedAt: Date.now(), ...o });

function lineEnds(i) { const ax = i.flip & 1 ? i.x + i.width : i.x, ay = i.flip & 2 ? i.y + i.height : i.y; return { ax, ay, bx: 2 * i.x + i.width - ax, by: 2 * i.y + i.height - ay }; }
function setLineEnds(i, ax, ay, bx, by) { ax = r1(ax); ay = r1(ay); bx = r1(bx); by = r1(by); i.x = Math.min(ax, bx); i.y = Math.min(ay, by); i.width = r1(Math.abs(ax - bx)); i.height = r1(Math.abs(ay - by)); i.flip = (ax > bx ? 1 : 0) | (ay > by ? 2 : 0); }
const shownHeight = (i) => i.type === 'text' && i.collapsed ? 38 : i.height;
const centre = (i) => ({ x: i.x + i.width / 2, y: i.y + shownHeight(i) / 2 });
// Where a line coming from `to` meets the outline of item t, a few pixels short of it
function edgePoint(t, to, gap = 5) {
  const c = centre(t), dx = to.x - c.x, dy = to.y - c.y, hw = t.width / 2 + gap, hh = shownHeight(t) / 2 + gap; if (!dx && !dy) return { x: c.x, y: c.y - hh };
  const kind = t.type === 'shape' ? t.kind : '', k = kind === 'ellipse' ? 1 / Math.hypot(dx / hw, dy / hh) : kind === 'diamond' ? 1 / (Math.abs(dx) / hw + Math.abs(dy) / hh) : Math.min(hw / Math.abs(dx), hh / Math.abs(dy));
  return { x: c.x + dx * Math.min(k, 1), y: c.y + dy * Math.min(k, 1) };
}
function syncLine(l, map) {   // true when the line had to move
  const A = l.fromId && map.get(l.fromId), B = l.toId && map.get(l.toId); if (!A && !B) return false;
  const e = lineEnds(l), ca = A ? centre(A) : { x: e.ax, y: e.ay }, cb = B ? centre(B) : { x: e.bx, y: e.by }, pa = A ? edgePoint(A, cb) : ca, pb = B ? edgePoint(B, ca) : cb;
  if (Math.abs(pa.x - e.ax) + Math.abs(pa.y - e.ay) + Math.abs(pb.x - e.bx) + Math.abs(pb.y - e.by) < 0.11) return false;
  setLineEnds(l, pa.x, pa.y, pb.x, pb.y); return true;
}
const itemMap = () => new Map(state.items.map(i => [i.id, i]));
// Keep joined lines on their items. moved = only lines joined to one of these; returns the lines that changed.
function syncLines(moved) {
  const lines = state.items.filter(i => i.type === 'line' && (i.fromId || i.toId)); if (!lines.length) return [];
  const ids = moved && new Set(moved.map(i => i.id)), map = itemMap();
  return lines.filter(l => (!ids || ids.has(l.fromId) || ids.has(l.toId)) && syncLine(l, map));
}
// A line is drawn in pixels from the corner of its box, so place() can redraw it while it is being dragged
function placeLine(el, item) {
  const ax = item.flip & 1 ? item.width : 0, ay = item.flip & 2 ? item.height : 0, bx = item.width - ax, by = item.height - ay, w = item.sw || 2.5;
  const L = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / L, uy = (by - ay) / L, h = Math.min(7 + w * 2.6, L * 0.6), end = item.head !== 'none', both = item.head === 'both', k = h * 0.7;
  const tri = (x, y, dx, dy) => [x, y, x - dx * h - dy * h * 0.42, y - dy * h + dx * h * 0.42, x - dx * h + dy * h * 0.42, y - dy * h - dx * h * 0.42].map(r1).join(' ');
  const heads = el.querySelectorAll('.head'); if (!heads.length) return;
  heads[0].setAttribute('points', end ? tri(bx, by, ux, uy) : ''); heads[1].setAttribute('points', both ? tri(ax, ay, -ux, -uy) : '');
  el.querySelector('.ink').setAttribute('d', `M${r1(both ? ax + ux * k : ax)} ${r1(both ? ay + uy * k : ay)}L${r1(end ? bx - ux * k : bx)} ${r1(end ? by - uy * k : by)}`);
  el.querySelector('.hit').setAttribute('d', `M${ax} ${ay}L${bx} ${by}`);
  el.querySelectorAll(':scope > .handles > .handle').forEach(hd => { const a = hd.dataset.dir === 'a'; hd.style.left = (a ? ax : bx) + 'px'; hd.style.top = (a ? ay : by) + 'px'; });
}
function strokePath(p) {   // a smooth line through the points, in a 1000 × 1000 box
  const n = p.length / 2, X = (i) => r1(p[i * 2] * 1000), Y = (i) => r1(p[i * 2 + 1] * 1000); if (!n) return '';
  let d = `M${X(0)} ${Y(0)}`; if (n < 3) return d + `L${X(n - 1)} ${Y(n - 1)}`;
  for (let i = 1; i < n - 1; i++) d += `Q${X(i)} ${Y(i)} ${r1((X(i) + X(i + 1)) / 2)} ${r1((Y(i) + Y(i + 1)) / 2)}`;
  return d + `L${X(n - 1)} ${Y(n - 1)}`;
}
function drawInk(el, item) {
  const svg = el.querySelector(':scope > svg'), w = item.sw || 2.5; svg.style.color = strokeColor(item);
  if (item.type === 'shape') {
    const kind = Object.hasOwn(SHAPE_SVG, item.kind) ? item.kind : 'rect';
    if (el._kind !== kind) { el._kind = kind; svg.innerHTML = SHAPE_SVG[kind]; const box = kind === 'diamond' || kind === 'cylinder'; if (box) { svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('preserveAspectRatio', 'none'); } else { svg.removeAttribute('viewBox'); svg.removeAttribute('preserveAspectRatio'); } el.dataset.kind = kind; }
    const c = NOTE_COLORS.find(c => c.id === (item.bgColor || null)); svg.style.fill = c && c.color || 'var(--surface)'; svg.style.strokeWidth = w; svg.style.strokeDasharray = dashOf(item);
    const t = el.querySelector('.shape-text'); if (!t.isContentEditable) t.textContent = item.text || '';
    el.style.fontFamily = item.fontFamily || "'Inter Tight', sans-serif"; el.style.fontSize = (item.fontSize || 14) + 'px';
  } else if (item.type === 'line') {
    const ink = el.querySelector('.ink'); ink.style.strokeWidth = w; ink.style.strokeDasharray = dashOf(item);
  } else {
    svg.setAttribute('viewBox', '0 0 1000 1000'); svg.setAttribute('preserveAspectRatio', 'none');
    const d = strokePath(item.pts || []); el.querySelector('.ink').setAttribute('d', d); el.querySelector('.hit').setAttribute('d', d); el.querySelector('.ink').style.strokeWidth = w;
  }
}

/* The bar for a selection of shapes, lines and strokes */
const inked = () => editable().filter(i => i.type === 'shape' || isInk(i));
function setInk(items, patch) {
  if (!items.length) return; pushUndo();
  items.forEach(i => { Object.entries(patch).forEach(([k, v]) => { if ((k === 'head' && i.type !== 'line') || (k === 'kind' && i.type !== 'shape') || (k === 'dash' && i.type === 'draw')) return; if (v === 'solid') delete i[k]; else i[k] = v; }); i.modifiedAt = Date.now(); });
  if (patch.stroke) inkStyle.stroke = patch.stroke; if (patch.sw) inkStyle.sw = patch.sw; showInkNow(); renderAll(); scheduleSave();
}
function strokeSwatches(row, current, pick) {
  row.innerHTML = '';
  STROKES.forEach(c => { const b = el_('button', 'swatch ring' + (current === c.id ? ' active' : '')); b.title = c.id === 'ink' ? 'black line' : c.id + ' line'; b.style.borderColor = c.color; b.onmousedown = e => e.preventDefault(); b.onclick = () => pick(c.id); row.appendChild(b); });
}
function updateDrawControls(sel, editing) {
  const list = sel.filter(i => i.type === 'shape' || isInk(i)), on = !editing && list.length > 0 && list.length === sel.length;
  $('draw-controls').style.display = on ? 'inline-flex' : 'none'; if (!on) return;
  const same = (k, d) => list.every(i => (i[k] || d) === (list[0][k] || d)) ? list[0][k] || d : null, show = (id, yes) => { $(id).style.display = yes ? '' : 'none'; };
  strokeSwatches($('stroke-swatches'), same('stroke', 'ink'), id => setInk(inked(), { stroke: id }));
  $('stroke-width').value = String(same('sw', 2.5)); $('line-style').value = same('dash', 'solid') || ''; $('line-ends').value = same('head', 'end') || ''; $('shape-kind').value = same('kind', 'rect') || '';
  show('line-style', list.some(i => i.type !== 'draw')); show('line-ends', list.every(i => i.type === 'line')); show('shape-kind', list.every(i => i.type === 'shape'));
}
$('stroke-width').onchange = (e) => { const v = parseFloat(e.target.value); e.target.blur(); if (v) setInk(inked(), { sw: v }); };
$('line-style').onchange = (e) => { const v = e.target.value; e.target.blur(); if (v) setInk(inked(), { dash: v }); };
$('line-ends').onchange = (e) => { const v = e.target.value; e.target.blur(); if (v) setInk(inked(), { head: v }); };
$('shape-kind').onchange = (e) => { const v = e.target.value; e.target.blur(); if (v) setInk(inked(), { kind: v }); };
// The colour and width the next drawing gets: the dot at the foot of the tool strip
function showInkNow() { const d = $('ink-now').firstElementChild; d.style.background = strokeColor(inkStyle); d.style.width = d.style.height = clamp(inkStyle.sw * 2 + 6, 9, 20) + 'px'; }
$('ink-now').onclick = () => {
  const btn = $('ink-now'); if (menuAnchor === btn) { closeMenu(); return; }
  const row = el_('div', 'swatch-row'), widths = el_('div', 'cols'), r = btn.getBoundingClientRect(), apply = (patch) => { closeMenu(); const sel = inked(); if (sel.length) setInk(sel, patch); else { Object.assign(inkStyle, patch); showInkNow(); } };
  strokeSwatches(row, inkStyle.stroke, id => apply({ stroke: id }));
  WIDTHS.forEach(([v, name]) => { const b = el_('button', 'fmt-btn wide' + (inkStyle.sw === v ? ' active' : ''), name); b.onclick = () => apply({ sw: v }); widths.appendChild(b); });
  openMenu(r.right + 8, r.top - 60, [{ header: 'Colour and width for drawing' }, { node: row }, { node: widths }], btn);
};
showInkNow();

/* ── Drawing tools ──
   The tool is chosen in the strip on the left (or by key); the canvas hands the press over to startDrawTool. */
function startDrawTool(e) {
  if (tool === 'pen') penTool(e); else if (tool === 'eraser') eraserTool(e); else if (tool === 'arrow' || tool === 'straight') lineTool(e); else if (SHAPE_NAMES[tool]) shapeTool(e, tool); else setTool('select');
}
// A new box drawn around things goes underneath them
function tuckUnder(it) { const first = state.items.find(i => i !== it && i.type !== 'frame' && encloses(it, i)); if (!first) return; state.items = state.items.filter(i => i !== it); state.items.splice(state.items.indexOf(first), 0, it); }
function shapeTool(e, kind) {
  const a = screenToWorld(e.clientX, e.clientY), before = snapshot(); let it = null;
  const make = () => { it = newInk('shape', { kind, text: '' }); state.items.push(it); };
  track(e, { edge: true, onMove: ev => {
    const b = screenToWorld(ev.clientX, ev.clientY); let w = b.x - a.x, h = b.y - a.y;
    if (ev.shiftKey) { const m = Math.max(Math.abs(w), Math.abs(h)); w = (w < 0 ? -1 : 1) * m; h = (h < 0 ? -1 : 1) * m; }   // Shift: square or circle
    if (!it) { make(); renderAll(); }
    it.x = r1(Math.min(a.x, a.x + w)); it.y = r1(Math.min(a.y, a.y + h)); it.width = r1(Math.abs(w)); it.height = r1(Math.abs(h)); placeItems([it]);
  }, onEnd: (ev, moved) => {
    setTool('select'); const [dw, dh] = SHAPE_SIZE[kind];
    if (!it) { make(); Object.assign(it, { x: r1(a.x - dw / 2), y: r1(a.y - dh / 2), width: dw, height: dh }); }
    else if (it.width < 24 && it.height < 24) { it.width = dw; it.height = dh; } else { it.width = Math.max(24, it.width); it.height = Math.max(24, it.height); }
    pushUndo(before); tuckUnder(it); selectItem(it.id); renderAll(); scheduleSave(); editShapeText(it.id);
  } });
}
function editShapeText(id) {
  const item = byId(id), el = itemElements.get(id); if (!item || !el || item.type !== 'shape' || isItemInLockedFrame(id)) return;
  const t = el.querySelector('.shape-text'); if (t.isContentEditable) return;
  Ed.finish(); t.contentEditable = 'plaintext-only'; t.textContent = item.text || ''; t.focus({ preventScroll: true }); getSelection().selectAllChildren(t);
  const done = (save) => {
    t.onblur = t.onkeydown = null; const v = t.innerText.replace(/\u00a0/g, ' ').trim(); t.contentEditable = 'false';
    if (save && byId(id) === item && v !== (item.text || '')) { pushUndo(); item.text = v; item.modifiedAt = Date.now(); scheduleSave(); }
    t.textContent = item.text || ''; t.blur(); renderAll();
  };
  t.onblur = () => done(true);
  t.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); done(true); } else if (e.key === 'Escape') { e.preventDefault(); done(false); } };
}
// The item an arrow can be joined to at this point of the screen: the topmost note, picture, file, link or shape
function joinTarget(x, y, skip) {
  for (const n of document.elementsFromPoint(x, y)) {
    if (!viewport.contains(n)) return null;
    const el = n.closest('.item'), i = el && byId(el.dataset.id); if (!i || i.id === skip || isInk(i)) continue;
    return i.type === 'frame' || i.locked ? null : i;
  }
  return null;
}
function markJoin(items) { document.querySelectorAll('.item.join').forEach(x => x.classList.remove('join')); items.forEach(i => { const el = i && itemElements.get(i.id); if (el) el.classList.add('join'); }); }
const loose = (e) => e.metaKey || e.ctrlKey;   // Cmd/Ctrl: don't join
function straighten(o, p) { const dx = p.x - o.x, dy = p.y - o.y, step = Math.PI / 4, a = Math.round(Math.atan2(dy, dx) / step) * step, len = Math.hypot(dx, dy); return { x: o.x + Math.cos(a) * len, y: o.y + Math.sin(a) * len }; }
function lineTool(e) {
  const a = screenToWorld(e.clientX, e.clientY), before = snapshot(), from = loose(e) ? null : joinTarget(e.clientX, e.clientY), head = tool === 'straight' ? 'none' : 'end'; let it = null;
  track(e, { edge: true, onMove: ev => {
    let b = screenToWorld(ev.clientX, ev.clientY);
    if (!it) { it = newInk('line', { flip: 0, head, ...(from ? { fromId: from.id } : {}) }); state.items.push(it); renderAll(); }
    let to = loose(ev) ? null : joinTarget(ev.clientX, ev.clientY, it.id); if (to === from) to = null;
    if (ev.shiftKey && !to) b = straighten(a, b);
    if (to) it.toId = to.id; else delete it.toId;
    setLineEnds(it, a.x, a.y, b.x, b.y); syncLine(it, itemMap()); markJoin([from, to]); placeItems([it]);
  }, onEnd: () => {
    markJoin([]); if (!it) { toast('Drag to draw. Start or end on something to join it.', 2200); return; }
    setTool('select');
    if (Math.hypot(it.width, it.height) < 6) { state.items = state.items.filter(i => i !== it); renderAll(); return; }
    pushUndo(before); selectItem(it.id); renderAll(); scheduleSave();
  } });
}
// Dragging one end of a line: it lets go of what it was joined to and joins whatever it is dropped on
function dragLineEnd(e, item, which) {
  const before = snapshot(), key = which === 'a' ? 'fromId' : 'toId', other = which === 'a' ? item.toId : item.fromId;
  track(e, { edge: true, onMove: ev => {
    let p = screenToWorld(ev.clientX, ev.clientY), t = loose(ev) ? null : joinTarget(ev.clientX, ev.clientY, item.id); if (t && t.id === other) t = null;
    const en = lineEnds(item), fixed = which === 'a' ? { x: en.bx, y: en.by } : { x: en.ax, y: en.ay };
    if (ev.shiftKey && !t) p = straighten(fixed, p);
    if (t) item[key] = t.id; else delete item[key];
    if (which === 'a') setLineEnds(item, p.x, p.y, fixed.x, fixed.y); else setLineEnds(item, fixed.x, fixed.y, p.x, p.y);
    syncLine(item, itemMap()); markJoin([t]); placeItems([item]);
  }, onEnd: (ev, moved) => { markJoin([]); if (!moved) return; item.modifiedAt = Date.now(); pushUndo(before); renderAll(); scheduleSave(); } });
}
function penTool(e) {
  const p0 = screenToWorld(e.clientX, e.clientY), pts = [p0.x, p0.y], svg = document.createElementNS(SVGNS, 'svg'), path = document.createElementNS(SVGNS, 'path');
  svg.setAttribute('class', 'pen-live'); svg.style.color = strokeColor(inkStyle); path.style.strokeWidth = inkStyle.sw; svg.appendChild(path); world.appendChild(svg);
  const add = (ev) => { const p = screenToWorld(ev.clientX, ev.clientY), n = pts.length; if (Math.hypot(p.x - pts[n - 2], p.y - pts[n - 1]) * state.zoom >= 2) pts.push(p.x, p.y); };
  const show = () => path.setAttribute('d', 'M' + pts.map(r1).join(' ') + (pts.length < 4 ? 'L' + r1(pts[0]) + ' ' + r1(pts[1]) : ''));
  show();
  track(e, { onMove: ev => { const more = ev.getCoalescedEvents ? ev.getCoalescedEvents() : []; (more.length ? more : [ev]).forEach(add); show(); },
    onEnd: () => {
      svg.remove(); let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
      for (let i = 0; i < pts.length; i += 2) { l = Math.min(l, pts[i]); r = Math.max(r, pts[i]); t = Math.min(t, pts[i + 1]); b = Math.max(b, pts[i + 1]); }
      const w = Math.max(1, r - l), h = Math.max(1, b - t), f = (v) => Math.round(v * 1e4) / 1e4;
      pushUndo(); state.items.push(newInk('draw', { x: r1(l), y: r1(t), width: r1(w), height: r1(h), pts: pts.map((v, i) => f(i % 2 ? (v - t) / h : (v - l) / w)) }));
      renderAll(); scheduleSave();
    } });
}
function eraserTool(e) {
  const before = snapshot(), free = notLocked(); let n = 0;
  const rub = (ev) => {
    for (const el of document.elementsFromPoint(ev.clientX, ev.clientY)) {   // only what is on top at this spot: nothing hidden under a note is erased
      if (!viewport.contains(el)) return; const box = el.closest('.item'), it = box && byId(box.dataset.id); if (!it) continue;
      if (!(isInk(it) || it.type === 'shape') || !free(it)) return;
      state.items = state.items.filter(i => i !== it); state.items.forEach(i => { if (i.fromId === it.id) delete i.fromId; if (i.toId === it.id) delete i.toId; });
      state.selectedIds.delete(it.id); n++; renderAll(); return;
    }
  };
  rub(e); track(e, { onMove: rub, onEnd: () => { if (n) { pushUndo(before); scheduleSave(); } } });
}
