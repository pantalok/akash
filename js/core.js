/* Ak@sh · js/core.js
   No build step: index.html loads css/app.css and the ten files in js/ in the order below (search for "── Name" to jump).


   Foundations   Preferences · Toast + dialog · IndexedDB helpers · Workspace folder on disk · App state · Saving · Workspaces · Back / forward
   Data          Search index across workspaces · Links between canvases · HTML / Markdown helpers · To-dos, tags and due dates · People (@name) and follow-ups
   Canvas        View: pan, zoom, drawing items · Bottom toolbar · Locks · Undo / redo
   Writing       Note editor · "/" block menu and "#" tag suggestions at the caret
   Input         Commands · Which keys are on · Tools and pointer · Item operations · Cut / copy / paste · Images and files · Marks on an image · Menus · Command palette · Shortcut sheet & settings
   Board         Tabs of a workspace · Shapes, arrows and pen strokes · Drawing tools
   Share         Sharing a whiteboard with one other person
   Sample        Example workspaces (the "See an example" button)
   Agent         Names for images · The agent/ folder: manifest, brief, events, marked images, replies
   Panels        Action Item Helpers · Sidebar / Outline · Daily View · Search · Tour

   Three rules the code relies on:
   1. state.items is the only source of truth. The DOM is redrawn from it by renderAll(), which skips items whose data has not changed.
   2. Note HTML is never trusted: it passes through sanitizeHtml() (allow-lists) before it reaches the page, whether typed, pasted or loaded.
   3. Every command lives once in CMDS; keys, menus, the palette, tooltips and the shortcut sheet are all generated from it. */
'use strict';

// Fonts were requested without holding up the first paint; switch them on now
{ const f = document.getElementById('fonts'); if (f) f.media = 'all'; }

const $ = (id) => document.getElementById(id);
const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const uid = () => Math.random().toString(36).slice(2, 11);
const clone = (o) => JSON.parse(JSON.stringify(o));
const el_ = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
function escapeHtml(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

/* ── Preferences (per browser) ── */
const settings = Object.assign({ wheel: 'pan', drag: 'select', bar: 'bottom', keys: 'simple', agent: 'on', pics: 'exact', custom: {} }, (() => { try { const v = JSON.parse(localStorage.getItem('akash_v2_settings') || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } })());
let keyFile = null;   // keys.json of the open workspace; it wins over the settings kept in this browser
const MOUSE_OPTS = { wheel: ['pan', 'zoom'], drag: ['select', 'pan'] };
const opt = (k) => keyFile && MOUSE_OPTS[k].includes(keyFile[k]) ? keyFile[k] : settings[k];
function setSetting(k, v) { settings[k] = v; localStorage.setItem('akash_v2_settings', JSON.stringify(settings)); }

/* ── Toast + dialog (replace alert / confirm / prompt) ── */
let toastTimer = null;
function toast(msg, ms = 2600) {
  $('toast').textContent = msg; $('toast').classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('on'), ms);
}
let dialogClose = null;
// dialog({title, message, input?, buttons:[{label, value, primary}]}) → value, or the input text, or null when dismissed
function dialog({ title, message = '', input = null, placeholder = '', buttons = [{ label: 'Cancel', value: null }, { label: 'OK', value: true, primary: true }] }) {
  if (dialogClose) dialogClose(null);
  return new Promise(resolve => {
    const back = $('modal-backdrop'), field = $('modal-input'), prevFocus = document.activeElement;
    $('modal-title').textContent = title; $('modal-message').textContent = message;
    field.style.display = input === null ? 'none' : ''; field.value = input || ''; field.placeholder = placeholder;
    const done = (v) => {
      back.classList.remove('visible'); back.onkeydown = null; dialogClose = null;
      if (prevFocus && prevFocus.focus) prevFocus.focus();
      resolve(v === true && input !== null ? field.value.trim() : v);
    };
    dialogClose = done;
    const bar = $('modal-actions'); bar.innerHTML = ''; let main = null;
    buttons.forEach(b => {
      const btn = el_('button', 'btn' + (b.primary ? ' primary' : ''), b.label);
      btn.onclick = () => done(b.value); bar.appendChild(btn); if (b.primary) main = btn;
    });
    back.onkeydown = (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); done(null); }
      if (e.key === 'Enter' && e.target === field) { e.preventDefault(); if (main) main.click(); }
    };
    back.classList.add('visible');
    (input === null ? (main || bar.lastChild) : field).focus(); if (input !== null) field.select();
  });
}

/* ── IndexedDB helpers ── */
const META_DB = 'akashabodhi-meta-v3', META_STORE = 'workspaces', PROJECTS_KEY = 'recent_projects';
const SEARCH_DB = 'akashabodhi-search-v1', SEARCH_STORE = 'searchitems';
function openDb(name, version, upgrade) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name, version);
    req.onerror = () => reject(req.error); req.onsuccess = () => resolve(req.result);
    req.onupgradeneeded = (e) => upgrade(e.target.result);
  });
}
const idbReq = (r) => new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
const idbGet = (db, store, key) => idbReq(db.transaction(store, 'readonly').objectStore(store).get(key));
const idbSet = (db, store, key, value) => idbReq(db.transaction(store, 'readwrite').objectStore(store).put(value, key));

/* ── Workspace folder on disk ──
   canvas.json · images/ · files/ · backups/ (one per day, newest 14 kept) · agent/ (for a local AI agent, see js/agent.js) */
class FolderStorage {
  constructor(dirHandle) { this.dir = dirHandle; this.urlCache = new Map(); this.lastMod = null; this.queue = Promise.resolve(); }
  // Returns null for a brand-new folder. Throws if canvas.json exists but cannot be read, so it is never mistaken for empty.
  async readText() {
    let fh;
    try { fh = await this.dir.getFileHandle('canvas.json'); }
    catch (e) { if (e.name === 'NotFoundError') return null; throw e; }
    const file = await fh.getFile(); const text = await file.text();
    this.lastMod = file.lastModified;
    return text;
  }
  async readDoc() {
    const text = await this.readText();
    if (text === null) return { items: [] };
    const doc = JSON.parse(text);
    if (!doc || !Array.isArray(doc.items)) throw new SyntaxError('canvas.json has no items list');
    this.loadedText = text;
    return doc;
  }
  async loadImages(items) {
    let dir; try { dir = await this.dir.getDirectoryHandle('images'); } catch (e) { return; }
    await Promise.all(items.filter(i => i.type === 'image' && i.file && !this.urlCache.has(i.file)).map(async i => {
      try { this.urlCache.set(i.file, URL.createObjectURL(await (await dir.getFileHandle(i.file)).getFile())); }
      catch (e) { console.warn('Missing image:', i.file); }
    }));
  }
  release() { this.urlCache.forEach(u => URL.revokeObjectURL(u)); this.urlCache.clear(); }
  async changedOnDisk() {
    try { return this.lastMod !== null && (await (await this.dir.getFileHandle('canvas.json')).getFile()).lastModified !== this.lastMod; }
    catch (e) { return false; }
  }
  // Writes are queued so two saves can never interleave
  saveCanvas(text) {
    const run = async () => {
      if (await this.changedOnDisk()) { const err = new Error('canvas.json was changed by someone else'); err.name = 'Conflict'; throw err; }
      const fh = await this.dir.getFileHandle('canvas.json', { create: true });
      const w = await fh.createWritable(); await w.write(text); await w.close();
      this.lastMod = (await fh.getFile()).lastModified;
    };
    const p = this.queue.then(run); this.queue = p.catch(() => {}); return p;
  }
  async writeTo(folder, name, blob) {
    const fh = await (await this.dir.getDirectoryHandle(folder, { create: true })).getFileHandle(name, { create: true });
    const w = await fh.createWritable(); await w.write(blob); await w.close();
  }
  async readFrom(folder, name) { return (await (await this.dir.getDirectoryHandle(folder)).getFileHandle(name)).getFile(); }
  async writeImage(name, blob) { if (Share.holds()) { Share.keep(name, blob, this); return; }   // a shared whiteboard leaves nothing on disk
    await this.writeTo('images', name, blob); this.urlCache.set(name, URL.createObjectURL(blob)); }
  getImageUrl(name) { return this.urlCache.get(name); }
  async listBackups() {
    const out = [];
    try { for await (const [name, h] of (await this.dir.getDirectoryHandle('backups')).entries()) if (h.kind === 'file' && name.endsWith('.json')) out.push(name); } catch (e) {}
    return out.sort().reverse();
  }
  async dailyBackup() {
    if (!this.loadedText || this.loadedText.length < 40) return;
    const name = 'canvas-' + todayDateStr() + '.json', have = await this.listBackups();
    if (have.includes(name)) return;
    await this.writeTo('backups', name, this.loadedText);
    const dir = await this.dir.getDirectoryHandle('backups');
    for (const old of have.filter(n => /^canvas-\d{4}-\d\d-\d\d\.json$/.test(n)).slice(13)) await dir.removeEntry(old);
  }
}

/* ── App state ── */
let metaDb = null, storage = null, recentProjects = [], currentProjectId = null, searchDb = null;
const state = { items: [], selectedIds: new Set(), pan: { x: 0, y: 0 }, zoom: 1, searchQuery: '', dailyNotes: {} };
let docExtra = {};                        // unknown top-level keys in canvas.json are preserved
/* Tabs. boards[0] is the notes canvas; state.items, state.pan and state.zoom always belong to the tab on screen.
   syncBoard() copies them back into its entry, so call it before reading `boards`. */
let boards = [], boardId = 'main';
const curBoard = () => boards.find(b => b.id === boardId) || boards[0];
function syncBoard() { const b = curBoard(); if (b) { b.items = state.items; b.pan = state.pan; b.zoom = state.zoom; } return boards; }
const docBoards = (doc) => (Array.isArray(doc.boards) ? doc.boards : []).filter(b => b && Array.isArray(b.items));
const docItems = (doc) => [doc.items || [], ...docBoards(doc).map(b => b.items)].flat();
const itemElements = new Map();
const viewport = $('viewport'), world = $('world'), emptyState = $('empty-state');
const hubUI = $('project-hub'), appUI = $('app-container');
let minimapVisible = false, mmRaf = null, mmTransform = null;
const mousePos = { x: innerWidth / 2, y: innerHeight / 2 };
window.addEventListener('pointermove', (e) => { mousePos.x = e.clientX; mousePos.y = e.clientY; }, true);
const byId = (id) => state.items.find(i => i.id === id);
const selectedItems = () => state.items.filter(i => state.selectedIds.has(i.id));

/* ── Saving ── */
let saveTimer = null, saveIsView = false, dirty = false, saveBlocked = false, lastSavedContent = '';
const contentKey = () => JSON.stringify([syncBoard().filter(b => !b.temp).map(b => [b.id, b.name, b.items]), state.dailyNotes]);
// canvas.json: the first tab stays in items/pan/zoom, where v1 and older v2 look for it; the other tabs are listed under "boards"
function docText() {
  const [main, ...rest] = syncBoard().filter(b => !b.temp || b.id === 'main'), slim = ({ id, name, items, pan, zoom }) => ({ id, name, items, pan, zoom });
  return JSON.stringify({ ...docExtra, version: 2, items: main.items, pan: main.pan, zoom: main.zoom, dailyNotes: state.dailyNotes, ...(main.name !== 'Notes' ? { mainName: main.name } : {}), ...(rest.length ? { boards: rest.map(slim), board: curBoard().temp ? 'main' : boardId } : {}) }, null, 2);
}
function setSaveStatus(s, title = '') { const e = $('save-status'); e.textContent = { saved: '✓ saved', saving: 'saving…', error: '⚠ not saved' }[s] || ''; e.className = s === 'error' ? 'error' : ''; e.title = title; }
function scheduleSave() { Share.changed(); if (!storage) return; dirty = true; saveIsView = false; clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 500); }
// The view (pan, zoom) is saved too, but there is no hurry: scrolling around must not rewrite the file twice a second
function scheduleViewSave() { if (!storage) return; dirty = true; if (saveTimer && !saveIsView) return; saveIsView = true; clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 4000); }
async function saveNow() {
  clearTimeout(saveTimer); saveTimer = null;
  if (!storage || saveBlocked) return false;
  Ed.sync();
  const st = storage, key = contentKey();
  const text = docText();
  setSaveStatus('saving');
  try {
    await st.saveCanvas(text);
    if (st !== storage) return true;
    dirty = saveTimer !== null; setSaveStatus(dirty ? 'saving' : 'saved');
    if (key !== lastSavedContent) { lastSavedContent = key; scheduleIndex(); Agent.schedule(); }
    return true;
  } catch (e) {
    if (st !== storage) return false;
    if (e.name === 'Conflict') { await resolveConflict(); return !dirty; }
    setSaveStatus('error', e.message); toast('Could not save: ' + e.message + '. Your changes are still on screen.', 6000);
    return false;
  }
}
// canvas.json changed underneath us (another tab, v1, or a synced drive)
async function resolveConflict() {
  if (saveBlocked) return;
  const proj = recentProjects.find(p => p.id === currentProjectId), st = storage;
  if (contentKey() === lastSavedContent && !Ed.id) { await bootCanvas(new FolderStorage(st.dir), proj); toast('Reloaded: this canvas was changed elsewhere'); return; }
  saveBlocked = true;
  const choice = await dialog({ title: 'Changed in two places', message: 'This canvas was also changed in another tab, app or synced computer. Whichever version you don’t keep is saved in the backups folder.',
    buttons: [{ label: 'Load the other version', value: 'theirs' }, { label: 'Keep mine', value: 'mine', primary: true }] });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  try {
    if (choice === 'theirs') {
      await Ed.finish(); await st.writeTo('backups', 'conflict-' + stamp + '.json', docText());
      saveBlocked = false; await bootCanvas(new FolderStorage(st.dir), proj);
    } else {
      const other = await st.readText(); if (other) await st.writeTo('backups', 'conflict-' + stamp + '.json', other);
      saveBlocked = false; await saveNow();
    }
  } catch (e) { setSaveStatus('error', e.message); toast('Could not resolve the conflict: ' + e.message, 6000); }
  finally { saveBlocked = false; }
}
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState === 'hidden') { if (dirty) saveNow(); }
  else if (storage && !saveBlocked && await storage.changedOnDisk()) resolveConflict();
});
window.addEventListener('pagehide', () => { if (dirty) saveNow(); });
window.addEventListener('beforeunload', (e) => { Ed.sync(); if (dirty && storage && contentKey() !== lastSavedContent) { saveNow(); e.preventDefault(); } });

/* ── Workspaces ── */
async function init() {
  try { metaDb = await openDb(META_DB, 1, db => { if (!db.objectStoreNames.contains(META_STORE)) db.createObjectStore(META_STORE); }); } catch (e) {}
  if (metaDb) { try { recentProjects = await idbGet(metaDb, META_STORE, PROJECTS_KEY) || []; } catch (e) {} }
  await findKept();
  if (!canPickFolder) { $('fsa-warning').style.display = 'block'; $('hub-open-folder-btn').style.display = 'none'; $('hub-browser-btn').classList.add('primary'); }
  showProjectHub();
}
// Workspaces kept in the browser are found again by name, so only folders on disk need their handle stored
async function persistProjects() { if (metaDb) try { await idbSet(metaDb, META_STORE, PROJECTS_KEY, recentProjects.map(p => p.kept ? { ...p, handle: null } : p)); } catch (e) {} }
function showProjectHub() {
  appUI.style.display = 'none'; hubUI.classList.add('visible');
  const list = $('hub-project-list'); list.innerHTML = '';
  if (!recentProjects.length) { list.innerHTML = '<p style="color:var(--ink-faint); text-align:center;">No recent workspaces yet.</p>'; return; }
  [...recentProjects].sort((a, b) => b.lastOpened - a.lastOpened).forEach(proj => {
    const card = el_('div', 'project-card');
    card.innerHTML = `<div class="project-card-info"><h3>📁 ${escapeHtml(proj.name)}</h3><p>${proj.sample ? 'Example · kept in this browser' : proj.kept ? 'Kept in this browser' : 'Last opened ' + new Date(proj.lastOpened).toLocaleDateString()}</p></div><div class="project-card-actions"><button class="btn" title="Removes it from this list only. Your folder is not touched.">Remove</button></div>`;
    card.onclick = () => openProject(proj);
    card.querySelector('button').onclick = async (e) => { e.stopPropagation(); recentProjects = recentProjects.filter(p => p.id !== proj.id); await persistProjects(); showProjectHub(); };
    if (proj.kept) keptCard(proj, card);
    list.appendChild(card);
  });
}
// Folders are matched by identity, not by name, so two folders called "notes" stay separate
async function registerFolder(handle) {
  for (const p of recentProjects) { try { if (await p.handle.isSameEntry(handle)) { p.handle = handle; return p; } } catch (e) {} }
  const proj = { id: 'dir_' + uid(), name: handle.name, handle, lastOpened: Date.now() };
  recentProjects.push(proj); return proj;
}
async function pickFolder() {
  if (!('showDirectoryPicker' in window)) { toast('This browser can’t open folders. Use Chrome or Edge on a computer.'); return; }
  let handle; try { handle = await window.showDirectoryPicker({ mode: 'readwrite' }); } catch (e) { return; }
  await openProject(await registerFolder(handle));
}
async function ensurePermission(proj) {
  if (proj.kept || await proj.handle.queryPermission({ mode: 'readwrite' }) === 'granted') return true;
  return await proj.handle.requestPermission({ mode: 'readwrite' }) === 'granted';
}
async function openProject(proj) {
  try {
    if (!await ensurePermission(proj)) return false;
    if (storage) { Ed.finish(); if (dirty && !await saveNow()) { toast('Staying here: this canvas has unsaved changes'); return false; } }
    proj.lastOpened = Date.now(); await persistProjects();
    return await bootCanvas(new FolderStorage(proj.handle), proj);
  } catch (e) { toast('Could not open “' + proj.name + '”. Was the folder moved or deleted? (' + e.message + ')', 6000); return false; }
}
const switchToCanvas = openProject;   // name used by the sidebar views
async function bootCanvas(next, proj) {
  let doc;
  try { doc = await next.readDoc(); }
  catch (e) {
    const backups = (await next.listBackups()).filter(n => /^canvas-\d/.test(n));   // the daily copies, not conflict files or deleted tabs
    const choice = await dialog({ title: 'This canvas can’t be read', message: `canvas.json in “${next.dir.name}” is damaged or unreadable (${e.message}). Nothing has been changed.` + (backups.length ? ` The latest backup is ${backups[0]}.` : ''),
      buttons: backups.length ? [{ label: 'Leave it alone', value: null }, { label: 'Open latest backup', value: true, primary: true }] : [{ label: 'OK', value: null, primary: true }] });
    if (!choice) return false;
    try {
      const damaged = await next.readText(); await next.writeTo('backups', 'damaged-' + Date.now() + '.json', damaged || '');
      doc = JSON.parse(await (await next.readFrom('backups', backups[0])).text());
    } catch (e2) { toast('That backup could not be opened either: ' + e2.message, 6000); return false; }
  }
  const fix = await completeDoc(doc, next);   // a canvas.json written by an agent may leave sizes, positions and note HTML to the app
  await next.loadImages(docItems(doc));
  // Everything is loaded: swap over in one step so nothing from the old canvas can be saved into the new folder
  Share.reset();   // a shared session ends with the workspace it was started in
  clearTimeout(saveTimer); saveTimer = null; dirty = false;
  Ed.discard(); closeOverlays();
  if (storage) storage.release();
  storage = next; currentProjectId = proj ? proj.id : null;
  const { items, pan, zoom, dailyNotes, selectedIds, searchQuery, boards: more, board: active, mainName, ...extra } = doc;
  docExtra = extra;
  boards = [{ id: 'main', name: typeof mainName === 'string' && mainName ? mainName : 'Notes', items, pan, zoom }, ...docBoards(doc).filter(b => b.id !== 'main')].map(b => ({ id: String(b.id || uid()), name: String(b.name || 'Whiteboard'), items: b.items, pan: b.pan || { x: 0, y: 0 }, zoom: b.zoom || 1, undo: [], redo: [] }));
  boardId = boards.some(b => b.id === active) ? active : 'main';
  const cur = curBoard(); state.items = cur.items; state.pan = cur.pan; state.zoom = cur.zoom; state.dailyNotes = dailyNotes || {}; state.selectedIds.clear(); setTool('select');
  undoStack.length = 0; redoStack.length = 0; exitScaleMode();
  itemElements.forEach(e => e.remove()); itemElements.clear();
  lastSavedContent = contentKey();
  hubUI.classList.remove('visible'); appUI.style.display = 'block';
  $('workspace-name').textContent = next.dir.name; $('workspace-name').title = next.dir.name;
  document.title = 'Ak@sh — ' + next.dir.name; setSaveStatus('saved');
  const named = nameImages(true), filled = finishDoc(fix);   // images from before they had names get one now
  renderAll(); renderTabs(); updateNavButtons(); keyFile = null; loadKeyFile(next); if (named || filled) scheduleSave(); Agent.boot();
  next.dailyBackup().catch(e => console.warn('Backup skipped:', e));
  indexCurrentWorkspace().then(reindexAll).catch(() => {});
  if (!localStorage.getItem('akash_v2_tour_done') && !localStorage.getItem('akash_tour_done') && !(next instanceof MemoryStorage) && !(proj && proj.sample)) setTimeout(startTour, 400);   // not over the example, which is there to be looked at
  return true;
}
async function restoreBackup() {
  const list = await storage.listBackups();
  if (!list.length) { toast('No backups yet. One is made each day you open this canvas.'); return; }
  const r = $('zoom-indicator').getBoundingClientRect();
  openMenu(innerWidth / 2 - 130, 120, [{ header: 'Restore a backup' }, ...list.slice(0, 20).map(name => ({ label: name.replace(/\.json$/, ''), run: async () => {
    try {
      const doc = JSON.parse(await (await storage.readFrom('backups', name)).text());
      if (doc.tab && Array.isArray(doc.tab.items)) { await storage.loadImages(doc.tab.items.filter(i => !storage.getImageUrl(i.file))); addBoard({ ...doc.tab, id: boards.some(b => b.id === doc.tab.id) ? uid() : doc.tab.id }); toast('Tab “' + doc.tab.name + '” is back'); return; }   // a tab that was deleted
      // Each tab is restored on its own, so it can be undone. Tabs deleted since the backup come back as well.
      const src = boardId === 'main' ? doc : docBoards(doc).find(b => b.id === boardId), lost = docBoards(doc).filter(b => b.id !== 'main' && !boards.some(x => x.id === b.id));
      if (!src && !lost.length) { toast('This tab is newer than that backup'); return; }
      const ok = await dialog({ title: 'Restore this backup?', message: (src ? `Replace what’s on this tab with ${name} (${(src.items || []).length} items)? You can undo this.` : `This tab is newer than ${name}, so it stays as it is.`) + (lost.length ? ` Also brings back ${lost.length === 1 ? 'the deleted tab “' + lost[0].name + '”' : lost.length + ' deleted tabs'}.` : ''), buttons: [{ label: 'Cancel', value: null }, { label: 'Restore', value: true, primary: true }] });
      if (!ok) return;
      await storage.loadImages(docItems(doc).filter(i => !storage.getImageUrl(i.file)));
      if (src) { pushUndo(); state.items = src.items || []; state.selectedIds.clear(); }
      lost.forEach(b => boards.push({ id: String(b.id), name: String(b.name || 'Whiteboard'), items: b.items, pan: b.pan || { x: 0, y: 0 }, zoom: b.zoom || 1, undo: [], redo: [] }));
      if (boardId === 'main' && doc.dailyNotes) state.dailyNotes = { ...doc.dailyNotes, ...state.dailyNotes };
      renderAll(); renderTabs(); scheduleSave(); toast('Backup restored');
    } catch (e) { toast('Could not read that backup: ' + e.message); }
  } }))]);
}

function toggleCanvasSwitcher() {
  const panel = $('canvas-switcher');
  if (panel.classList.contains('visible')) { panel.classList.remove('visible'); return; }
  const list = $('canvas-switcher-list'); list.innerHTML = '';
  [...recentProjects].sort((a, b) => b.lastOpened - a.lastOpened).forEach(proj => {
    const row = el_('div', 'switcher-item' + (proj.id === currentProjectId ? ' current' : ''));
    row.append(el_('div', 'switcher-item-icon', '\u{1F4C1}'), el_('div', 'switcher-item-name', proj.name), el_('div', 'switcher-item-meta', timeAgo(proj.lastOpened)));
    row.onclick = () => { panel.classList.remove('visible'); if (proj.id !== currentProjectId) { pushNavHistory(); openProject(proj); } };
    list.appendChild(row);
  });
  const actions = el_('div', 'switcher-actions'), open = el_('button', 'switcher-action');
  open.append(el_('span', 'switcher-action-icon', '\u{1F4C2}'), 'Open or create a folder…');
  open.onclick = () => { panel.classList.remove('visible'); pickFolder(); };
  const here = recentProjects.find(p => p.id === currentProjectId && p.kept);
  if (here) { const copy = el_('button', 'switcher-action'); copy.append(el_('span', 'switcher-action-icon', '\u{1F4BE}'), copyLabel()); copy.onclick = () => { panel.classList.remove('visible'); copyKept(here); }; actions.appendChild(copy); }
  actions.appendChild(open); list.appendChild(actions);
  const btn = ($('brand-btn').offsetWidth ? $('brand-btn') : $('workspace-name')).getBoundingClientRect();   // the brand makes way when the Outline is open in a smaller window
  panel.style.top = (btn.bottom + 6) + 'px'; panel.style.left = btn.left + 'px'; panel.classList.add('visible');
}

/* ── Workspaces without a folder ──
   Kept in the browser's own private storage (the example is too), as the same files a folder would hold. Nothing else about them
   is different. The browser can clear them, for instance with "delete browsing data", so a copy can be taken out at any time:
   to a folder, or as a .zip where the browser can't write to folders. Either one opens as a normal workspace. */
const KEPT_DIR = 'akash-workspaces', canPickFolder = 'showDirectoryPicker' in window;
const copyLabel = () => canPickFolder ? 'Copy to a folder…' : 'Download a copy (.zip)';
const keptRoot = async (create = false) => (await navigator.storage.getDirectory()).getDirectoryHandle(KEPT_DIR, { create });
async function findKept() {
  if (!recentProjects.some(p => p.kept)) return; let root = null; try { root = await keptRoot(); } catch (e) {}
  for (const p of recentProjects.filter(p => p.kept)) { try { p.handle = await root.getDirectoryHandle(p.name); } catch (e) { p.handle = null; } }
}
const folderName = (s) => String(s || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '').slice(0, 60);
async function freeName(dir, want) { const have = new Set(); for await (const k of dir.keys()) have.add(k.toLowerCase()); let name = want, n = 2; while (have.has(name.toLowerCase())) name = want + ' ' + n++; return name; }
async function startKept() {
  if (!navigator.storage || !navigator.storage.getDirectory || !window.FileSystemFileHandle || !FileSystemFileHandle.prototype.createWritable) { toast('This browser can’t keep notes by itself. Use a current Chrome, Edge, Firefox or Safari, opened from a web address.', 6000); return; }
  const v = await dialog({ title: 'Start without a folder', message: 'Your notes stay in this browser, on this device. Clearing the browser’s data deletes them, so take a copy now and then.', input: 'My notes', placeholder: 'My notes', buttons: [{ label: 'Cancel', value: null }, { label: 'Start', value: true, primary: true }] });
  if (v === null) return;
  try {
    const root = await keptRoot(true), name = await freeName(root, folderName(v) || 'My notes'), handle = await root.getDirectoryHandle(name, { create: true });
    if (navigator.storage.persist) navigator.storage.persist().catch(() => {});   // asks the browser not to clear it by itself when space runs low
    const proj = { id: 'dir_' + uid(), name, handle, lastOpened: Date.now(), kept: true }; recentProjects.push(proj); await openProject(proj);
  } catch (e) { toast('Could not start here: ' + e.message, 6000); }
}
function keptCard(proj, card) {
  const box = card.querySelector('.project-card-actions'), gone = box.querySelector('button'), copy = el_('button', 'btn', copyLabel());
  copy.onclick = (e) => { e.stopPropagation(); copyKept(proj); }; box.prepend(copy);
  gone.textContent = 'Delete…'; gone.title = 'Deletes its notes from this browser';
  gone.onclick = async (e) => {
    e.stopPropagation(); if (!await dialog({ title: 'Delete “' + proj.name + '”?', message: 'Its notes, pictures and files are kept only in this browser. This deletes them for good.', buttons: [{ label: 'Cancel', value: null, primary: true }, { label: 'Delete', value: true }] })) return;
    try { await (await keptRoot()).removeEntry(proj.name, { recursive: true }); } catch (err) { if (err.name !== 'NotFoundError') { toast('Could not delete it: ' + err.message, 5000); return; } }
    recentProjects = recentProjects.filter(p => p !== proj); await persistProjects(); showProjectHub();
  };
}
// Every file of a workspace, as [path, File]
async function filesIn(dir, path = '') { const out = []; for await (const [name, h] of dir.entries()) { if (h.kind === 'directory') out.push(...await filesIn(h, path + name + '/')); else out.push([path + name, await h.getFile()]); } return out; }
async function copyKept(proj) {
  try {
    if (proj.id === currentProjectId && storage) { Ed.finish(); if (!await saveNow()) { toast('Not copied: the latest changes could not be saved', 5000); return; } }
    if (!canPickFolder) {
      const a = document.createElement('a'); a.href = URL.createObjectURL(await zipOf(await filesIn(proj.handle), proj.name)); a.download = proj.name + '.zip'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); return;
    }
    let into; try { into = await window.showDirectoryPicker({ mode: 'readwrite' }); } catch (e) { return; }
    const name = await freeName(into, proj.name), dest = await into.getDirectoryHandle(name, { create: true }), st = new FolderStorage(dest);
    for (const [path, file] of await filesIn(proj.handle)) {
      const at = path.split('/'), leaf = at.pop(); if (at.length) { await st.writeTo(at[0], leaf, file); continue; }
      const w = await (await dest.getFileHandle(leaf, { create: true })).createWritable(); await w.write(file); await w.close();
    }
    if (await dialog({ title: 'Copied', message: `“${name}” is now a folder inside “${into.name}”. From here on the two are separate. Which one do you want to go on with?`, buttons: [{ label: 'The one in this browser', value: null }, { label: 'The folder', value: true, primary: true }] })) await openProject(await registerFolder(dest));
    else await persistProjects();
  } catch (e) { toast('Could not make the copy: ' + e.message, 6000); }
}
// A .zip without compression: enough to hand over a folder
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
async function zipOf(files, top) {
  const parts = [], index = []; let at = 0, size = 0; const enc = new TextEncoder();
  for (const [path, file] of files) {
    const data = new Uint8Array(await file.arrayBuffer()), name = enc.encode(top + '/' + path), d = new Date(file.lastModified || Date.now()); let c = 0xFFFFFFFF; for (const b of data) c = CRC[(c ^ b) & 255] ^ (c >>> 8); c = (c ^ 0xFFFFFFFF) >>> 0;
    const time = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, day = Math.max(0, d.getFullYear() - 1980) << 9 | d.getMonth() + 1 << 5 | d.getDate();
    const head = (sig, extra) => { const v = new DataView(new ArrayBuffer(sig === 0x04034b50 ? 30 : 46)); let o = 0; const u2 = (x) => { v.setUint16(o, x, true); o += 2; }, u4 = (x) => { v.setUint32(o, x, true); o += 4; }; u4(sig); if (extra) u2(20); u2(20); u2(0x0800); u2(0); u2(time); u2(day); u4(c); u4(data.length); u4(data.length); u2(name.length); u2(0); if (extra) { u2(0); u2(0); u2(0); u4(0); u4(at); } return new Uint8Array(v.buffer); };
    const local = head(0x04034b50), entry = head(0x02014b50, true); parts.push(local, name, data); index.push(entry, name); at += local.length + name.length + data.length; size += entry.length + name.length;
  }
  const end = new DataView(new ArrayBuffer(22)); end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, at, true);
  return new Blob([...parts, ...index, new Uint8Array(end.buffer)], { type: 'application/zip' });
}

/* ── Back / forward ── */
const navHistory = []; let navHistoryIndex = -1, navHistoryPaused = false;
function pushNavHistory() {
  if (navHistoryPaused) return;
  const entry = { projectId: currentProjectId, boardId, itemId: state.selectedIds.size === 1 ? [...state.selectedIds][0] : null, pan: { ...state.pan }, zoom: state.zoom };
  const prev = navHistory[navHistoryIndex];
  if (prev && prev.projectId === entry.projectId && prev.boardId === entry.boardId && prev.pan.x === entry.pan.x && prev.pan.y === entry.pan.y) return;
  navHistory.splice(navHistoryIndex + 1); navHistory.push(entry);
  if (navHistory.length > 100) navHistory.shift();
  navHistoryIndex = navHistory.length - 1; updateNavButtons();
}
async function navGo(step) {
  if (step < 0 && navHistoryIndex === navHistory.length - 1) { pushNavHistory(); }
  const target = navHistory[navHistoryIndex + step]; if (!target) return;
  navHistoryIndex += step; navHistoryPaused = true;
  try {
    if (target.projectId && target.projectId !== currentProjectId) { const proj = recentProjects.find(p => p.id === target.projectId); if (!proj || !await openProject(proj)) return; }
    if (target.boardId) switchBoard(target.boardId);
    state.pan = { ...target.pan }; state.zoom = target.zoom; selectItem(target.itemId && byId(target.itemId) ? target.itemId : null); applyTransform();
  } finally { navHistoryPaused = false; updateNavButtons(); }
}
function updateNavButtons() { $('nav-back-btn').classList.toggle('active', navHistoryIndex >= 0); $('nav-forward-btn').classList.toggle('active', navHistoryIndex < navHistory.length - 1); }
