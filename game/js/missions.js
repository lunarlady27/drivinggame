import * as THREE from 'three';
import { W, lanePos, LANE_W, roadInfoAt, addOBox, removeCollider, pathLinks, clearAlong, trimBld, clearParked, queryColliders, groundY, roadYAt, edgesNear } from './world.js';
import { makeCourse } from './race.js';
import { busTurns, hairpins } from './autodrive.js';
import { buildPed, animPed, sitPed, holdPed, buildVehicle } from './models.js';
import { clamp, angDiff, won, CLK, clockH } from './util.js';
import { ROUTE_COLORS, COMPANY_INFO, REGION_COMPANIES, CARS, TRAFFIC_PAINTS } from './data.js';
import { hasOpt, S as SAVE } from './state.js';
import { BusGap } from './busgap.js';
import { bestTime } from './daily.js';
const PADS = () => typeof document !== 'undefined' && document.body.classList.contains('pads'); // 화면 버튼으로 하는 기기 (태블릿): 자판 글쇠 이름 대신 버튼으로 알려 줘요

// 관리자 이벤트: 축제(승객 2~3배) · 무료 승차(1.5배)
function evMul() { const L = (SAVE.events || []), now = Date.now(), on = (id) => L.some((e) => e.id === id && e.until > now); return on('festival') ? 2 + Math.random() : on('free') ? 1.5 : 1; }
export const MODES = [
  { id: 'free', name: '자유 주행', icon: '🗺️', desc: '넓은 도시를 마음대로 달려요. 새로운 장소를 발견하면 보너스!', veh: 'any' },
  { id: 'bus', name: '버스 운전 모드', icon: '🚌', desc: '진짜 버스기사처럼 노선을 따라 정류장마다 승객을 태우고 내려요.', veh: 'bus' },
  { id: 'car', name: '자동차 운전 모드', icon: '🚗', desc: '내 차를 골라 도심을 달려요. 신호와 차선을 지켜 보세요.', veh: 'car' },
  { id: 'highway', name: '큰길 타임 트라이얼 5km', icon: '🛣️', desc: '지금 있는 곳에서 큰길 5km를 달려요.', veh: 'any', hide: true },
  { id: 'mountain', name: '타임 트라이얼', icon: '⏱️', desc: '지금 있는 곳에서 3km 코스를 빨리 달려요. 체크포인트를 차례로 지나 결승선까지!', veh: 'any' },
  { id: 'parking', name: '길가 주차 연습', icon: '🅿️', desc: '길가 초록 칸에 딱 맞게 세우고 사이드 브레이크! 다섯 번 성공하면 끝이에요.', veh: 'any' },
  { id: 'ugparking', name: '지하주차장 주차', icon: '🅿️', desc: '경사로를 내려가 기둥 사이 좁은 칸에 주차해요. 높이제한 2.3m라 승용차만!', veh: 'car', hide: true },
  { id: 'stopping', name: '버스 정류장 정차 미션', icon: '🚏', desc: '정류장 5곳에 앞문을 딱 맞춰 정차하세요. 정확도 점수!', veh: 'bus' },
  { id: 'taxi', name: '택시 기사', icon: '🚕', desc: '길가에서 손 흔드는 손님을 태워 목적지까지! 미터 요금 · 심야 할증 · 별점과 팁.', veh: 'car' },
  { id: 'delivery', name: '택배 배달', icon: '📦', desc: '택배 5개를 싣고 배달지마다 차를 세운 뒤 내려서 문 앞까지 가져다 줘요. 짐이 상하지 않게!', veh: 'car' },
  { id: 'ems', name: '긴급 출동 (구급차)', icon: '🚑', desc: '119 신고! 사이렌을 켜고 출동하면 앞차들이 길을 비켜줘요. 환자를 태워 병원까지 빠르고 안전하게.', veh: 'car' },
  { id: 'fire', name: '화재 출동 (소방)', icon: '🚒', desc: '119 화재 신고! 사이렌을 켜고 달려가서 물을 뿌려 불을 꺼요.', veh: 'car' },
  { id: 'police', name: '경찰 출동', icon: '🚓', desc: '112 신고! 길 잃은 어린이를 집에 데려다주고, 사고 현장에 꼬깔을 세워요.', veh: 'car' },
  { id: 'duo', name: '둘이서 달리기 (화면 나누기)', icon: '👨‍👦', desc: '패드 한 대로 둘이서! 왼쪽은 1P, 오른쪽은 2P. 깃발에 먼저 도착하면 1점!', veh: 'car' },
  { id: 'realbus', name: '실제 노선 운행', icon: '🚏', desc: '광주에 진짜 있는 시내버스 노선과 실제 정류장 이름 그대로 운행해요. 다 달리면 완주 배지!', veh: 'bus' },
  { id: 'license', name: '운전면허 시험', icon: '🪪', desc: '감독관이 타는 도로주행 시험. 깜빡이 · 신호 · 속도를 지켜 70점 넘으면 합격!', veh: 'car' },
  { id: 'passenger', name: '단체 손님 전세버스', icon: '👥', desc: '유치원 소풍 · 야구 응원단 · 어르신 나들이... 단체 손님을 태워 목적지까지! 정류장 없이 손님 기분과 부탁이 점수예요.', veh: 'bus' },
  { id: 'treasure', name: '골목 보물찾기', icon: '🎁', desc: '주택가 골목에 숨은 선물 상자 10개를 찾아요! 지도엔 안 나오고 따뜻해요 · 뜨거워요로만 알려 줘요. 황금 상자는 500만원!', veh: 'any' },
  { id: 'metrodrive', name: '지하철 운전', icon: '🚆', desc: '진짜 노선 그대로! 운전실에서 힘 · 제동 손잡이로 달리고, 정지선에 딱 맞춰 세운 뒤 문을 열어 손님을 태워요. 광주 1호선 20개 역 전 구간 · 다른 도시 노선도 있어요.', veh: 'any' },
  { id: 'metro', name: '지하철 타기', icon: '🚇', desc: '역 안으로 걸어 들어가 표를 찍고, 승강장에서 열차를 기다렸다가 타요. 다른 역에 내리면 그 역 밖으로 나와 걸어 다닐 수 있어요.', veh: 'any' },
  { id: 'xbus', name: '고속버스 광주 → 서울', icon: '🚌', desc: '진짜 고속도로(호남 · 논산천안 · 경부)를 직접 달려요! 광주요금소 → 나들목 44곳 · 터널 · 휴게소 → 서울요금소 → 양재. 얼마나 달릴지 고를 수 있어요.', veh: 'bus' },
  { id: 'express', name: '직행 광주 → 서울', icon: '🛣️', desc: '광천 종합버스터미널에서 손님을 다 태우고 중간 정류장 없이 서울 고속버스터미널까지 바로 가요.', veh: 'bus' },
];

// 목표 표시 기둥
function makeMarker(color = 0x36d1c4, r = 4) {
  const g = new THREE.Group();
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 30, 24, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }));
  cyl.position.y = 15; g.add(cyl);
  const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.4, r, 32), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.3; g.add(ring);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(1.2, 2.4, 12), new THREE.MeshBasicMaterial({ color }));
  cone.rotation.x = Math.PI; cone.position.y = 9; g.add(cone);
  g.userData.cone = cone;
  return g;
}
function bob(m, t) { if (m && m.userData.cone) { m.userData.cone.position.y = 8 + Math.sin(t * 3) * 0.8; m.userData.cone.rotation.y = t; } }

// ===================== 버스 노선 (버스 모드 / 정차 미션 / 승객 운송) =====================
// 승객 1명당 요금 (설정에서 바꿀 수 있어요 · 기본 1,250원)
export const busFare = () => { const f = Number(SAVE.settings && SAVE.settings.busFare); return Number.isFinite(f) && f >= 0 ? Math.round(f) : 1250; };
// 노선 회사의 차고지 (없으면 노선 시작점에서 가까운 차고지 · 6km 안)
function findDepot(R, p0, any = false, maxD = 3500) {
  const deps = (W.zones || []).filter((z) => z.type === 'depot' && z.spawn);
  if (!deps.length) return null;
  const co = [...COMPANY_INFO, ...REGION_COMPANIES].find((c) => c.id === R.company);
  const nm = co && co.name.replace(/\s*\(.*\)/, '');
  const near = (z) => Math.hypot(z.spawn.x - p0.x, z.spawn.z - p0.z);
  const mine = nm && deps.filter((z) => z.name.startsWith(nm)).sort((a, b) => near(a) - near(b))[0];
  if (mine && (any || near(mine) < maxD)) return mine;
  const best = deps.sort((a, b) => near(a) - near(b))[0];
  return any || near(best) < maxD ? best : null;
}
const mkDep = (R) => (R.region ? W.termDepotOf && W.termDepotOf[R.region] : W.makeTermDepot) || null; // 그 도시에서 기점 차고지를 세우는 함수
// 차고지 출입구 ↔ 정류장: 차로 실제로 가는 길이 (m). out: 차고지 → 정류장(그 정류장이 있는 방향으로 들어가야 함) / 아니면 정류장 → 차고지
function driveLen(L, s, st, out, strict, maxN = 9000) {
  const A = out ? L : st.link, B = out ? st.link : L, sa = out ? s : st.s, sb = out ? st.s : s; if (!A || !B) return 1e9;
  if (A === B && sb > sa + 20) return sb - sa;
  const p = pathLinks(A.to, B.from, { prev: A, goal: B, maxN, uCost: 1500 }); if (!p || !p.length) return 1e9;
  // 버스가 유턴해야 하는 차고지는 될 수 있으면 고르지 않게 (+1200m) · strict(쓸지 말지 정할 때): 머리핀처럼 꺾는 모퉁이(107도 넘게)도 멀게 쳐요 (+600m)
  let u = 0; { const q = [A, ...p], d = (P, N) => P.dir.x * N.dir.x + P.dir.z * N.dir.z; for (let k = 1; k < q.length; k++) { const dd = d(q[k - 1], q[k]); if (dd < -0.75 || (k > 1 && q[k - 1].len < 32 && d(q[k - 2], q[k]) < -0.75)) u += 1200; else if (strict && dd < -0.3) u += 600;
      // 버스가 돌기 힘든 좁은 주택가 골목 모퉁이(둘 다 좁은 골목 · 70도 넘게 꺾임)는 하나에 700m씩 멀게 쳐요: 그런 모퉁이를 세 번 도는 차고지는 안 써요
      //  (마을720번: 골목 모퉁이에서 집 모서리에 걸려 자율주행이 꺼지고 구조됐어요)
      if (dd < 0.35 && dd >= -0.75 && q[k - 1].edge.kind === 'alley' && q[k].edge.kind === 'alley' && q[k - 1].edge.hw < 4.3 && q[k].edge.hw < 4.3) u += 700; } }
  return u + A.len - sa + p.reduce((q, l) => q + l.len, 0) - B.len + sb;
}
// 정류장 가까이에서 가장 편하게 오갈 수 있는 차고지를 고르고, 마땅치 않으면 새로 세워요
function pickDepot(R, st, name, out, pre) {
  const p = st.curb, near = (W.zones || []).filter((z) => z.type === 'depot' && z.yard).map((z) => ({ z, d: Math.hypot(z.spawn.x - p.x, z.spawn.z - p.z) })).filter((q) => q.d < 3500).sort((a, b) => a.d - b.d).slice(0, 5);
  let best = null; for (const q of near) { q.len = driveLen(q.z.yard.L, q.z.yard.gateS, st, out); if (!best || q.len < best.len) best = q; }
  if (best && best.len < 1100) return best.z;
  if (mkDep(R)) for (const maxD of [420, 1600]) {
    const z = mkDep(R)(`${out ? 'o' : 'i'}${st.link.id}:${maxD}`, name, p, R.color, pre, maxD, (L, s) => driveLen(L, s, st, out));
    if (z && z.yard) { const len = driveLen(z.yard.L, z.yard.gateS, st, out); if (!best || len < best.len) best = { z, len }; }
    if (best && best.len < 2200) return best.z;
  }
  return best && best.len < 6000 ? best.z : null;
}
// 🧱 마당 ↔ 찻길 길이 건물 한가운데(2m 넘게 안쪽)를 두 군데 넘게 지나는 차고지인지 (차고지를 세운 뒤 불러온 건물이 그 위에 겹친 곳)
function yardBlocked(yard, out, sm) {
  const Y = yard.path(out, (sm.wb / Math.sin(Math.min(1.2, sm.maxSteer))) * 1.08), buf = []; let deep = 0;
  for (const q of Y.pts) { buf.length = 0; queryColliders(q.x, q.z, 3, buf);
    for (const k of buf) { if (k.tag !== 'bld' || k.low) continue; let d = -1;
      if (k.t === 0) d = Math.min(q.x - k.x0, k.x1 - q.x, q.z - k.z0, k.z1 - q.z);
      else if (k.t === 2) { const dx = q.x - k.cx, dz = q.z - k.cz, u = dx * k.sn + dz * k.cs, v = dx * k.cs - dz * k.sn; d = Math.min(k.hz - Math.abs(u), k.hx - Math.abs(v)); }
      if (d > 2) { deep++; break; } } }
  return deep >= 2;
}
// 노선 기점 · 종점 차고지 (회사 차고지가 멀면): 정류장 근처 길가 회차지
function termDepot(name, L, s) {
  if (!L) return null;
  const p = lanePos(L, L.n - 1, s);
  return { name, spawn: { x: p.x, z: p.z, h: L.heading }, term: true, L, s }; // L · s: 길 안내가 이 자리(길가)에서 딱 끝나게
}
// 지금 달리는 길 앞쪽에서, 버스를 세워 둘 만한 평평한 길가 (다리 · 고가 · 연결로 · 지하차도는 건너뛰고 그다음 길)
function roadsideAhead(L0, s0) {
  const plain = (L) => { const e = L.edge; return e.kind !== 'highway' && e.kind !== 'ic' && !e.elevated && !e.ramp && !e.sunken && Math.abs(e.ya || 0) < 0.5 && Math.abs(e.yb || 0) < 0.5 && e.hw >= 3; };
  if (plain(L0) && s0 + 70 < (L0.s1 ?? L0.len) - 8) return { L: L0, s: s0 + 70 };
  const q = [[L0, 0]], seen = new Set([L0]);
  for (let i = 0; i < q.length && i < 80; i++) {
    const [L, d] = q[i];
    for (const O of L.to.out) {
      if (O === L.rev || seen.has(O)) continue; seen.add(O);
      const a = O.s0 ?? 0, b = O.s1 ?? O.len;
      if (plain(O) && b - a > 40) return { L: O, s: a + Math.min(30, (b - a) / 2) };
      if (d < 1500) q.push([O, d + O.len]);
    }
  }
  return null;
}
// 🧓 특별한 손님들
const STORIES = [
  { icon: '👵', who: '할머니', text: '지팡이를 짚은 할머니가 천천히 타세요. 앉으실 때까지 문을 열고 기다려 주세요', wait: 5, thanks: '할머니: "기사 양반, 고마워요~"' },
  { icon: '🧑‍🦽', who: '휠체어 손님', text: '휠체어 손님이 타요. 경사판이 내려갈 때까지 기다려 주세요', wait: 7, thanks: '"덕분에 편하게 탔어요!"' },
  { icon: '👶', who: '유모차 손님', text: '아기를 태운 유모차가 타요. 천천히 기다려 주세요', wait: 5, thanks: '아기가 방긋 웃었어요 😊' },
  { icon: '🎒', who: '학생들', text: '학생 여러 명이 우르르 타요. 다 탈 때까지 기다려요', wait: 4, thanks: '학생들: "감사합니다~!"' },
  { icon: '🏃', who: '뛰어오는 손님', text: '저기서 손님이 뛰어와요! 조금만 기다려 줄까요?', wait: 4, thanks: '"헉헉… 기다려 주셔서 감사합니다!"' },
  { icon: '🧳', who: '여행객', text: '큰 가방을 든 여행객이 타요', wait: 4, thanks: '"짐이 많아서 걱정했는데, 고마워요!"' },
];

const lerpN = (a, b, t) => a + (b - a) * t;
export class BusRouteMission {
  constructor(route, opts = {}) {
    this.route = route; this.opts = opts;
    this.idx = 0; this.onboard = []; this.riders = []; this.state = 'drive';
    this.waitPeds = new Map(); this.walkers = [];
    this.stats = { board: 0, alight: 0, stops: 0, skipped: 0, earned: 0, fines: 0, prec: [], sat: 100 };
    this.boardT = 0; this.stopT = 0; this.bell = false; this.doorFine = 0; this.lastGuide = '';
    this.maxStops = opts.precision ? 5 : route.stops.length;
    this.t = 0; this.schedule = [];
    this.done = false;
  }
  get title() { return this.opts.precision ? '정류장 정차 미션' : this.opts.schedule ? '승객 운송 미션' : '버스 운전 모드'; }
  start(ctx) {
    this.no = this.route.region && this.route.name ? this.route.name : this.route.id; // 화면에 보이는 번호 (다른 도시 노선은 뒤에 붙인 도시 이름을 뺌)
    try { this.gap = new BusGap(this.route, { hour: () => clockH(SAVE.world && SAVE.world.hour != null ? SAVE.world.hour : 12), ts: () => (!CLK.game ? 1 : SAVE.settings.timeSpeed || 1), cfg: SAVE.admin && SAVE.admin.routes ? SAVE.admin.routes[this.route.id] : null, atStart: () => this.idx === 0 }); } catch (e) { this.gap = null; }
    this.ctx = ctx;
    const R = this.route;
    // 실제 노선(한 방향): 첫 정류장 바로 앞 길에서 출발 (기점 회차지) — 차고지는 아주 가까울 때만
    // 🔁 다른 도시의 순환 노선: 차고지에서 가장 가까이 갈 수 있는 정류장을 첫 정류장으로 (차고지를 나와 몇 km를 빈 차로 달리지 않게)
    if (R.region && !R.oneWay && !R._rot && R.stops.length > 4) {
      R._rot = true; const deps = (W.zones || []).filter((z) => z.type === 'depot' && z.yard), c = [];
      R.stops.forEach((st, i) => { for (const z of deps) { const d = Math.hypot(z.spawn.x - st.curb.x, z.spawn.z - st.curb.z); if (d < 4000) c.push([d, i, z, st]); } });
      c.sort((a, b) => a[0] - b[0]); let b = null; for (const [, i, z, st] of c.slice(0, 14)) { const l = driveLen(z.yard.L, z.yard.gateS, st, true); if (l < 1e8 && (!b || l < b[0])) b = [l, i]; }
      if (b && b[1] > 0) { const k = R.links.indexOf(R.stops[b[1]].link); R.stops = R.stops.slice(b[1]).concat(R.stops.slice(0, b[1])); if (k > 0) R.links = R.links.slice(k).concat(R.links.slice(0, k)); }
    }
    // 🌳 버스가 크게 꺾는 모퉁이에 바짝 붙어 선 가로수 · 가로등은 실제처럼 물러나 있게 (노선마다 한 번)
    if (!R._cl) { R._cl = true; try { clearParked(R.links); } catch (e) { /* 무시 */ } try { const T = busTurns(R.links);
        // 100도 넘게 꺾는 모퉁이는 버스 안쪽이 훨씬 크게 쓸고 지나가요: 그 자리 가로수 · 기둥은 더 넓게 (옮긴 신호등 기둥에 또 걸리던 곳 — 16번 시청로 · 22번 송암로)
        const sharp = []; for (let k = 0; k + 1 < R.links.length; k++) { const A = R.links[k], B = R.links[k + 1], a = Math.abs(angDiff(A.heading, B.heading)); if (a > 1.7 && a < 2.5 && B !== A.rev) sharp.push(A.to); }
        const S = sharp.length ? T.filter((t) => sharp.some((n) => t.some((q) => Math.abs(q.x - n.x) < 9 && Math.abs(q.z - n.z) < 9))) : [];
        if (S.length) clearAlong(S, 3.6, 2.8, false, 4.8);
        clearAlong(T, 2.7, 2.1, false, 3.2); /* 모퉁이 신호등 기둥은 버스 지나는 선에서 3.2m 밖으로 (2.7m로는 살짝 스치는 곳이 있었어요: 36번 운암동) */ R._trim = trimBld(T, 1.75, 1.9); clearAlong(hairpins(R.links), 5.5, 5); } catch (e) { console.warn('모퉁이', e); } }
    let L = R.oneWay ? R.links[R.links.length - 1] : R.links[0], sL = R.oneWay ? Math.max(L.s0 + 2, Math.min(L.s1 - 6, L.len * 0.35)) : L.s0 + 6;
    // 노선 끝과 처음이 이어지지 않은 노선(양 끝을 잘라 낸 노선): 길가 회차지는 '첫 길로 이어지는 바로 앞 길'에 세워요
    //  (마지막 길에 세웠더니 첫 정류장으로 가는 길이 없어 86m 앞 정류장을 두고 그 자리에 서 버렸어요 — 48번)
    //  (마지막 길이 첫 길을 거꾸로 달리는 길일 때도: 그 자리에서 바로 유턴해야 해서 버스가 못 돌고 서 버렸어요 — 97번 · 197번 돌아오는 방향)
    if (R.oneWay && (L.to !== R.links[0].from || L === R.links[0].rev)) {
      const F = R.links[0]; let b = null, bd = -0.3;
      for (const P of F.from.inc || []) { const e = P.edge, d = P.dir.x * F.dir.x + P.dir.z * F.dir.z; if (P === F.rev || e.kind === 'highway' || e.kind === 'ic' || e.elevated || e.sunken || P.len < 30) continue; if (d > bd) { bd = d; b = P; } }
      L = b || F;
      sL = b ? Math.max(L.s0 + 2, Math.min(L.s1 - 6, Math.max(L.len * 0.35, L.len - 150))) : Math.max(L.s0 + 2, Math.min(L.s1 - 6, L.len * 0.35, R.stops[0] && R.stops[0].link === L ? R.stops[0].s - 40 : 1e9));
    }
    let p = lanePos(L, L.n - 1, sL);
    // 버스 운전 모드는 회사 차고지에서 출발 → 첫 정류장까지 운행 (정차 미션은 바로 노선 위)
    // 버스 운행은 언제나 차고지에서 출발 → 마지막 정류장 뒤 차고지로 입고 (정차 연습만 노선 위에서)
    // 모든 버스는 차고지에서 출발: ① 첫 정류장 가까이(600m) 있는 차고지 → ② 없으면 첫 정류장 근처 빈 땅에 기점 차고지를 세움 → ③ 그래도 자리가 없으면 4km 안 회사 차고지 → ④ 길가 회차지
    const s0 = R.stops[0], sp0 = s0 ? s0.curb : p, tname = `${String((s0 && s0.name) || R.from || '기점').replace(/\s*\(.*\)$/, '')} 차고지`;
    //    (기점 차고지는 첫 정류장으로 들어오는 노선 길 오른쪽부터 찾아요 → 나오면 바로 노선 위)
    const pre = []; for (let k = R.links.length - 1, acc = 0; k >= 0 && acc < 800 && pre.length < 12; k--) { const Lk = R.links[k]; if (Lk.edge) pre.push([Lk.edge, Lk === Lk.edge.fwd ? 1 : -1]); acc += Lk.len; }
    // (차고지에서 첫 정류장까지 빈 차로 3km 넘게 달려야 하면 그 차고지는 쓰지 않아요 → 기점 길가 회차지에서 출발. 69번은 9.7km를 빈 차로 갔어요)
    const tooFar = (z) => { if (!z || z.term) return false; const d0 = Math.hypot(z.spawn.x - sp0.x, z.spawn.z - sp0.z); let l = z.yard && s0 ? driveLen(z.yard.L, z.yard.gateS, s0, true, true) : d0 * 1.4; if (l >= 1e8) l = driveLen(z.yard.L, z.yard.gateS, s0, true, true, 60000); return l > 3000; } /* 길을 못 찾으면 더 넓게 한 번 더 찾아보고, 그래도 없으면(일방통행으로만 나갈 수 있는 곳 등) 안 써요 */, near = (z) => (z && !tooFar(z) ? z : null);
    const dep = this.opts.precision || this.opts.noDepot ? null : (near(s0 && pickDepot(R, s0, tname, true, pre))
      || near(findDepot(R, sp0, false, 600))
      || near(mkDep(R) && mkDep(R)(`${Math.round(sp0.x / 300)}:${Math.round(sp0.z / 300)}`, tname, sp0, R.color, pre))
      || near(findDepot(R, p, false, 4000))
      || near(mkDep(R) && mkDep(R)(`${Math.round(sp0.x / 300)}:${Math.round(sp0.z / 300)}:w`, tname, sp0, R.color, pre, 1600)) // 가까이에 빈 땅이 없으면 조금 멀리(1.6km)까지
      || termDepot(`${R.oneWay ? (R.dir ? R.to : R.from) : R.from || R.stops[0].name} 기점 차고지`, L, sL));
    if (dep) { p = { x: dep.spawn.x, z: dep.spawn.z }; ctx.placePlayer(p.x, p.z, dep.spawn.h); this.depot = dep; }
    else ctx.placePlayer(p.x, p.z, L.heading);
    // 🧱 마당에서 찻길로 나가는 길이 건물 한가운데를 지나는 차고지(차고지를 세운 뒤에 불러온 건물이 그 위에 겹친 곳)는 못 써요 → 길가 회차지에서 출발
    //  (마을720번 광천동 차고지: 버스가 마당에서 건물에 막혀 자율주행이 꺼졌어요. 모서리만 살짝 걸친 건 나갈 때 깎아 줘요)
    if (dep && dep.yard && !this.opts.precision) try {
      if (yardBlocked(dep.yard, true, ctx.P.sim)) { const td = termDepot(`${R.oneWay ? (R.dir ? R.to : R.from) : R.from || R.stops[0].name} 기점 차고지`, L, sL); if (td) { p = { x: td.spawn.x, z: td.spawn.z }; ctx.placePlayer(p.x, p.z, td.spawn.h); this.depot = td; } }
    } catch (e) { /* 무시 */ }
    const obj = ctx.P.obj;
    if (obj.setSign) obj.setSign(R.id, R.express ? `급행 ${R.oneWay ? R.destShort + ' 방면' : R.dest}` : R.oneWay ? `${R.destShort} 방면` : R.dest, R.color);
    if (R.express) setTimeout(() => ctx.toast(R.passStops && R.passStops.length ? `⏩ <b>급행</b>: 큰 정류장 ${R.stops.length}곳에만 서고, ${R.passStops.length}곳은 그냥 지나가요` : `⏩ <b>급행</b>: 정해진 큰 정류장 ${R.stops.length}곳에만 서요`, 'info', 4500), 1200); // 실제 급행 노선(급행03 등)은 지나치는 정류장 목록이 따로 없어요
    // 🌅 첫차 · 🌙 막차: 손님이 적고 조용해요 (대신 수당)
    const quiet = this.opts.shift === 'first' || this.opts.shift === 'last';
    const evK = evMul();
    for (const st of R.stops) st.waiting = quiet ? (Math.random() < 0.5 ? 0 : 1 + Math.floor(Math.random() * 2)) : (Math.random() < 0.5 ? 0 : Math.round((1 + Math.floor(Math.random() * 3)) * evK)); // 실제처럼 정류장 절반쯤은 기다리는 사람이 없어요
    // 배차 시간표 (평균 22km/h + 정차 25초)
    let t = 0, prev = { x: p.x, z: p.z };
    for (let i = 0; i < this.maxStops; i++) {
      const st = R.stops[i];
      t += Math.hypot(st.door.x - prev.x, st.door.z - prev.z) / (22 / 3.6) + (i ? 25 : 0);
      this.schedule.push(t + 20);
      prev = st.door;
    }
    this.marker = makeMarker(0xffb21a, 3);
    ctx.scene.add(this.marker);
    this.announce(true);
    // 📖 이야기 모드 출근: 시동은 꺼진 채 · 주차 브레이크 · 운행 전 점검부터
    if (this.opts.story && !this.opts.precision) { ctx.P.engine = false; ctx.P.park = true; dispatchEvent(new CustomEvent('rk-story', { detail: { k: 'shiftStart', P: ctx.P } })); }
    if (this.depot && ctx.toast) ctx.toast(`🚌 ${this.depot.name}에서 출발해요 — 첫 정류장 <b>${R.stops[0].name}</b>까지 운행하세요`, 'good', 4200);
  }
  get stop() { return this.route.stops[this.idx % this.route.stops.length]; }
  announce(first) {
    const st = this.stop, nx = this.route.stops[(this.idx + 1) % this.route.stops.length];
    const msg = `이번 정류장은 ${st.name}입니다.${nx ? ' 다음 정류장은 ' + nx.name + '입니다.' : ''}`;
    const viaBc = this.ctx.bc && this.ctx.bc.stopAnnounce(st, nx);
    if (!viaBc && !(globalThis.__bcOff)) { this.ctx.audio.speak(msg); if (!first) this.ctx.audio.chime(); }
    if (this.ctx.P.obj.setInner) this.ctx.P.obj.setInner(`이번 정류장  ${st.name}`);
  }
  doorWorld(which) {
    const o = this.ctx.P.obj;
    const lp = which === 'rear' && o.doorPos.rear ? o.doorPos.rear : o.doorPos.front;
    return o.body.localToWorld(lp.clone());
  }
  // ---- 차 안 승객: 앞문으로 들어와 통로를 걸어 빈자리에 앉음 (자리가 없으면 서서 감) ----
  riderIn(rider, mesh) {
    const o = this.ctx.P.obj; if (!o.body) { this.ctx.scene.remove(mesh); return; }
    const free = (o.seatSpots || []).filter((q) => !q.used && q.z < o.spec.len / 2 - 1.9);
    let spot = free.length ? free[Math.floor(Math.random() * free.length)] : null;
    if (spot) spot.used = true;
    const L = o.spec.len, W = o.spec.wid, fz = o.doorPos.front.z;
    const fl = (z) => (o.floorAt ? o.floorAt(z) : 0.4);
    if (!spot) { const z = fz - 1.2 - Math.random() * (L * 0.55); spot = { x: (Math.random() < 0.5 ? 0.5 : -0.5) - 0.06 * Math.sign(Math.random() - 0.5), y: null, z, stand: true }; }
    rider.spot = spot; rider.mesh = mesh;
    this.ctx.scene.remove(mesh); o.body.add(mesh);
    mesh.rotation.set(0, Math.PI / 2, 0);
    mesh.position.set(-W / 2 + 0.35, fl(fz), fz);
    const path = [[0, fz - 0.5], [0, spot.z], [spot.x, spot.z]];
    this.walkers.push({ mesh, mode: 'inside', path, phase: 0, rider });
  }
  riderOut(destIdx) {
    const k = this.riders.findIndex((r) => r.dest === destIdx);
    if (k < 0) return null;
    const r = this.riders[k]; this.riders.splice(k, 1);
    if (r.spot) r.spot.used = false;
    if (r.mesh && r.mesh.parent) r.mesh.parent.remove(r.mesh);
    const w = this.walkers.findIndex((x) => x.rider === r); if (w >= 0) this.walkers.splice(w, 1);
    return r;
  }
  cleanupStop(st) {
    const list = this.waitPeds.get(st.id);
    if (list) { for (const p of list) this.ctx.scene.remove(p.mesh); this.waitPeds.delete(st.id); }
  }
  update(dt, ctx) {
    if (ctx.road && ctx.road.link && this.stop && ctx.road.link === this.stop.link) this.sawLink = this.idx;
    if (this.skipT > 0) { this.skipT -= dt; if (this.skipT <= 0 && this.skipQuiet) { ctx.toast(`↪️ 노선을 벗어났다가 돌아와서 정류장 ${this.skipQuiet}곳을 건너뛰었어요 (벌금 없음)`, 'info', 3000); this.skipQuiet = 0; } }
    if (this.done) return;
    this.t += dt;
    const P = ctx.P, sim = P.sim, obj = P.obj;
    const st = this.stop;
    if (this.home) return this.homeTick(dt, ctx);
    // ⏩ 급행: 서지 않는 정류장을 지나갈 때 알려 줘요
    if (this.route.passStops && (this.passT = (this.passT || 0) - dt) <= 0) {
      this.passT = 0.4; this.passed = this.passed || new Set();
      for (const q of this.route.passStops) {
        if (this.passed.has(q.id) || Math.hypot(q.curb.x - sim.x, q.curb.z - sim.z) > 30) continue;
        this.passed.add(q.id); this.stats.pass = (this.stats.pass || 0) + 1;
        ctx.toast(`⏩ 급행 통과 · <b>${q.name}</b> (서지 않아요)`, 'info', 1800);
        if (sim.kmh < 8 && Math.hypot(q.curb.x - sim.x, q.curb.z - sim.z) < 14) ctx.toast('⏩ 급행은 여기 안 서요 — 그냥 지나가요', 'warn', 2200);
      }
    }
    const L = st.link;
    const fd = this.doorWorld('front');
    const dx = fd.x - st.door.x, dz = fd.z - st.door.z;
    const along = dx * L.dir.x + dz * L.dir.z;
    const lat = dx * L.right.x + dz * L.right.z;
    const dist = Math.hypot(dx, dz);
    this.marker.position.set(st.door.x, 0, st.door.z);
    bob(this.marker, this.t);

    // 대기 승객 생성 (가까워지면)
    for (const s of this.route.stops) {
      const d = Math.hypot(s.curb.x - sim.x, s.curb.z - sim.z);
      if (d < 260 && !this.waitPeds.has(s.id) && s.waiting > 0) {
        const list = [];
        for (let i = 0; i < s.waiting; i++) {
          const m = buildPed(Math.random());
          const off = (i - s.waiting / 2) * 0.9;
          m.position.set(s.wait.x + s.link.dir.x * off, 0.17, s.wait.z + s.link.dir.z * off);
          m.rotation.y = Math.atan2(-s.link.right.x, -s.link.right.z);
          ctx.scene.add(m);
          list.push({ mesh: m, phase: Math.random() * 6 });
        }
        this.waitPeds.set(s.id, list);
      } else if (d > 320 && this.waitPeds.has(s.id)) this.cleanupStop(s);
    }

    const front = obj.doors[0], rear = obj.doors[1] || obj.doors[0];
    const kmh = sim.kmh;
    // 하차벨
    const alighting = this.onboard.filter((d) => d === this.idx).length;
    // 자율주행이 정류장에 서려고 쓰는 정보
    // 노선 따라 남은 거리 (꺾이는 길에서 직선 투영은 틀려서): 버스 간격 계산기의 노선 위치 사용
    let routeDist = null;
    const G2 = this.gap;
    if (G2 && G2.my !== null && !G2.off && G2.R._stopsS) {
      const o = G2.R._stopsS.find((q) => q.st === st);
      if (o) { const tot = G2.R._tot; routeDist = o.pos - G2.my; if (routeDist < -tot / 2) routeDist += tot; if (routeDist > tot / 2) routeDist -= tot; }
    }
    // 🔔 하차벨: 내릴 손님이 정류장 사이 아무 때나 누름 (기사는 벨이 울려야 알 수 있어요)
    if (!this.bell && alighting > 0 && this.state === 'drive') {
      if (this.bellFor !== this.idx) { this.bellFor = this.idx; this.bellD = 140 + Math.random() * 320; }
      if (dist < this.bellD) {
        this.bell = true; this.bellMute = false; ctx.audio.bell();
        if (obj.setInner) obj.setInner('정차합니다');
        ctx.toast(`🔔 띵동 — <b>${st.name}</b>에서 내리는 손님이 있어요 (계기판 '정차' 불)`, 'info', 2800);
      }
    }
    P.bell = this.bell && !this.bellMute;
    this.ai = { along, lat, dist, routeDist, need: st.waiting > 0 || (alighting > 0 && this.bell), board: st.waiting, alight: alighting, runner: !!this.runner };
    if (this.state === 'drive' && !this.ai.need && dist < 160 && dist > 30 && this.passHint !== this.idx && !this.opts.precision) {
      this.passHint = this.idx;
      ctx.toast(`🔕 ${st.name} — 하차벨도 안 울렸고 기다리는 손님도 없어요. 그냥 지나가도 돼요`, 'info', 2600);
    }
    this.parkedCar(ctx, st, dist, dt);
    this.dispatchTick(dt, ctx);
    // 문 열고 주행
    this.doorFine -= dt;
    if ((front.t > 0.2 || rear.t > 0.2) && kmh > 5 && this.doorFine <= 0) { this.doorFine = 6; ctx.fine(100000, '문 열고 주행하면 위험해요!', '🚪 문 열고 주행'); this.stats.fines += 100000; this.stats.sat -= 8; }

    const tol = this.opts.precision ? 2.0 : 5.0;
    if (this.state === 'drive') {
      // 정류장 앞을 불법 주차 차가 막고 있으면 한 차로 옆(2차로)에 서도 정차로 쳐요.
      //  (예전엔 길가에서 4.5m까지만 쳐서, 자율주행이 막힌 차로를 비켜 2차로에 서면 정차도 안 되고 차도 안 빠져서 100초씩 그대로 서 있었어요)
      const latMin = this.parked && this.parked.idx === this.idx && !this.parked.go ? -8 : -4.5;
      if (kmh < 0.8 && Math.abs(along) < tol && lat > latMin && lat < 2.0) {
        this.state = 'stopped'; this.stopT = 0; this.boardT = 0;
        const err = Math.abs(along);
        if (this.opts.precision) {
          const score = Math.round(clamp(100 - err * 40 - Math.max(0, -lat - 1.2) * 20, 0, 100));
          this.stats.prec.push(score);
          ctx.toast(`정차 정확도 ${err.toFixed(2)}m — ${score}점 ${score >= 90 ? '완벽해요! 🎯' : score >= 70 ? '좋아요!' : '조금 더 정확하게!'}`, score >= 70 ? 'good' : 'warn');
        } else {
          ctx.toast(PADS() ? `🚏 ${st.name} 정차! 아래 문 버튼을 눌러요 — 첫째 앞문(승차) · 둘째 뒷문(하차)` : `🚏 ${st.name} 정차! 1: 앞문(승차)  2: 뒷문(하차)`, 'info');
          // 🎯 정지 표시에 딱 맞추면 보너스, 이어서 맞추면 더 커져요
          const neat = err < 1.0 && lat > -2.4; this.combo = neat ? (this.combo || 0) + 1 : 0;
          if (neat) { this.stats.perfect = (this.stats.perfect || 0) + 1; this.stats.bestCombo = Math.max(this.stats.bestCombo || 0, this.combo); this.stats.sat = Math.min(100, this.stats.sat + 1); ctx.addMoney(Math.min(5, this.combo) * 100000, this.combo >= 2 ? `🎯 딱 맞춰 정차! ${this.combo}번 연속 🔥` : '🎯 딱 맞춰 정차!'); try { ctx.audio.coin(); } catch (e) { /* 무시 */ } }
        }
        if (this.parked && this.parked.idx === this.idx && lat < -1.6) { this.stats.sat -= 3; ctx.toast('😟 불법 주차 차 때문에 2차로에 섰어요 — 손님들이 차도로 내려와서 타요', 'warn', 2600); }
        if (this.opts.schedule) {
          const diff = this.t - this.schedule[this.idx];
          if (Math.abs(diff) > 30) ctx.toast(diff > 0 ? `배차보다 ${Math.round(diff)}초 늦었어요` : `배차보다 ${Math.round(-diff)}초 빨라요`, 'warn');
          else ctx.toast('배차 시간 정확! ⏱️', 'good');
          this.stats.sat += Math.abs(diff) > 30 ? -5 : 3;
        }
      }
      // 통과 판정: 정류장 길을 같은 방향으로 실제로 지나쳤을 때만 (옆길 · 맞은편 · 교차로에서 스치는 건 통과 아님)
      const drovePast = along > 14 && Math.abs(lat) < 12 && this.passedStop(ctx, st, sim);
      this.fpT = !drovePast && this.farPast(ctx, st) ? (this.fpT || 0) + dt : 0;
      if (this.fpT > 5) {
        // 길을 돌아서 노선에 다시 들어왔을 때: 그 사이 정류장은 벌금 없이 조용히 건너뜀 (알림은 한 번만)
        this.onboard = this.onboard.map((d) => (d === this.idx ? this.idx + 1 : d)); for (const r of this.riders) if (r.dest === this.idx) r.dest = this.idx + 1;
        this.fpT = 4.5; this.skipQuiet = (this.skipQuiet || 0) + 1; this.skipT = 1.2;
        this.next();
        return;
      }
      if (drovePast) {
        const waiting = st.waiting;
        if (waiting > 0 || alighting > 0) { ctx.fine(200000, `무정차 통과! ${st.name}에 승객이 있었어요`, '🚏 무정차 통과'); this.stats.fines += 200000; this.stats.skipped++; this.stats.sat -= 10; this.onboard = this.onboard.map((d) => (d === this.idx ? this.idx + 1 : d)); for (const r of this.riders) if (r.dest === this.idx) r.dest = this.idx + 1; }
        else ctx.toast(`${st.name} — 타고 내릴 승객이 없어 통과`, 'info');
        this.next();
      }
    } else if (this.state === 'stopped') {
      this.stopT += dt;
      if (kmh > 3 && Math.abs(along) > tol + 3) { // 출발해버림
        if (this.story && !this.story.ok) { ctx.toast(`😢 ${this.story.who}이(가) 아직 자리에 앉지 못했는데 출발했어요`, 'warn', 3000); this.stats.sat -= 4; this.story = null; }
        const left = st.waiting + this.onboard.filter((d) => d === this.idx).length;
        if (left > 0) { ctx.fine(100000, '승객이 다 타거나 내리기 전에 출발했어요', '🚪 손님이 다 타기 전에 출발'); this.stats.fines += 100000; this.stats.sat -= 8; this.onboard = this.onboard.filter((d) => d !== this.idx); while (this.riderOut(this.idx)); }
        if (this.runner) this.missRunner(ctx, L);
        this.serve(left > 0);
        return;
      }
      this.boardT -= dt;
      // 🧓 승객 이야기: 가끔 특별한 손님이 타요 → 문 열고 조금 더 기다려 주면 칭찬 + 보너스
      if (this.storyAt !== this.idx) {
        this.storyAt = this.idx; this.story = null;
        if (st.waiting > 0 && Math.random() < 0.35) {
          const sp = STORIES[Math.floor(Math.random() * STORIES.length)];
          this.story = { ...sp, t: sp.wait, ok: false };
          ctx.toast(`${sp.icon} <b>${sp.who}</b> — ${sp.text}`, 'info', 4500);
        }
      }
      if (this.story && !this.story.ok && front.t > 0.9) {
        this.story.t -= dt;
        if (this.story.t <= 0) {
          this.story.ok = true;
          ctx.toast(`👍 ${this.story.thanks} <b>친절 보너스 +₩5,000</b>`, 'good', 3500);
          ctx.addMoney(5000, null); this.stats.sat += 4; this.stats.kind = (this.stats.kind || 0) + 1;
          if (ctx.save && ctx.save.stats) ctx.save.stats.kind = (ctx.save.stats.kind || 0) + 1;
          if (ctx.careerKind) ctx.careerKind();
        }
      }
      const list = this.waitPeds.get(st.id) || [];
      const signOk = !this.signMode || this.signMode === 'route' || this.signMode === 'turn';
      if (!signOk && front.t > 0.9 && st.waiting > 0 && this.signWarn !== this.idx) { this.signWarn = this.idx; ctx.toast(`🙅 손님: "이 버스 운행 안 해요?" — 행선지판이 '${this.signMode === 'end' ? '운행종료' : this.signMode === 'depot' ? '회송' : this.signMode === 'charter' ? '전세' : '시운전'}'이라 안 타요. 🎛 스위치판에서 노선으로 바꿔 주세요`, 'warn', 3600); }
      // 🚫 만차: 정원(앉은 자리 + 서서 가는 손님)이 차면 더 못 태워요 → 기다리는 손님은 다음 차를 타요
      const capN = obj.spec.cap || (obj.spec.low ? 60 : 48);
      if (front.t > 0.9 && st.waiting > 0 && this.onboard.length >= capN) {
        if (this.fullWarn !== this.idx) { this.fullWarn = this.idx; ctx.toast(`🚫 만차예요! (${capN}명) — 기다리던 손님 ${st.waiting}명은 다음 차를 타요`, 'warn', 3000); if (obj.setInner) obj.setInner('만차입니다 · 다음 차를 이용해 주세요'); this.stats.full = (this.stats.full || 0) + 1; }
        this.cleanupStop(st); st.waiting = 0;
      }
      if (signOk && front.t > 0.9 && st.waiting > 0 && this.boardT <= 0) {
        this.boardT = 1.0;
        st.waiting--;
        const ped = list.pop();
        const dest = Math.min(this.idx + 2 + Math.floor(Math.random() * 9), this.maxStops - 1); // 손님은 몇 정류장 타고 가요 (하차벨이 덜 자주)
        const rider = { dest, mesh: null, spot: null };
        if (dest > this.idx) { this.onboard.push(dest); this.riders.push(rider); }
        // 서서 가는 손님이 많아지면 기사님이 "안쪽으로 들어가 주세요"
        const seatsN = (obj.seatSpots || []).length || 25;
        if (this.onboard.length > seatsN + 4 && (!this.innerT || this.t - this.innerT > 60)) { this.innerT = this.t; if (ctx.bc && ctx.bc.driver) ctx.bc.driver('승객 여러분, 뒤쪽 안쪽으로 조금씩 들어가 주세요. 손잡이를 꼭 잡아 주세요.'); else ctx.audio.speak('안쪽으로 들어가 주세요', true); }
        if (ped) this.walkers.push({ mesh: ped.mesh, target: fd.clone(), phase: 0, mode: 'board', rider: dest > this.idx ? rider : null });
        this.stats.board++;
        if (ctx.quest) ctx.quest('pax', 1);
        if (ctx.save && ctx.save.stats) ctx.save.stats.pax = (ctx.save.stats.pax || 0) + 1;
        // 💳 교통카드 단말기: 정상 · 환승 · 청소년 · 어린이 · 잔액 부족(현금) · 이미 처리
        const rk = Math.random(), kind = rk < 0.2 ? 'transfer' : rk < 0.3 ? 'teen' : rk < 0.35 ? 'child' : rk < 0.41 ? 'low' : rk < 0.45 ? 'dup' : 'ok';
        const base = busFare(), r10 = (x) => Math.round(x / 10) * 10;
        const fare = kind === 'transfer' ? 0 : kind === 'teen' ? r10(base * 0.6) : kind === 'child' ? r10(base * 0.37) : kind === 'low' ? base + 100 : base;
        if (ctx.audio.card) ctx.audio.card(kind); else ctx.audio.beep();
        if (kind === 'low') { this.boardT = 2.4; setTimeout(() => { try { ctx.audio.coin(); } catch (e) { /* */ } }, 1300); ctx.toast('💳 "잔액이 부족합니다" — 손님이 현금으로 냈어요 💵', 'info', 2200); }
        else if (kind === 'dup') this.boardT = 1.5;
        this.stats.cards = this.stats.cards || {}; this.stats.cards[kind] = (this.stats.cards[kind] || 0) + 1;
        if (fare > 0 && !(ctx.careerFare && ctx.careerFare(fare))) ctx.addMoney(fare, null); // 내 회사 버스면 요금은 회사 돈으로
        this.stats.earned += fare; this.stats.fare = (this.stats.fare || 0) + fare;
      }
      const rearOpen = rear.t > 0.9;
      if (rearOpen && this.boardT <= 0) {
        const k = this.onboard.indexOf(this.idx);
        if (k >= 0) {
          this.onboard.splice(k, 1);
          this.riderOut(this.idx);
          this.boardT = 0.8;
          const rp = this.doorWorld('rear');
          const m = buildPed(Math.random());
          m.position.set(rp.x, 0.2, rp.z);
          ctx.scene.add(m);
          this.walkers.push({ mesh: m, dir: { x: L.right.x, z: L.right.z }, phase: 0, mode: 'alight', t: 0 });
          this.stats.alight++;
          if (ctx.audio.card) ctx.audio.card(Math.random() < 0.85 ? 'alight' : Math.random() < 0.5 ? 'transfer' : 'dup'); // 내릴 때도 뒷문 단말기에 찍어요
        }
      }
      const pending = st.waiting + this.onboard.filter((d) => d === this.idx).length;
      // 🏃 다 타고 문을 닫으려는데 뒤에서 뛰어오는 손님
      if (pending === 0 && this.runFor !== this.idx && this.stopT > 1.0) {
        this.runFor = this.idx;
        if (!this.opts.precision && Math.random() < 0.3) this.spawnRunner(ctx, st);
      }
      if (this.runner) this.updateRunner(dt, ctx, st, fd, front);
      if (pending === 0 && !this.runner && front.t < 0.05 && rear.t < 0.05 && this.stopT > 1.5) this.serve(false);
      else if (this.runner) ctx.hint(front.t > 0.5 ? '🏃 손님이 뛰어오고 있어요 — 조금만 기다려 주세요' : (PADS() ? '🏃 뛰어오는 손님! 앞문을 열고 기다려요 · 그냥 출발해도 돼요' : '🏃 뛰어오는 손님! 1: 앞문 열고 기다리기 · 그냥 출발해도 돼요'));
      else if (pending === 0 && this.stopT > 2 && (front.t > 0.5 || rear.t > 0.5)) ctx.hint(PADS() ? '승객이 모두 타고 내렸어요. 문 버튼으로 문을 닫고 출발하세요' : '승객이 모두 타고 내렸어요. 문을 닫고(1, 2) 출발하세요');
      else if (st.waiting > 0 && front.t < 0.5) ctx.hint(PADS() ? '아래 앞문 버튼을 눌러 문을 열어요 (승차)' : '1: 앞문 열기 (승차)');
      else if (this.onboard.includes(this.idx) && rear.t < 0.5) ctx.hint('2: 뒷문 열기 (하차)');
    }
    // 걸어가는 승객 애니메이션
    for (let i = this.walkers.length - 1; i >= 0; i--) {
      const w = this.walkers[i];
      w.phase += dt * 7;
      if (w.mode === 'board') {
        const p = w.mesh.position, tx = w.target.x - p.x, tz = w.target.z - p.z, d = Math.hypot(tx, tz);
        if (d < 0.6) { this.walkers.splice(i, 1); if (w.rider && this.riders.includes(w.rider)) this.riderIn(w.rider, w.mesh); else ctx.scene.remove(w.mesh); continue; }
        p.x += (tx / d) * 1.8 * dt; p.z += (tz / d) * 1.8 * dt; w.mesh.rotation.y = Math.atan2(tx, tz);
      } else if (w.mode === 'inside') {
        // 차 안 통로 걷기 (버스 기준 좌표)
        const o = ctx.P.obj, p = w.mesh.position, tgt = w.path[0];
        const tx = tgt[0] - p.x, tz = tgt[1] - p.z, d = Math.hypot(tx, tz);
        if (d < 0.08) {
          w.path.shift();
          if (!w.path.length) {
            this.walkers.splice(i, 1);
            const sp = w.rider.spot, sc = w.mesh.scale.x;
            if (sp && !sp.stand) { sitPed(w.mesh, true); w.mesh.position.set(sp.x, sp.y - 0.88 * sc, sp.z); w.mesh.rotation.y = 0; }
            else { animPed(w.mesh, 0, false); w.mesh.rotation.y = Math.random() < 0.6 ? Math.PI : Math.PI / 2 * (Math.random() < 0.5 ? 1 : -1); holdPed(w.mesh, true); }
            continue;
          }
        } else { const st = Math.min(d, 1.3 * dt); p.x += (tx / d) * st; p.z += (tz / d) * st; w.mesh.rotation.y = Math.atan2(tx, tz); }
        p.y = o.floorAt ? o.floorAt(p.z) : p.y;
      } else {
        w.t += dt; const p = w.mesh.position; p.x += w.dir.x * 1.4 * dt; p.z += w.dir.z * 1.4 * dt; w.mesh.rotation.y = Math.atan2(w.dir.x, w.dir.z);
        if (w.t > 5) { ctx.scene.remove(w.mesh); this.walkers.splice(i, 1); continue; }
      }
      animPed(w.mesh, w.phase, true);
    }
    for (const list of this.waitPeds.values()) for (const p of list) { p.phase += dt; p.mesh.rotation.y += Math.sin(p.phase * 0.5) * 0.002; }

    // 승객 만족도 (급가속/급제동)
    // 🧍 서서 가는 손님: 가속 · 감속 · 커브에 따라 몸이 흔들려요 (급정거면 크게 휘청)
    if (this.riders.length) {
      const fwd = clamp(-(sim.accel || 0) * 0.035, -0.32, 0.32), side = clamp((sim.yawRate || 0) * (sim.vl || 0) * 0.02, -0.2, 0.2), wob = Math.sin(this.t * 2.3) * 0.015 * Math.min(1, sim.kmh / 30);
      for (const r of this.riders) { if (!r.mesh || !r.spot || !r.spot.stand || r.mesh.parent !== obj.body) continue; const ry = r.mesh.rotation.y, c = Math.cos(ry), s2 = Math.sin(ry); r.mesh.rotation.x = lerpN(r.mesh.rotation.x, (fwd * c - side * s2) + wob, Math.min(1, dt * 6)); r.mesh.rotation.z = lerpN(r.mesh.rotation.z, (fwd * s2 + side * c) * 0.8, Math.min(1, dt * 6)); }
    }
    // 😣 급가속·급정거: 순간 튀는 값(충돌·요철)은 무시하고 부드럽게 거른 가속도로 판단, 한 번에 조금씩만 깎아요
    this.accS = (this.accS || 0) + (Math.abs(sim.accel) - (this.accS || 0)) * Math.min(1, dt * 4);
    const autoOn = !!(ctx.autod && ctx.autod.active);
    if (this.onboard.length && !autoOn && this.accS > 3.6 && (!this.jerkT || this.t - this.jerkT > 5)) {
      this.jerkT = this.t; this.stats.sat -= 3;
      ctx.toast('😣 승객들이 휘청였어요! 부드럽게 운전해 주세요', 'warn');
    }
    // 부드럽게 달리면 만족도가 천천히 회복돼요
    if (this.accS < 2 && this.state === 'drive') this.stats.sat += dt * 0.25;
    this.stats.sat = clamp(this.stats.sat, 0, 100);

    // HUD
    if (this.gap) { try { this.gap.update(dt, sim.x, sim.z, ctx.traffic, sim.heading); } catch (e) { this.gap = null; } }
    if (this.gap && this.gap.info && this.gap.info.term && !this.depToast) { this.depToast = true; const T = this.gap.info.term; ctx.toast(`🕐 ${this.no}번 이번 차 <b>${T.dep} 출발</b> · 배차 ${this.gap.info.interval}분${T.next ? ` · 다음 차 ${T.next}` : ' · 막차'}${this.gap.info.first ? ' · 오늘 첫차' : ''}`, 'info', 5000); }
    const guide = this.guide(ctx);
    const sched = this.opts.schedule && this.schedule[this.idx] !== undefined ? this.t - this.schedule[this.idx] : null;
    ctx.setMission(`
      <div class="m-route" style="background:${this.route.color}">${this.no}</div>
      <div class="m-body">
        <div class="m-title">${this.title} · ${this.route.name}</div>
        <div class="m-main">다음 정류장 <b>${st.name}</b> <span class="m-dist">${this.state === 'stopped' ? '정차 중' : (() => { const rd = this.ai && this.ai.routeDist, d = rd > 0 ? rd : ctx.road && ctx.road.link ? Math.max(0, -along) : dist; return d >= 1000 ? (d / 1000).toFixed(1) + 'km' : Math.round(d) + 'm'; })()}</span>${this.bell ? ' <span class="bell bell-s">🔔 내려요</span>' : ''}</div>
        <div class="m-sub">${guide}</div>
        <div class="m-stats">💳 ${won(busFare())} · 🧍 대기 ${st.waiting} · 🚌 탑승 ${this.onboard.length} · 정류장 ${this.idx}/${this.maxStops}${this.bell ? ' · <span class="bell">🔔 하차벨</span>' : ''}${sched !== null ? ` · ⏱️ ${sched > 0 ? '+' : ''}${Math.round(sched)}초` : ''}${this.opts.schedule ? ` · 😊 ${Math.round(this.stats.sat)}%` : ''}</div>
        ${this.gap ? this.gap.html() : ''}
      </div>`);
  }
  // ---- 🏃 뛰어오는 손님 ----
  spawnRunner(ctx, st) {
    const L = st.link, m = buildPed(Math.random());
    const back = 26 + Math.random() * 10;
    m.position.set(st.wait.x - L.dir.x * back + L.right.x * 0.4, 0.17, st.wait.z - L.dir.z * back + L.right.z * 0.4);
    ctx.scene.add(m);
    this.runner = { mesh: m, phase: 0, waitT: 0, said: false };
    ctx.audio.speak('잠깐만요!', true);
    ctx.toast('🏃 뒤에서 손님이 "잠깐만요!" 하고 뛰어와요 — 앞문(1)을 열고 기다려 줄까요? 그냥 출발해도 돼요', 'info', 4200);
  }
  updateRunner(dt, ctx, st, fd, front) {
    const R = this.runner, p = R.mesh.position, tx = fd.x - p.x, tz = fd.z - p.z, d = Math.hypot(tx, tz);
    if (d > 1.4) { const v = 3.4; p.x += (tx / d) * v * dt; p.z += (tz / d) * v * dt; R.mesh.rotation.y = Math.atan2(tx, tz); R.phase += dt * 11; animPed(R.mesh, R.phase, true); return; }
    animPed(R.mesh, 0, false);
    if (front.t > 0.9) {
      // 문이 열려 있으면 탑승 → 일반 승객처럼 카드 찍고 타요
      const list = this.waitPeds.get(st.id) || []; list.push({ mesh: R.mesh, phase: 0 }); this.waitPeds.set(st.id, list);
      st.waiting++; this.runner = null;
      this.stats.sat += 3; this.stats.kind = (this.stats.kind || 0) + 1;
      ctx.addMoney(3000, null);
      ctx.toast('🙇 "기사님 감사합니다!" — 기다려 준 친절 보너스 +₩3,000', 'good', 2800);
      if (ctx.careerKind) ctx.careerKind();
    } else if (!R.said) { R.said = true; ctx.toast(PADS() ? '🚪 손님이 앞문 앞에서 기다려요 (앞문 버튼)' : '🚪 손님이 앞문 앞에서 기다려요 (1: 앞문 열기)', 'info', 2200); }
  }
  missRunner(ctx, L) {
    const R = this.runner; this.runner = null; if (!R) return;
    this.walkers.push({ mesh: R.mesh, dir: { x: L.right.x, z: L.right.z }, phase: 0, mode: 'alight', t: 0 });
    this.stats.sat -= 2;
    ctx.toast('😮‍💨 손님이 버스를 놓쳤어요… (출발은 괜찮아요, 다음 차를 타요)', 'info', 2400);
  }
  // ---- 🚗 정류장 앞 불법 주차 ----
  parkedCar(ctx, st, dist, dt = 1 / 60) {
    const L = st.link;
    if (this.parkFor !== this.idx && dist < 260 && !this.parked) { // 앞 정류장 차가 아직 있으면 그 차부터 치우고 (겹쳐 만들면 옛 차가 길에 남아요)
      this.parkFor = this.idx;
      if (!this.opts.precision && !L.cbus && L.n >= 2 && this.idx > 0 && Math.random() < 0.25) { // (첫 정류장은 빼요: 차고지에서 크게 돌아 나오는 길을 그 차가 막아서 버스가 못 나왔어요)
        const spec = CARS[Math.floor(Math.random() * CARS.length)];
        if (spec && spec.type !== 'bus' && spec.len < 5.6) {
          const obj = buildVehicle(spec, { color: TRAFFIC_PAINTS[Math.floor(Math.random() * TRAFFIC_PAINTS.length)], lod: true });
          const s = st.s + 3.2 + spec.len / 2, p = lanePos(L, L.n - 1, s), sh = 0.5; // 정지 표시에 딱 맞춰 서도 버스 코가 닿지 않게 (앞문 앞으로 코가 1.6m쯤 나와요)
          const x = p.x + L.right.x * sh, z = p.z + L.right.z * sh;
          obj.group.position.set(x, 0, z); obj.group.rotation.y = L.heading; ctx.scene.add(obj.group);
          const col = addOBox(x, z, spec.wid / 2, spec.len / 2, L.heading, 'car');
          this.parked = { idx: this.idx, obj, col, x, z, warned: false, t: 0, run: Math.max(6, (L.s1 ?? L.len) - s) };
          this.obst = [{ x, z, fx: L.dir.x, fz: L.dir.z, v: 0, len: spec.len, wid: spec.wid, heading: L.heading, active: true }];
        }
      }
    }
    const pk = this.parked; if (!pk) return;
    pk.t += dt;
    // 비상등 깜빡
    const on = Math.floor(performance.now() / 450) % 2 === 0;
    const lm = pk.obj.lights; if (lm && lm.indL && lm.indR) { lm.indL.emissiveIntensity = on ? 2.5 : 0; lm.indR.emissiveIntensity = on ? 2.5 : 0; }
    if (pk.idx === this.idx && !pk.warned && dist < 130) { pk.warned = true; ctx.toast(`🚗⚠️ ${st.name} 정류장 앞에 불법 주차 차량! 2차로에 세워 주세요`, 'warn', 3200); }
    const P = ctx.P.sim, o = this.obst && this.obst[0], dx = pk.x - P.x, dz = pk.z - P.z, d = Math.hypot(dx, dz);
    if (!pk.go) { // 뒤에서 12초쯤 기다리거나 빵빵 하면 운전자가 돌아와서 차를 빼요
      const al = dx * Math.sin(P.heading) + dz * Math.cos(P.heading), la = Math.abs(dx * Math.cos(P.heading) - dz * Math.sin(P.heading));
      const near = al > 0 && al < 24 && la < 3.6;
      if (near && Math.abs(P.vl) < 0.4 && this.state === 'drive') pk.wait = (pk.wait || 0) + dt; // (화면이 느린 태블릿에서도 12초: 예전엔 프레임 수로 세어 20~30초가 걸렸고, 그 사이 자율주행이 '앞이 막혔다'며 꺼졌어요)
      if (near && ctx.audio && performance.now() - (ctx.audio.hornAt || -1e9) < 600) pk.wait = Math.max(pk.wait || 0, 11);
      if (pk.wait > 12) { pk.go = 1; pk.v = 0; pk.L = Math.min(pk.run, 90); removeCollider(pk.col); ctx.toast('🙇 운전자가 돌아와서 차를 뺐어요', 'info', 2600); }
    } else if (o) {
      pk.v = Math.min(12, pk.v + 1.9 * dt); const st2 = pk.v * dt; pk.x += o.fx * st2; pk.z += o.fz * st2; pk.gone = (pk.gone || 0) + st2;
      o.x = pk.x; o.z = pk.z; o.v = pk.v; pk.obj.group.position.x = pk.x; pk.obj.group.position.z = pk.z;
      if (pk.gone > pk.L) { this.clearParked(ctx.scene); return; }
    }
    if (pk.idx !== this.idx && d > 140) this.clearParked(ctx.scene);
  }
  clearParked(scene) {
    const pk = this.parked; if (!pk) return;
    scene.remove(pk.obj.group); if (!pk.go) removeCollider(pk.col); this.parked = null; this.obst = null;
  }
  // ---- 📩 배차실 지시 문자 ----
  dispatch(ctx, text, tip = '') {
    const now = new Date(), hh = String(now.getHours()).padStart(2, '0'), mm = String(now.getMinutes()).padStart(2, '0');
    this.disp = { text, time: `${hh}:${mm}`, t: this.t };
    ctx.audio.msg && ctx.audio.msg();
    ctx.toast(`📩 배차실: ${text}${tip}`, 'info', tip ? 6000 : 4500);
  }
  dispatchTick(dt, ctx) {
    if (this.opts.precision) return;
    const I = this.gap && this.gap.info, k = I && I.adv && !I.term ? I.adv.k : '';
    if (k !== this.lastAdv) {
      this.lastAdv = k;
      if (k && (!this.advT || this.t - this.advT > 45)) {
        this.advT = this.t;
        const fm = I.front && !I.front.none ? Math.max(1, Math.round(I.front.min)) : 0, rm = I.rear && !I.rear.none && !I.rear.depot ? Math.max(1, Math.round(I.rear.min)) : 0;
        this.dispatch(ctx, k === 'slow' ? `앞차와 ${fm}분 — 간격이 좁습니다. 천천히 운행 바랍니다 (배차 ${Math.round(I.interval)}분)` : `뒷차가 ${rm || '곧'}${rm ? '분' : ''} 뒤에 붙었습니다. 조금 서둘러 운행 바랍니다`, k === 'slow' && ctx.kbTip ? ctx.kbTip() : '');
      }
    }
    // 가끔 오는 지시 · 안내
    this.dispT = (this.dispT ?? 60 + Math.random() * 60) - dt;
    if (this.dispT <= 0) {
      this.dispT = 110 + Math.random() * 120;
      const R = this.route, nx = R.stops[Math.min(this.idx + 1, R.stops.length - 1)], n2 = R.stops[Math.min(this.idx + 2, R.stops.length - 1)];
      const msgs = [
        `${nx.name} 정류장 대기 승객 많음 — "안쪽으로 들어가 주세요" 안내 부탁드립니다`,
        `${n2.name} 부근 도로 공사 중 — 서행 운전 바랍니다`,
        '차내 온도 확인 바랍니다 (냉난방)',
        `${nx.name}에서 휠체어 승객 탑승 예정 — 경사판 준비 바랍니다`,
        '급출발 · 급정거 금지 — 서 있는 승객 안전 유의',
        '비 예보 — 정류장 정차 시 미끄럼 주의 안내 바랍니다',
        '운행 기록계 정상 수신 중입니다. 안전 운행 바랍니다',
      ];
      this.dispatch(ctx, msgs[Math.floor(Math.random() * msgs.length)]);
    }
    if (this.idx === this.maxStops - 2 && this.termMsg !== this.idx && this.state === 'drive') {
      this.termMsg = this.idx;
      this.dispatch(ctx, '다음이 종점입니다. 도착 후 회차지에서 5분 대기 · 행선지판을 "회차"로 바꿔 주세요 (🎛 스위치)');
    }
  }
  // 정류장을 놓치고 노선을 따라 한참 더 갔으면 (다음 정류장으로 넘김)
  farPast(ctx, st) {
    const info = ctx.road, R = this.route;
    if (!info || !info.link) return false;
    // 차고지에서 첫 정류장으로 가는 길에 노선 뒤쪽 길을 밟는 건 '지나친' 게 아님
    if (this.idx === 0 && this.sawLink !== 0) return false;
    const sk = R.links.indexOf(st.link), n = R.links.length, sm = ctx.P.sim;
    if (sk < 0 || Math.abs(sm.kmh) < 5 || Math.sin(sm.heading) * info.link.dir.x + Math.cos(sm.heading) * info.link.dir.z < 0.6) return false; // 맞은편 차로로 잠깐 잡힌 건 아님
    let past = false;
    for (let k = R.links.indexOf(info.link); k >= 0; k = R.links.indexOf(info.link, k + 1)) { // 같은 길을 두 번 지나는 노선: 정류장 앞쪽 자리가 하나라도 있으면 아직 가는 중
      if (k <= sk && !(k < n * 0.12 && sk > n * 0.88)) return false;
      const d = (k - sk + n) % n; if (d >= 6 && d <= Math.min(60, Math.floor(n * 0.4))) past = true;
    }
    return past;
  }
  passedStop(ctx, st, sim) {
    const L = st.link, hd = Math.sin(sim.heading) * L.dir.x + Math.cos(sim.heading) * L.dir.z;
    if (hd < 0.3) return false; // 반대 방향 · 옆으로 가로지르는 중
    const info = ctx.road, R = this.route;
    if (!info || !info.link) return false;
    if (info.link === L) { this.sawLink = this.idx; return true; }
    if (this.sawLink !== this.idx) return false; // 정류장 길을 실제로 달린 적이 없으면 (옆길로 돌아 들어옴) 통과 아님
    // 노선 순서상 정류장 길 바로 다음 몇 개 길에 있을 때만
    const sk = R.links.indexOf(L), k = R.links.indexOf(info.link);
    if (sk < 0 || k < 0) return false;
    const d = (k - sk + R.links.length) % R.links.length;
    return d > 0 && d <= 4;
  }
  guide(ctx) {
    if (this.home) return `🅿️ 회송 중 — ${this.home.name}까지 ${Math.round(this.homeD || 0)}m (내비를 따라가요)`;
    const info = ctx.road;
    const R = this.route;
    if (!info || !info.link) return this.idx === 0 && !this.stats.stops ? '🅿️ 차고지에서 나가요 — 지도의 파란 길을 따라 첫 정류장으로' : '노선 경로로 돌아가세요 (지도의 노선 색 선을 따라가요)';
    const k = R.links.indexOf(info.link);
    if (k < 0) return '노선을 벗어났어요! 지도의 노선 색 선으로 돌아가세요';
    if (info.link.cbus && info.lane !== 0) return '🔴 1차로(빨간 중앙버스전용차로)로 들어가세요 — 정류장이 도로 가운데 섬에 있어요';
    // 회전 안내는 내비와 똑같이 (길이 살짝 굽은 것을 좌회전으로 말하지 않게)
    const ni = ctx.navInfo && ctx.navInfo(), t = ni && ni.m, far = ni ? ni.dNext : 1e9, m = (d) => (d < 1000 ? Math.max(10, Math.round(d / 10) * 10) + 'm' : (d / 1000).toFixed(1) + 'km');
    const left = t && (t.t === 'L' || t.t === 'U' || t.t === 'KL'), right = t && (t.t === 'R' || t.t === 'KR');
    if (left && far < 300) return `${m(far)} 앞 교차로에서 ⬅ ${t.t === 'U' ? '유턴' : '좌회전'}${!info.link.cbus && info.link.n > 1 && info.lane !== 0 ? ' (1차로로)' : ''}`;
    if (!info.link.cbus && info.lane !== info.link.n - 1 && info.link.n > 1) return '오른쪽 끝 차로(버스전용차로)로 주행하세요';
    if (left || right) return `${m(far)} 앞 교차로에서 ${left ? '⬅ ' + (t.t === 'U' ? '유턴' : '좌회전') : '우회전 ➡'}`;
    return t && t.t === 'G' ? `${m(far)} 앞 정류장까지 ⬆ 직진` : '⬆ 직진하세요';
  }
  serve(departed) {
    const ctx = this.ctx, st = this.stop;
    this.stats.stops++;
    if (!departed && ctx.quest) ctx.quest('stops', 1);
    if (!departed) { ctx.addMoney(300000, `${st.name} 정류장 운행 완료`); this.stats.earned += 300000; }
    st.waiting = 0;
    this.cleanupStop(st);
    this.next();
  }
  // 🅿️ 마지막 정류장 뒤: 회송 → 차고지 입고까지 해야 끝나요
  goHome() {
    const ctx = this.ctx, R = this.route, last = R.stops[Math.min(R.stops.length - 1, this.maxStops - 1)];
    const at = last ? last.door : { x: ctx.P.sim.x, z: ctx.P.sim.z };
    // 가까운(4km) 회사 차고지 → 없으면 처음 출발한 차고지가 가까우면 거기 → 아니면 종점 차고지(종점 정류장 조금 앞)
    // 종점 가까이(600m) 차고지 → 출발한 차고지가 가까우면 거기 → 종점 근처에 기점 차고지를 세움 → 4km 안 회사 차고지
    // 가는 길이 3km를 넘거나(유턴 · 머리핀 모퉁이는 더 멀게 침) 빙 돌아야만 닿는 차고지는 빼요 → 종점 길가에서 끝
    //  (지도 끝에서 끝나는 노선: 버스가 마을 골목을 돌아 나오다 멈춰 서던 문제)
    const ok = (z) => {
      if (!z || !z.yard || z.term || !last) return z || null;
      try { if (yardBlocked(z.yard, false, ctx.P.sim)) return null; } catch (e) { /* 무시 */ } // 마당 길이 건물에 막힌 차고지 (마을720번 광천동)
      let l = driveLen(z.yard.L, z.yard.gateS, last, false, true); if (l >= 1e8) l = driveLen(z.yard.L, z.yard.gateS, last, false, true, 60000);
      if (l > 3000) return null;
      // 길 안내(큰 차는 유턴 · 좁은 골목을 피해 감)로는 한참 돌아야 하는 곳도 빼요 — 79번이 회송으로 23km를 돌던 문제
      const sim = ctx.P.sim, Y = z.yard, n = ctx.navLen ? ctx.navLen({ x: sim.x, z: sim.z, heading: sim.heading }, { x: z.spawn.x, z: z.spawn.z, link: Y.L, ls: clamp(Y.gateS, (Y.L.s0 || 0) + 3, (Y.L.s1 ?? Y.L.len) - 3), auto: true }) : 0;
      // 코앞(곧게 잰 거리의 6배 넘게 · 1.2km 넘게 돌아야 닿는) 차고지도 빼요: 들어가는 방향이 반대라 한참 돌아야 하는 곳 → 종점 길가에서 끝 (48번: 171m 앞 차고지에 1.8km를 돌아 들어감)
      if (n > 1200 && n > Math.hypot(z.spawn.x - sim.x, z.spawn.z - sim.z) * 6) return null;
      return n <= 4500 ? z : null;
    };
    let dep = ok(last && pickDepot(R, last, `${String(last.name || '종점').replace(/\s*\(.*\)$/, '')} 차고지`, false, null)) || ok(findDepot(R, at, false, 600));
    if (!dep && this.depot && !this.depot.term && Math.hypot(this.depot.spawn.x - at.x, this.depot.spawn.z - at.z) < 1500) dep = ok(this.depot);
    if (!dep && last && mkDep(R)) dep = ok(mkDep(R)(`${Math.round(at.x / 300)}:${Math.round(at.z / 300)}`, `${String(last.name || '종점').replace(/\s*\(.*\)$/, '')} 차고지`, at, R.color));
    if (!dep) dep = ok(findDepot(R, at, false, 4000));
    if (!dep && last && mkDep(R)) dep = ok(mkDep(R)(`${Math.round(at.x / 300)}:${Math.round(at.z / 300)}:w`, `${String(last.name || '종점').replace(/\s*\(.*\)$/, '')} 차고지`, at, R.color, null, 1600));
    //  (출발한 곳이 길가 회차지였으면 거기로 돌아가지 않아요: 93번이 종점에서 5.6km를 되돌아가 출발한 길가에 섰어요 → 종점 앞 길가에서 끝)
    if (!dep && this.depot && !this.depot.term && Math.hypot(this.depot.spawn.x - at.x, this.depot.spawn.z - at.z) < 4000) dep = ok(this.depot);
    if (!dep && last) {
      // 길가 종점 자리: 마지막 정류장 45m 앞. 그런데 버스가 정류장을 서지 않고 지나쳤거나(탈 · 내릴 손님이 없을 때) 정류장이 길 끝에 붙어 있어
      //  그 자리가 코앞 · 뒤쪽이면, 지금 달리는 길 앞쪽의 평평한 길가로 잡아요 (187번: 지나친 자리로 돌아가려고 4.6km를 돌다 길을 벗어났어요)
      const sim = ctx.P.sim, L0 = ctx.road && ctx.road.link, s0 = L0 ? (sim.x - L0.from.x) * L0.dir.x + (sim.z - L0.from.z) * L0.dir.z : 0, sT = Math.min(last.link.s1 - 4, last.s + 45), v = Math.abs(sim.kmh);
      if (L0 && (L0 !== last.link ? v > 5 : sT - s0 < 12 + v * 1.2)) { const t = roadsideAhead(L0, s0); if (t) dep = termDepot(`${last.name} 종점 차고지`, t.L, t.s); }
      if (!dep) dep = termDepot(`${last.name} 종점 차고지`, last.link, sT);
    }
    if (!dep) return false;
    this.home = dep; this.state = 'home'; this.homeT = 0;
    // 마지막 정류장 앞 불법 주차 차는 치워요: 회송 길에는 그 차를 빼 줄 사람이 없어서(정류장 처리가 끝남) 길가 종점으로 가는 자율주행이 그 뒤에서 끝없이 서 있었어요 (197번 삼도초교)
    if (this.parked) this.clearParked(ctx.scene);
    const obj = ctx.P.obj; if (obj.setSign) obj.setSign(R.id, '회송 · 차고지', R.color); if (obj.setInner) obj.setInner('회송 차량입니다');
    const km = Math.hypot(dep.spawn.x - ctx.P.sim.x, dep.spawn.z - ctx.P.sim.z) / 1000;
    ctx.toast(`🏁 마지막 정류장까지 운행 끝! 이제 <b>회송</b> — 🅿️ <b>${dep.name}</b>로 돌아가 주차하면 끝나요 (약 ${km.toFixed(1)}km)`, 'good', 5500);
    return true;
  }
  homeTick(dt, ctx) {
    const sim = ctx.P.sim, d = Math.hypot(this.home.spawn.x - sim.x, this.home.spawn.z - sim.z);
    this.homeD = d; this.homeT += dt;
    // (길가 종점: 자리를 조금 지나쳐 섰어도(90m 안) 4초 넘게 서 있으면 끝 — 안내가 자리 앞에서 먼저 끝나 버스가 60m를 지나쳐 서고는 운행이 안 끝나던 일이 있었어요: 51번)
    this.homeStill = Math.abs(sim.kmh) < 2 ? (this.homeStill || 0) + dt : 0;
    //  (그래도 3분 넘게 못 끝내고 근처(400m)에 서 있으면 거기서 끝내요)
    if ((d < (this.home.term ? 34 : 16) && Math.abs(sim.kmh) < 2) || (this.home.term && this.homeStill > 4 && (d < 90 || (d < 400 && this.homeT > 200)))) { this.stats.home = true; /* 길가 종점은 칸이 없으니 그 근처(34m)에 서면 끝 */ ctx.toast(`🅿️ ${this.home.name} 입고 완료! 수고했어요`, 'good', 3000); return this.finish(); }
    // 가까이 와서(둘레 건물을 다 불러온 뒤) 마당 길이 건물에 막혀 있으면 길가에 세우고 끝내요
    if (!this.home.term && this.home.yard && d < 170 && !this.homeChk) { this.homeChk = true; try { if (yardBlocked(this.home.yard, false, sim)) { const L = ctx.road && ctx.road.link, t = L && roadsideAhead(L, (sim.x - L.from.x) * L.dir.x + (sim.z - L.from.z) * L.dir.z); if (t) { this.homeMissed = true; this.home = termDepot(`${String(this.home.name).replace(/ 차고지$/, '')} 앞 길가`, t.L, t.s); this.homeNear = false; ctx.toast('🅿️ 차고지 마당이 막혀 있어요 — 앞쪽 <b>길가</b>에 세우면 운행이 끝나요', 'info', 4500); return; } } } catch (e) { /* 무시 */ } }
    if (d < 60 && !this.homeNear) { this.homeNear = true; this.homeNearT = this.homeT; ctx.toast('🅿️ 차고지 다 왔어요 — 주차 칸에 천천히 세워요', 'info', 2600); }
    // 차고지 앞까지 온 뒤 4분이 지나도 못 들어갔거나(입구를 놓치고 멀어짐), 10분이 지나도 못 닿았으면: 지금 달리는 길 앞쪽 길가에 세우고 끝내요
    //  (자율주행이 입구를 놓치고 동네를 한없이 도는 일이 없게 — 입구 방향을 맞추려고 한 블록 도는 것은 그대로 기다려 줘요)
    if (!this.home.term && !this.homeMissed && ((this.homeNear && d > 140 && this.homeT - this.homeNearT > 240) || this.homeT > 600)) {
      const L = ctx.road && ctx.road.link, t = L && roadsideAhead(L, (sim.x - L.from.x) * L.dir.x + (sim.z - L.from.z) * L.dir.z);
      if (t) {
        this.homeMissed = true; this.home = termDepot(`${String(this.home.name).replace(/ 차고지$/, '')} 앞 길가`, t.L, t.s); this.homeNear = false;
        ctx.toast('🅿️ 차고지 입구를 지나쳤어요 — 앞쪽 <b>길가</b>에 세우면 운행이 끝나요', 'info', 4500);
      }
    }
  }
  next() {
    this.state = 'drive'; this.bell = false;
    this.idx++;
    if (this.idx >= this.maxStops) { if (!this.home && !this.opts.precision && !this.opts.noDepot && this.goHome()) return; return this.finish(); }
    if (this.stop.waiting === 0 && Math.random() < (this.opts.shift ? 0.2 : 0.35)) this.stop.waiting = Math.round((1 + Math.floor(Math.random() * (this.opts.shift ? 2 : 3))) * evMul());
    this.announce(false);
  }
  finish() {
    const ctx = this.ctx;
    this.done = true;
    let bonus = this.opts.precision ? 0 : 3000000;
    let grade = '';
    if (this.opts.precision) {
      const avg = this.stats.prec.length ? this.stats.prec.reduce((a, b) => a + b, 0) / this.stats.prec.length : 0;
      grade = avg >= 90 ? 'S' : avg >= 75 ? 'A' : avg >= 55 ? 'B' : 'C';
      bonus = { S: 5000000, A: 3000000, B: 1500000, C: 500000 }[grade];
    }
    if (this.opts.schedule) { bonus = Math.round(bonus * (0.4 + this.stats.sat / 100)); grade = this.stats.sat >= 85 ? 'S' : this.stats.sat >= 65 ? 'A' : this.stats.sat >= 45 ? 'B' : 'C'; }
    ctx.addMoney(bonus, '운행 완료 보너스');
    this.stats.earned += bonus;
    let shiftPay = 0;
    if (this.opts.shift) { shiftPay = Math.round(bonus * 0.5); ctx.addMoney(shiftPay, this.opts.shift === 'first' ? '🌅 첫차 새벽 수당' : '🌙 막차 야간 수당'); this.stats.earned += shiftPay; }
    // 실제 노선 완주 배지
    if (this.route.real && ctx.save) { const D = ctx.save.realDone || (ctx.save.realDone = {}); D[this.route.id] = (D[this.route.id] || 0) + 1; }
    // 🏆 오늘의 도전 · 🏁 노선 최고 기록
    const avgAll = this.stats.prec.length ? this.stats.prec.reduce((a, b) => a + b, 0) / this.stats.prec.length : 0;
    const rKey = `${this.route.region || 'gj'}:${this.route.id}:${this.route.dir || 0}${this.opts.precision ? ':p' : ''}`;
    const bt = bestTime(rKey, this.t);
    const mmss = (t) => `${Math.floor(t / 60)}분 ${String(Math.floor(t % 60)).padStart(2, '0')}초`;
    this.bestRow = ['🏁 걸린 시간', `${mmss(this.t)}${bt.better ? (bt.old ? ` · 🎉 새 기록! (전 ${mmss(bt.old)})` : ' · 첫 기록') : ` · 최고 ${mmss(bt.old)}`}`];
    setTimeout(() => dispatchEvent(new CustomEvent('rk-run', { detail: { rid: rKey.replace(/:p$/, ''), board: this.stats.board, fines: this.stats.fines, avg: avgAll, express: !!this.route.express, precision: !!this.opts.precision } })), 80);
    if (this.opts.story) {
      const avg = this.stats.prec.length ? this.stats.prec.reduce((a, b) => a + b, 0) / this.stats.prec.length : 0;
      setTimeout(() => dispatchEvent(new CustomEvent('rk-story', { detail: this.opts.precision ? { k: 'busTest', avg } : { k: 'shiftEnd', board: this.stats.board, sat: this.stats.sat, fines: this.stats.fines } })), 50);
    }
    ctx.summary({
      title: `${this.title} 완료!`, grade,
      rows: [['노선', this.route.name], ['정차한 정류장', this.stats.stops + '곳'], ['승차 승객', this.stats.board + '명'], ['하차 승객', this.stats.alight + '명'],
        ...(this.opts.precision ? [['평균 정차 정확도', (this.stats.prec.reduce((a, b) => a + b, 0) / Math.max(1, this.stats.prec.length)).toFixed(0) + '점']] : []),
        ...(this.opts.schedule ? [['승객 만족도', Math.round(this.stats.sat) + '%']] : []),
        ...(this.stats.perfect ? [['🎯 딱 맞춘 정차', `${this.stats.perfect}번${this.stats.bestCombo >= 2 ? ` · 최고 ${this.stats.bestCombo}번 연속` : ''}`]] : []),
        this.bestRow,
        ...(this.stats.home ? [['🅿️ 차고지', `${this.home.name} 입고 완료`]] : []),
        ...(this.route.express ? [['⏩ 급행 통과 정류장', (this.stats.pass || 0) + '곳']] : []),
        ['승객 요금', `${this.stats.board}명 × ${won(busFare())} = ${won(this.stats.fare || 0)}`], ['벌금', won(this.stats.fines)],
        ...(shiftPay ? [[this.opts.shift === 'first' ? '🌅 첫차 수당' : '🌙 막차 수당', won(shiftPay)]] : []),
        ...(this.route.real ? [['🚏 실제 노선 완주', `${this.no}번 · ${(ctx.save.realDone || {})[this.route.id] || 1}번째`]] : []),
        ['번 돈', won(this.stats.earned)]],
      depot: !this.opts.precision, busName: this.no,
    });
  }
  minimap() {
    if (this.home) return { path: this.route.drawLinks || this.route.links, color: this.route.color, stops: this.route.stops, target: { x: this.home.spawn.x, z: this.home.spawn.z } };
    return { path: this.route.drawLinks || this.route.links, color: this.route.color, stops: this.route.stops, current: this.stop, target: this.stop.door };
  }
  dispose(scene) {
    if (this.gap && this.gap.release) this.gap.release(); // 내 노선 버스 막아 둔 것 풀기
    if (this.marker) scene.remove(this.marker);
    this.clearParked(scene);
    if (this.runner) { scene.remove(this.runner.mesh); this.runner = null; }
    for (const st of this.route.stops) { const l = this.waitPeds.get(st.id); if (l) for (const p of l) scene.remove(p.mesh); }
    this.waitPeds.clear();
    for (const w of this.walkers) if (w.mesh.parent) w.mesh.parent.remove(w.mesh);
    for (const r of this.riders) { if (r.mesh && r.mesh.parent) r.mesh.parent.remove(r.mesh); if (r.spot) r.spot.used = false; }
    this.riders = [];
    if (this.ctx && this.ctx.P.obj.setInner) this.ctx.P.obj.setInner('안전운행 · 광주 시내버스');
  }
}

// ===================== 체크포인트 (고속도로 / 산길) =====================
export class CheckpointMission {
  constructor(kind) {
    this.kind = kind; this.idx = 0; this.t = 0; this.done = false;
    if (!(W.spawns && W.spawns[kind])) { this.real = true; this.km = kind === 'highway' ? 5 : 3; this.title = `타임 트라이얼 ${this.km}km`; this.cps = []; return; } // 진짜 지도: 지금 있는 길에서 코스를 만들어요 (start에서)
    if (kind === 'highway') {
      this.title = '고속도로 · 제2순환도로 주행';
      const an = (k) => W.anchorNode[k] || W.anchorNode[k + '@hi'];
      const t = W.toll || { x: an('광산IC@hi').x, z: an('광산IC@hi').z };
      this.cps = [
        { x: t.x, z: t.z, r: 26, name: '광주 톨게이트 통과', reward: 500000 },
        { x: an('산월IC@hi').x, z: an('산월IC@hi').z, r: 40, name: '산월 나들목 (제2순환도로 갈림길)', reward: 800000 },
        { x: an('동림IC@hi').x, z: an('동림IC@hi').z, r: 40, name: '제2순환도로 동림 나들목', reward: 1000000 },
        { x: an('시청').x, z: an('시청').z, r: 40, name: '광주광역시청 도착', reward: 2000000 },
      ];
    } else {
      this.title = '무등산 산길 타임 트라이얼';
      const pts = W.curve.pts;
      this.cps = [];
      for (let i = 40; i < pts.length - 5; i += 70) this.cps.push({ x: pts[i].x, z: pts[i].z, r: 14, name: '산길 체크포인트', reward: 0 });
      const end = pts[pts.length - 1];
      this.cps.push({ x: end.x, z: end.z, r: 18, name: '결승선 · 증심사', reward: 0 });
    }
  }
  start(ctx) {
    this.ctx = ctx;
    if (this.real) return this.startReal(ctx);
    const sp = this.kind === 'highway' ? W.spawns.highway : W.spawns.mountain;
    ctx.placePlayer(sp.x, sp.z, sp.heading, sp.level);
    this.marker = makeMarker(this.kind === 'highway' ? 0x36d1c4 : 0xff7a1a, this.cps[0].r * 0.5);
    ctx.scene.add(this.marker);
    ctx.toast(this.kind === 'highway' ? '🛣️ 고속도로 제한속도는 100km/h예요. 첫 목표: 톨게이트!' : '⛰️ 출발! 구불구불한 산길에서는 속도를 줄이세요', 'info');
  }
  update(dt, ctx) {
    if (this.done) return;
    if (this.real && !this.go) { if (Math.abs(ctx.P.sim.kmh) > 2) { this.go = true; try { ctx.audio.beep(); } catch (e) { /* 무시 */ } } } else this.t += dt; // 진짜 지도 타임 트라이얼: 차가 움직이면 시계가 가요
    const cp = this.cps[this.idx], sim = ctx.P.sim;
    this.marker.position.set(cp.x, cp.y || 0, cp.z);
    bob(this.marker, this.t);
    const d = Math.hypot(sim.x - cp.x, sim.z - cp.z);
    if (d < cp.r) {
      if (cp.reward) ctx.addMoney(cp.reward, cp.name);
      else ctx.toast(`✅ ${cp.name} · ${this.fmt(this.t)}`, 'good');
      ctx.audio.coin();
      this.idx++;
      if (this.idx >= this.cps.length) return this.finish();
      this.marker.scale.setScalar(this.cps[this.idx].r / this.cps[0].r);
    }
    ctx.setMission(`<div class="m-route" style="background:${this.kind === 'highway' ? '#1e6e3a' : '#a0522d'}">${this.real ? '⏱️' : this.kind === 'highway' ? '🛣️' : '⛰️'}</div>
      <div class="m-body"><div class="m-title">${this.title}</div>
      <div class="m-main">목표: <b>${cp.name}</b> <span class="m-dist">${Math.round(d)}m</span></div>
      <div class="m-stats">체크포인트 ${this.idx}/${this.cps.length} · ⏱️ ${this.real && !this.go ? '출발하면 시작!' : this.fmt(this.t)}${this.real ? ` · 기준 ${this.fmt(this.par)}` : ''}</div></div>`);
  }
  // ⏱️ 진짜 지도 타임 트라이얼: 지금 달리는 길에서 앞으로 큰길을 따라 코스를 만들어요
  startReal(ctx) {
    const sim = ctx.P.sim, r = roadInfoAt(sim.x, sim.z) || ctx.road, pts = makeCourse(r && r.link, this.km) || [];
    let px = sim.x, pz = sim.z, len = 0;
    this.cps = pts.map(([x, z], i) => { len += Math.hypot(x - px, z - pz); px = x; pz = z; let y = 0; try { const q = roadInfoAt(x, z); y = (q && q.link ? roadYAt(q.link, (x - q.link.from.x) * q.link.dir.x + (z - q.link.from.z) * q.link.dir.z, x, z) : groundY(x, z)) || 0; } catch (e) { y = 0; } return { x, z, y, r: 26, name: i === pts.length - 1 ? '🏁 결승선' : `체크포인트 ${i + 1}`, reward: 0 }; });
    if (!this.cps.length) { const h = sim.heading; this.cps = [{ x: sim.x + Math.sin(h) * 400, z: sim.z + Math.cos(h) * 400, y: 0, r: 20, name: '🏁 결승선', reward: 0 }]; len = 400; }
    this.len = len * 1.12; this.par = this.len / (36 / 3.6); // 기준 기록: 평균 시속 36km (신호 · 다른 차 포함)
    this.marker = makeMarker(0xff7a1a, 8); ctx.scene.add(this.marker);
    const best = SAVE.ttBest && SAVE.ttBest[this.km]; ctx.toast(`⏱️ 출발! 주황색 기둥을 차례로 지나 결승선까지 · 기준 기록 ${this.fmt(this.par)}${best ? ` · 내 최고 평균 ${best.toFixed(0)}km/h` : ''}`, 'info', 4200);
  }
  fmt(t) { const m = Math.floor(t / 60), s = Math.floor(t % 60); return `${m}:${String(s).padStart(2, '0')}`; }
  finish() {
    this.done = true;
    const ctx = this.ctx;
    if (this.real) { const k = this.par / Math.max(1, this.t), avg = this.len / Math.max(1, this.t) * 3.6, grade = k >= 1.25 ? 'S' : k >= 1 ? 'A' : k >= 0.8 ? 'B' : 'C', bonus = Math.round(clamp(2000000 * k, 300000, 4000000) / 10000) * 10000; SAVE.ttBest = SAVE.ttBest || {}; const old = SAVE.ttBest[this.km] || 0, rec = avg > old; if (rec) SAVE.ttBest[this.km] = avg; ctx.addMoney(bonus, '완주 보너스'); ctx.summary({ title: `${this.title} 완주!${rec && old ? ' 🎉 새 기록' : ''}`, grade, rows: [['기록', this.fmt(this.t)], ['기준 기록', this.fmt(this.par)], ['평균 속도', `${avg.toFixed(0)}km/h${old ? ` (최고 ${Math.max(avg, old).toFixed(0)})` : ''}`], ['보너스', won(bonus)]] }); return; }
    let bonus = 3000000;
    let grade = '';
    if (this.kind === 'mountain') {
      bonus = Math.max(500000, Math.round(6000000 - this.t * 20000));
      grade = this.t < 150 ? 'S' : this.t < 200 ? 'A' : this.t < 260 ? 'B' : 'C';
    }
    ctx.addMoney(bonus, '완주 보너스');
    ctx.summary({ title: `${this.title} 완주!`, grade, rows: [['기록', this.fmt(this.t)], ['보너스', won(bonus)]] });
  }
  minimap() { return { target: this.cps[this.idx] }; }
  navTarget() { const cp = this.cps[this.idx]; return this.real && cp && !this.done ? { key: 'tt' + this.idx, dest: { name: cp.name, x: cp.x, z: cp.z, icon: '⏱️' } } : null; } // 길 안내 줄이 다음 체크포인트까지
  dispose(scene) { if (this.marker) scene.remove(this.marker); }
}

// ===================== 주차 연습 =====================
export class ParkingMission {
  constructor(kind = 'lot') { this.kind = kind; this.t = 0; this.count = 0; this.done = false; this.hits = 0; this.title = kind === 'ug' ? '지하주차장 주차' : '주차 연습'; }
  start(ctx) {
    this.ctx = ctx;
    this.bus = ctx.P.spec.type === 'bus';
    const sp = this.kind === 'ug' ? W.spawns.ugparking : W.spawns.parking;
    this.real = !sp; // 진짜 지도: 주차장이 따로 없어서 지금 달리는 길가에 칸을 그려요
    if (this.real) { this.title = '길가 주차 연습'; this.toCalm(ctx); }
    else if (this.bus) { const b = W.busBays[0]; ctx.placePlayer(b.x + 25, b.z - 30, Math.PI / 2); }
    else ctx.placePlayer(sp.x, sp.z, sp.heading);
    const mat = new THREE.MeshBasicMaterial({ color: 0x36d1c4, transparent: true, opacity: this.real ? 0.42 : 0.35, depthWrite: false, depthTest: !this.real });
    this.box = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat);
    ctx.scene.add(this.box);
    this.marker = makeMarker(0x36d1c4, 1.5);
    ctx.scene.add(this.marker);
    this.pickSpot();
    ctx.toast(this.real ? '🅿️ 앞쪽 길가의 초록색 칸에 차를 딱 맞게 넣고, 멈춘 뒤 사이드 브레이크 Ⓟ를 당겨요' : this.kind === 'ug' ? '🅿️ 앞의 경사로로 내려가 지하주차장(B1)의 초록색 칸에 주차하세요' : '🅿️ 초록색 칸에 차를 넣고 멈춘 뒤 Space(사이드 브레이크)를 누르세요', 'info', 4200);
  }
  // 큰길(시속 70km 넘는 길) 위라면 가까운 한적한 시내 길로 옮겨서 시작해요
  toCalm(ctx) {
    try {
      const sim = ctx.P.sim, r0 = roadInfoAt(sim.x, sim.z) || ctx.road, L0 = r0 && r0.link;
      if (L0 && (L0.limit || 50) <= 60 && L0.edge && L0.edge.kind === 'city' && !L0.edge.ramp) return;
      let best = null, bd = 1e9;
      for (let r = 0; r <= 900 && !(best && r >= 300); r += 100) for (let k = 0; k < (r ? 12 : 1); k++) { const an = k / 12 * 6.2832; for (const e of edgesNear(sim.x + Math.cos(an) * r, sim.z + Math.sin(an) * r)) { if (e.kind !== 'city' || e.ramp || e.tunnel || e.bridge || e.mtn) continue; for (const L of [e.fwd, e.bwd]) { if (!L || (L.limit || 50) > 60 || (L.s1 ?? L.len) - (L.s0 ?? 0) < 60 || L.y0 || L.y1) continue; const d = Math.hypot(L.from.x - sim.x, L.from.z - sim.z); if (d < bd) { bd = d; best = L; } } } }
      if (best) { const p = lanePos(best, best.n - 1, (best.s0 ?? 0) + 6); ctx.placePlayer(p.x, p.z, best.heading); }
    } catch (e) { /* 못 찾으면 지금 자리에서 */ }
  }
  // 길가 칸: 지금 길을 따라 45~80m 앞, 맨 바깥 차로에
  realSpot() {
    const sim = this.ctx.P.sim, r = roadInfoAt(sim.x, sim.z) || this.ctx.road; let L = r && r.link, w = sim.wid + 1.0, l = sim.len + (this.bus ? 3 : 2);
    if (!L) { const h = sim.heading; return { x: sim.x + Math.sin(h) * 30, z: sim.z + Math.cos(h) * 30, heading: h, w, l }; }
    let s = (sim.x - L.from.x) * L.dir.x + (sim.z - L.from.z) * L.dir.z, d = 45 + Math.random() * 35 + (this.bus ? 15 : 0), guard = 0;
    while (guard++ < 30) { const end = (L.s1 ?? L.len) - l; if (s + d <= end) { s += d; break; } d -= Math.max(0, end - s); let best = null, bs = -9; for (const O of L.to.out) { if (O === L.rev) continue; const k = O.dir.x * L.dir.x + O.dir.z * L.dir.z + (O.edge.kind === 'alley' ? -1 : 0) + (O.edge.ramp ? -2 : 0); if (k > bs) { bs = k; best = O; } } if (!best) { s = Math.max(L.s0 ?? 0, end); break; } L = best; s = (L.s0 ?? 0) + l; d = Math.max(d, 8); }
    const p = lanePos(L, L.n - 1, s); let y = 0; try { y = roadYAt(L, s, p.x, p.z) || 0; } catch (e) { y = 0; }
    return { x: p.x, z: p.z, y: y + 0.1, heading: L.heading, w, l };
  }
  pickSpot() {
    if (this.real) { this.spot = this.realSpot(); this.box.scale.set(this.spot.w, 1, this.spot.l); this.box.position.set(this.spot.x, (this.spot.y ?? 0.2) + 0.06, this.spot.z); this.box.rotation.y = this.spot.heading; this.box.renderOrder = 6; this.spotT = 0; this.hitsAtStart = this.hits; return; }
    const list = this.bus ? W.busBays : this.kind === 'ug' ? W.ugSpots : W.parkingSpots;
    const sim = this.ctx.P.sim;
    const cand = list.filter((s) => Math.hypot(s.x - sim.x, s.z - sim.z) > 12);
    this.spot = cand[Math.floor(Math.random() * cand.length)] || list[0];
    this.box.scale.set(this.spot.w, 1, this.spot.l);
    this.box.position.set(this.spot.x, (this.spot.y ?? 0.2) + 0.04, this.spot.z);
    this.box.rotation.y = this.spot.heading;
    this.spotT = 0; this.hitsAtStart = this.hits;
  }
  onImpact(v) { if (v > 1) { this.hits++; this.ctx.fine(100000, '쿵! 주변 차량이나 시설물에 부딪혔어요', '💥 부딪힘'); } }
  update(dt, ctx) {
    this.t += dt; this.spotT += dt;
    const sim = ctx.P.sim, sp = this.spot;
    this.marker.position.set(sp.x, sp.y ?? 0, sp.z); bob(this.marker, this.t);
    if (this.kind === 'ug') this.marker.scale.set(1, sp.y !== undefined && ctx.P.sim.level === 'ug' ? 0.1 : 1, 1);
    const dx = sim.x - sp.x, dz = sim.z - sp.z;
    const s = Math.sin(sp.heading), c = Math.cos(sp.heading);
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    const ad = Math.abs(angDiff(sim.heading, sp.heading));
    const aligned = ad < 0.14 || (!this.real && Math.abs(ad - Math.PI) < 0.14);
    if (this.real && this.spotT > 6 && (lz > 60 || Math.hypot(dx, dz) > 220)) { this.pickSpot(); ctx.toast('🅿️ 칸을 지나쳤어요 — 앞쪽에 새 칸을 그렸어요', 'info', 2200); return; } // 지나쳐 가 버리면 새 칸
    const inside = Math.abs(lx) < (sp.w - sim.wid) / 2 + 0.3 && Math.abs(lz) < (sp.l - sim.len) / 2 + 0.45;
    const ok = inside && aligned;
    this.box.material.color.set(ok ? 0x2ee06a : 0x36d1c4);
    if (ok && sim.kmh < 0.5 && ctx.input.handbrake) {
      this.count++;
      if (ctx.quest) ctx.quest('park', 1);
      const reward = Math.max(300000, 1200000 - Math.round(this.spotT) * 8000) - (this.hits - this.hitsAtStart) * 100000;
      const pa = ctx.P && hasOpt(ctx.P.own, 'park') ? 1.2 : 1;
      ctx.addMoney(Math.round(Math.max(100000, reward) * pa), `주차 성공! (${Math.round(this.spotT)}초)${pa > 1 ? ' · 🅿️ 주차 보조 +20%' : ''}`);
      ctx.audio.coin();
      if (this.count >= 5) return this.finish();
      this.pickSpot();
    }
    ctx.setMission(`<div class="m-route" style="background:#1a4fa6">P</div><div class="m-body"><div class="m-title">${this.title}${this.bus ? ' · 버스 베이' : ''}</div>
      <div class="m-main">${ok ? `<b style="color:#2ee06a">칸 안에 들어왔어요! 멈추고 ${this.real ? '사이드 브레이크 Ⓟ' : 'Space'}</b>` : this.real ? `길가 초록색 칸까지 <span class="m-dist">${Math.round(Math.hypot(dx, dz))}m</span>` : '초록색 칸으로 이동해 주차하세요'}</div>
      <div class="m-stats">성공 ${this.count}/5 · 각도 ${(Math.min(ad, Math.abs(ad - Math.PI)) * 57.3).toFixed(0)}° · ⏱️ ${Math.round(this.spotT)}초</div></div>`);
  }
  finish() {
    this.done = true;
    this.ctx.summary({ title: '주차 연습 완료!', grade: this.hits === 0 ? 'S' : this.hits < 3 ? 'A' : 'B', rows: [['성공', '5회'], ['총 시간', Math.round(this.t) + '초'], ['충돌', this.hits + '회']] });
  }
  minimap() { return { target: this.spot }; }
  navTarget() { const sp = this.spot; return this.real && sp && !this.done ? { key: 'pk' + this.count + Math.round(sp.x), dest: { name: '주차 칸', x: sp.x, z: sp.z, icon: '🅿️' } } : null; }
  dispose(scene) { scene.remove(this.box); scene.remove(this.marker); }
}

// ===================== 자유 주행 (발견 보상) =====================
export class FreeMission {
  constructor(title = '자유 주행') { this.title = title; this.lastKm = 0; this.done = false; }
  start(ctx) { this.ctx = ctx; this.lastKm = Math.floor(ctx.P.sim.odo / 1000); }
  update(dt, ctx) {
    const km = Math.floor(ctx.P.sim.odo / 1000);
    if (km > this.lastKm) { this.lastKm = km; ctx.addMoney(100000, '1km 주행 보상'); }
    const all = W.landmarks.filter((l) => !l.place);
    const left = all.filter((l) => !ctx.save.visited.includes(l.name));
    ctx.setMission(`<div class="m-route" style="background:#2a8c82">🗺️</div><div class="m-body"><div class="m-title">${this.title}</div>
      <div class="m-main">새로운 장소를 찾아보세요! <span class="m-dist">${all.length - left.length}/${all.length}</span></div>
      <div class="m-stats">${left.slice(0, 3).map((l) => l.name).join(' · ') || '모든 장소를 발견했어요! 🎉'}</div></div>`);
  }
  minimap() { return {}; }
  dispose() {}
}
