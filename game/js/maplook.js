// 🗺️ 지도 모양: 색 테마 · 건물 윤곽 · 물 · 길 이름 · 가게 표시 (내비 · 미니맵 · 큰 지도가 같이 써요)
import { W } from './world.js';
import { REGS } from './region.js';

const F = '"Noto Sans KR", sans-serif';
const TH = (o) => o;
export const MAP_TH = {
  day: TH({ n: '밝은 지도', ic: '☀️', land: '#f3f4f1', rural: '#e6eedb', park: '#cde8c3', ind: '#edebe4', apt: '#f1eee8', cbd: '#eff0f4', hill: [214, 231, 201, 40, 28, 46], water: '#a5d5f7', rail: '#a9b1bb', out: '#e6eaee', bld: '#e1e3e8', bldL: '#cdd1d9', road: '#ffffff', roadC: '#d3d8e0', maj: '#ffeeb8', majC: '#e2c063', hwy: '#ffb765', hwyC: '#dd8527', up: '#ffd894', upC: '#dba545', text: '#3a4654', halo: 'rgba(255,255,255,.95)', route: '#1677ff', routeC: '#0a49b8', chev: '#ffffff', me: '#1677ff', car: '#8c98a8', bus: '#27a05a', chip: '#ffffff' }),
  night: TH({ n: '어두운 지도', ic: '🌙', land: '#1b222d', rural: '#1c2829', park: '#1e3a31', ind: '#21262f', apt: '#1f2733', cbd: '#212937', hill: [30, 48, 42, -8, -10, -10], water: '#16395a', rail: '#4b5665', out: '#141a23', bld: '#2a3443', bldL: '#38455a', road: '#46536a', roadC: '#151b24', maj: '#66758f', majC: '#151b24', hwy: '#c78b45', hwyC: '#33240f', up: '#8a93a6', upC: '#151b24', text: '#e3ebf5', halo: 'rgba(17,23,32,.95)', route: '#36a3ff', routeC: '#07305c', chev: '#eaf5ff', me: '#36a3ff', car: '#7f8ea3', bus: '#3fd080', chip: '#0f1621' }),
  pastel: TH({ n: '파스텔', ic: '🌸', land: '#fbf4f6', rural: '#eef3e1', park: '#cfeed8', ind: '#f3ecea', apt: '#f8eff3', cbd: '#f1edf9', hill: [214, 238, 216, 34, 26, 40], water: '#b9e3f6', rail: '#c3b6c6', out: '#f3eaf0', bld: '#eadff0', bldL: '#d6c6e2', road: '#ffffff', roadC: '#e2d3df', maj: '#ffe3ea', majC: '#eeb0c2', hwy: '#ffc9a6', hwyC: '#e99a6c', up: '#e6d8ff', upC: '#b9a0e6', text: '#5c4a66', halo: 'rgba(255,255,255,.95)', route: '#ff5c93', routeC: '#c22c63', chev: '#ffffff', me: '#ff5c93', car: '#b1a3bd', bus: '#58c08a', chip: '#ffffff' }),
  neon: TH({ n: '네온', ic: '🌃', land: '#0d0a1c', rural: '#0e1220', park: '#0d2a2a', ind: '#120f22', apt: '#110d24', cbd: '#150f2c', hill: [16, 32, 38, -5, -8, -8], water: '#0b2b57', rail: '#4d3a78', out: '#080613', bld: '#1f1740', bldL: '#4a33a0', road: '#3d3270', roadC: '#0b0818', maj: '#6a4bd0', majC: '#0b0818', hwy: '#ff5ac8', hwyC: '#4a0f3a', up: '#8d6bff', upC: '#0b0818', text: '#f1e6ff', halo: 'rgba(10,7,22,.95)', route: '#22f0d8', routeC: '#075a56', chev: '#04211f', me: '#22f0d8', car: '#8a78c8', bus: '#7dff8a', chip: '#120c26' }),
  mono: TH({ n: '흑백', ic: '◻️', land: '#f5f5f5', rural: '#efefef', park: '#e6e9e6', ind: '#f0f0f0', apt: '#f2f2f2', cbd: '#ededed', hill: [230, 232, 230, 34, 34, 34], water: '#d3dbe2', rail: '#b0b0b0', out: '#e9e9e9', bld: '#e0e0e0', bldL: '#cfcfcf', road: '#ffffff', roadC: '#cccccc', maj: '#ffffff', majC: '#9c9c9c', hwy: '#c9c9c9', hwyC: '#7d7d7d', up: '#dedede', upC: '#8a8a8a', text: '#333333', halo: 'rgba(255,255,255,.95)', route: '#ff3b30', routeC: '#a3130b', chev: '#ffffff', me: '#111111', car: '#a2a2a2', bus: '#555555', chip: '#ffffff' }),
  green: TH({ n: '숲길', ic: '🌿', land: '#eef3e6', rural: '#dfecc9', park: '#b9dfa6', ind: '#e9e8da', apt: '#ecefe0', cbd: '#e8ece2', hill: [196, 224, 178, 44, 30, 50], water: '#93cfe0', rail: '#a3ab94', out: '#e2e9d9', bld: '#dcdfcf', bldL: '#c3c9b2', road: '#ffffff', roadC: '#ccd3bd', maj: '#fff3c0', majC: '#d9bd55', hwy: '#f6b45c', hwyC: '#c97f1f', up: '#f8dc97', upC: '#cfa243', text: '#3c4a33', halo: 'rgba(255,255,255,.95)', route: '#0e9f6e', routeC: '#065f42', chev: '#ffffff', me: '#0e9f6e', car: '#93a086', bus: '#2f7fd0', chip: '#ffffff' }),
};
for (const k in MAP_TH) MAP_TH[k].id = k;
// 고른 지도 색 ('' · auto: 낮엔 밝게 · 밤엔 어둡게). big: 큰 지도는 자동일 때 늘 밝게
export const mapTh = (pick, night = 0, big = false) => MAP_TH[pick] || (!big && night > 0.5 ? MAP_TH.night : MAP_TH.day);
const major = (e) => e.kind !== 'alley' && e.kind !== 'highway' && (e.hw >= 6.4 || e.kind === 'rural' || e.kind === 'coast');
export const rCol = (T, e, up) => (e.kind === 'highway' ? T.hwy : up ? T.up : e.kind !== 'alley' && major(e) ? T.maj : T.road);
export const rCase = (T, e, up) => (e.kind === 'highway' ? T.hwyC : up ? T.upC : e.kind !== 'alley' && major(e) ? T.majC : T.roadC);

// ---- 건물 윤곽: 256m 칸마다 한 덩어리 그림(Path2D)으로 묶어 둬서 한 번에 칠해요 ----
const TL = 256; let tiles = null, tilesOf = 0, regDone = new Set();
const key = (i, j) => i * 100003 + j;
function index(blds, i) { const b = blds[i]; if (!b || b.length < 7) return; const k = key(Math.floor(b[1] / TL), Math.floor(b[2] / TL)); let a = tiles.get(k); if (!a) tiles.set(k, (a = { l: [], p: null })); a.l.push(blds, i); }
function prep(x, z) {
  const BG = W.dbgBG && W.dbgBG(), n = BG ? BG.cells.length : 0;
  if (!tiles || tilesOf !== n) { tiles = new Map(); regDone = new Set(); tilesOf = n; if (BG && W.footSrc) for (const c of BG.cells) for (let q = 0; q < c.items.length; q += 4) index(W.footSrc(), c.items[q]); }
  for (const R of REGS) if (!regDone.has(R.id) && R.D && R.D.blds && x > R.B.x0 - 400 && x < R.B.x1 + 400 && z > R.B.z0 - 400 && z < R.B.z1 + 400) { regDone.add(R.id); const b = R.D.blds; for (let i = 0; i < b.length; i++) index(b, i); }
}
export function drawBlds(g, T, x, z, r, line, part = 0, parts = 1) { // part/parts: 여러 번에 나눠 그릴 때
  prep(x, z); const i0 = Math.floor((x - r) / TL), i1 = Math.floor((x + r) / TL), j0 = Math.floor((z - r) / TL), j1 = Math.floor((z + r) / TL);
  g.fillStyle = T.bld; g.strokeStyle = T.bldL; g.lineWidth = line; g.lineJoin = 'miter';
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    if (parts > 1 && ((i - i0) * (j1 - j0 + 1) + j - j0) % parts !== part) continue; const t = tiles.get(key(i, j)); if (!t) continue;
    if (!t.p) { t.p = new Path2D(); for (let q = 0; q < t.l.length; q += 2) { const b = t.l[q][t.l[q + 1]]; t.p.moveTo(b[1], b[2]); for (let k = 3; k + 1 < b.length; k += 2) t.p.lineTo(b[k], b[k + 1]); t.p.closePath(); } t.l = null; }
    g.fill(t.p); if (line) g.stroke(t.p);
  }
  g.lineJoin = 'round';
}
// ---- 땅 색 (용도 · 산): 작은 그림 한 장을 늘려서. 칸 종류는 한 번만 알아보고 색만 테마마다 ----
let LK = null; const LC = {};
export function landOf(T, zoneOf, hOf) {
  const B = W.bounds; if (!B) return null; const c = 44, nx = Math.ceil((B.x1 - B.x0) / c), nz = Math.ceil((B.z1 - B.z0) / c);
  if (!LK || LK.B !== B) { LK = { B, k: new Uint8Array(nx * nz), h: new Uint8Array(nx * nz) }; for (const q in LC) delete LC[q]; const ID = { rural: 1, park: 2, campus: 2, ind: 3, apt: 4, cbd: 5 }; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = B.x0 + (i + 0.5) * c, z = B.z0 + (j + 0.5) * c, h = hOf(x, z); LK.k[j * nx + i] = ID[zoneOf ? zoneOf(x, z) : ''] || 0; LK.h[j * nx + i] = h > 2 ? Math.min(255, 1 + h / 260 * 254) : 0; } }
  if (LC[T.id]) return LC[T.id];
  const cv = document.createElement('canvas'); cv.width = nx; cv.height = nz; const g = cv.getContext('2d'), im = g.createImageData(nx, nz), hx = (s) => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)], C = [T.land, T.rural, T.park, T.ind, T.apt, T.cbd].map(hx), H = T.hill;
  for (let q = 0; q < nx * nz; q++) { const h = LK.h[q], t = h / 255, r = h ? [H[0] - H[3] * t, H[1] - H[4] * t, H[2] - H[5] * t] : C[LK.k[q]]; im.data[q * 4] = r[0]; im.data[q * 4 + 1] = r[1]; im.data[q * 4 + 2] = r[2]; im.data[q * 4 + 3] = 255; }
  g.putImageData(im, 0, 0); return (LC[T.id] = { cv, x: B.x0, z: B.z0, w: nx * c, h: nz * c });
}
// ---- 물: 가까운 것만 ----
const wbox = (p, at) => { if (p._bb) return p._bb; let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const q of p.pts) { const [x, z] = at(q); a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, z); d = Math.max(d, z); } return (p._bb = [a, b, c, d]); };
export function drawWater(g, T, x, z, r) {
  g.fillStyle = T.water; g.lineCap = g.lineJoin = 'round'; const far = (b, m = 0) => b[0] - m > x + r || b[1] + m < x - r || b[2] - m > z + r || b[3] + m < z - r;
  for (const v of W.rivers || []) { if (far(wbox(v, (q) => [q.x, q.z]), v.hw)) continue; const p = v._p || (v._p = (() => { const q = new Path2D(); v.pts.forEach((s, i) => (i ? q.lineTo(s.x, s.z) : q.moveTo(s.x, s.z))); return q; })()); g.strokeStyle = T.park; g.lineWidth = v.hw * 2; g.stroke(p); g.strokeStyle = T.water; g.lineWidth = v.hw * 1.24; g.stroke(p); }
  for (const v of W.waterPolys || []) { if (far(wbox(v, (q) => q))) continue; g.fill(v._p || (v._p = (() => { const q = new Path2D(); v.pts.forEach((s, i) => (i ? q.lineTo(s[0], s[1]) : q.moveTo(s[0], s[1]))); q.closePath(); return q; })())); }
  for (const l of W.lakes || []) if (Math.abs(l.x - x) < r + l.rx && Math.abs(l.z - z) < r + l.rz) { g.beginPath(); g.ellipse(l.x, l.z, l.rx, l.rz, l.rot, 0, Math.PI * 2); g.fill(); }
  for (const R of REGS) { if (x < R.B.x0 - r || x > R.B.x1 + r || z < R.B.z0 - r || z > R.B.z1 + r) continue; for (const w of R.D.water || []) { if (!w._bb) { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; const q = new Path2D(); for (let k = 1; k + 1 < w.length; k += 2) { a = Math.min(a, w[k]); b = Math.max(b, w[k]); c = Math.min(c, w[k + 1]); d = Math.max(d, w[k + 1]); if (k === 1) q.moveTo(w[k], w[k + 1]); else q.lineTo(w[k], w[k + 1]); } q.closePath(); w._bb = [a, b, c, d]; w._p = q; } if (!far(w._bb)) g.fill(w._p); } }
}
// ---- 갈 길: 진한 테두리 + 밝은 줄 + 하얀 꺾쇠 ----
export function drawRoute(g, T, pts, w, x, z, r) {
  if (!pts || pts.length < 2) return; g.lineJoin = g.lineCap = 'round'; g.beginPath(); let on = false;
  for (let i = 0; i < pts.length; i++) { const p = pts[i], far = Math.abs(p.x - x) > r * 1.6 || Math.abs(p.z - z) > r * 1.6; if (far && !(pts[i + 1] && Math.abs(pts[i + 1].x - x) < r * 1.6 && Math.abs(pts[i + 1].z - z) < r * 1.6) && !on) continue; if (on) g.lineTo(p.x, p.z); else g.moveTo(p.x, p.z); on = !far; }
  g.strokeStyle = T.routeC; g.lineWidth = w * 1.5; g.stroke(); g.strokeStyle = T.route; g.lineWidth = w; g.stroke();
  g.strokeStyle = T.chev; g.lineWidth = w * 0.2; g.beginPath(); let acc = 0; const gap = w * 5.2, a = w * 0.24;
  for (let i = 1; i < pts.length; i++) { const p = pts[i - 1], q = pts[i], l = Math.hypot(q.x - p.x, q.z - p.z); if (l < 0.01) continue; const dx = (q.x - p.x) / l, dz = (q.z - p.z) / l; let s = gap - acc; if (Math.abs(p.x - x) < r + l && Math.abs(p.z - z) < r + l) for (; s <= l; s += gap) { const cx = p.x + dx * s, cz = p.z + dz * s; g.moveTo(cx - dx * a - dz * a * 1.15, cz - dz * a + dx * a * 1.15); g.lineTo(cx + dx * a, cz + dz * a); g.lineTo(cx - dx * a + dz * a * 1.15, cz - dz * a - dx * a * 1.15); } acc = (acc + l) % gap; }
  g.stroke();
}
// ---- 글자: 길 이름 · 가게 · 학교 (화면 칸, 겹치지 않게 몇 개만) ----
const ICO = { es: '🏫', ms: '🏫', hs: '🏫', school: '🏫', univ: '🎓', mall: '🛍️', mart: '🛒', bakery: '🥐', cafe: '☕', food: '🍴', hospital: '🏥', park: '🌳', museum: '🏛️', attraction: '📍', stadium: '🏟️', gov: '🏢', library: '📚', post: '📮', hotel: '🏨', station: '🚉', culture: '🎭', depot: '🅿️' }, BIG = { es: 2, ms: 2, hs: 2, univ: 3, mall: 3, hospital: 3, museum: 3, attraction: 2, stadium: 4, park: 1, mart: 2, station: 5, gov: 1, library: 1 };
let PL = { x: 1e9, z: 0, l: [] };
export function drawNames(g, T, near, to, w, h, x, z, r, fs, skip) {
  const box = [...(skip || [])], hit = (a) => box.some((b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]) || a[0] < 4 || a[2] > w - 4 || a[1] < 4 || a[3] > h - 4;
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  const put = (t, px, py, z2, col, wt) => { g.font = `${wt} ${z2}px ${F}`; g.lineWidth = z2 * 0.32; g.strokeStyle = T.halo; g.strokeText(t, px, py); g.fillStyle = col; g.fillText(t, px, py); };
  // 길 이름: 이름마다 내 앞쪽에서 가장 가까운 곳 한 번
  const best = new Map();
  for (const e of near) { if (!e.name || /^(골목|골목길|큰길|길|도로)$/.test(e.name) || e.unnamed || e.ramp || e.gen || (e.kind === 'alley' && fs < 11)) continue; const m = to((e.a.x + e.b.x) / 2, (e.a.z + e.b.z) / 2); if (m[0] < 24 || m[0] > w - 24 || m[1] < 12 || m[1] > h - 12) continue; const d = Math.hypot(m[0] - w / 2, (m[1] - h * 0.42) * 0.8) + (e.kind === 'alley' ? 70 : major(e) || e.kind === 'highway' ? -30 : 0) - Math.min(40, e.len * 0.3), b = best.get(e.name); if (!b || d < b.d) best.set(e.name, { d, e, m }); }
  let n = 0;
  for (const [name, b] of [...best].sort((p, q) => p[1].d - q[1].d)) {
    if (n >= 5) break; const A = to(b.e.a.x, b.e.a.z), B = to(b.e.b.x, b.e.b.z); let an = Math.atan2(B[1] - A[1], B[0] - A[0]); if (an > Math.PI / 2) an -= Math.PI; if (an < -Math.PI / 2) an += Math.PI;
    g.font = `800 ${fs}px ${F}`; const tw = g.measureText(name).width, c = Math.abs(Math.cos(an)), s = Math.abs(Math.sin(an)), ex = (tw * c + fs * s) / 2 + 2, ey = (tw * s + fs * c) / 2 + 2, bx = [b.m[0] - ex, b.m[1] - ey, b.m[0] + ex, b.m[1] + ey]; if (hit(bx)) continue; box.push(bx);
    g.save(); g.translate(b.m[0], b.m[1]); g.rotate(an); put(name, 0, 0, fs, b.e.kind === 'alley' ? T.car : T.text, 800); g.restore(); n++;
  }
  if (Math.hypot(PL.x - x, PL.z - z) > 60 || PL.n !== W.landmarks.length) { PL = { x, z, n: W.landmarks.length, l: W.landmarks.filter((l) => (l.place || l.poi) && Math.abs(l.x - x) < 420 && Math.abs(l.z - z) < 420).sort((a, b) => (BIG[b.place] || (b.poi ? 4 : 0)) - (BIG[a.place] || (a.poi ? 4 : 0))) }; }
  n = 0;
  for (const l of PL.l) {
    if (n >= 7) break; const m = to(l.x, l.z), R = fs * 0.78; if (m[0] < 20 || m[0] > w - 20 || m[1] < 20 || m[1] > h - 24) continue; const nm = l.name.length > 9 ? l.name.slice(0, 8) + '…' : l.name; g.font = `700 ${fs * 0.86}px ${F}`; const tw = Math.max(R * 2, g.measureText(nm).width) / 2 + 2, bx = [m[0] - tw, m[1] - R, m[0] + tw, m[1] + R + fs * 1.15]; if (hit(bx)) continue; box.push(bx);
    g.fillStyle = T.chip; g.strokeStyle = T.roadC; g.lineWidth = 1; g.beginPath(); g.arc(m[0], m[1], R, 0, Math.PI * 2); g.fill(); g.stroke(); g.fillStyle = '#000'; g.font = `${fs * 0.92}px ${F}`; g.fillText(ICO[l.place] || '📍', m[0], m[1] + fs * 0.06); put(nm, m[0], m[1] + R + fs * 0.62, fs * 0.86, T.text, 700); n++;
  }
}
