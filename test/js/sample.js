/* Ak@sh · js/sample.js
   Sample: the "See an example" button. Builds three made-up workspaces in the browser's private storage.
   Plain scripts loaded in order by index.html: top-level names are shared between the files. */
'use strict';

/* ── Example workspaces ──
   A fictional engineer's week on a made-up project. Nothing here is real, and nothing leaves the browser:
   the three folders live in the origin-private file system, so no folder has to be picked.
   Notes are written as Markdown below, pictures are drawn on a canvas, sizes are measured before placing. */
const SAMPLE_DIR = 'test-akash-example', SAMPLE_NAMES = { week: 'Week notes', atlas: 'Atlas', next: 'Next month' };

/* Pictures. Each returns { blob, w, h } and is drawn at twice the size it is shown. */
const SAMPLE_FONT = "'Inter Tight', 'Segoe UI', 'Helvetica Neue', Arial, sans-serif";
function sampleCanvas(w, h, bg) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, w, h); g.lineCap = g.lineJoin = 'round'; g.textBaseline = 'middle';
  const done = () => new Promise((res, rej) => c.toBlob(b => b ? res({ blob: b, w, h }) : rej(new Error('picture could not be drawn')), 'image/png'));
  // text that shrinks until it fits
  const text = (s, x, y, { size = 26, weight = 500, color = '#1B1A17', align = 'center', max = 0, italic = false } = {}) => {
    g.textAlign = align; g.fillStyle = color;
    do { g.font = `${italic ? 'italic ' : ''}${weight} ${size}px ${SAMPLE_FONT}`; size -= 1; } while (max && size > 10 && g.measureText(s).width > max);
    g.fillText(s, x, y);
  };
  const head = (x1, y1, x2, y2, L) => { const a = Math.atan2(y2 - y1, x2 - x1); g.beginPath(); g.moveTo(x2 - L * Math.cos(a - 0.45), y2 - L * Math.sin(a - 0.45)); g.lineTo(x2, y2); g.lineTo(x2 - L * Math.cos(a + 0.45), y2 - L * Math.sin(a + 0.45)); g.stroke(); };
  return { c, g, done, text, head };
}

// Monday's whiteboard, as if photographed: wobbly marker lines
function drawWhiteboard() {
  const W = 1280, H = 800, { g, done, text, head } = sampleCanvas(W, H, '#F4F5F2');
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
  const shade = g.createLinearGradient(0, 0, W, H); shade.addColorStop(0, 'rgba(255,255,255,0.7)'); shade.addColorStop(1, 'rgba(190,196,200,0.35)'); g.fillStyle = shade; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#B9BDB8'; g.lineWidth = 14; g.strokeRect(7, 7, W - 14, H - 14);
  const line = (x1, y1, x2, y2, color, w = 5) => { const n = Math.max(2, Math.round(Math.hypot(x2 - x1, y2 - y1) / 40)); g.strokeStyle = color; g.lineWidth = w; g.beginPath(); g.moveTo(x1 + rnd() * 4, y1 + rnd() * 4); for (let i = 1; i <= n; i++) g.lineTo(x1 + (x2 - x1) * i / n + rnd() * 5, y1 + (y2 - y1) * i / n + rnd() * 5); g.stroke(); };
  const box = (x, y, w, h, color) => { line(x - 6, y, x + w + 5, y, color); line(x + w, y - 5, x + w, y + h + 6, color); line(x + w + 6, y + h, x - 5, y + h, color); line(x, y + h + 5, x, y - 6, color); };
  const arrow = (x1, y1, x2, y2, color) => { line(x1, y1, x2, y2, color); g.strokeStyle = color; g.lineWidth = 5; head(x1, y1, x2, y2, 20); };
  const hand = (s, x, y, color, size = 32, tilt = 0, align = 'center') => { g.save(); g.translate(x, y); g.rotate(tilt); text(s, 0, 0, { size, weight: 600, color, align }); g.restore(); };
  const K = '#22262B', B = '#1F5FA8', R = '#C2371F', G = '#2B7A46';
  hand('Atlas cutover', 70, 80, K, 44, -0.012, 'left'); line(66, 112, 330, 108, K, 4);
  box(70, 330, 170, 90, K); hand('clients', 155, 375, K, 30, 0.01);
  arrow(246, 375, 318, 375, K);
  box(326, 330, 120, 90, K); hand('LB', 386, 375, K, 34);
  arrow(452, 350, 548, 250, K); arrow(452, 400, 548, 500, K);
  box(556, 180, 240, 100, K); hand('legacy GW', 676, 230, K, 30, -0.015);
  box(556, 470, 240, 100, B); hand('ATLAS', 676, 520, B, 36, 0.01);
  hand('90%', 470, 278, K, 28, -0.03); hand('10%', 468, 478, R, 30, 0.02);
  g.strokeStyle = R; g.lineWidth = 4; g.beginPath(); g.ellipse(468, 478, 46, 27, -0.08, 0.2, Math.PI * 2 + 0.5); g.stroke();
  arrow(802, 240, 928, 340, K); arrow(802, 510, 928, 410, B);
  box(936, 320, 230, 110, K); hand('services', 1051, 375, K, 32, 0.01);
  line(676, 576, 676, 632, B, 4); box(580, 640, 190, 76, B); hand('token cache', 675, 678, B, 26, -0.01); hand('TTL ??', 846, 684, R, 30, 0.04);
  ['1. shadow traffic', '2. 10% canary', '3. 50%, then 100%', '4. Lua goes away'].forEach((s, i) => hand(s, 900, 70 + i * 46, G, 28, i % 2 ? 0.008 : -0.008, 'left'));
  hand('rollback = flip LB weight', 1040, 560, R, 28, -0.02); line(880, 584, 1202, 576, R, 4);
  box(1010, 690, 210, 60, K); hand("DON'T ERASE", 1115, 720, K, 24);
  return done();
}
const WB = { cache: [556 / 1280, 622 / 800, 920 / 1280, 734 / 800], ten: [424 / 1280, 512 / 800] };

// The target design, as a screenshot from the design doc
function drawArchitecture() {
  const W = 1280, H = 800, { g, done, text, head } = sampleCanvas(W, H, '#FFFFFF');
  const box = (x, y, w, h, fill, stroke, dash) => { g.beginPath(); g.roundRect(x, y, w, h, 12); g.fillStyle = fill; g.fill(); g.setLineDash(dash || []); g.strokeStyle = stroke; g.lineWidth = 2.5; g.stroke(); g.setLineDash([]); };
  const arrow = (pts, color = '#5B6472', dash) => { g.setLineDash(dash || []); g.strokeStyle = color; g.lineWidth = 2.5; g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.stroke(); g.setLineDash([]); const n = pts.length; head(pts[n - 4], pts[n - 3], pts[n - 2], pts[n - 1], 12); };
  text('Atlas gateway · request path (target)', 40, 52, { size: 30, weight: 600, align: 'left' });
  text('Design doc v3, page 2', 40, 90, { size: 20, color: '#8A8F98', align: 'left' });
  ['Web', 'Mobile', 'Partners'].forEach((s, i) => { box(40, 210 + i * 90, 160, 60, '#F4F1EA', '#C9C2B2'); text(s, 120, 240 + i * 90, { size: 22, max: 140 }); arrow([200, 240 + i * 90, 262, 318 + (i - 1) * 14]); });
  box(266, 250, 130, 150, '#EEF2F7', '#9DB3D6'); text('Edge LB', 331, 325, { size: 22, weight: 600, max: 115 });
  box(450, 150, 470, 360, '#F5F8FC', '#9DB3D6'); text('Atlas gateway (Envoy)', 470, 184, { size: 22, weight: 600, align: 'left', color: '#2F4A73' });
  arrow([396, 325, 466, 325]);
  [['TLS', '#FFFFFF'], ['Auth', '#FFFFFF'], ['Rate limit', '#FFF4D6'], ['Router', '#FFFFFF']].forEach(([s, fill], i) => { const x = 470 + i * 105; box(x, 250, 95, 150, fill, '#6F87AE'); text(s, x + 47, 325, { size: 20, weight: 600, max: 78 }); if (i) arrow([x - 10, 325, x - 1, 325]); });
  box(556, 428, 138, 56, '#E8F1E8', '#7FA884'); text('token cache', 625, 456, { size: 18, max: 120 }); arrow([622, 428, 622, 402], '#7FA884');
  ['Orders', 'Billing', 'Search'].forEach((s, i) => { box(990, 170 + i * 110, 240, 72, '#F4F1EA', '#C9C2B2'); text(s, 1110, 206 + i * 110, { size: 22, max: 220 }); arrow([880, 310 + i * 15, 986, 206 + i * 110]); });
  box(450, 580, 220, 90, '#EFE9F6', '#A892C4'); text('Control plane (xDS)', 560, 625, { size: 20, weight: 600, max: 200 }); arrow([520, 580, 520, 514], '#A892C4'); text('config', 478, 548, { size: 17, color: '#8A6FB0', italic: true });
  box(700, 580, 180, 90, '#FDEDE8', '#D49A8A'); text('Redis · counters', 790, 625, { size: 20, weight: 600, max: 164 }); arrow([727, 580, 727, 402], '#D49A8A');
  box(990, 560, 240, 110, '#FAFAFA', '#A9ADB3', [9, 7]); text('Legacy gateway', 1110, 600, { size: 21, weight: 600, color: '#6B7079', max: 220 }); text('nginx + Lua · retire', 1110, 632, { size: 18, color: '#8A8F98', italic: true, max: 220 });
  arrow([331, 400, 331, 740, 1110, 740, 1110, 674], '#A9ADB3', [9, 7]); text('today 100% of traffic, 0% after cutover', 720, 720, { size: 18, color: '#8A8F98', italic: true });
  return done();
}
const AR = { redis: [688 / 1280, 566 / 800, 892 / 1280, 684 / 800], cache: [548 / 1280, 456 / 800], legacy: [978 / 1280, 548 / 800, 1242 / 1280, 684 / 800], plane: [372 / 1280, 660 / 800, 446 / 1280, 630 / 800] };

// Thursday's latency graph
function drawLatencyChart() {
  const W = 1280, H = 720, { g, done, text } = sampleCanvas(W, H, '#FFFFFF'), L = 110, R = 1230, T = 110, B = 620, X = (m) => L + (R - L) * m / 90, Y = (ms) => B - (B - T) * ms / 2800;
  text('Legacy gateway · p99 latency (ms)', 40, 48, { size: 28, weight: 600, align: 'left' });
  g.fillStyle = '#2F6FB5'; g.fillRect(900, 40, 26, 5); text('p99', 936, 43, { size: 19, align: 'left', color: '#5B6472' }); g.fillStyle = '#C9A227'; g.fillRect(1010, 40, 26, 5); text('retries / s (×10)', 1046, 43, { size: 19, align: 'left', color: '#5B6472' });
  for (let ms = 0; ms <= 2800; ms += 400) { g.strokeStyle = '#ECEDEF'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(L, Y(ms)); g.lineTo(R, Y(ms)); g.stroke(); text(String(ms), L - 14, Y(ms), { size: 18, align: 'right', color: '#8A8F98' }); }
  ['13:30', '13:45', '14:00', '14:15', '14:30', '14:45', '15:00'].forEach((s, i) => text(s, X(i * 15), B + 30, { size: 18, color: '#8A8F98' }));
  g.setLineDash([10, 8]); g.strokeStyle = '#C2371F'; g.lineWidth = 2; g.beginPath(); g.moveTo(L, Y(800)); g.lineTo(R, Y(800)); g.stroke(); g.setLineDash([]); text('SLO 800 ms', R - 6, Y(800) - 16, { size: 18, color: '#C2371F', align: 'right' });
  let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
  const spike = (m) => m < 38 ? 0 : m < 41 ? (m - 38) / 3 : m < 50 ? 1 - (m - 41) * 0.02 + rnd() * 0.12 : m < 52 ? (52 - m) / 2 * 0.8 : 0;
  const series = (color, f, w) => { g.strokeStyle = color; g.lineWidth = w; g.beginPath(); for (let m = 0; m <= 90; m += 0.5) { const y = Y(f(m)); if (m) g.lineTo(X(m), y); else g.moveTo(X(m), y); } g.stroke(); };
  series('#C9A227', (m) => 90 + rnd() * 30 + spike(m - 1) * 1500, 3);
  series('#2F6FB5', (m) => 230 + rnd() * 50 + spike(m) * 2250, 4);
  return { done, at: (m, ms) => [X(m) / W, Y(ms) / H] };
}

/* Notes, frames and links. Positions are filled in by sampleLayout. */
function sampleNote(id, md, at, o = {}) {
  const dom = fragment(normalizeHtml(markdownToHtml(md.trim())));
  const item = { id, type: 'text', x: 0, y: 0, width: 340, height: 44, autoSize: false, tags: [], ...o, createdAt: at };
  setNoteHtml(item, dom); syncInlineTags(item, dom); item.modifiedAt = o.modifiedAt || at; return item;
}
const sampleImage = (id, pic, file, name, width, at, marks) => ({ id, type: 'image', x: 0, y: 0, width, height: Math.round(width * pic.h / pic.w), naturalWidth: pic.w, naturalHeight: pic.h, file, originalName: name, tags: [], marks, createdAt: at, modifiedAt: at });
const sampleMark = (id, k, p, text, o = {}) => ({ id, k, p: p.map(v => Math.round(v * 1e4) / 1e4), text, ask: true, ...o });
const sampleLink = (id, ws, target, at) => ({ id, type: 'canvaslink', x: 0, y: 0, width: 280, height: 56, targetWorkspaceId: ws.id, targetWorkspaceName: ws.name, targetItemId: target.id, targetItemPreview: getItemPreview(target), targetItemType: target.type, tags: [], createdAt: at, modifiedAt: at });

// Heights come from the page itself, so notes fit their text in whatever font is showing
function sampleMeasure(items) {
  const host = el_('div'); host.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;visibility:hidden;'; document.body.appendChild(host);
  items.filter(i => i.type === 'text').forEach(i => { const el = makeElement(i); host.appendChild(el); updateItemElement(el, i); fitNote(i, el); });
  host.remove();
}
/* A layout is a tree: an item, { col: [...] }, { row: [...] } or { frame: title, color, in: node }.
   place() puts the tree at x, y and returns the items in drawing order (frames first). */
function sampleLayout(node, x, y) {
  const frames = [], items = [], G = 24, P = 28, low = (i) => (i.tags || []).length ? 30 : 0;   // tag chips hang below an item
  const size = (n) => {
    if (n.frame !== undefined) { const s = size(n.in); return n.s = { w: s.w + P * 2, h: s.h + P * 2 }; }
    if (n.col) { const s = n.col.map(size); return n.s = { w: Math.max(...s.map(a => a.w)), h: s.reduce((a, b) => a + b.h, 0) + G * (s.length - 1) }; }
    if (n.row) { const s = n.row.map(size); return n.s = { w: s.reduce((a, b) => a + b.w, 0) + (n.gap || G) * (s.length - 1), h: Math.max(...s.map(a => a.h)) }; }
    return { w: n.width, h: n.height + low(n) };
  };
  const put = (n, x, y) => {
    if (n.frame !== undefined) { frames.push({ id: n.id, type: 'frame', x, y, width: n.s.w, height: n.s.h, bgColor: n.color || 'cream', title: n.frame, tags: [], createdAt: n.at, modifiedAt: n.at }); put(n.in, x + P, y + P); }
    else if (n.col) n.col.forEach(c => { put(c, x, y); y += (c.s || size(c)).h + G; });
    else if (n.row) n.row.forEach(c => { put(c, x, y); x += (c.s || size(c)).w + (n.gap || G); });
    else if (!n.spacer) { n.x = x; n.y = y; items.push(n); }
  };
  size(node); put(node, x, y); return [...frames, ...items];
}
// Start with the whole canvas in view
function sampleView(items) {
  const b = bounds(items), w = Math.max(600, innerWidth), h = Math.max(400, innerHeight), top = 70, bottom = 90;
  const zoom = clamp(Math.min((w - 80) / (b.r - b.l), (h - top - bottom - 50) / (b.b - b.t)), 0.25, 1);
  return { zoom, pan: { x: Math.round(w / 2 - (b.l + b.r) / 2 * zoom), y: Math.round((top + h - bottom) / 2 + 12 - (b.t + b.b) / 2 * zoom) } };
}

async function buildSample(projects) {
  const now = Date.now(), day = (ago, h, m = 0) => { const d = new Date(now - ago * 864e5); d.setHours(h, m, 0, 0); return Math.min(d.getTime(), now - 3e5); };
  const due = (n) => 'due:' + dateStr(new Date(now + n * 864e5));
  const mon = day(4, 10, 30), tue = day(3, 9, 40), wed = day(2, 15), thu = day(1, 16), fri = day(0, 9);
  const [wb, arch] = await Promise.all([drawWhiteboard(), drawArchitecture()]), chartDraw = drawLatencyChart(), chart = await chartDraw.done();
  const N = sampleNote, W = projects.week, A = projects.atlas, X = projects.next;

  // ── Week notes: one frame per meeting
  const w = {
    week: N('ex-w-week', `
## This week
[x] Design review for the cutover
[x] Canary plan to @Sarah
[ ] Give @Priya a cutover date
[ ] Write up Thursday's incident
[ ] Read the Lua plugin list`, mon - 36e5, { width: 300, bgColor: 'cream', modifiedAt: fri }),
    design: N('ex-w-design', `
## Design review: Atlas cutover
With @Jim, @Sarah, Dev and Lena. #atlas #cutover
- Shadow traffic first, then a 10% canary
- Rollback is the LB weight, under a minute
- Lua plugins are **not** ported, they are retired
[x] Send the canary plan to @Sarah
[ ] Compare error rates: shadow against legacy
[?] @Jim is the token cache shared between pods?
[?] @Sarah what is the alert threshold during the canary?`, mon, { width: 380 }),
    board: sampleImage('ex-w-board', wb, 'img-example-whiteboard.png', 'whiteboard.png', 520, mon + 18e5, [
      sampleMark('ex-m-wb1', 'box', WB.cache, '@Jim what is this? It never came up in the review'),
      sampleMark('ex-m-wb2', 'pin', WB.ten, 'Who decides when 10% becomes 50%? @Priya needs to know')]),
    standup: N('ex-w-standup', `
### Standup
- Shadow traffic is on since 9:40, no diffs so far
- Lena: the staging cert runs out on Friday
[?] @Sarah can we get the diff report every morning?`, tue, { width: 320 }),
    cert: N('ex-w-cert', 'Renew the staging cert #atlas', tue + 6e5, { width: 320, tags: ['action', due(-1)] }),
    hallway: N('ex-w-hallway', `
### In the hallway
Dev says search will send three times the calls we planned for.
[?] @Jim do we size the rate limit for that? #ratelimit`, tue + 72e5, { width: 320 }),
    priya: N('ex-w-priya', `
## 1:1 with Priya
- She needs a cutover date for the customer notice
- A week later is fine if the canary is noisy
- Wants one page on what changes for partners
[ ] Draft the partner one-pager
[?] Can we cut over during the quarter-end freeze?
[?] Who signs off the customer notice?
[x?] Budget for the load test: approved`, wed, { width: 360, tags: ['@Priya'] }),
    date: N('ex-w-date', 'Give @Priya a cutover date #cutover', wed + 30e5, { width: 360, tags: ['action', 'p1', due(2)] }),
    incident: N('ex-w-incident', `
## Incident review: latency spike at 14:08
13 minutes with p99 over 2 s on the legacy gateway. #incident #ratelimit
- A limiter config push halved the limits
- Clients retried, and the retries hit the limit again
- Fixed by rolling the config back at 14:21
[x] Timeline to the incident channel
[ ] Add a retry budget to the Atlas plan
[?] @Sarah why did nothing page until 14:15?
[?] @Jim does Atlas take config the same way?`, thu, { width: 380 }),
    chart: sampleImage('ex-w-chart', chart, 'img-example-latency.png', 'latency-thursday.png', 520, thu + 12e5, [
      sampleMark('ex-m-ch1', 'box', [...chartDraw.at(36, 2700), ...chartDraw.at(54, 100)], '@Sarah why did retries pile up here? A budget should have stopped them'),
      sampleMark('ex-m-ch2', 'pin', chartDraw.at(51.5, 1250), 'Config rolled back at 14:21', { ask: false })]),
    budget: N('ex-w-budget', 'Retry budget in Atlas before we go to 50% #atlas', thu + 40e5, { width: 300, tags: ['action', 'p2', due(5)] })
  };

  // ── Atlas: the topic, with what is decided and what is still open
  const a = {
    arch: sampleImage('ex-a-arch', arch, 'img-example-architecture.png', 'atlas-architecture.png', 640, mon + 9e6, [
      sampleMark('ex-m-ar1', 'box', AR.redis, '@Sarah are the limits per tenant or global? Is Redis the only copy?'),
      sampleMark('ex-m-ar2', 'pin', AR.cache, '@Jim what is the TTL, and what happens when keys rotate?'),
      sampleMark('ex-m-ar3', 'arrow', AR.plane, 'Who pushes config after the cutover? @Sarah'),
      sampleMark('ex-m-ar4', 'box', AR.legacy, 'Which Lua plugins still matter? @Jim: only header rewrite', { done: true })]),
    read: N('ex-a-read', `
### What I understand so far
- Every request: TLS, auth, rate limit, router
- Config comes from the control plane, not from files
- Legacy stays up until Atlas takes 100%
[?] @Jim is routing set per service or per route?`, mon + 96e5, { width: 320, linkedImageId: 'ex-a-arch' }),
    decided: N('ex-a-decided', `
## Decided
- **Shadow traffic before any real traffic** (Monday, design review)
- **Rollback is the LB weight**, nothing else
- **Lua plugins are retired**, not ported
- **A retry budget before 50%** (Thursday, after the incident)`, mon + 12e6, { width: 340, bgColor: 'sage', modifiedAt: thu + 5e6 }),
    jim: N('ex-a-jim', `
### For Jim
[?] Token cache: what is the TTL?
[?] Can two config versions run side by side?
[x?] Is the header rewrite plugin still needed? Yes, port only that one`, tue + 9e6, { width: 290, tags: ['@Jim'] }),
    sarah: N('ex-a-sarah', `
### For Sarah
[?] Which dashboards do we watch during the canary?
[?] Who is on call the night of the cutover?`, tue + 95e5, { width: 290, tags: ['@Sarah'] }),
    priya: N('ex-a-priya', `
### For Priya
[?] Do partners get a test window before the cutover?
[x?] Can the notice name the date? Only once the canary is clean`, wed + 4e6, { width: 290, tags: ['@Priya'] }),
    rollout: N('ex-a-rollout', `
## Rollout
Agreed on Monday. #atlas #cutover
1. Shadow traffic, compare the responses
2. 10% canary for two days
3. 50%, then 100%
4. Legacy off, Lua retired
[x] Shadow traffic on
[ ] Canary dashboards
[ ] Rollback drill with @Sarah
[ ] Partner notice out`, mon + 13e6, { width: 340, modifiedAt: tue })
  };
  a.arch.noteItemId = a.read.id;

  // ── Next month: parked during the week, each with a link back to where it came from
  const x = {
    intro: N('ex-x-intro', `
## Next month
Things that came up this week and can wait. Each one links back to the note it came from.`, tue + 8e6, { width: 420, bgColor: 'cream' }),
    tenant: N('ex-x-tenant', `
### Rate limits per tenant
Global limits are enough for the cutover. Per tenant needs the billing data first. #ratelimit`, thu + 45e5, { width: 320 }),
    lua: N('ex-x-lua', `
### Retire the Lua plugins
Only header rewrite is ported. Someone has to say the other six can go.
[?] @Jim who owned the geo plugin?`, mon + 14e6, { width: 320 }),
    load: N('ex-x-load', `
### Load test at twice the peak
Budget is approved. Wait for the canary dashboards. #atlas`, wed + 5e6, { width: 320 }),
    diff: N('ex-x-diff', `
### Diff report every morning
Nice to have once shadow traffic is off.`, tue + 85e5, { width: 320 }),
    runbook: N('ex-x-runbook', `
### Runbook for the rollback
Write it right after the drill, while it is fresh. #cutover`, thu + 6e6, { width: 320 })
  };

  const link = (id, ws, target, at) => sampleLink(id, ws, target, at);
  const wl = { arch: link('ex-w-l1', A, a.arch, mon + 2e7), atlas: link('ex-w-l2', A, a.decided, fri), next: link('ex-w-l3', X, x.intro, fri), tenant: link('ex-w-l4', X, x.tenant, thu + 46e5) };
  const al = { design: link('ex-a-l1', W, w.design, mon + 12e6), incident: link('ex-a-l2', W, w.incident, thu + 5e6) };
  const xl = { tenant: link('ex-x-l1', W, w.incident, thu + 45e5), lua: link('ex-x-l2', W, w.design, mon + 14e6), load: link('ex-x-l3', W, w.priya, wed + 5e6), diff: link('ex-x-l4', W, w.standup, tue + 85e5), runbook: link('ex-x-l5', A, a.rollout, thu + 6e6) };

  sampleMeasure([...Object.values(w), ...Object.values(a), ...Object.values(x)]);
  const F = (id, frame, color, at, inner) => ({ id, frame, color, at, in: inner }), big = 64;
  const layouts = {
    week: { row: [{ col: [w.week, wl.atlas, wl.next] }, { col: [
      { row: [F('ex-w-f1', 'Mon · Design review', 'sky', mon, { row: [w.design, { col: [w.board, wl.arch] }] }), F('ex-w-f2', 'Tue · Standup', 'cream', tue, { col: [w.standup, w.cert, w.hallway] })], gap: big },
      { row: [F('ex-w-f3', 'Wed · 1:1 with Priya', 'lavender', wed, { col: [w.priya, w.date] }), F('ex-w-f4', 'Thu · Incident review', 'peach', thu, { row: [w.incident, { col: [w.chart, { row: [w.budget, wl.tenant] }] }] })], gap: big }] }], gap: big },
    atlas: { col: [
      { row: [F('ex-a-f1', 'Architecture', 'sky', mon, { row: [a.arch, { col: [a.read, al.design] }], gap: 40 }), F('ex-a-f2', 'Decisions', 'sage', mon, { col: [a.decided, al.incident] })], gap: big },
      { row: [F('ex-a-f3', 'Open questions', 'peach', tue, { row: [a.jim, a.sarah, a.priya] }), F('ex-a-f4', 'Rollout', 'lavender', mon, a.rollout)], gap: big }] },
    next: { col: [x.intro, { row: [
      F('ex-x-f1', 'Atlas, after the cutover', 'sky', mon, { col: [{ row: [x.tenant, xl.tenant] }, { row: [x.lua, xl.lua] }, { row: [x.load, xl.load] }] }),
      F('ex-x-f2', 'Smaller things', 'cream', tue, { col: [{ row: [x.diff, xl.diff] }, { row: [x.runbook, xl.runbook] }] })], gap: big }] }
  };
  const docs = {};
  for (const k of Object.keys(layouts)) {
    const items = sampleLayout(spaceRows(layouts[k]), 120, 140);
    docs[k] = { version: 2, items, ...sampleView(items), dailyNotes: {} };
  }
  return { docs, images: { week: [['img-example-whiteboard.png', wb.blob], ['img-example-latency.png', chart.blob]], atlas: [['img-example-architecture.png', arch.blob]], next: [] } };
}
// Stacked rows that hold frames get extra space between them, for the titles above each frame
function spaceRows(node) {
  if (node.col) node.col = node.col.flatMap((c, i) => { spaceRows(c); const framed = c.row && c.row.some(n => n.frame !== undefined) || c.frame !== undefined; return i && framed ? [{ width: 1, height: 20, spacer: true }, c] : [c]; });
  if (node.row) node.row.forEach(spaceRows);
  if (node.in) spaceRows(node.in);
  return node;
}

async function sampleFonts() {   // wait a moment for the typefaces, so measured sizes match what is shown
  const wait = (ms) => new Promise(r => setTimeout(r, ms)), sheet = $('fonts');
  for (let i = 0; i < 15 && sheet && !sheet.sheet; i++) await wait(100);
  try { await Promise.race([Promise.all(["400 14px 'Inter Tight'", "500 14px 'Inter Tight'", "600 14px 'Inter Tight'", "500 20px 'Fraunces'", "400 12px 'JetBrains Mono'"].map(f => document.fonts.load(f))), wait(2500)]); } catch (e) {}
}
let sampleBusy = false;
async function openExample() {
  if (sampleBusy) return; sampleBusy = true; const btn = $('hub-example-btn'), label = btn.textContent;
  try {
    const have = Object.values(SAMPLE_NAMES).map(n => recentProjects.find(p => p.sample && p.name === n));
    if (have.every(Boolean)) { await openProject(have[0]); return; }
    btn.textContent = 'Building the example…';
    if (!navigator.storage || !navigator.storage.getDirectory) throw new Error('no private storage');
    const root = await navigator.storage.getDirectory();
    try { await root.removeEntry(SAMPLE_DIR, { recursive: true }); } catch (e) {}   // an example removed from the list starts fresh
    const parent = await root.getDirectoryHandle(SAMPLE_DIR, { create: true }), projects = {};
    recentProjects = recentProjects.filter(p => !p.sample);
    for (const [k, name] of Object.entries(SAMPLE_NAMES)) projects[k] = { id: 'dir_' + uid(), name, handle: await parent.getDirectoryHandle(name, { create: true }), lastOpened: Date.now(), sample: true };
    await sampleFonts();
    const { docs, images } = await buildSample(projects);
    for (const k of Object.keys(projects)) {
      const st = new FolderStorage(projects[k].handle);
      for (const [name, blob] of images[k]) await st.writeTo('images', name, blob);
      await st.saveCanvas(JSON.stringify(docs[k], null, 2));
    }
    recentProjects.push(...Object.values(projects)); await persistProjects();
    await openProject(projects.week);
  } catch (e) {
    console.warn('Example failed:', e);
    toast('The example could not be made here. It needs Chrome or Edge on a computer, opened from a web address.', 6000);
  } finally { btn.textContent = label; sampleBusy = false; }
}
$('hub-example-btn').onclick = openExample; $('hub-browser-btn').onclick = startKept;
// welcome.html links here with ?example
function exampleFromLink() {
  if (!new URLSearchParams(location.search).has('example')) return;
  try { history.replaceState(null, '', location.pathname); } catch (e) {}
  openExample();
}

/* ── Demo whiteboard ──
   "Add a demo whiteboard" in the share panel: something to look at and try together as soon as the other person joins.
   All of it is made up. Only notes, a frame, shapes, lines and one pen stroke, so there is no picture to send. */
function buildDemo(x, y) {
  const at = Date.now(), id = () => 'demo-' + uid(), N = (md, o) => sampleNote(id(), md, at, o), hold = (width, height) => ({ width, height, tags: [], hold: true });
  const ink = (type, o) => newInk(type, { id: id(), stroke: 'ink', sw: 2.5, ...o });
  const flow = hold(540, 200), grid = hold(200, 200);
  const hello = N(`
## Hello!
This whiteboard is on both our screens. Whatever one of us writes, draws or moves, the other sees straight away.
It is saved nowhere, and it is gone when we end the session.`, { width: 320, bgColor: 'cream' });
  const tryIt = N(`
## Try it
[ ] Tick this box
[ ] Drag this note somewhere else
[ ] Double-click empty space and write a note
[ ] Draw something with the pen
[ ] Say hello in the **Chat**: the button next to Share`, { width: 320 });
  const plan = [N(`
**Where?**
- The lake
- The climbing hall
- Your idea here`, { width: 240, bgColor: 'sage' }), N(`
**When?**
[ ] Morning
[ ] After lunch
[ ] Whenever it stops raining`, { width: 240, bgColor: 'peach' }), N(`
**Who brings what?**
- Me: snacks
- You: …`, { width: 240, bgColor: 'lavender' })];
  const play = N('**Tic-tac-toe.** You are O. Pick the pen: your move.', { width: 200 });
  sampleMeasure([hello, tryIt, ...plan, play]);
  const items = sampleLayout({ row: [{ col: [hello, tryIt] }, { col: [
    { frame: 'Plan a Saturday', color: 'sky', id: id(), at, in: { row: plan } },
    { width: 1, height: 12, spacer: true },
    { row: [flow, { col: [play, grid] }], gap: 60 },
  ] }], gap: 48 }, x, y).filter(i => !i.hold);

  // A small diagram: three shapes, joined arrows, and a pen stroke around the last one
  const shape = (kind, text, dx, dy, w, h, o) => ink('shape', { kind, text, x: flow.x + dx, y: flow.y + dy, width: w, height: h, ...o });
  const idea = shape('round', 'An idea', 0, 65, 130, 70, { bgColor: 'cream' }), ask = shape('diamond', 'Both like it?', 190, 40, 150, 120), go = shape('round', 'Do it', 400, 65, 120, 70, { bgColor: 'sage' });
  const map = new Map([idea, ask, go].map(i => [i.id, i]));
  const join = (a, b) => { const l = ink('line', { flip: 0, head: 'end', fromId: a.id, toId: b.id }), ca = centre(a), cb = centre(b); setLineEnds(l, ca.x, ca.y, cb.x, cb.y); syncLine(l, map); return l; };
  const ring = []; for (let k = 0; k <= 26; k++) { const a = -2.2 + k * 0.262, r = 0.47 + 0.03 * Math.sin(k * 1.7) - k * 0.0012; ring.push(Math.round((0.5 + Math.cos(a) * r) * 1e4) / 1e4, Math.round((0.5 + Math.sin(a) * r) * 1e4) / 1e4); }
  const loop = ink('draw', { x: go.x - 22, y: go.y - 20, width: go.width + 44, height: go.height + 40, pts: ring, stroke: 'green', sw: 2.5 });

  // Tic-tac-toe: four lines and the first X
  const bar = (x1, y1, x2, y2, o) => { const l = ink('line', { flip: 0, head: 'none', sw: 4, ...o }); setLineEnds(l, grid.x + x1, grid.y + y1, grid.x + x2, grid.y + y2); return l; };
  const game = [bar(70, 10, 70, 190), bar(130, 10, 130, 190), bar(10, 70, 190, 70), bar(10, 130, 190, 130), bar(84, 84, 116, 116, { stroke: 'red' }), bar(116, 84, 84, 116, { stroke: 'red' })];
  return [...items, idea, ask, go, join(idea, ask), join(ask, go), loop, ...game];
}
async function addDemoBoard() {   // host only, onto the shared whiteboard
  if (!Share.on || Share.role !== 'host' || !Share.board) return;
  if (boardId !== Share.board.id) switchBoard(Share.board.id);
  Ed.finish(); await sampleFonts(); if (!Share.on || boardId !== Share.board.id) return;
  const b = state.items.length ? bounds(state.items) : null, items = buildDemo(b ? b.l : 120, b ? b.b + 120 : 140);
  pushUndo(); state.items.push(...items); renderAll(); scheduleSave(); zoomToSelection(items, 1); Share.panelIfOpen();
}
