// ===================== 🚆 철도 그물: 도시철도 + KTX · SRT 를 하나로 =====================
// - 갈아타는 곳(환승): 같은 도시의 같은 이름 역, 그리고 지하철 ↔ KTX · SRT 역
// - 길 찾기: 어느 역에서든 목적지 역까지 '몇 호선 어느 방면을 타고 어디서 갈아타는지'
// - 급행: 실제로 급행이 다니는 노선만 (9호선 · 경의중앙선 · 공항철도 · 경인선), KTX · SRT 는 큰 역만 서는 열차
// 노선 · 역 이름 · 순서 · 역 사이 거리 모두 실제대로 (서울 → 부산 417km, 실제처럼 2시간 반쯤). 빨리 가고 싶으면 타는 곳 고르는 판에서 ½ · ¼ · ⅛ 로 줄일 수 있어요 (요금 · 안내는 늘 실제 거리로).
import { SUBWAY } from './subway.js';
import { HUBS } from './travel.js';

const RX = (lon) => -(lon - 126.885) * 91060, RZ = (lat) => (lat - 35.155) * 110950; // 지도 좌표 (travel.js 와 같음)
let HS = 1;                            // 고속선 거리: 1 = 실제 그대로 · 2 · 4 · 8 = 그만큼 줄임
const MIN_GAP = 2600;                  // 그래도 역 사이는 이만큼은 (m)
export const hsrScale = () => HS;
export function setHsrScale(k) { k = [1, 2, 4, 8].includes(+k) ? +k : 1; if (k === HS) return false; HS = k; hsr = null; return true; } // (바꾸면 고속선을 새로 깔아요 — 타기 전에만)
export const dur = (sec) => { const m = Math.max(1, Math.round(sec / 60)); return m >= 60 ? `${Math.floor(m / 60)}시간${m % 60 ? ' ' + (m % 60) + '분' : ''}` : `${m}분`; };

// [역 이름, 위도, 경도, 서울(수서) 기준 실제 거리 km, 나가는 곳(travel.js HUBS id)]
const HSR_DEF = [
  { id: 'KGB', name: 'KTX 경부선', svc: 'KTX', color: '#1f5fc4', exp: ['서울', '대전', '동대구', '부산'], st: [
    ['서울', 37.5547, 126.9707, 0, 'se_seoul'], ['광명', 37.4165, 126.8848, 22], ['천안아산', 36.7945, 127.1046, 96, 'cheonan_hub'], ['오송', 36.62, 127.327, 124.7],
    ['대전', 36.3326, 127.4342, 159.8, 'dj_daejeon'], ['김천(구미)', 36.1135, 128.181, 226.4, 'gumi_hub'], ['동대구', 35.8794, 128.6286, 293.1, 'dg_dongdaegu'],
    ['경주', 35.7982, 129.1389, 342.2, 'gyeongju_hub'], ['울산', 35.5514, 129.1385, 372.3, 'ulsan_hub'], ['부산', 35.1151, 129.0422, 417.4, 'bs_busan']] },
  { id: 'KHN', name: 'KTX 호남선', svc: 'KTX', color: '#1f5fc4', exp: ['서울', '용산', '익산', '광주송정', '목포'], st: [
    ['서울', 37.5547, 126.9707, 0, 'se_seoul'], ['용산', 37.5299, 126.9648, 3.2, 'se_yongsan'], ['광명', 37.4165, 126.8848, 22], ['천안아산', 36.7945, 127.1046, 96, 'cheonan_hub'], ['오송', 36.62, 127.327, 124.7],
    ['공주', 36.334, 127.098, 168.3], ['익산', 35.94, 126.946, 211.5], ['정읍', 35.576, 126.844, 254.3], ['광주송정', 35.13784, 126.79023, 304, 'gj_songjeong'], ['나주', 35.0145, 126.717, 321.3], ['목포', 34.7912, 126.387, 374.2, 'mokpo_hub']] },
  { id: 'KJL', name: 'KTX 전라선', svc: 'KTX', color: '#1f5fc4', exp: ['용산', '익산', '전주', '순천', '여수엑스포'], st: [
    ['용산', 37.5299, 126.9648, 3.2, 'se_yongsan'], ['광명', 37.4165, 126.8848, 22], ['천안아산', 36.7945, 127.1046, 96, 'cheonan_hub'], ['오송', 36.62, 127.327, 124.7], ['익산', 35.94, 126.946, 211.5],
    ['전주', 35.85, 127.161, 237.1, 'jeonju_hub'], ['남원', 35.4116, 127.3614, 291.4], ['순천', 34.946, 127.503, 354.8, 'suncheon_hub'], ['여수엑스포', 34.753, 127.748, 392.5, 'yeosu_hub']] },
  { id: 'KGN', name: 'KTX 강릉선', svc: 'KTX', color: '#1f5fc4', exp: ['서울', '청량리', '평창', '강릉'], st: [
    ['서울', 37.5547, 126.9707, 0, 'se_seoul'], ['청량리', 37.5802, 127.0469, 12.7], ['양평', 37.4927, 127.4918, 58.1], ['만종', 37.3626, 127.8822, 102.4], ['횡성', 37.4831, 128.0131, 120.7],
    ['평창', 37.5628, 128.4294, 163.1], ['진부(오대산)', 37.6436, 128.5756, 178.5], ['강릉', 37.764, 128.899, 223.2, 'gangneung_hub']] },
  { id: 'KGJ', name: 'KTX 경전선', svc: 'KTX', color: '#1f5fc4', exp: ['서울', '대전', '동대구', '창원중앙', '진주'], st: [
    ['서울', 37.5547, 126.9707, 0, 'se_seoul'], ['광명', 37.4165, 126.8848, 22], ['천안아산', 36.7945, 127.1046, 96, 'cheonan_hub'], ['오송', 36.62, 127.327, 124.7], ['대전', 36.3326, 127.4342, 159.8, 'dj_daejeon'], ['김천(구미)', 36.1135, 128.181, 226.4, 'gumi_hub'], ['동대구', 35.8794, 128.6286, 293.1, 'dg_dongdaegu'],
    ['밀양', 35.4746, 128.7709, 348.5], ['진영', 35.3183, 128.734, 372.2], ['창원중앙', 35.243, 128.696, 386.6, 'changwon_hub'], ['창원', 35.258, 128.6073, 394.5], ['마산', 35.236, 128.5773, 398.4], ['진주', 35.152, 128.119, 447.5, 'jinju_hub']] },
  { id: 'KDH', name: 'KTX 동해선', svc: 'KTX', color: '#1f5fc4', exp: ['서울', '대전', '동대구', '포항'], st: [
    ['서울', 37.5547, 126.9707, 0, 'se_seoul'], ['광명', 37.4165, 126.8848, 22], ['천안아산', 36.7945, 127.1046, 96, 'cheonan_hub'], ['오송', 36.62, 127.327, 124.7], ['대전', 36.3326, 127.4342, 159.8, 'dj_daejeon'], ['김천(구미)', 36.1135, 128.181, 226.4, 'gumi_hub'], ['동대구', 35.8794, 128.6286, 293.1, 'dg_dongdaegu'], ['포항', 36.0716, 129.342, 375.6, 'pohang_hub']] },
  { id: 'KJA', name: 'KTX 중앙선', svc: 'KTX', color: '#1f5fc4', vmax: 250, exp: ['청량리', '원주', '제천', '영주', '안동'], st: [
    ['청량리', 37.5802, 127.0469, 0], ['양평', 37.4927, 127.4918, 45.4], ['서원주', 37.3676, 127.8255, 86.4], ['원주', 37.3162, 127.9203, 97.9, 'wonju_hub'], ['제천', 37.1274, 128.2063, 144.6], ['단양', 36.9442, 128.3237, 168.5], ['풍기', 36.8707, 128.5295, 196.8], ['영주', 36.8108, 128.6243, 208.9], ['안동', 36.565, 128.7015, 247.5, 'andong_hub']] },
  { id: 'SGB', name: 'SRT 경부선', svc: 'SRT', color: '#5a2a82', exp: ['수서', '대전', '동대구', '부산'], st: [
    ['수서', 37.4855, 127.104, 0, 'se_suseo'], ['동탄', 37.2002, 127.0956, 32.4], ['평택지제', 37.0189, 127.0701, 55.6], ['천안아산', 36.7945, 127.1046, 86.8, 'cheonan_hub'], ['오송', 36.62, 127.327, 115.5],
    ['대전', 36.3326, 127.4342, 150.6, 'dj_daejeon'], ['김천(구미)', 36.1135, 128.181, 217.2, 'gumi_hub'], ['동대구', 35.8794, 128.6286, 283.9, 'dg_dongdaegu'],
    ['경주', 35.7982, 129.1389, 333, 'gyeongju_hub'], ['울산', 35.5514, 129.1385, 363.1, 'ulsan_hub'], ['부산', 35.1151, 129.0422, 408.2, 'bs_busan']] },
  { id: 'SHN', name: 'SRT 호남선', svc: 'SRT', color: '#5a2a82', exp: ['수서', '익산', '광주송정', '목포'], st: [
    ['수서', 37.4855, 127.104, 0, 'se_suseo'], ['동탄', 37.2002, 127.0956, 32.4], ['평택지제', 37.0189, 127.0701, 55.6], ['천안아산', 36.7945, 127.1046, 86.8, 'cheonan_hub'], ['오송', 36.62, 127.327, 115.5],
    ['공주', 36.334, 127.098, 159.1], ['익산', 35.94, 126.946, 202.3], ['정읍', 35.576, 126.844, 245.1], ['광주송정', 35.13784, 126.79023, 294.8, 'gj_songjeong'], ['나주', 35.0145, 126.717, 312.1], ['목포', 34.7912, 126.387, 365, 'mokpo_hub']] },
];
// 고속철 역 ↔ 그 도시 지하철역 (갈아타는 곳)
const LINK = { 서울: ['seoul', '서울역'], 용산: ['seoul', '용산'], 수서: ['seoul', '수서'], 청량리: ['seoul', '청량리'], 광주송정: ['gwangju', '광주송정'], 대전: ['daejeon', '대전역'], 동대구: ['daegu', '동대구역'], 부산: ['busan', '부산역'] };
export const CITY_KO = { seoul: '서울', gwangju: '광주', daejeon: '대전', busan: '부산', daegu: '대구', incheon: '인천', ktx: '고속철도' };
// 실제 급행 정차역 (지도에 들어 있는 구간만). 첫 역 · 끝 역은 늘 서요.
const EXPRESS = {
  'seoul:S9': ['당산', '여의도', '노량진', '동작', '고속터미널', '신논현', '선정릉', '봉은사', '종합운동장', '석촌', '올림픽공원', '중앙보훈병원'],
  'seoul:SGJ': ['디지털미디어시티', '홍대입구', '공덕', '용산', '옥수', '왕십리', '청량리'],
  'seoul:SAR': ['서울역', '디지털미디어시티'],
  'incheon:ICK': ['동인천', '주안', '동암', '부평'],
};

let hsr = null;
function buildHsr() {
  const out = [];
  for (const D of HSR_DEF) {
    // 역 자리 (게임 선로 위): 실제 거리 (÷ 줄임), 너무 붙지 않게
    const S = []; let s = 0;
    D.st.forEach((q, i) => { if (i) s += Math.max(MIN_GAP, (q[3] - D.st[i - 1][3]) * 1000 / HS); S.push(s); });
    // 완만하게 굽은 선로 (시속 300km로 달릴 수 있는 굽이)
    const seed = D.id.charCodeAt(1) * 0.7 + D.id.charCodeAt(2) * 0.3, pts = [], len = S[S.length - 1], hd = (u) => 0.24 * Math.sin(u / 3700 + seed) + 0.11 * Math.sin(u / 9100 + seed * 1.7);
    let x = 0, z = 0; const at = [];
    for (let u = 0, k = 0; u <= len + 1e-6; u += 50) { pts.push([x, z]); while (k < S.length && S[k] <= u + 25) { at.push([x, z]); k++; } const h = hd(u); x += Math.sin(h) * 50; z += Math.cos(h) * 50; }
    while (at.length < S.length) at.push(pts[pts.length - 1]);
    const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + 50);
    const st = D.st.map((q, i) => { const hub = q[4] ? HUBS.find((h) => h.id === q[4]) : null; return { name: q[0], x: at[i][0], z: at[i][1], d: Math.min(S[i], cum[cum.length - 1]), km: q[3], hub: hub || null, rx: RX(q[2]), rz: RZ(q[1]) }; });
    const V = HS > 2 ? 55 : 62, DW = HS > 2 ? 40 : 75, arr = st.map((q, i) => q.d / V + i * DW);
    out.push({ id: D.id, name: D.name, svc: D.svc, color: D.color, city: 'ktx', cityKo: D.svc, org: D.svc === 'SRT' ? 'SRT 수서고속철도' : 'KTX 한국고속철도', ktx: true, real: HS <= 2, scale: HS, vmax: D.vmax || 300, pts, cum, len: cum[cum.length - 1], st, arr, T: arr[arr.length - 1], hw0: 600, hw: 600, off: false, exp: D.exp });
  }
  return out;
}
export const hsrLines = () => hsr || (hsr = buildHsr());
// 탈 수 있는 모든 노선: 받아 둔 도시의 지하철 + 고속철
export const railLines = () => [...SUBWAY.lines.filter((L) => !L.off), ...hsrLines()];
export const isHsr = (L) => !!(L && L.ktx);
export const lineLabel = (L) => (L.ktx ? L.name : `${L.cityKo || ''} ${L.name.replace((L.cityKo || '') + ' ', '')}`.trim());
export const lineNo = (L) => (L.ktx ? L.svc : (L.name.match(/\d+/) || [L.name.replace(/선$/, '').slice(0, 2)])[0]); // 동그라미 안 글자
export const stn = (name) => (/역$/.test(name) ? name : name + '역'); // '서울역' 은 그대로, '강남' → '강남역'
// 한 바퀴 도는 노선 (2호선): 처음 역 = 끝 역. 값 = 번호가 커지는 쪽이 시계 반대 방향(외선순환)이면 1, 시계 방향이면 -1, 순환이 아니면 0
export function isLoop(L) {
  if (L._loop !== undefined) return L._loop; const S = L.st, n = S.length;
  if (L.ktx || n < 6 || S[0].name !== S[n - 1].name) return (L._loop = 0);
  let a = 0; for (let i = 0; i + 1 < n; i++) a += S[i].x * S[i + 1].z - S[i + 1].x * S[i].z; // 지도는 서쪽이 +x 라서 부호가 거꾸로
  return (L._loop = a < 0 ? 1 : -1);
}
// 열차가 가는 쪽 이름: 끝 역 이름, 순환선은 내선순환(시계 방향) · 외선순환
export const dirName = (L, dir) => { const k = isLoop(L); return k ? (dir * k > 0 ? '외선순환' : '내선순환') : dir > 0 ? L.st[L.st.length - 1].name : L.st[0].name; };
export const endName = dirName;
// '○○ 방면' (순환선은 '내선순환 (다음 역 방면)')
export const dirLabel = (L, dir, i) => { const n = dirName(L, dir); if (!isLoop(L)) return n + ' 방면'; const q = i == null ? null : L.st[i + dir]; return q ? `${n} (${q.name} 방면)` : n; };

// ---------- 급행 ----------
// 이 노선의 급행 정차역 번호들 (없으면 null)
// 🎮 실제로는 급행이 없는 노선에도 게임 급행을 넣어요: 정해 둔 큰 역, 없으면 끝 역 · 갈아타는 역 + 두 역 건너 한 역
const EXPRESS_GAME = { 'gwangju:G1': ['남광주', '문화전당', '금남로4가', '농성', '상무', '김대중컨벤션센터', '공항', '광주송정'] };
export function expressSet(L) {
  if (L._exp !== undefined) return L._exp;
  const key = L.city + ':' + L.id, names = L.ktx ? L.exp : EXPRESS[key] || EXPRESS_GAME[key], n = L.st.length;
  if (!names && L.ktx) return (L._exp = null);
  const S = new Set([0, n - 1]);
  if (names) { L.st.forEach((q, i) => { if (names.includes(q.name)) S.add(i); }); return (L._exp = S.size < n ? S : null); }
  L._exp = null; let gap = 0; // (갈아타는 곳을 찾는 동안 다시 불려도 괜찮게 먼저 null)
  for (let i = 1; i < n - 1; i++) { let xf = false; try { xf = transfersAt(L, i).some((o) => o.L); } catch (e) { xf = false; } if (xf || gap >= 2) { S.add(i); gap = 0; } else gap++; }
  return (L._exp = n - S.size >= 2 ? S : null);
}
export const expressReal = (L) => !!(L.ktx || EXPRESS[L.city + ':' + L.id]); // 실제로 급행(직통)이 다니는 노선인가
export const expressName = (L) => (L.ktx ? '직통' : L.id === 'SAR' ? '직통' : '급행');

// ---------- 갈아타는 곳 ----------
const sameSt = (A, a, B, b) => A.st[a].name === B.st[b].name;
// 이 역에서 갈아탈 수 있는 다른 노선의 역들. need: 아직 안 받은 도시(받으면 갈아탈 수 있어요)
export function transfersAt(L, i) {
  const out = [], q = L.st[i];
  if (L.ktx) {
    for (const M of hsrLines()) { if (M === L) continue; const j = M.st.findIndex((s) => s.name === q.name); if (j >= 0) out.push({ L: M, i: j }); }
    const lk = LINK[q.name];
    if (lk) { const got = SUBWAY.lines.filter((M) => M.city === lk[0] && !M.off); if (!got.length) out.push({ need: lk[0], name: lk[1] }); for (const M of got) { const j = M.st.findIndex((s) => s.name === lk[1]); if (j >= 0) out.push({ L: M, i: j }); } }
  } else {
    if (isLoop(L) && (i === 0 || i === L.st.length - 1)) out.push({ L, i: i ? 0 : L.st.length - 1, seam: true }); // 한 바퀴 돌아온 열차는 여기까지: 이어서 가려면 같은 역에서 갈아타요
    for (const M of SUBWAY.lines) { if (M === L || M.city !== L.city || M.off) continue; for (let j = 0; j < M.st.length; j++) if (sameSt(L, i, M, j) && Math.hypot(M.st[j].x - q.x, M.st[j].z - q.z) < 900) { if (isLoop(M) && (j === 0 || j === M.st.length - 1)) { out.push({ L: M, i: 0, end: true }, { L: M, i: M.st.length - 1, end: true }); } else out.push({ L: M, i: j }); break; } } // 순환선이 끝나는 역: 두 방향을 따로
    for (const [hn, lk] of Object.entries(LINK)) if (lk[0] === L.city && lk[1] === q.name) for (const M of hsrLines()) { const j = M.st.findIndex((s) => s.name === hn); if (j >= 0) out.push({ L: M, i: j }); }
  }
  return out;
}

// ---------- 역 찾기 ----------
const nodeKey = (L, i) => L.city + ':' + L.id + ':' + i;
// 이름이 같은(갈아탈 수 있는) 역들을 한 곳으로: [{ name, city, cityKo, nodes:[{L,i}] }]
export function stationList() {
  const map = new Map();
  for (const L of railLines()) L.st.forEach((q, i) => {
    if (!L.ktx && i === L.st.length - 1 && L.st[0].name === q.name) return; // 한 바퀴 도는 노선의 끝 = 처음
    const k = (L.ktx ? 'ktx' : L.city) + '|' + q.name; let o = map.get(k);
    if (!o) map.set(k, o = { name: q.name, city: L.ktx ? 'ktx' : L.city, cityKo: L.ktx ? '고속철도' : L.cityKo, nodes: [] });
    o.nodes.push({ L, i });
  });
  return [...map.values()];
}
export function findStation(city, name) { return stationList().find((o) => o.city === city && o.name === name) || null; }

// ---------- 길 찾기 ----------
// from: { L, i } · to: 역(stationList 의 한 칸) 또는 { L, i } → { legs: [{ L, a, b, dir, stops }], secs, fare } (못 가면 null)
export function planTrip(from, to) {
  const lines = railLines(), goal = new Set((to.nodes || [to]).map((n) => nodeKey(n.L, n.i)));
  const src = nodeKey(from.L, from.i); if (goal.has(src)) return { legs: [], secs: 0, fare: 0 };
  const D = new Map([[src, 0]]), B = new Map(), ND = new Map([[src, from]]), open = [[0, src]];
  const relax = (k, n, d, pk) => { if (d < (D.get(k) ?? 1e18)) { D.set(k, d); B.set(k, pk); ND.set(k, n); open.push([d, k]); } };
  let hit = null;
  while (open.length) {
    let bi = 0; for (let j = 1; j < open.length; j++) if (open[j][0] < open[bi][0]) bi = j;
    const [d, k] = open.splice(bi, 1)[0]; if (d > (D.get(k) ?? 1e18)) continue; if (goal.has(k)) { hit = k; break; }
    const { L, i } = ND.get(k), v = L.ktx ? (L.real ? 62 : 52) : 11.5, dw = L.ktx ? (L.real ? 80 : 45) : 30;
    for (const j of [i - 1, i + 1]) if (L.st[j]) relax(nodeKey(L, j), { L, i: j }, d + Math.abs(L.st[j].d - L.st[i].d) / v + dw, k);
    for (const t of transfersAt(L, i)) if (t.L && lines.includes(t.L)) relax(nodeKey(t.L, t.i), { L: t.L, i: t.i }, d + (t.seam ? 70 : L.ktx || t.L.ktx ? 330 : 270), k);
  }
  if (!hit) return null;
  const path = []; for (let k = hit; k; k = B.get(k)) path.push(ND.get(k)); path.reverse();
  const legs = []; let fare = 0, sub = false;
  for (let p = 1; p < path.length; p++) {
    const a = path[p - 1], b = path[p]; if (a.L !== b.L || Math.abs(a.i - b.i) !== 1) continue; // 갈아타기 (다른 노선 · 순환선 이음매)
    const g = legs[legs.length - 1];
    if (g && g.L === a.L && g.b === a.i) { g.b = b.i; g.stops++; } else legs.push({ L: a.L, a: a.i, b: b.i, dir: Math.sign(b.i - a.i), stops: 1 });
  }
  for (const g of legs) { if (g.L.ktx) fare += hsrFare(g.L, g.a, g.b); else if (!sub) { sub = true; fare += 1250; } }
  return { legs, secs: D.get(hit), fare };
}
export function hsrFare(L, a, b) { const km = Math.abs(L.st[a].km - L.st[b].km); return Math.round((km * (L.svc === 'SRT' ? 108 : 112) + 2600) / 100) * 100; }
// 사람이 읽는 길 안내 한 줄씩
export function planText(plan) {
  if (!plan) return ['갈 수 있는 길을 못 찾았어요'];
  if (!plan.legs.length) return ['이미 그 역이에요'];
  return plan.legs.map((g, n) => `${n ? '🔁 ' + g.L.st[g.a].name + '에서 갈아타기 → ' : ''}${lineLabel(g.L)} · ${dirLabel(g.L, g.dir, g.a)} · ${g.stops}정거장 → ${g.L.st[g.b].name}`);
}
