// 🗺️ 지도 만들기: 길 · 교차로 신호등(위치 · 시간) · 건물 · 물 · 정류장 · 버스 노선 · 출발 위치를 직접 그려요
// 만든 지도는 게임의 실제 지도와 같은 모양의 자료로 바뀌어서, 같은 3D 도로 · 차선 · 신호 · 건물로 세워져요
import { S, save } from './state.js';
import { W } from './world.js';
import { registerScreen, show, modal, confirmBox } from './ui.js';

const OX = 60000, OZ = 30000; // 만든 지도는 광주에서 멀리 떨어진 빈 땅에 세움 (광주 시설과 겹치지 않게)
// 길 종류: 실제 지도 등급 그대로 (차로 수 · 제한속도 · 폭)
export const ME_ROADS = [
  [0, '🛣️ 고속도로', '왕복 4차로 · 100 · 신호 없음', 12],
  [1, '자동차 전용', '왕복 6차로 · 80', 11.9],
  [2, '큰 대로', '왕복 6차로 · 60', 11.3],
  [3, '4차로 길', '왕복 4차로 · 50', 7.5],
  [4, '2차로 길', '왕복 2차로 · 50', 4.3],
  [5, '골목길', '좁은 길 · 30', 3.7],
];
const HW = { 0: 12, 1: 11.9, 2: 11.3, 3: 7.5, 4: 4.3, 5: 3.7, 6: 3.4 };
export const ME_BLD = [['house', '🏠 집', 7, '#d9b38c'], ['villa', '🏘️ 빌라', 13, '#c98f6c'], ['shop', '🏪 상가', 16, '#e7c45a'], ['apt', '🏢 아파트', 48, '#9fb6d6'], ['office', '🏙️ 빌딩', 62, '#8fd0e0'], ['factory', '🏭 공장', 11, '#b4b8bc'],
  ['school', '🏫 학교', 15, '#e8d7a8'], ['hospital', '🏥 병원', 26, '#cfe6ee'], ['mart', '🛒 마트', 12, '#f0b05a'], ['cvs', '🏬 편의점', 4, '#7fd0a8']];
const BT = Object.fromEntries(ME_BLD.map((b) => [b[0], b]));
// 🏗️ 건물 꾸미기: 종류~벽~색~간판 을 한 줄로 저장 (예: 'shop~brick~b0503c~무지개 분식') — 예전 지도는 종류만 있어요
const bP = (v) => { const a = String(v || 'house').split('~'); return { t: a[0], w: a[1] || '', c: a[2] || '', n: a[3] || '' }; };
const bF = (o) => (o.w || o.c || o.n ? [o.t, o.w, o.c, String(o.n).replace(/~/g, ' ').slice(0, 14)].join('~') : o.t);
const ME_WALL = [['', '자동'], ['brick', '🧱 벽돌'], ['tile', '타일 띠창'], ['stone', '돌'], ['glass', '유리'], ['curtain', '통유리'], ['apt', '아파트 창'], ['metal', '공장 판']];
const ME_BCOL = ['', 'ffffff', 'f2e6d0', 'e0b48c', 'c9785a', 'b0503c', 'e9c84a', '8fc98a', '8fb8e0', 'b9a0d8', '9aa3a8', '4a5058'];
const BSUF = { school: '초등학교', hospital: '병원', mart: '마트', cvs: '편의점' };
const newBld = (t) => (BSUF[t] ? bF({ t, w: '', c: '', n: NAMES[Math.floor(Math.random() * NAMES.length)] + BSUF[t] }) : t); // 학교 · 병원 · 마트 · 편의점은 (가짜) 이름 간판을 달고 나와요
const NAMES = ['해님', '달빛', '별빛', '무지개', '햇살', '구름', '바람', '은하', '꿈나무', '새싹', '푸른', '하늘', '빛고을', '솔빛', '사랑'];
const SUF = { 0: '고속도로', 1: '대로', 2: '대로', 3: '로', 4: '길', 5: '골목', 6: '골목' };
const RT = [['trunk', '간선'], ['branch', '지선'], ['village', '마을'], ['express', '급행']];
const SIG0 = [1, 30, 3, 10, 25, 8, 0];

const ED = { m: null, tool: 'road', cls: 3, one: false, bt: 'house', sel: null, draw: [], route: null, undo: [], view: { cx: 0, cz: 0, sc: 1.2 }, ptr: new Map(), hover: null, dirty: false };
let cv = null, g = null, raf = 0, app = null;
try { window.__me = ED; } catch (e) { /* 검사용 */ }

// ---------- 지도 자료 ----------
function blank(name) { return { id: 'm' + Date.now().toString(36), name: name || '내 지도', n: [], e: [], b: [], w: [], p: [], f: [], rail: [], t: [], s: [], r: [], sig: {}, start: null }; }
const maps = () => (S.myMaps = S.myMaps || []);
function snapshot() { ED.undo.push(JSON.stringify(ED.m)); if (ED.undo.length > 40) ED.undo.shift(); ED.dirty = true; }
function undo() { const s = ED.undo.pop(); if (!s) return hint('더 되돌릴 게 없어요'); ED.m = JSON.parse(s); ED.sel = null; ED.draw = []; panel(); redraw(); }
const alive = (i) => !!ED.m.n[i];
const deg = (i) => ED.m.e.reduce((a, e) => a + (e && (e[0] === i || e[1] === i) ? 1 : 0), 0);
// 자동 신호: 실제 지도처럼 큰길(골목 아닌 길) 3개 이상이 만나는 교차로
function autoSig(i) { let k = 0, hw = false; for (const e of ED.m.e) if (e && (e[0] === i || e[1] === i)) { if (e[2] <= 4) k++; if (e[2] === 0) hw = true; } return k >= 3 && !hw; }
function sigOn(i) { const q = ED.m.sig[i]; return q ? !!q[0] : autoSig(i); }

function addNode(x, z) { ED.m.n.push([Math.round(x * 10) / 10, Math.round(z * 10) / 10]); return ED.m.n.length - 1; }
function segInt(a, b, c, d) {
  const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]], den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
  return t > 0.02 && t < 0.98 && u > 0.02 && u < 0.98 ? { t, u, x: a[0] + r[0] * t, z: a[1] + r[1] * t } : null;
}
function splitEdge(k, ni) { const e = ED.m.e[k]; ED.m.e[k] = [e[0], ni, e[2], e[3], e[4], e[5] || 0]; ED.m.e.push([ni, e[1], e[2], e[3], e[4], e[5] || 0]); }
// 고속도로와 다른 길이 엇갈리면 교차로 대신 다리(고가)로 넘어가요 — e[5] = 1 이면 다리
const SEP = (c1, c2) => (c1 === 0) !== (c2 === 0);
const BR = 45; // 다리 반 길이 (m)
function bridgeAt(x, z) {
  let k = -1, bp = null;
  ED.m.e.forEach((e, i) => { if (!e || e[2] !== 0) return; const p = projEdge(e, x, z); if (p.d < 1.5 && (!bp || p.d < bp.d)) { bp = p; k = i; } });
  if (k < 0) return;
  const e = ED.m.e[k]; if (e[5]) return;
  const A = ED.m.n[e[0]], B = ED.m.n[e[1]], L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1;
  const t0 = bp.t - BR / L, t1 = bp.t + BR / L, at = (t) => addNode(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t);
  const n0 = t0 > 8 / L ? at(t0) : e[0], n1 = t1 < 1 - 8 / L ? at(t1) : e[1];
  ED.m.e[k] = null;
  if (n0 !== e[0]) ED.m.e.push([e[0], n0, e[2], e[3], e[4], 0]);
  ED.m.e.push([n0, n1, e[2], e[3], e[4], 1]);
  if (n1 !== e[1]) ED.m.e.push([n1, e[1], e[2], e[3], e[4], 0]);
}
// a → b 길 놓기: 지나가는 길과 만나는 곳마다 교차로를 만들어요
function addRoad(a, b, cls, one, name) {
  if (a === b) return;
  const A = ED.m.n[a], B = ED.m.n[b];
  if (Math.hypot(A[0] - B[0], A[1] - B[1]) < 4) return;
  if (ED.m.e.some((e) => e && ((e[0] === a && e[1] === b) || (e[0] === b && e[1] === a)))) return;
  const hits = [], spans = [], unders = [], L = Math.hypot(B[0] - A[0], B[1] - A[1]);
  ED.m.e.forEach((e, k) => {
    if (!e || e[0] === a || e[1] === a || e[0] === b || e[1] === b) return;
    const p = segInt(A, B, ED.m.n[e[0]], ED.m.n[e[1]]); if (!p) return;
    if (SEP(cls, e[2])) { if (cls === 0) spans.push([p.t - BR / L, p.t + BR / L]); else unders.push(p); } // 입체 교차
    else if (!e[5]) hits.push({ ...p, k });
  });
  // 자를 점: 교차로 + 다리 시작 · 끝
  const pts = [{ t: 0, n: a }, { t: 1, n: b }];
  for (const h of hits) { const ni = addNode(h.x, h.z); splitEdge(h.k, ni); pts.push({ t: h.t, n: ni }); }
  for (const [t0, t1] of spans) for (const t of [t0, t1]) if (t > 8 / L && t < 1 - 8 / L) pts.push({ t, x: true });
  pts.sort((p, q) => p.t - q.t);
  // 다리 끝 점이 교차로 · 다른 다리 끝과 너무 가까우면 빼기 (진짜 점은 다 남김)
  const P2 = [];
  for (const q of pts) { if (q.x && (pts.some((o) => !o.x && Math.abs(o.t - q.t) * L < 6) || P2.some((o) => Math.abs(o.t - q.t) * L < 3))) continue; P2.push(q); }
  for (const q of P2) if (q.x) { q.n = addNode(A[0] + (B[0] - A[0]) * q.t, A[1] + (B[1] - A[1]) * q.t); delete q.x; }
  for (let i = 0; i < P2.length - 1; i++) {
    const tm = (P2[i].t + P2[i + 1].t) / 2, br = spans.some(([t0, t1]) => tm > t0 && tm < t1) ? 1 : 0;
    ED.m.e.push([P2[i].n, P2[i + 1].n, cls, one ? 1 : 0, name, br]);
  }
  for (const p of unders) bridgeAt(p.x, p.z);
}
function nearNode(x, z, r) { let b = -1, bd = r * r; ED.m.n.forEach((p, i) => { if (!p) return; const d = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (d < bd) { bd = d; b = i; } }); return b; }
function projEdge(e, x, z) { const A = ED.m.n[e[0]], B = ED.m.n[e[1]], dx = B[0] - A[0], dz = B[1] - A[1], L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - A[0]) * dx + (z - A[1]) * dz) / L2)); return { t, x: A[0] + dx * t, z: A[1] + dz * t, d: Math.hypot(A[0] + dx * t - x, A[1] + dz * t - z), dir: Math.atan2(dx, dz) }; }
function nearEdge(x, z, r, ok) { let b = -1, bp = null; ED.m.e.forEach((e, k) => { if (!e || (ok && !ok(e))) return; const p = projEdge(e, x, z); if (p.d < r && (!bp || p.d < bp.d)) { bp = p; b = k; } }); return b < 0 ? null : { k: b, ...bp }; }
// 탭한 곳 → 교차점(있는 점) / 길 위(쪼개기) / 새 점
function pickPoint(x, z) {
  const r = 16 / ED.view.sc;
  const ni = nearNode(x, z, r); if (ni >= 0) return ni;
  const pe = nearEdge(x, z, r * 0.8);
  if (pe && pe.t > 0.04 && pe.t < 0.96 && !ED.m.e[pe.k][5]) { const n = addNode(pe.x, pe.z); splitEdge(pe.k, n); return n; }
  const sn = ED.snap ? 5 : 1;
  return addNode(Math.round(x / sn) * sn, Math.round(z / sn) * sn);
}
function delNode(i) { ED.m.n[i] = null; ED.m.e = ED.m.e.map((e) => (e && (e[0] === i || e[1] === i) ? null : e)); delete ED.m.sig[i]; }
function cleanup() { // 길이 없는 점 지우기
  const used = new Set(); for (const e of ED.m.e) if (e) { used.add(e[0]); used.add(e[1]); }
  ED.m.n.forEach((p, i) => { if (p && !used.has(i) && !ED.draw.includes(i)) ED.m.n[i] = null; });
}
function strokeName(cls) {
  const used = new Set(ED.m.e.filter(Boolean).map((e) => e[4]));
  for (let k = 0; k < 200; k++) { const nm = NAMES[(ED.m.e.length + k) % NAMES.length] + (k >= NAMES.length ? Math.floor(k / NAMES.length) + 1 : '') + SUF[cls]; if (!used.has(nm)) return nm; }
  return '새' + SUF[cls];
}
function rectPoly(cx, cz, w, d, ang) {
  const ux = Math.sin(ang), uz = Math.cos(ang), vx = uz, vz = -ux, out = [];
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) out.push(Math.round((cx + ux * a * w / 2 + vx * b * d / 2) * 10) / 10, Math.round((cz + uz * a * w / 2 + vz * b * d / 2) * 10) / 10);
  return out;
}
const bCenter = (b) => { let x = 0, z = 0; const n = (b.length - 2) / 2; for (let k = 0; k < n; k++) { x += b[2 + k * 2]; z += b[3 + k * 2]; } return [x / n, z / n]; };
function inPoly(b, x, z) { const n = (b.length - 2) / 2; let c = false; for (let i = 0, j = n - 1; i < n; j = i++) { const xi = b[2 + i * 2], zi = b[3 + i * 2], xj = b[2 + j * 2], zj = b[3 + j * 2]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; }
function roadClear(x, z, r) { for (const e of ED.m.e) if (e && projEdge(e, x, z).d < HW[e[2]] + 3.5 + r) return false; return true; }
// 🏘️ 길 따라 건물 채우기
function fillBuildings() {
  snapshot();
  const cent = ED.m.b.map(bCenter); let made = 0;
  // 시설 자리는 비워 둠 (요금소 · 주유소 · 휴게소는 길가 넓게)
  const facR = (ED.m.f || []).map(([k, , x, z]) => [x, z, k === 'airport' ? 320 : k === 'rest' ? 70 : k === 'gas' || k === 'toll' ? 50 : ((FACB[k] || [])[3] || 30) + 16]);
  for (const e of ED.m.e) {
    if (!e || e[2] === 0 || e[5]) continue; // 고속도로 옆에는 건물을 안 세워요
    const A = ED.m.n[e[0]], B = ED.m.n[e[1]], dx = B[0] - A[0], dz = B[1] - A[1], L = Math.hypot(dx, dz); if (L < 30) continue;
    const ux = dx / L, uz = dz / L, ang = Math.atan2(dx, dz);
    const big = e[2] <= 2, mid = e[2] === 3;
    for (const side of [-1, 1]) for (let s = 14; s < L - 14; s += big ? 30 : mid ? 22 : 17) {
      const t = big ? (Math.random() < 0.45 ? 'apt' : Math.random() < 0.6 ? 'office' : 'shop') : mid ? (Math.random() < 0.55 ? 'shop' : Math.random() < 0.5 ? 'villa' : 'apt') : (Math.random() < 0.6 ? 'house' : Math.random() < 0.6 ? 'villa' : 'shop');
      const w = t === 'apt' ? 26 : t === 'office' ? 22 : t === 'house' ? 11 : 14, dd = t === 'apt' ? 15 : t === 'office' ? 20 : t === 'house' ? 10 : 13;
      const off = HW[e[2]] + 4.5 + dd / 2 + 1;
      const cx = A[0] + ux * s + uz * off * side, cz = A[1] + uz * s - ux * off * side;
      if (!roadClear(cx, cz, Math.max(w, dd) / 2 - 1.5)) continue;
      if (cent.some((c) => Math.hypot(c[0] - cx, c[1] - cz) < Math.max(w, dd) * 0.85)) continue;
      if (facR.some(([fx, fz, r]) => Math.hypot(fx - cx, fz - cz) < r)) continue;
      if ((ED.m.p || []).some((r) => cx > r[0] - 6 && cx < r[2] + 6 && cz > r[1] - 6 && cz < r[3] + 6)) continue;
      if ((ED.m.w || []).some((r) => cx > r[0] - 10 && cx < r[2] + 10 && cz > r[1] - 10 && cz < r[3] + 10)) continue;
      const h = Math.round(BT[t][2] * (0.8 + Math.random() * 0.45));
      ED.m.b.push([t, h, ...rectPoly(cx, cz, w, dd, ang)]); cent.push([cx, cz]); made++;
      if (ED.m.b.length > 2400) break;
    }
  }
  hint(`🏘️ 건물 ${made}채를 길가에 세웠어요`); redraw();
}

// ---------- 🏗️ 시설 · 🚆 철길 · ✨ 자동 완성 ----------
const FSUF = { toll: ['요금소', ''], rest: ['휴게소', ''], gas: ['주유소', ''], school: ['초등학교', ''], hospital: ['병원', ''], police: ['경찰서', ''], fire: ['소방서', ''], apt: [' 아파트', ''], amuse: ['랜드', ''], station: ['역', ''], station2: ['역', 'KTX '], airport: ['공항', ''], terminal: [' 버스터미널', ''], ballpark: [' 야구장', ''], stadium: [' 축구장', ''], dept: [' 백화점', ''], market: ['시장', ''], cityhall: ['시청', ''], campus: ['대학교', ''], museum: [' 박물관', ''], temple: ['사', ''], tower: ['타워', ''] };
function facName(k) { const sf = FSUF[k] || [' ' + FACB[k][2], ''], used = new Set((ED.m.f || []).map((f) => f[1])); for (let i = 0; i < 60; i++) { const b = NAMES[(i + (ED.m.f || []).length * 3) % NAMES.length] + (i >= NAMES.length ? Math.floor(i / NAMES.length) + 1 : ''); const nm = sf[0] === '역' && sf[1] ? b + '역(KTX)' : b + sf[0]; if (!used.has(nm)) return nm; } return FACB[k][2]; }
function placeFac(k, x, z) {
  snapshot(); ED.m.f = ED.m.f || [];
  const name = facName(k); ED.m.f.push([k, name, Math.round(x), Math.round(z)]);
  // 시설 앞 길에 정류장 (노선에 넣을 수 있게)
  const pe = nearEdge(x, z, 160, (e) => e[2] >= 1 && !e[5]);
  if (k === 'toll' || k === 'gas' || k === 'rest') { const he = nearEdge(x, z, 200); hint(he ? `${FACB[k][1]} ${name} — ${k === 'toll' ? '가까운 길에 요금소가 서요 (고속도로를 먼저 찾아요)' : '가까운 길 옆에 세워져요'}` : `${FACB[k][1]} 길 가까이에 놓아 주세요 (200m 안)`); ED.sel = { k: 'fac', i: ED.m.f.length - 1 }; panel(); redraw(); return; }
  if (pe) { const q = stopSpot(pe); if (q && !ED.m.s.some((st) => Math.hypot(st[1] - q[0], st[2] - q[1]) < 60)) ED.m.s.push([name, q[0], q[1]]); }
  // 기차역인데 철길이 없으면: 역 뒤쪽으로 곧은 철길 1.6km (기차가 달려요)
  if ((k === 'station' || k === 'station2') && !(ED.m.rail || []).length) {
    const dir = pe ? pe.dir : 0, ux = Math.sin(dir), uz = Math.cos(dir);
    let nx = uz, nz = -ux; if (pe && ((x - pe.x) * nx + (z - pe.z) * nz) < 0) { nx = -nx; nz = -nz; }
    const cx = x + nx * 48, cz = z + nz * 48;
    ED.m.rail = [[Math.round(cx - ux * 800), Math.round(cz - uz * 800)], [Math.round(cx + ux * 800), Math.round(cz + uz * 800)]];
    hint(`🚉 ${name}! 역 뒤로 철길도 깔았어요 — 🚆 철길 도구로 다시 그릴 수 있어요`);
  } else hint(`${FACB[k][1]} ${name}을(를) 세웠어요${pe ? ' · 앞에 정류장도 만들었어요' : ''}`);
  if (k === 'airport') hint('✈️ 공항은 아주 커요 (활주로 1.4km) — 길에서 멀리 넓은 곳에 두세요');
  ED.sel = { k: 'fac', i: ED.m.f.length - 1 }; panel(); redraw();
}
// 손가락으로 그은 선 → 점 줄이기 (Ramer–Douglas–Peucker)
function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts[pts.length - 1]]; let mi = 0, md = 0;
  for (let i = 1; i < pts.length - 1; i++) { const p = pts[i], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1, d = Math.abs((p[0] - a[0]) * dz - (p[1] - a[1]) * dx) / L; if (d > md) { md = d; mi = i; } }
  if (md <= tol) return [a, b];
  return [...simplify(pts.slice(0, mi + 1), tol).slice(0, -1), ...simplify(pts.slice(mi), tol)];
}
function strokeDone(pts) {
  // 너무 촘촘한 점 빼기 → 곧게 펴기
  const sp = [pts[0]]; for (const p of pts) { const q = sp[sp.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) >= 10) sp.push(p); }
  if (sp.length < 2) return;
  const line = simplify(sp, Math.max(3, 6 / ED.view.sc));
  if (ED.tool === 'rail') {
    snapshot();
    const R = ED.m.rail || [], last = R[R.length - 1];
    if (last && Math.hypot(last[0] - line[0][0], last[1] - line[0][1]) < 40 / ED.view.sc + 20) ED.m.rail = [...R, ...line.slice(1).map((q) => [Math.round(q[0]), Math.round(q[1])])];
    else ED.m.rail = line.map((q) => [Math.round(q[0]), Math.round(q[1])]);
    hint('🚆 철길을 깔았어요 · 끝에서 이어 그으면 길어져요'); redraw(); return;
  }
  snapshot();
  const ids = line.map((q, i) => (i === 0 || i === line.length - 1 ? pickPoint(q[0], q[1]) : addNode(q[0], q[1])));
  const nm = strokeName(ED.cls);
  for (let i = 0; i < ids.length - 1; i++) addRoad(ids[i], ids[i + 1], ED.cls, ED.one, nm);
  cleanup(); hint('🛣️ 길을 놓았어요'); panel(); redraw();
}
// ✨ 자동 완성: 건물 채우기 · 정류장 · 순환 노선 · 출발 위치 (길만 있으면 바로 운전할 수 있게)
function autoComplete(quiet) {
  if (!ED.m.e.some(Boolean)) return hint('🛣️ 길을 먼저 그려 주세요');
  if (ED.m.b.length < 20) fillBuildings();
  snapshot();
  const m = ED.m;
  if (m.s.length < 4) {
    for (const e of m.e) {
      if (!e || e[2] > 4 || e[2] < 1 || e[5] || m.s.length >= 10) continue;
      const A = m.n[e[0]], B = m.n[e[1]], L = Math.hypot(B[0] - A[0], B[1] - A[1]); if (L < 120) continue;
      const q = stopSpot({ k: m.e.indexOf(e), t: 0.5 }); if (!q || m.s.some((st) => Math.hypot(st[1] - q[0], st[2] - q[1]) < 200)) continue;
      m.s.push([`정류장 ${m.s.length + 1}`, q[0], q[1]]);
    }
  }
  if (!m.r.length && m.s.length >= 2) {
    // 가까운 정류장끼리 차례로 잇기
    const left = m.s.map((_, i) => i), order = [left.shift()];
    while (left.length) { const c = m.s[order[order.length - 1]]; let bi = 0, bd = 1e18; left.forEach((i, k) => { const d = (m.s[i][1] - c[1]) ** 2 + (m.s[i][2] - c[2]) ** 2; if (d < bd) { bd = d; bi = k; } }); order.push(left.splice(bi, 1)[0]); }
    m.r.push({ id: '1', type: 'trunk', stops: order });
  }
  if (!m.start) { const e = m.e.find(Boolean), A = m.n[e[0]], B = m.n[e[1]]; m.start = [Math.round((A[0] + B[0]) / 2), Math.round((A[1] + B[1]) / 2), Math.atan2(B[0] - A[0], B[1] - A[1])]; }
  if (!quiet) hint(`✨ 다 채웠어요! 건물 ${m.b.length}채 · 정류장 ${m.s.length}곳 · 노선 ${m.r.length}개 — ▶ 운전해 봐요`); panel(); redraw();
}

// ---------- 견본 지도 ----------
function gridTown() {
  const m = blank('바둑판 마을'); ED.m = m;
  const N = 5, B = 130, o = -(N - 1) * B / 2, id = (i, j) => i * N + j;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) m.n.push([o + i * B, o + j * B]);
  const cls = (i, edge) => (i === 2 ? 2 : edge ? 3 : 4);
  for (let i = 0; i < N; i++) for (let j = 0; j < N - 1; j++) {
    m.e.push([id(i, j), id(i, j + 1), cls(i, i === 0 || i === N - 1), 0, i === 2 ? '빛고을대로' : NAMES[i] + '로']);
    m.e.push([id(j, i), id(j + 1, i), cls(i, i === 0 || i === N - 1), 0, i === 2 ? '해님대로' : NAMES[5 + i] + '길']);
  }
  m.p = [[o + B + 12, o + B + 12, o + 2 * B - 12, o + 2 * B - 12]];
  ED.m = m; fillBuildings(); ED.undo = [];
  // 정류장 6개 + 순환 노선 1개
  const sp = [[o + 2 * B, o + 65], [o + 2 * B, o + B + 65], [o + 2 * B, o + 3 * B - 65], [o + 3 * B, o + 4 * B - 65], [o + 4 * B, o + 2 * B + 65], [o + 3 * B - 65, o + 2 * B]];
  sp.forEach((p, k) => { const pe = nearEdge(p[0], p[1], 60), q = pe ? stopSpot(pe) : null; m.s.push([['시장', '학교', '공원', '도서관', '병원', '마을회관'][k], q ? q[0] : p[0], q ? q[1] : p[1]]); });
  m.r.push({ id: '1', type: 'trunk', stops: [0, 1, 2, 3, 4, 5] });
  m.start = [o + 2 * B + 6, o + 10, 0];
  return m;
}
// ✨ 마을 뚝딱: 모양(도시 · 시골 · 바닷가 · 산골) · 크기만 고르면 길 · 고속도로 · 기차역 · 시설 · 공원 · 건물 · 나무 · 버스 노선까지 한 번에
export const TOWN_STYLES = [['city', '🏙️', '큰 도시', '높은 건물 · 고속도로 · 기차역'], ['rural', '🌾', '시골 마을', '논밭 · 호수 · 작은 집'], ['sea', '🏖️', '바닷가 마을', '바다 · 놀이공원 · 기차역'], ['mountain', '⛰️', '산골 마을', '숲 · 절 · 구불구불 길']];
function genTown(style, size) {
  const R = Math.random, pick = (a) => a[Math.floor(R() * a.length)];
  const nx = size === 's' ? 4 : size === 'l' ? 8 : 6, nz = size === 's' ? 4 : size === 'l' ? 6 : 5, B = style === 'rural' || style === 'mountain' ? 170 : 140;
  const base = pick(NAMES), m = ED.m;
  m.name = base + ' ' + ({ city: '시', rural: '마을', sea: '바닷마을', mountain: '산골' }[style] || '마을');
  const ox = -(nx - 1) * B / 2, oz = -(nz - 1) * B / 2, mi = Math.floor(nx / 2), mj = Math.floor(nz / 2);
  const wig = style === 'mountain' ? 34 : style === 'rural' ? 22 : 12;
  const grid = [];
  for (let i = 0; i < nx; i++) { grid.push([]); for (let j = 0; j < nz; j++) { const edge = i === 0 || j === 0 || i === nx - 1 || j === nz - 1; const jx = i === mi ? 0 : (R() - 0.5) * wig * (edge ? 0.5 : 1), jz = j === mj ? 0 : (R() - 0.5) * wig * (edge ? 0.5 : 1); grid[i].push(addNode(ox + i * B + jx, oz + j * B + jz)); } }
  const avA = base + '대로', avB = pick(NAMES) + '대로';
  const segs = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz - 1; j++) segs.push([grid[i][j], grid[i][j + 1], i === mi ? 2 : i === 0 || i === nx - 1 ? 3 : 4, i === mi ? avA : NAMES[(i * 3) % NAMES.length] + '로']);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx - 1; i++) segs.push([grid[i][j], grid[i + 1][j], j === mj ? 2 : j === 0 || j === nz - 1 ? 3 : 4, j === mj ? avB : NAMES[(j * 5 + 2) % NAMES.length] + '길']);
  // 골목 몇 개는 빼서 덜 반듯하게 (교차로가 막다른 길이 되지 않게 양쪽이 3갈래 이상일 때만)
  const degc = new Map(); for (const sg of segs) for (const k of [sg[0], sg[1]]) degc.set(k, (degc.get(k) || 0) + 1);
  for (const sg of segs) {
    if (sg[2] === 4 && R() < (style === 'city' ? 0.12 : 0.22) && degc.get(sg[0]) > 3 && degc.get(sg[1]) > 3) { degc.set(sg[0], degc.get(sg[0]) - 1); degc.set(sg[1], degc.get(sg[1]) - 1); continue; }
    const A = m.n[sg[0]], Bq = m.n[sg[1]];
    if (style === 'mountain' && sg[2] >= 3) { // 산골: 길을 살짝 굽혀요
      const mx2 = (A[0] + Bq[0]) / 2 + (R() - 0.5) * 30, mz2 = (A[1] + Bq[1]) / 2 + (R() - 0.5) * 30, mid = addNode(mx2, mz2);
      m.e.push([sg[0], mid, sg[2], 0, sg[3]]); m.e.push([mid, sg[1], sg[2], 0, sg[3]]);
    } else m.e.push([sg[0], sg[1], sg[2], 0, sg[3]]);
  }
  const X0 = ox, X1 = ox + (nx - 1) * B, Z0 = oz, Z1 = oz + (nz - 1) * B;
  const blockC = (i, j) => [ox + (i + 0.5) * B, oz + (j + 0.5) * B];
  const used = new Set(), freeBlock = (pref) => { const all = []; for (let i = 0; i < nx - 1; i++) for (let j = 0; j < nz - 1; j++) if (!used.has(i + ',' + j)) all.push([i, j]); if (!all.length) return null; let b = all[Math.floor(R() * all.length)]; if (pref) { all.sort((p, q) => pref(p) - pref(q)); b = all[0]; } used.add(b[0] + ',' + b[1]); return blockC(b[0], b[1]); };
  // 물: 바닷가는 남쪽 바다, 시골 · 산골은 호수
  if (style === 'sea') m.w.push([Math.round(X0 - 700), Math.round(Z1 + 210), Math.round(X1 + 700), Math.round(Z1 + 1100)]);
  if (style === 'rural' || style === 'mountain') { const c = freeBlock(); if (c) m.w.push([Math.round(c[0] - B * 0.36), Math.round(c[1] - B * 0.36), Math.round(c[0] + B * 0.36), Math.round(c[1] + B * 0.36)]); }
  // 공원
  for (let k = 0; k < (size === 'l' ? 3 : size === 's' ? 1 : 2); k++) { const c = freeBlock((b) => Math.abs(b[0] - mi + 0.5) + Math.abs(b[1] - mj + 0.5)); if (c) m.p.push([Math.round(c[0] - B * 0.38), Math.round(c[1] - B * 0.38), Math.round(c[0] + B * 0.38), Math.round(c[1] + B * 0.38)]); }
  // 고속도로 (북쪽으로 지나감) + 나들목 2곳 + 요금소 · 휴게소
  if (style !== 'mountain' && size !== 's') {
    const hz = Z0 - 280, hx0 = X0 - 650, hx1 = X1 + 650, nm = pick(NAMES) + '고속도로';
    let prev = addNode(hx0, hz); for (let k = 1; k <= 6; k++) { const n2 = addNode(hx0 + (hx1 - hx0) * k / 6, hz + Math.sin(k * 1.3) * 25); addRoad(prev, n2, 0, 0, nm); prev = n2; }
    for (const i of [1, nx - 2]) { const top = grid[i][0], tp = m.n[top]; const hn = pickPoint(tp[0] + 50, hz + Math.sin(((tp[0] + 50 - hx0) / (hx1 - hx0) * 6) * 1.3) * 25); const mid = addNode(tp[0] + 20, (tp[1] + hz) / 2); addRoad(top, mid, 3, 0, pick(NAMES) + ' 나들목'); addRoad(mid, hn, 3, 0, pick(NAMES) + ' 나들목'); }
    placeFac('toll', (X0 + X1) / 2, hz); placeFac('rest', X1 + 380, hz - 70);
  }
  // 기차역 (도시 · 바닷가): 남쪽 끝 길 가운데
  if (style === 'city' || style === 'sea') placeFac(size === 'l' ? 'station2' : 'station', ox + mi * B + B * 0.5, Z1 + 64);
  // 동네 시설
  const FS = { city: ['school', 'hospital', 'police', 'fire', 'dept', 'cityhall', 'apt', 'apt', 'market', 'museum', 'ballpark', 'gas', 'tower', 'campus'], rural: ['school', 'market', 'gas', 'police', 'temple', 'hospital'], sea: ['amuse', 'market', 'school', 'hospital', 'tower', 'gas', 'police', 'apt'], mountain: ['temple', 'school', 'market', 'gas', 'tower'] }[style];
  const nF = size === 's' ? 3 : size === 'l' ? 10 : 6;
  for (let k = 0; k < Math.min(nF, FS.length); k++) { const c = freeBlock(); if (!c) break; placeFac(FS[k], c[0] + (R() - 0.5) * 20, c[1] + (R() - 0.5) * 20); }
  // 건물 (시골 · 산골은 듬성듬성)
  fillBuildings();
  if (style === 'rural' || style === 'mountain') { m.b = m.b.filter(() => R() < 0.42); for (const q of m.b) { if (!/house|shop|villa/.test(q[0] || '')) q[0] = R() < 0.7 ? 'house' : 'shop'; q[1] = Math.round(5 + R() * 5); } } // 시골 · 산골: 낮은 집 · 가게만
  // 나무 · 숲
  forestAround(style === 'city' ? 160 : style === 'sea' ? 220 : 520);
  // 정류장: 큰길 가운데마다 + 시설 앞 (이미 있음)
  for (const e of m.e) {
    if (!e || e[2] < 2 || e[2] > 3 || e[5] || m.s.length >= (size === 'l' ? 18 : 12)) continue;
    const A = m.n[e[0]], Bq = m.n[e[1]]; if (Math.hypot(Bq[0] - A[0], Bq[1] - A[1]) < 100) continue;
    const q = stopSpot({ k: m.e.indexOf(e), t: 0.5 }); if (!q || m.s.some((st) => Math.hypot(st[1] - q[0], st[2] - q[1]) < 170)) continue;
    m.s.push([`${NAMES[m.s.length % NAMES.length]}${pick(['사거리', '입구', '마을', '삼거리', '앞'])}`, q[0], q[1]]);
  }
  // 노선: 1번 동네 한 바퀴(가까운 정류장 차례로), 2번 큰길 가로지르기
  if (m.s.length >= 2) {
    const left = m.s.map((_, i) => i), order = [left.shift()];
    while (left.length) { const c = m.s[order[order.length - 1]]; let bi = 0, bd = 1e18; left.forEach((i, k) => { const d = (m.s[i][1] - c[1]) ** 2 + (m.s[i][2] - c[2]) ** 2; if (d < bd) { bd = d; bi = k; } }); order.push(left.splice(bi, 1)[0]); }
    m.r.push({ id: '1', type: 'trunk', stops: order });
    const cross = m.s.map((st, i) => [st, i]).filter(([st]) => Math.abs(st[2] - (oz + mj * B)) < B * 0.8).sort((a, b) => a[0][1] - b[0][1]).map((q) => q[1]);
    if (cross.length >= 3) m.r.push({ id: '2', type: 'branch', stops: cross });
  }
  const c0 = m.n[grid[mi][mj]]; m.start = [Math.round(c0[0] - B * 0.5), Math.round(c0[1] + 4), Math.PI / 2];
  ED.undo = []; ED.dirty = true;
  return m;
}
// 지금 있는 광주 동네(반경 450m)를 그대로 옮겨 와서 고치기
function copyHere() {
  const GJ = W._gj && W._gj(); const P = app && app.playerPose && app.playerPose();
  if (!GJ || !GJ.nodes || !P || W.custom) return null;
  const R = 450, cx = P.x, cz = P.z, m = blank('우리 동네 지도'), map = new Map();
  const loc = (x, z) => [Math.round((x - cx) * 10) / 10, Math.round((z - cz) * 10) / 10];
  const inR = (x, z) => (x - cx) ** 2 + (z - cz) ** 2 < R * R;
  const nid = (gi) => { if (!map.has(gi)) { const q = GJ.nodes[gi]; m.n.push(loc(q[0], q[1])); map.set(gi, m.n.length - 1); } return map.get(gi); };
  for (const w of GJ.ways) {
    const [cls, fl, ia, ib, mid, ni] = w; if (cls === 0 || (fl & 4)) continue;
    const a = GJ.nodes[ia], b = GJ.nodes[ib]; if (!a || !b || !inR(a[0], a[1]) || !inR(b[0], b[1])) continue;
    const nm = ni >= 0 ? GJ.names[ni] : SUF[cls];
    let prev = nid(ia);
    for (const q of mid) { m.n.push(loc(q[0], q[1])); const k = m.n.length - 1; m.e.push([prev, k, Math.min(5, Math.max(1, cls)), fl & 8 ? 1 : 0, nm]); prev = k; }
    m.e.push([prev, nid(ib), Math.min(5, Math.max(1, cls)), fl & 8 ? 1 : 0, nm]);
    if (m.e.length > 5000) break;
  }
  for (const b of GJ.blds) {
    if (!inR(b[1], b[2])) continue;
    const out = ['', b[0]]; for (let k = 1; k < b.length; k += 2) out.push(...loc(b[k], b[k + 1]));
    m.b.push(out); if (m.b.length > 2400) break;
  }
  m.start = [0, 0, P.heading || 0];
  return m;
}

// ---------- 게임 지도로 바꾸기 ----------
export function meToWorld(m) {
  const idx = new Map(), nodes = [], ways = [], names = [], nIdx = new Map();
  const nm = (s) => { if (!s) return -1; if (!nIdx.has(s)) { nIdx.set(s, names.length); names.push(s); } return nIdx.get(s); };
  const node = (i) => { if (!idx.has(i)) { const p = m.n[i]; nodes.push([p[0] + OX, p[1] + OZ]); idx.set(i, nodes.length - 1); } return idx.get(i); };
  for (const e of m.e) if (e && m.n[e[0]] && m.n[e[1]]) ways.push([e[2], (e[3] ? 8 : 0) | (e[5] ? 1 | (3 << 4) : 0), node(e[0]), node(e[1]), [], nm(e[4])]);
  const blds = [], bt = [];
  for (const b of m.b) { const t = b[0] || null, out = [Math.max(3, +b[1] || 7)]; for (let k = 2; k < b.length; k += 2) out.push(b[k] + OX, b[k + 1] + OZ); if (out.length >= 7) { blds.push(out); bt.push(t); } }
  const parks = (m.p || []).map((r) => [r[0] + OX, r[1] + OZ, r[2] + OX, r[3] + OZ]);
  const facil = (m.f || []).map(([k, n, x, z]) => ({ kind: k, name: n, xz: [x + OX, z + OZ], custom: true, poi: k === 'station' || k === 'station2' || k === 'airport' || k === 'terminal' ? '교통' : '문화' }));
  const railLine = (m.rail || []).length >= 2 ? m.rail.map((q) => [q[0] + OX, q[1] + OZ]) : null;
  const water = m.w.map((r) => ['lake', r[0] + OX, r[1] + OZ, r[2] + OX, r[1] + OZ, r[2] + OX, r[3] + OZ, r[0] + OX, r[3] + OZ]);
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  const ext = (x, z) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; };
  for (const p of nodes) ext(p[0], p[1]); for (const b of blds) for (let k = 1; k < b.length; k += 2) ext(b[k], b[k + 1]);
  for (const f of facil) { const r = f.kind === 'airport' ? 800 : 120; ext(f.xz[0] - r, f.xz[1] - r); ext(f.xz[0] + r, f.xz[1] + r); }
  if (railLine) for (const q of railLine) ext(q[0], q[1]);
  if (x0 > x1) { x0 = x1 = OX; z0 = z1 = OZ; }
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, hx = Math.max(700, (x1 - x0) / 2 + 500), hz = Math.max(700, (z1 - z0) / 2 + 500);
  const sig = []; for (const k in m.sig) { const p = m.n[k], q = m.sig[k]; if (p && q) sig.push([p[0] + OX, p[1] + OZ, q[0], q[1], q[2], q[3], q[4], q[5], q[6]]); }
  const stopXZ = (si) => { const s = m.s[si]; return s ? [s[0] || '정류장', s[1] + OX, s[2] + OZ] : null; };
  const routes = (m.r || []).filter((r) => r.stops && r.stops.filter((si) => m.s[si]).length >= 2).map((r) => {
    const st = r.stops.map(stopXZ).filter(Boolean);
    return { type: r.type || 'trunk', id: String(r.id), name: String(r.id), dest: `${st[0][0]} ↔ ${st[st.length - 1][0]}`, from: st[0][0], to: st[st.length - 1][0], company: 'dh', interval: r.iv || 12, stops: st, back: st.slice(0, -1).reverse() };
  });
  const treesW = (m.t || []).map((q) => [q[0] + OX, q[1] + OZ]);
  return { name: m.name, trees: treesW, nodes, ways, names, blds, bt, water, parks, facil, railLine, rail: [], bounds: [cx - hx, cx + hx, cz - hz, cz + hz], sig, start: m.start ? [m.start[0] + OX, m.start[1] + OZ, m.start[2] || 0] : (nodes[0] ? [nodes[0][0], nodes[0][1], 0] : [OX, OZ, 0]), gp: { routes, pois: [], stops: null } };
}
export function myMapToPlay() {
  let id = null; try { id = localStorage.getItem('rk_mymap'); } catch (e) { /* 무시 */ }
  if (!id) return null;
  const it = (S.myMaps || []).find((q) => q.id === id);
  if (!it || !it.m || !it.m.e.some(Boolean)) { try { localStorage.removeItem('rk_mymap'); } catch (e) { /* 무시 */ } return null; }
  return meToWorld(it.m);
}
export function playMyMap(id, go) {
  try { if (id) localStorage.setItem('rk_mymap', id); else localStorage.removeItem('rk_mymap'); } catch (e) { /* 무시 */ }
  // ▶ 운전하기: 다시 불러온 뒤 첫 화면에 멈추지 않고 바로 출발 (버스면 1번 노선)
  try { if (id && go) localStorage.setItem('rk_autostart', JSON.stringify({ mode: go.mode, route: go.route || null, title: go.title, t: Date.now() })); } catch (e) { /* 무시 */ }
  S.world.spawn = 'city'; save();
  setTimeout(() => location.reload(), 120);
}

// ---------- 지도 코드 (다른 기기와 나누기) ----------
const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192)); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function pipe(u8, T) { const r = new Response(new Blob([u8]).stream().pipeThrough(new T('gzip'))); return new Uint8Array(await r.arrayBuffer()); }
export async function mapToCode(m) {
  const raw = new TextEncoder().encode(JSON.stringify(m));
  try { if (typeof CompressionStream !== 'undefined') return 'BGM1:' + b64(await pipe(raw, CompressionStream)); } catch (e) { /* 그대로 */ }
  return 'BGM0:' + b64(raw);
}
export async function codeToMap(code) {
  code = String(code || '').replace(/\s+/g, '');
  const k = code.slice(0, 5), body = code.slice(5);
  let raw;
  if (k === 'BGM1:') raw = await pipe(unb64(body), DecompressionStream); else if (k === 'BGM0:') raw = unb64(body); else throw new Error('지도 코드가 아니에요');
  const m = JSON.parse(new TextDecoder().decode(raw));
  if (!m || !Array.isArray(m.n) || !Array.isArray(m.e)) throw new Error('지도 코드가 망가졌어요');
  for (const k2 of ['b', 'w', 'p', 'f', 'rail', 's', 'r']) if (!Array.isArray(m[k2])) m[k2] = [];
  m.sig = m.sig || {}; m.t = Array.isArray(m.t) ? m.t.filter((q) => Array.isArray(q) && q.length >= 2).slice(0, 4000) : []; m.id = 'm' + Date.now().toString(36); m.name = String(m.name || '받은 지도').slice(0, 20);
  return m;
}

// ---------- 화면 ----------
const $ = (s, r = document) => r.querySelector(s);
// 🏗️ 한 번에 놓는 큰 시설 (게임 속 실제 랜드마크와 같은 모양으로 세워져요) — [종류, 아이콘, 이름, 크기(m)]
export const FAC = [
  ['station', '🚉', '기차역', 34, '교통'], ['station2', '🚄', 'KTX역', 42, '교통'], ['airport', '✈️', '공항', 300, '교통'], ['terminal', '🚌', '버스터미널', 60, '교통'],
  ['toll', '🎫', '요금소', 18, '교통'], ['rest', '☕', '휴게소', 40, '교통'], ['gas', '⛽', '주유소', 22, '교통'],
  ['school', '🏫', '학교', 40, '동네'], ['hospital', '🏥', '병원', 28, '동네'], ['police', '🚓', '경찰서', 20, '동네'], ['fire', '🚒', '소방서', 22, '동네'],
  ['apt', '🏢', '아파트 단지', 60, '동네'], ['market', '🏪', '전통시장', 26, '동네'], ['dept', '🏬', '백화점', 32, '동네'], ['cityhall', '🏛️', '시청', 34, '동네'],
  ['amuse', '🎡', '놀이공원', 60, '놀거리'], ['ballpark', '⚾', '야구장', 72, '놀거리'], ['stadium', '⚽', '축구 경기장', 88, '놀거리'], ['museum', '🖼️', '박물관', 32, '놀거리'],
  ['campus', '🎓', '대학교', 30, '놀거리'], ['temple', '🛕', '절', 14, '놀거리'], ['tower', '🗼', '전망 타워', 8, '놀거리'],
];
const FACB = Object.fromEntries(FAC.map((f) => [f[0], f]));
function hint(t) { const h = $('#me-hint'); if (h) { h.innerHTML = t; h.classList.add('show'); clearTimeout(hint.t); hint.t = setTimeout(() => h.classList.remove('show'), 3200); } }
function persist() {
  const L = maps(), m = ED.m; cleanup();
  const it = L.find((q) => q.id === m.id);
  const data = { id: m.id, name: m.name, t: Date.now(), m: JSON.parse(JSON.stringify(m)) };
  const size = JSON.stringify(data).length;
  if (size > 700000) { modal('<h3>지도가 너무 커요</h3><p>건물이나 길을 조금 줄여 주세요 (저장 공간이 모자라요).</p>'); return false; }
  if (it) Object.assign(it, data); else L.unshift(data);
  if (L.length > 12) L.length = 12;
  save(); ED.dirty = false; return true;
}
// 쉬운 지도 만들기: 아래 큰 버튼 6개(보기 · 길 · 짓기 · 나무 · 정류장 · 지우기)만, 나머지는 ⚙️ 더보기
const DOCK = [['hand', '✋', '보기'], ['road', '✏️', '길'], ['bld', '🏠', '짓기'], ['tree', '🌳', '나무'], ['stop', '🚏', '정류장'], ['erase', '🧽', '지우기']];
const MORE = [['start', '📍', '출발 위치'], ['sig', '🚦', '신호등'], ['rail', '🚆', '철길'], ['stamp', '🔁', '길 도장'], ['park', '🌳', '공원 (네모)'], ['water', '🌊', '호수 (네모)'], ['route', '🚌', '노선 직접 만들기'], ['auto', '✨', '자동으로 채우기']];
const EASY_ROADS = [[5, '🏡', '골목길'], [4, '🚗', '2차로'], [2, '🛣️', '큰길'], [0, '🏎️', '고속도로']];
const dockOf = (t) => (t === 'fac' ? 'bld' : t);
let saveT = 0;
function autoSave() { clearTimeout(saveT); saveT = setTimeout(() => { if (ED.m && ED.dirty && !ED.draw.length) persist(); }, 1500); } // 💾 따로 누르지 않아도 저절로 저장
function setTool(t) { finishRoad(); ED.tool = t; ED.sel = null; ED.route = t === 'route' ? ED.route : null; render(); }
function render() {
  const root = $('#s-mapedit .me'); if (!root) return;
  if (!ED.m) return renderList();
  root.innerHTML = `<div class="me-top"><button class="me-back" title="내 지도">←</button><input id="me-name" maxlength="20" value="${esc(ED.m.name)}" aria-label="지도 이름"><button id="me-undo" title="되돌리기">↩️<span> 되돌리기</span></button><button id="me-more">⚙️<span> 더보기</span></button><button id="me-play" class="go">▶ 운전하기</button></div>
    <canvas id="me-cv"></canvas><div class="me-card hide"></div><div class="me-tray"></div>
    <div class="me-dock">${DOCK.map(([k, i, n]) => `<button data-tool="${k}" class="${dockOf(ED.tool) === k ? 'sel' : ''}"><i>${i}</i><small>${n}</small></button>`).join('')}</div>
    <div id="me-hint"></div><div class="me-zoom"><button data-z="1.4" title="크게">＋</button><button data-z="0.7" title="작게">－</button><button data-z="fit" title="전체">⛶</button></div>`;
  cv = $('#me-cv'); g = cv.getContext('2d');
  root.querySelectorAll('[data-tool]').forEach((b) => b.onclick = () => { const k = b.dataset.tool; setTool(k === 'bld' && ED.fk && ED.lastBuild === 'fac' ? 'fac' : k); });
  $('.me-back', root).onclick = () => { finishRoad(); if (ED.dirty) persist(); ED.m = null; render(); };
  $('#me-name').onchange = (e) => { ED.m.name = e.target.value.trim() || '내 지도'; ED.dirty = true; autoSave(); };
  $('#me-undo').onclick = undo;
  $('#me-more').onclick = async () => {
    finishRoad();
    let pick = null;
    const html = `<h3>⚙️ 더보기</h3><div class="me-morebox">${MORE.map(([k, i, n]) => `<button data-mk="${k}"><i>${i}</i><b>${n}</b></button>`).join('')}</div>`;
    setTimeout(() => document.querySelectorAll('#modal [data-mk]').forEach((b) => b.onclick = () => { pick = b.dataset.mk; const btn = document.querySelector('#modal button[data-i="0"]'); if (btn) btn.click(); }), 30);
    await modal(html, [{ label: '닫기' }]);
    if (!pick) return;
    if (pick === 'auto') return autoComplete();
    if (pick === 'route') { setTool('route'); return; }
    setTool(pick);
  };
  $('#me-play').onclick = async () => {
    finishRoad();
    if (!ED.m.e.some(Boolean)) { setTool('road'); return hint('✏️ 먼저 손가락으로 길을 쭉 그어 주세요'); }
    const m = ED.m;
    if (m.s.length < 2 || !m.r.length || !m.start) autoComplete(true); // 정류장 · 노선 · 출발은 비어 있으면 알아서
    if (!persist()) return;
    const opt = { md: m.r.length ? 'bus' : 'free', h: 'day', w: (S.world && S.world.weather) || 'clear', tr: S.settings.traffic || 'normal' };
    const chips = (key, list) => `<div class="me-tsz" data-k="${key}">${list.map(([v, n]) => `<button data-v="${v}" class="${opt[key] === v ? 'sel' : ''}">${n}</button>`).join('')}</div>`;
    const html = `<h3>▶ ‘${esc(m.name)}’에서 운전</h3>
      ${chips('md', [['bus', `🚌 버스 운행${m.r.length ? ' (' + esc(m.r[0].id) + '번)' : ''}`], ['free', '🚗 자유 운전']])}<div style="height:8px"></div>
      ${chips('h', [['day', '☀️ 낮'], ['eve', '🌇 저녁'], ['night', '🌙 밤']])}
      <div style="height:8px"></div>${chips('w', [['clear', '☀️ 맑음'], ['rain', '🌧️ 비'], ['snow', '❄️ 눈']])}
      <p class="muted" style="margin-top:10px">정류장 ${m.s.length}곳 · 노선 ${m.r.length}개 · 건물 ${m.b.length}채</p>`;
    setTimeout(() => document.querySelectorAll('#modal [data-k]').forEach((row) => row.querySelectorAll('[data-v]').forEach((b) => b.onclick = () => { opt[row.dataset.k] = b.dataset.v; row.querySelectorAll('[data-v]').forEach((x) => x.classList.toggle('sel', x === b)); })), 30);
    if (await modal(html, [{ label: '취소' }, { label: '▶ 출발!', primary: true }]) !== 1) return;
    S.world = S.world || {};
    S.settings.realTime = false; S.world.hour = { day: 13, eve: 18.6, night: 22 }[opt.h];
    S.world.weather = opt.w; S.settings.traffic = opt.tr; save();
    playMyMap(m.id, opt.md === 'bus' && m.r.length ? { mode: 'bus', route: String(m.r[0].id), title: m.name } : { mode: 'free', title: m.name });
  };
  root.querySelectorAll('[data-z]').forEach((b) => b.onclick = () => { if (b.dataset.z === 'fit') fit(); else ED.view.sc = Math.max(0.08, Math.min(12, ED.view.sc * +b.dataset.z)); redraw(); });
  bindCanvas(); resize(); panel(); redraw();
}
// 아래 큰 버튼 위에 뜨는 고르기 줄 (길 종류 · 지을 것 그림 · 숲 · 노선)
function tray() {
  const T = $('#s-mapedit .me-tray'); if (!T) return;
  const t = ED.tool; let h = '';
  if (t === 'road') h = EASY_ROADS.map(([c, i, n]) => `<button class="pic ${ED.cls === c ? 'sel' : ''}" data-cls="${c}"><i>${i}</i><b>${n}</b></button>`).join('')
    + (ED.draw.length ? `<button class="pic go" id="me-fin"><i>✔</i><b>끝내기</b></button>` : `<span class="me-say">👆 손가락으로 쭉 그어요</span>`);
  else if (t === 'bld' || t === 'fac') h = ME_BLD.map(([k, n]) => { const [i, ...w] = n.split(' '); return `<button class="pic ${t === 'bld' && ED.bt === k ? 'sel' : ''}" data-bt="${k}"><i>${i}</i><b>${w.join(' ')}</b></button>`; }).join('')
    + '<span class="me-sep"></span>' + FAC.map(([k, i, n]) => `<button class="pic ${t === 'fac' && ED.fk === k ? 'sel' : ''}" data-fk="${k}"><i>${i}</i><b>${n}</b></button>`).join('')
    + '<span class="me-sep"></span><button class="pic" id="me-fill"><i>🏘️</i><b>길 따라 채우기</b></button>';
  else if (t === 'tree') h = `<span class="me-say">👆 톡 → 한 무더기 · 쓱 → 줄줄이</span><button class="pic" id="me-tfill"><i>🌲</i><b>둘레에 숲</b></button><button class="pic" id="me-tclr"><i>🪓</i><b>모두 뽑기</b></button>`;
  else if (t === 'stop') h = `<span class="me-say">👆 길 옆을 톡 · 노선은 ▶ 누르면 저절로</span><button class="pic" id="me-rgo"><i>🚌</i><b>노선 직접</b></button>`;
  else if (t === 'erase') h = `<span class="me-say">👆 지울 것을 톡</span>`;
  else if (t === 'hand') h = `<span class="me-say">한 손가락: 옮기기 · 두 손가락: 크게 작게</span><button class="pic go" id="me-auto"><i>✨</i><b>다 채우기</b></button>`;
  else h = `<span class="me-say">${(MORE.find((q) => q[0] === t) || ['', '⚙️', ''])[1]} ${(MORE.find((q) => q[0] === t) || ['', '', '더보기'])[2]}</span><button class="pic" id="me-done"><i>✔</i><b>다 했어요</b></button>`;
  T.innerHTML = h; T.classList.toggle('hide', !h);
  T.querySelectorAll('[data-cls]').forEach((b) => b.onclick = () => { finishRoad(); ED.cls = +b.dataset.cls; panel(); hint(`${b.textContent.trim()} — 손가락으로 쭉 그어요`); });
  T.querySelectorAll('[data-bt]').forEach((b) => b.onclick = () => { ED.tool = 'bld'; ED.lastBuild = 'bld'; ED.bt = b.dataset.bt; ED.sel = null; panel(); hint(`${b.textContent.trim()} — 지도에 톡! 끌면 크게`); });
  T.querySelectorAll('[data-fk]').forEach((b) => b.onclick = () => { ED.tool = 'fac'; ED.lastBuild = 'fac'; ED.fk = b.dataset.fk; ED.sel = null; panel(); hint(`${FACB[ED.fk][1]} ${FACB[ED.fk][2]} — 놓을 곳을 톡`); });
  if ($('#me-fin')) $('#me-fin').onclick = () => { finishRoad(); panel(); redraw(); };
  if ($('#me-fill')) $('#me-fill').onclick = () => { if (!ED.m.e.some(Boolean)) return hint('길을 먼저 그려 주세요'); fillBuildings(); panel(); };
  if ($('#me-tfill')) $('#me-tfill').onclick = () => { snapshot(); forestAround(380); panel(); redraw(); hint(`🌲 숲을 만들었어요 · 나무 ${ED.m.t.length}그루`); };
  if ($('#me-tclr')) $('#me-tclr').onclick = () => { snapshot(); ED.m.t = []; panel(); redraw(); };
  if ($('#me-rgo')) $('#me-rgo').onclick = () => setTool('route');
  if ($('#me-auto')) $('#me-auto').onclick = () => autoComplete();
  if ($('#me-done')) $('#me-done').onclick = () => setTool('hand');
  const sel = T.querySelector('.sel'); if (sel && sel.scrollIntoView) try { sel.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (e) { /* 무시 */ }
}
// 마을 뚝딱: 모양 · 크기 고르기
function townChooser(open, L) {
  let st = 'city', sz = 'm';
  const html = () => `<h3>✨ 어떤 마을을 만들까요?</h3><div class="me-town">${TOWN_STYLES.map(([k, i, n, d]) => `<button data-ts="${k}" class="${st === k ? 'sel' : ''}"><i>${i}</i><b>${n}</b><small>${d}</small></button>`).join('')}</div>
    <h4 style="margin:12px 0 6px">크기</h4><div class="me-tsz">${[['s', '작게'], ['m', '보통'], ['l', '크게']].map(([k, n]) => `<button data-tz="${k}" class="${sz === k ? 'sel' : ''}">${n}</button>`).join('')}</div>`;
  const bind = () => { const M = document.querySelector('#modal'); if (!M) return; M.querySelectorAll('[data-ts]').forEach((b) => b.onclick = () => { st = b.dataset.ts; M.querySelector('.modal-card').innerHTML = html() + M.querySelector('.modal-btns').outerHTML; rebind(); }); M.querySelectorAll('[data-tz]').forEach((b) => b.onclick = () => { sz = b.dataset.tz; M.querySelectorAll('[data-tz]').forEach((x) => x.classList.toggle('sel', x === b)); }); };
  let resolveBtn = null;
  const rebind = () => { bind(); const M = document.querySelector('#modal'); M.querySelectorAll('button[data-i]').forEach((b) => b.onclick = () => { M.classList.add('hidden'); resolveBtn(+b.dataset.i); }); };
  const p = modal(html(), [{ label: '취소' }, { label: '✨ 만들기', primary: true }]);
  setTimeout(() => { const M = document.querySelector('#modal'); resolveBtn = (i) => { if (i === 1) go(); }; rebind(); void M; }, 30);
  const go = () => {
    if (L.length >= 12) return modal('<h3>지도가 12개 꽉 찼어요</h3><p>하나를 지우고 만들어 주세요.</p>');
    open(blank('새 마을'));
    try { genTown(st, sz); } catch (e) { console.error(e); }
    ED.tool = 'hand'; render(); setTimeout(fit, 30);
    hint(`✨ <b>${esc(ED.m.name)}</b> 완성! 건물 ${ED.m.b.length} · 정류장 ${ED.m.s.length} · 노선 ${ED.m.r.length} — ▶ 운전하기`);
  };
  void p;
}
function renderList() {
  const root = $('#s-mapedit .me');
  const L = maps(), here = !!(W._gj && W._gj() && !W.custom && app && app.playerPose && app.ready);
  const playing = W.custom ? (L.find((q) => { try { return q.id === localStorage.getItem('rk_mymap'); } catch (e) { return false; } }) || { name: W.custom.name }) : null;
  root.innerHTML = `<div class="me-list"><header><button class="me-back">←</button><h1>🗺️ 지도 만들기</h1></header>
    ${playing ? `<div class="me-now">지금 <b>${esc(playing.name)}</b> 지도에서 놀고 있어요 <button id="me-home">🏙️ 광주로 돌아가기</button></div>` : ''}
    <div class="me-new2">
      <button data-new="magic" class="me-magic"><i>✨</i><b>마을 자동으로 만들기</b><small>모양만 고르면 길 · 건물 · 버스까지 끝!</small></button>
      <button data-new="blank" class="me-draw"><i>✏️</i><b>내가 그리기</b><small>빈 땅에 손가락으로 길을 그어요</small></button>
    </div>
    <h3>내 지도 <small class="muted">${L.length}/12</small></h3><div class="me-maps2">${L.map((q) => `<div class="me-map2"><button class="me-open" data-open="${q.id}"><b>${esc(q.name)}</b><small>길 ${q.m.e.filter(Boolean).length} · 건물 ${q.m.b.length} · 정류장 ${q.m.s.length}</small></button>
      <button data-play="${q.id}" class="go">▶ 운전</button><button data-menu="${q.id}" class="ghost" title="더보기">⋯</button></div>`).join('') || '<p class="muted">아직 만든 지도가 없어요 — 위에서 하나 만들어 봐요!</p>'}</div>
    <details class="me-other"><summary>다른 방법 · 지도 코드 받기</summary>
      <div class="me-new"><button data-new="grid"><i>🏘️</i><b>바둑판 마을</b><small>길 · 신호등 · 노선이 다 있어요</small></button>
      <button data-new="here" ${here ? '' : 'disabled'}><i>📍</i><b>지금 우리 동네 복사</b><small>${here ? '내 차 주변 450m 실제 길 · 건물' : '광주에서 운전 중일 때만'}</small></button></div>
      <p class="muted">다른 기기에서 📤 코드를 복사해 와서 붙여 넣으면 그 지도가 생겨요.</p>
      <div class="me-imp"><textarea id="me-code" rows="3" placeholder="BGM1:로 시작하는 지도 코드"></textarea><button id="me-import" class="go">📥 받기</button></div></details><div id="me-out"></div></div>`;
  $('.me-back', root).onclick = () => show('title');
  if ($('#me-home')) $('#me-home').onclick = () => playMyMap(null);
  const open = (m) => { ED.m = m; ED.undo = []; ED.sel = null; ED.draw = []; ED.route = null; ED.tool = m.e.some(Boolean) ? 'hand' : 'road'; ED.dirty = true; render(); setTimeout(fit, 30); if (!m.e.some(Boolean)) hint('✏️ 손가락으로 쭉 그으면 길이 생겨요!'); };
  root.querySelectorAll('[data-new]').forEach((b) => b.onclick = () => {
    const k = b.dataset.new;
    if (L.length >= 12) return modal('<h3>지도가 12개 꽉 찼어요</h3><p>⋯ 를 눌러 하나를 지우고 만들어 주세요.</p>');
    if (k === 'magic') return townChooser(open, L);
    if (k === 'blank') open(blank('내 지도 ' + (L.length + 1)));
    else if (k === 'grid') { open(gridTown()); hint('🏘️ 바둑판 마을! ⚙️ 더보기 → 🚦 신호등에서 신호 시간을 바꿔 보세요'); }
    else { const m = copyHere(); if (m) { open(m); hint(`📍 실제 길 ${m.e.length}개 · 건물 ${m.b.length}채를 가져왔어요`); } }
  });
  root.querySelectorAll('[data-open]').forEach((b) => b.onclick = () => { const q = L.find((x) => x.id === b.dataset.open); open(JSON.parse(JSON.stringify(q.m))); ED.dirty = false; });
  root.querySelectorAll('[data-play]').forEach((b) => b.onclick = () => { const q = L.find((x) => x.id === b.dataset.play); playMyMap(b.dataset.play, q && q.m.r.length ? { mode: 'bus', route: String(q.m.r[0].id), title: q.name } : { mode: 'free', title: q && q.name }); });
  const share = async (q) => {
    const code = await mapToCode(q.m), out = $('#me-out', root);
    let copied = false; try { await navigator.clipboard.writeText(code); copied = true; } catch (e) { /* 직접 복사 */ }
    out.innerHTML = `<div class="me-codebox"><b>📤 ‘${esc(q.name)}’ 지도 코드 (${(code.length / 1024).toFixed(1)}KB)</b><small>${copied ? '✅ 복사했어요! 다른 기기의 📥 칸에 붙여 넣으세요' : '아래 글자를 길게 눌러 모두 선택 → 복사하세요'}</small><textarea readonly rows="4">${code}</textarea><button class="me-cp">📋 다시 복사</button></div>`;
    const ta = out.querySelector('textarea'); ta.onclick = () => ta.select();
    out.querySelector('.me-cp').onclick = async () => { try { await navigator.clipboard.writeText(code); hint('📋 복사했어요'); } catch (e) { ta.select(); hint('길게 눌러 복사하세요'); } };
    out.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  root.querySelectorAll('[data-menu]').forEach((b) => b.onclick = async () => {
    const q = L.find((x) => x.id === b.dataset.menu);
    const i = await modal(`<h3>‘${esc(q.name)}’</h3>`, [{ label: '닫기' }, { label: '✏️ 고치기' }, { label: '📤 다른 기기로 보내기' }, { label: '🗑️ 지우기' }]);
    if (i === 1) { open(JSON.parse(JSON.stringify(q.m))); ED.dirty = false; }
    else if (i === 2) share(q);
    else if (i === 3 && await confirmBox(`<h3>🗑️ ‘${esc(q.name)}’ 지우기</h3><p>지우면 되돌릴 수 없어요.</p>`)) { S.myMaps = L.filter((x) => x !== q); save(); renderList(); }
  });
  $('#me-import', root).onclick = async () => {
    try {
      const m = await codeToMap($('#me-code', root).value);
      if (L.length >= 12) return modal('<h3>지도가 12개 꽉 찼어요</h3><p>하나를 지우고 받아 주세요.</p>');
      L.unshift({ id: m.id, name: m.name, t: Date.now(), m }); save(); renderList(); hint(`📥 ‘${esc(m.name)}’ 지도를 받았어요!`);
    } catch (e) { modal(`<h3>못 받았어요</h3><p>${esc(e.message || e)}</p>`); }
  };
}
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function panel() {
  const P = $('#s-mapedit .me-card'); if (!P) return;
  const t = ED.tool, sel = ED.sel; let h = '';
  if (t === 'road' && false) {
    h = `<h4>🛣️ 길 그리기</h4><p class="muted">👆 손가락으로 <b>쭉 그으면</b> 길!</p>
      <div class="me-chips">${ME_ROADS.map(([c, n, d]) => `<button data-cls="${c}" class="${ED.cls === c ? 'sel' : ''}"><b>${n}</b><small>${d}</small></button>`).join('')}</div>
      <label class="me-chk"><input type="checkbox" id="me-one" ${ED.one ? 'checked' : ''}> ➡️ 일방통행</label>
      <label class="me-chk"><input type="checkbox" id="me-snap" ${ED.snap ? 'checked' : ''}> 📐 5m 칸에 맞추기</label>
      ${ED.draw.length ? `<button id="me-fin" class="go">✔ 이 길 끝내기 (${ED.draw.length}점)</button>` : ''}`;
  } else if (t === 'sig') {
    if (sel && sel.k === 'node' && alive(sel.i)) {
      const q = ED.m.sig[sel.i], mode = q ? (q[0] ? 'on' : 'off') : 'auto', v = q && q[0] ? q : SIG0, d = deg(sel.i);
      const sl = (k, lab, min, max) => `<label class="me-sl"><span>${lab} <b>${v[k]}초</b></span><input type="range" data-sg="${k}" min="${min}" max="${max}" value="${v[k]}" ${mode === 'on' ? '' : 'disabled'}></label>`;
      h = `<h4>🚦 교차로 신호 (${d}갈래)</h4>
        <div class="me-chips"><button data-sm="auto" class="${mode === 'auto' ? 'sel' : ''}"><b>자동</b><small>${autoSig(sel.i) ? '지금: 신호 있음' : '지금: 신호 없음'}</small></button><button data-sm="on" class="${mode === 'on' ? 'sel' : ''}" ${d < 3 ? 'disabled' : ''}><b>🚦 켜기</b><small>시간 직접</small></button><button data-sm="off" class="${mode === 'off' ? 'sel' : ''}"><b>⛔ 없애기</b><small>신호 없음</small></button></div>
        ${mode === 'on' ? `<div class="me-sigprev" id="me-sigprev"></div>` : ''}
        ${sl(1, '🟢 이 방향 직진', 5, 90)}${sl(2, '🟡 노란불', 2, 6)}${sl(3, '⬅️ 좌회전 (0초 = 비보호)', 0, 40)}${sl(4, '🟢 옆 방향 직진', 5, 90)}${sl(5, '⬅️ 옆 방향 좌회전', 0, 40)}${sl(6, '⏱️ 시작 지연', 0, 120)}
        ${mode === 'on' ? `<p class="muted">한 바퀴 ${cycle(v)}초</p><button id="me-sigall">이 신호를 모든 신호등에</button>` : ''}`;
    } else h = `<h4>🚦 신호등</h4><p class="muted">교차로(점)를 누르면 신호를 켜고 끄고, 초록 · 노랑 · 좌회전 시간을 정할 수 있어요.</p><p>🟢 켜짐 · ⚪ 자동 · 🔴 없음</p><button id="me-sigreset">모든 신호 자동으로</button>`;
  } else if (t === 'bld') {
    const b = sel && sel.k === 'bld' ? ED.m.b[sel.i] : null;
    const o = b ? bP(b[0]) : null;
    h = !b ? '' : `<h4>${(BT[o.t] || [0, '🏢 건물'])[1]} 꾸미기</h4>
      <label class="me-sl"><span>높이 <b>${b[1]}m</b> (${Math.max(1, Math.round(b[1] / 3))}층)</span><input type="range" id="me-bh" min="3" max="200" value="${b[1]}"></label>
      <div class="me-bx"><b>벽</b><div class="me-chips sm">${ME_WALL.map(([k, n]) => `<button data-bw="${k}" class="${o.w === k ? 'sel' : ''}">${n}</button>`).join('')}</div></div>
      <div class="me-bx"><b>색</b><div class="me-cols">${ME_BCOL.map((c) => `<button data-bc="${c}" class="${o.c === c ? 'sel' : ''}" style="background:${c ? '#' + c : 'conic-gradient(#e0b48c,#8fb8e0,#8fc98a,#e0b48c)'}" title="${c ? '' : '자동'}"></button>`).join('')}</div></div>
      <div class="me-bx"><b>간판</b><input id="me-bn" maxlength="14" placeholder="간판에 쓸 이름 (없어도 돼요)" value="${o.n.replace(/"/g, '&quot;')}"></div>
      <div class="me-row"><button id="me-brot">↻ 돌리기</button><button id="me-bdel" class="ghost">🗑️ 지우기</button></div>
      <p class="muted">진짜 가게 · 회사 이름 대신 내가 지은 이름을 써 주세요.</p>`;
  } else if (t === 'fac') {
    const f = sel && sel.k === 'fac' ? (ED.m.f || [])[sel.i] : null;
    h = !f ? '' : `<h4>${(FACB[f[0]] || ['', '🏗️'])[1]} 시설</h4>
      ${f ? `<label>이름 <input id="me-fname" maxlength="20" value="${esc(f[1])}"></label><button id="me-fdel" class="ghost">🗑️ 이 시설 지우기</button>` : ''}`;
  } else if (t === 'rail') {
    h = `<h4>🚆 철길</h4><p class="muted">👆 손가락으로 쭉 그으면 철길 · 기차가 달려요</p>
      <p>${(ED.m.rail || []).length >= 2 ? `철길 ${Math.round((ED.m.rail || []).reduce((a, q, i, A) => a + (i ? Math.hypot(q[0] - A[i - 1][0], q[1] - A[i - 1][1]) : 0), 0))}m` : '아직 철길이 없어요'}</p>
      ${(ED.m.rail || []).length ? '<button id="me-raildel" class="ghost">🗑️ 철길 지우기</button>' : ''}`;
  } else if (t === 'park') h = `<h4>🌳 공원</h4><p class="muted">👆 끌어서 네모 공원</p>`;
  else if (t === 'water') h = `<h4>🌊 물 (호수 · 강)</h4><p class="muted">👆 끌어서 네모 호수</p>`;
  else if (t === 'stop') {
    const s = sel && sel.k === 'stop' ? ED.m.s[sel.i] : null;
    h = !s ? '' : `<h4>🚏 정류장</h4>${s ? `<label>이름 <input id="me-sname" maxlength="16" value="${esc(s[0])}"></label><button id="me-sdel" class="ghost">🗑️ 지우기</button>` : ''}`;
  } else if (t === 'route') {
    const R = ED.route;
    h = `<h4>🚌 버스 노선</h4>${R ? `<label>번호 <input id="me-rid" maxlength="6" value="${esc(R.id)}"></label><div class="me-chips">${RT.map(([k, n]) => `<button data-rt="${k}" class="${R.type === k ? 'sel' : ''}"><b>${n}</b></button>`).join('')}</div>
      <p>정류장을 순서대로 누르세요 (${R.stops.length}곳)</p><ol class="me-rl">${R.stops.map((si) => `<li>${esc((ED.m.s[si] || ['?'])[0])}</li>`).join('')}</ol>
      <div class="me-row"><button id="me-rback">↩ 하나 빼기</button><button id="me-rok" class="go" ${R.stops.length < 2 ? 'disabled' : ''}>✔ 노선 완성</button></div>`
      : `<p class="muted">정류장을 먼저 만들고, 순서대로 이어서 노선을 만들어요. 끝까지 가면 거꾸로 돌아와요.</p>
      ${ED.m.r.map((r, k) => `<div class="me-ritem"><b style="background:${{ trunk: '#2a63d4', branch: '#4bb048', village: '#f2a21a', express: '#d8383a' }[r.type] || '#2a63d4'}">${esc(r.id)}</b><small>${r.stops.length}곳</small><button data-redit="${k}">✏️</button><button data-rdel="${k}" class="ghost">🗑️</button></div>`).join('')}
      <button id="me-rnew" class="go" ${ED.m.s.length < 2 ? 'disabled' : ''}>＋ 새 노선</button>`}`;
  } else if (t === 'start') h = `<h4>📍 출발 위치</h4><p class="muted">👆 길 위에 톡</p>`;
  else if (t === 'tree') h = '';
  else if (t === 'stamp') h = `<h4>🔁 길 도장</h4><p class="muted">고른 다음 지도를 누르면 그 자리에 쾅!</p><div class="me-fac">${STAMPS.map(([k, i, n]) => `<button data-st="${k}" class="${(ED.stamp || 'cross') === k ? 'sel' : ''}"><i>${i}</i><b>${n}</b></button>`).join('')}</div>`;
  else if (t === 'erase' || t === 'hand' || t === 'road') h = '';
  if (h) h = `<button class="me-x" id="me-cx" title="닫기">✕</button>` + h;
  P.innerHTML = h; P.classList.toggle('hide', !h);
  if ($('#me-cx')) $('#me-cx').onclick = () => { if (ED.sel) { ED.sel = null; panel(); redraw(); } else setTool('hand'); };
  tray();
  // 손잡이
  P.querySelectorAll('[data-fk]').forEach((b) => b.onclick = () => { ED.fk = b.dataset.fk; ED.sel = null; panel(); hint(`${FACB[ED.fk][1]} ${FACB[ED.fk][2]} — 지도에서 놓을 곳을 눌러요`); });
  if ($('#me-fname')) $('#me-fname').onchange = (e) => { const f = ED.m.f[ED.sel.i]; const old = f[1]; f[1] = e.target.value.trim() || old; for (const st of ED.m.s) if (st[0] === old) st[0] = f[1]; ED.dirty = true; redraw(); };
  if ($('#me-fdel')) $('#me-fdel').onclick = () => { snapshot(); ED.m.f.splice(ED.sel.i, 1); ED.sel = null; panel(); redraw(); };
  if ($('#me-raildel')) $('#me-raildel').onclick = () => { snapshot(); ED.m.rail = []; panel(); redraw(); };
  if ($('#me-auto')) $('#me-auto').onclick = () => autoComplete();
  P.querySelectorAll('[data-st]').forEach((b) => b.onclick = () => { ED.stamp = b.dataset.st; panel(); hint('지도에서 찍을 곳을 누르세요'); });
  if ($('#me-tfill')) $('#me-tfill').onclick = () => { snapshot(); forestAround(380); panel(); redraw(); hint(`🌳 숲을 만들었어요 · 나무 ${ED.m.t.length}그루`); };
  if ($('#me-tclr')) $('#me-tclr').onclick = () => { snapshot(); ED.m.t = []; panel(); redraw(); };
  P.querySelectorAll('[data-cls]').forEach((b) => b.onclick = () => { ED.cls = +b.dataset.cls; finishRoad(); panel(); });
  if ($('#me-one')) $('#me-one').onchange = (e) => { ED.one = e.target.checked; };
  if ($('#me-snap')) $('#me-snap').onchange = (e) => { ED.snap = e.target.checked; };
  if ($('#me-fin')) $('#me-fin').onclick = () => { finishRoad(); panel(); redraw(); };
  P.querySelectorAll('[data-sm]').forEach((b) => b.onclick = () => { snapshot(); const i = ED.sel.i; if (b.dataset.sm === 'auto') delete ED.m.sig[i]; else if (b.dataset.sm === 'off') ED.m.sig[i] = [0]; else ED.m.sig[i] = (ED.m.sig[i] && ED.m.sig[i][0]) ? ED.m.sig[i] : [...SIG0]; panel(); redraw(); });
  P.querySelectorAll('[data-sg]').forEach((inp) => inp.oninput = () => { const q = ED.m.sig[ED.sel.i]; if (!q) return; q[+inp.dataset.sg] = +inp.value; ED.dirty = true; inp.previousElementSibling.querySelector('b').textContent = inp.value + '초'; const c = P.querySelector('p.muted'); if (c) c.textContent = `한 바퀴 ${cycle(q)}초`; });
  if ($('#me-sigall')) $('#me-sigall').onclick = () => { snapshot(); const q = ED.m.sig[ED.sel.i]; let k = 0; ED.m.n.forEach((p, i) => { if (p && deg(i) >= 3 && sigOn(i)) { ED.m.sig[i] = [...q]; k++; } }); hint(`🚦 신호등 ${k}곳에 똑같이 넣었어요`); redraw(); };
  if ($('#me-sigreset')) $('#me-sigreset').onclick = () => { snapshot(); ED.m.sig = {}; redraw(); hint('모든 신호를 자동으로 돌렸어요'); };
  P.querySelectorAll('[data-bt]').forEach((b) => b.onclick = () => { ED.bt = b.dataset.bt; if (ED.sel && ED.sel.k === 'bld') { snapshot(); const B = ED.m.b[ED.sel.i], o = bP(B[0]); o.t = ED.bt; B[0] = bF(o); B[1] = BT[ED.bt][2]; } panel(); redraw(); });
  const bSet = (k, v) => { const B = ED.m.b[ED.sel.i], o = bP(B[0]); o[k] = v; B[0] = bF(o); ED.dirty = true; };
  P.querySelectorAll('[data-bw]').forEach((b) => b.onclick = () => { snapshot(); bSet('w', b.dataset.bw); panel(); redraw(); });
  P.querySelectorAll('[data-bc]').forEach((b) => b.onclick = () => { snapshot(); bSet('c', b.dataset.bc); panel(); redraw(); });
  if ($('#me-bn')) { $('#me-bn').onfocus = () => snapshot(); $('#me-bn').oninput = (e) => { bSet('n', e.target.value); redraw(); }; }
  if ($('#me-bh')) $('#me-bh').oninput = (e) => { const B = ED.m.b[ED.sel.i]; B[1] = +e.target.value; ED.dirty = true; e.target.previousElementSibling.querySelector('b').textContent = B[1] + 'm'; };
  if ($('#me-brot')) $('#me-brot').onclick = () => { snapshot(); const B = ED.m.b[ED.sel.i], [cx, cz] = bCenter(B), a = Math.PI / 12; for (let k = 2; k < B.length; k += 2) { const x = B[k] - cx, z = B[k + 1] - cz; B[k] = Math.round((cx + x * Math.cos(a) + z * Math.sin(a)) * 10) / 10; B[k + 1] = Math.round((cz - x * Math.sin(a) + z * Math.cos(a)) * 10) / 10; } redraw(); };
  if ($('#me-bdel')) $('#me-bdel').onclick = () => { snapshot(); ED.m.b.splice(ED.sel.i, 1); ED.sel = null; panel(); redraw(); };
  if ($('#me-fill')) $('#me-fill').onclick = () => { if (!ED.m.e.some(Boolean)) return hint('길을 먼저 그려 주세요'); fillBuildings(); panel(); };
  if ($('#me-sname')) $('#me-sname').onchange = (e) => { ED.m.s[ED.sel.i][0] = e.target.value.trim() || '정류장'; ED.dirty = true; redraw(); };
  if ($('#me-sdel')) $('#me-sdel').onclick = () => { snapshot(); delStop(ED.sel.i); ED.sel = null; panel(); redraw(); };
  if ($('#me-rnew')) $('#me-rnew').onclick = () => { let n = 1; while (ED.m.r.some((r) => String(r.id) === String(n))) n++; ED.route = { id: String(n), type: 'trunk', stops: [], k: -1 }; panel(); redraw(); };
  P.querySelectorAll('[data-redit]').forEach((b) => b.onclick = () => { const k = +b.dataset.redit; ED.route = { ...JSON.parse(JSON.stringify(ED.m.r[k])), k }; panel(); redraw(); });
  P.querySelectorAll('[data-rdel]').forEach((b) => b.onclick = () => { snapshot(); ED.m.r.splice(+b.dataset.rdel, 1); panel(); redraw(); });
  if ($('#me-rid')) $('#me-rid').onchange = (e) => { ED.route.id = e.target.value.trim() || ED.route.id; };
  P.querySelectorAll('[data-rt]').forEach((b) => b.onclick = () => { ED.route.type = b.dataset.rt; panel(); redraw(); });
  if ($('#me-rback')) $('#me-rback').onclick = () => { ED.route.stops.pop(); panel(); redraw(); };
  if ($('#me-rok')) $('#me-rok').onclick = () => { snapshot(); const R = ED.route, k = R.k; delete R.k; if (k >= 0) ED.m.r[k] = R; else ED.m.r.push(R); ED.route = null; hint(`🚌 ${R.id}번 노선 완성!`); panel(); redraw(); };
  if (t === 'sig' && $('#me-sigprev')) sigPreview();
}
const cycle = (v) => { const y = v[2]; return v[1] + y + (v[3] ? v[3] + y : 0) + v[4] + y + (v[5] ? v[5] + y : 0); };
function sigPreview() {
  const el = $('#me-sigprev'); if (!el) return;
  const t0 = performance.now();
  const tick = () => {
    if (!document.body.contains(el) || !ED.sel || !ED.m.sig[ED.sel.i]) return;
    const q = ED.m.sig[ED.sel.i], y = q[2], dur = [q[1], y, q[3], q[3] ? y : 0, q[4], y, q[5], q[5] ? y : 0], tot = dur.reduce((a, b) => a + b, 0);
    let u = ((performance.now() - t0) / 1000 * 4 + q[6]) % tot, p = 0; while (u >= dur[p]) { u -= dur[p]; p++; }
    const st = (ax) => { const k = p - (ax ? 4 : 0); const s = k === 0 ? 'G' : k === 1 ? 'Y' : 'R'; const l = !dur[ax ? 6 : 2] ? s : k === 2 ? 'G' : k === 3 ? 'Y' : 'R'; return [s, l]; };
    const lamp = ([s, l]) => `<span class="lp ${s === 'R' ? 'r' : ''}"></span><span class="lp ${s === 'Y' || l === 'Y' ? 'y' : ''}"></span><span class="lp ar ${l === 'G' && s !== 'G' ? 'g' : ''}">⬅</span><span class="lp ${s === 'G' ? 'g' : ''}"></span>`;
    el.innerHTML = `<div><small>이 방향</small><div class="lamps">${lamp(st(0))}</div></div><div><small>옆 방향</small><div class="lamps">${lamp(st(1))}</div></div><em>4배 빠르게 보기</em>`;
    requestAnimationFrame(tick);
  };
  tick();
}
// 정류장은 교차로에서 30m 이상 떨어진 곳 (교차로 바로 옆이면 버스가 서기 어렵고 옆길로 잘못 붙어요)
function stopSpot(pe) {
  const e = ED.m.e[pe.k], A = ED.m.n[e[0]], B = ED.m.n[e[1]], L = Math.hypot(B[0] - A[0], B[1] - A[1]);
  if (L < 40) return null;
  const mA = deg(e[0]) >= 3 ? 30 : 8, mB = deg(e[1]) >= 3 ? 30 : 8;
  if (L - mA - mB < 4) return null;
  const s = Math.max(mA, Math.min(L - mB, pe.t * L)), t = s / L;
  return [Math.round((A[0] + (B[0] - A[0]) * t) * 10) / 10, Math.round((A[1] + (B[1] - A[1]) * t) * 10) / 10];
}
function delStop(i) { ED.m.s.splice(i, 1); for (const r of ED.m.r) r.stops = r.stops.filter((x) => x !== i).map((x) => (x > i ? x - 1 : x)); ED.m.r = ED.m.r.filter((r) => r.stops.length >= 2); }
function finishRoad() {
  if (ED.draw.length >= 2) { snapshot(); const nm = strokeName(ED.cls); for (let k = 0; k < ED.draw.length - 1; k++) addRoad(ED.draw[k], ED.draw[k + 1], ED.cls, ED.one, nm); hint('🛣️ 길을 놓았어요'); }
  ED.draw = []; cleanup();
}

// ---------- 그리기 ----------
function resize() { if (!cv) return; const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1); cv.width = Math.max(10, r.width * dpr); cv.height = Math.max(10, r.height * dpr); cv.dpr = dpr; }
const S2 = (x, z) => [(-(x - ED.view.cx) * ED.view.sc + cv.width / cv.dpr / 2), (-(z - ED.view.cz) * ED.view.sc + cv.height / cv.dpr / 2)];
const W2 = (sx, sy) => [ED.view.cx - (sx - cv.width / cv.dpr / 2) / ED.view.sc, ED.view.cz - (sy - cv.height / cv.dpr / 2) / ED.view.sc];
function fit() {
  if (!ED.m || !cv) return;
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const p of ED.m.n) if (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
  if (x0 > x1) { ED.view = { cx: 0, cz: 0, sc: 1.2 }; redraw(); return; }
  const r = cv.getBoundingClientRect();
  ED.view.cx = (x0 + x1) / 2; ED.view.cz = (z0 + z1) / 2; ED.view.sc = Math.min(6, Math.max(0.08, 0.85 * Math.min(r.width / Math.max(60, x1 - x0), r.height / Math.max(60, z1 - z0))));
  redraw();
}
function redraw() { if (!raf) raf = requestAnimationFrame(draw); if (ED.dirty) autoSave(); }
function draw() {
  raf = 0; if (!cv || !ED.m || !document.body.contains(cv)) return;
  const m = ED.m, sc = ED.view.sc, w = cv.width / cv.dpr, h = cv.height / cv.dpr;
  g.setTransform(cv.dpr, 0, 0, cv.dpr, 0, 0);
  g.fillStyle = '#b9d89a'; g.fillRect(0, 0, w, h);
  // 격자 50m
  const step = sc < 0.3 ? 250 : 50; g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 1;
  const [ax, az] = W2(w, h), [bx, bz] = W2(0, 0);
  g.beginPath();
  for (let x = Math.floor(ax / step) * step; x <= bx; x += step) { const [sx] = S2(x, 0); g.moveTo(sx, 0); g.lineTo(sx, h); }
  for (let z = Math.floor(az / step) * step; z <= bz; z += step) { const [, sy] = S2(0, z); g.moveTo(0, sy); g.lineTo(w, sy); }
  g.stroke();
  // 공원
  for (const r of (m.p || [])) { const [p, q] = [S2(r[0], r[1]), S2(r[2], r[3])]; g.fillStyle = '#4f9a3f'; g.fillRect(Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1])); if (sc > 0.4) { g.font = `${Math.max(12, Math.min(22, 7 * sc))}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🌳', (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); } }
  // 🌲 나무: 작은 초록 동그라미
  if ((m.t || []).length) { g.fillStyle = '#2f7d32'; const tr = Math.max(1.6, 3 * ED.view.sc); for (const q of m.t) { const [px, py] = S2(q[0], q[1]); if (px < -10 || py < -10 || px > cv.width + 10 || py > cv.height + 10) continue; g.beginPath(); g.arc(px, py, tr, 0, Math.PI * 2); g.fill(); } }
  // 물
  g.fillStyle = '#5aa9e6'; for (const r of m.w) { const [p, q] = [S2(r[0], r[1]), S2(r[2], r[3])]; g.fillRect(Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1])); }
  // 길: 보도 → 차도 → 가운데 선
  g.lineCap = 'round'; g.lineJoin = 'round';
  // 다리(고가)는 아래 길 위에 그림자와 함께 덧그려요
  for (const lay of [0, 1]) for (const pass of [0, 1, 2]) for (const e of m.e) {
    if (!e || (e[5] ? 1 : 0) !== lay) continue; const A = m.n[e[0]], B = m.n[e[1]]; if (!A || !B) continue;
    const [x1, y1] = S2(A[0], A[1]), [x2, y2] = S2(B[0], B[1]);
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2);
    if (pass === 0) { g.strokeStyle = lay ? 'rgba(40,44,52,.55)' : e[2] === 0 ? '#e9a640' : '#d7d3cb'; g.lineWidth = Math.max(3, (HW[e[2]] + (lay ? 7 : 4)) * 2 * sc); g.stroke(); if (lay) { g.strokeStyle = '#e9a640'; g.lineWidth = Math.max(3, (HW[e[2]] + 3) * 2 * sc); g.stroke(); } }
    else if (pass === 1) { g.strokeStyle = e[2] === 0 ? '#3f4650' : e[2] <= 2 ? '#4a4f57' : '#5d626a'; g.lineWidth = Math.max(2, HW[e[2]] * 2 * sc); g.stroke(); }
    else if (sc > 0.35) {
      if (!e[3]) { g.strokeStyle = '#f2c418'; g.lineWidth = Math.max(1, 0.3 * sc); g.stroke(); }
      else { const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, an = Math.atan2(y2 - y1, x2 - x1); g.fillStyle = '#fff'; g.save(); g.translate(mx, my); g.rotate(an); g.beginPath(); g.moveTo(8, 0); g.lineTo(-6, -5); g.lineTo(-6, 5); g.fill(); g.restore(); }
    }
  }
  // 건물
  for (let k = 0; k < m.b.length; k++) {
    const b = m.b[k]; g.beginPath();
    for (let i = 2; i < b.length; i += 2) { const [x, y] = S2(b[i], b[i + 1]); if (i === 2) g.moveTo(x, y); else g.lineTo(x, y); }
    const bo = bP(b[0]);
    g.closePath(); g.fillStyle = bo.c ? '#' + bo.c : (BT[bo.t] || [0, 0, 0, b[1] >= 30 ? '#9fb6d6' : '#cdb9a0'])[3]; g.fill();
    if (bo.n && ED.view.sc > 0.9) { let sx = 0, sy = 0, nn = 0; for (let i = 2; i < b.length; i += 2) { const [x, y] = S2(b[i], b[i + 1]); sx += x; sy += y; nn++; } g.fillStyle = '#1b1f24'; g.font = '700 11px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(bo.n, sx / nn, sy / nn); }
    const sel = ED.sel && ED.sel.k === 'bld' && ED.sel.i === k; g.strokeStyle = sel ? '#ff3d7f' : 'rgba(0,0,0,.35)'; g.lineWidth = sel ? 3 : 1; g.stroke();
  }
  // 교차로 점 · 신호등
  for (let i = 0; i < m.n.length; i++) {
    const p = m.n[i]; if (!p) continue; const d = deg(i); const [x, y] = S2(p[0], p[1]);
    if (d >= 3) {
      const q = m.sig[i], on = sigOn(i);
      if (on || ED.tool === 'sig') { g.font = `${Math.max(12, Math.min(26, 9 * sc))}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(on ? '🚦' : '✖', x, y); }
      if (ED.tool === 'sig') { g.beginPath(); g.arc(x, y, Math.max(9, 7 * sc), 0, 7); g.strokeStyle = q ? (q[0] ? '#20c070' : '#ff4040') : '#ffffff'; g.lineWidth = 3; g.stroke(); }
    } else if (ED.tool === 'road' || ED.tool === 'erase') { g.beginPath(); g.arc(x, y, 3.5, 0, 7); g.fillStyle = '#fff'; g.fill(); }
    if (ED.sel && ED.sel.k === 'node' && ED.sel.i === i) { g.beginPath(); g.arc(x, y, Math.max(14, 9 * sc), 0, 7); g.strokeStyle = '#ff3d7f'; g.lineWidth = 3; g.stroke(); }
  }
  // 노선
  const R0 = [...m.r.map((r) => [r, false]), ...(ED.route ? [[ED.route, true]] : [])];
  for (const [r, cur] of R0) {
    g.strokeStyle = cur ? '#ff3d7f' : { trunk: '#2a63d4', branch: '#4bb048', village: '#f2a21a', express: '#d8383a' }[r.type] || '#2a63d4';
    g.lineWidth = cur ? 4 : 3; g.setLineDash([10, 7]); g.beginPath();
    r.stops.forEach((si, k) => { const s = m.s[si]; if (!s) return; const [x, y] = S2(s[1], s[2]); if (k) g.lineTo(x, y); else g.moveTo(x, y); });
    g.stroke(); g.setLineDash([]);
    if (cur) r.stops.forEach((si, k) => { const s = m.s[si]; if (!s) return; const [x, y] = S2(s[1], s[2]); g.fillStyle = '#ff3d7f'; g.beginPath(); g.arc(x + 12, y - 12, 9, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = 'bold 11px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(k + 1, x + 12, y - 12); });
  }
  // 정류장
  g.font = 'bold 12px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'bottom';
  m.s.forEach((s, k) => {
    const [x, y] = S2(s[1], s[2]); const sel = ED.sel && ED.sel.k === 'stop' && ED.sel.i === k;
    g.fillStyle = sel ? '#ff3d7f' : '#174ea6'; g.fillRect(x - 8, y - 8, 16, 16); g.fillStyle = '#fff'; g.fillText('🚏', x, y + 7);
    if (sc > 0.5 || sel) { g.fillStyle = 'rgba(0,0,0,.65)'; const tw = g.measureText(s[0]).width + 8; g.fillRect(x - tw / 2, y - 26, tw, 16); g.fillStyle = '#fff'; g.fillText(s[0], x, y - 11); }
  });
  // 🚆 철길
  if ((m.rail || []).length) {
    g.lineCap = 'butt';
    for (const [w, c, dash] of [[Math.max(4, 5 * sc), '#6f6a62', []], [Math.max(1.5, 1.2 * sc), '#e9e4da', [Math.max(4, 3 * sc), Math.max(4, 3 * sc)]]]) {
      g.strokeStyle = c; g.lineWidth = w; g.setLineDash(dash); g.beginPath();
      m.rail.forEach((q, i) => { const [x, y] = S2(q[0], q[1]); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke();
    }
    g.setLineDash([]); g.lineCap = 'round';
    if (m.rail.length === 1) { const [x, y] = S2(m.rail[0][0], m.rail[0][1]); g.fillStyle = '#6f6a62'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }
  }
  // 🏗️ 시설
  for (let k = 0; k < (m.f || []).length; k++) {
    const [kind, name, fx, fz] = m.f[k], F = FACB[kind] || ['', '📍', '', 30], [x, y] = S2(fx, fz), rr = Math.max(14, (kind === 'airport' ? 700 : F[3]) * sc);
    g.fillStyle = 'rgba(255,255,255,.35)'; g.strokeStyle = ED.sel && ED.sel.k === 'fac' && ED.sel.i === k ? '#ff3d7f' : 'rgba(23,78,166,.8)'; g.lineWidth = 2;
    g.beginPath(); g.arc(x, y, rr, 0, 7); g.fill(); g.stroke();
    g.font = `${Math.max(18, Math.min(34, 14 * sc))}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(F[1], x, y);
    g.font = 'bold 12px sans-serif'; const tw = g.measureText(name).width + 10; g.fillStyle = 'rgba(23,78,166,.92)'; g.fillRect(x - tw / 2, y + 16, tw, 18); g.fillStyle = '#fff'; g.fillText(name, x, y + 25);
  }
  // 손가락으로 긋는 중
  if (ED.stroke && ED.stroke.length > 1) {
    g.strokeStyle = ED.tool === 'rail' ? '#6f6a62' : '#ff3d7f'; g.lineWidth = Math.max(4, (ED.tool === 'rail' ? 4 : HW[ED.cls]) * 2 * sc * 0.6); g.globalAlpha = 0.7; g.beginPath();
    ED.stroke.forEach((q, i) => { const [x, y] = S2(q[0], q[1]); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke(); g.globalAlpha = 1;
  }
  // 출발 위치
  if (m.start) { const [x, y] = S2(m.start[0], m.start[1]); g.font = '24px sans-serif'; g.textBaseline = 'bottom'; g.fillText('📍', x, y); }
  // 그리는 중인 길
  if (ED.draw.length) {
    g.strokeStyle = '#ff3d7f'; g.lineWidth = 3; g.setLineDash([8, 6]); g.beginPath();
    ED.draw.forEach((i, k) => { const p = m.n[i]; const [x, y] = S2(p[0], p[1]); if (k) g.lineTo(x, y); else g.moveTo(x, y); });
    if (ED.hover) g.lineTo(ED.hover[0], ED.hover[1]);
    g.stroke(); g.setLineDash([]);
  }
  if (ED.rect) { g.strokeStyle = '#ff3d7f'; g.lineWidth = 2; g.setLineDash([6, 4]); g.strokeRect(ED.rect[0], ED.rect[1], ED.rect[2] - ED.rect[0], ED.rect[3] - ED.rect[1]); g.setLineDash([]); }
  // 축척
  const L = step; g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(12, h - 30, L * sc + 12, 20); g.fillStyle = '#fff'; g.font = '11px sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(L + 'm', 16, h - 20);
  g.fillStyle = '#fff'; g.fillRect(16 + 30, h - 22, L * sc - 34, 3);
}

// ---------- 손가락 ----------
function bindCanvas() {
  const P = ED.ptr; P.clear();
  let start = null, pinch = null, moved = false;
  const pos = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.onpointerdown = (e) => {
    cv.setPointerCapture(e.pointerId); P.set(e.pointerId, pos(e));
    if (P.size === 2) { const [a, b] = [...P.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), sc: ED.view.sc, c: W2((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) }; start = null; ED.rect = null; ED.stroke = null; return; }
    start = { p: pos(e), v: { ...ED.view } }; moved = false;
  };
  cv.onpointermove = (e) => {
    const p = pos(e);
    if (!P.has(e.pointerId)) { if (ED.draw.length) { ED.hover = p; redraw(); } return; }
    P.set(e.pointerId, p);
    if (pinch && P.size >= 2) {
      const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      ED.view.sc = Math.max(0.08, Math.min(12, pinch.sc * d / Math.max(10, pinch.d)));
      const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], now = W2(mid[0], mid[1]);
      ED.view.cx += pinch.c[0] - now[0]; ED.view.cz += pinch.c[1] - now[1]; redraw(); return;
    }
    if (!start) return;
    const dx = p[0] - start.p[0], dy = p[1] - start.p[1];
    if (Math.hypot(dx, dy) > 8) moved = true;
    if (!moved) return;
    if (ED.tool === 'bld' || ED.tool === 'water' || ED.tool === 'park') { ED.rect = [start.p[0], start.p[1], p[0], p[1]]; redraw(); return; }
    if ((ED.tool === 'road' || ED.tool === 'rail') && !ED.draw.length) { if (!ED.stroke) ED.stroke = [W2(start.p[0], start.p[1])]; ED.stroke.push(W2(p[0], p[1])); redraw(); return; }
    if (ED.tool === 'tree') { const q = W2(p[0], p[1]); if (!ED.treeLast) { snapshot(); ED.treeLast = W2(start.p[0], start.p[1]); } if (Math.hypot(q[0] - ED.treeLast[0], q[1] - ED.treeLast[1]) > 6) { plantTree(q[0], q[1], 3); ED.treeLast = q; redraw(); } return; }
    ED.view.cx = start.v.cx + dx / ED.view.sc; ED.view.cz = start.v.cz + dy / ED.view.sc; ED.hover = p; redraw();
  };
  const up = (e) => {
    const had = P.has(e.pointerId); P.delete(e.pointerId);
    if (pinch) { if (P.size < 2) pinch = null; start = null; return; }
    if (!had || !start) return;
    const p = pos(e);
    if (ED.rect) { const r = ED.rect; ED.rect = null; const a = W2(r[0], r[1]), b = W2(r[2], r[3]); rectDone(a, b); start = null; return; }
    if (ED.stroke) { const st = ED.stroke; ED.stroke = null; strokeDone(st); start = null; return; }
    if (ED.treeLast) { ED.treeLast = null; ED.dirty = true; start = null; hint(`🌲 나무 ${ED.m.t.length}그루`); return; }
    if (!moved) tap(...W2(p[0], p[1]), p);
    start = null;
  };
  cv.onpointerup = up; cv.onpointercancel = up;
  cv.onwheel = (e) => { e.preventDefault(); const p = pos(e), c = W2(p[0], p[1]); ED.view.sc = Math.max(0.08, Math.min(12, ED.view.sc * (e.deltaY < 0 ? 1.15 : 0.87))); const now = W2(p[0], p[1]); ED.view.cx += c[0] - now[0]; ED.view.cz += c[1] - now[1]; redraw(); };
}
function segD(a, b, x, z) { const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2)); return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z); }
function rectDone(a, b) {
  const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), z0 = Math.min(a[1], b[1]), z1 = Math.max(a[1], b[1]);
  if (x1 - x0 < 4 || z1 - z0 < 4) return;
  snapshot();
  if (ED.tool === 'water') { ED.m.w.push([x0, z0, x1, z1].map((v) => Math.round(v))); hint('🌊 물을 그렸어요'); }
  else if (ED.tool === 'park') { (ED.m.p = ED.m.p || []).push([x0, z0, x1, z1].map((v) => Math.round(v))); hint('🌳 공원을 만들었어요'); }
  else { ED.m.b.push([newBld(ED.bt), BT[ED.bt][2], ...rectPoly((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, Math.PI / 2)]); ED.sel = { k: 'bld', i: ED.m.b.length - 1 }; panel(); }
  redraw();
}
// 🌲 나무 한 그루 (길 위는 피해서)
function plantTree(x, z, spread) {
  const m = ED.m; m.t = m.t || []; if (m.t.length >= 4000) return false;
  const tx = x + (Math.random() - 0.5) * 2 * spread, tz = z + (Math.random() - 0.5) * 2 * spread;
  const pe = nearEdge(tx, tz, 30); if (pe && pe.d < HW[m.e[pe.k][2]] + 3.5) return false;
  if (m.t.some((q) => Math.abs(q[0] - tx) < 3 && Math.abs(q[1] - tz) < 3)) return false;
  m.t.push([Math.round(tx * 10) / 10, Math.round(tz * 10) / 10]); return true;
}
// 🌳 동네 둘레 숲: 길 · 건물이 있는 곳 바깥 띠에 나무 n그루
function forestAround(n) {
  const m = ED.m; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const p of m.n) if (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
  if (x0 > x1) return;
  for (let k = 0, tries = 0; k < n && tries < n * 6; tries++) {
    const side = Math.floor(Math.random() * 4), d = 40 + Math.random() * 220, u = Math.random();
    const x = side === 0 ? x0 - d : side === 1 ? x1 + d : x0 - 200 + u * (x1 - x0 + 400), z = side === 2 ? z0 - d : side === 3 ? z1 + d : z0 - 200 + u * (z1 - z0 + 400);
    if ((m.w || []).some((w) => x > w[0] - 5 && x < w[2] + 5 && z > w[1] - 5 && z < w[3] + 5)) continue;
    for (let c = 0; c < 4; c++) if (plantTree(x, z, 10)) k++;
  }
}
// 🔁 길 도장: 사거리 · T자 · 로터리 · 순환도로 · 큰 네모 동네
const STAMPS = [['cross', '➕', '사거리'], ['t', '⊤', 'T자 길'], ['round', '🔁', '로터리'], ['ring', '⭕', '순환도로'], ['block', '▦', '네모 동네'], ['curve', '〰️', '굽은 길']];
function stampAt(kind, x, z) {
  snapshot(); const m = ED.m, TAU2 = Math.PI * 2;
  const link = (a, b, cls = 3, name) => addRoad(a, b, cls, 0, name || strokeName(cls));
  if (kind === 'cross' || kind === 't') {
    const c = pickPoint(x, z), nm = strokeName(3), nm2 = strokeName(3);
    const arms = kind === 'cross' ? [[120, 0, nm], [-120, 0, nm], [0, 120, nm2], [0, -120, nm2]] : [[120, 0, nm], [-120, 0, nm], [0, -120, nm2]];
    for (const [dx, dz, n] of arms) link(c, pickPoint(x + dx, z + dz), 3, n);
  } else if (kind === 'round') {
    const R = 30, n = 12, ids = []; for (let i = 0; i < n; i++) { const a = i / n * TAU2; ids.push(addNode(x + Math.cos(a) * R, z + Math.sin(a) * R)); }
    for (let i = 0; i < n; i++) link(ids[i], ids[(i + 1) % n], 4, '로터리');
    for (const i of [0, 3, 6, 9]) { const a = i / n * TAU2; link(ids[i], pickPoint(x + Math.cos(a) * R * 3.6, z + Math.sin(a) * R * 3.6), 3); m.sig[ids[i]] = [0]; }
    m.p = m.p || []; m.p.push([Math.round(x - R * 0.5), Math.round(z - R * 0.5), Math.round(x + R * 0.5), Math.round(z + R * 0.5)]);
  } else if (kind === 'ring') {
    const R = 240, n = 18, ids = [], nm = strokeName(2); for (let i = 0; i < n; i++) { const a = i / n * TAU2; ids.push(pickPoint(x + Math.cos(a) * R, z + Math.sin(a) * R)); }
    for (let i = 0; i < n; i++) link(ids[i], ids[(i + 1) % n], 2, nm);
  } else if (kind === 'block') {
    const N = 3, B = 110, id = []; for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) id.push(pickPoint(x + (i - N / 2) * B, z + (j - N / 2) * B));
    const at = (i, j) => id[i * (N + 1) + j];
    for (let i = 0; i <= N; i++) for (let j = 0; j < N; j++) { link(at(i, j), at(i, j + 1), i === 0 || i === N ? 3 : 4); link(at(j, i), at(j + 1, i), i === 0 || i === N ? 3 : 4); }
  } else if (kind === 'curve') {
    const ids = [], nm = strokeName(3); for (let i = 0; i <= 8; i++) { const u = i / 8; ids.push(i === 0 || i === 8 ? pickPoint(x - 160 + u * 320, z + Math.sin(u * Math.PI * 2) * 60) : addNode(x - 160 + u * 320, z + Math.sin(u * Math.PI * 2) * 60)); }
    for (let i = 0; i < 8; i++) link(ids[i], ids[i + 1], 3, nm);
  }
  cleanup(); ED.dirty = true; panel(); redraw(); hint(`${(STAMPS.find((q) => q[0] === kind) || ['', '🔁', '도장'])[1]} 찍었어요! 다른 곳을 누르면 또 찍혀요`);
}

function tap(x, z) {
  const m = ED.m, r = 18 / ED.view.sc, t = ED.tool;
  if (t === 'tree') { snapshot(); for (let k = 0; k < 6; k++) plantTree(x, z, 9); ED.dirty = true; redraw(); hint('🌲 나무를 심었어요 · 손가락으로 쓱 그으면 줄줄이 심어져요'); return; }
  if (t === 'stamp') { stampAt(ED.stamp || 'cross', x, z); return; }
  if (t === 'road') {
    const before = m.n.length, ni = pickPoint(x, z);
    if (ED.draw.length && ni === ED.draw[ED.draw.length - 1]) { finishRoad(); panel(); redraw(); return; }
    if (ED.draw.length === 0 && ni < before && m.n.length === before) { /* 있는 점에서 시작 */ }
    ED.draw.push(ni); panel(); redraw();
    if (ED.draw.length === 1) hint('이어서 다음 점을 누르세요 · 마지막 점을 한 번 더 누르면 끝나요');
    return;
  }
  if (t === 'fac') {
    const fi = (m.f || []).findIndex((f) => Math.hypot(f[2] - x, f[3] - z) < r * 1.6 + 10);
    if (fi >= 0) { ED.sel = { k: 'fac', i: fi }; panel(); redraw(); return; }
    if (!ED.fk) return hint('아래에서 놓을 것을 먼저 골라요');
    placeFac(ED.fk, x, z); return;
  }
  if (t === 'rail') {
    snapshot(); ED.m.rail = [...(ED.m.rail || []), [Math.round(x), Math.round(z)]]; redraw();
    if (ED.m.rail.length === 1) hint('다음 점을 누르거나, 손가락으로 쭉 그어요'); return;
  }
  if (t === 'sig') {
    const ni = nearNode(x, z, r * 1.4);
    if (ni >= 0 && deg(ni) >= 3) { ED.sel = { k: 'node', i: ni }; } else { ED.sel = null; if (ni >= 0) hint('신호등은 세 갈래 이상 만나는 교차로에만 있어요'); }
    panel(); redraw(); return;
  }
  if (t === 'bld') {
    const k = m.b.findIndex((b) => inPoly(b, x, z));
    if (k >= 0) { ED.sel = { k: 'bld', i: k }; panel(); redraw(); return; }
    const pe = nearEdge(x, z, 80), bt = BT[ED.bt];
    const w = ED.bt === 'apt' ? 26 : ED.bt === 'office' ? 22 : ED.bt === 'factory' ? 30 : ED.bt === 'house' ? 11 : ED.bt === 'school' ? 46 : ED.bt === 'mart' ? 40 : ED.bt === 'hospital' ? 30 : ED.bt === 'cvs' ? 9 : 14, d = ED.bt === 'apt' ? 15 : ED.bt === 'office' ? 20 : ED.bt === 'factory' ? 22 : ED.bt === 'house' ? 10 : ED.bt === 'school' ? 14 : ED.bt === 'mart' ? 28 : ED.bt === 'hospital' ? 18 : ED.bt === 'cvs' ? 7 : 13;
    let cx = x, cz = z, ang = Math.PI / 2;
    if (pe) { ang = pe.dir; const side = Math.sign((x - pe.x) * Math.cos(pe.dir) - (z - pe.z) * Math.sin(pe.dir)) || 1, off = HW[m.e[pe.k][2]] + 4.5 + d / 2 + 1; if (pe.d < off) { cx = pe.x + Math.cos(ang) * off * side; cz = pe.z - Math.sin(ang) * off * side; } }
    snapshot(); m.b.push([newBld(ED.bt), bt[2], ...rectPoly(cx, cz, w, d, ang)]); ED.sel = { k: 'bld', i: m.b.length - 1 }; panel(); redraw(); return;
  }
  if (t === 'stop') {
    const k = m.s.findIndex((s) => Math.hypot(s[1] - x, s[2] - z) < r); if (k >= 0) { ED.sel = { k: 'stop', i: k }; panel(); redraw(); return; }
    const pe = nearEdge(x, z, 40 / ED.view.sc + 10); if (!pe) return hint('길 가까이를 눌러 주세요');
    const q = stopSpot(pe); if (!q) return hint('길이 너무 짧아요 — 더 긴 길에 놓아 주세요');
    snapshot(); m.s.push([`정류장 ${m.s.length + 1}`, q[0], q[1]]); ED.sel = { k: 'stop', i: m.s.length - 1 }; panel(); redraw(); hint('🚏 정류장! 위 카드에서 이름을 바꿀 수 있어요'); return;
  }
  if (t === 'route') {
    if (!ED.route) return hint('＋ 새 노선을 먼저 누르세요');
    const k = m.s.findIndex((s) => Math.hypot(s[1] - x, s[2] - z) < r * 1.3); if (k < 0) return hint('정류장(🚏)을 눌러 주세요');
    if (ED.route.stops[ED.route.stops.length - 1] === k) return;
    ED.route.stops.push(k); panel(); redraw(); return;
  }
  if (t === 'start') { const pe = nearEdge(x, z, 40 / ED.view.sc + 10); if (!pe) return hint('길 위를 눌러 주세요'); snapshot(); m.start = [Math.round(pe.x), Math.round(pe.z), pe.dir]; redraw(); hint('📍 여기서 출발해요'); return; }
  if (t === 'erase') {
    snapshot();
    const si = m.s.findIndex((s) => Math.hypot(s[1] - x, s[2] - z) < r); if (si >= 0) { delStop(si); redraw(); return; }
    const bi = m.b.findIndex((b) => inPoly(b, x, z)); if (bi >= 0) { m.b.splice(bi, 1); redraw(); return; }
    { const n0 = (m.t || []).length; if (n0) { m.t = m.t.filter((q) => Math.hypot(q[0] - x, q[1] - z) > Math.max(8, r)); if (m.t.length < n0) { hint(`🌲 나무 ${n0 - m.t.length}그루를 뽑았어요`); redraw(); return; } } }
    const ni = nearNode(x, z, r); if (ni >= 0) { delNode(ni); cleanup(); redraw(); return; }
    const pe = nearEdge(x, z, r); if (pe) { m.e[pe.k] = null; cleanup(); redraw(); return; }
    const wi = m.w.findIndex((w) => x > w[0] && x < w[2] && z > w[1] && z < w[3]); if (wi >= 0) { m.w.splice(wi, 1); redraw(); return; }
    const pi = (m.p || []).findIndex((w) => x > w[0] && x < w[2] && z > w[1] && z < w[3]); if (pi >= 0) { m.p.splice(pi, 1); redraw(); return; }
    const fi = (m.f || []).findIndex((f) => Math.hypot(f[2] - x, f[3] - z) < r * 1.6 + 10); if (fi >= 0) { m.f.splice(fi, 1); redraw(); return; }
    if ((m.rail || []).some((q, i) => i && segD(m.rail[i - 1], q, x, z) < r)) { m.rail = []; hint('🚆 철길을 지웠어요'); redraw(); return; }
    ED.undo.pop();
  }
}

export function initMapEdit(a) {
  app = a;
  registerScreen('mapedit', () => { render(); if (ED.m) setTimeout(() => { resize(); redraw(); }, 30); });
  addEventListener('resize', () => { if (cv && document.body.contains(cv)) { resize(); redraw(); } });
}
export function openMapEdit() { ED.m = null; show('mapedit'); }
