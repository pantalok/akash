/* Ak@sh · js/data.js
   Data: search index, links between canvases, HTML and Markdown, to-dos, tags, people and follow-ups.
   Plain scripts loaded in order by index.html: top-level names are shared between the files. */
'use strict';

/* ── Search index across workspaces ── */
async function openSearchDb() {
  if (!searchDb) searchDb = await openDb(SEARCH_DB, 1, db => { if (!db.objectStoreNames.contains(SEARCH_STORE)) db.createObjectStore(SEARCH_STORE, { keyPath: 'key' }).createIndex('workspaceId', 'workspaceId', { unique: false }); });
  return searchDb;
}
function itemRecord(item) {
  return { itemId: item.id, type: item.type, content: item.type === 'text' ? (item.content || '') : [item.name, item.title, item.text, item.originalName, item.targetItemPreview, ...(item.marks || []).map(m => m.text)].filter(Boolean).join('\n'),   // what is written on an image's marks is searchable too
    tags: (item.tags || []).join(' '), tagList: item.tags || [], preview: getItemPreview(item), pinned: !!item.pinned, todos: noteTodos(item), asks: itemAsks(item), people: itemPeople(item), modifiedAt: item.modifiedAt || item.createdAt || 0 };
}
// Arrows, pen strokes and shapes without words have nothing to find, unless they carry a tag
const findable = (i) => !!(i.tags || []).length || !(isInk(i) || (i.type === 'shape' && !(i.text || '').trim()));
function buildRecords(proj, items, dailyNotes, board) {
  items = items.filter(findable);
  const frames = items.filter(i => i.type === 'frame').sort((a, b) => a.width * a.height - b.width * b.height), frameOf = (i) => i.type === 'frame' ? '' : (frames.find(f => encloses(f, i)) || {}).title || '';
  const out = items.map(i => ({ ...itemRecord(i), frame: frameOf(i), key: proj.id + ':' + i.id, workspaceId: proj.id, workspaceName: proj.name, ...(board && board.id !== 'main' ? { boardId: board.id, boardName: board.name } : {}) }));
  Object.entries(dailyNotes || {}).forEach(([date, note]) => (note.entries || []).forEach(en => {
    if ((en.text || '').trim()) out.push({ key: proj.id + ':daily:' + en.id, workspaceId: proj.id, workspaceName: proj.name, itemId: 'daily:' + en.id, date, type: 'daily', content: en.text, tags: (en.tags || []).join(' '), tagList: en.tags || [], preview: date + ' ' + en.time + ' — ' + en.text.slice(0, 80), pinned: false, todos: [], asks: [], people: namesIn(en.text), modifiedAt: note.modifiedAt || 0 });
  }));
  return out;
}
// Every tab of a workspace. list = [{ id, name, items }], the notes canvas first
const workspaceRecords = (proj, list, dailyNotes) => list.flatMap((b, n) => buildRecords(proj, b.items, n ? null : dailyNotes, b));
const indexed = new Map();   // workspace id → Map(record key → its JSON), i.e. what this tab last wrote
async function writeIndex(proj, records) {
  const db = await openSearchDb(), next = new Map(records.map(r => [r.key, JSON.stringify(r)])), had = indexed.get(proj.id);
  const put = records.filter(r => !had || had.get(r.key) !== next.get(r.key)), gone = had ? [...had.keys()].filter(k => !next.has(k)) : [];
  if (had && !put.length && !gone.length) return;
  await new Promise((resolve, reject) => {
    const tx = db.transaction(SEARCH_STORE, 'readwrite'), store = tx.objectStore(SEARCH_STORE);
    if (had) { gone.forEach(k => store.delete(k)); put.forEach(r => store.put(r)); }   // only what changed
    else store.index('workspaceId').openCursor(IDBKeyRange.only(proj.id)).onsuccess = (e) => { const c = e.target.result; if (c) { c.delete(); c.continue(); } else records.forEach(r => store.put(r)); };   // first time: start clean
    tx.oncomplete = resolve; tx.onerror = () => reject(tx.error);
  });
  indexed.set(proj.id, next);
}
let indexTimer = null;
function scheduleIndex() { clearTimeout(indexTimer); indexTimer = setTimeout(() => indexCurrentWorkspace().catch(() => {}), 2500); }
async function indexCurrentWorkspace() {
  const proj = recentProjects.find(p => p.id === currentProjectId); if (!proj) return;
  await writeIndex(proj, workspaceRecords(proj, syncBoard().filter(b => !b.temp), state.dailyNotes));
}
async function indexWorkspace(proj) {
  if (!proj.kept && await proj.handle.queryPermission({ mode: 'read' }) !== 'granted') return false;
  const doc = await new FolderStorage(proj.handle).readDoc();
  await writeIndex(proj, workspaceRecords(proj, [{ id: 'main', items: doc.items }, ...docBoards(doc)], doc.dailyNotes)); return true;
}
async function reindexAll() { for (const p of recentProjects) if (p.id !== currentProjectId) { try { await indexWorkspace(p); } catch (e) { console.warn('Index failed:', p.name, e); } } }
async function lockedWorkspaces() {
  const out = []; for (const p of recentProjects) { try { if (p.id !== currentProjectId && !p.kept && await p.handle.queryPermission({ mode: 'read' }) !== 'granted') out.push(p); } catch (e) {} }
  return out;
}
async function allRecords() {
  const db = await openSearchDb(); await indexCurrentWorkspace();
  const known = new Set(recentProjects.map(p => p.id));
  return (await idbReq(db.transaction(SEARCH_STORE, 'readonly').objectStore(SEARCH_STORE).getAll())).filter(r => known.has(r.workspaceId));
}
async function globalActionQuery() {
  return (await allRecords()).filter(r => r.type !== 'daily' && isActionItem({ tags: r.tagList || r.tags.split(' ') })).map(r => {
    const it = { tags: r.tagList || r.tags.split(' ') };
    return { ...r, owner: getActionOwner(it), priority: getActionPriority(it), done: isActionDone(it), due: itemDue(it) };
  });
}
// Open a search/index record, switching workspace if needed
async function openRecord(r) {
  pushNavHistory();
  if (r.workspaceId !== currentProjectId) { const proj = recentProjects.find(p => p.id === r.workspaceId); if (!proj || !await openProject(proj)) return; }
  if (r.type === 'daily') { openDailyView(r.date); return; }
  const item = findItem(r.itemId); if (item) flyTo(item); else toast('That item no longer exists');
}

/* ── Links between canvases ── */
let canvasLinkClipboard = null;
function createCanvasLink(x, y, l) {
  pushUndo();
  const item = { id: uid(), type: 'canvaslink', x, y, width: 280, height: 56, ...l, tags: [], createdAt: Date.now(), modifiedAt: Date.now() };
  state.items.push(item); renderAll(); selectItem(item.id); scheduleSave();
}
async function followCanvasLink(item) {
  // Workspace ids are per browser, so fall back to the folder name when opened on another computer
  const proj = recentProjects.find(p => p.id === item.targetWorkspaceId) || recentProjects.find(p => p.name === item.targetWorkspaceName);
  if (!proj) { toast(`Open the folder “${item.targetWorkspaceName || 'unknown'}” once on this computer to follow this link`, 5000); return; }
  pushNavHistory();
  if (proj.id !== currentProjectId && !await openProject(proj)) return;
  const target = findItem(item.targetItemId); if (target) flyTo(target); else toast('The linked item no longer exists');
}

/* ── HTML / Markdown helpers ── */
const SAFE_URL = /^(https?|mailto|tel|file):$/;
const SAFE_ATTR = new Set(['href', 'src', 'alt', 'title', 'colspan', 'rowspan', 'class', 'style', 'data-indent', 'checked', 'type', 'start', 'width', 'height', 'face', 'size', 'color', 'dir', 'lang', 'align', 'valign']);
const SAFE_CLASS = new Set(['cb-line', 'q', 'done']), SAFE_STYLE = ['font-size', 'font-family', 'font-weight', 'font-style', 'text-decoration-line', 'color', 'background-color'];
function sanitizeHtml(html) {
  if (!html) return '';
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script,iframe,frame,frameset,object,embed,applet,portal,form,button,textarea,select,dialog,video,audio,canvas,style,link,meta,base,svg,math,template,noscript,noembed,noframes,xmp,plaintext,title,input:not([type=checkbox])').forEach(n => n.remove());
  doc.querySelectorAll('*').forEach(n => {
    for (const a of [...n.attributes]) if (!SAFE_ATTR.has(a.name.toLowerCase())) n.removeAttribute(a.name);
    if (n.hasAttribute('class')) { const c = [...n.classList].filter(x => SAFE_CLASS.has(x)).join(' '); if (c) n.setAttribute('class', c); else n.removeAttribute('class'); }
    if (n.hasAttribute('style')) { const keep = SAFE_STYLE.map(k => [k, n.style.getPropertyValue(k)]).filter(([, v]) => v && !/url\(|expression|var\(|@import/i.test(v)); n.removeAttribute('style'); keep.forEach(([k, v]) => n.style.setProperty(k, v)); }
    if (n.hasAttribute('href')) { let ok = false; try { ok = SAFE_URL.test(new URL(n.getAttribute('href'), 'https://x.invalid').protocol); } catch (e) {} if (!ok) n.removeAttribute('href'); }
    if (n.hasAttribute('src') && !/^(data:image\/|blob:)/i.test(n.getAttribute('src'))) n.removeAttribute('src');
  });
  return doc.body.innerHTML;
}
const BLOCKS = /^(DIV|P|H[1-6]|UL|OL|LI|BLOCKQUOTE|PRE|HR|TABLE|SECTION|ARTICLE|HEADER|FOOTER|MAIN|DL|DT|DD|FIGURE)$/;
const isBlock = (n) => n.nodeType === 1 && BLOCKS.test(n.tagName);
const isList = (n) => !!n && n.nodeType === 1 && (n.tagName === 'UL' || n.tagName === 'OL');
// Bring any note HTML (v1 notes, pasted pages) to one flat shape: root > blocks, li > li-text + nested list, div.cb-line for to-dos
function normalizeNote(root) {
  root.querySelectorAll('.cb-line').forEach(cb => {
    const box = cb.querySelector('input[type=checkbox]');
    if (box) { if (box.hasAttribute('checked')) cb.classList.add('done'); box.remove(); }
    cb.querySelectorAll(':scope > span:not([style])').forEach(s => s.replaceWith(...s.childNodes));
    cb.normalize(); const f = cb.firstChild; if (f && f.nodeType === 3) { f.data = f.data.replace(/^\u00a0/, ''); if (!f.data) f.remove(); }
    if (!cb.firstChild) cb.appendChild(document.createElement('br'));
  });
  root.querySelectorAll('section,article,header,footer,main,figure,dl,dt,dd,h4,h5,h6').forEach(n => { const d = document.createElement(/^H/.test(n.tagName) && n.tagName !== 'HEADER' ? 'h3' : 'div'); d.append(...n.childNodes); n.replaceWith(d); });
  // Lists nested directly inside lists (Chrome's own indent, v1) move into the previous bullet
  root.querySelectorAll('ul > ul, ul > ol, ol > ul, ol > ol').forEach(sub => {
    let li = sub.previousElementSibling;
    if (!li || li.tagName !== 'LI') { li = document.createElement('li'); li.appendChild(document.createElement('br')); sub.before(li); }
    li.appendChild(sub);
  });
  root.querySelectorAll('ul,ol').forEach(l => [...l.childNodes].forEach(n => {
    if (n.nodeName === 'LI') return;
    if (n.nodeType === 3 && !n.data.trim()) { n.remove(); return; }
    const li = document.createElement('li'); n.replaceWith(li); li.appendChild(n);
  }));
  root.querySelectorAll('li').forEach(li => [...li.children].forEach(c => {
    if (c.tagName === 'P' || (c.tagName === 'DIV')) { if (c.previousSibling && !(c.previousSibling.nodeType === 3 && !c.previousSibling.data.trim())) c.before(document.createElement('br')); c.replaceWith(...c.childNodes); }
  }));
  // Flatten wrapper divs, then wrap loose inline runs
  const flatten = (parent) => {
    let run = null;
    for (const n of [...parent.childNodes]) {
      if (n.nodeType === 8) { n.remove(); continue; }
      const wrapper = n.nodeType === 1 && !isList(n) && !/^(TABLE|PRE)$/.test(n.tagName) && [...n.children].some(isBlock);
      if (wrapper) { flatten(n); n.replaceWith(...n.childNodes); run = null; continue; }
      if (isBlock(n)) { run = null; continue; }
      if (n.nodeType === 3 && /^\s*$/.test(n.data) && !run && /\n/.test(n.data)) { n.remove(); continue; }
      if (n.nodeName === 'BR' && !run) { const d = document.createElement('div'); n.replaceWith(d); d.appendChild(n); continue; }
      if (!run) { run = document.createElement('div'); n.before(run); }
      run.appendChild(n); if (n.nodeName === 'BR') { if (run.childNodes.length > 1) n.remove(); run = null; }
    }
  };
  flatten(root); mergeLists(root);
  if (!root.firstChild) { const d = document.createElement('div'); d.appendChild(document.createElement('br')); root.appendChild(d); }
}
function mergeLists(root) {
  root.querySelectorAll('ul,ol').forEach(l => { if (!l.firstElementChild) l.remove(); });
  root.querySelectorAll('ul,ol').forEach(l => { let n; while ((n = l.nextSibling) && n.nodeName === l.nodeName) { l.append(...n.childNodes); n.remove(); } });
}
function fragment(html) { const d = document.createElement('div'); d.innerHTML = html; return d; }
function normalizeHtml(html) { const d = fragment(sanitizeHtml(html)); normalizeNote(d); return d.innerHTML; }

// Walk a normalised note → text. md=true keeps bold/links etc. as Markdown; md=false is plain text with list markers (used for search)
function noteToText(root, md) {
  const out = [];
  const inline = (n) => {
    if (n.nodeType === 3) return n.data.replace(/\u200b/g, '').replace(/\u00a0/g, ' ');
    if (n.nodeType !== 1 || isList(n)) return '';
    const t = n.tagName; if (t === 'BR') return '\n';
    const s = [...n.childNodes].map(inline).join(''); if (!md || !s.trim()) return s;
    if (t === 'B' || t === 'STRONG') return '**' + s + '**'; if (t === 'I' || t === 'EM') return '*' + s + '*';
    if (t === 'S' || t === 'STRIKE' || t === 'DEL') return '~~' + s + '~~'; if (t === 'CODE') return '`' + s + '`';
    if (t === 'A' && n.getAttribute('href') && n.getAttribute('href') !== s) return '[' + s + '](' + n.getAttribute('href') + ')';
    return s;
  };
  const own = (b) => [...b.childNodes].map(inline).join('').replace(/\n$/, '');
  const list = (l, depth) => { let i = 1; for (const li of l.children) {
    const pad = '  '.repeat(depth); out.push(pad + (l.tagName === 'OL' ? (i++) + '. ' : '- ') + own(li).replace(/\n/g, '\n' + pad + '  '));
    [...li.children].filter(isList).forEach(s => list(s, depth + 1)); } };
  for (const b of root.childNodes) {
    if (b.nodeType === 3) { if (b.data.trim()) out.push(b.data); continue; }
    if (b.nodeType !== 1) continue;
    const t = b.tagName;
    if (isList(b)) list(b, 0);
    else if (b.classList.contains('cb-line')) out.push('  '.repeat(+b.dataset.indent || 0) + '- [' + (b.classList.contains('q') ? (b.classList.contains('done') ? 'x?' : '?') : b.classList.contains('done') ? 'x' : ' ') + '] ' + own(b));
    else if (/^H[1-3]$/.test(t)) out.push((md ? '#'.repeat(+t[1]) + ' ' : '') + own(b));
    else if (t === 'BLOCKQUOTE') out.push(own(b).split('\n').map(x => (md ? '> ' : '') + x).join('\n'));
    else if (t === 'PRE') out.push(md ? '```\n' + b.textContent + '\n```' : b.textContent);
    else if (t === 'HR') out.push('---');
    else if (t === 'TABLE' && md) b.querySelectorAll('tr').forEach((r, n) => { const cells = [...r.children].map(c => [...c.childNodes].map(inline).join('').replace(/\s*\n\s*/g, ' ').replace(/\|/g, '\\|').trim()); out.push('| ' + cells.join(' | ') + ' |'); if (!n) out.push('|' + cells.map(() => ' --- ').join('|') + '|'); });
    else if (t === 'TABLE') b.querySelectorAll('tr').forEach(r => out.push([...r.children].map(c => c.textContent.trim()).join(' | ')));
    else out.push(own(b));
  }
  return out.join('\n').trim();
}
const itemDom = (item) => fragment(item.contentHtml ? normalizeHtml(item.contentHtml) : renderMarkdown(item.content));
const itemMarkdown = (item) => noteToText(itemDom(item), true);
function renderMarkdown(src) { return src && src.trim() ? linkifyHtml(src.split('\n').map(l => `<div>${escapeHtml(l) || '<br>'}</div>`).join('')) : ''; }

function mdInline(s) {
  return escapeHtml(s).split(/(`[^`]+`)/).map(p => p[0] === '`' && p.length > 2 ? '<code>' + p.slice(1, -1) + '</code>' : p
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|\W)__([^_]+)__(?!\w)/g, '$1<strong>$2</strong>')
    .replace(/(^|[^*\w])\*([^*\s][^*\n]*)\*(?!\w)/g, '$1<em>$2</em>').replace(/(^|[^\w])_([^_\n]+)_(?!\w)/g, '$1<em>$2</em>')
    .replace(/~~([^~]+)~~/g, '<s>$1</s>')).join('');
}
// A line of a Markdown table → its cells (null when it is not one). \| is a bar inside a cell.
const mdCells = (line) => { const m = /^\s*\|(.*)\|\s*$/.exec(line); return m ? m[1].split(/(?<!\\)\|/).map(c => c.replace(/\\\|/g, '|').trim()) : null; };
const mdRule = (cells) => !!cells && cells.every(c => /^:?-+:?$/.test(c));   // the | --- | --- | line under the headings
function markdownToHtml(text) {
  const root = document.createElement('div'); let stack = [], pre = null, table = null;
  const add = (tag, html, cls) => { const e = document.createElement(tag); e.innerHTML = html || '<br>'; if (cls) e.className = cls; root.appendChild(e); stack = []; return e; };
  const lines = (text || '').replace(/\r\n?/g, '\n').split('\n');
  for (let n = 0; n < lines.length; n++) {
    const raw = lines[n];
    if (/^\s*```/.test(raw)) { table = null; if (pre) pre = null; else { pre = add('pre', ' '); pre.textContent = ''; } continue; }
    if (pre) { pre.textContent += (pre.textContent ? '\n' : '') + raw; continue; }
    const cells = mdCells(raw);
    if (cells && (table || mdRule(mdCells(lines[n + 1] || '')))) {   // a table starts at a row that has the rule under it
      if (!table) { table = add('table', ' '); table.innerHTML = '<tbody></tbody>'; table.cols = cells.length; table.head = true; }
      if (mdRule(cells) && table.head && table.querySelector('tr')) { table.head = false; continue; }
      const tr = document.createElement('tr'), tag = table.head ? 'th' : 'td';
      for (let c = 0; c < Math.max(table.cols, cells.length); c++) { const td = document.createElement(tag); td.innerHTML = mdInline(cells[c] || ''); tr.appendChild(td); }
      table.firstChild.appendChild(tr); continue;
    }
    table = null;
    const line = raw.replace(/\t/g, '    '); let m;
    if ((m = line.match(/^(\s*)(?:[-*+]\s+)?\[( |x|X|\?|[xX]\?)?\]\s+(.*)$/))) { const d = add('div', mdInline(m[3]), 'cb-line' + (/\?/.test(m[2] || '') ? ' q' : '') + (/x/i.test(m[2] || '') ? ' done' : '')); if (m[1].length > 1) d.dataset.indent = Math.min(4, m[1].length >> 1); continue; }
    if ((m = line.match(/^(\s*)([-*+•]|\d+[.)])\s+(.*)$/))) {
      const ind = m[1].length, tag = /\d/.test(m[2]) ? 'ol' : 'ul';
      while (stack.length && stack[stack.length - 1].ind > ind) stack.pop();
      let top = stack[stack.length - 1];
      if (!top || ind > top.ind + 1) { const l = document.createElement(tag); (top ? top.list.lastElementChild : root).appendChild(l); top = { ind, list: l }; stack.push(top); }
      else if (top.list.tagName.toLowerCase() !== tag && stack.length === 1) { const l = document.createElement(tag); root.appendChild(l); stack[0] = top = { ind, list: l }; }
      const li = document.createElement('li'); li.innerHTML = mdInline(m[3]) || '<br>'; top.list.appendChild(li); continue;
    }
    if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) { const h = add('hr'); h.innerHTML = ''; continue; }
    if ((m = line.match(/^(#{1,6})\s+(.*)$/))) { add('h' + Math.min(3, m[1].length), mdInline(m[2])); continue; }
    if ((m = line.match(/^>\s?(.*)$/))) { const last = root.lastElementChild; if (last && last.tagName === 'BLOCKQUOTE' && !stack.length) last.insertAdjacentHTML('beforeend', '\n' + mdInline(m[1])); else add('blockquote', mdInline(m[1])); continue; }
    add('div', mdInline(raw));
  }
  return root.innerHTML;
}
const looksLikeMarkdown = (t) => /(^|\n)\s*(#{1,6}\s\S|[-*+•]\s\S|\d+[.)]\s\S|>\s\S|\[[ xX?]{0,2}\]\s|```)/.test(t) || /(^|\n)\s*\|.+\|\s*\n\s*\|[\s:|-]*-[\s:|-]*\|\s*(\n|$)/.test(t) || /\*\*[^*\n]+\*\*/.test(t) || /\[[^\]]+\]\(https?:\/\/[^\s)]+\)/.test(t);
// Pasted HTML: keep structure, drop the source's fonts and colours. Bold/italic held only in inline styles is kept as real tags.
function cleanPastedHtml(html) {
  const d = fragment(sanitizeHtml(html));
  d.querySelectorAll('b[style*="font-weight:normal"],b[style*="font-weight: normal"]').forEach(b => b.replaceWith(...b.childNodes));
  d.querySelectorAll('span[style],font').forEach(s => {
    const w = s.style.fontWeight; let t = s;
    if (w === 'bold' || +w >= 600) { const b = document.createElement('strong'); t.before(b); b.appendChild(t); }
    if (s.style.fontStyle === 'italic') { const i = document.createElement('em'); s.before(i); i.appendChild(s); }
  });
  d.querySelectorAll('img,button,input,textarea,select,video,audio,canvas').forEach(n => { if (n.tagName !== 'INPUT' || !n.closest('.cb-line')) n.remove(); });
  d.querySelectorAll('*').forEach(n => { for (const a of [...n.attributes]) if (!['href', 'colspan', 'rowspan', 'data-indent', 'checked', 'type'].includes(a.name) && !(a.name === 'class' && /\bcb-line\b/.test(a.value))) n.removeAttribute(a.name); });
  d.querySelectorAll('span,font').forEach(s => s.replaceWith(...s.childNodes));
  const w = document.createTreeWalker(d, 4); let n; while ((n = w.nextNode())) if (!n.parentElement.closest('pre')) n.data = n.data.replace(/[ \t]*\n[ \t]*/g, ' ');
  normalizeNote(d);
  return d.innerHTML;
}
function linkifyHtml(html) {
  if (!html || !/https?:|www\./i.test(html)) return html;
  const d = fragment(html), w = document.createTreeWalker(d, 4), nodes = []; let n;
  while ((n = w.nextNode())) if (!n.parentElement.closest('a,code,pre')) nodes.push(n);
  nodes.forEach(t => {
    const re = /(?:https?:\/\/|www\.)[^\s<>"']+[^\s<>"'.,;:!?)\]]/gi; let m, last = 0; const f = document.createDocumentFragment();
    while ((m = re.exec(t.data))) { f.append(t.data.slice(last, m.index)); const a = document.createElement('a'); a.href = /^www/i.test(m[0]) ? 'https://' + m[0] : m[0]; a.textContent = m[0]; f.append(a); last = re.lastIndex; }
    if (last) { f.append(t.data.slice(last)); t.replaceWith(f); }
  });
  return d.innerHTML;
}
function timeAgo(ms) {
  if (!ms) return ''; const d = Date.now() - ms;
  if (d < 60000) return 'just now'; if (d < 3600000) return Math.floor(d / 60000) + 'm ago'; if (d < 86400000) return Math.floor(d / 3600000) + 'h ago'; if (d < 604800000) return Math.floor(d / 86400000) + 'd ago';
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(d > 3e10 ? { year: 'numeric' } : {}) });
}

/* ── To-dos, tags and due dates ── */
const todoCache = new Map();
function noteTodos(item) {   // [{text, done, q}] in document order; q marks a follow-up line
  if (item.type !== 'text' || !item.contentHtml || !item.contentHtml.includes('cb-line')) return [];
  const hit = todoCache.get(item.id); if (hit && hit.html === item.contentHtml) return hit.todos;
  const todos = [...itemDom(item).querySelectorAll('.cb-line')].map(l => ({ text: l.textContent.trim(), done: l.classList.contains('done'), q: l.classList.contains('q') }));
  todoCache.set(item.id, { html: item.contentHtml, todos }); return todos;
}
function toggleTodo(item, index) {
  pushUndo(); const d = itemDom(item), l = d.querySelectorAll('.cb-line')[index]; if (!l) return;
  l.classList.toggle('done'); setNoteHtml(item, d); renderAll(); scheduleSave();
}
/* ── People (@name) and follow-ups ──
   A follow-up is a "?" line in a note, a whole item tagged followup, or a mark drawn on an image.
   A person is @name written in text, or an @name / 1:1/name tag. Nothing is stored twice: both are read from the items. */
const MENTION = /(?:^|[\s(,;:])@(\p{L}[\p{L}\p{N}_-]*)/gu;
const namesIn = (text) => [...new Set([...String(text || '').matchAll(MENTION)].map(m => m[1].toLowerCase()))];
const tagPeople = (tags) => [...new Set((tags || []).map(t => /^@(.+)/.exec(t) || /^1:1\/(.+)/i.exec(t)).filter(Boolean).map(m => m[1].toLowerCase()))];
const itemPeople = (item) => [...new Set([...tagPeople(item.tags), ...(item.type === 'text' ? namesIn(item.content) : []), ...(item.marks || []).flatMap(m => namesIn(m.text))])];
const personLabel = (n) => '@' + n.charAt(0).toUpperCase() + n.slice(1);
const hasTag = (item, tag) => (item.tags || []).some(t => t.toLowerCase() === tag);
let otherPeople = [];   // names seen in other workspaces, for suggestions
const allPeople = () => [...new Set([...state.items.flatMap(itemPeople), ...(Ed.id ? namesIn(Ed.root.innerText) : []), ...otherPeople])].sort();   // the note being written counts before it is saved
function itemAsks(item) {   // [{kind: item|line|mark, ref, text, done, who}]
  const own = tagPeople(item.tags), who = (text) => { const n = namesIn(text); return n.length ? n : own; }, out = [];
  if (hasTag(item, 'followup')) out.push({ kind: 'item', ref: '', text: getItemPreview(item), done: isActionDone(item), who: itemPeople(item) });
  noteTodos(item).forEach((t, i) => { if (t.q) out.push({ kind: 'line', ref: i, text: t.text, done: t.done, who: who(t.text) }); });
  (item.marks || []).forEach(m => { if (m.ask) out.push({ kind: 'mark', ref: m.id, text: m.text || '', done: !!m.done, who: who(m.text) }); });
  return out;
}
function toggleAsk(item, a) {
  if (a.kind === 'line') { toggleTodo(item, a.ref); return; }
  const m = a.kind === 'mark' && (item.marks || []).find(m => m.id === a.ref); if (a.kind === 'mark' && !m) return;
  pushUndo(); if (m) { m.done = !m.done; item.modifiedAt = Date.now(); } else toggleActionDone(item); renderAll(); scheduleSave();
}
// On the canvas names are shown as chips. They are plain text in the saved note and while you edit.
function showMentions(root) {
  if (!root.textContent.includes('@')) return; const w = document.createTreeWalker(root, 4), nodes = []; let n;
  while ((n = w.nextNode())) if (n.data.includes('@') && !n.parentElement.closest('a,code,pre,.mention')) nodes.push(n);
  nodes.forEach(t => { const f = document.createDocumentFragment(); let last = 0;
    for (const m of t.data.matchAll(MENTION)) { const at = m.index + m[0].indexOf('@'); f.append(t.data.slice(last, at), el_('span', 'mention', '@' + m[1])); last = at + m[1].length + 1; }
    if (last) { f.append(t.data.slice(last)); t.replaceWith(f); } });
}
function hideMentions(root) { const m = root.querySelectorAll('.mention'); if (!m.length) return; m.forEach(x => x.replaceWith(...x.childNodes)); root.normalize(); }
function setNoteHtml(item, dom) { item.contentHtml = dom.innerHTML; item.content = noteToText(dom, false); item.modifiedAt = Date.now(); }
const pad2 = (n) => String(n).padStart(2, '0');
const dateStr = (d) => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
// today, tomorrow, fri, +3d, 12/25, 2026-12-25 → YYYY-MM-DD (null if not a date)
function parseDue(s) {
  s = s.toLowerCase().trim(); const d = new Date(); d.setHours(12, 0, 0, 0); let m;
  if (/^\d{4}-\d\d-\d\d$/.test(s)) return isNaN(new Date(s + 'T12:00')) ? null : s;
  if (s === 'today') return dateStr(d);
  if (s === 'tomorrow' || s === 'tmr') { d.setDate(d.getDate() + 1); return dateStr(d); }
  if ((m = s.match(/^\+?(\d+)([dw])$/))) { d.setDate(d.getDate() + m[1] * (m[2] === 'w' ? 7 : 1)); return dateStr(d); }
  const wd = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].indexOf(s.slice(0, 3));
  if (wd >= 0 && /^(sun|mon|tues?|wed(nes)?|thu(rs?)?|fri|sat(ur)?)(day)?$/.test(s)) { d.setDate(d.getDate() + ((wd - d.getDay() + 7) % 7 || 7)); return dateStr(d); }
  if ((m = s.match(/^(\d{1,2})\/(\d{1,2})$/)) && m[1] >= 1 && m[1] <= 12 && m[2] >= 1 && m[2] <= 31) { const y = new Date(d.getFullYear(), m[1] - 1, +m[2], 12); if (y < d && dateStr(y) !== dateStr(d)) y.setFullYear(y.getFullYear() + 1); return dateStr(y); }
  return null;
}
function parseTags(str) {
  const out = [];
  str.split(',').map(t => t.trim().replace(/^#/, '')).filter(Boolean).forEach(t => {
    const m = t.match(/^due:\s*(.+)$/i); if (m) { t = 'due:' + (parseDue(m[1]) || m[1]); const i = out.findIndex(o => /^due:/i.test(o)); if (i >= 0) out.splice(i, 1); }   // one due date: the latest wins
    if (!out.some(o => o.toLowerCase() === t.toLowerCase())) out.push(t);
  });
  return out;
}
const itemDue = (item) => { const t = (item.tags || []).find(t => /^due:\d{4}-\d\d-\d\d$/i.test(t)); return t ? t.slice(4) : null; };
const isOverdue = (item) => { const d = itemDue(item); return !!d && d < todayDateStr() && !isActionDone(item); };
const dueLabel = (d) => d === todayDateStr() ? 'today' : d === adjacentDate(todayDateStr(), 1) ? 'tomorrow' : new Date(d + 'T12:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const HASHTAG = /(?:^|[\s(])#(\p{L}[\p{L}\p{N}_\/-]*)/gu;
const hashtags = (text) => [...new Set([...text.matchAll(HASHTAG)].map(m => m[1]))];
// #words written in a note become its tags; deleting the word removes a tag that came from it
function syncInlineTags(item, dom) {
  const d = dom.cloneNode(true); d.querySelectorAll('code,pre,a').forEach(n => n.remove());
  const found = hashtags(noteToText(d, false)), lower = found.map(t => t.toLowerCase()), prev = item.inlineTags || [];
  item.tags = (item.tags || []).filter(t => !prev.includes(t) || lower.includes(t.toLowerCase()));
  const added = found.filter(t => !item.tags.some(x => x.toLowerCase() === t.toLowerCase()));
  item.tags.push(...added); const all = [...prev.filter(t => item.tags.includes(t)), ...added];
  if (all.length) item.inlineTags = all; else delete item.inlineTags;
}
