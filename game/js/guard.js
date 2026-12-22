// 🛡️ 충돌방지: 내 차가 지나갈 길(폭 포함)을 미리 훑어서, 걸리는 차 · 사람 · 벽까지의 거리를 재요
//  - 자율주행: 계획한 길(차로 → 교차로 곡선 → 다음 차로)을 그대로 훑음 → 굽은 길 · 회전 · 차로 변경 중에도 앞차를 놓치지 않아요
//  - 직접 운전: 지금 핸들 각도로 그려지는 호(弧)를 훑음 → 부딪히기 직전이면 자동 긴급 제동
import { queryColliders, obNearest } from './world.js';

const _c = [];
// 점 (x,z) 둘레 r 안에 벽 · 건물 · 기둥이 있나
export function staticHit(sim, x, z, r) {
  queryColliders(x, z, r + 1, _c);
  for (const k of _c) {
    if (!sim.hits(k)) continue;
    let d;
    if (k.t === 2) { const q = obNearest(k, x, z); if (q.inside) return true; d = Math.hypot(x - q.x, z - q.z); }
    else if (k.t === 0) { const px = x < k.x0 ? k.x0 : x > k.x1 ? k.x1 : x, pz = z < k.z0 ? k.z0 : z > k.z1 ? k.z1 : z; d = Math.hypot(x - px, z - pz); }
    else d = Math.hypot(x - k.x, z - k.z) - k.r;
    if (d < r) return true;
  }
  return false;
}

// 길을 1.5m 간격 점으로 다시 찍기. pts: [{x,z}…] (내 차 중심 근처에서 앞으로), 돌려주는 것: [x, z, 누적거리, 방향x, 방향z]…
function resample(pts, i0, x0, z0, maxS, out) {
  out.length = 0;
  let px = x0, pz = z0, acc = 0, next = 0;
  for (let k = i0; k < pts.length && acc < maxS; k++) {
    const qx = pts[k].x, qz = pts[k].z, dx = qx - px, dz = qz - pz, L = Math.hypot(dx, dz);
    if (L < 1e-3) continue;
    const ux = dx / L, uz = dz / L;
    while (next <= acc + L && next <= maxS) { const t = next - acc; out.push(px + ux * t, pz + uz * t, next, ux, uz); next += 1.5; }
    acc += L; px = qx; pz = qz;
  }
  return out;
}
const _s = [];
// 길 위에 걸리는 가장 가까운 것. 돌려주는 것: { gap(내 앞 범퍼에서 m), v(그 물체가 길 방향으로 가는 속도), kind }
//  objs: 차들 { x, z, fx, fz 또는 heading, v, len, wid, y?, active? } · peds: 사람들 { x, z, active }
export function scanPath(pts, i0, sim, P, objs, peds, opt = {}) {
  const v = Math.max(0, sim.vl), maxS = opt.maxS || Math.min(120, P.len / 2 + 12 + v * 4.5);
  const S = resample(pts, i0, sim.x, sim.z, maxS, _s), n = S.length / 5;
  let gap = 1e9, ov = 0, kind = '';
  if (n < 2) return { gap, v: 0, kind };
  const R = P.wid / 2, front = P.len / 2, sMin = front - 0.6, margin = opt.margin ?? 0.3;
  const take = (s, vv, kd) => { const g = s - front - 0.2; if (g < gap) { gap = Math.max(0.05, g); ov = vv; kind = kd; } };
  const hitAt = (cx, cz, rr, from) => { // 원 (cx,cz,rr) 이 길 폭에 걸리는 첫 점의 번호 (없으면 -1)
    const lim = (R + rr + margin) ** 2;
    for (let i = from; i < n; i++) { const dx = cx - S[i * 5], dz = cz - S[i * 5 + 1]; if (dx * dx + dz * dz < lim) return i; }
    return -1;
  };
  const i1 = Math.max(0, Math.ceil(sMin / 1.5));
  for (const o of objs) {
    if (!o || o.active === false || o.x === undefined || o === P || o === sim) continue;
    const ddx = o.x - sim.x, ddz = o.z - sim.z;
    if (ddx * ddx + ddz * ddz > (maxS + 30) ** 2) continue;
    if (o.y !== undefined && Math.abs((o.y || 0) - (P.y || 0)) > 3) continue; // 고가 위 · 아래
    const hd = o.heading, fx = o.fx !== undefined ? o.fx : hd !== undefined ? Math.sin(hd) : 0, fz = o.fz !== undefined ? o.fz : hd !== undefined ? Math.cos(hd) : 1;
    const len = o.len || 4.5, wid = o.wid || 1.8, ovv = o.v !== undefined ? o.v : o.s ? o.s / 3.6 : 0, rr = wid / 2;
    const k = Math.max(2, Math.round(len / wid));
    for (let q = 0; q < k; q++) {
      const off = -len / 2 + rr + ((len - wid) * q) / (k - 1), cx = o.x + fx * off, cz = o.z + fz * off;
      // ① 지금 자리
      const i = hitAt(cx, cz, rr, i1);
      if (i >= 0) { const cos = fx * S[i * 5 + 3] + fz * S[i * 5 + 4]; take(S[i * 5 + 2], Math.max(0, ovv * cos), 'car'); }
      // ② 가로질러 오는 차: 내가 그 자리에 갈 때쯤 거기 있을지
      if (ovv > 1.5 && q === 0 || (ovv > 1.5 && q === k - 1)) {
        for (let j = i1; j < n; j += 2) {
          const cos = fx * S[j * 5 + 3] + fz * S[j * 5 + 4]; if (Math.abs(cos) > 0.75) break; // 같은 방향 · 마주 오는 차는 ①로 충분
          const t = (S[j * 5 + 2] - front) / Math.max(v, 3), ex = cx + fx * ovv * t - S[j * 5], ez = cz + fz * ovv * t - S[j * 5 + 1];
          if (ex * ex + ez * ez < (R + rr + margin + 0.8) ** 2) { take(S[j * 5 + 2] - 1.5, 0, 'cross'); break; }
        }
      }
    }
  }
  if (peds) for (const p of peds) {
    if (!p.active) continue;
    const ddx = p.x - sim.x, ddz = p.z - sim.z; if (ddx * ddx + ddz * ddz > (maxS + 5) ** 2) continue;
    const i = hitAt(p.x, p.z, 0.75, i1);
    if (i >= 0) take(S[i * 5 + 2] - 1, 0, 'ped');
  }
  if (opt.statics) { // 벽 · 건물 (자율주행만): 앞 범퍼부터 멈출 거리 + 조금
    const far = Math.min(n, Math.ceil((front + 6 + (v * v) / 9) / 1.5));
    for (let i = i1 + 1; i < far; i++) if (S[i * 5 + 2] - front < gap && staticHit(sim, S[i * 5], S[i * 5 + 1], R * 0.8)) { take(S[i * 5 + 2] - 0.6, 0, 'wall'); break; }
  }
  return { gap, v: ov, kind };
}

// 직접 운전할 때: 지금 속도 · 도는 정도로 그려지는 호(弧)
const _arc = [];
export function arcPath(sim, P, dist) {
  _arc.length = 0;
  const v = Math.max(0.5, Math.abs(sim.vl)), w = Math.max(-0.6, Math.min(0.6, sim.yawRate || 0)), kap = w / v;
  let x = sim.x, z = sim.z, h = sim.heading;
  for (let s = 0; s <= dist; s += 2) { _arc.push({ x, z }); h += kap * 2; x += Math.sin(h) * 2; z += Math.cos(h) * 2; }
  return _arc;
}
// 지금 이대로 가면 필요한 감속도 (m/s²). gap: 앞 범퍼에서 물체까지, ov: 물체 속도
export function needDecel(v, gap, ov, keep = 1.2) {
  const dv = v - ov; if (dv <= 0.3) return 0;
  return (dv * dv) / (2 * Math.max(0.25, gap - keep));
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
