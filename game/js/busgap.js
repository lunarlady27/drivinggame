// 버스 앞차 · 뒷차 간격 (BIS 단말기처럼)
// 1) 같은 노선 버스 간격: 노선 위 위치로 정류장 수 · 분을 계산 (주변에 같은 노선 AI 버스가 있으면 그 버스, 없으면 배차 간격대로 달리는 가상 버스)
// 2) 바로 앞 · 뒤 차량과의 실제 거리 (m)
import { BUS_TYPES } from './data.js';
import { rushCurve } from './rush.js';

// 시내버스 평균 운행 속도 (정차 · 신호 포함, m/s): 급행 · 직행 · 간선은 빠르게, 지선 · 마을버스는 조금 천천히 (길 위의 AI 버스와 같은 빠르기)
//   간선 약 21km/h · 급행 약 25km/h · 지선 약 19km/h · 마을 약 18km/h (예전엔 모두 20km/h)
const V_TYPE = { express: 7.0, seat: 7.2, trunk: 5.9, branch: 5.4, village: 5.0 };
const hm = (h) => { h = ((h % 24) + 24) % 24; const H = Math.floor(h), M = Math.floor((h - H) * 60 + 1e-6); return String(H).padStart(2, '0') + ':' + String(M).padStart(2, '0'); };
export const clockStr = hm;
// 노선별 배차 간격(분): 관리자에서 정한 값이 먼저, 없으면 노선 종류 · 번호 · 길이 · 시간대로 (출퇴근엔 짧게, 밤 · 새벽엔 길게)
export function headwayFor(R, hour, cfg) {
  let H;
  if (cfg && cfg.target) H = cfg.target;
  else if (cfg && cfg.hw && isFinite(cfg.hw)) H = cfg.hw;
  else {
    let hs = 0; for (const c of String(R.id)) hs = (hs * 31 + c.charCodeAt(0)) >>> 0;
    const base = { trunk: [8, 9, 10, 12, 13, 15], branch: [13, 15, 17, 20, 25], village: [15, 20, 25, 30], express: [12, 15, 18, 20], seat: [15, 20, 25, 30, 40] }[R.type] || [10, 12, 15];
    H = base[hs % base.length];
    if ((R._tot || 0) > 30000) H += 3; // 아주 긴 노선은 조금 더 뜸하게
  }
  const peak = (hour >= 7 && hour < 9) || (hour >= 17.5 && hour < 19.5);
  const k = hour < 6.5 ? 1.35 : peak ? 0.8 : hour >= 21 ? 1.4 : 1;
  return Math.max(3, Math.round(H * k));
}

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
  // opts: hour() 지금 시각(시) · ts() 시간 흐름 배속 · cfg 관리자 노선 설정
  constructor(R, opts = {}) {
    this.R = R; prep(R);
    this.V = V_TYPE[R.type] || 6;
    this.opts = opts;
    this.hint = 0; this.my = null; this.t = 0;
    this.hour0 = opts.hour ? opts.hour() : 12;
    this.first = opts.cfg && opts.cfg.first != null ? opts.cfg.first : 5.5; // 첫차 (시)
    this.last = opts.cfg && opts.cfg.last != null ? Math.min(24.5, opts.cfg.last) : 23; // 막차 출발 (시)
    this.H = headwayFor(R, this.hour0, opts.cfg); // 분
    const ts = opts.ts ? Math.max(0.05, opts.ts()) : 1;
    this.iv = (this.H * 60) / ts; // 실제 초
    this.loop = !!R.loop;
    this.buses = null; // 처음 위치를 알면 만들어요
    this.info = null;
    this.seq = 0;
    this.atTerm = true; // 기점(첫 정류장)에서 아직 출발 전 — 순환 노선도 기점 출발 시각이 있어요
  }
  rv() { return 0.88 + Math.random() * 0.24; }
  nowH() { return this.opts.hour ? this.opts.hour() : this.hour0 + this.t / 3600; }
  initFleet(my) {
    const R = this.R, tot = R._tot, H = this.H, ts = this.opts.ts ? Math.max(0.05, this.opts.ts()) : 1;
    const s0 = R._stopPos[0] ?? 0, base = Math.max(my, s0);
    const now = this.nowH();
    // 이번 차 출발 시각: 첫차부터 배차 간격마다 있는 시각 중, 기점까지 갈 시간을 더한 뒤 가장 가까운 것
    const lead = Math.max(0, s0 - my) / this.V / 60 + 1.5; // 분
    // (전에는 첫차 기준 시간표 칸에 맞추느라 시작하자마자 길게는 배차 간격만큼 — 10분 넘게 — 기다려야 했어요. 이제 기점까지 갈 시간만 지나면 바로 내 차례예요)
    let dep = Math.ceil((now + lead / 60) * 60 - 1e-6) / 60;
    if (now + lead / 60 < this.first && (this.first - now) * 60 < 8) dep = this.first; // 첫차 시각이 코앞이면 첫차로
    this.dep = dep; this.firstBus = Math.abs(dep - this.first) < 1e-6; this.lastBus = dep + H / 60 > this.last + 1e-6;
    this.buses = [];
    // 앞차들: 앞 시각에 출발해서 이미 달리는 중 (속도는 버스마다 조금씩 달라요)
    if (!this.firstBus) {
      for (let k = 1; k <= 3; k++) {
        const dk = dep - (k * H) / 60; if (dk < this.first - 1e-6) break;
        const ran = (now - dk) * 3600 / ts; // 출발 뒤 흐른 실제 초
        if (ran <= 0) continue;
        const v = this.rv(), d = s0 + ran * this.V * v;
        if (!this.loop && d > tot - 40) break;
        this.buses.push({ id: ++this.seq, d: this.loop ? d % tot : d, v, wait: 0, dep: dk });
      }
    }
    // 뒷차: 다음 시각에 기점에서 출발 (막차면 없음)
    if (!this.lastBus) this.buses.push({ id: ++this.seq, d: s0, v: this.rv(), wait: Math.max(5, (dep + H / 60 - now) * 3600 / ts), dep: dep + H / 60 });
    void base;
    this.nextDep = this.lastBus ? Infinity : Math.max(10, (dep + (2 * H) / 60 - now) * 3600 / ts); // 그다음 차 (다다음 시각)
    this.depClock = dep;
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
    this.slow = 1 - 0.38 * rushCurve(this.nowH(), new Date().getDay()); // 출퇴근 정체엔 다른 버스도 느려요
    if (!this.buses) this.initFleet(this.my);
    // 🚌 내 노선 · 내 방향 버스는 배차표에 있는 앞차 · 뒷차뿐이에요: 그냥 돌아다니던 같은 번호 버스가 바로 앞에 있는데 '앞차 15분'이라고 나오던 문제
    if (traffic) {
      if (traffic.myRoute !== R) traffic.myRoute = R; this.tr = traffic;
      this.pgT = (this.pgT || 0) - dt;
      if (this.pgT <= 0) { this.pgT = 1.5; for (const a of traffic.cars) if (a.active && a.isBus && !a.gapOwned && a.R && (a.R === R || (a.R.id === R.id && (a.R.region || null) === (R.region || null) && a.link && R._cum.get(a.link.id) !== undefined))) { /* 같은 번호 · 내가 가는 방향 길 위의 버스 (노선 묶음이 달라 보여도 번호가 같으면) */ if (Math.hypot(a.x - x, a.z - z) > 170 || !traffic.assignRoute(a, a.x, a.z, 500)) { a.active = false; a.obj.group.visible = false; } } } // 멀면 치우고, 눈앞이면 다른 번호 버스로
    }
    // ---- 가상 버스 움직이기 ----
    for (const b of this.buses) {
      if (b.real && b.real.active && b.real.gapOwned && b.real.R === R && b.real.link) { // 진짜 버스로 보이는 중이면 그 위치를 따라가요
        const off = R._cum.get(b.real.link.id);
        if (off !== undefined) { b.d = off + (b.real.s || 0); continue; }
      }
      if (b.real) b.real = null;
      if (b.wait > 0) { b.wait -= dt; continue; }
      if (Math.random() < dt * 0.05) b.v = Math.max(0.6, Math.min(1.35, b.v + (Math.random() - 0.5) * 0.3)); // 막힘 · 신호 · 손님 수
      b.d += this.V * b.v * dt * this.slow;
      if (this.loop && b.d >= tot) b.d -= tot;
    }
    // 종점에 들어간 버스는 운행 끝, 차고지에서 새 버스 출발
    if (!this.loop) this.buses = this.buses.filter((b) => b.d < tot - 5 || b.real);
    this.nextDep -= dt;
    const waiting = this.buses.some((b) => b.wait > 0);
    if (this.nextDep <= 0) { const cap = Math.ceil(tot / this.V / 60 / this.H) + 2; if (!waiting && this.nowH() < this.last && this.buses.length < cap) this.buses.push({ id: ++this.seq, d: R._stopPos[0] ?? 0, v: this.rv(), wait: 0 }); this.nextDep = this.iv; }
    // 기점 출발: 첫 정류장을 지나면 출발한 것
    const beforeFirst = this.opts.atStart ? this.opts.atStart() : this.my < (R._stopPos[0] ?? 0) + 25;
    if (this.atTerm && !beforeFirst) { this.atTerm = false; this.depReal = this.nowH(); }
    // ---- 앞차 · 앞앞차 · 뒷차 ----
    const list = this.buses.map((b) => ({ b, r: b.wait > 0 ? -1e9 : this.rel(b.d) }));
    const fronts = list.filter((o) => o.r > 2).sort((a, b) => a.r - b.r);
    const rears = list.filter((o) => o.r < -2 || o.b.wait > 0).sort((a, b) => b.r - a.r);
    const F = fronts[0], F2 = fronts[1], Rr = rears[0];
    // 앞차가 가까우면 진짜 AI 버스로 세워요 (눈에 보이게)
    if (traffic && F && !F.b.real && F.r < 700) this.materialize(F.b, traffic, x, z);
    if (traffic && Rr && !Rr.b.real && Rr.b.wait <= 0 && -Rr.r < 500) this.materialize(Rr.b, traffic, x, z);
    // 🚌 같은 노선 진짜 버스끼리 간격 지키기 (기사님들처럼): 뒷차는 내 뒤에 바짝 붙지 않게 조금 천천히 · 정류장에서 조금 더 쉬고,
    //    앞차는 내가 가까이 따라붙으면 조금 서둘러요 (traffic.js 가 gapK 만큼 빠르기를 바꿔요)
    for (const b of this.buses) if (b.real) b.real.gapK = 1;
    if (F && F.b.real && F.r < 320) F.b.real.gapK = 1.2;
    if (Rr && Rr.b.real && Rr.b.wait <= 0) Rr.b.real.gapK = Math.max(0.65, Math.min(1, (-Rr.r - 40) / 260));
    const H = this.H;
    const st = (min) => (min < H * 0.45 ? 'close' : min > H * 1.6 ? 'far' : 'ok');
    const mk = (o, dir) => {
      if (!o) return null;
      if (o.b.wait > 0) return { m: 0, min: o.b.dep != null ? Math.max(0, (o.b.dep - this.nowH()) * 60) : o.b.wait / 60, stops: 0, real: false, st: 'ok', depot: true, at: o.b.dep != null ? hm(o.b.dep) : '' }; // 시계(게임 시각) 기준 분
      const m = Math.abs(o.r), min = m / (this.V * o.b.v) / 60;
      if (this.atTerm && dir > 0 && o.b.dep != null) return { m, min: Math.max(0, (this.nowH() - o.b.dep) * 60), stops: this.stopsBetween(this.my, this.my + m), real: !!o.b.real, st: 'ok', left: hm(o.b.dep) }; // 기점 출발 전: 앞차는 '몇 시에 출발했는지'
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
    this.info = { front: mk(F, 1) || none, front2: mk(F2, 1), rear: mk(Rr, -1) || none, near, back, interval: Math.round(H), first: !!this.firstBus, last: !!this.lastBus };
    // 기점에서 출발 전: 이번 차 · 다음 차 출발 시각 (뒷차가 '10분 뒤에 있다'가 아니라 '다음 차 몇 시 출발')
    if (this.atTerm && this.depClock != null && Math.abs((this.depClock - this.nowH()) * 60) > Math.max(30, this.H * 2.5)) this.initFleet(this.my); // 시각을 바꿨으면 시간표 다시
    if (this.atTerm && this.depClock != null) {
      const left = (this.depClock - this.nowH()) * 60;
      this.info.term = { dep: hm(this.depClock), left, next: this.lastBus ? null : hm(this.depClock + H / 60) };
    } else this.info.term = null;
    const fm = this.info.front, rm = this.info.rear;
    const T = this.info.term;
    this.info.adv = T ? (T.left > 0.5 ? { k: 'ok', t: `🕐 ${T.dep} 출발 — ${Math.ceil(T.left)}분 남았어요 (배차 ${Math.round(H)}분)` } : T.left > -2 ? { k: 'ok', t: `🚌 ${T.dep} 출발 시각이에요 — 출발하세요` } : { k: 'hurry', t: `⏰ 출발 시각 ${T.dep}보다 ${Math.round(-T.left)}분 늦었어요` })
      : !fm.none && fm.min < H * 0.5 ? { k: 'slow', t: `🐢 앞차와 ${Math.max(1, Math.round(fm.min))}분 — 천천히 가세요 (배차 ${Math.round(H)}분)` }
      : !rm.none && !rm.depot && rm.min < H * 0.5 ? { k: 'hurry', t: `⏩ 뒷차가 ${Math.max(1, Math.round(rm.min))}분 뒤까지 왔어요 — 조금 서둘러요` }
      : { k: 'ok', t: `👍 배차 간격 ${Math.round(H)}분 · 정상 운행` };
    return this.info;
  }
  // 가상 버스 자리에 진짜 AI 버스를 세워요 (멀리 있는 버스 하나를 데려옴)
  materialize(b, traffic, px, pz) {
    const R = this.R;
    let best = null, bd = -1;
    for (const a of traffic.cars) {
      if (!a.isBus || a.coach || a.gapOwned) continue;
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
  release(traffic = this.tr) { if (traffic) { for (const a of traffic.cars) a.gapOwned = false; if (traffic.myRoute === this.R) traffic.myRoute = null; } }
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
    return list.map((o) => ({ d: o.b.d, rel: o === fr ? 'front' : o === rr ? 'rear' : 'other', real: !!o.b.real, min: Math.abs(o.r) / (this.V * o.b.v) / 60 }));
  }
  nextStop() {
    const R = this.R, tot = R._tot;
    for (const o of R._stopsS) if (o.pos > this.my + 3) return { ...o, eta: (o.pos - this.my) / this.V / 60 };
    const o = R._stopsS[0]; return o ? { ...o, pos: o.pos + tot, eta: (o.pos + tot - this.my) / this.V / 60 } : null;
  }
  html() {
    const I = this.info; if (!I) return '';
    const col = { ok: '#2ee06a', close: '#ff6b5a', far: '#ffb21a' };
    const f = I.front, f2 = I.front2, r = I.rear;
    const mn = (x) => (x < 1 ? '곧' : Math.round(x) + '분');
    const fTxt = f.none ? (I.first ? '<b>앞차 없음</b> (오늘 첫차)' : '<b>앞차 없음</b>') : f.left ? `<b>${f.left} 출발</b> (${mn(f.min)} 전)` : `<b style="color:${col[f.st]}">${mn(f.min)}</b> ${f.stops}정류장${f.real ? ' 👀' : ''}`;
    const f2Txt = f2 ? `<span class="gsm">그다음 앞차 ${mn(f2.min)} · ${f2.stops}정류장</span>` : '';
    const rTxt = r.none ? (I.last ? '<b>뒷차 없음</b> (막차)' : '<b>뒷차 없음</b>') : r.depot ? `<b style="color:#8fb3ff">다음 차 ${r.at} 기점 출발</b> (${mn(r.min)} 뒤)` : `<b style="color:${col[r.st]}">${mn(r.min)}</b> ${r.stops}정류장${r.real ? ' 👀' : ''}`;
    const fm = f.none ? 30 : f.min, rmn = r.none || r.depot ? 30 : r.min, me = Math.round((rmn / Math.max(0.1, fm + rmn)) * 100);
    const d = (v) => (v === null ? '—' : Math.round(v) + 'm');
    return `<div class="m-gap"><span>▲ 앞차 ${fTxt}</span>${f2Txt}<span class="gbar"><i style="left:${me}%"></i></span><span>▼ 뒷차 ${rTxt}</span><span class="gsm">바로 앞 차량 ${d(I.near)}</span></div>${I.adv ? `<div class="m-adv ${I.adv.k}">${I.adv.t}</div>` : ''}`;
  }
}
