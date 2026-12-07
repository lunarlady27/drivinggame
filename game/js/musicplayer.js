// 🎵 차 안 음악 플레이어 — 노래는 전부 코드로 직접 합성한 자작곡 (가상의 곡 · 가수 이름)
// 박자에 맞춰 드럼 · 베이스 · 화음 · 멜로디를 미리 예약해서 연주해요 (Web Audio 스케줄러)
const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12); // MIDI → Hz
const MAJ = [0, 2, 4, 5, 7, 9, 11], MIN = [0, 2, 3, 5, 7, 8, 10];

export const SONGS = [
  { t: '빛고을 드라이브 테마', a: '빛고을 밴드', bpm: 118, root: 60, sc: MAJ, prog: [0, 4, 5, 3], q: [[0, 2, 4], [4, 6, 8], [5, 7, 9], [3, 5, 7]], lead: 'square', pad: 'sawtooth', drum: 'pop', bass: 'eighth', seed: 3, mood: '신나는 팝' },
  { t: '밤의 고속도로', a: '네온 시티', bpm: 98, root: 63, sc: MAJ, prog: [3, 2, 1, 0], q: [[0, 2, 4, 6], [0, 2, 4, 6], [0, 2, 4, 6], [0, 2, 4, 6]], lead: 'triangle', pad: 'sawtooth', drum: 'funk', bass: 'funk', seed: 11, mood: '시티팝' },
  { t: '버스 창가에서', a: '로파이 정류장', bpm: 78, root: 65, sc: MAJ, prog: [0, 6, 5, 4], q: [[0, 2, 4, 6], [0, 2, 4, 6], [0, 2, 4, 6], [0, 2, 4, 6]], lead: 'sine', pad: 'triangle', drum: 'lofi', bass: 'half', seed: 21, mood: '잔잔한 로파이' },
  { t: '신나는 출발!', a: '꼬마 기사단', bpm: 132, root: 67, sc: MAJ, prog: [0, 3, 4, 0], q: [[0, 2, 4], [0, 2, 4], [0, 2, 4], [0, 2, 4]], lead: 'square', pad: 'triangle', drum: 'kids', bass: 'quarter', seed: 5, mood: '동요 · 신나는' },
  { t: '빗길 발라드', a: '창가의 비', bpm: 68, root: 57, sc: MIN, prog: [0, 5, 2, 6], q: [[0, 2, 4], [0, 2, 4], [0, 2, 4], [0, 2, 4]], lead: 'sine', pad: 'sine', drum: 'ballad', bass: 'half', seed: 8, mood: '발라드' },
  { t: '네온 레이서', a: '터보 웨이브', bpm: 128, root: 57, sc: MIN, prog: [0, 5, 6, 4], q: [[0, 2, 4], [0, 2, 4], [0, 2, 4], [0, 2, 4]], lead: 'sawtooth', pad: 'sawtooth', drum: 'edm', bass: 'offbeat', seed: 31, mood: '일렉트로닉' },
];
const BARS = 48; // 한 곡 = 48마디 (인트로 4 · A 8 · B 8 · A 8 · B 8 · 브릿지 8 · 아웃트로 4)

function rng(seed) { let s = seed * 9301 + 49297; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); }
// 곡마다 고정된 멜로디 두 개(A · B)를 만들어요: 화음 음 위주로 걷다가 가끔 쉼
function makeMelody(song, variant) {
  const r = rng(song.seed + variant * 17), out = [];
  let deg = 4 + variant * 2;
  for (let bar = 0; bar < 4; bar++) {
    const chord = song.q[bar].map((x) => x + song.prog[bar]);
    for (let s = 0; s < 8; s++) {
      if (r() < (song.bpm > 110 ? 0.18 : 0.32) && s % 2) { out.push(null); continue; }
      if (s % 2 === 0 && r() < 0.6) deg = chord[Math.floor(r() * chord.length)] + 7;
      else deg += [-2, -1, 1, 2][Math.floor(r() * 4)];
      deg = Math.max(5, Math.min(16, deg));
      out.push({ deg, len: r() < 0.25 ? 2 : 1 });
    }
  }
  return out;
}
const degNote = (song, deg, oct = 0) => song.root + oct * 12 + Math.floor(deg / 7) * 12 + song.sc[((deg % 7) + 7) % 7];

export class MusicPlayer {
  constructor(audio) { this.audio = audio; this.i = 0; this.playing = false; this.vol = 0.7; this.timer = null; this.onChange = null; }
  get song() { return SONGS[this.i]; }
  get dur() { return (BARS * 4 * 60) / this.song.bpm; }
  get pos() { return this.playing ? Math.min(this.dur, this.audio.ctx.currentTime - this.t0) : this.pausedAt || 0; }
  ensure() {
    const c = this.audio.ctx; if (!c) return false;
    if (!this.out) {
      this.out = c.createGain(); this.out.gain.value = 0;
      const comp = c.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3;
      this.out.connect(comp); comp.connect(this.audio.master);
      // 노이즈 (드럼용)
      const nb = c.createBuffer(1, c.sampleRate, c.sampleRate), d = nb.getChannelData(0);
      for (let k = 0; k < d.length; k++) d[k] = Math.random() * 2 - 1;
      this.noise = nb;
    }
    return true;
  }
  play(i) {
    this.audio.init && this.audio.init();
    if (!this.ensure()) return;
    if (i !== undefined && i !== this.i) { this.i = (i + SONGS.length) % SONGS.length; this.pausedAt = 0; }
    this.stopSched();
    const c = this.audio.ctx, song = this.song;
    this.melA = makeMelody(song, 0); this.melB = makeMelody(song, 1);
    this.spb = 60 / song.bpm; // 한 박
    const startBeat = Math.floor((this.pausedAt || 0) / this.spb);
    this.t0 = c.currentTime + 0.08 - startBeat * this.spb;
    this.nextBeat = startBeat;
    this.playing = true;
    this.out.gain.cancelScheduledValues(c.currentTime); this.out.gain.setTargetAtTime(this.vol * 0.55, c.currentTime, 0.15);
    this.timer = setInterval(() => this.sched(), 90);
    this.sched();
    this.onChange && this.onChange();
  }
  pause() {
    if (!this.playing) return;
    this.pausedAt = this.pos; this.playing = false; this.stopSched();
    const c = this.audio.ctx; this.out.gain.setTargetAtTime(0, c.currentTime, 0.08);
    this.onChange && this.onChange();
  }
  toggle() { if (this.playing) this.pause(); else this.play(); }
  next() { this.pausedAt = 0; this.play(this.i + 1); }
  prev() { if (this.pos > 4) { this.pausedAt = 0; this.play(); } else { this.pausedAt = 0; this.play(this.i - 1); } }
  setVol(v) { this.vol = v; if (this.playing && this.audio.ctx) this.out.gain.setTargetAtTime(v * 0.55, this.audio.ctx.currentTime, 0.1); }
  stopSched() { if (this.timer) { clearInterval(this.timer); this.timer = null; } }
  // 안내 방송이 나오면 소리를 줄여요
  duck(on) { if (this.playing && this.audio.ctx) this.out.gain.setTargetAtTime((on ? 0.15 : 1) * this.vol * 0.55, this.audio.ctx.currentTime, 0.15); }
  sched() {
    const c = this.audio.ctx, song = this.song, ahead = c.currentTime + 0.35;
    const speaking = typeof speechSynthesis !== 'undefined' && speechSynthesis.speaking;
    if (speaking !== this.ducked) { this.ducked = speaking; this.duck(speaking); }
    while (this.t0 + this.nextBeat * this.spb < ahead) {
      const b = this.nextBeat++, bar = Math.floor(b / 4);
      if (bar >= BARS) { this.pausedAt = 0; this.stopSched(); setTimeout(() => this.play(this.i + 1), 400); return; }
      this.beat(b, this.t0 + b * this.spb);
    }
    this.onTick && this.onTick();
  }
  // ---- 악기 ----
  osc(type, f, t, dur, g, out = this.out, att = 0.01) {
    const c = this.audio.ctx, o = c.createOscillator(), gg = c.createGain();
    o.type = type; o.frequency.value = f;
    gg.gain.setValueAtTime(0.0001, t); gg.gain.exponentialRampToValueAtTime(g, t + att); gg.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(gg); gg.connect(out); o.start(t); o.stop(t + dur + 0.05);
    return o;
  }
  filt(type, f, q = 1) { const c = this.audio.ctx, bq = c.createBiquadFilter(); bq.type = type; bq.frequency.value = f; bq.Q.value = q; bq.connect(this.out); return bq; }
  kick(t, g = 0.9) { const c = this.audio.ctx, o = c.createOscillator(), gg = c.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12); gg.gain.setValueAtTime(g, t); gg.gain.exponentialRampToValueAtTime(0.0001, t + 0.32); o.connect(gg); gg.connect(this.out); o.start(t); o.stop(t + 0.35); }
  nz(t, dur, f, type, g) { const c = this.audio.ctx, s = c.createBufferSource(); s.buffer = this.noise; const gg = c.createGain(); gg.gain.setValueAtTime(g, t); gg.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(gg); gg.connect(this.filt(type, f, 0.8)); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02); }
  snare(t, g = 0.35) { this.nz(t, 0.18, 1800, 'bandpass', g); this.osc('triangle', 190, t, 0.1, g * 0.5); }
  hat(t, g = 0.12, open) { this.nz(t, open ? 0.18 : 0.045, 8000, 'highpass', g); }
  beat(b, t) {
    const song = this.song, bar = Math.floor(b / 4), bt = b % 4, spb = this.spb;
    const sec = bar < 4 ? 'intro' : bar >= BARS - 4 ? 'outro' : bar >= 36 ? 'bridge' : Math.floor((bar - 4) / 8) % 2 ? 'B' : 'A';
    const ci = bar % 4, deg = song.prog[ci], chord = song.q[ci].map((x) => x + deg);
    const full = sec !== 'intro' && sec !== 'outro';
    // 드럼
    const D = song.drum;
    if (full || sec === 'outro') {
      if (D === 'edm') { this.kick(t); this.hat(t + spb / 2, 0.14, true); if (bt % 2) this.snare(t, 0.3); }
      else if (D === 'funk') { if (bt === 0 || bt === 2) this.kick(t, 0.8); if (bt === 2) this.kick(t + spb * 0.75, 0.5); if (bt % 2) this.snare(t, 0.32); for (let k = 0; k < 4; k++) this.hat(t + (k * spb) / 4, k % 2 ? 0.05 : 0.09); }
      else if (D === 'lofi') { if (bt === 0) this.kick(t, 0.6); if (bt === 2) this.kick(t + spb * 0.5, 0.45); if (bt % 2) this.nz(t, 0.14, 1200, 'bandpass', 0.18); this.hat(t + spb * 0.55, 0.05); }
      else if (D === 'ballad') { if (bt === 0) this.kick(t, 0.5); if (bt === 2) this.nz(t, 0.25, 900, 'bandpass', 0.12); }
      else if (D === 'kids') { if (bt % 2 === 0) this.kick(t, 0.7); else this.snare(t, 0.25); this.hat(t + spb / 2, 0.06); }
      else { if (bt % 2 === 0) this.kick(t, 0.8); else this.snare(t, 0.3); this.hat(t, 0.07); this.hat(t + spb / 2, 0.05); }
    } else if (bt === 0 && sec === 'intro' && bar >= 2) this.hat(t, 0.06);
    // 화음 패드 (마디 첫 박)
    if (bt === 0) {
      const pf = this.filt('lowpass', song.pad === 'sawtooth' ? 1400 : 2600);
      for (const d of chord) for (const det of [-6, 6]) { const o = this.osc(song.pad, NOTE(degNote(song, d)), t, spb * 4 * 0.95, full ? 0.035 : 0.045, pf, 0.12); o.detune.value = det; }
    }
    // 베이스
    if (sec !== 'intro' || bar >= 2) {
      const bn = NOTE(degNote(song, deg, -2)), bf = this.filt('lowpass', 600);
      const Bp = song.bass;
      if (Bp === 'eighth') { this.osc('sawtooth', bn, t, spb * 0.45, 0.22, bf); this.osc('sawtooth', bn, t + spb / 2, spb * 0.4, 0.16, bf); }
      else if (Bp === 'funk') { this.osc('square', bn, t, spb * 0.3, 0.2, bf); if (bt === 1 || bt === 3) this.osc('square', bn * 2, t + spb / 2, spb * 0.2, 0.14, bf); }
      else if (Bp === 'offbeat') this.osc('sawtooth', bn, t + spb / 2, spb * 0.4, 0.24, bf);
      else if (Bp === 'quarter') this.osc('triangle', bn, t, spb * 0.8, 0.3, bf);
      else if (bt % 2 === 0) this.osc('sine', bn, t, spb * 1.8, 0.32, bf);
    }
    // 멜로디 (8분음표)
    if (full) {
      const mel = sec === 'B' || sec === 'bridge' ? this.melB : this.melA;
      const lf = this.filt('lowpass', song.lead === 'sawtooth' ? 2600 : 4000);
      for (let h = 0; h < 2; h++) {
        const n = mel[((bar % 4) * 8 + bt * 2 + h) % mel.length]; if (!n) continue;
        const f = NOTE(degNote(song, n.deg + (sec === 'bridge' ? 2 : 0)));
        this.osc(song.lead, f, t + (h * spb) / 2, (spb / 2) * n.len * 0.9, song.lead === 'square' || song.lead === 'sawtooth' ? 0.06 : 0.11, lf, 0.015);
      }
    }
  }
}
