// 버스 앞차 · 뒷차 간격 (BIS 단말기처럼)
// 1) 같은 노선 버스 간격: 노선 위 위치로 정류장 수 · 분을 계산 (주변에 같은 노선 AI 버스가 있으면 그 버스, 없으면 배차 간격대로 달리는 가상 버스)
// 2) 바로 앞 · 뒤 차량과의 실제 거리 (m)
import { BUS_TYPES } from './data.js';

const V_AVG = 5.6; // 시내버스 평균 운행 속도 (정차 포함, m/s ≈ 20km/h)

function prep(R) {
  if (R._cum) return;
  const cum = new Map(); let acc = 0;
  for (const L of R.links) { if (!cum.has(L.id)) cum.set(L.id, acc); acc += L.len || Math.hypot(L.to.x - L.from.x, L.to.z - L.from.z); }
  R._cum = cum; R._tot = acc;
  R._stopsS = (R.stops || []).map((s) => ({ pos: (cum.get(s.link.id) ?? 0) + (s.s ?? (s.link.len || 0) / 2), st: s })).sort((a, b) => a.pos - b.pos);
  R._stopPos = R._stopsS.map((o) => o.pos);
  R._starts = R.links.map((L) => cum.get(L.id));
}
function projLink(L, x, z) {
  const dx = L.to.x - L.from.x, dz = L.to.z - L.from.z, len = Math.hypot(dx, dz) || 1;
  const t = Math.max(0, Math.min(len, ((x - L.from.x) * dx + (z - L.from.z) * dz) / len));
  const px = L.from.x + (dx / len) * t, pz = L.from.z + (dz / len) * t;
  return { d: Math.hypot(x - px, z - pz), t };
}

export class BusGap {
  // 같은 노선 버스들을 '배차 시간표'대로 출발시키고, 버스마다 속도가 달라요 (막히면 늦고, 손님 적으면 빨라요)
  // → 앞차 · 뒷차 간격이 늘 배차 간격 그대로가 아니고, 합도 일정하지 않아요.
  // 앞차가 가까워지면(약 700m) 진짜 AI 버스를 그 자리에 세워서 눈으로 보여요.
  constructor(R) {
    this.R = R; prep(R);
    this.hint = 0; this.my = null; this.t = 0;
    const iv = ((BUS_TYPES[R.type] || {}).interval || 12) * 60;
    this.iv = iv;
    this.loop = !!R.loop;
    this.buses = null; // 처음 위치를 알면 만들어요
    this.info = null;
    this.seq = 0;
  }
  rv() { return 0.82 + Math.random() * 0.36; }
  initFleet(my) {
    const R = this.R, tot = R._tot, sp = this.iv * V_AVG;
    this.buses = [];
    // 앞차들: 나보다 먼저 출발 (간격은 배차 ± 30%)
    let d = my;
    for (let k = 1; k <= 3; k++) {
      d += sp * (0.7 + Math.random() * 0.6);
      if (!this.loop && d > tot - 40) break;
      this.buses.push({ id: ++this.seq, d: this.loop ? d % tot : d, v: this.rv(), wait: 0 });
    }
    // 뒷차: 아직 출발 전이면 차고지에서 대기 (출발까지 남은 시간)
    const back = sp * (0.7 + Math.random() * 0.6);
    if (!this.loop && my - back < 0) this.buses.push({ id: ++this.seq, d: 0, v: this.rv(), wait: Math.max(30, (back - my) / V_AVG) });
    else this.buses.push({ id: ++this.seq, d: this.loop ? ((my - back) % tot + tot) % tot : my - back, v: this.rv(), wait: 0 });
    this.nextDep = this.iv * (0.9 + Math.random() * 0.2); // 그 뒤로도 배차 간격마다 한 대씩 출발
  }
  myPos(x, z, heading) {
    const R = this.R, n = R.links.length;
    let best = null, bd = 1e9, bi = this.hint;
    // 같은 길을 반대 방향으로 지나는 구간(돌아오는 길)에 잘못 붙지 않게: 진행 방향이 맞는 링크만
    const hx = heading === undefined ? 0 : Math.sin(heading), hz = heading === undefined ? 0 : Math.cos(heading);
    const dirOK = (L) => { if (heading === undefined) return true; const dx = L.to.x - L.from.x, dz = L.to.z - L.from.z, l = Math.hypot(dx, dz) || 1; return (dx * hx + dz * hz) / l > -0.2; };
    const span = this.my === null ? n : 14;
    for (let k = -2; k < span; k++) {
      const i = ((this.my === null ? k : this.hint + k) % n + n) % n, L = R.links[i];
      if (!dirOK(L)) continue;
      const p = projLink(L, x, z);
      if (p.d < bd) { bd = p.d; best = (R._cum.get(L.id) ?? 0) + p.t; bi = i; }
    }
    if (bd > 60 && this.my !== null) { // 멀리 옮겨졌으면 노선 전체에서 다시 찾기
      for (let i = 0; i < n; i++) { const L = R.links[i]; if (!dirOK(L)) continue; const p = projLink(L, x, z); if (p.d < bd) { bd = p.d; best = (R._cum.get(L.id) ?? 0) + p.t; bi = i; } }
    }
    this.off = bd > 60;
    if (bd > 60 && this.my !== null) return this.my; // 노선을 잠깐 벗어나면 마지막 위치 유지
    if (bd > 60 && this.my === null) return 0; // 아직 차고지: 노선 출발점 앞
    this.hint = bi; return best;
  }
  stopsBetween(a, b) { // a < b (순환이면 b가 tot보다 클 수 있어요)
    const tot = this.R._tot; let c = 0;
    for (const sp of this.R._stopPos) { if (sp > a && sp <= b) c++; if (this.loop && sp + tot > a && sp + tot <= b) c++; }
    return c;
  }
  rel(d) { const tot = this.R._tot; let r = d - this.my; if (this.loop) { while (r < -tot / 2) r += tot; while (r > tot / 2) r -= tot; } return r; }
  update(dt, x, z, traffic, heading) {
    this.t += dt;
    const R = this.R, tot = R._tot;
    this.my = this.myPos(x, z, heading);
    if (!this.buses) this.initFleet(this.my);
    // ---- 가상 버스 움직이기 ----
    for (const b of this.buses) {
      if (b.real && b.real.active && b.real.gapOwned && b.real.R === R && b.real.link) { // 진짜 버스로 보이는 중이면 그 위치를 따라가요
        const off = R._cum.get(b.real.link.id);
        if (off !== undefined) { b.d = off + (b.real.s || 0); continue; }
      }
      if (b.real) b.real = null;
      if (b.wait > 0) { b.wait -= dt; continue; }
      if (Math.random() < dt * 0.05) b.v = Math.max(0.6, Math.min(1.35, b.v + (Math.random() - 0.5) * 0.3)); // 막힘 · 신호 · 손님 수
      b.d += V_AVG * b.v * dt;
      if (this.loop && b.d >= tot) b.d -= tot;
    }
    // 종점에 들어간 버스는 운행 끝, 차고지에서 새 버스 출발
    if (!this.loop) this.buses = this.buses.filter((b) => b.d < tot - 5 || b.real);
    this.nextDep -= dt;
    const waiting = this.buses.some((b) => b.wait > 0);
    if (!this.loop && this.nextDep <= 0) { if (!waiting) this.buses.push({ id: ++this.seq, d: 0, v: this.rv(), wait: 0 }); this.nextDep = this.iv * (0.85 + Math.random() * 0.3); }
    // ---- 앞차 · 앞앞차 · 뒷차 ----
    const list = this.buses.map((b) => ({ b, r: b.wait > 0 ? -1e9 : this.rel(b.d) }));
    const fronts = list.filter((o) => o.r > 2).sort((a, b) => a.r - b.r);
    const rears = list.filter((o) => o.r < -2 || o.b.wait > 0).sort((a, b) => b.r - a.r);
    const F = fronts[0], F2 = fronts[1], Rr = rears[0];
    // 앞차가 가까우면 진짜 AI 버스로 세워요 (눈에 보이게)
    if (traffic && F && !F.b.real && F.r < 700) this.materialize(F.b, traffic, x, z);
    if (traffic && Rr && !Rr.b.real && Rr.b.wait <= 0 && -Rr.r < 500) this.materialize(Rr.b, traffic, x, z);
    const H = this.iv / 60;
    const st = (min) => (min < H * 0.45 ? 'close' : min > H * 1.6 ? 'far' : 'ok');
    const mk = (o, dir) => {
      if (!o) return null;
      if (o.b.wait > 0) return { m: 0, min: o.b.wait / 60, stops: 0, real: false, st: 'ok', depot: true };
      const m = Math.abs(o.r), min = m / (V_AVG * o.b.v) / 60;
      return { m, min, stops: dir > 0 ? this.stopsBetween(this.my, this.my + m) : this.stopsBetween(this.my - m, this.my), real: !!o.b.real, st: st(min) };
    };
    // 바로 앞 · 뒤 차량 (같은 방향, 차로 폭 안)
    let near = null, back = null;
    if (traffic) {
      const fx = Math.sin(heading), fz = Math.cos(heading);
      for (const a of traffic.cars) {
        if (!a.active) continue;
        const dx = a.x - x, dz = a.z - z, lon = dx * fx + dz * fz, lat = Math.abs(dx * fz - dz * fx);
        if (lat > 2.2 || Math.abs(lon) > 150) continue;
        if (a.fx * fx + a.fz * fz < 0.6) continue;
        const gap = Math.abs(lon) - (a.len || 4.5) / 2 - 6;
        if (lon > 0 && (near === null || gap < near)) near = Math.max(0, gap);
        if (lon < 0 && (back === null || gap < back)) back = Math.max(0, gap);
      }
    }
    const none = { m: 0, min: 0, stops: 0, real: false, st: 'ok', none: true };
    this.info = { front: mk(F, 1) || none, front2: mk(F2, 1), rear: mk(Rr, -1) || none, near, back, interval: Math.round(H) };
    const fm = this.info.front, rm = this.info.rear;
    this.info.adv = !fm.none && fm.min < H * 0.5 ? { k: 'slow', t: `🐢 앞차와 ${Math.max(1, Math.round(fm.min))}분 — 천천히 가세요 (배차 ${Math.round(H)}분)` }
      : !rm.none && !rm.depot && rm.min < H * 0.5 ? { k: 'hurry', t: `⏩ 뒷차가 ${Math.max(1, Math.round(rm.min))}분 뒤까지 왔어요 — 조금 서둘러요` }
      : { k: 'ok', t: `👍 배차 간격 ${Math.round(H)}분 · 정상 운행` };
    return this.info;
  }
  // 가상 버스 자리에 진짜 AI 버스를 세워요 (멀리 있는 버스 하나를 데려옴)
  materialize(b, traffic, px, pz) {
    const R = this.R;
    let best = null, bd = -1;
    for (const a of traffic.cars) {
      if (!a.isBus || a.gapOwned) continue;
      const dd = a.active ? Math.hypot(a.x - px, a.z - pz) : 1e9;
      if (a.active && dd < 450) continue; // 눈앞의 버스는 건드리지 않아요
      if (dd > bd) { bd = dd; best = a; }
    }
    if (!best) return;
    const tot = R._tot, d = this.loop ? ((b.d % tot) + tot) % tot : Math.max(0, Math.min(tot - 1, b.d));
    let lo = 0, hi = R.links.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (R._starts[m] <= d) lo = m; else hi = m - 1; }
    const L = R.links[lo]; if (!L || !traffic.spawnOnLink) return;
    const s = Math.max(L.s0 + 2, Math.min(L.s1 - 2, d - R._starts[lo]));
    // 그 자리에 다른 차가 있으면 다음에
    for (const o of traffic.cars) if (o.active && o !== best && Math.hypot(o.x - (L.from.x + L.to.x) / 2, o.z - (L.from.z + L.to.z) / 2) < 3) return;
    best.R = R; if (best.obj.setSign) best.obj.setSign(R.id, R.dest, R.color);
    traffic.spawnOnLink(best, L, s, L.n - 1);
    best.gapOwned = true; b.real = best;
  }
  release(traffic) { if (traffic) for (const a of traffic.cars) a.gapOwned = false; }
  // 노선 위 거리 d → 지도 위 점
  pointAt(d) {
    const R = this.R, tot = R._tot; d = ((d % tot) + tot) % tot;
    let lo = 0, hi = R.links.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (R._starts[m] <= d) lo = m; else hi = m - 1; }
    const L = R.links[lo], t = d - R._starts[lo], len = L.len || Math.hypot(L.to.x - L.from.x, L.to.z - L.from.z) || 1;
    const k = Math.max(0, Math.min(1, t / len));
    return { x: L.from.x + (L.to.x - L.from.x) * k, z: L.from.z + (L.to.z - L.from.z) * k, h: Math.atan2(L.to.x - L.from.x, L.to.z - L.from.z) };
  }
  // 이 노선을 달리는 모든 버스 (앞차 · 뒷차 · 그 밖)
  fleet() {
    const I = this.info; if (!I || this.my === null || !this.buses) return [];
    const list = this.buses.filter((b) => b.wait <= 0).map((b) => ({ b, r: this.rel(b.d) }));
    const fr = list.filter((o) => o.r > 2).sort((a, b) => a.r - b.r)[0], rr = list.filter((o) => o.r < -2).sort((a, b) => b.r - a.r)[0];
    return list.map((o) => ({ d: o.b.d, rel: o === fr ? 'front' : o === rr ? 'rear' : 'other', real: !!o.b.real, min: Math.abs(o.r) / (V_AVG * o.b.v) / 60 }));
  }
  nextStop() {
    const R = this.R, tot = R._tot;
    for (const o of R._stopsS) if (o.pos > this.my + 3) return { ...o, eta: (o.pos - this.my) / V_AVG / 60 };
    const o = R._stopsS[0]; return o ? { ...o, pos: o.pos + tot, eta: (o.pos + tot - this.my) / V_AVG / 60 } : null;
  }
  html() {
    const I = this.info; if (!I) return '';
    const col = { ok: '#2ee06a', close: '#ff6b5a', far: '#ffb21a' };
    const f = I.front, f2 = I.front2, r = I.rear;
    const mn = (x) => (x < 1 ? '곧' : Math.round(x) + '분');
    const fTxt = f.none ? '<b>앞차 없음</b> (첫차)' : `<b style="color:${col[f.st]}">${mn(f.min)}</b> ${f.stops}정류장${f.real ? ' 👀' : ''}`;
    const f2Txt = f2 ? `<span class="gsm">그다음 앞차 ${mn(f2.min)} · ${f2.stops}정류장</span>` : '';
    const rTxt = r.none ? '<b>뒷차 없음</b>' : r.depot ? `<b style="color:#8fb3ff">차고지 대기</b> ${mn(r.min)} 뒤 출발` : `<b style="color:${col[r.st]}">${mn(r.min)}</b> ${r.stops}정류장${r.real ? ' 👀' : ''}`;
    const fm = f.none ? 30 : f.min, rmn = r.none || r.depot ? 30 : r.min, me = Math.round((rmn / Math.max(0.1, fm + rmn)) * 100);
    const d = (v) => (v === null ? '—' : Math.round(v) + 'm');
    return `<div class="m-gap"><span>▲ 앞차 ${fTxt}</span>${f2Txt}<span class="gbar"><i style="left:${me}%"></i></span><span>▼ 뒷차 ${rTxt}</span><span class="gsm">바로 앞 차량 ${d(I.near)}</span></div>${I.adv ? `<div class="m-adv ${I.adv.k}">${I.adv.t}</div>` : ''}`;
  }
}
