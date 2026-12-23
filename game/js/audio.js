// WebAudio로 엔진음·경적·문소리 등을 합성 (외부 파일 없음)
import { EngineCore, ENGINE_PROFILES, workletSource } from './enginesynth.js';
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
      for (const g of [this.nosN.g.gain, this.eGain.gain, this.evGain.gain, this.rumble.g.gain, this.squeal.g.gain, this.wind.g.gain, this.turboG.gain, this.intake.g.gain, this.evWhine.g.gain, this.pulseG.gain]) this.set(g, 0);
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
  doorRoll(dur, when = 0, g = 0.09) { this.burst(dur, 260, 'lowpass', g, 0.7, when); for (let i = 0; i < 4; i++) this.burst(0.03, 1200, 'bandpass', g * 0.6, 3, when + (i / 4) * dur); }
  doorBuzzer(n, when = 0) { // 하차문 경고 부저: 2.3kHz 쪽 "삐익" (조금 떨림) · 0.22초 울리고 0.16초 쉼
    if (!this.ctx) return;
    const c = this.ctx;
    for (let i = 0; i < n; i++) {
      const t0 = c.currentTime + when + i * 0.38, o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), bp = c.createBiquadFilter();
      o.type = 'square'; o.frequency.setValueAtTime(2320, t0); o.frequency.linearRampToValueAtTime(2260, t0 + 0.22); o2.type = 'sine'; o2.frequency.value = 1160;
      bp.type = 'bandpass'; bp.frequency.value = 2300; bp.Q.value = 2.2;
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.11, t0 + 0.012); g.gain.setValueAtTime(0.11, t0 + 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.23);
      o.connect(bp); o2.connect(g); bp.connect(g); g.connect(this.master); o.start(t0); o2.start(t0); o.stop(t0 + 0.26); o2.stop(t0 + 0.26);
    }
  }
  door(open = true, rear = false) {
    if (!this.ctx) return;
    if (!rear) {
      // 앞문 (접이식 · 두 짝)
      this.valve(0);
      if (open) {
        this.airSweep(0.95, 4200, 1600, 0.34, 0.03); this.doorRoll(0.55, 0.12); this.thunk(0.68, 0.24); this.burst(0.06, 900, 'bandpass', 0.1, 2, 0.72); this.airSweep(0.35, 2400, 1800, 0.08, 0.85);
      } else {
        this.airSweep(0.8, 4600, 2000, 0.3, 0.03); this.doorRoll(0.6, 0.1); this.thunk(0.74, 0.42); this.burst(0.12, 180, 'lowpass', 0.3, 1, 0.75); this.airSweep(0.22, 3600, 2600, 0.12, 0.92);
      }
      return;
    }
    // 뒷문 (슬라이딩 플러그문 · 하차문)
    this.doorBuzzer(open ? 5 : 6, 0);
    this.valve(0.05);
    if (open) {
      this.airSweep(1.1, 3800, 1400, 0.3, 0.08); this.doorRoll(0.9, 0.25, 0.07); this.thunk(1.15, 0.2); this.burst(0.05, 1500, 'bandpass', 0.08, 3, 1.2);
    } else {
      this.airSweep(0.7, 4200, 2200, 0.22, 0.6); this.doorRoll(0.9, 0.7, 0.07); this.thunk(1.7, 0.4); this.burst(0.14, 170, 'lowpass', 0.28, 1, 1.72); this.airSweep(0.28, 3800, 2800, 0.1, 1.9);
    }
  }
  airBrake() { this.hiss(0.55, 4200, 0.22); } // 정차 후 브레이크 공기 빠지는 소리
  kneel(down) { this.hiss(down ? 1.3 : 1.0, down ? 1800 : 2400, 0.16); }
  tag(transfer) { this.tone(1950, 0.09, 'square', 0.06); if (transfer) this.tone(1950, 0.09, 'square', 0.06, 0.14); } // 교통카드 "삑" / 환승 "삑삑"
  chime() { this.tone(988, 0.5, 'sine', 0.2); this.tone(784, 0.8, 'sine', 0.2, 0.35); }
  // 하차벨 "띵동" (천장 스피커) — 높은 음 → 낮은 음
  bell() { this.tone(1175, 0.55, 'sine', 0.16); this.tone(2350, 0.25, 'sine', 0.03); this.tone(932, 0.9, 'sine', 0.16, 0.34); this.tone(1864, 0.3, 'sine', 0.03, 0.34); }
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
