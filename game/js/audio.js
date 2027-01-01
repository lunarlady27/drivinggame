// WebAudio로 엔진음·경적·문소리 등을 합성 (외부 파일 없음)
import { EngineCore, ENGINE_PROFILES, workletSource, customEngineProfile } from './enginesynth.js';
function softClip(k) { const n = 1024, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(k * x) / Math.tanh(k); } return c; }
export class GameAudio {
  constructor() { this.ctx = null; this.vol = 0.7; this.voice = true; }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : this.vol; this.master.connect(c.destination);
    const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    // ===== 엔진 (내연기관): 폭발음 펄스 + 배기 공명 + 흡기/터보 =====
    this.eGain = c.createGain(); this.eGain.gain.value = 0;
    this.eShape = c.createWaveShaper(); this.eShape.curve = softClip(2.2); this.eShape.oversample = '2x';
    this.eFilt = c.createBiquadFilter(); this.eFilt.type = 'lowpass'; this.eFilt.frequency.value = 600; this.eFilt.Q.value = 0.9;
    this.eRes = c.createBiquadFilter(); this.eRes.type = 'peaking'; this.eRes.frequency.value = 160; this.eRes.Q.value = 1.4; this.eRes.gain.value = 7; // 배기 공명
    this.eShape.connect(this.eFilt); this.eFilt.connect(this.eRes); this.eRes.connect(this.eGain); this.eGain.connect(this.master);
    const mk = (type, g) => { const o = c.createOscillator(); o.type = type; const gg = c.createGain(); gg.gain.value = g; o.connect(gg); gg.connect(this.eShape); o.start(); return { o, g: gg }; };
    this.o1 = mk('sawtooth', 0.55); this.o2 = mk('sawtooth', 0.28); this.o3 = mk('square', 0.22); this.o4 = mk('sine', 0.6);
    // 폭발 펄스: 잡음을 점화 주파수로 두드려요 (부르릉 질감)
    this.pulseSrc = c.createBufferSource(); this.pulseSrc.buffer = this.noiseBuf; this.pulseSrc.loop = true;
    this.pulseF = c.createBiquadFilter(); this.pulseF.type = 'bandpass'; this.pulseF.frequency.value = 300; this.pulseF.Q.value = 0.8;
    this.pulseAM = c.createGain(); this.pulseAM.gain.value = 0;
    this.pulseLfo = c.createOscillator(); this.pulseLfo.type = 'square'; this.pulseLfoG = c.createGain(); this.pulseLfoG.gain.value = 0.5;
    this.pulseLfo.connect(this.pulseLfoG); this.pulseLfoG.connect(this.pulseAM.gain);
    this.pulseG = c.createGain(); this.pulseG.gain.value = 0;
    this.pulseSrc.connect(this.pulseF); this.pulseF.connect(this.pulseAM); this.pulseAM.connect(this.pulseG); this.pulseG.connect(this.eFilt);
    this.pulseSrc.start(); this.pulseLfo.start();
    // 공회전 흔들림 (rpm 이 살짝 출렁)
    this.wob = c.createOscillator(); this.wob.frequency.value = 4.3; this.wobG = c.createGain(); this.wobG.gain.value = 0;
    this.wob.connect(this.wobG); this.wobG.connect(this.o1.o.frequency); this.wobG.connect(this.o3.o.frequency); this.wob.start();
    this.rumble = this.loopNoise(140, 'bandpass', 1.2);
    // 터보 · 흡기 (디젤 · 버스 · 터보차)
    this.turbo = c.createOscillator(); this.turbo.type = 'sine'; this.turboG = c.createGain(); this.turboG.gain.value = 0;
    this.turbo.connect(this.turboG); this.turboG.connect(this.master); this.turbo.start();
    this.intake = this.loopNoise(900, 'bandpass', 1.6);
    // 버스: 자동변속기 기어 "위이잉" · 뒷차축 "우웅" · 리타더(감속기) "우우웅" · 냉각팬
    this.gw = c.createOscillator(); this.gw.type = 'triangle'; this.gwF = c.createBiquadFilter(); this.gwF.type = 'bandpass'; this.gwF.frequency.value = 800; this.gwF.Q.value = 1.1; this.gwG = c.createGain(); this.gwG.gain.value = 0;
    this.gw.connect(this.gwF); this.gwF.connect(this.gwG); this.gwG.connect(this.master); this.gw.start();
    this.gw2 = c.createOscillator(); this.gw2.type = 'sine'; const g2 = c.createGain(); g2.gain.value = 0.4; this.gw2.connect(g2); g2.connect(this.gwG); this.gw2.start(); // 다른 기어 쌍이 내는 높은 음 (한 음만 나면 삐 소리 같아요)
    { const jl = c.createOscillator(), jg = c.createGain(); jl.frequency.value = 6.3; jg.gain.value = 3.5; jl.connect(jg); jg.connect(this.gw.frequency); jg.connect(this.gw2.frequency); jl.start(); } // 살짝 떨림
    this.ax = c.createOscillator(); this.ax.type = 'sine'; this.axG = c.createGain(); this.axG.gain.value = 0; this.ax.connect(this.axG); this.axG.connect(this.master); this.ax.start();
    this.retN = this.loopNoise(260, 'bandpass', 2.4); this.fanN = this.loopNoise(480, 'lowpass', 0.8);
    this.nosN = this.loopNoise(1800, 'bandpass', 0.7); // 니트로 분사 "쉬이익"
    // ===== 새 엔진음 (실린더 폭발 + 배기 공명): 오디오 스레드에서 =====
    this.engOut = c.createGain(); this.engOut.gain.value = 0.36; this.engOut.connect(this.master);
    this.engReady = false; this.engLast = 0;
    const useSP = () => {
      try {
        const core = new EngineCore(c.sampleRate), sp = c.createScriptProcessor(1024, 1, 1);
        sp.onaudioprocess = (e) => { const o = e.outputBuffer.getChannelData(0); core.render(o, o.length); };
        sp.connect(this.engOut); this.engCore = core; this.engSP = sp; this.engReady = true;
      } catch (e) { /* 옛 합성음 그대로 */ }
    };
    try {
      if (c.audioWorklet && window.AudioWorkletNode) {
        const url = URL.createObjectURL(new Blob([workletSource()], { type: 'application/javascript' }));
        c.audioWorklet.addModule(url).then(() => {
          this.engNode = new AudioWorkletNode(c, 'hp-engine', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [1] });
          this.engNode.connect(this.engOut); this.engReady = true;
        }).catch(useSP);
      } else useSP();
    } catch (e) { useSP(); }
    // ===== 전기 모터: 인버터 윙~ + 보행자 알림음(AVAS) + 회생제동 =====
    this.evGain = c.createGain(); this.evGain.gain.value = 0; this.evGain.connect(this.master);
    const ev = (type, g) => { const o = c.createOscillator(); o.type = type; const gg = c.createGain(); gg.gain.value = g; o.connect(gg); gg.connect(this.evGain); o.start(); return { o, g: gg }; };
    this.ev1 = ev('sine', 0.7); this.ev2 = ev('sine', 0.35); this.ev3 = ev('triangle', 0.12); this.ev4 = ev('sine', 0.25);
    this.evWhine = this.loopNoise(5200, 'bandpass', 14);
    this.hyb = { on: false, mix: 0, t: 0 };
    // 타이어 / 비 / 바람
    this.squeal = this.loopNoise(2300, 'bandpass', 9);
    this.rainN = this.loopNoise(1400, 'bandpass', 0.6);
    this.wind = this.loopNoise(400, 'lowpass', 0.7);
    // 경적
    this.hornG = c.createGain(); this.hornG.gain.value = 0;
    const hf = c.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 2200;
    hf.connect(this.hornG); this.hornG.connect(this.master);
    this.h1 = c.createOscillator(); this.h1.type = 'square';
    this.h2 = c.createOscillator(); this.h2.type = 'square';
    this.h1.connect(hf); this.h2.connect(hf); this.h1.start(); this.h2.start();
  }
  loopNoise(freq, type, q) {
    const c = this.ctx;
    const src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.value = 0;
    src.connect(f); f.connect(g); g.connect(this.master); src.start();
    return { g, f };
  }
  engSend(m, force) {
    const now = performance.now();
    if (!force && now - this.engLast < 33) return; this.engLast = now;
    if (this.engNode) this.engNode.port.postMessage(m); else if (this.engCore) this.engCore.set(m);
  }
  setVolume(v) { this.vol = v; if (this.master) this.master.gain.value = this.muted ? 0 : v; }
  setMuted(m) { this.muted = !!m; if (this.master) this.master.gain.value = this.muted ? 0 : this.vol; if (m) { try { speechSynthesis.cancel(); } catch (e) { /* 무시 */ } } }
  set(param, v, tc = 0.05) { if (this.ctx) param.setTargetAtTime(v, this.ctx.currentTime, tc); }

  // 차 종류별 소리 성격
  static profile(spec, kind) {
    if (spec.type === 'bus') return spec.ev ? 'ev_bus' : spec.cng ? 'cng' : 'diesel_bus';
    if (kind === 'ev' || spec.ev) return 'ev';
    if (kind === 'hev' || kind === 'phev') return 'hybrid';
    if (spec.snd) { try { return customEngineProfile(spec.snd); } catch (e) { /* 아래 기본 소리로 */ } } // 🏭 내가 설계한 차: 고른 엔진 · 과급 · 배기음대로
    if (kind === 'diesel') return 'diesel';
    if (spec.hp >= 330) return 'v8';
    if (spec.hp >= 250 || spec.body === 'coupe') return 'sport';
    return 'i4';
  }
  engine(st) {
    if (!this.ctx) return;
    const { rpm, throttle, speed, on, slip, rain } = st;
    let prof = st.profile || (st.isBus ? 'diesel_bus' : st.ev ? 'ev' : 'i4');
    const prem = st.premium ? 1.3 : 1;
    if (!on) {
      if (this.engReady) this.engSend({ on: 0 });
      for (const g of [this.nosN.g.gain, this.eGain.gain, this.evGain.gain, this.rumble.g.gain, this.squeal.g.gain, this.wind.g.gain, this.turboG.gain, this.intake.g.gain, this.evWhine.g.gain, this.pulseG.gain, this.gwG.gain, this.axG.gain, this.retN.g.gain, this.fanN.g.gain]) this.set(g, 0);
      this.hyb.on = false; return;
    }
    // 하이브리드: 천천히 갈 땐 전기 모터만, 세게 밟거나 빨라지면 엔진이 "부릉" 하고 켜져요
    let eMix = 1, evMix = 0;
    if (prof === 'hybrid') {
      const H = this.hyb, want = throttle > 0.55 || speed > 13 || (H.on && (speed > 9 || throttle > 0.25));
      if (want && !H.on) { H.on = true; this.burst(0.35, 160, 'lowpass', 0.25); this.tone(55, 0.3, 'sawtooth', 0.05); } // 시동 걸리는 느낌
      if (!want && H.on) H.on = false;
      eMix = H.on ? 0.8 : 0; evMix = 1 - eMix * 0.75;
      prof = 'hybrid_ice';
    } else if (prof === 'ev' || prof === 'ev_bus') { eMix = 0; evMix = 1; }
    // ---- 전기 모터 ----
    if (evMix > 0) {
      const bus = prof === 'ev_bus';
      const f = (bus ? 70 : 110) + speed * (bus ? 9 : 15);
      this.set(this.ev1.o.frequency, f); this.set(this.ev2.o.frequency, f * 1.498); this.set(this.ev3.o.frequency, f * 4.02); this.set(this.ev4.o.frequency, f * 0.5);
      const avas = speed < 8.5 ? 1 : Math.max(0, 1 - (speed - 8.5) / 6); // 30km/h 아래 보행자 알림음
      this.set(this.evGain.gain, ((0.018 + throttle * 0.045) * (0.45 + 0.55 * Math.min(1, speed / 20)) + avas * 0.02) * prem * evMix);
      this.set(this.evWhine.f.frequency, 2800 + speed * 120);
      this.set(this.evWhine.g.gain, (0.004 + throttle * 0.02 + (st.brake ? 0.015 : 0)) * Math.min(1, speed / 6) * evMix);
    } else { this.set(this.evGain.gain, 0); this.set(this.evWhine.g.gain, 0); }
    // ---- 버스 구동계 (엔진 말고 나는 소리) ----
    if (st.isBus) {
      const mv = Math.min(1, speed / 2.5), ice = eMix > 0;
      // 자동변속기(앨리슨 6단): 낮은 단일수록 기어 우는 소리가 크고, 단이 올라갈 때마다 음이 뚝 떨어졌다 다시 올라가요
      const gk = [1, 1, 0.8, 0.5, 0.3, 0.18, 0.12][Math.min(6, st.gear || 1)];
      this.set(this.gw.frequency, Math.max(200, rpm * 0.62), 0.05); this.set(this.gwF.frequency, Math.max(200, rpm * 0.62), 0.05); this.set(this.gw2.frequency, Math.max(300, rpm * 0.925), 0.05);
      this.set(this.gwG.gain, ice ? 0.027 * gk * (0.3 + throttle * 0.7) * mv : 0, 0.12); // (낮은 단에서 '위이잉' 하는 변속기 소리가 실제 버스의 큰 특징이라 더 또렷하게)
      // 뒷차축(차동기어): 속도에 따라 낮게 "우웅"
      this.set(this.ax.frequency, 38 + speed * 11.5, 0.1); this.set(this.axG.gain, Math.min(0.017, speed * 0.0012), 0.2);
      // 리타더: 발을 떼고 브레이크를 밟으면 변속기 안에서 기름이 버티며 "우우웅"
      const ret = ice && speed > 2.5 ? Math.min(1, speed / 9) * Math.max(st.brake ? 1 : 0, st.ret || 0) : 0; // 브레이크를 밟을 때 · 리타더 레버를 넣고 발을 뗐을 때
      this.set(this.retN.f.frequency, 160 + speed * 17, 0.1); this.set(this.retN.g.gain, ret * 0.055, 0.15);
      // 냉각팬(전자식 팬 클러치): 가끔 붙어서 한동안 "우우웅" 돌다가 떨어져요
      const tn = this.ctx.currentTime; if (!this.fanAt || tn > this.fanAt) { this.fanOn = !this.fanOn && ice; this.fanAt = tn + (this.fanOn ? 6 + Math.random() * 7 : 22 + Math.random() * 30); }
      this.set(this.fanN.f.frequency, 360 + rpm * 0.2, 0.3); this.set(this.fanN.g.gain, this.fanOn ? 0.022 + (rpm / 2600) * 0.03 : 0, 0.9);
    } else { for (const g of [this.gwG.gain, this.axG.gain, this.retN.g.gain, this.fanN.g.gain]) this.set(g, 0, 0.1); }
    // ---- 내연기관 ----
    if (eMix > 0) {
      const P = {
        i4: { cyl: 4, lp: 380, lpT: 1500, res: 170, g: 0.055, rum: 0.03, puls: 0.25, turbo: 0, sub: 0.25 },
        sport: { cyl: 4, lp: 520, lpT: 2600, res: 210, g: 0.07, rum: 0.05, puls: 0.4, turbo: 0.012, sub: 0.35 },
        v8: { cyl: 8, lp: 300, lpT: 1900, res: 120, g: 0.085, rum: 0.09, puls: 0.55, turbo: 0, sub: 0.7 },
        diesel: { cyl: 4, lp: 300, lpT: 1100, res: 140, g: 0.06, rum: 0.07, puls: 0.7, turbo: 0.02, sub: 0.45 },
        hybrid_ice: { cyl: 4, lp: 330, lpT: 1000, res: 180, g: 0.04, rum: 0.02, puls: 0.18, turbo: 0, sub: 0.2 },
        diesel_bus: { cyl: 6, lp: 230, lpT: 900, res: 95, g: 0.1, rum: 0.14, puls: 0.85, turbo: 0.03, sub: 0.8 },
        cng: { cyl: 6, lp: 260, lpT: 1000, res: 110, g: 0.085, rum: 0.1, puls: 0.45, turbo: 0.018, sub: 0.6 },
      }[prof] || null;
      const Q = P || { cyl: 4, lp: 380, lpT: 1500, res: 170, g: 0.055, rum: 0.03, puls: 0.25, turbo: 0, sub: 0.25 };
      if (this.engReady) {
        const pn = ENGINE_PROFILES[prof] ? prof : 'i4';
        this.engSend({ prof: pn, P: ENGINE_PROFILES[pn], rpm, load: Math.max(0, Math.min(1, throttle)), on: 1, rear: st.isBus ? 1 : 0, level: eMix * (prem > 1 ? 1.25 : 1) * (st.isBus ? 1.1 : 0.9) });
        for (const g of [this.eGain.gain, this.rumble.g.gain, this.intake.g.gain, this.pulseG.gain]) this.set(g, 0, 0.1);
        // 터보 장착: 부스트만큼 "휘이잉"
        const bst = st.boost || 0;
        this.set(this.turbo.frequency, 2600 + bst * 3800 + rpm * 0.3); this.set(this.turboG.gain, bst * throttle * 0.022, 0.08);
        this.set(this.nosN.g.gain, st.nitro ? 0.09 : 0, 0.06);
        this.set(this.wind.g.gain, Math.min(0.12, speed * 0.003));
        this.set(this.squeal.g.gain, Math.min(0.25, Math.max(0, slip - 2.2) * 0.06));
        this.set(this.rainN.g.gain, rain * 0.1, 0.5);
        return;
      }
      const fire = (rpm / 60) * (Q.cyl / 2); // 점화 주파수
      this.set(this.o1.o.frequency, fire); this.set(this.o2.o.frequency, fire * 2.003); this.set(this.o3.o.frequency, fire * 0.5); this.set(this.o4.o.frequency, fire * 0.25);
      this.set(this.o4.g.gain, Q.sub);
      this.set(this.wobG.gain, rpm < 1100 ? fire * 0.025 : 0);
      this.set(this.pulseLfo.frequency, fire); this.set(this.pulseF.frequency, 180 + fire * 3);
      this.set(this.pulseG.gain, Q.puls * (0.6 + throttle * 0.8));
      this.set(this.eFilt.frequency, Q.lp + throttle * Q.lpT + rpm * 0.08);
      this.set(this.eRes.frequency, Q.res + throttle * 40);
      this.set(this.eGain.gain, (Q.g * (0.55 + throttle * 0.9) + Math.min(rpm, 6000) / 6000 * Q.g * 0.4) * prem * eMix);
      this.set(this.rumble.g.gain, (Q.rum * (0.5 + throttle)) * (prem > 1 ? 1.6 : 1) * eMix);
      this.set(this.turbo.frequency, 1800 + rpm * 0.9);
      this.set(this.turboG.gain, (Q.turbo * Math.min(1, rpm / 2500) + (st.boost || 0) * 0.022) * throttle * eMix); this.set(this.nosN.g.gain, st.nitro ? 0.09 : 0, 0.06);
      this.set(this.intake.f.frequency, 500 + rpm * 0.25);
      this.set(this.intake.g.gain, (0.004 + throttle * 0.03) * eMix);
    } else {
      if (this.engReady) this.engSend({ on: 0 });
      for (const g of [this.eGain.gain, this.rumble.g.gain, this.turboG.gain, this.intake.g.gain, this.pulseG.gain]) this.set(g, 0, 0.15);
    }
    this.set(this.squeal.g.gain, Math.min(0.25, Math.max(0, slip - 2.2) * 0.06));
    this.set(this.wind.g.gain, Math.min(0.12, speed * 0.003));
    this.set(this.rainN.g.gain, rain * 0.1, 0.5);
  }
  // 🔊 설계 화면에서 엔진 소리 미리 듣기: 공회전 → 부웅 → 부우웅 → 뗐다가 → 다시
  revDemo(prof) {
    this.init(); if (!this.ctx || !this.engReady || !ENGINE_PROFILES[prof]) return false;
    clearTimeout(this.demoT); for (const t of this.demoQ || []) clearTimeout(t); this.demoQ = [];
    const P = ENGINE_PROFILES[prof], seq = [[0, 900, 0.1], [350, 1600, 0.6], [700, 3400, 1], [1150, 5200, 1], [1500, 6400, 1], [1750, 2600, 0], [2300, 2000, 0], [2500, 4200, 1], [2900, 6200, 1], [3250, 1500, 0], [3900, 900, 0.05]];
    for (const [ms, rpm, load] of seq) this.demoQ.push(setTimeout(() => this.engSend({ prof, P, rpm, load, on: 1, rear: 0, level: 1 }, true), ms));
    this.demoT = setTimeout(() => this.engSend({ on: 0 }, true), 4500); return true;
  }
  // ---- 구성(튜닝) 효과음 ----
  pop(k = 1) { // 팝콘배기 "탁!"
    if (!this.ctx) return;
    const g = (0.25 + Math.random() * 0.3) * k;
    this.burst(0.06 + Math.random() * 0.05, 700 + Math.random() * 900, 'bandpass', g, 0.9);
    this.burst(0.09, 140, 'lowpass', g * 0.9, 1);
  }
  cut() { this.burst(0.05, 380, 'bandpass', 0.22, 1.2); this.burst(0.05, 120, 'lowpass', 0.25, 1); } // 컷리미터 "타탁"
  bov() { this.hiss(0.45, 3000, 0.2); this.burst(0.12, 1500, 'bandpass', 0.18, 2); } // 블로오프 "피슉"
  horn(on, isBus) { this.hornOn = !!on; if (on) this.hornAt = performance.now();
    if (!this.ctx) return;
    this.h1.frequency.value = isBus ? 330 : 415; this.h2.frequency.value = isBus ? 392 : 523;
    this.set(this.hornG.gain, on ? (isBus ? 0.18 : 0.12) : 0, 0.01);
  }
  burst(dur, freq, type, gain, q = 1, when = 0) {
    if (!this.ctx) return;
    const c = this.ctx, src = c.createBufferSource(); src.buffer = this.noiseBuf; const t0 = c.currentTime + when;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, c.currentTime); g.gain.setValueAtTime(gain, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(this.master); src.start(t0); src.stop(t0 + dur + 0.05);
  }
  tone(freq, dur, type = 'sine', gain = 0.15, when = 0) {
    if (!this.ctx) return;
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = freq;
    const t0 = c.currentTime + when;
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(gain, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(this.master); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  tick(on) { this.burst(0.03, on ? 2600 : 1800, 'highpass', 0.25); }
  // 공기압 소리 "치익~" (문 · 브레이크 · 닐링)
  hiss(dur = 0.8, freq = 3200, gain = 0.3, when = 0) {
    if (!this.ctx) return;
    const c = this.ctx, src = c.createBufferSource(); src.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.6;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900;
    const g = c.createGain(), t0 = c.currentTime + when;
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(gain, t0 + 0.03); g.gain.exponentialRampToValueAtTime(gain * 0.5, t0 + dur * 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    f.frequency.setValueAtTime(freq, t0); f.frequency.exponentialRampToValueAtTime(freq * 0.55, t0 + dur);
    src.connect(hp); hp.connect(f); f.connect(g); g.connect(this.master); src.start(t0); src.stop(t0 + dur + 0.05);
  }
  thunk(when = 0, gain = 0.35) { if (!this.ctx) return; const c = this.ctx; setTimeout(() => this.burst(0.18, 110, 'lowpass', gain, 1.2), when * 1000); this.tone(70, 0.15, 'sine', gain * 0.5, when); }
  // 버스 문 — 실제 시내버스(공기압 문) 소리 순서대로:
  //  ① 전자 밸브 "딸깍" → ② 공기 빠지는 "푸쉬이익" (처음 세고 점점 낮아짐) → ③ 문짝이 움직이는 "드르륵" → ④ 끝에서 "덜컹"(열림) / 고무 패킹 "쿵"(닫힘) → ⑤ 남은 공기 "칙"
  //  뒷문(하차문)은 열리고 닫히는 동안 "삐익— 삐익—" 경고 부저가 계속 울려요
  airSweep(dur, f0, f1, gain, when = 0, q = 0.9) {
    if (!this.ctx) return;
    const c = this.ctx, src = c.createBufferSource(); src.buffer = this.noiseBuf; const t0 = c.currentTime + when;
    src.playbackRate.value = 0.9 + Math.random() * 0.2;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 700;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(f0, t0); f.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(gain, t0 + 0.025); g.gain.setValueAtTime(gain, t0 + dur * 0.18); g.gain.exponentialRampToValueAtTime(gain * 0.35, t0 + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(hp); hp.connect(f); f.connect(g); g.connect(this.master); src.start(t0); src.stop(t0 + dur + 0.05);
  }
  valve(when = 0, g = 0.22) { this.burst(0.025, 3800, 'highpass', g, 1, when); this.tone(2100, 0.03, 'square', g * 0.12, when); }
  // ── 버스 소리: 뉴 슈퍼 에어로시티 저상(CNG · 앨리슨 자동 · 풀에어 브레이크 · 공기압 스윙인 문) 구조대로 합성 ──
  // 부딪는 소리 "쿵 · 탁": 문짝 · 차체의 울림 여러 개가 각자 빨리 사그라드는 소리 (잡음 한 덩어리보다 훨씬 진짜 같아요)
  modal(modes, gain = 0.3, when = 0) {
    if (!this.ctx) return;
    const c = this.ctx, t0 = c.currentTime + when, out = c.createGain(); out.gain.value = gain; out.connect(this.master);
    for (const [f, d, a] of modes) {
      const o = c.createOscillator(), g = c.createGain(); o.type = 'sine';
      o.frequency.setValueAtTime(f * 1.07, t0); o.frequency.exponentialRampToValueAtTime(f, t0 + d * 0.45);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(a, t0 + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
      o.connect(g); g.connect(out); o.start(t0); o.stop(t0 + d + 0.03);
    }
    this.burst(0.012, 1400, 'bandpass', gain * 0.5, 0.8, when); // 닿는 순간의 "탁"
  }
  // 전자 밸브가 열리는 순간의 센 "칙"
  airShot(when = 0, gain = 0.24) { this.burst(0.05, 4200, 'highpass', gain, 0.7, when); this.burst(0.02, 1900, 'bandpass', gain * 0.5, 2, when); }
  // 공기가 흐르는 "쉬이—": 압력이 빠지면서 소리도 낮아지고, 살짝 떨려요 (flutter)
  airFlow(dur, f0, f1, gain, when = 0, flutter = 0.25) {
    if (!this.ctx) return;
    const c = this.ctx, src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true; const t0 = c.currentTime + when;
    src.playbackRate.value = 0.85 + Math.random() * 0.3;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1300;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.75; f.frequency.setValueAtTime(f0, t0); f.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(gain, t0 + 0.02); g.gain.setValueAtTime(gain, t0 + dur * 0.25); g.gain.exponentialRampToValueAtTime(gain * 0.3, t0 + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    const tr = c.createGain(); tr.gain.value = 1;
    if (flutter > 0) { const l = c.createOscillator(), lg = c.createGain(); l.type = 'sawtooth'; l.frequency.value = 27 + Math.random() * 14; lg.gain.value = flutter; l.connect(lg); lg.connect(tr.gain); l.start(t0); l.stop(t0 + dur + 0.05); }
    src.connect(hp); hp.connect(f); f.connect(g); g.connect(tr); tr.connect(this.master); src.start(t0); src.stop(t0 + dur + 0.05);
  }
  // 문짝이 움직이는 "드르르륵": 연결대 · 롤러가 구르는 낮은 소리가 잘게 끊기며 울려요
  doorMech(dur, when = 0, gain = 0.1) {
    if (!this.ctx) return;
    const c = this.ctx, t0 = c.currentTime + when, src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true; src.playbackRate.value = 0.7 + Math.random() * 0.2;
    const a = c.createBiquadFilter(); a.type = 'bandpass'; a.frequency.setValueAtTime(240, t0); a.frequency.linearRampToValueAtTime(360, t0 + dur * 0.5); a.frequency.linearRampToValueAtTime(260, t0 + dur); a.Q.value = 1.4;
    const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = 780; b.Q.value = 2.6; const bg = c.createGain(); bg.gain.value = 0.45;
    const tr = c.createGain(); tr.gain.value = 0.55; const l = c.createOscillator(), lg = c.createGain(); l.type = 'square'; l.frequency.setValueAtTime(14, t0); l.frequency.linearRampToValueAtTime(26, t0 + dur * 0.5); l.frequency.linearRampToValueAtTime(15, t0 + dur); lg.gain.value = 0.45; l.connect(lg); lg.connect(tr.gain);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(gain * 3.2, t0 + 0.07); g.gain.setValueAtTime(gain * 3.2, t0 + dur * 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.04);
    src.connect(a); src.connect(b); b.connect(bg); a.connect(tr); bg.connect(tr); tr.connect(g); g.connect(this.master); src.start(t0); src.stop(t0 + dur + 0.1); l.start(t0); l.stop(t0 + dur + 0.1);
    for (let i = 0; i < 5; i++) this.burst(0.016, 1500 + Math.random() * 500, 'bandpass', gain * 0.55, 4, when + dur * (0.1 + 0.18 * i) + Math.random() * 0.02);
  }
  // 경첩 · 고무가 살짝 우는 "끼익" (가끔)
  squeak(when = 0, dur = 0.28, gain = 0.016) {
    if (!this.ctx) return;
    const c = this.ctx, t0 = c.currentTime + when, o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter(), l = c.createOscillator(), lg = c.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(620, t0); o.frequency.linearRampToValueAtTime(930, t0 + dur * 0.55); o.frequency.linearRampToValueAtTime(760, t0 + dur);
    l.frequency.value = 41; lg.gain.value = 16; l.connect(lg); lg.connect(o.frequency);
    f.type = 'bandpass'; f.frequency.value = 820; f.Q.value = 3.5;
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(gain, t0 + dur * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(f); f.connect(g); g.connect(this.master); o.start(t0); o.stop(t0 + dur + 0.05); l.start(t0); l.stop(t0 + dur + 0.05);
  }
  doorBuzzer(n, when = 0) { // 하차문 경고 부저: 2.3kHz 쪽 "삐익" (조금 떨림) · 0.22초 울리고 0.1초 쉼
    if (!this.ctx) return;
    const c = this.ctx;
    for (let i = 0; i < n; i++) {
      const t0 = c.currentTime + when + i * 0.32, o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), bp = c.createBiquadFilter();
      o.type = 'square'; o.frequency.setValueAtTime(2320, t0); o.frequency.linearRampToValueAtTime(2260, t0 + 0.22); o2.type = 'sine'; o2.frequency.value = 1160;
      bp.type = 'bandpass'; bp.frequency.value = 2300; bp.Q.value = 2.2;
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.075, t0 + 0.012); g.gain.setValueAtTime(0.075, t0 + 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.23);
      o.connect(bp); o2.connect(g); bp.connect(g); g.connect(this.master); o.start(t0); o2.start(t0); o.stop(t0 + 0.26); o2.stop(t0 + 0.26);
    }
  }
  // 버스 문 (공기압 · 안으로 접혀 들어가는 두 짝 문). 그림 속 문이 움직이는 시간(0.9초)에 맞춰요:
  //  ① 밸브 "칙" → ② 공기 "쉬이—" + 문짝 "드르르륵" → ③ 끝에서 "쿵"(열림: 멈춤쇠에 닿고 문짝이 덜덜 / 닫힘: 고무 패킹이 눌리는 묵직한 "쿵" + 걸쇠 "탁") → ④ 남은 공기 "츠—"
  //  뒷문(하차문)은 움직이는 동안 "삐익 삐익" 경고 부저
  door(open = true, rear = false) {
    if (!this.ctx) return;
    const T = 0.9, r = () => 0.93 + Math.random() * 0.14;
    // ① "삐—": 문이 움직인다는 알림 (앞문은 열 때 짧게 한 번 · 뒷문(하차문)은 움직이는 내내 "삐익 삐익")
    if (rear) this.doorBuzzer(open ? 3 : 4, 0); else if (open) this.doorBuzzer(1, 0);
    // ② "치익—": 공기로 여닫는 문이라 맨 먼저 나는, 가장 버스다운 소리 (또렷하게) + 문짝이 구르는 소리
    this.airShot(0.03, 0.2); this.airFlow(0.5, 6200, 3000, 0.075, 0.06, 0.25); this.doorMech(T - 0.15, 0.09, 0.1);
    // ③ "당! 당!": 두 짝 문이 차례로 끝에 닿는 둔한 소리. 맑은 음(종소리처럼 들렸어요)이 아니라 짧은 잡음 덩어리 + 낮은 울림으로
    const thud = (when, g) => { this.burst(0.07, 520 * r(), 'lowpass', g * 2.4, 0.9, when); this.burst(0.03, 1500 * r(), 'bandpass', g * 0.9, 1.4, when); this.modal([[118 * r(), 0.13, 1], [236 * r(), 0.07, 0.5]], g * 1.3, when); this.burst(0.05, 2600, 'bandpass', g * 0.25, 3, when + 0.03); };
    if (open) { thud(T - 0.2, rear ? 0.2 : 0.22); thud(T - 0.01, rear ? 0.17 : 0.19); this.airFlow(0.25, 3400, 2000, 0.03, T + 0.08, 0); }
    else { thud(T - 0.06, rear ? 0.22 : 0.25); this.burst(0.012, 3200, 'bandpass', 0.07, 4, T + 0.02); this.airShot(T + 0.1, 0.1); } // 닫힘: "당" 한 번 + 걸쇠 "탁" + 남은 공기 "칙"
  }
  // 멈춘 뒤: 주차(스프링) 브레이크가 잡히며 "칙— 치이익" (처음 세고 길게 빠져요)
  airBrake() { this.airShot(0, 0.2); this.airFlow(0.8, 6200, 2500, 0.17, 0.02, 0.18); this.modal([[62, 0.13, 0.6], [104, 0.09, 0.35]], 0.1, 0.02); }
  // 출발할 때: 브레이크가 풀리며 짧게 "칙"
  airRelease() { this.airShot(0, 0.15); this.airFlow(0.17, 5600, 3800, 0.085, 0.015, 0); }
  // 공기 건조기가 물기를 뱉는 "취익!" (공기통이 다 차면 가끔 나요)
  airPurge() { this.modal([[190, 0.035, 0.5], [420, 0.02, 0.3]], 0.07, 0); this.airShot(0.005, 0.27); this.airFlow(0.55, 7400, 3000, 0.19, 0.02, 0.12); }
  kneel(down) { this.airFlow(down ? 1.5 : 1.1, down ? 2600 : 3400, down ? 1500 : 2200, 0.1, 0, 0.1); if (!down) this.airShot(1.1, 0.08); }
  tag(transfer) { this.tone(1950, 0.09, 'square', 0.06); if (transfer) this.tone(1950, 0.09, 'square', 0.06, 0.14); } // 교통카드 "삑" / 환승 "삑삑"
  chime() { this.tone(988, 0.5, 'sine', 0.2); this.tone(784, 0.8, 'sine', 0.2, 0.35); }
  // 하차벨 "띵동" (천장 스피커) — 높은 음 → 낮은 음
  bell() { const note = (f, when, g) => { for (const [m, d, a] of [[1, 1.15, 1], [2, 0.6, 0.26], [3.01, 0.34, 0.1], [4.16, 0.2, 0.05]]) this.tone(f * m, d, 'sine', g * a, when); }; note(1175, 0, 0.15); note(932, 0.36, 0.15); }
  // 배차실 문자 "띠리링"
  msg() { [1568, 1976, 2349].forEach((f, i) => this.tone(f, 0.11, 'triangle', 0.07, i * 0.09)); }
  // 교통카드 단말기: 정상 "삑" · 환승 "삑삑" · 청소년/어린이 "삑"+안내 · 잔액부족/이미처리 "삐빅"(낮게)+안내
  card(kind) {
    const ok = (d = 0) => this.tone(1950, 0.09, 'square', 0.06, d);
    const err = () => { this.tone(880, 0.14, 'square', 0.06); this.tone(880, 0.14, 'square', 0.06, 0.18); };
    const say = { transfer: '환승입니다', teen: '청소년입니다', child: '어린이입니다', low: '잔액이 부족합니다', dup: '이미 처리되었습니다', alight: '' }[kind];
    if (kind === 'low' || kind === 'dup') err(); else { ok(); if (kind === 'transfer') ok(0.14); }
    if (say) this.speakTerm(say);
  }
  // 단말기 음성: 안내 방송을 끊지 않게, 말하는 중이면 소리(삑)만
  speakTerm(text) {
    if (this.muted || !this.voice || !('speechSynthesis' in window)) return;
    try {
      if (speechSynthesis.speaking || speechSynthesis.pending) return;
      const u = new SpeechSynthesisUtterance(text); u.lang = 'ko-KR'; u.rate = 1.25; u.pitch = 1.35; u.volume = this.vol * 0.8;
      const v = speechSynthesis.getVoices().find((x) => x.lang && x.lang.startsWith('ko')); if (v) u.voice = v;
      setTimeout(() => { try { speechSynthesis.speak(u); } catch (e) { /* */ } }, 160);
    } catch (e) { /* */ }
  }
  beep() { this.tone(1650, 0.09, 'square', 0.06); }
  coin() { this.tone(1200, 0.08, 'square', 0.06); this.tone(1800, 0.15, 'square', 0.06, 0.08); }
  crash(v) { this.burst(0.5, 500, 'lowpass', Math.min(0.9, 0.2 + v * 0.06)); this.burst(0.25, 3000, 'bandpass', Math.min(0.4, v * 0.03)); }
  thunder() { this.burst(2.5, 120, 'lowpass', 0.8); }
  trainHorn(v = 1) { this.tone(311, 1.1, 'sawtooth', 0.12 * v); this.tone(392, 1.1, 'sawtooth', 0.09 * v); this.tone(311, 0.7, 'sawtooth', 0.1 * v, 1.3); }
  crossingBell(v = 1) { this.tone(1180, 0.18, 'triangle', 0.12 * v); }
  trainRumble(level) {
    if (!this.ctx) return;
    if (!this.trainN) this.trainN = this.loopNoise(90, 'lowpass', 0.8);
    this.set(this.trainN.g.gain, Math.min(0.5, level * 0.5), 0.2);
  }
  bump() { this.burst(0.15, 200, 'lowpass', 0.4); }
  speak(text, queue = false) {
    if (this.muted || !this.voice || !('speechSynthesis' in window)) return;
    try {
      if (!queue) speechSynthesis.cancel();
      else if (speechSynthesis.pending) speechSynthesis.cancel();
      const en = globalThis.HP_I18N && HP_I18N.lang === 'en';
      if (en) text = HP_I18N.tr(text);
      const u = new SpeechSynthesisUtterance(text);
      u.lang = en ? 'en-US' : 'ko-KR'; u.rate = 1.0; u.volume = this.vol;
      const v = speechSynthesis.getVoices().find((x) => x.lang && x.lang.startsWith(en ? 'en' : 'ko'));
      if (v) u.voice = v;
      speechSynthesis.speak(u);
    } catch (e) { /* 음성 미지원 */ }
  }
}
