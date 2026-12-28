/* Ak@sh · js/editor.js
   Writing: the note editor and its menus at the caret.
   Plain scripts loaded in order by index.html: top-level names are shared between the files. */
'use strict';

/* ── Note editor ──
   Exactly one note is edited at a time. Listeners are attached ONCE, here, to the document and check Ed.root,
   so opening, re-opening or double-clicking inside a note can never stack handlers (v1's duplicate-paste bug). */
const Ed = {
  id: null, root: null, el: null, item: null, before: null, isNew: false, hist: [], redo: [], lastEdit: { type: '', t: 0 }, range: null, plainPaste: false, view: null, timer: null,

  start(id, { point = null, caret = 'end', before = null, isNew = false } = {}) {
    if (this.id === id) return;
    this.finish();
    const item = byId(id); if (!item || item.type !== 'text' || isItemInLockedFrame(id)) return;
    this.before = before || snapshot(); this.isNew = isNew;
    if (!state.selectedIds.has(id) || state.selectedIds.size !== 1) selectItem(id);
    const el = itemElements.get(id); this.view = null;
    // Too small to read: zoom in around the pointer (or the note), and go back afterwards if the view wasn't touched
    if (state.zoom * (item.fontSize || 14) < 9) {
      const back = { pan: { ...state.pan }, zoom: state.zoom };
      const p = point || { x: item.x * state.zoom + state.pan.x, y: item.y * state.zoom + state.pan.y };
      const at = point ? p : { x: innerWidth / 2 - Math.min(item.width, 600) / 2, y: 140 }, w = screenToWorld(p.x, p.y);
      state.zoom = 1; state.pan = { x: at.x - w.x, y: at.y - w.y }; applyTransform();
      this.view = { back, pan: { ...state.pan } };
    }
    Object.assign(this, { id, item, el, root: el.querySelector('.text-content'), hist: [], redo: [], lastEdit: { type: '', t: 0 } });
    hideMentions(this.root); normalizeNote(this.root); this.root.contentEditable = 'true'; this.root.spellcheck = true; el.classList.add('editing'); el.style.display = '';
    this.opened = this.html(); place(el, item); this.root.focus({ preventScroll: true });
    let r = null;
    if (point && document.caretRangeFromPoint) { r = document.caretRangeFromPoint(point.x, point.y); if (r && !this.root.contains(r.startContainer)) r = null; }
    if (r) this.setSel(r); else this.caretTo(caret === 'start' ? this.root.firstChild : this.root.lastChild, caret === 'start');
    this.fit(); this.refresh(); updateContextToolbar(); this.reveal();   // moves the view only if the caret is off screen or under a bar
  },
  // Copy the live text into the canvas data (called while typing, so closing the tab can't lose a note in progress)
  sync() {
    clearTimeout(this.timer); this.timer = null; if (!this.id) return;
    const html = this.html(); if (html === this.item.contentHtml) return;
    this.item.contentHtml = html; this.item.content = noteToText(fragment(html), false); this.item.modifiedAt = Date.now();
  },
  html() { const d = this.root.cloneNode(true); const w = document.createTreeWalker(d, 4); let n; while ((n = w.nextNode())) if (n.data.includes('\u200b')) n.data = n.data.replace(/\u200b/g, ''); return d.innerHTML; },
  changed() { this.fit(); this.refresh(); clearTimeout(this.timer); this.timer = setTimeout(() => { this.sync(); scheduleSave(); }, 350); requestAnimationFrame(() => this.reveal()); },
  finish() {
    if (!this.id) return;
    const { item, el, root, before, isNew, view } = this; clearTimeout(this.timer); Popup.close();
    const dom = fragment(this.html());
    while (dom.lastElementChild && dom.childNodes.length > 1 && /^(DIV|P)$/.test(dom.lastElementChild.tagName) && !dom.lastElementChild.classList.contains('cb-line') && !dom.lastElementChild.textContent.trim()) dom.lastElementChild.remove();
    const linked = fragment(linkifyHtml(sanitizeHtml(dom.innerHTML))); normalizeNote(linked);
    const empty = !linked.textContent.trim() && !linked.querySelector('hr,table,.cb-line');
    const was = JSON.parse(before).find(i => i.id === item.id), changed = !was || this.html() !== this.opened;
    this.id = null; this.root = this.el = this.item = this.range = null; this.timer = null;
    root.contentEditable = 'false'; el.classList.remove('editing'); el._src = el._sig = null;
    if (document.activeElement === root) root.blur(); getSelection().removeAllRanges();
    if (empty) { state.items = state.items.filter(i => i !== item); state.items.forEach(i => { if (i.noteItemId === item.id) delete i.noteItemId; }); state.selectedIds.delete(item.id); if (!isNew) pushUndo(before); }
    else if (changed) {
      setNoteHtml(item, linked); syncInlineTags(item, linked);
      el.querySelector('.text-content').innerHTML = item.contentHtml; fitNote(item, el, true); if (mayLayout(item) && (item.manualH ? item.layout === 'auto' : item.height > readArea().h)) bestFit(item, el); pushUndo(before);
    } else if (was) { item.contentHtml = was.contentHtml; item.content = was.content; item.modifiedAt = was.modifiedAt; if (was.contentHtml === undefined) delete item.contentHtml; }
    if (view && view.pan.x === state.pan.x && view.pan.y === state.pan.y && state.zoom === 1) { state.pan = view.back.pan; state.zoom = view.back.zoom; }
    renderAll(); scheduleSave();
  },
  discard() { this.id = null; this.root = this.el = this.item = this.range = null; clearTimeout(this.timer); Popup.close(); },

  /* Size: grow to show everything. Width only adapts until the user sets it by hand. */
  fit() {
    const { item, el, root } = this;
    if (item.autoSize && item.width < 560) { root.style.width = 'max-content'; const w = root.offsetWidth + 4; root.style.width = ''; if (w > item.width) { item.width = Math.min(560, w); el.style.width = item.width + 'px'; } }
    if (!item.manualH) { item.height = Math.max(44, Math.ceil(parseFloat(getComputedStyle(el).height) - 0.05)); drawLinks(); }
    el.toggleAttribute('data-empty', root.childNodes.length === 1 && root.firstChild.nodeName === 'DIV' && !root.firstChild.className && !root.textContent.replace(/\u200b/g, ''));
  },
  // Keep the caret (not the whole note) clear of the top bar and the toolbar
  reveal() {
    if (!this.id) return; const r = this.caretRect(); if (!r) return; const a = clearArea(), m = 14; let dx = 0, dy = 0;
    if (r.bottom > a.b - m) dy = a.b - m - r.bottom; if (r.top + dy < a.t + m) dy = a.t + m - r.top;
    if (r.right > a.r - m) dx = a.r - m - r.right; if (r.left + dx < a.l + m) dx = a.l + m - r.left;
    if (dx || dy) panBy(dx, dy);
  },
  caretRect() {
    const s = getSelection(); if (!s.rangeCount || !this.root.contains(s.focusNode)) return null;
    const r = document.createRange(); r.setStart(s.focusNode, s.focusOffset); let b = [...r.getClientRects()].pop();
    if (!b) { const n = s.focusNode.nodeType === 1 ? (s.focusNode.childNodes[s.focusOffset] || s.focusNode.lastChild || s.focusNode) : s.focusNode.parentNode; b = (n.nodeType === 1 ? n : n.parentNode).getBoundingClientRect(); }
    return b;
  },

  /* Selection */
  sel() { const s = getSelection(); return this.root && s.rangeCount && this.root.contains(s.getRangeAt(0).commonAncestorContainer) ? s.getRangeAt(0) : null; },
  setSel(r) { const s = getSelection(); s.removeAllRanges(); s.addRange(r); },
  restore() { if (this.id) { const had = !!this.sel(); this.root.focus({ preventScroll: true }); if (!had && this.range && this.root.contains(this.range.startContainer)) this.setSel(this.range); } },
  caretTo(node, start = true) {
    const r = document.createRange(); let n = node; if (isList(n)) { while (isList(n)) n = start ? n.firstElementChild : n.lastElementChild; if (!start) { let sub; while ((sub = [...n.children].find(isList))) n = sub.lastElementChild; } }
    r.selectNodeContents(n); if (!start && n.lastChild && n.lastChild.nodeName === 'BR') r.setEndBefore(n.lastChild); r.collapse(start); this.setSel(r);
  },
  keepSel(fn) {   // run a DOM rearrangement and put the selection back on the same text
    const r = this.sel(), s = r && [r.startContainer, r.startOffset, r.endContainer, r.endOffset], map = new Map(); fn(map);
    if (!s) return; const at = (n) => { while (map.has(n)) n = map.get(n); return n; }, len = (n) => n.nodeType === 3 ? n.length : n.childNodes.length;
    const a = at(s[0]), b = at(s[2]); if (!this.root.contains(a) || !this.root.contains(b)) return;
    const n = document.createRange(); n.setStart(a, Math.min(s[1], len(a))); n.setEnd(b, Math.min(s[3], len(b))); this.setSel(n);
  },
  block(node) {   // the list item or top-level block holding a node
    let n = node; if (n === this.root) n = this.root.firstChild;
    while (n && n !== this.root) { if (n.nodeName === 'LI') return n; if (n.parentNode === this.root) { if (n.nodeType === 3) { const d = document.createElement('div'); n.before(d); d.appendChild(n); return d; }   // text typed straight after a table gets its own line
      return isList(n) ? n.querySelector('li') : n; } n = n.parentNode; }
    return null;
  },
  cur() { const r = this.sel(); if (!r) return null; return r.startContainer === this.root ? this.block(this.root.childNodes[Math.min(r.startOffset, this.root.childNodes.length - 1)]) : this.block(r.startContainer); },
  ownRange(b) { const r = document.createRange(); r.selectNodeContents(b); const sub = [...b.children].find(isList); if (sub) r.setEndBefore(sub); return r; },
  allBlocks() { const out = []; const walk = (p) => [...p.children].forEach(c => { if (isList(c)) walk(c); else { out.push(c); if (c.tagName === 'LI') [...c.children].filter(isList).forEach(walk); } }); walk(this.root); return out; },
  picked() {
    const r = this.sel(); if (!r) return []; if (r.collapsed) return [this.cur()].filter(Boolean);
    const list = this.allBlocks().filter(b => { const o = this.ownRange(b); return r.compareBoundaryPoints(Range.START_TO_END, o) > 0 && r.compareBoundaryPoints(Range.END_TO_START, o) < 0 || (o.collapsed && r.isPointInRange(o.startContainer, o.startOffset)); });
    return list.length ? list : [this.cur()].filter(Boolean);
  },
  before_(b) { const r = this.sel(), o = this.ownRange(b); if (!o.isPointInRange(r.startContainer, r.startOffset)) return ''; o.setEnd(r.startContainer, r.startOffset); return this.txt(o); },
  after_(b) { const r = this.sel(), o = this.ownRange(b); if (!o.isPointInRange(r.endContainer, r.endOffset)) return ''; o.setStart(r.endContainer, r.endOffset); return this.txt(o); },
  txt(range) { const f = range.cloneContents(); f.querySelectorAll('br').forEach(b => b.replaceWith('\n')); return f.textContent.replace(/\u200b/g, ''); },
  own(b) { return this.txt(this.ownRange(b)).replace(/\n$/, ''); },
  fill(b) { const o = this.ownRange(b); if (!o.toString() && !o.cloneContents().querySelector('br')) b.insertBefore(document.createElement('br'), b.firstChild); return b; },

  /* Undo inside the note */
  path(n) { const p = []; while (n !== this.root) { p.unshift([...n.parentNode.childNodes].indexOf(n)); n = n.parentNode; } return p; },
  snap() { const r = this.sel(); return { html: this.root.innerHTML, sel: r && [this.path(r.startContainer), r.startOffset, this.path(r.endContainer), r.endOffset] }; },
  mark(type = 'op') {
    const now = Date.now(), l = this.lastEdit, merge = type !== 'op' && type === l.type && now - l.t < 900; this.lastEdit = { type, t: now };
    if (!merge) { const s = this.snap(); if (!this.hist.length || this.hist[this.hist.length - 1].html !== s.html) this.hist.push(s); if (this.hist.length > 200) this.hist.shift(); } this.redo = [];
  },
  travel(from, to) {
    const now = this.snap(); let s; do { s = from.pop(); } while (s && s.html === now.html); if (!s) return; to.push(now); this.root.innerHTML = s.html; this.lastEdit = { type: '', t: 0 };
    if (s.sel) { const go = (p) => p.reduce((n, i) => n && n.childNodes[i], this.root), a = go(s.sel[0]), b = go(s.sel[2]); if (a && b) { const r = document.createRange(); r.setStart(a, s.sel[1]); r.setEnd(b, s.sel[3]); this.setSel(r); } }
    Popup.close(); this.changed();
  },
  undo() { this.travel(this.hist, this.redo); }, redoEdit() { this.travel(this.redo, this.hist); },

  /* Blocks and lists */
  retag(b, tag, map) { const n = document.createElement(tag); n.append(...b.childNodes); b.replaceWith(n); map.set(b, n); return n; },
  subList(li, tag) { let s = [...li.children].filter(isList).pop(); if (!s) { s = document.createElement(tag); li.appendChild(s); } return s; },
  indentLi(li) { const p = li.previousElementSibling; if (!p) return false; this.subList(p, li.parentNode.tagName).appendChild(li); return true; },
  outdentLi(li, map) {
    const list = li.parentNode, up = list.parentNode.closest('li'); if (!up || !this.root.contains(up)) return this.liToDiv(li, map);
    const rest = []; let n = li; while ((n = n.nextElementSibling)) rest.push(n); if (rest.length) this.subList(li, list.tagName).append(...rest);
    up.after(li); if (!list.firstElementChild) list.remove(); return li;
  },
  liToDiv(li, map) {   // only ever called on a top-level bullet
    const list = li.parentNode, rest = []; let n = li; while ((n = n.nextElementSibling)) rest.push(n);
    const subs = [...li.children].filter(isList), div = document.createElement('div'); div.append(...[...li.childNodes].filter(c => !subs.includes(c)));
    let tail = list; [div, ...subs].forEach(x => { tail.after(x); tail = x; });
    if (rest.length) { const l = document.createElement(list.tagName); l.append(...rest); tail.after(l); }
    li.remove(); map.set(li, div); if (!list.firstElementChild) list.remove(); return this.fill(div);
  },
  toDiv(b, map) {
    if (b.tagName === 'LI') { while (b.parentNode.parentNode.closest('li') && this.root.contains(b.parentNode.parentNode.closest('li'))) this.outdentLi(b, map); return this.liToDiv(b, map); }
    if (b.classList.contains('cb-line')) { b.removeAttribute('class'); b.removeAttribute('data-indent'); return b; }
    return b.tagName === 'DIV' ? b : this.retag(b, 'div', map);
  },
  kind(b) { return !b || !b.classList ? 'div' : b.tagName === 'LI' ? b.parentNode.tagName.toLowerCase() : b.classList.contains('cb-line') ? (b.classList.contains('q') ? 'ask' : 'todo') : b.tagName === 'P' ? 'div' : b.tagName.toLowerCase(); },
  setBlock(kind, toggle = true) {
    this.restoreIfLost(); const bs = this.picked().filter(b => !/^(HR|TABLE)$/.test(b.tagName)); if (!bs.length) return; this.mark();
    if (bs.every(b => this.kind(b) === kind)) { if (!toggle || kind === 'div') return; kind = 'div'; }
    this.keepSel(map => {
      if ((kind === 'ul' || kind === 'ol') && bs.every(b => b.tagName === 'LI')) { new Set(bs.map(b => b.parentNode)).forEach(l => { if (l.tagName.toLowerCase() !== kind) this.retag(l, kind, map); }); return; }
      const keep = bs.map(b => b.tagName === 'LI' ? this.depth(b) : +b.dataset.indent || 0);
      const divs = bs.map(b => this.toDiv(b, map)); let list = null;
      divs.forEach((d, i) => {
        this.fill(d);
        if (kind === 'todo' || kind === 'ask') { d.className = kind === 'ask' ? 'cb-line q' : 'cb-line'; if (keep[i]) d.dataset.indent = Math.min(4, keep[i]); }
        else if (kind === 'ul' || kind === 'ol') { const li = document.createElement('li'); li.append(...d.childNodes); if (!list || d.previousSibling !== list) { list = document.createElement(kind); d.before(list); } list.appendChild(li); d.remove(); map.set(d, li); }
        else if (kind !== 'div') this.retag(d, kind, map);
      });
      mergeLists(this.root);
    });
    this.changed();
  },
  depth(li) { let d = 0, p = li.parentNode; while ((p = p.parentNode.closest('ul,ol')) && this.root.contains(p)) d++; return d; },
  indent(dir) {
    this.restoreIfLost(); const bs = this.picked(); if (!bs.length) return; this.mark();
    const lis = bs.filter(b => b.tagName === 'LI'), top = lis.filter(l => !lis.some(o => o !== l && o.contains(l)));
    if (!lis.length && !bs.some(b => b.classList.contains('cb-line'))) {
      if (dir > 0 && bs.length === 1) document.execCommand('insertText', false, '    ');
      else this.keepSel(() => bs.forEach(b => { if (dir > 0) b.prepend('    '); else { const w = document.createTreeWalker(b, 4).nextNode(); if (w) w.data = w.data.replace(/^[ \u00a0]{1,4}|^\t/, ''); } }));
    } else this.keepSel(map => {
      (dir > 0 ? top : [...top].reverse()).forEach(l => dir > 0 ? this.indentLi(l) : this.depth(l) ? this.outdentLi(l, map) : (top.length === 1 && this.liToDiv(l, map)));
      bs.filter(b => b.classList.contains('cb-line')).forEach(b => { const v = clamp((+b.dataset.indent || 0) + dir, 0, 4); if (v) b.dataset.indent = v; else b.removeAttribute('data-indent'); });
      mergeLists(this.root);
    });
    this.changed();
  },
  move(dir) {   // move the current line up or down
    const b = this.cur(); if (!b) return; const s = dir < 0 ? b.previousElementSibling : b.nextElementSibling; if (!s) return;
    this.mark(); this.keepSel(() => dir < 0 ? s.before(b) : s.after(b)); this.changed();
  },
  enter() {   // true when handled here; false lets the browser split the line
    let r = this.sel(); if (!r) return false; this.mark();
    if (!r.collapsed) { document.execCommand('delete'); r = this.sel(); }
    const b = this.cur(); if (!b) return false; const k = this.kind(b), text = this.own(b), pre = this.before_(b), post = this.after_(b).replace(/\n$/, '');
    const newBlock = (tag, cls) => { const n = document.createElement(tag); if (cls) n.className = cls; const t = this.ownRange(b); t.setStart(r.startContainer, r.startOffset); n.append(t.extractContents()); while (n.lastChild && n.lastChild.nodeName === 'BR' && n.childNodes.length > 1) n.lastChild.remove(); this.fill(n); this.fill(b); b.after(n); this.caretTo(n); return n; };
    if (b.tagName === 'LI') {
      if (!text.trim() && ![...b.children].some(isList)) { this.keepSel(map => { this.outdentLi(b, map); mergeLists(this.root); }); this.changed(); return true; }
      // Caret at the very start: an empty bullet goes above and the caret stays with the text
      if (!pre && text) { const e = document.createElement('li'); e.append(document.createElement('br')); this.keepSel(() => b.before(e)); this.changed(); return true; }
      // New bullet at the same level, directly below (its sub-bullets follow it, as in Google Docs)
      const n = document.createElement('li'), t = this.ownRange(b); t.setStart(r.startContainer, r.startOffset); n.append(t.extractContents());
      while (n.lastChild && n.lastChild.nodeName === 'BR') n.lastChild.remove(); const subs = [...b.children].filter(isList);
      subs.forEach(s => n.append(s)); b.after(n);
      this.fill(b); this.fill(n); this.caretTo(n); this.changed(); return true;
    }
    if (k === 'todo' || k === 'ask') {
      if (!text.trim()) { this.keepSel(map => { const v = (+b.dataset.indent || 0) - 1; if (v > 0) b.dataset.indent = v; else if (v === 0) b.removeAttribute('data-indent'); else this.toDiv(b, map); }); this.changed(); return true; }
      const n = newBlock('div', k === 'ask' ? 'cb-line q' : 'cb-line'); if (b.dataset.indent) n.dataset.indent = b.dataset.indent; if (!pre) { b.classList.remove('done'); } this.changed(); return true;
    }
    if (/^h[1-3]$/.test(k) && !post) { newBlock('div'); this.changed(); return true; }
    if (k === 'blockquote' || k === 'pre') {
      if (!post && (/\n$/.test(pre) || !text)) {   // Enter on an empty last line leaves the block
        while (b.lastChild && (b.lastChild.nodeName === 'BR' || (b.lastChild.nodeType === 3 && !b.lastChild.data.replace(/[\n\u200b]/g, '')))) b.lastChild.remove(); if (b.lastChild && b.lastChild.nodeType === 3) b.lastChild.data = b.lastChild.data.replace(/\n+$/, '');
        const d = this.fill(document.createElement('div')); if (b.firstChild) b.after(d); else b.replaceWith(d); this.caretTo(d);
      } else document.execCommand('insertLineBreak');
      this.changed(); return true;
    }
    if (k === 'div' && pre === '---' && !post) { const d = this.fill(document.createElement('div')); b.replaceWith(document.createElement('hr'), d); this.caretTo(d); this.changed(); return true; }
    const lead = (pre.match(/^[ \t\u00a0]+/) || [''])[0];
    if (k === 'div' && lead) {   // keep plain-text indentation; an indented empty line steps back to the margin
      if (!text.trim()) { b.textContent = ''; this.fill(b); this.caretTo(b); }
      else { const n = newBlock('div'); n.prepend(document.createTextNode(lead.replace(/ /g, '\u00a0'))); this.caretTo(n, false); if (post) { const c = document.createRange(); c.setStart(n.firstChild, lead.length); this.setSel(c); } if (n.lastChild.nodeName === 'BR') n.lastChild.remove(); }
      this.changed(); return true;
    }
    return false;
  },
  backspace() {   // at the start of a line: step out one level before joining lines
    const r = this.sel(); if (!r || !r.collapsed) return false; const b = this.cur(); if (!b || this.before_(b)) return false; const k = this.kind(b);
    if (k === 'div' || k === 'hr' || k === 'table') return false; this.mark();
    this.keepSel(map => { if (b.tagName === 'LI') this.outdentLi(b, map); else if (b.dataset.indent) { const v = b.dataset.indent - 1; if (v) b.dataset.indent = v; else b.removeAttribute('data-indent'); } else this.toDiv(b, map); mergeLists(this.root); });
    this.changed(); return true;
  },
  toggleCheck(line) { this.mark(); line.classList.toggle('done'); this.changed(); },

  /* Markdown while typing */
  onSpace() {
    const b = this.cur(); if (!b || !this.sel().collapsed) return false; const k = this.kind(b), pre = this.before_(b), m = pre.match(/^([ \u00a0]*)(\S+)$/); if (!m || !['div', 'ul', 'ol'].includes(k)) return false;
    const to = { '-': 'ul', '*': 'ul', '+': 'ul', '1.': 'ol', '1)': 'ol', '#': 'h1', '##': 'h2', '###': 'h3', '>': 'blockquote', '[]': 'todo', '[x]': 'todo', '?': 'ask', '[?]': 'ask' }[m[2]]; if (!to || (k !== 'div' && to !== 'todo' && to !== 'ask')) return false;
    this.mark(); const o = this.ownRange(b), r = this.sel(); o.setEnd(r.startContainer, r.startOffset); o.deleteContents(); this.fill(b); this.caretTo(b);
    const prev = b.previousElementSibling; this.setBlock(to, false); const c = this.cur();
    if (m[2] === '[x]' && c) c.classList.add('done');
    if (m[1].length > 1 && c) { if (c.tagName === 'LI' && isList(prev)) this.keepSel(() => { this.indentLi(c); mergeLists(this.root); }); else if (to === 'todo' || to === 'ask') c.dataset.indent = Math.min(4, m[1].length >> 1); }
    this.changed(); return true;
  },
  onInlineMark(ch) {
    const r = this.sel(); if (!r || !r.collapsed || r.startContainer.nodeType !== 3 || r.startContainer.parentElement.closest('code,pre')) return false;
    const t = r.startContainer, s = t.data.slice(0, r.startOffset);
    const rule = ch === '`' ? [/`([^`]+)$/, 1, 'code'] : ch === '~' ? [/~~([^~]+)~$/, 2, 's'] : /\*\*[^*]+\*$/.test(s) ? [/\*\*([^*\s][^*]*)\*$/, 2, 'strong'] : [/(?<![*\w])\*([^*\s][^*]*)$/, 1, 'em'];
    const m = s.match(rule[0]); if (!m || /\s$/.test(m[1])) return false; this.mark();
    const a = document.createRange(); a.setStart(t, m.index); a.setEnd(t, s.length); a.deleteContents();
    const e = document.createElement(rule[2]); e.textContent = m[1]; a.insertNode(e); const z = document.createTextNode('\u200b'); e.after(z); const c = document.createRange(); c.setStart(z, 1); this.setSel(c); this.changed(); return true;
  },

  /* Formatting */
  restoreIfLost() { if (this.id && (!this.sel() || document.activeElement !== this.root)) this.restore(); },
  fmt(cmd) { this.restoreIfLost(); this.mark(); document.execCommand(cmd); this.changed(); },
  code() {
    this.restoreIfLost(); const r = this.sel(); if (!r) return; this.mark(); const c = (r.startContainer.nodeType === 3 ? r.startContainer.parentElement : r.startContainer).closest('code');
    if (c) { this.keepSel(() => c.replaceWith(...c.childNodes)); } else if (!r.collapsed && this.picked().length === 1) { const e = document.createElement('code'); e.textContent = r.toString(); r.deleteContents(); r.insertNode(e); const n = document.createRange(); n.selectNodeContents(e); this.setSel(n); } else if (!r.collapsed) { this.setBlock('pre'); return; }
    this.changed();
  },
  async link() {
    this.restoreIfLost(); const r = this.sel(); if (!r) return; const a = (r.startContainer.nodeType === 3 ? r.startContainer.parentElement : r.startContainer).closest('a'), keep = r.cloneRange(), id = this.id;
    const url = await dialog({ title: a ? 'Edit link' : 'Add link', input: a ? a.href : '', placeholder: 'https://…', message: a ? 'Leave empty to remove the link.' : '', buttons: [{ label: 'Cancel', value: null }, { label: 'Save', value: true, primary: true }] });
    if (this.id !== id) return; this.root.focus({ preventScroll: true }); this.setSel(keep); if (url === null) return; this.mark();
    const href = /^[a-z]+:/i.test(url) ? url : 'https://' + url; if (url && !/^(https?|mailto|tel|file):/i.test(href)) { toast('That kind of link isn’t allowed'); return; }
    if (a) { if (url) a.href = href; else this.keepSel(() => a.replaceWith(...a.childNodes)); } else if (url) { if (keep.collapsed) document.execCommand('insertHTML', false, `<a href="${escapeHtml(href)}">${escapeHtml(url)}</a>`); else document.execCommand('createLink', false, href); }
    this.changed();
  },
  clear() { this.restoreIfLost(); this.mark(); document.execCommand('removeFormat'); document.execCommand('unlink'); this.changed(); },
  styleText(prop, value) {   // size or font: the selected words if any, otherwise the whole note
    const key = prop === 'font-size' ? 'fontSize' : 'fontFamily', val = prop === 'font-size' ? parseInt(value) : value;
    if (this.id) {
      this.restore(); const r = this.sel();
      if (r && !r.collapsed) {
        this.mark(); document.execCommand('fontName', false, 'akash-tmp');
        this.root.querySelectorAll('font[face="akash-tmp"], span[style*="akash-tmp"]').forEach(f => { const s = document.createElement('span'); if (f.getAttribute('style')) s.setAttribute('style', f.getAttribute('style')); s.style.removeProperty('font-family'); s.style[key] = prop === 'font-size' ? val + 'px' : val; s.append(...f.childNodes); f.replaceWith(s); });
        this.changed(); return;
      }
    }
    const items = this.id ? [this.item] : selectedItems().filter(i => i.type === 'text' || i.type === 'shape'); if (!items.length) return; if (!this.id) pushUndo();
    items.forEach(i => { i[key] = val; i.modifiedAt = Date.now(); itemElements.get(i.id).style[key] = prop === 'font-size' ? val + 'px' : val; if (i.id !== this.id && i.type === 'text') fitNote(i); });
    if (!this.id) { renderAll(); scheduleSave(); }
    if (this.id) this.changed(); else renderAll(); scheduleSave();
  },
  refresh() {   // reflect the caret's formatting in the toolbar
    if (!this.id || !this.sel()) return; const b = this.cur(), k = this.kind(b); if (document.activeElement !== $('fmt-block')) $('fmt-block').value = k;
    const q = (c) => { try { return document.queryCommandState(c); } catch (e) { return false; } }, n = this.sel().startContainer, inEl = (s) => !!(n.nodeType === 3 ? n.parentElement : n).closest(s);
    const on = { bold: q('bold'), italic: q('italic'), underline: q('underline') && !inEl('a'), strike: q('strikeThrough') && !inEl('.cb-line.done'), code: inEl('code'), link: inEl('a'), bullets: k === 'ul', numbers: k === 'ol', todo: k === 'todo', ask: k === 'ask' };
    document.querySelectorAll('#edit-controls .fmt-btn').forEach(x => x.classList.toggle('active', !!on[x.dataset.cmd]));
  },

  /* Paste: inserted exactly once, in the note's own style */
  paste(cd) {
    const plainOnly = this.plainPaste; this.plainPaste = false;
    const files = [...cd.files].filter(f => f.type.startsWith('image/')), html = plainOnly ? '' : cd.getData('text/html'), text = cd.getData('text/plain').replace(/\r\n?/g, '\n');
    if (files.length && !text) { attachImagesToNote(this.item, files); return; }
    if (!text && !html) return;
    const r = this.sel(); if (!r) return; this.mark(); const inPre = this.kind(this.cur()) === 'pre' || (r.startContainer.nodeType === 3 ? r.startContainer.parentElement : r.startContainer).closest('code');
    if (inPre) { document.execCommand('insertText', false, text); this.changed(); return; }
    if (!r.collapsed && /^https?:\/\/\S+$/.test(text.trim())) { document.execCommand('createLink', false, text.trim()); getSelection().collapseToEnd(); this.changed(); return; }
    let dom;
    if (html && html.trim()) dom = fragment(cleanPastedHtml(html));
    else if (!plainOnly && looksLikeMarkdown(text)) dom = fragment(markdownToHtml(text));
    else dom = fragment(text.split('\n').map(l => `<div>${escapeHtml(l) || '<br>'}</div>`).join(''));
    if (!plainOnly) dom.innerHTML = linkifyHtml(dom.innerHTML);
    if (!r.collapsed) document.execCommand('delete');
    this.insertBlocks([...dom.childNodes]); this.changed();
    if (text.length > 400 && mayLayout(this.item) && isTooTall(this.item)) { bestFit(this.item, this.el); place(this.el, this.item); if (!this.item.manualH) showWhole([this.item], false); this.reveal(); }
  },
  insertBlocks(nodes) {
    while (nodes.length > 1 && !nodes[nodes.length - 1].textContent.trim() && nodes[nodes.length - 1].nodeName === 'DIV') nodes.pop();
    const inlineOnly = nodes.length === 1 && /^(DIV|P)$/.test(nodes[0].nodeName) && !nodes[0].className, b = this.cur(), r = this.sel(); if (!b || !r) return;
    if (inlineOnly) { // single line: goes in at the caret
      const f = document.createDocumentFragment(); f.append(...nodes[0].childNodes); const last = f.lastChild; if (!last) return; if (b.childNodes.length === 1 && b.firstChild.nodeName === 'BR') { b.firstChild.remove(); this.caretTo(b); }
      const at = this.sel(); at.insertNode(f); const c = document.createRange(); c.setStartAfter(last); this.setSel(c); return; }
    const tail = this.ownRange(b); tail.setStart(r.startContainer, r.startOffset); const rest = tail.extractContents(), hasRest = !!rest.textContent.trim(); let last;
    if (b.tagName === 'LI' && nodes.every(n => isList(n) || (/^(DIV|P)$/.test(n.nodeName)))) {   // into a list: lines become bullets at this level
      const lis = nodes.flatMap(n => isList(n) ? [...n.children] : n.classList.contains('cb-line') || n.textContent.trim() ? [Object.assign(document.createElement('li'), { innerHTML: n.innerHTML })] : []); if (!lis.length) return;
      let ref = b; lis.forEach(li => { ref.after(li); ref = li; }); last = ref; const subs = [...b.children].filter(isList); subs.forEach(s => last.append(s));
      if (!this.own(b).trim()) b.remove(); if (hasRest) { const li = document.createElement('li'); li.append(rest); last.after(li); }
    } else {
      let top = b; while (top.parentNode !== this.root) top = top.parentNode; let ref = top; if (!this.own(b).trim() && b === top) ref = top; nodes.forEach(n => { ref.after(n); ref = n; }); last = ref;
      if (hasRest) { const d = document.createElement(b.tagName === 'LI' ? 'div' : b.tagName); d.className = b.className; d.append(rest); last.after(d); }
      if (b === top && !this.own(b).trim()) b.remove(); else this.fill(b);
    }
    this.fill(last.nodeType === 1 && !isList(last) && !/^(HR|TABLE)$/.test(last.tagName) ? last : document.createElement('div')); mergeLists(this.root);
    if (/^(HR|TABLE)$/.test(last.nodeName)) { const d = last.nextElementSibling || this.fill(document.createElement('div')); last.after(d); this.caretTo(d); } else if (this.root.contains(last)) this.caretTo(last, false); else this.caretTo(this.root.lastChild, false);
  }
};
function fitNote(item, el = itemElements.get(item.id), shrink = false) {
  if (!el || item.collapsed) return; const tc = el.querySelector('.text-content'), hid = el.style.display; el.style.display = '';
  if (item.autoSize) { tc.style.width = 'max-content'; const w = tc.offsetWidth + 4; tc.style.width = ''; item.width = clamp(w, shrink ? 160 : item.width, 560); el.style.width = item.width + 'px'; }
  if (!item.manualH) { const h = el.style.height; el.style.minHeight = '0'; el.style.height = 'auto'; tc.style.height = 'auto'; item.height = Math.max(44, Math.ceil(parseFloat(getComputedStyle(el).height) - 0.05)); tc.style.height = ''; el.style.height = h; el.style.minHeight = ''; }
  el.style.display = hid;
}
function setCols(el, n) { const tc = el.querySelector('.text-content'); if (n > 1) tc.dataset.cols = n; else delete tc.dataset.cols; }
// Room for one note on this screen at 100% zoom (leaving space for its tags)
const readArea = () => { const a = clearArea(); return { w: Math.max(320, a.r - a.l - 40), h: Math.max(240, innerHeight - 84 - a.t - 44) }; };
const isTooTall = (item) => item.height > readArea().h * 0.75;
const mayLayout = (item) => item.autoSize !== false || item.layout === 'auto';   // never override a size set by hand
/* Best shape for a long note: one comfortable column, then a wider one, then 2 or 3 columns.
   If it can't fit the screen at all, a screen-high page that scrolls (scroll over it). */
function bestFit(item, el = itemElements.get(item.id)) {
  if (!el || item.type !== 'text') return; const a = readArea(); delete item.manualH; item.collapsed = false; el.classList.remove('collapsed');
  item.autoSize = true; delete item.cols; setCols(el, 1); item.width = 160; fitNote(item, el);
  if (!isTooTall(item)) { delete item.layout; return; }
  item.autoSize = false; item.layout = 'auto';
  const tryFit = (cols, width, max) => { item.cols = cols; item.width = Math.round(Math.min(width, a.w)); setCols(el, cols); el.style.width = item.width + 'px'; fitNote(item, el); return item.height <= max; };
  const shapes = [[1, 560, 0.75], [1, 700, 0.8], [2, 860, 0.9], [2, 1040, 1], [3, 1240, 1], [3, 1500, 1]].filter(([c, w]) => c === 1 || Math.min(w, a.w) / c >= 320);
  if (!shapes.some(([c, w, k]) => tryFit(c, w, a.h * k))) { tryFit(1, 760, 0); item.manualH = true; item.height = a.h; }
  if (item.cols === 1) delete item.cols;
}
function showWhole(items, animate = true) {   // bring notes fully on screen, moving as little as possible
  const b = bounds(items), a = clearArea(), z = state.zoom; if ((b.r - b.l) * z > a.r - a.l || (b.b - b.t) * z > a.b - a.t) { zoomToSelection(items, 1); return; }
  const x = b.l * z + state.pan.x, y = b.t * z + state.pan.y, X = clamp(x, a.l + 4, a.r - 4 - (b.r - b.l) * z), Y = clamp(y, a.t + 4, Math.max(a.t + 4, a.b - 4 - (b.b - b.t) * z));
  if (X !== x || Y !== y) setView({ x: state.pan.x + X - x, y: state.pan.y + Y - y }, z, animate);
}
function bestFitSelection() {
  const t = editable().filter(i => i.type === 'text'); if (!t.length) { toast('Select a note first', 1400); return; }
  pushUndo(); t.forEach(i => bestFit(i)); renderAll(); showWhole(t); scheduleSave(); if (t.some(i => i.manualH)) toast('Too long for one screen: scroll over the note to read on');
}
function setColumns(items, n) {
  pushUndo(); const a = readArea(); items.forEach(i => { delete i.manualH; delete i.layout; i.autoSize = false; const per = clamp(i.width / (i.cols || 1), 320, 560); if (n > 1) i.cols = n; else delete i.cols; i.width = Math.round(n > 1 ? Math.max(n * 240, Math.min(per * n, a.w)) : per); const el = itemElements.get(i.id); setCols(el, n); el.style.width = i.width + 'px'; fitNote(i, el); });
  renderAll(); showWhole(items); scheduleSave();
}
function addText(x, y, extra = {}) {
  if (isPointInLockedFrame(x, y)) { toast('That spot is inside a locked frame'); return; }
  Ed.finish(); const before = snapshot();
  const item = { id: uid(), type: 'text', x, y, width: 320, height: 44, autoSize: true, content: '', contentHtml: '', tags: [], createdAt: Date.now(), modifiedAt: Date.now(), ...extra };
  state.items.push(item); if (item.linkedImageId) byId(item.linkedImageId).noteItemId = item.id;
  selectItem(item.id); renderAll(); Ed.start(item.id, { before, isNew: true, caret: 'start' }); return item;
}

/* One set of listeners for every note, for the life of the page */
const inEditor = (e) => Ed.id && Ed.root.contains(e.target.nodeType === 3 ? e.target.parentNode : e.target);
document.addEventListener('beforeinput', (e) => {
  if (!inEditor(e) || e.isComposing) return; const t = e.inputType;
  if (t === 'historyUndo') { e.preventDefault(); Ed.undo(); return; } if (t === 'historyRedo') { e.preventDefault(); Ed.redoEdit(); return; }
  if (t === 'insertText' && e.data === ' ' && Ed.onSpace()) { e.preventDefault(); return; }
  if (t === 'insertText' && '*`~'.includes(e.data) && Ed.onInlineMark(e.data)) { e.preventDefault(); return; }
  if (t === 'insertParagraph' && Ed.enter()) { e.preventDefault(); return; }
  Ed.mark(t === 'insertText' ? (e.data === ' ' ? 'space' : 'type') : t.startsWith('delete') ? 'delete' : 'op');
});
document.addEventListener('input', (e) => { if (!inEditor(e)) return; if (!Ed.root.firstElementChild) { const t = Ed.root.textContent; normalizeNote(Ed.root); Ed.caretTo(Ed.root.lastChild, !t); } Ed.changed(); Popup.check(); });
document.addEventListener('paste', (e) => { if (inEditor(e)) { e.preventDefault(); e.stopImmediatePropagation(); Ed.paste(e.clipboardData); } }, true);
document.addEventListener('drop', (e) => { if (inEditor(e) && !e.dataTransfer.files.length) { Ed.mark(); setTimeout(() => { normalizeNote(Ed.root); Ed.changed(); }); } }, true);
let navKeyAt = 0;
document.addEventListener('selectionchange', () => { if (!Ed.id) return; const r = Ed.sel(); if (!r) return; Ed.range = r.cloneRange(); Ed.refresh(); if (Date.now() - navKeyAt < 120) Ed.reveal(); if (Popup.open) Popup.check(); });

/* ── "/" block menu and "#" tag suggestions at the caret ── */
const Popup = {
  open: false, items: [], idx: 0, kind: '', len: 0, muted: '',
  blocks: [['Text', 'div', ''], ['Heading 1', 'h1', '#'], ['Heading 2', 'h2', '##'], ['Heading 3', 'h3', '###'], ['To-do', 'todo', '[]'], ['Follow-up', 'ask', '?'], ['Bullet list', 'ul', '-'], ['Numbered list', 'ol', '1.'], ['Quote', 'blockquote', '>'], ['Code block', 'pre', ''], ['Divider', 'hr', '---'], ['Today’s date', 'date', ''], ['Time now', 'time', '']],
  check() {
    const r = Ed.sel(), b = Ed.cur(); if (!r || !r.collapsed || !b || Ed.kind(b) === 'pre') return this.close(); const t = Ed.before_(b); let m;
    if (t === this.muted) return; this.muted = '';
    if ((m = t.match(/^\/([\w ]{0,14})$/))) { const q = m[1].toLowerCase(); this.show('/', m[0].length, this.blocks.filter(x => (x[0] + ' ' + x[0].replace('-', '')).toLowerCase().includes(q)).map(x => ({ label: x[0], hint: x[2], run: () => this.block(x[1]) }))); }
    else if ((m = t.match(/(?:^|[\s(,;:])@([\p{L}\p{N}_-]*)$/u))) { const q = m[1].toLowerCase(); this.show('@', m[1].length, allPeople().filter(x => x.startsWith(q) && x !== q).slice(0, 8).map(x => ({ label: personLabel(x), hint: 'Tab', run: () => { Ed.mark(); this.eat(this.len); document.execCommand('insertText', false, personLabel(x).slice(1) + ' '); } }))); }
    else if ((m = t.match(/(?:^|[\s(])#(\p{L}[\p{L}\p{N}_\/-]*)$/u))) { const q = m[1].toLowerCase(); this.show('#', m[1].length, allExistingTags().filter(x => !/\s/.test(x) && x.toLowerCase().startsWith(q) && x.toLowerCase() !== q).slice(0, 8).map(x => ({ label: '#' + x, hint: 'Tab', run: () => { Ed.mark(); this.eat(this.len); document.execCommand('insertText', false, x + ' '); } }))); }
    else this.close();
  },
  show(kind, len, items) {
    if (!items.length) return this.close(); this.kind = kind; this.len = len; this.items = items; this.idx = clamp(this.open ? this.idx : 0, 0, items.length - 1); this.open = true;
    let m = $('caret-menu'); if (!m) { m = el_('div', 'menu'); m.id = 'caret-menu'; document.body.appendChild(m); m.onmousedown = e => e.preventDefault(); } m.innerHTML = '';
    items.forEach((it, i) => { const b = el_('button', 'mi' + (i === this.idx ? ' active' : '')); b.append(el_('span', '', it.label), el_('span', 'mk', it.hint)); b.onclick = () => this.pick(i); m.appendChild(b); }); m.style.display = ''; this.place();
  },
  place() { const m = $('caret-menu'), r = Ed.id && Ed.caretRect(); if (!r) return this.close(); const h = m.offsetHeight; m.style.left = clamp(r.left, 8, innerWidth - m.offsetWidth - 8) + 'px'; m.style.top = (r.bottom + h + 12 > innerHeight ? r.top - h - 6 : r.bottom + 6) + 'px'; },
  eat(n) { const r = Ed.sel(), t = r.startContainer; if (t.nodeType === 3 && r.startOffset >= n) { const d = document.createRange(); d.setStart(t, r.startOffset - n); d.setEnd(t, r.startOffset); Ed.setSel(d); document.execCommand('delete'); } },
  block(kind) {
    Ed.mark(); const b = Ed.cur(), o = Ed.ownRange(b), r = Ed.sel(); o.setEnd(r.startContainer, r.startOffset); o.deleteContents(); Ed.fill(b); Ed.caretTo(b); const d = new Date();
    if (kind === 'date') document.execCommand('insertText', false, d.toLocaleDateString(undefined, { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' }) + ' ');
    else if (kind === 'time') document.execCommand('insertText', false, currentTimeStr() + ' ');
    else if (kind === 'hr') { let t = b; while (t.parentNode !== Ed.root) t = t.parentNode; const h = document.createElement('hr'); if (t === b && !Ed.own(b)) { b.before(h); } else { const n = Ed.fill(document.createElement('div')); t.after(h, n); Ed.caretTo(n); } Ed.changed(); }
    else Ed.setBlock(kind, false); Ed.changed();
  },
  pick(i = this.idx) { const it = this.items[i]; this.close(); if (it) it.run(); },
  key(e) {
    if (!this.open) return false;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { this.idx = (this.idx + (e.key === 'ArrowDown' ? 1 : -1) + this.items.length) % this.items.length; [...$('caret-menu').children].forEach((c, i) => { c.classList.toggle('active', i === this.idx); if (i === this.idx) c.scrollIntoView({ block: 'nearest' }); }); return true; }
    if (e.key === 'Tab' || (e.key === 'Enter' && this.kind === '/')) { this.pick(); return true; }
    if (e.key === 'Escape') { this.muted = Ed.before_(Ed.cur()); this.close(); return true; }
    return false;
  },
  close() { this.open = false; const m = $('caret-menu'); if (m) m.style.display = 'none'; }
};
