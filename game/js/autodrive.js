// 스마트 크루즈 컨트롤(SCC) · 고속도로 주행 보조(HDA) · 자율주행
// mode 0: 꺼짐 · 1: SCC(설정 속도 + 앞차 거리 유지) · 2: 자율주행(차선 유지 + 길 따라가기 + 신호 정지 + 내비 경로)
import { W, LANE_W, roadInfoAt, lanePos, signalState, roadYAt, okLane, laneMap, clearAlong, trimBld, queryColliders } from './world.js';
import { clamp, angDiff } from './util.js';
import { scanPath, arcPath, needDecel, staticHit } from './guard.js';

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
// 🔄 반지름 R로만 꺾으면서 a → b (위치 + 방향)로 가는 짧은 길들 (작은 회차로 · 막다른 길 끝에서 큰 차가 실제로 돌 수 있는 길)
function arcWays(a, b, R) {
  const out = [], md = (x) => ((x % 6.283185) + 6.283185) % 6.283185, cen = (p, g) => ({ x: p.x + Math.cos(p.h) * g * R, z: p.z - Math.sin(p.h) * g * R });
  const add = (segs) => { let x = a.x, z = a.z, h = a.h, len = 0; const pts = [{ x, z }]; for (const [g, l] of segs) { const n = Math.max(1, Math.round(l)), d = l / n; for (let k = 0; k < n && l > 0.05; k++) { h += (g * d) / R / 2; x += Math.sin(h) * d; z += Math.cos(h) * d; h += (g * d) / R / 2; pts.push({ x, z }); } len += l; } if (Math.hypot(x - b.x, z - b.z) < 1.2) out.push({ pts, len }); };
  for (const g of [1, -1]) for (const q of [1, -1]) {
    const c = cen(a, g), e = cen(b, q), dx = e.x - c.x, dz = e.z - c.z, D = Math.hypot(dx, dz), hd = Math.atan2(dx, dz);
    if (g === q) {
      add([[g, md(g * (hd - a.h)) * R], [0, D], [q, md(q * (b.h - hd)) * R]]);
      if (D < 4 * R && D > 0.1) for (const w of [1, -1]) { const t = hd + w * Math.acos(D / (4 * R)), mx = c.x + Math.sin(t) * 2 * R, mz = c.z + Math.cos(t) * 2 * R, hh = (ux, uz) => Math.atan2(-ux * g, -uz * g) - Math.PI / 2, h1 = hh(mx - c.x, mz - c.z), h2 = hh(mx - e.x, mz - e.z); add([[g, md(g * (h1 - a.h)) * R], [-g, md(-g * (h2 - h1)) * R], [g, md(g * (b.h - h2)) * R]]); }
    } else if (D >= 2 * R) { const S = Math.sqrt(D * D - 4 * R * R), f = hd - Math.atan2(2 * q * R, S); add([[g, md(g * (f - a.h)) * R], [0, S], [q, md(q * (b.h - f)) * R]]); }
  }
  return out;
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
    this.offT = 0; this.back = 0; this.accF = 0; this.hist.length = 0; this.laneLink = this.lc = this.lock = this.plan = this.goS = this.v0 = null; this.thI = 0.2; this.aN = 0; this.halting = false; // 켤 때마다 새로: 예전에 그려 둔 차로가 남아 있으면 켜자마자 옆으로 꺾거나 헛브레이크를 밟아요
  }
  // 길 판정이 안 되는 자리(교차로 한가운데 · 길가)에서도 켤 수 있게: 가까운 길 중 내가 보는 방향과 맞는 것
  static nearRoad(sim, R = 14) {
    let b = null, bd = R;
    for (const L of W.links) {
      if (Math.abs(L.from.x - sim.x) > L.len + 40 || Math.abs(L.from.z - sim.z) > L.len + 40 || L.edge.elevated || L.edge.ramp || L.edge.kind === 'highway') continue;
      const dx = sim.x - L.from.x, dz = sim.z - L.from.z, s = dx * L.dir.x + dz * L.dir.z; if (s < -12 || s > L.len + 2) continue;
      const a = Math.abs(angDiff(L.heading, sim.heading)); if (a > 1) continue;
      const p = lanePos(L, L.n - 1, clamp(s, 0, L.len), {}), q = lanePos(L, 0, clamp(s, 0, L.len), {}), d = Math.min(Math.hypot(p.x - sim.x, p.z - sim.z), Math.hypot(q.x - sim.x, q.z - sim.z)) + a * 6 + (L.edge.kind === 'alley' ? 3 : 0);
      if (d < bd) { bd = d; b = { link: L, edge: L.edge, name: L.edge.name, limit: L.limit, kind: L.edge.kind, s, lane: Math.hypot(p.x - sim.x, p.z - sim.z) < Math.hypot(q.x - sim.x, q.z - sim.z) ? L.n - 1 : 0 }; }
    }
    return b;
  }
  // 🅿️ 차고지 마당에서 나가기 / 들어가기 (y: 차고지의 마당 길)
  startYard(y, out, sim) {
    const Rm = (sim.wb / Math.sin(Math.min(1.2, sim.maxSteer))) * 1.08; this.yard = y ? { ...y.path(out, Rm), i: 0, wait: 0 } : null;
    if (this.yard) this.clearYardPath(this.yard.pts, sim);
    return !!this.yard;
  }
  // 마당 길에 살짝 걸친 건물 모서리 · 기둥 · 가로수는 치우거나 충돌 상자만 깎아요 (차고지 통로가 옆 건물과 2~3m 겹쳐 버스가 마당에서 못 나오던 곳 — 마을720번 광천동 차고지,
  //  들어갈 때 문 앞 기둥을 받던 곳 — 27 · 30 · 34번 대촌마을 차고지)
  clearYardPath(pts, sim) {
    try {
      const hw = (sim.wid || 2.5) / 2, M = hw + 0.8;
      if (!pts.some((q) => staticHit(sim, q.x, q.z, M))) return;
      clearAlong([pts], 2.6, 2.3, true); trimBld([pts], hw + 1.0, 5);
      // 바로 놓인 네모 건물 상자: 마당 길을 다 비켜 주는 데 가장 조금만 깎아도 되는 면 하나를 (6m까지) 물려요
      const need = new Map(), buf = [];
      for (const q of pts) { buf.length = 0; queryColliders(q.x, q.z, M + 1, buf);
        for (const k of buf) { if (k.tag !== 'bld' || k.t !== 0 || k.low || q.x < k.x0 - M || q.x > k.x1 + M || q.z < k.z0 - M || q.z > k.z1 + M) continue;
          let n = need.get(k); if (!n) need.set(k, n = [0, 0, 0, 0]); n[0] = Math.max(n[0], q.x + M - k.x0); n[1] = Math.max(n[1], k.x1 - (q.x - M)); n[2] = Math.max(n[2], q.z + M - k.z0); n[3] = Math.max(n[3], k.z1 - (q.z - M)); } }
      for (const [k, n] of need) { let b = 0; for (let i = 1; i < 4; i++) if (n[i] < n[b]) b = i; const d = Math.min(n[b], 6); if (d <= 0.02) continue; if (b === 0) k.x0 += d; else if (b === 1) k.x1 -= d; else if (b === 2) k.z0 += d; else k.z1 -= d; }
    } catch (e) { /* 무시 */ }
  }
  yardStep(sim, P, c, v, halt) {
    const Y = this.yard; if (!Y.clean) { const q = [], g = Y.pts[Y.gate]; for (const p of Y.pts) if (!q.length || Math.hypot(p.x - q[q.length - 1].x, p.z - q[q.length - 1].z) > 0.05) q.push(p); Y.pts = q; if (Y.gate) Y.gate = Math.max(1, q.indexOf(g)); Y.i = Math.min(Y.i, q.length - 2); Y.clean = true; }
    const pts = Y.pts; let bd = 1e9, bi = Y.i, bt = 0; // 가장 가까운 선분과 그 안의 위치 (점 사이가 먼 곧은 마당에서도 앞을 제대로 보게)
    const seg = (k) => Math.hypot(pts[k + 1].x - pts[k].x, pts[k + 1].z - pts[k].z);
    for (let k = Y.i, run = 0; k < pts.length - 1 && run < 16; k++) { const ux = pts[k + 1].x - pts[k].x, uz = pts[k + 1].z - pts[k].z, t = clamp(((sim.x - pts[k].x) * ux + (sim.z - pts[k].z) * uz) / (ux * ux + uz * uz || 1), 0, 1), d = Math.hypot(sim.x - pts[k].x - ux * t, sim.z - pts[k].z - uz * t) + run * 0.02; if (d < bd) { bd = d; bi = k; bt = t; } run += Math.hypot(ux, uz) * (k === Y.i ? 1 - t : 1); }
    Y.i = bi; let rem = 5 + bt * seg(bi), a = bi, tp = null;
    for (let k = a; k < pts.length - 1; k++) { const l = seg(k); if (l >= rem) { const f = Math.max(0, rem / l); tp = { x: pts[k].x + (pts[k + 1].x - pts[k].x) * f, z: pts[k].z + (pts[k + 1].z - pts[k].z) * f }; break; } rem -= l; }
    if (!tp) { const e = pts[pts.length - 1], o = pts[pts.length - 2], l = Math.hypot(e.x - o.x, e.z - o.z) || 1; tp = { x: e.x + ((e.x - o.x) / l) * rem, z: e.z + ((e.z - o.z) / l) * rem }; } // 끝 가까이: 마지막 방향 그대로
    const err = angDiff(sim.heading, Math.atan2(tp.x - sim.x, tp.z - sim.z)), ld = Math.max(3.5, Math.hypot(tp.x - sim.x, tp.z - sim.z)), lim = sim.maxSteer / (1 + (v / sim.v0) ** 2);
    let steer = clamp(Math.atan((2 * sim.wb * Math.sin(err)) / ld) / Math.max(0.02, lim), -1, 1);
    if (Y.loop) { // 🔄 크게 도는 길(막다른 길 끝 · 회차): 그린 선을 그대로 따라가요 — 선의 굽은 정도만큼 미리 꺾고(앞먹임), 벗어난 만큼 · 틀어진 만큼 바로잡아요
      //  (앞의 한 점만 보고 꺾으면 처음에 반대로 벌리는 짧은 굽이를 잘라먹어, 돌고 나서 5m 넘게 바깥으로 나가 벽 앞에서 뒤로 빼거나 옆 차로로 넘어갔어요)
      if (!Y.hd) { Y.hd = []; Y.kp = [0]; for (let k = 0; k < pts.length - 1; k++) Y.hd.push(Math.atan2(pts[k + 1].x - pts[k].x, pts[k + 1].z - pts[k].z)); for (let k = 1; k < pts.length - 1; k++) Y.kp.push(angDiff(Y.hd[k - 1], Y.hd[k]) / Math.max(0.3, (seg(k - 1) + seg(k)) / 2)); Y.kp.push(0); }
      const h = Y.hd[bi], px = pts[bi].x + (pts[bi + 1].x - pts[bi].x) * bt, pz = pts[bi].z + (pts[bi + 1].z - pts[bi].z) * bt;
      let la = 0.5 + v * 0.45 + bt * seg(bi), kf = bi; while (kf < pts.length - 2 && la > seg(kf)) { la -= seg(kf); kf++; } // 핸들이 도는 동안 갈 거리만큼 앞의 굽은 정도
      const k0 = Y.kp[Math.min(kf, Y.kp.length - 1)], k1 = Y.kp[Math.min(kf + 1, Y.kp.length - 1)], kap = k0 + (k1 - k0) * clamp(la / Math.max(0.3, seg(kf)), 0, 1);
      const eL = (sim.x - px) * Math.cos(h) - (sim.z - pz) * Math.sin(h), eh = angDiff(sim.heading, h);
      steer = clamp((Math.atan(sim.wb * kap) + clamp(eh, -0.6, 0.6) * 1.1 - Math.atan((1.3 * eL) / (0.9 + v))) / Math.max(0.02, lim), -1, 1);
    }
    this.view = pts; this.vi = bi; this.pathOff = bd;
    let d = -bt * seg(bi); for (let k = bi; k < Y.gate && k < pts.length - 1; k++) d += seg(k); // 찻길까지
    this.status = Y.loop ? '크게 돌아 나가는 중' : Y.in ? '차고지로 들어가는 중' : '차고지에서 나가는 중';
    // 크게 돌기 전: 돌 자리로 다가오는 차가 있으면 먼저 보내요
    if (Y.loop && Y.L.n > 1 && bi < 4 && Y.wait < 16) {
      const m = pts[Math.floor(pts.length * 0.55)], busy = c.cars.concat(c.agents || []).some((o) => { if (o.active === false || o.x === undefined) return false; const vv = o.v ?? (o.s || 0) / 3.6, dx = m.x - o.x, dz = m.z - o.z, d = Math.hypot(dx, dz); if (d < 9) return true; const h = o.heading ?? 0; return vv > 1 && d < 14 + vv * 5 && (Math.sin(h) * dx + Math.cos(h) * dz) / d > 0.8; });
      if (busy) { Y.wait += c.dt; halt(0.2, '돌기 전에 오는 차 먼저 보내기'); }
    }
    // 찻길에 들어서기 전: 다가오는 차가 있으면 먼저 보내요
    if (!Y.in && bi < Y.gate && d < P.len / 2 + 9 && d > P.len / 2 - 2.5) {
      const L = Y.L, sg = (pts[Y.gate].x - L.from.x) * L.dir.x + (pts[Y.gate].z - L.from.z) * L.dir.z;
      const busy = c.cars.concat(c.agents || []).some((o) => { if (o.active === false || o.x === undefined || (o.v ?? (o.s || 0) / 3.6) < 1) return false; const al = (o.x - L.from.x) * L.dir.x + (o.z - L.from.z) * L.dir.z, la = (o.x - L.from.x) * L.right.x + (o.z - L.from.z) * L.right.z; if (Math.abs(la) > Y.hw + 1) return false; const mine = la > -0.5, t = (sg - al) / Math.max(1, o.v || 5); return mine ? al < sg + 6 && t < 6.5 : L.n < 2 && t < 0 && t > -4 && al < sg + 50; });
      if (busy && Y.wait < 14) { Y.wait += c.dt; halt(Math.max(0.2, d - P.len / 2 - 1), '찻길 차 먼저 보내기'); }
    }
    if (Y.in) { let e = -bt * seg(bi); for (let k = bi; k < pts.length - 1; k++) e += seg(k); halt(Math.max(0.1, e), '차고지 도착'); if (e < 2 && v < 0.4) Y.done = true; }
    else if (bi >= pts.length - 2 || (bi >= pts.length - 8 && bi > Y.gate && Math.abs(angDiff(sim.heading, Y.L.heading)) < 0.22)) { Y.done = true; }
    return steer;
  }
  // 🔄 큰 차가 작은 회차로(짧은 길 몇 개로 빙 도는 곳) · 막다른 길 끝을 돌 때: 실제로 돌 수 있는 길을 한 번에 정해서 끝까지 따라가요
  tryLoop(sim, P, L, roadS, nav, simT) {
    if (P.len < 8 || roadS < L.s1 - 9 || L.edge.elevated || L.edge.ramp || L.edge.kind === 'highway' || this.loopL === L) return false;
    const rl = nav && nav.route && nav.route.links, goal = rl && rl.length ? rl[rl.length - 1] : null; // 돌아 나갈 짧은 길에 이번 정류장이 있으면, 먼저 서고 나서 돌아요
    let K = L, sum = 0, mid = 0, N = null; const rk = this.rk;
    for (let q = 0; q < 5; q++) { if (K === goal && K !== L) break; const nx = this.nextLink(K, nav); if (!nx || (K.to.signal && !(K.from.signal && K.len < 32) && (K !== L || signalState(L.to, L.axis, simT)[angDiff(L.heading, nx.heading) > 0.5 ? 'l' : 's'] !== 'G')) || nx.edge.elevated || nx.edge.ramp) break; sum += angDiff(K.heading, nx.heading); if (Math.abs(sum) > 2.3) { N = nx; break; } mid += nx.len; if (mid > 46) break; K = nx; }
    if (N && N.len < 26 && N !== goal && !N.to.signal) { const nx = this.nextLink(N, nav), t = nx ? angDiff(N.heading, nx.heading) : 0; if (nx && t * sum > 0 && Math.abs(t) > 0.9 && Math.abs(sum + t) < 5 && !nx.edge.elevated && !nx.edge.ramp) { N = nx; sum += t; } } // 돌아 나온 곳이 버스보다 짧은 길이고 바로 또 꺾으면, 그 다음 길까지 한 번에 크게 돌아요
    // 🔄 작은 회전교차로 · 회차 고리를 돌아 '오던 길의 맞은편 차로'로 다시 나가는 곳: 고리 안에서 끝내지 않고 나가는 길까지 한 번에 크게 돌아요
    //  (조선대 정문 앞 고리: 반지름 10m라 버스가 고리 조각을 하나씩 따라가면 마지막에 나가는 길로 못 꺾고 화단으로 밀려났어요)
    if (N && N.len < 26 && N !== goal && !N.to.signal) { const nx = this.nextLink(N, nav); if (nx && nx === L.rev && !nx.edge.elevated && !nx.edge.ramp) { sum += angDiff(N.heading, nx.heading); N = nx; } }
    // 🔘 동네 미니 회전교차로(차 한 대 폭 · 조각 길이 13m 안의 작은 고리): 버스는 고리를 따라 못 돌아요 → 실제 버스처럼 가운데를 가로질러 나가는 길로 한 번에 꺾어요
    //  (85번이 차고지로 가다 반지름 9m 고리를 돌다 건물에 걸려 자율주행이 꺼졌어요)
    { const tiny = (K2) => !!K2 && K2.edge.oneway && K2.len < 13 && K2.edge.hw < 2.6; let K2 = this.nextLink(L, nav), n2 = 0;
      if (tiny(K2) && !tiny(L)) { while (tiny(K2) && n2++ < 9) K2 = this.nextLink(K2, nav); if (K2 && !tiny(K2) && K2 !== L && !K2.edge.elevated && !K2.edge.ramp) { N = K2; sum = angDiff(L.heading, K2.heading) || 0.01; } } }
    this.rk = rk; if (!N) { if (!L.to.signal) this.loopL = L; return false; }
    this.loopL = L;
    const R = (sim.wb / Math.sin(Math.min(1.2, sim.maxSteer))) * 1.04, a = { x: sim.x, z: sim.z, h: sim.heading }; let best = null;
    const obs = (this.stillObs || []).filter((o) => Math.hypot(o.x - sim.x, o.z - sim.z) < 90), near = (x, z) => { for (const o of obs) { const fx = o.fx ?? Math.sin(o.heading || 0), fz = o.fz ?? Math.cos(o.heading || 0), dx = x - o.x, dz = z - o.z; if (!fx && !fz) { if (Math.hypot(dx, dz) < Math.max(o.len || 4.5, o.wid || 1.9) / 2 + P.wid / 2 + 0.45) return true; continue; } if (Math.abs(dx * fx + dz * fz) < (o.len || 4.5) / 2 + 1.2 && Math.abs(dx * fz - dz * fx) < (o.wid || 1.9) / 2 + P.wid / 2 + 0.45) return true; } return false; };
    const sa = this.stopAt && this.stopAt.L === N && Number.isFinite(this.stopAt.s) ? this.stopAt.s : null; // 돌아 나가는 길 첫머리에 이번 정류장이 있으면: 정류장에 닿기 전에 길에 올라서 반듯하게 서도록 (크게 도느라 정류장을 20m 옆으로 지나치고는, 정류장에 다 왔다며 길 밖에 서서 2분씩 못 가던 곳 — 93번 선운리버프라임아파트)
    for (const ln of N.n > 1 && obs.length ? [N.n - 1, N.n - 2] : [N.n - 1]) for (let e = 1; e < 34 && N.s0 + e < N.s1 - 1; e += 4) { // (나가는 길 맨 오른쪽 차로에 불법 주차 차가 서 있으면 그 옆 차로로 나가요 — 그 차 코앞까지 가서 뒤로 빼기를 되풀이하던 곳)
      const p = lanePos(N, ln, N.s0 + e, {});
      let tailHit = 0; if (obs.length) for (let d = 1; d <= 14; d += 2) { const q = lanePos(N, ln, N.s0 + e + d, {}); if (near(q.x, q.z)) tailHit = 90; }
      for (const w of arcWays(a, { x: p.x, z: p.z, h: N.heading }, R)) {
        let c = w.len + e * 0.3 + tailHit + (ln < N.n - 1 ? 4 : 0) + (sa !== null && N.s0 + e > sa - 1.5 ? 70 : 0); if (w.len > 110) continue; for (let k = 0; k < w.pts.length; k += 2) { const q = w.pts[k]; const hk = staticHit(sim, q.x, q.z, P.wid / 2 + 0.35); if (hk) c += hk.r < 0.45 ? 6 : 40; if (!roadInfoAt(q.x, q.z, 'surface')) c += 0.6; if (obs.length && near(q.x, q.z)) c += 45; }
        if (!best || c < best.c) best = { c, e, pts: w.pts, ln }; if (globalThis.__loopDbg) globalThis.__loopDbg.push([ln, e, +c.toFixed(0), +w.len.toFixed(0), tailHit]);
      }
    }
    if (!best || best.c > 190) return false;
    const nose = best.pts.map((q, i) => { const a = best.pts[Math.max(0, i - 1)], b = best.pts[Math.min(best.pts.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, f = P.len / 2 - 0.6; return { x: q.x + ((b.x - a.x) / l) * f, z: q.z + ((b.z - a.z) / l) * f }; }); // 앞머리가 쓸고 지나가는 자리
    if (best.pts.concat(nose).some((q) => staticHit(sim, q.x, q.z, P.wid / 2 + 1.0))) { // (그린 선에서 1m 안: 버스가 선을 조금 벗어나 돌아도 안 긁히게 — 93번 무등도요 종점)
      clearAlong([best.pts, nose], 2.6, 2.3, true); // 돌아 나갈 자리에 선 가는 기둥 · 가로수는 치워요
      try { trimBld([best.pts, nose], 2.1, 3.0); } catch (e) { /* 무시 */ } // 막다른 길 끝에서 돌 때 살짝 걸리는 건물 모서리는 충돌 상자만 조금 깎아요 (06번 칠석동 종점에서 건물을 긁던 것)
    }
    for (let d = 1; d <= 14; d++) { if (N.s0 + best.e + d > N.s1 + 0.5 && d > 2 && this.nextLink(N, nav)) break; const p = lanePos(N, best.ln, N.s0 + best.e + d, {}); best.pts.push({ x: p.x, z: p.z }); } /* 나가는 길이 짧고 바로 굽으면 그 길 끝까지만: 끝을 넘겨 곧게 뻗으면 굽은 다음 길의 옆 차로(가운데 쪽)로 들어섰어요 */
    this.yard = { pts: best.pts, gate: 0, L: N, i: 0, wait: 0, loop: Math.sign(sum), ln: best.ln }; return true;
  }
  off() { this.loopL = null; this.rv = null; this.mode = 0; this.yard = null; this.view = null; this.plan = null; this.lead = null; }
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
    const ln = pl && pl.L === L ? pl.ln : null; // 크게 우회전하면 두 차로에 걸쳐 들어갔다가(소수) 맨 오른쪽으로 붙어요
    if (ln !== null) this.lane = Math.round(ln); else if (!o || o.n !== L.n) this.lane = lane;
    this.link = L; this.lane = clamp(this.lane, 0, L.n - 1);
    if (ln !== null) { this.laneF = ln; this.laneLink = L; this.lc = { from: ln, to: this.lane, u: ln === this.lane ? 1 : 0, D: 22, o: this.lane }; }
    this.enterLane = ln ?? this.lane; // 그려 둔 길 그대로
  }
  // 매 프레임: { throttle, brake, steer(null이면 운전자가 조향) }
  update(dt, c) {
    const { sim, P, cars, agents, nav, simT, isBus } = c;
    if (!this.mode) return null;
    const v = Math.max(0, sim.vl);
    if (!c.home) this.homeLs = null; else if (nav && nav.active && nav.route && nav.route.links[nav.route.links.length - 1] === c.home.L) this.homeLs = nav.route.links;
    if (this.rvN && Math.hypot(sim.x - this.rvX, sim.z - this.rvZ) > 30) this.rvN = 0;
    if (this.rvN && !this.rv && (this.rvW = (this.rvW || 0) + dt) > 20) { this.rvN--; this.rvW = 0; } // 시간이 지나면 다시 시도할 수 있게
    if (this.rv) {
      const R = this.rv; R.t += dt; const gone = Math.hypot(sim.x - R.x, sim.z - R.z);
      if (this.mode !== 2 || gone > R.d || R.t > 12 || (R.t > 0.5 && this.rearRoom(sim, P, cars.concat(agents || []), 1.2) < 0.7)) { this.rv = null; this.accF = 0; this.v0 = null; }
      else { this.status = this.why = '뒤로 조금 빼서 다시 돌기'; this.lead = null; return { throttle: 0, brake: sim.vl > 0.3 ? 0.5 : sim.vl < -1.6 ? 0 : 0.3, steer: R.st, blink: 0, rev: true }; }
    }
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

    if (!(this.mode === 2 && this.yard && this.yard.loop)) { this.crossT = 0; this.claimPts = null; }
    if (this.mode === 2 && this.yard) {
      c.dt = dt; steer = this.yardStep(sim, P, c, v, halt); vDes = Math.min(vDes, (Math.abs(steer) > 0.5 ? 9 : 14) / 3.6);
      { const lm = sim.maxSteer / (1 + (v / sim.v0) ** 2), ds = Math.abs(steer * lm - (sim.steer || 0)); if (ds > 0.22) vDes = Math.min(vDes, Math.max(0.5, 2.4 - ds * 3.6)); } /* 핸들을 반대로 다 돌릴 때까지는 기어가듯 (버스 핸들은 천천히 돌아서, 그대로 달리면 꺾는 자리를 3m씩 지나쳐 옆 차로로 넘어갔어요) */ aim = sim.heading; blink = this.yard.loop ? -this.yard.loop : this.yard.in ? 1 : (this.yard.i < this.yard.gate + 4 ? 1 : 0);
      scan = scanPath(this.view, Math.min(this.view.length - 1, this.vi + 1), sim, P, cars.concat(agents || []), c.peds, { statics: true, margin: 0.1, ...pred });
      if (this.yard.loop) { // 🙋 길을 가로질러 크게 도는 중에 지나가는 차 때문에 3초 넘게 서 있으면: 깜빡이를 켠 버스 앞을 비워 달라고 해요 (오는 차들이 버스가 갈 자리 앞에서 서요 — 차가 끊이지 않는 종점에서 몇 분씩 가로로 서 있던 문제)
        this.crossT = clamp((this.crossT || 0) + (scan.kind === 'cross' && v < 0.8 ? dt : -dt * 0.2), 0, 12);
        if (this.crossT > 3) { const Z = [], pts = this.view; let lx = sim.x, lz = sim.z, far = 0, lastD = -9; for (let k = this.vi + 1; k < pts.length && far < P.len / 2 + 14; k++) { far += Math.hypot(pts[k].x - lx, pts[k].z - lz); lx = pts[k].x; lz = pts[k].z; if (far > P.len / 2 + 0.6 && far - lastD >= 1.7) { Z.push(lx, lz); lastD = far; } } this.claimPts = Z.length ? Z : null; } else this.claimPts = null;
      }
      if (this.yard.done) { const Y = this.yard; this.yard = null; if (Y.in) { this.off(); return { lost: '🅿️ 차고지에 들어왔어요', done: true }; } this.link = Y.L; this.lane = Y.ln ?? Y.L.n - 1; this.offT = 0; this.hist.length = 0; this.laneLink = this.lc = this.lock = this.plan = null; }
    } else if (this.mode === 2) {
      // 현재 링크 · 위치 (교차로 안처럼 도로 판정이 끊기는 곳은 직전 링크를 이어서 씀)
      let L = null, sNow = 0;
      // 중앙선 근처에서 반대 방향 링크로 잡히면 내 진행 방향 링크로 바꿈
      let rl = road ? road.link : null, rs = road ? road.s : 0;
      if (rl && rl.rev && Math.abs(angDiff(rl.heading, sim.heading)) > Math.PI / 2) { rs = rl.len - rs; rl = rl.rev; }
      let useRoad = !!rl;
      if (rl && this.link && rl !== this.link) {
        const exp = this.nextLink(this.link, nav);
        const nearNode = Math.hypot(sim.x - this.link.to.x, sim.z - this.link.to.z) < (this.link.to.r || 12) + 14;
        const back = Math.abs(angDiff(rl.heading, sim.heading)) > Math.PI / 2, onExp = exp && rl === exp && !back; // 유턴할 맞은편 길을 스쳤다고 벌써 돌았다고 보지 않게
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
      if (useRoad && (this.pathOff || 0) < 1) this.back = 0;
      if (useRoad) { this.offT = 0; L = rl; sNow = rs; if (L !== this.link) { this.enter(L, rl === road.link ? road.lane : L.n - 1); } }
      else if (this.link) {
        if (!road && (this.pathOff || 0) > 3) this.offT = (this.offT || 0) + dt; else this.offT = 0; // 넓은 교차로 안(길 판정이 안 되는 곳)에서 신호를 기다려도 꺼지지 않게: 그려 둔 길에서 벗어났을 때만 셈
        L = this.link;
        const proj = (K) => (sim.x - K.from.x) * K.dir.x + (sim.z - K.from.z) * K.dir.z;
        sNow = proj(L);
        if (sNow > L.len - 1) { const nx = this.nextLink(L, nav); if (nx) { L = nx; sNow = proj(nx); this.enter(nx, Math.min(this.lane, nx.n - 1)); } }
      }
      // 큰 교차로에서 밀려나 그려 둔 길과 오래 어긋나 있으면: 앞으로 지날 길 가운데 지금 내 방향과 맞는 길로 넘어가요 (같은 자리를 빙빙 돌지 않게)
      this.awayT = (this.pathOff || 0) > 3 && v > 0.5 ? (this.awayT || 0) + dt : Math.max(0, (this.awayT || 0) - dt * 0.5);
      if (L && this.awayT > 4) {
        this.awayT = 0; let K = L, hit = null; const rk = this.rk;
        for (let q = 0; q < 6 && K; q++) { K = this.nextLink(K, nav); if (!K) break; const dx = sim.x - K.from.x, dz = sim.z - K.from.z, s = dx * K.dir.x + dz * K.dir.z, l = dx * K.right.x + dz * K.right.z; if (s > -8 && s < K.len && l > -4 && l < K.edge.hw + 5 && Math.abs(angDiff(K.heading, sim.heading)) < 1) { hit = K; break; } }
        if (hit) { L = this.link = hit; sNow = (sim.x - L.from.x) * L.dir.x + (sim.z - L.from.z) * L.dir.z; this.lane = clamp(Math.round((((sim.x - L.from.x) * L.right.x + (sim.z - L.from.z) * L.right.z) - L.median / 2) / LANE_W - 0.5), 0, L.n - 1); this.laneLink = this.lc = this.lock = this.plan = null; this.hist.length = 0; } else this.rk = rk;
      }
      if (!L || this.offT > 4) {
        // 다른 차에 밀리거나 해서 조금 벗어났으면: 가까운 내 방향 길을 다시 잡아서 돌아와요
        const nr = (this.back = (this.back || 0) + 1) < 4 ? AutoDrive.nearRoad(sim, 16) : null;
        if (!nr) { this.off(); return { lost: '도로를 벗어나서 자율주행을 껐어요' }; }
        this.offT = 0; this.link = L = nr.link; this.lane = nr.lane; sNow = nr.s; this.laneLink = this.lc = this.lock = this.plan = null; this.hist.length = 0;
      }
      {
        if (!Number.isFinite(this.lane)) this.lane = L.n - 1;
        if (!this.manual) { this.set = lim2(L.limit); vDes = this.set / 3.6; }
        this.lane = clamp(this.lane, 0, L.n - 1);
        if (this.keepRight && sNow > L.s0) this.lane = L.cbus ? 0 : Math.max(0, L.n - 1 - (this.keep2 ? 1 : 0)); // 버스 정류장 다가갈 땐 맨 오른쪽 차로 (중앙버스전용차로면 1차로)
        if (L.cbus) { if (this.busRoute) this.lane = 0; else if (this.lane <= 1 && L.n > 2) this.lane = 2; }
        // 🚧 길에 서 있는 것(불법 주차 · 고장 난 차 · 공사 구멍)이 내 차로를 막고 있으면 미리 옆 차로로
        if (L.n > 1 && agents && agents.length && !this.lock) {
          const bl = this._bl || (this._bl = []); bl.length = 0; let any = false;
          for (const o of agents) { if (o.v || o.s || o.active === false || o.x === undefined || (o.pid !== undefined)) continue; const dx = o.x - L.from.x, dz = o.z - L.from.z, s = dx * L.dir.x + dz * L.dir.z; if (s < sNow - P.len / 2 - 3 || s > Math.min(L.len, sNow + 75)) continue; const l = dx * L.right.x + dz * L.right.z, a = lanePos(L, 0, 0, {}), k = (l - ((a.x - L.from.x) * L.right.x + (a.z - L.from.z) * L.right.z)) / LANE_W, w = ((o.wid || 2) / 2 + P.wid / 2 + 0.35) / LANE_W; for (let q = 0; q < L.n; q++) if (Math.abs(q - k) < w) { bl[q] = true; any = true; } }
          if (any && bl[this.lane]) { let b = -1; for (let d = 1; d < L.n && b < 0; d++) { if (this.lane - d >= 0 && !bl[this.lane - d]) b = this.lane - d; else if (this.lane + d < L.n && !bl[this.lane + d]) b = this.lane + d; } if (b >= 0 && b !== this.lane) { this.lane = b; this.status = '막힌 차로 비켜 가기'; this.avoidT = 4; } }
        }
        if (this.avoidT > 0) this.avoidT -= dt;
        const roadS = sNow; if (this.loopL && this.loopL !== L) this.loopL = null;
        this.stillObs = (agents || []).filter((o) => !(o.v || o.s || o.active === false || o.x === undefined || o.pid !== undefined)); /* 서 있는 것(불법 주차 · 고장 차): 크게 돌 길을 고를 때 피해요 */
        if (this.tryLoop(sim, P, L, roadS, nav, simT)) { c.dt = dt; return this.update(0, c); }
        const next = this.nextLink(L, nav);
        const look = clamp(5 + v * 0.6, 5, 30);
        const turnA = next ? angDiff(L.heading, next.heading) : 0; this.nextH = next ? next.heading : L.heading;
        // 회전 전에 미리 차로 바꾸기 (우회전 → 맨 오른쪽, 좌회전 → 맨 왼쪽)
        if (next && L.s1 - roadS < 150 && L.n > 1) { if (turnA < -0.5) this.lane = L.n - 1; else if (turnA > 0.5) this.lane = 0; }
        // 램프가 낮게 덮은 차로는 비켜서 (곧 갈 길의 그런 차로도 미리)
        if (L.hi !== undefined) this.lane = okLane(L, this.lane);
        if (next && next.hi !== undefined && Math.abs(turnA) < 0.5 && L.s1 - roadS < 160) { const t = laneTo(this.lane, next, 0, false, L.n === next.n ? null : L), raw = L.n === next.n ? Math.min(this.lane, next.n - 1) : null; if (raw !== null && raw !== t) this.lane = okLane(L, clamp(t, 0, L.n - 1)); }
        if (L.cbus) { if (this.busRoute) this.lane = 0; else if (this.lane <= 1 && L.n > 2) this.lane = 2; }
        // 버스 · 큰 차는 회전 반경이 커서 안쪽 차로로는 못 돌아요 → 한 차로 바깥으로 크게 돌아 들어감 (우회전: 오른쪽에서 둘째, 좌회전: 2차로)
        const big = P.len > 8;
        const laneInto = (lane, N, a, K) => laneTo(lane, N, a, big, K);
        // 교차로에 들어서면 차로를 더 바꾸지 않아요 (가운데서 목표 차로가 바뀌어 길이 옆으로 튀지 않게)
        const near = next && roadS > L.s1 - clamp(v * 1.1, 6, 16);
        if (!near) this.lock = null; else if (!this.lock || this.lock.L !== L || this.lock.N !== next) { const lk = Number.isFinite(this.laneF) && this.laneLink === L ? (this.lc ? this.lc.to : this.lane) : this.lane; this.lock = { L, N: next, lane: lk, ln: laneInto(Math.abs(turnA) <= 0.5 ? lk : this.lane, next, turnA, L) }; } /* 곧장 갈 땐 지금 실제로 가는 차로가 이어지는 차로로 (아직 못 옮긴 목표 차로 기준으로 잡으면 교차로 안을 비스듬히 건너요) */
        if (this.lock) this.lane = this.lock.lane;
        let ln = this.lock ? this.lock.ln : next ? laneInto(this.lane, next, turnA, L) : 0;
        if (next && !this.lock && this.keepRight && this.keep2 && Math.abs(turnA) < 0.5 && next.n > 1 && !next.cbus && this.lane <= L.n - 2) ln = Math.min(ln, next.n - 2); /* (이미 둘째 차로에 있을 때만: 맨 오른쪽 차로에서 교차로 안을 비스듬히 건너 둘째 차로로 들어가면 옆에서 같이 가던 차를 스쳐요 — 다음 길에 들어선 뒤 살피고 옮겨요) */ // 앞 정류장에 불법 주차: 다음 길에서도 둘째 차로로
        this.plan = next ? { L: next, ln } : null;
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
            if (tl >= 0 && tl < L.n && (L.hi === undefined || (tl >= L.lo && tl <= L.hi)) && !(L.cbus && (this.busRoute ? tl !== 0 : tl <= 1 && L.n > 2)) && this.laneFree(sim, L, tl, roadS, cars, agents)) {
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
        // 옆으로 옮기기 전에 꼭 살펴요: 옆 차로에 나란히 가거나 뒤에서 빠르게 오는 차가 있으면 깜빡이를 켜고 먼저 보내요 (정류장에서 나올 때 · 회전하려고 옮길 때 옆구리를 스치던 문제)
        let hold = false;
        { // (여러 차로를 건너야 하는데 정류장 · 꺾을 곳이 가까우면: 남은 거리를 차로 수로 나눠 한 차로를 조금 더 짧게 건너요)
          const nLeft = Math.max(1, Math.round(Math.abs(this.lane - this.laneF))), room = this.keepRight && this.stopDist !== undefined ? this.stopDist - 30 : next && Math.abs(turnA) > 0.5 ? L.s1 - roadS - 14 : 1e9;
          const dOf = (to) => { const d0 = clamp(v * (isBus ? 4.6 : 3.6) * Math.sqrt(Math.max(0.3, Math.abs(to - this.laneF))), this.avoidT > 0 ? 15 : isBus ? 26 : 18, 110); return nLeft > 1 && Math.abs(to - this.laneF) < 1.3 ? Math.max(Math.min(d0, room / nLeft), Math.max(16, v * 2.3)) : d0; };
          // 🚧 옮기기 시작한 뒤에도 살펴요: 아직 내 차로에 거의 있는데(차 폭의 절반도 안 넘어감) 들어갈 차로로 뒤에서 차가 빠르게 오거나 나란히 달리면 제 차로로 돌아와요
          if (this.lc && this.lc.o !== undefined && !this.lc.force && (this.abortN || 0) < 2 && this.lc.to !== this.lc.o && this.lc.u < 0.6 && Math.abs(this.laneF - this.lc.o) < 0.42 && !this.manual && this.lc.to >= 0 && this.lc.to < L.n && this.sideBusy(sim, P, v, L, this.lc.to, roadS, cars, agents) === 3) { this.lc = { from: this.laneF, to: this.lc.o, u: 0, D: clamp(v * 2.2, 14, 50), o: this.lc.o }; this.abortN = (this.abortN || 0) + 1; this.abortL = L; } /* (한 길에서 두 번까지만 되돌아와요: 끝없이 나갔다 들어왔다 하지 않게) */
          if (this.abortL !== L) this.abortN = 0;
          const from = this.lc ? this.lc.to : Math.round(this.laneF), dir = Math.sign(this.lane - from); let step = this.lane;
          if (this.lc && this.lc.to !== this.lane && Math.abs(this.laneF - this.lane) < 0.5) { this.lc = { from: this.laneF, to: this.lane, u: 0, D: dOf(this.lane), o: this.lane }; this.holdT = 0; } // 아직 거의 떠나지 않은 제 차로로 되돌아가는 것은 바로
          else if (dir && L.n > 1 && from >= 0 && from < L.n && (this.lc || Math.abs(this.laneF - from) < 0.3) && !this.manual) {
            step = from + dir; // 한 번에 한 차로씩: 두세 차로를 한 줄로 비스듬히 건너면 가운데 차로로 뒤에서 오는 차를 못 봐요 (정류장 가려고 3차로를 건너다 옆구리를 받혔어요)
            if (Math.abs(this.laneF - from) >= 0.3) { hold = true; blink = dir; } // 앞 차로에 다 들어선 다음에 그다음 차로를 살펴요
            else {
              const near = this.sideBusy(sim, P, v, L, step, roadS, cars, agents); // 0 비었음 · 1 다가옴 · 2 바로 옆(서 있는 줄) · 3 달리는 차가 바로 옆이거나 뒤에서 곧 닿음 (끼어들면 받혀요 — 훨씬 오래 기다려요)
              this.holdT = (this.holdT || 0) + dt;
              let forced = false;
              if (near && this.holdT < (near > 2 ? 45 : near > 1 ? 26 : 9)) { hold = true; blink = dir; const e = L.s1 - roadS; if (next && Math.abs(turnA) > 0.5 && e < 60) vDes = Math.min(vDes, Math.max(1.6, e / 12)); if (near >= 2 && room < 170 && v > 4) vDes = Math.min(vDes, Math.max(3.5, v - 1)); if (next && Math.abs(turnA) > 0.5 && e < 15 && dir === -Math.sign(turnA) && (this.cornerT = (this.cornerT || 0) + dt) < 14) halt(Math.max(0.3, e - 8), '옆 차 먼저 보내기'); /* 꺾을 쪽 차로로 못 들어간 채 모퉁이에 다 왔으면: 서서 옆 차를 먼저 보내요 (그대로 돌면 옆 차로를 가로질러요) */ /* 나란히 달리는 차 때문에 못 옮기는데 정류장 · 꺾을 곳이 가까우면: 조금 늦춰서 그 차 뒤로 들어가요 */ if (!this.lc) this.lc = { from: this.laneF, to: from, u: 1, D: 20, o: from }; } else { forced = !!near; this.holdT = 0; }
              if (!hold && forced) this.forceLc = true; /* 기다릴 만큼 기다리고 나가는 것: 도중에 되돌아오지 않아요 */
            }
          } else this.holdT = 0;
          if (!hold && (!this.lc || this.lc.to !== step)) { this.lc = { from: this.laneF, to: step, u: 0, D: dOf(step), o: this.lc ? this.lc.to : Math.round(this.laneF), force: !!this.forceLc }; this.forceLc = false; }
          if (!(next && Math.abs(turnA) > 0.5 && L.s1 - roadS < 15)) this.cornerT = 0; }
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
            const nl = q ? laneInto(kl, nx, angDiff(K.heading, nx.heading), K) : ln; const e2 = pushTurn(pts, K, kl, nx, nl, Rm);
            if (!this.manual && nx.limit < L.limit && d < 150) vDes = Math.min(vDes, Math.sqrt((lim2(nx.limit) / 3.6) ** 2 + 2 * 0.7 * Math.max(0, d))); // 앞 길 제한속도가 낮으면 미리 살살
            const s2 = Math.min(nx.s1, nx.s0 + Math.max(12, reach - d)); pushLane(pts, nx, nl, nx.s0 + e2 + 3, s2); const sg = { K: nx, d: d - nx.s0 + 6, nx: null }; segs.push(sg); d += nx.len; if (d > reach) break; K = nx; kl = nl; nx = this.peekNext(nx, nav); sg.nx = nx;
          } }
        { const q = relax(pts, Rm); if (q !== pts) { pts.length = 0; for (const p of q) pts.push(p); } }
        let bi = 0, bd = 1e9; const hx = Math.sin(sim.heading), hz = Math.cos(sim.heading);
        for (let k = 0; k < pts.length; k++) { const u = pts[Math.min(k + 1, pts.length - 1)], w = pts[Math.max(0, k - 1)], d = (pts[k].x - sim.x) ** 2 + (pts[k].z - sim.z) ** 2 + ((u.x - w.x) * hx + (u.z - w.z) * hz < -0.3 ? 90 : 0); if (d < bd) { bd = d; bi = k; } } // 되돌아 나오는 길이 바로 옆을 지나도 지금 달리는 쪽만
        bd = (pts[bi].x - sim.x) ** 2 + (pts[bi].z - sim.z) ** 2;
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
          // 호는 계획한 길에 다시 올라설 때까지만: 그 뒤로는 길을 따라가니까요 (위에서 길 자체는 이미 살폈어요).
          //  예전엔 호를 끝까지 그대로 늘여서, 크게 돈 뒤 차로로 돌아가려고 꺾는 동안 길가 가로수가 '앞을 막았다'고 서 버렸어요 (89번 연계삼거리)
          const pd = (x, z) => { let m = 1e9; for (let k = Math.max(0, bi - 1); k < Math.min(pts.length - 1, bi + 9); k++) { const px = pts[k].x, pz = pts[k].z, ux = pts[k + 1].x - px, uz = pts[k + 1].z - pz, l2 = ux * ux + uz * uz || 1, t = clamp(((x - px) * ux + (z - pz) * uz) / l2, 0, 1); m = Math.min(m, Math.hypot(x - px - ux * t, z - pz - uz * t)); } return m; };
          for (let q = 0, far = P.len / 2 + 4 + v * 1.5; q <= far; q += 1.5) { arc.push({ x: ax, z: az }); if (q > 3 && pd(ax, az) < 0.6) break; ah += kap * 1.5; ax += Math.sin(ah) * 1.5; az += Math.cos(ah) * 1.5; }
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
        // 🅿️ 차고지로 돌아가는 중: 출입구 앞에 오면 마당으로 들어가요
        if (c.home && c.home.L === L && !this.yard) { const Y = c.home.path(false, (sim.wb / Math.sin(Math.min(1.2, sim.maxSteer))) * 1.08), d = Y.pts.findIndex((q) => ((q.x - L.from.x) * L.dir.x + (q.z - L.from.z) * L.dir.z) > roadS); if (d >= 1 && d < Y.gate - 1 && Math.abs(this.laneF - (L.n - 1)) < 0.4) { this.yard = { ...Y, i: d, wait: 0 }; this.clearYardPath(Y.pts, sim); } else if (Y.gate > 0 && L.s1 - roadS > 30) this.lane = L.n - 1; }
        // 목적지 도착
        if (!(this.busRoute && this.busRoute.links.includes(L)) && nav && nav.active && nav.route && L === nav.route.links[nav.route.links.length - 1]) {
          const dG = nav.route.goalS - roadS;
          if (dG < 60) { halt(dG, '목적지 도착'); if (dG < 3 && v < 0.5) { if (c.home && c.home.L === L) return { homeMiss: true, throttle: 0, brake: 0, steer, hold: true, blink: 0 }; this.off(); return { lost: '🏁 목적지에 도착해서 자율주행을 마쳤어요', done: true }; } }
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
    // 🔓 코앞의 차와 서로 기다리며 꼼짝 못 할 때: 12초가 지나면 그 차가 비켜 지나가요 (둘 다 영원히 서 있지 않게)
    const jm = v < 0.3 && scan && (scan.kind === 'car' || scan.kind === 'cross') && scan.gap < 2.2 && scan.who && scan.who.ghost !== undefined && (scan.who.v || 0) < 0.4 && !(scan.who.stopD !== undefined);
    this.jamT = jm ? (this.jamT || 0) + dt : 0; if (this.jamT > (this.yard && this.yard.loop ? 5 : 12)) { scan.who.ghost = scan.who.pass = 7; scan.who.stuck = 0; this.jamT = this.yard && this.yard.loop ? 2 : 6; } /* 크게 도는 중(길을 가로막고 있음)에는 5초만 기다려요 */
    // 🚶 길에 바짝 서 있는 사람(건너는 중은 아님) 때문에 계속 못 갈 때: 사람이 옆으로 한 걸음 비켜 줘요
    const pj = v < 0.3 && scan && scan.kind === 'ped' && scan.gap < 8 && scan.who && scan.who.mode !== 'crossing';
    this.pedT = pj ? (this.pedT || 0) + dt : Math.max(0, (this.pedT || 0) - dt * 2);
    if (pj && this.pedT > 1.6) { const w = scan.who, rx = -Math.cos(sim.heading), rz = Math.sin(sim.heading), sg = (w.x - sim.x) * rx + (w.z - sim.z) * rz >= 0 ? 1 : -1; w.nx = (w.nx || 0) + rx * sg * dt * 2.2; w.nz = (w.nz || 0) + rz * sg * dt * 2.2; if (this.pedT > 12) { w.active = false; if (w.mesh) w.mesh.visible = false; this.pedT = 0; } }
    const wo = scan && scan.who, still = wo && scan.kind === 'car' && wo.ghost === undefined && wo.pid === undefined && !wo.v && !wo.s, wcar = wo && (wo.tag === 'car' || still); // 서 있는 차(불법 주차)가 막음
    this.blockT = scan && (scan.kind === 'wall' || still) && scan.gap < (wcar ? 7 : 3) && v < 0.3 ? (this.blockT || 0) + dt : 0;
    if (this.mode === 2 && this.blockT > 2.5 && (this.rvN || 0) < 5) { // 🔄 좁은 모퉁이에 걸림: 뒤로 조금 빼면서 반대로 꺾어 방향을 틀고 다시 가요 (실제 기사님처럼)
      const room = this.rearRoom(sim, P, cars.concat(agents || []), wcar ? 11 : 6.5);
      if (room <= 1.6) { const fx = Math.sin(sim.heading), fz = Math.cos(sim.heading); for (const o of cars) { if (!o.active || o.ghost === undefined) continue; const dx = o.x - sim.x, dz = o.z - sim.z, al = dx * fx + dz * fz, la = Math.abs(dx * fz - dz * fx); if (al < -P.len / 2 && al > -P.len / 2 - 16 && la < 2.6) { o.ghost = o.pass = 10; } } } // 바로 뒤에 붙은 차는 옆으로 지나가게 하고 자리를 만들어요
      if (room > 1.6) { this.rv = { x: sim.x, z: sim.z, t: 0, d: Math.min(wcar ? 10 : 5.5, room - 0.8), st: wcar ? 0 : -Math.sign(Math.abs(steer) > 0.06 ? steer : angDiff(sim.heading, this.nextH ?? sim.heading) || 1) }; this.rvN = (this.rvN || 0) + 1; this.rvX = sim.x; this.rvZ = sim.z; this.blockT = 0; }
    }
    if (this.blockT > (wcar ? 30 : 6)) { this.off(); this.blockT = 0; return { lost: '🧱 앞이 막혀서 자율주행을 껐어요 — 살짝 뒤로 빼서 다시 켜 주세요' }; }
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
  // 뒤쪽 빈 거리 (m): 벽 · 차 · 사람 자리까지
  rearRoom(sim, P, cars, max) {
    const fx = Math.sin(sim.heading), fz = Math.cos(sim.heading), r = P.wid / 2 + 0.15;
    for (let d = 0.4; d <= max; d += 0.6) { const u = -(P.len / 2 - r + d), x = sim.x + fx * u, z = sim.z + fz * u; if (staticHit(sim, x, z, r, P.y)) return d - 0.4; for (const o of cars) if (o.active !== false && !(o.pass > 0) && o.x !== undefined && Math.hypot(o.x - x, o.z - z) < r + Math.max(1.1, (o.len || 4) / 2 - 0.4) && Math.abs((o.y || 0) - (P.y || 0)) < 2.6) return d - 0.4; }
    return max;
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
  // 옮겨 갈 차로에 부딪힐 차가 있는지: 나란히(2) · 뒤에서 빨리 다가오거나 앞이 가까움(1) · 비었음(0)
  sideBusy(sim, P, v, L, lane, s, cars, agents) {
    const c = lanePos(L, lane, s); let r = 0;
    for (const a of [...cars, ...(agents || [])]) {
      if (a.active === false || a.x === undefined) continue;
      const dx = a.x - c.x, dz = a.z - c.z, al = dx * L.dir.x + dz * L.dir.z; if (al < -60 || al > 40) continue;
      let lat = dx * L.right.x + dz * L.right.z;
      if (a.link && a.link !== L && a.link.to === L.from && a.link.n === L.n && a.laneF !== undefined && al < 0) lat = (a.laneF - lane) * LANE_W; /* 굽은 길 뒤쪽(앞 길)에서 오는 차: 차로 번호로 봐요 (곧은 선으로 재면 옆 차로로 보여 놓쳤어요) */
      if (Math.abs(lat) > 1.9) continue;
      if (a.link && a.link !== L && a.link.dir && a.link.dir.x * L.dir.x + a.link.dir.z * L.dir.z < 0) continue;
      const g = Math.abs(al) - P.len / 2 - (a.len || 4.4) / 2, av = a.v ?? (a.s || 0) / 3.6;
      if (g < 0.8) { if (r < 2) r = 2; if (Math.abs(av - v) > 1.5 || av > 3) return 3; continue; } /* 나란히 달리는 차 */
      if (al < 0) { const cl = av - v; if (cl > 1.2 && g < 2 + cl + cl * cl / 8) return 3; /* 그 차가 부드럽게 줄여도 닿을 거리 */ if (g < 1.5 + Math.max(0, cl) * (P.len > 8 ? 5.8 : 3.6) && r < 1) r = 1; } /* 뒤에서 오는 빠른 차: 옮기는 4~5초 동안 따라붙을 거리면 먼저 보내요 */
      else if (g < 2 + Math.max(0, v - av) * (P.len > 8 ? 5.6 : 3.6) && r < 1) r = 1; /* 앞의 느린 차: 옮기는 동안(4~5초) 따라잡을 거리 안이면 먼저 지나친 다음에 옮겨요 (옮기는 도중에 꽁무니를 받았어요) */
    }
    return r;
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
  // 노선 순서대로 갔을 때 다음 정류장 길까지가 안내 길보다 턱없이 먼지 (한 번 셈한 건 기억)
  routeFar(k, nr, j) {
    if (this._rfR === nr && this._rfK === k) return this._rfV;
    const ls = this.busRoute.links, n = ls.length, G = nr.dest.link, open = Math.hypot(ls[n - 1].to.x - ls[0].from.x, ls[n - 1].to.z - ls[0].from.z) > 125; // 끝과 처음이 멀리 떨어진 노선은 끝에서 처음으로 못 넘어가요
    let a = 0, q = k, c = 0, far = false;
    for (;;) { if (q === n - 1 && open) { far = true; break; } q = (q + 1) % n; if (ls[q] === G || ++c >= n) break; a += ls[q].len; }
    let b = 0; for (let i = j + 1; i < nr.links.length - 1; i++) b += nr.links[i].len;
    this._rfR = nr; this._rfK = k; return (this._rfV = far || c >= n || a > b * 2 + 500);
  }
  nextLink(L, nav) {
    // 버스 노선 운행 중이면 노선 길을 그대로 따라가요 (내비 지름길로 빠지지 않게)
    if (this.busRoute) {
      const ls = this.busRoute.links, k = this.routeIdx(L);
      if (k >= 0) {
        let nx = ls[(k + 1) % ls.length];
        if (nx.from !== L.to && Math.hypot(nx.from.x - L.to.x, nx.from.z - L.to.z) > 125) nx = null; // 끝과 처음이 멀리 떨어진 노선: 끝에서 처음으로 건너뛰지 않아요 (없는 길로 가려다 서 버려요). 가까우면 종점에서 크게 돌아 나와요
        // 안내 길이 노선 순서와 갈라지는 곳: 노선 순서대로 가면 정류장까지 턱없이 멀 때(차고지에서 첫 정류장으로 가다 노선 뒤쪽 길을 밟았을 때)는 안내를 따라가요
        const nr = nav && nav.active && nav.route && nav.route.mode !== 'route' && nav.route.dest && nav.route.dest.link ? nav.route : null;
        if (nr) { const j = nr.links.indexOf(L); if (j >= 0 && j < nr.links.length - 1 && nr.links[j + 1] !== nx && (!nx || this.routeFar(k, nr, j))) return nr.links[j + 1]; }
        if (nx) return nx;
      }
    }
    if (nav && nav.active && nav.route) {
      const ls = nav.route.links, k = ls.indexOf(L);
      if (k >= 0 && k < ls.length - 1) return ls[k + 1];
    }
    if (this.homeLs) { const k = this.homeLs.indexOf(L); if (k >= 0 && k < this.homeLs.length - 1) return this.homeLs[k + 1]; } // 안내가 먼저 끝나도 차고지 앞까지는 그 길 그대로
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
// 큰 차가 다음 길의 어느 차로로 돌아 들어가는지
const laneTo = (lane, N, a, big, L) => {
  if (L && Math.abs(a) <= 0.5 && L.n !== N.n && !N.cbus && !L.cbus) { // 곧장 갈 때 차로 수가 바뀌면: 옆으로 가장 덜 움직이는 차로로 (번호만 맞추면 한 차로씩 옆으로 튐)
return okLane(N, laneMap(L, N, Math.round(lane)));
  }
  return okLane(N, a < -0.5 ? Math.max(0, N.n - (big && N.n >= 2 && a < -0.95 ? 1.5 : 1)) : a > 0.5 ? (big ? Math.min(N.n - 1, 1) : N.median >= 1 ? 0 : Math.min(lane, N.n - 1)) : Math.min(lane, N.n - 1));
};
// 노선을 따라 버스가 크게 꺾는 곳들의 실제 지나가는 선 (모퉁이에 바짝 선 가로수 · 가로등을 치울 때)
export function busTurns(links, R = 9.8) {
  const pts = [], out = []; if (!links || links.length < 2) return out; let lane = links[0].n - 1, e2 = 0;
  for (let k = 0; k < links.length; k++) {
    const L = links[k], N = links[k + 1]; if (N) { const a = angDiff(L.heading, N.heading); if (a > 0.5) lane = Math.min(L.n - 1, 0); else if (a < -0.5) lane = L.n - 1; else lane = Math.min(L.n - 1, lane); }
    pushLane(pts, L, lane, L.s0 + e2 + (k ? 3 : 0), L.s1, 4); if (!N) break;
    const ln = laneTo(lane, N, angDiff(L.heading, N.heading), true, L); e2 = pushTurn(pts, L, lane, N, ln, R); lane = ln;
  }
  const q = relax(pts, R); let cur = null, idle = 0;
  for (let i = 3; i < q.length - 3; i++) { const a = Math.atan2(q[i].x - q[i - 3].x, q[i].z - q[i - 3].z), b = Math.atan2(q[i + 3].x - q[i].x, q[i + 3].z - q[i].z); if (Math.abs(angDiff(a, b)) > 0.22) { if (!cur) { cur = q.slice(Math.max(0, i - 5), i); out.push(cur); } idle = 0; } else if (cur && ++idle > 5) cur = null; if (cur) cur.push(q[i]); }
  return out;
}
// ↩ 좁은 데서 거의 되돌아 도는 곳(중앙분리대 너머 반대 길로): 앞뒤로 움직이며 넓게 도는 자리라 둘레 가로수 · 가는 기둥을 치울 가운데 선들
export function hairpins(links) {
  const out = []; if (!links) return out;
  for (let k = 0; k + 1 < links.length; k++) {
    const A = links[k]; let run = 0;
    for (let j = k + 1; j < links.length && run < 34; run += links[j].len, j++) { const B = links[j]; if (A.dir.x * B.dir.x + A.dir.z * B.dir.z < -0.72 && B !== A.rev) { const f = (L, s) => ({ x: L.from.x + L.dir.x * s, z: L.from.z + L.dir.z * s, el: false }); out.push([f(A, Math.max(0, A.len - 14)), f(A, A.len), f(B, 0), f(B, Math.min(B.len, 14)), f(B, Math.min(B.len, 32))]); break; } }
  }
  return out;
}
// 길 a → b 를 그 차로로 지나는 점들 (지도 검사 · 시험용)
export function planPath(L, lane, N, ln) { const pts = []; pushLane(pts, L, lane, L.s0, L.s1, 3); if (N) { pushTurn(pts, L, lane, N, ln); pushLane(pts, N, ln, N.s0 + 3, N.s1, 3); } return pts; }
