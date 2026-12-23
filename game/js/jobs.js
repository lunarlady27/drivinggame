// 직업 모드: 택시 · 택배 배달 · 운전면허 시험
import * as THREE from 'three';
import { W, groundY } from './world.js';
import { buildPed, animPed, holdPed } from './models.js';
import { clamp, angDiff, won } from './util.js';
import { hasOpt } from './state.js';
import { HUBS } from './travel.js';
import { corrProj, CORRS } from './corridor.js';

// ---------- 공통 ----------
function marker(color, r = 3) {
  const g = new THREE.Group();
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 24, 24, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false }));
  cyl.position.y = 12; g.add(cyl);
  const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.35, r, 32), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.25; g.add(ring);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(1, 2, 12), new THREE.MeshBasicMaterial({ color }));
  cone.rotation.x = Math.PI; cone.position.y = 7; g.add(cone);
  g.userData.cone = cone;
  return g;
}
function bob(m, t) { const c = m.userData.cone; if (c) { c.position.y = 6.5 + Math.sin(t * 3) * 0.7; c.rotation.y = t * 1.5; } }
const R = (a) => a[Math.floor(Math.random() * a.length)];
const fmtT = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

// 목적지로 쓸 만한 장소 (지금 있는 곳에서 dMin~dMax m)
function pickPlace(ctx, x, z, dMin, dMax, avoid = []) {
  const all = ctx.nav.places().filter((p) => !['cross', 'stop', 'fuel', 'park'].includes(p.cat) && !p.hwy && !/주차|톨게이트|IC|나들목|JC/.test(p.name));
  const cand = all.filter((p) => { const d = Math.hypot(p.x - x, p.z - z); return d > dMin && d < dMax && !avoid.includes(p.name); });
  for (let k = 0; k < 12 && cand.length; k++) {
    const p = cand.splice(Math.floor(Math.random() * cand.length), 1)[0];
    const c = ctx.laneNear(p.x, p.z, 140);
    if (c) return { name: p.name, icon: p.icon, x: p.x, z: p.z, curb: c };
  }
  return null;
}
// 승차감: 급가속 · 급제동 · 급회전 · 충돌을 0~100 점으로
class Comfort {
  constructor() { this.v = 100; this.prevV = null; this.cool = 0; this.events = []; }
  step(dt, sim, ctx) {
    if (this.prevV === null) { this.prevV = sim.vl; return; }
    const a = (sim.vl - this.prevV) / Math.max(dt, 1e-3); this.prevV = sim.vl;
    const lat = Math.abs(sim.yawRate || 0) * Math.abs(sim.vl);
    this.cool -= dt;
    if (this.cool > 0) return;
    if (a < -7.5) this.hit(8, '급정거', ctx);
    else if (a > 4.2 && Math.abs(sim.vl) < 12) this.hit(5, '급출발', ctx);
    else if (lat > 6.5) this.hit(6, '급회전', ctx);
  }
  hit(n, why, ctx) { if (this.soft) n = Math.max(1, Math.round(n * this.soft)); this.v = Math.max(0, this.v - n); this.cool = 1.6; this.events.push(why); ctx && ctx.toast(`😣 ${why}! 손님이 불편해해요 (-${n})`, 'warn', 1400); }
  stars() { return Math.max(1, Math.min(5, Math.round(this.v / 20 * 2) / 2)); }
}
const starStr = (s) => '★'.repeat(Math.floor(s)) + (s % 1 ? '½' : '') + '☆'.repeat(5 - Math.ceil(s));

// ===================== 🚕 택시 =====================
const TAXI_LINES = {
  hail: ['{d}까지 가 주세요!', '{d}요. 빨리 부탁드려요.', '기사님, {d}로 가 주세요.', '{d} 앞에 내려 주세요.'],
  rush: ['늦었어요! {d}까지 {t}분 안에 가 주세요!', '비행기 시간이 빠듯해요. {d}까지 서둘러 주세요!'],
  good: ['감사합니다, 편하게 왔어요!', '운전 잘하시네요 👍', '덕분에 시간 맞췄어요!'],
  bad: ['다음엔 좀 살살 가 주세요...', '멀미 날 뻔했어요 😵', '좀 무서웠어요.'],
};
// 서울 기준 실제 요금 체계 (2023~): 기본 4,800원(1.6km) + 131m마다 100원 + 느릴 때 30초마다 100원, 심야 할증
export function taxiFare(dist, slowT, hour) {
  let f = 4800;
  if (dist > 1600) f += Math.ceil((dist - 1600) / 131) * 100;
  f += Math.floor(slowT / 30) * 100;
  const h = ((hour % 24) + 24) % 24;
  const night = h >= 23 || h < 2 ? 1.4 : h >= 22 || h < 4 ? 1.2 : 1;
  return { fare: Math.round((f * night) / 100) * 100, night };
}
const TAXI_PAY = 60; // 게임 수입 = 미터 요금 × 60 (차값 · 보상 단위에 맞춤)

export class TaxiMission {
  constructor() { this.title = '택시 운행'; this.t = 0; this.done = false; this.state = 'seek'; this.fares = []; this.total = 0; this.goal = 6; }
  start(ctx) {
    this.ctx = ctx;
    this.mk = marker(0xffd43b, 3); ctx.scene.add(this.mk);
    this.light = this.taxiSign(); // 지붕 '빈차' 표시등
    this.next();
    ctx.toast('🚕 택시 운행 시작! 길가에서 손 흔드는 손님(노란 기둥)을 태우세요', 'info', 4500);
  }
  taxiSign() {
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 48;
    const tex = new THREE.CanvasTexture(cv);
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.3, 0.32), [0, 0, 0, 0, 0, 0].map(() => new THREE.MeshBasicMaterial({ map: tex })));
    this.signCv = cv; this.signTex = tex;
    const sp = this.ctx.P.spec, o = this.ctx.P.obj;
    m.position.set(0, (sp.hei || 1.5) + 0.16, -(sp.len || 4.6) * 0.06);
    if (o && o.group) o.group.add(m);
    this.drawSign('빈차');
    return m;
  }
  drawSign(txt) {
    const c = this.signCv.getContext('2d');
    c.fillStyle = txt === '빈차' ? '#d81b1b' : '#1b8a3a'; c.fillRect(0, 0, 128, 48);
    c.fillStyle = '#fff'; c.font = '900 30px "Noto Sans KR",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(globalThis.HP_I18N ? HP_I18N.tr(txt) : txt, 64, 25);
    this.signTex.needsUpdate = true;
  }
  next() {
    const ctx = this.ctx, sim = ctx.P.sim;
    this.removePed();
    const from = pickPlace(ctx, sim.x, sim.z, 180, 700) || { name: '길가', x: sim.x, z: sim.z, curb: ctx.laneNear(sim.x + 200, sim.z, 400) };
    if (!from.curb) { ctx.toast('주변에 손님이 없어요. 큰길로 나가 보세요', 'warn'); this.retry = 5; return; }
    const to = pickPlace(ctx, from.curb.x, from.curb.z, 700, 2600, [from.name]);
    if (!to) { this.retry = 5; return; }
    const rush = Math.random() < 0.25;
    this.job = { from, to, rush, limit: rush ? Math.round(to.curb ? Math.hypot(to.curb.x - from.curb.x, to.curb.z - from.curb.z) / 7 + 60 : 240) : 0 };
    // 길가(오른쪽 차로 바깥)에 손님
    const c = from.curb; const rx = Math.cos(c.heading), rz = -Math.sin(c.heading);
    this.pedPos = { x: c.x + rx * 3.2, z: c.z + rz * 3.2, h: c.heading - Math.PI / 2 };
    this.ped = buildPed(Math.random()); holdPed(this.ped, true);
    this.ped.position.set(this.pedPos.x, groundY(this.pedPos.x, this.pedPos.z), this.pedPos.z); this.ped.rotation.y = this.pedPos.h;
    ctx.scene.add(this.ped);
    this.state = 'pickup'; this.stopT = 0; this.drawSign('빈차');
  }
  removePed() { if (this.ped) { this.ctx.scene.remove(this.ped); this.ped = null; } }
  navTarget() {
    if (this.state === 'pickup' && this.job) return { key: 'taxi-p' + this.fares.length, dest: { name: '손님 · ' + this.job.from.name, x: this.job.from.curb.x, z: this.job.from.curb.z, link: this.job.from.curb.link, ls: this.job.from.curb.s, icon: '🙋' } };
    if (this.state === 'ride' && this.job) return { key: 'taxi-r' + this.fares.length, dest: { name: this.job.to.name, x: this.job.to.curb.x, z: this.job.to.curb.z, link: this.job.to.curb.link, ls: this.job.to.curb.s, icon: this.job.to.icon || '📍' } };
    return null;
  }
  onImpact(v) { if (this.state === 'ride' && v > 1.5) this.comfort.hit(v > 4 ? 25 : 12, '충돌', this.ctx); }
  update(dt, ctx) {
    this.t += dt;
    if (this.done) return;
    if (this.retry !== undefined) {
      this.retry -= dt; if (this.retry <= 0) { this.retry = undefined; this.next(); }
      ctx.setMission(`<div class="m-route" style="background:#e0a800;color:#111">🚕</div><div class="m-body"><div class="m-title">${this.title} · ${this.fares.length}/${this.goal}건</div><div class="m-main">다음 손님을 찾는 중...</div><div class="m-stats">오늘 수입 ${won(this.total)}</div></div>`);
      return;
    }
    const sim = ctx.P.sim, J = this.job;
    if (!J) return;
    const tgt = this.state === 'pickup' ? J.from.curb : J.to.curb;
    this.mk.position.set(tgt.x, groundY(tgt.x, tgt.z), tgt.z); bob(this.mk, this.t);
    const d = Math.hypot(sim.x - tgt.x, sim.z - tgt.z);
    const stopped = Math.abs(sim.kmh) < 2 && !ctx.P.onFoot;
    if (this.state === 'pickup') {
      if (this.ped && d < 60) this.ped.rotation.y = Math.atan2(sim.x - this.ped.position.x, sim.z - this.ped.position.z);
      if (d < 11 && stopped) { this.stopT += dt; if (this.stopT > 0.6) this.board(); } else this.stopT = 0;
    } else if (this.state === 'boarding') {
      // 손님이 차 문까지 걸어와요
      this.walkT += dt;
      const p = this.ped, tx = sim.x, tz = sim.z;
      const dx = tx - p.position.x, dz = tz - p.position.z, dd = Math.hypot(dx, dz);
      if (dd > 1.4 && this.walkT < 6) { p.position.x += (dx / dd) * 1.6 * dt; p.position.z += (dz / dd) * 1.6 * dt; p.rotation.y = Math.atan2(dx, dz); animPed(p, this.walkT * 7, true); }
      else this.startRide();
      if (Math.abs(sim.kmh) > 4) { ctx.toast('손님이 아직 안 탔어요! 멈춰 주세요', 'warn', 1500); this.state = 'pickup'; holdPed(p, true); p.position.set(this.pedPos.x, groundY(this.pedPos.x, this.pedPos.z), this.pedPos.z); }
    } else if (this.state === 'ride') {
      this.comfort.step(dt, sim, ctx);
      this.dist += Math.abs(sim.vl) * dt;
      if (Math.abs(sim.kmh) < 15.33) this.slowT += dt;
      this.rideT += dt;
      if (d < 14 && stopped) { this.stopT += dt; if (this.stopT > 0.8) this.dropOff(); } else this.stopT = 0;
      if (J.rush && this.rideT > J.limit && !this.late) { this.late = true; ctx.toast('⏰ 시간을 넘겼어요... 손님이 실망했어요', 'bad', 2500); }
    }
    this.hud(d);
  }
  board() {
    const ctx = this.ctx;
    this.state = 'boarding'; this.walkT = 0; holdPed(this.ped, false);
  }
  startRide() {
    const ctx = this.ctx, J = this.job;
    this.removePed();
    this.state = 'ride'; this.dist = 0; this.slowT = 0; this.rideT = 0; this.stopT = 0; this.late = false; this.comfort = new Comfort(); if (ctx.P && hasOpt(ctx.P.own, 'vent')) this.comfort.soft = 0.75;
    this.drawSign('운행');
    const line = J.rush ? R(TAXI_LINES.rush).replace('{t}', Math.ceil(J.limit / 60)) : R(TAXI_LINES.hail);
    ctx.toast(`🙋 "${line.replace('{d}', J.to.name)}"`, 'info', 4500);
    ctx.say && ctx.say(line.replace('{d}', J.to.name).replace(/[!.]/g, ''));
  }
  dropOff() {
    const ctx = this.ctx, J = this.job;
    const { fare, night } = taxiFare(this.dist, this.slowT, ctx.hour);
    const st = this.comfort.stars() - (this.late ? 1.5 : 0);
    const stars = Math.max(1, st);
    let pay = fare * TAXI_PAY;
    const tip = stars >= 4.5 ? Math.round(pay * (J.rush && !this.late ? 0.35 : 0.15)) : 0;
    if (J.rush && !this.late) pay = Math.round(pay * 1.3);
    ctx.addMoney(pay + tip, `🚕 ${J.to.name} 도착 · 미터 ${fare.toLocaleString()}원${night > 1 ? ' (심야 할증)' : ''}${tip ? ' · 팁 포함' : ''}`);
    ctx.audio.coin();
    ctx.toast(`${starStr(stars)} "${R(stars >= 4 ? TAXI_LINES.good : TAXI_LINES.bad)}"`, stars >= 4 ? 'good' : 'warn', 3500);
    if (ctx.quest) ctx.quest('taxi', 1);
    this.fares.push({ to: J.to.name, fare, pay: pay + tip, stars, dist: this.dist });
    this.total += pay + tip;
    this.job = null; this.state = 'seek'; this.drawSign('빈차');
    if (this.fares.length >= this.goal) return this.finish();
    this.retry = 1.5;
  }
  hud(d) {
    const J = this.job; const ctx = this.ctx;
    if (!J || this.done) return;
    let main, sub = '';
    if (this.state === 'pickup') { main = `손님 태우러 가기: <b>${J.from.name}</b> <span class="m-dist">${Math.round(d)}m</span>`; sub = '손님 옆(10m 안)에 멈추면 타요'; }
    else if (this.state === 'boarding') main = '<b>손님이 타는 중...</b>';
    else {
      const { fare, night } = taxiFare(this.dist, this.slowT, ctx.hour);
      main = `목적지: <b>${J.to.name}</b> <span class="m-dist">${Math.round(d)}m</span>`;
      sub = `🧾 미터 <b style="color:#ffd43b">${fare.toLocaleString()}원</b>${night > 1 ? ` 🌙×${night}` : ''} · 승차감 ${Math.round(this.comfort.v)}${J.rush ? ` · ⏰ ${fmtT(Math.max(0, J.limit - this.rideT))}` : ''}`;
    }
    ctx.setMission(`<div class="m-route" style="background:#e0a800;color:#111">🚕</div><div class="m-body"><div class="m-title">${this.title} · ${this.fares.length}/${this.goal}건</div>
      <div class="m-main">${main}</div><div class="m-sub">${sub}</div><div class="m-stats">오늘 수입 ${won(this.total)}</div></div>`);
  }
  finish() {
    this.done = true;
    const avg = this.fares.reduce((a, f) => a + f.stars, 0) / this.fares.length;
    this.ctx.summary({
      title: '택시 운행 완료!', grade: avg >= 4.6 ? 'S' : avg >= 4 ? 'A' : avg >= 3 ? 'B' : 'C',
      rows: [['운행', this.fares.length + '건'], ['총 거리', (this.fares.reduce((a, f) => a + f.dist, 0) / 1000).toFixed(1) + 'km'], ['평균 별점', avg.toFixed(1) + ' / 5'], ['번 돈', won(this.total)]],
    });
  }
  minimap() { const t = this.navTarget(); return t ? { target: t.dest } : {}; }
  dispose(scene) { scene.remove(this.mk); this.removePed(); if (this.light && this.light.parent) this.light.parent.remove(this.light); }
}

// ===================== 📦 택배 배달 =====================
export class DeliveryMission {
  constructor() { this.title = '택배 배달'; this.t = 0; this.done = false; this.cargo = 100; this.got = []; this.total = 0; }
  start(ctx) {
    this.ctx = ctx;
    const sim = ctx.P.sim;
    this.list = [];
    let px = sim.x, pz = sim.z;
    const n = 5;
    for (let i = 0; i < n; i++) {
      const p = pickPlace(ctx, px, pz, 300, 1300, this.list.map((q) => q.name));
      if (!p) break;
      const c = p.curb, rx = Math.cos(c.heading), rz = -Math.sin(c.heading);
      p.door = { x: c.x + rx * 6.5, z: c.z + rz * 6.5 };
      p.size = R(['소형', '중형', '대형']); p.fragile = Math.random() < 0.3;
      this.list.push(p); px = c.x; pz = c.z;
    }
    if (!this.list.length) { ctx.toast('배달할 곳을 못 찾았어요. 도시 안에서 다시 시작해 주세요', 'bad'); this.done = true; return; }
    this.idx = 0; this.limit = 150 + this.list.length * 150; // 전체 제한 시간
    this.mk = marker(0x8a5cff, 2.6); ctx.scene.add(this.mk);
    this.box = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.45, 0.5), new THREE.MeshStandardMaterial({ color: 0xb98a55, roughness: 0.9 }));
    ctx.scene.add(this.box);
    ctx.toast(`📦 택배 ${this.list.length}개를 실었어요! 집 앞에 차를 세우고 <b>E로 내려서</b> 문 앞(보라색 기둥)까지 가져다 주세요`, 'info', 6000);
  }
  get cur() { return this.list[this.idx]; }
  navTarget() { const p = this.cur; return p && !this.done ? { key: 'dlv' + this.idx, dest: { name: p.name, x: p.curb.x, z: p.curb.z, link: p.curb.link, ls: p.curb.s, icon: '📦' } } : null; }
  onImpact(v) {
    if (v < 1.5) return;
    const k = (v > 4 ? 18 : 8) * (this.cur && this.cur.fragile ? 1.5 : 1);
    this.cargo = Math.max(0, this.cargo - k);
    this.ctx.toast(`📦💥 짐이 흔들렸어요! 상태 ${Math.round(this.cargo)}%`, 'bad', 1600);
  }
  update(dt, ctx) {
    if (this.done) return;
    this.t += dt;
    const P = ctx.P, sim = P.sim, p = this.cur;
    if (!p) return;
    // 급정거 · 급회전도 짐에 안 좋아요
    if (!P.onFoot) {
      if (this.prevV !== undefined) { const a = (sim.vl - this.prevV) / Math.max(dt, 1e-3); const lat = Math.abs(sim.yawRate || 0) * Math.abs(sim.vl); this.rough = (this.rough || 0) - dt; if ((a < -8 || lat > 7) && this.rough <= 0) { this.rough = 1.5; this.cargo = Math.max(0, this.cargo - (p.fragile ? 4 : 2)); } }
      this.prevV = sim.vl;
    }
    const nearCar = Math.hypot(sim.x - p.curb.x, sim.z - p.curb.z);
    const onFootD = P.onFoot ? Math.hypot(P.px - p.door.x, P.pz - p.door.z) : 1e9;
    // 기둥: 차일 때는 길가, 걸을 때는 문 앞
    const m = P.onFoot ? p.door : p.curb;
    this.mk.position.set(m.x, groundY(m.x, m.z), m.z); bob(this.mk, this.t);
    this.mk.scale.setScalar(P.onFoot ? 0.5 : 1);
    // 들고 가는 상자
    this.box.visible = P.onFoot && nearCar < 60;
    if (this.box.visible) this.box.position.set(P.px + Math.sin(P.ph || 0) * 0.4, groundY(P.px, P.pz) + 1.05, P.pz + Math.cos(P.ph || 0) * 0.4);
    if (P.onFoot && onFootD < 2.6) this.deliver();
    const left = this.limit - this.t;
    ctx.setMission(`<div class="m-route" style="background:#7a4ff0">📦</div><div class="m-body"><div class="m-title">${this.title} · ${this.idx}/${this.list.length}개</div>
      <div class="m-main">${P.onFoot ? `문 앞까지 걸어가기 <span class="m-dist">${Math.round(onFootD)}m</span>` : `배달지: <b>${p.name}</b> <span class="m-dist">${Math.round(nearCar)}m</span>`}</div>
      <div class="m-sub">${p.size}${p.fragile ? ' · ⚠️ 깨지기 쉬움' : ''} · 짐 상태 ${Math.round(this.cargo)}% · ⏱️ ${fmtT(Math.max(0, left))}</div>
      <div class="m-stats">${!P.onFoot && nearCar < 25 ? '여기서 멈추고 E로 내려서 걸어가요' : '번 돈 ' + won(this.total)}</div></div>`);
  }
  deliver() {
    const ctx = this.ctx, p = this.cur;
    const base = { 소형: 250000, 중형: 350000, 대형: 500000 }[p.size];
    const late = this.t > this.limit;
    const pay = Math.round(base * (0.4 + 0.6 * this.cargo / 100) * (late ? 0.6 : 1));
    this.total += pay; this.got.push({ name: p.name, pay, cargo: this.cargo });
    ctx.addMoney(pay, `📦 ${p.name} 배달 완료${this.cargo < 70 ? ' (짐이 조금 상했어요)' : ''}`);
    ctx.audio.coin();
    if (ctx.quest) ctx.quest('deliver', 1);
    this.idx++;
    if (this.idx >= this.list.length) return this.finish();
    ctx.toast(`다음 배달지: <b>${this.cur.name}</b> — 차로 돌아가 E로 타세요`, 'info', 3500);
  }
  finish() {
    this.done = true;
    const bonus = this.t < this.limit ? 1000000 : 0;
    if (bonus) this.ctx.addMoney(bonus, '⏱️ 시간 안에 모두 배달!');
    this.ctx.summary({
      title: '택배 배달 완료!', grade: this.cargo > 90 && bonus ? 'S' : this.cargo > 70 ? 'A' : this.cargo > 40 ? 'B' : 'C',
      rows: [['배달', this.got.length + '개'], ['걸린 시간', fmtT(this.t)], ['짐 상태', Math.round(this.cargo) + '%'], ['번 돈', won(this.total + bonus)]],
    });
  }
  minimap() { const t = this.navTarget(); return t ? { target: t.dest } : {}; }
  dispose(scene) { if (this.mk) scene.remove(this.mk); if (this.box) scene.remove(this.box); }
}

// ===================== 🪪 운전면허 도로주행 시험 =====================
// 100점에서 감점, 70점 이상 합격. 신호위반 · 중앙선 침범 · 큰 충돌은 바로 실격
export class LicenseMission {
  constructor() { this.title = '운전면허 도로주행 시험'; this.t = 0; this.done = false; this.score = 100; this.log = []; this.fail = null; this.stage = 'ready'; this.cool = {}; }
  start(ctx) {
    this.ctx = ctx;
    const sim = ctx.P.sim;
    ctx.P.engine = false; // 시동부터
    this.dest = pickPlace(ctx, sim.x, sim.z, 1100, 2200);
    if (!this.dest) { ctx.toast('시험 코스를 못 만들었어요. 도시 안에서 다시 시작해 주세요', 'bad'); this.done = true; return; }
    this.mk = marker(0x2ee06a, 3); ctx.scene.add(this.mk);
    this.yawWin = []; this.lastBlink = { dir: 0, t: -99 }; this.wrongT = 0;
    this.say('지금부터 도로주행 시험을 시작합니다. 시동을 걸고 출발하세요.');
    ctx.toast('🪪 감독관: "시동(I)을 걸고, 왼쪽 깜빡이(Z)를 켠 뒤 출발하세요." — 회전·차로 변경 때 깜빡이 필수!', 'info', 7000);
  }
  say(t) { this.ctx.say && this.ctx.say(t); }
  navTarget() { return this.dest && !this.done && this.stage === 'drive' ? { key: 'lic', dest: { name: '시험 종료 지점 · ' + this.dest.name, x: this.dest.curb.x, z: this.dest.curb.z, link: this.dest.curb.link, ls: this.dest.curb.s, icon: '🏁' } } : null; }
  deduct(n, why, key) {
    if (this.done || this.fail) return;
    if (key) { if ((this.cool[key] || -99) > this.t - 8) return; this.cool[key] = this.t; }
    this.score -= n; this.log.push([why, -n]);
    this.ctx.toast(`📝 감점 <b>-${n}</b> ${why} (현재 ${this.score}점)`, 'bad', 2200);
    this.ctx.audio.beep && this.ctx.audio.beep();
    if (this.score < 70) this.disq(`점수가 70점 아래로 떨어졌어요 (${this.score}점)`);
  }
  disq(why) {
    if (this.fail || this.done) return;
    this.fail = why; this.log.push([why, '실격']);
    this.say('실격입니다. 시험을 종료합니다.');
    this.finish();
  }
  onEvent(type) {
    if (this.stage !== 'drive') return;
    if (type === 'red') this.disq('🚦 신호위반');
    if (type === 'speed') this.deduct(10, '과속', 'speed');
    if (type === 'buslane') this.deduct(5, '버스전용차로 주행', 'bus');
    if (type === 'crossing') this.disq('🚂 건널목 차단기 무시');
  }
  onImpact(v) { if (this.stage !== 'drive') return; if (v > 3) this.disq('💥 충돌 사고'); else if (v > 1.2) this.deduct(10, '접촉 사고', 'hit'); }
  update(dt, ctx) {
    if (this.done) return;
    this.t += dt;
    const P = ctx.P, sim = P.sim;
    if (P.onFoot) { this.disq('시험 중에 차에서 내렸어요'); return; }
    if (P.blink) this.lastBlink = { dir: P.blink, t: this.t };
    if (this.stage === 'ready') {
      if (P.engine && Math.abs(sim.kmh) > 2) {
        if (this.t - this.lastBlink.t > 8 || this.lastBlink.dir !== -1) this.deduct(5, '출발할 때 왼쪽 깜빡이 안 켬');
        this.stage = 'drive'; this.say(`${this.dest.name}까지 안내에 따라 가세요.`);
      } else if (!P.engine && Math.abs(sim.kmh) > 2) this.deduct(5, '시동 확인 안 함', 'eng');
    } else {
      // 급제동 · 급출발
      if (this.prevV !== undefined) {
        const a = (sim.vl - this.prevV) / Math.max(dt, 1e-3);
        if (a < -8) this.deduct(7, '급제동', 'brk');
        else if (a > 5.2 && Math.abs(sim.vl) < 10) this.deduct(7, '급출발', 'acc');
      }
      this.prevV = sim.vl;
      // 회전 감지 → 깜빡이 확인
      this.yawWin.push([this.t, (sim.yawRate || 0) * dt]);
      while (this.yawWin.length && this.yawWin[0][0] < this.t - 5) this.yawWin.shift();
      const yaw = this.yawWin.reduce((a, w) => a + w[1], 0);
      if (Math.abs(yaw) > 1.15 && Math.abs(sim.kmh) > 4) {
        const dir = yaw > 0 ? -1 : 1; // 왼쪽으로 돌면 +yaw (헤딩 증가)
        if (this.t - this.lastBlink.t > 7 || this.lastBlink.dir !== dir) this.deduct(5, dir < 0 ? '좌회전 때 깜빡이 안 켬' : '우회전 때 깜빡이 안 켬', 'turn');
        this.yawWin.length = 0;
      }
      // 중앙선 침범 · 역주행 (양방향 도로에서 반대로)
      const r = ctx.road;
      if (r && r.link && !r.edge.oneway && Math.abs(sim.kmh) > 5 && Math.abs(angDiff(sim.heading, r.link.heading)) > 2.2) this.wrongT += dt; else this.wrongT = Math.max(0, this.wrongT - dt);
      if (this.wrongT > 1.2) this.disq('🟨 중앙선 침범');
      // 도착
      const d = Math.hypot(sim.x - this.dest.curb.x, sim.z - this.dest.curb.z);
      this.mk.position.set(this.dest.curb.x, groundY(this.dest.curb.x, this.dest.curb.z), this.dest.curb.z); bob(this.mk, this.t);
      if (d < 14 && Math.abs(sim.kmh) < 1 && (P.park || ctx.input.handbrake)) this.finish();
      if (this.t > 900) this.disq('시간 초과 (15분)');
    }
    const dd = this.dest ? Math.hypot(sim.x - this.dest.curb.x, sim.z - this.dest.curb.z) : 0;
    ctx.setMission(`<div class="m-route" style="background:#1e6e3a">🪪</div><div class="m-body"><div class="m-title">${this.title}</div>
      <div class="m-main">${this.stage === 'ready' ? '<b>시동(I) → 왼쪽 깜빡이(Z) → 출발</b>' : `종료 지점: <b>${this.dest.name}</b> <span class="m-dist">${Math.round(dd)}m</span>`}</div>
      <div class="m-sub">점수 <b style="color:${this.score >= 80 ? '#2ee06a' : '#ffb020'}">${this.score}</b> / 100 · 70점 이상 합격</div>
      <div class="m-stats">${this.stage === 'drive' && dd < 30 ? '종료 지점에 멈추고 사이드 브레이크(Space)' : '⏱️ ' + fmtT(this.t)}</div></div>`);
  }
  finish() {
    this.done = true;
    const ctx = this.ctx;
    const pass = !this.fail && this.score >= 70;
    if (pass) {
      ctx.save.license = ctx.save.license || { at: Date.now(), score: this.score };
      ctx.addMoney(3000000, '🪪 운전면허 합격!');
      dispatchEvent(new CustomEvent('rk-story', { detail: { k: 'license', pass: true } }));
      this.say('합격입니다. 축하합니다.');
    }
    const rows = [['결과', pass ? '합격 🎉' : '불합격'], ['점수', this.fail ? '실격' : this.score + '점'], ['시간', fmtT(this.t)]];
    for (const [w, n] of this.log.slice(0, 6)) rows.push([w, String(n)]);
    ctx.summary({ title: pass ? '운전면허 합격!' : '운전면허 불합격', grade: pass ? (this.score >= 95 ? 'S' : this.score >= 85 ? 'A' : 'B') : 'F', rows });
  }
  minimap() { return this.dest ? { target: { x: this.dest.curb.x, z: this.dest.curb.z, link: this.dest.curb.link, ls: this.dest.curb.s } } : {}; }
  dispose(scene) { if (this.mk) scene.remove(this.mk); }
}
export { marker, bob, pickPlace, Comfort };

// ===================== 👥 단체 손님 전세버스 (승객 운송) =====================
// 노선 운행과 다르게: 정해진 정류장이 없고, 단체 손님 한 팀을 태워 목적지까지 편하게 모셔요.
// 승차감 · 손님 기분 · 중간 부탁(화장실 · 사진)이 점수가 돼요.
const CH_THEMES = [
  { who: '🧒 유치원 소풍', n: 24, kw: /공원|동물원|박물관|과학관|호수/, fee: 900000, mood: ['🎵 아이들이 "버스 타고 가요~" 노래를 불러요', '🧒 "기사님 최고!" 아이들이 손을 흔들어요', '🍬 선생님이 사탕을 나눠 줘요'], ask: '🚻 "선생님 쉬 마려워요!" — 편의점 · 주유소에 잠깐 들러 주세요' },
  { who: '⚾ 야구 응원단', n: 38, kw: /챔피언스|경기장|야구|월드컵/, fee: 1200000, mood: ['📣 응원가를 신나게 불러요', '🧢 "오늘은 꼭 이긴다!"', '🥁 북 치는 소리가 들려요'], ask: '🍗 "치킨 사 가야죠!" — 가게 앞에 잠깐 세워 주세요' },
  { who: '👴 어르신 나들이', n: 30, kw: /사|공원|산|호수|시장|온천/, fee: 1000000, mood: ['🎶 트로트가 흘러나와요', '👵 "운전 참 얌전하게 하네~"', '🍊 귤을 나눠 드셔요'], ask: '📸 "여기서 사진 한 장 찍고 가세!" — 잠깐 세워 주세요', soft: 1.4 },
  { who: '💒 결혼식 하객', n: 34, kw: /웨딩|컨벤션|호텔|센터|회관/, fee: 1100000, mood: ['💐 "신랑 신부가 참 잘 어울려요"', '👔 정장 입은 손님들이 조용히 가요', '📱 단체 사진을 돌려 봐요'], ask: '⏰ "식 시작 전에 도착해야 해요!" — 조금 서둘러 주세요', rush: true },
  { who: '🎒 수학여행', n: 40, kw: /기념|문화|박물관|전당|대학/, fee: 1150000, mood: ['🎤 반 대항 노래자랑이 시작됐어요', '📸 창밖 사진을 찍어요', '🍪 과자 봉지 뜯는 소리'], ask: '🤢 "멀미 나요..." — 살살 운전해 주세요 (잠깐 승차감 2배로 중요해져요)' },
];
export class CharterMission {
  constructor() { this.title = '단체 손님 전세버스'; this.t = 0; this.done = false; this.state = 'seek'; this.mood = 80; this.log = []; this.askOk = 0; this.askBad = 0; }
  start(ctx) {
    this.ctx = ctx; this.th = R(CH_THEMES);
    this.mk = marker(0x36d1c4, 4); ctx.scene.add(this.mk);
    this.pick();
    ctx.toast(`👥 오늘의 손님: <b>${this.th.who}</b> ${this.th.n}명! 정류장이 아니라 손님이 기다리는 곳으로 가요`, 'info', 5000);
  }
  pick() {
    const ctx = this.ctx, sim = ctx.P.sim;
    const from = pickPlace(ctx, sim.x, sim.z, 250, 1200) || { name: '길가', x: sim.x, z: sim.z, curb: ctx.laneNear(sim.x + 300, sim.z, 500) };
    if (!from.curb) { this.retry = 4; return; }
    const all = ctx.nav.places().filter((p) => this.th.kw.test(p.name) && Math.hypot(p.x - from.x, p.z - from.z) > 1200);
    let to = null;
    for (let k = 0; k < 10 && all.length && !to; k++) { const p = all.splice(Math.floor(Math.random() * all.length), 1)[0]; const c = ctx.laneNear(p.x, p.z, 160); if (c) to = { name: p.name, icon: p.icon, x: p.x, z: p.z, curb: c }; }
    to = to || pickPlace(ctx, from.curb.x, from.curb.z, 1500, 4500, [from.name]);
    if (!to) { this.retry = 4; return; }
    this.job = { from, to };
    // 손님 무리 (인솔자 깃발 + 몇 명)
    const c = from.curb, rx = Math.cos(c.heading), rz = -Math.sin(c.heading);
    this.peds = [];
    for (let i = 0; i < 6; i++) {
      const p = buildPed(Math.random()); const a = (i - 2.5) * 1.1;
      p.position.set(c.x + rx * (3.4 + (i % 2) * 0.8) + Math.sin(c.heading) * a, 0, c.z + rz * (3.4 + (i % 2) * 0.8) + Math.cos(c.heading) * a);
      p.position.y = groundY(p.position.x, p.position.z); p.rotation.y = c.heading - Math.PI / 2; holdPed(p, i === 0);
      ctx.scene.add(p); this.peds.push(p);
    }
    this.state = 'pickup'; this.stopT = 0;
  }
  navTarget() {
    const J = this.job; if (!J || this.done) return null;
    if (this.state === 'pickup') return { key: 'ch-p', dest: { name: this.th.who + ' · ' + J.from.name, x: J.from.curb.x, z: J.from.curb.z, link: J.from.curb.link, ls: J.from.curb.s, icon: '🙋' } };
    if (this.state === 'ride') return { key: 'ch-r', dest: { name: J.to.name, x: J.to.curb.x, z: J.to.curb.z, link: J.to.curb.link, ls: J.to.curb.s, icon: J.to.icon || '📍' } };
    return null;
  }
  onImpact(v) { if (this.state === 'ride' && v > 1.5) { this.comfort.hit(v > 4 ? 25 : 12, '충돌', this.ctx); this.mood = Math.max(0, this.mood - 15); } }
  doorOpen() { const d = this.ctx.P.obj && this.ctx.P.obj.doors; return d && d.length ? d[0].t > 0.7 : true; }
  update(dt, ctx) {
    this.t += dt; if (this.done) return;
    if (this.retry !== undefined) { this.retry -= dt; if (this.retry <= 0) { this.retry = undefined; this.pick(); } ctx.setMission(this.box('손님을 찾는 중...', '')); return; }
    const sim = ctx.P.sim, J = this.job; if (!J) return;
    const tgt = this.state === 'pickup' || this.state === 'boarding' ? J.from.curb : J.to.curb;
    this.mk.position.set(tgt.x, groundY(tgt.x, tgt.z), tgt.z); bob(this.mk, this.t);
    const d = Math.hypot(sim.x - tgt.x, sim.z - tgt.z), stopped = Math.abs(sim.kmh) < 2;
    const doorPos = () => { const h = sim.heading, L = (ctx.P.spec.len || 11) / 2 - 1.2, Wd = (ctx.P.spec.wid || 2.5) / 2 + 0.4; return { x: sim.x + Math.sin(h) * L + Math.cos(h) * Wd, z: sim.z + Math.cos(h) * L - Math.sin(h) * Wd }; };
    let main = '', sub = '';
    if (this.state === 'pickup') {
      main = `손님 태우러: <b>${J.from.name}</b> <span class="m-dist">${Math.round(d)}m</span>`; sub = '손님 옆에 멈추고 앞문을 여세요 (1번 키 · 🚪 버튼)';
      if (d < 16 && stopped) { if (this.doorOpen()) { this.state = 'boarding'; this.walkT = 0; ctx.toast(`🚌 ${this.th.who} 손님이 타요! (${this.th.n}명)`, 'good', 2500); } else sub = '👉 <b>앞문을 열어 주세요!</b>'; }
    } else if (this.state === 'boarding') {
      main = `<b>손님이 타는 중...</b> (${Math.min(this.th.n, Math.round(this.walkT * 6))}/${this.th.n}명)`;
      this.walkT += dt;
      const dp = doorPos();
      for (const p of this.peds) { if (!p.visible) continue; const dx = dp.x - p.position.x, dz = dp.z - p.position.z, dd = Math.hypot(dx, dz); if (dd < 0.6) { p.visible = false; continue; } p.position.x += (dx / dd) * 1.5 * dt; p.position.z += (dz / dd) * 1.5 * dt; p.rotation.y = Math.atan2(dx, dz); animPed(p, this.walkT * 7, true); }
      if (Math.abs(sim.kmh) > 3) { ctx.toast('아직 다 안 탔어요! 멈춰 주세요', 'warn', 1500); this.mood -= 10; }
      if (this.walkT > Math.max(4, this.th.n / 6)) { this.clearPeds(); this.state = 'ride'; this.comfort = new Comfort(); if (this.th.soft) this.comfort.soft = this.th.soft; this.rideT = 0; this.nextTalk = 15; this.ask = null; ctx.toast(`🙋 인솔자: "<b>${J.to.name}</b>까지 잘 부탁드려요!" — 문 닫고 출발!`, 'info', 4000); }
    } else if (this.state === 'ride') {
      this.rideT += dt; this.comfort.step(dt, sim, ctx);
      this.mood = clamp(this.mood + (this.comfort.v - this.mood) * dt * 0.02, 0, 100);
      // 손님 이야기 · 부탁
      this.nextTalk -= dt;
      if (this.nextTalk <= 0) {
        this.nextTalk = 25 + Math.random() * 20;
        if (!this.ask && !this.asked && this.rideT > 30 && Math.random() < 0.6) { this.asked = true; this.ask = { t: 70, x: sim.x, z: sim.z, stopT: 0, sick: /멀미/.test(this.th.ask) }; ctx.toast(this.th.ask, 'warn', 5000); if (this.ask.sick) this.comfort.soft = 2; }
        else ctx.toast(R(this.th.mood), 'info', 3000);
      }
      if (this.ask) {
        this.ask.t -= dt;
        if (this.ask.sick) { if (this.ask.t <= 0) { this.comfort.soft = this.th.soft || 1; this.askOk++; ctx.toast('😌 멀미가 가라앉았어요. 고마워요!', 'good', 2500); this.mood += 8; this.ask = null; } }
        else if (stopped && Math.hypot(sim.x - this.ask.x, sim.z - this.ask.z) > 80) { this.ask.stopT += dt; if (this.ask.stopT > 4) { this.askOk++; this.mood = Math.min(100, this.mood + 15); ctx.toast('😊 "고마워요 기사님!" (손님 기분 +15)', 'good', 2500); this.ask = null; } }
        else if (this.ask && this.ask.t <= 0) { this.askBad++; this.mood -= 15; ctx.toast('😞 부탁을 못 들어 드렸어요... (손님 기분 -15)', 'bad', 2500); this.ask = null; }
      }
      main = `목적지: <b>${J.to.name}</b> <span class="m-dist">${Math.round(d)}m</span>`;
      sub = `${this.face()} 손님 기분 <b>${Math.round(this.mood)}</b> · 승차감 ${Math.round(this.comfort.v)}${this.ask && !this.ask.sick ? ` · 🙋 부탁: ${Math.ceil(this.ask.t)}초 안에 잠깐 정차` : ''}`;
      if (d < 18 && stopped) { if (this.doorOpen()) this.arrive(); else sub = '👉 <b>도착! 앞문을 열어 주세요</b>'; }
    }
    ctx.setMission(this.box(main, sub));
  }
  face() { return this.mood >= 85 ? '😄' : this.mood >= 65 ? '🙂' : this.mood >= 45 ? '😐' : this.mood >= 25 ? '😟' : '😡'; }
  box(main, sub) { return `<div class="m-route" style="background:#7a3fd1">👥</div><div class="m-body"><div class="m-title">${this.title} · ${this.th.who} ${this.th.n}명</div><div class="m-main">${main}</div><div class="m-sub">${sub}</div></div>`; }
  clearPeds() { for (const p of this.peds || []) this.ctx.scene.remove(p); this.peds = []; }
  arrive() {
    const ctx = this.ctx;
    const stars = Math.max(1, Math.min(5, Math.round(((this.comfort.v * 0.5 + this.mood * 0.5) / 20) * 2) / 2));
    const tip = stars >= 4.5 ? Math.round(this.th.fee * 0.3) : stars >= 4 ? Math.round(this.th.fee * 0.12) : 0;
    ctx.addMoney(this.th.fee + tip, `👥 ${this.th.who} 운송 완료${tip ? ' · 팁' : ''}`);
    ctx.audio.coin(); this.done = true;
    ctx.summary({ title: `${this.th.who} 운송 완료!`, grade: stars >= 4.5 ? 'S' : stars >= 4 ? 'A' : stars >= 3 ? 'B' : 'C', rows: [['목적지', this.job.to.name], ['별점', starStr(stars)], ['손님 기분', `${this.face()} ${Math.round(this.mood)}`], ['승차감', Math.round(this.comfort.v)], ['부탁 들어줌', `${this.askOk}번${this.askBad ? ` · 못 들어줌 ${this.askBad}번` : ''}`], ['번 돈', won(this.th.fee + tip)]] });
  }
  minimap() { const t = this.navTarget(); return t ? { target: t.dest } : {}; }
  dispose(scene) { scene.remove(this.mk); this.clearPeds(); }
}

// ===================== 🚌 직행 시외버스: 광주 → 서울 =====================
// 터미널 승차장에서 손님을 다 태우고 → 시내를 빠져나가 고속도로 IC → (고속도로 구간은 빨리 가기)
// → 서울 고속버스터미널까지 직접 운전해 도착. 중간 정류장 없이 바로 가요.
export class ExpressMission {
  constructor(opts = {}) { this.title = '직행 시외버스 · 광주 → 서울'; this.t = 0; this.done = false; this.stage = 'board'; this.lite = !!opts.lite; this.n = 41; }
  start(ctx) {
    this.ctx = ctx;
    this.from = HUBS.find((h) => h.id === 'gj_xbus'); this.to = HUBS.find((h) => h.id === 'se_xbus');
    const c = ctx.hubCurb(this.from) || ctx.laneNear(this.from.x, this.from.z, 600);
    if (c) ctx.placePlayer(c.x, c.z, c.heading);
    this.mk = marker(0xff7a1a, 5); ctx.scene.add(this.mk);
    // 시내를 빠져나가는 IC: 지도에 있는 나들목 중 터미널에서 2km 넘게 떨어진 가까운 곳
    const an = (k) => W.anchorNode && (W.anchorNode[k + '@hi'] || W.anchorNode[k]);
    const B = W.bounds || { x0: -1e9, x1: 1e9, z0: -1e9, z1: 1e9 };
    const ics = ['동광주IC', '광산IC', '산월IC', '문흥IC', '동림IC', '서광주IC'].map((k) => { const n = an(k); return n ? { name: k.replace('IC', ' 나들목 (IC)'), x: n.x, z: n.z } : null; })
      .filter((p) => p && p.x > B.x0 && p.x < B.x1 && p.z > B.z0 && p.z < B.z1 && Math.hypot(p.x - this.from.x, p.z - this.from.z) > 1500)
      .sort((a, b) => Math.hypot(a.x - this.from.x, a.z - this.from.z) - Math.hypot(b.x - this.from.x, b.z - this.from.z));
    this.ic = ics[0] || null;
    if (!this.ic) { const q = ctx.laneNear(this.from.x + 2500, this.from.z + 800, 900) || ctx.laneNear(this.from.x - 2500, this.from.z, 900); this.ic = q ? { name: '시 외곽 큰길', x: q.x, z: q.z } : { name: '시 외곽', x: this.from.x + 2000, z: this.from.z }; }
    this.comfort = new Comfort(); this.board = 0;
    ctx.toast('🚌 <b>직행 시외버스</b>예요! 중간 정류장 없이 서울까지 바로 가요. 먼저 <b>앞문을 열고</b> 손님을 다 태우세요', 'info', 6000);
  }
  navTarget() {
    if (this.done) return null;
    if (this.stage === 'city') return { key: 'xp-ic', dest: { name: this.ic.name, x: this.ic.x, z: this.ic.z, icon: '🛣️' } };
    if (this.stage === 'seoul' && this.goal) return { key: 'xp-se', dest: { name: this.to.name, x: this.goal.x, z: this.goal.z, icon: '🚌' } };
    return null;
  }
  onImpact(v) { if (v > 1.5) this.comfort.hit(v > 4 ? 25 : 12, '충돌', this.ctx); }
  doorOpen() { const d = this.ctx.P.obj && this.ctx.P.obj.doors; return d && d.length ? d[0].t > 0.7 : true; }
  update(dt, ctx) {
    this.t += dt; if (this.done || this.stage === 'trip') return;
    const sim = ctx.P.sim, stopped = Math.abs(sim.kmh) < 2;
    let main = '', sub = '';
    if (this.stage === 'board') {
      this.mk.visible = false;
      if (stopped && this.doorOpen()) { this.board = Math.min(this.n, this.board + dt * 7); }
      main = `🎫 승차권 확인 · 탑승 <b>${Math.floor(this.board)}/${this.n}</b>명`; sub = this.doorOpen() ? '손님이 타고 있어요...' : '👉 <b>앞문을 열어 주세요</b> (1번 키 · 🚪 버튼)';
      if (Math.abs(sim.kmh) > 4 && this.board < this.n) { this.board = Math.max(0, this.board - 3); ctx.toast('아직 손님이 다 안 탔어요!', 'warn', 1500); }
      if (this.board >= this.n) { if (this.doorOpen()) sub = '✅ 다 탔어요! <b>문을 닫고 출발하세요</b>'; else { this.stage = 'city'; this.t0 = this.t; ctx.toast(`🛣️ 출발! 시내를 빠져나가 <b>${this.ic.name}</b>까지 가요 · 직행이라 중간에 안 서요`, 'good', 4500); ctx.say && ctx.say('이 버스는 서울로 가는 직행버스입니다. 안전벨트를 매 주세요'); } }
    } else if (this.stage === 'city') {
      this.comfort.step(dt, sim, ctx);
      const d = Math.hypot(sim.x - this.ic.x, sim.z - this.ic.z);
      this.mk.visible = true; this.mk.position.set(this.ic.x, groundY(this.ic.x, this.ic.z), this.ic.z); bob(this.mk, this.t);
      main = `고속도로 입구: <b>${this.ic.name}</b> <span class="m-dist">${(d / 1000).toFixed(1)}km</span>`; sub = `승객 ${this.n}명 · 승차감 ${Math.round(this.comfort.v)} · 🚏 정류장에 서지 마세요 (직행)`;
      if (d < 45) this.highway();
    } else if (this.stage === 'seoul') {
      this.comfort.step(dt, sim, ctx);
      const g = this.goal, d = Math.hypot(sim.x - g.x, sim.z - g.z);
      this.mk.visible = true; this.mk.position.set(g.x, groundY(g.x, g.z), g.z); bob(this.mk, this.t);
      main = `🏁 <b>${this.to.name}</b> 하차장 <span class="m-dist">${Math.round(d)}m</span>`; sub = `서울 시내예요 · 승차감 ${Math.round(this.comfort.v)}`;
      if (d < 22 && stopped) { if (this.doorOpen()) this.finish(true); else sub = '👉 <b>도착! 앞문을 열어 손님을 내려 주세요</b>'; }
    }
    ctx.setMission(`<div class="m-route" style="background:#c0392b">직행</div><div class="m-body"><div class="m-title">${this.title}</div><div class="m-main">${main}</div><div class="m-sub">${sub}</div></div>`);
  }
  async highway() {
    const ctx = this.ctx;
    this.stage = 'trip'; ctx.setMission('');
    const trip = { svc: '직행 · 호남 → 경부고속도로', to: this.to, min: 205, fare: 0, kind: 'xbus' };
    const ok = await ctx.tripScene(trip, this.from, this.lite ? null : this.to.reg);
    this.comfort.v = Math.min(100, this.comfort.v + 5); // 휴게소에서 쉬었어요
    ctx.toast('☕ 정안 휴게소에서 15분 쉬었어요 · 서울요금소 통과!', 'info', 3500);
    if (!ok || this.lite) return this.finish(false);
    const q = ctx.laneNear(this.to.x + 700, this.to.z + 500, 700) || ctx.laneNear(this.to.x - 700, this.to.z, 900);
    const g = ctx.hubCurb(this.to);
    if (!q || !g) return this.finish(false);
    ctx.placePlayer(q.x, q.z, q.heading); this.goal = g; this.stage = 'seoul';
    ctx.toast(`🏙️ 서울 시내! 마지막으로 <b>${this.to.name}</b>까지 직접 가요`, 'good', 4000);
  }
  finish(drove) {
    const ctx = this.ctx; this.done = true;
    const st = this.comfort.stars(), base = 4200000, bonus = drove ? 800000 : 0, tip = st >= 4.5 ? 600000 : 0;
    ctx.addMoney(base + bonus + tip, `🚌 직행 광주 → 서울 운행 완료${tip ? ' · 칭찬 보너스' : ''}`);
    ctx.audio.coin();
    ctx.summary({ title: '직행 광주 → 서울 도착!', grade: st >= 4.5 ? 'S' : st >= 4 ? 'A' : st >= 3 ? 'B' : 'C', rows: [['승객', this.n + '명'], ['운행 시간', '3시간 25분 (고속도로 빨리 가기 포함)'], ['승차감', starStr(st)], ['서울 시내 운전', drove ? '✅ 직접 도착' : '— (가벼운 모드: 생략)'], ['번 돈', won(base + bonus + tip)]] });
  }
  minimap() { const t = this.navTarget(); return t ? { target: t.dest } : {}; }
  dispose(scene) { scene.remove(this.mk); }
}

// ===================== 🚌 고속버스 광주 → 서울 (고속도로를 직접 달려요) =====================
// 터미널 승차 → 광주요금소 → 호남 · 논산천안 · 경부고속도로(실제 길 269.9km · 나들목 44곳 · 터널 8곳) → 휴게소 한 번 → 서울요금소 → 양재
// 전 구간은 2시간 40분쯤 걸려서, 출발 전에 '어디를 직접 달릴지' 골라요. 건너뛰는 곳은 손님과 함께 다음 구간 앞으로 옮겨 가요.
export const HB_PLANS = {
  short: { name: '짧게', desc: '약 27km · 15분쯤', parts: '광주요금소~장성 → 정읍 휴게소 → 서울요금소~양재', jumps: [[6000, 41500], [47500, 254500]] },
  main: { name: '주요 구간', desc: '약 68km · 40분쯤', parts: '광주~장성분기점 → 정읍 · 휴게소 → 공주 · 정안 → 신갈~서울요금소~양재', jumps: [[14000, 38000], [52000, 150000], [166000, 246000]] },
  full: { name: '전 구간', desc: '269.9km · 2시간 40분쯤', parts: '광주에서 서울까지 하나도 안 건너뛰어요', jumps: [] },
};
export class HighwayBusMission {
  constructor(opts = {}) { this.title = '고속버스 · 광주 → 서울'; this.t = 0; this.done = false; this.stage = 'board'; this.plan = HB_PLANS[opts.plan] ? opts.plan : 'short'; this.n = 28; this.jumpI = 0; this.said = new Set(); this.over = 0; this.fines = 0; this.rested = false; this.drove = 0; this.lastS = null; this.lite = !!opts.lite; this.noHome = true; }
  get C() { return CORRS.find((c) => c.id === 'main') || CORRS[0]; }
  start(ctx) {
    this.ctx = ctx;
    this.from = HUBS.find((h) => h.id === 'gj_xbus'); this.to = HUBS.find((h) => h.id === 'se_xbus');
    this.mk = marker(0xff7a1a, 5); ctx.scene.add(this.mk); this.mk.visible = false;
    this.comfort = new Comfort(); this.board = 0;
    if (!this.C && W.ensureMainHwy) W.ensureMainHwy(); // 태블릿: 이때 광주 → 서울 고속도로를 만들어요
    const C = this.C;
    if (!C) { ctx.toast('고속도로 지도를 아직 못 불러왔어요 — 잠시 뒤 다시 해 주세요', 'warn', 3500); this.done = true; return; }
    this.H = (W.hwData && W.hwData.main) || { ics: [], rest: [], tunnels: [], tolls: [], segs: [] }; this.len = C.CORR.len;
    this.gate = C.laneAt(300, 1, 1); // 광주요금소 바로 앞
    // 터미널이 지금 지도 안에 있으면 승차장에서 손님을 태우고, 없으면(태블릿: 동네 지도 밖) 요금소 앞에서 시작
    const c = this.from && (ctx.hubCurb(this.from) || ctx.laneNear(this.from.x, this.from.z, 600));
    const far = !c || Math.hypot(c.x - this.from.x, c.z - this.from.z) > 700;
    if (far) { this.startHwy(true); return; }
    ctx.placePlayer(c.x, c.z, c.heading);
    ctx.toast(`🚌 <b>고속버스</b> 광주 → 서울 (${HB_PLANS[this.plan].name})! 먼저 <b>앞문을 열고</b> 손님 ${this.n}명을 태우세요`, 'info', 6000);
  }
  // 고속도로 구간 시작 (요금소 앞으로)
  startHwy(skipCity) {
    const ctx = this.ctx, g = this.gate;
    if (skipCity) {
      ctx.placePlayer(g.x, g.z, g.heading); ctx.streamAt && ctx.streamAt(g.x, g.z);
      ctx.toast(`🚌 광주 종합버스터미널에서 손님 <b>${this.n}명</b>을 태우고 <b>광주요금소</b>에 왔어요 — 서울 방향으로 출발!`, 'good', 5200);
    }
    this.stage = 'hwy'; this.board = this.n; this.t0 = this.t;
    ctx.say && ctx.say('이 버스는 서울행 고속버스입니다. 안전띠를 매 주세요.');
  }
  navTarget() {
    if (this.done) return null;
    if (this.stage === 'city') return { key: 'hb-tg', dest: { name: '광주요금소 (호남고속도로)', x: this.gate.x, z: this.gate.z, icon: '🛣️' } };
    if (this.stage === 'seoul' && this.goal) return { key: 'hb-se', dest: { name: this.to.name, x: this.goal.x, z: this.goal.z, icon: '🚌' } };
    return null;
  }
  onImpact(v) { if (v > 1.5) this.comfort.hit(v > 4 ? 25 : 12, '충돌', this.ctx); }
  doorOpen() { const d = this.ctx.P.obj && this.ctx.P.obj.doors; return d && d.length ? d[0].t > 0.7 : true; }
  // 지금 구간 정보
  seg(s) { return (this.H.segs || []).find((q) => s >= q[0] && s < q[1]) || (this.H.segs || [])[0] || [0, this.len, '고속도로', 2, 100]; }
  nextIc(s) { return (this.H.ics || []).find((q) => q[0] > s + 150) || null; }
  nextRest(s) { return (this.H.rest || []).find((q) => q[2] === 'N' && q[0] > s + 300) || null; }
  jumpTo(s1, why) {
    const ctx = this.ctx, p = this.C.laneAt(s1, 1, 1), sim = ctx.P.sim;
    ctx.placePlayer(p.x, p.z, p.heading); ctx.streamAt && ctx.streamAt(p.x, p.z);
    try { sim.vl = 24; sim.speed = 24; } catch (e) { /* 무시 */ }
    this.lastS = s1; this.comfort.prevV = null;
    const ic = this.nextIc(s1), sg = this.seg(s1);
    ctx.toast(`⏩ ${why} — <b>${sg[2]}</b> ${Math.round(s1 / 1000)}km 지점${ic ? ` (다음 ${ic[1]}${/JC$|분기점$/.test(ic[1]) ? '' : ' 나들목'})` : ''}`, 'info', 4200);
  }
  update(dt, ctx) {
    this.t += dt; if (this.done) return;
    const sim = ctx.P.sim, stopped = Math.abs(sim.kmh) < 2;
    let main = '', sub = '';
    if (this.stage === 'board') {
      if (stopped && this.doorOpen()) this.board = Math.min(this.n, this.board + dt * 6);
      main = `🎫 승차권 확인 · 탑승 <b>${Math.floor(this.board)}/${this.n}</b>명`; sub = this.doorOpen() ? '손님이 타고 있어요...' : '👉 <b>앞문을 열어 주세요</b> (1번 키 · 🚪 버튼)';
      if (Math.abs(sim.kmh) > 4 && this.board < this.n) { this.board = Math.max(0, this.board - 3); ctx.toast('아직 손님이 다 안 탔어요!', 'warn', 1500); }
      if (this.board >= this.n) {
        if (this.doorOpen()) sub = '✅ 다 탔어요! <b>문을 닫고 출발하세요</b>';
        else {
          // 요금소까지 시내 길이 이어져 있으면 직접, 아니면 요금소 앞으로
          let ok = false; try { const pl = ctx.nav && ctx.nav.plan && ctx.nav.plan({ x: sim.x, z: sim.z }, { x: this.gate.x, z: this.gate.z }); ok = !!pl; } catch (e) { ok = false; }
          if (ok && this.plan === 'full') { this.stage = 'city'; ctx.toast('🛣️ 출발! 시내를 지나 <b>광주요금소</b>(호남고속도로)까지 가요', 'good', 4500); }
          else this.startHwy(true);
        }
      }
    } else if (this.stage === 'city') {
      this.comfort.step(dt, sim, ctx);
      const d = Math.hypot(sim.x - this.gate.x, sim.z - this.gate.z);
      this.mk.visible = true; this.mk.position.set(this.gate.x, groundY(this.gate.x, this.gate.z), this.gate.z); bob(this.mk, this.t);
      main = `고속도로 입구: <b>광주요금소</b> <span class="m-dist">${(d / 1000).toFixed(1)}km</span>`; sub = `승객 ${this.n}명 · 승차감 ${Math.round(this.comfort.v)}`;
      const q = corrProj(sim.x, sim.z); if ((q && q.c === this.C && q.d < 30 && q.s > 200) || d < 40) this.startHwy(false);
    } else if (this.stage === 'hwy' || this.stage === 'rest') {
      this.mk.visible = false;
      this.comfort.step(dt, sim, ctx);
      const q = corrProj(sim.x, sim.z), on = q && q.c === this.C && q.d < 400;
      const s = on ? q.s : (this.lastS || 300);
      if (on) { if (this.lastS != null && s > this.lastS && s - this.lastS < 200) this.drove += s - this.lastS; this.lastS = s; }
      const sg = this.seg(s), lim = sg[4] || 100, kmh = Math.abs(sim.kmh);
      // 길 이름이 바뀔 때 · 나들목 · 터널 · 요금소 안내
      if (!this.said.has('sg' + sg[0])) { this.said.add('sg' + sg[0]); if (sg[0] > 0) { ctx.toast(`🛣️ 여기부터 <b>${sg[2]}</b> · 제한 ${lim}km/h`, 'info', 4200); ctx.say && ctx.say(`${sg[2]}에 들어섰습니다.`); } }
      const ic = this.nextIc(s);
      if (ic && ic[0] - s < 1500 && !this.said.has('ic' + ic[0])) { this.said.add('ic' + ic[0]); ctx.toast(`${/JC$|분기점$/.test(ic[1]) ? '🔀' : '↗️'} <b>${ic[1]}${/JC$|분기점$/.test(ic[1]) ? '' : ' 나들목'}</b> 1.5km 앞 — 서울 방향은 <b>계속 직진</b>`, 'info', 3200); }
      for (const tn of this.H.tunnels || []) if (tn[0] - s < 600 && tn[0] > s && !this.said.has('tn' + tn[0])) { this.said.add('tn' + tn[0]); ctx.toast(`🚇 터널 ${Math.round((tn[1] - tn[0]) / 10) * 10}m — 전조등을 켜고 차로를 지켜요`, 'info', 3000); }
      for (const tg of this.H.tolls || []) if (Math.abs(tg[0] - s) < 60 && !this.said.has('tg' + tg[0])) { this.said.add('tg' + tg[0]); ctx.toast(`🎫 <b>${tg[1]}</b> 통과 (하이패스)`, 'good', 2600); ctx.audio && ctx.audio.coin && ctx.audio.coin(); }
      // 과속 (제한 +15km/h 넘게 6초 이상)
      if (kmh > lim + 15) { this.over += dt; if (this.over > 6) { this.over = 0; this.fines++; this.comfort.hit(6, '과속', ctx); } } else this.over = Math.max(0, this.over - dt * 2);
      // 휴게소: 서울 방향 휴게소 구역 안에 서서 앞문을 열면 15분 휴식
      const rz = (W.zones || []).find((z) => z.type === 'rest' && /서울 방향/.test(z.name || '') && sim.x > z.x0 && sim.x < z.x1 && sim.z > z.z0 && sim.z < z.z1);
      if (rz && stopped && !this.rested) {
        if (this.doorOpen()) { this.rested = true; this.restName = rz.name.replace(/\s*\(.*\)/, ''); this.comfort.v = Math.min(100, this.comfort.v + 12); ctx.toast(`☕ <b>${this.restName}</b>에서 15분 쉬었어요! 손님 기분이 좋아졌어요 (+12) — 문을 닫고 다시 출발`, 'good', 5200); ctx.audio && ctx.audio.coin && ctx.audio.coin(); }
        else sub = '👉 휴게소예요 — <b>앞문을 열어</b> 손님을 쉬게 해 주세요';
      }
      const rs = this.nextRest(s);
      if (!this.rested && rs && rs[0] - s < 2000 && !this.said.has('rs' + rs[0])) { this.said.add('rs' + rs[0]); ctx.toast(`☕ <b>${rs[1]}</b> 2km 앞 — 오른쪽으로 빠져서 쉬어 가요 (휴식 보너스)`, 'good', 5200); ctx.say && ctx.say(`잠시 후 ${rs[1]}에서 십오 분간 정차하겠습니다.`); }
      // 구간 건너뛰기 (고른 계획대로)
      const J = HB_PLANS[this.plan].jumps[this.jumpI];
      if (J && on && s >= J[0]) { this.jumpI++; this.jumpTo(J[1], '다음 구간으로 옮겨 왔어요'); return; }
      const left = Math.max(0, this.len - s);
      main = `${ic ? `다음 <b>${ic[1]}${/JC$|분기점$/.test(ic[1]) ? '' : ' IC'}</b> <span class="m-dist">${((ic[0] - s) / 1000).toFixed(1)}km</span> · ` : ''}서울까지 <b>${Math.round(left / 1000)}</b>km`;
      if (!sub) sub = `${sg[2]} · 제한 ${lim}${kmh > lim + 15 ? ' <b style="color:#ff8a78">과속!</b>' : ''} · 승차감 ${Math.round(this.comfort.v)}${this.rested ? ' · ☕ 휴식 완료' : rs && rs[0] - s < 30000 ? ` · ☕ ${rs[1].replace('휴게소', '')} ${Math.round((rs[0] - s) / 1000)}km` : ''}${J ? ` · ⏩ ${Math.max(0, (J[0] - s) / 1000).toFixed(1)}km 뒤 건너뛰기` : ''}`;
      if (!on && this.t - (this.offT || (this.offT = this.t)) > 25) { this.offT = 0; sub = '고속도로를 벗어났어요 — 고속도로로 돌아가 주세요'; } else if (on) this.offT = 0;
      if (on && s > this.len - 250) return this.arrive();
    } else if (this.stage === 'seoul') {
      this.comfort.step(dt, sim, ctx);
      const g = this.goal, d = Math.hypot(sim.x - g.x, sim.z - g.z);
      this.mk.visible = true; this.mk.position.set(g.x, groundY(g.x, g.z), g.z); bob(this.mk, this.t);
      main = `🏁 <b>${this.to.name}</b> 하차장 <span class="m-dist">${d > 1000 ? (d / 1000).toFixed(1) + 'km' : Math.round(d) + 'm'}</span>`; sub = `서울 시내예요 · 승차감 ${Math.round(this.comfort.v)}`;
      if (d < 22 && stopped) { if (this.doorOpen()) return this.finish(true); sub = '👉 <b>도착! 앞문을 열어 손님을 내려 주세요</b>'; }
    } else if (this.stage === 'wait') { main = '🏙️ 서울 도착! 시내 지도를 준비하고 있어요…'; sub = ''; }
    ctx.setMission(`<div class="m-route" style="background:#1f5fbf">고속</div><div class="m-body"><div class="m-title">${this.title} · ${HB_PLANS[this.plan].name}</div><div class="m-main">${main}</div><div class="m-sub">${sub}</div></div>`);
  }
  // 양재 나들목 도착: 서울 지도를 붙일 수 있으면 터미널까지, 아니면(태블릿) 여기서 끝
  async arrive() {
    const ctx = this.ctx;
    if (this.lite || !this.to || !W.ensureRegion) return this.finish(false);
    this.stage = 'wait';
    let ok = false; try { ok = !!(await W.ensureRegion(this.to.reg)); } catch (e) { ok = false; }
    const g = ok && ctx.hubCurb(this.to);
    if (!g || this.done) return this.finish(false);
    this.goal = g; this.stage = 'seoul';
    ctx.toast(`🏙️ 서울 시내! 마지막으로 <b>${this.to.name}</b>까지 가요`, 'good', 4000);
  }
  finish(toTerminal) {
    if (this.done) return; const ctx = this.ctx; this.done = true;
    const st = this.comfort.stars(), km = Math.round(this.drove / 1000);
    const base = 1500000 + km * 12000, rest = this.rested ? 400000 : 0, clean = this.fines ? 0 : 300000, term = toTerminal ? 500000 : 0, tip = st >= 4.5 ? 400000 : 0, total = base + rest + clean + term + tip;
    ctx.addMoney(total, `🚌 고속버스 광주 → 서울 운행 완료${tip ? ' · 칭찬 보너스' : ''}`);
    ctx.audio.coin();
    const mm = Math.round((this.t - (this.t0 || 0)) / 60);
    ctx.summary({ title: '고속버스 서울 도착!', grade: st >= 4.5 && this.rested && !this.fines ? 'S' : st >= 4 ? 'A' : st >= 3 ? 'B' : 'C', rows: [['승객', this.n + '명'], ['직접 달린 거리', `${km}km (${HB_PLANS[this.plan].name}) · ${mm}분`], ['승차감', starStr(st)], ['휴게소', this.rested ? `✅ ${this.restName}` : '— 안 쉬었어요'], ['과속', this.fines ? `${this.fines}번` : '✅ 없음'], ['서울 터미널', toTerminal ? '✅ 하차장 도착' : '양재 나들목까지'], ['번 돈', won(total)]] });
  }
  minimap() { const t = this.navTarget(); return t ? { target: t.dest } : {}; }
  dispose(scene) { scene.remove(this.mk); }
}

// ===================== 🎁 골목 보물찾기 =====================
// 가까운 골목 곳곳에 선물 상자가 숨어 있어요. 걸어서든 차로든 가까이 가면 주워요.
// 지도엔 안 나오고, '따뜻해요 / 뜨거워요'로만 알려 줘요.
export class TreasureMission {
  constructor() { this.title = '골목 보물찾기'; this.t = 0; this.done = false; this.got = 0; this.money = 0; this.limit = 420; }
  start(ctx) {
    this.ctx = ctx;
    const sim = ctx.P.sim;
    const es = W.edges.filter((e) => e.kind === 'alley' && !e.bridge && !e.tunnel && e.len > 20 && Math.hypot((e.a.x + e.b.x) / 2 - sim.x, (e.a.z + e.b.z) / 2 - sim.z) < 650 && Math.hypot((e.a.x + e.b.x) / 2 - sim.x, (e.a.z + e.b.z) / 2 - sim.z) > 60);
    this.boxes = [];
    const N = Math.min(10, es.length);
    for (let i = 0; i < N; i++) {
      const e = es.splice(Math.floor(Math.random() * es.length), 1)[0];
      const s = 0.2 + Math.random() * 0.6, side = Math.random() < 0.5 ? 1 : -1;
      const dx = (e.b.x - e.a.x) / e.len, dz = (e.b.z - e.a.z) / e.len;
      const x = e.a.x + (e.b.x - e.a.x) * s + dz * side * (e.hw + 0.6), z = e.a.z + (e.b.z - e.a.z) * s - dx * side * (e.hw + 0.6);
      const gold = i === 0;
      const g = this.giftMesh(gold);
      g.position.set(x, groundY(x, z) + 0.35, z); ctx.scene.add(g);
      this.boxes.push({ x, z, g, gold, on: true });
    }
    if (!this.boxes.length) { ctx.toast('여기 근처엔 골목이 없어요. 주택가로 가서 다시 해 보세요!', 'warn', 4000); this.done = true; return; }
    ctx.toast(`🎁 근처 골목에 선물 상자 <b>${this.boxes.length}개</b>가 숨어 있어요! 지도엔 안 나와요 — 화면 위 온도계를 보고 찾아요 (하나는 🏆 황금 상자)`, 'info', 6500);
  }
  giftMesh(gold) {
    const g = new THREE.Group();
    const c = gold ? 0xffc83d : [0xe74c3c, 0x3498db, 0x2ecc71, 0x9b59b6][Math.floor(Math.random() * 4)];
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6), new THREE.MeshStandardMaterial({ color: c, roughness: 0.4, metalness: gold ? 0.6 : 0, emissive: gold ? 0x553300 : 0x000000 }));
    const rib = new THREE.MeshStandardMaterial({ color: gold ? 0xffffff : 0xffd23f });
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.12), rib), r2 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.62, 0.62), rib);
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.04, 6, 12), rib); bow.position.y = 0.36; bow.rotation.x = Math.PI / 2;
    g.add(box, r1, r2, bow);
    return g;
  }
  update(dt, ctx) {
    if (this.done) return;
    this.t += dt;
    const P = ctx.P, x = P.onFoot ? P.px : P.sim.x, z = P.onFoot ? P.pz : P.sim.z;
    let near = Infinity;
    for (const b of this.boxes) {
      if (!b.on) continue;
      b.g.rotation.y += dt * 1.5; b.g.position.y = groundY(b.x, b.z) + 0.35 + Math.sin(this.t * 3 + b.x) * 0.1;
      const d = Math.hypot(b.x - x, b.z - z);
      if (d < (P.onFoot ? 1.6 : 3.2)) {
        b.on = false; ctx.scene.remove(b.g); this.got++;
        const m = b.gold ? 5000000 : (1 + Math.floor(Math.random() * 5)) * 200000;
        this.money += m; ctx.addMoney(m, b.gold ? '🏆 황금 상자 발견!' : '🎁 선물 상자');
        ctx.audio.coin();
        if (this.got >= this.boxes.length) return this.finish();
        continue;
      }
      near = Math.min(near, d);
    }
    const left = this.limit - this.t;
    if (left <= 0) return this.finish();
    const temp = near < 25 ? ['🔥', '앗 뜨거워! 바로 근처예요', '#e74c3c'] : near < 70 ? ['♨️', '뜨거워요!', '#e67e22'] : near < 150 ? ['☀️', '따뜻해요', '#f1c40f'] : near < 300 ? ['🌤️', '미지근해요', '#95a5a6'] : ['🧊', '차가워요... 다른 골목으로', '#3498db'];
    ctx.setMission(`<div class="m-route" style="background:${temp[2]}">${temp[0]}</div><div class="m-body"><div class="m-title">${this.title} · ${this.got}/${this.boxes.length}개</div>
      <div class="m-main"><b>${temp[1]}</b></div><div class="m-sub">⏱️ ${fmtT(left)} · 주운 돈 ${won(this.money)} · 걸어 다니면 골목 구석구석 들어갈 수 있어요 (E: 내리기)</div></div>`);
  }
  finish() {
    this.done = true;
    for (const b of this.boxes) if (b.on) this.ctx.scene.remove(b.g);
    const n = this.got, N = this.boxes.length;
    this.ctx.summary({ title: '골목 보물찾기 끝!', grade: n >= N ? 'S' : n >= N * 0.7 ? 'A' : n >= N * 0.4 ? 'B' : 'C', rows: [['찾은 상자', `${n} / ${N}개`], ['황금 상자', this.boxes.some((b) => b.gold && !b.on) ? '🏆 찾았어요!' : '못 찾았어요'], ['걸린 시간', fmtT(Math.min(this.t, this.limit))], ['번 돈', won(this.money)]] });
  }
  minimap() { return {}; }
  dispose(scene) { for (const b of this.boxes || []) if (b.on) scene.remove(b.g); }
}
