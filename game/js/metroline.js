// ===================== 지하철 선로: 실제 노선 모양(OSM) → 달릴 수 있는 선로 =====================
// 지도 자료의 선로 점들은 역마다 갔다가 되돌아오는 자국 · 나란한 두 선로를 오가는 자국이 섞여 있어서,
// 점들을 그물로 잇고 역에서 역까지 '가장 짧은 길'을 찾아 깨끗한 가운데 선 하나로 만들어요.
import { clamp } from './util.js';

export const T0 = 2.15, TI = 5.45;      // 선로 가운데까지 거리: 터널 · 상대식 역 / 섬식 역
export const PLAT = 80, CAR = 18;       // 승강장 길이, 한 칸 길이
const STEP = 5;                          // 선로를 이루는 점 사이 (m)
// 땅 위를 달리는 곳 (역 이름 사이). el: 고가
const SURF = {
  gwangju: [{ a: '녹동', b: '녹동', out: 700 }, { a: '평동', b: '평동', out: 900 }],
  'seoul:2호선': [{ a: '한양대', b: '잠실나루', el: 1 }, { a: '당산', b: '합정', el: 1 }, { a: '신림', b: '신도림', el: 1, skip: '신림' }],
  'seoul:4호선': [{ a: '동작', b: '동작', out: 700, el: 1 }, { a: '창동', b: '당고개', el: 1 }],
  'seoul:3호선': [{ a: '옥수', b: '옥수', out: 700, el: 1 }, { a: '지축', b: '대화', el: 1 }],
  'seoul:7호선': [{ a: '자양', b: '자양', out: 800, el: 1 }, { a: '뚝섬유원지', b: '뚝섬유원지', out: 800, el: 1 }, { a: '장암', b: '도봉산', el: 1 }],
  'daegu:3호선': [{ a: '*', b: '*', el: 1 }],
  'busan:1호선': [{ a: '동래', b: '동래', out: 420, el: 1 }],
  'busan:2호선': [{ a: '율리', b: '양산', el: 1 }],
};
// 섬식 승강장(두 선로 사이에 승강장이 하나)인 역 — 알려진 곳만, 나머지는 상대식(선로 양옆)
const ISLAND = { 'gwangju:문화전당': 1, 'seoul:강남': 0 };

class Heap { constructor() { this.a = []; } push(k, v) { const a = this.a; a.push([k, v]); let i = a.length - 1; while (i) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } } pop() { const a = this.a, t = a[0], l = a.pop(); if (a.length) { a[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= a.length) break; if (c + 1 < a.length && a[c + 1][0] < a[c][0]) c++; if (a[i][0] <= a[c][0]) break; [a[c], a[i]] = [a[i], a[c]]; i = c; } } return t; } get size() { return this.a.length; } }

function cleanPath(L) {
  // 1) 긴 구간은 잘게 나눠 점을 촘촘히 (나란한 선로끼리 옆으로 이을 수 있게)
  const S = L.st, P = [];
  const isSt = (p) => S.some((s) => Math.hypot(s.x - p[0], s.z - p[1]) < 0.6);
  const raw = L.pts.filter((p, i, a) => !(i > 0 && i < a.length - 1 && isSt(p) && Math.hypot(a[i - 1][0] - a[i + 1][0], a[i - 1][1] - a[i + 1][1]) < 40));
  const link = [];
  for (let i = 0; i < raw.length; i++) {
    if (!i) { P.push([raw[0][0], raw[0][1]]); continue; }
    const a = raw[i - 1], b = raw[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(d / 25));
    for (let k = 1; k <= n; k++) { P.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); link.push([P.length - 2, P.length - 1, d / n]); }
  }
  const G = P.map(() => []), grid = new Map(), C = 30, key = (x, z) => Math.floor(x / C) * 100003 + Math.floor(z / C);
  for (const [a, b, d] of link) { G[a].push([b, d]); G[b].push([a, d]); }
  P.forEach((p, i) => { const k = key(p[0], p[1]); let q = grid.get(k); if (!q) grid.set(k, q = []); q.push(i); });
  P.forEach((p, i) => { for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (const j of grid.get(key(p[0] + dx * C, p[1] + dz * C)) || []) { if (j === i || Math.abs(i - j) < 2) continue; const d = Math.hypot(P[j][0] - p[0], P[j][1] - p[1]); if (d < 26) G[i].push([j, d * 1.25 + 1]); } });
  const near = (s) => { let b = 0, bd = 1e9; P.forEach((p, i) => { const d = Math.hypot(p[0] - s.x, p[1] - s.z); if (d < bd) { bd = d; b = i; } }); return b; };
  const N = S.map(near), out = [];
  for (let i = 0; i + 1 < N.length; i++) {
    const D = new Float64Array(P.length).fill(1e18), B = new Int32Array(P.length).fill(-1), h = new Heap(); D[N[i]] = 0; h.push(0, N[i]);
    while (h.size) { const [d, v] = h.pop(); if (d > D[v]) continue; if (v === N[i + 1]) break; for (const [w, l] of G[v]) if (d + l < D[w] - 1e-9) { D[w] = d + l; B[w] = v; h.push(d + l, w); } }
    const seg = []; if (D[N[i + 1]] < 1e17) for (let v = N[i + 1]; v >= 0; v = B[v]) seg.push(P[v]); else seg.push(P[N[i + 1]], P[N[i]]);
    seg.reverse(); for (const p of seg) { const l = out[out.length - 1]; if (!l || Math.hypot(l[0] - p[0], l[1] - p[1]) > 0.5) out.push([p[0], p[1]]); }
  }
  return out;
}
function resample(p, step) {
  const out = [[p[0][0], p[0][1]]]; let need = step;
  for (let i = 1; i < p.length; i++) { let ax = p[i - 1][0], az = p[i - 1][1]; const bx = p[i][0], bz = p[i][1]; let d = Math.hypot(bx - ax, bz - az); while (d >= need) { const t = need / d; ax += (bx - ax) * t; az += (bz - az) * t; out.push([ax, az]); d -= need; need = step; } need -= d; }
  return out;
}
const cache = new Map();
export function metroLine(L) {
  const HN = L.ktx ? (globalThis.__hsN === 18 ? 18 : 8) : 4, SH = L.ktx ? Math.round(HN * 0.9 + 2) : 6, id = L.city + ':' + L.id, ck = id + (L.ktx ? '/' + (L.scale || 0) + '/' + HN : ''); // 🚄 고속열차는 8칸·18칸이라 역을 더 길게 곧게 펴요 if (cache.has(ck)) return cache.get(ck); // (고속선은 거리 줄임마다 따로)
  let p = resample(L.ktx ? L.pts : cleanPath(L), 10); // (고속선은 한 줄로 깨끗하게 깔려 있어서 길 고르기를 건너뛰어요)
  // 2) 첫 역 · 끝 역 밖으로 160m씩 더 (차고지 쪽 · 회차선)
  const ext = (a, b) => { const d = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, u = [(a[0] - b[0]) / d, (a[1] - b[1]) / d], o = []; for (let k = (HN > 8 ? 30 : 16); k >= 1; k--) o.push([a[0] + u[0] * k * 10, a[1] + u[1] * k * 10]); return o; };
  { const n = p.length, k = Math.min(6, n - 1); p = [...ext(p[0], p[k]), ...p, ...ext(p[n - 1], p[n - 1 - k]).reverse()]; }
  // 3) 역 자리는 곧게, 나머지는 부드럽게 (급한 꺾임이 없어질 때까지)
  let pv = 0; const at = L.st.map((s, j) => { let b = pv, bd = 1e9; for (let i = pv; i < p.length; i++) { const d = Math.hypot(p[i][0] - s.x, p[i][1] - s.z) + (j ? (i - pv) * 0.03 : 0); if (d < bd) { bd = d; b = i; } } pv = b + (j ? 8 : 8); return b; }); // 순서대로 (한 바퀴 도는 2호선도)
  for (let i = 1; i < at.length; i++) if (at[i] <= at[i - 1] + 14) at[i] = at[i - 1] + 14;
  const fix = new Uint8Array(p.length);
  const smooth = (it) => { for (let r = 0; r < it; r++) { const q = p.map((v) => v.slice()); for (let i = 1; i < p.length - 1; i++) if (!fix[i]) { q[i][0] = p[i][0] * 0.4 + (p[i - 1][0] + p[i + 1][0]) * 0.3; q[i][1] = p[i][1] * 0.4 + (p[i - 1][1] + p[i + 1][1]) * 0.3; } p = q; } };
  // 역(앞뒤 60m)은 곧게 펴고 둘레는 부드럽게 — 번갈아 여러 번 하면 역이 저절로 둘레 길의 방향으로 돌아서, 역 안은 곧고 밖은 완만한 굽이가 돼요
  let dev = 0; const st8 = (H) => { fix.fill(0); for (const c0 of at) { const c = clamp(c0, H, p.length - 1 - H); let mx = 0, mz = 0, n = 0; for (let k = -H; k <= H; k++) { mx += p[c + k][0]; mz += p[c + k][1]; n++; } mx /= n; mz /= n; let a = 0, b = 0, d = 0; for (let k = -H; k <= H; k++) { const x = p[c + k][0] - mx, z = p[c + k][1] - mz; a += x * x; b += x * z; d += z * z; } const th = 0.5 * Math.atan2(2 * b, a - d); let ux = Math.cos(th), uz = Math.sin(th); if (ux * (p[c + H][0] - p[c - H][0]) + uz * (p[c + H][1] - p[c - H][1]) < 0) { ux = -ux; uz = -uz; } const L0 = Math.hypot(p[c + H][0] - p[c - H][0], p[c + H][1] - p[c - H][1]) / (2 * H); for (let k = -H; k <= H; k++) { const ox = p[c + k][0] - mx, oz = p[c + k][1] - mz; dev = Math.max(dev, Math.abs(ox * uz - oz * ux)); p[c + k] = [mx + ux * L0 * k, mz + uz * L0 * k]; fix[c + k] = 1; } } }; 
  if (L.ktx) { smooth(3); for (let r = 0; r < 3; r++) { dev = 0; st8(SH); fix.fill(0); smooth(3); } dev = 0; st8(SH); } // 고속선은 처음부터 완만하게 깔려 있어요: 역만 곧게 펴요 (수백 km를 수백 번 다듬으면 몇십 초가 걸려요)
  else {
    smooth(30); for (let r = 0; r < 220; r++) { dev = 0; st8(SH); if (r > 40 && dev < 0.3) break; fix.fill(0); smooth(r < 40 ? 7 : 4); } st8(SH);
    for (let g = 0; g < 14; g++) { let bad = 0; const hd = (i) => Math.atan2(p[i + 1][0] - p[i - 1][0], p[i + 1][1] - p[i - 1][1]); for (let i = 4; i < p.length - 4; i++) { let d = Math.abs(hd(i + 2) - hd(i - 2)); if (d > Math.PI) d = 2 * Math.PI - d; if (d / 40 > 1 / 150) bad++; } if (!bad && dev < 1.2) break; for (let r = 0; r < 6; r++) { fix.fill(0); smooth(20); dev = 0; st8(SH); } }
  }
  fix.fill(0); smooth(2); st8(SH); smooth(10); // 마지막: 역 안(앞뒤 60m)은 꼭 곧게 두고, 역 밖만 부드럽게 이어요 (승강장과 선로가 어긋나지 않게)
  const ce = at.map((i) => p[clamp(i, 6, p.length - 7)]); // 곧게 편 구간의 한가운데 = 역 가운데
  p = resample(p, STEP);
  const n = p.length, X = new Float64Array(n), Z = new Float64Array(n), HD = new Float64Array(n), K = new Float64Array(n);
  for (let i = 0; i < n; i++) { X[i] = p[i][0]; Z[i] = p[i][1]; }
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); HD[i] = Math.atan2(X[b] - X[a], Z[b] - Z[a]); }
  for (let i = 1; i < n; i++) { while (HD[i] - HD[i - 1] > Math.PI) HD[i] -= 2 * Math.PI; while (HD[i] - HD[i - 1] < -Math.PI) HD[i] += 2 * Math.PI; } // 이어지는 각도
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - 6), b = Math.min(n - 1, i + 6); K[i] = Math.abs(HD[b] - HD[a]) / ((b - a) * STEP); }
  const len = (n - 1) * STEP;
  pv = 0; const st = L.st.map((s, j) => { let b = pv, bd = 1e9; for (let i = pv; i < n; i++) { const d = Math.hypot(X[i] - ce[j][0], Z[i] - ce[j][1]) + (j ? (i - pv) * 0.0015 : 0); if (d < bd) { bd = d; b = i; } } pv = b + 16; return { name: s.name, s: b * STEP, x: s.x, z: s.z }; });
  for (let i = 1; i < st.length; i++) if (st[i].s < st[i - 1].s + 150) st[i].s = st[i - 1].s + 150;
  st.forEach((s) => { s.island = !!ISLAND[L.city + ':' + s.name]; });
  // 4) 땅 위 · 땅속
  const R = []; for (const q of [...(SURF[L.city] || []), ...(SURF[L.city + ':' + L.name] || [])]) {
    if (q.a === '*') { R.push([-1e9, 1e9, q.el]); continue; }
    const i = st.findIndex((s) => s.name === q.a), j = st.findIndex((s) => s.name === q.b); if (i < 0 || j < 0) continue;
    let a = Math.min(st[i].s, st[j].s), b = Math.max(st[i].s, st[j].s); const o = q.out || 260; if (q.skip) a = Math.min(st[i].s, st[j].s) + 500;
    if (Math.min(i, j) === 0) a = -1e9; else a -= o; if (Math.max(i, j) === st.length - 1) b = 1e9; else b += o; R.push([a, b, q.el]);
  }
  if (L.ktx) { // 🚄 고속선: 땅 위를 달리다가 역 사이 긴 구간에서는 높은 다리(고가)와 터널을 지나요
    R.length = 0; const tun = [];
    for (let i = 0; i + 1 < st.length; i++) { const a = st[i].s, g = st[i + 1].s - a;
      if (g > 14000) { // 실제 거리의 긴 구간: 몇 km마다 터널 · 높은 다리가 번갈아 나와요 (우리나라 고속선은 터널과 다리가 절반쯤)
        let c = a + 2600, k = 0; const rnd = (q) => { const v = Math.sin((i + 1) * 91.7 + q * 37.3 + L.id.charCodeAt(1)) * 43758.5; return v - Math.floor(v); };
        while (c < a + g - 4200) { const r = rnd(k), len = k % 2 ? 700 + rnd(k + 0.5) * 2600 : 500 + rnd(k + 0.5) * 1300; if (c + len > a + g - 2600) break; if (k % 2) tun.push([c, c + len]); else R.push([c, c + len, 1]); c += len + 1500 + r * 4200; k++; }
      } else if (g > 5200) { const c = a + g * 0.58, h = Math.min(1500, g * 0.22) / 2; tun.push([c - h, c + h]); const v = a + g * 0.27, w = Math.min(1300, g * 0.2) / 2; R.push([v - w, v + w, 1]); } else if (g > 3600) { const v = a + g * 0.5; R.push([v - 450, v + 450, 1]); } }
    let from = -1e9; for (const [a, b] of tun) { R.push([from, a, 0]); from = b; } R.push([from, 1e9, 0]);
  }
  const base = (s) => { for (const [a, b, el] of R) if (s >= a && s <= b) return el ? 9 : 0; return -17; };
  // 높낮이: 역은 얕게, 역 사이는 조금 깊게 (실제처럼 내리막으로 힘을 얻고 오르막에서 멈추기 쉽게), 터널 입구는 3.3% 비탈
  let Y = new Float64Array(n);
  for (let i = 0; i < n; i++) { const s = i * STEP; let y = base(s); if (y < -5) { let a = 0, b = len; for (const t of st) { if (t.s <= s) a = t.s; if (t.s >= s) { b = t.s; break; } } const g = b - a, u = g > 320 ? clamp((s - a - 60) / 150, 0, 1) * clamp((b - s - 60) / 150, 0, 1) : 0; y -= 3.2 * u * u * (3 - 2 * u); } Y[i] = y; }
  const G = 0.033 * STEP, SI = st.map((t) => Math.round(t.s / STEP)), low = () => { for (let i = 1; i < n; i++) if (Y[i] > Y[i - 1] + G) Y[i] = Y[i - 1] + G; for (let i = n - 2; i >= 0; i--) if (Y[i] > Y[i + 1] + G) Y[i] = Y[i + 1] + G; }; // 땅속 쪽 깊이를 지키며 입구까지 비탈
  for (let r = 0; r < 8; r++) { low(); for (const c of SI) { let m = 1e9; for (let k = -11; k <= 11; k++) if (Y[c + k] !== undefined) m = Math.min(m, Y[c + k]); for (let k = -11; k <= 11; k++) if (Y[c + k] !== undefined) Y[c + k] = m; } }
  const SY = new Map(); for (const c of SI) for (let k = -11; k <= 11; k++) SY.set(c + k, 1);
  for (let r = 0; r < 24; r++) { const q = Y.slice(); for (let i = 1; i < n - 1; i++) if (!SY.has(i)) q[i] = (Y[i - 1] + Y[i] * 2 + Y[i + 1]) / 4; Y = q; }
  const f = (A, s) => { const u = clamp(s / STEP, 0, n - 1.0001), i = Math.floor(u), t = u - i; return A[i] + (A[i + 1] - A[i]) * t; };
  const M = {
    id, city: L.city, cityKo: L.cityKo, name: L.name, color: L.color, org: L.org || (L.cityKo || '') + ' 도시철도', st, len, step: STEP, hw: L.hw || 480, L, ktx: !!L.ktx, vmax: L.vmax || 80,
    x: (s) => f(X, s), z: (s) => f(Z, s), hd: (s) => f(HD, s), y: (s) => f(Y, s),
    grade: (s) => (f(Y, s + 5) - f(Y, s - 5)) / 10,
    // 터널 · 지상 · 고가: 'tun' | 'gnd' | 'el' | 'cut'(파인 길: 입구 앞 비탈)
    kind: (s) => { const y = f(Y, s); return y > 2.5 ? 'el' : y > -1.2 ? 'gnd' : y > -6.4 ? 'cut' : 'tun'; },
    // 선로 가운데까지 거리 (섬식 역 앞뒤 110m에서 벌어짐)
    off: (s) => { let t = T0; for (const q of st) if (q.island) { const d = Math.abs(s - q.s); if (d < 170) { const u = clamp((170 - d) / 118, 0, 1); t = Math.max(t, T0 + (TI - T0) * u * u * (3 - 2 * u)); } } return t; },
    // 신호(ATC)가 알려 주는 최고 속도 km/h: 굽은 길일수록 느리게, 5단위
    limit: (s) => { const top = L.vmax || 80; let k = 0; for (let d = -10; d <= (top > 100 ? 400 : 80); d += top > 100 ? 40 : 10) k = Math.max(k, f(K, s + d)); const v = k < 0.72 / ((top / 3.6) ** 2) ? top : 3.6 * Math.sqrt(0.72 / k); return clamp(Math.floor(v / 5) * 5, 35, top); },
    curve: (s) => f(K, s),
  };
  cache.set(ck, M); return M;
}
