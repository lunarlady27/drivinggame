// 실제 엔진처럼: 실린더마다 폭발(펄스) → 배기관·차체 울림(공진) → 소음기(저역통과)
//  디젤: 날카로운 폭발 + "딱딱딱" 연소 노크(달그락) + 터보 휘파람, 공회전이 거칠게 출렁
//  CNG : 불꽃 점화라 폭발이 부드럽고 노크가 없음 → "우우웅" 매끈한 울림 + 흡기 "쉬이~"
// 오디오 스레드(AudioWorklet)에서 돌고, 안 되면 ScriptProcessor 로 같은 코드를 씀
export const ENGINE_PROFILES = {
  diesel_bus: { cyl: 6, fe: 62, q1: 2.2, f2: 310, q2: 1.4, m1: 1, m2: 1.1, md: 0.35, pw: 0.8, nz: 0.42, knock: 0.9, kf: 2100, kg: 1.7, rough: 0.16, lp: 950, lpT: 2200, lpR: 0.3, turbo: 0.6, tb: 3800, intake: 0.25, inf: 900, pops: 0, gain: 0.72, nd: 1.6, pre: 0.874 },
  cng: { cyl: 6, fe: 95, q1: 1.6, f2: 250, q2: 0.9, m1: 1.2, m2: 1.2, md: 2.6, pw: 1.1, nz: 0.85, knock: 0, kf: 2000, kg: 0, rough: 0.07, lp: 2100, lpT: 2600, lpR: 0.4, turbo: 0.5, tb: 5200, intake: 1.6, inf: 1300, pops: 0, gain: 0.6, nd: 3.5, pre: 0.452 },
  diesel: { cyl: 4, fe: 105, q1: 2, f2: 380, q2: 1.5, m1: 1, m2: 1, md: 0.3, pw: 0.65, nz: 0.5, knock: 0.8, kf: 2900, kg: 1.5, rough: 0.1, lp: 1000, lpT: 2400, lpR: 0.3, turbo: 0.35, tb: 5000, intake: 0.25, inf: 1100, pops: 0, gain: 0.82, nd: 1.5, pre: 0.921 },
  i4: { cyl: 4, fe: 135, q1: 2.6, f2: 420, q2: 2, m1: 1, m2: 0.9, md: 0.12, pw: 1.6, nz: 0.2, knock: 0, kf: 2000, kg: 0, rough: 0.04, lp: 1000, lpT: 3000, lpR: 0.35, turbo: 0, tb: 5000, intake: 0.4, inf: 1500, pops: 0, gain: 1, nd: 2.5, pre: 0.597 },
  sport: { cyl: 4, fe: 150, q1: 3.2, f2: 480, q2: 2.2, m1: 1, m2: 1, md: 0.2, pw: 1.3, nz: 0.3, knock: 0, kf: 2000, kg: 0, rough: 0.06, lp: 1200, lpT: 4200, lpR: 0.45, turbo: 0.4, tb: 6000, intake: 0.5, inf: 1800, pops: 0.03, gain: 1, nd: 2, pre: 0.383 },
  v8: { cyl: 8, fe: 92, q1: 2.6, f2: 300, q2: 1.8, m1: 1, m2: 1, md: 0.2, pw: 1.5, nz: 0.3, knock: 0, kf: 2000, kg: 0, rough: 0.12, lp: 900, lpT: 2800, lpR: 0.3, turbo: 0, tb: 5000, intake: 0.35, inf: 1200, pops: 0.02, gain: 1, nd: 2, uneven: 1, pre: 0.508 },
  hybrid_ice: { cyl: 4, fe: 150, q1: 2.4, f2: 420, q2: 2, m1: 1, m2: 0.7, md: 0.06, pw: 2.4, nz: 0.12, knock: 0, kf: 2000, kg: 0, rough: 0.03, lp: 800, lpT: 1800, lpR: 0.25, turbo: 0, tb: 5000, intake: 0.35, inf: 1400, pops: 0, gain: 1, nd: 3, pre: 0.519 },
};
// pre: 세게 밟았을 때 크기가 비슷해지도록 오프라인으로 맞춘 값
// (태블릿 · 휴대폰 스피커는 300Hz 아래가 거의 안 나요. 전에는 CNG 소리가 600Hz 아래에만 있어 작은 스피커에선 먹먹한 웅웅거림만 남고, 디젤은 2kHz 쪽 '딱딱' 노크가 유난히 크게 들렸어요.
//  → CNG 는 300~1200Hz 에 몸통 울림과 흡기 '쏴아'를 더하고, 디젤은 노크와 전체 크기를 줄였어요)
// (그 뒤: 430Hz 울림을 세게 넣었더니 300~600Hz 만 불룩해 '앵앵' 콧소리가 났어요 → 울림을 250Hz 로 내리고 넓게, 폭발음 자체와 연소 잡음을 키워서
//  낮은 음부터 2kHz 까지 고르게 줄어드는 '부우웅' 으로. 실린더마다 세기도 조금씩 다르게 해 밋밋한 '삐—' 느낌을 줄였어요)

export class EngineCore {
  constructor(sr) {
    this.sr = sr; this.ph = 0; this.lastK = -1; this.t = 1e9; this.pa = 0; this.ke = 0; this.ne = 0; this.pop = 0;
    this.rpm = 700; this.load = 0; this.boost = 0; this.vol = 0; this.tph = 0; this.seed = 22222;
    this.tg = { rpm: 700, load: 0, on: 0, rear: 0, level: 1 };
    const F = () => ({ b0: 0, b1: 0, b2: 0, a1: 0, a2: 0, x1: 0, x2: 0, y1: 0, y2: 0 });
    this.r1 = F(); this.r2 = F(); this.lpA = F(); this.lpB = F(); this.kf = F(); this.inF = F(); this.tbF = F();
    this.amps = new Float32Array(16).fill(1);
    this.P = null; this.norm = 1;
  }
  rnd() { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 4294967296; }
  bp(o, f, q) {
    const w = 2 * Math.PI * Math.min(f, this.sr * 0.45) / this.sr, al = Math.sin(w) / (2 * q), a0 = 1 + al;
    o.b0 = al / a0; o.b1 = 0; o.b2 = -al / a0; o.a1 = -2 * Math.cos(w) / a0; o.a2 = (1 - al) / a0;
  }
  lp(o, f, q) {
    const w = 2 * Math.PI * Math.min(f, this.sr * 0.45) / this.sr, al = Math.sin(w) / (2 * q), c = Math.cos(w), a0 = 1 + al;
    o.b0 = (1 - c) / 2 / a0; o.b1 = (1 - c) / a0; o.b2 = (1 - c) / 2 / a0; o.a1 = -2 * c / a0; o.a2 = (1 - al) / a0;
  }
  set(m) {
    if (m.prof && (!this.P || m.prof !== this.profName)) {
      this.profName = m.prof; this.P = m.P; this.norm = m.norm || 1;
      // 실린더마다 폭발 세기가 조금씩 다름 (디젤일수록 들쭉날쭉) · V8 은 좌우 뱅크가 엇갈려 "두둥두둥"
      const P = this.P;
      for (let i = 0; i < 16; i++) this.amps[i] = (P.amp ? P.amp[i % P.amp.length] : 1) + (this.rnd() - 0.5) * P.rough * 2.2 + (P.uneven ? (i % 2 ? -0.28 : 0.22) * (i % 4 < 2 ? 1 : 0.6) : 0); // amp: 실린더마다 정해진 세기 (5기통 · 수평대향의 엇박자)
    }
    for (const k of ['rpm', 'load', 'on', 'rear', 'level']) if (m[k] !== undefined) this.tg[k] = m[k];
  }
  render(out, n) {
    const P = this.P; if (!P) { out.fill(0, 0, n); return; }
    const sr = this.sr, tg = this.tg;
    // 블록마다 값 부드럽게
    this.rpm += (tg.rpm - this.rpm) * 0.12;
    const prevLoad = this.load; this.load += (tg.load - this.load) * 0.1;
    const wantB = this.load * Math.min(1, this.rpm / 1700);
    this.boost += (wantB - this.boost) * (wantB > this.boost ? 0.012 : 0.03);
    const tv = tg.on ? tg.level : 0; this.vol += (tv - this.vol) * 0.05;
    if (this.vol < 1e-4 && !tg.on) { out.fill(0, 0, n); return; }
    const rpm = Math.max(200, this.rpm), load = this.load, cyl = P.cyl;
    this.bp(this.r1, P.fe * (1 + load * 0.06) + rpm * 0.004, P.q1);
    this.bp(this.r2, P.f2 + rpm * 0.02, P.q2);
    const cut = (P.lp + load * P.lpT + rpm * P.lpR) * (tg.rear ? 0.62 : 1);
    this.lp(this.lpA, cut, 0.6); this.lp(this.lpB, cut * 1.6, 0.7);
    this.bp(this.kf, P.kf, 1.1);
    this.bp(this.inF, P.inf + rpm * 0.35, 0.9);
    const tf = P.tb * (0.35 + this.boost * 0.8) + rpm * 0.6; this.bp(this.tbF, tf, 18);
    const W = Math.max(2, P.pw * sr / 1000), nDec = Math.exp(-1 / (sr * P.nd / 1000)), kDec = Math.exp(-1 / (sr * 0.0022));
    const cf = rpm / 120 / sr, rough = P.rough * (rpm < 900 ? 1.6 : 1) * (1 - load * 0.4);
    const kAmt = P.knock * (1 - 0.35 * load) * (rpm < 1000 ? 1.25 : 1);
    const popOK = P.pops && load < 0.06 && prevLoad < 0.15 && rpm > 2300;
    const inAmt = P.intake * (0.12 + load * 0.9) * 0.03, tbAmt = P.turbo * this.boost * this.boost * 0.05;
    const r1 = this.r1, r2 = this.r2, A = this.lpA, B = this.lpB, K = this.kf, I = this.inF, T = this.tbF;
    const g = this.vol * this.norm * P.gain;
    for (let i = 0; i < n; i++) {
      this.ph += cf; if (this.ph >= 1) this.ph -= 1;
      const k = (this.ph * cyl) | 0;
      if (k !== this.lastK) {
        this.lastK = k;
        let a = this.amps[k] * (0.45 + 0.6 * load) * (1 + (this.rnd() - 0.5) * 2 * rough);
        if (popOK && this.rnd() < P.pops) a *= 3.2;
        this.pa = a; this.t = 0; this.ke = kAmt * a; this.ne = a;
        this.ph += (this.rnd() - 0.5) * rough * 0.06 / cyl; // 폭발 간격도 살짝 들쭉날쭉
      }
      let x = 0;
      if (this.t < W) x = this.pa * Math.sin(Math.PI * this.t / W);
      this.t++;
      const nz = this.rnd() * 2 - 1, nz2 = this.rnd() * 2 - 1;
      this.ne *= nDec; x += nz * this.ne * P.nz;
      this.ke *= kDec;
      // 배기 공명 1·2
      let y1 = r1.b0 * x + r1.b2 * r1.x2 - r1.a1 * r1.y1 - r1.a2 * r1.y2; r1.x2 = r1.x1; r1.x1 = x; r1.y2 = r1.y1; r1.y1 = y1;
      let y2 = r2.b0 * x + r2.b2 * r2.x2 - r2.a1 * r2.y1 - r2.a2 * r2.y2; r2.x2 = r2.x1; r2.x1 = x; r2.y2 = r2.y1; r2.y1 = y2;
      let s = y1 * P.m1 * 3 + y2 * P.m2 * 2 + x * P.md;
      // 소음기 (2단 저역통과)
      let a1 = A.b0 * s + A.b1 * A.x1 + A.b2 * A.x2 - A.a1 * A.y1 - A.a2 * A.y2; A.x2 = A.x1; A.x1 = s; A.y2 = A.y1; A.y1 = a1;
      let b1 = B.b0 * a1 + B.b1 * B.x1 + B.b2 * B.x2 - B.a1 * B.y1 - B.a2 * B.y2; B.x2 = B.x1; B.x1 = a1; B.y2 = B.y1; B.y1 = b1;
      // 디젤 노크 "딱딱"
      let kk = 0;
      if (this.ke > 1e-4) { kk = K.b0 * nz + K.b2 * K.x2 - K.a1 * K.y1 - K.a2 * K.y2; K.x2 = K.x1; K.x1 = nz; K.y2 = K.y1; K.y1 = kk; kk *= this.ke * P.kg * (tg.rear ? 0.7 : 1); }
      // 흡기 "쉬이" · 터보 "휘이"
      let ii = I.b0 * nz2 + I.b2 * I.x2 - I.a1 * I.y1 - I.a2 * I.y2; I.x2 = I.x1; I.x1 = nz2; I.y2 = I.y1; I.y1 = ii;
      let tt = T.b0 * nz2 + T.b2 * T.x2 - T.a1 * T.y1 - T.a2 * T.y2; T.x2 = T.x1; T.x1 = nz2; T.y2 = T.y1; T.y1 = tt;
      this.tph += tf / sr; if (this.tph > 1) this.tph -= 1;
      const tur = (Math.sin(this.tph * 6.2831853) * 0.6 + tt * 6) * tbAmt;
      const v = b1 + kk + ii * inAmt * 4 + tur;
      out[i] = Math.tanh(v * P.pre) * g;
    }
  }
}

// 🏭 내가 설계한 차의 엔진 소리: 엔진 구성 · 과급 · 배기음 · 연료를 고른 대로 소리 성격을 만들어요 (이름을 돌려줘요)
const CC_ENG = {
  i3: { cyl: 3, fe: 118, f2: 380, rough: 0.1, pw: 1.9, amp: [1.18, 0.84, 1] }, // 통통 튀는 3기통
  i4: {},
  i5: { cyl: 5, fe: 128, f2: 450, rough: 0.07, amp: [1.22, 0.8, 1.1, 0.74, 1.06] }, // 엇박자로 우는 5기통
  i6: { cyl: 6, fe: 150, f2: 520, q1: 3, rough: 0.025, pw: 1.3, lpT: 3600 }, // 비단결 직렬 6기통
  v6: { cyl: 6, fe: 118, f2: 400, rough: 0.08, nz: 0.28, amp: [1.15, 0.85, 1.1, 0.9, 1.15, 0.85] }, // 으르렁 V6
  v8: { cyl: 8, fe: 92, f2: 300, q1: 2.6, rough: 0.12, pw: 1.5, nz: 0.3, lp: 900, lpT: 2800, pops: 0.02, uneven: 1 }, // 두둥두둥 V8
  v10: { cyl: 10, fe: 165, f2: 640, q1: 3.4, rough: 0.05, pw: 1.0, nz: 0.3, lp: 1300, lpT: 4800, lpR: 0.5 }, // 높게 울부짖는 V10
  v12: { cyl: 12, fe: 180, f2: 700, q1: 3.2, rough: 0.02, pw: 0.9, nz: 0.22, lp: 1300, lpT: 5200, lpR: 0.55 }, // 매끈하게 치솟는 V12
  h4: { cyl: 4, fe: 96, f2: 330, rough: 0.12, pw: 1.8, nz: 0.3, amp: [1.3, 0.65, 1.15, 0.8] }, // 두두두 수평대향 4기통
  h6: { cyl: 6, fe: 160, f2: 560, q1: 3.3, rough: 0.05, pw: 1.1, nz: 0.34, lpT: 4400 }, // 칼칼한 수평대향 6기통
  rot: { cyl: 4, fe: 190, f2: 720, q1: 3.6, rough: 0.2, pw: 0.75, nz: 0.55, lp: 1500, lpT: 5000, lpR: 0.6, pops: 0.05 }, // 브랍브랍 로터리
  w16: { cyl: 16, fe: 78, f2: 260, rough: 0.06, pw: 1.2, nz: 0.35, turbo: 0.8, tb: 4200, intake: 0.6 }, // 묵직한 W16
};
let calRef = 0;
function loud(P, pre) { // 4500rpm 으로 세게 밟았을 때의 크기
  const c = new EngineCore(24000); c.set({ prof: 'x', P: { ...P, pre }, rpm: 4500, load: 1, on: 1, rear: 0, level: 1 }); c.rpm = 4500; c.load = 1; c.vol = 1; c.boost = 1;
  const o = new Float32Array(256); let e = 0, n = 0; for (let b = 0; b < 26; b++) { c.render(o, 256); if (b > 5) for (let i = 0; i < 256; i++) { e += o[i] * o[i]; n++; } } return Math.sqrt(e / n);
}
export function customEngineProfile(s) {
  const eng = CC_ENG[s.eng] ? s.eng : 'i4', key = `cc_${eng}_${s.aspir || 'na'}_${s.exhaust || 'std'}_${s.fuel === 'diesel' ? 'd' : s.fuel === 'lpg' ? 'l' : 'g'}`;
  if (ENGINE_PROFILES[key]) return key;
  const P = { ...ENGINE_PROFILES[s.fuel === 'diesel' ? 'diesel' : 'i4'], ...CC_ENG[eng] };
  if (s.fuel === 'diesel') { P.knock = 0.8; P.kg = 1.4; P.lp = Math.min(P.lp, 1100); P.lpT = Math.min(P.lpT, 2600); P.nz = Math.max(P.nz, 0.45); P.pops = 0; }
  const A = { na: [0, 5000, 0], turbo: [0.45, 6000, 0], tt: [0.7, 6500, 0], sc: [0.55, 2600, 0.35], etc: [0.6, 7500, 0] }[s.aspir] || [0, 5000, 0]; // 터보 '휘이잉' · 슈퍼차저는 낮게 '위이잉'
  P.turbo = Math.max(P.turbo || 0, A[0]); if (A[0]) P.tb = A[1]; P.intake = (P.intake || 0.4) + A[2];
  const X = { quiet: [0.7, 0.6, 0.72, 0, 0, 0.7], std: [1, 1, 1, -1, 0, 1], sport: [1.25, 1.3, 1.1, 0.035, 0.1, 1.1], race: [1.6, 1.6, 1.22, 0.09, 0.25, 1.3], fake: [1.2, 1.25, 1.05, 0.02, 0.06, 0.9] }[s.exhaust] || [1, 1, 1, -1, 0, 1];
  P.lp *= X[0]; P.lpT *= X[1]; P.gain = (P.gain || 1) * X[2]; if (X[3] >= 0) P.pops = s.fuel === 'diesel' ? 0 : Math.max(X[3], X[3] ? P.pops || 0 : 0); P.md = (P.md || 0) + X[4]; P.nz *= X[5]; if (s.exhaust === 'fake') P.rough *= 0.5;
  // 크기 맞추기: 기준(직렬 4기통)과 비슷하게 들리도록 pre 를 찾아요
  try { if (!calRef) calRef = loud(ENGINE_PROFILES.i4, ENGINE_PROFILES.i4.pre); let lo = 0.04, hi = 3; for (let i = 0; i < 9; i++) { const m = Math.sqrt(lo * hi); if (loud(P, m) > calRef) hi = m; else lo = m; } P.pre = +Math.sqrt(lo * hi).toFixed(3); } catch (e) { P.pre = 0.55; }
  ENGINE_PROFILES[key] = P; return key;
}

// 워클릿 소스 (EngineCore 를 그대로 문자열로 넣음)
export function workletSource() {
  return `const EngineCore = (${EngineCore.toString()});
class HPEngine extends AudioWorkletProcessor {
  constructor() { super(); this.core = new EngineCore(sampleRate); this.port.onmessage = (e) => this.core.set(e.data); }
  process(inp, outs) { const o = outs[0][0]; if (o) this.core.render(o, o.length); return true; }
}
registerProcessor('hp-engine', HPEngine);`;
}
