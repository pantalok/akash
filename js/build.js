/* Ak@sh · js/build.js
   Canvases built by a local AI agent. The agent writes a plan, agent/build.json, and puts pictures into images/:
   a tree of frames, rows, columns and grids that hold notes (Markdown), images and files. The app turns the plan into
   real items when the folder is opened, or within about 15 seconds while it is open: it measures every note in the fonts
   on screen, so nothing overlaps, and the agent never has to guess a size or write canvas.json.

     { "id": "cheatsheets-1", "tabs": [ { "name": "Cheat sheets", "replace": true, "layout": {
         "row": [ { "frame": "Finder", "color": "sky", "in": { "col": [ { "note": "## Paths\n| Keys | Does |\n| --- | --- |\n| ⌥⌘C | Copy path |" }, { "image": "finder.png", "width": 420 } ] } } ] } } ] }

   A plan is used once: its id is remembered in canvas.json. What it made carries built: <plan id>, so a later plan
   with "replace": true can put a new version in the same place. The full format is in agent/README.md (js/agent.js).
   Plain scripts loaded in order by index.html: top-level names are shared between the files. */
'use strict';

const BUILD_FILE = 'agent/build.json', BUILD_MAX_ITEMS = 1500, BUILD_PAD = 28, BUILD_GAP = 24, BUILD_TITLE = 26;   // a frame's title sits above it
const buildColor = (c) => NOTE_COLORS.some(n => n.id === c) ? c : null;
const buildTags = (t) => Array.isArray(t) ? parseTags(t.filter(x => typeof x === 'string').join(',')).slice(0, 20) : [];
const buildNum = (v, lo, hi, d) => Number.isFinite(+v) && v !== null && v !== '' && typeof v !== 'boolean' ? clamp(Math.round(+v), lo, hi) : d;

/* Plan → nodes. Reads the files a plan names and makes the items, without placing them.
   ctx = { st, plan, ids (taken), problems, count, at } */
async function buildNode(n, ctx, depth = 0) {
  const bad = (why) => { ctx.problems.push(why); return null; };
  if (Array.isArray(n)) n = { col: n };
  if (!n || typeof n !== 'object') return bad('a layout entry that is not an object');
  if (depth > 12) return bad('layout nested more than 12 deep');
  if (++ctx.count > BUILD_MAX_ITEMS) return ctx.count === BUILD_MAX_ITEMS + 1 ? bad('more than ' + BUILD_MAX_ITEMS + ' entries: the rest was left out') : null;
  const id = () => { const want = typeof n.id === 'string' && /^[\w-]{1,48}$/.test(n.id) ? n.id : ''; if (want && !ctx.ids.has(want)) { ctx.ids.add(want); return want; } if (want) ctx.problems.push('id "' + want + '" is already used: another one was given'); return uid(); };
  const base = () => ({ id: id(), x: 0, y: 0, tags: buildTags(n.tags), createdAt: ctx.at, modifiedAt: ctx.at, built: ctx.plan });
  const kids = async (list) => (await Promise.all((Array.isArray(list) ? list : [list]).map(c => buildNode(c, ctx, depth + 1)))).filter(Boolean);

  if (n.frame !== undefined) {
    const inner = await buildNode(n.in !== undefined ? n.in : [], ctx, depth + 1);
    return { frame: String(n.frame || '').slice(0, 120), color: buildColor(n.color) || 'cream', id: id(), in: inner || { col: [] } };
  }
  if (n.row !== undefined) return { row: await kids(n.row), gap: buildNum(n.gap, 0, 400, BUILD_GAP) };
  if (n.col !== undefined) return { col: await kids(n.col), gap: buildNum(n.gap, 0, 400, BUILD_GAP) };
  if (n.grid !== undefined) return { grid: await kids(n.grid), cols: buildNum(n.cols, 1, 12, 2), gap: buildNum(n.gap, 0, 400, BUILD_GAP) };
  if (n.space !== undefined) return { spacer: true, width: 1, height: buildNum(n.space, 0, 2000, 20) };

  if (n.note !== undefined || n.noteFile !== undefined) {
    let md = n.note;
    if (typeof n.noteFile === 'string') { md = await Agent.read(ctx.st, n.noteFile.replace(/^\.?\//, '')); if (md === null) return bad('note file not found: ' + n.noteFile); }
    if (typeof md !== 'string' || !md.trim()) return bad('a note without text');
    const dom = fragment(normalizeHtml(linkifyHtml(markdownToHtml(md.slice(0, 200000).trim())))), auto = n.width === 'auto';
    const item = { ...base(), type: 'text', width: auto ? 160 : buildNum(n.width, 120, 1600, 340), height: 44, autoSize: auto };
    if (buildColor(n.color)) item.bgColor = buildColor(n.color);
    setNoteHtml(item, dom); syncInlineTags(item, dom); item.modifiedAt = ctx.at; return item;
  }
  if (n.image !== undefined) {
    const file = String(n.image).replace(/^\.?\/?(images\/)?/, '');
    let pic; try { pic = await buildPicture(ctx.st, file); } catch (e) { return bad('image not found or not a picture: images/' + file); }
    const width = buildNum(n.width, 40, 2400, Math.min(pic.w, 480));
    const item = { ...base(), type: 'image', width, height: Math.max(20, Math.round(width * pic.h / pic.w)), naturalWidth: pic.w, naturalHeight: pic.h, file, originalName: typeof n.title === 'string' ? n.title.slice(0, 120) : file };
    const name = cleanImageName(n.name); if (name) item.name = name;   // nameImages gives another one if it is taken
    if (typeof n.caption !== 'string' || !n.caption.trim()) return item;
    const cap = await buildNode({ note: n.caption, width }, ctx, depth + 1);
    return cap ? { col: [item, cap], gap: 8 } : item;
  }
  if (n.file !== undefined) {
    const file = String(n.file).replace(/^\.?\/?(files\/)?/, '');
    try { await ctx.st.readFrom('files', file); } catch (e) { return bad('file not found: files/' + file); }
    return { ...base(), type: 'file', width: 260, height: 60, file, originalName: typeof n.title === 'string' ? n.title.slice(0, 120) : file };
  }
  return bad('an entry that is none of frame, row, col, grid, note, noteFile, image, file, space');
}
// The size of a picture in images/, and its address for showing it
async function buildPicture(st, file) {
  if (!file || /[\\/]/.test(file)) throw new Error('not a file name');
  const had = st.getImageUrl(file), url = had || URL.createObjectURL(await st.readFrom('images', file)), img = new Image();
  try { img.src = url; await img.decode(); if (!img.naturalWidth || !img.naturalHeight) throw new Error('no size'); }
  catch (e) { if (!had) URL.revokeObjectURL(url); throw e; }
  if (!had) st.urlCache.set(file, url);
  return { w: img.naturalWidth, h: img.naturalHeight };
}
// Every item in a tree of nodes
function buildLeaves(n, out = []) {
  if (n.frame !== undefined) buildLeaves(n.in, out); else if (n.row || n.col || n.grid) (n.row || n.col || n.grid).forEach(c => buildLeaves(c, out)); else if (!n.spacer) out.push(n);
  return out;
}
/* Nodes → placed items, frames first so they lie under what they hold. Notes must have been measured. */
function buildPlace(node, x, y) {
  const frames = [], items = [], low = (i) => (i.tags || []).length ? 30 : 0;   // tag chips hang below an item
  const sum = (a) => a.reduce((s, v) => s + v, 0), span = (sizes, gap) => sum(sizes) + gap * Math.max(0, sizes.length - 1);
  const size = (n) => {
    if (n.frame !== undefined) { const s = size(n.in); return n.s = { w: Math.max(s.w, 120) + BUILD_PAD * 2, h: Math.max(s.h, 40) + BUILD_PAD * 2 + BUILD_TITLE }; }
    if (n.col) { const s = n.col.map(size); return n.s = { w: Math.max(0, ...s.map(a => a.w)), h: span(s.map(a => a.h), n.gap) }; }
    if (n.row) { const s = n.row.map(size); return n.s = { w: span(s.map(a => a.w), n.gap), h: Math.max(0, ...s.map(a => a.h)) }; }
    if (n.grid) {
      const s = n.grid.map(size), cols = Math.min(n.cols, Math.max(1, s.length)), rows = Math.ceil(s.length / cols);
      n.ws = Array.from({ length: cols }, (_, c) => Math.max(0, ...s.filter((_, i) => i % cols === c).map(a => a.w)));
      n.hs = Array.from({ length: rows }, (_, r) => Math.max(0, ...s.slice(r * cols, r * cols + cols).map(a => a.h)));
      return n.s = { w: span(n.ws, n.gap), h: span(n.hs, n.gap) };
    }
    return n.s = { w: n.width, h: n.height + (n.spacer ? 0 : low(n)) };
  };
  const put = (n, x, y) => {
    if (n.frame !== undefined) { frames.push({ id: n.id, type: 'frame', x, y: y + BUILD_TITLE, width: n.s.w, height: n.s.h - BUILD_TITLE, bgColor: n.color, title: n.frame, tags: [], createdAt: n.at, modifiedAt: n.at, built: n.built }); put(n.in, x + BUILD_PAD, y + BUILD_TITLE + BUILD_PAD); }
    else if (n.col) n.col.forEach(c => { put(c, x, y); y += c.s.h + n.gap; });
    else if (n.row) n.row.forEach(c => { put(c, x, y); x += c.s.w + n.gap; });
    else if (n.grid) n.grid.forEach((c, i) => { const col = i % n.ws.length, row = Math.floor(i / n.ws.length); put(c, x + span(n.ws.slice(0, col), n.gap) + (col ? n.gap : 0), y + span(n.hs.slice(0, row), n.gap) + (row ? n.gap : 0)); });
    else if (!n.spacer) { n.x = Math.round(x); n.y = Math.round(y); items.push(n); }
  };
  size(node); put(node, x, y); return [...frames, ...items];
}

const Build = {
  mod: 0, busy: false,
  boot() { this.mod = 0; setTimeout(() => this.poll(), 250); },
  // Reads agent/build.json when it has changed, and uses a plan that was not used before
  async poll() {
    if (!Agent.on() || this.busy || Ed.id || dialogClose || saveBlocked || Share.holds()) return; this.busy = true; const st = storage;
    try {
      let file; try { file = await (await (await Agent.dir(st, ['agent'], false)).getFileHandle('build.json')).getFile(); } catch (e) { return; }
      if (file.lastModified === this.mod || file.size > 4e6) return; const text = await file.text(); if (storage !== st) return;
      let plan; try { plan = JSON.parse(text); } catch (e) { this.mod = file.lastModified; await Agent.log(st, [{ ev: 'build-used', ok: false, why: 'agent/build.json is not valid JSON: ' + e.message }]); return; }
      if (!plan || typeof plan !== 'object' || Array.isArray(plan)) { this.mod = file.lastModified; await Agent.log(st, [{ ev: 'build-used', ok: false, why: 'agent/build.json must be one JSON object' }]); return; }
      const id = typeof plan.id === 'string' && plan.id.trim() ? plan.id.trim().slice(0, 80) : 'h' + tinyHash(text);
      if ((Array.isArray(docExtra.agentBuilt) ? docExtra.agentBuilt : []).includes(id)) { this.mod = file.lastModified; return; }
      const res = await this.use(st, plan, id); if (!res) return;   // the owner started writing meanwhile: try again at the next look
      this.mod = file.lastModified; await Agent.log(st, [{ ev: 'build-used', plan: id, ...res }]);
    } catch (e) { console.warn('Agent build plan not used:', e); }
    finally { this.busy = false; }
  },
  async use(st, plan, id) {
    const tabs = (Array.isArray(plan.tabs) ? plan.tabs : plan.layout !== undefined ? [plan] : []).filter(t => t && typeof t === 'object' && t.layout !== undefined).slice(0, 20);
    if (!tabs.length) return { ok: false, why: 'the plan has no "tabs" with a "layout"' };
    // Ids that are taken. What a tab with "replace" is about to lose gives its ids back, so a new version can keep them.
    const going = (b) => tabs.some(t => t.replace === true && (typeof t.name === 'string' && t.name.trim() ? b.name.toLowerCase() === t.name.trim().slice(0, 60).toLowerCase() : b === boards[0]));
    const ids = new Set(syncBoard().flatMap(b => b.items.filter(i => !(i.built && going(b))).map(i => i.id))), problems = [], at = Date.now(), ready = [];
    for (const t of tabs) {
      const ctx = { st, plan: id, ids, problems, count: 0, at }, node = await buildNode(t.layout, ctx);
      if (node) ready.push({ t, node, leaves: buildLeaves(node) });
    }
    if (!ready.some(r => r.leaves.length)) return { ok: false, why: 'nothing in the plan could be made', problems: problems.slice(0, 40) };
    await sampleFonts();
    if (storage !== st || Ed.id || dialogClose || saveBlocked) return null;

    // From here on nothing waits, so the canvas cannot change underneath
    sampleMeasure(ready.flatMap(r => r.leaves));
    const all = syncBoard().filter(b => !b.temp), empty = all.length === 1 && !all[0].items.length, before = snapshot(), out = []; let first = null;
    const stamp = (n) => { if (n.frame !== undefined) { n.at = at; n.built = id; stamp(n.in); } else (n.row || n.col || n.grid || []).forEach(stamp); };
    ready.forEach((r, k) => {
      const name = typeof r.t.name === 'string' ? r.t.name.trim().slice(0, 60) : '';
      let b = !name ? boards[0] : boards.find(x => !x.temp && x.name.toLowerCase() === name.toLowerCase());
      if (!b && empty && !k) { b = boards[0]; b.name = name; }   // a new folder: the first tab of the plan becomes the first tab
      if (!b) { b = newBoard({ id: 'b_' + uid(), name }); boards.push(b); }
      const cur = b === curBoard(), old = r.t.replace === true ? b.items.filter(i => i.built) : [], rest = old.length ? b.items.filter(i => !i.built) : b.items;
      stamp(r.node); let made = buildPlace(r.node, 0, 0); if (!made.length) return;
      // A new version goes where the old one was; otherwise below what is on the tab
      const nb = bounds(made), ob = old.length ? bounds(old) : null, rb = rest.length ? bounds(rest) : null;
      const dx = Math.round((ob ? ob.l : rb ? rb.l : 120) - nb.l), dy = Math.round((ob ? ob.t : rb ? rb.b + 120 : 140) - nb.t);
      made.forEach(i => { i.x += dx; i.y += dy; });
      if (!cur) { b.undo = b.undo || []; b.undo.push(JSON.stringify(b.items)); }
      const next = [...rest, ...made]; if (cur) state.items = next; b.items = next;
      if (!cur) Object.assign(b, sampleView(made));
      out.push({ tab: b.name, items: made.length, ...(old.length ? { replaced: old.length } : {}) }); if (!first) first = { b, made };
    });
    if (!first) return { ok: false, why: 'nothing in the plan could be made', problems: problems.slice(0, 40) };
    docExtra.agentBuilt = [...(Array.isArray(docExtra.agentBuilt) ? docExtra.agentBuilt : []), id].slice(-200);
    nameImages(true); Agent.fromAgent = true;
    if (snapshot() !== before) pushUndo(before);
    if (empty && first.b !== curBoard()) switchBoard(first.b.id);
    renderAll(); renderTabs(); scheduleSave();
    const here = ready.length && out.find(o => o.tab === curBoard().name);
    if (here) zoomToSelection(state.items.filter(i => i.built === id), 1);
    toast('From the agent: ' + out.map(o => `“${o.tab}” (${o.items} ${o.items === 1 ? 'item' : 'items'})`).join(', ') + (problems.length ? '. ' + problems.length + ' things could not be made: see agent/events' : ''), 5000);
    return { ok: true, tabs: out, ...(problems.length ? { problems: problems.slice(0, 40) } : {}) };
  }
};
setInterval(() => { if (document.visibilityState === 'visible') Build.poll(); }, 15000);

/* ── A canvas.json written outside the app ──
   An agent that changes canvas.json itself may leave out what only the app can know: a note may give its text as
   "markdown" and no height, an image no size, a joined line no geometry, anything no position or id. Opening the folder
   fills those in and saves the complete form. Items the app wrote have all of it, so they are never touched.
   completeDoc() does what can wait (reading picture sizes, the fonts) before the canvas is swapped in;
   finishDoc() measures and places, right before the first drawing. */
const finite = (v) => typeof v === 'number' && Number.isFinite(v);
async function completeDoc(doc, st) {
  const fix = { measure: [], unplaced: [], lines: [], changed: 0 }, seen = new Set(), now = Date.now();
  const lists = [doc, ...docBoards(doc)];
  for (const b of lists) {
    if (b.items.some(i => !i || typeof i !== 'object' || Array.isArray(i))) { b.items = b.items.filter(i => i && typeof i === 'object' && !Array.isArray(i)); fix.changed++; }
    const loose = [];
    for (const i of b.items) {
      let did = false; const set = (k, v) => { i[k] = v; did = true; };
      if (typeof i.id !== 'string' || !i.id || seen.has(i.id)) set('id', uid()); seen.add(i.id);
      if (i.type === 'text') {
        if (!finite(i.width)) { set('width', 340); if (i.autoSize === undefined) i.autoSize = false; }
        if (typeof i.markdown === 'string') {
          const dom = fragment(normalizeHtml(linkifyHtml(markdownToHtml(i.markdown.slice(0, 200000).trim())))), at = i.modifiedAt;
          if (!Array.isArray(i.tags)) i.tags = [];
          setNoteHtml(i, dom); syncInlineTags(i, dom); i.modifiedAt = finite(at) ? at : now; delete i.markdown; did = true;
          if (!i.manualH || !finite(i.height)) { delete i.manualH; fix.measure.push(i); }
        } else if (!finite(i.height)) { delete i.manualH; fix.measure.push(i); did = true; }
        if (!finite(i.height)) i.height = 44;
        if (typeof i.content !== 'string') set('content', '');
      } else if (i.type === 'image') {
        if (typeof i.file === 'string' && !(finite(i.width) && finite(i.height))) {
          let pic = finite(i.naturalWidth) && finite(i.naturalHeight) && i.naturalWidth > 0 && i.naturalHeight > 0 ? { w: i.naturalWidth, h: i.naturalHeight } : null;
          if (!pic) { try { pic = await buildPicture(st, i.file); } catch (e) { pic = { w: 320, h: 200 }; } }   // a picture that is not there still gets a box, so it can be seen and removed
          if (!finite(i.naturalWidth)) i.naturalWidth = pic.w; if (!finite(i.naturalHeight)) i.naturalHeight = pic.h;
          if (!finite(i.width)) i.width = finite(i.height) ? Math.round(i.height * pic.w / pic.h) : Math.min(pic.w, 480);
          set('height', finite(i.height) ? i.height : Math.max(20, Math.round(i.width * pic.h / pic.w)));
        }
      } else if (i.type === 'line') {
        if (!(finite(i.x) && finite(i.y) && finite(i.width) && finite(i.height))) {
          for (const k of ['x', 'y', 'width', 'height']) if (!finite(i[k])) i[k] = 0;
          if (!finite(i.flip)) i.flip = 0; if (!i.head) i.head = 'end'; if (!i.stroke) i.stroke = 'ink'; if (!finite(i.sw)) i.sw = 2.5;
          fix.lines.push([b, i]); did = true;
        }
      } else if (i.type === 'shape') {
        if (!SHAPE_NAMES[i.kind]) set('kind', 'rect');
        const s = SHAPE_SIZE[i.kind]; if (!finite(i.width)) set('width', s[0]); if (!finite(i.height)) set('height', s[1]);
        if (!i.stroke) set('stroke', 'ink'); if (!finite(i.sw)) set('sw', 2.5);
      } else if (i.type === 'frame') { if (!finite(i.width)) set('width', 400); if (!finite(i.height)) set('height', 300); if (typeof i.title !== 'string') set('title', ''); }
      else if (i.type === 'file') { if (!finite(i.width)) set('width', 260); if (!finite(i.height)) set('height', 60); }
      else if (i.type === 'draw' || i.type === 'canvaslink') { if (!finite(i.width)) set('width', i.type === 'draw' ? 100 : 280); if (!finite(i.height)) set('height', i.type === 'draw' ? 100 : 56); }
      if (!Array.isArray(i.tags)) set('tags', []);
      if (!finite(i.createdAt)) set('createdAt', now); if (!finite(i.modifiedAt)) set('modifiedAt', i.createdAt);
      if (i.type !== 'line' && !(finite(i.x) && finite(i.y))) { loose.push(i); did = true; }
      if (did) fix.changed++;
    }
    if (loose.length) fix.unplaced.push([b, loose]);
  }
  if (fix.measure.length) await sampleFonts();
  return fix;
}
function finishDoc(fix) {
  if (!fix || !fix.changed) return 0;
  try { sampleMeasure(fix.measure); } catch (e) { fix.measure.forEach(i => { if (!finite(i.height) || i.height <= 44) i.height = 44 + 20 * String(i.content || '').split('\n').length; }); }
  // Things without a place go in a column under what has one
  for (const [b, loose] of fix.unplaced) {
    const placed = b.items.filter(i => !loose.includes(i) && i.type !== 'line' && finite(i.x) && finite(i.y)), at = placed.length ? bounds(placed) : null;
    let x = finite(at && at.l) ? at.l : 120, y = finite(at && at.b) ? at.b + 80 : 140;
    for (const i of loose) { i.x = finite(i.x) ? i.x : Math.round(x); i.y = Math.round(y); y += shownHeight(i) + ((i.tags || []).length ? 30 : 0) + BUILD_GAP + (i.type === 'frame' ? BUILD_TITLE : 0); }
  }
  // A line that only says what it joins is drawn from one to the other
  for (const [b, l] of fix.lines) {
    const map = new Map(b.items.map(i => [i.id, i])), A = map.get(l.fromId), B = map.get(l.toId);
    if (A && B) { const ca = centre(A), cb = centre(B); setLineEnds(l, ca.x, ca.y, cb.x, cb.y); syncLine(l, map); }
    else if (A || B) { const c = centre(A || B); setLineEnds(l, c.x, c.y, c.x + (A ? 160 : -160), c.y); syncLine(l, map); }
    else if (!l.width && !l.height) l.width = 120;
  }
  return fix.changed;
}
// canvas.json changed on disk while nothing here is unsaved: show the new version, as when coming back to the window
setInterval(async () => {
  if (document.visibilityState !== 'visible' || !(storage instanceof FolderStorage) || dirty || saveBlocked || Ed.id || dialogClose || Share.on) return;
  try { if (await storage.changedOnDisk()) resolveConflict(); } catch (e) {}
}, 15000);

/* agent/canvas-format.md: the description of canvas.json, written into every workspace beside agent/README.md.
   canvas-format.md at the top of the repository is a copy of this text. */
const CANVAS_FORMAT = `# The canvas file

\`canvas.json\` in a workspace folder is the whole canvas: every tab, every item on it, and the daily log. Ak@sh reads it when the folder is opened and writes it again after every change. This file describes it so that an AI agent can read and change a canvas directly.

There are three ways for an agent to change a canvas. Use the first one that can do the job.

| Way | Use it for | Safe while the owner is working |
|---|---|---|
| \`agent/replies.jsonl\` | Answering: one note beside something, or ticking a task off | Yes |
| \`agent/build.json\` | Building something new and letting the app lay it out | Yes |
| \`canvas.json\` itself | Everything else: changing, moving, retagging or removing what is there, shapes, arrows, marks on images, the daily log | Only with the steps below |

## Changing canvas.json safely

1. Copy \`canvas.json\` to \`backups/agent-YYYY-MM-DDTHH-MM-SS.json\` first. The owner can bring it back with File → Restore a backup.
2. Read the file again right before you write, change only what you mean to change, and write the whole file back as valid JSON in one go. Keep every item and every field you do not understand.
3. Do it when the owner is not in the middle of writing. The app looks at the file about every 15 seconds: when the owner has no unsaved change it shows your version, otherwise it asks the owner which version to keep and puts the other one into \`backups/\`.
4. Never touch \`backups/\` otherwise, and never change or delete a file in \`images/\` or \`files/\` that an item still uses.

## What you may leave to the app

You cannot know how tall a note is in the app's fonts, and you do not have to. When the folder is opened, the app fills in what is missing and saves the complete form. An item the app wrote already has everything, so it is left as it is.

| You leave out | The app does |
|---|---|
| A note's \`contentHtml\` and \`content\`: write \`"markdown": "..."\` instead | Turns the Markdown into the note, and reads \`#tags\` from it |
| A note's \`height\` | Measures the text at the note's \`width\` |
| A note's \`width\` | 340 |
| An image's \`width\`, \`height\`, \`naturalWidth\`, \`naturalHeight\` | Reads them from the picture (shown at most 480 wide unless you give \`width\`) |
| \`x\` and \`y\` of anything | Puts it in a column under what is on that tab |
| \`x\`, \`y\`, \`width\`, \`height\` of a line that has \`fromId\` and \`toId\` | Draws it from the one item to the other |
| \`width\`, \`height\` of a shape, frame or file | A usual size for its kind |
| \`id\`, \`tags\`, \`createdAt\`, \`modifiedAt\` | A new id, no tags, now |

So a new note can be as short as \`{ "type": "text", "x": 120, "y": 140, "width": 340, "markdown": "## Plan\\n[ ] Call Sam" }\`.

To change the text of a note that exists, replace its \`contentHtml\` and \`content\` by \`"markdown"\`, and delete its \`height\` so that it is measured again. To move a shape that arrows are joined to, delete \`x\`, \`y\`, \`width\` and \`height\` of those arrows and they are drawn again.

Because you cannot measure, leave room when you place things yourself: about 22 pixels per line of text plus 24 for a note, and 30 below anything that has tags. When exact layout matters and everything is new, use \`agent/build.json\` instead: there the app places everything.

## The file

\`\`\`
{
  "version": 2,
  "items": [ ... ],                       the items of the first tab
  "pan": { "x": 0, "y": 0 }, "zoom": 1,   the view of the first tab
  "mainName": "Notes",                    the name of the first tab; left out when it is "Notes"
  "boards": [ { "id": "b_k2j4", "name": "Whiteboard 1", "items": [ ... ], "pan": { "x": 0, "y": 0 }, "zoom": 1 } ],   the other tabs
  "board": "main",                        the tab that is open: "main" or the id of one in "boards"
  "dailyNotes": { "2026-12-28": { ... } },
  ...                                     other keys belong to the app (agentSeen, agentBuilt, agentPointers): keep them
}
\`\`\`

Positions are in canvas pixels; \`x\` grows to the right and \`y\` downwards. An item later in \`items\` is drawn over an earlier one, so frames come first. Times are milliseconds since 1970.

## Every item

| Field | What it is |
|---|---|
| \`id\` | Text that no other item in the workspace has. Other items point at it. |
| \`type\` | \`text\`, \`image\`, \`file\`, \`frame\`, \`shape\`, \`line\`, \`draw\` or \`canvaslink\` |
| \`x\`, \`y\`, \`width\`, \`height\` | Where it is and how big |
| \`tags\` | A list of words. Some have a meaning: see "Tags that mean something". |
| \`createdAt\`, \`modifiedAt\` | Times. Set \`modifiedAt\` to now when you change an item. |
| \`locked\` | \`true\`: it cannot be moved or edited by hand until unlocked |
| \`pinned\` | \`true\`: bookmarked. It carries a pin in the Outline. |
| \`built\` | Set on what a build plan made. Leave it. |

## A note: \`"type": "text"\`

| Field | What it is |
|---|---|
| \`markdown\` | Only in a file you write: the text as Markdown. The app replaces it by the two fields below. |
| \`contentHtml\` | The text as the app keeps it. See "The HTML of a note" if you must read or change it. |
| \`content\` | The same text without formatting, for search |
| \`bgColor\` | \`cream\`, \`peach\`, \`pink\`, \`sage\`, \`sky\` or \`lavender\`; left out for white |
| \`autoSize\` | \`true\`: the note is as wide as its text (160 to 560). \`false\`: it keeps its \`width\`. |
| \`manualH\` | \`true\`: the height was set by hand and is kept; longer text scrolls |
| \`cols\` | 2 or 3: the text runs in columns |
| \`collapsed\` | \`true\`: only the first line shows |
| \`fontSize\`, \`fontFamily\` | Size in pixels (14 when left out) and typeface |
| \`linkedImageId\` | The id of the image this note is about; that image has \`noteItemId\` pointing back |
| \`inlineTags\` | The tags that came from \`#words\` in the text. The app keeps it. |

Markdown in a note: \`#\` to \`###\` headings, \`-\` and \`1.\` lists (indent by two spaces to nest), \`>\` quotes, fenced code blocks, \`---\` for a line, \`**bold**\`, \`*italic*\`, \`~~struck~~\`, code between backticks, \`[text](https://...)\` links, and tables written as \`| a | b |\` rows with a \`| --- | --- |\` line under the headings.

Tasks are lines in a note:

| Line | What it is |
|---|---|
| \`[ ] text\` | A to-do, open |
| \`[x] text\` | A to-do, done |
| \`[?] text\` | A follow-up (a question to someone), open |
| \`[x?] text\` | A follow-up, done |

\`@name\` anywhere in the text names a person: the line shows up under that person in Follow-ups. \`#word\` in the text becomes a tag of the note.

## An image: \`"type": "image"\`

| Field | What it is |
|---|---|
| \`file\` | The file name in \`images/\` (PNG, JPEG, GIF or WebP). No folders in the name. |
| \`name\` | A short name no other image has, such as \`image-3\` or \`floor-plan\`. The app gives one when it is missing. |
| \`originalName\` | The name the file had, shown as its title |
| \`naturalWidth\`, \`naturalHeight\` | The size of the picture in its own pixels |
| \`noteItemId\` | The id of the note written for this image |
| \`marks\` | What is drawn on it: see below |

A mark: \`{ "id": "m1", "k": "box", "p": [0.42, 0.30, 0.61, 0.44], "text": "Why is this 10%?", "ask": true, "done": false }\`

- \`k\`: \`box\`, \`hi\` (highlight), \`arrow\`, \`pen\` or \`pin\`.
- \`p\`: points as fractions of the picture, 0 to 1, as \`x, y\` pairs. A box or highlight has two corners, an arrow its start and its tip, a pin one point, a pen stroke any number.
- \`text\`: what is written for it. \`ask: true\` makes it a follow-up, \`done: true\` ticks it off.

## A file: \`"type": "file"\`

\`file\` is the name in \`files/\`, \`originalName\` the name shown. Usually 260 by 60.

## A frame: \`"type": "frame"\`

An area with a \`title\` and a \`bgColor\` (the note colours; \`cream\` when left out). Whatever lies wholly inside its box belongs to it and moves with it: there is no list of members. Frames are the table of contents in the Outline. The title is drawn above the box, so leave about 26 pixels free there.

## A shape: \`"type": "shape"\`

| Field | What it is |
|---|---|
| \`kind\` | \`rect\`, \`round\`, \`ellipse\`, \`diamond\` or \`cylinder\` |
| \`text\` | The label in it, plain text |
| \`bgColor\` | A note colour for the fill; left out for none |
| \`stroke\` | The outline: \`ink\`, \`gray\`, \`red\`, \`orange\`, \`green\`, \`blue\` or \`purple\` |
| \`sw\` | The line width: 1.5, 2.5, 4 or 8 |
| \`dash\` | \`dashed\` or \`dotted\`; left out for a solid line |

## A line or arrow: \`"type": "line"\`

| Field | What it is |
|---|---|
| \`fromId\`, \`toId\` | The ids of the items its ends are joined to. A joined end follows the item when it moves. |
| \`head\` | \`end\` (an arrow), \`both\` or \`none\` (a plain line) |
| \`x\`, \`y\`, \`width\`, \`height\`, \`flip\` | The line is the diagonal of this box. \`flip\` says in which corner it starts: 0 top left, 1 top right, 2 bottom left, 3 bottom right. Leave all five out for a joined line. |
| \`stroke\`, \`sw\`, \`dash\` | As for a shape |

An arrow between two items is therefore \`{ "type": "line", "fromId": "a", "toId": "b" }\`.

## A pen stroke: \`"type": "draw"\`

\`pts\` is the stroke as \`x, y\` pairs in fractions of its box, with \`stroke\` and \`sw\`. Rarely worth writing by hand.

## A link to another canvas: \`"type": "canvaslink"\`

\`targetWorkspaceName\` (the folder name), \`targetItemId\`, \`targetItemPreview\` (the text shown) and \`targetItemType\`. \`targetWorkspaceId\` is known only to the owner's browser: copy it from a link that exists, or leave it out and the folder name is used.

## Tags that mean something

| Tag | Meaning |
|---|---|
| \`action\` | The item is an action: it is listed under Actions |
| \`p1\`, \`p2\`, \`p3\` | Its priority, \`p1\` highest |
| \`due:2027-01-15\` | Its due date. This alone also makes it an action. |
| \`done\` | The action or follow-up is finished |
| \`followup\` | The whole item is a follow-up |
| \`@sam\`, \`1:1/sam\` | The person it belongs to or is waiting for |
| \`self\` | It is the owner's own |
| \`@agent\` | Handed to the agent |
| \`agent-rules\` | A note of standing instructions for the agent |
| \`from-agent\` | A note the agent wrote as a reply |

Any other word is a plain tag for search (\`#word\`).

## The daily log

\`\`\`
"dailyNotes": { "2026-12-28": { "date": "2026-12-28", "createdAt": 0, "modifiedAt": 0, "summary": "",
  "entries": [ { "id": "e1", "time": "09:40", "text": "Called Sam about the cutover", "done": false, "tags": [] } ] } }
\`\`\`

One entry per day, keyed by the date. \`time\` is \`HH:MM\`. Set the day's \`modifiedAt\` when you add or change an entry.

## The HTML of a note

You only need this to read a note exactly or to change one line of it without rewriting the rest; otherwise write \`markdown\`. A note is a flat list of blocks:

| Block | What it is |
|---|---|
| \`<div>text</div>\` | A line. An empty line is \`<div><br></div>\`. |
| \`<h1>\`, \`<h2>\`, \`<h3>\` | Headings |
| \`<ul><li>text<ul><li>nested</li></ul></li></ul>\`, \`<ol>\` | Lists; a nested list sits inside its \`<li>\` |
| \`<div class="cb-line">text</div>\` | A to-do. Add the class \`done\` when ticked, \`q\` for a follow-up, and \`data-indent="1"\` to \`"4"\` to indent. |
| \`<blockquote>\`, \`<pre>\`, \`<hr>\` | Quote, code block, line |
| \`<table><tbody><tr><th>…</th></tr><tr><td>…</td></tr></tbody></table>\` | A table |

Inside a block: \`<strong>\`, \`<em>\`, \`<s>\`, \`<u>\`, \`<code>\`, \`<a href="https://…">\`. Scripts, styles, forms and other markup are removed when the note is shown. When you change \`contentHtml\`, change \`content\` to the same text without tags, and delete \`height\`.

To tick a to-do: add \`done\` to the class of its \`cb-line\`. To tick a whole action: add the tag \`done\`.
`;
