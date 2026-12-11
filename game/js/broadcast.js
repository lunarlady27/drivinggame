// ===================== 📢 버스 방송 =====================
// 정류장 안내 방송 · 기사님 직접 방송 · 라디오 · 광고 방송 — 모두 설정에서 켜고 끄고 문구를 바꿀 수 있어요
// (목소리는 기기의 한국어 음성 합성 · 음악은 직접 합성해서 외부 파일 없음 · 광고 · 뉴스는 모두 가상의 이름)
import { S, save } from './state.js';
// 음성 합성이 없는 브라우저(일부 앱 안 화면)에서도 멈추지 않게
const ttsBusy = () => { try { return typeof speechSynthesis !== 'undefined' && speechSynthesis.speaking; } catch (e) { return false; } };

const $ = (s, r = document) => r.querySelector(s);
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const DEF = {
  stop: true, chime: true,
  stopText: '이번 정류장은 {정류장}입니다. 다음 정류장은 {다음}입니다.',
  arriveText: '{정류장}입니다. 내리실 분은 미리 벨을 눌러 주세요.',
  rate: 1.0, pitch: 1.0,
  ads: true, radio: false, ch: 0, radioVol: 0.5,
  phrases: [
    '출발합니다. 손잡이를 꼭 잡아 주세요.',
    '버스가 흔들립니다. 자리에 앉아 주시거나 손잡이를 잡아 주세요.',
    '내리실 때는 교통카드를 꼭 찍어 주세요. 환승할 수 있어요.',
    '뒷문으로 내려 주세요. 앞문은 타는 문입니다.',
    '잠시 정차하겠습니다. 안전하게 기다려 주세요.',
    '차 안에서 음식을 드시지 마세요.',
    '어르신과 임산부에게 자리를 양보해 주세요.',
    '오늘도 안전 운전하겠습니다. 감사합니다.',
  ],
};
// 가상 광고 (실제 상호 아님)
const ADS = [
  '이번 정류장에서 내리시면 햇살 안경원입니다. 눈이 편안한 하루 되세요.',
  '새봄 한의원, 다음 정류장 바로 앞에 있습니다.',
  '무지개 수학학원, 이번 정류장에서 내리시면 됩니다.',
  '한빛 내과의원, 친절하게 진료합니다. 이번 정류장 앞입니다.',
  '푸른숲 도서관에서 이번 주 그림책 읽어주기 행사가 열립니다.',
  '바른 치과, 이번 정류장에서 내리세요. 아이들도 무섭지 않아요.',
  '버스에서 내릴 때는 오토바이와 자전거를 조심하세요. 안전 캠페인이었습니다.',
];
const NEWS = [
  '뉴스입니다. 오늘 우리 시에 새 어린이 도서관이 문을 열었습니다.',
  '뉴스입니다. 이번 주말 시민 공원에서 가족 걷기 대회가 열립니다.',
  '뉴스입니다. 시내버스 정시 도착률이 지난달보다 좋아졌다고 합니다.',
  '뉴스입니다. 겨울철 빙판길 미끄럼 사고에 주의해 달라는 당부가 나왔습니다.',
];
export function bcSet() { if (!S.settings.bc) S.settings.bc = JSON.parse(JSON.stringify(DEF)); const B = S.settings.bc; for (const k in DEF) if (B[k] === undefined) B[k] = DEF[k]; return B; }

export class Broadcast {
  constructor(audio, app) { this.audio = audio; this.app = app; this.radioT = 0; this.adT = 40; this.music = null; this.open = false; }
  // 목소리 (정류장 안내는 여자 목소리 느낌 · 기사 방송은 낮게)
  voice(text, opts = {}) {
    const B = bcSet();
    if (this.audio.muted || !('speechSynthesis' in window)) return;
    try {
      if (!opts.queue) speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'ko-KR'; u.rate = (opts.rate || 1) * B.rate; u.pitch = (opts.pitch || 1) * B.pitch; u.volume = this.audio.vol;
      const vs = speechSynthesis.getVoices().filter((x) => x.lang && x.lang.startsWith('ko'));
      if (vs.length) u.voice = opts.low ? vs[vs.length - 1] : vs[0];
      if (this.music) this.duck(true); u.onend = () => this.duck(false);
      speechSynthesis.speak(u);
    } catch (e) { /* 음성 미지원 */ }
  }
  dingdong() { const a = this.audio; a.tone(784, 0.55, 'sine', 0.16); a.tone(622, 0.8, 'sine', 0.16, 0.42); }
  // 정류장 안내 (missions 에서 불러요)
  stopAnnounce(st, nx, arrive) {
    const B = bcSet(); if (!B.stop) return false;
    let t = (arrive ? B.arriveText : B.stopText).replace(/\{정류장\}/g, st ? st.name : '').replace(/\{다음\}/g, nx ? nx.name : '종점');
    // 🚇 환승 안내 (정류장 이름으로 짐작)
    const nm = st && st.name ? st.name : '';
    if (/역(\s|$|\.|·|,|\(|앞|입구|광장)/.test(nm + ' ')) t += ' 지하철로 갈아타실 승객께서는 이번 정류장에서 내리시기 바랍니다.';
    else if (/터미널/.test(nm)) t += ' 시외버스와 고속버스로 갈아타실 수 있습니다.';
    else if (/공항/.test(nm)) t += ' 공항으로 가실 승객께서는 이번 정류장에서 내리시기 바랍니다.';
    else if (/병원/.test(nm)) t += ' 병원에 가실 승객께서는 이번 정류장에서 내리시기 바랍니다.';
    if (B.chime) this.dingdong();
    setTimeout(() => this.voice(t), B.chime ? 1100 : 0);
    return true;
  }
  driver(text) { this.audio.tone(1046, 0.18, 'sine', 0.12); this.audio.tone(1318, 0.3, 'sine', 0.12, 0.18); setTimeout(() => this.voice(text, { pitch: 0.82, rate: 0.95, low: true }), 550); }
  // 정류장 사이 광고 (가끔)
  tick(dt, busOn, env) {
    const B = bcSet();
    if (busOn && B.ads) { this.adT -= dt; if (this.adT <= 0) { this.adT = 70 + Math.random() * 60; if (!ttsBusy()) this.voice(ADS[Math.floor(Math.random() * ADS.length)], { rate: 1.05 }); } }
    // 라디오
    if (B.radio && !this.audio.muted) {
      if (!this.music) this.startMusic();
      this.radioT -= dt;
      if (this.radioT <= 0) {
        this.radioT = 45 + Math.random() * 40;
        if (!ttsBusy()) {
          const ch = B.ch;
          if (ch === 1) this.voice(this.traffic(), { rate: 1.08, queue: true });
          else if (ch === 2) this.voice(NEWS[Math.floor(Math.random() * NEWS.length)] + ' ' + this.weather(env), { queue: true });
          else this.voice(`빛고을 FM, 지금 시각 ${Math.floor(env.hour)}시 ${Math.floor((env.hour % 1) * 60)}분입니다. 좋은 음악 이어서 들려 드릴게요.`, { queue: true });
        }
      }
    } else if (this.music) this.stopMusic();
  }
  traffic() {
    const W = this.app.W, roads = [...new Set((W.edges || []).filter((e) => e.name && e.osm <= 3).slice(0, 400).map((e) => e.name))];
    const r = roads[Math.floor(Math.random() * roads.length)] || '시내 도로';
    const st = ['차량 흐름이 원활합니다', '퇴근길 차량이 조금 늘었습니다', '공사 구간이 있어 서행하고 있습니다', '교차로 부근 정체가 있습니다'][Math.floor(Math.random() * 4)];
    return `교통 정보입니다. 지금 ${r} 방향은 ${st}. 안전 운전하세요.`;
  }
  weather(env) { const w = env && env.weather; return w === 'rain' ? '지금 비가 오고 있습니다. 우산 챙기세요.' : w === 'snow' ? '눈이 내리고 있어 길이 미끄럽습니다.' : '오늘 날씨는 맑겠습니다.'; }
  // 라디오 음악: 부드러운 코드 진행을 직접 합성 (저작권 없는 자작 음악)
  startMusic() {
    const c = this.audio.ctx; if (!c) return;
    const g = c.createGain(); g.gain.value = 0; g.connect(this.audio.master);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800; lp.connect(g);
    const chords = [[261.6, 329.6, 392], [220, 261.6, 329.6], [174.6, 220, 261.6], [196, 246.9, 293.7]];
    let i = 0, stopped = false;
    const play = () => {
      if (stopped) return;
      const t0 = c.currentTime, ch = chords[i++ % chords.length];
      for (const f of ch) for (const det of [-3, 3]) {
        const o = c.createOscillator(), og = c.createGain(); o.type = 'triangle'; o.frequency.value = f; o.detune.value = det;
        og.gain.setValueAtTime(0.0001, t0); og.gain.exponentialRampToValueAtTime(0.05, t0 + 0.3); og.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.3);
        o.connect(og); og.connect(lp); o.start(t0); o.stop(t0 + 2.4);
      }
      // 멜로디 한두 음
      for (let k = 0; k < 4; k++) { const o = c.createOscillator(), og = c.createGain(); o.type = 'sine'; o.frequency.value = ch[k % 3] * 2 * (k === 3 ? 1.122 : 1); const t = t0 + k * 0.5; og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.035, t + 0.03); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.45); o.connect(og); og.connect(lp); o.start(t); o.stop(t + 0.5); }
      this.music.timer = setTimeout(play, 2000);
    };
    this.music = { g, stop: () => { stopped = true; clearTimeout(this.music && this.music.timer); g.gain.setTargetAtTime(0, c.currentTime, 0.2); setTimeout(() => g.disconnect(), 800); } };
    g.gain.setTargetAtTime(bcSet().radioVol * 0.9, c.currentTime, 0.5);
    play();
  }
  stopMusic() { if (this.music) { this.music.stop(); this.music = null; } }
  duck(on) { if (this.music && this.audio.ctx) this.music.g.gain.setTargetAtTime(on ? 0.12 * bcSet().radioVol : bcSet().radioVol * 0.9, this.audio.ctx.currentTime, 0.2); }

  // ---------- 방송 판 (화면) ----------
  toggle() {
    let el = $('#bcpanel');
    if (el && !el.classList.contains('hidden')) { el.classList.add('hidden'); return; }
    if (!el) { el = document.createElement('div'); el.id = 'bcpanel'; document.body.appendChild(el); }
    el.classList.remove('hidden');
    this.render(el);
  }
  render(el) {
    const B = bcSet();
    const CH = ['🎵 음악', '🚦 교통', '📰 뉴스'];
    el.innerHTML = `<div class="bc-head"><b>📢 버스 방송</b><button class="bc-x">✕</button></div>
      <div class="bc-sec"><h4>🧑‍✈️ 기사님 방송 (누르면 바로 방송)</h4><div class="bc-ph">${B.phrases.map((p, i) => `<button data-ph="${i}">${esc(p)}</button>`).join('')}</div>
        <div class="bc-own"><input id="bc-in" maxlength="80" placeholder="직접 쓰기: 예) 비가 와서 바닥이 미끄러워요"><button id="bc-say">📢 방송</button><button id="bc-add" title="자주 쓰는 방송에 추가">＋</button></div></div>
      <div class="bc-sec"><h4>🚏 정류장 안내 방송</h4>
        <label class="bc-tg"><input type="checkbox" id="bc-stop" ${B.stop ? 'checked' : ''}> 켜기</label><label class="bc-tg"><input type="checkbox" id="bc-chime" ${B.chime ? 'checked' : ''}> 딩동 소리</label>
        <label class="bc-txt">문구 <input id="bc-stext" value="${esc(B.stopText)}"></label><small>{정류장} {다음} 자리에 정류장 이름이 들어가요</small>
        <label class="bc-txt">빠르기 <input type="range" id="bc-rate" min="0.7" max="1.4" step="0.05" value="${B.rate}"></label>
        <label class="bc-txt">목소리 높이 <input type="range" id="bc-pitch" min="0.6" max="1.5" step="0.05" value="${B.pitch}"></label>
        <button id="bc-test">▶ 들어 보기</button></div>
      <div class="bc-sec"><h4>📻 라디오</h4><label class="bc-tg"><input type="checkbox" id="bc-radio" ${B.radio ? 'checked' : ''}> 켜기</label>
        <div class="bc-ch">${CH.map((n, i) => `<button data-ch="${i}" class="${B.ch === i ? 'sel' : ''}">${n}</button>`).join('')}</div>
        <label class="bc-txt">음량 <input type="range" id="bc-rvol" min="0" max="1" step="0.05" value="${B.radioVol}"></label></div>
      <div class="bc-sec"><h4>📣 광고 방송</h4><label class="bc-tg"><input type="checkbox" id="bc-ads" ${B.ads ? 'checked' : ''}> 정류장 사이에 가끔 (가상 가게)</label></div>
      <button id="bc-reset" class="bc-reset">기본값으로</button>`;
    const sv = () => save();
    el.querySelector('.bc-x').onclick = () => el.classList.add('hidden');
    el.querySelectorAll('[data-ph]').forEach((b) => b.onclick = () => this.driver(B.phrases[Number(b.dataset.ph)]));
    $('#bc-say', el).onclick = () => { const t = $('#bc-in', el).value.trim(); if (t) this.driver(t); };
    $('#bc-add', el).onclick = () => { const t = $('#bc-in', el).value.trim(); if (t && !B.phrases.includes(t)) { B.phrases.push(t); sv(); this.render(el); } };
    $('#bc-in', el).onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') $('#bc-say', el).click(); };
    $('#bc-stext', el).onkeydown = (e) => e.stopPropagation();
    const chk = (id, k, after) => { $(id, el).onchange = (e) => { B[k] = e.target.checked; sv(); if (after) after(); }; };
    chk('#bc-stop', 'stop'); chk('#bc-chime', 'chime'); chk('#bc-ads', 'ads'); chk('#bc-radio', 'radio', () => { this.radioT = 1.5; });
    $('#bc-stext', el).onchange = (e) => { B.stopText = e.target.value || DEF.stopText; sv(); };
    $('#bc-rate', el).oninput = (e) => { B.rate = Number(e.target.value); sv(); };
    $('#bc-pitch', el).oninput = (e) => { B.pitch = Number(e.target.value); sv(); };
    $('#bc-rvol', el).oninput = (e) => { B.radioVol = Number(e.target.value); this.duck(false); sv(); };
    el.querySelectorAll('[data-ch]').forEach((b) => b.onclick = () => { B.ch = Number(b.dataset.ch); B.radio = true; this.radioT = 1; sv(); this.render(el); });
    $('#bc-test', el).onclick = () => this.stopAnnounce({ name: '광주광역시청' }, { name: '상무역' });
    $('#bc-reset', el).onclick = () => { S.settings.bc = JSON.parse(JSON.stringify(DEF)); sv(); this.render(el); };
  }
}
