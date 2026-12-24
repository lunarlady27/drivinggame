// 🛡️ 충돌방지: 내 차가 지나갈 길(폭 포함)을 미리 훑어서, 걸리는 차 · 사람 · 벽까지의 거리를 재요
//  - 자율주행: 계획한 길(차로 → 교차로 곡선 → 다음 차로)을 그대로 훑음 → 굽은 길 · 회전 · 차로 변경 중에도 앞차를 놓치지 않아요
//  - 직접 운전: 지금 핸들 각도로 그려지는 호(弧)를 훑음 → 부딪히기 직전이면 자동 긴급 제동
import { queryColliders, obNearest, spill } from './world.js';

const _c = [];
// 그 높이(y)의 길에서 부딪힐 수 있는 벽인지 (지금 내 높이가 아니라 '그 자리 길'의 높이로 — 지하차도 위 건물 · 난간에 멈추지 않게)
function hitsAt(sim, k, y, el) {
  if (sim.level === 'ug' || y === undefined) return sim.hits(k);
  if (k.off || (k.busOnly && !sim.isBus)) return false;
  if (k.y !== undefined && Math.abs(k.y - y) > 3) return false;
  const lv = k.lvl || 'surface', my = el && Math.abs(y) > 0.35 ? 'hwy' : 'surface';
  return (lv === 'both' && my !== 'hwy') || lv === my;
}
// 점 (x,z) 둘레 r 안에 벽 · 건물 · 기둥이 있나
export function staticHit(sim, x, z, r, y, el) {
  queryColliders(x, z, r + 1, _c);
  for (const k of _c) {
    if (k.low || !hitsAt(sim, k, y, el)) continue; // 낮은 턱은 막는 벽이 아니에요
    let d;
    if (k.t === 2) { const q = obNearest(k, x, z); if (q.inside) { if (spill(k, x, z, r, !!el)) continue; return k; } d = Math.hypot(x - q.x, z - q.z); }
    else if (k.t === 0) { const px = x < k.x0 ? k.x0 : x > k.x1 ? k.x1 : x, pz = z < k.z0 ? k.z0 : z > k.z1 ? k.z1 : z; d = Math.hypot(x - px, z - pz); }
    else d = Math.hypot(x - k.x, z - k.z) - k.r;
    if (d < r && !spill(k, x, z, r, !!el)) return k;
  }
  return null;
}

// 길을 1.5m 간격 점으로 다시 찍기. pts: [{x,z,y?,el?}…] (내 차 중심 근처에서 앞으로), 돌려주는 것: [x, z, 누적거리, 방향x, 방향z, 높이, 고가 · 지하 길인지]…
const N = 7;
function resample(pts, i0, x0, z0, y0, maxS, out, up) {
  out.length = 0;
  let px = x0, pz = z0, py = y0, acc = 0, next = 0;
  for (let k = i0; k < pts.length && acc < maxS; k++) {
    const q = pts[k], dx = q.x - px, dz = q.z - pz, L = Math.hypot(dx, dz), qy = q.y === undefined ? py : q.y;
    if (L < 1e-3) continue;
    const ux = dx / L, uz = dz / L;
    while (next <= acc + L && next <= maxS) { const t = next - acc; out.push(px + ux * t, pz + uz * t, next, ux, uz, py + (qy - py) * (t / L), (q.el ?? up) ? 1 : 0); next += 1.5; }
    acc += L; px = q.x; pz = q.z; py = qy;
  }
  return out;
}
const _s = [], _pr = { x: 0, z: 0, fx: 0, fz: 1 };
// 길 위에 걸리는 가장 가까운 것. 돌려주는 것: { gap(내 앞 범퍼에서 m), v(그 물체가 길 방향으로 가는 속도), kind, who }
//  objs: 차들 { x, z, fx, fz 또는 heading, v, len, wid, y?, active? } · peds: 사람들 { x, z, y, mode, vx, vz, active }
//  opt.pred(o, t, out): t초 뒤 그 차가 있을 자리 (신호에 서는 차 · 도는 차까지 알아요)
//  ① 서 있는 것 · 같은 방향으로 가는 앞차 → 지금 자리  ② 가로지르거나 마주 오는 차 · 길 건너는 사람 → '내가 거기 갈 때' 정말 겹치는지
export function scanPath(pts, i0, sim, P, objs, peds, opt = {}) {
  const v = Math.max(0, sim.vl), maxS = opt.maxS || Math.min(120, P.len / 2 + 12 + v * 4.5), y0 = P.y || 0;
  const S = resample(pts, i0, sim.x, sim.z, y0, maxS, _s, sim.level === 'hwy'), n = S.length / N;
  let gap = 1e9, ov = 0, kind = '', who = null;
  if (n < 2) return { gap, v: 0, kind };
  const R = P.wid / 2, front = P.len / 2, sMin = front - 0.6, margin = opt.margin ?? 0.18;
  const take = (s, vv, kd, o = null) => { const g = s - front - 0.2; if (g < gap) { gap = Math.max(0.05, g); ov = vv; kind = kd; who = o; } };
  const hitAt = (cx, cz, rr, from, oy, tol) => { // 원 (cx,cz,rr) 이 길 폭 · 길 높이에 걸리는 첫 점의 번호 (없으면 -1)
    const lim = (R + rr + margin) ** 2;
    for (let i = from; i < n; i++) { const q = i * N, dx = cx - S[q], dz = cz - S[q + 1]; if (dx * dx + dz * dz < lim && (oy === undefined || Math.abs(oy - S[q + 5]) < tol)) return i; }
    return -1;
  };
  const i1 = Math.max(0, Math.ceil(sMin / 1.5)), va = Math.max(v, 3);
  for (const o of objs) {
    if (!o || o.active === false || o.pass > 0 || o.om || (o.ghost > 0 && v < 3) || o.x === undefined || o === P || o === sim) continue;
    const ddx = o.x - sim.x, ddz = o.z - sim.z;
    if (ddx * ddx + ddz * ddz > (maxS + 45) ** 2) continue;
    const hd = o.heading, fx = o.fx !== undefined ? o.fx : hd !== undefined ? Math.sin(hd) : 0, fz = o.fz !== undefined ? o.fz : hd !== undefined ? Math.cos(hd) : 1;
    const len = o.len || 4.5, wid = o.wid || 1.8, ovv = o.v !== undefined ? o.v : o.s ? o.s / 3.6 : 0, rr = wid / 2;
    const k = Math.max(2, Math.round(len / wid));
    // ① 지금 자리: 서 있거나 나와 같은 방향으로 가는 차
    let same = ovv <= 1.5;
    for (let q = 0; q < k; q++) {
      const off = -len / 2 + rr + ((len - wid) * q) / (k - 1), i = hitAt(o.x + fx * off, o.z + fz * off, rr, i1, o.y, 2.6);
      if (i < 0) continue;
      const cos = fx * S[i * N + 3] + fz * S[i * N + 4];
      if (ovv <= 1.5 || cos > 0.6) { same = true; take(S[i * N + 2], Math.max(0, ovv * cos), 'car', o); }
    }
    if (same || opt.noCross) continue;
    // ② 움직이는 차: 내가 그 자리에 갈 때(앞 범퍼 ~ 뒤 범퍼가 지나는 동안) 거기 있을지
    for (let j = i1; j < n; j += 2) {
      const q = j * N, t = (S[q + 2] - front) / va; if (t > 5.5) break;
      let hit = false;
      for (const tt of [t, t + Math.min(1.2, (P.len * 0.6) / va)]) {
        if (opt.link && o.link === opt.link.rev && o.state === 'road' && o.s + ovv * tt < o.link.s1) continue; // 중앙선 너머 제 차로로 마주 오는 차
        if (opt.pred && o.link) opt.pred(o, tt, _pr); else { _pr.x = o.x + fx * ovv * tt; _pr.z = o.z + fz * ovv * tt; _pr.fx = fx; _pr.fz = fz; }
        if (o.y !== undefined && Math.abs(o.y - S[q + 5]) > 2.6) continue;
        for (let c = 0; c < k && !hit; c++) { const off = -len / 2 + rr + ((len - wid) * c) / (k - 1), ex = _pr.x + _pr.fx * off - S[q], ez = _pr.z + _pr.fz * off - S[q + 1]; hit = ex * ex + ez * ez < (R + rr + 0.25) ** 2; }
        if (hit) { const cos = _pr.fx * S[q + 3] + _pr.fz * S[q + 4]; take(S[q + 2] - (cos > 0.6 ? 0 : 1.5), cos > 0.6 ? ovv * cos : 0, cos > 0.6 ? 'car' : 'cross', o); break; }
      }
      if (hit) break;
    }
  }
  if (peds) for (const p of peds) {
    if (!p.active) continue;
    const ddx = p.x - sim.x, ddz = p.z - sim.z; if (ddx * ddx + ddz * ddz > (maxS + 8) ** 2) continue;
    if (p.mode !== 'crossing') { // 인도를 걷거나 신호를 기다리는 사람: 차 몸이 정말 스칠 때만
      const i = hitAt(p.x, p.z, 0.1, i1, p.y, 2); if (i >= 0) take(S[i * N + 2] - 1, 0, 'ped', p); continue;
    }
    const i = hitAt(p.x, p.z, 0.45, i1, p.y, 2);
    if (i >= 0 && S[i * N + 2] - front < 9) { take(S[i * N + 2] - 1.6, 0, 'ped', p); continue; } // 바로 앞을 건너는 중
    for (let j = i1; j < n; j++) { // 내가 갈 때쯤 길 위에 있을 사람
      const q = j * N, t = (S[q + 2] - front) / va; if (t > 7) break; if (Math.abs((p.y || 0) - S[q + 5]) > 2) continue;
      let hit = false; for (const tt of [t - 0.4, t, t + 0.8]) { const ex = p.x + (p.vx || 0) * tt - S[q], ez = p.z + (p.vz || 0) * tt - S[q + 1]; if (ex * ex + ez * ez < (R + 0.85) ** 2) { hit = true; break; } }
      if (hit) { take(S[q + 2] - 1.6, 0, 'ped', p); break; }
    }
  }
  if (opt.statics) { // 벽 · 건물 (자율주행만): 앞 범퍼부터 멈출 거리 + 조금
    const far = Math.min(n, Math.ceil((front + 6 + (v * v) / 9) / 1.5));
    for (let i = i1 + 1; i < far; i++) { const q = i * N; if (S[q + 2] - front < gap) { const k = staticHit(sim, S[q], S[q + 1], R * 0.8, S[q + 5], S[q + 6]); if (k) { take(S[q + 2] - 0.6, 0, 'wall', k); break; } } }
  }
  return { gap, v: ov, kind, who };
}

// 직접 운전할 때: 지금 속도 · 도는 정도로 그려지는 호(弧)
const _arc = [];
export function arcPath(sim, P, dist, yr) {
  _arc.length = 0;
  const v = Math.max(0.5, Math.abs(sim.vl)), w = Math.max(-0.6, Math.min(0.6, yr ?? sim.yawRate ?? 0)), kap = w / v;
  let x = sim.x, z = sim.z, h = sim.heading;
  for (let s = 0; s <= dist; s += 2) { _arc.push({ x, z }); h += kap * 2; x += Math.sin(h) * 2; z += Math.cos(h) * 2; }
  return _arc;
}
// 지금 이대로 가면 필요한 감속도 (m/s²). gap: 앞 범퍼에서 물체까지, ov: 물체 속도
export function needDecel(v, gap, ov, keep = 1.2) {
  const dv = v - ov; if (dv <= 0.3) return 0;
  return (dv * dv) / (2 * Math.max(0.25, gap - keep));
}

// 직접 운전할 때 앞이 정말 위험한지: 두 길을 같이 봐요
//  ⓐ 지금 핸들 각도로 그려지는 호  ⓑ 길을 따라 차로를 유지하며 가는 길 (lane: 있으면)
//  길을 따라가는 중이면 둘 다 걸릴 때만 (굽은 길에서 옆 차로 · 가드레일 쪽 차에 헛제동하지 않게), 코앞(0.8초)이면 ⓐ 만으로
export function manualThreat(sim, P, arc, lane, objs, peds, opt = {}) {
  const v = Math.max(1, sim.vl), a = scanPath(arc, 1, sim, P, objs, peds, opt); if (a.gap > 1e8) return a;
  const ttc = (a.gap - 0.6) / Math.max(0.5, v - a.v);
  if (ttc < 0.8 || (v < 5 && a.gap < 3)) return a;
  if (!lane) return ttc < 1.5 ? a : { gap: 1e9, v: 0, kind: '' }; // 교차로에서 도는 중: 바로 앞만
  const b = scanPath(lane, 1, sim, P, objs, peds, opt); return b.gap > 1e8 ? b : b.gap >= a.gap ? b : a;
}

// 🛞 긴급 조향 (옵션): 브레이크만으로 부족할 때 옆으로 비켜 갈 자리가 있는지 찾아요
//  - 옆 차로가 있고, 그 길이 비어 있고, 옆 · 뒤에서 오는 차가 없을 때만. 중앙선 너머는 마주 오는 차가 전혀 없을 때만 잠깐 넘었다가 돌아와요
//  r: roadInfoAt 결과, lanePos: (링크, 차로, s) → {x,z}, sideBusy(side): 그쪽 뒤에서 오는 차가 있나
export function evadePlan(sim, P, r, objs, peds, front, lanePos, sideBusy) {
  const L = r && r.link; if (!L || !Number.isFinite(r.s) || !Number.isFinite(r.lane)) return null;
  const v = Math.max(5, sim.vl), dx = L.dir.x, dz = L.dir.z, s0 = (sim.x - L.from.x) * dx + (sim.z - L.from.z) * dz;
  if (Math.sin(sim.heading) * dx + Math.cos(sim.heading) * dz < 0.94) return null; // 길과 나란할 때만 (교차로에서 도는 중이면 안 함)
  const D = Math.max(9, Math.min(36, v * 1.22)), end = L.s1 ?? L.len; if (s0 + D * 0.8 > end) return null;
  const off = (x, z) => (x - L.from.x) * L.right.x + (z - L.from.z) * L.right.z, o0 = off(sim.x, sim.z);
  const med = (L.edge && L.edge.median) || 0, cands = [];
  if (r.lane + 1 < L.n) cands.push([r.lane + 1, -1, false]);
  if (r.lane - 1 >= 0) cands.push([r.lane - 1, 1, false]); else if (L.rev && med < 1) cands.push([-1, 1, true]);
  let best = null;
  for (const [lane, side, cross] of cands) { // side: 왼쪽 +1 · 오른쪽 -1
    if (sideBusy(side)) continue;
    const q = lanePos(L, lane, s0), oT = off(q.x, q.z);
    if (cross) { // 마주 오는 차 (넉넉히 멀리까지)
      let bad = false; for (const a of objs) {
        if (!a || a.active === false || a.x === undefined) continue; const lon = (a.x - sim.x) * dx + (a.z - sim.z) * dz, fx = a.fx ?? Math.sin(a.heading || 0), fz = a.fz ?? Math.cos(a.heading || 0);
        if (lon > -6 && lon < v * 5 + 45 && fx * dx + fz * dz < -0.3 && Math.abs(off(a.x, a.z) - oT) < 2.6) { bad = true; break; }
      } if (bad) continue;
    }
    const pts = []; for (let s = 0; s <= D + 26; s += 1.5) { const t = Math.min(1, s / D), k = t * t * (3 - 2 * t), o = o0 + (oT - o0) * k; pts.push({ x: L.from.x + dx * (s0 + s) + L.right.x * o, z: L.from.z + dz * (s0 + s) + L.right.z * o }); }
    const sc = scanPath(pts, 1, sim, P, objs, peds, { maxS: Math.min(D + 24, end - s0 + 4), margin: 0.12, statics: true });
    const need = needDecel(sim.vl, sc.gap, sc.v, 1); if (need > 4.2 || sc.gap < Math.min(front.gap + 3, D)) continue;
    const score = (cross ? -40 : 0) + Math.min(60, sc.gap); if (!best || score > best.score) best = { L, lane, side, cross, D, s0, o0, oT, own: lanePos(L, r.lane, s0), score };
  }
  if (best) best.oOwn = off(best.own.x, best.own.z);
  return best;
}
// 비켜 가는 중 핸들 각도. e: evadePlan 결과. 돌려주는 것: { steer(-1..1), done }
export function evadeSteer(sim, e) {
  const L = e.L, s = (sim.x - L.from.x) * L.dir.x + (sim.z - L.from.z) * L.dir.z, v = Math.max(3, sim.vl), ld = Math.max(4.5, v * 0.5);
  const t = Math.max(0, Math.min(1, (s - e.s0 + ld * 0.75) / e.D)), k = t * t * (3 - 2 * t), o = e.o0 + (e.oT - e.o0) * k;
  const x = L.from.x + L.dir.x * (s + ld) + L.right.x * o, z = L.from.z + L.dir.z * (s + ld) + L.right.z * o;
  let err = Math.atan2(x - sim.x, z - sim.z) - sim.heading; while (err > Math.PI) err -= 2 * Math.PI; while (err < -Math.PI) err += 2 * Math.PI;
  const lim = sim.maxSteer / (1 + (sim.vl / sim.v0) ** 2), here = (sim.x - L.from.x) * L.right.x + (sim.z - L.from.z) * L.right.z;
  return { steer: Math.max(-1, Math.min(1, Math.atan((2 * sim.wb * Math.sin(err)) / Math.hypot(x - sim.x, z - sim.z)) / Math.max(0.02, lim))), done: s - e.s0 > e.D * 0.95 && Math.abs(err) < 0.025 && Math.abs(here - e.oT) < 0.45, s, end: s > (L.s1 ?? L.len) - 2 };
}
