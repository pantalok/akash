/* Ak@sh · js/panels.js
   Panels: actions, outline, daily log, search, tour, and start-up.
   Plain scripts loaded in order by index.html: top-level names are shared between the files. */
'use strict';

/* ── Action Item Helpers ── */
// A due date alone is enough to be tracked as an action
function isActionItem(item) { return (item.tags || []).some(t => /^(action|due:\d{4}-\d\d-\d\d)$/i.test(t)); }
function getActionOwner(item) {
  const tags = (item.tags || []).map(t => t.toLowerCase());
  for (const t of tags) {
    if (t === 'self') return 'self';
    if (t.startsWith('1:1/')) return t.substring(4);
    if (t[0] === '@' && t.length > 1) return t.substring(1);
  }
  return 'self';
}
function getActionPriority(item) {
  const tags = (item.tags || []).map(t => t.toLowerCase());
  if (tags.includes('p1')) return 1;
  if (tags.includes('p2')) return 2;
  if (tags.includes('p3')) return 3;
  return 4;
}
function isActionDone(item) { return (item.tags || []).some(t => t.toLowerCase() === 'done'); }
function toggleActionDone(item) {
  if (!item.tags) item.tags = [];
  const idx = item.tags.findIndex(t => t.toLowerCase() === 'done');
  if (idx >= 0) item.tags.splice(idx, 1);
  else item.tags.push('done');
  item.modifiedAt = Date.now();
}

/* ── Sidebar / Outline ── */
let sidebarView = 'actions';
let collapsedGroups = new Set();
let globalActionsMode = false;

function toggleSidebar(open) {
  const sb = $('sidebar'), was = sb.classList.contains('visible'), on = typeof open === 'boolean' ? open : !was;
  if (on) { Ed.finish(); renderSidebar(); }
  sb.classList.toggle('visible', on); document.body.classList.toggle('sb-open', on);
  if (on !== was) makeRoom(on);
}
// The Outline opens over the left of the canvas: move what was in view out from under it, and back when it closes (unless the view has changed since)
let roomMade = null;
function makeRoom(open) {
  const made = roomMade; roomMade = null;
  if (!open) { if (made && made.board === boardId && made.zoom === state.zoom && Math.abs(made.x - state.pan.x) < 1 && Math.abs(made.y - state.pan.y) < 1) setView({ x: state.pan.x - made.dx, y: state.pan.y }, state.zoom); return; }
  if (innerWidth < 900) return;   // too narrow to have both side by side
  const z = state.zoom, W = 300, edge = W + 78;   // the panel, then the tool strip beside it
  const seen = state.items.map(i => ({ l: i.x * z + state.pan.x, r: (i.x + i.width) * z + state.pan.x, t: i.y * z + state.pan.y, b: (i.y + i.height) * z + state.pan.y })).filter(b => b.r > 0 && b.l < innerWidth && b.b > 0 && b.t < innerHeight);
  const dx = seen.length ? clamp(edge - Math.min(...seen.map(b => b.l)), 0, W) : 0; if (!dx) return;
  roomMade = { board: boardId, zoom: z, x: state.pan.x + dx, y: state.pan.y, dx }; setView({ x: state.pan.x + dx, y: state.pan.y }, z);
}
function getItemPreview(item) {
  if (item.type === 'text') return ((item.content || '').split('\n').find(l => l.trim()) || 'Empty note').replace(/^\s*(- \[[ x?]{1,2}\]|-|\d+\.|#{1,3}|>)\s+/, '').trim().slice(0, 80);
  if (item.type === 'image') { const n = byId(item.noteItemId); const rest = item.originalName || (n && getItemPreview(n)) || ((item.tags || []).length ? '#' + item.tags.join(' #') : ''); return item.name ? item.name + (rest ? ' · ' + rest : '') : rest || 'Image'; }
  if (item.type === 'frame') return item.title || 'Untitled frame';
  if (item.type === 'canvaslink') return (item.targetItemPreview || 'Link') + ' → ' + (item.targetWorkspaceName || '');
  if (item.type === 'shape') return (item.text || '').trim().replace(/\s+/g, ' ').slice(0, 80) || SHAPE_NAMES[item.kind] || 'Shape';
  if (item.type === 'line') return item.head === 'none' ? 'Line' : 'Arrow';
  if (item.type === 'draw') return 'Pen stroke';
  return item.originalName || item.file || 'File';
}

function getItemIcon(item) {
  if (item.type === 'text') return '\u{1F4DD}';
  if (item.type === 'image') return '\u{1F5BC}';
  if (item.type === 'frame') return '\u2B1C';
  if (item.type === 'file') return docIcon(item.originalName || item.file);
  if (item.type === 'canvaslink') return '\u{1F517}';
  if (item.type === 'shape') return '\u25AD'; if (item.type === 'line') return '\u2197'; if (item.type === 'draw') return '\u270E';
  return '\u{1F4C4}';
}

const SB_ROWS = 100;
// Long lists show their first rows only: the Outline is redrawn after every change
function sbRows(list, items, key) {
  const all = collapsedGroups.has('all:' + key) || items.length <= SB_ROWS + 20; (all ? items : items.slice(0, SB_ROWS)).forEach(i => list.appendChild(buildSbItem(i)));
  if (!all) { const more = el_('div', 'sb-item sb-more', `Show all ${items.length}…`); more.onclick = () => { collapsedGroups.add('all:' + key); renderSidebar(); }; list.appendChild(more); }
}
function buildSbItem(item) {
  const row = document.createElement('div');
  row.className = 'sb-item';
  const ts = item.modifiedAt || item.createdAt;
  const iconSpan = document.createElement('span'); iconSpan.className = 'sb-item-icon'; iconSpan.textContent = getItemIcon(item); row.appendChild(iconSpan);
  const textSpan = document.createElement('span'); textSpan.className = 'sb-item-text'; textSpan.textContent = getItemPreview(item); row.appendChild(textSpan);
  if (item.pinned) { const pinSpan = document.createElement('span'); pinSpan.className = 'sb-item-pin'; pinSpan.textContent = '📌'; row.appendChild(pinSpan); }
  if (ts) { const timeSpan = document.createElement('span'); timeSpan.className = 'sb-item-time'; timeSpan.textContent = timeAgo(ts); row.appendChild(timeSpan); }
  row.onclick = () => navigateToItem(item);
  return row;
}

function buildActionItem(item) {
  const row = document.createElement('div');
  const done = isActionDone(item);
  row.className = 'sb-action-item' + (done ? ' done' : '');
  const check = document.createElement('div');
  check.className = 'sb-action-check' + (done ? ' checked' : '');
  if (done) check.innerHTML = '<svg width="10" height="10" viewBox="0 0 10 10" fill="none"><path d="M2 5.5l2 2 4-5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  check.onclick = (e) => {
    e.stopPropagation();
    pushUndo();
    toggleActionDone(item);
    renderAll();
    scheduleSave();
  };
  row.appendChild(check);
  const textSpan = document.createElement('span');
  textSpan.className = 'sb-action-text';
  textSpan.textContent = getItemPreview(item);
  row.appendChild(textSpan);
  const pri = getActionPriority(item);
  if (pri <= 3) {
    const priBadge = document.createElement('span');
    priBadge.className = 'sb-action-priority p' + pri;
    priBadge.textContent = 'p' + pri;
    row.appendChild(priBadge);
  }
  addDue(row, itemDue(item), done); row.onclick = () => navigateToItem(item);
  return row;
}
function addDue(row, due, done) { if (due) row.appendChild(el_('span', 'sb-due' + (!done && due < todayDateStr() ? ' overdue' : ''), dueLabel(due))); }
const byUrgency = (a, b) => a.done - b.done || (a.due || '9999').localeCompare(b.due || '9999') || a.pri - b.pri || b.t - a.t;
const checkMark = '<svg width="10" height="10" viewBox="0 0 10 10" fill="none"><path d="M2 5.5l2 2 4-5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function sbGroup(body, key, title, count, open = false) {
  const group = el_('div', 'sb-group' + (collapsedGroups.has(key) ? ' collapsed' : '')), header = el_('div', 'sb-group-header'), list = el_('div', 'sb-group-items');
  header.innerHTML = '<svg class="sb-group-arrow" viewBox="0 0 10 10" fill="none"><path d="M2 3l3 3.5L8 3" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const name = el_('span', 'sb-group-name', title); name.style.textTransform = 'none'; header.append(name, el_('span', 'sb-group-count' + (open ? ' has-open' : ''), count));
  header.onclick = () => { collapsedGroups.has(key) ? collapsedGroups.delete(key) : collapsedGroups.add(key); group.classList.toggle('collapsed'); };
  group.append(header, list); body.appendChild(group); return list;
}
// Every unticked to-do inside notes, tickable from here
function renderOpenTodos(body, records) {
  const withOpen = records.filter(r => (r.todos || []).some(t => !t.done && !t.q)); if (!withOpen.length) return false;
  body.appendChild(el_('div', 'sb-divider-label', 'To-dos inside notes'));
  withOpen.forEach(r => {
    const local = r.workspaceId === currentProjectId, open = r.todos.filter(t => !t.done && !t.q).length, list = sbGroup(body, 'todo:' + r.workspaceId + r.itemId, r.preview + (local ? '' : ' · ' + r.workspaceName), open + ' open', true);
    r.todos.forEach((t, i) => { if (t.done || t.q) return; const row = el_('div', 'sb-action-item' + (local ? '' : ' cross-ws')), c = el_('div', 'sb-action-check'); row.append(c, el_('span', 'sb-action-text', t.text || 'Untitled to-do')); row.onclick = () => openRecord(r); if (local) c.onclick = (e) => { e.stopPropagation(); const it = byId(r.itemId); if (it) toggleTodo(it, i); }; list.appendChild(row); });
  });
  return true;
}
// Everything to ask or look into, in one list: "?" lines, flagged notes and images, and marks on images
let followGroup = 'person', followAll = false, followWho = null, followDone = false;
function showFollowUps(who) {
  if (who !== undefined) followWho = who; sidebarView = 'follow'; $('sidebar').querySelectorAll('.sb-tab').forEach(t => t.classList.toggle('active', t.dataset.view === 'follow'));
  if (!$('sidebar').classList.contains('visible')) toggleSidebar(true); else renderSidebar();
}
function markThumb(item, m) {   // the marked part of the picture
  const url = item && storage.getImageUrl(item.file); if (!url || !m) return null; const S = 40, W = item.width, H = item.height, xs = m.p.filter((_, i) => i % 2 === 0), ys = m.p.filter((_, i) => i % 2);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), side = Math.max((x1 - x0) * W, (y1 - y0) * H, Math.min(W, H) * 0.22) * 1.25, k = S / side, t = el_('span', 'sb-thumb');
  t.style.backgroundImage = `url("${url}")`; t.style.backgroundSize = `${W * k}px ${H * k}px`; t.style.backgroundPosition = `${S / 2 - (x0 + x1) / 2 * W * k}px ${S / 2 - (y0 + y1) / 2 * H * k}px`; return t;
}
async function openAsk(r, a) {   // go to the exact line or mark and point it out
  await openRecord(r); const item = byId(r.itemId), el = item && itemElements.get(item.id); if (!el) return; el.style.display = '';
  const t = a.kind === 'line' ? el.querySelectorAll('.cb-line')[a.ref] : a.kind === 'mark' ? el.querySelector(`.mark-n[data-mark="${CSS.escape(a.ref)}"]`) : el; if (!t) return;
  if (a.kind === 'line') { const tc = el.querySelector('.text-content'); if (tc.scrollHeight > tc.clientHeight + 1) tc.scrollTop = Math.max(0, t.offsetTop - 24); }
  t.classList.remove('flash'); void t.offsetWidth; t.classList.add('flash'); setTimeout(() => t.classList.remove('flash'), 1900);
}
function dayBucket(ms) {
  const d0 = new Date(); d0.setHours(0, 0, 0, 0); const d = new Date(ms || 0); d.setHours(0, 0, 0, 0); const n = Math.round((d0 - d) / 864e5);
  return n <= 0 ? ['0', 'Edited today'] : n === 1 ? ['1', 'Yesterday'] : n < 7 ? ['2', 'Last 7 days'] : n < 30 ? ['3', 'Last 30 days'] : ['4', 'Older'];
}
async function renderFollowView(body) {
  const bar = el_('div', 'sb-chips'), chip = (label, on, fn, title) => { const b = el_('button', 'sb-chip' + (on ? ' active' : ''), label); if (title) b.title = title; b.onclick = () => { fn(); renderSidebar(); }; bar.appendChild(b); };
  [['person', 'By person'], ['place', 'By meeting'], ['date', 'By date']].forEach(([k, l]) => chip(l, followGroup === k, () => { followGroup = k; }, k === 'place' ? 'Grouped by the frame each one is in' : ''));
  chip('All workspaces', followAll, () => { followAll = !followAll; }, 'Also look in every other workspace you have opened'); chip('Done too', followDone, () => { followDone = !followDone; }, 'Also show finished follow-ups');
  body.appendChild(bar);
  if (followWho) { const w = el_('div', 'sb-who'); w.appendChild(el_('span', '', 'Only ' + personLabel(followWho))); const x = el_('button', 'sb-chip', 'Show everyone'); x.onclick = () => { followWho = null; renderSidebar(); }; w.appendChild(x); body.appendChild(w); }
  let recs = buildRecords({ id: currentProjectId, name: storage.dir.name }, state.items);
  if (followAll) { const wait = el_('div', 'sb-empty', 'Looking through every workspace…'); body.appendChild(wait); recs = await allRecords().catch(() => recs); if (!wait.isConnected || sidebarView !== 'follow' || !followAll) return; wait.remove(); otherPeople = [...new Set(recs.flatMap(r => r.people || []))]; }
  const every = recs.flatMap(r => (r.asks || []).map(a => ({ r, a }))); let rows = every;
  if (followWho) rows = rows.filter(x => x.a.who.includes(followWho)); if (!followDone) rows = rows.filter(x => !x.a.done);
  if (!rows.length) {
    const e = el_('div', 'sb-empty');
    if (every.length) e.textContent = followWho ? `Nothing ${followDone ? '' : 'open '}for ${personLabel(followWho)}.` : 'Nothing open. Everything here has been followed up.';
    else e.innerHTML = 'Nothing to follow up yet.<br><br>In a note, start a line with <kbd>?</kbd> and a space for something to ask or look into. Add <kbd>@name</kbd> to say who to ask.<br><br>Right-click a note or image and choose <b>Follow up</b> to flag the whole thing.<br><br>Double-click an image to mark the part that is unclear.';
    body.appendChild(e); return;
  }
  const groups = new Map(), put = (k, title, sort, x, who) => { if (!groups.has(k)) groups.set(k, { title, sort, who, rows: [] }); groups.get(k).rows.push(x); };
  rows.forEach(x => { const local = x.r.workspaceId === currentProjectId, ws = followAll && !local ? x.r.workspaceName + ' · ' : '';
    if (followGroup === 'person') (followWho ? [followWho] : x.a.who.length ? x.a.who : ['']).forEach(n => put('p:' + n, n ? personLabel(n) : 'No one named', n ? '0' + n : '1', x, n));
    else if (followGroup === 'place') { const f = x.r.frame || 'Not in a frame'; put('f:' + x.r.workspaceId + ':' + f, ws + f, (local ? '0' : '1' + x.r.workspaceName) + (x.r.frame ? '0' + f.toLowerCase() : '1'), x); }
    else { const [k, title] = dayBucket(x.r.modifiedAt); put('d:' + k, title, k, x); } });
  [...groups.entries()].sort((a, b) => a[1].sort.localeCompare(b[1].sort)).forEach(([key, g]) => {
    const open = g.rows.filter(x => !x.a.done).length, list = sbGroup(body, 'ask:' + key, g.title, open ? open + ' open' : 'all done', open > 0);
    if (g.who && !followWho) { const only = el_('button', 'sb-group-focus', '→'); only.title = 'Show only ' + personLabel(g.who); only.onclick = (e) => { e.stopPropagation(); followWho = g.who; renderSidebar(); }; list.previousSibling.appendChild(only); }
    g.rows.sort((a, b) => a.a.done - b.a.done || (b.r.modifiedAt || 0) - (a.r.modifiedAt || 0)).forEach(({ r, a }) => {
      const local = r.workspaceId === currentProjectId, item = local ? byId(r.itemId) : null, row = el_('div', 'sb-action-item ask' + (a.done ? ' done' : '') + (local ? '' : ' cross-ws')), c = el_('div', 'sb-action-check ask' + (a.done ? ' checked' : ''), a.done ? '' : '?'), txt = el_('div', 'sb-ask');
      if (a.done) c.innerHTML = checkMark; c.title = local ? (a.done ? 'Mark as open again' : 'Mark as done') : 'Open that workspace to change this';
      const from = [a.kind === 'item' ? (r.type === 'image' ? 'Whole image' : r.type === 'text' ? 'Whole note' : 'Whole item') : a.kind === 'mark' ? 'Mark on ' + r.preview : r.preview, followGroup !== 'person' && a.who.length ? a.who.map(personLabel).join(' ') : '', followGroup !== 'place' && r.frame ? r.frame : '', local ? '' : r.workspaceName].filter(Boolean).join(' · ');
      txt.append(el_('div', 'sb-ask-text', a.text || (a.kind === 'mark' ? 'Marked part of an image' : 'Follow-up')), el_('div', 'sb-ask-from', from)); row.appendChild(c);
      const th = a.kind === 'mark' && item ? markThumb(item, (item.marks || []).find(m => m.id === a.ref)) : null; if (th) row.appendChild(th); row.appendChild(txt);
      row.onclick = () => openAsk(r, a); if (local) c.onclick = (e) => { e.stopPropagation(); if (item) toggleAsk(item, a); }; list.appendChild(row);
    });
  });
}
// Frames as the table of contents for a canvas
function renderFramesView(body, items) {
  const pos = (a, b) => a.y - b.y || a.x - b.x, frames = items.filter(i => i.type === 'frame').sort(pos), used = new Set();
  if (!frames.length) { body.appendChild(el_('div', 'sb-empty', 'Frames are the chapters of a canvas. Select some notes, right-click and choose Arrange, then “Put in a frame”, and give it a name.')); return; }
  frames.forEach(f => { const kids = frameContents(f).filter(i => i.type !== 'frame').sort(pos), list = sbGroup(body, 'frame:' + f.id, f.title || 'Untitled frame', kids.length), head = list.previousSibling, go = el_('button', 'sb-group-focus', '→'); go.title = 'Go to this frame'; go.onclick = (e) => { e.stopPropagation(); pushNavHistory(); selectItem(f.id); zoomToSelection([f]); }; head.appendChild(go); kids.forEach(i => used.add(i.id)); sbRows(list, kids, 'frame:' + f.id); });
  const loose = items.filter(i => i.type !== 'frame' && !used.has(i.id)).sort(pos); if (loose.length) { const l = sbGroup(body, 'frame:none', 'Not in a frame', loose.length); sbRows(l, loose, 'frame:none'); }
}

function renderSidebar() {
  const body = $('sb-body');
  const stats = $('sb-stats');
  const items = state.items.filter(i => !isInk(i));   // arrows and pen strokes are not listed

  // Stats
  const noteCount = items.filter(i => i.type === 'text').length;
  const imgCount = items.filter(i => i.type === 'image').length;
  const fileCount = items.filter(i => i.type === 'file').length;
  const frameCount = items.filter(i => i.type === 'frame').length;
  const pinnedCount = items.filter(i => i.pinned).length;
  const parts = [];
  if (noteCount) parts.push(noteCount + ' note' + (noteCount !== 1 ? 's' : ''));
  if (imgCount) parts.push(imgCount + ' image' + (imgCount !== 1 ? 's' : ''));
  if (fileCount) parts.push(fileCount + ' file' + (fileCount !== 1 ? 's' : ''));
  if (frameCount) parts.push(frameCount + ' frame' + (frameCount !== 1 ? 's' : ''));
  if (pinnedCount) parts.push(pinnedCount + ' pinned');
  stats.textContent = parts.join(' · ') || 'Empty canvas';

  body.innerHTML = '';

  if (sidebarView === 'daily') {
    renderDailyView(body);
    return;
  }
  if (sidebarView === 'follow') { renderFollowView(body); return; }

  if (items.length === 0) {
    body.innerHTML = '<div class="sb-empty">Nothing here yet. Notes and images you add will be listed here.</div>';
    return;
  }

  if (sidebarView === 'tags') renderTagsView(body, items);
  else if (sidebarView === 'frames') renderFramesView(body, items);
  else if (sidebarView === 'actions') renderActionsView(body, items);
  else renderTimelineView(body, items);
}

function renderTagsView(body, items) {
  // Collect tags → items mapping
  const tagMap = new Map();
  const untagged = [];
  items.forEach(item => {
    const tags = item.tags || [];
    if (tags.length === 0) { untagged.push(item); return; }
    tags.forEach(tag => {
      if (!tagMap.has(tag)) tagMap.set(tag, []);
      tagMap.get(tag).push(item);
    });
  });

  // Sort tags alphabetically
  const sortedTags = Array.from(tagMap.keys()).sort((a, b) => a.localeCompare(b));

  // Render each tag group
  sortedTags.forEach(tag => {
    const groupItems = tagMap.get(tag);
    const group = document.createElement('div');
    group.className = 'sb-group' + (collapsedGroups.has('tag:' + tag) ? ' collapsed' : '');

    const header = document.createElement('div');
    header.className = 'sb-group-header';
    header.innerHTML = `<svg class="sb-group-arrow" viewBox="0 0 10 10" fill="none"><path d="M2 3l3 3.5L8 3" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg><span class="sb-group-name"></span><span class="sb-group-count">${groupItems.length}</span>`;
    header.querySelector('.sb-group-name').textContent = tag;
    // Focus button: spotlight only this tag's items on the canvas (dim the rest)
    const focusBtn = document.createElement('button');
    focusBtn.className = 'sb-group-focus';
    focusBtn.textContent = '⌗'; // ⌗-style focus glyph
    focusBtn.title = 'Show only "' + tag + '" on the canvas';
    focusBtn.onclick = (e) => { e.stopPropagation(); focusTag(tag); };
    header.appendChild(focusBtn);
    header.onclick = () => {
      const key = 'tag:' + tag;
      if (collapsedGroups.has(key)) collapsedGroups.delete(key); else collapsedGroups.add(key);
      group.classList.toggle('collapsed');
    };

    const itemsContainer = document.createElement('div');
    itemsContainer.className = 'sb-group-items';
    sbRows(itemsContainer, groupItems, 'tag:' + tag);

    group.appendChild(header);
    group.appendChild(itemsContainer);
    body.appendChild(group);
  });

  // Untagged section
  if (untagged.length > 0) {
    const divLabel = document.createElement('div');
    divLabel.className = 'sb-divider-label';
    divLabel.textContent = 'Untagged · ' + untagged.length;
    body.appendChild(divLabel);

    const group = document.createElement('div');
    group.className = 'sb-group' + (collapsedGroups.has('untagged') ? ' collapsed' : '');

    const itemsContainer = document.createElement('div');
    itemsContainer.className = 'sb-group-items';

    const showAll = untagged.length > 15 && !collapsedGroups.has('untagged-expanded');
    const visible = showAll ? untagged.slice(0, 15) : untagged;
    visible.forEach(item => itemsContainer.appendChild(buildSbItem(item)));

    if (showAll && untagged.length > 15) {
      const more = document.createElement('div');
      more.className = 'sb-item';
      more.style.color = 'var(--ink-faint)';
      more.style.fontSize = '12px';
      more.style.paddingLeft = '38px';
      more.innerHTML = `<span style="cursor:pointer;">Show all ${untagged.length} items...</span>`;
      more.onclick = () => { collapsedGroups.add('untagged-expanded'); renderSidebar(); };
      itemsContainer.appendChild(more);
    }

    group.appendChild(itemsContainer);
    body.appendChild(group);
  }
}

function renderTimelineView(body, items) {
  // Sort all items by modifiedAt/createdAt descending
  const sorted = [...items].sort((a, b) => {
    const ta = a.modifiedAt || a.createdAt || 0;
    const tb = b.modifiedAt || b.createdAt || 0;
    return tb - ta;
  });

  const now = Date.now();
  const todayStart = new Date(); todayStart.setHours(0,0,0,0);
  const weekStart = new Date(todayStart); weekStart.setDate(weekStart.getDate() - 7);
  const monthStart = new Date(todayStart); monthStart.setDate(todayStart.getDate() - 30);

  const buckets = [
    { label: 'Today', items: [], key: 'tl:today' },
    { label: 'This Week', items: [], key: 'tl:week' },
    { label: 'This Month', items: [], key: 'tl:month' },
    { label: 'Older', items: [], key: 'tl:older' },
    { label: 'No timestamp', items: [], key: 'tl:none' }
  ];

  sorted.forEach(item => {
    const ts = item.modifiedAt || item.createdAt;
    if (!ts) { buckets[4].items.push(item); return; }
    if (ts >= todayStart.getTime()) buckets[0].items.push(item);
    else if (ts >= weekStart.getTime()) buckets[1].items.push(item);
    else if (ts >= monthStart.getTime()) buckets[2].items.push(item);
    else buckets[3].items.push(item);
  });

  buckets.forEach(bucket => {
    if (bucket.items.length === 0) return;
    const group = document.createElement('div');
    group.className = 'sb-group' + (collapsedGroups.has(bucket.key) ? ' collapsed' : '');

    const header = document.createElement('div');
    header.className = 'sb-group-header';
    header.innerHTML = `<svg class="sb-group-arrow" viewBox="0 0 10 10" fill="none"><path d="M2 3l3 3.5L8 3" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg><span class="sb-group-name" style="text-transform:none;">${bucket.label}</span><span class="sb-group-count">${bucket.items.length}</span>`;
    header.onclick = () => {
      if (collapsedGroups.has(bucket.key)) collapsedGroups.delete(bucket.key); else collapsedGroups.add(bucket.key);
      group.classList.toggle('collapsed');
    };

    const itemsContainer = document.createElement('div');
    itemsContainer.className = 'sb-group-items';
    sbRows(itemsContainer, bucket.items, bucket.key);

    group.appendChild(header);
    group.appendChild(itemsContainer);
    body.appendChild(group);
  });
}

function renderActionsView(body, items) {
  // Toggle button at top
  const toggleBtn = document.createElement('button');
  toggleBtn.className = 'sb-global-toggle' + (globalActionsMode ? ' active' : '');
  toggleBtn.innerHTML = `<svg viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="6.5" stroke="currentColor" stroke-width="1.2"/><ellipse cx="8" cy="8" rx="3" ry="6.5" stroke="currentColor" stroke-width="1.1"/><line x1="1.5" y1="8" x2="14.5" y2="8" stroke="currentColor" stroke-width="1.1"/></svg>` + (globalActionsMode ? 'All workspaces' : 'This canvas');
  toggleBtn.onclick = () => {
    globalActionsMode = !globalActionsMode;
    renderSidebar();
  };
  body.appendChild(toggleBtn);

  if (globalActionsMode) {
    renderGlobalActionsView(body);
    return;
  }

  const actions = items.filter(isActionItem), owners = new Map(), proj = { id: currentProjectId, name: storage.dir.name };
  actions.forEach(i => { const o = getActionOwner(i); if (!owners.has(o)) owners.set(o, []); owners.get(o).push(i); });
  [...owners.keys()].sort((a, b) => (b === 'self') - (a === 'self') || a.localeCompare(b)).forEach(owner => {
    const list = owners.get(owner).map(i => ({ i, done: +isActionDone(i), due: itemDue(i), pri: getActionPriority(i), t: i.modifiedAt || 0 })).sort(byUrgency), open = list.filter(x => !x.done).length;
    const box = sbGroup(body, 'action:' + owner, owner === 'self' ? 'My Actions' : '1:1 / ' + owner, open ? open + ' open' : 'all done', open > 0); list.forEach(x => box.appendChild(buildActionItem(x.i)));
  });
  const todos = renderOpenTodos(body, buildRecords(proj, items));
  if (!actions.length && !todos) {
    const empty = el_('div', 'sb-empty'); empty.innerHTML = 'Nothing to do yet.<br><br>Right-click a note to mark it as an action or set a due date, or type <kbd>[]</kbd> and a space in a note for a to-do.<br><br>Tags <kbd>p1</kbd>–<kbd>p3</kbd> set priority and <kbd>1:1/name</kbd> sets the owner.'; body.appendChild(empty);
  }
}

async function renderGlobalActionsView(body) {
  const loadingEl = document.createElement('div');
  loadingEl.className = 'sb-empty';
  loadingEl.textContent = 'Loading actions across workspaces...';
  body.appendChild(loadingEl);

  const records = await allRecords().catch(() => []), allActions = await globalActionQuery().catch(() => []);
  // Remove loading indicator
  if (!loadingEl.isConnected) return; loadingEl.remove();
  // Guard: if user toggled away while loading, bail
  if (!globalActionsMode || sidebarView !== 'actions') return;

  const owners = new Map(); allActions.forEach(r => { if (!owners.has(r.owner)) owners.set(r.owner, []); owners.get(r.owner).push(r); });
  [...owners.keys()].sort((a, b) => (b === 'self') - (a === 'self') || a.localeCompare(b)).forEach(owner => {
    const rows = owners.get(owner), open = rows.filter(r => !r.done).length, box = sbGroup(body, 'gaction:' + owner, owner === 'self' ? 'My Actions' : '1:1 / ' + owner, open ? open + ' open' : 'all done', open > 0), spaces = new Map();
    rows.forEach(r => { if (!spaces.has(r.workspaceId)) spaces.set(r.workspaceId, []); spaces.get(r.workspaceId).push(r); });
    [...spaces.values()].sort((a, b) => (b[0].workspaceId === currentProjectId) - (a[0].workspaceId === currentProjectId) || a[0].workspaceName.localeCompare(b[0].workspaceName)).forEach(list => {
      const local = list[0].workspaceId === currentProjectId; box.appendChild(el_('div', 'sb-workspace-label', (local ? '\u{1F4CD} ' : '\u{1F4C1} ') + list[0].workspaceName));
      list.map(r => ({ ...r, done: +r.done, pri: r.priority, t: r.modifiedAt })).sort(byUrgency).forEach(r => {
        const row = el_('div', 'sb-action-item' + (r.done ? ' done' : '') + (local ? '' : ' cross-ws')), c = el_('div', 'sb-action-check' + (r.done ? ' checked' : '')); if (r.done) c.innerHTML = checkMark; row.append(c, el_('span', 'sb-action-text', r.preview));
        if (r.pri <= 3) row.appendChild(el_('span', 'sb-action-priority p' + r.pri, 'p' + r.pri)); addDue(row, r.due, r.done); row.onclick = () => openRecord(r);
        if (local) c.onclick = (e) => { e.stopPropagation(); const it = byId(r.itemId); if (it) { pushUndo(); toggleActionDone(it); renderAll(); scheduleSave(); } }; box.appendChild(row);
      });
    });
  });
  const todos = renderOpenTodos(body, records); if (!allActions.length && !todos) body.appendChild(el_('div', 'sb-empty', 'No open actions in any workspace.'));
}

/* ── Daily View ── */
let dailyViewDate = todayDateStr();
let dailyCalendarOpen = false;
let dailyCalendarMonth = null; // { year, month } for calendar navigation
let dailyDismissedCarry = new Set();

function todayDateStr() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function formatDailyDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return days[date.getDay()] + ', ' + months[date.getMonth()] + ' ' + d + ', ' + y;
}

function currentTimeStr() {
  const d = new Date();
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}

function adjacentDate(dateStr, offset) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(y, m - 1, d + offset);
  return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
}

function getDailyNote(dateStr) {
  return state.dailyNotes[dateStr] || null;
}

function ensureDailyNote(dateStr) {
  if (!state.dailyNotes[dateStr]) {
    state.dailyNotes[dateStr] = {
      date: dateStr,
      createdAt: Date.now(),
      modifiedAt: Date.now(),
      summary: '',
      entries: []
    };
  }
  return state.dailyNotes[dateStr];
}

function openDailyView(date) {
  const sb = $('sidebar'); Ed.finish();
  dailyViewDate = date || todayDateStr();
  sidebarView = 'daily';
  sb.querySelectorAll('.sb-tab').forEach(t => {
    t.classList.toggle('active', t.dataset.view === 'daily');
  });
  if (!sb.classList.contains('visible')) toggleSidebar(true); else renderSidebar();
}

function renderDailyView(body) {
  const today = todayDateStr();
  const isToday = dailyViewDate === today;
  const note = getDailyNote(dailyViewDate);

  // Date navigation
  const nav = document.createElement('div');
  nav.className = 'dn-nav';
  const prevBtn = document.createElement('button');
  prevBtn.className = 'dn-nav-btn';
  prevBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M7.5 2.5L4 6l3.5 3.5" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  prevBtn.onclick = () => { dailyViewDate = adjacentDate(dailyViewDate, -1); dailyCalendarOpen = false; renderSidebar(); };

  const nextBtn = document.createElement('button');
  nextBtn.className = 'dn-nav-btn';
  nextBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M4.5 2.5L8 6l-3.5 3.5" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  nextBtn.onclick = () => { dailyViewDate = adjacentDate(dailyViewDate, 1); dailyCalendarOpen = false; renderSidebar(); };

  const dateLabel = document.createElement('span');
  dateLabel.className = 'dn-date-label';
  dateLabel.innerHTML = formatDailyDate(dailyViewDate) + (isToday ? '<span class="dn-today-hint">today</span>' : '');
  dateLabel.onclick = (e) => {
    e.stopPropagation();
    dailyCalendarOpen = !dailyCalendarOpen;
    if (dailyCalendarOpen) {
      const [y, m] = dailyViewDate.split('-').map(Number);
      dailyCalendarMonth = { year: y, month: m };
    }
    renderSidebar();
  };

  nav.appendChild(prevBtn);
  nav.appendChild(dateLabel);
  nav.appendChild(nextBtn);
  if (!isToday) {
    const todayBtn = document.createElement('button');
    todayBtn.className = 'dn-today-btn';
    todayBtn.textContent = 'Today';
    todayBtn.onclick = () => { dailyViewDate = todayDateStr(); dailyCalendarOpen = false; renderSidebar(); };
    nav.appendChild(todayBtn);
  }
  body.appendChild(nav);

  // Mini calendar (if open)
  if (dailyCalendarOpen) {
    renderDailyCalendar(body);
  }

  // Day summary
  const summaryWrap = document.createElement('div');
  summaryWrap.className = 'dn-summary';
  const summaryInput = document.createElement('input');
  summaryInput.type = 'text';
  summaryInput.placeholder = 'Day summary (optional)...';
  summaryInput.value = note ? note.summary : '';
  summaryInput.oninput = () => {
    const n = ensureDailyNote(dailyViewDate);
    n.summary = summaryInput.value;
    n.modifiedAt = Date.now();
    scheduleSave();
  };
  summaryWrap.appendChild(summaryInput);
  body.appendChild(summaryWrap);

  // Entries list
  const entriesWrap = document.createElement('div');
  entriesWrap.className = 'dn-entries';
  const entries = note ? note.entries : [];
  entries.forEach((entry, idx) => {
    entriesWrap.appendChild(buildDailyEntry(entry, dailyViewDate, idx));
  });
  body.appendChild(entriesWrap);

  // Add entry button
  const addBtn = document.createElement('button');
  addBtn.className = 'dn-add-btn';
  addBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M7 2.5v9M2.5 7h9" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg> Add entry';
  addBtn.onclick = () => {
    const n = ensureDailyNote(dailyViewDate);
    const newEntry = { id: uid(), time: currentTimeStr(), text: '', done: false, tags: [] };
    n.entries.push(newEntry);
    n.modifiedAt = Date.now();
    scheduleSave();
    renderSidebar();
    // Focus the new entry
    setTimeout(() => {
      const inputs = body.querySelectorAll('.dn-entry-text');
      const last = inputs[inputs.length - 1];
      if (last) last.focus();
    }, 30);
  };
  body.appendChild(addBtn);

  // Carry-forward section (only on today)
  if (isToday && !dailyDismissedCarry.has(dailyViewDate)) {
    renderCarryForward(body, today);
  }

  // Follow-ups section
  renderFollowups(body);

  // Close calendar on outside click
  if (dailyCalendarOpen) {
    const closeHandler = (e) => {
      if (!e.target.closest('.dn-calendar') && !e.target.closest('.dn-date-label')) {
        dailyCalendarOpen = false;
        renderSidebar();
      }
      document.removeEventListener('click', closeHandler);
    };
    setTimeout(() => document.addEventListener('click', closeHandler), 0);
  }
}

function buildDailyEntry(entry, dateStr, idx) {
  const row = document.createElement('div');
  row.className = 'dn-entry' + (entry.done ? ' done' : '');

  const check = document.createElement('div');
  check.className = 'dn-entry-check' + (entry.done ? ' checked' : '');
  if (entry.done) check.innerHTML = '<svg width="10" height="10" viewBox="0 0 10 10" fill="none"><path d="M2 5.5l2 2 4-4.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  check.onclick = () => {
    const n = state.dailyNotes[dateStr];
    if (!n) return;
    n.entries[idx].done = !n.entries[idx].done;
    n.modifiedAt = Date.now();
    scheduleSave();
    renderSidebar();
  };

  const time = document.createElement('span');
  time.className = 'dn-entry-time';
  time.textContent = entry.time;

  const text = document.createElement('input');
  text.type = 'text';
  text.className = 'dn-entry-text';
  text.value = entry.text;
  text.placeholder = 'What did you work on? #followup to revisit';
  text.oninput = () => {
    const n = state.dailyNotes[dateStr];
    if (!n) return;
    n.entries[idx].text = text.value; n.entries[idx].tags = hashtags(text.value);
    n.modifiedAt = Date.now();
    scheduleSave();
  };
  text.onkeydown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const n = ensureDailyNote(dateStr);
      const newEntry = { id: uid(), time: currentTimeStr(), text: '', done: false, tags: [] };
      n.entries.splice(idx + 1, 0, newEntry);
      n.modifiedAt = Date.now();
      scheduleSave();
      renderSidebar();
      setTimeout(() => {
        const inputs = $('sb-body').querySelectorAll('.dn-entry-text');
        if (inputs[idx + 1]) inputs[idx + 1].focus();
      }, 30);
    }
    if (e.key === 'Backspace' && text.value === '') {
      e.preventDefault();
      const n = state.dailyNotes[dateStr];
      if (!n || n.entries.length <= 1) return;
      n.entries.splice(idx, 1);
      n.modifiedAt = Date.now();
      scheduleSave();
      renderSidebar();
      setTimeout(() => {
        const inputs = $('sb-body').querySelectorAll('.dn-entry-text');
        const focusIdx = Math.max(0, idx - 1);
        if (inputs[focusIdx]) inputs[focusIdx].focus();
      }, 30);
    }
  };

  const del = document.createElement('button');
  del.className = 'dn-entry-del';
  del.innerHTML = '<svg width="10" height="10" viewBox="0 0 10 10" fill="none"><path d="M2.5 2.5l5 5M7.5 2.5l-5 5" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>';
  del.onclick = () => {
    const n = state.dailyNotes[dateStr];
    if (!n) return;
    n.entries.splice(idx, 1);
    n.modifiedAt = Date.now();
    scheduleSave();
    renderSidebar();
  };

  row.appendChild(check);
  row.appendChild(time);
  row.appendChild(text);
  row.appendChild(del);
  return row;
}

function renderCarryForward(body, today) {
  // The most recent earlier day with unfinished entries, so Friday carries into Monday
  const open = (d) => state.dailyNotes[d].entries.filter(e => !e.done && e.text.trim());
  const from = Object.keys(state.dailyNotes).filter(d => d < today && d >= adjacentDate(today, -30) && open(d).length).sort().pop(); if (!from) return;
  const already = new Set(((getDailyNote(today) || {}).entries || []).map(e => e.text.trim())), incomplete = open(from).filter(e => !already.has(e.text.trim()));
  if (incomplete.length === 0) return;

  const section = document.createElement('div');
  section.className = 'dn-section';

  const header = document.createElement('div');
  header.className = 'dn-section-header';
  header.innerHTML = '<span>Unfinished from ' + formatDailyDate(from).split(',').slice(0, 2).join(',') + '</span>';
  const dismissBtn = document.createElement('button');
  dismissBtn.className = 'dn-section-dismiss';
  dismissBtn.textContent = 'dismiss';
  dismissBtn.onclick = () => {
    dailyDismissedCarry.add(today);
    renderSidebar();
  };
  header.appendChild(dismissBtn);
  section.appendChild(header);

  incomplete.forEach(entry => {
    const row = document.createElement('div');
    row.className = 'dn-carry-item';

    const txt = document.createElement('span');
    txt.className = 'dn-carry-text';
    txt.textContent = entry.time + ' — ' + entry.text;

    const addBtn = document.createElement('button');
    addBtn.className = 'dn-carry-add';
    addBtn.textContent = '+ today';
    addBtn.onclick = () => {
      const n = ensureDailyNote(today);
      n.entries.push({ id: uid(), time: currentTimeStr(), text: entry.text, done: false, tags: [...(entry.tags || [])] });
      n.modifiedAt = Date.now();
      scheduleSave();
      renderSidebar();
    };

    row.appendChild(txt);
    row.appendChild(addBtn);
    section.appendChild(row);
  });

  body.appendChild(section);
}

function renderFollowups(body) {
  const allFollowups = [];
  Object.keys(state.dailyNotes).forEach(dateStr => {
    const note = state.dailyNotes[dateStr];
    note.entries.forEach((entry, idx) => {
      if (!entry.done && entry.tags && entry.tags.some(t => t.toLowerCase() === 'followup') && entry.text.trim()) {
        allFollowups.push({ dateStr, entry, idx });
      }
    });
  });
  if (allFollowups.length === 0) return;

  allFollowups.sort((a, b) => a.dateStr.localeCompare(b.dateStr));

  const section = document.createElement('div');
  section.className = 'dn-section';

  const header = document.createElement('div');
  header.className = 'dn-section-header';
  header.innerHTML = '<span>Follow-ups (' + allFollowups.length + ')</span>';
  section.appendChild(header);

  allFollowups.forEach(({ dateStr, entry, idx }) => {
    const row = document.createElement('div');
    row.className = 'dn-followup-item';

    const check = document.createElement('div');
    check.className = 'dn-followup-check';
    check.onclick = (e) => {
      e.stopPropagation();
      const n = state.dailyNotes[dateStr];
      if (n) {
        n.entries[idx].done = true;
        n.modifiedAt = Date.now();
        scheduleSave();
        renderSidebar();
      }
    };

    const txt = document.createElement('span');
    txt.style.cssText = 'flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
    txt.textContent = entry.text;

    const dateLbl = document.createElement('span');
    dateLbl.className = 'dn-followup-date';
    dateLbl.textContent = dateStr;

    row.onclick = () => {
      dailyViewDate = dateStr;
      dailyCalendarOpen = false;
      renderSidebar();
    };

    row.appendChild(check);
    row.appendChild(txt);
    row.appendChild(dateLbl);
    section.appendChild(row);
  });

  body.appendChild(section);
}

function renderDailyCalendar(body) {
  if (!dailyCalendarMonth) {
    const [y, m] = dailyViewDate.split('-').map(Number);
    dailyCalendarMonth = { year: y, month: m };
  }
  const { year, month } = dailyCalendarMonth;
  const today = todayDateStr();

  const cal = document.createElement('div');
  cal.className = 'dn-calendar';

  // Header
  const header = document.createElement('div');
  header.className = 'dn-cal-header';
  const prevMonthBtn = document.createElement('button');
  prevMonthBtn.className = 'dn-cal-nav';
  prevMonthBtn.innerHTML = '<svg width="10" height="10" viewBox="0 0 10 10" fill="none"><path d="M6.5 2L3.5 5l3 3" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  prevMonthBtn.onclick = (e) => {
    e.stopPropagation();
    dailyCalendarMonth.month--;
    if (dailyCalendarMonth.month < 1) { dailyCalendarMonth.month = 12; dailyCalendarMonth.year--; }
    renderSidebar();
  };

  const nextMonthBtn = document.createElement('button');
  nextMonthBtn.className = 'dn-cal-nav';
  nextMonthBtn.innerHTML = '<svg width="10" height="10" viewBox="0 0 10 10" fill="none"><path d="M3.5 2L6.5 5l-3 3" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  nextMonthBtn.onclick = (e) => {
    e.stopPropagation();
    dailyCalendarMonth.month++;
    if (dailyCalendarMonth.month > 12) { dailyCalendarMonth.month = 1; dailyCalendarMonth.year++; }
    renderSidebar();
  };

  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const title = document.createElement('span');
  title.className = 'dn-cal-title';
  title.textContent = months[month - 1] + ' ' + year;

  header.appendChild(prevMonthBtn);
  header.appendChild(title);
  header.appendChild(nextMonthBtn);
  cal.appendChild(header);

  // Day of week headers
  const grid = document.createElement('div');
  grid.className = 'dn-cal-grid';
  ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].forEach(dow => {
    const cell = document.createElement('div');
    cell.className = 'dn-cal-dow';
    cell.textContent = dow;
    grid.appendChild(cell);
  });

  // Calendar days
  const firstDay = new Date(year, month - 1, 1).getDay();
  const daysInMonth = new Date(year, month, 0).getDate();
  const daysInPrevMonth = new Date(year, month - 1, 0).getDate();

  // Previous month fill
  for (let i = firstDay - 1; i >= 0; i--) {
    const cell = document.createElement('div');
    cell.className = 'dn-cal-day other-month';
    cell.textContent = daysInPrevMonth - i;
    grid.appendChild(cell);
  }

  // Current month
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = year + '-' + String(month).padStart(2, '0') + '-' + String(d).padStart(2, '0');
    const cell = document.createElement('div');
    let cls = 'dn-cal-day';
    if (dateStr === today) cls += ' today';
    if (dateStr === dailyViewDate) cls += ' selected';
    if (state.dailyNotes[dateStr] && state.dailyNotes[dateStr].entries.length > 0) cls += ' has-entries';
    cell.className = cls;
    cell.textContent = d;
    cell.onclick = (e) => {
      e.stopPropagation();
      dailyViewDate = dateStr;
      dailyCalendarOpen = false;
      renderSidebar();
    };
    grid.appendChild(cell);
  }

  // Next month fill
  const totalCells = firstDay + daysInMonth;
  const remaining = (7 - (totalCells % 7)) % 7;
  for (let i = 1; i <= remaining; i++) {
    const cell = document.createElement('div');
    cell.className = 'dn-cal-day other-month';
    cell.textContent = i;
    grid.appendChild(cell);
  }

  cal.appendChild(grid);
  body.appendChild(cal);
}

$('sidebar-btn').onclick = () => toggleSidebar();
// In a small window the Outline lies over the canvas, so it closes when you go to something, and the workspace is switched from there
function closeSmallOutline() { if (smallLayout() && $('sidebar').classList.contains('visible')) toggleSidebar(false); }
$('sb-workspace').onclick = () => { toggleCanvasSwitcher(); const r = $('sb-workspace').getBoundingClientRect(); Object.assign($('canvas-switcher').style, { top: r.bottom + 6 + 'px', left: '8px' }); };
$('sidebar-close').onclick = () => toggleSidebar();

// Tab switching
$('sidebar').querySelectorAll('.sb-tab').forEach(tab => {
  tab.onclick = () => {
    $('sidebar').querySelectorAll('.sb-tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    sidebarView = tab.dataset.view;
    renderSidebar();
  };
});
/* ── Search: one query language for this canvas and for all workspaces ── */
let globalSearchMode = false, searchRows = [], searchSeq = 0, resultsAway = false;
function parseQuery(str) {
  const q = { terms: [], tags: [], flags: [] }, re = /(-?)(?:([a-z]+):("[^"]*"|\S+)|#(\S+)|"([^"]+)"|\/((?:[^\/\\]|\\.)+)\/(?=\s|$)|(\S+))/gi, esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); let m;
  const day = (s) => new Date(s + 'T00:00:00').getTime();
  while ((m = re.exec(str))) {
    const neg = !!m[1], val = (m[3] || '').replace(/"/g, ''), v = val.toLowerCase(); let test = null;
    switch ((m[2] || '').toLowerCase()) {
      case 'pinned': test = r => r.pinned === (v !== 'no'); break;
      case 'file': test = r => r.type === 'file'; break; case 'image': test = r => r.type === 'image'; break;
      case 'type': test = r => r.type === (v === 'note' ? 'text' : v); break;
      case 'action': test = r => isActionItem({ tags: r.tagList }) && (v === 'open' ? !isActionDone({ tags: r.tagList }) : v === 'done' ? isActionDone({ tags: r.tagList }) : true); break;
      case 'todo': test = r => (r.todos || []).some(t => !t.q && (v === 'open' ? !t.done : v === 'done' ? t.done : true)); break;
      case 'followup': test = r => (r.asks || []).some(a => v === 'open' ? !a.done : v === 'done' ? a.done : true); break;
      case 'tag': q.tags.push({ neg, v }); continue;
      case 'recent': { const n = v.match(/^(\d+)([dwm]?)$/); if (n) { const t = Date.now() - n[1] * ({ w: 7, m: 30 }[n[2]] || 1) * 864e5; test = r => r.modifiedAt >= t; q.byDate = true; } break; }
      case 'after': if (!isNaN(day(val))) { test = r => r.modifiedAt >= day(val); q.byDate = true; } break;
      case 'before': if (!isNaN(day(val))) { test = r => r.modifiedAt < day(val) + 864e5; q.byDate = true; } break;
      case 'due': { const t = todayDateStr(), w = adjacentDate(t, 7), d = parseDue(v); test = r => { const x = itemDue({ tags: r.tagList }); return !!x && (v === 'yes' || v === 'any' || (v === 'overdue' ? x < t && !isActionDone({ tags: r.tagList }) : v === 'week' ? x >= t && x <= w : x === d)); }; break; }
    }
    if (test) { q.flags.push({ neg, test }); continue; }
    if (m[7] && /^@\p{L}/u.test(m[7])) { const n = m[7].slice(1).toLowerCase(); q.flags.push({ neg, test: r => (r.people || []).some(p => p.startsWith(n)) }); continue; }   // @name: a person
    if (m[4]) { q.tags.push({ neg, v: m[4].toLowerCase() }); continue; }
    if (m[6]) { try { q.terms.push({ neg, re: new RegExp(m[6], 'i') }); continue; } catch (e) {} }
    const text = m[5] || (m[6] ? '/' + m[6] + '/' : m[2] ? m[2] + ':' + m[3] : m[7]); if (text) q.terms.push({ neg, re: new RegExp(esc(text).replace(/\s+/g, '\\s+'), 'i') });
  }
  return q;
}
// null when it doesn't match, otherwise a preview
function matchRecord(r, q) {
  const hay = (r.content || '') + '\n' + (r.tags || '') + (r.content ? '' : '\n' + r.preview), tags = (r.tagList || []).map(t => t.toLowerCase());
  if (!q.flags.every(f => f.test(r) !== f.neg) || !q.tags.every(t => tags.some(x => x === t.v || x.startsWith(t.v + '/') || x.startsWith(t.v)) !== t.neg) || !q.terms.every(t => t.re.test(hay) !== t.neg)) return null;
  const t = q.terms.find(t => !t.neg), m = t && (r.content || '').match(t.re); if (!m) return t && r.tags && t.re.test(r.tags) ? r.preview + '  #' + r.tagList.join(' #') : r.preview;
  // Shown as you would read it: without the marks for lists, to-dos and headings (unless that is what was searched for)
  const plain = r.content.replace(/^[ \t]*(- \[[ x?]{1,2}\]|-|\d+\.|#{1,3}|>)[ \t]+/gm, '').trim().replace(/\s*\n\s*/g, ' · '), pm = plain.match(t.re);
  if (pm) { const p = Math.max(0, pm.index - 36); return (r.type === 'daily' && r.date ? r.date + ' · ' : '') + (p ? '…' : '') + plain.slice(p, pm.index + pm[0].length + 60).trim(); }
  const s = Math.max(0, m.index - 36); return (r.type === 'daily' && r.date ? r.date + ' · ' : '') + (s ? '…' : '') + r.content.slice(s, m.index + m[0].length + 60).replace(/\s+/g, ' ').trim();
}
async function applySearchFilter(resetActive = true) {
  const seq = ++searchSeq, text = state.searchQuery, panel = $('search-results'), list = $('search-results-list'); $('clear-search').classList.toggle('visible', !!text);
  const clear = () => itemElements.forEach(el => el.classList.remove('search-hit', 'dimmed')); if (!text) { clear(); panel.classList.remove('visible'); searchRows = []; return; }
  const q = parseQuery(text); let recs, locked = [];
  if (globalSearchMode) { recs = await allRecords().catch(() => []); locked = await lockedWorkspaces(); if (seq !== searchSeq) return; }
  else recs = buildRecords({ id: currentProjectId, name: '' }, state.items, state.dailyNotes);
  const hits = recs.map(r => ({ r, preview: matchRecord({ ...r, tagList: r.tagList || (r.tags || '').split(/\s+/).filter(Boolean) }, q) })).filter(h => h.preview !== null);
  if (q.byDate) hits.sort((a, b) => b.r.modifiedAt - a.r.modifiedAt);
  if (globalSearchMode) { clear(); hits.sort((a, b) => (b.r.workspaceId === currentProjectId) - (a.r.workspaceId === currentProjectId) || a.r.workspaceName.localeCompare(b.r.workspaceName)); }
  else { const ids = new Set(hits.map(h => h.r.itemId)); state.items.forEach(i => { const el = itemElements.get(i.id); if (el) { el.classList.toggle('search-hit', ids.has(i.id)); el.classList.toggle('dimmed', !ids.has(i.id)); } }); }
  const was = resetActive ? -1 : searchRows.findIndex(r => r.row.classList.contains('active')); list.innerHTML = ''; searchRows = []; let group = null;
  hits.slice(0, 300).forEach(({ r, preview }) => {
    if (globalSearchMode && r.workspaceId !== group) { group = r.workspaceId; list.appendChild(el_('div', 'search-group-header', (group === currentProjectId ? '📍 ' : '📁 ') + r.workspaceName + ' (' + hits.filter(h => h.r.workspaceId === group).length + ')')); }
    const row = el_('div', 'search-result'), t = el_('div', 'search-result-text'), item = byId(r.itemId), go = () => { setActiveRow(row); openRecord(r); if (document.body.classList.contains('compact')) { resultsAway = true; panel.classList.remove('visible'); } }; t.appendChild(highlightMatch(preview, (q.terms.find(x => !x.neg) || {}).re));
    row.append(el_('div', 'search-result-icon', r.type === 'daily' ? '🗓' : item && r.workspaceId === currentProjectId ? getItemIcon(item) : getItemIcon({ type: r.type, originalName: r.preview })), t);
    if (globalSearchMode && r.workspaceId !== currentProjectId && r.type !== 'daily') { const b = el_('button', 'search-result-link-btn', '🔗'); b.title = 'Put a link to this on the current canvas'; b.onclick = (e) => { e.stopPropagation(); const a = clearArea(), w = screenToWorld((a.l + a.r) / 2 - 140, (a.t + a.b) / 2); createCanvasLink(w.x, w.y, { targetWorkspaceId: r.workspaceId, targetWorkspaceName: r.workspaceName, targetItemId: r.itemId, targetItemPreview: r.preview, targetItemType: r.type }); }; row.appendChild(b); }
    row.onclick = go; list.appendChild(row); searchRows.push({ row, r, go });
  });
  // Chrome forgets folder access after a restart. Say so, instead of quietly showing old results.
  locked.forEach(p => { const row = el_('div', 'search-result'); row.append(el_('div', 'search-result-icon', '🔒'), el_('div', 'search-result-text', `Reconnect “${p.name}” to refresh its results`)); row.onclick = async () => { if (await ensurePermission(p)) { await indexWorkspace(p).catch(e => toast('Could not read ' + p.name + ': ' + e.message)); applySearchFilter(); } }; list.appendChild(row); });
  $('search-results-header').textContent = hits.length + ' result' + (hits.length === 1 ? '' : 's') + (globalSearchMode ? ' in all workspaces' : '') + (hits.length > 300 ? ' (first 300 shown)' : '');
  if (was >= 0 && searchRows[was]) searchRows[was].row.classList.add('active');
  const s = $('search-panel').getBoundingClientRect(), w = Math.max(s.width, Math.min(360, innerWidth - 16)); Object.assign(panel.style, { top: s.bottom + 6 + 'px', left: Math.max(8, Math.min(s.left, innerWidth - w - 8)) + 'px', width: w + 'px' }); panel.classList.toggle('visible', !resultsAway);
}
function setActiveRow(row) { searchRows.forEach(x => x.row.classList.toggle('active', x.row === row)); row.scrollIntoView({ block: 'nearest' }); }
function highlightMatch(str, re) {
  const f = el_('span'); let last = 0; if (re) for (const m of str.matchAll(new RegExp(re.source, 'gi'))) { if (!m[0]) continue; f.append(str.slice(last, m.index), el_('mark', '', m[0])); last = m.index + m[0].length; } f.append(str.slice(last)); return f;
}
function setGlobalSearch(on) { globalSearchMode = on; resultsAway = false; $('global-search-toggle').classList.toggle('active', on); $('search-input').placeholder = on ? 'Search every workspace…' : 'Search notes, #tags, @people, todo:open…'; }
function openSearch(global) { Ed.finish(); setGlobalSearch(global); $('search-input').focus(); $('search-input').select(); applySearchFilter(); }
function clearSearch() { $('search-input').value = ''; state.searchQuery = ''; setGlobalSearch(false); applySearchFilter(); }
function focusTag(tag) { setGlobalSearch(false); $('search-input').value = state.searchQuery = /\s/.test(tag) ? 'tag:"' + tag + '"' : '#' + tag; applySearchFilter(); }
// In a small window the list covers the notes, so it steps aside once a result is picked and comes back with the search box
$('search-input').addEventListener('focus', () => { if (resultsAway) { resultsAway = false; applySearchFilter(false); } });
$('search-input').addEventListener('input', (e) => { resultsAway = false; state.searchQuery = e.target.value.trim(); applySearchFilter(); });
$('clear-search').onclick = clearSearch; $('global-search-toggle').onclick = () => { setGlobalSearch(!globalSearchMode); applySearchFilter(); $('search-input').focus(); };
$('search-input').addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); clearSearch(); e.target.blur(); return; }
  if (!searchRows.length) return; const i = searchRows.findIndex(x => x.row.classList.contains('active'));
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = (i + (e.key === 'ArrowDown' ? 1 : i < 0 ? 0 : -1) + searchRows.length) % searchRows.length, x = searchRows[n]; setActiveRow(x.row); if (x.r.workspaceId === currentProjectId && x.r.type !== 'daily') { const it = byId(x.r.itemId); if (it) flyTo(it); } }
  else if (e.key === 'Enter') { e.preventDefault(); searchRows[Math.max(0, i)].go(); e.target.blur(); }
});

/* ── Tour ── */
const tourSteps = [
  { target: null, title: 'Welcome to Ak@sh', desc: 'A canvas for notes, pictures and to-dos. Everything stays in a folder on your computer. Five things get you going.' },
  { target: '#viewport', center: true, title: '1. Write a note', desc: 'Press N, or double-click anywhere, and type. Press Esc when done.' },
  { target: '#viewport', center: true, title: '2. Paste a picture', desc: 'Paste or drop a screenshot or a photo. Double-click it to mark the part that is unclear.' },
  { target: '#viewport', center: true, title: '3. Ask a question', desc: 'Start a line with ? and a space for something to ask or look into.' },
  { target: '#sidebar-btn', title: '4. Say who to ask', desc: 'Write @name in a note or on a mark. The outline lists every open question by person, from every workspace.', position: 'bottom' },
  { target: '#search', title: '5. Find it again', desc: prettyKey('Mod+F') + ' searches this canvas and ' + prettyKey('Mod+Shift+F') + ' searches every workspace. Everything else is in the right-click menu.', position: 'bottom' }
];
let tourCurrentStep = 0;
const tourOverlay = document.getElementById('tour-overlay');
const tourBackdrop = document.getElementById('tour-backdrop');
const tourHighlight = document.getElementById('tour-highlight');
const tourTooltip = document.getElementById('tour-tooltip');
const tourTitleEl = document.getElementById('tour-title');
const tourDescEl = document.getElementById('tour-desc');
const tourStepsEl = document.getElementById('tour-steps');
const tourNextBtn = document.getElementById('tour-next');
const tourBackBtn = document.getElementById('tour-back');
const tourSkipBtn = document.getElementById('tour-skip');

function startTour() {
  Ed.finish(); closeOverlays();
  tourCurrentStep = 0;
  const here = recentProjects.find(p => p.id === currentProjectId);
  tourSteps[0].desc = 'A canvas for notes, pictures and to-dos. ' + (here && (here.kept || here.sample) ? 'Everything here stays in this browser.' : 'Everything stays in a folder on your computer.') + ' Five things get you going.';
  tourOverlay.classList.add('visible');
  showTourStep(0);
}

function endTour() {
  tourOverlay.classList.remove('visible');
  localStorage.setItem('akash_v2_tour_done', '1');
}

function showTourStep(idx) {
  tourCurrentStep = idx;
  const step = tourSteps[idx];

  tourTitleEl.textContent = step.title;
  tourDescEl.textContent = step.desc;
  tourStepsEl.textContent = (idx + 1) + ' / ' + tourSteps.length;

  tourBackBtn.style.display = idx > 0 ? '' : 'none';
  tourNextBtn.textContent = idx === tourSteps.length - 1 ? 'Done' : 'Next';

  if (!step.target || step.center) {
    // Centered step — no highlight
    tourHighlight.style.display = 'none';
    tourBackdrop.style.display = 'block';
    const tw = Math.min(340, window.innerWidth - 32);
    tourTooltip.style.left = (window.innerWidth / 2 - tw / 2) + 'px';
    tourTooltip.style.top = (window.innerHeight / 2 - 100) + 'px';
    tourTooltip.style.width = tw + 'px';
    return;
  }

  const el = document.querySelector(step.target);
  if (!el) { nextTourStep(); return; }

  const rect = el.getBoundingClientRect();
  const pad = 8;

  tourHighlight.style.display = 'block';
  tourBackdrop.style.display = 'none';
  tourHighlight.style.left = (rect.left - pad) + 'px';
  tourHighlight.style.top = (rect.top - pad) + 'px';
  tourHighlight.style.width = (rect.width + pad * 2) + 'px';
  tourHighlight.style.height = (rect.height + pad * 2) + 'px';

  tourTooltip.style.width = '';
  positionTooltip(rect, step.position);
}

function positionTooltip(rect, preferred) {
  const gap = 14;
  const tw = tourTooltip.offsetWidth || 300;
  const th = tourTooltip.offsetHeight || 160;
  let top, left;

  if (preferred === 'bottom') {
    top = rect.bottom + gap;
    left = rect.left + rect.width / 2 - tw / 2;
  } else if (preferred === 'top') {
    top = rect.top - gap - th;
    left = rect.left + rect.width / 2 - tw / 2;
  } else if (preferred === 'right') {
    top = rect.top + rect.height / 2 - th / 2;
    left = rect.right + gap;
  } else if (preferred === 'left') {
    top = rect.top + rect.height / 2 - th / 2;
    left = rect.left - gap - tw;
  } else {
    top = rect.bottom + gap;
    left = rect.left + rect.width / 2 - tw / 2;
  }

  // Keep on screen
  if (left < 12) left = 12;
  if (left + tw > window.innerWidth - 12) left = window.innerWidth - 12 - tw;
  if (top < 12) top = 12;
  if (top + th > window.innerHeight - 12) {
    // flip to top if we overflowed bottom
    top = rect.top - gap - th;
    if (top < 12) top = 12;
  }

  tourTooltip.style.top = top + 'px';
  tourTooltip.style.left = left + 'px';
}

function nextTourStep() {
  if (tourCurrentStep < tourSteps.length - 1) {
    showTourStep(tourCurrentStep + 1);
  } else {
    endTour();
  }
}

function prevTourStep() {
  if (tourCurrentStep > 0) {
    showTourStep(tourCurrentStep - 1);
  }
}

tourNextBtn.addEventListener('click', nextTourStep);
tourBackBtn.addEventListener('click', prevTourStep);
tourSkipBtn.addEventListener('click', endTour);
tourBackdrop.addEventListener('click', endTour);
window.addEventListener('resize', () => {
  if (tourOverlay.classList.contains('visible')) {
    showTourStep(tourCurrentStep);
  }
});

init().then(exampleFromLink).then(joinFromLink);
