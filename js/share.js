/* Ak@sh · js/share.js
   Share: one whiteboard, two people, for as long as the session lasts.
   Plain scripts loaded in order by index.html: top-level names are shared between the files. */
'use strict';

/* ── Sharing a whiteboard ──
   The two browsers talk directly (WebRTC data channel, encrypted by the browser). There is no server of ours in between:
   the invite link and the reply code carry what the browsers need to find each other, and the two people pass them along
   themselves, by text or chat. The only outside request is an address lookup (STUN), which sees the two IP addresses and nothing else.

   The shared whiteboard is a tab marked `temp`: it is left out of canvas.json, its pictures stay in memory, and it is removed
   when the session ends. The person who joins has no folder at all (MemoryStorage).

   What travels: each item of the shared tab, whole, whenever it changes (last change wins); deletions; the stacking order;
   pictures on request; the pointer position. Everything received is checked by cleanItem before it is used, and note HTML
   goes through sanitizeHtml when it is drawn, like everything else. */
const SHARE_TYPES = new Set(['text', 'image', 'frame', 'shape', 'line', 'draw']);   // files and links to other canvases stay on the computer they are on
const SAFE_FILE = /^[\w-][\w.-]{0,79}$/, SAFE_MIME = /^image\/(png|jpeg|gif|webp|svg\+xml)$/;
const PATIENCE = 5 * 60000, BEAT = 4000;   // how long to wait for a browser that has gone quiet, and how often each side says "still here"
const FRAME = 15000, MAX_MESSAGE = 40e6, MAX_ITEMS = 5000;
const STUN = [{ urls: 'stun:stun.l.google.com:19302' }];
const SHARE_BUILD = ((document.currentScript && document.currentScript.src) || '').split('?v=')[1] || 'local';
// For the debug report: what kind of address, never the address itself
const addrKind = (a) => !a ? 'hidden' : /\.local$/.test(a) ? 'hidden (mdns)' : a.includes(':') ? (/^f[cd]/i.test(a) ? 'ipv6 private' : /^fe80/i.test(a) ? 'ipv6 link-local' : 'ipv6 public') : /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a) ? 'ipv4 home/office network' : /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(a) ? 'ipv4 carrier or VPN range (100.64/10)' : /^169\.254\./.test(a) ? 'ipv4 link-local' : 'ipv4 public';
const sdpCandidates = (sdp) => (String(sdp || '').match(/^a=candidate:.*$/gm) || []).map(l => { const p = l.split(' '), typ = (/ typ (\w+)/.exec(l) || [])[1]; return `${typ}/${(p[2] || '').toLowerCase()} ${addrKind(p[4])}`; });
const tally = (list) => { const m = new Map(); list.forEach(x => m.set(x, (m.get(x) || 0) + 1)); return [...m].map(([k, n]) => (n > 1 ? n + '× ' : '') + k).join('; ') || 'none'; };

// A workspace that lives only in this tab's memory: what the person who joins gets
class MemoryStorage {
  constructor(name) {
    const none = async () => { const e = new Error('Nothing is kept on disk in a shared session'); e.name = 'NotFoundError'; throw e; };
    this.dir = { name, getFileHandle: none, getDirectoryHandle: none }; this.urlCache = new Map(); this.lastMod = null;
  }
  async readText() { return null; } async readDoc() { return { items: [] }; } async loadImages() {} async changedOnDisk() { return false; }
  release() { this.urlCache.forEach(u => URL.revokeObjectURL(u)); this.urlCache.clear(); }
  saveCanvas() { return Promise.resolve(); }
  async writeTo() { throw new Error('a shared session keeps no files'); }
  async readFrom(folder, name) { const b = Share.blobs.get(name); if (!b) throw new Error('not here'); return b; }
  async writeImage(name, blob) { Share.keep(name, blob, this); }
  getImageUrl(name) { return this.urlCache.get(name); }
  async listBackups() { return []; } async dailyBackup() {}
}

const b64u = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function pipe(bytes, stream) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer()); }
// The connection details a browser offers (or answers with), squeezed into text that fits in a message
async function packSdp(d) { return (d.type === 'offer' ? 'o' : 'a') + b64u(await pipe(new TextEncoder().encode(d.sdp), new CompressionStream('deflate-raw'))); }
async function unpackSdp(text) {
  const code = (String(text).match(/[A-Za-z0-9_-]{60,}/g) || []).sort((a, b) => b.length - a.length)[0]; if (!code) throw new Error('no code in that text');
  const type = code[0] === 'o' ? 'offer' : code[0] === 'a' ? 'answer' : null; if (!type) throw new Error('not a code from Ak@sh');
  return { type, sdp: new TextDecoder().decode(await pipe(unb64(code.slice(1)), new DecompressionStream('deflate-raw'))) };
}
function cleanItem(i) {   // an item from the other side, or null when it can't be trusted
  if (!i || typeof i !== 'object' || Array.isArray(i) || typeof i.id !== 'string' || !/^[\w-]{1,40}$/.test(i.id) || !SHARE_TYPES.has(i.type)) return null;
  for (const k of ['x', 'y', 'width', 'height']) if (!Number.isFinite(i[k])) return null;
  i.width = clamp(i.width, 0, 2e4); i.height = clamp(i.height, 0, 2e4);
  if (i.type === 'image' && !(typeof i.file === 'string' && SAFE_FILE.test(i.file))) return null;
  if (i.type === 'draw' && !(Array.isArray(i.pts) && i.pts.length <= 2e4 && i.pts.every(Number.isFinite))) return null;
  i.tags = (Array.isArray(i.tags) ? i.tags : []).filter(t => typeof t === 'string' && t.length < 80).slice(0, 40);
  ['content', 'contentHtml', 'text', 'title', 'kind', 'stroke', 'dash', 'head', 'bgColor', 'fontFamily', 'fromId', 'toId', 'noteItemId', 'linkedImageId', 'originalName'].forEach(k => { if (k in i && typeof i[k] !== 'string') delete i[k]; });
  if ('marks' in i && !Array.isArray(i.marks)) delete i.marks; if (i.type !== 'image') delete i.file; delete i.locked;
  return i;
}

const Share = {
  state: 'off',          // off · inviting (codes are being exchanged) · connected · alone (host only: the other person left)
  role: null,            // host · guest
  board: null, pc: null, dc: null, code: '', link: '', error: '',
  shadow: new Map(), order: '', blobs: new Map(), wanted: new Set(), out: [], parts: new Map(), seq: 0, timer: null, beat: null, giveUp: null, missed: 0, away: false, waiting: false, curAt: 0, curOn: false,
  get on() { return this.state !== 'off'; },
  /* A short diary of the connection, for the "Copy debug info" button. It holds states and kinds of address: no addresses, no codes, nothing from the whiteboard. */
  log: [], t0: Date.now(),
  note(text) { this.log.push(Math.round((Date.now() - this.t0) / 1000) + 's ' + text); if (this.log.length > 120) this.log.splice(20, 1); },
  async debugText() {
    const pc = this.pc, out = ['Ak@sh share debug', 'build ' + SHARE_BUILD + ' · ' + new Date().toISOString(), 'browser: ' + navigator.userAgent, `page: ${location.protocol}//${location.host} · visible=${document.visibilityState} · online=${navigator.onLine}` + (navigator.connection && navigator.connection.type ? ' · network=' + navigator.connection.type : ''),
      `role=${this.role} state=${this.state} waiting=${!!this.waiting} away=${this.away} missed=${this.missed} error=${this.error ? 'yes' : 'no'}`];
    if (!pc) out.push('connection: none');
    else {
      out.push(`connection=${pc.connectionState} ice=${pc.iceConnectionState} gathering=${pc.iceGatheringState} signaling=${pc.signalingState} channel=${this.dc ? this.dc.readyState : 'none'}`);
      out.push('my addresses: ' + tally(sdpCandidates(pc.localDescription && pc.localDescription.sdp))); out.push('their addresses: ' + (pc.remoteDescription ? tally(sdpCandidates(pc.remoteDescription.sdp)) : 'not known yet'));
      try { const st = await pc.getStats(), pairs = []; st.forEach(r => { if (r.type !== 'candidate-pair') return; const l = st.get(r.localCandidateId) || {}, m = st.get(r.remoteCandidateId) || {}; pairs.push(`${r.state}${r.nominated ? ' (in use)' : ''}: ${l.candidateType}/${l.protocol} ${addrKind(l.address || l.ip)} -> ${m.candidateType}/${m.protocol} ${addrKind(m.address || m.ip)}` + (r.requestsSent != null ? ` sent=${r.requestsSent} answered=${r.responsesReceived} heard=${r.requestsReceived}` : '')); }); out.push('routes tried: ' + (pairs.length ? '' : 'none')); pairs.slice(0, 40).forEach(p => out.push('  ' + p)); } catch (e) { out.push('routes: ' + e.message); }
    }
    out.push('diary:'); this.log.forEach(l => out.push('  ' + l)); if (this.lastTry) out.push('', '--- the attempt that was given up, as it stood then ---', this.lastTry); return out.join('\n');
  },
  async copyDebug() {
    const text = await this.debugText();
    try { await navigator.clipboard.writeText(text); toast('Debug info copied. It has no addresses and nothing from the whiteboard.', 3200); }
    catch (e) { const p = $('share-panel'); let t = p.querySelector('textarea'); if (!t) { t = document.createElement('textarea'); t.className = 'sp-debug'; t.readOnly = true; p.appendChild(t); } t.value = text; t.focus(); t.select(); toast('Select all of it and copy'); }
  },
  holds() { return this.on && this.role === 'host' && !!this.board && boardId === this.board.id; },   // is the tab on screen the shared one (host)
  items() { return this.board && boardId === this.board.id ? state.items : this.board ? this.board.items : []; },
  keep(name, blob, st = storage) { this.blobs.set(name, blob); const old = st.urlCache.get(name); if (old) URL.revokeObjectURL(old); st.urlCache.set(name, URL.createObjectURL(blob)); },

  /* Starting and joining */
  async open() {
    if (this.on) { this.panel(true); return; }
    if (!storage) { toast('Open a workspace first'); return; }
    if (!window.RTCPeerConnection || !window.CompressionStream) { toast('This browser can’t share a whiteboard. Use a current Chrome, Edge, Firefox or Safari.', 5000); return; }
    this.role = 'host'; this.board = newBoard({ id: 'shared_' + uid(), name: 'Shared whiteboard', temp: true });
    boards.push(this.board); pushNavHistory(); switchBoard(this.board.id); await this.invite();
  },
  peer() {
    this.closePeer(); const pc = this.pc = new RTCPeerConnection({ iceServers: STUN });
    // "failed" is not the end: a phone suspends the page while its owner is in another app, and the two browsers find each other again
    // when it comes back. So the connection is kept, and patience runs out by the clock instead (see accept and the heartbeat).
    pc.onconnectionstatechange = () => { this.note('connection=' + pc.connectionState); if (pc === this.pc) this.panelIfOpen(); };
    pc.oniceconnectionstatechange = () => this.note('ice=' + pc.iceConnectionState); pc.onicegatheringstatechange = () => this.note('gathering=' + pc.iceGatheringState); pc.onsignalingstatechange = () => this.note('signaling=' + pc.signalingState);
    pc.onicecandidate = (e) => this.note(e.candidate ? 'found my address: ' + e.candidate.type + '/' + e.candidate.protocol + ' ' + addrKind(e.candidate.address) : 'address search finished');
    pc.onicecandidateerror = (e) => this.note(`address lookup problem ${e.errorCode} ${String(e.errorText || '').slice(0, 60)} (${String(e.url || '').split(':')[0]})`);
    return pc;
  },
  gathered(pc) { return new Promise(resolve => { if (pc.iceGatheringState === 'complete') return resolve(); const done = () => { pc.removeEventListener('icegatheringstatechange', check); resolve(); }, check = () => { if (pc.iceGatheringState === 'complete') done(); }; pc.addEventListener('icegatheringstatechange', check); setTimeout(done, 5000); }); },
  async invite() {   // host: a fresh invite link (the old one stops working)
    this.note('host: new invite'); const why = this.error; this.state = 'inviting'; this.code = this.link = ''; this.error = why; this.panel(true);
    try {
      const pc = this.peer(); this.wire(pc.createDataChannel('akash', { ordered: true }));
      await pc.setLocalDescription(await pc.createOffer()); await this.gathered(pc); if (pc !== this.pc) return;
      this.code = await packSdp(pc.localDescription); this.note('invite ready, ' + this.code.length + ' characters'); this.link = location.href.split('#')[0] + '#join=' + this.code;
    } catch (e) { this.error = 'Could not prepare an invite: ' + e.message; }
    this.panel(true);
  },
  async accept(text) {   // host: the reply code came back
    if (!this.pc) { await this.invite(); return; }
    this.note('reply pasted, ' + String(text).trim().length + ' characters');
    try { const d = await unpackSdp(text); if (d.type !== 'answer') throw new Error('that is an invite, not a reply. Paste the code the other person sent back'); await this.pc.setRemoteDescription(d); this.error = ''; this.waiting = true; const pc = this.pc;
      clearTimeout(this.giveUp); this.giveUp = setTimeout(async () => { if (pc !== this.pc || this.state !== 'inviting') return; this.note('gave up waiting'); this.lastTry = ''; this.lastTry = await this.debugText().catch(() => ''); this.error = 'Still not connected after ' + PATIENCE / 60000 + ' minutes. If the other person had the whiteboard page open the whole time, one of the two networks is blocking direct connections (some company, hotel and mobile networks do): try another network. Here is a new link to try again.'; this.invite(); }, PATIENCE); }
    catch (e) { this.note('reply refused: ' + e.message); this.error = 'That reply code didn’t work: ' + e.message; }
    this.panel(true);
  },
  async join(code) {   // guest: opened an invite link
    if (!window.RTCPeerConnection || !window.CompressionStream) { await dialog({ title: 'This browser can’t join', message: 'Open the link in a current Chrome, Edge, Firefox or Safari.', buttons: [{ label: 'OK', value: true, primary: true }] }); return; }
    let offer; try { offer = await unpackSdp(code); if (offer.type !== 'offer') throw new Error('wrong kind of code'); } catch (e) { await dialog({ title: 'This invite can’t be read', message: 'The link is incomplete or was changed on the way. Ask for it again.', buttons: [{ label: 'OK', value: true, primary: true }] }); return; }
    if (!await bootCanvas(new MemoryStorage('Shared whiteboard'), null)) return;
    this.role = 'guest'; this.board = boards[0]; this.board.name = 'Shared whiteboard'; this.board.temp = true; renderTabs();
    this.note('guest: opened an invite'); this.state = 'inviting'; this.code = this.error = ''; document.body.classList.add('guest'); this.panel(true);
    try {
      const pc = this.peer(); pc.ondatachannel = (e) => this.wire(e.channel);
      await pc.setRemoteDescription(offer); await pc.setLocalDescription(await pc.createAnswer()); await this.gathered(pc); if (pc !== this.pc) return;
      this.code = await packSdp(pc.localDescription); this.note('reply ready, ' + this.code.length + ' characters');
    } catch (e) { this.note('could not answer: ' + e.message); this.error = 'This invite no longer works. Ask for a new one. (' + e.message + ')'; }
    this.panel(true);
  },
  wire(dc) {
    this.dc = dc; dc.binaryType = 'arraybuffer';
    dc.onopen = () => { if (dc === this.dc) this.connected(); };
    dc.onmessage = (e) => { if (dc === this.dc) this.frame(e.data); };
    dc.onclose = () => { if (dc === this.dc) this.lost(); };
  },
  connected() {
    this.note('CONNECTED'); this.state = 'connected'; this.waiting = false; this.error = ''; this.missed = 0; this.away = false; clearTimeout(this.giveUp); this.out = []; this.parts.clear(); this.wanted.clear();
    if (this.role === 'host') { this.send({ t: 'hello', v: 1, name: this.board.name, items: this.items().filter(i => SHARE_TYPES.has(i.type)) }); this.remember(); }
    // Counted in beats, not by the clock: a page that was suspended has not missed anything it could have heard
    clearInterval(this.beat); this.beat = setInterval(() => { this.send({ t: 'ping' }); if (++this.missed * BEAT > PATIENCE) { this.lost(); return; } const away = this.missed >= 3; if (away !== this.away) { this.note('other side quiet'); this.away = away; this.button(); this.panel(away); if (away) toast('The other person’s browser has gone quiet. Waiting for it to come back…', 4000); } }, BEAT);
    this.panel(false); this.button(); renderTabs(); toast(this.role === 'host' ? 'Connected. You are both on the shared whiteboard.' : 'Connected. You can both draw and write here.', 3200);
  },
  remember() { this.shadow = new Map(this.items().filter(i => SHARE_TYPES.has(i.type)).map(i => [i.id, JSON.stringify(i)])); this.order = [...this.shadow.keys()].join(' '); },

  /* Messages: JSON, cut into frames small enough for any browser. Frame = message number, part, parts (3 × 4 bytes), then the bytes. */
  send(obj) {
    if (!this.dc || this.dc.readyState !== 'open') return;
    const bytes = new TextEncoder().encode(JSON.stringify(obj)), n = Math.max(1, Math.ceil(bytes.length / FRAME)), id = ++this.seq;
    for (let k = 0; k < n; k++) { const part = bytes.subarray(k * FRAME, (k + 1) * FRAME), f = new Uint8Array(12 + part.length); new DataView(f.buffer).setUint32(0, id); new DataView(f.buffer).setUint32(4, k); new DataView(f.buffer).setUint32(8, n); f.set(part, 12); this.out.push(f); }
    this.pump();
  },
  async pump() {
    if (this.pumping) return; this.pumping = true;
    try { while (this.out.length && this.dc && this.dc.readyState === 'open') { if (this.dc.bufferedAmount > 1 << 20) { await new Promise(r => setTimeout(r, 25)); continue; } this.dc.send(this.out.shift()); } }
    catch (e) { console.warn('Share: send failed', e); } finally { this.pumping = false; }
  },
  frame(buf) {
    if (!(buf instanceof ArrayBuffer) || buf.byteLength < 12) return; this.missed = 0; if (this.away) { this.note('other side back'); this.away = false; this.button(); this.panel(false); toast('The other person is back.', 2000); }
    const v = new DataView(buf), id = v.getUint32(0), k = v.getUint32(4), n = v.getUint32(8), data = new Uint8Array(buf, 12); let bytes = data;
    if (n > 1) {
      if (n * FRAME > MAX_MESSAGE || k >= n) return; let p = this.parts.get(id); if (!p) { if (this.parts.size > 8) this.parts.clear(); p = { got: 0, list: new Array(n) }; this.parts.set(id, p); }
      if (p.list.length !== n || p.list[k]) return; p.list[k] = data; if (++p.got < n) return; this.parts.delete(id);
      bytes = new Uint8Array(p.list.reduce((s, x) => s + x.length, 0)); let at = 0; p.list.forEach(x => { bytes.set(x, at); at += x.length; });
    }
    let m; try { m = JSON.parse(new TextDecoder().decode(bytes), (key, val) => key === '__proto__' ? undefined : val); } catch (e) { return; }
    if (m && typeof m === 'object') this.got(m);
  },
  got(m) {
    if (m.t === 'ops') this.apply(m);
    else if (m.t === 'hello' && this.role === 'guest') { if (typeof m.name === 'string') { this.board.name = m.name.slice(0, 60); renderTabs(); } this.apply({ set: m.items, all: true }); }
    else if (m.t === 'cur') this.cursor(m);
    else if (m.t === 'want') this.sendImage(m.file);
    else if (m.t === 'img') this.gotImage(m);
    else if (m.t === 'bye') { this.note('other side said goodbye'); this.ended('The other person ended the session.'); }
  },

  /* Changes, out and in */
  changed() { if (this.state === 'connected' && !this.timer) this.timer = setTimeout(() => { this.timer = null; this.flush(); }, 70); },
  flush() {
    if (this.state !== 'connected') return; if (Ed.id && boardId === this.board.id) Ed.sync();
    const seen = [], set = [];
    for (const i of this.items()) { if (!SHARE_TYPES.has(i.type)) continue; seen.push(i.id); const j = JSON.stringify(i); if (this.shadow.get(i.id) !== j) { this.shadow.set(i.id, j); set.push(i); } }
    const here = new Set(seen), del = [...this.shadow.keys()].filter(id => !here.has(id)), order = seen.join(' '), m = { t: 'ops' }; del.forEach(id => this.shadow.delete(id));
    if (set.length) m.set = set; if (del.length) m.del = del; if (order !== this.order) { this.order = order; m.order = seen; }
    if (m.set || m.del || m.order) this.send(m);
  },
  apply(m) {
    const active = boardId === this.board.id; let items = m.all ? this.items().filter(i => !SHARE_TYPES.has(i.type)) : [...this.items()]; if (m.all) this.shadow.clear();
    const have = new Map(items.map(i => [i.id, i]));
    (Array.isArray(m.set) ? m.set : []).slice(0, MAX_ITEMS).forEach(raw => {
      const n = cleanItem(raw); if (!n || (!have.has(n.id) && items.length >= MAX_ITEMS)) return; const old = have.get(n.id);
      if (old) { Object.keys(old).forEach(k => delete old[k]); Object.assign(old, n); } else { items.push(n); have.set(n.id, n); }   // changed in place: a drag or the editor may be holding the item
      this.shadow.set(n.id, JSON.stringify(n));
    });
    if (Array.isArray(m.del)) { const gone = new Set(m.del.filter(id => typeof id === 'string')); items = items.filter(i => !gone.has(i.id)); gone.forEach(id => this.shadow.delete(id)); }
    if (Array.isArray(m.order)) { const pos = new Map(m.order.map((id, k) => [id, k])), at = (i) => pos.has(i.id) ? pos.get(i.id) : 1e9; items.sort((a, b) => at(a) - at(b)); }
    this.order = items.filter(i => SHARE_TYPES.has(i.type)).map(i => i.id).join(' ');
    if (active) { state.items = items; if (Ed.id && !byId(Ed.id)) Ed.discard(); renderAll(); } else this.board.items = items;
    items.forEach(i => { if (i.type === 'image' && !storage.getImageUrl(i.file) && !this.wanted.has(i.file)) { this.wanted.add(i.file); this.send({ t: 'want', file: i.file }); } });
    this.changed();   // joined arrows may have settled differently here
  },
  async sendImage(file) {   // only pictures that are on the shared whiteboard, never anything else from the folder
    if (typeof file !== 'string' || !SAFE_FILE.test(file) || !this.items().some(i => i.type === 'image' && i.file === file)) return;
    try { const blob = this.blobs.get(file) || await storage.readFrom('images', file); if (blob.size > MAX_MESSAGE * 0.7) return; this.send({ t: 'img', file, mime: blob.type, data: b64u(new Uint8Array(await blob.arrayBuffer())) }); } catch (e) {}
  },
  gotImage(m) {
    if (typeof m.file !== 'string' || !this.wanted.has(m.file) || typeof m.data !== 'string' || !SAFE_MIME.test(m.mime)) return;
    try { this.keep(m.file, new Blob([unb64(m.data)], { type: m.mime })); } catch (e) { return; }
    this.items().forEach(i => { const el = i.file === m.file && itemElements.get(i.id), img = el && el.querySelector('img'); if (img) img.removeAttribute('src'); }); cullItems();
  },

  /* Where the other person is pointing */
  point(e) {
    if (this.state !== 'connected' || e.timeStamp - this.curAt < 50) return; const on = boardId === this.board.id && viewport.contains(e.target);
    if (!on && !this.curOn) return; this.curAt = e.timeStamp; this.curOn = on; const w = screenToWorld(e.clientX, e.clientY); this.send(on ? { t: 'cur', x: r1(w.x), y: r1(w.y) } : { t: 'cur' });
  },
  cursor(m) {
    let c = $('peer-cursor'); const show = Number.isFinite(m.x) && Number.isFinite(m.y) && boardId === this.board.id;
    if (!show) { if (c) c.remove(); return; }
    if (!c) { c = el_('div', '', this.role === 'host' ? 'Guest' : 'Host'); c.id = 'peer-cursor'; } if (c.parentNode !== world || c.nextSibling) world.appendChild(c);
    c.style.left = m.x + 'px'; c.style.top = m.y + 'px';
  },

  /* Ending */
  lost() {
    if (this.state === 'off') return; this.note('lost (was ' + this.state + ')');
    if (this.role === 'guest') { this.ended(this.state === 'connected' ? 'The connection to the other person was lost.' : ''); return; }
    const was = this.state; this.closePeer(); if (was !== 'connected') return;
    this.state = 'alone'; this.button(); this.cursor({}); renderTabs(); this.panel(true); toast('The other person is no longer connected. The whiteboard stays until you end the session.', 5000);
  },
  closePeer() {
    clearInterval(this.beat); clearTimeout(this.timer); clearTimeout(this.giveUp); this.timer = null; this.away = false; const { pc, dc } = this; this.pc = this.dc = null; this.out = []; this.waiting = false;
    try { if (dc) dc.close(); } catch (e) {} try { if (pc) pc.close(); } catch (e) {}
  },
  async end() {   // the button: ask, then close
    if (!this.on) return;
    if (this.role === 'guest') { if (this.state === 'connected' && !await dialog({ title: 'Leave the shared whiteboard?', message: 'It disappears from this browser. Nothing is kept.', buttons: [{ label: 'Stay', value: null }, { label: 'Leave', value: true, primary: true }] })) return; this.send({ t: 'bye' }); await this.flushOut(); this.ended(''); return; }
    const n = this.items().length; let keep = false;
    if (n) { const c = await dialog({ title: 'End the shared session?', message: `The shared whiteboard (${n === 1 ? '1 item' : n + ' items'}) is erased here and on the other person’s screen. You can keep a copy of it as a normal tab in this workspace instead.`, buttons: [{ label: 'Cancel', value: null }, { label: 'Keep a copy', value: 'keep' }, { label: 'End and erase', value: 'erase', primary: true }] }); if (!c || !this.on) return; keep = c === 'keep'; }
    this.send({ t: 'bye' }); await this.flushOut(); await this.reset(keep); toast(keep ? 'Session ended. The whiteboard is now a normal tab in this workspace.' : 'Session ended. The shared whiteboard is erased.', 3600);
  },
  flushOut() { return new Promise(r => setTimeout(r, this.dc && this.dc.readyState === 'open' ? 200 : 0)); },
  async persistImages(b = this.board) { for (const i of b.items) { const blob = i.type === 'image' && this.blobs.get(i.file); if (blob) { try { await storage.writeTo('images', i.file, blob); } catch (e) { toast('Could not save a picture: ' + e.message); } } } },
  // Host: close the session and remove the shared tab (or turn it into a normal one). Also called when another workspace is opened.
  async reset(keep = false) {
    if (!this.on) return; const b = this.board, guest = this.role === 'guest';
    this.closePeer(); this.state = 'off'; this.role = null; this.board = null; this.shadow.clear(); this.wanted.clear(); this.parts.clear(); this.code = this.link = this.error = '';
    const c = $('peer-cursor'); if (c) c.remove(); $('share-panel').classList.remove('visible'); document.body.classList.remove('guest'); this.button();
    if (guest || !b || !boards.includes(b)) { this.blobs.clear(); return; }
    syncBoard();
    if (keep) { delete b.temp; b.name = b.name === 'Shared whiteboard' ? 'Whiteboard from a shared session' : b.name; await this.persistImages(b); this.blobs.clear(); renderTabs(); scheduleSave(); return; }
    if (b.id === boardId) switchBoard('main'); boards = boards.filter(x => x !== b);
    this.blobs.forEach((blob, name) => { const u = storage && storage.urlCache.get(name); if (u) { URL.revokeObjectURL(u); storage.urlCache.delete(name); } }); this.blobs.clear(); renderTabs();
  },
  // Guest: everything goes
  ended(why) {
    if (!this.on) return; const guest = this.role === 'guest';
    if (!guest) { this.lost(); return; }
    this.reset(); Ed.discard(); closeOverlays(); if (dialogClose) dialogClose(null);
    if (storage) storage.release(); storage = null; currentProjectId = null; boards = []; boardId = 'main'; state.items = []; state.dailyNotes = {}; state.selectedIds.clear(); undoStack.length = 0; redoStack.length = 0;
    itemElements.forEach(e => e.remove()); itemElements.clear(); document.title = 'Ak@sh — Local Workspace'; showProjectHub();
    dialog({ title: 'The shared session is over', message: (why ? why + ' ' : '') + 'The whiteboard has been removed from this browser.', buttons: [{ label: 'OK', value: true, primary: true }] });
  },

  /* The button and the panel under it */
  panelIfOpen() { if (this.on && $('share-panel').classList.contains('visible')) this.panel(true); },
  button() { const b = $('share-btn'); b.classList.toggle('live', this.state === 'connected' && !this.away); b.classList.toggle('pending', this.state === 'inviting' || this.state === 'alone' || this.away); b.firstChild.textContent = this.state === 'connected' ? 'Shared ' : 'Share '; },
  panel(show) {
    const p = $('share-panel'); this.button(); if (!show || !this.on) { p.classList.remove('visible'); return; }
    p.innerHTML = ''; const add = (tag, cls, text) => p.appendChild(el_(tag, cls, text)), host = this.role === 'host';
    const x = add('button', 'sp-close', '×'); x.title = 'Hide (the session goes on)'; x.setAttribute('aria-label', 'Hide'); x.onclick = () => p.classList.remove('visible');
    const copyRow = (value, label) => { const row = add('div', 'sp-row'), f = document.createElement('input'), b = el_('button', 'btn primary', label); f.readOnly = true; f.value = value; f.onfocus = () => f.select(); f.setAttribute('aria-label', label); b.onclick = async () => { try { await navigator.clipboard.writeText(value); toast('Copied. Paste it into a message.', 1800); } catch (e) { f.focus(); f.select(); toast('Select it and copy with ' + prettyKey('Mod+C')); } }; row.append(f, b); };
    const endBtn = (label) => { const b = add('button', 'btn sp-end', label); b.onclick = () => this.end(); };
    if (this.state === 'connected' && this.away) { add('h3', '', 'Waiting for the other person'); add('p', '', 'Their browser has gone quiet. On a phone that happens when they switch to another app or lock the screen. You are reconnected as soon as they are back on the whiteboard page. ' + (host ? 'Your whiteboard is still here.' : 'Keep this tab open.')); endBtn(host ? 'End session' : 'Leave'); }
    else if (this.state === 'connected') { add('h3', '', 'Connected'); add('p', '', host ? `You are both on “${this.board.name}”. It is not saved anywhere, and it is erased on both screens when you end the session.` : 'You are both on this whiteboard. It lives only in this tab and is removed when the session ends.'); endBtn(host ? 'End session' : 'Leave'); }
    else if (host && this.state === 'alone') { add('h3', '', 'The other person left'); add('p', '', 'The whiteboard is still here. Send a new invite to let them back in, or end the session to erase it.'); const b = add('button', 'btn primary', 'New invite'); b.onclick = () => { this.error = ''; this.invite(); }; endBtn('End session'); }
    else if (host) {
      add('h3', '', 'Share this whiteboard').appendChild(el_('span', 'beta', 'beta'));
      if (!this.link && !this.error) add('p', '', 'Preparing the invite…');
      if (this.link) {
        add('p', 'sp-step', '1. Send this link to the other person, by text or chat.'); copyRow(this.link, 'Copy link');
        if (location.protocol === 'file:') add('p', 'sp-note', 'You opened the app from a file, so this link only works on this computer. Open it from its web address to invite someone else.');
        add('p', 'sp-step', '2. They open it and send you back a reply code. Paste it here.');
        const row = add('div', 'sp-row'), f = document.createElement('input'), b = el_('button', 'btn primary', 'Connect'); f.placeholder = 'Reply code'; f.setAttribute('aria-label', 'Reply code'); f.autocomplete = 'off'; f.spellcheck = false;
        const go = () => { if (f.value.trim()) this.accept(f.value); }; b.onclick = go; f.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') go(); }; f.onpaste = () => setTimeout(go, 0); row.append(f, b);
        if (this.waiting) { add('p', 'sp-wait', this.pc && this.pc.connectionState === 'failed' ? 'Reply accepted, but their browser is not answering yet. Ask them to go back to the whiteboard page and keep it on screen: a phone pauses the page while they are in another app. It connects by itself as soon as they are back.' : 'Reply accepted. Connecting…'); }
      }
      if (this.error) add('p', 'sp-error', this.error);
      add('p', 'sp-note', 'Beta: this is new. On some company, hotel and mobile networks the two browsers can’t reach each other.');
      add('p', 'sp-note', 'Only someone with this link can join, and only one person. Your two browsers talk directly and encrypted; nothing passes through or is kept on a server. The link stops working after a few minutes, or as soon as it is used.');
      const again = add('button', 'btn', 'New link'); again.onclick = () => { this.error = ''; this.invite(); }; endBtn('Cancel sharing');
    } else {
      add('h3', '', 'You are invited to a whiteboard');
      if (this.code) { add('p', 'sp-step', 'Send this reply code back to the person who invited you. You are connected as soon as they paste it in.'); copyRow(this.code, 'Copy reply code'); add('p', 'sp-wait', 'After you have sent it, come back to this page and keep it on screen. It connects by itself.'); add('p', 'sp-note', 'Nothing from the session is stored in this browser.'); }
      else if (!this.error) add('p', '', 'Preparing your reply…');
      if (this.error) add('p', 'sp-error', this.error);
      endBtn('Cancel');
    }
    const dbg = add('button', 'sp-debug-btn', 'Copy debug info'); dbg.title = 'A short technical report to paste when sharing does not work. No addresses, no codes, nothing from the whiteboard.'; dbg.onclick = () => this.copyDebug();
    const r = $('share-btn').getBoundingClientRect(); p.classList.add('visible'); p.style.top = (r.bottom + 10) + 'px'; p.style.left = clamp(r.right - p.offsetWidth, 8, innerWidth - p.offsetWidth - 8) + 'px';
  }
};
$('share-btn').onclick = () => { if (Share.on && $('share-panel').classList.contains('visible')) $('share-panel').classList.remove('visible'); else Share.open(); };
window.addEventListener('pointermove', (e) => Share.point(e), { passive: true });
window.addEventListener('pagehide', () => { if (Share.state === 'connected') Share.send({ t: 'bye' }); });
// An invite link looks like …/#join=CODE. The code is taken out of the address bar straight away.
const joinCode = () => { const m = /^#join=([A-Za-z0-9_-]{60,})$/.exec(location.hash); return m && m[1]; };
function joinFromLink() { const code = joinCode(); if (!code) return; try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} return Share.join(code); }
window.addEventListener('hashchange', () => { if (joinCode()) location.reload(); });
