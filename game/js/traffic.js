import * as THREE from 'three';
import { W, LANE_W, lanePos, signalState, walkPhase, groundY, linkY, roadYAt, edgesNear, okLane, laneMap } from './world.js';
// 서울 중앙버스전용차로: 버스는 1차로만, 승용차는 1차로(버스)·2차로(정류장 섬) 피해서 3차로부터
const cbLane = (a, L, t) => (!L || !L.cbus ? t : a.isBus ? 0 : Math.max(Math.min(2, L.n - 1), t));
// 회전 종류: 각도가 작으면 직진(굽은 길), 크면 좌/우회전
export const turnType = (L, o) => { if (o === L.rev) return 'U'; const cr = L.dir.x * o.dir.z - L.dir.z * o.dir.x, dt = L.dir.x * o.dir.x + L.dir.z * o.dir.z; const ang = Math.atan2(cr, dt); if (Math.abs(ang) >= 0.55) return ang < 0 ? 'L' : 'R';
  // 큰길은 곧게 가는데 비스듬히 갈라지는 옆길: 직진이 아니라 좌 · 우회전 (안쪽 차로에서 버스 앞을 가로질러 골목으로 들어가던 문제)
  if (Math.abs(ang) > 0.24 && L.n > 1) for (const q of L.to.out) { if (q === o || q === L.rev) continue; const b = Math.atan2(L.dir.x * q.dir.z - L.dir.z * q.dir.x, L.dir.x * q.dir.x + L.dir.z * q.dir.z); if (Math.abs(b) < Math.abs(ang) - 0.2) return ang < 0 ? 'L' : 'R'; }
  return 'S'; };
import { buildVehicle, buildPed, animPed, schoolLamps } from './models.js';
import { CARS, BUSES, TRAFFIC_PAINTS, BUS_TYPES, COMPANY_INFO, BY_ID } from './data.js';
import { clamp, lerp, pick } from './util.js';
import { rushCurve } from './rush.js';
export { rushCurve };


// 🚦 막히는 길: 시간대(출근 · 퇴근 봉우리, 주말은 덜) × 길 크기 × 실제로 자주 막히는 광주 큰길 × 길마다 조금씩 다르게
const JAM_ROADS = ['무진대로', '상무대로', '대남대로', '금남로', '필문대로', '서암대로', '하남대로', '죽봉대로', '제봉로', '경열로', '우치로', '북문대로', '빛고을대로', '무등로', '독립로', '백제로', '군분로', '회재로', '운천로', '상무중앙로', '내방로', '화정로', '남문로', '중앙로', '첨단중앙로', '임방울대로', '광산로', '송정로', '동문대로', '서문대로'];
// 🏙️ 서울 (강남 · 도심): 낮 내내 꽉 막혀요 — 출퇴근 봉우리뿐 아니라 아침 7시 ~ 밤 10시는 늘 가다 서다 (버스전용차로만 뚫려 있음)
const SEOUL_JAM = ['강남대로', '테헤란로', '영동대로', '올림픽대로', '강변북로', '남부순환로', '송파대로', '반포대로', '언주로', '논현로', '도산대로', '봉은사로', '사평대로', '서초대로', '한남대로', '삼성로', '선릉로', '역삼로', '압구정로', '양재대로', '경부고속도로', '종로', '을지로', '퇴계로', '세종대로', '한강대로', '천호대로', '동작대로', '시흥대로', '마포대로'];
let BASE_JAM = 0.5; export const setBaseJam = (v) => { BASE_JAM = v; }; // 🚗 광주 같은 다른 도시: 낮(7~21시)에는 큰길이 늘 조금 막혀요 (교통량 설정에 따라 0.2 ~ 0.65)
export const regionJam = (reg, h, dow) => (reg === 'seoul' ? (h >= 7 && h <= 22 ? (dow === 0 || dow === 6 ? 0.66 : 0.86) : h >= 6 && h < 7 || h > 22 && h <= 23.5 ? 0.4 : 0.12) : h >= 7 && h <= 21 ? BASE_JAM * (dow === 0 || dow === 6 ? 0.8 : 1) : h >= 6 && h < 7 || h > 21 && h <= 22.5 ? BASE_JAM * 0.4 : 0);
export const jamLevel = (reg, h, dow) => Math.max(rushCurve(h, dow), regionJam(reg, h, dow));
const JAMC = new Map();
export function jamOf(edge, h, dow) {
  if (!edge) return 0;
  const k = edge.id; let c = JAMC.get(k);
  if (!c) {
    const big = edge.kind === 'city' && ((edge.osm || 9) <= 3 || (edge.hw || 0) >= 7); // 큰길 (간선 · 왕복 4차로 이상)
    const seoul = edge.reg === 'seoul';
    const named = edge.name && (seoul ? SEOUL_JAM : JAM_ROADS).some((r) => edge.name.indexOf(r) === 0);
    let hs = 0; const id = String(k); for (let i = 0; i < id.length; i++) hs = (hs * 31 + id.charCodeAt(i)) >>> 0;
    c = seoul
      ? { w: (edge.kind === 'highway' || edge.kind === 'ic' ? 0.8 : edge.kind === 'alley' ? 0.12 : big ? 0.95 : edge.kind === 'city' ? 0.62 : 0.3) + (named ? 0.2 : 0), r: 0.88 + ((hs % 1000) / 1000) * 0.24 }
      : { w: (edge.kind === 'highway' || edge.kind === 'ic' ? 0.55 : edge.kind === 'alley' ? 0.05 : big ? 0.72 : edge.kind === 'city' ? 0.3 : 0.15) + (named ? 0.35 : 0), r: 0.6 + ((hs % 1000) / 1000) * 0.8 };
    JAMC.set(k, c);
  }
  return Math.max(0, Math.min(1, jamLevel(edge.reg, h, dow) * c.w * c.r));
}
// 🚌 버스 종류마다 달리는 빠르기 (실제 시내버스처럼): 급행 · 직행 · 간선은 시원하게 달리고, 지선은 조금 천천히, 마을버스는 살살 가요.
//   over: 큰길에서 제한속도보다 몇 km/h 더(덜) 달리나 [느긋한 기사님, 급한 기사님] · top: 아무리 빨라도 [시내, 고속도로] km/h · acc: 가속 [느릴 때, 빠를 때] m/s² · ex: 클수록 원하는 속도 바로 아래까지 힘차게 가속
//   brk: 편하게 줄이는 감속 m/s² (클수록 늦게 · 짧게 줄여요)
//   jam: 막히는 길에서 느려지는 정도 (1 = 다른 차와 똑같이) · dwell: 정류장에 서 있는 시간(초)
//   (내 버스는 제한속도 +10km/h 를 넘으면 과속이라, AI 버스도 그 안에서만 달려요)
export const BUS_PACE = {
  express: { over: [7, 10], top: [90, 108], acc: [2.7, 2.1], ex: 8, brk: 2.9, jam: 0.35, dwell: 3.5 },
  seat: { over: [7, 10], top: [90, 108], acc: [2.7, 2.1], ex: 8, brk: 2.9, jam: 0.35, dwell: 3.5 },
  trunk: { over: [5, 10], top: [86, 95], acc: [2.6, 2.0], ex: 8, brk: 2.8, jam: 0.4, dwell: 4 },
  branch: { over: [1, 7], top: [82, 90], acc: [2.4, 1.8], ex: 7, brk: 2.6, jam: 0.55, dwell: 4.5 },
  village: { over: [-2, 3], top: [72, 80], acc: [2.2, 1.6], ex: 5, brk: 2.4, jam: 0.7, dwell: 5 },
};
export const busPace = (a) => BUS_PACE[(a.R && a.R.type) || a.busType] || BUS_PACE.trunk;
const CELL = 40;
export const BRAND_W = { hanbit: 38, sora: 34, zenith: 8, bayern: 7, stern: 8, volta: 6, kgm: 3 }; // 🏭 내 자동차 회사 차는 myco 로 더해져요 (많이 팔릴수록 길에 많이)
function randomCarSpec() {
  const tot = Object.values(BRAND_W).reduce((a, b) => a + b, 0);
  let r = Math.random() * tot, brand = 'hanbit';
  for (const k in BRAND_W) { r -= BRAND_W[k]; if (r <= 0) { brand = k; break; } }
  // 길에는 보통 차가 많아요: 값싼 세단 · SUV 는 자주, 비싼 차 · 스포츠카 · 픽업은 드물게
  let list = CARS.filter((c) => c.brand === brand); if (!list.length) list = CARS.filter((c) => c.brand === 'hanbit');
  const wOf = (c) => (c.price < 4.5e7 ? 3 : c.price < 8e7 ? 1.4 : 0.45) * (c.body === 'roadster' || c.body === 'cyber' ? 0.2 : c.body === 'coupe' || c.body === 'pickup' || c.body === 'gwagon' ? 0.4 : 1) * (c.custom ? 2 : 1);
  let t = 0; for (const c of list) t += wOf(c);
  r = Math.random() * t; for (const c of list) { r -= wOf(c); if (r <= 0) return c; }
  return list[0];
}
const TAXI_MODELS = ['hb_soren', 'sr_s5', 'hb_grandia', 'hb_ionix5', 'sr_s8', 'hb_ionix6'];
const TAXI_PAINTS = ['#c9cdd2', '#c9cdd2', '#c9cdd2', '#f1f1ee', '#f1f1ee', '#f08a24', '#111214'];
const TRUCK_PAINTS = ['#f2f2f0', '#f2f2f0', '#1f4fa3', '#1f4fa3', '#f2f2f0', '#2a6b4a'];
function bez(c, u, out) {
  const m = 1 - u, a = m * m * m, b = 3 * m * m * u, d = 3 * m * u * u, e = u * u * u;
  out.x = a * c.p0.x + b * c.p1.x + d * c.p2.x + e * c.p3.x;
  out.z = a * c.p0.z + b * c.p1.z + d * c.p2.z + e * c.p3.z;
  const da = 3 * m * m, db = 6 * m * u, dc = 3 * u * u;
  out.tx = da * (c.p1.x - c.p0.x) + db * (c.p2.x - c.p1.x) + dc * (c.p3.x - c.p2.x);
  out.tz = da * (c.p1.z - c.p0.z) + db * (c.p2.z - c.p1.z) + dc * (c.p3.z - c.p2.z);
  return out;
}
const _b = {};

// 🚶 모퉁이에서 신호를 기다리는 사람이 우회전하는 버스가 지나는 자리에 서지 않게: 길 안쪽으로 얼마나 물러서야 하는지
function cornerOff(n, x0, z0) {
  if (!n._rt) {
    n._rt = [];
    for (const L of n.inc) for (const N of n.out) {
      if (N === L.rev || N.edge.elevated) continue; const cr = L.dir.x * N.right.x + L.dir.z * N.right.z; // 오른쪽으로 꺾는 길만
      if (cr > -0.4) continue;
      // 버스는 두 차로가 만나는 점보다 14m쯤 앞에서부터 둥글게 돌아요
      const a = lanePos(L, L.n - 1, L.s1), b = lanePos(N, N.n - 1, N.s0 + 1), den = L.dir.x * N.dir.z - L.dir.z * N.dir.x; if (Math.abs(den) < 0.3) continue;
      const u = ((b.x - a.x) * N.dir.z - (b.z - a.z) * N.dir.x) / den, X = { x: a.x + L.dir.x * u, z: a.z + L.dir.z * u }, q = [];
      for (const k of [10, 15]) for (let i = 0; i <= 12; i++) { const t = i / 12, w0 = (1 - t) * (1 - t), w2 = t * t; q.push({ x: X.x - L.dir.x * k * w0 + N.dir.x * k * w2, z: X.z - L.dir.z * k * w0 + N.dir.z * k * w2 }); if (i === 12) { n._rt.push(q.splice(0)); } }
    }
  }
  let x = x0, z = z0;
  for (let it = 0; it < 3; it++) for (const q of n._rt) {
    let bi = 0, bd = 1e9; for (let i = 0; i < q.length; i++) { const d = Math.hypot(q[i].x - x, q[i].z - z); if (d < bd) { bd = d; bi = i; } }
    if (bd > 3.1) continue;
    const u = q[Math.max(0, bi - 1)], v = q[Math.min(q.length - 1, bi + 1)], l = Math.hypot(v.x - u.x, v.z - u.z) || 1, rx = -(v.z - u.z) / l, rz = (v.x - u.x) / l, s = (x - q[bi].x) * rx + (z - q[bi].z) * rz;
    x += rx * (3.1 - s); z += rz * (3.1 - s);
  }
  return [x - x0, z - z0];
}
export class Traffic {
  constructor(scene) {
    this.scene = scene;
    this.cars = []; this.peds = []; this.grid = new Map();
    this.t = 0; this.desired = 60; this.respawnT = 0; this.blink = 0; this.coaches = []; this.onHw = false;
    this.occ = new Map();
  }

  // 노선별 투입 가중치 (관리자 모드에서 바꿈)
  routeWeight(R) { return this.weightFn ? this.weightFn(R) : 1; }
  companyOf(R) { return this.companyFn ? this.companyFn(R) : (COMPANY_INFO.find((c) => c.id === R.company) || COMPANY_INFO[0]).name; }
  pickRoute(list) {
    const ws = list.map((R) => Math.max(0, this.routeWeight(R)));
    let r = Math.random() * ws.reduce((a, b) => a + b, 0);
    for (let i = 0; i < list.length; i++) { r -= ws[i]; if (r <= 0) return list[i]; }
    return list[0];
  }
  init(maxCars, maxPeds) {
    for (let i = 0; i < maxCars; i++) {
      const isBus = i % 7 === 3 && W.routes.length > 0;
      let spec, opts = {}, R = null;
      if (isBus) {
        R = this.pickRoute(W.routes);
        const T = BUS_TYPES[R.type] || BUS_TYPES.trunk;
        const model = this.modelFn && this.modelFn(R);
        spec = (model && BY_ID[model]) || BY_ID[pick(T.models)] || pick(BUSES);
        opts = { livery: (this.liveryFn && this.liveryFn(R)) || T.livery, route: R.id, dest: R.dest, routeColor: R.color, company: this.companyOf(R), lod: true };
      } else if (i % 22 === 6) {
        // 🚸 노란 어린이 통학차량 (승합 · 중형 버스)
        spec = i % 44 === 6 ? BY_ID.hb_country : BY_ID.hb_staria;
        opts = spec.type === 'bus' ? { livery: 'school', route: '', dest: '어린이 통학', lod: true, school: true } : { color: '#f5c400', lod: true, school: true };
      } else if (i % 13 === 5 || i % 13 === 11 && i % 2) {
        // 🚚 1톤 트럭 (열린 짐칸 · 천막 · 탑차): 우리나라 길에 정말 많은 차
        spec = BY_ID.tk_one;
        const k = Math.floor(i / 13) % 3;
        opts = { color: pick(TRUCK_PAINTS), cargo: k === 0 ? 'open' : k === 1 ? 'box' : 'tarp', tarp: pick([0x2f6b55, 0x2c5d9a, 0x6b6f76]), seed: i, lod: true };
      } else if (i % 12 === 1 || i % 24 === 8) {
        // 🚕 택시 (지붕에 표시등)
        spec = BY_ID[TAXI_MODELS[Math.floor(i / 12) % TAXI_MODELS.length]] || randomCarSpec();
        opts = { color: pick(TAXI_PAINTS), taxi: true, lod: true };
      } else {
        spec = randomCarSpec();
        opts = { color: spec.custom && Math.random() < 0.6 ? spec.paint : pick(TRAFFIC_PAINTS), lod: true }; // 내 회사 차는 대표 색으로 자주
      }
      const obj = buildVehicle(spec, opts);
      obj.group.visible = false;
      this.scene.add(obj.group);
      this.cars.push({
        R, busType: R ? R.type : null, company: opts.company, ri: 0, col: opts.color || (R && R.color) || (opts.school ? '#f5c400' : null), // (계기판 둘레 차 그림에 쓰는 몸 색)
        obj, spec, isBus, len: spec.len, wid: spec.wid, active: false, x: 0, z: 0, heading: 0, fx: 0, fz: 1,
        v: 0, link: null, lane: 0, laneF: 0, laneTarget: 0, s: 0, state: 'road', cross: null, next: null, turn: 'S',
        pers: 0.88 + Math.random() * 0.22, stuck: 0, ghost: 0, dwell: 0, served: -1, braking: false, blinkDir: 0, brakeLit: -1, steer: 0, slowHw: spec.id === 'tk_one' || !!opts.school,
      });
    }
    for (let i = 0; i < maxPeds; i++) {
      const p = buildPed(Math.random());
      p.visible = false;
      this.scene.add(p);
      this.peds.push({ mesh: p, active: false, mode: 'walk', phase: Math.random() * 6, x: 0, z: 0, fx: 0, fz: 1, v: 0, len: 0.6, wid: 0.7 });
    }
  }

  // ---------- 링크 선택 ----------
  chooseNext(a) {
    const L = a.link;
    if (a.R) {
      const ni = (a.ri + 1) % a.R.links.length;
      const o = a.R.links[ni];
      if (o && o.from === L.to) {
        a.next = o; a.nextRi = ni; a.turn = turnType(L, o);
        a.laneTarget = L.n === 1 ? 0 : a.turn === 'L' || a.turn === 'U' ? 0 : L.n - 1;
        return;
      }
    }
    a.nextRi = -1;
    let outs = L.to.out.filter((o) => o !== L.rev);
    if (!outs.length) outs = L.rev ? [L.rev] : [];
    if (!outs.length) { a.next = null; a.turn = 'S'; return; } // 일방통행 막다른 길
    // 고속도로 · 나들목에서는 급하게 꺾지 않아요 (합류 · 분기점에서 차들이 옆으로 비틀려 엉키던 문제)
    if (L.edge.kind === 'highway' || L.edge.kind === 'ic' || L.edge.ramp || L.edge.elevated) {
      const gentle = outs.filter((o) => o.dir.x * L.dir.x + o.dir.z * L.dir.z > 0.35);
      if (gentle.length) outs = gentle;
    }
    const weights = outs.map((o) => {
      const t = turnType(L, o);
      let w = t === 'S' ? 0.56 : t === 'U' ? 0.01 : 0.22;
      if (o.edge.kind === 'alley') w *= o.edge.parked ? 0.01 : 0.2; // 주차 차 있는 골목은 거의 안 들어감
      if (o.edge.kind === 'ic') w *= 0.35;
      if (o.edge.kind === 'highway') w *= a.hwOnly ? 6 : a.isBus ? 0.2 : 0.8;
      if (o.edge.kind === 'mountain' || o.edge.kind === 'coast') w *= 0.6;
      return { o, t, w };
    });
    let r = Math.random() * weights.reduce((s, x) => s + x.w, 0), ch = weights[0];
    for (const x of weights) { r -= x.w; if (r <= 0) { ch = x; break; } }
    a.next = ch.o; a.turn = ch.t;
    const n = L.n;
    if (n === 1) a.laneTarget = 0;
    else if (a.isBus && !(a.coach && L.limit >= 80 && ch.t === 'S')) a.laneTarget = ch.t === 'L' || ch.t === 'U' ? 0 : n - 1;
    else if (ch.t === 'L' || ch.t === 'U') a.laneTarget = 0;
    else if (ch.t === 'R') a.laneTarget = n - 1;
    else a.laneTarget = Math.min(a.lane, L.bus ? n - 2 : n - 1);
  }

  // 🛣️ 고속도로에만 다니는 차: 고속 · 시외버스 셋 + 큰 화물차 셋 (고속도로에 올라오면 한 대씩 만들어요 — 시내 · 태블릿은 그대로 가볍게)
  addHw() {
    const k = this.coaches.length, rec = (obj, spec, x) => ({ R: null, busType: null, company: null, ri: 0, obj, spec, isBus: false, hwOnly: true, len: spec.len, wid: spec.wid, active: false, x: 0, z: 0, heading: 0, fx: 0, fz: 1,
      v: 0, link: null, lane: 0, laneF: 0, laneTarget: 0, s: 0, state: 'road', cross: null, next: null, turn: 'S', pers: 0.9 + Math.random() * 0.2, stuck: 0, ghost: 0, dwell: 0, served: -1, braking: false, blinkDir: 0, brakeLit: -1, steer: 0, ...x });
    let a = null;
    if (k % 2 === 0) { // 버스
      const C = [['km_coach', 'orange', '시외', '#ee7d22'], ['hb_coach', 'red', '고속', '#d8383a'], ['hb_coach', 'sky', '공항', '#58b4e8']][k >> 1], spec = BY_ID[C[0]] || BY_ID.hb_coach;
      if (spec) { const obj = buildVehicle(spec, { livery: C[1], route: '', dest: C[2], lod: true }); a = rec(obj, spec, { isBus: true, coach: true, busType: 'seat', col: C[3] }); }
    } else if (BY_ID.tk_one) { // 큰 화물차: 1톤 트럭 틀을 길게 뽑아 1.42배로 키운 모습 (길이 10m 남짓 · 탑차 · 천막) — 속도 제한 장치가 있어 90 안팎
      const T = [['#f2f2f0', 'box'], ['#1f4fa3', 'tarp'], ['#2a6b4a', 'box']][k >> 1], K = 1.42, spec = { ...BY_ID.tk_one, id: 'tk_big' + (k >> 1), name: '화물차', len: 7.3, hei: 2.2 };
      const obj = buildVehicle(spec, { color: T[0], cargo: T[1], tarp: 0x2c5d9a, seed: k, lod: true }); obj.group.scale.setScalar(K);
      a = rec(obj, spec, { len: spec.len * K, wid: spec.wid * K, col: T[1] === 'box' ? '#f1f2f0' : '#2c5d9a', slowHw: 2, big: true });
    }
    if (a) { a.obj.group.visible = false; this.scene.add(a.obj.group); this.cars.push(a); }
    this.coaches.push(a);
  }

  spawnOnLink(a, L, s, lane) {
    if (a.R) { const k = a.R.links.indexOf(L); a.ri = k >= 0 ? k : 0; }
    a.link = L; a.s = s; a.lane = a.laneF = a.laneTarget = lane;
    a.state = 'road'; a.cross = null; a.dwell = 0; a.served = -1; a.stuck = 0; a.ghost = 0; a.pass = 0; a.hk = 0; a.still = 0; a.go = 0;
    a.v = (L.limit / 3.6) * (L.limit >= 80 && !L.edge.ramp ? 0.9 : 0.6); /* 고속도로에선 달리던 채로 나타나요 */
    this.chooseNext(a);
    if (a.isBus) { a.lane = a.laneF = a.laneTarget = L.n - 1; }
    if (L.cbus) a.lane = a.laneF = a.laneTarget = cbLane(a, L, a.laneF);
    if (L.hi !== undefined) a.lane = a.laneF = a.laneTarget = okLane(L, a.lane);
    const p = lanePos(L, a.laneF, a.s);
    a.x = p.x; a.z = p.z; a.heading = L.heading;
    a.active = true; a.obj.group.visible = true;
  }

  // 버스: 플레이어 근처를 지나는 같은 유형의 노선으로 배차 (행선판 교체)
  assignRoute(a, px, pz, maxD) {
    const my = this.myRoute, mine = (R) => !!my && (R === my || (R.id === my.id && (R.region || null) === (my.region || null))); // 내 노선 번호는 (방향이 달라 보이는 것까지) 다른 버스에 안 붙여요
    const near = W.routes.filter((R) => !mine(R) && R.type === a.busType && R.links.some((L) => Math.abs((L.from.x + L.to.x) / 2 - px) + Math.abs((L.from.z + L.to.z) / 2 - pz) < maxD + 100));
    if (!near.length) return false;
    const same = near.filter((R) => this.companyOf(R) === a.company);
    const R = this.pickRoute(same.length && Math.random() < 0.8 ? same : near);
    if (!R || this.routeWeight(R) <= 0) return false;
    if (R !== a.R) { a.R = R; if (a.obj.setSign) a.obj.setSign(R.id, R.dest, R.color); }
    return true;
  }
  blobClear() { for (const m of [this.shIM, this.hlIM]) if (m) { m.count = 0; m.visible = false; } } // 차를 다 치울 때 그림자 · 불빛도 같이
  // 💡 밤: 차 앞 길바닥에 전조등 불빛 (모든 차를 한 번에 모아 그려요 — 그림 1번)
  beamUpdate(nightF, extra) {
    const k = clamp(((nightF || 0) - 0.03) / 0.3, 0, 1); // 해 질 무렵부터 서서히
    if (k <= 0) { if (this.hlIM) this.hlIM.visible = false; return; }
    const need = this.cars.length + 6;
    if (!this.hlIM || this.hlIM.count0 < need) {
      if (this.hlIM) { this.scene.remove(this.hlIM); this.hlIM.dispose(); }
      if (!this.hlTex) { const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d'), im = g.createImageData(64, 128), d = im.data; for (let y = 0; y < 128; y++) { const t = y / 127, f = Math.pow(1 - t, 1.15) * Math.min(1, t / 0.06), w = 0.3 + 0.62 * t; for (let x = 0; x < 64; x++) { const dx = (x - 31.5) / 32 / w, a = f * Math.exp(-dx * dx * 2.2), i = (y * 64 + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = Math.round(255 * a); } } g.putImageData(im, 0, 0); this.hlTex = new THREE.CanvasTexture(c); }
      const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
      this.hlMat = this.hlMat || new THREE.MeshBasicMaterial({ map: this.hlTex, color: 0xffedc4, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.4, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
      const im = this.hlIM = new THREE.InstancedMesh(geo, this.hlMat, need + 24); im.count0 = need + 24; im.frustumCulled = false; im.renderOrder = 2; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.scene.add(im);
    }
    const im = this.hlIM, M = this._hlM || (this._hlM = new THREE.Matrix4()), P = this._hlP || (this._hlP = new THREE.Vector3()), S = this._hlS || (this._hlS = new THREE.Vector3());
    let n = 0;
    const put = (g, wid, len) => { if (n >= im.count0) return; const L = len > 8 ? 40 : 32; P.set(0, 0.1, len / 2 + L / 2 - 0.6).applyQuaternion(g.quaternion).add(g.position); S.set(Math.max(8, wid * 4.2), 1, L); M.compose(P, g.quaternion, S); im.setMatrixAt(n++, M); };
    for (const a of this.cars) if (a.active && a.obj.group.visible) put(a.obj.group, a.wid, a.len);
    if (extra) for (const e of extra) if (e && e.g && e.g.visible && e.beam !== false) put(e.g, e.wid, e.len);
    im.count = n; im.instanceMatrix.needsUpdate = true; im.visible = n > 0; this.hlMat.opacity = 0.6 * k;
  }
  // 🌑 차 밑 그림자 (태블릿처럼 진짜 그림자를 끈 화면에서만): 납작한 그림자 판을 한 번에 모아 그려요 (그림 1번)
  blobUpdate(nightF, extra) {
    this.beamUpdate(nightF, extra);
    if (!this.blobOn) return;
    const need = this.cars.length + (this.peds ? this.peds.length : 0) + 6;
    if (!this.shIM || this.shIM.count0 < need) {
      if (this.shIM) { this.scene.remove(this.shIM); this.shIM.dispose(); }
      if (!this.shTex) { const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d'); g.shadowColor = '#000'; g.shadowBlur = 9; g.fillStyle = '#000'; const r = 9, x = 13, y = 13, w = 38, h = 102; g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); g.fill(); g.fill(); this.shTex = new THREE.CanvasTexture(c); }
      const geo = new THREE.PlaneGeometry(1.95, 1.36).rotateX(-Math.PI / 2); // (그림 속 그림자가 판 가운데 60~80%라서 판을 크게: 그림자가 차보다 살짝 넓게)
      this.shMat = this.shMat || new THREE.MeshBasicMaterial({ map: this.shTex, transparent: true, depthWrite: false, opacity: 0.62, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
      const im = this.shIM = new THREE.InstancedMesh(geo, this.shMat, need + 24); im.count0 = need + 24; im.frustumCulled = false; im.renderOrder = 1; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.scene.add(im);
    }
    const im = this.shIM, M = this._shM || (this._shM = new THREE.Matrix4()), P = this._shP || (this._shP = new THREE.Vector3()), S = this._shS || (this._shS = new THREE.Vector3());
    let n = 0;
    const put = (g, wid, len) => { if (n >= im.count0) return; P.copy(g.position); P.y += 0.07; S.set(wid, 1, len); M.compose(P, g.quaternion, S); im.setMatrixAt(n++, M); };
    for (const a of this.cars) if (a.active && a.obj.group.visible) put(a.obj.group, a.wid, a.len);
    if (extra) for (const e of extra) if (e && e.g && e.g.visible) put(e.g, e.wid, e.len);
    if (this.peds) for (const p of this.peds) if (p.active && p.mesh && p.mesh.visible) put(p.mesh, 0.5, 0.42); // 걷는 사람 발밑에도 작게
    im.count = n; im.instanceMatrix.needsUpdate = true; im.visible = n > 0;
    this.shMat.opacity = 0.62 - 0.4 * clamp(nightF || 0, 0, 1); // 밤에는 옅게
  }
  placeNear(a, px, pz, cam, minD, maxD) {
    if (a.isBus && a.R && !this.assignRoute(a, px, pz, maxD)) return false;
    for (let tries = 0; tries < 25; tries++) {
      let L = a.isBus && a.R ? a.R.links[Math.floor(Math.random() * a.R.links.length)] : null;
      // 막히는 시간엔 근처의 막히는 길에 차를 모아서 줄이 생기게
      let jf = false;
      if (!L && this.jamFocus && this.jamFocus.length && Math.random() < 0.85) { L = this.jamFocus[Math.floor(Math.random() * this.jamFocus.length)]; jf = true; }
      if (!L) {
        // 플레이어 둘레(링 안)의 아무 점 → 그 근처 도로 (고속도로처럼 길이 드문 곳에서도 차가 생기게)
        const r = minD + Math.random() * (maxD - minD), an = Math.random() * Math.PI * 2;
        const es = edgesNear(px + Math.cos(an) * r, pz + Math.sin(an) * r);
        const ed = es.length ? es[Math.floor(Math.random() * es.length)] : null;
        const ls = ed ? [ed.fwd, ed.bwd].filter(Boolean) : [];
        L = ls.length ? ls[Math.floor(Math.random() * ls.length)] : W.links[Math.floor(Math.random() * W.links.length)];
      }
      if (L.s1 - L.s0 < 6 || (L.edge.parked && !a.isBus)) continue;
      // 막히는 시간: 막히는 길에 차가 더 몰려요 (안 막히는 길 후보는 앞쪽 시도에서 자주 건너뜀)
      if (!a.isBus && tries < 16) { const jl = jamOf(L.edge, this.hour ?? 12, this.dow); if (jl < 0.35 && Math.random() < jamLevel(L.edge.reg, this.hour ?? 12, this.dow) * 0.7) continue; }
      const s = L.s0 + 5 + Math.random() * Math.max(1, L.s1 - L.s0 - 20);
      let lane = Math.floor(Math.random() * L.n);
      if (L.bus && !a.isBus && lane === L.n - 1 && L.n > 1) lane = L.n - 2;
      if (a.isBus || (a.slowHw && L.limit >= 80)) lane = L.n - 1;
      lane = cbLane(a, L, lane);
      if (a.hwOnly ? L.edge.kind !== 'highway' || L.edge.ramp : a.isBus && !a.R && L.edge.kind === 'highway') continue; /* 고속 · 시외버스는 고속도로 본선에서만 */
      const p = lanePos(L, lane, s);
      const d = Math.hypot(p.x - px, p.z - pz);
      if (jf ? d < 25 || d > (this.regNow === 'seoul' ? 150 : 210) : d < minD || d > maxD) continue; // 막히는 길: 가까이에도 줄을 세워요 (화면 앞쪽은 아래에서 피함)
      if (cam && d < (jf ? (this.regNow === 'seoul' ? 55 : 90) : 260)) { const dx = p.x - cam.x, dz = p.z - cam.z; if ((dx * cam.fx + dz * cam.fz) / Math.max(1, Math.hypot(dx, dz)) > 0.35) continue; } // 서울 정체: 앞쪽 멀리(55m 밖)에도 줄이 서 있게
      let ok = true;
      const spc = jamOf(L.edge, this.hour ?? 12, this.dow) > 0.5 ? (L.edge.reg === 'seoul' ? 7.4 : 8.5) : 14; // 막히는 길은 차 사이가 좁게
      for (const o of this.cars) if (o.active && o !== a && Math.hypot(o.x - p.x, o.z - p.z) < spc) { ok = false; break; }
      if (!ok) continue;
      this.spawnOnLink(a, L, s, lane);
      return true;
    }
    return false;
  }

  initialPlace(px, pz, n) {
    let k = 0;
    for (const a of this.cars) { if (k >= n) break; if (this.placeNear(a, px, pz, null, 15, 520)) k++; }
  }

  // ---------- 장애물 탐색 ----------
  rebuildGrid(player, extras) {
    this.grid.clear();
    const put = (o) => { const k = Math.floor(o.x / CELL) + ',' + Math.floor(o.z / CELL); let l = this.grid.get(k); if (!l) this.grid.set(k, l = []); l.push(o); };
    for (const a of this.cars) if (a.active) put(a);
    for (const p of this.peds) if (p.active && p.mode === 'crossing') put(p);
    if (player) put(player);
    if (extras) for (const e of extras) put(e);
    this.occ.clear();
    for (const a of this.cars) {
      if (!a.active) continue;
      if (a.v > 1.6 || a.ghost > 0) continue; // 움직이는 차는 길을 막은 게 아님 → 초록불에 줄줄이 따라 나가요 (예전엔 교차로에 한 대씩만 들어갔음)
      if (a.state === 'road') { const k = a.link.id * 8 + Math.round(a.laneF); const v = this.occ.get(k); if (v === undefined || a.s < v) this.occ.set(k, a.s - a.len / 2); }
      else { const k = a.next.id * 8 + Math.round(a.cross.lane); this.occ.set(k, -50); }
    }
  }
  // 앞차 찾기. 앞에 아무도 없으면 gap = 아주 큼 (예전엔 '90m 앞에 서 있는 차'로 쳐서, 빈 길에서도 모든 차가 원하는 속도보다 10~40% 느렸어요 — 고속도로도 60km/h 남짓)
  leader(a) {
    const fx = Math.sin(a.heading), fz = Math.cos(a.heading), rx = -fz, rz = fx;
    let best = 1e9, bv = 0, who = null;
    // 가까이(90m)를 먼저 보고, 빠르게 달릴 때(약 70km/h 이상)만 더 멀리(170m)까지 봐요 — 멀리 선 차 · 막힌 줄을 보고 미리 천천히 줄이게
    for (let pass = 0; pass < 2; pass++) {
      if (pass && (who || a.v < 19)) break;
      const c0 = pass ? 110 : 30, far = pass ? 170 : 90;
      const ci = Math.floor((a.x + fx * c0) / CELL), cj = Math.floor((a.z + fz * c0) / CELL);
      for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
        const l = this.grid.get(i + ',' + j); if (!l) continue;
        for (const o of l) {
          if (o === a) continue;
          if (o.y !== undefined && Math.abs(o.y - (a.y || 0)) > 2.6) continue; // 고가 위 · 지하차도 아래는 다른 길
          const dx = o.x - a.x, dz = o.z - a.z;
          const along = dx * fx + dz * fz;
          if (o === this.pl && o.len > 7 && o.fx !== undefined && along > -o.len && along < far + o.len) { // 🚌 내 버스는 길어요: 차로를 옮기는 동안 꽁무니 · 앞머리만 이 차로에 걸쳐 있어도 앞차로 봐요 (가운데 점만 보면 옆 차로 차라고 여겨 그대로 달려와 받았어요)
            const hd = o.fx * fx + o.fz * fz; if (hd < -0.3) continue;
            for (const e of [-0.36, 0, 0.36]) { const px = dx + o.fx * o.len * e, pz = dz + o.fz * o.len * e, al = px * fx + pz * fz; if (al <= 0 || al > far) continue; if (Math.abs(px * rx + pz * rz) > (o.wid + a.wid) * 0.38 + 0.3) continue; const gap = al - a.len / 2 - o.len * 0.14 - (e ? 0 : o.len * 0.36); if (gap < best) { best = Math.max(0.3, gap); bv = Math.max(0, o.v * hd); who = o; } }
            continue;
          }
          if (along <= 0 || along > far) continue;
          const lat = Math.abs(dx * rx + dz * rz);
          if (lat > (o.wid + a.wid) * 0.38 + 0.3) continue;
          const hd = o.fx * fx + o.fz * fz;
          const gap = along - (a.len + o.len) / 2;
          if (hd < -0.3 && gap > 3) continue;
          if (gap < best) { best = gap; bv = Math.max(0, o.v * hd); who = o; }
        }
      }
    }
    return { gap: best, v: bv, who };
  }
  // t초 뒤 이 차가 있을 자리: 차로를 따라가고, 빨간불에는 서고, 줄이는 중이면 줄인 만큼만 가고, 교차로에서는 도는 길대로
  predict(a, t, out) {
    let d = a.v * t; if (a.acc < -0.5) d = Math.min(d, (a.v * a.v) / (2 * -a.acc)); if (a.stopD !== undefined) d = Math.min(d, Math.max(0, a.stopD + 0.5));
    const along = (N, lane, s) => { const p = lanePos(N, lane, s); out.x = p.x; out.z = p.z; out.fx = N.dir.x; out.fz = N.dir.z; return out; };
    if (a.state === 'cross' && a.cross) { const c = a.cross, q = c.d + d; if (q < c.len) { bez(c, q / c.len, _b); const l = Math.hypot(_b.tx, _b.tz) || 1; out.x = _b.x; out.z = _b.z; out.fx = _b.tx / l; out.fz = _b.tz / l; return out; } return along(a.next, c.lane, a.next.s0 + 1 + q - c.len); }
    const L = a.link, s = a.s + d; if (s <= L.s1 || !a.next) return along(L, a.laneF, Math.min(s, L.len));
    const N = a.next, ln = this.nextLane(a), p0 = lanePos(L, a.laneF, L.s1), p1 = lanePos(N, ln, N.s0 + 1), dx = p1.x - p0.x, dz = p1.z - p0.z, len = Math.max(1, Math.hypot(dx, dz)), over = s - L.s1;
    if (over < len) { const u = over / len; out.x = p0.x + dx * u; out.z = p0.z + dz * u; const hx = L.dir.x * (1 - u) + N.dir.x * u, hz = L.dir.z * (1 - u) + N.dir.z * u, hl = Math.hypot(hx, hz) || 1; out.fx = hx / hl; out.fz = hz / hl; return out; }
    return along(N, ln, N.s0 + 1 + over - len);
  }
  yieldMe(a, L) {
    const M = this.me, n = L.to; if (M.v < 1.2 || M.link === L || Math.abs((M.y || 0) - (n.y || 0)) > 2.6) return false;
    if (a.turn === 'S' && M.fx !== undefined && M.fx * L.dir.x + M.fz * L.dir.z > 0.85) return false; // 같은 방향으로 나란히 · 앞뒤로 곧게 가는 사이는 양보가 아니라 앞차 따라가기로
    const dx = n.x - M.x, dz = n.z - M.z, d = Math.hypot(dx, dz), t = (d - (n.r || 8)) / M.v; if (t > 4.2 || d > 90) return false;
    const inside = d < (n.r || 8) + M.len / 2; if (!inside && (dx * M.fx + dz * M.fz) / d < 0.8) return false; // 이 교차로로 오는 중일 때만
    if (n.signal) { if (inside) return true; const k = M.link; return a.turn !== 'S' && !!k && k.to === n && signalState(n, k.axis, this.t).s !== 'R'; }
    const mine = M.link ? M.link.n : 2, minor = L.n < mine || L.edge.kind === 'alley' || (L.n === mine && a.link.id < (M.link ? M.link.id : 0)); // 좁은 길 쪽이 양보 (같으면 한쪽만)
    return a.turn === 'L' || a.turn === 'U' || minor;
  }
  // 🚗 다른 차 먼저 보내기 (AI끼리 · 내 차는 yieldMe가 따로 봄)
  //   빨간불 우회전: 내가 들어갈 차로로 3초 남짓 안에 들어올 차가 있으면 기다림
  //   신호 없는 교차로: 내 길이 더 좁은(낮은) 길일 때, 큰길을 곧게 지나가거나 내가 들어갈 길로 올 차가 있으면 기다림
  //   (오래 못 나가면 9초 뒤엔 예전처럼 그냥 나가요 — 줄이 끝없이 서지 않게)
  yieldCars(a, L, rRed, perm) {
    const n = L.to, N = a.next, myLane = rRed ? this.nextLane(a) : -1;
    for (const o of this.cars) {
      if (!o.active || o === a || o.ghost > 0) continue;
      if (perm) { const K = o.link; if (!K || K === L || K.to !== n || o.turn === 'L' || o.turn === 'U' || K.dir.x * L.dir.x + K.dir.z * L.dir.z > -0.55) continue; /* 비보호 좌회전: 맞은편에서 곧게 오는 · 우회전하는 차 먼저 */ if (o.state === 'cross' ? o.cross && o.cross.d < o.cross.len * 0.8 : o.v > 2 && K.s1 - o.s < 10 + o.v * 3.4) return true; continue; }
      if (o.state === 'cross') { if (o.next === N && o.link !== L && o.cross && o.cross.d < o.cross.len * 0.85 && (!rRed || o.cross.lane === myLane)) return true; continue; }
      const K = o.link; if (!K || K === L || K.to !== n || o.v < 2.5 || !o.next) continue;
      if (K.s1 - o.s > 12 + o.v * 3.2) continue;
      if (rRed) { if (o.next === N && this.nextLane(o) === myLane) return true; continue; }
      if (!(L.n < K.n || L.limit < K.limit || (L.edge.kind === 'alley' && K.edge.kind !== 'alley'))) continue; // 내가 큰길(같은 급)이면 그냥 가요
      if (o.next === N || (a.turn !== 'R' && o.turn === 'S')) return true; // 우회전은 내가 들어갈 길로 오는 차만, 나머지는 큰길을 곧게 지나가는 차도 먼저 보내요
    }
    return false;
  }
  // 📯 빵빵: 내 앞에서 꾸물거리는 차들이 알아듣고 가요 (빨간불에 선 차는 그대로 · 불법 주차는 missions가 처리)
  honk(P, sim) {
    const fx = Math.sin(sim.heading), fz = Math.cos(sim.heading); let n = 0;
    for (const a of this.cars) {
      if (!a.active || Math.abs((a.y || 0) - (P.y || 0)) > 2.6) continue;
      const dx = a.x - sim.x, dz = a.z - sim.z, al = dx * fx + dz * fz, la = Math.abs(dx * fz - dz * fx);
      if (al < P.len / 2 - 1 || al > 75 || la > 2.4 + al * 0.03) continue;
      const L = a.link; let red = false;
      if (a.state === 'road' && L.to.signal && a.turn !== 'R' && a.s < L.stopS + 0.3) { const st = signalState(L.to, L.axis, this.t); red = (a.turn === 'L' || a.turn === 'U' ? st.l : st.s) === 'R'; }
      if (red) { if (L.stopS - a.s < 45) break; continue; }
      if (!(a.hk > 0)) { a.hkT = this.t; n++; }
      a.hk = 7; a.kick = 1; if (a.dwell > 0.5) a.dwell = Math.max(a.dwell, 4.6); // kick: 빵 하면 바로 튀어 나가요
      if (a.v < 0.4 && this.t - (a.hkT || 0) > 1.6) a.ghost = a.pass = 6; // 빵빵 했는데도 막혀서 못 가면 비켜 줘요
      else if (a.state === 'road' && a.v < 9 && L.n > 1 && a.laneTarget === a.laneF && !a.isBus && a.turn === 'S') { const t = [a.lane + 1, a.lane - 1].find((x) => x >= 0 && x < L.n && !(L.bus && x === L.n - 1) && cbLane(a, L, x) === x && this.laneFree(a, x)); if (t !== undefined && L.stopS - a.s > 40) a.laneTarget = okLane(L, t); }
    }
    return n;
  }
  // 옆 차로로 가면 앞이 얼마나 비어 있나 (같은 길 조각 안에서 · 정지선까지)
  laneGap(a, lane) {
    const L = a.link; let g = Math.min(90, L.stopS - a.s);
    for (const o of this.cars) { if (!o.active || o === a || o.state !== 'road' || o.link !== L || Math.abs(o.laneF - lane) > 0.7 || o.s <= a.s) continue; const d = o.s - a.s - (o.len + a.len) / 2; if (d < g) g = d; }
    return g;
  }
  laneFree(a, lane) {
    for (const o of this.cars) {
      if (!o.active || o === a || o.state !== 'road' || o.link !== a.link) continue;
      if (Math.abs(o.laneF - lane) < 0.7 && Math.abs(o.s - a.s) < 9 + a.v * 0.9) return false;
    }
    return !this.meIn(a, lane);
  }
  // 🛣️ 고속도로에서 옆 차로로 옮겨도 되는가: 앞도 뒤(빠르게 다가오는 차)도 넉넉히 비었을 때만 · 길 조각이 바뀌어도 보게 자리로 따져요
  //   right: 오른쪽으로 돌아갈 때 — 1 빠른 차 (앞이 한참 비어야 · 금방 또 따라잡을 차가 있으면 그대로) · 2 느긋한 차 (들어갈 틈만 있으면) · lv0: 지금 내 앞차 빠르기 (옆 차로가 더 느리면 안 가요)
  hwFree(a, lane, right, lv0) {
    const L = a.link, D = L.dir, R = L.right, want = (lane - a.laneF) * LANE_W, ay = a.y || 0;
    const ok = (dx, dz, ov, y, half) => {
      if (y !== undefined && Math.abs(y - ay) > 2.6) return true;
      const al = dx * D.x + dz * D.z; if (al > 200 || al < -160) return true;
      if (Math.abs(dx * R.x + dz * R.z - want) > 1.9) return true;
      const h = half + a.len / 2;
      if (al >= 0) { if (!right && al < 80 && ov < lv0 + 1) return false; return al - h > (right === 1 ? Math.max(50, a.v * 2.4) : right ? 8 + a.v * 0.8 : 7 + a.v * 0.5) + Math.max(0, a.v - ov) * (right === 1 ? 7 : 3.2); }
      return -al - h > 7 + ov * 0.5 + Math.max(0, ov - a.v) * 5;
    };
    for (const o of this.cars) {
      if (!o.active || o === a) continue; const dx = o.x - a.x, dz = o.z - a.z; if (Math.abs(dx) + Math.abs(dz) > 290) continue;
      if (!ok(dx, dz, o.v, o.y, o.len / 2)) return false;
      if (o.laneTarget !== o.laneF && o.link === L && Math.abs(o.laneTarget - lane) < 0.5 && Math.abs(o.s - a.s) < 45) return false; // 그 차로로 들어오는 중인 차
    }
    const M = this.pl; if (M && M.x !== undefined && M.fx !== undefined && !ok(M.x - a.x, M.z - a.z, (M.v || 0) * (M.fx * D.x + M.fz * D.z), M.y, (M.len || 4.5) / 2 + 2)) return false;
    return true;
  }
  // 🚌 내 차(버스)가 그 차로 옆 · 바로 앞뒤에 있는가: 있으면 그 차로로 들어오지 않아요 (갑자기 끼어들지 않게)
  meIn(a, lane) {
    const M = this.pl; if (!M || M.x === undefined) return false; if (Math.abs((M.y || 0) - (a.y || 0)) > 2.6) return false;
    const L = a.link, D = L.dir, dx = M.x - a.x, dz = M.z - a.z, al = dx * D.x + dz * D.z; if (Math.abs(al) > 60) return false;
    const want = (lane - a.laneF) * LANE_W, sg = Math.sign(want), q = (dx * L.right.x + dz * L.right.z) * sg, hw = ((M.wid || 1.9) + a.wid) / 2 + 0.25;
    if (!sg || q < hw * 0.5 || q > Math.abs(want) + hw) return false; // 옮겨 갈 쪽에 없음 · 같은 차로 앞뒤
    const half = ((M.len || 4.5) + a.len) / 2, mv = (M.v || 0) * ((M.fx || 0) * D.x + (M.fz || 0) * D.z);
    return al > -(half + 6 + Math.max(0, mv - a.v) * 3 + mv * 0.6) && al < half + 4 + Math.max(0, a.v - mv) * 2.5;
  }
  // 갈 자리에 내 차가 있는가 (꺾거나 차로를 옮기는 동안): 닿기 전까지 남은 거리. 없으면 null
  meAhead(a) {
    const M = this.pl; if (!M || M.fx === undefined || Math.abs((M.y || 0) - (a.y || 0)) > 2.6) return null;
    const dx = M.x - a.x, dz = M.z - a.z, ml = M.len || 4.5, mw = M.wid || 1.9; if (dx * dx + dz * dz > 1600) return null;
    if (dx * a.fx + dz * a.fz < -(a.len + ml) * 0.35) return null; // 뒤에 있는 건 내 차가 알아서
    const v = Math.max(a.v, 3), o = this._pq || (this._pq = {}), c = Math.max(2, Math.round(ml / mw)), mv = M.v || 0;
    // 🙋 버스가 크게 돌며 '앞을 비워 달라'고 한 자리(Z): 아직 안 들어선 차는 그 앞에서 서고, 이미 들어선 차는 그대로 빠져나가요
    const ES = a.len > 7 ? [a.len * 0.42, a.len * 0.21, 0, -a.len * 0.21, -a.len * 0.42] : [a.len * 0.32, 0, -a.len * 0.32]; // (긴 화물차 · 버스는 다섯 군데: 세 군데만 보면 앞머리 1m가 빠져서, 합쳐지는 길에서 코를 내 버스 옆구리에 들이밀고 섰어요)
    let Z = M.claim || null; const zr = ((a.wid + mw) / 2 + 0.55) ** 2;
    if (Z) for (const e of ES) { const px = a.x + a.fx * e, pz = a.z + a.fz * e; for (let k = 0; k < Z.length; k += 2) if ((px - Z[k]) ** 2 + (pz - Z[k + 1]) ** 2 < zr) { Z = null; break; } if (!Z) break; }
    for (const t of [0.35, 0.8, 1.4, 2]) {
      const v0 = a.v; a.v = v; const ac = a.acc; a.acc = 0; this.predict(a, t, o); a.v = v0; a.acc = ac;
      const mx = M.x + M.fx * mv * t, mz = M.z + M.fz * mv * t;
      for (const e of ES) for (let i = 0; i < c; i++) { const f = -ml / 2 + mw / 2 + ((ml - mw) * i) / (c - 1); if (Math.hypot(o.x + o.fx * e - mx - M.fx * f, o.z + o.fz * e - mz - M.fz * f) < (a.wid + mw) / 2 + 0.25) return Math.max(0.05, v * t - 1.2); }
      if (Z) for (const e of ES) { const px = o.x + o.fx * e, pz = o.z + o.fz * e; let in1 = false; for (let k = 0; k < Z.length; k += 2) if ((px - Z[k]) ** 2 + (pz - Z[k + 1]) ** 2 < zr) { in1 = true; break; } if (in1) { if (t < 0.5) { Z = null; break; } return Math.max(0.05, v * t - 2.2); } } /* 0.35초 안에 들어설 차는 서지 못해요: 그대로 지나가요 (버스 코앞에 서 버리지 않게) */
    }
    return null;
  }

  // ---------- 매 프레임 ----------
  update(dt, simT, player, cam, desired, nightF, extras) {
    this.t = simT;
    if (this.hour == null) this.hour = 12;
    this.dow = new Date().getDay();
    // 근처 막히는 길 목록 (2초마다)
    this.jfT = (this.jfT || 0) - dt;
    if (this.jfT <= 0) {
      this.jfT = 2;
      const px = player.cx ?? player.x, pz = player.cz ?? player.z, seen = new Set(), out = [];
      for (const e0 of edgesNear(px, pz)) { this.regNow = e0.reg; break; }
      // 🚌 고속도로에 올라오면 고속 · 시외버스도 다녀요 (그때 한 대씩 만들어요: 처음부터 만들어 두면 태블릿이 무거워요)
      this.onHw = edgesNear(px, pz).some((e) => e.kind === 'highway' && !e.ramp);
      if (this.onHw && this.coaches.length < 6 && desired > 8) this.addHw();
      const rMax = this.regNow === 'seoul' ? 140 : 280; // 서울: 더 가까이에 몰아 세워 빽빽하게
      if (jamLevel(this.regNow, this.hour, this.dow) > 0.45) for (let r = 0; r <= rMax; r += 70) for (let k = 0; k < (r ? 8 : 1); k++) {
        const an = (k / 8) * Math.PI * 2;
        for (const e of edgesNear(px + Math.cos(an) * r, pz + Math.sin(an) * r)) {
          if (seen.has(e)) continue; seen.add(e);
          if (jamOf(e, this.hour, this.dow) < 0.5) continue;
          for (const L of [e.fwd, e.bwd]) if (L && L.s1 - L.s0 > 20) out.push(L);
        }
      }
      this.jamFocus = out;
    }
    this.blink = (simT % 0.8) < 0.4;
    this.rebuildGrid(player, extras); this.me = player && player.cx === undefined ? player : null; this.pl = player; this.meT = player && Math.abs(player.v || 0) < 0.4 ? (this.meT || 0) + dt : 0;
    // 활성 차량 수 조절 + 먼 차 재배치
    this.respawnT -= dt;
    if (this.respawnT <= 0) {
      this.respawnT = 0.4;
      let active = this.cars.filter((a) => a.active && !a.hwOnly).length; // (고속도로 전용 차는 따로 세요)
      for (const a of this.cars) {
        if (!a.active || a.keep) continue;
        const d = Math.hypot(a.x - (player.cx ?? player.x), a.z - (player.cz ?? player.z));
        if (d > (a.gapOwned ? 950 : this.jamFocus && this.jamFocus.length > 4 ? (this.regNow === 'seoul' ? 190 : 240) : 620)) {
          a.gapOwned = false; // 내 노선 앞차 · 뒷차 역할 끝
          if (a.hwOnly) { if (!this.onHw || !this.placeNear(a, player.x, player.z, cam, 150, 520)) { a.active = false; a.obj.group.visible = false; } continue; }
          if (active > desired) { a.active = false; a.obj.group.visible = false; active--; }
          else this.placeNear(a, player.x, player.z, cam, 150, 520);
        }
      }
      if (this.onHw && desired > 8) if (this.coaches.filter((c) => c && c.active).length < 4) for (const a of this.coaches) if (a && !a.active && Math.random() < 0.14 && this.coaches.filter((c) => c && c.active && !!c.coach === !!a.coach).length < (a.coach ? 2 : 3) && this.placeNear(a, player.cx ?? player.x, player.cz ?? player.z, cam, 150, 500)) break; // 고속 · 시외버스 (대수와 따로 · 드문드문)
      let budget = 3;
      for (const a of this.cars) {
        if (active >= desired || budget <= 0) break; if (a.hwOnly) continue;
        if (!a.active) { const jam = desired > 130; if (this.placeNear(a, player.cx ?? player.x, player.cz ?? player.z, cam, jam ? 70 : 120, jam ? 380 : 480)) { active++; budget--; } }
      }
    }
    for (const a of this.cars) if (a.active) this.step(a, dt, nightF);
    this.updatePeds(dt, simT, player.cx != null ? { ...player, x: player.cx, z: player.cz } : player);
  }

  step(a, dt, nightF) {
    const L = a.link;
    // 🚌 버스: 종류마다 빠르기가 달라요 (급행 · 간선은 큰길에서 제한속도보다 조금 더, 지선 · 마을버스는 조금 덜)
    //    좁은 길 · 어린이 보호구역(30 이하)에선 어떤 버스도 제한속도 안에서 · 고속도로는 속도 제한 장치(110) 안에서
    const bp = a.isBus ? busPace(a) : null;
    let vDes;
    if (bp) { const ov = lerp(bp.over[0], bp.over[1], clamp((a.pers - 0.88) / 0.22, 0, 1)); vDes = Math.min(L.limit + (L.limit <= 30 ? Math.min(ov, 1) * 0.5 : L.limit < 50 ? ov * 0.6 : ov), bp.top[L.edge.kind === 'highway' ? 1 : 0]) / 3.6; }
    else if (L.limit >= 80) { /* 🛣️ 고속도로 · 자동차전용도로: 실제 흐름처럼 제한속도 안팎으로 (승용차 98~116 · 1톤 트럭 · 통학차는 90~100, 제한 100 기준) */ const k = clamp((a.pers - 0.88) / 0.22, 0, 1); vDes = (L.limit + (a.slowHw === 2 ? lerp(-17, -9, k) : a.slowHw ? lerp(-10, 0, k) : lerp(-2, 16, k))) / 3.6; }
    else vDes = (L.limit / 3.6) * a.pers;
    // 내 노선 앞차 · 뒷차 (busgap.js): 뒷차는 간격을 두려고 조금 천천히, 앞차는 내가 따라붙으면 조금 서둘러요 (제한속도 +10 안에서)
    const gk = bp && a.gapOwned && a.gapK ? a.gapK : 1;
    if (gk !== 1) vDes = gk > 1 ? Math.min(vDes * gk, Math.max(vDes, (L.limit + 10) / 3.6)) : vDes * gk;
    // 다음 길의 제한속도가 낮으면 (어린이 보호구역 · 골목 들머리) 미리 살살 줄여서 들어가요
    if (a.state === 'road' && a.next && a.next.limit < L.limit) { const vn = (a.next.limit / 3.6) * 1.05; if (vn < vDes) vDes = Math.min(vDes, Math.sqrt(vn * vn + 3.2 * Math.max(0, L.s1 - a.s - 4))); }
    if (this.hazards && L.edge.bumps && this.hazards.bumpAhead(L, a.s, 22 + a.v * 1.5)) vDes = Math.min(vDes, (L.edge.school ? 15 : 20) / 3.6); // 과속방지턱 앞 감속
    if (W.toll && L.edge.kind === 'highway' && Math.abs(a.z - W.toll.z) + Math.abs(a.x - W.toll.x) < 90) vDes = Math.min(vDes, 12);
    { // 🚦 정체: 가다 서다 (속도가 물결처럼 오르내려요)
      // 버스전용차로(가로변 맨 오른쪽 · 중앙 1차로)를 달리는 버스는 정체와 상관없이 쭉 가요
      const inBusLane = a.isBus && ((L.cbus && a.lane === 0) || (L.bus && a.lane === L.n - 1));
      const jl = inBusLane ? 0 : jamOf(L.edge, this.hour ?? 12, this.dow) * (bp ? bp.jam : 1); // 버스 기사님은 막히는 길도 요령 있게 (끝차로 · 정류장 앞은 덜 막혀요)
      if (a.go > 0) a.go -= dt;
      if (jl > 0.3 && !(a.hk > 0) && !(a.go > 0)) { const wave = 0.5 + 0.5 * Math.sin(this.t * 0.3 + (L.id % 97) * 0.7 - a.s * 0.025 + a.lane * 2.3); /* 차로마다 가다 서다 박자가 달라요 → 그때그때 잘 빠지는 차로가 생겨요 */ const nearSig = L.to.signal && L.stopS - a.s < 45 ? 0.35 : 1; /* 신호 앞에서는 초록불에 제대로 빠져나가요 (안 그러면 교차로가 꽉 막혀 버려요) */ vDes *= Math.max(0.12, 1 - jl * 1.1 * nearSig * (0.55 + 0.45 * (1 - wave))); }
    }
    let gap = 1e9, lv = 0;
    // 비켜 지나가는 중(ghost)에는 서 있는 것만 뚫고 가요 — '달리고 있는' 앞차(내 버스 포함)는 보통 때처럼 따라감
    //  (예전엔 앞을 아예 안 봐서, 뒤에서 온 버스가 달리는 내 버스를 그대로 뚫고 지나갔어요)
    let ld = this.leader(a); if (a.ghost > 0 && !(ld.who && ld.v > 1.5 && ld.gap < 60)) ld = { gap: 1e9, v: 0 };
    // 🚧 길에 서 있는 것(불법 주차 · 고장 차처럼 교통에 끼지 않는 것)은 뚫고 가지 않고 옆 차로로 돌아서 지나가요
    if (a.state === 'road' && L.n > 1 && ld.who && ld.who !== this.pl && ld.who.link === undefined && !ld.who.mode && ld.v < 0.5 && ld.gap < 38 && !(a.dwell > 0)) {
      if (a.arS === undefined || a.arL !== L.id) { const C = [a.lane - 1, a.lane + 1].filter((x) => x >= 0 && x < L.n && (!L.cbus || cbLane(a, L, x) === x)), t = C.find((x) => !(L.bus && x === L.n - 1 && !a.isBus) && this.laneFree(a, x)) ?? (a.v < 1 ? C.find((x) => this.laneFree(a, x)) : undefined); if (t !== undefined && a.laneF === a.laneTarget) { /* 막혀 서 있으면 버스 차로로라도 잠깐 비켜 가요 */ a.laneTarget = L.hi !== undefined ? okLane(L, t) : t; a.arS = a.s + ld.gap + (ld.who.len || 4.5) + a.len + 5; a.arL = L.id; } }
      if (a.arS !== undefined && a.arL === L.id && a.laneF !== a.laneTarget && ld.gap > 3.4) ld = { gap: Math.max(ld.gap, 9), v: 1.2, who: ld.who }; // 비켜 나가는 동안은 천천히 다가가며 꺾어요
    }
    if (a.arS !== undefined) { if (a.arL !== L.id) a.arS = undefined; else if (a.s > a.arS && a.laneF === a.laneTarget) { a.arS = undefined; if (a.isBus) a.laneTarget = L.cbus ? cbLane(a, L, L.n - 1) : L.hi !== undefined ? okLane(L, L.n - 1) : L.n - 1; } }
    gap = ld.gap; lv = ld.v;
    let meB = false, atLight = false, red = false, yel = false; a.stopD = undefined; if (a.hk > 0) { a.hk -= dt; vDes = Math.max(vDes, Math.min(L.limit, a.isBus ? 60 : 70) / 3.6) * 1.12; }
    a.ghost = Math.max(0, a.ghost - dt); if (a.pass > 0) a.pass -= dt;
    // 내 차 옆을 비켜 지나가던 차는 다 지나갈 때까지 (빨간불이라고 내 버스와 겹친 채 멈추지 않게)
    const P0 = this.pl; let overMe = false; if ((a.ghost > 0 || a.pass > 0) && P0) { const dx = a.x - P0.x, dz = a.z - P0.z, h = P0.heading ?? Math.atan2(P0.fx || 0, P0.fz || 1), s0 = Math.sin(h), c0 = Math.cos(h); if (Math.abs(dx * s0 + dz * c0) < (P0.len + a.len) / 2 + 0.6 && Math.abs(dx * c0 - dz * s0) < ((P0.wid || 2.4) + a.wid) / 2) { overMe = true; a.ghost = Math.max(a.ghost, 0.6); a.om = true; } } if (!overMe) a.om = false; // om: 겹쳐 비켜 지나가는 중 → 내가 다시 달려도 떨어질 때까지 안 부딪힌 것으로

    if (a.state === 'road') {
      const toEnd = L.s1 - a.s;
      // 🚗 오른쪽으로 돌 차가 끝내 길가 차로로 못 들어갔으면 (옆에 버스 · 다른 차가 있어서), 안쪽 차로에서 옆 차 앞을 가로질러 돌지 않고 그냥 곧게 가요 (실제 운전자처럼 다음에서 돌아요)
      if (a.turn === 'R' && !a.R && L.n > 1 && Math.round(a.laneF) < L.n - 1 && toEnd < 24 && toEnd > 3 && !(a.dwell > 0)) { const o = L.to.out.find((q) => q !== L.rev && !q.edge.parked && turnType(L, q) === 'S'); if (o) { a.next = o; a.turn = 'S'; a.nextRi = -1; a.laneTarget = Math.round(a.laneF); } }
      if (a.turn !== 'S') vDes = Math.min(vDes, (a.isBus ? 7.2 : 7.5) + Math.max(0, toEnd - 10) * 0.12);
      // 신호
      if (a.s < L.stopS + 0.3) {
        let must = false, rRed = false; const joint = L.to.edges.length <= 2; // 갈림 없이 길만 이어지는 마디 (고속도로는 30m쯤마다): 교차로처럼 서거나 양보할 일이 없어요
        if (L.to.signal) {
          const st = signalState(L.to, L.axis, this.t);
          const sig = a.turn === 'L' || a.turn === 'U' ? st.l : st.s;
          if (a.turn === 'R') { must = false; rRed = st.s === 'R'; }
          else if (sig === 'R') must = red = !overMe;
          else if (sig === 'G') { if (L.stopS - a.s < 90) a.go = 7; } // 🟢 초록불: 막히는 시간이라도 교차로는 빨리빨리 빠져나가요
          else if (sig === 'Y') { // 💨 주황불: 빨간불 전에 닿을 수 있으면 밟고 쌩 지나가고, 안 되면 서요
            const dS = L.stopS - a.s - a.len / 2, vb = Math.min(a.isBus ? 17 : 22, Math.max(a.v, Math.min(vDes * 1.4, a.v + 3.2)));
            if (dS > vb * Math.max(0, (st.remain ?? 3) - 0.3) && dS > (a.v * a.v) / 11 + 0.5) must = red = true;
            else { yel = true; vDes = a.turn === 'S' ? Math.max(vDes, vb) * 1.05 : Math.max(vDes, 9); }
          }
        }
        // 교차로 너머가 막혔으면 진입 금지
        if (!must && !joint && a.next && !(a.pass > 0)) {
          const nl = this.nextLane(a);
          const occ = this.occ.get(a.next.id * 8 + nl);
          if (occ !== undefined && occ < a.next.s0 + a.len + 1.5 && L.stopS - a.s < 25) must = true;
        }
        // 양보: 신호 없는 교차로 · 비보호로 꺾을 때는 다가오는 내 차(플레이어)를 먼저 보내요 (실제 운전자처럼 끼어들지 않게)
        if (!must && !joint && this.me && !(a.pass > 0) && !(a.hk > 0) && !yel && this.yieldMe(a, L)) must = true; // (이음매마다 내 버스 뒤 · 옆 차가 '양보'한다며 급브레이크를 밟아, 고속도로에서 아무도 나를 앞지르지 못했어요)
        // 끼어들기 전에 살핌 (AI끼리): 빨간불 우회전 · 신호 없는 곳에서 큰길로 나갈 때는, 곧 지나갈 차를 정지선에서 먼저 보내요
        if (!must && !joint && a.next && !(a.pass > 0) && !(a.ghost > 0) && !(a.hk > 0) && !yel && L.stopS - a.s < 16 && (rRed || !L.to.signal || (a.turn === 'L' && !red && !L.to.dur[L.axis === 'z' ? 2 : 6])) && this.yieldCars(a, L, rRed, !rRed && !!L.to.signal)) must = true;
        if (must) { const g2 = L.stopS - a.s - a.len / 2; a.stopD = g2; if (g2 < gap) { gap = g2; lv = 0; atLight = true; } }
      }
      // 철도 건널목
      if (L.rail && W.crossDown[L.rail.x] && a.s < L.rail.stopS + 0.5) {
        const g4 = L.rail.stopS - a.s - a.len / 2;
        if (g4 < gap) { gap = g4; lv = 0; atLight = red = true; }
      }
      // 버스 정류장 정차 (들어갈 때 오른쪽 깜빡이, 손님을 태우고 나올 때 왼쪽 깜빡이 — 실제 기사님처럼)
      let stopBlink = 0;
      if (a.leaveT > 0) { a.leaveT -= dt; stopBlink = -1; }
      if (a.isBus && !a.coach && L.stop && a.served !== L.id && (!a.R || a.R.stopLinks.has(L.id))) {
        const stopAt = L.stop.s - (a.len / 2 - 0.8);
        const d = stopAt - a.s;
        if (d > -1.5 && d + 2.2 < gap) { gap = d + 2.2; lv = 0; }
        if (d < 45 && !L.cbus) stopBlink = 1; // (가운데 버스전용차로 정류장은 차로를 안 바꾸니 깜빡이 없이)
        if (d < 1.2 && a.v < 0.6) {
          a.dwell += dt;
          const dw = bp.dwell * (gk > 1 ? 0.8 : 1) + (gk < 1 ? (1 - gk) * 30 : 0); // 뒷차는 정류장에서 조금 더 쉬며 간격을 맞춰요
          for (const dr of a.obj.doors) dr.target = a.dwell > 0.7 && a.dwell < dw - 0.9 ? 1 : 0;
          if (a.dwell > dw) { a.served = L.id; a.dwell = 0; a.leaveT = L.cbus ? 0 : 3.5; if (a.obj.setRiders) a.obj.setRiders(Math.floor(Math.random() * 15)); }
        }
        if (d < -1.5) a.served = L.id;
      }
      if (L.cbus) a.laneTarget = cbLane(a, L, a.laneTarget); if (L.hi !== undefined) a.laneTarget = okLane(L, a.laneTarget);
      // 차선 변경
      if (a.laneF !== a.laneTarget) {
        const dir = Math.sign(a.laneTarget - a.laneF);
        const onLane = Math.abs(a.laneF - Math.round(a.laneF)) < 1e-6;
        if (onLane && !this.laneFree(a, Math.round(a.laneF) + dir)) { /* 옆 차선이 비길 기다림 */ }
        else if (!onLane && this.meIn(a, dir > 0 ? Math.ceil(a.laneF) : Math.floor(a.laneF))) a.laneTarget = dir > 0 ? Math.floor(a.laneF) : Math.ceil(a.laneF); // 옮기다가 버스가 옆에 오면 원래 차로로
        else {
          a.laneF += dir * dt * (a.arS !== undefined && a.v > 0.4 ? 0.62 : a.v > 3 ? 0.42 : 0.42 * a.v / 3); // 서 있는 채로 옆으로 미끄러지지 않게 (장애물을 비킬 때는 느려도 크게 꺾어요)
          if ((dir > 0 && a.laneF >= a.laneTarget) || (dir < 0 && a.laneF <= a.laneTarget)) a.laneF = a.laneTarget;
        }
        a.blinkDir = a.laneTarget > a.laneF ? 1 : -1;
      } else {
        a.blinkDir = a.turn === 'L' || a.turn === 'U' ? -1 : a.turn === 'R' ? 1 : 0;
        if (a.blinkDir && L.s1 - a.s > 60) a.blinkDir = 0;
        if (stopBlink && !a.blinkDir) a.blinkDir = stopBlink;
        // 추월 차선 변경
        // 🚗 앞이 막히면 더 잘 빠지는 옆 차로로 옮겨 가요 (실제 길처럼 이 차로 저 차로 · 버스전용차로는 안 들어가요)
        if (!a.isBus && L.limit < 80 && a.turn === 'S' && L.n > 1 && gap < 40 && lv < vDes * 0.85 && L.stopS - a.s > 45 && a.laneF === a.laneTarget && (a.lcT || 0) < this.t && Math.random() < dt * 0.9) {
          let best = -1, bg = gap + 9; // 지금 차로보다 9m 넘게 더 비어 있어야
          for (const x of [a.lane - 1, a.lane + 1]) { if (x < 0 || x >= L.n || (L.bus && x === L.n - 1) || cbLane(a, L, x) !== x || (L.hi !== undefined && okLane(L, x) !== x)) continue; const g = this.laneGap(a, x); if (g > bg) { bg = g; best = x; } }
          if (best >= 0 && this.laneFree(a, best)) { a.laneTarget = best; a.lcT = this.t + 7; } else a.lcT = this.t + 1.5; // 이리저리 자꾸 옮기지 않게 7초는 그대로
        }
        // 🛣️ 고속도로 · 자동차전용도로: 느린 앞차는 왼쪽으로 앞질러 가고, 다 지나면 오른쪽 차로로 돌아와요 (지정차로처럼 · 버스도)
        else if (L.limit >= 80 && L.n > 1 && !L.edge.ramp && a.turn === 'S' && a.laneF === a.laneTarget && (a.lcT || 0) < this.t && !(a.dwell > 0) && Math.random() < dt * 1.4) {
          const can = (x) => x >= 0 && x < L.n && !(L.bus && x === L.n - 1 && !a.isBus) && cbLane(a, L, x) === x && (L.hi === undefined || okLane(L, x) === x);
          const lf = a.lane - 1, rt = a.lane + 1;
          const easy = a.slowHw || a.isBus || a.pers < 0.98; // 느긋한 차 · 화물차 · 버스: 앞지르고 나면 곧바로 오른쪽으로 (빠른 차는 넉넉히 비었을 때만)
          if (gap < Math.max(45, a.v * 2) && lv < vDes - (a.slowHw ? 4.5 : 1.6) && a.v > 8) {
            const t = can(lf) && this.hwFree(a, lf, false, lv) ? lf : lf < 0 && can(rt) && this.hwFree(a, rt, false, lv) ? rt : -1; // 맨 왼쪽에서 막히면 오른쪽으로라도
            if (t >= 0) { a.laneTarget = t; a.lcT = this.t + 5; } else a.lcT = this.t + 1.2;
          } else if (can(rt) && (easy || gap > Math.max(40, a.v * 1.6)) && this.hwFree(a, rt, easy ? 2 : 1, 0)) { a.laneTarget = rt; a.lcT = this.t + 7; }
          else a.lcT = this.t + 1.5;
        }
      }
      a.lane = Math.round(a.laneF);
    } else {
      vDes = Math.min(vDes, a.turn === 'S' ? vDes : a.isBus ? 7.5 : 8.5);
    }

    // 🚌 꺾는 중 · 차로 옮기는 중에 내 차와 닿을 것 같으면 먼저 서요 (버스를 밀지 않게)
    if (!(a.ghost > 0) && !(a.pass > 0) && ((this.pl && this.pl.claim) || (a.state === 'road' && a.next && a.next.n < L.n && L.s1 - a.s < 45) /* 차로가 줄어드는 곳: 합쳐지기 전에 미리 내 버스를 살펴요 (교차로에 들어선 뒤에야 서면 이미 옆구리에 붙어 있어요) */ || ((a.state === 'cross' || a.laneF !== a.laneTarget || a.turn !== 'S') && (a.state === 'cross' || L.s1 - a.s < 30 || a.laneF !== a.laneTarget)))) { const g5 = this.meAhead(a); if (g5 !== null && g5 < gap) { gap = g5; lv = 0; meB = g5 < 9; } }
    // 🚑 긴급차(사이렌)가 뒤에서 오면: 속도를 줄이고 오른쪽 차로로 비켜요
    const SR = globalThis.__RK_SIREN;
    if (SR) {
      const dx = a.x - SR.x, dz = a.z - SR.z, lon = dx * SR.fx + dz * SR.fz;
      if (lon > -6 && lon < 95 && Math.abs(dx * SR.fz - dz * SR.fx) < 9 && (a.fx * SR.fx + a.fz * SR.fz) > 0.5) {
        vDes = Math.min(vDes, lon < 40 ? 1.2 : 4);
        if (L.n > 1 && a.lane < L.n - 1 && a.laneTarget === a.laneF && this.laneFree(a, L.n - 1)) a.laneTarget = L.n - 1;
      }
    }
    // IDM 가속
    // 🟢 초록불로 바뀌면 빨리빨리: 출발은 힘차게(승용차 0→40km/h 약 3.5초), 줄도 바짝 따라붙어요 · 주황불 · 빵빵 뒤엔 더 세게
    if (a.kick) { a.kick = 0; if (gap > 4 && !red && !(a.dwell > 0)) a.v = Math.max(a.v, Math.min(4, gap * 0.45, vDes)); } /* 📯 빵! 앞이 비어 있으면 곧바로 움직여요 */
    const hot = yel || a.hk > 0, aMax = bp ? (hot ? 3.2 : a.v < 9 ? bp.acc[0] : bp.acc[1]) : hot ? 5 : a.v < 11 ? 3.3 : 1.9, bComf = bp ? bp.brk : 2.7, T = a.v < 9 || hot ? 0.95 : 1.2, s0 = 2;
    if (globalThis.__trDbg) { a.vd = vDes; a.gp = gap; a.gw = ld.who; }
    const dv = a.v - lv;
    const sStar = s0 + a.v * T + (a.v * dv) / (2 * Math.sqrt(aMax * bComf));
    // 원하는 속도보다 빠를 때(제한속도가 낮아지는 곳 · 방지턱 앞)는 급브레이크 대신 조금 세게만 줄여요 (뒤따르던 차가 놀라지 않게)
    let acc = aMax * (Math.max(1 - Math.pow(a.v / Math.max(vDes, 0.5), bp ? bp.ex : 4), -3.8 / aMax) - Math.pow(Math.max(sStar, 0) / Math.max(gap, 0.1), 2));
    acc = clamp(acc, -9, aMax); a.acc = acc;
    a.v = Math.max(0, a.v + acc * dt);
    if (gap < 0.3 && lv < 0.5) a.v = Math.min(a.v, 0.3);
    if (a.dwell > 0) a.v = 0;
    a.braking = acc < -0.6 || (a.v < 0.2 && gap < 6);
    // 신호 대기 줄 · 정류장에 선 버스 · 건너는 사람 뒤에 선 차는 '막힌 게' 아니에요 (앞차를 뚫고 지나가지 않게, 앞에서부터 차례로 알려 줌)
    { const w = ld.who; a.wait = red || a.dwell > 0 || (meB && this.meT < 45) || !!(w && gap < 9 && (w === this.pl ? this.meT < 45 : w.wait === true || w.mode === 'crossing')); }
    a.still = a.v < 0.15 ? (a.still || 0) + dt : 0; if (a.still > (a.state === 'cross' ? 28 : 95) && !red && a.dwell === 0) { a.ghost = a.pass = 6; a.still = 60; } // 서로 기다리며 꼬리를 물고 멈춘 줄: 풀어 줘요
    if (a.v < 0.15 && !a.wait && a.dwell === 0) { a.stuck += dt; if (a.stuck > (a.link && a.link.edge.kind === 'highway' ? 4 : 9)) { a.ghost = 2.5; a.stuck = 0; } } else a.stuck = 0;

    // 이동
    if (a.state === 'road') {
      a.s += a.v * dt;
      if (a.s >= L.s1) {
        if (!a.next) { a.active = false; a.obj.group.visible = false; return; }
        this.startCross(a);
      }
      else {
        const p = lanePos(L, a.laneF, a.s);
        const latV = a.laneF !== a.laneTarget ? Math.sign(a.laneTarget - a.laneF) * 0.5 * LANE_W : 0;
        a.x = p.x; a.z = p.z;
        a.heading = L.heading - Math.atan2(latV, Math.max(a.v, 2)) * 0.6;
        a.steer = 0;
      }
    }
    if (a.state === 'cross') {
      const c = a.cross;
      c.d += a.v * dt;
      const u = Math.min(1, c.d / c.len);
      bez(c, u, _b);
      a.x = _b.x; a.z = _b.z;
      const nh = Math.atan2(_b.tx, _b.tz);
      let dh = nh - a.heading; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI;
      a.steer = clamp(dh * 8, -0.6, 0.6);
      a.heading = nh;
      if (u >= 1) {
        const N = a.next;
        if (a.R) a.ri = a.nextRi >= 0 ? a.nextRi : Math.max(0, a.R.links.indexOf(N));
        a.link = N; a.s = N.s0 + 1 + (c.d - c.len); if (c.keep !== undefined) { a.laneF = c.lane; a.lane = Math.round(c.lane); a.laneTarget = c.keep; } else a.lane = a.laneF = a.laneTarget = c.lane;
        a.state = 'road'; a.cross = null; a.served = -1;
        this.chooseNext(a);
        if (c.keep !== undefined && a.turn === 'S' && c.keep < N.n) a.laneTarget = c.keep;
        else if (a.isBus && !(a.coach && N.limit >= 80 && a.turn === 'S')) a.laneTarget = a.turn === 'L' || a.turn === 'U' ? 0 : N.n - 1;
      }
    }
    a.fx = Math.sin(a.heading); a.fz = Math.cos(a.heading);

    // 모델 반영
    const g = a.obj.group;
    let gy = 0, gp = 0;
    {
      const Lk = a.link;
      if (a.state === 'cross') gy = Lk.to.y;
      else if (Lk.y0 || Lk.y1) { gy = linkY(Lk, a.s); gp = -Math.atan((Lk.y1 - Lk.y0) / Lk.len); }
    }
    a.y = a.state === 'cross' ? gy || groundY(a.x, a.z) : roadYAt(a.link, a.s, a.x, a.z);
    g.position.set(a.x, gy, a.z);
    g.rotation.order = 'YXZ';
    g.rotation.y = a.heading; g.rotation.x = gp;
    for (const w of a.obj.wheels) {
      w.spin.rotation.x += (a.v / w.r) * dt;
      if (w.front) w.pivot.rotation.y = a.steer;
    }
    if (a.obj.updateDoors) a.obj.updateDoors(dt);
    if (a.obj.school) schoolLamps(a.obj, a.v < 0.6, performance.now() / 1000);
    const lm = a.obj.lights;
    const tail = (nightF > 0.3 ? 0.7 : 0.12) + (a.braking ? 2.2 : 0);
    if (Math.abs(lm.tail.emissiveIntensity - tail) > 0.01) lm.tail.emissiveIntensity = tail;
    const bl = this.blink ? 2.5 : 0;
    lm.indL.emissiveIntensity = a.blinkDir < 0 ? bl : 0;
    lm.indR.emissiveIntensity = a.blinkDir > 0 ? bl : 0;
  }

  nextLane(a) { return okLane(a.next, cbLane(a, a.next, this.nextLane0(a))); }
  nextLane0(a) {
    const N = a.next;
    // 나란히 꺾는 두 차가 교차로 안에서 한 차로로 겹쳐 들어가지 않게: 안쪽 차로에서 돌면 안쪽 차로로, 그 옆 차로에서 돌면 그 옆 차로로
    if (a.turn === 'U') return 0;
    if (a.turn === 'L') return Math.min(a.link ? a.lane : 0, N.n - 1);
    if (a.turn === 'R') { const k = a.link && !a.isBus ? Math.max(0, a.link.n - 1 - a.lane) : 0, l = Math.max(0, N.n - 1 - k); return a.isBus ? N.n - 1 : (N.bus && l === N.n - 1 && N.n > 1 ? N.n - 2 : l); }
    let l = a.link && !N.cbus && !a.link.cbus && a.turn === 'S' ? laneMap(a.link, N, a.lane) : Math.min(a.lane, N.n - 1);
    // 버스는 길가 차로로 가되, 교차로 안에서는 한 번에 한 차로만 옮겨요
    //  (예전엔 1차로에 있던 버스가 교차로를 건너며 곧장 맨 끝 차로로 대각선으로 넘어와, 옆 차로를 달리던 내 버스 앞을 가로질렀어요 — 세기 4.9 접촉)
    if (a.isBus && !(a.coach && N.limit >= 80)) l = Math.min(N.n - 1, l + 1);
    else if (N.bus && l === N.n - 1 && N.n > 1) l = N.n - 2;
    return l;
  }

  startCross(a) {
    const L = a.link, N = a.next;
    let lane = this.nextLane(a), keep;
    // 🛣️ 곧게 이어지는 길 조각 사이에서는 옮기던 차로 변경을 그대로 이어가요 (고속도로는 조각이 30m 남짓이라, 조각마다 끊기면 차로를 영영 못 바꿔요)
    if (a.turn === 'S' && a.laneF !== a.laneTarget && N.n === L.n && !N.cbus && !L.cbus && N.hi === undefined && L.hi === undefined && a.laneTarget < N.n && L.to.edges.length <= 2 && L.dir.x * N.dir.x + L.dir.z * N.dir.z > 0.9) { keep = a.laneTarget; lane = a.laneF; }
    const p0 = { x: a.x, z: a.z };
    const p3 = lanePos(N, lane, N.s0 + 1);
    const dist = Math.hypot(p3.x - p0.x, p3.z - p0.z);
    const k = dist * 0.42 + (a.turn === 'U' ? 8 : 0);
    const c = {
      p0, p3, lane, keep, d: Math.max(0, a.s - L.s1),
      p1: { x: p0.x + L.dir.x * k, z: p0.z + L.dir.z * k },
      p2: { x: p3.x - N.dir.x * k, z: p3.z - N.dir.z * k },
    };
    let len = 0, px = p0.x, pz = p0.z;
    for (let i = 1; i <= 12; i++) { bez(c, i / 12, _b); len += Math.hypot(_b.x - px, _b.z - pz); px = _b.x; pz = _b.z; }
    c.len = Math.max(1, len);
    a.cross = c; a.state = 'cross';
  }

  // ---------- 보행자 ----------
  updatePeds(dt, t, player) {
    if (!this._walkT || this._walkT-- <= 0) {
      this._walkT = 30;
      this._near = W.walks.filter((wk) => { const e = wk.e; if (wk.s1 - wk.s0 < 14) return false; const mx = (e.a.x + e.b.x) / 2, mz = (e.a.z + e.b.z) / 2; return Math.hypot(mx - player.x, mz - player.z) < 260 + e.len / 2; });
    }
    for (const p of this.peds) {
      if (!p.active || Math.hypot(p.x - player.x, p.z - player.z) > 260) {
        // 플레이어 근처 보도나 횡단보도에 다시 배치
        const near = this._near || [];
        if (!near.length) { p.active = false; p.mesh.visible = false; continue; }
        p.walk = null; p.nx = p.nz = 0;
        if (Math.random() < 0.3) this.assignCrosser(p, player);
        if (p.mode !== 'waiting') {
          const wk = pick(near);
          p.mode = 'walk'; p.walk = wk;
          p.pp = wk.s0 + 2 + Math.random() * Math.max(1, wk.s1 - wk.s0 - 4); p.dir = Math.random() < 0.5 ? 1 : -1;
          p.spd = 1.1 + Math.random() * 0.5;
          p.lat = wk.side * (wk.e.hw + 1.2 + Math.random() * 2.2);
        }
        p.active = true; p.mesh.visible = true;
      }
      let moving = true;
      if (p.mode === 'walk' && !p.walk) { p.active = false; p.mesh.visible = false; continue; }
      if (p.mode === 'walk') {
        const wk = p.walk, e = wk.e;
        p.pp += p.dir * p.spd * dt;
        if (p.pp > wk.s1 - 1.5 || p.pp < wk.s0 + 1.5) { p.dir = -p.dir; p.pp = Math.max(wk.s0 + 1.5, Math.min(wk.s1 - 1.5, p.pp)); }
        p.x = e.a.x + e.dir.x * p.pp - e.dir.z * p.lat; p.z = e.a.z + e.dir.z * p.pp + e.dir.x * p.lat;
        p.fx = e.dir.x * p.dir; p.fz = e.dir.z * p.dir; p.v = 0; p.vx = p.vz = 0;
      } else {
        const L = p.L;
        const st = signalState(L.to, L.axis, t);
        const ok = st.s === 'R' && st.l === 'R';
        if (p.mode === 'waiting') {
          moving = false; p.vx = p.vz = 0;
          // 실제처럼 보행 신호가 켜지면 다 같이 건너기 시작하고, 늦게 온 사람은 다음 신호를 기다려요 (꺾어 나가는 버스가 하염없이 못 가지 않게)
          const wp = ok ? walkPhase(L.to, L.axis, t) : null;
          if (wp && wp.el < 6 && wp.left > (p.edge * 2) / p.spd * 0.8 && Math.random() < dt * 2) { // 차가 횡단보도에 걸쳐 서 있으면 지나갈 때까지 기다려요
            const cx = player.x - (L.to.x - L.dir.x * p.back), cz = player.z - (L.to.z - L.dir.z * p.back), al = cx * L.dir.x + cz * L.dir.z, la = cx * L.right.x + cz * L.right.z;
            if (!(Math.abs(la) < p.edge && Math.abs(al) < (player.len || 5) / 2 + 1)) p.mode = 'crossing';
          }
          p.fx = -L.right.x * p.side; p.fz = -L.right.z * p.side;
        } else if (p.mode === 'crossing') {
          const w = -p.side * p.spd * (ok ? 1 : 1.6); p.lat += w * dt; p.vx = L.right.x * w; p.vz = L.right.z * w;
          if (p.lat * p.side < -p.edge) { p.side = -p.side; p.lat = p.edge * p.side; p.mode = 'waiting'; if (Math.random() < 0.75) p.active = false; }
        }
        const of = p.off && p.off[p.lat > 0 ? 1 : 0], ok2 = of ? Math.max(0, 1 - (p.edge - Math.abs(p.lat)) / 2.6) : 0; // 모퉁이에서 기다리는 자리(우회전하는 버스 길 밖)에서 횡단보도로 비스듬히
        p.x = L.to.x - L.dir.x * p.back + L.right.x * p.lat + (of ? of[0] * ok2 : 0);
        p.z = L.to.z - L.dir.z * p.back + L.right.z * p.lat + (of ? of[1] * ok2 : 0);
        p.v = 0;
      }
      if (p.nx || p.nz) { p.x += p.nx; p.z += p.nz; const k = Math.max(0, 1 - dt * 0.12); p.nx *= k; p.nz *= k; if (Math.abs(p.nx) + Math.abs(p.nz) < 0.05) p.nx = p.nz = 0; } // 버스에게 길을 비켜 준 만큼
      // 플레이어 피하기
      const dx = p.x - player.x, dz = p.z - player.z, d = Math.hypot(dx, dz);
      if (d < player.len / 2 + 1.2 && player.v > 0.5) { p.x += (dx / d) * 0.8; p.z += (dz / d) * 0.8; if (p.mode === 'walk') p.pp += p.dir * 1.5; }
      p.phase += dt * 7 * (moving ? 1 : 0); p.y = groundY(p.x, p.z);
      p.mesh.position.set(p.x, p.y + (p.mode === 'walk' ? 0.15 : 0), p.z);
      p.mesh.rotation.y = Math.atan2(p.fx, p.fz);
      animPed(p.mesh, p.phase, moving);
    }
  }
  assignCrosser(p, player) {
    const ns = (this._sigNodes || (this._sigNodes = W.nodes.filter((n) => n.signal))).filter((n) => Math.hypot(n.x - player.x, n.z - player.z) < 220);
    if (!ns.length) { p.active = false; return; }
    const n = pick(ns), L = pick(n.inc);
    p.mode = 'waiting'; p.L = L;
    p.back = L.len - L.s1 + 2.4;
    // 기다리는 자리: 옆에서 만나는 길(우회전하는 버스가 지나는 자리) 위면 더 안쪽으로, 그래도 길 위면 이 횡단보도는 쓰지 않아요
    const px = L.to.x - L.dir.x * p.back, pz = L.to.z - L.dir.z * p.back; let ed = 0;
    for (let e = L.edge.hw + 1.7; e < L.edge.hw + 5 && !ed; e += 0.8) { let ok = true; for (const sg of [1, -1]) { const x = px + L.right.x * e * sg, z = pz + L.right.z * e * sg; for (const q of edgesNear(x, z)) { if (q === L.edge || q.elevated || q.ramp) continue; const dx = x - q.a.x, dz = z - q.a.z, t = Math.max(0, Math.min(q.len, dx * q.dir.x + dz * q.dir.z)); if (Math.hypot(dx - q.dir.x * t, dz - q.dir.z * t) < q.hw + 1.1) { ok = false; break; } } if (!ok) break; } if (ok) ed = e; }
    if (!ed) { p.mode = 'walk'; p.active = false; return; }
    p.edge = ed; p.off = [-1, 1].map((sg) => cornerOff(L.to, px + L.right.x * ed * sg, pz + L.right.z * ed * sg));
    p.side = Math.random() < 0.5 ? 1 : -1;
    p.lat = p.edge * p.side;
    p.spd = 1.2 + Math.random() * 0.4;
  }
}
