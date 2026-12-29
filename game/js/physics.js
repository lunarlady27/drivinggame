import { hasOpt } from './state.js';
import { ptPerf } from './data.js';
import { clamp, lerp } from './util.js';
import { queryColliders, blocked, obNearest, spill, groundY } from './world.js';
import { WARP, warpGrad } from './warp.js';

const G = 9.81;
const _cands = [];

// 플레이어 차량 주행 물리 (자전거 모델 + 미끄러짐)
export class VehicleSim {
  constructor(spec, own = {}) {
    this.spec = spec;
    const tune = own.tune || { engine: 0, brake: 0, handling: 0 };
    const opt = (id) => spec.type !== 'bus' && hasOpt(own, id);
    const perf = opt('perf') ? 1.08 : 1, bigWheel = opt('wheel19') ? 1.02 : 1;
    const ptm = spec.type !== 'bus' && spec.trims ? ptPerf(spec, own.trim || 0).mult : 1; // 고른 엔진의 힘
    const isBus = spec.type === 'bus';
    this.isBus = isBus;
    this.mass = spec.mass;
    this.len = spec.len; this.wid = spec.wid;
    this.wb = isBus ? spec.wb : spec.len * ({ hatch: 0.67, boxy: 0.7, cuv: 0.64, coupe: 0.6, suv: 0.6, suv_l: 0.6, mpv: 0.6, gwagon: 0.59, pickup: 0.62 }[spec.body] || 0.585);
    // 버스: 시원하게 달리도록 힘 · 최고속도를 높임 (시내버스도 최고 약 120km/h)
    this.power = (spec.mass * 385.8 / spec.acc) * 1.18 * (1 + 0.08 * tune.engine) * (isBus ? 1.35 : 1) * perf * ptm;
    this.vmax = ((isBus ? Math.min(Math.max(spec.vmax, 100) * 1.2, 130) : spec.vmax) / 3.6) * (1 + 0.03 * tune.engine) * Math.min(1.1, Math.pow(ptm, 0.2));
    this.roll = spec.mass * G * 0.012;
    // 공기 저항: 최고속도보다 15% 위에서 힘과 맞먹게 → 최고속도까지는 시원하게 올라가고, 최고속도에서 제한(거버너)이 잡아요
    const vEq0 = this.vmax * 1.15;
    this.drag = Math.max(0.15, (this.power / vEq0 - this.roll) / (vEq0 * vEq0));
    this.brakeDecel = (isBus ? 5.0 : 8.6) * (1 + 0.1 * tune.brake) * (perf > 1 ? 1.1 : 1);
    this.maxSteer = Math.asin(clamp(this.wb / (spec.turnR * (opt('rearwheel') ? 0.92 : 1)), 0.05, 0.95));
    this.steerRate = isBus ? 0.75 : 1.7;
    this.v0 = isBus ? 11 : 17;
    this.gripBase = (isBus ? 0.78 : 1.0) * (1 + 0.06 * tune.handling) * bigWheel * (opt('awd') ? 1.05 : 1);
    this.ev = !!spec.ev;
    this.gears = isBus ? 6 : 7;
    // 수동 변속 (뉴 슈퍼 에어로시티 고상급: 1~5단 + R) — 단마다 엔진이 최고 회전수에 닿는 속도(km/h)
    //  🛠️ 버스 만들기에서 고른 변속기가 있으면 그걸 따라요 (자동 · 수동 5단 · 수동 6단) — 전기 · 수소 버스는 기어가 없어요
    const gsel = !spec.ev && own && own.busCfg && own.busCfg.gear;
    this.manual = gsel === 'auto' ? 0 : gsel === 'm5' ? 5 : gsel === 'm6' ? 6 : spec.manual || 0;
    this.mTop = this.manual === 6 ? [0, 15, 26, 40, 56, 76, 100] : this.manual ? [0, 17, 30, 47, 66, 92] : null;
    this.mg = 0; this.shiftT = 0;
    this.redline = isBus ? 2600 : spec.hp > 400 ? 7200 : 6500;
    // ---- 구성(튜닝 설정): 최고속력 · 최대 브레이크 · 최대토크 · 니트로 · 터보 · 컷리미터 · 팝콘배기 · 변속/클러치 임계 값 ----
    const rs = (v, st) => Math.max(st, Math.round(v / st) * st);
    this.def = { vmax: rs(this.vmax * 3.6, 5), brake: rs(this.mass * this.brakeDecel, isBus ? 1000 : 500), torque: rs(this.power / (this.redline * 0.55 * Math.PI / 30), isBus ? 50 : 10) };
    const cf = own.cfg || null;
    this.cfg = { shiftAt: 0.9, clutchAt: 0.5, nitro: !!spec.thrust, turbo: false, limiter: false, popcorn: false, ...(cf || {}) };
    if (cf) {
      if (cf.torque > 0) this.power *= clamp(cf.torque / this.def.torque, 0.3, 4);
      if (cf.vmax > 0) {
        // 최고속도 설정 = 속도 제한 장치: 낮추면 거기서 딱 막고, 높이면 거기까지 갈 힘을 더 줘요
        const want = clamp(cf.vmax, 20, 400) / 3.6, need = (this.roll + this.drag * want * want * 1.32) * want;
        if (want > this.vmax) this.power = Math.max(this.power, need * 1.3);
        this.vmax = want; this.governed = true; if (this.mTop) { const k = Math.max(1, (this.vmax * 3.6) / this.mTop[this.mTop.length - 1]); this.mTop = this.mTop.map((v) => v * k); } } // 수동 변속 버스: 단마다 속도도 같이 늘려 최고속도까지 갈 수 있게
      if (cf.brake > 0) this.brakeDecel = clamp(cf.brake / this.mass, 2, 16);
      if (!this.governed) { const vE = this.vmax * 1.15; this.drag = Math.max(0.05, (this.power / vE - this.roll) / (vE * vE)); }
    }
    this.boost = 0; this.nitroTank = 1; this.nitroOn = false; this.cutT = 0; this.popT = 0; this.ag = 0; this.aShiftT = 0;
    this.fx = { cut: 0, pop: 0, bov: 0, shift: 0 };
    this.reset(0, 0, 0);
  }
  reset(x, z, heading) {
    this.x = x; this.z = z; this.heading = heading;
    this.vx = 0; this.vz = 0; this.vl = 0; this.vs = 0;
    this.steer = 0; this.yawRate = 0;
    this.gear = 'D'; this.gearN = 1; this.rpm = 800; this.mg = 0; this.shiftT = 0;
    this.pitch = 0; this.rollA = 0; this.accel = 0;
    this.reverseHold = 0; this.slip = 0; this.throttle = 0; this.brakeIn = 0;
    this.odo = 0; this.lastImpact = 0; this.level = 'surface';
  }
  hits(k) {
    if (k.off) return false;
    if (k.busOnly && !this.isBus) return false;
    if (k.y !== undefined && this.py !== undefined && Math.abs(k.y - this.py) > 3) return false; // 다른 높이의 고가 방호벽
    const lv = k.lvl || 'surface';
    return (lv === 'both' && this.level !== 'hwy') || lv === this.level;
  }
  // 수동 변속: d = +1 윗단 / -1 아랫단. 돌려줌: 'ok' | 'grind'(못 들어감) | 'none'
  shift(d, direct) {
    if (!this.manual) return 'none';
    const kmh = this.vl * 3.6;
    let n = direct !== undefined ? direct : this.mg + d;
    if (n === this.mg) return 'none';
    if (n > this.manual) return 'none';
    if (n < -1) return 'none';
    if (n === -1 && kmh > 3) return 'grind'; // 앞으로 가는 중엔 R 이 안 들어가요
    if (n >= 1 && kmh < -2) return 'grind';
    if (n >= 1 && this.mTop[n] < Math.abs(kmh) * 0.95) return 'grind'; // 너무 낮은 단 (엔진 과회전)
    this.mg = n; this.shiftT = 0.12;
    return 'ok';
  }
  get speed() { return Math.hypot(this.vx, this.vz); }
  get kmh() { return Math.abs(this.vl) * 3.6; }

  step(dt, inp, env) {
    const s = Math.sin(this.heading), c = Math.cos(this.heading);
    const fx = s, fz = c, rx = -c, rz = s;
    let vl = this.vx * fx + this.vz * fz;
    let vs = this.vx * rx + this.vz * rz;
    const grip = this.gripBase * env.grip;
    const thr = env.noFuel || inp.engineOff ? 0 : inp.throttle, brk = inp.brake;
    let drive = 0, brake = 0;

    const gm = inp.gearMode || 'auto';
    const man = this.manual && !inp.autoShift;
    if (this.manual && inp.autoShift) {
      // 자율주행 중엔 기사님 대신 알아서 변속 (자동화 수동)
      const kmhA = Math.abs(vl) * 3.6;
      if (this.mg <= 0 && thr > 0) this.mg = 1;
      while (this.mg >= 1 && this.mg < this.manual && kmhA > this.mTop[this.mg] * 0.8) this.mg++;
      while (this.mg > 1 && kmhA < this.mTop[this.mg - 1] * 0.45) this.mg--;
    }
    this.shiftT = Math.max(0, this.shiftT - dt);
    if (man) {
      // 수동: 기어가 들어가 있어야 차가 나가요 (N = 공회전) · 변속하는 동안(클러치)은 힘이 끊겨요
      this.gear = this.mg === -1 ? 'R' : 'D';
      if (brk > 0) brake = brk;
      const bite = this.cfg.clutchAt, cl = clamp(inp.clutch || 0, 0, 1);
      const eng = clamp((bite + 0.12 - cl) / 0.24, 0, 1); // 클러치 임계 값(물리는 지점) 앞뒤로 반클러치
      this.engage = eng;
      if (this.shiftT <= 0 && eng > 0.05 && !inp.engineOff) {
        // 1단 · 후진은 엑셀 안 밟아도 공회전 힘으로 살살 나가요 (디젤 버스)
        const creep = (this.mg === 1 || this.mg === -1) && Math.abs(vl) < 2 ? 0.1 : 0;
        if (this.mg >= 1) drive = Math.max(thr, creep) * eng;
        else if (this.mg === -1) { if (vl > 0.3) brake = Math.max(brake, thr); else drive = -Math.max(thr, creep) * eng; }
      }
      // 시동 꺼짐(엔진 스톨): 높은 단에서 클러치를 다 떼고 너무 느리면
      if (!inp.engineOff && eng > 0.8 && this.mg >= 2) {
        const rs = (Math.abs(vl) * 3.6 / this.mTop[this.mg]) * this.redline;
        if (rs < 330 && thr < 0.6) { this.stallT = (this.stallT || 0) + dt; if (this.stallT > 0.35) { this.stalled = true; this.stallT = 0; } } else this.stallT = 0;
      } else this.stallT = 0;
      this.reverseHold = 0;
    } else if (gm !== 'auto') {
      // 수동 기어 레버 (P·R·N·D)
      this.gear = gm === 'R' ? 'R' : 'D';
      if (gm === 'D') { drive = thr; if (brk > 0) brake = brk; }
      else if (gm === 'R') { if (thr > 0) { if (vl > 0.3) brake = thr; else drive = -thr; } if (brk > 0) brake = brk; }
      else { if (brk > 0) brake = brk; if (gm === 'P') brake = 1; }
      this.reverseHold = 0;
    } else if (this.gear === 'R' && inp.noRev) {
      // 진짜 페달(레이싱 휠): 브레이크는 브레이크만 — 저절로 후진하지 않아요 (후진은 기어로)
      if (brk > 0) brake = brk;
      if (thr > 0) { if (vl < -0.3) brake = Math.max(brake, thr); else { this.gear = 'D'; drive = thr; } }
      this.reverseHold = 0;
    } else if (this.gear === 'R') {
      if (thr > 0) { if (vl < -0.3) brake = thr; else { this.gear = 'D'; } }
      if (brk > 0) drive = -brk;
    } else {
      if (brk > 0) {
        if (vl > 0.4 || inp.noRev) brake = brk;
        else { this.reverseHold += dt; if (this.reverseHold > 0.35) this.gear = 'R'; else brake = brk; }
      } else this.reverseHold = 0;
      if (thr > 0 && this.gear !== 'R') { this.gear = 'D'; drive = thr; }
    }
    if (env.noFuel || inp.engineOff) drive = 0;

    let F = 0;
    const traction = this.mass * G * grip * 0.85;
    // 터보: 밟으면 부스트가 천천히 차오름 (터보 랙) · 발을 떼면 "피슉"
    const rf = this.rpm / this.redline;
    this.thrPk = Math.max(thr, (this.thrPk || 0) - dt * 1.2); this.rfPk = Math.max(rf, (this.rfPk || 0) - dt * 0.8);
    if (this.cfg.turbo) {
      const want = thr > 0.2 && rf > 0.3 ? thr : 0;
      if (this.boost > 0.6) this.bovArm = true;
      if (this.bovArm && thr < 0.15) { this.bovArm = false; this.fx.bov++; }
      this.boost = lerp(this.boost, want, want > this.boost ? Math.min(1, dt * 1.6) : Math.min(1, dt * 6));
    } else this.boost = 0;
    // 니트로: 누르는 동안 힘 · 최고속도 UP (통이 비면 끝, 안 쓰면 다시 차요)
    this.nitroOn = !!(this.cfg.nitro && inp.nitro && this.nitroTank > 0.01 && thr > 0.1 && drive > 0);
    if (this.nitroOn) this.nitroTank = Math.max(0, this.nitroTank - dt / 6); else this.nitroTank = Math.min(1, this.nitroTank + dt / 25);
    // 팝콘배기: 높은 회전에서 발을 떼면 "타닥타닥"
    if (this.cfg.popcorn && !this.ev && thr < 0.08 && this.thrPk > 0.4 && this.rfPk > 0.42 && this.popT <= 0 && !this.popDone) { this.popT = 0.9 + this.rfPk; this.popDone = true; }
    if (thr > 0.3) this.popDone = false;
    if (this.popT > 0) { this.popT -= dt; if (thr > 0.3) this.popT = 0; else if (Math.random() < dt * (6 + rf * 10)) this.fx.pop++; }
    this.lastThr = thr;
    const pm = (this.cfg.turbo ? 0.9 + 0.32 * this.boost : 1) * (this.nitroOn ? (this.spec.thrust ? 2.3 : 1.7) : 1) * (this.aShiftT > 0 ? 0.55 : 1);
    const vtop = this.vmax * (this.nitroOn ? (this.spec.thrust ? 1.15 : 1.12) : 1);
    if (drive > 0) {
      F = drive * Math.min(traction * (this.nitroOn ? (this.spec.thrust ? 1.6 : 1.15) : 1), this.power * pm / Math.max(Math.abs(vl), 2.2));
      if (vl >= vtop) F = 0; else if (vl > vtop - 1.2) F *= (vtop - vl) / 1.2; // 최고속도 가까이에서 부드럽게
      // 컷리미터: 레드존에 닿으면 연료를 끊었다 붙였다 (타타타탁)
      if (this.cfg.limiter && !this.ev && this.rpm >= this.redline * 0.975 && thr > 0.5) {
        this.cutT -= dt;
        if (this.cutT <= 0) { this.cutT = 0.075; this.cutOn = !this.cutOn; if (this.cutOn) this.fx.cut++; }
        if (this.cutOn) F = 0;
      } else this.cutOn = false;
      if (man && this.mg >= 1) {
        const top = this.mTop[this.mg] / 3.6, lo = this.mg >= 2 ? this.mTop[this.mg - 1] / 3.6 * 0.45 : 0;
        if (vl >= top) F = 0; // 회전 제한 (이 단에선 더 못 올라가요 → 윗단으로)
        else if (vl < lo) F *= clamp(0.18 + (vl / Math.max(lo, 0.1)) * 0.82, 0.18, 1); // 높은 단 저속: 힘이 없어요 (덜덜)
        F *= 1 + (this.manual - this.mg) * 0.06; // 낮은 단일수록 힘이 세요
      }
    } else if (drive < 0) {
      F = drive * Math.min(traction, this.mass * 3.2);
      if (vl < -(this.isBus ? 4 : 6)) F = 0;
    }
    let a = F / this.mass;
    const sgn = Math.sign(vl);
    a -= sgn * (this.roll + this.drag * vl * vl) / this.mass;
    if (drive === 0 && Math.abs(vl) > 0.1) a -= sgn * (this.isBus ? 0.6 : 0.35) * (this.ev ? 1.4 : 1) * (man ? (this.mg === 0 || this.shiftT > 0 ? 0.4 : 1 + (this.manual - Math.max(1, this.mg)) * 0.22) : 1); // 엔진/회생 제동 (수동은 낮은 단일수록 엔진 브레이크가 세요)
    // 리타더 (버스): 발을 떼면 단수만큼 엔진·변속기 쪽에서 감속 (브레이크 패드를 아껴요)
    if (inp.retarder && drive === 0 && Math.abs(vl) > 1) a -= sgn * inp.retarder * 0.38 * Math.min(1, Math.abs(vl) / 4);
    // ⛰️ 비탈 (실제 땅 높낮이): 오르막에선 힘이 들고 내리막에선 저절로 빨라져요. 거의 멈춘 차는 굴러가지 않게 잡아 줘요
    if (WARP.on) {
      const g2 = warpGrad(this.x, this.z, 4); this.slope = g2[0] * Math.sin(this.heading) + g2[1] * Math.cos(this.heading);
      if (Math.abs(vl) > 0.5) a -= G * this.slope * 0.8;
    } else if (this.level === 'surface') { // 언덕
      const q = groundY(this.x, this.z); this.slope = q > 0.4 ? (groundY(this.x + fx * 3, this.z + fz * 3) - groundY(this.x - fx * 3, this.z - fz * 3)) / 6 : 0;
      if (Math.abs(vl) > 0.5) a -= G * this.slope * 0.8;
    } else this.slope = 0;
    let decel = brake * this.brakeDecel * (globalThis.__brakeMul || 1) * Math.min(1, grip + 0.2); // 🛑 설정의 브레이크 세기
    if (inp.handbrake) decel += 5.5 * grip;
    if (decel > 0) {
      const dv = decel * dt;
      if (Math.abs(vl) <= dv && drive === 0) { vl = 0; a = 0; }
      else a -= sgn * decel;
    }
    const prevVl = vl;
    vl += a * dt;
    if (drive === 0 && prevVl !== 0 && Math.sign(vl) !== Math.sign(prevVl)) vl = 0;
    if (inp.handbrake && Math.abs(vl) < 0.5 && drive === 0) vl = 0;
    this.accel = lerp(this.accel, (vl - prevVl) / Math.max(dt, 1e-4), 0.2);

    // 조향
    const spd = Math.abs(vl);
    // 🛞 사람이 돌릴 때(inp.hand): 달리면서도 더 꺾이고, 끝까지 돌리면 앞바퀴가 더 돌아가요 (가운데 근처는 그대로 차분하게)
    const si = clamp(inp.steer, -1, 1), hv = inp.hand ? this.v0 * 1.35 : this.v0;
    const lim = this.maxSteer / (1 + (spd / hv) ** 2) * (inp.hand ? 1 + (this.isBus ? 0.3 : 0.4) * si * si : 1);
    const target = clamp(si * lim, -1.05, 1.05);
    const rate = (Math.abs(target) < Math.abs(this.steer) ? 1.6 : 1) * this.steerRate * (inp.hand ? 1.4 : 1);
    this.steer += clamp(target - this.steer, -rate * dt, rate * dt);
    let yaw = (vl * Math.tan(this.steer)) / this.wb;
    const tg = this.gripBase * (1 - (1 - env.grip) * 0.4); // 도는 힘은 비 · 눈에도 덜 줄어요 (핸들을 돌려도 앞으로 미끄러지지 않게)
    const maxLat = tg * G * (this.isBus ? 0.85 : 1.1);
    if (spd > 1) yaw = clamp(yaw, -maxLat / spd, maxLat / spd);
    if (inp.handbrake && spd > 3) yaw *= 1.45;
    this.yawRate = yaw;
    this.heading += yaw * dt;

    // 측면 미끄러짐 감쇠
    const lat = inp.handbrake ? 1.4 : 20 * tg;
    vs *= Math.exp(-lat * dt);
    this.slip = Math.abs(vs);
    this.vx = fx * vl + rx * vs;
    this.vz = fz * vl + rz * vs;
    this.vl = vl; this.vs = vs;

    const ox = this.x, oz = this.z;
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.odo += Math.hypot(this.x - ox, this.z - oz);

    // 기어 / rpm (표시용)
    if (this.ev) { this.gearN = 1; this.rpm = 0; }
    else if (this.manual) {
      const idle = 600, kmhN = spd * 3.6;
      let target;
      if (this.mg === 0 || this.shiftT > 0 || (this.engage ?? 1) < 0.15) target = idle + thr * (this.redline - idle) * 0.9; // 기어 빠짐 · 클러치 밟음: 밟으면 헛돌아요
      else {
        const g = Math.max(1, this.mg), rs = (kmhN / this.mTop[g]) * this.redline;
        target = Math.max(rs, kmhN < this.mTop[g] * 0.3 ? idle + thr * 900 : idle * 0.9); // 출발할 땐 반클러치
      }
      this.rpm = lerp(this.rpm, Math.min(this.redline * 1.03, target) - (this.cutOn ? this.redline * 0.07 : 0), this.mg === 0 ? 0.08 : 0.2);
      this.gearN = this.mg;
    } else {
      // 자동 변속: 기어 변속 임계 값(레드존의 몇 %에서 윗단으로)에 맞춰 단을 바꿔요
      const top = this.vmax / 1.02;
      const ratios = [0.16, 0.3, 0.45, 0.6, 0.75, 0.88, 1.0].slice(-this.gears);
      const n = ratios.length, frac = (i) => spd / (ratios[i] * top);
      const up = lerp(0.28, clamp(this.cfg.shiftAt, 0.5, 0.97), clamp(thr, 0, 1) ** 2);
      let g = clamp(this.ag | 0, 0, n - 1);
      this.aShiftT = Math.max(0, this.aShiftT - dt);
      if (g < n - 1 && thr > 0.05 && frac(g) > up) { g++; this.aShiftT = 0.22; this.fx.shift++; }
      else if (g > 0 && frac(g - 1) < up * 0.6) g--;
      if (spd < 0.5) g = 0;
      this.ag = g; this.gearN = g + 1;
      const idle = this.isBus ? 600 : 800;
      // 토크컨버터: 밟으면 차가 아직 느려도 엔진이 먼저 "부아앙" 하고 올라가요 (버스는 최고 회전의 절반 남짓까지) — 1단에서 가장 크고, 2단에서 절반, 그 위는 맞물려서 속도 따라
      // (전에는 출발할 때 회전수가 거의 공회전에 머물다 속도만큼만 올라가서, 악셀을 밟아도 엔진 소리가 밋밋했어요)
      const slip = clamp(thr, 0, 1) * (this.isBus ? 0.56 : 0.36) * (g === 0 ? 1 : g === 1 ? 0.5 : 0);
      const f = Math.max(clamp(frac(g), 0, 1.02), slip);
      let target = Math.max(idle, f * this.redline);
      if (this.cutOn) target -= this.redline * 0.06;
      this.rpm = lerp(this.rpm, target, this.aShiftT > 0.15 ? 0.3 : 0.15);
    }
    this.throttle = thr; this.brakeIn = Math.max(brk * (this.gear === 'R' ? 0 : 1), brake);

    // 자세 (가감속 피칭 / 코너 롤)
    const soft = this.isBus ? 1.6 : 1;
    this.pitch = lerp(this.pitch, clamp(-this.accel * 0.006 * soft, -0.05, 0.05), 0.1);
    this.rollA = lerp(this.rollA, clamp(yaw * vl * 0.006 * soft, -0.06, 0.06), 0.1);

    return this.collide(ox, oz);
  }

  // 원 여러 개로 차체를 근사해서 충돌 처리
  collide(ox, oz) {
    const s = Math.sin(this.heading), c = Math.cos(this.heading);
    const r = this.wid / 2;
    const n = Math.max(2, Math.round(this.len / this.wid));
    let impact = 0;
    for (let iter = 0; iter < 2; iter++) {
      for (let i = 0; i < n; i++) {
        const off = -this.len / 2 + r + ((this.len - 2 * r) * i) / (n - 1);
        const cx = this.x + s * off, cz = this.z + c * off;
        queryColliders(cx, cz, r + 1, _cands);
        for (const k of _cands) {
          if (!this.hits(k)) continue;
          if (k.low) continue; // 낮은 연석 · 화단: 막지 않고 바퀴가 올라감 (높이는 stepY)
          if (spill(k, cx, cz, r, this.level === 'hwy')) continue;
          this.hitK = k; // 마지막으로 살펴본 고정물 (사고 기록용)
          let nx, nz, d;
          if (k.t === 2) {
            const q = obNearest(k, cx, cz);
            if (q.inside) {
              // 안쪽: 가장 가까운 면으로 밀어냄
              const du = k.hz - Math.abs(q.u), dv = k.hx - Math.abs(q.v);
              if (du < dv) { nx = Math.sign(q.u || 1) * k.sn; nz = Math.sign(q.u || 1) * k.cs; d = -du; }
              else { nx = Math.sign(q.v || 1) * k.cs; nz = -Math.sign(q.v || 1) * k.sn; d = -dv; }
              const pen = r - d; this.x += nx * pen; this.z += nz * pen; impact = Math.max(impact, this.bounce(nx, nz));
              continue;
            }
            nx = cx - q.x; nz = cz - q.z; d = Math.hypot(nx, nz);
            if (d === 0) continue;
          } else if (k.t === 0) {
            const px = clamp(cx, k.x0, k.x1), pz = clamp(cz, k.z0, k.z1);
            nx = cx - px; nz = cz - pz; d = Math.hypot(nx, nz);
            if (d === 0) { // 중심이 박스 안
              const dl = cx - k.x0, dr = k.x1 - cx, db = cz - k.z0, dt2 = k.z1 - cz;
              const m = Math.min(dl, dr, db, dt2);
              if (m === dl) { nx = -1; nz = 0; d = -dl; } else if (m === dr) { nx = 1; nz = 0; d = -dr; } else if (m === db) { nx = 0; nz = -1; d = -db; } else { nx = 0; nz = 1; d = -dt2; }
              const pen = r - d; this.x += nx * pen; this.z += nz * pen; impact = Math.max(impact, this.bounce(nx, nz));
              continue;
            }
          } else {
            nx = cx - k.x; nz = cz - k.z; d = Math.hypot(nx, nz);
            if (d === 0) { nx = 1; nz = 0; d = 1e-3; }
            d -= k.r;
            const dd = Math.hypot(nx, nz); nx /= dd; nz /= dd;
            if (d < r) { const pen = r - d; this.x += nx * pen; this.z += nz * pen; impact = Math.max(impact, this.bounce(nx, nz)); }
            continue;
          }
          if (d < r) { nx /= d; nz /= d; const pen = r - d; this.x += nx * pen; this.z += nz * pen; impact = Math.max(impact, this.bounce(nx, nz)); }
        }
      }
    }
    // 지형/강/바다
    for (let i = 0; i < n; i++) {
      const off = -this.len / 2 + r + ((this.len - 2 * r) * i) / (n - 1);
      if (this.level === 'surface' && blocked(this.x + s * off, this.z + c * off)) {
        const sp = this.speed;
        this.x = ox; this.z = oz;
        this.vx *= -0.2; this.vz *= -0.2;
        impact = Math.max(impact, sp);
        break;
      }
    }
    return impact;
  }
  bounce(nx, nz) {
    this.lastHit = this.hitK;
    const vn = this.vx * nx + this.vz * nz;
    if (vn < 0) {
      this.vx -= nx * vn * 1.25; this.vz -= nz * vn * 1.25;
      this.vx *= 0.85; this.vz *= 0.85;
      return -vn;
    }
    return 0;
  }
  // 다른 차와의 충돌 (상대는 움직이지 않는다고 가정)
  // 둥근 물체와 겹치는지만 (밀지 않음)
  touches(px, pz, pr) {
    const s = Math.sin(this.heading), c = Math.cos(this.heading), r = this.wid / 2, n = Math.max(2, Math.round(this.len / this.wid));
    for (let i = 0; i < n; i++) { const off = -this.len / 2 + r + ((this.len - 2 * r) * i) / (n - 1); if (Math.hypot(this.x + s * off - px, this.z + c * off - pz) < r + pr) return true; }
    return false;
  }
  // 원과 닿은 곳 하나 (가장 깊은 곳). n: 상대 → 나, 내 쪽 그 자리의 속도 vn: 상대에게 다가가는 빠르기
  contact(px, pz, pr) {
    const s = Math.sin(this.heading), c = Math.cos(this.heading), r = this.wid / 2, n = Math.max(2, Math.round(this.len / this.wid)); let b = null;
    for (let i = 0; i < n; i++) {
      const off = -this.len / 2 + r + ((this.len - 2 * r) * i) / (n - 1), nx = this.x + s * off - px, nz = this.z + c * off - pz, d = Math.hypot(nx, nz), pen = r + pr - d;
      if (pen > 0 && d > 1e-4 && (!b || pen > b.pen)) b = { pen, nx: nx / d, nz: nz / d, off };
    }
    if (b) { const w = this.yawRate || 0; b.vn = -((this.vx + c * w * b.off) * b.nx + (this.vz - s * w * b.off) * b.nz); }
    return b;
  }
  pushFrom(px, pz, pr) {
    const s = Math.sin(this.heading), c = Math.cos(this.heading);
    const r = this.wid / 2;
    const n = Math.max(2, Math.round(this.len / this.wid));
    let impact = 0;
    for (let i = 0; i < n; i++) {
      const off = -this.len / 2 + r + ((this.len - 2 * r) * i) / (n - 1);
      const cx = this.x + s * off, cz = this.z + c * off;
      let nx = cx - px, nz = cz - pz;
      const d = Math.hypot(nx, nz);
      if (d < r + pr && d > 1e-4) {
        nx /= d; nz /= d;
        const pen = r + pr - d;
        this.x += nx * pen; this.z += nz * pen;
        impact = Math.max(impact, this.bounce(nx, nz));
      }
    }
    return impact;
  }
}
