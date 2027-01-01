/* Ak@sh · js/input.js
   Input: commands, keys, pointer, item operations, clipboard, files, image marks, menus, palette, settings.
   Plain scripts loaded in order by index.html: top-level names are shared between the files. */
'use strict';

/* ── Commands: the single source for keys, the palette, menus, tooltips and the shortcut sheet ──
   ctx: canvas = not typing · edit = inside a note · any = everywhere */
const editable = () => selectedItems().filter(notLocked());
const one = () => { const s = editable(); return s.length === 1 ? s[0] : null; };
const lineKeys = (mac, dir) => mac ? ['Alt+Shift+Arrow' + dir] : ['Alt+Arrow' + dir, 'Alt+Shift+Arrow' + dir];   // moving a line: Option+arrow moves by a word on a Mac
const CMDS = [
  { id: 'select', g: 'Tools', label: 'Select tool', keys: ['V'], run: () => setTool('select') },
  { id: 'hand', g: 'Tools', label: 'Hand tool (drag to pan)', keys: ['H'], run: () => setTool('hand') },
  { id: 'note', g: 'Tools', label: 'New note at the pointer', keys: ['N', 'T'], run: () => { const p = pointerWorld(); addText(p.x, p.y); } },
  { id: 'frame', g: 'Tools', label: 'Draw a frame', keys: ['F'], run: () => setTool('frame') },
  { id: 'rect', g: 'Tools', label: 'Draw a rectangle', keys: ['R'], run: () => setTool('rect') },
  { id: 'ellipse', g: 'Tools', label: 'Draw an ellipse', keys: ['O'], run: () => setTool('ellipse') },
  { id: 'diamond', g: 'Tools', label: 'Draw a diamond (a decision)', run: () => setTool('diamond') },
  { id: 'cylinder', g: 'Tools', label: 'Draw a cylinder (a database)', run: () => setTool('cylinder') },
  { id: 'arrow', g: 'Tools', label: 'Draw an arrow, or connect two things', keys: ['L'], run: () => setTool('arrow') },
  { id: 'straight', g: 'Tools', label: 'Draw a plain line', run: () => setTool('straight') },
  { id: 'pen', g: 'Tools', label: 'Pen (draw freely)', keys: ['B'], run: () => setTool('pen') },
  { id: 'eraser', g: 'Tools', label: 'Eraser (shapes, pen strokes, lines and arrows)', keys: ['E'], run: () => setTool('eraser') },
  { id: 'image', g: 'Tools', label: 'Add images…', run: () => $('file-input').click() },
  { id: 'file', g: 'Tools', label: 'Add files…', run: () => $('doc-input').click() },

  { id: 'undo', g: 'Edit', label: 'Undo', keys: ['Mod+Z'], run: () => Ed.id ? Ed.undo() : performUndo() , ctx: 'any' },
  { id: 'redo', g: 'Edit', label: 'Redo', keys: ['Mod+Shift+Z', 'Mod+Y'], run: () => Ed.id ? Ed.redoEdit() : performRedo(), ctx: 'any' },
  { id: 'cut', g: 'Edit', label: 'Cut', keys: ['Mod+X'], native: true, run: () => document.execCommand('cut') },
  { id: 'copy', g: 'Edit', label: 'Copy', keys: ['Mod+C'], native: true, run: () => document.execCommand('copy') },
  { id: 'paste', g: 'Edit', label: 'Paste at the pointer (text, images, files, items)', keys: ['Mod+V'], native: true, hidden: true },
  { id: 'duplicate', g: 'Edit', label: 'Duplicate', keys: ['Mod+D'], need: 1, run: () => duplicateItems(editable()) },
  { id: 'delete', g: 'Edit', label: 'Delete', keys: ['Delete', 'Backspace'], need: 1, run: () => deleteItems(editable()) },
  { id: 'selectAll', g: 'Edit', label: 'Select all', keys: ['Mod+A'], run: () => { state.items.filter(notLocked()).forEach(i => state.selectedIds.add(i.id)); updateSelectionVisuals(); updateContextToolbar(); } },
  { id: 'edit', g: 'Edit', label: 'Edit note / name frame / open file', keys: ['Enter', 'F2'], need: 1, run: () => { const i = one(); if (i) openItem(i, true); } },
  { id: 'nudge', g: 'Edit', label: 'Nudge (Shift = 10×). Nothing selected: pan', keys: ['Arrows'], hidden: true, native: true },
  { id: 'annotate', g: 'Edit', label: 'Draw on image…', need: 1, run: () => { const i = one(); if (i && i.type === 'image') openMarks(i); else toast('Select one image first', 1600); } },
  { id: 'renameImage', g: 'Edit', label: 'Rename image…', need: 1, run: () => { const i = one(); if (i && i.type === 'image') renameImage(i); else toast('Select one image first', 1600); } },
  { id: 'front', g: 'Edit', label: 'Bring to front', keys: [']'], need: 1, run: () => restack(true) },
  { id: 'back', g: 'Edit', label: 'Send to back', keys: ['['], need: 1, run: () => restack(false) },
  { id: 'frameSel', g: 'Edit', label: 'Frame the selection', keys: ['Mod+Alt+G'], need: 1, run: frameSelection },
  { id: 'lock', g: 'Edit', label: 'Lock', keys: ['Mod+Shift+L'], need: 1, run: () => setLocked(editable(), true) },
  { id: 'unlockAll', g: 'Edit', label: 'Unlock everything', run: () => setLocked(state.items.filter(i => i.locked), false) },

  { id: 'tags', g: 'Organize', label: 'Edit tags', keys: ['#'], need: 1, run: () => { $('tag-input').focus(); } },
  { id: 'action', g: 'Organize', label: 'Mark as action item', keys: ['A'], need: 1, run: () => toggleTag('action') },
  { id: 'followUp', g: 'Organize', label: 'Follow up (whole note or image)', keys: ['Q'], need: 1, run: () => toggleTag('followup') },
  { id: 'agentNote', g: 'Organize', label: 'New note for the agent (starts with @agent)', run: () => agentNote(false) },
  { id: 'agentRules', g: 'Organize', label: 'New standing instructions for the agent', run: () => agentNote(true) },
  { id: 'askAgent', g: 'Organize', label: 'Ask the agent… (look at the selection, do this, with this context)', run: () => askAgent() },
  { id: 'askCopy', g: 'Organize', label: 'Copy the prompt of this request for the agent', need: 1, run: () => { const i = one(); if (isAsk(i)) copyAskPrompt(i); else toast('Select one request made with “Ask the agent” first', 2500); } },
  { id: 'toAgent', g: 'Organize', label: 'Hand to the agent (adds @agent)', need: 1, run: () => toggleTag('@agent') },
  { id: 'doneTag', g: 'Organize', label: 'Mark as done', keys: ['Mod+Enter'], need: 1, run: () => toggleTag('done') },
  { id: 'due', g: 'Organize', label: 'Set due date…', keys: ['Shift+D'], need: 1, run: setDue },
  { id: 'pin', g: 'Organize', label: 'Bookmark', keys: ['P'], need: 1, run: () => { const s = editable(); pushUndo(); const on = !s.every(i => i.pinned); s.forEach(i => { i.pinned = on; }); renderAll(); scheduleSave(); toast(on ? 'Bookmarked' : 'Bookmark removed', 1200); } },
  { id: 'collapse', g: 'Organize', label: 'Collapse / expand note', keys: ['C'], need: 1, run: () => { const t = editable().filter(i => i.type === 'text'); if (!t.length) return; pushUndo(); const v = !t.every(i => i.collapsed); t.forEach(i => { i.collapsed = v; }); renderAll(); scheduleSave(); } },
  { id: 'bestFit', g: 'Organize', label: 'Best fit for reading (long notes)', keys: ['Shift+F'], need: 1, run: bestFitSelection },
  { id: 'copyLink', g: 'Organize', label: 'Copy link to item (paste in any workspace)', keys: ['Mod+Shift+C'], need: 1, run: () => { const i = one(); if (!i) return; canvasLinkClipboard = { targetWorkspaceId: currentProjectId, targetWorkspaceName: storage.dir.name, targetItemId: i.id, targetItemPreview: getItemPreview(i), targetItemType: i.type }; toast('Link copied. Right-click any canvas and choose “Paste link”.'); } },

  { id: 'zoomIn', g: 'View', label: 'Zoom in', keys: ['Mod+='], ctx: 'any', run: () => zoomCenter(state.zoom * 1.2) },
  { id: 'zoomOut', g: 'View', label: 'Zoom out', keys: ['Mod+-'], ctx: 'any', run: () => zoomCenter(state.zoom / 1.2) },
  { id: 'zoom100', g: 'View', label: 'Zoom to 100%', keys: ['Mod+0'], ctx: 'any', run: () => zoomCenter(1) },
  { id: 'fit', g: 'View', label: 'Fit everything', keys: ['Shift+1'], run: zoomToFitAll },
  { id: 'fitSel', g: 'View', label: 'Zoom to selection', keys: ['Shift+2'], run: () => zoomToSelection(selectedItems()) },
  { id: 'minimap', g: 'View', label: 'Minimap', keys: ['M'], run: () => toggleMinimap() },
  { id: 'barPlace', g: 'View', label: 'Move the tag and format bar to the top / bottom', run: () => setBar(barTop() ? 'bottom' : 'top') },
  { id: 'followUps', g: 'View', label: 'Follow-ups and people', run: () => showFollowUps() },
  { id: 'outline', g: 'View', label: 'Outline panel', keys: ['\\'], run: () => toggleSidebar() },
  { id: 'daily', g: 'View', label: 'Daily log', keys: ['D'], run: () => openDailyView() },

  { id: 'palette', g: 'Find & go', label: 'Command palette / jump to anything', keys: ['Mod+K'], run: openPalette },
  { id: 'find', g: 'Find & go', label: 'Search this canvas', keys: ['Mod+F', '/'], ctx: 'any', run: () => openSearch(false) },
  { id: 'findAll', g: 'Find & go', label: 'Search all workspaces', keys: ['Mod+Shift+F'], ctx: 'any', run: () => openSearch(true) },
  { id: 'goBack', g: 'Find & go', label: 'Back', keys: ['Alt+ArrowLeft'], run: () => navGo(-1) },
  { id: 'goFwd', g: 'Find & go', label: 'Forward', keys: ['Alt+ArrowRight'], run: () => navGo(1) },
  { id: 'newTab', g: 'Find & go', label: 'New tab', run: () => newTab() },
  { id: 'renameTab', g: 'Find & go', label: 'Rename this tab', run: () => editTabName(curBoard()) },
  { id: 'goTab', g: 'Find & go', label: 'Go to tab 1 to 9', keys: [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => 'Alt+' + n), range: true, hidden: true, run: () => goBoard(+lastHit.slice(-1) - 1) },
  { id: 'moveToTab', g: 'Organize', label: 'Move to another tab…', need: 1, run: () => { const s = editable(); if (Share.on && curBoard().temp) { toast('Copy and paste takes things out of a shared whiteboard', 2600); return; } openMenu(mousePos.x, mousePos.y, sendEntries(s)); menuEl.querySelector('button').focus(); } },
  { id: 'nextTab', g: 'Find & go', label: 'Next tab', keys: ['Alt+]'], run: () => stepBoard(1) },
  { id: 'prevTab', g: 'Find & go', label: 'Previous tab', keys: ['Alt+['], run: () => stepBoard(-1) },
  { id: 'open', g: 'Find & go', label: 'Open or create a workspace folder…', keys: ['Mod+O'], run: pickFolder },
  { id: 'help', g: 'Find & go', label: 'Shortcuts & settings', keys: ['?'], run: openSheet },

  { id: 'save', g: 'File', label: 'Save now (it also saves by itself)', keys: ['Mod+S'], ctx: 'any', run: async () => { if (await saveNow()) toast('Saved', 1000); } },
  { id: 'exportMd', g: 'File', label: 'Export notes as Markdown', run: () => exportMarkdown() },
  { id: 'restore', g: 'File', label: 'Restore a backup…', run: restoreBackup },
  { id: 'freeSpace', g: 'File', label: 'Free up space…', run: () => freeSpace() },
  { id: 'agentFiles', g: 'File', label: 'Agent files: switch writing them on or off', run: () => setAgentFiles(settings.agent === 'off' ? 'on' : 'off') },
  { id: 'fitNotes', g: 'File', label: 'Tidy up: fit notes to their text', run: () => { const t = selectedItems().filter(i => i.type === 'text'), all = t.length ? t : state.items.filter(i => i.type === 'text'); pushUndo(); all.forEach(i => { if (i.layout === 'auto') return bestFit(i); delete i.manualH; fitNote(i); if (i.height > readArea().h) bestFit(i); }); renderAll(); scheduleSave(); toast('Fitted ' + all.length + ' notes'); } },
  { id: 'clearAll', g: 'File', label: 'Clear the canvas…', run: async () => { if (!state.items.length) return; if (await dialog({ title: 'Clear the canvas?', message: `Removes all ${state.items.length} items. You can undo this until you close the tab.`, buttons: [{ label: 'Cancel', value: null }, { label: 'Clear', value: true, primary: true }] })) { pushUndo(); state.items = []; state.selectedIds.clear(); renderAll(); scheduleSave(); } } },
  { id: 'clearBoard', g: 'File', label: 'Clear this whiteboard…', run: () => clearBoard() },
  { id: 'share', g: 'File', label: 'Share a whiteboard with someone… (beta)', run: () => Share.open() },
  { id: 'chat', g: 'File', label: 'Shared session: chat', run: () => Share.toggleChat() },
  { id: 'mic', g: 'File', label: 'Shared session: microphone on or off', run: () => Share.toggleMic() },
  { id: 'screen', g: 'File', label: 'Shared session: show your screen, or stop showing it', run: () => Share.toggleScreen() },
  { id: 'tour', g: 'File', label: 'Take the tour', run: () => startTour() },

  { id: 'finish', g: 'Writing', label: 'Finish editing', keys: ['Escape'], ctx: 'edit', run: () => Ed.finish() },
  { id: 'line', g: 'Writing', label: 'New line inside a bullet', keys: ['Shift+Enter'], ctx: 'edit', native: true },
  { id: 'indent', g: 'Writing', label: 'Indent', keys: ['Tab'], ctx: 'edit', run: () => Ed.indent(1) },
  { id: 'outdent', g: 'Writing', label: 'Outdent', keys: ['Shift+Tab'], ctx: 'edit', run: () => Ed.indent(-1) },
  { id: 'moveUp', g: 'Writing', label: 'Move line up', keys: lineKeys(isMac, 'Up'), other: lineKeys(!isMac, 'Up'), ctx: 'edit', run: () => Ed.move(-1) },
  { id: 'moveDown', g: 'Writing', label: 'Move line down', keys: lineKeys(isMac, 'Down'), other: lineKeys(!isMac, 'Down'), ctx: 'edit', run: () => Ed.move(1) },
  { id: 'check', g: 'Writing', label: 'Tick to-do or follow-up (elsewhere: finish)', keys: ['Mod+Enter'], ctx: 'edit', run: () => { const b = Ed.cur(); if (['todo', 'ask'].includes(Ed.kind(b))) Ed.toggleCheck(b); else Ed.finish(); } },
  { id: 'bold', g: 'Writing', label: 'Bold', keys: ['Mod+B'], ctx: 'edit', run: () => Ed.fmt('bold') },
  { id: 'italic', g: 'Writing', label: 'Italic', keys: ['Mod+I'], ctx: 'edit', run: () => Ed.fmt('italic') },
  { id: 'underline', g: 'Writing', label: 'Underline', keys: ['Mod+U'], ctx: 'edit', run: () => Ed.fmt('underline') },
  { id: 'strike', g: 'Writing', label: 'Strikethrough', keys: ['Mod+Shift+X', 'Mod+Shift+S'], ctx: 'edit', run: () => Ed.fmt('strikeThrough') },
  { id: 'code', g: 'Writing', label: 'Inline code', keys: ['Mod+E'], ctx: 'edit', run: () => Ed.code() },
  { id: 'link', g: 'Writing', label: 'Link', keys: ['Mod+K'], ctx: 'edit', run: () => Ed.link() },
  { id: 'numbers', g: 'Writing', label: 'Numbered list', keys: ['Mod+Shift+7'], ctx: 'edit', run: () => Ed.setBlock('ol') },
  { id: 'bullets', g: 'Writing', label: 'Bullet list', keys: ['Mod+Shift+8'], ctx: 'edit', run: () => Ed.setBlock('ul') },
  { id: 'todo', g: 'Writing', label: 'To-do list', keys: ['Mod+Shift+9'], ctx: 'edit', run: () => Ed.setBlock('todo') },
  { id: 'ask', g: 'Writing', label: 'Follow-up line (something to ask or look into)', ctx: 'edit', run: () => Ed.setBlock('ask') },
  { id: 'body', g: 'Writing', label: 'Normal text', keys: ['Mod+Alt+0'], ctx: 'edit', run: () => Ed.setBlock('div') },
  ...[1, 2, 3].map(n => ({ id: 'h' + n, g: 'Writing', label: 'Heading ' + n, keys: ['Mod+Alt+' + n], ctx: 'edit', run: () => Ed.setBlock('h' + n) })),
  { id: 'clearFmt', g: 'Writing', label: 'Clear formatting', keys: ['Mod+\\'], ctx: 'edit', run: () => Ed.clear() },
  { id: 'plain', g: 'Writing', label: 'Paste without formatting', keys: ['Mod+Shift+V'], ctx: 'edit', native: true }
];
const CMD = Object.fromEntries(CMDS.map(c => [c.id, c]));
const CODES = { '0': 'Digit0', '1': 'Digit1', '2': 'Digit2', '3': 'Digit3', '4': 'Digit4', '5': 'Digit5', '6': 'Digit6', '7': 'Digit7', '8': 'Digit8', '9': 'Digit9', '[': 'BracketLeft', ']': 'BracketRight', '\\': 'Backslash', '=': 'Equal', '-': 'Minus', '/': 'Slash', ',': 'Comma', '.': 'Period', ';': 'Semicolon', "'": 'Quote', '`': 'Backquote' };
function matchKey(e, combo) {
  // AltGr (European Windows/Linux keyboards) types characters: it may report Ctrl+Alt but is never a shortcut
  const altGr = !isMac && e.getModifierState('AltGraph');
  if (/^[^A-Za-z0-9]$/.test(combo)) return e.key === combo && (altGr || (!e.metaKey && !e.ctrlKey && !e.altKey));
  if (altGr || (!isMac && e.metaKey)) return false;   // the Windows key belongs to the system
  const p = combo.split('+'), k = p.pop(), mod = e.metaKey || e.ctrlKey;
  if (mod !== p.includes('Mod') || e.altKey !== p.includes('Alt')) return false;
  if (k === '=' && mod && e.key === '+') return true;   // number pad, and layouts where + has its own key
  if (e.shiftKey !== p.includes('Shift') && !(k === '=' && mod)) return false;
  if (/^[A-Z]$/.test(k)) return e.altKey ? e.code === 'Key' + k : e.key.toUpperCase() === k;
  return CODES[k] ? e.code === CODES[k] || (!e.shiftKey && e.key === k) : e.key === k;
}
function prettyKey(combo, mac = isMac) {   // mac: whose names to use; the help sheet can show the other computer's
  if (combo.length === 1) return combo;
  const m = mac ? { Mod: '⌘', Shift: '⇧', Alt: '⌥', Enter: '↩', Backspace: '⌫', Delete: 'Del' } : { Mod: 'Ctrl' };
  const names = { Escape: 'Esc', ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Arrows: '← ↑ ↓ →', '-': '−', '=': '+' };
  return combo.split('+').map(x => m[x] || names[x] || x).join(mac ? ' ' : '+');
}
/* ── Which keys are on ──
   simple = only what people know from other apps; all = every key listed in CMDS. On top of that come the
   user's own keys: from keys.json in the workspace folder if there is one, otherwise from this browser. */
const SIMPLE = { note: ['N'], find: ['Mod+F'] };
'undo redo duplicate delete selectAll edit zoomIn zoomOut zoom100 palette findAll goBack goFwd nextTab prevTab goTab open help save indent outdent moveUp moveDown bold italic underline link'.split(' ').forEach(id => { SIMPLE[id] = CMD[id].keys; });
CMDS.forEach(c => { c.all = c.keys || []; c.fixed = !!c.native || c.id === 'finish'; });
const keySource = () => keyFile || { preset: settings.keys, keys: settings.custom };
const sameMode = (a, b) => { const x = a.ctx || 'canvas', y = b.ctx || 'canvas'; return x === y || x === 'any' || y === 'any'; };
function normKey(text) {   // "ctrl + shift + k" → "Mod+Shift+K"; null if it makes no sense
  const t = String(text).trim(); if (t.length === 1) return t.toUpperCase();
  const M = { mod: 'Mod', ctrl: 'Mod', control: 'Mod', cmd: 'Mod', command: 'Mod', alt: 'Alt', option: 'Alt', opt: 'Alt', shift: 'Shift' };
  const N = { esc: 'Escape', escape: 'Escape', del: 'Delete', delete: 'Delete', backspace: 'Backspace', enter: 'Enter', return: 'Enter', tab: 'Tab', space: ' ', left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown', arrowleft: 'ArrowLeft', arrowright: 'ArrowRight', arrowup: 'ArrowUp', arrowdown: 'ArrowDown', home: 'Home', end: 'End', pageup: 'PageUp', pagedown: 'PageDown', insert: 'Insert' };
  const parts = t.replace(/\+\s*\+$/, '+=').split('+').map(x => x.trim()), k = parts.pop(), mods = parts.map(x => M[x.toLowerCase()]); if (!k || mods.includes(undefined)) return null;
  const key = k.length === 1 ? k.toUpperCase() : /^f([1-9]|1[0-2])$/i.test(k) ? k.toUpperCase() : N[k.toLowerCase()]; if (!key) return null;
  return [...['Mod', 'Alt', 'Shift'].filter(m => mods.includes(m)), key].join('+');
}
function keyProblem(k, c) {   // why this key can't be used for this command, or ''
  if (/^(Mod\+(Shift\+)?[WTN]|Mod\+Q|Alt\+F4|F11|F12)$/.test(k) || (isMac && /^Mod\+[HM]$/.test(k))) return 'the browser keeps it for itself';
  if (/^(Escape| |(Shift\+)?Arrow.*)$/.test(k) || (/^(Shift\+)?Tab$/.test(k) && c.ctx !== 'edit')) return 'the canvas needs it';
  if (c.ctx === 'edit' && !/^(Mod|Alt)\+|^F\d|^(Shift\+)?Tab$/.test(k)) return 'it would stop you typing that character';
  const f = CMDS.find(o => o.fixed && sameMode(o, c) && o.all.includes(k)); return f ? `it is always “${f.label}”` : '';
}
function applyKeys() {   // returns what had to be skipped
  const src = keySource(), bad = [], mine = [];
  CMDS.forEach(c => { c.keys = [...(src.preset === 'all' || c.fixed ? c.all : SIMPLE[c.id] || [])]; c.own = false; });
  Object.entries(src.keys || {}).forEach(([id, v]) => {
    const c = Object.hasOwn(CMD, id) ? CMD[id] : null; if (!c || c.fixed) { bad.push(c ? `“${id}” can’t be changed` : `no action is called “${id}”`); return; }
    const want = (Array.isArray(v) ? v : [v]).filter(Boolean), good = [];
    want.forEach(t => { const k = normKey(t), why = k ? keyProblem(k, c) : 'it isn’t a key', taken = k && mine.find(o => sameMode(o, c) && o.keys.includes(k)); if (why || taken) bad.push(`${t} for “${id}”: ${why || `already used for “${taken.id}”`}`); else good.push(k); });
    if (want.length && !good.length) return; c.keys = good; c.own = true; mine.push(c);
  });
  mine.forEach(c => CMDS.forEach(o => { if (!o.own && sameMode(o, c)) o.keys = o.keys.filter(k => !c.keys.includes(k)); }));   // your key beats a built-in one
  refreshHints(); return bad;
}
function refreshHints() {
  document.querySelectorAll('[data-cmd]').forEach(b => { const c = CMD[b.dataset.cmd], k = keysOf(c.id); b.title = c.label + (k ? ' (' + k + ')' : ''); });
  [['sidebar-btn', 'Outline'], ['sidebar-close', 'Close']].forEach(([id, label]) => { const k = keysOf('outline'); $(id).title = label + (k ? ' (' + k + ')' : ''); $(id).setAttribute('aria-label', label); });
  document.querySelectorAll('.modhint').forEach(e => { e.textContent = keysOf('palette'); });
}
let keyFileAt = 0, keyFileBad = '';
async function loadKeyFile(st = storage) {
  let file = null, bad = '', at = 0;
  try { const f = await (await st.dir.getFileHandle('keys.json')).getFile(); at = f.lastModified; const d = JSON.parse(await f.text()); if (!d || typeof d !== 'object' || Array.isArray(d) || (d.keys && (typeof d.keys !== 'object' || Array.isArray(d.keys)))) throw new Error('it should look like { "keys": { "note": "N" } }'); file = { ...d, preset: d.preset === 'all' ? 'all' : 'simple', keys: d.keys || {} }; }
  catch (e) { if (e.name !== 'NotFoundError') bad = e.message; }
  if (st !== storage) return; keyFile = file; keyFileBad = bad; keyFileAt = at; const skipped = applyKeys();
  if (bad) toast('keys.json can’t be read, so it is ignored: ' + bad, 7000); else if (file && skipped.length) toast('keys.json: skipped ' + skipped.slice(0, 3).join(' · ') + (skipped.length > 3 ? ` · and ${skipped.length - 3} more` : ''), 9000);
}
async function checkKeyFile() {   // picked up when you come back from editing it
  const st = storage; if (!st || recording) return; let at = 0; try { at = (await (await st.dir.getFileHandle('keys.json')).getFile()).lastModified; } catch (e) { if (e.name !== 'NotFoundError') return; }
  if (st === storage && at !== keyFileAt) { await loadKeyFile(st); if ($('sheet').classList.contains('visible')) openSheet(); }
}
window.addEventListener('focus', checkKeyFile);
async function writeKeyFile(src) {
  const doc = { _help: 'Your shortcuts for this workspace. preset: "simple" or "all". In keys, give an action one key, a list of keys, or "" for none. Mod means Cmd on a Mac and Ctrl elsewhere. The names of all actions are listed under _actions.',
    preset: src.preset, wheel: opt('wheel'), drag: opt('drag'), keys: src.keys, _actions: Object.fromEntries(CMDS.filter(c => !c.fixed && c.run).map(c => [c.id, c.label])) };
  const st = storage, fh = await st.dir.getFileHandle('keys.json', { create: true }), w = await fh.createWritable(); await w.write(JSON.stringify(doc, null, 2) + '\n'); await w.close();
  if (st !== storage) return; keyFile = doc; keyFileAt = (await fh.getFile()).lastModified;
}
async function changeKeys(edit) {   // edit the keys in force, wherever they live
  const src = keySource(), next = { ...src, keys: { ...src.keys } }; edit(next);
  if (keyFile) { try { Object.assign(keyFile, { wheel: next.wheel, drag: next.drag }); await writeKeyFile(next); } catch (e) { toast('Could not write keys.json: ' + e.message, 5000); } }
  else { setSetting('custom', next.keys); setSetting('keys', next.preset); }
  applyKeys();
}
const keysOf = (id) => (CMD[id].keys || []).length ? prettyKey(CMD[id].keys[0]) : '';
function runCmd(id) { const c = CMD[id]; if (!c || !c.run) return; if (c.need && !editable().length) { toast('Select something first', 1400); return; } c.run(); }
const isEditingField = () => { const a = document.activeElement; return !!a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)); };

let spaceDown = false, lastNudge = 0, noNativeMenu = 0, lastHit = '';   // lastHit: the key that started the command now running
window.addEventListener('keydown', (e) => {
  if (e.isComposing || $('modal-backdrop').classList.contains('visible')) return;
  if (tourOverlay.classList.contains('visible')) { if (e.key === 'Escape') endTour(); else if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); nextTourStep(); } else if (e.key === 'ArrowLeft') prevTourStep(); return; }
  if (e.key === 'Escape' && closeOverlays()) { e.preventDefault(); return; }
  if ($('palette').classList.contains('visible') || $('sheet').classList.contains('visible') || $('lightbox').classList.contains('visible') || appUI.style.display === 'none') return;
  const typing = !!Ed.id && (document.activeElement === Ed.root || document.activeElement === document.body);
  if (typing) {
    if (Popup.key(e)) { e.preventDefault(); return; }
    if (/^(Arrow|Home|End|Page)/.test(e.key)) navKeyAt = Date.now();
    if (matchKey(e, 'Mod+Shift+V')) { Ed.plainPaste = true; setTimeout(() => { Ed.plainPaste = false; }, 400); return; }
    if (matchKey(e, 'Backspace') && Ed.backspace()) { e.preventDefault(); return; }
    if ((e.key === 'd' || e.key === 'D') && (e.metaKey || e.ctrlKey)) { e.preventDefault(); return; }
  }
  const field = isEditingField() && !typing;
  if (!isMac && e.key === 'Alt') e.preventDefault();   // releasing Alt after an Alt+drag would jump to the browser's own menu
  if (!typing && !field && (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey))) {   // Menu key
    e.preventDefault(); noNativeMenu = Date.now() + 600; const i = selectedItems()[0], a = clearArea();
    if (i) { const r = itemElements.get(i.id).getBoundingClientRect(); itemMenu(clamp(r.left + 20, a.l, a.r), clamp(r.top + 20, a.t, a.b), i); } else canvasMenu((a.l + a.r) / 2, (a.t + a.b) / 2);
    const b = menuEl && menuEl.querySelector('button'); if (b) b.focus(); return;
  }
  if (menuEl && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); const b = [...menuEl.querySelectorAll('button.mi')], n = b.length, i = b.indexOf(document.activeElement); b[e.key === 'ArrowDown' ? (i + 1) % n : (i < 1 ? n : i) - 1].focus(); return; }
  if (menuEl && menuEl.contains(document.activeElement) && (e.key === 'Enter' || e.code === 'Space')) return;   // presses the focused entry
  for (const c of CMDS) {
    const ctx = c.ctx || 'canvas'; if (ctx === 'edit' ? !typing : ctx === 'canvas' ? (typing || field) : false) continue;
    const hit = (c.keys || []).find(k => matchKey(e, k)); if (!hit) continue;
    if (c.native) return;
    // while typing anywhere, only real shortcuts (with a modifier) may fire, and a text box keeps its own undo
    if (ctx === 'any' && (typing || field) && !hit.includes('Mod')) continue; if (field && (c.id === 'undo' || c.id === 'redo')) return;
    if (c.need && !editable().length) { if (['delete', 'edit'].includes(c.id)) return; e.preventDefault(); toast('Select something first', 1200); return; }
    if (e.repeat && !['undo', 'redo', 'zoomIn', 'zoomOut', 'indent', 'outdent', 'moveUp', 'moveDown'].includes(c.id)) { e.preventDefault(); return; }
    e.preventDefault(); lastHit = hit; c.run(); return;
  }
  if (typing || field) return;
  if (e.code === 'Space') { if (document.activeElement && document.activeElement.tagName === 'BUTTON') document.activeElement.blur(); e.preventDefault(); if (!spaceDown) { spaceDown = true; updateCursor(); } return; }
  if (e.key === 'Escape') { if (tool !== 'select') setTool('select'); else if (scaleMode) exitScaleMode(); else if (state.searchQuery) clearSearch(); else selectItem(null); return; }
  if (/^Arrow/.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) {
    e.preventDefault(); const s = e.shiftKey ? 10 : 1, dx = e.key === 'ArrowLeft' ? -s : e.key === 'ArrowRight' ? s : 0, dy = e.key === 'ArrowUp' ? -s : e.key === 'ArrowDown' ? s : 0;
    const items = withFrameContents(editable()).filter(notLocked()); if (!items.length) { panBy(-dx * (s > 1 ? 24 : 60), -dy * (s > 1 ? 24 : 60)); return; }
    if (Date.now() - lastNudge > 800) pushUndo(); lastNudge = Date.now(); items.forEach(i => { i.x += dx; i.y += dy; i.modifiedAt = Date.now(); }); placeItems(items); scheduleSave();
  }
});
window.addEventListener('keyup', (e) => { if (!isMac && e.key === 'Alt' && appUI.style.display !== 'none') e.preventDefault(); if (e.code === 'Space') { spaceDown = false; updateCursor(); } });
window.addEventListener('blur', () => { spaceDown = false; updateCursor(); if (itemClipboard) itemClipboard.imageOnly = false; });

/* ── Tools and pointer ── */
let tool = 'select', dragging = false;
const TOOL_HINTS = { frame: 'Drag to draw a frame. Esc to cancel.', arrow: 'Drag from one thing to another to connect them. Esc to cancel.', straight: 'Drag to draw a line. Shift keeps it straight. Esc to cancel.', pen: 'Draw freely. Esc when you are done.', eraser: 'Drag over shapes, pen strokes, lines and arrows to erase them. Esc when you are done.' };
function setTool(t) {
  if (t !== 'select' && t !== 'hand') Ed.finish();
  const same = tool === t; tool = t; updateCursor(); document.querySelectorAll('[data-tool]').forEach(b => b.classList.toggle('active', b.dataset.tool === t));
  if (!same && (TOOL_HINTS[t] || SHAPE_NAMES[t])) toast(TOOL_HINTS[t] || 'Drag to draw. Click for a standard size. Esc to cancel.', 2000);
}
function updateCursor() { viewport.classList.toggle('hand', spaceDown || tool === 'hand'); viewport.classList.toggle('draw', tool !== 'select' && tool !== 'hand'); }
function pointerWorld() { const el = document.elementFromPoint(mousePos.x, mousePos.y), a = clearArea(); return el && viewport.contains(el) ? screenToWorld(mousePos.x, mousePos.y) : screenToWorld((a.l + a.r) / 2 - 160, (a.t + a.b) / 2 - 60); }
// Follow a drag to its end. onMove gets the latest event; while `edge` is set, dragging against the window edge pans the view.
function track(e, { onMove, onEnd, edge = false }) {
  let last = e, moved = false, raf = null; dragging = true;
  const move = (ev) => { if (ev.pointerId !== e.pointerId) return; last = ev; if (!moved && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 4) return; moved = true; onMove(ev); };
  const tick = () => { if (moved) { const M = 28, S = 11, dx = last.clientX < M ? S : last.clientX > innerWidth - M ? -S : 0, dy = last.clientY < M ? S : last.clientY > innerHeight - M ? -S : 0; if (dx || dy) { panBy(dx, dy); onMove(last); } } raf = requestAnimationFrame(tick); };
  const end = (ev) => { if (ev.pointerId !== e.pointerId) return; cancelAnimationFrame(raf); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end); dragging = false; onEnd(ev, moved); };
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end); if (edge) raf = requestAnimationFrame(tick);
}
function startPan(e, onClick) {
  cancelAnimationFrame(viewAnim); let x = e.clientX, y = e.clientY; viewport.classList.add('panning');
  track(e, { onMove: ev => { panBy(ev.clientX - x, ev.clientY - y); x = ev.clientX; y = ev.clientY; }, onEnd: (ev, moved) => { viewport.classList.remove('panning'); if (!moved && onClick) onClick(ev); } });
}
viewport.addEventListener('pointerdown', (e) => {
  closeMenu(); if (dragging || (e.pointerType === 'touch' && fingers.size > 1)) return;
  const itemEl = e.target.closest('.item'), item = itemEl && byId(itemEl.dataset.id), right = e.button === 2 || (e.button === 0 && e.ctrlKey && isMac);
  const inText = item && item.id === Ed.id && e.target.closest('.text-content');
  if (e.button === 1 || (e.button === 0 && !right && !inText && (spaceDown || tool === 'hand')) || (e.pointerType === 'touch' && !item && (tool === 'select' || tool === 'hand'))) { e.preventDefault(); startPan(e, () => { if (e.pointerType === 'touch') { Ed.finish(); selectItem(null); } }); return; }
  if (right) {
    if (!inText) { noNativeMenu = Infinity; window.addEventListener('pointerup', () => { noNativeMenu = Date.now() + 600; }, { once: true }); }
    startPan(e, ev => { if (inText) return; Ed.finish(); if (item) { if (!item.locked && !state.selectedIds.has(item.id)) selectItem(item.id); itemMenu(ev.clientX, ev.clientY, item); } else canvasMenu(ev.clientX, ev.clientY); }); return; }
  if (e.button !== 0) return;
  if (e.target.closest('[contenteditable="true"].frame-title, [contenteditable].shape-text')) return;
  if (e.target.classList.contains('handle')) { startResize(e, item, e.target.dataset.dir); return; }
  if (e.target.closest('.note-grip')) { startMove(e, [item], item); return; }
  if (onScrollbar(e)) { if (Ed.id !== item.id) { Ed.finish(); selectItem(item.id); } return; }   // let the browser drag it
  if (inText) { const line = e.target.closest('.cb-line'); if (line && onCheckbox(e, line)) { e.preventDefault(); Ed.toggleCheck(line); } return; }
  if (Ed.id) Ed.finish(); else if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  if (tool === 'frame') { drawFrame(e); return; }
  if (tool !== 'select') { startDrawTool(e); return; }
  const bg = !item || item.locked;
  if (bg) { if (opt('drag') === 'pan' && !e.shiftKey) startPan(e, () => selectItem(null)); else marquee(e); return; }
  if (e.target.closest('.note-badge')) { const n = byId(item.noteItemId); if (n) { selectItem(n.id); Ed.start(n.id); } return; }
  const line = e.target.closest('.cb-line'); if (line && onCheckbox(e, line)) { toggleTodo(item, [...itemEl.querySelectorAll('.cb-line')].indexOf(line)); return; }
  const was = state.selectedIds.has(item.id), multi = e.shiftKey || e.metaKey || (e.ctrlKey && !isMac);
  if (!was) selectItem(item.id, multi);
  startMove(e, editable(), item, () => { if (multi && was) selectItem(item.id, true); else if (!multi && state.selectedIds.size > 1) selectItem(item.id); });
});
// Keep the caret while using handles, the grip and the toolbar
document.addEventListener('mousedown', (e) => { if (e.target.closest && (e.target.closest('.handles,.note-grip') || (e.target.closest('#context-toolbar,#zoom-indicator') && !e.target.closest('input,select')) || (Ed.id && (e.button === 1 || e.button === 2) && !e.target.closest('.editing .text-content') && viewport.contains(e.target)))) e.preventDefault(); });
// Windows sends contextmenu after the button is released, when our own menu or the toolbar may be under the pointer
document.addEventListener('contextmenu', (e) => { if (Date.now() < noNativeMenu || (menuEl && menuEl.contains(e.target))) e.preventDefault(); });
// Side buttons go back/forward between places in the app instead of leaving it. Middle click must not paste (Linux) or auto-scroll (Windows).
const sideButton = (e) => (e.button === 3 || e.button === 4) && appUI.style.display !== 'none';
document.addEventListener('mousedown', (e) => { if (sideButton(e) || (e.button === 1 && viewport.contains(e.target))) e.preventDefault(); });
document.addEventListener('mouseup', (e) => { if (sideButton(e)) { e.preventDefault(); runCmd(e.button === 3 ? 'goBack' : 'goFwd'); } else if (e.button === 1 && viewport.contains(e.target)) e.preventDefault(); });
viewport.addEventListener('auxclick', (e) => { if (e.button === 1) e.preventDefault(); });
viewport.addEventListener('contextmenu', (e) => { if (!(Ed.id && e.target.closest('.editing .text-content'))) e.preventDefault(); });
function onScrollbar(e) { const t = e.target; if (!t.classList.contains('text-content')) return false; const r = t.getBoundingClientRect(); return t.scrollHeight > t.clientHeight && (e.clientX - r.left) / state.zoom >= t.clientWidth; }
function onCheckbox(e, line) { const r = line.getBoundingClientRect(); return (e.clientX - r.left) / state.zoom < 21; }
function marquee(e) {
  const box = $('lasso'), w0 = screenToWorld(e.clientX, e.clientY), keep = e.shiftKey || e.metaKey || e.ctrlKey, base = keep ? new Set(state.selectedIds) : new Set(), rects = state.items.filter(notLocked()); box.className = '';
  track(e, { edge: true, onMove: ev => {
    const w1 = screenToWorld(ev.clientX, ev.clientY), r = { l: Math.min(w0.x, w1.x), t: Math.min(w0.y, w1.y), r: Math.max(w0.x, w1.x), b: Math.max(w0.y, w1.y) };
    Object.assign(box.style, { display: 'block', left: r.l * state.zoom + state.pan.x + 'px', top: r.t * state.zoom + state.pan.y + 'px', width: (r.r - r.l) * state.zoom + 'px', height: (r.b - r.t) * state.zoom + 'px' });
    state.selectedIds = new Set(base);   // frames need to be fully enclosed, everything else just touched
    rects.forEach(i => { const full = i.x >= r.l && i.y >= r.t && i.x + i.width <= r.r && i.y + i.height <= r.b, hit = i.x < r.r && i.x + i.width > r.l && i.y < r.b && i.y + i.height > r.t; if (i.type === 'frame' ? full : hit) state.selectedIds.add(i.id); });
    updateSelectionVisuals();
  }, onEnd: (ev, moved) => { box.style.display = 'none'; if (!moved && !keep) selectItem(null); updateContextToolbar(); } });
}
function drawFrame(e) {
  const box = $('lasso'), a = screenToWorld(e.clientX, e.clientY); let b = a; box.className = 'frame';
  track(e, { onMove: ev => { b = screenToWorld(ev.clientX, ev.clientY); Object.assign(box.style, { display: 'block', left: Math.min(e.clientX, ev.clientX) + 'px', top: Math.min(e.clientY, ev.clientY) + 'px', width: Math.abs(ev.clientX - e.clientX) + 'px', height: Math.abs(ev.clientY - e.clientY) + 'px' }); },
    onEnd: (ev, moved) => { box.style.display = 'none'; setTool('select'); addFrame(moved ? { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.max(60, Math.abs(a.x - b.x)), height: Math.max(60, Math.abs(a.y - b.y)) } : { x: a.x, y: a.y, width: 480, height: 320 }); } });
}
function addFrame(rect, title) {
  pushUndo(); const f = { id: uid(), type: 'frame', ...rect, bgColor: 'cream', title: title || '', tags: [], createdAt: Date.now(), modifiedAt: Date.now() };
  state.items.unshift(f); selectItem(f.id); renderAll(); scheduleSave(); if (!title) renameFrame(f.id);
}
function frameSelection() { const s = editable(); if (!s.length) return; const b = bounds(s), p = 28; addFrame({ x: b.l - p, y: b.t - p, width: b.r - b.l + p * 2, height: b.b - b.t + p * 2 + 10 }); }
function renameFrame(id) {
  const item = byId(id), t = itemElements.get(id).querySelector('.frame-title'); t.contentEditable = 'true'; t.textContent = item.title || ''; t.classList.remove('untitled'); t.focus(); getSelection().selectAllChildren(t);
  const done = (save) => { t.onblur = t.onkeydown = null; t.contentEditable = 'false'; const v = t.textContent.trim(); if (save && byId(id) && v !== (item.title || '')) { pushUndo(); item.title = v; item.modifiedAt = Date.now(); scheduleSave(); } t.blur(); renderAll(); };
  t.onblur = () => done(true); t.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); done(true); } if (e.key === 'Escape') { e.preventDefault(); done(false); } };
}
function showGuide(o, world_) { const g = el_('div', 'snap-guide ' + o); if (o === 'vertical') g.style.left = world_ * state.zoom + state.pan.x + 'px'; else g.style.top = world_ * state.zoom + state.pan.y + 'px'; viewport.appendChild(g); }
const clearGuides = () => viewport.querySelectorAll('.snap-guide').forEach(g => g.remove());
function startMove(e, picked, lead, onClick) {
  const w0 = screenToWorld(e.clientX, e.clientY); let before = null, items = null, start = null, others = null;
  const begin = () => {
    before = Ed.id ? null : snapshot();
    if (e.altKey && !Ed.id) { const c = cloneItems(withFrameContents(picked)); state.items.push(...c.items); lead = byId(c.map.get(lead.id)); state.selectedIds = new Set(picked.map(p => c.map.get(p.id))); renderAll(); items = c.items; }
    else items = (e.metaKey || e.ctrlKey ? picked : withFrameContents(picked)).filter(notLocked());
    items.forEach(i => { if (i.type === 'line') ['fromId', 'toId'].forEach(k => { if (i[k] && !items.some(x => x.id === i[k])) delete i[k]; }); });   // pulled away from what it was joined to
    start = new Map(items.map(i => [i.id, { x: i.x, y: i.y }])); others = state.items.filter(i => !start.has(i.id) && itemElements.get(i.id).style.display !== 'none');
  };
  track(e, { edge: true, onMove: ev => {
    if (!items) begin(); const w = screenToWorld(ev.clientX, ev.clientY); let dx = w.x - w0.x, dy = w.y - w0.y; clearGuides(); if (!start.get(lead.id)) return;
    if (ev.shiftKey) Math.abs(dx) > Math.abs(dy) ? dy = 0 : dx = 0;
    if (!ev.metaKey && !ev.ctrlKey) {   // snap edges and centres to neighbours; hold Cmd/Ctrl to switch off
      const s = start.get(lead.id), T = 6 / state.zoom, X = [0, lead.width / 2, lead.width], Y = [0, lead.height / 2, lead.height]; let bx = null, by = null;
      others.forEach(o => { [o.x, o.x + o.width / 2, o.x + o.width].forEach(v => X.forEach(k => { const d = v - (s.x + dx + k); if (Math.abs(d) < T && (!bx || Math.abs(d) < Math.abs(bx.d))) bx = { d, v }; })); [o.y, o.y + o.height / 2, o.y + o.height].forEach(v => Y.forEach(k => { const d = v - (s.y + dy + k); if (Math.abs(d) < T && (!by || Math.abs(d) < Math.abs(by.d))) by = { d, v }; })); });
      if (bx) { dx += bx.d; showGuide('vertical', bx.v); } if (by) { dy += by.d; showGuide('horizontal', by.v); }
    }
    items.forEach(i => { const s = start.get(i.id); i.x = s.x + dx; i.y = s.y + dy; }); placeItems(items);
  }, onEnd: (ev, moved) => { clearGuides(); if (!moved) { if (onClick) onClick(); return; } if (before) pushUndo(before); items.forEach(i => { i.modifiedAt = Date.now(); }); renderAll(); scheduleSave(); } });
}
function startResize(e, item, dir) {
  if (item.type === 'line') { dragLineEnd(e, item, dir); return; }
  const before = Ed.id ? null : snapshot(), o = { x: item.x, y: item.y, w: item.width, h: item.height }, w0 = screenToWorld(e.clientX, e.clientY), corner = dir.length === 2;
  const inside = item.type === 'frame' ? frameContents(item).map(i => ({ i, x: i.x, y: i.y, w: i.width, h: i.height })) : [];
  track(e, { onMove: ev => {
    const w = screenToWorld(ev.clientX, ev.clientY), dx = w.x - w0.x, dy = w.y - w0.y, minW = item.type === 'text' ? 120 : item.type === 'draw' ? 4 : 40, minH = item.type === 'text' ? 44 : item.type === 'draw' ? 4 : 30;
    let W = dir.includes('e') ? o.w + dx : dir.includes('w') ? o.w - dx : o.w, H = dir.includes('s') ? o.h + dy : dir.includes('n') ? o.h - dy : o.h;
    if (item.type === 'image' && corner && !ev.shiftKey) { const k = Math.max(W / o.w, H / o.h, minW / o.w); W = o.w * k; H = o.h * k; }
    W = Math.max(minW, W); H = Math.max(minH, H); item.width = W; 
    if (item.type === 'text') { item.autoSize = false; delete item.layout; if (/[ns]/.test(dir) && !(item.cols > 1)) { item.manualH = true; item.height = H; } const el = itemElements.get(item.id); el.style.width = W + 'px'; if (!item.manualH) Ed.id === item.id ? Ed.fit() : fitNote(item); } else item.height = H;
    if (dir.includes('w')) item.x = o.x + o.w - item.width; if (dir.includes('n')) item.y = o.y + o.h - item.height;
    const sx = item.width / o.w, sy = item.height / o.h; inside.forEach(s => { const z = ev.altKey; s.i.x = z ? item.x + (s.x - o.x) * sx : s.x; s.i.y = z ? item.y + (s.y - o.y) * sy : s.y; s.i.width = z ? s.w * sx : s.w; s.i.height = z ? s.h * sy : s.h; });
    placeItems([item, ...inside.map(s => s.i)]);
  }, onEnd: (ev, moved) => { if (!moved) return; item.modifiedAt = Date.now(); if (before) pushUndo(before); renderAll(); scheduleSave(); } });
}
viewport.addEventListener('dblclick', (e) => {
  if (tool !== 'select' || spaceDown || onScrollbar(e) || e.target.closest('[contenteditable].shape-text')) return; const el = e.target.closest('.item'), item = el && byId(el.dataset.id);
  if (item && item.id === Ed.id && !e.target.classList.contains('handle')) return;      // normal word selection
  if (e.target.classList.contains('handle')) { if (item.type === 'text') { if (!Ed.id) pushUndo(); bestFit(item, el); renderAll(); scheduleSave(); } return; }
  if (item && !item.locked) {
    if (item.type === 'frame' && !e.target.closest('.frame-title')) { const w = screenToWorld(e.clientX, e.clientY); addText(w.x, w.y); return; }
    if (e.target.closest('.cb-line') && onCheckbox(e, e.target.closest('.cb-line'))) return;
    if (item.type === 'text') Ed.start(item.id, { point: { x: e.clientX, y: e.clientY } }); else openItem(item); return; }
  if (!item) { const w = screenToWorld(e.clientX, e.clientY); addText(w.x, w.y); }
});
// Double-click or Enter on an item
function openItem(item, viaKey = false) {
  if (item.type === 'shape') { editShapeText(item.id); return; } if (isInk(item)) return;
  if (item.type === 'text') Ed.start(item.id); else if (item.type === 'frame') renameFrame(item.id); else if (item.type === 'file') openFileItem(item); else if (item.type === 'canvaslink') followCanvasLink(item);
  else if (viaKey) imageNote(item); else openMarks(item);
}
function imageNote(img) { const n = byId(img.noteItemId); if (n) { flyTo(n); Ed.start(n.id); } else addText(img.x + img.width + 28, img.y, { linkedImageId: img.id }); }
viewport.addEventListener('click', (e) => {
  const who = e.target.closest('.mention'); if (who && !who.closest('.editing') && !lastDragMoved(e)) { showFollowUps(who.textContent.slice(1).toLowerCase()); return; }
  const a = e.target.closest('a[href]'); if (!a) return; const editing = a.closest('.editing'); e.preventDefault(); if (editing && !(e.metaKey || e.ctrlKey)) return; if (!editing && (e.shiftKey || lastDragMoved(e))) return;
  if (a.protocol === 'file:' && location.protocol !== 'file:') { navigator.clipboard.writeText(decodeURIComponent(a.pathname)); toast('Browsers can’t open local paths. The path was copied instead.'); return; }
  window.open(a.href, '_blank', 'noopener');
});
let downAt = null; viewport.addEventListener('pointerdown', (e) => { downAt = { x: e.clientX, y: e.clientY }; }, true);
/* Touch: two fingers move and zoom the canvas, whatever tool is picked. Whatever the first finger had started is called off and taken back. */
const fingers = new Map(); let pinch = null, callingOff = false;
const pinchNow = () => { const [a, b] = [...fingers.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) }; };
viewport.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'touch') return; fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (fingers.size < 2) return;
  e.stopPropagation(); e.preventDefault(); if (fingers.size > 2 || Ed.id) return;
  const n = undoStack.length; callingOff = true;
  try { for (const [id, f] of fingers) if (id !== e.pointerId) window.dispatchEvent(new PointerEvent('pointercancel', { pointerId: id, pointerType: 'touch', clientX: f.x, clientY: f.y })); } finally { callingOff = false; }
  if (undoStack.length > n) { performUndo(); redoStack.pop(); }
  cancelAnimationFrame(viewAnim); const c = pinchNow(); pinch = { d: c.d, zoom: state.zoom, w: screenToWorld(c.x, c.y) };
}, true);
window.addEventListener('pointermove', (e) => {
  const f = fingers.get(e.pointerId); if (!f) return; f.x = e.clientX; f.y = e.clientY; if (!pinch || fingers.size !== 2) return;
  const c = pinchNow(); state.zoom = clamp(pinch.zoom * c.d / pinch.d, 0.1, 5); state.pan.x = c.x - pinch.w.x * state.zoom; state.pan.y = c.y - pinch.w.y * state.zoom; applyTransform(); scheduleViewSave();
}, true);
['pointerup', 'pointercancel'].forEach(t => window.addEventListener(t, (e) => { if (!callingOff && fingers.delete(e.pointerId) && fingers.size < 2) pinch = null; }, true));
const lastDragMoved = (e) => !!downAt && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 4;

/* Wheel: two fingers / wheel pans, pinch or Cmd/Ctrl+wheel zooms. Works the same while writing. */
let wheelAt = -1e9, wheelOn = null;
viewport.addEventListener('wheel', (e) => {
  e.preventDefault(); const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1; let dx = e.deltaX * unit, dy = e.deltaY * unit;
  if (e.ctrlKey || e.metaKey) { zoomAt(e.clientX, e.clientY, state.zoom * Math.exp(Math.abs(dy) >= 60 ? -Math.sign(dy) * 0.18 : -clamp(dy, -30, 30) * 0.01)); return; }   // one mouse notch = 20%
  if (e.shiftKey && !dx) { dx = dy; dy = 0; }
  // A clipped note under the pointer scrolls first. One continuous scroll stays with whatever it started on.
  const tc = e.target.closest('.text-content'), it = tc && byId(tc.closest('.item').dataset.id), going = e.timeStamp - wheelAt < 160; wheelAt = e.timeStamp; if (!going) wheelOn = null;
  if (tc && it && it.id !== Ed.id && !it.collapsed && Math.abs(dy) > Math.abs(dx) && tc.scrollHeight > tc.clientHeight + 1 && (!going || wheelOn === it.id || e.altKey)) {
    const room = dy > 0 ? tc.scrollTop + tc.clientHeight < tc.scrollHeight - 1 : tc.scrollTop > 0;
    if (room || wheelOn === it.id) { wheelOn = it.id; tc.scrollTop += dy; return; }
  }
  if (opt('wheel') === 'zoom' && !Ed.id) { zoomAt(e.clientX, e.clientY, state.zoom * Math.exp(-clamp(dy, -120, 120) * 0.0015)); return; }
  panBy(-dx, -dy);
}, { passive: false });
window.addEventListener('wheel', (e) => { if (e.ctrlKey || e.metaKey) e.preventDefault(); }, { passive: false });   // never zoom the page itself

/* ── Item operations ── */
function cloneItems(items) {
  const map = new Map(items.map(i => [i.id, uid()]));
  const out = items.map(i => { const c = clone(i); c.id = map.get(i.id); c.createdAt = c.modifiedAt = Date.now(); ['noteItemId', 'linkedImageId', 'fromId', 'toId'].forEach(k => { if (c[k]) { if (map.has(c[k])) c[k] = map.get(c[k]); else delete c[k]; } }); return c; });
  return { items: out, map };
}
function duplicateItems(picked) {
  if (!picked.length) return; pushUndo(); const c = cloneItems(withFrameContents(picked)), b = bounds(picked); c.items.forEach(i => { i.x += b.r - b.l + 20; });
  state.items.push(...c.items); state.selectedIds = new Set(picked.map(p => c.map.get(p.id))); renderAll(); scheduleSave();
}
function deleteItems(items, quiet) {
  if (!items.length) return; pushUndo(); const gone = new Set(items.map(i => i.id));
  state.items = state.items.filter(i => !gone.has(i.id)); state.items.forEach(i => { if (gone.has(i.noteItemId)) delete i.noteItemId; if (gone.has(i.linkedImageId)) delete i.linkedImageId; if (gone.has(i.fromId)) delete i.fromId; if (gone.has(i.toId)) delete i.toId; });
  state.selectedIds.clear(); renderAll(); scheduleSave(); if (!quiet) toast(`Deleted ${items.length === 1 ? '1 item' : items.length + ' items'} · ${prettyKey('Mod+Z')} to undo`);
}
function restack(front) { const s = new Set(editable()), a = state.items.filter(i => s.has(i)), r = state.items.filter(i => !s.has(i)); pushUndo(); state.items = front ? [...r, ...a] : [...a, ...r]; renderAll(); scheduleSave(); }
function setLocked(items, v) { if (!items.length) { toast(v ? 'Nothing to lock' : 'Nothing is locked', 1400); return; } pushUndo(); items.forEach(i => { i.locked = v; }); if (v) state.selectedIds.clear(); renderAll(); scheduleSave(); toast(v ? 'Locked. Right-click to unlock.' : 'Unlocked', 1600); }
function toggleTag(tag) {
  const s = editable(), has = (i) => (i.tags || []).some(t => t.toLowerCase() === tag), on = !s.every(has); pushUndo();
  s.forEach(i => { i.tags = (i.tags || []).filter(t => t.toLowerCase() !== tag); if (on) i.tags.push(tag); i.modifiedAt = Date.now(); }); renderAll(); scheduleSave(); toast((on ? 'Added' : 'Removed') + ' tag: ' + tag, 1200);
}
async function setDue() {
  const s = editable(), v = await dialog({ title: 'Due date', message: 'today, tomorrow, fri, +3d, 12/25 or 2026-12-25. Leave empty to remove.', input: itemDue(s[0]) || '', placeholder: 'tomorrow', buttons: [{ label: 'Cancel', value: null }, { label: 'Set', value: true, primary: true }] });
  if (v === null) return; const d = v && parseDue(v); if (v && !d) { toast('Didn’t understand “' + v + '” as a date'); return; }
  pushUndo(); s.forEach(i => { i.tags = (i.tags || []).filter(t => !/^due:/i.test(t)); if (d) i.tags.push('due:' + d); i.modifiedAt = Date.now(); }); renderAll(); scheduleSave(); toast(d ? 'Due ' + dueLabel(d) : 'Due date removed', 1500);
}
function arrange(items, how) {
  const m = items.filter(notLocked()); if (m.length < 2) return; pushUndo(); const b = bounds(m), gap = 20, at = new Map(m.map(i => [i.id, { x: i.x, y: i.y }])), kids = new Map(m.filter(i => i.type === 'frame').map(f => [f.id, frameContents(f).filter(c => !m.includes(c))]));
  if (how === 'grid') { const n = Math.ceil(Math.sqrt(m.length)), cw = Math.max(...m.map(i => i.width)) + gap; m.sort((p, q) => p.y - q.y || p.x - q.x); let y = b.t; for (let k = 0; k < m.length; k += n) { const row = m.slice(k, k + n); row.forEach((i, c) => { i.x = b.l + c * cw; i.y = y; }); y += Math.max(...row.map(i => i.height)) + gap; } }
  else if (how === 'row') { m.sort((p, q) => p.x - q.x); let x = b.l; m.forEach(i => { i.x = x; i.y = b.t; x += i.width + gap; }); }
  else if (how === 'column') { m.sort((p, q) => p.y - q.y); let y = b.t; m.forEach(i => { i.x = b.l; i.y = y; y += i.height + gap; }); }
  else m.forEach(i => { if (how === 'left') i.x = b.l; if (how === 'right') i.x = b.r - i.width; if (how === 'center') i.x = (b.l + b.r - i.width) / 2; if (how === 'top') i.y = b.t; });
  m.forEach(i => { const o = at.get(i.id); (kids.get(i.id) || []).forEach(c => { c.x += i.x - o.x; c.y += i.y - o.y; }); i.modifiedAt = Date.now(); }); renderAll(); scheduleSave();
}
async function exportMarkdown(items) {
  const list = (items && items.length ? items : state.items).filter(i => i.type === 'text' && (i.content || '').trim()), frames = state.items.filter(i => i.type === 'frame'), done = new Set(); let md = '# ' + storage.dir.name + '\n'; const pos = (a, b) => a.y - b.y || a.x - b.x;
  const add = (i) => { done.add(i); const t = (i.tags || []).filter(x => !(i.inlineTags || []).includes(x)); md += '\n' + itemMarkdown(i) + '\n' + (t.length ? '\n' + t.map(x => '`#' + x + '`').join(' ') + '\n' : '') + '\n---\n'; };
  frames.sort(pos).forEach(f => { const c = list.filter(i => !done.has(i) && encloses(f, i)); if (c.length) { md += '\n## ' + (f.title || 'Frame') + '\n'; c.sort(pos).forEach(add); } }); list.filter(i => !done.has(i)).sort(pos).forEach(add);
  const a = el_('a'); a.href = URL.createObjectURL(new Blob([md], { type: 'text/markdown' })); a.download = storage.dir.name + '.md'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast('Exported ' + list.length + ' notes');
}

/* ── Cut / copy / paste for canvas items ── */
let itemClipboard = null;
function onCopy(e, cut) {
  if (Ed.id || isEditingField() || dialogClose || !appUI.offsetWidth) return; if (getSelection().toString()) return;
  const picked = editable(); if (!picked.length) return; e.preventDefault();
  const all = withFrameContents(picked), notes = all.filter(i => i.type === 'text'), text = notes.length ? notes.map(itemMarkdown).join('\n\n') : all.map(i => i.title || i.originalName || i.targetItemPreview || '').filter(Boolean).join('\n');
  itemClipboard = { id: uid(), storage, dir: storage.dir, items: clone(all), imageOnly: false, uses: cut ? 0 : 1 };
  e.clipboardData.setData('text/plain', text || ' '); e.clipboardData.setData('text/html', `<div data-akash="${itemClipboard.id}">${notes.map(i => itemDom(i).innerHTML).join('<br>')}</div>`);
  if (all.length === 1 && all[0].type === 'image') {   // also put the picture itself on the system clipboard for other apps
    const img = itemElements.get(all[0].id).querySelector('img'); if (img.naturalWidth) { const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext('2d').drawImage(img, 0, 0); itemClipboard.imageOnly = true; navigator.clipboard.write([new ClipboardItem({ 'image/png': new Promise(r => c.toBlob(r, 'image/png')) })]).catch(() => { if (itemClipboard) itemClipboard.imageOnly = false; }); }
  }
  if (cut) deleteItems(picked.length === all.length ? all : withFrameContents(picked), true); toast((cut ? 'Cut ' : 'Copied ') + (all.length === 1 ? '1 item' : all.length + ' items'), 1100);
}
document.addEventListener('copy', e => onCopy(e, false)); document.addEventListener('cut', e => onCopy(e, true));
async function pasteItems(clip, at) {
  const { items } = cloneItems(clip.items), b = bounds(items);
  if (clip.storage !== storage) for (const i of items) if (i.file) {   // another workspace: bring the files along
    const folder = i.type === 'image' ? 'images' : 'files', name = (i.type === 'image' ? 'img-' : 'doc-') + uid() + '.' + i.file.split('.').pop();
    try { const f = await new FolderStorage(clip.dir).readFrom(folder, i.file); if (i.type === 'image') await storage.writeImage(name, f); else await storage.writeTo(folder, name, f); i.file = name; } catch (e) { toast('Could not copy “' + (i.originalName || i.file) + '”'); }
  }
  pushUndo(); items.forEach(i => { i.x += at.x - b.l; i.y += at.y - b.t; i.locked = false; }); state.items.push(...items); state.selectedIds = new Set(items.map(i => i.id)); renderAll(); scheduleSave();
}
window.addEventListener('paste', async (e) => {
  if (Ed.id || isEditingField() || dialogClose || !storage || appUI.style.display === 'none') return; e.preventDefault();
  const at = pointerWorld(), cd = e.clipboardData, html = cd.getData('text/html'), text = cd.getData('text/plain'), files = [...cd.files], mark = html.match(/data-akash="(\w+)"/);
  if (itemClipboard && ((mark && mark[1] === itemClipboard.id) || (files.length && itemClipboard.imageOnly))) { await pasteItems(itemClipboard, at); return; }
  if (files.length && !(text && html && /<(p|table|li|span)/i.test(html))) { await addFiles(files, at.x, at.y); return; }
  if (!text.trim() && !html.trim()) return;
  pushUndo(); const dom = fragment(html.trim() ? cleanPastedHtml(html) : looksLikeMarkdown(text) ? markdownToHtml(text) : renderMarkdown(text.replace(/\r\n?/g, '\n'))); dom.innerHTML = linkifyHtml(dom.innerHTML); normalizeNote(dom);
  const item = { id: uid(), type: 'text', x: at.x, y: at.y, width: 160, height: 44, autoSize: true, tags: [], createdAt: Date.now() }; setNoteHtml(item, dom); syncInlineTags(item, dom); state.items.push(item); state.selectedIds = new Set([item.id]); renderAll(); bestFit(item); renderAll(); showWhole([item]); if (item.layout) { if (item.manualH) toast('Long text: scroll over the note to read on'); } scheduleSave();
});

/* ── Images and files ── */
function docIcon(name) { const x = (name || '').split('.').pop().toLowerCase(); return x === 'pdf' ? '📕' : /^docx?$/.test(x) ? '📘' : x === 'md' ? '📓' : '📄'; }
/* Pictures are stored smaller than they arrive, without holding up the paste: the browser packs them off the main thread.
   PNG (every screenshot) becomes WebP: 'exact' keeps every pixel, 'small' also allows a version that only looks the same, when that is smaller.
   JPEG, GIF, WebP and SVG are kept as they are; only a JPEG larger than PIC_MAX on a side is scaled down. */
const PIC_MAX = 4096, PIC_EXT = { 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/svg+xml': 'svg' };
async function slimImage(f) {
  const keep = { blob: f, ext: PIC_EXT[f.type] || 'png', w: 300, h: 200 }; let bmp;
  try { bmp = await createImageBitmap(f); } catch (e) { return keep; }
  keep.w = bmp.width; keep.h = bmp.height;
  try {
    const big = Math.max(bmp.width, bmp.height) > PIC_MAX, png = /^image\/(png|bmp)$/.test(f.type), jpg = f.type === 'image/jpeg';
    if (settings.pics === 'original' || !(png || (jpg && big)) || (f.size < 40000 && !big)) return keep;
    const k = Math.min(1, PIC_MAX / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const type = png ? 'image/webp' : 'image/jpeg', pack = (q) => new Promise(r => c.toBlob(r, type, q)); let blob = await pack(png ? 1 : 0.88);   // WebP at quality 1 is lossless in Chrome and Edge
    if (png && settings.pics === 'small') { const lossy = await pack(0.9); if (lossy && blob && lossy.size < blob.size) blob = lossy; }   // text packs best lossless, a photo does not: keep whichever is smaller
    if (!blob || blob.type !== type || blob.size > f.size * 0.9) return keep;   // a browser that can't write WebP hands back a PNG
    return { blob, ext: png ? 'webp' : 'jpg', w: c.width, h: c.height };
  } catch (e) { return keep; } finally { bmp.close(); }
}
async function fileHash(blob) { try { if (!crypto.subtle || blob.size > 6e7) return ''; return [...new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())).slice(0, 12)].map(b => b.toString(16).padStart(2, '0')).join(''); } catch (e) { return ''; } }
const fmtSize = (n) => n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(n ? 1 : 0, Math.round(n / 1024)) + ' KB';
/* Free up space: files in images/ and files/ that nothing uses any more are deleted, and PNG pictures are stored again as WebP.
   A file that a backup still names is left alone, so every backup can be restored whole; it can go once that backup has aged out. */
async function freeSpace() {
  if (!(storage instanceof FolderStorage)) { toast('Nothing is kept on disk here'); return; }
  await Ed.finish(); if (dirty && !await saveNow()) { toast('Save first: the latest changes could not be saved', 4000); return; }
  const st = storage, FILE = /"file"\s*:\s*"([^"\\]+)"/g, used = new Set(), backed = new Set(), scan = (text, into) => { if (typeof text === 'string') for (const m of text.matchAll(FILE)) into.add(m[1]); };
  const stacks = () => [undoStack, redoStack, ...syncBoard().flatMap(b => [b.undo || [], b.redo || []])];
  scan(JSON.stringify(syncBoard().map(b => b.items)), used); stacks().forEach(s => s.forEach(u => scan(u, used)));   // what undo could bring back counts as used
  try { for (const name of await st.listBackups()) scan(await (await st.readFrom('backups', name)).text(), backed); } catch (e) { toast('A backup could not be read, so nothing was removed: ' + e.message, 6000); return; }
  const all = []; for (const folder of ['images', 'files']) { try { for await (const [name, h] of (await st.dir.getDirectoryHandle(folder)).entries()) if (h.kind === 'file' && name[0] !== '.') all.push({ folder, name, size: (await h.getFile()).size }); } catch (e) {} }
  const sum = (l) => l.reduce((n, f) => n + f.size, 0), unused = all.filter(f => !used.has(f.name) && !backed.has(f.name)), kept = all.filter(f => !used.has(f.name) && backed.has(f.name));
  const shown = new Set(syncBoard().filter(b => !b.temp).flatMap(b => b.items).filter(i => i.type === 'image').map(i => i.file)), shrink = settings.pics === 'original' ? [] : all.filter(f => f.folder === 'images' && shown.has(f.name) && /\.(png|bmp)$/i.test(f.name) && f.size >= 100000);
  const total = `Pictures and files here take ${fmtSize(sum(all))}.`, later = kept.length ? ` ${kept.length === 1 ? '1 file' : kept.length + ' files'} (${fmtSize(sum(kept))}) no longer on the canvas ${kept.length === 1 ? 'is' : 'are'} still named in a backup, and can go once the backups are two weeks older.` : '';
  if (!unused.length && !shrink.length) { await dialog({ title: 'Nothing to free right now', message: total + ' All of it is in use.' + later, buttons: [{ label: 'OK', value: null, primary: true }] }); return; }
  const what = await dialog({ title: 'Free up space', message: total + (unused.length ? ` ${unused.length === 1 ? '1 file is' : unused.length + ' files are'} used by nothing any more, not even a backup (${fmtSize(sum(unused))}).` : '') + (shrink.length ? ` ${shrink.length === 1 ? '1 PNG picture' : shrink.length + ' PNG pictures'} (${fmtSize(sum(shrink))}) can be stored smaller as WebP${settings.pics === 'small' ? '' : ', without changing a pixel'}.` : '') + later,
    buttons: [{ label: 'Cancel', value: null }, ...(unused.length && shrink.length ? [{ label: 'Only delete unused', value: 'delete' }] : []), { label: unused.length && shrink.length ? 'Delete and shrink' : unused.length ? 'Delete unused' : 'Shrink pictures', value: shrink.length ? 'both' : 'delete', primary: true }] });
  if (!what || storage !== st) return; let freed = 0, saved = 0, waiting = 0; const drop = async (f) => { try { await (await st.dir.getDirectoryHandle(f.folder)).removeEntry(f.name); freed += f.size; return true; } catch (e) { return false; } };
  for (const f of unused) await drop(f); const deleted = freed;
  if (what === 'both') {
    const swapped = []; let n = 0;
    for (const f of shrink) {
      toast(`Shrinking pictures… ${++n} of ${shrink.length}`, 60000);
      try {
        const s = await slimImage(await st.readFrom('images', f.name)); if (storage !== st) return; if (s.ext === 'png') continue;
        const name = `img-${uid()}.${s.ext}`, url = URL.createObjectURL(s.blob); await st.writeTo('images', name, s.blob); st.urlCache.set(name, url); f.now = s.blob.size;
        syncBoard().forEach(b => b.items.forEach(i => { if (i.type === 'image' && i.file === f.name) { i.file = name; if (i.naturalWidth !== s.w) { i.naturalWidth = s.w; i.naturalHeight = s.h; } const el = b.id === boardId && itemElements.get(i.id); if (el) el.querySelector('img').src = url; } }));
        const from = JSON.stringify(f.name), to = JSON.stringify(name); stacks().forEach(s => s.forEach((u, k) => { if (typeof u === 'string' && u.includes(from)) s[k] = u.split('"file":' + from).join('"file":' + to); }));   // undo must not bring the old file name back
        swapped.push(f);
      } catch (e) { console.warn('Not shrunk:', f.name, e); }
    }
    if (swapped.length) { renderAll(); scheduleSave(); if (!await saveNow()) { toast('The smaller pictures are in place, but the canvas could not be saved, so the old files were kept.', 6000); return; } }
    for (const f of swapped) { if (backed.has(f.name)) waiting += f.size; else if (await drop(f)) saved += f.size - f.now; }   // the old file goes only when no backup needs it
  }
  toast([deleted && 'Deleted ' + fmtSize(deleted) + ' of unused files.', saved && 'Pictures now take ' + fmtSize(saved) + ' less.', waiting && `${fmtSize(waiting)} of old pictures is still named in backups: run this again in two weeks to remove it.`].filter(Boolean).join(' ') || 'Nothing could be made smaller.', 8000);
}
async function addFiles(files, x, y) {
  const target = storage, made = [];
  for (const f of files) {
    try {
      if (f.type.startsWith('image/')) {
        const hash = Share.holds() ? '' : await fileHash(f), twin = hash && allItems().find(i => i.type === 'image' && i.hash === hash && i.naturalWidth && target.getImageUrl(i.file)); let name, w, h;
        if (twin) { name = twin.file; w = twin.naturalWidth; h = twin.naturalHeight; }   // the same picture again: one file serves both
        else { const s = await slimImage(f); name = `img-${uid()}.${s.ext}`; w = s.w; h = s.h; await target.writeImage(name, s.blob); }
        const k = Math.min(1, 800 / Math.max(w, h));
        made.push({ id: uid(), type: 'image', x, y, width: Math.round(w * k), height: Math.round(h * k), naturalWidth: w, naturalHeight: h, file: name, originalName: f.name && f.name !== 'image.png' ? f.name : undefined, ...(hash ? { hash } : {}), tags: [], createdAt: Date.now(), modifiedAt: Date.now() }); x += Math.round(w * k) + 20;
      } else { const name = `doc-${uid()}.${(f.name.split('.').pop() || 'bin').toLowerCase()}`; await target.writeTo('files', name, f); made.push({ id: uid(), type: 'file', x, y, width: 260, height: 60, file: name, originalName: f.name, tags: [], createdAt: Date.now(), modifiedAt: Date.now() }); y += 80; }
    } catch (e) { toast('Could not store “' + f.name + '”: ' + e.message, 5000); }
  }
  if (target !== storage || !made.length) return []; pushUndo(); state.items.push(...made); state.selectedIds = new Set(made.map(i => i.id)); renderAll(); scheduleSave(); return made;
}
async function attachImagesToNote(note, files) {   // pasted while writing: picture lands beside the note and is tied to it
  const made = await (async () => { const keep = [...state.selectedIds]; const m = await addFiles(files, note.x + note.width + 28, note.y); state.selectedIds = new Set(keep); return m; })();
  const n = byId(note.id); if (made.length && n && !n.linkedImageId) { n.linkedImageId = made[0].id; made[0].noteItemId = n.id; } renderAll(); scheduleSave(); if (Ed.id) Ed.restore(); if (made.length) toast('Image placed beside this note');
}
const VIEWABLE = { pdf: 'application/pdf', txt: 'text/plain', text: 'text/plain', md: 'text/plain', log: 'text/plain', csv: 'text/plain', json: 'text/plain', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' };
// Only harmless kinds are shown in a tab, and always as the type named here, never the type the file claims.
// Anything else (a web page, an SVG, a script) is downloaded instead: opened from here it would run as part of this app and could read your folders.
async function openFileItem(item) {
  try {
    const f = await storage.readFrom('files', item.file), name = item.originalName || item.file, type = VIEWABLE[(name.split('.').pop() || '').toLowerCase()];
    const url = URL.createObjectURL(type ? new Blob([f], { type }) : f); setTimeout(() => URL.revokeObjectURL(url), 60000);
    if (type) { window.open(url, '_blank', 'noopener'); return; }
    const a = el_('a'); a.href = url; a.download = name; a.rel = 'noopener'; a.click(); toast('Downloaded “' + name + '”. Open it from your Downloads folder.', 4000);
  } catch (e) { toast('Could not open ' + (item.originalName || item.file)); }
}
['file-input', 'doc-input'].forEach(id => { $(id).onchange = (e) => { const f = [...e.target.files], w = pointerWorld(); e.target.value = ''; if (f.length) addFiles(f, w.x, w.y); }; });
viewport.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
viewport.addEventListener('drop', (e) => { const f = [...e.dataTransfer.files]; if (!f.length) return; e.preventDefault(); const w = screenToWorld(e.clientX, e.clientY); addFiles(f, w.x, w.y); });

/* ── Marks on an image ── */
let lbId = null, lbTool = 'box', lbHot = null, lbDraft = null;
function openMarks(item, hot = null) {
  Ed.finish(); closeOverlays(); lbId = item.id; lbHot = hot; lbDraft = null; const lb = $('lightbox'), img = lb.querySelector('img');
  img.onload = renderMarkStage; img.src = storage.getImageUrl(item.file) || ''; lb.classList.add('visible');
  const bar = $('lb-tools'); bar.innerHTML = '';
  [['box', 'Box'], ['hi', 'Highlight'], ['pen', 'Pen'], ['arrow', 'Arrow'], ['pin', 'Pin']].forEach(([k, label]) => { const b = el_('button', 'lb-tool' + (lbTool === k ? ' active' : ''), label); b.title = { box: 'Drag a box around a part', hi: 'Drag over text or an area to highlight it, then write a note about it', pen: 'Draw freehand', arrow: 'Drag an arrow that points at something', pin: 'Click to drop a numbered pin' }[k]; b.onclick = () => { lbTool = k; bar.querySelectorAll('.lb-tool').forEach(x => x.classList.toggle('active', x === b)); }; bar.appendChild(b); });
  bar.appendChild(el_('span', 'divider')); const done = el_('button', 'lb-tool', 'Done'); done.onclick = closeOverlays; bar.appendChild(done);
  renderMarkStage(); renderMarkList();
}
function renderMarkStage() {
  const item = byId(lbId); if (!item) return; const img = $('lightbox').querySelector('img'), ratio = img.naturalWidth ? img.naturalHeight / img.naturalWidth : item.height / item.width;
  drawMarks($('lb-stage').querySelector('.marks'), lbDraft ? { marks: [...(item.marks || []), lbDraft] } : item, { all: true, ratio, hot: lbHot });
  $('lb-side').querySelectorAll('.lb-row').forEach(r => r.classList.toggle('hot', r.dataset.mark === lbHot));
}
function renderMarkList(focusId) {
  const item = byId(lbId), side = $('lb-side'); if (!item || item.type !== 'image') { closeOverlays(); return; } side.innerHTML = ''; const head = el_('h3', '', 'Marks on '); const nameBtn = el_('button', 'lb-name', item.name || 'this image'); nameBtn.title = 'Rename this image'; nameBtn.onclick = () => renameImage(item); head.appendChild(nameBtn); side.appendChild(head);
  const marks = item.marks || [], change = (fn) => { pushUndo(); fn(); item.modifiedAt = Date.now(); scheduleSave(); renderMarkStage(); renderMarkList(); };
  side.appendChild(el_('p', 'lb-hint', marks.length ? 'Write what you want to ask or check. Add an @name to say who to ask.' : 'Drag on the picture to mark a part you want to look into or ask about. Each mark can carry a question and an @name, and is listed under Follow-ups.'));
  marks.forEach((m, i) => {
    const row = el_('div', 'lb-row' + (m.id === lbHot ? ' hot' : '')), line = el_('div', 'lb-line'), opts = el_('div', 'lb-opts'), t = el_('input'); row.dataset.mark = m.id; t.type = 'text'; t.value = m.text || ''; t.placeholder = m.k === 'hi' && !m.ask ? 'Note about this part' : 'What to ask or check? @name'; t.setAttribute('aria-label', 'Note for mark ' + (i + 1));
    let snap = null; t.onfocus = () => { snap = snapshot(); lbHot = m.id; renderMarkStage(); }; t.oninput = () => { if (snap) { pushUndo(snap); snap = null; } m.text = t.value; item.modifiedAt = Date.now(); scheduleSave(); }; t.onkeydown = (e) => { if (e.key === 'Enter') t.blur(); };
    const del = el_('button', 'lb-x', '×'); del.title = 'Remove this mark'; del.onclick = () => change(() => { item.marks = item.marks.filter(x => x !== m); if (!item.marks.length) delete item.marks; });
    const ask = el_('button', 'lb-btn' + (m.ask ? ' on' : ''), 'Follow up'); ask.title = 'List this mark under Follow-ups'; ask.onclick = () => change(() => { m.ask = !m.ask; if (!m.ask) delete m.done; });
    const done = el_('button', 'lb-btn' + (m.done ? ' on' : ''), m.done ? '✓ Done' : 'Done'); done.disabled = !m.ask; done.onclick = () => change(() => { m.done = !m.done; });
    const mine = namesIn(m.text).some(n => AGENT_NAMES.has(n)), ai = el_('button', 'lb-btn' + (mine ? ' on' : ''), '@agent'); ai.title = 'Hand this mark to the agent: it is listed first in the agent’s brief'; ai.onclick = () => change(() => { m.text = mine ? (m.text || '').replace(/(^|\s)@(agent|ai)\b/gi, '').trim() : ((m.text || '').trim() + ' @agent').trim(); });
    row.onmouseenter = () => { if (lbHot !== m.id && !lbDraft) { lbHot = m.id; renderMarkStage(); } };
    line.append(el_('span', 'mark-n' + (m.done ? ' done' : m.ask ? '' : ' plain'), i + 1), t, del); opts.append(ask, done, ai); row.append(line, opts); side.appendChild(row);
    if (m.id === focusId) setTimeout(() => t.focus());
  });
}
$('lb-stage').addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || !lbId || dragging) return; e.preventDefault(); if (document.activeElement && document.activeElement.tagName === 'INPUT') document.activeElement.blur();
  const r = $('lightbox').querySelector('img').getBoundingClientRect(), at = (ev) => [(ev.clientX - r.left) / r.width, (ev.clientY - r.top) / r.height].map(v => Math.round(clamp(v, 0, 1) * 1e4) / 1e4);
  const a = at(e), m = { id: uid(), k: lbTool, p: [...a], text: '', ask: lbTool !== 'hi' };
  const keep = () => { lbDraft = null; const item = byId(lbId); if (!item) return; pushUndo(); (item.marks = item.marks || []).push(m); item.modifiedAt = Date.now(); lbHot = m.id; scheduleSave(); renderMarkStage(); renderMarkList(m.id); };
  if (m.k === 'pin') { keep(); return; }
  lbDraft = m; lbHot = m.id;
  track(e, { onMove: (ev) => { const b = at(ev); if (m.k === 'pen') { const n = m.p.length; if (Math.hypot((b[0] - m.p[n - 2]) * r.width, (b[1] - m.p[n - 1]) * r.height) > 3) m.p.push(...b); } else m.p = [...a, ...b]; renderMarkStage(); },
    onEnd: (ev, moved) => { const big = m.k === 'pen' ? m.p.length >= 6 : m.p.length === 4 && Math.hypot((m.p[2] - m.p[0]) * r.width, (m.p[3] - m.p[1]) * r.height) > 8; if (moved && big) keep(); else { lbDraft = null; renderMarkStage(); } } });
});
// Undo and redo keep working while the image is open
window.addEventListener('keydown', (e) => {
  if (!lbId || !$('lightbox').classList.contains('visible') || (document.activeElement && document.activeElement.tagName === 'INPUT')) return;
  const undo = matchKey(e, 'Mod+Z'), redo = matchKey(e, 'Mod+Shift+Z') || matchKey(e, 'Mod+Y'); if (!undo && !redo) return;
  e.preventDefault(); e.stopImmediatePropagation(); undo ? performUndo() : performRedo(); lbHot = null; renderMarkStage(); renderMarkList();
}, true);

/* ── Menus ── */
let menuEl = null, menuAnchor = null;
function closeMenu() { if (!menuEl) return false; menuEl.remove(); menuEl = menuAnchor = null; return true; }
function openMenu(x, y, entries, anchor = null) {
  closeMenu(); menuEl = el_('div', 'menu'); menuAnchor = anchor;
  entries.filter(Boolean).forEach(m => {
    if (m === '-') { if (menuEl.lastChild && menuEl.lastChild.nodeName !== 'HR') menuEl.appendChild(el_('hr')); return; } if (m.header) { menuEl.appendChild(el_('div', 'mh', m.header)); return; } if (m.node) { menuEl.appendChild(m.node); return; }
    const c = m.cmd && CMD[m.cmd], b = el_('button', 'mi' + (m.danger ? ' danger' : '')); b.append(el_('span', '', m.label || c.label), el_('span', 'mk', c ? keysOf(m.cmd) : m.hint || '')); b.onclick = () => { closeMenu(); m.run ? m.run() : runCmd(m.cmd); }; menuEl.appendChild(b);
  });
  if (menuEl.lastChild && menuEl.lastChild.nodeName === 'HR') menuEl.lastChild.remove(); document.body.appendChild(menuEl);
  menuEl.style.left = clamp(x, 8, Math.max(8, innerWidth - menuEl.offsetWidth - 8)) + 'px'; menuEl.style.top = clamp(y, 8, Math.max(8, innerHeight - menuEl.offsetHeight - 8)) + 'px';
}
document.addEventListener('pointerdown', (e) => { if (menuEl && !menuEl.contains(e.target) && !(menuAnchor && menuAnchor.contains(e.target))) closeMenu(); ['bookmarks-panel', 'canvas-switcher'].forEach(id => { if (!$(id).contains(e.target) && !$(id === 'bookmarks-panel' ? 'bookmarks-btn' : 'brand-btn').contains(e.target)) $(id).classList.remove('visible'); }); }, true);
function buttonMenu(btn, entries) { if (menuAnchor === btn) { closeMenu(); return; } const r = btn.getBoundingClientRect(); openMenu(r.left, r.bottom + 6, entries, btn); }
function canvasMenu(x, y) {
  const w = screenToWorld(x, y), put = () => { mousePos.x = x; mousePos.y = y; };
  openMenu(x, y, [{ cmd: 'note', label: 'New note here', run: () => addText(w.x, w.y) }, { cmd: 'frame', label: 'Frame here', run: () => addFrame({ x: w.x, y: w.y, width: 480, height: 320 }) }, { cmd: 'image', run: () => { put(); runCmd('image'); } }, { cmd: 'file', run: () => { put(); runCmd('file'); } }, '-',
    itemClipboard && { label: 'Paste items', hint: keysOf('paste'), run: () => pasteItems(itemClipboard, w) }, canvasLinkClipboard && { label: 'Paste link', run: () => createCanvasLink(w.x, w.y, canvasLinkClipboard) }, '-', { label: 'Note for the agent', run: () => { put(); agentNote(false); } }, { cmd: 'askAgent', label: 'Ask the agent…' }, '-', { cmd: 'selectAll' }, { cmd: 'fit' }, { cmd: 'palette', label: 'Command palette' }]);
}
function itemMenu(x, y, item) {
  if (item.locked) { openMenu(x, y, [{ label: 'Unlock', run: () => setLocked([item], false) }, { cmd: 'unlockAll' }]); return; }
  const s = editable(), n = s.length, many = n > 1, solo = many ? null : item, texts = s.filter(i => i.type === 'text'), colors = s.filter(i => i.type === 'text' || i.type === 'frame' || i.type === 'shape'); let sw = null;
  if (colors.length) { sw = el_('div', 'swatch-row'); fillSwatches(sw, colors, closeMenu); }
  // The first menu holds what is used all the time and fits a small window; the rest is one click further, in the same place
  const subMenu = (entries) => { openMenu(x, y, [{ label: '‹ Back', run: () => itemMenu(x, y, item) }, '-', ...entries]); menuEl.querySelector('button').focus(); };
  let cols = null; if (texts.length) { cols = el_('div', 'cols'); cols.appendChild(el_('span', '', 'Columns')); [1, 2, 3].forEach(k => { const b = el_('button', 'fmt-btn' + (texts.every(i => (i.cols || 1) === k) ? ' active' : ''), k); b.onclick = () => { closeMenu(); setColumns(texts, k); }; cols.appendChild(b); }); }
  const arranging = [...[['grid', 'Arrange in a grid'], ['row', 'Arrange in a row'], ['column', 'Stack in a column'], ['left', 'Align left edges'], ['top', 'Align top edges']].map(([k, label]) => ({ label, run: () => arrange(s, k) })), { label: 'Scale together', run: () => enterScaleMode(s) }, '-', { cmd: 'frameSel', label: 'Put in a frame' }];
  const rest = [solo && { cmd: 'copyLink', label: 'Copy link' }, { cmd: 'pin', label: s.every(i => i.pinned) ? 'Remove bookmark' : 'Bookmark' }, texts.length && { cmd: 'collapse', label: texts.every(i => i.collapsed) ? 'Expand' : 'Collapse' }, texts.length && { cmd: 'bestFit', label: 'Best fit for reading' }, cols && { node: cols }, '-',
    solo && { cmd: 'frameSel', label: 'Put in a frame' }, { cmd: 'front' }, { cmd: 'back' }, { cmd: 'lock' }, !(Share.on && curBoard().temp) && { label: 'Move to tab', hint: '▸', run: () => subMenu(sendEntries(s)) }, '-', { cmd: 'fitSel' }, texts.length && { label: 'Export as Markdown', run: () => exportMarkdown(texts) }];
  openMenu(x, y, [solo && solo.type === 'image' && { label: byId(solo.noteItemId) ? 'Open its note' : 'Write a note for this image', hint: keysOf('edit'), run: () => imageNote(solo) }, solo && solo.type === 'image' && { cmd: 'annotate', label: 'Draw on it…' }, solo && solo.type === 'image' && { cmd: 'renameImage', label: 'Rename “' + (solo.name || 'image') + '”…' }, solo && solo.type !== 'image' && !isInk(solo) && { cmd: 'edit', label: { text: 'Edit', frame: 'Rename', file: 'Open', canvaslink: 'Follow link', shape: 'Edit text' }[solo.type] }, '-',
    { cmd: 'cut' }, { cmd: 'copy' }, { cmd: 'duplicate' }, '-', { cmd: 'tags' }, { cmd: 'action', label: s.every(isActionItem) ? 'Remove action tag' : 'Mark as action' }, { cmd: 'followUp', label: s.every(i => hasTag(i, 'followup')) ? 'Remove follow-up' : 'Follow up' }, s.some(i => isActionItem(i) || hasTag(i, 'followup')) && { cmd: 'doneTag', label: s.every(isActionDone) ? 'Mark as open' : 'Mark as done' }, { cmd: 'due' }, solo && isAsk(solo) ? { cmd: 'askCopy', label: 'Copy prompt for the agent' } : { cmd: 'askAgent', label: many ? 'Ask the agent about these…' : 'Ask the agent about this…' }, !isInk(item) && !(solo && isAsk(solo)) && { cmd: 'toAgent', label: s.every(i => hasTag(i, '@agent')) ? 'Take back from the agent' : 'Hand to the agent' }, sw && { node: sw }, '-',
    many && { label: 'Arrange', hint: '▸', run: () => subMenu(arranging) }, { label: 'More', hint: '▸', run: () => subMenu(rest) }, '-', { cmd: 'delete', danger: true }]);
}
$('add-menu-btn').onclick = () => buttonMenu($('add-menu-btn'), [{ cmd: 'note', label: 'Note' }, { cmd: 'image', label: 'Image…' }, { cmd: 'file', label: 'File…' }, '-', { cmd: 'frame', label: 'Frame' }, { cmd: 'newTab' }]);   // shapes, arrows and the pen are in the strip on the left
$('tidy-btn').onclick = () => buttonMenu($('tidy-btn'), [!document.body.classList.contains('guest') && { cmd: 'open' }, { cmd: 'exportMd' }, { cmd: 'restore' }, '-', { header: 'Tidy up' }, !document.body.classList.contains('guest') && { cmd: 'freeSpace' }, { cmd: 'fitNotes', label: 'Fit notes to their text' }, { cmd: 'unlockAll' }, '-', boardId !== 'main' ? { cmd: 'clearBoard', danger: true } : { cmd: 'clearAll', danger: true }]);
document.querySelectorAll('[data-cmd]').forEach(b => { const c = CMD[b.dataset.cmd]; b.setAttribute('aria-label', c.label); b.onclick = () => runCmd(b.dataset.cmd); });
$('done-btn').onclick = () => Ed.finish();
$('fmt-block').onchange = (e) => { const v = e.target.value; e.target.blur(); Ed.restore(); Ed.setBlock(v, false); };
$('font-size').onchange = (e) => { const v = e.target.value; e.target.blur(); Ed.styleText('font-size', v); }; $('font-family').onchange = (e) => { const v = e.target.value; e.target.blur(); Ed.styleText('font-family', v); };
$('brand-btn').onclick = toggleCanvasSwitcher; $('nav-back-btn').onclick = () => navGo(-1); $('nav-forward-btn').onclick = () => navGo(1); $('hub-open-folder-btn').onclick = pickFolder; $('workspace-name').onclick = toggleCanvasSwitcher;
document.addEventListener('focusin', (e) => { if (Ed.id && e.target.closest && e.target.closest('#search,#sidebar,#palette')) Ed.finish(); });
$('bookmarks-btn').onclick = () => {
  const panel = $('bookmarks-panel'), list = $('bookmarks-list'); if (panel.classList.contains('visible')) { panel.classList.remove('visible'); return; } list.innerHTML = '';
  const pinned = state.items.filter(i => i.pinned); if (!pinned.length) list.appendChild(el_('div', 'bookmarks-empty', 'No bookmarks yet. Select something and click the bookmark in its bar.'));
  pinned.forEach(i => { const row = el_('div', 'search-result'); row.append(el_('div', 'search-result-icon', getItemIcon(i)), el_('div', 'search-result-text', getItemPreview(i)), el_('span', 'bookmark-meta', timeAgo(i.modifiedAt || i.createdAt))); row.onclick = () => { panel.classList.remove('visible'); navigateToItem(i); }; list.appendChild(row); });
  const r = $('bookmarks-btn').getBoundingClientRect(); panel.classList.add('visible'); panel.style.top = (r.bottom + 6) + 'px'; panel.style.left = clamp(r.left, 8, innerWidth - panel.offsetWidth - 8) + 'px';
};

/* ── Command palette ── */
let palItems = [], palIdx = 0, palRecords = null;
function fuzzy(q, s) { s = s.toLowerCase(); if (!q) return 1; const i = s.indexOf(q); if (i >= 0) return 100 - Math.min(i, 50) + (i === 0 || /\W/.test(s[i - 1]) ? 20 : 0); const w = q.split(/\s+/); return w.length > 1 && w.every(x => s.includes(x)) ? 40 : 0; }
async function openPalette() { closeOverlays(); $('palette').classList.add('visible'); const i = $('palette-input'); i.value = ''; i.focus(); palRecords = null; renderPalette(); try { palRecords = await allRecords(); if (i.value) renderPalette(); } catch (e) {} }
function renderPalette() {
  const q = $('palette-input').value.trim().toLowerCase(), rank = (a) => a.filter(x => x.s > 0).sort((x, y) => y.s - x.s);
  const ws = rank([...recentProjects].filter(p => p.id !== currentProjectId).sort((a, b) => b.lastOpened - a.lastOpened).map((p, i) => ({ icon: '📁', t: p.name, hint: 'workspace', s: fuzzy(q, p.name) - i / 1000, run: () => { pushNavHistory(); openProject(p); } }))).slice(0, q ? 6 : 8);
  const tb = rank(syncBoard().filter(b => b.id !== boardId).map(b => ({ icon: '▭', t: b.name, hint: 'tab', s: fuzzy(q, b.name + ' tab'), run: () => { pushNavHistory(); switchBoard(b.id); } })));
  const cm = rank(CMDS.filter(c => c.run && c.ctx !== 'edit' && !c.hidden && !c.native && c.id !== 'palette' && !(c.need && !editable().length)).map(c => ({ icon: isMac ? '⌘' : '›', t: c.label, hint: keysOf(c.id), s: fuzzy(q, c.label + ' ' + c.g), run: c.run }))).slice(0, q ? 6 : 40);
  const nt = q ? rank((palRecords || []).map(r => ({ icon: r.type === 'daily' ? '🗓' : r.type === 'image' ? '🖼' : '📝', t: r.preview, hint: r.workspaceId === currentProjectId ? r.boardName || '' : r.workspaceName, s: fuzzy(q, r.preview + ' ' + r.tags) || fuzzy(q, r.content || '') / 2, run: () => openRecord(r) }))).slice(0, 12) : [];
  palItems = [...ws, ...tb, ...(q ? [...nt, ...cm] : cm)]; if (q) palItems.sort((a, b) => b.s - a.s); palIdx = 0; const list = $('palette-list'); list.innerHTML = ''; if (!palItems.length) list.appendChild(el_('div', 'bookmarks-empty', 'Nothing matches'));
  palItems.forEach((p, i) => { const row = el_('div', 'pal' + (i ? '' : ' active')); row.append(el_('span', '', p.icon), el_('span', 'pal-t', p.t), el_('span', 'pal-keys', p.hint)); row.onpointermove = () => palSet(i, false); row.onclick = () => palRun(i); list.appendChild(row); });
}
function palSet(i, scroll = true) { const c = $('palette-list').children; if (!palItems.length) return; c[palIdx].classList.remove('active'); palIdx = (i + palItems.length) % palItems.length; c[palIdx].classList.add('active'); if (scroll) c[palIdx].scrollIntoView({ block: 'nearest' }); }
function palRun(i) { const p = palItems[i]; closeOverlays(); if (p) p.run(); }
$('palette-input').oninput = renderPalette; $('palette-input').onkeydown = (e) => { if (e.key === 'ArrowDown') { e.preventDefault(); palSet(palIdx + 1); } else if (e.key === 'ArrowUp') { e.preventDefault(); palSet(palIdx - 1); } else if (e.key === 'Enter') { e.preventDefault(); palRun(palIdx); } else if (matchKey(e, 'Mod+K')) { e.preventDefault(); closeOverlays(); } };
function closeOverlays() { let any = closeMenu(); ['palette', 'sheet', 'lightbox', 'bookmarks-panel', 'canvas-switcher'].forEach(id => { if ($(id).classList.contains('visible')) { $(id).classList.remove('visible'); any = true; if (id === 'lightbox') { lbId = lbDraft = null; renderAll(); } } }); if (any && document.activeElement && document.activeElement.id === 'palette-input') document.activeElement.blur(); return any; }
['palette', 'sheet', 'lightbox'].forEach(id => { $(id).addEventListener('pointerdown', e => { if (e.target === $(id) || e.target.id === 'lb-main') closeOverlays(); }); });

/* ── Shortcut sheet & settings ── */
const mouseTable = (mac = isMac) => { const pan = opt('drag') === 'pan', zoom = opt('wheel') === 'zoom', M = mac ? '⌘' : 'Ctrl', A = mac ? '⌥' : 'Alt'; return [
  ['New note', 'Double-click empty space'], ['Edit note at that word', 'Double-click a note'], ['Select area', pan ? 'Shift + drag' : 'Drag empty space'], ['Add to / remove from selection', `Shift or ${M} + click`], ['Pan', (pan ? 'Drag empty space, ' : '') + 'Space + drag, middle or right drag'], ...(zoom ? [['Zoom', 'Scroll wheel or pinch']] : [['Pan', 'Two-finger scroll or wheel'], ['Pan sideways', 'Shift + wheel'], ['Zoom', `Pinch or ${M} + wheel`]]),
  ['Menu', 'Right-click'], ['Duplicate', A + ' + drag'], ['Move in a straight line', 'Shift while dragging'], ['Move without snapping', M + ' while dragging'], ['Move a frame without its contents', M + ' + drag'], ['Resize image freely', 'Shift + drag corner'], ['Resize frame and its contents', A + ' + drag handle'], ['Fit note to its text', 'Double-click a handle'], ['Move note while writing', 'Drag its “Move” tab'], ['Scroll a long note', 'Scroll over it, or drag its scrollbar'], ['Back / forward', 'Side buttons'], ['Draw on an image', 'Double-click it'], ['Write in a shape', 'Double-click it'], ['Connect two things', 'Arrow tool: drag from one to the other'], ['Arrow that stays free', M + ' while drawing it'], ['Rename a tab', 'Double-click it'], ['Move a tab', 'Drag it along the strip'], ['Rename frame', 'Double-click its title'], ['Open link while writing', M + ' + click']]; };
const MOUSE_BASICS = 8;
let customizing = false, recording = null, helpMac = isMac;   // helpMac: whose keys the sheet shows, this computer's until you switch
function comboFrom(e) {
  if (/^(Shift|Control|Alt|Meta|AltGraph|CapsLock|Dead|Process|Unidentified)$/.test(e.key)) return null;
  const altGr = !isMac && e.getModifierState('AltGraph'), mod = !altGr && (isMac ? e.metaKey || e.ctrlKey : e.ctrlKey), alt = !altGr && e.altKey; let k = e.key, shift = e.shiftKey;
  if (k.length === 1) {
    const plain = !mod && !alt, letter = /^Key([A-Z])$/.exec(e.code), punct = Object.keys(CODES).find(c => CODES[c] === e.code);
    if (alt && letter) k = letter[1]; else if (/^[a-z]$/i.test(k)) k = k.toUpperCase(); else if (/^Digit/.test(e.code) && (shift || !plain) && !altGr) k = e.code[5]; else if (plain) shift = false; else if (k === '+') { k = '='; shift = false; } else if (punct) k = punct;
  }
  return [mod && 'Mod', alt && 'Alt', shift && 'Shift', k].filter(Boolean).join('+');
}
// Waiting for the new key of one action. Runs before every other key handler.
window.addEventListener('keydown', async (e) => {
  if (!recording) return; if (!$('sheet').classList.contains('visible')) { recording = null; return; }
  e.preventDefault(); e.stopImmediatePropagation(); const c = recording; if (e.key === 'Escape') { recording = null; openSheet(); return; }
  if (!isMac && e.metaKey) return; const k = comboFrom(e); if (!k || e.repeat) return; const why = keyProblem(k, c); if (why) { toast(`${prettyKey(k)} can’t be used: ${why}`, 3500); return; }
  recording = null; const lost = CMDS.filter(o => o !== c && sameMode(o, c) && o.keys.includes(k));
  await changeKeys(n => { lost.forEach(o => { if (o.own) n.keys[o.id] = o.keys.filter(x => x !== k); }); n.keys[c.id] = [k]; }); openSheet();
  if (lost.length) toast(`${prettyKey(k)} moved here from “${lost.map(o => o.label).join('”, “')}”`, 4000);
}, true);
function openSheet() {
  const box = $('sheet-box'), again = $('sheet').classList.contains('visible'), top = again ? box.scrollTop : 0; if (!again) { closeOverlays(); customizing = false; recording = null; helpMac = isMac; }
  box.innerHTML = '<h2>Shortcuts &amp; settings</h2>'; const set = el_('div', 'sheet-set');
  const pick = (label, opts, val, change) => { const l = el_('label', '', label + ' '), s = el_('select', 'styled'); Object.entries(opts).forEach(([v, t]) => s.append(new Option(t, v, false, val === v))); s.onchange = async () => { recording = null; await change(s.value); openSheet(); }; l.appendChild(s); set.appendChild(l); };
  const mouse = (k) => (v) => { if (!keyFile) return setSetting(k, v); return changeKeys(n => { n[k] = v; }); };
  pick('Shortcuts', { simple: 'Simple: just the familiar ones', all: 'All' }, keySource().preset, v => changeKeys(n => { n.preset = v; }));
  pick('Scroll wheel', { pan: 'Moves the canvas', zoom: 'Zooms (handy with a mouse)' }, opt('wheel'), mouse('wheel')); pick('Drag empty space', { select: 'Selects', pan: 'Moves the canvas' }, opt('drag'), mouse('drag')); pick('Tag and format bar', { bottom: 'Bottom', top: 'Top' }, settings.bar, setBar);
  pick('Pasted pictures', { exact: 'Stored smaller, every pixel kept', small: 'Stored smallest (photos may lose a little)', original: 'Stored as they arrive' }, settings.pics === 'small' || settings.pics === 'original' ? settings.pics : 'exact', v => setSetting('pics', v)); pick('Files for an AI agent', { on: 'Written to the “agent” folder', off: 'Off' }, settings.agent === 'off' ? 'off' : 'on', setAgentFiles);
  const btn = (t, f) => { const b = el_('button', 'btn sheet-btn', t); b.onclick = f; set.appendChild(b); }; btn(customizing ? 'Done' : 'Choose your own keys…', () => { customizing = !customizing; recording = null; openSheet(); box.scrollTop = 0; });
  box.appendChild(set);
  const cols = el_('div', 'sheet-cols'), row = (a, keys, kb) => { const r = el_('div', 'sheet-row'), k = el_('span'); (Array.isArray(keys) ? keys : [keys]).forEach((x, i) => { if (i) k.append(' / '); k.append(kb ? el_('kbd', '', x) : x); }); r.append(el_('span', '', a), k); return r; };
  const sec = (title, rows) => { const d = el_('div', 'sheet-sec'); d.appendChild(el_('h5', '', title)); rows.forEach(x => d.appendChild(Array.isArray(x) ? row(...x) : x)); cols.appendChild(d); return d; }, groups = [...new Set(CMDS.map(c => c.g))];
  if (customizing) {
    const where = keyFile ? 'These keys are saved in keys.json in this workspace’s folder.' : keyFileBad ? 'keys.json in this folder can’t be read (' + keyFileBad + '). Fix or delete it to use it. Until then, changes are saved in this browser.' : 'Your keys are saved in this browser and work in every workspace.';
    const note = el_('p', 'sheet-note', 'Click a key to change it. Cut, copy, paste and Esc are fixed. ' + where + ' ');
    if (!keyFile && !keyFileBad) { const b = el_('button', 'sheet-link', 'Save them as keys.json in this folder'); b.title = 'The file then decides the keys whenever this workspace is open, on any computer'; b.onclick = async () => { try { await writeKeyFile(keySource()); applyKeys(); openSheet(); toast('Saved keys.json. You can also edit it in any text editor.', 4000); } catch (e) { toast('Could not write keys.json: ' + e.message, 5000); } }; note.appendChild(b); }
    if (Object.keys(keySource().keys || {}).length) { const b = el_('button', 'sheet-link', 'Reset all my keys'); b.onclick = async () => { if (await dialog({ title: 'Reset your keys?', message: 'Every key you chose goes back to the built-in one.', buttons: [{ label: 'Cancel', value: null }, { label: 'Reset', value: true, primary: true }] })) { await changeKeys(n => { n.keys = {}; }); openSheet(); } }; note.append(' ', b); }
    box.appendChild(note);
    groups.forEach(g => { const list = CMDS.filter(c => c.g === g && !c.fixed && c.run && !c.hidden); if (!list.length) return; sec(g, list.map(c => {
      const r = el_('div', 'sheet-row'), k = el_('span', 'sheet-keys'), b = el_('button', 'sheet-key' + (recording === c ? ' rec' : c.keys.length ? '' : ' none'), recording === c ? 'Press a key… (Esc cancels)' : c.keys.map(prettyKey).join(' / ') || 'Add');
      b.setAttribute('aria-label', 'Change the key for ' + c.label); b.onclick = () => { recording = c; openSheet(); };
      if (c.own && recording !== c) { const u = el_('button', 'sheet-x', '↺'); u.title = 'Back to the built-in key'; u.onclick = async () => { await changeKeys(n => { delete n.keys[c.id]; }); openSheet(); }; k.appendChild(u); }
      if (c.keys.length && recording !== c) { const x = el_('button', 'sheet-x', '×'); x.title = 'No key'; x.onclick = async () => { await changeKeys(n => { n.keys[c.id] = ''; }); openSheet(); }; k.appendChild(x); }
      k.appendChild(b); const l = el_('span', '', c.label); l.title = 'Name in keys.json: ' + c.id; r.append(l, k); return r; })); });
  } else {
    const pk = (k) => prettyKey(k, helpMac), pal = (CMD.palette.keys || [])[0], note = el_('p', 'sheet-note', `Nothing to memorise: ${pal ? pk(pal) + ' finds any action by name, and ' : ''}right-click shows what you can do with a note. `);
    // The same list for the other kind of computer, to read: it changes no key
    const names = (mac) => mac ? 'a Mac' : 'Windows and Linux', sw = el_('button', 'sheet-link', 'Show them for ' + names(!helpMac)); sw.onclick = () => { helpMac = !helpMac; openSheet(); };
    note.append(el_('span', 'sheet-os', helpMac === isMac ? `Keys are shown for ${names(helpMac)}. ` : `Keys are shown for ${names(helpMac)}; this computer uses the ones for ${names(isMac)}. `), sw); box.appendChild(note);
    const M = mouseTable(helpMac), m = sec('Mouse & trackpad', M.slice(0, MOUSE_BASICS)), more = el_('details', ''); more.appendChild(el_('summary', '', 'More mouse tricks')); M.slice(MOUSE_BASICS).forEach(x => more.appendChild(row(...x))); m.appendChild(more);
    groups.forEach(g => { const rows = CMDS.filter(c => c.g === g && c.keys.length).map(c => [c.label, c.range && c.keys.length > 1 ? [pk(c.keys[0]) + ' … ' + pk(c.keys[c.keys.length - 1])] : (helpMac !== isMac && c.other && !c.own ? c.other : c.keys).map(pk), true]); if (rows.length) sec(g, rows); });
    sec('Type in a note', [['Block menu', '/', true], ['Headings', ['#', '##', '###'], true], ['Bullet / numbered', ['-', '1.'], true], ['To-do', '[]', true], ['Quote / divider', ['>', '---'], true], ['Bold / italic', ['**b**', '*i*'], true], ['Code / strike', ['`c`', '~~s~~'], true], ['Follow-up', '?', true], ['Person', '@name', true], ['Tag the note', '#word', true]]);
    sec('Search filters', [['By tag', '#tag'], ['Exact phrase / exclude', '"a b"  -word'], ['Open to-dos', 'todo:open'], ['Action items', 'action:open'], ['Due', 'due:overdue · today · week'], ['Type', 'type:note · image · file · frame'], ['Date', 'recent:7d · after: · before:'], ['Person', '@name'], ['Follow-ups', 'followup:open'], ['Bookmarked', 'pinned:yes'], ['Pattern', '/regex/']]);
  }
  box.appendChild(cols); $('sheet').classList.add('visible'); box.scrollTop = top; if (document.activeElement && document.activeElement !== document.body && !box.contains(document.activeElement)) document.activeElement.blur();
}
applyKeys();
