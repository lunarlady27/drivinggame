// 🚑 긴급 출동 (구급차): 사이렌을 켜고 신고 장소로 → 환자를 태워 → 가까운 병원까지. 앞차들이 길을 비켜줘요
import * as THREE from 'three';
import { groundY } from './world.js';
import { buildPed, holdPed } from './models.js';
import { won } from './util.js';
import { marker, bob, pickPlace, Comfort } from './jobs.js';

const CALLS = ['🤕 넘어져서 다친 할머니', '😮‍💨 숨쉬기 힘든 아저씨', '🤒 열이 많이 나는 어린이', '🩹 자전거 타다 다친 학생', '💔 가슴이 아프신 할아버지'];
// 🚑 구급 · 🚒 소방 · 🚓 경찰 — 같은 출동 흐름에 할 일만 달라요
const KINDS = {
  ems: { title: '긴급 출동 🚑', icon: '🚑', color: '#d81b1b', tel: '119', lights: [0xff2020, 0x2050ff], stripe: 0xd81b1b, calls: CALLS.map((w) => ({ t: 'carry', who: w })) },
  fire: { title: '화재 출동 🚒', icon: '🚒', color: '#e53412', tel: '119', lights: [0xff2020, 0xff2020], stripe: 0xe53412,
    calls: [{ t: 'fire', who: '🔥 상가 건물 1층에서 연기가 나요' }, { t: 'fire', who: '🔥 주택 부엌에서 불이 났어요' }, { t: 'fire', who: '🔥 쓰레기 더미에 불이 붙었어요' }, { t: 'fire', who: '🔥 주차된 차에서 연기가 나요' }] },
  police: { title: '경찰 출동 🚓', icon: '🚓', color: '#1f4fd1', tel: '112', lights: [0xff2020, 0x2050ff], stripe: 0x1f4fd1,
    calls: [{ t: 'carry', who: '🧒 길을 잃은 어린이가 울고 있어요', kid: true }, { t: 'cones', who: '🚧 교통사고! 차 두 대가 부딪혔어요' }, { t: 'carry', who: '👵 집을 못 찾으시는 할머니', kid: true }, { t: 'cones', who: '🚧 도로에 짐이 떨어졌어요' }] },
};
const fmtT = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

export class EmergencyMission {
  constructor(kind = 'ems') { this.kind = kind; this.K = KINDS[kind] || KINDS.ems; this.title = this.K.title; this.t = 0; this.done = false; this.goal = 3; this.calls = []; this.total = 0; this.state = 'idle'; }
  start(ctx) {
    this.ctx = ctx;
    this.mk = marker(0xff3b3b, 3); ctx.scene.add(this.mk);
    this.addLights();
    this.siren = true;
    this.next();
    ctx.toast(`${this.K.icon} 긴급 출동! 사이렌이 켜지면 앞차들이 길을 비켜줘요. 신고 장소(빨간 기둥)로 가세요`, 'info', 5000);
  }
  // 지붕 경광등 (빨강 · 파랑 번갈아) + 옆면 빨간 띠
  addLights() {
    const P = this.ctx.P, sp = P.spec, o = P.obj;
    const g = new THREE.Group();
    this.lr = new THREE.MeshBasicMaterial({ color: this.K.lights[0] }); this.lb = new THREE.MeshBasicMaterial({ color: this.K.lights[1] });
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.12, 0.34), new THREE.MeshStandardMaterial({ color: 0x222222 }));
    g.add(base);
    const a = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.16, 0.3), this.lr); a.position.set(0.33, 0.12, 0); g.add(a);
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.16, 0.3), this.lb); b.position.set(-0.33, 0.12, 0); g.add(b);
    g.position.set(0, (sp.hei || 1.9) + 0.08, (sp.len || 5) * 0.3);
    const stripeM = new THREE.MeshBasicMaterial({ color: this.K.stripe });
    for (const s of [1, -1]) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.22, (sp.len || 5) * 0.86), stripeM); st.position.set(s * ((sp.wid || 1.95) / 2 + 0.012), (sp.hei || 1.9) * 0.45, 0); o.group.add(st); (this.extra = this.extra || []).push(st); }
    if (this.kind === 'ems') {
      const cross = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: crossTex(), transparent: true }));
      cross.rotation.x = -Math.PI / 2; cross.position.set(0, (sp.hei || 1.9) + 0.02, -(sp.len || 5) * 0.15); o.group.add(cross); this.extra.push(cross);
    }
    o.group.add(g); this.bar = g;
  }
  next() {
    const ctx = this.ctx, sim = ctx.P.sim;
    const from = pickPlace(ctx, sim.x, sim.z, 450, 1400);
    if (!from) { this.retry = 4; return; }
    const call = this.K.calls[(this.calls.length + Math.floor(Math.random() * 2)) % this.K.calls.length];
    if (call.t !== 'carry') return this.nextSite(from, call);
    const hos = ctx.nav.places().filter((p) => p.cat === 'hospital').map((p) => ({ p, d: Math.hypot(p.x - from.x, p.z - from.z) })).filter((o) => o.d > 400).sort((a, b) => a.d - b.d);
    let to = null;
    for (const { p } of hos.slice(0, 6)) { const c = ctx.laneNear(p.x, p.z, 140); if (c) { to = { name: p.name, x: p.x, z: p.z, curb: c, icon: '🏥' }; break; } }
    if (!to) { const q = pickPlace(ctx, from.curb.x, from.curb.z, 600, 2000, [from.name]); if (q) to = { ...q, name: '응급의료센터 (' + q.name + ' 근처)', icon: '🏥' }; }
    if (!to) { this.retry = 4; return; }
    const dist = Math.hypot(from.curb.x - sim.x, from.curb.z - sim.z);
    this.job = { from, to, who: call.who, kid: !!call.kid, limit: Math.round(dist / 8 + 45), t: 0, type: 'carry' };
    if (call.kid) { to.icon = '🏠'; to.name = (call.who.includes('할머니') ? '할머니 댁' : '아이네 집') + ' (' + to.name + ' 근처)'; }
    const c = from.curb, rx = Math.cos(c.heading), rz = -Math.sin(c.heading);
    this.ped = buildPed(Math.random()); holdPed(this.ped, false);
    if (call.kid) this.ped.scale.setScalar(call.who.includes('어린이') ? 0.62 : 0.95);
    this.ped.position.set(c.x + rx * 3.4, groundY(c.x, c.z) + 0.25, c.z + rz * 3.4); this.ped.rotation.set(-Math.PI / 2, 0, c.heading);
    ctx.scene.add(this.ped);
    this.state = 'go'; this.stopT = 0;
    ctx.toast(`📞 ${this.K.tel} 신고: ${this.job.who} — <b>${from.name}</b>`, 'warn', 4500);
    ctx.say && ctx.say(`신고 접수. ${from.name}로 출동하세요`);
  }
  // 🔥 불 끄기 · 🚧 사고 현장 정리: 현장에 가서 일을 하면 끝 (태워 가는 사람 없음)
  nextSite(from, call) {
    const ctx = this.ctx, sim = ctx.P.sim, c = from.curb;
    const dist = Math.hypot(c.x - sim.x, c.z - sim.z);
    this.job = { from, to: null, who: call.who, type: call.t, limit: Math.round(dist / 8 + 45), t: 0, hp: 100 };
    const rx = Math.cos(c.heading), rz = -Math.sin(c.heading);
    if (call.t === 'fire') this.fire = makeFire(c.x + rx * 14, c.z + rz * 14, ctx.scene);
    else this.fire = makeCrash(c.x + rx * 1.2, c.z + rz * 1.2, c.heading, ctx.scene);
    this.state = 'go'; this.stopT = 0;
    ctx.toast(`📞 ${this.K.tel} 신고: ${call.who} — <b>${from.name}</b>`, 'warn', 4500);
    ctx.say && ctx.say(`신고 접수. ${from.name}로 출동하세요`);
  }
  workBtn(on) {
    let b = document.getElementById('em-work');
    if (!on) { if (b) b.remove(); return; }
    if (b) return;
    b = document.createElement('button'); b.id = 'em-work';
    b.innerHTML = this.job.type === 'fire' ? '💦 물 뿌리기<small>누르고 있기 · Space</small>' : '🚧 꼬깔 세우기<small>누르고 있기 · Space</small>';
    const set = (v) => (e) => { e.preventDefault(); this.holding = v; };
    b.onpointerdown = set(true); b.onpointerup = b.onpointerleave = b.onpointercancel = set(false);
    document.body.appendChild(b);
  }
  navTarget() {
    const J = this.job; if (!J || this.done) return null;
    if (this.state === 'go' || this.state === 'load' || this.state === 'work') return { key: 'ems-g' + this.calls.length, dest: { name: '신고 장소 · ' + J.from.name, x: J.from.curb.x, z: J.from.curb.z, link: J.from.curb.link, ls: J.from.curb.s, icon: '🚨' } };
    if (this.state === 'carry') return { key: 'ems-h' + this.calls.length, dest: { name: J.to.name, x: J.to.curb.x, z: J.to.curb.z, link: J.to.curb.link, ls: J.to.curb.s, icon: '🏥' } };
    return null;
  }
  onImpact(v) { if (this.state === 'carry' && v > 1.5) this.comfort.hit(v > 4 ? 25 : 12, '충돌', this.ctx); }
  update(dt, ctx) {
    this.t += dt;
    const sim = ctx.P.sim;
    // 사이렌 · 경광등
    const on = this.siren && !this.done && (this.state === 'go' || this.state === 'carry' || (this.state === 'work' && this.job && this.job.type === 'cones'));
    globalThis.__RK_SIREN = on ? { x: sim.x, z: sim.z, fx: Math.sin(sim.heading), fz: Math.cos(sim.heading) } : null;
    ctx.sirenOn = on;
    if (this.bar) { const f = Math.floor(this.t * 5) % 2; this.lr.color.setHex(on ? (f ? 0xff2020 : 0x330000) : 0x550000); this.lb.color.setHex(on ? (f ? 0x000833 : 0x2050ff) : 0x000a44); }
    this.sT = (this.sT || 0) - dt;
    const loud = on && this.state !== 'work';
    if (loud && this.sT <= 0 && ctx.audio.tone) {
      if (this.kind === 'police') { this.sT = 0.6; for (let q = 0; q < 6; q++) ctx.audio.tone(700 + q * 120, 0.1, 'sawtooth', 0.035, q * 0.1); } // 경찰: 위잉위잉 올라가는 소리
      else if (this.kind === 'fire') { this.sT = 1.6; ctx.audio.tone(520, 0.78, 'sawtooth', 0.04); ctx.audio.tone(820, 0.78, 'sawtooth', 0.04, 0.8); }
      else { this.sT = 1.0; ctx.audio.tone(650, 0.48, 'triangle', 0.05); ctx.audio.tone(900, 0.48, 'triangle', 0.05, 0.5); }
    }
    if (this.fire) animFire(this.fire, this.t, this.job ? this.job.hp / 100 : 0);
    if (this.done) return;
    if (this.retry !== undefined) { this.retry -= dt; if (this.retry <= 0) { this.retry = undefined; this.next(); } this.hud(0); return; }
    const J = this.job; if (!J) return;
    J.t += dt;
    const tgt = this.state === 'carry' ? J.to.curb : J.from.curb;
    this.mk.position.set(tgt.x, groundY(tgt.x, tgt.z), tgt.z); bob(this.mk, this.t);
    this.mk.visible = this.state !== 'work' && !(J.type !== 'carry' && Math.hypot(sim.x - tgt.x, sim.z - tgt.z) < 30); // 현장 가까이에선 기둥을 숨겨 불 · 사고가 잘 보이게
    const d = Math.hypot(sim.x - tgt.x, sim.z - tgt.z);
    const stopped = Math.abs(sim.kmh) < 2 && !ctx.P.onFoot;
    if (this.state === 'go' && J.type !== 'carry') {
      if (d < 22 && stopped) { this.stopT += dt; if (this.stopT > 0.5) { this.state = 'work'; this.arriveT = J.t; this.workBtn(true); ctx.toast(J.type === 'fire' ? '🚒 도착! <b>💦 물 뿌리기</b>를 꾹 누르고 있으면 불이 꺼져요' : '🚓 도착! <b>🚧 꼬깔 세우기</b>를 꾹 누르면 현장을 정리해요', 'info', 4000); } } else this.stopT = 0;
    } else if (this.state === 'work') {
      const hold = this.holding || ctx.key && ctx.key('Space');
      if (!stopped) { this.state = 'go'; this.workBtn(false); this.holding = false; ctx.toast('현장에 멈춰야 일을 할 수 있어요!', 'warn', 1500); }
      else if (hold) {
        J.hp = Math.max(0, J.hp - dt * (J.type === 'fire' ? 16 : 24));
        if (J.type === 'fire') sprayFx(this, ctx, sim, dt); else if (Math.random() < dt * 2) ctx.audio.tone && ctx.audio.tone(300, 0.05, 'square', 0.03);
        if (J.hp <= 0) this.arriveSite();
      } else if (this.spray) this.spray.visible = false;
    } else if (this.state === 'go') {
      if (d < 13 && stopped) { this.stopT += dt; if (this.stopT > 0.6) { this.state = 'load'; this.loadT = 0; this.arriveT = J.t; ctx.toast(J.kid ? '👮 경찰관이 손을 잡고 차에 태워요... 멈춰 있어요' : '🧑‍⚕️ 구급대원이 환자를 들것에 옮기고 있어요... 멈춰 있어요', 'info', 3000); } } else this.stopT = 0;
    } else if (this.state === 'load') {
      this.loadT += dt;
      if (Math.abs(sim.kmh) > 3) { this.state = 'go'; ctx.toast('아직 환자가 안 탔어요! 멈춰 주세요', 'warn', 1500); }
      else if (this.loadT > 3.5) { ctx.scene.remove(this.ped); this.ped = null; this.state = 'carry'; this.comfort = new Comfort(); this.carryT = 0; ctx.toast(J.kid ? `🏠 태웠어요! <b>${J.to.name}</b>까지 안전하게 데려다 드려요` : `🏥 환자를 태웠어요! <b>${J.to.name}</b>까지 조심히, 빠르게!`, 'good', 3500); ctx.say && ctx.say(`${J.to.name}로 갑니다`); }
    } else if (this.state === 'carry') {
      this.comfort.step(dt, sim, ctx);
      this.carryT += dt;
      if (d < 15 && stopped) { this.stopT += dt; if (this.stopT > 0.8) this.arrive(); } else this.stopT = 0;
    }
    this.hud(d);
  }
  arrive() {
    const ctx = this.ctx, J = this.job;
    const fast = this.arriveT <= J.limit;
    const care = this.comfort.v;
    const pay = 600000 + (fast ? 400000 : 0) + Math.round(care * 4000);
    ctx.addMoney(pay, `🏥 이송 완료 · ${fast ? '⚡ 빠른 출동' : '출동'} · 환자 안정도 ${Math.round(care)}`);
    ctx.audio.coin();
    ctx.toast(care > 75 ? '👨‍⚕️ "덕분에 무사해요. 고맙습니다!"' : '👨‍⚕️ "도착했어요... 운전이 좀 거칠었어요"', care > 75 ? 'good' : 'warn', 3500);
    this.calls.push({ to: J.to.name, t: this.arriveT, fast, care, pay });
    this.total += pay; this.job = null; this.state = 'idle';
    if (this.calls.length >= this.goal) return this.finish();
    this.retry = 2;
  }
  arriveSite() {
    const ctx = this.ctx, J = this.job;
    const fast = this.arriveT <= J.limit;
    const pay = 700000 + (fast ? 400000 : 0);
    ctx.addMoney(pay, J.type === 'fire' ? `🚒 불을 껐어요 · ${fast ? '⚡ 빠른 출동' : '출동'}` : `🚓 현장 정리 완료 · ${fast ? '⚡ 빠른 출동' : '출동'}`);
    ctx.audio.coin();
    ctx.toast(J.type === 'fire' ? '🧑‍🚒 "불이 다 꺼졌어요! 다친 사람 없어요. 수고했어요!"' : '👮 "정리 끝! 차들이 다시 잘 다녀요"', 'good', 3500);
    this.calls.push({ to: J.from.name, t: this.arriveT, fast, care: 100, pay });
    this.total += pay; this.job = null; this.state = 'idle'; this.holding = false;
    this.workBtn(false);
    if (this.fire) { disposeFx(this.fire, ctx.scene); this.fire = null; }
    if (this.spray) this.spray.visible = false;
    if (this.calls.length >= this.goal) return this.finish();
    this.retry = 2;
  }
  hud(d) {
    const J = this.job, ctx = this.ctx;
    let main = '<b>다음 신고를 기다리는 중...</b>', sub = '';
    if (J) {
      if (this.state === 'go') { const left = J.limit - J.t; main = `🚨 출동: <b>${J.from.name}</b> <span class="m-dist">${Math.round(d)}m</span>`; sub = `${J.who} · 골든타임 <b style="color:${left > 20 ? '#2ee06a' : '#ff6b5a'}">${fmtT(Math.max(0, left))}</b>`; }
      else if (this.state === 'work') { main = J.type === 'fire' ? `<b>💦 불 끄는 중... ${Math.round(100 - J.hp)}%</b>` : `<b>🚧 현장 정리 중... ${Math.round(100 - J.hp)}%</b>`; sub = '버튼(또는 Space)을 꾹 누르고 있어요'; }
      else if (this.state === 'load') main = '<b>🧑‍⚕️ 환자를 태우는 중...</b>';
      else if (this.state === 'carry') { main = `🏥 이송: <b>${J.to.name}</b> <span class="m-dist">${Math.round(d)}m</span>`; sub = `환자 안정도 <b>${Math.round(this.comfort.v)}</b> · 급정거 · 급회전 조심`; }
    }
    ctx.setMission(`<div class="m-route" style="background:${this.K.color}">${this.K.icon}</div><div class="m-body"><div class="m-title">${this.title} · ${this.calls.length}/${this.goal}건</div>
      <div class="m-main">${main}</div><div class="m-sub">${sub}</div><div class="m-stats">📣 사이렌 ${this.siren ? '켜짐 (앞차가 비켜요)' : '꺼짐'} · 오늘 ${won(this.total)}</div></div>`);
  }
  finish() {
    this.done = true;
    const fast = this.calls.filter((c) => c.fast).length, care = this.calls.reduce((a, c) => a + c.care, 0) / this.calls.length;
    this.ctx.summary({
      title: `${this.K.icon} 출동 완료!`, grade: fast === this.calls.length && care > 80 ? 'S' : fast >= 2 ? 'A' : 'B', mode: this.kind,
      rows: [['출동', this.calls.length + '건'], ['골든타임 안에 도착', `${fast}번`], ...(this.kind === 'fire' ? [] : [['평균 안정도', Math.round(care) + '']]), ['번 돈', won(this.total)]],
    });
  }
  minimap() { const t = this.navTarget(); return t ? { target: t.dest } : {}; }
  dispose(scene) {
    globalThis.__RK_SIREN = null;
    scene.remove(this.mk); if (this.ped) scene.remove(this.ped);
    this.workBtn(false); if (this.fire) disposeFx(this.fire, scene); if (this.spray && this.spray.parent) this.spray.parent.remove(this.spray);
    if (this.bar && this.bar.parent) this.bar.parent.remove(this.bar);
    for (const e of this.extra || []) if (e.parent) e.parent.remove(e);
  }
}
function crossTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#d81b1b'; g.fillRect(24, 6, 16, 52); g.fillRect(6, 24, 52, 16);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ---------- 불 · 연기 · 물줄기 · 사고 현장 ----------
let SOFT = null;
function softTex() {
  if (SOFT) return SOFT;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  SOFT = new THREE.CanvasTexture(c); return SOFT;
}
function makeFire(x, z, scene) {
  const g = new THREE.Group(); const y = groundY(x, z);
  g.position.set(x, y, z);
  const fl = [];
  for (let i = 0; i < 10; i++) {
    const h = 4 + Math.random() * 4;
    const m = new THREE.Mesh(new THREE.ConeGeometry(1.3 + Math.random() * 1.3, h, 8, 1, true), new THREE.MeshBasicMaterial({ color: [0xff5a10, 0xff9a20, 0xffd040][i % 3], transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.geometry.translate(0, h / 2, 0); m.position.set((Math.random() - 0.5) * 7, 0.2 + Math.random() * 2.5, (Math.random() - 0.5) * 7); g.add(m); fl.push(m);
  }
  const smoke = [];
  for (let i = 0; i < 14; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: 0x3a3a3a, transparent: true, opacity: 0.5, depthWrite: false }));
    s.userData.t = i / 14; g.add(s); smoke.push(s);
  }
  const light = new THREE.PointLight(0xff7a20, 80, 45); light.position.y = 3; g.add(light);
  scene.add(g);
  return { g, fl, smoke, light, kind: 'fire' };
}
function makeCrash(x, z, h, scene) {
  const g = new THREE.Group(); g.position.set(x, groundY(x, z), z); g.rotation.y = h;
  const car = (cx, cz, a, col) => { const b = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.4, 4.3), new THREE.MeshStandardMaterial({ color: col, roughness: 0.5 })); b.position.set(cx, 0.75, cz); b.rotation.y = a; g.add(b); };
  car(-1.2, 4, 0.5, 0x8a96a3); car(0.8, 7.5, -0.2, 0xb33a2e);
  const cones = [];
  for (let i = 0; i < 4; i++) {
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.7, 10), new THREE.MeshStandardMaterial({ color: 0xff6a00, emissive: 0x331100 }));
    c.position.set(2.2, 0.35, -1 + i * 3.2); c.visible = false; g.add(c); cones.push(c);
  }
  scene.add(g);
  return { g, cones, kind: 'crash' };
}
function animFire(F, t, k) {
  if (F.kind === 'crash') { const n = Math.ceil((1 - k) * F.cones.length); F.cones.forEach((c, i) => (c.visible = i < n)); return; }
  F.fl.forEach((m, i) => { const s = Math.max(0.02, k) * (0.8 + 0.3 * Math.sin(t * 9 + i * 1.7)); m.scale.set(s, s * (1 + 0.2 * Math.sin(t * 13 + i)), s); m.visible = k > 0.01; });
  F.light.intensity = 80 * k * (0.8 + 0.2 * Math.sin(t * 20));
  F.smoke.forEach((s) => {
    s.userData.t = (s.userData.t + 0.004) % 1; const u = s.userData.t;
    s.position.set(Math.sin(u * 7 + s.id) * 1.5, 2 + u * 16, Math.cos(u * 5 + s.id) * 1.5);
    const sc = 3 + u * 10; s.scale.set(sc, sc, 1);
    s.material.opacity = (1 - u) * (0.25 + 0.5 * k);
    s.material.color.setHex(k > 0.05 ? 0x3a3a3a : 0xdddddd); // 다 꺼지면 하얀 김
  });
}
function sprayFx(M, ctx, sim, dt) {
  if (!M.spray) {
    const g = new THREE.Group(); M.drops = [];
    for (let i = 0; i < 26; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: 0xbfe6ff, transparent: true, opacity: 0.8, depthWrite: false })); s.userData.t = i / 26; g.add(s); M.drops.push(s); }
    ctx.scene.add(g); M.spray = g;
  }
  M.spray.visible = true;
  const a = new THREE.Vector3(sim.x, (ctx.P.y || 0) + (ctx.P.spec.hei || 1.8) + 0.4, sim.z), b = M.fire.g.position.clone().add(new THREE.Vector3(0, 2, 0));
  for (const s of M.drops) {
    s.userData.t = (s.userData.t + dt * 1.6) % 1; const u = s.userData.t;
    s.position.lerpVectors(a, b, u); s.position.y += Math.sin(u * Math.PI) * 5;
    const sc = 0.5 + u * 1.4; s.scale.set(sc, sc, 1);
  }
  M.hissT = (M.hissT || 0) - dt;
  if (M.hissT <= 0 && ctx.audio.hiss) { M.hissT = 0.5; ctx.audio.hiss(0.5, 2500, 0.05); }
}
function disposeFx(F, scene) { scene.remove(F.g); F.g.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
