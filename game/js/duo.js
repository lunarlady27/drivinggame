// 👨‍👦 둘이서 달리기: 패드 한 대 화면을 왼쪽(1P) · 오른쪽(2P)으로 나눠서, 깃발에 먼저 도착하면 1점
import * as THREE from 'three';
import { BY_ID } from './data.js';
import { VehicleSim } from './physics.js';
import { buildVehicle } from './models.js';
import { levelAt, groundY } from './world.js';
import { clamp, angDiff } from './util.js';

const GOAL = 5; // 5점 먼저

export class DuoMission {
  constructor() { this.title = '둘이서 달리기'; this.t = 0; this.done = false; this.score = [0, 0]; this.keys = {}; this.touch = {}; this.st = { steer: 0, thr: 0, brk: 0 }; }
  start(ctx) {
    this.ctx = ctx;
    const P = ctx.P, sim = P.sim;
    // 2P 차: 내 다른 차가 있으면 그 차, 없으면 노란 경차
    const other = ctx.save.owned.find((o) => o !== P.own && BY_ID[o.id] && BY_ID[o.id].type === 'car');
    const id = other ? other.id : 'hb_casper';
    this.spec = BY_ID[id] || BY_ID.hb_adel;
    this.own2 = { id: this.spec.id, color: other ? other.color : '#f2c418', tune: { engine: 0, brake: 0, handling: 0 }, fuel: 100, trim: 0, opts: [] };
    this.obj = buildVehicle(this.spec, { color: this.own2.color, plate: '2P' });
    ctx.scene.add(this.obj.group);
    this.sim = new VehicleSim(this.spec, this.own2);
    const rx = Math.cos(sim.heading), rz = -Math.sin(sim.heading);
    this.sim.reset(sim.x + rx * 3.4, sim.z + rz * 3.4, sim.heading);
    this.y = 0; this.cam = new THREE.PerspectiveCamera(60, 1, 0.3, 4000);
    this.cam.position.set(this.sim.x, 5, this.sim.z - 8);
    // 2P 이름표
    const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d');
    g.fillStyle = '#f2c418'; g.beginPath(); g.roundRect(4, 4, 120, 56, 14); g.fill(); g.fillStyle = '#222'; g.font = '900 40px sans-serif'; g.textAlign = 'center'; g.fillText('2P', 64, 46);
    this.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false })); this.tag.scale.set(1.6, 0.8, 1); ctx.scene.add(this.tag);
    // 깃발
    this.flag = makeFlag(); ctx.scene.add(this.flag);
    this.ui();
    document.body.classList.add('duo');
    this.onKey = (e) => { if (e.code.startsWith('Arrow')) { this.keys[e.code] = e.type === 'keydown'; e.preventDefault(); e.stopImmediatePropagation(); } };
    addEventListener('keydown', this.onKey, true); addEventListener('keyup', this.onKey, true);
    this.nextGoal();
    ctx.toast('👨‍👦 둘이서 달리기! 왼쪽 화면 1P (WASD · 왼쪽 버튼), 오른쪽 화면 2P (방향키 · 오른쪽 버튼). 🏁 깃발에 먼저 가면 1점!', 'info', 6000);
  }
  ui() {
    const d = document.createElement('div'); d.id = 'duo';
    const pad = (p) => `<div class="dpad p${p}"><div class="dsteer"><button data-p="${p}" data-k="L">◀</button><button data-p="${p}" data-k="R">▶</button></div><div class="dped"><button data-p="${p}" data-k="B" class="brk">브레이크</button><button data-p="${p}" data-k="G" class="gas">가속</button></div></div>`;
    d.innerHTML = `<div class="duo-line"></div><div class="duo-score"><b class="s1">1P 0</b><span>🏁 ${GOAL}점 먼저!</span><b class="s2">0 2P</b></div>
      <div class="duo-hud h1"><b class="kmh">0</b><small>km/h</small><i class="arr">⬆</i><em class="dist"></em></div>
      <div class="duo-hud h2"><b class="kmh">0</b><small>km/h</small><i class="arr">⬆</i><em class="dist"></em></div>${pad(1)}${pad(2)}`;
    document.body.appendChild(d); this.el = d;
    const map1 = { L: 'KeyA', R: 'KeyD', G: 'KeyW', B: 'KeyS' };
    d.querySelectorAll('[data-k]').forEach((b) => {
      const set = (v) => (e) => {
        e.preventDefault();
        if (b.dataset.p === '1') this.ctx.setTouch(map1[b.dataset.k], v); else this.touch[b.dataset.k] = v;
        b.classList.toggle('on', v);
      };
      b.onpointerdown = set(true); b.onpointerup = b.onpointerleave = b.onpointercancel = set(false);
    });
  }
  nextGoal() {
    const ctx = this.ctx, a = ctx.P.sim, b = this.sim;
    const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
    let best = null;
    for (let k = 0; k < 30 && !best; k++) {
      const ang = Math.random() * Math.PI * 2, r = 350 + Math.random() * 450;
      const c = ctx.laneNear(mx + Math.sin(ang) * r, mz + Math.cos(ang) * r, 120);
      if (c && Math.abs(Math.hypot(c.x - a.x, c.z - a.z) - Math.hypot(c.x - b.x, c.z - b.z)) < 220) best = c; // 둘 다 비슷한 거리
    }
    if (!best) best = ctx.laneNear(mx + 300, mz, 400) || { x: mx + 300, z: mz };
    this.goal = { x: best.x, z: best.z };
    this.flag.position.set(best.x, groundY(best.x, best.z), best.z);
    this.ctx.streamAt(best.x, best.z);
  }
  update(dt, ctx) {
    this.t += dt;
    const P = ctx.P, s1 = P.sim, s2 = this.sim;
    // 2P 조작
    const k = this.keys, tch = this.touch;
    const L = k.ArrowLeft || tch.L, R = k.ArrowRight || tch.R, Gs = k.ArrowUp || tch.G, B = k.ArrowDown || tch.B;
    const st = this.st, tgt = (L ? 1 : 0) - (R ? 1 : 0);
    st.steer += clamp(tgt - st.steer, -3.2 * dt, 3.2 * dt);
    if (!tgt && s2.vl > 3) st.steer *= 1 - Math.min(1, dt * 2);
    st.thr = Gs ? Math.min(1, st.thr + dt * 3) : 0; st.brk = B ? 1 : 0;
    const n = Math.ceil(dt / 0.0125);
    for (let i = 0; i < n; i++) s2.step(dt / n, { throttle: st.thr, brake: st.brk, steer: st.steer, handbrake: false, gearMode: 'auto', engineOff: false, autoShift: true, clutch: 0, retarder: 0 }, { grip: ctx.grip, noFuel: false });
    // 차끼리 · 다른 차들과 부딪힘
    for (const a of ctx.traffic.cars) {
      if (!a.active || Math.hypot(a.x - s2.x, a.z - s2.z) > (a.len + this.spec.len) / 2 + 3) continue;
      const kk = Math.max(2, Math.round(a.len / a.wid));
      for (let i = 0; i < kk; i++) { const off = -a.len / 2 + a.wid / 2 + ((a.len - a.wid) * i) / (kk - 1); if (s2.pushFrom(a.x + a.fx * off, a.z + a.fz * off, a.wid / 2) > 0) a.v = 0; }
    }
    if (Math.hypot(s1.x - s2.x, s1.z - s2.z) < 8) {
      for (const [A, Bs, len] of [[s1, s2, this.spec.len], [s2, s1, P.len]]) {
        const fx = Math.sin(Bs.heading), fz = Math.cos(Bs.heading);
        for (const off of [-len / 3, 0, len / 3]) A.pushFrom(Bs.x + fx * off, Bs.z + fz * off, 0.9);
      }
    }
    // 2P 모델
    const o = this.obj, lv = levelAt(s2.x, s2.z, s2.level || 'surface');
    s2.level = lv.level;
    this.y += (lv.y - this.y) * Math.min(1, dt * 8);
    o.group.position.set(s2.x, this.y, s2.z); o.group.rotation.y = s2.heading;
    o.body.rotation.x = s2.pitch; o.body.rotation.z = s2.rollA;
    for (const w of o.wheels) { w.spin.rotation.x += (s2.vl / w.r) * dt; if (w.front) w.pivot.rotation.y = s2.steer; }
    if (o.lights) o.lights.tail.emissiveIntensity = st.brk ? 2.5 : 0.3;
    this.tag.position.set(s2.x, this.y + (this.spec.hei || 1.5) + 1.2, s2.z);
    if (Math.floor(this.t * 2) !== Math.floor((this.t - dt) * 2)) ctx.streamAt(s2.x, s2.z);
    // 2P 카메라 (뒤에서 따라가기)
    const fx = Math.sin(s2.heading), fz = Math.cos(s2.heading);
    const want = new THREE.Vector3(s2.x - fx * 8.5, this.y + 3.4, s2.z - fz * 8.5);
    this.cam.position.lerp(want, Math.min(1, dt * 6));
    this.cam.lookAt(s2.x + fx * 4, this.y + 1.2, s2.z + fz * 4);
    // 깃발 · 점수
    this.flag.rotation.y += dt * 1.5;
    if (!this.done && this.goal) {
      const d1 = Math.hypot(s1.x - this.goal.x, s1.z - this.goal.z), d2 = Math.hypot(s2.x - this.goal.x, s2.z - this.goal.z);
      const win = d1 < 14 ? 0 : d2 < 14 ? 1 : -1;
      if (win >= 0) {
        this.score[win]++;
        ctx.audio.coin && ctx.audio.coin();
        ctx.toast(`🏁 <b>${win + 1}P</b> 도착! ${this.score[0]} : ${this.score[1]}`, 'good', 2500);
        if (this.score[win] >= GOAL) return this.finish(win);
        this.nextGoal();
      }
      this.hud(0, s1, d1); this.hud(1, s2, d2);
    }
  }
  hud(i, s, d) {
    const h = this.el.querySelector('.h' + (i + 1));
    h.querySelector('.kmh').textContent = Math.round(Math.abs(s.kmh));
    const a = angDiff(s.heading, Math.atan2(this.goal.x - s.x, this.goal.z - s.z));
    h.querySelector('.arr').style.transform = `rotate(${(-a * 180) / Math.PI}deg)`;
    h.querySelector('.dist').textContent = Math.round(d) + 'm';
    this.el.querySelector('.s1').textContent = '1P ' + this.score[0];
    this.el.querySelector('.s2').textContent = this.score[1] + ' 2P';
  }
  finish(win) {
    this.done = true;
    this.ctx.summary({ title: `🏆 ${win + 1}P 승리!`, grade: '', mode: 'duo', rows: [['점수', `1P ${this.score[0]} : ${this.score[1]} 2P`], ['달린 시간', Math.round(this.t) + '초']] });
  }
  minimap() { return this.goal ? { target: this.goal } : {}; }
  dispose(scene) {
    document.body.classList.remove('duo');
    removeEventListener('keydown', this.onKey, true); removeEventListener('keyup', this.onKey, true);
    if (this.el) this.el.remove();
    for (const k of ['KeyA', 'KeyD', 'KeyW', 'KeyS']) this.ctx.setTouch(k, false);
    scene.remove(this.obj.group); scene.remove(this.tag); scene.remove(this.flag);
  }
}
function makeFlag() {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 9, 8), new THREE.MeshStandardMaterial({ color: 0xdddddd }));
  pole.position.y = 4.5; g.add(pole);
  const c = document.createElement('canvas'); c.width = 64; c.height = 64; const x = c.getContext('2d');
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#111' : '#fff'; x.fillRect(i * 16, j * 16, 16, 16); }
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), side: THREE.DoubleSide }));
  cloth.position.set(1.6, 7.8, 0); g.add(cloth);
  const ring = new THREE.Mesh(new THREE.RingGeometry(10, 12, 40), new THREE.MeshBasicMaterial({ color: 0xffd400, transparent: true, opacity: 0.7, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.3; g.add(ring);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 60, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd400, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }));
  beam.position.y = 30; g.add(beam);
  return g;
}
