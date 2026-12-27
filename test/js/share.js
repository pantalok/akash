/* Ak@sh · js/share.js
   Share: one whiteboard, two people, for as long as the session lasts.
   Plain scripts loaded in order by index.html: top-level names are shared between the files. */
'use strict';

/* ── Sharing a whiteboard ──
   The two browsers talk directly (WebRTC data channel, encrypted by the browser). There is no server of ours in between:
   the invite link and the reply code carry what the browsers need to find each other, and the two people pass them along
   themselves, by text or chat. The only outside request is an address lookup (STUN), which sees the two IP addresses and nothing else.

   The link also comes as a QR code, made here in the page (qrCode), and each side sends its name for the label on its pointer.

   The shared whiteboard is a tab marked `temp`: it is left out of canvas.json, its pictures stay in memory, and it is removed
   when the session ends. The person who joins has no folder at all (MemoryStorage).

   While connected the two can also chat, talk and show a screen (see "Chat, voice and screen" in Share).

   What travels: each item of the shared tab, whole, whenever it changes (last change wins); deletions; the stacking order;
   pictures on request; the pointer position. Everything received is checked by cleanItem before it is used, and note HTML
   goes through sanitizeHtml when it is drawn, like everything else. */
const SHARE_TYPES = new Set(['text', 'image', 'frame', 'shape', 'line', 'draw']);   // files and links to other canvases stay on the computer they are on
const SAFE_FILE = /^[\w-][\w.-]{0,79}$/;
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
// The same for text that came from someone else: a small code can unpack to gigabytes, so stop as soon as it is larger than any real one
const MAX_CODE = 20000, MAX_SDP = 200000;
async function unpack(bytes, stream) {
  const r = new Blob([bytes]).stream().pipeThrough(stream).getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await r.read(); if (done) break; if ((n += value.length) > MAX_SDP) { r.cancel().catch(() => {}); throw new Error('the code is damaged'); } parts.push(value); }
  const out = new Uint8Array(n); let at = 0; parts.forEach(p => { out.set(p, at); at += p.length; }); return out;
}
// The connection details a browser offers (or answers with), squeezed into text that fits in a message
const INVITE_LIFE = 10 * 60000, TAG = 0xA7;   // an unused invite is replaced after this long · marks the two bytes that say which invite a reply answers
const fingerprint = (sdp) => { const m = /^a=fingerprint:sha-256 ((?:[0-9A-Fa-f]{2}:){31}[0-9A-Fa-f]{2})/m.exec(String(sdp || '')); return m ? m[1].toUpperCase() : ''; };
const inviteTag = (sdp) => { const f = fingerprint(sdp); return f ? [parseInt(f.slice(0, 2), 16), parseInt(f.slice(3, 5), 16)] : null; };
async function packSdp(d, tag) {   // tag: for a reply, the start of the invite's fingerprint, so the host can tell a reply to an older invite
  let small = shrinkSdp(d); if (small && tag) small = Uint8Array.from([...small, TAG, tag[0], tag[1]]);
  if (small) {   // some message apps leave a "-" or "_" at the very end out of the link they make: spare bytes at the end are ignored when the code is read, so add them until it ends in a letter or digit
    let bytes = small, code = b64u(bytes); while (/[-_]$/.test(code)) { bytes = Uint8Array.from([...bytes, 0]); code = b64u(bytes); }
    return (d.type === 'offer' ? 'O' : 'A') + code;
  }
  return (d.type === 'offer' ? 'o' : 'a') + b64u(await pipe(new TextEncoder().encode(d.sdp), new CompressionStream('deflate-raw')));
}
async function unpackSdp(text) {
  const code = (String(text).match(/[A-Za-z0-9_-]{60,}/g) || []).sort((a, b) => b.length - a.length)[0]; if (!code) throw new Error('no code in that text'); if (code.length > MAX_CODE) throw new Error('the code is damaged');
  if (code[0] === 'O' || code[0] === 'A') { const d = growSdp(unb64(code.slice(1))); if ((d.type === 'offer') !== (code[0] === 'O')) throw new Error('the code is damaged'); return d; }
  const type = code[0] === 'o' ? 'offer' : code[0] === 'a' ? 'answer' : null; if (!type) throw new Error('not a code from Ak@sh');
  return { type, sdp: new TextDecoder().decode(await unpack(unb64(code.slice(1)), new DecompressionStream('deflate-raw'))) };
}
/* The short code. Of everything a browser writes into its connection details, only a few things differ from one session to the next:
   the one-time name and password, the fingerprint of the one-time certificate, and the addresses. Those are packed as bytes; the
   rest is the same in every browser and is written back in by growSdp on the other side. A short code makes a QR code a phone can
   read. Details that don't look like the usual ones are not shrunk (shrinkSdp gives null) and go out in the long form instead. */
const SETUPS = ['actpass', 'active', 'passive'], CAND_TYPES = ['host', 'srflx', 'prflx', 'relay'], MAX_CANDS = 10;
const UUID_LOCAL = /^([0-9a-f]{8})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{12})\.local$/;
const ascii = (s) => Array.from(s, c => c.charCodeAt(0)), hex2 = (b) => b.toString(16).padStart(2, '0');
function addrBytes(a) {   // [kind, bytes]: 0 IPv4 · 1 IPv6 · 2 a hidden name (uuid.local) · 3 anything else, as text
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(a)) { const b = a.split('.').map(Number); if (b.every(x => x < 256)) return [0, b]; }
  const u = UUID_LOCAL.exec(a); if (u) return [2, u.slice(1).join('').match(/../g).map(h => parseInt(h, 16))];
  if (/^[0-9a-f:]+$/i.test(a) && a.includes(':')) {
    const halves = a.split('::'); if (halves.length <= 2) {
      const head = halves[0] ? halves[0].split(':') : [], tail = halves[1] ? halves[1].split(':') : [], gap = 8 - head.length - tail.length;
      if (halves.length === 1 ? gap === 0 : gap >= 1) { const g = [...head, ...Array(halves.length === 1 ? 0 : gap).fill('0'), ...tail]; if (g.every(x => /^[0-9a-f]{1,4}$/i.test(x))) return [1, g.flatMap(x => { const v = parseInt(x, 16); return [v >> 8, v & 255]; })]; }
    }
  }
  return /^[\w.:-]{1,120}$/.test(a) ? [3, [a.length, ...ascii(a)]] : null;
}
function shrinkSdp(d) {
  const sdp = String(d.sdp), all = (re) => [...sdp.matchAll(re)].map(m => m[1]), only = (re) => { const a = all(re); return a.length === 1 ? a[0] : null; };
  const ufrag = only(/^a=ice-ufrag:(\S+)\r?$/gm), pwd = only(/^a=ice-pwd:(\S+)\r?$/gm), fp = only(/^a=fingerprint:sha-256 ((?:[0-9A-Fa-f]{2}:){31}[0-9A-Fa-f]{2})\r?$/gm), setup = SETUPS.indexOf(only(/^a=setup:(\w+)\r?$/gm));
  if (!ufrag || !pwd || !fp || setup < 0 || ufrag.length > 255 || pwd.length > 255 || /[^\x21-\x7e]/.test(ufrag + pwd)) return null;
  if (all(/^m=(.*)$/gm).length !== 1 || !/^m=application \d+ UDP\/DTLS\/SCTP webrtc-datachannel\r?$/m.test(sdp) || only(/^a=mid:(\S+)\r?$/gm) !== '0' || only(/^a=sctp-port:(\d+)\r?$/gm) !== '5000' || all(/^a=fingerprint:(.*)$/gm).length !== 1) return null;
  const seen = new Set(), cands = [];
  for (const line of all(/^a=candidate:(.*)$/gm)) {   // UDP only: that is how two browsers behind home routers reach each other
    const p = line.trim().split(/ +/), typ = CAND_TYPES.indexOf(p[7]), port = +p[5], a = p[4] && addrBytes(p[4].toLowerCase());
    if (p[1] !== '1' || String(p[2]).toLowerCase() !== 'udp' || p[6] !== 'typ' || typ < 0 || !(port > 0 && port < 65536) || !a) continue;
    const bytes = [typ | a[0] << 2, ...a[1], port >> 8, port & 255], key = bytes.join(','); if (!seen.has(key)) { seen.add(key); cands.push(bytes); }
  }
  const keep = [...cands.filter(c => c[0] & 3), ...cands.filter(c => !(c[0] & 3))].slice(0, MAX_CANDS);   // the public address first: it is the one that matters across the internet
  return Uint8Array.from([(d.type === 'answer' ? 1 : 0) | setup << 1, ...fp.split(':').map(h => parseInt(h, 16)), ufrag.length, ...ascii(ufrag), pwd.length, ...ascii(pwd), keep.length, ...keep.flat()]);
}
function growSdp(b) {
  let at = 0; const take = (n) => { if (at + n > b.length) throw new Error('the code is cut short'); return b.subarray(at, at += n); }, str = () => String.fromCharCode(...take(take(1)[0]));
  const flags = take(1)[0], fp = Array.from(take(32), x => hex2(x).toUpperCase()).join(':'), ufrag = str(), pwd = str(), n = take(1)[0], lines = [];
  if (flags >> 3 || (flags >> 1) > 2 || n > MAX_CANDS || !ufrag || !pwd || /[^\x21-\x7e]/.test(ufrag + pwd)) throw new Error('the code is damaged');
  for (let k = 0; k < n; k++) {
    const f = take(1)[0], typ = CAND_TYPES[f & 3], kind = f >> 2 & 3; if (f >> 4) throw new Error('the code is damaged');
    let addr;
    if (kind === 0) addr = Array.from(take(4)).join('.');
    else if (kind === 1) { const v = take(16), g = []; for (let j = 0; j < 16; j += 2) g.push((v[j] << 8 | v[j + 1]).toString(16)); addr = g.join(':'); }
    else if (kind === 2) { const h = Array.from(take(16), hex2).join(''); addr = `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}.local`; }
    else { addr = str(); if (!/^[\w.:-]{1,120}$/.test(addr)) throw new Error('the code is damaged'); }
    const pb = take(2), port = pb[0] << 8 | pb[1]; if (!port) throw new Error('the code is damaged');
    lines.push(`a=candidate:${k + 1} 1 udp ${[126, 100, 110, 0][f & 3] * 16777216 + (65535 - k) * 256 + 255} ${addr} ${port} typ ${typ}` + (typ === 'host' ? '' : ` raddr ${kind === 1 ? '::' : '0.0.0.0'} rport 0`));
  }
  return { tag: b[at] === TAG && at + 3 <= b.length ? [b[at + 1], b[at + 2]] : null, type: flags & 1 ? 'answer' : 'offer', sdp: ['v=0', 'o=- ' + Date.now() + ' 2 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0', 'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0', ...lines,
    'a=ice-ufrag:' + ufrag, 'a=ice-pwd:' + pwd, 'a=ice-options:trickle', 'a=fingerprint:sha-256 ' + fp, 'a=setup:' + SETUPS[flags >> 1], 'a=mid:0', 'a=sctp-port:5000', 'a=max-message-size:262144', ''].join('\r\n') };
}

/* A QR code of the invite link, so a phone in the same room can open it with its camera. Byte mode, error correction level L,
   versions 1 to 20 (up to 858 characters). qrCode gives the rows of the square as 0 and 1, or null when the text is too long. */
const QR_L = [null, [19, 7, 1], [34, 10, 1], [55, 15, 1], [80, 20, 1], [108, 26, 1], [136, 18, 2], [156, 20, 2], [194, 24, 2], [232, 30, 2], [274, 18, 4], [324, 20, 4], [370, 24, 4], [428, 26, 4], [461, 30, 4], [523, 22, 6], [589, 24, 6], [647, 28, 6], [721, 30, 6], [795, 28, 7], [861, 28, 8]];   // per version: data bytes, check bytes per block, blocks
const QR_ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50], [6, 30, 54], [6, 32, 58], [6, 34, 62], [6, 26, 46, 66], [6, 26, 48, 70], [6, 26, 50, 74], [6, 30, 54, 78], [6, 30, 56, 82], [6, 30, 58, 86], [6, 34, 62, 90]];
function qrCode(text) {
  const data = new TextEncoder().encode(text); let v = 1; while (v <= 20 && data.length > QR_L[v][0] - (v < 10 ? 2 : 3)) v++; if (v > 20) return null;
  const [D, E, B] = QR_L[v], n = 17 + 4 * v, bits = [], put = (val, len) => { for (let k = len - 1; k >= 0; k--) bits.push(val >> k & 1); };
  put(4, 4); put(data.length, v < 10 ? 8 : 16); data.forEach(x => put(x, 8)); put(0, Math.min(4, D * 8 - bits.length)); while (bits.length % 8) bits.push(0);
  const cw = []; for (let k = 0; k < bits.length; k += 8) cw.push(parseInt(bits.slice(k, k + 8).join(''), 2)); for (let pad = 0xEC; cw.length < D; pad ^= 0xFD) cw.push(pad);
  // Reed-Solomon check bytes over GF(256)
  const mul = (a, b) => { let r = 0; for (; b; b >>= 1) { if (b & 1) r ^= a; a = a << 1 ^ (a & 128 ? 0x11D : 0); } return r; };
  const gen = Array(E).fill(0); gen[E - 1] = 1; for (let i = 0, root = 1; i < E; i++, root = mul(root, 2)) for (let j = 0; j < E; j++) { gen[j] = mul(gen[j], root); if (j + 1 < E) gen[j] ^= gen[j + 1]; }
  const check = (block) => { const rem = Array(E).fill(0); for (const x of block) { const f = x ^ rem.shift(); rem.push(0); gen.forEach((g, i) => { rem[i] ^= mul(g, f); }); } return rem; };
  const blocks = [], short = Math.floor(D / B); for (let k = 0, at = 0; k < B; k++) { const d = cw.slice(at, at += short + (k >= B - D % B ? 1 : 0)); blocks.push([d, check(d)]); }
  const stream = []; for (let k = 0; k <= short; k++) blocks.forEach(b => { if (k < b[0].length) stream.push(b[0][k]); }); for (let k = 0; k < E; k++) blocks.forEach(b => stream.push(b[1][k]));
  // The fixed parts of the square
  const m = Array.from({ length: n }, () => Array(n).fill(0)), fixed = Array.from({ length: n }, () => Array(n).fill(0)), set = (x, y, on) => { if (x < 0 || y < 0 || x >= n || y >= n) return; m[y][x] = on ? 1 : 0; fixed[y][x] = 1; };
  for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const r = Math.max(Math.abs(dx), Math.abs(dy)); set(cx + dx, cy + dy, r !== 2 && r !== 4); }
  const al = QR_ALIGN[v], last = al.length - 1; al.forEach((cx, i) => al.forEach((cy, j) => { if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); }));
  const format = (g, mask) => {   // which mask is used, written twice
    let rem = 8 | mask; for (let k = 0; k < 10; k++) rem = rem << 1 ^ (rem >> 9) * 0x537; const f = ((8 | mask) << 10 | rem) ^ 0x5412, bit = (k) => f >> k & 1, w = (x, y, on) => { g[y][x] = on; fixed[y][x] = 1; };
    for (let k = 0; k <= 5; k++) w(8, k, bit(k)); w(8, 7, bit(6)); w(8, 8, bit(7)); w(7, 8, bit(8)); for (let k = 9; k < 15; k++) w(14 - k, 8, bit(k));
    for (let k = 0; k < 8; k++) w(n - 1 - k, 8, bit(k)); for (let k = 8; k < 15; k++) w(8, n - 15 + k, bit(k)); w(8, n - 8, 1);
  };
  format(m, 0);
  if (v >= 7) { let rem = v; for (let k = 0; k < 12; k++) rem = rem << 1 ^ (rem >> 11) * 0x1F25; const f = v << 12 | rem; for (let k = 0; k < 18; k++) { const a = n - 11 + k % 3, b = Math.floor(k / 3); set(a, b, f >> k & 1); set(b, a, f >> k & 1); } }
  // The data, in a zigzag from the bottom right corner
  let at = 0; for (let right = n - 1; right >= 1; right -= 2) { if (right === 6) right = 5; for (let vert = 0; vert < n; vert++) for (let j = 0; j < 2; j++) { const x = right - j, y = (right + 1 & 2) === 0 ? n - 1 - vert : vert; if (!fixed[y][x] && at < stream.length * 8) { m[y][x] = stream[at >> 3] >> (7 - (at & 7)) & 1; at++; } } }
  // Try the eight masks and keep the one that is easiest for a camera
  const MASKS = [(x, y) => (x + y) % 2, (x, y) => y % 2, (x, y) => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2, (x, y) => x * y % 2 + x * y % 3, (x, y) => (x * y % 2 + x * y % 3) % 2, (x, y) => ((x + y) % 2 + x * y % 3) % 2];
  const penalty = (g) => {
    let p = 0, dark = 0; const lines = g.map(r => r.join('')); for (let x = 0; x < n; x++) { let col = ''; for (let y = 0; y < n; y++) col += g[y][x]; lines.push(col); }
    for (const s of lines) { for (const run of s.match(/0{5,}|1{5,}/g) || []) p += run.length - 2; p += 40 * ((s.match(/(?=10111010000)/g) || []).length + (s.match(/(?=00001011101)/g) || []).length); }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { dark += g[y][x]; if (x < n - 1 && y < n - 1 && g[y][x] === g[y][x + 1] && g[y][x] === g[y + 1][x] && g[y][x] === g[y + 1][x + 1]) p += 3; }
    return p + 10 * Math.max(0, Math.ceil(Math.abs(dark * 20 - n * n * 10) / (n * n)) - 1);
  };
  let best = null, low = Infinity;
  MASKS.forEach((f, k) => { const g = m.map((row, y) => row.map((bit, x) => fixed[y][x] || f(x, y) ? bit : bit ^ 1)); format(g, k); const p = penalty(g); if (p < low) { low = p; best = g; } });
  return best;
}
function qrCanvas(text, px = 3) {   // always dark on white, with the white border a camera needs
  const g = qrCode(text); if (!g) return null; const n = g.length, edge = 4, c = document.createElement('canvas'), s = px * 2, ctx = c.getContext('2d');
  c.width = c.height = (n + edge * 2) * s; c.style.width = c.style.height = (n + edge * 2) * px + 'px'; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.fillStyle = '#000';
  g.forEach((row, y) => row.forEach((on, x) => { if (on) ctx.fillRect((x + edge) * s, (y + edge) * s, s, s); })); c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'QR code of the invite link'); return c;
}
const cleanName = (s) => (typeof s === 'string' ? s : '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24);
const phoneSized = window.matchMedia('(max-width: 760px), (pointer: coarse) and (max-height: 540px)');

/* Everything the other side sends is rebuilt here before it is used: only known kinds of value get through, each with the type and
   size it should have. What is left can still be wrong (a box in an odd place), but it cannot be something the page does not expect. */
const ITEM_ID = /^[\w-]{1,40}$/, PEER_FILE = /^[\w-][\w.-]{0,70}\.(png|jpe?g|gif|webp)$/i;   // pictures from the other side: plain bitmap formats only (an SVG file can carry a script)
const ITEM_TEXT = { content: 2e5, contentHtml: 4e5, text: 5000, title: 300, originalName: 200, kind: 20, stroke: 20, dash: 20, head: 20, bgColor: 30, fontFamily: 80, layout: 40 };
const ITEM_NUM = ['modifiedAt', 'createdAt', 'manualH', 'cols', 'flip', 'fontSize', 'sw'], ITEM_BOOL = ['collapsed', 'pinned', 'autoSize'], ITEM_REF = ['fromId', 'toId', 'noteItemId', 'linkedImageId'];
const tagList = (v) => (Array.isArray(v) ? v : []).filter(t => typeof t === 'string' && t.length < 80).slice(0, 40);
function cleanMark(m) {   // a mark drawn on a picture
  if (!m || typeof m !== 'object' || typeof m.id !== 'string' || !ITEM_ID.test(m.id) || !['pen', 'box', 'hi', 'arrow'].includes(m.k)) return null;
  if (!Array.isArray(m.p) || m.p.length < 2 || m.p.length > 4000 || m.p.length % 2 || !m.p.every(Number.isFinite)) return null;
  const out = { id: m.id, k: m.k, p: m.p.map(v => clamp(v, -1, 2)) }; if (typeof m.text === 'string') out.text = m.text.slice(0, 2000); if (m.ask === true) out.ask = true; if (m.done === true) out.done = true; return out;
}
function cleanItem(i) {   // an item from the other side, rebuilt, or null when it can't be used
  if (!i || typeof i !== 'object' || Array.isArray(i) || typeof i.id !== 'string' || !ITEM_ID.test(i.id) || !SHARE_TYPES.has(i.type)) return null;
  const out = { id: i.id, type: i.type };
  for (const k of ['x', 'y', 'width', 'height']) { if (!Number.isFinite(i[k])) return null; out[k] = clamp(i[k], -1e7, 1e7); }
  out.width = clamp(out.width, 0, 2e4); out.height = clamp(out.height, 0, 2e4);
  if (i.type === 'image') { if (typeof i.file !== 'string' || !PEER_FILE.test(i.file)) return null; out.file = i.file; }
  if (i.type === 'draw') { if (!(Array.isArray(i.pts) && i.pts.length <= 2e4 && i.pts.every(Number.isFinite))) return null; out.pts = i.pts.map(v => clamp(v, -10, 10)); }
  for (const k in ITEM_TEXT) if (typeof i[k] === 'string') out[k] = i[k].slice(0, ITEM_TEXT[k]);
  for (const k of ITEM_NUM) if (Number.isFinite(i[k])) out[k] = i[k];
  for (const k of ITEM_BOOL) if (typeof i[k] === 'boolean') out[k] = i[k];
  for (const k of ITEM_REF) if (typeof i[k] === 'string' && ITEM_ID.test(i[k])) out[k] = i[k];
  out.tags = tagList(i.tags); if (Array.isArray(i.inlineTags)) out.inlineTags = tagList(i.inlineTags);
  if (Array.isArray(i.marks)) out.marks = i.marks.slice(0, 300).map(cleanMark).filter(Boolean);
  return out;
}
// Is this really a PNG, JPEG, GIF or WebP? Looks at the first bytes, whatever the sender says it is.
function bitmapKind(b) { const h = (...x) => x.every((v, k) => b[k] === v); return h(0x89, 0x50, 0x4E, 0x47) ? 'image/png' : h(0xFF, 0xD8, 0xFF) ? 'image/jpeg' : h(0x47, 0x49, 0x46, 0x38) ? 'image/gif' : (h(0x52, 0x49, 0x46, 0x46) && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) ? 'image/webp' : null; }

const Share = {
  state: 'off',          // off · inviting (codes are being exchanged) · connected · alone (host only: the other person left)
  role: null,            // host · guest
  board: null, pc: null, dc: null, code: '', link: '', error: '',
  shadow: new Map(), order: '', blobs: new Map(), wanted: new Set(), out: [], parts: new Map(), seq: 0, timer: null, beat: null, giveUp: null, missed: 0, away: false, waiting: false, curAt: 0, curOn: false,
  get on() { return this.state !== 'off'; },
  /* Names: each person's own name is kept in their browser and sent to the other one when they connect, for the label on the pointer. */
  peerName: '', qr: null,
  /* The safety number is worked out from the two one-time certificates of this connection. Someone sitting in between would have to
     use certificates of their own, so the two screens would show different numbers. Thirty digits (about 100 bits): a shorter number
     could be matched by trying certificates until one fits, while the reply code is held back. */
  check: '',
  async safetyNumber(pc) {
    try { const mine = fingerprint(pc.localDescription && pc.localDescription.sdp), theirs = fingerprint(pc.remoteDescription && pc.remoteDescription.sdp); if (!mine || !theirs || !window.crypto || !crypto.subtle) return '';
      const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(this.role === 'host' ? mine + '|' + theirs : theirs + '|' + mine))); let n = 0n; for (let k = 0; k < 16; k++) n = n << 8n | BigInt(h[k]);
      return (n % 10n ** 30n).toString().padStart(30, '0').replace(/(\d{5})(?=\d)/g, '$1 '); } catch (e) { return ''; }
  },
  /* The host can switch the other person to looking only, and can put the whiteboard back to a saved point. A point is saved when
     someone connects and whenever editing is switched back on; "Save now" replaces it. */
  canEdit: true, viewOnly: false, restore: null, truthAt: 0,
  savePoint() { this.restore = { at: Date.now(), items: JSON.stringify(this.items().filter(i => SHARE_TYPES.has(i.type))) }; },
  setEdit(on) { if (this.role !== 'host') return; this.canEdit = !!on; this.send({ t: 'mode', edit: this.canEdit }); if (this.canEdit) this.savePoint(); this.note('other person ' + (on ? 'may edit' : 'view only')); this.panelIfOpen(); toast(this.canEdit ? this.peerLabel() + ' can edit again.' : this.peerLabel() + ' can now only look. Your own changes still reach them.', 3200); },
  truth() { const now = Date.now(); if (now - this.truthAt < 1000) return; this.truthAt = now; this.send({ t: 'hello', v: 1, name: this.board.name, items: this.items().filter(i => SHARE_TYPES.has(i.type)) }); this.send({ t: 'mode', edit: this.canEdit }); },   // host: what the whiteboard really holds
  restorePoint() {
    if (this.role !== 'host' || !this.restore || !this.board) return; let saved; try { saved = JSON.parse(this.restore.items); } catch (e) { return; }
    const active = boardId === this.board.id, rest = this.items().filter(i => !SHARE_TYPES.has(i.type)); if (active) { if (Ed.id) Ed.discard(); pushUndo(); state.selectedIds.clear(); state.items = [...saved, ...rest]; renderAll(); scheduleSave(); } else { this.board.items = [...saved, ...rest]; this.changed(); }
    toast('The whiteboard is back as it was at ' + new Date(this.restore.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + '.' + (active ? ' Undo takes this back.' : ''), 3600);
  },
  lookOnly(on) {   // guest
    this.viewOnly = on; document.body.classList.toggle('view-only', on); if (on) { if (Ed.id) Ed.discard(); setTool('select'); state.selectedIds.clear(); renderAll(); }
    toast(on ? this.peerLabel() + ' switched the whiteboard to view only. You can still move around, chat and talk.' : 'You can edit again.', 3600);
  },
  /* Which pictures came from which side. Only pictures this side put on the shared whiteboard are ever sent out, and a picture from the
     other side never takes the place of one that is already here. Without this, a name alone would be enough to ask for a file. */
  ours: new Set(), theirs: new Set(),
  get me() { try { return cleanName(localStorage.getItem('test_akash_share_name')); } catch (e) { return ''; } },
  async askName(again = false) {   // asked once; false when the question was dismissed
    const have = this.me; if (have && !again) return true;
    const v = await dialog({ title: 'Your name', message: 'It is shown next to your pointer on the other person’s screen. It is remembered in this browser, so you are asked only once.', input: have, placeholder: 'Your name', buttons: [{ label: again ? 'Cancel' : 'Skip', value: again ? null : '' }, { label: again ? 'Save' : 'Continue', value: true, primary: true }] });
    if (v === null) return false; const name = cleanName(v);
    if (name || again) { try { if (name) localStorage.setItem('test_akash_share_name', name); else localStorage.removeItem('test_akash_share_name'); } catch (e) {} }
    if (this.state === 'connected') this.send({ t: 'me', name }); this.panelIfOpen(); return true;
  },
  // Small windows: "phone" is the layout for someone who joins a session, "compact" the one for your own workspaces
  phone() { const guest = this.role === 'guest', small = phoneSized.matches; document.body.classList.toggle('phone', guest && small); document.body.classList.toggle('compact', !guest && small); },

  /* Chat, voice and screen. They use the connection that is already there: chat lines are ordinary messages, and sound and picture are
     added to the same encrypted link between the two browsers. To add them the browsers have to agree on a few more details; those
     now travel over the connection itself (t: 'sdp' and 'ice'), so nobody has to pass a code along again. Nothing is recorded or kept. */
  chat: [], unread: 0, mic: null, screen: null, senders: {}, peerAv: { mic: false, screen: false }, allow: { mic: false, screen: false }, asking: null, remote: {}, making: false, viewHidden: false, needTap: false,
  async negotiate(pc) {   // this browser wants to add sound or picture
    if (pc !== this.pc || this.state !== 'connected') return;
    try { this.making = true; await pc.setLocalDescription(); if (pc !== this.pc) return; this.note('media: sent ' + pc.localDescription.type); this.send({ t: 'sdp', d: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } }); }
    catch (e) { this.note('media: could not offer, ' + e.name); } finally { this.making = false; }
  },
  async gotSdp(d) {   // if both ask at the same moment, the host's request goes first and the guest's is made again afterwards
    const pc = this.pc; if (!pc || this.state !== 'connected' || !d || (d.type !== 'offer' && d.type !== 'answer') || typeof d.sdp !== 'string' || d.sdp.length > 60000) return;
    try {
      if (d.type === 'offer' && (this.making || pc.signalingState !== 'stable') && this.role === 'host') { this.note('media: both asked at once, mine goes first'); return; }
      await pc.setRemoteDescription({ type: d.type, sdp: d.sdp }); this.note('media: got ' + d.type);
      if (d.type === 'offer') { await pc.setLocalDescription(); if (pc === this.pc) this.send({ t: 'sdp', d: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } }); }
    } catch (e) { this.note('media: could not agree, ' + e.name); }
  },
  gotIce(c) { if (this.pc && c && typeof c.candidate === 'string' && c.candidate.length < 600) this.pc.addIceCandidate({ candidate: c.candidate, sdpMid: typeof c.sdpMid === 'string' ? c.sdpMid.slice(0, 20) : null, sdpMLineIndex: Number.isInteger(c.sdpMLineIndex) ? c.sdpMLineIndex : null }).catch(() => {}); },
  ready() { if (this.state === 'connected') return true; toast(this.on ? 'This works once the other person is connected.' : 'Chat, voice and screen are part of a shared session. Click Share to start one.', 3600); return false; },
  // One stream out per kind. Turning it off lets go of the microphone or the screen; the slot in the connection stays for the next time.
  async carry(kind, stream) {
    const track = stream ? stream.getTracks()[0] : null, old = this[kind]; this[kind] = stream; if (old && old !== stream) old.getTracks().forEach(t => { t.onended = null; t.stop(); });
    try { if (this.senders[kind]) await this.senders[kind].replaceTrack(track); else if (track && this.pc) this.senders[kind] = this.pc.addTrack(track, stream); } catch (e) { this.note('media: ' + kind + ' failed, ' + e.name); }
    this.note(kind + (stream ? ' on' : ' off')); this.send({ t: 'av', mic: !!this.mic, screen: !!this.screen }); this.bar();
  },
  async toggleMic() {
    if (!this.ready()) return; if (this.mic) { await this.carry('mic', null); return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { toast('This browser can’t use the microphone here.', 4000); return; }
    let s; try { s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
    catch (e) { this.note('mic refused: ' + e.name); toast(e.name === 'NotAllowedError' || e.name === 'SecurityError' ? 'The microphone is blocked for this page. Allow it in the browser’s site settings, then try again.' : 'No microphone could be opened.', 5000); return; }
    if (this.state !== 'connected' || this.mic) { s.getTracks().forEach(t => t.stop()); return; }
    s.getTracks()[0].onended = () => { if (this.mic === s) this.carry('mic', null); };
    await this.carry('mic', s); this.hear(); toast('Your microphone is on. ' + this.peerLabel() + ' hears you once they accept.', 3000);
  },
  async toggleScreen() {
    if (!this.ready()) return; if (this.screen) { await this.carry('screen', null); toast('You stopped showing your screen.', 2200); return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) { toast('This browser can’t show its screen. A computer can; phones can only watch.', 4500); return; }
    let s; try { s = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { max: 15 } }, audio: false }); }
    catch (e) { this.note('screen refused: ' + e.name); if (e.name !== 'NotAllowedError' && e.name !== 'AbortError') toast('The screen could not be shown.', 4000); return; }
    if (this.state !== 'connected' || this.screen) { s.getTracks().forEach(t => t.stop()); return; }
    const t = s.getTracks()[0]; try { t.contentHint = 'detail'; } catch (e) {} t.onended = () => { if (this.screen === s) this.carry('screen', null); };   // the browser's own "Stop sharing" button
    await this.carry('screen', s); toast(this.peerLabel() + ' is asked whether to look. Click the screen button again to stop.', 3600);
  },
  gotTrack(e) { const kind = e.track.kind === 'audio' ? 'audio' : 'video'; this.remote[kind] = e.track; this.note('media: receiving ' + kind); this.showMedia(); },
  hear() { const a = $('peer-audio'); if (!a.srcObject) return; a.play().then(() => { if (this.needTap) { this.needTap = false; this.bar(); } }, () => { if (this.peerAv.mic && !this.needTap) { this.needTap = true; this.bar(); } }); },
  showMedia() {
    const a = $('peer-audio'), v = $('screen-video'), view = $('screen-view'), set = (el, track) => { if (track ? !(el.srcObject && el.srcObject.getTracks()[0] === track) : el.srcObject) el.srcObject = track ? new MediaStream([track]) : null; };
    set(a, this.state === 'connected' && this.peerAv.mic && this.allow.mic ? this.remote.audio : null); if (a.srcObject) this.hear(); else this.needTap = false;
    const on = this.state === 'connected' && this.peerAv.screen && this.allow.screen && !!this.remote.video; set(v, on ? this.remote.video : null); if (on) v.play().catch(() => {}); else { this.viewHidden = false; if (document.fullscreenElement === v) document.exitFullscreen().catch(() => {}); }
    view.classList.toggle('visible', on && !this.viewHidden); $('screen-title').textContent = this.peerLabel() + '’s screen'; this.bar();
  },
  /* Nothing from the other person's microphone or screen is played or shown until this side says yes. The microphone is asked about
     once per connection; a screen is asked about every time, because each time it can be showing something else. */
  gotAv(m) {
    const was = this.peerAv; this.peerAv = { mic: m.mic === true, screen: m.screen === true }; const who = this.peerLabel();
    if (!this.peerAv.screen) { this.allow.screen = false; if (was.screen) toast(who + ' stopped showing their screen.', 2400); }
    if (this.peerAv.mic && !was.mic && !this.allow.mic) this.askMedia('mic'); if (this.peerAv.screen && !was.screen) this.askMedia('screen');
    this.showMedia();
  },
  askMedia(kind) {   // one question at a time
    this.asking = (this.asking || Promise.resolve()).then(async () => {
      if (this.state !== 'connected' || !this.peerAv[kind] || this.allow[kind]) return; const who = this.peerLabel(), pc = this.pc;
      const yes = await dialog(kind === 'mic' ? { title: who + ' wants to talk', message: 'They turned on their microphone. Nothing is played until you say so. To talk back, turn on your own microphone afterwards.', buttons: [{ label: 'Not now', value: null }, { label: 'Listen', value: true, primary: true }] }
        : { title: who + ' wants to show you their screen', message: 'It opens in a panel over the whiteboard. Nothing is shown until you say so, and you can hide it at any time.', buttons: [{ label: 'Not now', value: null }, { label: 'Show', value: true, primary: true }] });
      if (pc !== this.pc || this.state !== 'connected') return; if (yes === true && this.peerAv[kind]) { this.allow[kind] = true; if (kind === 'screen') this.viewHidden = false; this.note('allowed their ' + kind); } else this.note('their ' + kind + ' not allowed for now');
      this.showMedia();
    }).catch(() => {});
  },
  allowOffered() { for (const k of ['mic', 'screen']) if (this.peerAv[k] && !this.allow[k]) { this.allow[k] = true; this.note('allowed their ' + k); } this.viewHidden = false; this.showMedia(); },
  stopMedia() {   // everything off, on this side
    for (const k of ['mic', 'screen']) { if (this[k]) this[k].getTracks().forEach(t => { t.onended = null; t.stop(); }); this[k] = null; }
    this.senders = {}; this.remote = {}; this.peerAv = { mic: false, screen: false }; this.allow = { mic: false, screen: false }; this.making = false; this.showMedia();
  },
  // Chat
  toggleChat(show) {
    if (!this.on || (this.state !== 'connected' && !this.chat.length)) { this.ready(); return; }
    const p = $('chat-panel'), open = show === undefined ? !p.classList.contains('visible') : show; p.classList.toggle('visible', open);
    if (open) { this.unread = 0; this.drawChat(); if (!document.body.classList.contains('phone')) $('chat-input').focus(); } this.bar();
  },
  say() {
    const f = $('chat-input'), text = f.value.replace(/\r/g, '').trim().slice(0, 2000); if (!text) return; if (this.state !== 'connected') { toast('Not sent: the other person is not connected.', 3000); return; }
    f.value = ''; f.style.height = ''; this.chat.push({ text, mine: true, at: Date.now() }); this.send({ t: 'chat', text }); this.drawChat();
  },
  gotChat(m) {
    const text = (typeof m.text === 'string' ? m.text : '').replace(/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, 2000); if (!text) return;
    this.chat.push({ text, mine: false, at: Date.now() }); if (this.chat.length > 500) this.chat.splice(0, this.chat.length - 500);
    if ($('chat-panel').classList.contains('visible')) this.drawChat(); else { this.unread++; this.bar(); toast(this.peerLabel() + ': ' + (text.length > 90 ? text.slice(0, 90) + '…' : text), 4200); }
  },
  chatLine(text) { if (this.chat.length || this.role === 'host') { this.chat.push({ sys: true, text, at: Date.now() }); if ($('chat-panel').classList.contains('visible')) this.drawChat(); } },
  drawChat() {
    const box = $('chat-list'), who = this.peerLabel(); box.innerHTML = ''; $('chat-title').textContent = 'Chat with ' + who; let last = null;
    if (!this.chat.some(m => !m.sys)) box.appendChild(el_('div', 'cm-empty', 'Messages are only between the two of you and are gone when the session ends. They are plain text: web addresses can be read and copied, not clicked. Shift+Enter makes a new line.'));
    for (const m of this.chat) {
      if (m.sys) { box.appendChild(el_('div', 'cm-sys', m.text)); last = null; continue; }
      if (last !== m.mine) box.appendChild(el_('div', 'cm-who' + (m.mine ? ' mine' : ''), m.mine ? 'You' : who)); last = m.mine;
      const b = el_('div', 'cm' + (m.mine ? ' mine' : '')); b.title = new Date(m.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      b.textContent = m.text; box.appendChild(b);   // always plain text: an address in a message is not a link
    }
    box.scrollTop = box.scrollHeight;
  },
  bar() {   // the three buttons next to Share, and what the other person has switched on
    const live = this.state === 'connected', who = this.peerLabel(), set = (id, on, title) => { const b = $(id); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.title = title; b.setAttribute('aria-label', title); };
    document.body.classList.toggle('live', live); if (!live && !this.chat.length) $('chat-panel').classList.remove('visible');
    set('chat-btn', $('chat-panel').classList.contains('visible'), 'Chat with ' + who); const u = $('chat-unread'); u.textContent = this.unread > 9 ? '9+' : this.unread || ''; u.classList.toggle('on', this.unread > 0);
    set('mic-btn', !!this.mic, this.mic ? 'Your microphone is on. Click to turn it off' : 'Turn on your microphone to talk'); set('screen-btn', !!this.screen, this.screen ? 'You are showing your screen. Click to stop' : 'Show your screen to ' + who);
    $('screen-btn').classList.toggle('cant', !(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia));
    const p = $('peer-av'), bits = [], waiting = (this.peerAv.mic && !this.allow.mic) || (this.peerAv.screen && !this.allow.screen);
    if (this.peerAv.mic) bits.push(this.allow.mic ? 'mic on' : 'mic on, not played · listen'); if (this.peerAv.screen) bits.push(!this.allow.screen ? 'screen offered · show' : this.viewHidden ? 'screen hidden · show' : 'showing screen');
    p.classList.toggle('on', live && bits.length > 0); p.classList.toggle('tap', this.needTap || waiting); p.textContent = this.needTap ? 'Tap to hear ' + who : who + ': ' + bits.join(', ');
    p.title = this.needTap ? 'The browser needs a tap before it plays sound' : waiting ? 'Click to allow it' : this.viewHidden ? 'Show their screen again' : '';
  },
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
    if (window.top !== window.self) { toast('Sharing is off while this page is shown inside another page.', 4000); return; }
    if (!storage) { toast('Open a workspace first'); return; }
    if (!window.RTCPeerConnection || !window.CompressionStream) { toast('This browser can’t share a whiteboard. Use a current Chrome, Edge, Firefox or Safari.', 5000); return; }
    if (!await this.askName() || this.on || !storage) return;
    this.role = 'host'; this.board = newBoard({ id: 'shared_' + uid(), name: 'Shared whiteboard', temp: true });
    boards.push(this.board); pushNavHistory(); switchBoard(this.board.id); await this.invite();
  },
  peer() {
    this.closePeer(); const pc = this.pc = new RTCPeerConnection({ iceServers: STUN, bundlePolicy: 'max-bundle' });
    // "failed" is not the end: a phone suspends the page while its owner is in another app, and the two browsers find each other again
    // when it comes back. So the connection is kept, and patience runs out by the clock instead (see accept and the heartbeat).
    pc.onconnectionstatechange = () => { this.note('connection=' + pc.connectionState); if (pc === this.pc) this.panelIfOpen(); };
    pc.oniceconnectionstatechange = () => this.note('ice=' + pc.iceConnectionState); pc.onicegatheringstatechange = () => this.note('gathering=' + pc.iceGatheringState); pc.onsignalingstatechange = () => this.note('signaling=' + pc.signalingState);
    pc.onnegotiationneeded = () => this.negotiate(pc); pc.ontrack = (e) => { if (pc === this.pc) this.gotTrack(e); };
    pc.onicecandidate = (e) => { if (e.candidate && pc === this.pc && this.state === 'connected') this.send({ t: 'ice', c: e.candidate.toJSON() }); this.note(e.candidate ? 'found my address: ' + e.candidate.type + '/' + e.candidate.protocol + ' ' + addrKind(e.candidate.address) : 'address search finished'); };
    pc.onicecandidateerror = (e) => this.note(`address lookup problem ${e.errorCode} ${String(e.errorText || '').slice(0, 60)} (${String(e.url || '').split(':')[0]})`);
    return pc;
  },
  gathered(pc) { return new Promise(resolve => { if (pc.iceGatheringState === 'complete') return resolve(); const done = () => { pc.removeEventListener('icegatheringstatechange', check); resolve(); }, check = () => { if (pc.iceGatheringState === 'complete') done(); }; pc.addEventListener('icegatheringstatechange', check); setTimeout(done, 5000); }); },
  async invite() {   // host: a fresh invite link (the old one stops working)
    this.note('host: new invite'); const why = this.error; this.state = 'inviting'; this.code = this.link = ''; this.error = why; this.panel(true);
    try {
      const pc = this.peer(); this.wire(pc.createDataChannel('akash', { ordered: true }));
      await pc.setLocalDescription(await pc.createOffer()); await this.gathered(pc); if (pc !== this.pc) return;
      this.code = await packSdp(pc.localDescription); this.note('invite ready, ' + this.code.length + ' characters'); const u = new URL(location.href); u.hash = ''; u.search = ''; if (SHARE_BUILD !== 'local') u.searchParams.set('v', SHARE_BUILD);   // the marker makes the other browser fetch today's page, not a copy it kept from an earlier visit
      this.link = u.href + '#join=' + this.code;
      clearTimeout(this.stale); this.stale = setTimeout(() => { if (pc === this.pc && this.state === 'inviting' && !this.waiting) { this.note('invite not used in time: replaced'); this.error = ''; this.invite(); } }, INVITE_LIFE);
    } catch (e) { this.error = 'Could not prepare an invite: ' + e.message; }
    this.panel(true);
  },
  async accept(text) {   // host: the reply code came back
    if (!this.pc) { await this.invite(); return; }
    this.note('reply pasted, ' + String(text).trim().length + ' characters');
    try { const d = await unpackSdp(text); if (d.type !== 'answer') throw new Error('that is an invite, not a reply. Paste the code the other person sent back'); 
      const mine = inviteTag(this.pc.localDescription.sdp); if (d.tag && mine && (d.tag[0] !== mine[0] || d.tag[1] !== mine[1])) throw new Error('it answers an earlier invite link, which no longer works. Send the other person the link that is shown here now');
      await this.pc.setRemoteDescription({ type: d.type, sdp: d.sdp }); this.error = ''; this.waiting = true; const pc = this.pc;
      clearTimeout(this.giveUp); this.giveUp = setTimeout(async () => { if (pc !== this.pc || this.state !== 'inviting') return; this.note('gave up waiting'); this.lastTry = ''; this.lastTry = await this.debugText().catch(() => ''); this.error = 'Still not connected after ' + PATIENCE / 60000 + ' minutes. If the other person had the whiteboard page open the whole time, one of the two networks is blocking direct connections (some company, hotel and mobile networks do): try another network. Here is a new link to try again.'; this.invite(); }, PATIENCE); }
    catch (e) { this.note('reply refused: ' + e.message); this.error = 'That reply code didn’t work: ' + e.message; }
    this.panel(true);
  },
  async join(code) {   // guest: opened an invite link
    if (window.top !== window.self) return;   // never inside another site's frame
    if (!window.RTCPeerConnection || !window.CompressionStream) { await dialog({ title: 'This browser can’t join', message: 'Open the link in a current Chrome, Edge, Firefox or Safari.', buttons: [{ label: 'OK', value: true, primary: true }] }); return; }
    let offer; try { offer = await unpackSdp(code); if (offer.type !== 'offer') throw new Error('wrong kind of code'); } catch (e) { await dialog({ title: 'This invite can’t be read', message: (/not a code from/.test(e.message) ? 'This page is an older copy of the app than the one that made the invite. Close this tab, open the link again, and reload the page if it still says this.' : 'The link is incomplete or was changed on the way. Ask for it again, or copy the whole link by hand if the message app cut it short.') + ` (${e.message}; ${String(code).length} characters; page ${SHARE_BUILD})`, buttons: [{ label: 'OK', value: true, primary: true }] }); return; }
    if (!await bootCanvas(new MemoryStorage('Shared whiteboard'), null)) return;
    this.role = 'guest'; this.board = boards[0]; this.board.name = 'Shared whiteboard'; this.board.temp = true; renderTabs();
    this.note('guest: opened an invite'); this.state = 'inviting'; this.code = this.error = ''; document.body.classList.add('guest'); this.phone();
    await this.askName(); if (this.role !== 'guest') return; this.panel(true);
    try {
      const pc = this.peer(); pc.ondatachannel = (e) => this.wire(e.channel);
      await pc.setRemoteDescription({ type: offer.type, sdp: offer.sdp }); await pc.setLocalDescription(await pc.createAnswer()); await this.gathered(pc); if (pc !== this.pc) return;
      this.code = await packSdp(pc.localDescription, inviteTag(offer.sdp)); this.note('reply ready, ' + this.code.length + ' characters');
      this.slow = false; clearTimeout(this.slowT); this.slowT = setTimeout(() => { if (pc === this.pc && this.state === 'inviting') { this.slow = true; this.panel(true); } }, 2 * 60000);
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
    this.note('CONNECTED'); this.state = 'connected'; this.waiting = false; this.error = ''; this.missed = 0; this.away = false; clearTimeout(this.giveUp); this.out = []; this.parts.clear(); this.wanted.clear(); this.peerName = '';
    this.send({ t: 'me', name: this.me }); this.stopMedia(); this.unread = 0; this.greeted = false;
    if (this.role === 'host') { this.send({ t: 'hello', v: 1, name: this.board.name, items: this.items().filter(i => SHARE_TYPES.has(i.type)) }); this.send({ t: 'mode', edit: this.canEdit }); this.remember(); this.savePoint(); }
    const pc = this.pc; this.safetyNumber(pc).then(n => { if (pc === this.pc) { this.check = n; this.panelIfOpen(); } });
    // Counted in beats, not by the clock: a page that was suspended has not missed anything it could have heard
    clearInterval(this.beat); this.beat = setInterval(() => { this.send({ t: 'ping' }); if (++this.missed * BEAT > PATIENCE) { this.lost(); return; } const away = this.missed >= 3; if (away !== this.away) { this.note('other side quiet'); this.away = away; this.button(); this.panel(away); if (away) toast('The other person’s browser has gone quiet. Waiting for it to come back…', 4000); } }, BEAT);
    this.panel(false); this.button(); renderTabs(); toast(this.role === 'host' ? 'Connected. You are both on the shared whiteboard.' : 'Connected. You can both draw and write here.', 3200);
  },
  remember() { this.items().forEach(i => { if (i.type === 'image' && !this.theirs.has(i.file)) this.ours.add(i.file); }); this.shadow = new Map(this.items().filter(i => SHARE_TYPES.has(i.type)).map(i => [i.id, JSON.stringify(i)])); this.order = [...this.shadow.keys()].join(' '); },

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
    const v = new DataView(buf), id = v.getUint32(0), k = v.getUint32(4), n = v.getUint32(8), data = new Uint8Array(buf, 12); let bytes = data; if (data.length > FRAME) return;   // no real part is larger, so MAX_MESSAGE holds
    if (n > 1) {
      if (n * FRAME > MAX_MESSAGE || k >= n) return; let p = this.parts.get(id); if (!p) { if (this.parts.size > 8) this.parts.clear(); p = { got: 0, list: new Array(n) }; this.parts.set(id, p); }
      if (p.list.length !== n || p.list[k]) return; p.list[k] = data; if (++p.got < n) return; this.parts.delete(id);
      bytes = new Uint8Array(p.list.reduce((s, x) => s + x.length, 0)); let at = 0; p.list.forEach(x => { bytes.set(x, at); at += x.length; });
    }
    let m; try { m = JSON.parse(new TextDecoder().decode(bytes), (key, val) => key === '__proto__' ? undefined : val); } catch (e) { return; }
    if (m && typeof m === 'object') this.got(m);
  },
  got(m) {
    if (m.t === 'ops') { if (this.role === 'host' && !this.canEdit) { this.note('change refused: view only'); this.truth(); return; } this.apply({ set: m.set, del: m.del, order: m.order }); }
    else if (m.t === 'mode' && this.role === 'guest') { const on = m.edit === false; if (on !== this.viewOnly) this.lookOnly(on); }
    else if (m.t === 'hello' && this.role === 'guest') { if (typeof m.name === 'string') { this.board.name = m.name.slice(0, 60); renderTabs(); } this.apply({ set: m.items, all: true }); }
    else if (m.t === 'cur') this.cursor(m);
    else if (m.t === 'chat') this.gotChat(m);
    else if (m.t === 'av') this.gotAv(m);
    else if (m.t === 'sdp') this.gotSdp(m.d);
    else if (m.t === 'ice') this.gotIce(m.c);
    else if (m.t === 'me') { this.peerName = cleanName(m.name); if (!this.greeted) { this.greeted = true; this.chatLine('connected with ' + this.peerLabel()); } const c = $('peer-cursor'); if (c) c.textContent = this.peerLabel(); this.panelIfOpen(); this.showMedia(); if ($('chat-panel').classList.contains('visible')) this.drawChat(); }
    else if (m.t === 'want') this.sendImage(m.file);
    else if (m.t === 'img') this.gotImage(m);
    else if (m.t === 'bye') { this.note('other side said goodbye'); this.ended('The other person ended the session.'); }
  },

  /* Changes, out and in */
  changed() { if (this.state === 'connected' && !this.timer) this.timer = setTimeout(() => { this.timer = null; this.flush(); }, 70); },
  flush() {
    if (this.state !== 'connected') return;
    const echo = this.fromApply; this.fromApply = false;
    if (this.viewOnly) {   // looking only: whatever was changed here is put back
      if (echo) return;   // nothing was changed here: a change from the host has just been drawn
      const cur = this.items().filter(i => SHARE_TYPES.has(i.type)); if (cur.map(i => i.id).join(' ') === this.order && cur.every(i => this.shadow.get(i.id) === JSON.stringify(i))) return;
      if (Ed.id) Ed.discard(); const back = this.order.split(' ').filter(id => this.shadow.has(id)).map(id => JSON.parse(this.shadow.get(id))); state.selectedIds.clear();
      if (boardId === this.board.id) { state.items = back; renderAll(); } else this.board.items = back; toast('View only: ' + this.peerLabel() + ' has switched editing off.', 2200); return;
    }
    if (Ed.id && boardId === this.board.id) Ed.sync();
    const seen = [], set = [];
    for (const i of this.items()) { if (!SHARE_TYPES.has(i.type)) continue; seen.push(i.id); const j = JSON.stringify(i); if (this.shadow.get(i.id) !== j) { this.shadow.set(i.id, j); set.push(i); if (i.type === 'image' && !this.theirs.has(i.file)) this.ours.add(i.file); } }
    const here = new Set(seen), del = [...this.shadow.keys()].filter(id => !here.has(id)), order = seen.join(' '), m = { t: 'ops' }; del.forEach(id => this.shadow.delete(id));
    if (set.length) m.set = set; if (del.length) m.del = del; if (order !== this.order) { this.order = order; m.order = seen; }
    if (m.set || m.del || m.order) this.send(m);
  },
  apply(m) {
    const active = boardId === this.board.id; let items = m.all ? this.items().filter(i => !SHARE_TYPES.has(i.type)) : [...this.items()]; if (m.all) this.shadow.clear();
    const have = new Map(items.map(i => [i.id, i]));
    (Array.isArray(m.set) ? m.set : []).slice(0, MAX_ITEMS).forEach(raw => {
      const n = cleanItem(raw); if (!n || (!have.has(n.id) && items.length >= MAX_ITEMS)) return; const old = have.get(n.id);
      if (n.type === 'image' && !this.ours.has(n.file)) { if (!this.theirs.has(n.file) && storage.getImageUrl(n.file)) return; this.theirs.add(n.file); }   // a new name from them that is already a picture here: refused
      if (old) { Object.keys(old).forEach(k => delete old[k]); Object.assign(old, n); } else { items.push(n); have.set(n.id, n); }   // changed in place: a drag or the editor may be holding the item
      this.shadow.set(n.id, JSON.stringify(n));
    });
    if (Array.isArray(m.del)) { const gone = new Set(m.del.filter(id => typeof id === 'string')); items = items.filter(i => !gone.has(i.id)); gone.forEach(id => this.shadow.delete(id)); }
    if (Array.isArray(m.order)) { const pos = new Map(m.order.map((id, k) => [id, k])), at = (i) => pos.has(i.id) ? pos.get(i.id) : 1e9; items.sort((a, b) => at(a) - at(b)); }
    this.order = items.filter(i => SHARE_TYPES.has(i.type)).map(i => i.id).join(' ');
    if (active) { state.items = items; if (Ed.id && !byId(Ed.id)) Ed.discard(); renderAll(); } else this.board.items = items;
    items.forEach(i => { if (i.type === 'image' && this.theirs.has(i.file) && !storage.getImageUrl(i.file) && !this.wanted.has(i.file)) { this.wanted.add(i.file); this.send({ t: 'want', file: i.file }); } });
    this.fromApply = true; this.changed();   // joined arrows may have settled differently here
  },
  async sendImage(file) {   // only pictures that are on the shared whiteboard, never anything else from the folder
    if (typeof file !== 'string' || !SAFE_FILE.test(file) || !(this.ours.has(file) || this.blobs.has(file)) || !this.items().some(i => i.type === 'image' && i.file === file)) return;
    try { const blob = this.blobs.get(file) || await storage.readFrom('images', file); if (blob.size > MAX_MESSAGE * 0.7) return; this.send({ t: 'img', file, mime: blob.type, data: b64u(new Uint8Array(await blob.arrayBuffer())) }); } catch (e) {}
  },
  gotImage(m) {
    if (typeof m.file !== 'string' || !this.wanted.has(m.file) || !this.theirs.has(m.file) || this.blobs.has(m.file) || typeof m.data !== 'string') return;
    try { const bytes = unb64(m.data), kind = bitmapKind(bytes); if (!kind) { this.note('picture refused: not a bitmap'); return; } this.keep(m.file, new Blob([bytes], { type: kind })); } catch (e) { return; }
    this.items().forEach(i => { const el = i.file === m.file && itemElements.get(i.id), img = el && el.querySelector('img'); if (img) img.removeAttribute('src'); }); cullItems();
  },

  /* Where the other person is pointing */
  point(e) {
    if (this.state !== 'connected' || e.timeStamp - this.curAt < 50) return; const on = boardId === this.board.id && viewport.contains(e.target);
    if (!on && !this.curOn) return; this.curAt = e.timeStamp; this.curOn = on; const w = screenToWorld(e.clientX, e.clientY); this.send(on ? { t: 'cur', x: r1(w.x), y: r1(w.y) } : { t: 'cur' });
  },
  peerLabel() { return this.peerName || (this.role === 'host' ? 'Guest' : 'Host'); },
  cursor(m) {
    let c = $('peer-cursor'); const show = Number.isFinite(m.x) && Number.isFinite(m.y) && boardId === this.board.id;
    if (!show) { if (c) c.remove(); return; }
    if (!c) { c = el_('div', '', this.peerLabel()); c.id = 'peer-cursor'; } if (c.parentNode !== world || c.nextSibling) world.appendChild(c);
    c.style.left = m.x + 'px'; c.style.top = m.y + 'px';
  },

  /* Ending */
  lost() {
    if (this.state === 'off') return; this.note('lost (was ' + this.state + ')');
    if (this.role === 'guest') { this.ended(this.state === 'connected' ? 'The connection to the other person was lost.' : ''); return; }
    const was = this.state; if (was === 'connected') this.chatLine((this.peerName || 'The other person') + ' left'); this.closePeer(); if (was !== 'connected') return;
    this.state = 'alone'; this.button(); this.cursor({}); renderTabs(); this.panel(true); toast('The other person is no longer connected. The whiteboard stays until you end the session.', 5000);
  },
  closePeer() {
    clearInterval(this.beat); clearTimeout(this.timer); clearTimeout(this.giveUp); clearTimeout(this.stale); clearTimeout(this.slowT); this.slow = false; this.check = ''; this.timer = null; this.away = false; const { pc, dc } = this; this.pc = this.dc = null; this.out = []; this.waiting = false;
    this.stopMedia(); try { if (dc) dc.close(); } catch (e) {} try { if (pc) pc.close(); } catch (e) {}
  },
  async end() {   // the button: ask, then close
    if (!this.on) return;
    if (this.role === 'guest') { if (this.state === 'connected' && !await dialog({ title: 'Leave the shared whiteboard?', message: 'It disappears from this browser. Nothing is kept.', buttons: [{ label: 'Stay', value: null }, { label: 'Leave', value: true, primary: true }] })) return; this.send({ t: 'bye' }); await this.flushOut(); this.ended(''); return; }
    const n = this.items().length; let keep = false;
    if (n) { const c = await dialog({ title: 'End the shared session?', message: `The shared whiteboard (${n === 1 ? '1 item' : n + ' items'}) is erased here and on the other person’s screen. You can keep a copy of it as a normal tab in this workspace instead.`, buttons: [{ label: 'Cancel', value: null }, { label: 'Keep a copy', value: 'keep' }, { label: 'End and erase', value: 'erase', primary: true }] }); if (!c || !this.on) return; keep = c === 'keep'; }
    this.send({ t: 'bye' }); await this.flushOut(); await this.reset(keep); toast(keep ? 'Session ended. The whiteboard is now a normal tab in this workspace.' : 'Session ended. The shared whiteboard is erased.', 3600);
  },
  flushOut() { return new Promise(r => setTimeout(r, this.dc && this.dc.readyState === 'open' ? 200 : 0)); },
  async persistImages(b = this.board) {   // a picture from the other side gets a new name if that name is taken in the folder: it never replaces a file
    for (const i of b.items) { const blob = i.type === 'image' && this.blobs.get(i.file); if (!blob) continue;
      try { let name = i.file; if (this.theirs.has(name)) { let taken = true; try { await storage.readFrom('images', name); } catch (e) { taken = false; } if (taken) { name = `img-${uid()}.${({ 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' })[blob.type] || 'png'}`; storage.urlCache.set(name, URL.createObjectURL(blob)); i.file = name; } }
        await storage.writeTo('images', name, blob); } catch (e) { toast('Could not save a picture: ' + e.message); } } },
  // Host: close the session and remove the shared tab (or turn it into a normal one). Also called when another workspace is opened.
  async reset(keep = false) {
    if (!this.on) return; const b = this.board, guest = this.role === 'guest';
    this.closePeer(); this.state = 'off'; this.role = null; this.board = null; this.shadow.clear(); this.wanted.clear(); this.parts.clear(); this.code = this.link = this.error = ''; this.peerName = ''; this.qr = null; this.chat = []; this.unread = 0; $('chat-panel').classList.remove('visible'); this.ours.clear(); this.theirs.clear(); this.canEdit = true; this.viewOnly = false; this.restore = null; document.body.classList.remove('view-only');
    const c = $('peer-cursor'); if (c) c.remove(); $('share-panel').classList.remove('visible'); document.body.classList.remove('guest'); this.phone(); this.button();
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
  button() { this.bar(); const b = $('share-btn'); b.classList.toggle('live', this.state === 'connected' && !this.away); b.classList.toggle('pending', this.state === 'inviting' || this.state === 'alone' || this.away); b.firstChild.textContent = this.state === 'connected' ? 'Shared ' : 'Share '; },
  panel(show) {
    const p = $('share-panel'); this.button(); if (!show || !this.on) { p.classList.remove('visible'); return; }
    p.innerHTML = ''; const add = (tag, cls, text) => p.appendChild(el_(tag, cls, text)), host = this.role === 'host';
    const x = add('button', 'sp-close', '×'); x.title = 'Hide (the session goes on)'; x.setAttribute('aria-label', 'Hide'); x.onclick = () => p.classList.remove('visible');
    const copyRow = (value, label, sendToo) => { const row = add('div', 'sp-row'), f = document.createElement('input'), b = el_('button', 'btn primary', label); f.readOnly = true; f.value = value; f.onfocus = () => f.select(); f.setAttribute('aria-label', label); b.onclick = async () => { try { await navigator.clipboard.writeText(value); toast('Copied. Paste it into a message.', 1800); } catch (e) { f.focus(); f.select(); toast('Select it and copy with ' + prettyKey('Mod+C')); } }; row.append(f, b);
      if (sendToo && navigator.share) { const s = el_('button', 'btn', 'Send…'); s.title = 'Pick an app to send it with'; s.onclick = () => navigator.share({ text: value }).catch(() => {}); row.appendChild(s); } };
    const who = this.peerName ? ' with ' + this.peerName : '';
    const safety = () => { if (!this.check) return; const p = add('p', 'sp-check'); p.append('Safety number ', el_('b', '', this.check)); add('p', 'sp-note', 'If you are talking to each other, compare it. The same number on both screens means nobody is in between.'); };
    const control = () => {   // host: who may edit, and the saved point
      if (this.state === 'connected') { const l = add('label', 'sp-toggle'), c = document.createElement('input'); c.type = 'checkbox'; c.checked = this.canEdit; c.onchange = () => this.setEdit(c.checked); l.append(c, ' ' + this.peerLabel() + ' can edit'); }
      if (this.restore) { const row = add('div', 'sp-restore'); row.appendChild(el_('span', '', 'Saved point: ' + new Date(this.restore.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))); const r = el_('button', 'btn', 'Restore'), n = el_('button', 'btn', 'Save now'); r.title = 'Put the whiteboard back as it was then'; n.title = 'Save the whiteboard as it is now'; r.onclick = () => this.restorePoint(); n.onclick = () => { this.savePoint(); this.panel(true); toast('Saved. Restore brings the whiteboard back to this.', 2200); }; row.append(r, n); }
    };
    const endBtn = (label) => { const b = add('button', 'btn sp-end', label); b.onclick = () => this.end(); };
    const demoBtn = () => { if (!host || this.items().length) return; const b = add('button', 'btn', 'Add a demo whiteboard'); b.title = 'Made-up notes, a small diagram and a game, to try things on together'; b.onclick = () => addDemoBoard(); };   // only while the whiteboard is empty
    if (this.state === 'connected' && this.away) { add('h3', '', this.peerName ? 'Waiting for ' + this.peerName : 'Waiting for the other person'); add('p', '', 'Their browser has gone quiet. On a phone that happens when they switch to another app or lock the screen. You are reconnected as soon as they are back on the whiteboard page. ' + (host ? 'Your whiteboard is still here.' : 'Keep this tab open.')); endBtn(host ? 'End session' : 'Leave'); }
    else if (this.state === 'connected') { add('h3', '', 'Connected' + who); add('p', '', host ? `You are both on “${this.board.name}”. It is not saved anywhere, and it is erased on both screens when you end the session.` : 'You are both on this whiteboard. It lives only in this tab and is removed when the session ends.'); if (!host && this.viewOnly) add('p', 'sp-wait', 'View only: the other person has switched editing off for you.'); safety(); if (host) control(); demoBtn(); endBtn(host ? 'End session' : 'Leave'); }
    else if (host && this.state === 'alone') { add('h3', '', 'The other person left'); add('p', '', 'The whiteboard is still here. Send a new invite to let them back in, or end the session to erase it.'); control(); const b = add('button', 'btn primary', 'New invite'); b.onclick = () => { this.error = ''; this.invite(); }; endBtn('End session'); }
    else if (host) {
      add('h3', '', 'Share this whiteboard').appendChild(el_('span', 'beta', 'beta'));
      if (!this.link && !this.error) add('p', '', 'Preparing the invite…');
      if (this.link) {
        const web = location.protocol !== 'file:'; if (!this.qr || this.qr.link !== this.link) this.qr = { link: this.link, canvas: web ? qrCanvas(this.link) : null };
        add('p', 'sp-step', '1. Send this link to the other person, by text or chat.' + (this.qr.canvas ? ' If they are next to you, they can point a phone camera at the square instead.' : '')); copyRow(this.link, 'Copy link');
        if (this.qr.canvas) add('div', 'sp-qr').appendChild(this.qr.canvas);
        if (!web) add('p', 'sp-note', 'You opened the app from a file, so this link only works on this computer. Open it from its web address to invite someone else.');
        add('p', 'sp-step', '2. They open it and send you back a reply code. Paste it here.');
        const row = add('div', 'sp-row'), f = document.createElement('input'), b = el_('button', 'btn primary', 'Connect'); f.placeholder = 'Reply code'; f.setAttribute('aria-label', 'Reply code'); f.autocomplete = 'off'; f.spellcheck = false;
        const go = () => { if (f.value.trim()) this.accept(f.value); }; b.onclick = go; f.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') go(); }; f.onpaste = () => setTimeout(go, 0); row.append(f, b);
        if (this.waiting) { add('p', 'sp-wait', this.pc && this.pc.connectionState === 'failed' ? 'Reply accepted, but their browser is not answering yet. Ask them to go back to the whiteboard page and keep it on screen: a phone pauses the page while they are in another app. It connects by itself as soon as they are back.' : 'Reply accepted. Connecting…'); }
      }
      if (this.error) add('p', 'sp-error', this.error);
      add('p', 'sp-note', 'Beta: this is new. On some company, hotel and mobile networks the two browsers can’t reach each other.');
      add('p', 'sp-note', 'Only someone with this link can join, and only one person. Your two browsers talk directly and encrypted; nothing passes through or is kept on a server. The link works once, and for 10 minutes: after that a new one takes its place here.');
      const again = add('button', 'btn', 'New link'); again.onclick = () => { this.error = ''; this.invite(); }; demoBtn(); endBtn('Cancel sharing');
    } else {
      add('h3', '', 'You are invited to a whiteboard');
      if (this.code) { add('p', 'sp-step', 'Send this reply code back to the person who invited you. You are connected as soon as they paste it in.'); copyRow(this.code, 'Copy reply code', true); add('p', 'sp-wait', 'After you have sent it, come back to this page and keep it on screen. It connects by itself.'); if (this.slow) add('p', 'sp-error', 'Still not connected. If you sent the reply code a while ago, the invite has probably been used or replaced: it works once, and for 10 minutes. Ask for a new link.'); add('p', 'sp-note', 'Nothing from the session is stored in this browser.'); }
      else if (!this.error) add('p', '', 'Preparing your reply…');
      if (this.error) add('p', 'sp-error', this.error);
      endBtn('Cancel');
    }
    const me = this.me, nm = add('button', 'sp-debug-btn', me ? `You appear as “${me}”. Change` : 'Add your name for your pointer'); nm.onclick = () => this.askName(true);
    const dbg = add('button', 'sp-debug-btn', 'Copy debug info'); dbg.title = 'A short technical report to paste when sharing does not work. No addresses, no codes, nothing from the whiteboard.'; dbg.onclick = () => this.copyDebug();
    const r = $('share-btn').getBoundingClientRect(); p.classList.add('visible'); p.style.top = (r.bottom + 10) + 'px'; p.style.maxHeight = Math.max(200, innerHeight - r.bottom - 22) + 'px'; p.style.left = clamp(r.right - p.offsetWidth, 8, innerWidth - p.offsetWidth - 8) + 'px';
  }
};
$('share-btn').onclick = () => { if (Share.on && $('share-panel').classList.contains('visible')) $('share-panel').classList.remove('visible'); else Share.open(); };
window.addEventListener('pointermove', (e) => Share.point(e), { passive: true });
/* A shared session is closed off: nothing on the shared whiteboard or in the chat opens another page. Links in notes stay readable
   (and can be copied as text) but a click, a middle click, a drag or the browser's own link menu does nothing while the session is on. */
const sealed = (node) => Share.on && !!Share.board && !!node.closest && (node.closest('#chat-panel') ? true : boardId === Share.board.id && !!node.closest('#world'));
['click', 'auxclick', 'dragstart', 'contextmenu'].forEach(type => document.addEventListener(type, (e) => {
  const a = e.target && e.target.closest && e.target.closest('a[href]'); if (!a || !sealed(a)) return;
  e.preventDefault(); e.stopImmediatePropagation(); if (type === 'click' || type === 'auxclick') toast('Links are switched off in a shared session.', 2200);
}, true));
/* Chat, voice and screen: the controls */
$('chat-close').onclick = () => Share.toggleChat(false); $('chat-send').onclick = () => { Share.say(); $('chat-input').focus(); };
$('chat-input').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); Share.say(); } else if (e.key === 'Escape') { e.preventDefault(); Share.toggleChat(false); } });
$('chat-input').addEventListener('input', (e) => { const f = e.target; f.style.height = ''; f.style.height = Math.min(110, f.scrollHeight + 2) + 'px'; });
$('peer-av').onclick = () => { if (Share.needTap) Share.hear(); else Share.allowOffered(); };
$('screen-hide').onclick = () => { Share.viewHidden = true; Share.showMedia(); };
$('screen-size').onclick = (e) => { e.target.textContent = $('screen-view').classList.toggle('large') ? 'Smaller' : 'Larger'; };
$('screen-full').onclick = () => { const v = $('screen-video'); if (v.requestFullscreen) v.requestFullscreen().catch(() => {}); else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen(); };
$('screen-video').ondblclick = () => $('screen-size').click();
document.querySelector('#screen-view .sv-head').addEventListener('pointerdown', (e) => {   // drag the other person's screen out of the way
  if (e.target.closest('button') || e.button !== 0 || smallLayout()) return; e.preventDefault();
  const view = $('screen-view'), r = view.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
  track(e, { onMove: ev => { view.classList.add('moved'); view.style.left = clamp(ev.clientX - dx, 8 - r.width + 120, innerWidth - 120) + 'px'; view.style.top = clamp(ev.clientY - dy, 8, innerHeight - 40) + 'px'; }, onEnd: () => {} });
});
if (window.visualViewport) { const fit = () => document.documentElement.style.setProperty('--vvh', Math.round(visualViewport.height) + 'px'); visualViewport.addEventListener('resize', fit); fit(); }   // keeps the chat above a phone's keyboard
Share.phone();
phoneSized.addEventListener('change', () => { Share.phone(); Share.panelIfOpen(); });
window.addEventListener('pagehide', () => { if (Share.state === 'connected') Share.send({ t: 'bye' }); });
// An invite link looks like …/#join=CODE. The code is taken out of the address bar straight away.
const joinCode = () => { const m = /^#join=([A-Za-z0-9_-]{60,})$/.exec(location.hash); return m && m[1]; };
function joinFromLink() { const code = joinCode(); if (!code) return; try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} return Share.join(code); }
window.addEventListener('hashchange', () => { if (joinCode()) location.reload(); });

Share.bar();
