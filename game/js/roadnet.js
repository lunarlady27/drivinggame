// ===================== 도로망 (임의 각도·곡선 도로) =====================
// gwangju.js 의 실제 좌표 데이터로 교차로·도로·차선 링크를 만들고, 위치 조회 함수를 제공해요.
import { clamp, mulberry, MinHeap } from './util.js';
import { A, P, ROADS, ROAD_TYPES, RAMPS, RIVERS, RAIL, ALLEYS, toXZ, toLL } from './gwangju.js';

export const LANE_W = 3.3;
export const SIDEWALK = 4.0;
export const HWY_Y = 7.2;
const R = mulberry(4242);

export const W = {
  nodes: [], edges: [], links: [], stops: [], routes: [], zones: [], bumps: [], landmarks: [],
  parkingSpots: [], busBays: [], mats: {}, curve: null, signalLamps: [], spawns: {}, buildingMats: [],
  lampHeads: null, tunnelLights: null, mini: { roads: [], water: [], blocks: [], rail: null, rivers: [], lakes: [] }, blockRects: [],
  crossings: [], crossDown: {}, ugSpots: [], cams: [], rivers: [], rail: null, anchorNode: {}, walks: [], lod: [],
};

// ---------- 작은 기하 ----------
export function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  const t = l2 ? clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1) : 0;
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
}
function segInter(a, b, c, d) {
  const r1x = b.x - a.x, r1z = b.z - a.z, r2x = d.x - c.x, r2z = d.z - c.z;
  const den = r1x * r2z - r1z * r2x;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c.x - a.x) * r2z - (c.z - a.z) * r2x) / den;
  const u = ((c.x - a.x) * r1z - (c.z - a.z) * r1x) / den;
  if (t <= 0 || t >= 1 || u <= 0 || u >= 1) return null;
  return { t, u, x: a.x + r1x * t, z: a.z + r1z * t };
}
function catmull(pts, step) {
  const out = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const len = Math.hypot(p2.x - p1.x, p2.z - p1.z);
    const n = Math.max(1, Math.round(len / step));
    for (let k = 1; k <= n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push(k === n ? p2 : { x: f(p0.x, p1.x, p2.x, p3.x), z: f(p0.z, p1.z, p2.z, p3.z) });
    }
  }
  return out;
}

// ===================== 실제 지도(오픈스트리트맵)로 도로망 만들기 =====================
// map: { nodes:[[x,z]], ways:[[cls, flags, a, b, [[x,z]...], nameIdx]], names:[] }
// cls 0 고속도로 1 자동차전용·간선 2 주간선 3 보조간선 4 집산 5 골목 / flags 1 다리 2 터널 4 연결로 8 일방통행
const OSM_T = [
  { n: 2, median: 3.0, limit: 100, kind: 'highway', shoulder: 2.4, type: '고속도로', dn: '고속도로' },
  { n: 3, median: 1.6, limit: 80, kind: 'city', shoulder: 1.2, type: '자동차전용·간선도로', dn: '간선도로' },
  { n: 3, median: 1.6, limit: 60, kind: 'city', shoulder: 0.6, type: '주간선도로 (왕복 6차선급)', dn: '대로' },
  { n: 2, median: 0.6, limit: 50, kind: 'city', shoulder: 0.6, type: '보조간선도로 (왕복 4차선급)', dn: '로' },
  { n: 1, median: 0.4, limit: 50, kind: 'city', shoulder: 0.8, type: '집산도로 (왕복 2차선)', dn: '길' },
  { n: 1, median: 0.25, limit: 30, kind: 'alley', shoulder: 0.25, type: '이면도로 · 골목', dn: '골목길' },
  { n: 1, median: 0, limit: 20, kind: 'alley', shoulder: 0.1, type: '좁은 골목 · 단지 안 길', dn: '골목' },
];
// 🛣️ 광주 길의 실제 차로 수 (한 방향 기준): 지도 타일에는 차로 수가 없어서, 길 등급만으로는 금남로 · 제봉로 같은 왕복 4~6차선 길이 왕복 2차선으로 나왔어요.
//  건물 사이 너비(건물 자료로 잰 값)와 그 길을 지나는 실제 버스 노선 수로 추정한 표예요. 키 = '길 등급|길 이름', 값 = 차로 수 (+10이면 가로변 버스전용차로)
const GJ_LANES = {'3|동문대로': 3, '3|상무대로': 3, '3|서강로': 3, '3|설죽로': 3, '3|송암로': 3, '3|양림로': 1, '3|양일로': 3, '3|하남대로': 3, '3|회재로': 3, '3|효우로': 3, '4|경열로': 12, '4|금남로': 12, '4|내방로': 2, '4|도시첨단산업로': 2, '4|동문대로': 13, '4|매월4로': 2, '4|목련로21번길': 12, '4|무등로': 2, '4|문산로': 2, '4|문화전당로': 12, '4|봉선2로': 2, '4|봉선중앙로': 2, '4|비엔날레로': 2, '4|삼정로': 2, '4|상무공원로': 2, '4|상무누리로': 2, '4|상무대로': 13, '4|상무연하로': 2, '4|상무평화로': 2, '4|서남로': 12, '4|서림로': 2, '4|선운중앙로': 2, '4|소촌로': 2, '4|소촌로152번길': 2, '4|송정로': 2, '4|수등로': 2, '4|시청로': 13, '4|앰코로': 12, '4|염화로': 2, '4|용대로': 2, '4|우치로': 2, '4|월곡산정로': 2, '4|월드컵4강로': 2, '4|월산로': 2, '4|유림로': 2, '4|임방울대로': 13, '4|임방울대로801번길': 2, '4|자미로': 12, '4|제봉로': 12, '4|제석로': 2, '4|준법로': 2, '4|첨단강변로': 13, '4|첨단내촌로': 2, '4|첨단벤처로': 2, '4|첨단벤처소로': 2, '4|첨단연신로': 2, '4|첨단월봉로': 13, '4|첨단중앙로': 13, '4|치평로': 2, '4|칠성로': 2, '4|평동산단2번로': 2, '4|풍금로': 13, '4|풍암순환로': 12, '4|하남대로': 13, '4|하남산단5번로': 2, '4|하남산단6번로': 2, '4|하서로': 2, '4|화운로': 2, '4|화정로': 2, '4|회서로': 2, '4|효천2로': 2, '4|효천3로': 2, '5|금부로': 2, '5|금호로': 2, '5|매곡로': 2, '5|봉선1로': 2, '5|상무오월로': 2, '5|칠성로': 2, '5|풍암신암로': 2, '5|하남산단9번로': 2, '5|화개1로': 2, 'o|금남로': 2, 'o|금호로': 2, 'o|금화로': 3, 'o|독립로': 2, 'o|동문대로': 3, 'o|무등로': 2, 'o|무진대로': 3, 'o|봉선로': 2, 'o|빛고을대로': 3, 'o|상무대로': 3, 'o|상무자유로': 2, 'o|상무중앙로': 3, 'o|서광주로': 3, 'o|송암로': 3, 'o|시청로': 3, 'o|용대로': 2, 'o|우치로': 3, 'o|운천로': 3, 'o|임방울대로': 3, 'o|증심천로': 2, 'o|천변우로': 2, 'o|천변좌로': 2, 'o|풍금로': 3, 'o|풍서우로': 2, 'o|풍서좌로': 2, 'o|하남대로': 3, 'o|하남산단9번로': 2, 'o|하서로': 3, 'o|화운로': 2, 'o|회재로': 3, 'o|효덕로': 2, 'o|효우로': 3, 'o|효천로': 2};
// 서울 중앙버스전용차로가 실제로 깔린 큰길 (도로 이름 기준)
const CBUS_ROADS = /^(도봉로|동소문로|미아로|성산로|수색로|강남대로|마포대로|한강대로|시흥대로|망우로|왕산로|천호대로|송파대로|통일로|노량진로|신촌로|양화로|공항대로|경인로|동작대로|종로|의주로|은평로)$/;
// ✂️ T자 교차로 잇기: 지도 자료에서 길 끝이 다른 길의 '가운데'에 딱 닿아 있는데 교차점이 안 찍힌 곳(광주만 370곳)은
//  서로 못 넘어가는 끊긴 길이 돼요 → 닿은 길을 그 자리에서 둘로 잘라 교차점으로 만들어요.
//  (다리 · 터널 가운데는 위아래로 엇갈리는 길일 수 있어 그대로 두고, 골목 끝이 고속도로에 닿은 것도 그대로)
export function splitTees(map) {
  if (!map || !map.nodes || !map.ways || map._tees) return map;
  const N = map.nodes, Wy = map.ways, TOL = 1.2, C = 40; // 광주 자료: 끊긴 370곳 가운데 365곳이 1m 안에 딱 붙어 있어요 (그보다 먼 것은 우연히 가까운 길일 수 있어 그대로)
  const deg = new Int32Array(N.length);
  for (const w of Wy) { deg[w[2]]++; deg[w[3]]++; }
  const own = new Map(), g = new Map(), gk = (x, z) => Math.floor(x / C) * 100003 + Math.floor(z / C);
  for (const w of Wy) for (const n of [w[2], w[3]]) if (deg[n] === 1 && N[n]) { own.set(n, w); const k = gk(N[n][0], N[n][1]); let a = g.get(k); if (!a) g.set(k, a = []); a.push(n); }
  if (!own.size) { map._tees = true; return map; }
  const best = new Map();
  for (let k = 0; k < Wy.length; k++) {
    const w = Wy[k]; if (w[1] & 3) continue;
    const a = N[w[2]], b = N[w[3]]; if (!a || !b) continue;
    const mids = w[4] || [];
    for (let i = 0; i <= mids.length; i++) {
      const p = i ? mids[i - 1] : a, q = i < mids.length ? mids[i] : b, dx = q[0] - p[0], dz = q[1] - p[1], L2 = dx * dx + dz * dz; if (L2 < 1) continue;
      const gx0 = Math.floor((Math.min(p[0], q[0]) - TOL) / C), gx1 = Math.floor((Math.max(p[0], q[0]) + TOL) / C), gz0 = Math.floor((Math.min(p[1], q[1]) - TOL) / C), gz1 = Math.floor((Math.max(p[1], q[1]) + TOL) / C);
      for (let gx = gx0; gx <= gx1; gx++) for (let gz = gz0; gz <= gz1; gz++) for (const n of g.get(gx * 100003 + gz) || []) {
        if (n === w[2] || n === w[3]) continue;
        const x = N[n][0], z = N[n][1], t = ((x - p[0]) * dx + (z - p[1]) * dz) / L2; if (t < 0 || t > 1) continue;
        const d = Math.hypot(p[0] + dx * t - x, p[1] + dz * t - z); if (d > TOL) continue;
        if (Math.hypot(a[0] - x, a[1] - z) < 6 || Math.hypot(b[0] - x, b[1] - z) < 6) continue; // 그 길의 끝 근처는 '가까운 교차점에 붙이기'가 맡아요
        const o = own.get(n); if (w[0] === 0 && !(o[1] & 4) && o[0] > 1) continue;
        { const lw = (w[1] >> 4) & 7, lo = (o[1] >> 4) & 7; if (lw !== 2 && lw !== lo) continue; } // 고가 · 지하로 지나가는 길의 가운데에는 땅 길을 붙이지 않아요 (다리 끝이 땅 길에 닿는 것은 이음)
        const cur = best.get(n); if (!cur || d < cur.d) best.set(n, { k, pos: i + t, d });
      }
    }
  }
  if (!best.size) { map._tees = true; return map; }
  const cuts = new Map();
  for (const [n, h] of best) { let l = cuts.get(h.k); if (!l) cuts.set(h.k, l = []); l.push({ pos: h.pos, n }); }
  const out = [];
  // 조각 끝 교차점에 거의 붙은 꺾임점은 빼요 (1m 안 되는 조각은 길이 안 만들어져 다시 끊기므로)
  const clean = (arr, a, b) => arr.filter((p) => Math.hypot(p[0] - N[a][0], p[1] - N[a][1]) >= 1.5 && Math.hypot(p[0] - N[b][0], p[1] - N[b][1]) >= 1.5);
  for (let k = 0; k < Wy.length; k++) {
    const l = cuts.get(k); if (!l) { out.push(Wy[k]); continue; }
    const w = Wy[k], mids = w[4] || []; l.sort((p, q) => p.pos - q.pos);
    let from = w[2], m0 = 0;
    for (const c of l) { const seg = Math.min(mids.length, Math.floor(c.pos)); out.push([w[0], w[1], from, c.n, clean(mids.slice(m0, seg), from, c.n), w[5]]); from = c.n; m0 = seg; }
    out.push([w[0], w[1], from, w[3], clean(mids.slice(m0), from, w[3]), w[5]]);
  }
  W.teeJoins = (W.teeJoins || 0) + best.size;
  return { ...map, ways: out, _tees: true };
}
// 🩹 광주 자료에서 길이 통째로 빠진 곳 (버스 노선이 지나는 곳만, 직접 확인한 것): [x1, z1, x2, z2, 길 등급]
const GJ_HOLES = [
  [15361, 419, 15433, 424, 3], // 송산 마을길 → 영광로 (72m): 90 · 97 · 197번이 송산에서 막혀 돌아가던 곳
  [16388, 812, 16804, 882, 3], // 삼도로: 지동 → 삼도초교 (420m)
  [16388, 812, 16360, 735, 3], // 삼도로 → 영광로 광주 쪽 차로 (82m): 돌아오는 길이 큰길로 올라가는 곳
  [15720, -4517, 15730, -4595, 4], // 대덕마을 들머리 (78m): 96번이 대덕마을 · 학동마을로 못 들어가던 곳
];
const GJ_RINGS = [[-3950, -1466, 10.4], [-4710, -807, 12.3], [24, -3636, 10.5]]; // [가운데 x, z, 반지름]
export function patchHoles(map) {
  if (!map || !map.nodes || !map.ways || map._holes) return map;
  const N = map.nodes, deg = new Int32Array(N.length); for (const w of map.ways) { deg[w[2]]++; deg[w[3]]++; }
  const near = (x, z) => { let bi = -1, bd = 10; for (let i = 0; i < N.length; i++) { if (!deg[i]) continue; const d = Math.abs(N[i][0] - x) + Math.abs(N[i][1] - z); if (d < bd) { bd = d; bi = i; } } return bi; };
  const add = [];
  for (const [x1, z1, x2, z2, cls] of GJ_HOLES) { const a = near(x1, z1), b = near(x2, z2); if (a >= 0 && b >= 0 && a !== b && !map.ways.some((w) => (w[2] === a && w[3] === b) || (w[2] === b && w[3] === a))) add.push([cls, 0, a, b, [], -1]); }
  // 🔄 회전교차로인데 지도 자료에 일방통행 표시가 빠진 작은 고리: 실제처럼 반시계 방향 일방통행으로
  //  (조선대 정문 앞 고리를 59번이 시계 방향(안쪽)으로 돌다가 못 돌고 화단으로 올라갔어요)
  let ways = map.ways;
  for (const [cx, cz, r] of GJ_RINGS) {
    const on = (p) => Math.abs(Math.hypot(p[0] - cx, p[1] - cz) - r) < r * 0.5;
    ways = ways.map((w) => {
      const A = N[w[2]], B = N[w[3]]; if (!A || !B || (w[1] & 8) || !on(A) || !on(B) || (w[4] || []).some((m) => !on(m))) return w;
      const P = [A, ...(w[4] || []), B]; let cr = 0; for (let i = 1; i < P.length; i++) cr += (P[i - 1][0] - cx) * (P[i][1] - cz) - (P[i - 1][1] - cz) * (P[i][0] - cx);
      if (Math.abs(cr) < r * 2) return w; // 고리를 가로지르는 조각이 아니라 고리를 따라가는 조각만
      // 우리 좌표(+x 서쪽)에서 실제 반시계 = 가운데가 진행 방향 왼쪽 = 외적이 음수
      return cr < 0 ? [w[0], w[1] | 8, w[2], w[3], w[4], w[5]] : [w[0], w[1] | 8, w[3], w[2], (w[4] || []).slice().reverse(), w[5]];
    });
  }
  return { ...map, ways: add.length ? ways.concat(add) : ways, _holes: true };
}
function ingestOSM(map, reg) {
  map = splitTees(map);
  const e0 = W.edges.length, n0 = W.nodes.length;
  const base = map.nodes.map(([x, z]) => mkNode(x, z, 0));
  // 일방통행·연결로가 지도 데이터 틈 때문에 막다른 길로 끝나면, 가까운 교차점(30m 이내)에 이어 붙임
  const deg = new Int32Array(base.length);
  for (const w of map.ways) { deg[w[2]]++; deg[w[3]]++; }
  const ng = new Map();
  base.forEach((nd, i) => { const k = Math.floor(nd.x / 30) + ',' + Math.floor(nd.z / 30); let a = ng.get(k); if (!a) ng.set(k, a = []); a.push(i); });
  const remap = new Map();
  for (const w of map.ways) {
    const cls = w[0], fl = w[1];
    if (!((fl & 8) || (fl & 4) || cls <= 1)) continue;
    for (const [end, other] of [[w[2], w[3]], [w[3], w[2]]]) {
      if (deg[end] !== 1 || remap.has(end)) continue;
      const p = base[end]; let bi = -1, bd = 30;
      const gx = Math.floor(p.x / 30), gz = Math.floor(p.z / 30);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const m of ng.get(gx + i + ',' + (gz + j)) || []) {
        if (m === end || m === other || deg[m] < 1) continue;
        const d = Math.hypot(base[m].x - p.x, base[m].z - p.z); if (d < bd) { bd = d; bi = m; }
      }
      if (bi >= 0) { remap.set(end, bi); deg[bi]++; }
    }
  }
  // 골목 막다른 길 정리: 지도 데이터가 끊겨 막힌 끝(45m 안에 다른 길이 있고, 사이에 건물이 없으면)을 짧은 길로 이어 줌
  const extraWays = [];
  {
    const BG = new Map(), BC = 40;
    for (const bb of map.blds || []) {
      const n = (bb.length - 1) >> 1; if (n < 3) continue;
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (let q = 0; q < n; q++) { const x = bb[1 + q * 2], z = bb[2 + q * 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
      const r = [x0 + 0.8, z0 + 0.8, x1 - 0.8, z1 - 0.8];
      for (let i = Math.floor(x0 / BC); i <= Math.floor(x1 / BC); i++) for (let j = Math.floor(z0 / BC); j <= Math.floor(z1 / BC); j++) { const k = i + ',' + j; let a = BG.get(k); if (!a) BG.set(k, a = []); a.push(r); }
    }
    const segHitsBld = (a, b) => {
      const L = Math.hypot(b.x - a.x, b.z - a.z), steps = Math.ceil(L / 3);
      for (let t = 1; t < steps; t++) {
        const x = a.x + (b.x - a.x) * t / steps, z = a.z + (b.z - a.z) * t / steps;
        for (const r of BG.get(Math.floor(x / BC) + ',' + Math.floor(z / BC)) || []) if (x > r[0] && x < r[2] && z > r[1] && z < r[3]) return true;
      }
      return false;
    };
    const ng2 = new Map();
    base.forEach((nd, i) => { const k = Math.floor(nd.x / 45) + ',' + Math.floor(nd.z / 45); let a = ng2.get(k); if (!a) ng2.set(k, a = []); a.push(i); });
    for (const w of map.ways) {
      const cls = w[0], fl = w[1];
      if (cls === 0 || (fl & 4) || (fl & 8)) continue;
      for (const [end, other, mid0] of [[w[2], w[3], w[4][0]], [w[3], w[2], w[4][w[4].length - 1]]]) {
        if (deg[end] !== 1 || remap.has(end)) continue;
        const p = base[end], q = mid0 ? { x: mid0[0], z: mid0[1] } : base[other];
        const dl = Math.hypot(p.x - q.x, p.z - q.z) || 1, dx = (p.x - q.x) / dl, dz = (p.z - q.z) / dl;
        let bi = -1, bs = 1e9;
        const gx = Math.floor(p.x / 45), gz = Math.floor(p.z / 45);
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const m of ng2.get(gx + i + ',' + (gz + j)) || []) {
          if (m === end || m === other || deg[m] < 1) continue;
          const vx = base[m].x - p.x, vz = base[m].z - p.z, d = Math.hypot(vx, vz);
          if (d < 4 || d > 45) continue;
          const fwd = (vx * dx + vz * dz) / d;
          if (fwd < 0.15) continue; // 지나온 쪽으로 되돌아가는 연결은 안 함
          const score = d * (1.6 - fwd);
          if (score < bs && !segHitsBld(p, base[m])) { bs = score; bi = m; }
        }
        if (bi >= 0) { extraWays.push([Math.max(cls, 4), 0, end, bi, [], -1]); deg[end]++; deg[bi]++; }
      }
    }
  }
  W.alleyJoins = (W.alleyJoins || 0) + extraWays.length;
  if (extraWays.length) map = { ...map, ways: map.ways.concat(extraWays) };
  // 분리 도로(같은 이름의 반대 방향 일방통행 두 줄)의 실제 간격 → 그 사이를 차로로 채움 (실제 대로 폭)
  const wayGap = pairGaps(map, base);
  const roadsAt = new Map();
  for (let wi = 0; wi < map.ways.length; wi++) {
    const w = map.ways[wi];
    const [cls, fl, ia0, ib0, mid, ni] = w;
    const ia = remap.get(ia0) ?? ia0, ib = remap.get(ib0) ?? ib0;
    let T0 = OSM_T[cls];
    const one = (fl & 8) !== 0, ramp = (fl & 4) !== 0;
    const name = ni >= 0 ? map.names[ni] : ramp ? '나들목 연결로' : T0.dn;
    let n = ramp ? 1 : one ? (cls <= 2 ? (cls === 0 ? 2 : 3) : cls === 3 ? 2 : 1) : T0.n;
    const lov = reg === 'gwangju' && !W.custom && ni >= 0 && !one && !ramp ? GJ_LANES[cls + '|' + name] || 0 : 0; // 실제 차로 수 표
    if (lov) { n = lov % 10; if (cls === 5) T0 = OSM_T[4]; } // (등급 5로 찍힌 왕복 4차선 길은 집산도로처럼)
    const gap = one && !ramp ? wayGap[wi] : 0;
    let sh0 = one ? Math.max(0.6, T0.shoulder) : T0.shoulder;
    if (gap) {
      // 차로 수: 간격을 채우되 가운데 분리대 1m 정도 남김, 최대 6차로
      let ng = Math.min(6, Math.round((gap - 1.6) / LANE_W));
      while (ng > n && gap - (ng * LANE_W + 2 * sh0) < 0.5) ng--;
      if (ng > n) n = ng;
      // 두 길이 겹치지 않게 갓길을 줄여 가운데 방호벽(0.6m) 자리를 남김
      sh0 = Math.min(sh0, Math.max(0.5, (gap - 0.7 - n * LANE_W) / 2));
    }
    // 분리 도로인데 짝(반대 방향)을 못 찾아 1차로로 남던 큰길의 한쪽 줄 (예: 송암로 · 내방로)
    const lovO = reg === 'gwangju' && !W.custom && ni >= 0 && one && !ramp && !gap && (cls === 3 || cls === 4) ? GJ_LANES['o|' + name] || 0 : 0;
    if (lovO > n) n = lovO;
    const kind = ramp ? 'ic' : cls === 1 && /순환|고속|자동차/.test(name) ? 'highway' : T0.kind;
    const r = {
      name, n, median: one ? -n * LANE_W : T0.median, limit: ramp ? 50 : cls === 1 && kind === 'highway' ? 80 : T0.limit, kind, shoulder: sh0, gap,
      type: (one ? '일방통행 · ' : '') + (ramp ? '나들목 연결로' : lov ? `왕복 ${n * 2}차선` : T0.type), bus: ((cls === 1 || cls === 2 || cls === 3) && kind === 'city' && !ramp && !(fl & 2) && (one ? n >= 3 : n >= 2)) || ((lov >= 10 || (lovO >= 3 && n >= 3)) && !(fl & 2)), osm: cls, oneway: one, bridge: !!(fl & 1), tunnel: !!(fl & 2),
    };
    const pts = [base[ia], ...mid.map(([x, z]) => mkNode(x, z, 0)), base[ib]];
    for (let k = 0; k < pts.length - 1; k++) {
      const a = pts[k], b = pts[k + 1];
      if (a === b || Math.hypot(a.x - b.x, a.z - b.z) < 1) continue;
      const e = makeEdge(a, b, r);
      e.cbus = reg === 'seoul' && (cls === 1 || cls === 2) && n >= 3 && !ramp && kind === 'city' && CBUS_ROADS.test(name); if (e.cbus) e.bus = false;
      e.oneway = r.oneway; e.bridge = r.bridge; e.tunnel = r.tunnel; e.osm = cls; e.gap = r.gap || 0; e.layer = ((fl >> 4) & 7) - 2; e.wr = r; e.named = ni >= 0; e.lov = lov;
    }
  }
  healGaps(W.edges.slice(e0));
  const NE = W.edges.slice(e0);
  // 이름이 빠진 토막(지도 타일에서 이름이 안 실린 구간)은 곧게 이어지는 길의 차로 수를 물려받아요 — 안 그러면 4차선 → 2차선 → 4차선으로 들쭉날쭉
  if (reg === 'gwangju' && !W.custom) for (let pass = 0; pass < 5; pass++) {
    let ch = 0;
    for (const e of NE) {
      if (e.named || e.ramp || e.oneway || e.lov || e.osm < 3 || e.osm > 5 || e.tunnel) continue;
      let best = null;
      for (const nd of [e.a, e.b]) for (const o of nd.edges) { if (o === e || !o.lov || o.oneway || Math.abs(o.osm - e.osm) > 1) continue; const d = Math.abs(o.dir.x * e.dir.x + o.dir.z * e.dir.z); if (d > 0.8 && (!best || o.n > best.n)) best = o; }
      if (best) { e.lov = best.lov; e.n = best.n; e.bus = best.bus; e.median = best.median; e.shoulder = best.shoulder; e.type = best.type; e.kind = best.kind; e.limit = Math.max(e.limit, best.limit); e.hw = e.median / 2 + e.n * LANE_W + e.shoulder; ch++; }
    }
    if (!ch) break;
  }
  for (const e of NE) { e.reg = reg; if (!e.a.inW) { e.a.inW = 1; W.nodes.push(e.a); } if (!e.b.inW) { e.b.inW = 1; W.nodes.push(e.b); } }
  const NN = W.nodes.slice(n0);
  W.nodes.forEach((nd, i) => (nd.idx = i));
  inheritTrunkNames(NE);
  const hts = assignHeightsOSM(NN, NE);
  for (const nd of NN) setupNode(nd);
  // 가까운 신호 교차로(분리 도로가 만나는 큰 교차로)는 같은 신호 주기를 씀
  const sg = new Map();
  for (const nd of NN) if (nd.signal) { const k = Math.floor(nd.x / 45) + ',' + Math.floor(nd.z / 45); if (!sg.has(k)) sg.set(k, []); sg.get(k).push(nd); }
  const done = new Set();
  for (const nd of NN) {
    if (!nd.signal || done.has(nd)) continue;
    const gx = Math.floor(nd.x / 45), gz = Math.floor(nd.z / 45);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const m of sg.get(gx + i + ',' + (gz + j)) || []) {
      if (done.has(m) || Math.hypot(m.x - nd.x, m.z - nd.z) > 60) continue;
      done.add(m); m.offset = nd.offset; m.dur = nd.dur; m.total = nd.total; m.refAng = nd.refAng;
    }
  }
  // 🚦 내가 만든 지도: 교차로마다 정한 신호 (켜기/끄기 · 초록/노랑/좌회전 시간 · 시작 지연)
  if (map.sig) for (const q of map.sig) {
    let b = null, bd = 49;
    for (const nd of NN) { const d = (nd.x - q[0]) ** 2 + (nd.z - q[1]) ** 2; if (d < bd) { bd = d; b = nd; } }
    if (!b) continue;
    if (!q[2]) { b.signal = false; continue; }
    if (b.edges.length < 3) continue;
    const g = Math.max(5, +q[3] || 20), y = Math.max(2, +q[4] || 3), l = Math.max(0, +q[5] || 0), g2 = Math.max(5, +q[6] || g), l2 = Math.max(0, +q[7] ?? l);
    b.signal = true; b.userSig = true;
    b.dur = [g, y, l, l ? y : 0, g2, y, l2, l2 ? y : 0];
    b.total = b.dur.reduce((a, c) => a + c, 0); b.offset = ((+q[8] || 0) % b.total + b.total) % b.total;
  }
  for (const e of NE) makeLinks(e);
  for (const nd of NN) { nd.ext.x = nd.ext.z = nd.r; }
  return { nodes: NN, edges: NE, ...hts };
}
// 분리 도로 간격: 일방통행 길(큰길)마다 같은 이름의 반대 방향 길까지 옆 거리(가운데 값)
function pairGaps(map, base) {
  const gaps = new Float32Array(map.ways.length);
  const segs = [], grid = new Map(), G = 60;
  const P = (i) => base[i];
  map.ways.forEach((w, wi) => {
    const [cls, fl, ia, ib, mid, ni] = w;
    if (!(fl & 8) || (fl & 4) || cls > 3 || ni < 0) return;
    const pts = [[P(ia).x, P(ia).z], ...mid, [P(ib).x, P(ib).z]];
    for (let k = 0; k < pts.length - 1; k++) {
      const a = pts[k], b = pts[k + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 4) continue;
      const sg = { wi, ni, ax: a[0], az: a[1], ux: (b[0] - a[0]) / L, uz: (b[1] - a[1]) / L, L };
      segs.push(sg);
      const key = Math.floor((a[0] + b[0]) / 2 / G) + ',' + Math.floor((a[1] + b[1]) / 2 / G);
      let arr = grid.get(key); if (!arr) grid.set(key, arr = []); arr.push(sg);
    }
  });
  const per = new Map();
  for (const sg of segs) {
    if (sg.L < 12) continue;
    const mx = sg.ax + sg.ux * sg.L / 2, mz = sg.az + sg.uz * sg.L / 2;
    const gx = Math.floor(mx / G), gz = Math.floor(mz / G);
    let best = 1e9;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const t of grid.get(gx + i + ',' + (gz + j)) || []) {
      if (t.ni !== sg.ni || t.wi === sg.wi) continue;
      if (t.ux * sg.ux + t.uz * sg.uz > -0.9) continue;
      const px = mx - t.ax, pz = mz - t.az, al = px * t.ux + pz * t.uz;
      if (al < -2 || al > t.L + 2) continue;
      const lat = Math.abs(px * t.uz - pz * t.ux);
      if (lat < best) best = lat;
    }
    if (best >= 7 && best <= 30) { let a = per.get(sg.wi); if (!a) per.set(sg.wi, a = []); a.push(best); }
  }
  for (const [wi, a] of per) { a.sort((p, q) => p - q); gaps[wi] = a[Math.floor(a.length / 2)]; }
  return gaps;
}
// 🏷️ 지도 자료에 이름이 없는 길: 예전엔 '로' · '길' · '대로' 한 글자짜리 이름이 그대로 화면에 나왔어요.
//  → 같은 방향으로 곧게 이어진 옆 조각의 이름을 물려받고 (여러 번 되풀이해 줄줄이), 끝까지 없으면 '큰길 · 도로 · 길'
const DN_GEN = new Set(['대로', '로', '길']);
function fillRoadNames(list) {
  const dirFrom = (e, nd) => { const o = e.a === nd ? e.b : e.a; return Math.atan2(o.x - nd.x, o.z - nd.z); };
  const turn = (p, q) => { let d = Math.abs(p - q) % (Math.PI * 2); if (d > Math.PI) d = Math.PI * 2 - d; return Math.abs(d - Math.PI); }; // 0 = 곧게 이어짐
  let todo = list.filter((e) => DN_GEN.has(e.name));
  for (const e of todo) e.unnamed = true;
  for (let pass = 0; pass < 12 && todo.length; pass++) {
    const next = [], got = [];
    for (const e of todo) {
      let best = null, bd = 0.6;
      for (const nd of [e.a, e.b]) { const d0 = dirFrom(e, nd); for (const c of nd.edges) { if (c === e || c.unnamed || !c.name || c.ramp || c.kind === 'alley' || c.kind === 'highway' || c.kind === 'ic') continue; const d = turn(d0, dirFrom(c, nd)); if (d < bd) { bd = d; best = c; } } }
      if (best) got.push([e, best.name]); else next.push(e);
    }
    if (!got.length) break;
    for (const [e, nm] of got) { e.name = nm; e.unnamed = false; }
    todo = next;
  }
  for (const e of todo) e.name = e.name === '대로' ? '큰길' : e.name === '로' ? '도로' : '길';
  return todo.length;
}
// 다른 지역(서울 등) 실제 지도를 도로망에 덧붙임
export function appendNetworkOSM(map, reg) {
  const r = ingestOSM(map, reg);
  fillRoadNames(r.edges);
  for (const e of r.edges) addEdgeToGrid(e);
  return r;
}
export function buildNetworkOSM(map) {
  const hts = ingestOSM(map, 'gwangju');
  W.noNameRoads = fillRoadNames(W.edges);
  W.mtnTunnels = hts.mtn; W.underpasses = hts.under; W.overpasses = hts.over;
  // 기준점(옛 지도 이름) → 가장 가까운 실제 교차로
  const pool = W.nodes.filter((nd) => nd.edges.length >= 3 && nd.edges.some((e) => e.osm <= 4 && e.kind === 'city' && !e.bridge && !e.tunnel) && !nd.edges.some((e) => e.kind === 'ic' || e.kind === 'highway'));
  const hwyPool = W.nodes.filter((nd) => nd.edges.some((e) => e.osm === 0));
  // 큰길 교차로를 우선 (작은 길일수록 거리 벌점)
  const PEN = [0, 0, 0, 25, 60, 140, 200];
  const rank = (nd) => { let m = 9; for (const e of nd.edges) if (e.osm < m) m = e.osm; return PEN[Math.min(6, m)] || 0; };
  const near = (list, x, z, pen) => { let b = null, bd = 1e18; for (const nd of list) { const d = Math.hypot(nd.x - x, nd.z - z) + (pen ? rank(nd) : 0); if (d < bd) { bd = d; b = nd; } } return b; };
  W.anchorNode = {};
  for (const k in A) {
    const p = toXZ(A[k][0], A[k][1]);
    W.anchorNode[k] = near(pool, p.x, p.z, true);
    if (hwyPool.length) W.anchorNode[k + '@hi'] = near(hwyPool, p.x, p.z);
  }
  W.osm = true;
  buildEdgeGrid();
  buildRail(map && map.railLine);
  return W;
}

// 이름 없는 자동차전용도로(분리 도로 한쪽)는 나란히 가는 이름 있는 도로 이름을 물려받음
function inheritTrunkNames(EDGES) {
  const C = 60, grid = new Map();
  for (const e of EDGES) {
    if (!(e.osm <= 1 && e.named)) continue;
    const k = Math.floor((e.a.x + e.b.x) / 2 / C) * 100003 + Math.floor((e.a.z + e.b.z) / 2 / C);
    let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(e);
  }
  const ways = new Map();
  for (const e of EDGES) if (e.osm <= 1 && !e.named && !e.ramp) { let a = ways.get(e.wr); if (!a) ways.set(e.wr, a = []); a.push(e); }
  for (const [r, es] of ways) {
    const votes = new Map();
    for (const e of es) {
      const mx = (e.a.x + e.b.x) / 2, mz = (e.a.z + e.b.z) / 2, gi = Math.floor(mx / C), gj = Math.floor(mz / C);
      let best = null, bd = 60;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of grid.get((gi + i) * 100003 + gj + j) || []) {
        if (Math.abs(Math.cos(o.heading - e.heading)) < 0.9) continue;
        const d = segDist(mx, mz, o.a.x, o.a.z, o.b.x, o.b.z);
        if (d < bd) { bd = d; best = o; }
      }
      if (best) votes.set(best.wr, (votes.get(best.wr) || 0) + e.len);
    }
    let src = null, bv = 0; for (const [w, v] of votes) if (v > bv) { bv = v; src = w; }
    if (!src || bv < 0.4 * es.reduce((a, e) => a + e.len, 0)) continue;
    for (const e of es) { e.name = e.road = src.name; e.kind = src.kind; e.limit = src.limit; e.type = src.type; e.a.roads.add(src.name); e.b.roads.add(src.name); }
  }
}

// ---------- 실제 지도 높이: 입체교차(다리)는 올리고, 지하차도는 내리고, 산 터널은 표시 ----------
// 오픈스트리트맵은 다리·터널 구간만 표시되고 접근로(성토·절토)는 평범한 도로라서,
// 다리/터널 묶음에서 높이를 정하고 양쪽 길로 경사(고속 5%, 일반 7%)를 따라 퍼뜨림.
function assignHeightsOSM(NODES, E) {
  const C = 50, grid = new Map();
  NODES.forEach((n, i) => (n.hi = i));
  const cellKey = (i, j) => i * 100003 + j;
  for (const e of E) {
    for (let i = Math.floor(Math.min(e.a.x, e.b.x) / C); i <= Math.floor(Math.max(e.a.x, e.b.x) / C); i++)
      for (let j = Math.floor(Math.min(e.a.z, e.b.z) / C); j <= Math.floor(Math.max(e.a.z, e.b.z) / C); j++) {
        const k = cellKey(i, j); let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(e);
      }
  }
  const crosses = (e, skip) => {
    for (let i = Math.floor(Math.min(e.a.x, e.b.x) / C); i <= Math.floor(Math.max(e.a.x, e.b.x) / C); i++)
      for (let j = Math.floor(Math.min(e.a.z, e.b.z) / C); j <= Math.floor(Math.max(e.a.z, e.b.z) / C); j++)
        for (const o of grid.get(cellKey(i, j)) || []) {
          if (o === e || skip(o)) continue;
          if (o.a === e.a || o.a === e.b || o.b === e.a || o.b === e.b) continue;
          if (segInter(e.a, e.b, o.a, o.b)) return o;
        }
    return null;
  };
  // 골목의 작은 다리·굴다리는 그냥 땅 높이로
  for (const e of E) if (e.osm >= 5) { e.bridge = false; e.tunnel = false; }
  const chains = (flag) => {
    const seen = new Set(), out = [];
    for (const e0 of E) {
      if (!e0[flag] || seen.has(e0)) continue;
      const ch = [e0]; seen.add(e0);
      for (let q = 0; q < ch.length; q++) for (const n of [ch[q].a, ch[q].b]) for (const o of n.edges) if (o[flag] && !seen.has(o)) { seen.add(o); ch.push(o); }
      out.push(ch);
    }
    return out;
  };
  const N = NODES.length, up = new Float32Array(N), dn = new Float32Array(N), inCh = new Uint8Array(N);
  const OUT = { mtn: [], under: [], over: [] };
  // 다리 묶음마다 층: 오픈스트리트맵 layer 값, 같은 층 다리끼리 엇갈리면 연결로(또는 짧은 쪽)를 한 층 위로
  const bch = chains('bridge');
  bch.forEach((ch, i) => { ch.lv = Math.max(1, Math.min(3, Math.max(...ch.map((e) => e.layer || 1)))); for (const e of ch) e.bch = i; });
  const chLen = (ch) => ch.reduce((a, e) => a + e.len, 0);
  for (let it = 0; it < 3; it++) {
    let changed = false;
    for (const ch of bch) for (const e of ch) {
      const o = crosses(e, (x) => !x.bridge || x.bch === e.bch || bch[x.bch].lv !== ch.lv);
      if (!o) continue;
      const other = bch[o.bch];
      const icA = ch.some((x) => x.kind === 'ic'), icB = other.some((x) => x.kind === 'ic');
      const up2 = icA !== icB ? (icA ? ch : other) : chLen(ch) <= chLen(other) ? ch : other;
      if (up2.lv < 3) { up2.lv++; changed = true; }
    }
    if (!changed) break;
  }
  for (const ch of bch) {
    let cross = null;
    for (const e of ch) { cross = crosses(e, (o) => o.bridge && bch[o.bch].lv >= ch.lv); if (cross) break; }
    if (!cross) continue;
    const H = ch.lv * (ch.some((e) => e.kind === 'highway' || e.kind === 'ic') ? HWY_Y + 0.3 : HWY_Y);
    for (const e of ch) for (const n of [e.a, e.b]) { up[n.hi] = Math.max(up[n.hi], H); inCh[n.hi] = 1; }
    OUT.over.push(ch);
  }
  for (const ch of chains('tunnel')) {
    let cross = null; for (const e of ch) { cross = crosses(e, (o) => o.tunnel); if (cross) break; }
    const len = ch.reduce((a, e) => a + e.len, 0);
    if (!cross) { if (len > 120) { OUT.mtn.push(ch); for (const e of ch) e.mtn = true; } continue; }
    for (const e of ch) for (const n of [e.a, e.b]) { dn[n.hi] = Math.max(dn[n.hi], 6.8); inCh[n.hi] = 1; }
    OUT.under.push(ch);
  }
  // 평면 교차로(시내 도로가 3갈래 이상 만나는 곳)는 땅 높이에 고정
  const free = new Uint8Array(N), pinned = (n) => !free[n.hi] && !inCh[n.hi] && n.edges.length >= 3 && n.edges.some((e) => e.kind === 'city' || e.kind === 'alley');
  const spread = (val) => {
    const hp = new MinHeap();
    for (let i = 0; i < N; i++) if (val[i] > 0) hp.push(-val[i], NODES[i]);
    while (hp.size) {
      const n = hp.pop(), v = -hp.topKey;
      if (v < val[n.hi] - 1e-6) continue;
      for (const e of n.edges) {
        const m = e.a === n ? e.b : e.a;
        if (pinned(m)) continue;
        const slope = e.kind === 'highway' || e.kind === 'ic' ? 0.05 : 0.07;
        const nv = v - slope * e.len;
        if (nv > val[m.hi] + 0.01) { val[m.hi] = nv; hp.push(-nv, m); }
      }
    }
  };
  // 그래도 12%보다 가파른 연결로가 남으면, 땅에 고정해 둔 그 교차로도 비탈 위에 얹고(내리고) 다시 이어요 (갑자기 솟는 길 없애기)
  const up0 = up.slice(), dn0 = dn.slice(), ban = new Uint8Array(N);
  const hy = (n) => { const u = up[n.hi], d = dn[n.hi]; return u >= d ? (u > 0.3 ? u : 0) : d > 0.3 ? -d : 0; };
  const lowAt = () => { // 위아래로 엇갈리는데 사이가 너무 좁은 자리
    const out = new Map();
    for (const e of E) { const ya = hy(e.a), yb = hy(e.b); if (!ya && !yb) continue;
      crosses(e, (o) => { if (o.a === e.a || o.a === e.b || o.b === e.a || o.b === e.b) return true; const X = segInter(e.a, e.b, o.a, o.b); if (!X) return true; const at = (q) => { const t = clamp(((X.x - q.a.x) * q.dir.x + (X.z - q.a.z) * q.dir.z) / q.len, 0, 1); return hy(q.a) + (hy(q.b) - hy(q.a)) * t; }; const h = Math.abs(at(e) - at(o)); if (h < 4.4) out.set(Math.min(e.a.hi, o.a.hi) + ':' + Math.max(e.a.hi, o.a.hi), [X.x, X.z, h]); return true; }); }
    return out;
  };
  let low0 = null, again = 0;
  for (let round = 0; ; round++) {
    if (round) { up.set(up0); dn.set(dn0); }
    spread(up); spread(dn);
    // 너무 가파른 진입로 펴기: 땅 높이에 고정된 교차로에서부터 8.5% 비탈로 갈 수 있는 높이까지만 (진짜로 엇갈리는 자리는 지나갈 높이를 지킴)
    {
      const need = new Float32Array(N), lim = new Float32Array(N).fill(1e9), hp = new MinHeap(), G = 0.085;
      for (const e of E) if ((e.bridge || e.tunnel) && inCh[e.a.hi]) {
        // 엇갈리는 자리(t: a에서 b까지 0~1)에서만 높이를 지키면 돼요 → 먼 쪽 끝은 그만큼 낮아도 됨
        const tn = !!e.tunnel, F0 = tn ? 6.8 : Math.min(up[e.a.hi], up[e.b.hi]), H0 = tn ? 5.2 : F0 < 8 ? 5.8 : F0, ts = [];
        crosses(e, (o) => { if (tn ? o.tunnel : false) return true; if (o === e || o.a === e.a || o.a === e.b || o.b === e.a || o.b === e.b) return true; const X = segInter(e.a, e.b, o.a, o.b); if (X) ts.push(clamp(((X.x - e.a.x) * e.dir.x + (X.z - e.a.z) * e.dir.z) / e.len, 0, 1)); return true; });
        if (!ts.length) continue; const w = Math.min(0.45, 9 / e.len), lo = Math.max(0, Math.min(...ts) - w), hi = Math.min(1, Math.max(...ts) + w);
        const far = (t) => (t > 0.95 ? 0 : Math.max(0, (H0 - F0 * t) / (1 - t))); // 가까운 쪽은 F0, 먼 쪽은 이만큼
        const A = lo > 1 - hi ? far(lo) : F0, Bq = lo > 1 - hi ? F0 : far(1 - hi);
        need[e.a.hi] = Math.max(need[e.a.hi], Math.min(A, F0 < 8 || tn ? 99 : F0)); need[e.b.hi] = Math.max(need[e.b.hi], Bq);
      }
      for (const n of NODES) if (pinned(n)) { lim[n.hi] = 0; hp.push(0, n); }
      while (hp.size) { const n = hp.pop(), v = hp.topKey; if (v > lim[n.hi] + 1e-6) continue; for (const e of n.edges) { const m = e.a === n ? e.b : e.a; if (!(up[m.hi] > 0 || dn[m.hi] > 0)) continue; const nv = v + G * e.len; if (nv < lim[m.hi] - 0.01 && nv < 30) { lim[m.hi] = nv; hp.push(nv, m); } } }
      // 높이를 지키는 자리에서 이어지는 길도 계단이 되지 않게 비탈로 이어 내려와요
      { const h2 = new MinHeap(); for (let i = 0; i < N; i++) if (need[i] > 0 && NODES[i]) h2.push(-need[i], NODES[i]); while (h2.size) { const n = h2.pop(), v = -h2.topKey; if (v < need[n.hi] - 1e-6) continue; for (const e of n.edges) { const m = e.a === n ? e.b : e.a; if (pinned(m) || !(up[m.hi] > 0 || dn[m.hi] > 0)) continue; const nv = v - G * e.len; if (nv > need[m.hi] + 0.01) { need[m.hi] = nv; h2.push(-nv, m); } } } }
      for (let i = 0; i < N; i++) { if (up[i] > 0) up[i] = Math.max(Math.min(up[i], lim[i]), Math.min(up[i], need[i])); if (dn[i] > 0) dn[i] = Math.max(Math.min(dn[i], lim[i]), Math.min(dn[i], need[i])); }
    }
    if (!round) low0 = lowAt();
    let more = false;
    for (const e of E) { const ya = hy(e.a), yb = hy(e.b); if (Math.abs(ya - yb) < 1.2 || Math.abs(ya - yb) / e.len < 0.12) continue; const n = Math.abs(ya) < Math.abs(yb) ? e.a : e.b; if (pinned(n) && !ban[n.hi] && round < 6 + again * 6) { free[n.hi] = 1; more = true; } }
    if (more) continue;
    // 그렇게 했더니 새로 부딪히는 다리 · 굴다리가 생기면, 그 둘레 교차로는 원래대로 땅에
    let bad = false;
    for (const [k, q] of lowAt()) { const w = low0.get(k); if (w && w[2] < q[2] + 0.3) continue; for (const n of NODES) if (free[n.hi] && Math.hypot(n.x - q[0], n.z - q[1]) < 260) { free[n.hi] = 0; ban[n.hi] = 1; bad = true; } }
    if (!bad || ++again > 3) break;
  }
  for (const n of NODES) { const u = up[n.hi], d = dn[n.hi]; n.y = u >= d ? (u > 0.3 ? u : 0) : (d > 0.3 ? -d : 0); }
  for (const e of E) {
    e.ya = e.a.y; e.yb = e.b.y;
    const mag = Math.max(Math.abs(e.ya), Math.abs(e.yb)), lo = Math.min(Math.abs(e.ya), Math.abs(e.yb));
    e.elevated = mag > 0.3;
    e.ramp = e.elevated && lo < 1.0;
    e.sunken = e.elevated && Math.min(e.ya, e.yb) < -0.3;
  }
  return OUT;
}

// ---------- 광주 → 서울 고속도로 (gjhwy.js 선형) ----------
// 상행선(서울 방향) 선형을 중심선으로 왕복 도로 하나로 만들고, 광주 쪽 호남고속도로 끝(지도 경계)에 이어 붙임
function refreshNodeLinks(n) {
  setupNode(n);
  for (const e of n.edges) {
    let ca = e.a.clear.get(e) || 0, cb = e.b.clear.get(e) || 0;
    if (ca + cb > e.len - 2) { const k = (e.len - 2) / (ca + cb); ca *= k; cb *= k; }
    e.ca = ca; e.cb = cb;
    for (const L of [e.fwd, e.bwd]) {
      if (!L) continue;
      const fwd = L === e.fwd;
      L.s0 = fwd ? ca : cb; L.s1 = e.len - (fwd ? cb : ca);
      L.stopS = L.to.signal ? L.s1 - 5.5 : L.s1 - 0.5;
      L.axis = groupOf(L.to, L.heading);
    }
  }
}
// 고속도로 끝을 그 지역(서울 · 대전 …) 지도의 고속도로 상행 시작 / 하행 끝에 이어 붙임 (지역을 불러온 뒤에 다시 불러도 됨)
export function joinCorridorEnd(C) {
  if (!C || C.joined) return false;
  const nE = C.nodes[C.nodes.length - 1], reg = C.endRegion;
  const linkOne = (a, b, like) => {
    const r = { name: like.name, n: like.n, median: like.median, limit: like.limit, kind: 'highway', shoulder: like.shoulder, type: like.type, bus: false };
    const e = makeEdge(a, b, r); e.oneway = true; e.osm = 0; e.corr = true; e.cs = -1; e.layer = 0;
    makeLinks(e); refreshNodeLinks(a); refreshNodeLinks(b); addEdgeToGrid(e);
    return e;
  };
  let ns = null, ss = null, dA = 500, dB = 500;
  for (const L of W.links) {
    const e = L.edge;
    if (e.corr || e.reg !== reg || e.kind !== 'highway' || !e.oneway) continue;
    const noIn = !L.from.inc.some((o) => o.edge.kind === 'highway' && Math.abs(o.heading - L.heading) < 0.6);
    const fwdOk = L.dir.x * (L.from.x - nE.x) + L.dir.z * (L.from.z - nE.z) > 0;
    if (noIn && fwdOk) { const d = Math.hypot(L.from.x - nE.x, L.from.z - nE.z); if (d < dA) { dA = d; ns = L; } }
    const noOut = !L.to.out.some((o) => o.edge.kind === 'highway' && Math.abs(o.heading - L.heading) < 0.6);
    const backOk = L.dir.x * (nE.x - L.to.x) + L.dir.z * (nE.z - L.to.z) > 0;
    if (noOut && backOk) { const d = Math.hypot(L.to.x - nE.x, L.to.z - nE.z); if (d < dB) { dB = d; ss = L; } }
  }
  // 고속도로 이음점에는 신호등 없음
  nE.noSignal = true; if (ns) ns.from.noSignal = true; if (ss) ss.to.noSignal = true;
  if (ns) linkOne(nE, ns.from, ns.edge);
  if (ss) linkOne(ss.to, nE, ss.edge);
  refreshNodeLinks(nE);
  if (ns) refreshNodeLinks(ns.from);
  if (ss) refreshNodeLinks(ss.to);
  if ((!ns && !ss) || C.H.cityJoin) {
    // 도시 쪽에 고속도로 끝이 없을 때(부산 사상 등) 또는 끝이 시내로 안 이어질 때(대구 성서): 가까운 큰길 교차점에 왕복 도로로 이음
    let best = null, bd = 700, like = null; const hw = !!(ns || ss);
    for (const e of W.edges) {
      if (e.corr || e.reg !== reg || e.n < 2 || (hw && e.kind === 'highway')) continue;
      for (const n of [e.a, e.b]) { const d = Math.hypot(n.x - nE.x, n.z - nE.z); if (d < bd) { bd = d; best = n; like = e; } }
    }
    if (best) {
      const r = { name: C.H.segs[C.H.segs.length - 1][2], n: 2, median: 1.2, limit: 60, kind: like.kind, shoulder: like.shoulder, type: like.type, bus: false };
      const e = makeEdge(nE, best, r); e.oneway = false; e.osm = 0; e.corr = true; e.cs = -1; e.layer = 0;
      makeLinks(e); refreshNodeLinks(nE); refreshNodeLinks(best); addEdgeToGrid(e);
      C.joined = true; C.cityJ = Math.round(bd); if (!hw) { C.seoulN = C.seoulS = Math.round(bd); return true; }
    }
  }
  C.joined = !!(ns || ss);
  C.seoulN = ns ? Math.round(dA) : false; C.seoulS = ss ? Math.round(dB) : false;
  return C.joined;
}

export function addCorridorNetwork(H, opts = {}) {
  const pts = H.pts, nodes = pts.map(([x, z]) => mkNode(x, z, 0));
  // 시작점이 광주 지도의 호남고속도로 끝 교차점과 같으면 그 점을 그대로 씀
  { let best = null, bd = 3; for (const n of W.nodes) { const d = Math.hypot(n.x - pts[0][0], n.z - pts[0][1]); if (d < bd) { bd = d; best = n; } } if (best) nodes[0] = best; }
  const segOf = (s) => H.segs.find((g) => s >= g[0] && s < g[1]) || H.segs[H.segs.length - 1];
  const rC = new Map();
  const edges = [];
  let s = 0;
  for (let i = 0; i < nodes.length - 1; i++) {
    const a = nodes[i], b = nodes[i + 1], L = Math.hypot(b.x - a.x, b.z - a.z);
    if (L < 0.5) { nodes[i + 1] = a; continue; }
    const g = segOf(s + L / 2);
    let r = rC.get(g[2]);
    if (!r) { r = { name: g[2], n: g[3], median: 2.4, limit: g[4], kind: 'highway', shoulder: 2.8, type: `고속도로 (왕복 ${g[3] * 2}차로)`, bus: false }; rC.set(g[2], r); }
    const e = makeEdge(a, b, r);
    e.corr = true; e.cs = s; e.osm = 0; e.oneway = false; e.layer = 0;
    e.mtn = H.tunnels.some(([t0, t1]) => s + L / 2 >= t0 && s + L / 2 <= t1); e.tunnel = e.mtn;
    edges.push(e); s += L;
  }
  for (const n of nodes) { if (!n.edges.length || n.inW) continue; n.inW = 1; n.idx = W.nodes.length; W.nodes.push(n); setupNode(n); }
  if (nodes[0].inW) refreshNodeLinks(nodes[0]);
  for (const e of edges) makeLinks(e);
  // 광주 쪽 연결: 호남고속도로 상행(북쪽) 막다른 끝 → 시작점, 시작점 → 하행 시작
  const n0 = nodes[0];
  if (opts.branch) n0.noSignal = true;
  // 지도 경계에서 잘린 호남고속도로 상행 끝 / 하행 시작 (가장 가까운 끝점)
  let nb = null, sb = null, dN = 3000, dS = 3000;
  for (const L of W.links) {
    const e = L.edge;
    if (e.corr || e.osm !== 0 || e.kind !== 'highway' || !e.oneway) continue;
    const dirOk = L.dir.x * (n0.x - L.to.x) + L.dir.z * (n0.z - L.to.z) > 0;   // 진행 방향 앞쪽에 시작점
    const noOn = !L.to.out.some((o) => o.edge.kind === 'highway' && Math.abs(o.heading - L.heading) < 0.6);
    if (dirOk && noOn) { const d = Math.hypot(L.to.x - n0.x, L.to.z - n0.z); if (d < dN) { dN = d; nb = L; } }
    const back = L.dir.x * (L.from.x - n0.x) + L.dir.z * (L.from.z - n0.z) > 0;  // 시작점에서 나오는 방향 (시작점 → 링크 시작 → 앞으로)
    const noIn = !L.from.inc.some((o) => o.edge.kind === 'highway' && Math.abs(o.heading - L.heading) < 0.6);
    if (back && noIn) { const d = Math.hypot(L.from.x - n0.x, L.from.z - n0.z); if (d < dS) { dS = d; sb = L; } }
  }
  const linkOne = (a, b, like) => {
    const r = { name: like.name, n: like.n, median: like.median, limit: like.limit, kind: 'highway', shoulder: like.shoulder, type: like.type, bus: false };
    const e = makeEdge(a, b, r); e.oneway = true; e.osm = 0; e.corr = true; e.cs = -1; e.layer = 0;
    makeLinks(e); refreshNodeLinks(a); refreshNodeLinks(b); addEdgeToGrid(e);
    return e;
  };
  if (opts.branch || n0.out.some((L) => !L.edge.corr)) { nb = sb = null; } // 이미 도로망 점에서 시작 → 따로 이을 필요 없음
  if (nb && sb && nb.to === sb.from) {
    // 상행 끝과 하행 시작이 한 점(지도 경계에서 돌아 나가던 곳) → 왕복 도로 하나로 이음
    const r = { name: '호남고속도로', n: 2, median: 2.4, limit: 100, kind: 'highway', shoulder: 2.8, type: '고속도로 (왕복 4차로)', bus: false };
    const e = makeEdge(nb.to, n0, r); e.oneway = false; e.osm = 0; e.corr = true; e.cs = -1; e.layer = 0;
    makeLinks(e); refreshNodeLinks(nb.to); addEdgeToGrid(e);
  } else {
    n0.noSignal = true;
    if (nb) linkOne(nb.to, n0, nb.edge);
    if (sb) linkOne(n0, sb.from, sb.edge);
  }
  refreshNodeLinks(n0);
  for (const e of edges) addEdgeToGrid(e);
  const C = { H, nodes, edges, len: s, joinedN: nb ? Math.round(dN) : false, joinedS: sb ? Math.round(dS) : false };
  if (!opts.branch && !opts.side) W.corridor = C;
  (W.corridors || (W.corridors = [])).push(C);
  if (opts.endRegion) { C.endRegion = opts.endRegion; joinCorridorEnd(C); }
  return C;
  return W.corridor;
}

// ---------- 노드 ----------
let NID = 0;
function mkNode(x, z, y = 0, anchor = null) {
  return { id: NID++, x, z, y, anchor, edges: [], out: [], inc: [], ext: { x: 4, z: 4 }, r: 4, signal: false, dur: null, total: 1, offset: 0, rep: null, roads: new Set() };
}
const find = (n) => { while (n.rep) n = n.rep; return n; };
function union(a, b) { a = find(a); b = find(b); if (a === b) return a; if (b.anchor && !a.anchor) [a, b] = [b, a]; b.rep = a; return a; }

// ---------- 도로망 생성 ----------
export function buildNetwork(extraRoads = []) {
  const anchorNode = {};
  const getAnchor = (name, y) => {
    const key = name + (y ? '@hi' : '');
    if (!anchorNode[key]) { const p = toXZ(...P(name)); anchorNode[key] = mkNode(p.x, p.z, y, name); }
    return anchorNode[key];
  };
  const roads = [];
  for (const r0 of [...ROADS, ...genAlleys(), ...extraRoads]) {
    const T = ROAD_TYPES[r0.t];
    const y = T.elevated ? HWY_Y : 0;
    let pts = r0.path.map((p) => (typeof p === 'string' ? getAnchor(p, y) : (() => { const q = toXZ(p[0], p[1]); return mkNode(q.x, q.z, y); })()));
    if (T.curvy) {
      const sm = catmull(pts, 22);
      const out = [];
      for (const q of sm) out.push(pts.includes(q) ? q : mkNode(q.x, q.z, y));
      pts = out;
    }
    roads.push({ ...T, name: r0.name, t: r0.t, nodes: pts, level: T.elevated ? 'hi' : 'lo', gen: !!r0.gen });
  }
  // 1) 끝점 T자 연결: 다른 도로 선분 위로 끝점을 붙임
  const segsOf = () => {
    const segs = [];
    roads.forEach((r, ri) => { for (let k = 0; k < r.nodes.length - 1; k++) segs.push({ r, ri, k, a: r.nodes[k], b: r.nodes[k + 1], ins: [] }); });
    return segs;
  };
  let segs = segsOf();
  const SNAP = 26;
  for (const r of roads) {
    for (const endI of [0, r.nodes.length - 1]) {
      const n = find(r.nodes[endI]);
      // 다른 도로가 이미 같은 기준점을 쓰면 그대로
      if (n.anchor && roads.some((o) => o !== r && o.level === r.level && o.nodes.some((m) => find(m) === n))) continue;
      let best = null, bd = SNAP;
      for (const s of segs) {
        if (s.r === r || s.r.level !== r.level) continue;
        const a = find(s.a), b = find(s.b);
        const d = segDist(n.x, n.z, a.x, a.z, b.x, b.z);
        if (d < bd) { bd = d; best = s; }
      }
      if (!best) continue;
      const a = find(best.a), b = find(best.b);
      const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz;
      const t = clamp(((n.x - a.x) * dx + (n.z - a.z) * dz) / l2, 0, 1);
      const px = a.x + dx * t, pz = a.z + dz * t;
      if (Math.hypot(px - a.x, pz - a.z) < 10) union(a, n);
      else if (Math.hypot(px - b.x, pz - b.z) < 10) union(b, n);
      else { n.x = px; n.z = pz; best.ins.push({ t, n }); }
    }
  }
  for (const s of segs) applyIns(s);
  // 2) 교차점
  segs = segsOf();
  const CELL = 260, grid = new Map();
  segs.forEach((s, i) => {
    const a = find(s.a), b = find(s.b);
    for (let gx = Math.floor(Math.min(a.x, b.x) / CELL); gx <= Math.floor(Math.max(a.x, b.x) / CELL); gx++)
      for (let gz = Math.floor(Math.min(a.z, b.z) / CELL); gz <= Math.floor(Math.max(a.z, b.z) / CELL); gz++) {
        const k = gx + ',' + gz; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i);
      }
  });
  const seen = new Set();
  for (const list of grid.values()) {
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const s1 = segs[list[i]], s2 = segs[list[j]];
      if (s1.r.level !== s2.r.level) continue;
      if (s1.r === s2.r && Math.abs(s1.k - s2.k) <= 1) continue;
      const key = Math.min(list[i], list[j]) + ':' + Math.max(list[i], list[j]);
      if (seen.has(key)) continue; seen.add(key);
      const a = find(s1.a), b = find(s1.b), c = find(s2.a), d = find(s2.b);
      if (a === c || a === d || b === c || b === d) continue;
      const X = segInter(a, b, c, d);
      if (!X) continue;
      const near = (n) => Math.hypot(n.x - X.x, n.z - X.z) < 9;
      let n = [a, b, c, d].find(near);
      if (!n) n = mkNode(X.x, X.z, a.y);
      if (n !== a && n !== b) s1.ins.push({ t: X.t, n });
      if (n !== c && n !== d) s2.ins.push({ t: X.u, n });
    }
  }
  for (const s of segs) applyIns(s);
  function applyIns(s) {
    if (!s.ins.length) return;
    s.ins.sort((p, q) => p.t - q.t);
    const r = s.r, idx = r.nodes.indexOf(s.b, s.k);
    const at = idx >= 0 ? idx : s.k + 1;
    r.nodes.splice(at, 0, ...s.ins.map((x) => x.n));
    s.ins = [];
  }
  // 3) 가까운 노드 합치기
  const all = new Set();
  for (const r of roads) for (const n of r.nodes) all.add(find(n));
  const arr = [...all];
  const g2 = new Map();
  for (const n of arr) { const k = Math.floor(n.x / 12) + ',' + Math.floor(n.z / 12) + ',' + (n.y > 1 ? 1 : 0); if (!g2.has(k)) g2.set(k, []); g2.get(k).push(n); }
  for (const n of arr) {
    const gx = Math.floor(n.x / 12), gz = Math.floor(n.z / 12), lv = n.y > 1 ? 1 : 0;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const m of g2.get(gx + i + ',' + (gz + j) + ',' + lv) || []) {
      if (m === n || find(m) === find(n)) continue;
      if (Math.hypot(m.x - n.x, m.z - n.z) < 7) union(n, m);
    }
  }
  // 4) 엣지
  const edgeKey = new Set();
  for (const r of roads) {
    const ns = [];
    for (const n of r.nodes) { const f = find(n); if (ns[ns.length - 1] !== f) ns.push(f); }
    r.nodes = ns;
    for (let k = 0; k < ns.length - 1; k++) {
      const a = ns[k], b = ns[k + 1];
      if (a === b || Math.hypot(a.x - b.x, a.z - b.z) < 1.5) continue;
      const key = Math.min(a.id, b.id) + '-' + Math.max(a.id, b.id);
      if (edgeKey.has(key)) continue; edgeKey.add(key);
      makeEdge(a, b, r);
    }
  }
  // 나들목 연결로
  for (const [hi, lo] of RAMPS) {
    const a = anchorNode[hi + '@hi'], b = anchorNode[lo];
    if (!a || !b) continue;
    makeEdge(find(b), find(a), { ...ROAD_TYPES.ramp, name: `${hi.replace(/JC|IC/, '')} 나들목`, t: 'ramp' });
  }
  W.anchorNode = {};
  for (const k in anchorNode) W.anchorNode[k] = find(anchorNode[k]);
  // 5) 노드 정리
  for (const e of W.edges) { if (!W.nodes.includes(e.a)) W.nodes.push(e.a); if (!W.nodes.includes(e.b)) W.nodes.push(e.b); }
  W.nodes.forEach((n, i) => (n.idx = i));
  for (const n of W.nodes) setupNode(n);
  for (const e of W.edges) makeLinks(e);
  for (const n of W.nodes) { n.ext.x = n.ext.z = n.r; }
  buildEdgeGrid();
  buildRail();
  return W;
}

// 골목 격자 생성 (다각형 안을 두 방향 평행선으로 채움)
function genAlleys() {
  const out = [];
  for (const al of ALLEYS) {
    const poly = al.poly.map((p) => toXZ(p[0], p[1]));
    const a = toXZ(...P(al.along[0])), b = toXZ(...P(al.along[1]));
    const ang = Math.atan2(b.x - a.x, b.z - a.z);
    let k = 1;
    for (const th of [ang, ang + Math.PI / 2]) {
      const d = { x: Math.sin(th), z: Math.cos(th) }, nrm = { x: -d.z, z: d.x };
      const offs = poly.map((p) => p.x * nrm.x + p.z * nrm.z);
      const lo = Math.min(...offs), hi = Math.max(...offs);
      for (let o = lo + al.spacing * 0.6; o < hi - al.spacing * 0.4; o += al.spacing) {
        // 직선 o 와 다각형 교차
        const ts = [];
        for (let i = 0; i < poly.length; i++) {
          const p1 = poly[i], p2 = poly[(i + 1) % poly.length];
          const f1 = p1.x * nrm.x + p1.z * nrm.z - o, f2 = p2.x * nrm.x + p2.z * nrm.z - o;
          if ((f1 < 0) === (f2 < 0)) continue;
          const t = f1 / (f1 - f2);
          const q = { x: p1.x + (p2.x - p1.x) * t, z: p1.z + (p2.z - p1.z) * t };
          ts.push(q.x * d.x + q.z * d.z);
        }
        if (ts.length < 2) continue;
        const t0 = Math.min(...ts), t1 = Math.max(...ts);
        if (t1 - t0 < 40) continue;
        const pt = (t) => { const x = nrm.x * o + d.x * t, z = nrm.z * o + d.z * t; const ll = toLLlocal(x, z); return [ll.lat, ll.lon]; };
        out.push({ name: `${al.prefix}${k}길`, t: 'alley', path: [pt(t0), pt(t1)], gen: true });
        k++;
      }
    }
  }
  return out;
}
function toLLlocal(x, z) { return toLL(x, z); }

// 🧩 끊긴 길 잇기: 지도 자료에서 빠진 짧은 조각 때문에 큰길 · 고속도로가 뚝 끊기는 곳을
// 앞쪽(같은 방향)에 있는 같은 길 / 이어질 길과 이어 줘요. 다리 쪽과 이으면 다리로 같이 올라가요.
function healGaps(NE) {
  const nodes = new Set(); for (const e of NE) { nodes.add(e.a); nodes.add(e.b); }
  const big = (e) => e.kind !== 'alley' && e.kind !== 'service';
  const all = [...nodes].filter((m) => m.edges.some(big));
  const G = new Map(), C = 120, key = (x, z) => Math.floor(x / C) + ',' + Math.floor(z / C);
  for (const m of all) { const k = key(m.x, m.z); if (!G.has(k)) G.set(k, []); G.get(k).push(m); }
  const near = (x, z, R) => { const out = [], r = Math.ceil(R / C), cx = Math.floor(x / C), cz = Math.floor(z / C); for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { const L = G.get((cx + i) + ',' + (cz + j)); if (L) out.push(...L); } return out; };
  let healed = 0;
  for (const n of all) {
    if (n.edges.length !== 1) continue;
    const e = n.edges[0], hw = e.kind === 'highway' || e.kind === 'ic';
    if (!hw && !(e.kind === 'city' && e.osm <= 3)) continue;
    const o = e.a === n ? e.b : e.a; let dx = n.x - o.x, dz = n.z - o.z; const L0 = Math.hypot(dx, dz) || 1; dx /= L0; dz /= L0;
    const R = hw ? 260 : 70;
    let best = null;
    for (const pass of hw ? [0.85, 0.3] : [0.85]) {
      for (const m of near(n.x, n.z, R)) {
        if (m === n || m === o || m.edges.some((f) => f.a === n || f.b === n)) continue;
        const vx = m.x - n.x, vz = m.z - n.z, d = Math.hypot(vx, vz); if (d < 1 || d > (pass < 0.5 ? 120 : R)) continue;
        const c = (vx * dx + vz * dz) / d; if (c < pass) continue;
        const same = m.edges.some((f) => f.name === e.name), hwM = m.edges.some((f) => f.kind === 'highway' || f.kind === 'ic');
        if (e.kind === 'ic' ? !m.edges.some((f) => f.kind !== 'alley' || f.osm <= 4) : hw ? !(same || hwM) : !(same || m.edges.length === 1)) continue; // 나들목은 시내 길로 내려가도 됨
        if (!hw && m.edges.some((f) => f.kind === 'highway')) continue; // 시내 길을 고속도로에 바로 붙이지 않음
        const sc = d * (2 - c) + (m.edges.length === 1 ? 0 : 25) + (same ? 0 : 50);
        if (!best || sc < best.sc) best = { m, sc };
      }
      if (best) break;
    }
    if (!best) continue;
    const m = best.m, r = e.wr || {}, toM = !e.oneway || e.b === n; // 일방통행은 흐르는 방향대로
    const br = m.edges.some((f) => f.bridge) && !e.tunnel;
    const ne = toM ? makeEdge(n, m, { ...r, name: e.name, kind: e.kind, n: e.n, median: e.median, limit: e.limit, shoulder: e.shoulder, type: e.type, bus: e.bus })
      : makeEdge(m, n, { ...r, name: e.name, kind: e.kind, n: e.n, median: e.median, limit: e.limit, shoulder: e.shoulder, type: e.type, bus: e.bus });
    ne.oneway = e.oneway; ne.bridge = br || e.bridge; ne.tunnel = e.tunnel; ne.osm = e.osm; ne.gap = e.gap || 0; ne.layer = e.layer; ne.wr = e.wr; ne.named = e.named; ne.healed = true;
    healed++;
  }
  if (healed) console.info('끊긴 길 이음', healed);
}

function makeEdge(a, b, r) {
  const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
  const e = {
    id: W.edges.length, a, b, road: r.name, name: r.name, kind: r.kind, n: r.n, median: r.median, bus: !!r.bus, limit: r.limit, type: r.type || '',
    shoulder: r.shoulder ?? 0.6, dashedCenter: !!r.dashedCenter, elevated: !!r.elevated, ramp: !!r.ramp, t: r.t, gen: !!r.gen,
    dir: { x: dx / len, z: dz / len }, len, heading: Math.atan2(dx, dz), ya: a.y, yb: b.y,
  };
  e.hw = e.median / 2 + e.n * LANE_W + e.shoulder;
  e.axis = Math.abs(e.dir.z) >= Math.abs(e.dir.x) ? 'z' : 'x';
  W.edges.push(e); a.edges.push(e); b.edges.push(e);
  a.roads.add(r.name); b.roads.add(r.name);
  return e;
}

// 노드: 교차 각도에 따라 각 도로가 시작되는 거리(여유 거리) 계산, 신호 여부
function setupNode(n) {
  const items = n.edges.map((e) => {
    const out = e.a === n ? e.dir : { x: -e.dir.x, z: -e.dir.z };
    return { e, out, ang: Math.atan2(out.x, out.z) };
  }).sort((p, q) => p.ang - q.ang);
  n.items = items;
  n.clear = new Map();
  const deg = items.length;
  for (let i = 0; i < deg; i++) {
    const it = items[i];
    let c = 0;
    if (deg >= 2) {
      for (const j of [(i + 1) % deg, (i - 1 + deg) % deg]) {
        if (j === i) continue;
        const o = items[j];
        const cos = it.out.x * o.out.x + it.out.z * o.out.z;
        const th = Math.acos(clamp(cos, -1, 1));
        const sin = Math.sin(th);
        if (sin < 0.12) { c = Math.max(c, cos > 0 ? Math.max(it.e.hw, o.e.hw) * 3 : 0.5); continue; }
        c = Math.max(c, (o.e.hw + it.e.hw * Math.max(cos, -0.95)) / sin);
      }
    }
    if (deg >= 3) c = Math.max(c, Math.max(...items.filter((x) => x !== it).map((x) => x.e.hw)) * 0.6);
    n.clear.set(it.e, clamp(c, deg >= 3 ? 4 : 0.3, 48));
  }
  n.r = Math.max(4, ...[...n.clear.values()], ...n.edges.map((e) => e.hw));
  const main = n.edges.filter((e) => e.kind !== 'alley' && e.kind !== 'ic');
  n.signal = n.y < 1 && deg >= 3 && main.length >= 3 && !n.noSignal && !n.edges.some((e) => e.osm === 0 || e.kind === 'highway');
  n.dur = [20, 3, 8, 3, 20, 3, 8, 3];
  if (main.some((e) => e.n >= 4)) n.dur = [26, 3, 9, 3, 18, 3, 7, 3];
  else if (main.length >= 3 && main.every((e) => e.n <= 1)) n.dur = [22, 3, 0, 0, 22, 3, 0, 0]; // 한 차로끼리 만나는 작은 교차로: 좌회전 신호 없이 직진 신호에 비보호 좌회전 (한 줄로 선 차들이 좌회전 차 뒤에서 한참 막히지 않게)
  n.total = n.dur.reduce((a, b) => a + b, 0);
  n.offset = R() * n.total;
  // 신호 그룹: 기준 도로와 비슷한 방향이면 'z', 아니면 'x'
  const ref = (main[0] || n.edges[0]);
  n.refAng = ref ? ref.heading : 0;
}
const groupOf = (n, heading) => {
  let d = Math.abs(((heading - n.refAng) % Math.PI + Math.PI) % Math.PI);
  if (d > Math.PI / 2) d = Math.PI - d;
  return d < Math.PI / 4 ? 'z' : 'x';
};

function makeLinks(e) {
  // 짧은 구간: 두 교차로 여유 거리가 겹치면 줄임
  let ca = e.a.clear.get(e) || 0, cb = e.b.clear.get(e) || 0;
  if (ca + cb > e.len - 2) { const k = (e.len - 2) / (ca + cb); ca *= k; cb *= k; }
  e.ca = ca; e.cb = cb;
  const pair = [];
  for (const [from, to, fwd] of (e.oneway ? [[e.a, e.b, true]] : [[e.a, e.b, true], [e.b, e.a, false]])) {
    const dx = fwd ? e.dir.x : -e.dir.x, dz = fwd ? e.dir.z : -e.dir.z;
    const L = {
      id: W.links.length, edge: e, from, to, dir: { x: dx, z: dz }, right: { x: -dz, z: dx },
      len: e.len, n: e.n, median: e.median, limit: e.limit, bus: e.bus, cbus: !!e.cbus,
      heading: Math.atan2(dx, dz), stop: null, y0: from.y, y1: to.y,
    };
    L.axis = groupOf(to, L.heading);
    L.s0 = fwd ? ca : cb;
    L.s1 = e.len - (fwd ? cb : ca);
    L.stopS = to.signal ? L.s1 - 5.5 : L.s1 - 0.5;
    W.links.push(L); from.out.push(L); to.inc.push(L); pair.push(L);
  }
  e.fwd = pair[0]; e.bwd = pair[1] || null;
  if (pair[1]) { pair[0].rev = pair[1]; pair[1].rev = pair[0]; }
}
export const linkY = (L, s) => L.y0 + ((L.y1 - L.y0) * clamp(s, 0, L.len)) / L.len;
export const edgeY = (e, s) => e.ya + ((e.yb - e.ya) * clamp(s, 0, e.len)) / e.len;

// ---------- 링크 위치 ----------
export const laneOff = (L, lane) => L.median / 2 + LANE_W * (lane + 0.5);
// 고가 연결로(램프)가 아직 낮게 떠 있거나 지하차도 입구가 파여 있어서 못 지나가는 차로 표시: 그 아래 · 옆 차로는 비켜서 다녀요 (L.lo ~ L.hi 만 쓸 수 있음)
export function markCovered() {
  const G = new Map(), kk = (x, z) => Math.floor(x / 40) + ',' + Math.floor(z / 40); let n = 0;
  for (const e of W.edges) { if (!(e.ramp || e.elevated) || Math.min(e.ya ?? 9, e.yb ?? 9) > 4.6 || Math.max(Math.abs(e.ya ?? 0), Math.abs(e.yb ?? 0)) < 0.6) continue; const m = Math.ceil(e.len / 20); for (let i = 0; i <= m; i++) { const k = kk(e.a.x + (e.dir.x * e.len * i) / m, e.a.z + (e.dir.z * e.len * i) / m); if (!G.has(k)) G.set(k, new Set()); G.get(k).add(e); } }
  if (G.size) for (const L of W.links) {
    const E = L.edge; if (L.n < 2 || E.ramp || E.elevated || E.sunken || E.kind === 'highway') continue; const cov = [];
    for (let s = L.s0 + 1; s < L.s1; s += 4) for (let k = 0; k < L.n; k++) {
      if (cov[k]) continue; const p = lanePos(L, k, s), g = G.get(kk(p.x, p.z)); if (!g) continue;
      for (const e of g) { const dx = p.x - e.a.x, dz = p.z - e.a.z, t = dx * e.dir.x + dz * e.dir.z; if (t < 0 || t > e.len || Math.abs(e.dir.x * L.dir.x + e.dir.z * L.dir.z) < 0.85 || Math.abs(dz * e.dir.x - dx * e.dir.z) > e.hw + 1.1) continue; const y = e.ya + ((e.yb - e.ya) * t) / e.len; if ((y > 0.4 && y < 4.6) || (y < -0.4 && y > -4.4)) { cov[k] = true; break; } }
    }
    if (!cov.some(Boolean)) continue; let best = null; // 이어진 빈 차로 중 가장 넓은 쪽
    for (let a = 0; a < L.n; a++) { if (cov[a]) continue; let b = a; while (b + 1 < L.n && !cov[b + 1]) b++; if (!best || b - a >= best[1] - best[0]) best = [a, b]; a = b; }
    if (best) { L.lo = best[0]; L.hi = best[1]; n++; }
  }
  // 거꾸로: 땅에서 막 올라가기 시작하는 넓은 연결로의 차로 중, 나란히 붙은 땅길(골목 · 시내 길) 가운데 선이 더 가까운 차로는 차가 '땅에 있다'고 읽혀서
  //  연결로를 못 타고 그 밑으로 들어가요 (16번이 임방울대로 연결로 넷째 차로로 들어섰다가 고가 밑 교각을 시속 45km로 받았어요) → 그 차로는 안 써요
  for (const L of W.links) {
    const E = L.edge; if (L.n < 2 || !E.ramp || L.hi !== undefined || Math.min(Math.abs(L.y0 ?? 0), Math.abs(L.y1 ?? 0)) > 0.6) continue;
    const near = W.edges.filter((f) => !(f.elevated || f.ramp || f.sunken) && (f.kind === 'city' || f.kind === 'alley') && Math.abs(f.a.x - L.from.x) < L.len + f.len + 20 && Math.abs(f.a.z - L.from.z) < L.len + f.len + 20 && Math.abs(f.dir.x * L.dir.x + f.dir.z * L.dir.z) > 0.8);
    if (!near.length) continue; const cov = [];
    for (let s = L.s0 + 1; s < L.s1; s += 4) { if (Math.abs(linkY(L, s)) > 1.3) continue;
      for (let k = 0; k < L.n; k++) { if (cov[k]) continue; const p = lanePos(L, k, s), latR = Math.abs((p.x - E.a.x) * -E.dir.z + (p.z - E.a.z) * E.dir.x);
        for (const f of near) { const t = (p.x - f.a.x) * f.dir.x + (p.z - f.a.z) * f.dir.z; if (t < 0 || t > f.len) continue; const lat = Math.abs((p.x - f.a.x) * -f.dir.z + (p.z - f.a.z) * f.dir.x); if (lat < f.hw + 0.9 && lat < latR + 0.9) { cov[k] = true; break; } } } }
    if (!cov.some(Boolean)) continue; let best = null;
    for (let a = 0; a < L.n; a++) { if (cov[a]) continue; let b = a; while (b + 1 < L.n && !cov[b + 1]) b++; if (!best || b - a >= best[1] - best[0]) best = [a, b]; a = b; }
    if (best) { L.lo = best[0]; L.hi = best[1]; n++; }
  }
  return n;
}
// 곧장 이어지는 길에서 차로 수가 바뀔 때 어느 차로로 이어지는지 (모든 차가 같은 규칙 → 두 차가 한 차로로 겹쳐 들어오지 않게)
export function laneMap(L, N, k) {
  if (L.n === N.n) return Math.min(k, N.n - 1);
  if (L.median < 0 && N.median < 0) { const d = (N.n - L.n) / 2; return clamp(k + (d > 0 ? Math.ceil(d) : Math.floor(d)), 0, N.n - 1); } // 일방 길: 오른쪽을 맞춰 이어져요
  const p = lanePos(L, k, L.len, {}); return clamp(Math.round(((p.x - N.from.x) * N.right.x + (p.z - N.from.z) * N.right.z - N.median / 2) / LANE_W - 0.5), 0, N.n - 1);
}
export const okLane = (L, k) => (L.hi === undefined ? k : clamp(k, L.lo, L.hi));
export function lanePos(L, lane, s, out = {}) {
  const o = laneOff(L, lane);
  out.x = L.from.x + L.dir.x * s + L.right.x * o;
  out.z = L.from.z + L.dir.z * s + L.right.z * o;
  return out;
}
export function nodeAt(x, z) {
  let best = null, bd = 1e9;
  for (const n of W.nodes) { const d = Math.hypot(n.x - x, n.z - z); if (d < bd) { bd = d; best = n; } }
  return best;
}
export function linkBetween(a, b) { return a && b ? a.out.find((l) => l.to === b) : null; }

// 신호: axis = 진입 그룹
export function signalState(n, axis, t) {
  if (!n.signal) return { s: 'G', l: 'G' };
  let u = (t + n.offset) % n.total, p = 0;
  while (u >= n.dur[p]) { u -= n.dur[p]; p++; }
  const q = p - (axis === 'z' ? 0 : 4);
  const s = q === 0 ? 'G' : q === 1 ? 'Y' : 'R';
  // 좌회전 신호가 없는 교차로(0초): 직진 신호에 맞춰 비보호 좌회전
  if (!n.dur[axis === 'z' ? 2 : 6]) return { s, l: s, remain: n.dur[p] - u };
  return { s, l: q === 2 ? 'G' : q === 3 ? 'Y' : 'R', remain: n.dur[p] - u };
}

// 🚶 이 방향 차들이 빨간불인 동안(= 이 길을 건너는 보행 신호): 켜진 지 el초, 끝나기까지 left초 (빨간불이 아니면 null)
export function walkPhase(n, axis, t) {
  if (!n.signal) return null;
  let u = (t + n.offset) % n.total, p = 0;
  while (u >= n.dur[p]) { u -= n.dur[p]; p++; }
  const a = axis === 'z' ? 4 : 0; if (p < a || p >= a + 4) return null;
  let el = u, left = n.dur[p] - u; for (let i = a; i < p; i++) el += n.dur[i]; for (let i = p + 1; i < a + 4; i++) left += n.dur[i];
  return { el, left };
}

// ---------- 도로 공간 격자 ----------
const EG = 64;
let egrid = new Map();
function buildEdgeGrid() {
  egrid = new Map();
  for (const e of W.edges) addEdgeToGrid(e);
}
function addEdgeToGrid(e) {
  {
    const pad = e.hw + 20;
    const x0 = Math.min(e.a.x, e.b.x) - pad, x1 = Math.max(e.a.x, e.b.x) + pad, z0 = Math.min(e.a.z, e.b.z) - pad, z1 = Math.max(e.a.z, e.b.z) + pad;
    for (let i = Math.floor(x0 / EG); i <= Math.floor(x1 / EG); i++) for (let j = Math.floor(z0 / EG); j <= Math.floor(z1 / EG); j++) {
      const k = i + ',' + j;
      if (segDist((i + 0.5) * EG, (j + 0.5) * EG, e.a.x, e.a.z, e.b.x, e.b.z) > pad + EG * 0.75) continue;
      if (!egrid.has(k)) egrid.set(k, []); egrid.get(k).push(e);
    }
  }
}
export function edgesNear(x, z) { return egrid.get(Math.floor(x / EG) + ',' + Math.floor(z / EG)) || []; }
// 사각 범위 안 도로 (중복 없이)
const _eb = new Set();
export function edgesInBox(x0, z0, x1, z1, out = []) {
  _eb.clear(); out.length = 0;
  for (let i = Math.floor(x0 / EG); i <= Math.floor(x1 / EG); i++) for (let j = Math.floor(z0 / EG); j <= Math.floor(z1 / EG); j++) {
    const l = egrid.get(i + ',' + j); if (!l) continue;
    for (const e of l) if (!_eb.has(e)) { _eb.add(e); out.push(e); }
  }
  return out;
}

// 도로 위치 정보. level: 'surface' | 'hwy' | undefined(모두)
export function roadInfoAt(x, z, level) {
  let best = null, bd = 1e9;
  for (const e of edgesNear(x, z)) {
    const up = e.elevated || e.ramp;
    if (level === 'surface' && e.elevated) continue;
    if (level === 'hwy' && !up) continue;
    const s = (x - e.a.x) * e.dir.x + (z - e.a.z) * e.dir.z;
    const lat = (x - e.a.x) * -e.dir.z + (z - e.a.z) * e.dir.x;
    if (s < -e.a.r || s > e.len + e.b.r) continue;
    if (Math.abs(lat) > e.hw * 1.05 + 0.3) continue;
    if (level === 'surface' && e.ramp && Math.abs(edgeY(e, s)) > 1.2) continue;
    let d = Math.abs(lat) / e.hw;
    if (s < e.ca) d += (e.ca - s) / (e.hw * 4);
    if (s > e.len - e.cb) d += (s - (e.len - e.cb)) / (e.hw * 4);
    if (level === undefined && up) d += 0.6;
    if (level === 'hwy' && W.refY !== undefined) d += Math.abs(edgeY(e, s) - W.refY) * 0.3; // 여러 층 고가: 지금 높이와 가까운 길
    if (level === 'hwy' && W.prefE === e && s >= 0 && s <= e.len) d -= 1.5; // 자율주행이 따라가는 길 먼저 (겹쳐 갈라지는 연결로 쪽 높이로 잘못 올라타지 않게)
    else if (level === 'hwy' && !W.prefE && W.lastE && s >= 0 && s <= e.len) { // 직접 운전: 달리던 길은 그 길 안에 있는 동안 그대로, 갈라지는 곳에서는 차로 수가 같은 쪽(본선)이 먼저
      const q = W.lastE; if (q === e) d -= 0.4; else if ((e.a === q.a || e.a === q.b || e.b === q.a || e.b === q.b) && e.fwd && q.fwd && e.fwd.n === q.fwd.n && e.fwd.n > 1) d -= 0.6;
    }
    if (d < bd) { bd = d; best = { e, s, lat }; }
  }
  if (best) {
    const e = best.e;
    const fwd = e.oneway || best.lat >= 0;
    const L = (fwd ? e.fwd : e.bwd) || W.links.find((l) => l.edge === e && (l.from === e.a) === fwd);
    const s = fwd ? best.s : e.len - best.s;
    const side = e.oneway ? best.lat : Math.abs(best.lat);
    let lane = Math.floor((side - L.median / 2) / LANE_W); if (lane >= L.n) lane = L.n - 1; if (lane < 0) lane = 0;
    return { name: e.name, type: e.type, limit: e.limit, kind: e.kind, edge: e, link: L, lane, lat: side, s, y: edgeY(e, best.s), up: e.elevated || e.ramp };
  }
  return null;
}

// ---------- 충돌체 ----------
const CELL = 32;
const cgrid = new Map();
let stamp = 0;
function cellsFor(x0, z0, x1, z1, fn) {
  for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
    for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) fn(i + ',' + j);
}
export function addBox(x0, z0, x1, z1, tag) {
  const c = { t: 0, x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), s: 0, tag };
  cellsFor(c.x0, c.z0, c.x1, c.z1, (k) => { if (!cgrid.has(k)) cgrid.set(k, []); cgrid.get(k).push(c); });
  return c;
}
export function addCircle(x, z, r, tag) {
  const c = { t: 1, x, z, r, s: 0, tag };
  cellsFor(x - r, z - r, x + r, z + r, (k) => { if (!cgrid.has(k)) cgrid.set(k, []); cgrid.get(k).push(c); });
  return c;
}
// 회전된 사각형 (중심, 반폭, 반길이, 방향각)
export function addOBox(cx, cz, hx, hz, ang, tag) {
  const cs = Math.cos(ang), sn = Math.sin(ang);
  if (Math.min(Math.abs(sn), Math.abs(cs)) * Math.max(hx, hz) < 0.08) {
    const ax = Math.abs(cs) > 0.5 ? hx : hz, az = Math.abs(cs) > 0.5 ? hz : hx;
    return addBox(cx - ax, cz - az, cx + ax, cz + az, tag);
  }
  const ex = Math.abs(cs) * hx + Math.abs(sn) * hz, ez = Math.abs(sn) * hx + Math.abs(cs) * hz;
  const c = { t: 2, cx, cz, hx, hz, cs, sn, s: 0, tag, x0: cx - ex, x1: cx + ex, z0: cz - ez, z1: cz + ez };
  cellsFor(c.x0, c.z0, c.x1, c.z1, (k) => { if (!cgrid.has(k)) cgrid.set(k, []); cgrid.get(k).push(c); });
  return c;
}
// 붙였다 떼는 충돌 상자 (정류장 불법 주차 차량 등)
export function removeCollider(c) {
  if (!c || c.x0 === undefined) return;
  cellsFor(c.x0, c.z0, c.x1, c.z1, (k) => { const l = cgrid.get(k); if (l) { const i = l.indexOf(c); if (i >= 0) l.splice(i, 1); } });
}
export function queryColliders(x, z, r, out) {
  stamp++; out.length = 0;
  cellsFor(x - r, z - r, x + r, z + r, (k) => {
    const l = cgrid.get(k); if (!l) return;
    for (const c of l) if (c.s !== stamp) { c.s = stamp; out.push(c); }
  });
  return out;
}
// 회전 사각형: 점에서 가장 가까운 점과 바깥 방향
export function obNearest(k, px, pz) {
  const dx = px - k.cx, dz = pz - k.cz;
  // 로컬: u = 진행축(ang 방향 = sin,cos), v = 옆
  const u = dx * k.sn + dz * k.cs, v = dx * k.cs - dz * k.sn;
  const cu = clamp(u, -k.hz, k.hz), cv = clamp(v, -k.hx, k.hx);
  const inside = cu === u && cv === v;
  return { x: k.cx + cu * k.sn + cv * k.cs, z: k.cz + cu * k.cs - cv * k.sn, inside, u, v };
}

// (x,z) 가 차로 안쪽 한가운데인가 (가장자리 0.5m 는 뺌). up: 고가 · 지하 길에서
function inLanes(x, z, up) {
  for (const e of edgesNear(x, z)) {
    if (up ? !(e.elevated || e.ramp) : e.elevated) continue;
    const s = (x - e.a.x) * e.dir.x + (z - e.a.z) * e.dir.z; if (s < 0 || s > e.len) continue;
    for (const L of [e.fwd, e.bwd]) { if (!L) continue; const o = (x - L.from.x) * L.right.x + (z - L.from.z) * L.right.z - L.median / 2; if (o > 0.5 && o < L.n * LANE_W - 0.5) return true; }
  }
  return false;
}
// 차로 위로 삐져나온 건물 · 나무 · 기둥 · 분리대는 부딪히지 않는 것으로 봐요 (실제 건물 모양보다 큰 네모 상자가 길을 막는 곳이 있어서)
const SPILL = { bld: 1, tree: 1, pole: 1, median: 1 };
const _np = { x: 0, z: 0 };
export function spill(k, x, z, r, up) {
  if (!SPILL[k.tag]) return false;
  if (k.t === 1) { if (Math.hypot(k.x - x, k.z - z) > r + k.r) return false; _np.x = k.x; _np.z = k.z; }
  else if (k.t === 0) { _np.x = clamp(x, k.x0, k.x1); _np.z = clamp(z, k.z0, k.z1); if (Math.hypot(_np.x - x, _np.z - z) > r) return false; }
  else { const q = obNearest(k, x, z); if (!q.inside && Math.hypot(q.x - x, q.z - z) > r) return false; _np.x = q.x; _np.z = q.z; }
  return inLanes(_np.x, _np.z, up);
}

// ---------- 철도 ----------
function buildRail(line) {
  // 내가 만든 지도: 내가 그린 철길 (없으면 광주선)
  const pts = line && line.length >= 2 ? line.map((q) => ({ x: q[0], z: q[1] })) : RAIL.map((p) => toXZ(p[0], p[1]));
  let s = 0;
  const seg = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], len = Math.hypot(b.x - a.x, b.z - a.z);
    seg.push({ a, b, s0: s, len, dir: { x: (b.x - a.x) / len, z: (b.z - a.z) / len } });
    s += len;
  }
  W.rail = { pts, seg, len: s };
  // 건널목: 철도와 지상 도로가 만나는 곳
  for (const e of W.edges) {
    if (e.elevated || e.ramp) continue;
    for (const sg of seg) {
      const X = segInter(e.a, e.b, sg.a, sg.b);
      if (!X) continue;
      const se = X.t * e.len;
      if (se < e.ca + 6 || se > e.len - e.cb - 6) continue;
      const id = W.crossings.length;
      const cr = { id, x: X.x, z: X.z, s: sg.s0 + X.u * sg.len, dir: sg.dir, edge: e, arms: [], lamps: [], colliders: [], t: 0 };
      W.crossings.push(cr); W.crossDown[id] = false;
      for (const L of W.links.filter((l) => l.edge === e)) {
        const sl = L.from === e.a ? se : e.len - se;
        const ang = Math.abs(L.dir.x * sg.dir.z - L.dir.z * sg.dir.x) || 0.3;
        L.rail = { id, x: id, s: sl, stopS: sl - 9.5 };
        void ang;
      }
    }
  }
}
export function railPoint(s) {
  const r = W.rail; s = clamp(s, 0, r.len);
  for (const sg of r.seg) if (s <= sg.s0 + sg.len) { const u = s - sg.s0; return { x: sg.a.x + sg.dir.x * u, z: sg.a.z + sg.dir.z * u, dir: sg.dir }; }
  const sg = r.seg[r.seg.length - 1];
  return { x: sg.b.x, z: sg.b.z, dir: sg.dir };
}
export function railDist(x, z) {
  let bd = 1e9, bs = 0;
  for (const sg of W.rail.seg) {
    const u = clamp((x - sg.a.x) * sg.dir.x + (z - sg.a.z) * sg.dir.z, 0, sg.len);
    const d = Math.hypot(sg.a.x + sg.dir.x * u - x, sg.a.z + sg.dir.z * u - z);
    if (d < bd) { bd = d; bs = sg.s0 + u; }
  }
  return { d: bd, s: bs };
}
export { RIVERS };
void A;
