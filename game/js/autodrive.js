// 스마트 크루즈 컨트롤(SCC) · 고속도로 주행 보조(HDA) · 자율주행
// mode 0: 꺼짐 · 1: SCC(설정 속도 + 앞차 거리 유지) · 2: 자율주행(차선 유지 + 길 따라가기 + 신호 정지 + 내비 경로)
import { W, LANE_W, roadInfoAt, lanePos, signalState, roadYAt } from './world.js';
import { clamp, angDiff } from './util.js';
import { scanPath, arcPath, needDecel } from './guard.js';

const GAPS = [1.0, 1.4, 1.8, 2.3]; // 차간 시간(초) — 1~4단계
// 운전 방식: 굽은 길에서 받는 옆 힘 · 가속 · 편한 감속 (m/s²) — [승용차, 버스]
export const STYLES = {
  easy: { n: '편안하게', lat: [1.8, 1.2], acc: [1.4, 0.75], dec: [1.8, 1.1], turn: 0.88, jerk: 1.6 },
  std: { n: '보통', lat: [2.4, 1.6], acc: [2.0, 0.95], dec: [2.4, 1.5], turn: 1, jerk: 2.6 },
  fast: { n: '빠르게', lat: [3.1, 2.0], acc: [2.7, 1.2], dec: [3.0, 1.9], turn: 1.14, jerk: 4 },
};

// ---------- 앞으로 갈 길 그리기 (점마다 높이 y · 고가/지하 길인지 el 도 같이) ----------
function pushLane(pts, L, lane, s0, s1, step = 4) {
  const el = !!(L.edge.elevated || L.edge.ramp), f = typeof lane === 'function';
  for (let s = s0; s < s1; s += step) { const p = lanePos(L, f ? lane(s) : lane, s, {}); p.y = roadYAt(L, s, p.x, p.z); p.el = el; pts.push(p); }
}
// 교차로 안: 지금 차로 끝 → 다음 길 차로 시작을 부드러운 곡선으로
//  R: 이 차가 돌 수 있는 가장 작은 반지름. 교차로가 좁아 모자라면 조금 일찍 꺾기 시작해 조금 늦게 다 펴요 (긴 버스가 바깥 나무 · 기둥 쪽으로 밀리지 않게)
function pushTurn(pts, L, lane, N, ln, R = 0) {
  const a = Math.abs(angDiff(L.heading, N.heading)); let e1 = 0, e2 = 0;
  let P1 = lanePos(L, lane, L.s1, {}), P2 = lanePos(N, ln, N.s0, {});
  if (R && a > 0.7 && a < 2.4) {
    const cr = L.dir.x * N.dir.z - L.dir.z * N.dir.x, dx = P2.x - P1.x, dz = P2.z - P1.z, t1 = (dx * N.dir.z - dz * N.dir.x) / cr, t2 = -(dx * L.dir.z - dz * L.dir.x) / -cr, T = R * Math.tan(a / 2);
    e1 = clamp(T - t1, 0, Math.min(7, (L.s1 - L.s0) * 0.5)); e2 = clamp(T - t2, 0, Math.min(9, (N.s1 - N.s0) * 0.5));
    if (e1) { P1 = lanePos(L, lane, L.s1 - e1, {}); while (pts.length && (pts[pts.length - 1].x - P1.x) * L.dir.x + (pts[pts.length - 1].z - P1.z) * L.dir.z > -0.5) pts.pop(); }
    if (e2) P2 = lanePos(N, ln, N.s0 + e2, {});
  }
  const y1 = roadYAt(L, L.s1, P1.x, P1.z), y2 = roadYAt(N, N.s0, P2.x, P2.z), el = !!((L.edge.elevated || L.edge.ramp) && (N.edge.elevated || N.edge.ramp));
  P1.y = y1; P1.el = !!(L.edge.elevated || L.edge.ramp); pts.push(P1);
  const gap = Math.hypot(P2.x - P1.x, P2.z - P1.z), h = gap * (a > 0.35 ? clamp(((4 / 3) * Math.tan(a / 4)) / (2 * Math.sin(a / 2)), 0.33, 0.6) : 0.45);
  const ax = P1.x + L.dir.x * h, az = P1.z + L.dir.z * h, bx = P2.x - N.dir.x * h, bz = P2.z - N.dir.z * h;
  for (let k = 1; k <= 8; k++) {
    const t = k / 8, u = 1 - t, c0 = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
    pts.push({ x: c0 * P1.x + b * ax + c * bx + d * P2.x, z: c0 * P1.z + b * az + c * bz + d * P2.z, y: y1 + (y2 - y1) * t, el });
  }
  return e2;
}
// 짧은 길이 여러 개 이어진 교차로: 꺾인 점들을 '이 차가 실제로 돌 수 있는 반지름 R'까지 둥글게 펴요 (2m 간격으로 다시 찍은 뒤, 너무 급한 곳만 이웃 쪽으로 당김)
function relax(pts, R) {
  const q = []; let px = pts[0].x, pz = pts[0].z, acc = 0, next = 0;
  for (let k = 0; k < pts.length; k++) { const p = pts[k], dx = p.x - px, dz = p.z - pz, l = Math.hypot(dx, dz); if (k && l < 1e-3) continue; while (l > 0 && next <= acc + l) { const t = (next - acc) / l; q.push({ x: px + dx * t, z: pz + dz * t, y: p.y, el: p.el }); next += 2; } acc += l; px = p.x; pz = p.z; }
  q.push({ ...pts[pts.length - 1] }); const n = q.length; if (n < 6) return pts;
  const lim = 1 - Math.cos(Math.min(1.2, 2.1 / R)); let bad = true;
  for (let it = 0; it < 60 && bad; it++) {
    bad = false;
    for (let i = 1; i < n - 1; i++) {
      const a = q[i - 1], b = q[i], c = q[i + 1], ux = b.x - a.x, uz = b.z - a.z, vx = c.x - b.x, vz = c.z - b.z, lu = Math.hypot(ux, uz), lv = Math.hypot(vx, vz); if (lu < 0.2 || lv < 0.2) { b.x = (a.x + c.x) / 2; b.z = (a.z + c.z) / 2; continue; }
      if (1 - (ux * vx + uz * vz) / (lu * lv) > lim) { bad = true; b.x += ((a.x + c.x) / 2 - b.x) * 0.5; b.z += ((a.z + c.z) / 2 - b.z) * 0.5; }
    }
  }
  return q;
}
const straightest = (L) => { let b = null, bd = 0.6; for (const o of L.to.out) { if (o.to === L.from || o.edge === L.edge) continue; const d = Math.abs(angDiff(L.heading, o.heading)); if (d < bd) { bd = d; b = o; } } return b; };
// 직접 운전할 때: 지금 서 있는 옆 위치를 지키며 길을 따라 곧장 가는 길 (굽은 길에서 '앞'이 어디인지 알려 줘요). 길과 나란하지 않으면 null
export function manualPath(sim, r, reach) {
  let L = r && r.link; if (!L || !L.edge) return null;
  if (Math.abs(angDiff(L.heading, sim.heading)) > Math.PI / 2) { if (!L.rev) return null; L = L.rev; }
  if (Math.abs(angDiff(L.heading, sim.heading)) > 0.4) return null;
  const s0 = (sim.x - L.from.x) * L.dir.x + (sim.z - L.from.z) * L.dir.z, a = lanePos(L, 0, 0, {}), b = lanePos(L, 1, 0, {}), w = (b.x - a.x) * L.right.x + (b.z - a.z) * L.right.z || 3.3;
  let lane = ((sim.x - a.x) * L.right.x + (sim.z - a.z) * L.right.z) / w, len = 0; const pts = [];
  if (s0 < L.s1) { pushLane(pts, L, lane, s0, L.s1, 4); len = L.s1 - s0; } else pts.push({ x: sim.x, z: sim.z });
  for (let q = 0; q < 6 && len < reach; q++) {
    const N = straightest(L); if (!N) { const e = pts[pts.length - 1]; pts.push({ x: e.x + L.dir.x * 25, z: e.z + L.dir.z * 25, y: e.y, el: e.el }); break; }
    const ln = clamp(lane, -0.3, N.n - 0.7); if (q || s0 < L.s1) pushTurn(pts, L, lane, N, ln); lane = ln;
    pushLane(pts, N, lane, N.s0 + 3, Math.min(N.s1, N.s0 + reach - len + 4), 4); len += N.len; L = N;
  }
  return pts;
}

export class AutoDrive {
  constructor() {
    this.mode = 0; this.set = 60; this.gapI = 2; this.lane = 0; this.status = ''; this.lead = null; this.link = null;
    this.hda = true; // 고속도로·자동차전용도로에서 제한속도에 맞춰 설정 속도 자동 조정
    this.autoSpd = true; // 제한속도 자동 맞춤 (+/-로 직접 정하면 꺼짐)
    this.req = 0; this.lcT = 0; this.lcMsg = ''; this.why = '';
    this.style = 'std'; this.ofs = 0; this.pass = true; this.accF = 0; this.hist = []; // 사용자가 고르는 것: 운전 방식 · 제한속도에 더하고 뺄 값 · 앞차 추월
  }
  get on() { return this.mode > 0; }
  engage(mode, sim, road) {
    this.mode = mode;
    const k = Math.round(sim.kmh / 5) * 5;
    this.autoSpd = mode === 2 ? !this.apManual : (k < 30 || !!(road && (road.kind === 'highway' || road.edge?.elevated)));
    this.set = mode === 2 && this.apManual ? this.apManual : clamp(this.autoSpd ? (road?.limit || 50) : k, 30, 160);
    this.req = 0; this.lcT = 0;
    if (road) this.lane = road.lane;
    this.link = road ? road.link : null;
    // 중앙선 쪽에 걸쳐 있어 반대 방향 길로 잡혔으면 내가 보는 방향의 길로 (안 그러면 켜자마자 되돌아가려다 사고 나요)
    if (this.link && this.link.rev && Math.abs(angDiff(this.link.heading, sim.heading)) > Math.PI / 2) { this.link = this.link.rev; this.lane = 0; }
    this.offT = 0; this.accF = 0; this.hist.length = 0; this.laneLink = this.lc = this.lock = this.plan = this.goS = this.v0 = null; this.thI = 0.2; this.aN = 0; this.halting = false; // 켤 때마다 새로: 예전에 그려 둔 차로가 남아 있으면 켜자마자 옆으로 꺾거나 헛브레이크를 밟아요
  }
  off() { this.mode = 0; this.view = null; this.plan = null; this.lead = null; }
  // 자율주행에서도 +/-로 내가 정한 속도로 달림 (Y로 다시 제한속도 따라가기)
  adjust(d) { this.set = clamp(this.set + d, 10, 180); this.autoSpd = false; if (this.mode === 2) this.apManual = this.set; }
  toggleAuto(limit) { this.autoSpd = !this.autoSpd; if (this.autoSpd && limit) this.set = limit; if (this.mode === 2) this.apManual = this.autoSpd ? 0 : this.set; return this.autoSpd; }
  get manual() { return this.mode === 2 && !this.autoSpd; }
  requestLane(d) { if (this.mode === 2) { this.req = d; this.reqT = 6; } }
  cycleGap() { this.gapI = (this.gapI + 1) % GAPS.length; }

  // 앞차 찾기 (같은 방향 · 내 차로 폭 안)
  findLead(sim, P, cars, agents, aim) {
    const fx = Math.sin(aim), fz = Math.cos(aim), rx = -fz, rz = fx;
    let best = null;
    const test = (a, v, len) => {
      const dx = a.x - sim.x, dz = a.z - sim.z;
      const along = dx * fx + dz * fz; if (along < 0 || along > 160) return;
      const lat = dx * rx + dz * rz;
      if (Math.abs(lat) > 1.9 + along * 0.012) return;
      if (a.y !== undefined && Math.abs((a.y || 0) - (P.y || 0)) > 3) return;
      const gap = along - (len + P.len) / 2;
      if (!best || gap < best.gap) best = { gap, v: v * Math.cos(angDiff(aim, a.heading ?? aim)) };
    };
    for (const a of cars) if (a.active) test(a, a.v || 0, a.len);
    for (const a of agents || []) test(a, a.v || a.s / 3.6 || 0, a.len || 4.5);
    return best;
  }

  // 다음 길로 넘어감: 미리 그려 둔 차로로 그대로 이어 가요 (교차로 한가운데서 길이 바뀌어도 핸들 · 속도가 튀지 않게)
  enter(L, lane) {
    const o = this.link, pl = this.plan;
    if (o && o.to === L.from) { this.hist.push({ L: o, lane: this.endLane ?? this.lane }); if (this.hist.length > 5) this.hist.shift(); } else this.hist.length = 0; // 지나온 길 (교차로 한가운데서도 들어온 곡선을 그대로 이어 가려고)
    if (pl && pl.L === L) this.lane = pl.ln; else if (!o || o.n !== L.n) this.lane = lane;
    this.link = L; this.lane = clamp(this.lane, 0, L.n - 1);
    if (pl && pl.L === L) { this.laneF = this.lane; this.laneLink = L; this.lc = { from: this.lane, to: this.lane, u: 1, D: 20 }; }
    this.enterLane = this.lane; // 그려 둔 길 그대로
  }
  // 매 프레임: { throttle, brake, steer(null이면 운전자가 조향) }
  update(dt, c) {
    const { sim, P, cars, agents, nav, simT, isBus } = c;
    if (!this.mode) return null;
    const v = Math.max(0, sim.vl);
    const r0 = roadInfoAt(sim.x, sim.z, sim.level === 'hwy' ? 'hwy' : 'surface');
    const road = r0 && r0.link && r0.edge ? r0 : null;
    let steer = null, aim = sim.heading;
    const hwy = !!(road && (road.kind === 'highway' || road.edge.elevated));
    this.onHwy = hwy;
    // 제한속도 자동: 자율주행은 모든 길, SCC는 고속도로·자동차전용도로에서 구간 제한속도를 그대로 유지
    //  (자율주행은 '지금 따라가는 길'의 제한속도만 봐요 — 교차로에서 스치는 골목길 30 때문에 갑자기 느려지지 않게)
    const ST = STYLES[this.style] || STYLES.std, bi2 = isBus ? 1 : 0, lim2 = (l) => Math.max(20, l + (this.ofs || 0));
    if (this.mode === 2) { if (this.autoSpd && this.link) this.set = lim2(this.link.limit || road?.limit || 50); } else if (road && this.autoSpd && hwy) this.set = road.limit;
    let vDes = this.set / 3.6;
    // 고속도로 주행 보조(HDA): 설정 속도가 높아도 구간 제한속도를 넘지 않음
    if (road && this.hda && hwy && !this.manual && this.mode === 1) vDes = Math.min(vDes, road.limit / 3.6);
    this.lcT = Math.max(0, this.lcT - dt);
    if (this.req && (this.reqT -= dt) <= 0) this.req = 0;
    let blink = 0;
    let obstacle = 1e9, obsV = 0, scan = null, coast = false; this.why = '';
    let stopAt = 1e9; const halt = (d, why) => { if (d < stopAt) { stopAt = Math.max(0.1, d); this.haltWhy = why; } }; // 서야 할 자리 (정지선 · 건너는 사람 · 길 끝)
    const BD = (sim.brakeDecel || 7) * (globalThis.__brakeMul || 1); // 실제 브레이크 힘 (설정에서 세게 해 두어도 자율주행은 똑같이 부드럽게)
    const pred = c.predict ? { pred: c.predict } : {};
    this.status = this.mode === 2 ? '자율주행' : 'SCC';

    if (this.mode === 2) {
      // 현재 링크 · 위치 (교차로 안처럼 도로 판정이 끊기는 곳은 직전 링크를 이어서 씀)
      let L = null, sNow = 0;
      // 중앙선 근처에서 반대 방향 링크로 잡히면 내 진행 방향 링크로 바꿈
      let rl = road ? road.link : null, rs = road ? road.s : 0;
      if (rl && rl.rev && Math.abs(angDiff(rl.heading, sim.heading)) > Math.PI / 2) { rs = rl.len - rs; rl = rl.rev; }
      let useRoad = !!rl;
      if (rl && this.link && rl !== this.link) {
        const exp = this.nextLink(this.link, nav);
        const nearNode = Math.hypot(sim.x - this.link.to.x, sim.z - this.link.to.z) < (this.link.to.r || 12) + 14;
        const onExp = exp && rl === exp;
        // 교차로를 지날 때 가로지르는 골목 · 옆길로 잘못 잡히면 핸들을 확 꺾어 사고가 나요.
        // 예정에 없던 길은 '그 길 한가운데를 그 방향으로 달리고 있을 때'만 받아들여요
        const along = Math.abs(angDiff(rl.heading, sim.heading)) < 0.5 && rs > (rl.s0 || 0) + 4 && rs < (rl.s1 ?? rl.len) - 4;
        if (!onExp && (nearNode || rl.edge === this.link.edge || !along)) useRoad = false;
        // 갈라지는 연결로와 겹치는 구간: 아직 지금 길 폭 안이면 그대로 (연결로로 새지 않게)
        if (useRoad && !onExp) {
          const K = this.link, e = K.edge, ps = (sim.x - K.from.x) * K.dir.x + (sim.z - K.from.z) * K.dir.z;
          const lat = Math.abs((sim.x - e.a.x) * -e.dir.z + (sim.z - e.a.z) * e.dir.x);
          if (ps > -2 && ps < K.len + 2 && lat < e.hw + 0.5) useRoad = false;
        }
      }
      // 버스 노선 운행: 교차로에서 잠깐 옆길 위에 있어도 노선 길을 계속 따라가요
      if (useRoad && this.busRoute && this.link && rl !== this.link && this.busRoute.links.includes(this.link)) {
        const ls = this.busRoute.links, k0 = this.routeIdx(this.link); let ok = false;
        for (let j = 1; j <= 3 && !ok; j++) ok = ls[(k0 + j) % ls.length] === rl;
        if (!ok) useRoad = false;
      }
      if (useRoad) { this.offT = 0; L = rl; sNow = rs; if (L !== this.link) { this.enter(L, rl === road.link ? road.lane : L.n - 1); } }
      else if (this.link) {
        if (!road) this.offT = (this.offT || 0) + dt;
        L = this.link;
        const proj = (K) => (sim.x - K.from.x) * K.dir.x + (sim.z - K.from.z) * K.dir.z;
        sNow = proj(L);
        if (sNow > L.len - 1) { const nx = this.nextLink(L, nav); if (nx) { L = nx; sNow = proj(nx); this.enter(nx, Math.min(this.lane, nx.n - 1)); } }
      }
      if (!L || this.offT > 5) { this.off(); return { lost: '도로를 벗어나서 자율주행을 껐어요' }; }
      {
        if (!Number.isFinite(this.lane)) this.lane = L.n - 1;
        if (!this.manual) { this.set = lim2(L.limit); vDes = this.set / 3.6; }
        this.lane = clamp(this.lane, 0, L.n - 1);
        if (this.keepRight && sNow > L.s0) this.lane = L.cbus ? 0 : Math.max(0, L.n - 1 - (this.keep2 ? 1 : 0)); // 버스 정류장 다가갈 땐 맨 오른쪽 차로 (중앙버스전용차로면 1차로)
        if (L.cbus) { if (this.busRoute) this.lane = 0; else if (this.lane <= 1 && L.n > 2) this.lane = 2; }
        const roadS = sNow;
        const next = this.nextLink(L, nav);
        const look = clamp(5 + v * 0.6, 5, 30);
        const turnA = next ? angDiff(L.heading, next.heading) : 0;
        // 회전 전에 미리 차로 바꾸기 (우회전 → 맨 오른쪽, 좌회전 → 맨 왼쪽)
        if (next && L.s1 - roadS < 150 && L.n > 1) { if (turnA < -0.5) this.lane = L.n - 1; else if (turnA > 0.5) this.lane = 0; }
        if (L.cbus) { if (this.busRoute) this.lane = 0; else if (this.lane <= 1 && L.n > 2) this.lane = 2; }
        // 버스 · 큰 차는 회전 반경이 커서 안쪽 차로로는 못 돌아요 → 한 차로 바깥으로 크게 돌아 들어감 (우회전: 오른쪽에서 둘째, 좌회전: 2차로)
        const big = P.len > 8;
        const laneInto = (lane, N, a) => (a < -0.5 ? Math.max(0, N.n - (big && N.n >= 2 ? 2 : 1)) : a > 0.5 ? (big ? Math.min(N.n - 1, 1) : N.median >= 1 ? 0 : Math.min(lane, N.n - 1)) : Math.min(lane, N.n - 1));
        // 교차로에 들어서면 차로를 더 바꾸지 않아요 (가운데서 목표 차로가 바뀌어 길이 옆으로 튀지 않게)
        const near = next && roadS > L.s1 - clamp(v * 1.1, 6, 16);
        if (!near) this.lock = null; else if (!this.lock || this.lock.L !== L || this.lock.N !== next) this.lock = { L, N: next, lane: Number.isFinite(this.laneF) && this.laneLink === L ? (this.lc ? this.lc.to : this.lane) : this.lane, ln: laneInto(this.lane, next, turnA) };
        if (this.lock) this.lane = this.lock.lane;
        const ln = this.lock ? this.lock.ln : next ? laneInto(this.lane, next, turnA) : 0; this.plan = next ? { L: next, ln } : null;
        // 차로 변경: 깜빡이 요청 · 느린 앞차 추월 (회전 구간이 아닐 때)
        const toEnd0 = L.s1 - roadS;
        const turnSoon = next && Math.abs(turnA) > 0.5 && toEnd0 < 220;
        if (L.n > 1 && !turnSoon && !this.lock && roadS > L.s0 && this.lcT <= 0 && Math.abs(this.laneF - this.lane) < 0.15) {
          let want = 0;
          if (this.req) want = this.req;
          else if (this.pass) {
            const ld0 = this.findLead(sim, P, cars, agents, L.heading);
            if (ld0 && ld0.gap < (hwy ? 70 : 40) && ld0.v < Math.min(vDes, L.limit / 3.6) - (hwy ? 4 : 3) && v > 5) want = -1; // 추월은 왼쪽으로
            else if (hwy && this.lane < L.n - 1 && !this.slowAhead(sim, L, this.lane + 1, roadS, cars, vDes)) want = 1; // 추월 후 오른쪽 차로로 복귀
          }
          if (want) {
            const tl = this.lane + want;
            if (tl >= 0 && tl < L.n && !(L.cbus && (this.busRoute ? tl !== 0 : tl <= 1 && L.n > 2)) && this.laneFree(sim, L, tl, roadS, cars, agents)) {
              this.lane = tl; this.lcT = hwy ? 6 : 4; this.blinkT = 3;
              this.lcMsg = this.req ? (want < 0 ? '왼쪽 차로로 변경' : '오른쪽 차로로 변경') : want < 0 ? '앞차 추월' : '주행 차로 복귀';
              this.lastDir = want;
            } else if (this.req) this.lcMsg = '옆 차로에 차가 있어 기다리는 중';
            if (this.req && (this.lane === tl || tl < 0 || tl >= L.n)) this.req = 0;
          }
        }
        if (this.blinkT > 0) { this.blinkT -= dt; blink = this.lastDir; this.status = this.lcMsg; }
        // 따라갈 길: 지금 링크 차로 → 교차로 곡선(베지어) → 다음 링크 차로
        if (!Number.isFinite(this.laneF) || this.laneLink !== L) { // 새 길: 지금 실제로 서 있는 옆 위치에서부터 차로 가운데로 부드럽게 (갑자기 옆으로 꺾지 않게)
          this.laneF = this.lane; this.laneLink = L;
          if (roadS > L.s0) { const a = lanePos(L, 0, 0, {}), lf = ((sim.x - a.x) * L.right.x + (sim.z - a.z) * L.right.z) / LANE_W; if (Math.abs(lf - this.lane) < 3) this.laneF = clamp(lf, -0.25, L.n - 0.75); this.lc = null; }
        }
// 차로 바꾸기: 거리에 맞춘 부드러운 S 곡선 (끝에서 넘쳐 중앙분리대 쪽으로 쏠리지 않게)
        if (!this.lc || this.lc.to !== this.lane) this.lc = { from: this.laneF, to: this.lane, u: 0, D: clamp(v * (isBus ? 4.6 : 3.6) * Math.sqrt(Math.max(0.3, Math.abs(this.lane - this.laneF))), isBus ? 26 : 18, 110) };
        const lc = this.lc, sB = Math.max(roadS, L.s0), laneAt = (d) => { const u = clamp(lc.u + d / lc.D, 0, 1); return lc.from + (lc.to - lc.from) * u * u * u * (u * (6 * u - 15) + 10); };
        if (roadS >= L.s0) lc.u = Math.min(1, lc.u + (v * dt) / lc.D); // 교차로를 다 빠져나온 뒤에 옮기기 시작
        this.laneF = laneAt(0); const laneEnd = laneAt(Math.max(0, L.s1 - sB)); this.endLane = laneEnd;
        // (짧은 길이 이어지는 곳에서도 멀리까지 보이게: 멈출 거리만큼 여러 길을 이어 그려요)
        const pts = [], reach = clamp(P.len / 2 + 14 + v * 5, 45, 150), segs = [{ K: L, d: -roadS, nx: next }]; // segs: 앞으로 지날 길들 (d + s = 내 위치에서 그 지점까지 거리)
        const Rm = (sim.wb / Math.sin(Math.min(1.2, sim.maxSteer))) * 1.06, H = this.hist; let back = roadS - L.s0, h0 = H.length; while (h0 > 0 && back < 14 && H[h0 - 1].L.to === (H[h0] ? H[h0].L.from : L.from)) { h0--; back += H[h0].L.len; }
        let pve = 0; const pv = h0 < H.length;
        for (let h = h0, e2 = 0; h < H.length; h++) { const K = H[h].L, nx = H[h + 1]; pushLane(pts, K, H[h].lane, h === h0 ? Math.max(0, K.s1 - 14) : K.s0 + e2 + 3, K.s1); e2 = pushTurn(pts, K, H[h].lane, nx ? nx.L : L, nx ? nx.lane : this.enterLane ?? this.laneF, Rm); if (!nx) pve = e2; }
        pushLane(pts, L, (ss) => laneAt(Math.max(0, ss - sB)), pv ? L.s0 + pve + 3 : Math.min(roadS - 6, L.s1 - 4), L.s1);
        { let K = L, kl = laneEnd, nx = next, d = L.s1 - roadS;
          if (!nx) pts.push(lanePos(L, kl, L.s1, {}));
          for (let q = 0; q < 9 && nx; q++) {
            const nl = q ? laneInto(kl, nx, angDiff(K.heading, nx.heading)) : ln; const e2 = pushTurn(pts, K, kl, nx, nl, Rm);
            if (!this.manual && nx.limit < L.limit && d < 150) vDes = Math.min(vDes, Math.sqrt((lim2(nx.limit) / 3.6) ** 2 + 2 * 0.7 * Math.max(0, d))); // 앞 길 제한속도가 낮으면 미리 살살
            const s2 = Math.min(nx.s1, nx.s0 + Math.max(12, reach - d)); pushLane(pts, nx, nl, nx.s0 + e2 + 3, s2); const sg = { K: nx, d: d - nx.s0 + 6, nx: null }; segs.push(sg); d += nx.len; if (d > reach) break; K = nx; kl = nl; nx = this.peekNext(nx, nav); sg.nx = nx;
          } }
        { const q = relax(pts, Rm); if (q !== pts) { pts.length = 0; for (const p of q) pts.push(p); } }
        let bi = 0, bd = 1e9;
        for (let k = 0; k < pts.length; k++) { const d = (pts[k].x - sim.x) ** 2 + (pts[k].z - sim.z) ** 2; if (d < bd) { bd = d; bi = k; } }
        let tp = pts[pts.length - 1], rem = look;
        for (let k = bi; k < pts.length - 1; k++) {
          const sl = Math.hypot(pts[k + 1].x - pts[k].x, pts[k + 1].z - pts[k].z);
          if (sl >= rem) { const f = rem / Math.max(1e-6, sl); tp = { x: pts[k].x + (pts[k + 1].x - pts[k].x) * f, z: pts[k].z + (pts[k + 1].z - pts[k].z) * f }; break; }
          rem -= sl;
        }
        if (globalThis.__adDbg) this.dbg = { L: L.id, nm: L.edge.name, n: L.n, lane: this.lane, s: +roadS.toFixed(0), s1: +L.s1.toFixed(0), len: +L.len.toFixed(0), nx: next ? next.id : null, nnm: next ? next.edge.name : null, tA: +turnA.toFixed(2), ln, use: useRoad, rl: rl ? rl.id : null, bi, np: pts.length, vD: +(vDes * 3.6).toFixed(0) };
        this.view = pts; this.vi = bi; // 태블릿 '주변 보기'에 그릴 길
        // 🛡️ 계획한 길(차로 → 교차로 곡선 → 다음 차로)을 따라 걸리는 차 · 사람 · 벽 (굽은 길 · 회전 중에도 놓치지 않게)
        scan = scanPath(pts, Math.min(pts.length - 1, bi + 1), sim, P, cars.concat(agents || []), c.peds, { statics: true, link: L, ...pred });
        // 경로에서 벗어나 있으면 천천히 복귀
        // 길에서 옆으로 벗어난 거리 (점이 아니라 선분까지의 거리 — 점 사이가 4m라 점까지로 재면 늘 2m쯤 나와요)
        let off = Math.sqrt(bd);
        for (const k of [bi - 1, bi]) { if (k < 0 || k >= pts.length - 1) continue; const ax = pts[k].x, az = pts[k].z, ux = pts[k + 1].x - ax, uz = pts[k + 1].z - az, l2 = ux * ux + uz * uz || 1, t = clamp(((sim.x - ax) * ux + (sim.z - az) * uz) / l2, 0, 1); off = Math.min(off, Math.hypot(sim.x - ax - ux * t, sim.z - az - uz * t)); }
        this.pathOff = off;
        if (off > 1.3) vDes = Math.min(vDes, (off > 5 ? 6 : off > 2.5 ? 10 : 18) / 3.6);
        // 앞쪽 굽은 곳: 실제로 그려진 길이 얼마나 휘는지(18m 창) 보고, 편하게 돌 수 있는 속도까지 미리 줄여요
        { const aLat = ST.lat[bi2], bDec = ST.dec[bi2] * 0.6, WN = 18, hd = this._hd || (this._hd = []); hd.length = 0; let d = 0;
          for (let k = bi; k < pts.length - 1 && d < reach; k++) { const dx = pts[k + 1].x - pts[k].x, dz = pts[k + 1].z - pts[k].z, l = Math.hypot(dx, dz); if (l < 0.3) continue; hd.push(d, Math.atan2(dx, dz)); d += l; }
          for (let a = 0; a < hd.length; a += 2) { let b = a, m = 0; while (b < hd.length && hd[b] - hd[a] < WN) { m = Math.max(m, Math.abs(angDiff(hd[a + 1], hd[b + 1]))); b += 2; } if (m < 0.06) continue;
            const vn = Math.max(isBus ? 2.6 : 3.2, Math.sqrt((aLat * WN) / m)); if (vn < vDes) vDes = Math.min(vDes, Math.sqrt(vn * vn + 2 * bDec * Math.max(0, hd[a] - 3))); } }
        const tAng = Math.atan2(tp.x - sim.x, tp.z - sim.z);
        const err = angDiff(sim.heading, tAng);
        const ld = Math.max(4, Math.hypot(tp.x - sim.x, tp.z - sim.z));
        const delta = Math.atan((2 * sim.wb * Math.sin(err)) / ld);
        const lim = sim.maxSteer / (1 + (v / sim.v0) ** 2);
        steer = clamp(delta / Math.max(0.02, lim), -1, 1);
        aim = tAng;
        // 🧱 길에서 벗어나 있을 때: 지금 꺾는 대로 가면 벽 · 건물에 닿는지 (실제로 지나갈 호를 따라 확인)
        if (off > 0.8 && v > 0.3) {
          const kap = Math.tan(clamp(steer, -1, 1) * lim) / sim.wb, arc = []; let ax = sim.x, az = sim.z, ah = sim.heading;
          for (let q = 0, far = P.len / 2 + 4 + v * 1.5; q <= far; q += 1.5) { arc.push({ x: ax, z: az }); ah += kap * 1.5; ax += Math.sin(ah) * 1.5; az += Math.cos(ah) * 1.5; }
          const w = scanPath(arc, 1, sim, P, [], null, { statics: true, maxS: P.len / 2 + 4 + v * 1.5 });
          if (w.gap < scan.gap) scan = w;
        }
        // 교차로 회전 감속
        const toEnd = L.s1 - roadS;
        if (next) {
          const turn = Math.abs(angDiff(L.heading, next.heading));
          const vTurn = (turn > 2.0 ? 8 : turn > 1.2 ? 13 : 19) * (isBus ? 0.8 : 1) * ST.turn;
          if (turn > 0.5 && toEnd < 80) vDes = Math.min(vDes, vTurn / 3.6 + Math.max(0, toEnd - 8) * 0.1);
        }
        // 과속방지턱 앞에서 감속
        if (c.hz && c.hz.bumpDist) for (const { K, d } of segs) {
          if (!K.edge.bumps || d > 90) continue; const bd2 = c.hz.bumpDist(K, Math.max(0, -d)) + d - P.len / 2; if (!(bd2 < 90)) continue;
          const vb = (K.edge.school ? 15 : 22) / 3.6, vn = Math.sqrt(vb * vb + 2 * ST.dec[bi2] * 0.6 * Math.max(0, bd2 - 2)); if (vn < vDes) { vDes = vn; this.status = '과속방지턱 감속'; } break;
        }
        // 신호등: 앞에 이어지는 길들까지 미리 봐요 (짧은 길 끝의 신호를 코앞에서야 보고 급제동하지 않게)
        const go = this.goS || (this.goS = new Set()); for (const g of go) if (!segs.some((q) => q.K === g)) go.delete(g);
        for (const { K, d, nx } of segs) {
          if (!K.to.signal || (K.from.signal && K.len < 32 && K !== segs[0].K) || (K.from.signal && K.len < P.len + 12)) continue; // 큰 교차로 안쪽의 짧은 길: 이미 들어섰으면 멈추지 말고 빠져나가요
          const dStop = d + K.stopS - P.len / 2 - 0.4; if (dStop > 130) break; if (dStop < -2.5) continue; // 앞 범퍼에서 정지선까지
          const st = signalState(K.to, K.axis, simT), left = nx && angDiff(K.heading, nx.heading) > 0.5, col = left ? st.l : st.s;
          if (col === 'G') { go.delete(K); continue; }
          // 🟡 주황불: 편하게 설 수 있으면 서고, 급하게 밟아야 하는 거리면 그대로 지나가요 (실제 버스처럼 — 손님이 넘어지지 않게)
          if (col === 'Y' && v > 2 && (v * v) / (2 * Math.max(0.3, dStop)) > ST.dec[bi2] + 0.7) go.add(K);
          if (go.has(K)) { this.status = '주황불 — 지나가는 중'; continue; }
          halt(dStop + 0.6, col === 'Y' ? '주황불 — 멈춤' : '신호 대기'); break;
        }
        // 길 끝 (막다른 길): 끝에서 멈추고 자율주행 종료
        if (!next) {
          const dEnd = L.s1 - roadS - P.len / 2;
          halt(dEnd, '길 끝 — 정지');
          if (dEnd < 4 && v < 0.5) { this.off(); return { lost: '🚧 막다른 길이라 멈췄어요. 직접 돌려서 가거나 내비 목적지를 정해 주세요' }; }
        }
        // 건널목
        if (L.rail && W.crossDown[L.rail.x] && L.rail.stopS > roadS) halt(L.rail.stopS - roadS - P.len / 2, '건널목 정지');
        // 목적지 도착
        if (!(this.busRoute && this.busRoute.links.includes(L)) && nav && nav.active && nav.route && L === nav.route.links[nav.route.links.length - 1]) {
          const dG = nav.route.goalS - roadS;
          if (dG < 60) { halt(dG, '목적지 도착'); if (dG < 3 && v < 0.5) { this.off(); return { lost: '🏁 목적지에 도착해서 자율주행을 마쳤어요', done: true }; } }
        }
      }
    }
    // 앞차: 자율주행은 계획한 길, SCC(핸들은 내가)는 지금 도는 방향의 호를 따라 찾음
    if (!scan) scan = scanPath(arcPath(sim, P, P.len / 2 + 14 + v * 4.5), 1, sim, P, cars.concat(agents || []), c.peds, pred);
    const ld = scan.gap < 1e8 ? { gap: scan.gap, v: scan.v, kind: scan.kind, who: scan.who } : null;
    this.lead = ld;
    const bComf = ST.dec[bi2], aMax = ST.acc[bi2], T = GAPS[this.gapI];
    if (ld) {
      const m = ld.kind === 'ped' ? '길 건너는 사람' : ld.kind === 'cross' ? '지나가는 차 기다림' : '';
      if (m) { // 아직 멀면 발만 떼고 지켜보고, 살살 밟아야 할 거리가 되면 그때 서요
        if (v > 2 && needDecel(v, ld.gap, 0, 1.2) < bComf * 0.9) { coast = needDecel(v, ld.gap, 0, 1.2) > bComf * 0.4; if (coast) this.status = m + ' 살피는 중'; } else halt(ld.gap - 0.6, m);
      } else { obstacle = ld.gap; obsV = Math.max(0, ld.v); if (ld.kind === 'wall') { if (ld.gap < 8) this.status = this.why = '앞이 막힘'; } else if (ld.v < v - 0.5 && ld.gap < 40) this.why = '앞차 따라 감속'; }
    }
    // 앞차: 차간 거리를 지키는 가속 계획(IDM) · 서야 할 자리: 남은 거리에 맞춰 고르게 밟기
    const dv = v - obsV, sStar = 3 + v * T * (obsV < 0.5 ? 0.6 : 1) + (v * dv) / (2 * Math.sqrt(aMax * bComf));
    let free = aMax * (1 - Math.pow(v / Math.max(vDes, 0.5), 4)); if (v > vDes) free = Math.max(free, -(v - vDes) * 0.9 - 0.1, -bComf * 1.25); // 원하는 속도를 조금 넘었을 땐 살살
    let acc = free - aMax * Math.pow(Math.max(0, sStar) / Math.max(obstacle, 0.1), 2);
    if (stopAt < 1e8) {
      const a = (v * v) / (2 * Math.max(0.3, stopAt - (v < 1.7 ? 0.3 : 0.8)));
      if (a > bComf * 0.6 || (this.halting && a > bComf * 0.3) || stopAt < 2) { this.halting = true; acc = Math.min(acc, -a); this.status = this.why = this.haltWhy; } else { this.halting = false; if (a > bComf * 0.35) coast = true; }
      if (stopAt < 6 && v < 3) acc = Math.min(acc, (Math.sqrt(2 * 0.5 * Math.max(0, stopAt - 0.8)) - v) * 1.2);
      if (stopAt < obstacle) { obstacle = stopAt; obsV = 0; }
    } else this.halting = false;
    if (coast) acc = Math.min(acc, -0.1);
    acc = clamp(acc, -8, aMax);
    // 덜컥거리지 않게: 힘을 서서히 바꿔요 (급할 때는 바로)
    const keep = stopAt <= obstacle ? 0.25 : v < 2.5 ? 0.7 : 1.5, urgent = needDecel(v, obstacle, obsV, keep) > bComf * 1.25;
    if (urgent) this.accF = acc; else { this.accF += clamp(acc - this.accF, -ST.jerk * 1.6 * dt, ST.jerk * dt * (v < 2 ? 2 : 1)); acc = this.accF; }
    let throttle = 0, brake = 0;
    // 가속은 실제로 나가는 힘을 보면서 페달을 맞춰요 (버스가 갑자기 튀어 나가 손님이 쏠리지 않게)
    this.aN = (this.aN || 0) + ((v - (this.v0 ?? v)) / Math.max(1e-3, dt) - (this.aN || 0)) * Math.min(1, dt * 6); this.v0 = v;
    if (acc > 0.05) { this.thI = clamp((this.thI ?? 0.2) + (acc - this.aN) * dt * 0.45, 0.04, 1); throttle = clamp(this.thI + (acc - this.aN) * 0.12, 0, 1); } else this.thI = Math.max(0.06, (this.thI ?? 0.2) - dt * 0.25);
    if (acc > 0.05) brake = 0;
    else if (acc < -0.35) brake = clamp((-acc - (isBus ? 0.6 : 0.3)) / BD, 0, 1); // 발만 떼도 조금 느려져요
    // 🛑 급한 상황: 지금 세게 밟아야 겨우 서는 거리면 바로 끝까지 밟음
    const need = needDecel(v, obstacle, obsV, keep);
    this.aeb = need > 3.2;
    this.blockT = scan && scan.kind === 'wall' && scan.gap < 3 && v < 0.3 ? (this.blockT || 0) + dt : 0;
    if (this.blockT > 6) { this.off(); this.blockT = 0; return { lost: '🧱 앞이 막혀서 자율주행을 껐어요 — 살짝 뒤로 빼서 다시 켜 주세요' }; }
    if (need > 3.2) { throttle = 0; brake = Math.max(brake, clamp(need / BD * 1.2, 0.35, 1)); }
    if (v < 1.7 && obstacle > 0.9) brake = Math.min(brake, 1.6 / BD); // 다 서 갈 때는 살짝 풀어서 덜컥 서지 않게
    let hold = false;
    if (v < 0.4 && obstacle < 6) { throttle = 0; brake = 0; hold = true; }
    else if (v < 0.6 && brake > 0) { brake = 0; hold = true; } // 멈춘 상태는 정차 유지(후진 방지)
    if (this.mode === 1 && ld && ld.gap < 40) this.status = 'SCC 앞차 따라가기';
    if (this.mode === 2 && hwy && this.status === '자율주행') this.status = '고속도로 자율주행';
    else if (this.mode === 1 && hwy && this.status === 'SCC') this.status = 'HDA 속도 유지';
    return { throttle, brake, steer, hold, blink };
  }
  // 옆 차로가 비었는지 (뒤 20m · 앞 30m)
  laneFree(sim, L, lane, s, cars, agents) {
    const c = lanePos(L, lane, s);
    for (const a of [...cars, ...(agents || [])]) {
      if (a.active === false || a.x === undefined) continue;
      const dx = a.x - c.x, dz = a.z - c.z;
      const al = dx * L.dir.x + dz * L.dir.z, lat = dx * L.right.x + dz * L.right.z;
      if (Math.abs(lat) < 2.2 && al > -22 && al < 32) return false;
    }
    return true;
  }
  slowAhead(sim, L, lane, s, cars, vDes) {
    const c = lanePos(L, lane, s);
    for (const a of cars) {
      if (!a.active) continue;
      const dx = a.x - c.x, dz = a.z - c.z;
      const al = dx * L.dir.x + dz * L.dir.z, lat = dx * L.right.x + dz * L.right.z;
      if (Math.abs(lat) < 2.2 && al > -22 && al < 90 && (a.v || 0) < vDes - 3) return true;
    }
    return !this.laneFree(sim, L, lane, s, cars, []);
  }
  // 순서를 바꾸지 않고 다음 길만 살펴보기 (앞쪽 굽은 길 미리 보기용)
  peekNext(L, nav) { const rk = this.rk; const r = this.nextLink(L, nav); this.rk = rk; return r; }
  // 버스 노선에서 지금 구간이 몇 번째인지 (같은 길을 두 번 지나는 노선이 있어 앞으로만 찾아요)
  routeIdx(L) {
    const ls = this.busRoute.links, n = ls.length;
    if (this.rkRoute !== this.busRoute) { this.rkRoute = this.busRoute; this.rk = -1; }
    if (this.rk >= 0 && ls[this.rk] === L) return this.rk;
    if (this.rk >= 0) for (let j = 1; j <= 8; j++) if (ls[(this.rk + j) % n] === L) return (this.rk = (this.rk + j) % n);
    return (this.rk = ls.indexOf(L));
  }
  nextLink(L, nav) {
    // 버스 노선 운행 중이면 노선 길을 그대로 따라가요 (내비 지름길로 빠지지 않게)
    if (this.busRoute) {
      const ls = this.busRoute.links, k = this.routeIdx(L);
      if (k >= 0) return ls[(k + 1) % ls.length];
    }
    if (nav && nav.active && nav.route) {
      const ls = nav.route.links, k = ls.indexOf(L);
      if (k >= 0 && k < ls.length - 1) return ls[k + 1];
    }
    let best = null, bd = 9;
    for (const o of L.to.out) {
      if (o.to === L.from || o.edge === L.edge) continue; // 유턴 안 함
      if (o.edge.kind === 'alley' && L.edge.kind !== 'alley' && L.to.out.length > 2) continue;
      const d = Math.abs(angDiff(L.heading, o.heading)) + (o.edge.name === L.edge.name ? -0.3 : 0) + ((o.edge.t === 'ramp' || o.edge.kind === 'ic') && !(L.edge.t === 'ramp' || L.edge.kind === 'ic') ? 0.8 : 0);
      if (d < bd) { bd = d; best = o; }
    }
    // 막다른 길: 끝에서 돌아 나와요 (양방향 길만)
    if (!best && L.rev && !L.edge.oneway) return L.rev;
    return best;
  }
}
// 길 a → b 를 그 차로로 지나는 점들 (지도 검사 · 시험용)
export function planPath(L, lane, N, ln) { const pts = []; pushLane(pts, L, lane, L.s0, L.s1, 3); if (N) { pushTurn(pts, L, lane, N, ln); pushLane(pts, N, ln, N.s0 + 3, N.s1, 3); } return pts; }
