// ===================== 🚇 지하철: 직접 운전하기 · 역에 들어가 타기 =====================
// 선로는 실제 노선 모양(metroline.js), 모형은 metrobuild.js. 여기는 움직임 · 신호 · 문 · 승객 · 화면 단추.
import * as THREE from 'three';
import { clamp, canvasTex, won, mulberry } from './util.js';
import { SUBWAY } from './subway.js';
import { railLines, transfersAt, planTrip, stationList, expressSet, expressName, expressReal, lineLabel, lineNo, hsrFare, CITY_KO, isLoop, dirName, dirLabel, stn, setHsrScale, hsrScale, dur } from './railnet.js';
import { metroLine, T0, TI, PLAT } from './metroline.js';
import { buildTrack, buildStation, TrainModel, disposeGroup, pedMesh, pedPose, person, signMat, outLight, HL, FLOOR, CEIL, CONC, TRAIN_DOORS, trainDoors, carDoors, GB, matV, lodGeo, setPedQ } from './metrobuild.js';

const F = '"Noto Sans KR", "Apple SD Gothic Neo", sans-serif', KMH = 3.6, FARE = 1250;
const AMAX = 1.15, AKNEE = 14, BMAX = 1.0, EBK = 1.25; // 가속 4.1 km/h/s (시속 50km까지 힘껏) · 상용제동 3.6 · 비상제동 4.5 km/h/s
const RANKS = [[0, '수습 기관사', '🔰'], [1500, '기관사', '🚇'], [5000, '선임 기관사', '⭐'], [12000, '베테랑 기관사', '🌟'], [25000, '명장 기관사', '👑']]; // 🏅 운전 점수가 쌓이면 등급이 올라요
const rankOf = (xp) => { let k = 0; for (let i = 0; i < RANKS.length; i++) if (xp >= RANKS[i][0]) k = i; return { k, name: RANKS[k][1], ico: RANKS[k][2], lo: RANKS[k][0], hi: RANKS[k + 1] ? RANKS[k + 1][0] : null }; };
const NOTCH = ['P4', 'P3', 'P2', 'P1', 'N', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'EB']; // 주간제어기 칸 (위 = 힘, 아래 = 제동)
const val = (i) => (i < 4 ? 4 - i : i === 4 ? 0 : i === 12 ? -8 : 4 - i); // P4=4 … N=0 … B7=-7, EB=-8
const CSS = `
#mt3{position:fixed;inset:0;z-index:60;font-family:${F};color:#fff;user-select:none;-webkit-user-select:none;touch-action:none;overflow:hidden}
#mt3.hidden{display:none} body.metro3>*:not(#mt3):not(#game):not(#modal):not(script):not(style){display:none!important}
#mt3 .m3-pad{position:absolute;inset:0;touch-action:none}
#mt3 .m3-card{position:absolute;background:linear-gradient(180deg,rgba(16,24,34,.86),rgba(9,14,21,.86));border:1px solid rgba(255,255,255,.1);border-radius:16px;box-shadow:0 8px 26px rgba(0,0,0,.35)}
#mt3 .m3-next{left:14px;top:12px;padding:10px 16px 11px;min-width:230px;max-width:36vw}
#mt3 .m3-next small{display:block;font-size:12px;color:#a9bccd;font-weight:700} #mt3 .m3-next b{display:block;font-size:25px;line-height:1.2;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#mt3 .m3-next .m3-bar{height:6px;border-radius:4px;background:rgba(255,255,255,.14);margin-top:7px;overflow:hidden} #mt3 .m3-next .m3-bar i{display:block;height:100%;width:0;background:var(--lc)}
#mt3 .m3-next em{font-style:normal;font-size:13px;color:#d9e6f1;font-weight:700}
#mt3 .m3-spd{left:50%;top:12px;transform:translateX(-50%);padding:6px 20px 8px;text-align:center;display:flex;align-items:center;gap:16px}
#mt3 .m3-spd b{font-size:46px;font-weight:900;line-height:1;min-width:70px;display:inline-block;text-align:right;font-variant-numeric:tabular-nums} #mt3 .m3-spd span{font-size:12px;color:#a9bccd;font-weight:700}
#mt3 .m3-spd .m3-lim{width:46px;height:46px;border-radius:50%;background:#fff;border:6px solid #e0352b;color:#14202c;font-weight:900;font-size:19px;display:flex;align-items:center;justify-content:center;box-sizing:border-box}
#mt3 .m3-spd .m3-nt{font-size:22px;font-weight:900;min-width:44px;padding:5px 8px;border-radius:9px;background:rgba(255,255,255,.1)}
#mt3 .m3-gauge{left:50%;top:86px;transform:translateX(-50%);width:min(430px,46vw);padding:9px 16px 10px;text-align:center} #mt3 .m3-gauge .m3-rail{position:relative;height:16px;border-radius:9px;background:linear-gradient(90deg,#33414f 0 60%,#1f7a4c 60% 72%,#35d977 72% 80%,#1f7a4c 80% 86%,#8f2f2a 86%)}
#mt3 .m3-gauge .m3-rail i{position:absolute;top:-5px;width:6px;height:26px;margin-left:-3px;border-radius:3px;background:#fff;box-shadow:0 0 8px #000} #mt3 .m3-gauge b{font-size:17px;font-weight:900} #mt3 .m3-gauge.hidden,#mt3 .hidden{display:none}
#mt3 .m3-top{position:absolute;right:14px;top:12px;display:flex;gap:9px} #mt3 button{font-family:${F};border:0;color:#fff;font-weight:800;cursor:pointer;touch-action:manipulation}
#mt3 .m3-rb{height:46px;min-width:46px;padding:0 14px;border-radius:14px;background:linear-gradient(180deg,rgba(52,66,82,.92),rgba(24,33,44,.92));border:1px solid rgba(255,255,255,.12);font-size:15px}
#mt3 .m3-rb.on{background:linear-gradient(180deg,#2fbf9f,#158a72)}
#mt3 .m3-lever{left:16px;bottom:14px;width:112px;padding:9px 8px;touch-action:none} #mt3 .m3-lever .m3-slot{position:relative;border-radius:12px;background:#0a0f15;box-shadow:inset 0 2px 9px #000;overflow:hidden}
#mt3 .m3-lever .m3-n{height:var(--nh);display:flex;align-items:center;justify-content:flex-end;padding-right:12px;font-size:13px;font-weight:800;color:#6f8294;border-bottom:1px solid rgba(255,255,255,.04);box-sizing:border-box} #mt3 .m3-lever .m3-n.p{color:#58c7ff}#mt3 .m3-lever .m3-n.b{color:#ffb357}#mt3 .m3-lever .m3-n.e{color:#ff5a4d}#mt3 .m3-lever .m3-n.on{color:#fff;background:rgba(255,255,255,.1)}
#mt3 .m3-lever .m3-knob{position:absolute;left:5px;width:56px;height:calc(var(--nh) + 12px);margin-top:-6px;border-radius:11px;background:linear-gradient(180deg,#f2f5f7,#8d99a5 48%,#59646f 52%,#aab4be);box-shadow:0 5px 14px rgba(0,0,0,.6);pointer-events:none}
#mt3 .m3-btns{position:absolute;right:16px;bottom:16px;display:grid;grid-template-columns:repeat(3,auto);gap:10px;justify-items:stretch}
#mt3 .m3-bb{min-width:104px;height:66px;border-radius:17px;font-size:15px;background:linear-gradient(180deg,rgba(58,73,90,.94),rgba(26,36,48,.94));border:1px solid rgba(255,255,255,.13);line-height:1.2} #mt3 .m3-bb i{display:block;font-style:normal;font-size:20px}
#mt3 .m3-bb.go{background:linear-gradient(180deg,#38d08a,#178a56);animation:mtp 1.1s infinite} #mt3 .m3-bb.cl{background:linear-gradient(180deg,#ffb04a,#c9741a);animation:mtp 1.1s infinite} #mt3 .m3-bb:disabled{opacity:.42;animation:none} @keyframes mtp{50%{filter:brightness(1.35)}}
#mt3 .m3-msg{position:absolute;left:50%;top:27%;transform:translateX(-50%);padding:11px 22px;border-radius:14px;background:rgba(8,13,20,.84);font-size:18px;font-weight:800;text-align:center;width:max-content;max-width:72vw;transition:opacity .35s;pointer-events:none;border:1px solid rgba(255,255,255,.12)}
#mt3 .m3-joy{position:absolute;left:34px;bottom:30px;width:142px;height:142px;border-radius:50%;background:rgba(14,22,31,.5);border:2px solid rgba(255,255,255,.2);touch-action:none} #mt3 .m3-joy i{position:absolute;left:50%;top:50%;width:62px;height:62px;margin:-31px;border-radius:50%;background:linear-gradient(180deg,#f4f7f9,#9aa6b2);box-shadow:0 5px 14px rgba(0,0,0,.5);pointer-events:none}
#mt3 .m3-act{position:absolute;right:26px;bottom:34px;min-width:150px;height:76px;padding:0 24px;border-radius:22px;font-size:19px;background:linear-gradient(180deg,#38d08a,#178a56);border:1px solid rgba(255,255,255,.2)} 
#mt3 .m3-side{position:absolute;right:26px;bottom:122px;display:flex;gap:9px}
#mt3 .m3-menu{position:absolute;inset:0;background:linear-gradient(160deg,#0d1722,#0a1f1c);display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:14px;padding:20px;box-sizing:border-box;overflow:auto} #mt3 .m3-menu>:first-child{margin-top:auto} #mt3 .m3-menu>:last-child{margin-bottom:auto} #mt3 .m3-menu h2{margin:0;font-size:30px;font-weight:900} #mt3 .m3-menu p{margin:0;color:#a9bccd;font-size:15px;font-weight:600;text-align:center;max-width:680px;line-height:1.55}
#mt3 .m3-menu .m3-row{display:flex;flex-wrap:wrap;gap:9px;justify-content:center;max-width:920px;flex-shrink:0} #mt3 .m3-chip{padding:10px 15px;border-radius:13px;background:rgba(255,255,255,.08);border:2px solid transparent;font-size:15px} #mt3 .m3-chip.on{border-color:var(--lc,#2fbf9f);background:rgba(255,255,255,.17)}
#mt3 .m3-big{padding:15px 38px;border-radius:17px;font-size:20px;background:linear-gradient(180deg,#38d08a,#178a56)} #mt3 .m3-stat{display:grid;grid-template-columns:repeat(4,auto);gap:10px 26px;font-size:15px;color:#a9bccd;text-align:center} #mt3 .m3-stat b{display:block;font-size:26px;color:#fff}
#mt3 .m3-fade{position:absolute;inset:0;background:#000;opacity:0;pointer-events:none;transition:opacity .35s}
#mt3 .m3-nav{left:14px;top:118px;padding:9px 14px 10px;max-width:min(430px,44vw);border-color:rgba(88,199,255,.35)} #mt3 .m3-nav small{display:block;font-size:12px;color:#8fd0ff;font-weight:800} #mt3 .m3-nav b{display:block;font-size:17px;line-height:1.3;font-weight:900} #mt3 .m3-nav em{display:block;font-style:normal;font-size:12.5px;color:#c6d6e4;font-weight:700;margin-top:3px;line-height:1.45}
#mt3 .m3-nav.alert{border-color:#ffb33a;box-shadow:0 0 0 2px rgba(255,179,58,.35),0 8px 26px rgba(0,0,0,.35)} #mt3 .m3-nav i.dot{display:inline-block;min-width:19px;height:19px;padding:0 5px;box-sizing:border-box;border-radius:10px;font-style:normal;font-size:11px;font-weight:900;line-height:19px;text-align:center;color:#fff;margin-right:4px;vertical-align:1px}
#mt3 .m3-in{font-family:${F};font-size:16px;font-weight:700;padding:10px 14px;border-radius:13px;border:2px solid rgba(255,255,255,.18);background:rgba(255,255,255,.08);color:#fff;min-width:210px;outline:none} #mt3 .m3-in::placeholder{color:#8ea2b5}
#mt3 .m3-chip i.dot{display:inline-block;width:11px;height:11px;border-radius:50%;margin-right:3px;vertical-align:0} #mt3 .m3-chip small{font-size:11px;color:#9fb2c4;margin-left:4px;font-weight:700}
#mt3 .m3-plan{max-width:760px;text-align:left;font-size:15px;line-height:1.7;background:rgba(255,255,255,.06);border-radius:14px;padding:10px 16px;font-weight:700} #mt3 .m3-plan b{color:#ffd84a}
@media (max-height:520px){#mt3 .m3-joy{width:118px;height:118px;left:22px;bottom:18px}#mt3 .m3-bb{height:56px;min-width:90px;font-size:13.5px}#mt3 .m3-gauge{top:78px}#mt3 .m3-next b{font-size:21px}#mt3 .m3-spd b{font-size:38px;min-width:58px}#mt3 .m3-menu{justify-content:flex-start}}
`;
const $ = (s, p) => (p || document).querySelector(s);

export class Metro3D {
  get lab() { return { lodGeo, person, pedMesh, matV, THREE, railLines, transfersAt, planTrip, stationList }; } // 살펴보기용
  constructor(app) { // app: { renderer, audio, S, save, view, onExit(line, stIdx), onClose(), quest, lite }
    this.app = app; this.on = false; this.keys = {}; this.t = 0;
  }
  // ---------- 켜고 끄기 ----------
  boot() {
    if (this.scene) return; setPedQ(this.app.lite ? 0.06 : 0.03);
    this.scene = new THREE.Scene(); this.scene.userData.noWarp = true; this.scene.fog = new THREE.Fog(0x05070a, 25, 430); this.scene.background = new THREE.Color(0x05070a);
    this.cam = new THREE.PerspectiveCamera(66, innerWidth / innerHeight, 0.06, 900); this.cam.rotation.order = 'YXZ';
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const el = this.el = document.createElement('div'); el.id = 'mt3'; el.className = 'hidden'; document.body.appendChild(el);
    this.fadeEl = document.createElement('div'); this.fadeEl.className = 'm3-fade';
    addEventListener('keydown', (e) => this.key(e, true), true); addEventListener('keyup', (e) => this.key(e, false), true);
  }
  open() { this.boot(); this.on = true; globalThis.__hsN = (this.app.S.settings && this.app.S.settings.hsN) === 18 ? 18 : 8; this.el.classList.remove('hidden'); document.body.classList.add('metro3'); this.keys = {}; this.shake = 0; this.app.audio.init && this.app.audio.init(); this.sndInit(); }
  close() {
    this.on = false; this.clear(); this.snd(0, 0, 0); this.el.classList.add('hidden'); this.el.innerHTML = ''; document.body.classList.remove('metro3'); try { speechSynthesis.cancel(); } catch (e) { /* 음성 없음 */ }
  }
  clear() { for (const k of ['chunks', 'stations']) { if (this[k]) for (const v of this[k].values()) disposeGroup(v.g || v); this[k] = new Map(); } for (const t of this.trains || []) t.model.remove(); this.trains = []; for (const k of ['cabG', 'inG']) if (this[k]) { if (this[k].parent) this[k].parent.remove(this[k]); this[k] = null; } this.boards = null; this.inPeds = []; }
  setLine(L) {
    this.clear(); this.ML = metroLine(L); this.el.style.setProperty('--lc', this.ML.color); this.rnd = mulberry((Date.now() & 0xffff) | 1); this.plan(); this.boards = {};
    this.lcd = this.dyn(512, 150); this.lcdM = signMat(this.lcd.tex); this.scr = this.dyn(512, 102); this.scrM = signMat(this.scr.tex); this.signD = this.dyn(512, 92); this.signM = signMat(this.signD.tex);
    for (const d of [1, -1]) { const b = this.boards[d] = this.dyn(512, 116); b.mat = signMat(b.tex); } this.board(1); this.board(-1);
  }
  dyn(w, h) { const tex = canvasTex(w, h, () => {}); tex.generateMipmaps = true; return { tex, g: tex.image.getContext('2d'), w, h, k: '' }; }
  // 시간표: 자동운전이 달리는 시간을 미리 계산 (역마다 도착 시각)
  plan() { const M = this.ML, n = M.st.length; this.runT = []; this.legC = {}; for (let i = 0; i + 1 < n; i++) { let s = M.st[i].s, v = 0, t = 0; const e = M.st[i + 1].s; while (e - s > 0.3 && t < (M.ktx ? 5400 : 600)) { const h = M.ktx && e - s > 6000 && v > 20 ? 1 : 0.25; v = Math.max(0.2, v + clamp((this.vAim(s, e, 1, v) - v) / 0.8, -0.9, this.aMax(v)) * h); s += v * h; t += h; } this.runT.push(Math.round(M.ktx ? t * 1.035 + 12 : t + 4)); } }
  setFast(v) { this.fast = v !== undefined ? v : ((+this.fast || 0) + 1) % (this.ML && this.ML.ktx ? 3 : 2); const b = this.u && this.u.fast; if (b) { b.classList.toggle('on', !!this.fast); b.textContent = this.fast === 2 ? '⏩ 8배' : this.fast ? '⏩ 3배' : '⏩ 빨리'; } } // 빨리 감기: 3배 (고속열차는 8배까지)
  aMax(v) { const M = this.ML; return M && M.ktx ? (M.L.real ? (v < 24 ? 0.52 : 12.5 / v) : v < 45 ? 1.25 : 1.25 * 45 / v) : v < AKNEE ? AMAX : AMAX * AKNEE / v; } // 고속열차: 실제 거리일 땐 실제 힘 (시속 300km까지 5~6분 · 20km쯤), 줄인 거리일 땐 훨씬 센 힘
  vAim(s, e, dir, v) { // 자동운전 목표 속도: 제한속도 · 앞쪽 느린 곳 · 멈출 자리
    const M = this.ML, hs = M.ktx, D1 = hs ? 2600 : 280, dd = hs ? 200 : 40, bk = hs ? 0.98 : 0.72; let a = M.limit(s) - 2.5; for (let d = dd; d <= D1; d += dd) { const l = (M.limit(s + dir * d) - 2.5) / KMH; a = Math.min(a, Math.sqrt(l * l + 2 * (hs ? 0.85 : 0.7) * Math.max(0, d - 12)) * KMH); }
    const r = Math.max(0, (e - s) * dir); void v; return Math.min(a / KMH, r > 6 ? Math.sqrt(2 * bk * Math.max(0, r - 0.6)) + 0.25 : Math.max(0.12, Math.sqrt(2 * 0.45 * r)));
  }

  // ---------- 첫 화면: 노선 고르기 ----------
  menu(kind = 'drive') {
    this.open(); this.mode = 'menu'; const el = this.el; setHsrScale((this.app.S.settings && this.app.S.settings.hsrScale) || 1); globalThis.__hsN = (this.app.S.settings && this.app.S.settings.hsN) === 18 ? 18 : 8; let LS = railLines(), sel = this.selL && LS.includes(this.selL) ? this.selL : LS.find((l) => l.city === 'gwangju') || LS[0], dir = 1, from = 0, exp = false;
    let city = this.selCity || (sel.ktx ? 'ktx' : sel.city), pick = null, flt = null, find = ''; // 타기: 도시 → 역 (노선은 보기 좋게 거르는 용도일 뿐, 어느 노선이든 갈아탈 수 있어요)
    const more = () => [['seoul', '서울'], ['busan', '부산'], ['daegu', '대구'], ['daejeon', '대전'], ['incheon', '인천']].filter(([c]) => this.app.loadCity && !LS.some((l) => l.city === c)).map(([c, k]) => `<button class="m3-chip" data-c="${c}" style="opacity:.75">＋ ${k}</button>`).join('');
    const head = () => `<h2>🚇 지하철 · 🚄 KTX</h2><div class="m3-row"><button class="m3-chip ${kind === 'drive' ? 'on' : ''}" data-k="drive">🚆 직접 운전하기</button><button class="m3-chip ${kind !== 'drive' ? 'on' : ''}" data-k="ride">🚶 역에 들어가 타기</button></div>`;
    // 🕒 고속선 역 사이 거리: 실제 그대로(기본) 또는 줄여서 빨리
    const scaleRow = () => { const Lx = sel && sel.ktx ? sel : LS.find((l) => l.id === 'KGB') || LS.find((l) => l.ktx); if (!Lx) return ''; return `<div class="m3-row"><span style="color:#9fb2c4;font-size:13px;font-weight:700;align-self:center">🕒 역 사이 거리</span>${[[1, '실제 그대로'], [2, '½'], [4, '¼'], [8, '⅛ 빨리']].map(([k, n]) => `<button class="m3-chip ${hsrScale() === k ? 'on' : ''}" data-hs="${k}" style="--lc:#ffd84a">${n}</button>`).join('')}<small style="color:#ffd84a;align-self:center;font-weight:700">${Lx.st[0].name} → ${Lx.st[Lx.st.length - 1].name} 약 ${dur(Lx.T)}</small></div><div class="m3-row"><span style="color:#9fb2c4;font-size:13px;font-weight:700;align-self:center">🚄 열차 길이</span>${[[8, '8칸'], [18, '18칸 (길어요)']].map(([k, n]) => `<button class="m3-chip ${(globalThis.__hsN || 8) === k ? 'on' : ''}" data-hn="${k}" style="--lc:#ffd84a">${n}</button>`).join('')}</div>`; };
    const bind = () => {
      el.querySelectorAll('[data-hn]').forEach((b) => (b.onclick = () => { const k = +b.dataset.hn === 18 ? 18 : 8; globalThis.__hsN = k; if (this.app.S.settings) { this.app.S.settings.hsN = k; this.app.save && this.app.save(); } draw(); }));
      el.querySelectorAll('[data-hs]').forEach((b) => (b.onclick = () => { const k = +b.dataset.hs, id = sel && sel.ktx ? sel.id : null, fid = flt && flt.ktx ? flt.id : null; if (this.app.S.settings) { this.app.S.settings.hsrScale = k; this.app.save && this.app.save(); } if (!setHsrScale(k)) return; LS = railLines(); if (id) sel = this.selL = LS.find((l) => l.ktx && l.id === id) || LS[0]; if (fid) flt = LS.find((l) => l.ktx && l.id === fid) || null; this.navTo = null; this.navP = null; draw(); }));
      el.querySelectorAll('[data-c]').forEach((b) => (b.onclick = () => { const c = b.dataset.c; b.textContent = '받는 중…'; b.disabled = true; this.app.loadCity(c).then(() => { const l = SUBWAY.lines.find((q) => q.city === c); if (!this.on || this.mode !== 'menu') return; if (l) { sel = this.selL = l; city = this.selCity = c; from = 0; pick = null; flt = null; } draw(); }); }));
      el.querySelectorAll('[data-k]').forEach((b) => (b.onclick = () => { kind = b.dataset.k; from = 0; draw(); }));
      $('[data-x]', el).onclick = () => { this.close(); this.app.onClose(); };
    };
    const draw = () => {
      LS = railLines(); if (!LS.includes(sel)) sel = LS[0];
      if (kind === 'drive') {
        const M = metroLine(sel), n = M.st.length, X = expressSet(sel), EX = exp && X; let seq = M.st.map((s, i) => i); if (dir < 0) seq.reverse(); const skipN = X ? n - X.size : 0; if (EX) seq = seq.filter((i) => X.has(i)); from = clamp(from, 0, seq.length - 2); const xp = this.app.S.metroXp || 0, rk = rankOf(xp); el.style.setProperty('--lc', sel.color);
        el.innerHTML = `<div class="m3-menu">${head()}<p>진짜 노선 그대로! 힘(P)과 제동(B) 손잡이로 달리고, 정지선에 딱 맞춰 세운 뒤 문을 열어 주세요.${sel.ktx ? ' <b style="color:#ffd84a">고속열차는 시속 300km까지 달려요. 힘 · 역 사이 거리 · 걸리는 시간 모두 실제 그대로예요.</b>' : ''}</p>${sel.ktx ? scaleRow() : ''}
        <div class="m3-row">${LS.map((l, i) => `<button class="m3-chip ${l === sel ? 'on' : ''}" data-l="${i}" style="--lc:${l.color}"><span style="color:${l.color}">●</span> ${lineLabel(l)}</button>`).join('')}${more()}</div>
        <div class="m3-row"><button class="m3-chip ${dir > 0 ? 'on' : ''}" data-d="1">${dirLabel(sel, 1, 0)}</button><button class="m3-chip ${dir < 0 ? 'on' : ''}" data-d="-1">${dirLabel(sel, -1, n - 1)}</button></div>
        ${X ? `<div class="m3-row"><button class="m3-chip ${EX ? '' : 'on'}" data-e="0">🚇 일반 · 모든 역</button><button class="m3-chip ${EX ? 'on' : ''}" data-e="1" style="--lc:#ffd84a">⚡ ${expressName(sel)} · ${skipN}개 역 통과</button>${EX && !expressReal(sel) ? '<small style="color:#9fb2c4;align-self:center">이 노선의 급행은 게임에서만 다녀요</small>' : ''}</div>` : ''}
        <div class="m3-row"><small style="color:#ffd84a;font-weight:800;align-self:center">${rk.ico} ${rk.name}</small><small style="color:#9fb2c4;align-self:center">${rk.hi ? `다음 등급까지 ${rk.hi - xp}점` : '최고 등급!'}</small></div>
        <p>어느 역에서 출발할까요?${EX ? ' <b style="color:#ffd84a">(급행이 서는 역)</b>' : ''}</p><div class="m3-row" style="max-height:max(31vh,150px);overflow:auto">${seq.slice(0, seq.length - 1).map((i, k) => `<button class="m3-chip ${k === from ? 'on' : ''}" data-s="${k}">${M.st[i].name}</button>`).join('')}</div>
        <div class="m3-row"><button class="m3-chip" data-x>← 돌아가기</button><button class="m3-big" data-go>운전 시작</button></div></div>`;
        bind(); el.querySelectorAll('[data-l]').forEach((b) => (b.onclick = () => { sel = this.selL = LS[+b.dataset.l]; from = 0; draw(); })); el.querySelectorAll('[data-d]').forEach((b) => (b.onclick = () => { dir = +b.dataset.d; from = 0; draw(); })); el.querySelectorAll('[data-e]').forEach((b) => (b.onclick = () => { exp = b.dataset.e === '1'; from = 0; draw(); }));
        el.querySelectorAll('[data-s]').forEach((b) => (b.onclick = () => { from = +b.dataset.s; el.querySelectorAll('[data-s]').forEach((q) => q.classList.toggle('on', q === b)); }));
        $('[data-go]', el).onclick = () => this.startDrive(sel, dir, seq[from], EX); return;
      }
      // 🚶 타기: 도시를 고르고 역을 골라요. 들어간 뒤에는 어느 노선이든 타고 갈아탈 수 있어요
      const cities = [...new Set(LS.map((l) => (l.ktx ? 'ktx' : l.city)))]; if (!cities.includes(city)) city = cities[0];
      const CL = LS.filter((l) => (l.ktx ? 'ktx' : l.city) === city); if (flt && !CL.includes(flt)) flt = null;
      const all = stationList().filter((o) => o.city === city), list = all.filter((o) => (!flt || o.nodes.some((q) => q.L === flt)) && (!find || o.name.includes(find)));
      if (!pick || !all.includes(pick)) pick = all.find((o) => pick && o.name === pick.name) || (flt ? list[0] : all[Math.min(3, all.length - 1)]) || all[0];
      const dots = (o) => o.nodes.map((q) => `<i class="dot" style="background:${q.L.color}"></i>`).join(''), dst = this.navTo;
      el.style.setProperty('--lc', (pick && pick.nodes[0].L.color) || '#58c7ff');
      el.innerHTML = `<div class="m3-menu">${head()}<p>역에 걸어 들어가 표를 찍고 열차를 타요. <b style="color:#ffd84a">어느 노선이든 타고, 갈아타는 역에서는 다른 노선 · KTX로 갈아탈 수 있어요.</b></p>
      <div class="m3-row">${cities.map((c) => `<button class="m3-chip ${c === city ? 'on' : ''}" data-ct="${c}" style="--lc:#58c7ff">${c === 'ktx' ? '🚄 KTX · SRT' : CITY_KO[c] || c}</button>`).join('')}${more()}</div>
      <div class="m3-row"><button class="m3-chip ${!flt ? 'on' : ''}" data-f="-1" style="--lc:#9fb2c4">모든 노선</button>${CL.map((l, i) => `<button class="m3-chip ${l === flt ? 'on' : ''}" data-f="${i}" style="--lc:${l.color}"><span style="color:${l.color}">●</span> ${l.ktx ? l.name : l.name.replace((l.cityKo || '') + ' ', '')}</button>`).join('')}<input class="m3-in" placeholder="🔎 역 이름 찾기" value="${find.replace(/"/g, '')}"></div>
      ${city === 'ktx' ? scaleRow() : ''}
      <p>어느 역으로 들어갈까요? <small style="color:#9fb2c4">(색 점 = 그 역에 서는 노선)</small></p><div class="m3-row" data-list style="max-height:max(27vh,130px);overflow:auto">${list.map((o) => `<button class="m3-chip ${o === pick ? 'on' : ''}" data-s="${all.indexOf(o)}">${dots(o)}${o.name}</button>`).join('') || '<span style="color:#9fb2c4">그런 역이 없어요</span>'}</div>
      <div class="m3-row"><button class="m3-chip" data-nav style="--lc:#58c7ff;border-color:rgba(88,199,255,.5)">🧭 어디까지 갈까요? ${dst ? `<b style="color:#8fd0ff">${stn(dst.name)}</b> (길 안내)` : '<small>정하면 길을 알려 드려요</small>'}</button>${dst ? '<button class="m3-chip" data-nonav>안내 끄기</button>' : ''}</div>
      <div class="m3-row"><button class="m3-chip" data-x>← 돌아가기</button><button class="m3-big" data-go>역으로 들어가기</button></div></div>`;
      bind(); el.querySelectorAll('[data-ct]').forEach((b) => (b.onclick = () => { city = this.selCity = b.dataset.ct; pick = null; flt = null; find = ''; draw(); }));
      el.querySelectorAll('[data-f]').forEach((b) => (b.onclick = () => { flt = +b.dataset.f < 0 ? null : CL[+b.dataset.f]; draw(); }));
      el.querySelectorAll('[data-s]').forEach((b) => (b.onclick = () => { pick = all[+b.dataset.s]; el.querySelectorAll('[data-s]').forEach((q) => q.classList.toggle('on', q === b)); el.style.setProperty('--lc', pick.nodes[0].L.color); }));
      { const inp = $('.m3-in', el); inp.oninput = () => { find = inp.value.trim(); const L2 = all.filter((o) => (!flt || o.nodes.some((q) => q.L === flt)) && (!find || o.name.includes(find))); $('[data-list]', el).innerHTML = L2.map((o) => `<button class="m3-chip ${o === pick ? 'on' : ''}" data-s="${all.indexOf(o)}">${dots(o)}${o.name}</button>`).join('') || '<span style="color:#9fb2c4">그런 역이 없어요</span>'; el.querySelectorAll('[data-s]').forEach((b) => (b.onclick = () => { pick = all[+b.dataset.s]; el.querySelectorAll('[data-s]').forEach((q) => q.classList.toggle('on', q === b)); })); }; inp.onkeydown = (e) => e.stopPropagation(); }
      $('[data-nav]', el).onclick = () => this.pickDest(() => draw()); const nn = $('[data-nonav]', el); if (nn) nn.onclick = () => { this.navTo = null; draw(); };
      $('[data-go]', el).onclick = () => { if (!pick) return; let nd = pick.nodes.find((q) => q.L === flt) || pick.nodes[0]; if (this.navTo) { let bs = 1e18; for (const q of pick.nodes) { const pl = planTrip(q, this.navTo); if (pl && pl.secs < bs) { bs = pl.secs; nd = q; } } } this.selL = nd.L; this.startWalk(nd.L, nd.i); };
    }; draw();
  }

  // ---------- 🚆 운전 ----------
  startDrive(L, dir, i0, exp) {
    if (!this.on) this.open(); this.setLine(L); const M = this.ML; this.mode = 'drive'; this.dir = dir; this.view = 0; this.notch = 11; this.ato = false; this.score = { stop: [], over: 0, eb: 0, jerk: 0, pax: 0, pts: 0 }; this.endT = 0; this.leg = i0;
    const tr = this.me = this.addTrain(dir, M.st[i0].s, true, !!exp && !!expressSet(L)); tr.st = i0; this.passK = -1; tr.state = 'open'; tr.door = 1; tr.load = 24 + (this.rnd() * 30 | 0); tr.dwell = 0; tr.side = M.st[i0].island ? 1 : -1; this.boardN = 6 + (this.rnd() * 8 | 0); this.clock = 0; this.due = 22; this.look = { y: 0, p: 0 };
    this.addTrain(-dir, clamp(M.st[clamp(i0 + dir * 2, 0, M.st.length - 1)].s, 0, M.len), false);
    this.uiDrive(); this.stream(true); this.cabin(); this.sign(); this.app.audio.speak(`이 열차는 ${this.hang(dir)} ${tr.exp ? expressName(L) + ' ' : ''}열차입니다.`, true); this.say(tr.exp ? `⚡ <b>${expressName(L)}</b> 열차예요! 큰 역만 서고 나머지는 <b>통과</b>해요 · 문 닫기 → 손잡이 <b>P</b>` : '승객이 다 타면 <b>문 닫기</b>를 누르고 손잡이를 <b>P</b>로 올려 출발해요', 5200);
  }
  endName(d) { return dirName(this.ML.L, d); } // 끝 역 이름 (한 바퀴 도는 노선은 내선순환 · 외선순환)
  hang(d) { const n = this.endName(d); return isLoop(this.ML.L) ? n : n + '행'; }
  bang(d) { const n = this.endName(d); return isLoop(this.ML.L) ? n : n + ' 방면'; }
  addTrain(dir, s, me, exp) { const m = new TrainModel(this.ML.color, this.scene, { lcd: me ? this.lcdM : this.lcdM, scr: this.scrM, sign: this.signM, ktx: this.ML.ktx ? this.ML.L.svc : null }), t = { dir, s, v: 0, a: 0, model: m, state: 'run', door: 0, st: -1, me, dwell: 0, load: 30, exp: !!exp, stops: exp ? expressSet(this.ML.L) : null }; this.trains.push(t); if (!me) { t.st = this.nextSt(t); } m.place(this.ML, s, dir); this.fillCar(t); return t; }
  adv(t) { const S = this.ML.st; do { t.st += t.dir; } while (t.stops && S[t.st] && !t.stops.has(t.st)); } // 다음에 설 역으로 (급행은 건너뛰어요)
  passV(t) { if (!t.stops) return Infinity; const M = this.ML, S = M.st, pv = M.ktx ? 47 : 19.4, hl = (t.model ? t.model.n : 4) * 9; let v0 = Infinity; for (let k = t.st - t.dir, n = 0; S[k] && n < 14; k -= t.dir, n++) { if (t.stops.has(k)) break; const dz = (S[k].s - t.s) * t.dir; if (dz < -(hl + 34)) break; v0 = Math.min(v0, Math.sqrt(pv * pv + 1.2 * Math.max(0, dz - hl - 24))); } return v0; } // 서지 않는 역은 속도를 줄여 지나가요 (지하철 70 · 고속열차 170km/h)
  limNow(t) { const l = this.ML.limit(t.s), p = this.passV(t); return p < 1e8 ? Math.min(l, Math.max(5, Math.ceil(p * KMH / 5 - 0.02) * 5)) : l; }
  legT(a, b) { if (Math.abs(a - b) === 1) return this.runT[Math.min(a, b)]; const k = a + '>' + b; if (this.legC[k]) return this.legC[k]; const M = this.ML, S = M.st, d = b > a ? 1 : -1, e = S[b].s, T = { st: b, dir: d, stops: new Set([a, b]), s: S[a].s, model: this.me && this.me.model }; let v = 0, t = 0; while ((e - T.s) * d > 0.3 && t < (M.ktx ? 12000 : 2400)) { const h = M.ktx && (e - T.s) * d > 6000 && v > 20 ? 1 : 0.25; v = Math.max(0.2, v + clamp((Math.min(this.vAim(T.s, e, d, v), this.passV(T)) - v) / 0.8, -0.9, this.aMax(v)) * h); T.s += v * d * h; t += h; } return (this.legC[k] = Math.round(M.ktx ? t * 1.035 + 12 : t + 4)); } // 급행: 여러 역을 건너뛰는 구간의 걸리는 시간
  nextSt(t) { const S = this.ML.st; if (t.dir > 0) { const i = S.findIndex((q) => q.s > t.s + 2); return i < 0 ? S.length : i; } for (let i = S.length - 1; i >= 0; i--) if (S[i].s < t.s - 2) return i; return -1; }
  uiDrive() {
    const el = this.el; el.innerHTML = `<div class="m3-pad"></div><div class="m3-card m3-next"><small></small><b></b><em></em><div class="m3-bar"><i></i></div></div>
    <div class="m3-card m3-spd"><div><b>0</b> <span>km/h</span></div><div class="m3-lim">80</div><div class="m3-nt">B7</div></div><div class="m3-card m3-gauge hidden"><b></b><div class="m3-rail"><i></i></div></div>
    <div class="m3-top"><button class="m3-rb" data-a="ato">🤖 자동운전</button><button class="m3-rb" data-a="view">🎥 시점</button><button class="m3-rb" data-a="quit">✕</button></div>
    <div class="m3-card m3-lever"><div class="m3-slot">${NOTCH.map((n, i) => `<div class="m3-n ${i < 4 ? 'p' : i === 4 ? '' : i === 12 ? 'e' : 'b'}">${n}</div>`).join('')}<div class="m3-knob"></div></div></div>
    <div class="m3-btns"><button class="m3-bb" data-a="horn"><i>📯</i>기적</button><button class="m3-bb" data-a="say"><i>📢</i>안내방송</button><button class="m3-bb" data-a="rev"><i>↩</i>뒤로 살짝</button><button class="m3-bb" data-a="dl"><i>◀🚪</i>왼쪽 문 열기</button><button class="m3-bb" data-a="dr"><i>🚪▶</i>오른쪽 문 열기</button><button class="m3-bb" data-a="dc"><i>🚪✕</i>문 닫기</button></div><div class="m3-msg" style="opacity:0"></div>`; el.appendChild(this.fadeEl);
    const q = (s) => $(s, el); this.u = { nx: q('.m3-next small'), nb: q('.m3-next b'), ne: q('.m3-next em'), bar: q('.m3-next .m3-bar i'), sp: q('.m3-spd b'), lim: q('.m3-lim'), nt: q('.m3-nt'), gg: q('.m3-gauge'), gb: q('.m3-gauge b'), gi: q('.m3-gauge i'), slot: q('.m3-slot'), knob: q('.m3-knob'), ns: [...el.querySelectorAll('.m3-lever .m3-n')], msg: q('.m3-msg'), ato: q('[data-a=ato]'), dl: q('[data-a=dl]'), dr: q('[data-a=dr]'), dc: q('[data-a=dc]'), rev: q('[data-a=rev]') };
    const nh = () => { const h = clamp((innerHeight - 190) / 13, 15, 27); el.style.setProperty('--nh', h + 'px'); this.nh = h; }; nh(); this.onSize = nh;
    const S = this.u.slot, mv = (e) => { const r = S.getBoundingClientRect(); this.setNotch(clamp(Math.floor((e.clientY - r.top) / this.nh), 0, 12)); };
    S.onpointerdown = (e) => { S.setPointerCapture(e.pointerId); S._d = 1; mv(e); }; S.onpointermove = (e) => { if (S._d) mv(e); }; S.onpointerup = S.onpointercancel = () => { S._d = 0; };
    el.querySelectorAll('[data-a]').forEach((b) => { b.onclick = () => this.act(b.dataset.a); }); { const h = q('[data-a=horn]'); h.onpointerdown = () => this.act('horn'); h.onclick = null; }
    this.dragLook(q('.m3-pad')); this.setNotch(this.notch, true);
  }
  setNotch(i, quiet) { if (this.ato && !quiet) { this.ato = false; this.say('✋ 손으로 운전해요', 1400); } if (i !== this.notch && !quiet) this.app.audio.tick && this.app.audio.tick(i < this.notch); if (i === 12 && this.notch !== 12 && this.me && this.me.v > 3) { this.score && this.score.eb++; this.app.audio.hiss(1.2, 3600, 0.35); } this.notch = i; if (this.u && this.u.knob) { this.u.knob.style.top = (i * this.nh) + 'px'; this.u.ns.forEach((e, k) => e.classList.toggle('on', k === i)); } }
  dragLook(p) { let id = null, x = 0, y = 0; p.onpointerdown = (e) => { id = e.pointerId; x = e.clientX; y = e.clientY; p.setPointerCapture(id); }; p.onpointermove = (e) => { if (e.pointerId !== id) return; const k = 0.0052; this.look.y += (x - e.clientX) * -k * -1; this.look.p = clamp(this.look.p + (y - e.clientY) * k, -1.1, 1.1); x = e.clientX; y = e.clientY; this.lookT = this.t; }; p.onpointerup = p.onpointercancel = () => { id = null; }; }
  act(a) {
    const t = this.me, A = this.app.audio, M = this.ML;
    if (a === 'quit') { this.ask('그만할까요?', () => this.finish(true)); return; }
    if (a === 'horn') { A.trainHorn(0.9); return; } if (a === 'view') { this.view = (this.view + 1) % 5; this.look = { y: 0, p: 0 }; this.say(['🧑‍✈️ 운전실', '🎥 열차 앞모습', '💺 객실', '📹 승강장 쪽 문', '🎥 위에서'][this.view], 1100); return; }
    if (a === 'ato') { this.ato = !this.ato; if (this.ato) this.say('🤖 자동운전: 달리기와 정차를 맡겨요. 문은 직접!', 2200); return; }
    if (a === 'say') { const n = M.st[t.st + (t.state === 'open' ? t.dir : 0)]; if (n) A.speak(t.state === 'open' ? `${this.hang(t.dir)} 열차가 곧 출발합니다. 안전하게 자리를 잡아 주시기 바랍니다.` : `이번 역은 ${n.name}, ${stn(n.name)}입니다. 내리실 문은 ${n.island ? '왼쪽' : '오른쪽'}입니다.`); return; }
    if (a === 'rev') { if (t.state !== 'stop' && !(t.v < 0.1 && this.over > 0.35)) return this.say('정지 위치를 지나쳤을 때만 뒤로 갈 수 있어요', 1800); this.revT = Math.min(14, this.over / 0.7 + 1.5); this.setNotch(4, true); this.say('↩ 천천히 뒤로 가요', 1500); return; }
    if (a === 'dc') { if (t.state !== 'open') return; if (this.boardN > 0) { this.say('아직 타는 손님이 있어요! 잠깐만요', 1500); return; } t.state = 'closing'; A.speak('출입문 닫습니다.', false); A.chime(); return; }
    if (a === 'dl' || a === 'dr') {
      const sd = a === 'dl' ? 1 : -1; if (t.state === 'open' || t.state === 'closing') return; if (t.v > 0.05) return this.say('🚫 열차가 멈춰야 문이 열려요', 1500);
      const q = M.st[t.st], err = q ? (t.s - q.s) * t.dir : 99; if (Math.abs(err) > 1.0) return this.say(err < 0 ? `정지 위치까지 <b>${(-err).toFixed(1)}m</b> 더 가야 해요` : `<b>${err.toFixed(1)}m</b> 지나쳤어요 — ‘뒤로 살짝’을 눌러요`, 2200);
      if (sd !== (q.island ? 1 : -1)) return this.say('🚫 그쪽엔 승강장이 없어요! 반대쪽 문이에요', 1900);
      this.arrive(t, err, sd);
    }
  }
  arrive(t, err, sd) {
    const q = this.ML.st[t.st], e = Math.abs(err), A = this.app.audio, sc = this.score; t.state = 'open'; t.side = sd; t.dwell = 0; A.door && A.chime(); const late = this.clock - this.due, p = Math.max(0, Math.round(100 - Math.max(0, e - 0.1) * 95)), tp = Math.abs(late) < 12 ? 50 : Math.max(0, 50 - Math.floor(Math.abs(late) - 12)); sc.combo = e < 0.36 ? (sc.combo || 0) + 1 : 0; sc.best = Math.max(sc.best || 0, sc.combo); const cb = sc.combo >= 2 ? Math.min(60, sc.combo * 10) : 0; sc.stop.push(e); sc.pts += p + tp + cb; this.fxPts = p + tp + cb; if (sc.combo >= 2) { A.coin && A.coin(); } /* 🎯 연속으로 딱 맞추면 보너스 */
    const off = Math.min(t.load, 4 + (this.rnd() * 14 | 0)), end = !this.ML.st[t.st + t.dir]; this.boardN = end ? 0 : 4 + (this.rnd() * 13 | 0); this.offN = end ? t.load : off; t.load -= this.offN; sc.pax += this.offN; this.crowd(t, this.offN, this.boardN);
    this.say(`${e < 0.36 ? (sc.combo >= 2 ? `🎯 딱 맞췄어요! <b style="color:#ffd84a">${sc.combo}번 연속 🔥</b>` : '🎯 딱 맞췄어요!') : e < 0.7 ? '👍 잘 섰어요' : '🙂 문이 열려요'} <b>${(e * 100).toFixed(0)}cm</b> · ${late > 12 ? `${Math.round(late)}초 늦음` : late < -12 ? `${Math.round(-late)}초 빠름` : '정시 도착'} · +${p + tp + cb}점`, 3200); if (end) { this.endT = 9; A.speak('이 역은 종착역입니다. 두고 내리는 물건이 없는지 확인하여 주시기 바랍니다.', true); }
  }
  // 운전 물리
  drive(dt) {
    const t = this.me, M = this.ML, S = M.st; let cmd; this.clock += dt;
    const q = S[t.st], rem = q ? (q.s - t.s) * t.dir : 0; this.over = q ? -rem : 0;
    if (t.state === 'open') { t.dwell += dt; if (t.dwell > 1.2) { const k = Math.min(1, dt * 1.9); this.brd = (this.brd || 0) + k; if (this.brd > 1) { this.brd -= 1; if (this.offN > 0) this.offN--; else if (this.boardN > 0) { this.boardN--; t.load++; } } } if (this.endT) { this.endT -= dt; if (this.endT <= 0) return this.finish(false); } }
    if (t.state === 'closing' && t.door <= 0.001) { t.state = 'ready'; const n = S[t.st + t.dir]; if (n) { this.leg = t.st; this.adv(t); this.due = this.clock + this.legT(this.leg, t.st) + 1; t.said = 0; this.from = t.s; const sk = Math.abs(t.st - this.leg) - 1; this.say(sk > 0 ? `🟢 출발! 다음 정차 역은 <b>${S[t.st].name}</b> · ${sk}개 역 통과 ⚡` : '🟢 출발! 손잡이를 <b>P</b>로 올려요', sk > 0 ? 3400 : 2400); this.app.audio.beep(); if (sk > 0) this.app.audio.speak(`이 열차는 ${expressName(M.L)} 열차입니다. 다음 정차 역은 ${S[t.st].name}, ${stn(S[t.st].name)}입니다.`, true); } }
    const shut = t.door < 0.01 && t.state !== 'open' && t.state !== 'closing', lim = this.limNow(t);
    if (this.revT > 0) { this.revT -= dt; const u = (q.s - t.s) * t.dir; const vr = u < -0.15 ? -Math.min(0.75, 0.15 - u) : 0; t.v += clamp(vr - t.v, -0.5 * dt, 0.5 * dt); t.s += t.v * t.dir * dt; if (vr === 0 && Math.abs(t.v) < 0.05) { t.v = 0; this.revT = 0; this.setNotch(11, true); } t.a = 0; return; }
    if (this.ato && shut) { const v0 = Math.min(this.vAim(t.s, q ? q.s : t.s, t.dir, t.v), this.passV(t)); cmd = clamp((v0 - t.v) / 0.7, M.ktx ? -1.2 : -BMAX, this.aMax(t.v)); this.landing(t, rem); const nn = cmd > 0.02 ? 4 - Math.ceil(cmd / AMAX * 4) : cmd < -0.05 ? 4 + Math.ceil(-cmd / BMAX * 7) : 4; if (nn !== this.notch && (this.nnT = (this.nnT || 0) + dt) > 0.25) { this.nnT = 0; this.setNotch(clamp(nn, 0, 11), true); } }
    else { const n = val(this.notch); cmd = n > 0 ? (shut ? n / 4 * this.aMax(t.v) : 0) : n === -8 ? -(M.ktx ? 1.5 : EBK) : n / 7 * (M.ktx ? 1.15 : BMAX); if (n > 0 && !shut && !this.wd) { this.wd = 1; this.say('🚪 문을 닫아야 출발할 수 있어요', 1600); } if (n <= 0) this.wd = 0; }
    // 🚦 ATC: 제한속도를 넘으면 삐 소리, 많이 넘으면 저절로 제동
    const ov = t.v * KMH - lim; if (ov > 1.5) { if ((this.bz = (this.bz || 0) - dt) < 0) { this.bz = 0.55; this.app.audio.tone(1900, 0.16, 'square', 0.05); } if (ov > 3) this.atc = 1; this.score.over += dt; } if (this.atc) { cmd = Math.min(cmd, -0.8); if (ov < -1) this.atc = 0; }
    const j = cmd < t.a ? 1.5 : 1.3; if (!(this.ato && shut && rem < 5 && t.v < 3.2)) t.a += clamp(cmd - t.a, -j * dt * (this.notch === 12 ? 3 : 1), j * dt); // 부드럽게 (저크 제한)
    const g = -9.81 * M.grade(t.s) * t.dir * 0.85, rs = t.v > 0.02 ? 0.012 + (M.ktx ? (M.L.real ? 0.0000105 : 0.000035) : 0.00016) * t.v * t.v : 0; let v = t.v + (t.a + (t.v > 0.05 || t.a > 0.05 ? g : 0) - rs) * dt; if (v <= 0) { v = 0; if (t.a < 0 && t.v > 0 && t.a < -0.55) { this.shake = 1; } if (cmd <= 0) t.a = Math.min(0, t.a * 0.9); }
    if (Math.abs(t.a - (this.pa || 0)) / dt > 1.4) this.score.jerk += dt; this.pa = t.a; t.v = v; t.s = clamp(t.s + v * t.dir * dt, 40, M.len - 40);
    if (t.state === 'ready' && v > 0.5) t.state = 'run'; if (t.state === 'run' && v === 0 && q && Math.abs(rem) < 25) { t.state = 'stop'; this.app.audio.airBrake(); } if (t.state === 'stop' && v > 0.2) t.state = 'run';
    if (t.stops && t.state === 'run' && q) for (let k = this.leg + t.dir; k !== t.st && S[k]; k += t.dir) { if (k === this.passK || (S[k].s - t.s) * t.dir > 0 || (S[k].s - t.s) * t.dir < -40) continue; this.passK = k; const fast = t.v * KMH > lim + 1.5, b = fast ? 0 : 25; this.score.pts += b; this.score.pass = (this.score.pass || 0) + 1; this.say(`⚡ <b>${stn(S[k].name)}</b> 통과!${b ? ` +${b}점` : ' (너무 빨라요)'}`, 1700); this.app.audio.tone(1320, 0.09, 'sine', 0.05); setTimeout(() => this.on && this.app.audio.tone(1760, 0.14, 'sine', 0.05), 90); } // ⚡ 급행: 서지 않는 역을 지나갈 때
    if (q && t.state === 'run') { const D = Math.abs(q.s - S[clamp(t.st - t.dir, 0, S.length - 1)].s); if (!t.said && D - rem > Math.min(180, D * 0.3)) { t.said = 1; const nn = S[t.st + t.dir]; this.app.audio.speak(`이번 역은 ${q.name}, ${stn(q.name)}입니다. 내리실 문은 ${q.island ? '왼쪽' : '오른쪽'}입니다.${this.xfSay(t.st)}${nn ? '' : ' 이 역은 종착역입니다.'}`, true); } if (rem < -26) { t.said = 0; const n2 = S[t.st + t.dir]; this.say(`😮 ${stn(q.name)}을 지나쳤어요`, 2600); this.score.pts = Math.max(0, this.score.pts - 60); this.score.combo = 0; if (n2) { this.leg = t.st; this.adv(t); this.due = this.clock + this.legT(this.leg, t.st) + 1; } else return this.finish(false); } }
  }
  finish(quit) {
    const s = this.score || { stop: [], pts: 0, pax: 0, eb: 0 }, n = s.stop.length, avg = n ? s.stop.reduce((a, b) => a + b, 0) / n : 0, pay = n ? Math.round((20000 * n + s.pts * 120) / 100) * 100 : 0; if (this.mode !== 'drive' || !n) { this.close(); this.app.onClose(); return; }
    const S0 = this.app.S, xp0 = S0.metroXp || 0, r0 = rankOf(xp0); if (!this.paid) { S0.money += pay; S0.metroXp = xp0 + s.pts; this.app.save && this.app.save(); this.app.quest && this.app.quest('metro', 1); } const xp1 = S0.metroXp || 0, r1 = rankOf(xp1), up = r1.k > r0.k; if (up) { this.app.audio.coin && this.app.audio.coin(); setTimeout(() => this.app.audio.coin && this.app.audio.coin(), 180); } this.mode = 'end'; this.snd(0, 0, 0);
    const star = s.pts / n > 135 ? 5 : s.pts / n > 115 ? 4 : s.pts / n > 90 ? 3 : s.pts / n > 60 ? 2 : 1; this.el.innerHTML = `<div class="m3-menu"><h2>🚇 운행 ${quit ? '마침' : '완료'}! ${'★'.repeat(star)}${'☆'.repeat(5 - star)}</h2><div class="m3-stat"><div><b>${n}</b>정차한 역</div><div><b>${(avg * 100).toFixed(0)}cm</b>평균 정차 오차</div><div><b>${s.pax}</b>태워다 준 손님</div><div><b>${s.pts}</b>점수</div></div><p>월급 <b style="color:#ffd84a">+${won(pay)}</b>${s.eb ? ` · 비상제동 ${s.eb}번` : ''}${s.best >= 2 ? ` · 🎯 ${s.best}번 연속 딱 맞춤` : ''}${s.pass ? ` · ⚡ ${s.pass}개 역 통과` : ''}</p><p>${up ? `🎉 <b style="color:#ffd84a">등급이 올랐어요!</b> ` : ''}${r1.ico} <b>${r1.name}</b> · ${r1.hi ? `다음 등급까지 ${r1.hi - xp1}점` : '최고 등급!'}</p><div class="m3-row"><button class="m3-chip" data-x>← 나가기</button><button class="m3-big" data-go>한 번 더 운전</button></div></div>`;
    $('[data-x]', this.el).onclick = () => { this.close(); this.app.onClose(); }; $('[data-go]', this.el).onclick = () => this.menu('drive');
  }
  ask(t, yes) { const d = document.createElement('div'); d.className = 'm3-menu'; d.style.background = 'rgba(5,9,14,.8)'; d.innerHTML = `<h2>${t}</h2><div class="m3-row"><button class="m3-chip" data-n>계속하기</button><button class="m3-big" data-y>그만하기</button></div>`; this.el.appendChild(d); this.paused = true; $('[data-n]', d).onclick = () => { d.remove(); this.paused = false; }; $('[data-y]', d).onclick = () => { d.remove(); this.paused = false; yes(); }; }

  // ---------- 🚶 역에 들어가 타기 ----------
  startWalk(L, i) {
    if (!this.on) this.open(); this.setLine(L); this.mode = 'walk'; this.sti = i; this.me = null; this.look = { y: 0, p: 0 }; this.stream(true);
    const st = this.stations.get(i), e = st.exits[0]; this.p = { in: 'st', x: e.x - e.sd * 2.1, z: e.z, y: CONC + 5.4 * (1 - 2.1 / 9), paid: false }; this.look.y = e.sd > 0 ? -Math.PI / 2 : Math.PI / 2; this.fast = false; this.sit = null; // 왼쪽(+x)에서 들어와 안쪽을 봄
    this.next = { 1: 16 + this.rnd() * 14, [-1]: 26 + this.rnd() * 20 }; this.expCool = {}; this.navK = null; this.navG = null; this.xfBusy = false; this.uiWalk(); this.sign(); this.say(this.ML.ktx ? `🚄 <b>${stn(this.ML.st[i].name)}</b> · ${this.ML.name} · 표를 확인하고 타는 곳으로 내려가요` : `🚇 <b>${stn(this.ML.st[i].name)}</b> · 내려가서 <b>카드</b>를 찍고 타는 곳으로 가요`, 5200);
  }
  uiWalk() {
    const el = this.el; el.innerHTML = `<div class="m3-pad"></div><div class="m3-card m3-next"><small></small><b></b><em></em></div><div class="m3-card m3-nav hidden"><small></small><b></b><em></em></div><div class="m3-top"><button class="m3-rb" data-a="nav">🧭 길 안내</button><button class="m3-rb" data-a="fast">⏩ 빨리</button><button class="m3-rb" data-a="quit2">✕ 나가기</button></div><div class="m3-joy"><i></i></div><div class="m3-side"></div><button class="m3-act hidden"></button><div class="m3-msg" style="opacity:0"></div>`; el.appendChild(this.fadeEl);
    const q = (s) => $(s, el); this.u = { nx: q('.m3-next small'), nb: q('.m3-next b'), ne: q('.m3-next em'), msg: q('.m3-msg'), act: q('.m3-act'), fast: q('[data-a=fast]'), nav: q('.m3-nav'), nvs: q('.m3-nav small'), nvb: q('.m3-nav b'), nve: q('.m3-nav em') }; this.onSize = null; this.dragLook(q('.m3-pad'));
    const J = q('.m3-joy'), K = q('.m3-joy i'); this.joy = { x: 0, y: 0 }; const mv = (e) => { const r = J.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } this.joy = { x, y }; K.style.transform = `translate(${x * R * 0.62}px,${y * R * 0.62}px)`; };
    J.onpointerdown = (e) => { J.setPointerCapture(e.pointerId); J._d = 1; mv(e); }; J.onpointermove = (e) => { if (J._d) mv(e); }; J.onpointerup = J.onpointercancel = () => { J._d = 0; this.joy = { x: 0, y: 0 }; K.style.transform = ''; };
    this.u.act.onclick = () => this.use(); el.querySelectorAll('[data-a]').forEach((b) => (b.onclick = () => { if (b.dataset.a === 'fast') this.setFast(); else if (b.dataset.a === 'nav') this.pickDest(); else this.ask(this.ML.ktx ? '기차역에서 나갈까요?' : '지하철에서 나갈까요?', () => { const i = this.sti, L = this.ML.L; this.close(); if (L.ktx && !L.st[i].hub) this.app.onClose(); else this.app.onExit(L, i); }); }));
  }
  use() { const a = this.ctx; if (a && a.fn) a.fn(); }
  floor(st, x, z, y) { let b = null, bd = 0.62; for (const n of st.nav) { if (x < n.x0 - 0.02 || x > n.x1 + 0.02 || z < n.z0 - 0.02 || z > n.z1 + 0.02) continue; const u = n.ya === n.yb ? 0 : n.ax === 'x' ? (x - n.x0) / (n.x1 - n.x0) : (z - n.z0) / (n.z1 - n.z0), fy = n.ya + (n.yb - n.ya) * clamp(u, 0, 1), d = Math.abs(fy - y) - (n.ya !== n.yb ? 0.1 : 0); if (d < bd) { bd = d; b = { y: fy, n }; } } return b; }
  blockedAt(st, x, z, y) { const R = 0.24; for (const s of st.solid) { if (x < s[0] - R || x > s[1] + R || z < s[2] - R || z > s[3] + R || y < s[4] || y > s[5]) continue; if (s[6] === 'gate') { if (this.gateOk > 0) continue; return 'gate'; } if (s[6] && s[6].startsWith('psd')) { const d = +s[6].slice(3), t = this.trains.find((q) => q.dir === d && q.state === 'open' && q.at === st.i); if (t && t.door > 0.7 && trainDoors(this.ML.ktx).some((k) => Math.abs(k - z) < 0.72)) continue; } return s[6] || 'x'; } return null; }
  walk(dt) {
    const p = this.p, k = this.keys, st = this.stations.get(this.sti); if ((!st && p.in === 'st') || this.xfBusy) return; let mx = this.joy.x, my = this.joy.y; if (k.KeyA || k.ArrowLeft) mx = -1; if (k.KeyD || k.ArrowRight) mx = 1; if (k.KeyW || k.ArrowUp) my = -1; if (k.KeyS || k.ArrowDown) my = 1; if (k.KeyQ) this.look.y += dt * 1.8; if (k.KeyR) this.look.y -= dt * 1.8;
    const sp = 2.6 * Math.min(1, Math.hypot(mx, my)), a = this.look.y, fx = Math.sin(a), fz = Math.cos(a), rx = -Math.cos(a), rz = Math.sin(a), l = Math.hypot(mx, my) || 1, vx = (fx * -my + rx * mx) / l * sp * dt, vz = (fz * -my + rz * mx) / l * sp * dt; this.gateOk = Math.max(0, (this.gateOk || 0) - dt); this.stepT = (this.stepT || 0) + (sp > 0.3 && !this.sit ? dt : 0); if (this.stepT > 0.46) { this.stepT = 0; this.app.audio.burst(0.05, 420, 'lowpass', 0.05); }
    this.ctx = null;
    if (p.in === 'st') {
      const mv = (nx, nz) => { const f = this.floor(st, nx, nz, p.y); if (!f) { // 문턱: 열린 안전문 너머 = 열차 안
          return false; } if (this.blockedAt(st, nx, nz, p.y)) return false; p.x = nx; p.z = nz; p.y = f.y; p.n = f.n; return true; };
      if (sp > 0 && !this.board1(st, p, vx, vz)) { if (!mv(p.x + vx, p.z + vz)) { if (!mv(p.x + vx, p.z)) mv(p.x, p.z + vz); } }
      const f = this.floor(st, p.x, p.z, p.y); if (f) { p.y = f.y; if (f.n.esc) { const z = p.z + f.n.esc * 0.62 * dt * (p.x > 0 === (f.n.esc > 0) ? 1 : 1) * (this.escDir(p, f.n)); const q = this.floor(st, p.x, z, p.y); if (q) { p.z = z; p.y = q.y; } } }
      // 할 수 있는 일
      const g = st.gates.find((q) => Math.abs(p.z - q.z) < 2.6 && Math.abs(p.x) < 3 && p.y > CONC - 0.5); if (g) this.ctx = p.paid ? { t: '💳 찍고 나가기', fn: () => this.tag(g, false) } : { t: `💳 카드 찍기 (${won(FARE)})`, fn: () => this.tag(g, true) }; if (g && this.gateOk > 0) this.ctx = null;
      for (const e of st.exits) if ((p.x - e.x) * e.sd > -1.0 && Math.abs(p.z - e.z) < 1.8 && p.y > CONC + 3) { this.leaving = this.leaving || 0; this.leaving += dt; if (this.leaving > 0.25) { const i = this.sti, L = this.ML.L; if (L.ktx && !L.st[i].hub) { this.leaving = 0; p.x -= e.sd * 1.6; const f2 = this.floor(st, p.x, p.z, p.y); if (f2) p.y = f2.y; this.say('🚧 이 역 바깥은 아직 지도가 없어요 — 다른 역에서 나가 주세요', 3200); break; } this.close(); this.app.onExit(L, i, e.n); return; } }
      // 🔁 갈아타는 곳 통로
      if (p.n && p.n.xf && p.y > CONC - 0.5) { const q = p.n.xf; this.ctx = { t: '🔁 ' + q.ts.map((t) => t.label).join(' · ') + ' 갈아타기', fn: () => this.xfer(q) }; if (Math.abs(p.x) > st.WW + 2.2) { p.x = Math.sign(p.x) * (st.WW + 1.5); this.xfer(q); return; } }
      if (!this.ctx) { const b = st.solid.find((s) => !s[6] && s[5] < 2 && p.x > s[0] - 0.8 && p.x < s[1] + 0.8 && p.z > s[2] - 0.5 && p.z < s[3] + 0.5); void b; }
    } else { // 열차 안: x = 왼쪽(+), z = 열차 가운데 기준 앞(+)
      const t = p.tr, CD = carDoors(t.model.hs); if (!this.sit && sp > 0) { const ok = (x, z) => { if (Math.abs(z) > t.model.n * 9 - 1.4) return false; const c = ((z + 36) % 18 + 18) % 18 - 9, dz = Math.min(...CD.map((q) => Math.abs(q - c))); if (Math.abs(c) > 8.6) return Math.abs(x) < 0.38; const dr = dz < 0.5, side = x > 0 ? 1 : -1; if (dr && t.state === 'open' && t.door > 0.7 && side === t.side) return Math.abs(x) < 3; return Math.abs(x) < (dr ? 1.12 : t.model.hs ? 0.4 : 0.66); };
        if (!ok(p.x, p.z)) p.x *= 1 - Math.min(1, dt * 6); // 문이 닫히면 안쪽으로
        if (ok(p.x + vx, p.z + vz)) { p.x += vx; p.z += vz; } else if (ok(p.x + vx, p.z)) p.x += vx; else if (ok(p.x, p.z + vz)) p.z += vz; }
      if (!this.sit && t.state !== 'open' && Math.abs(p.x) > 1.12) p.x = Math.sign(p.x) * 1.12; p.y = FLOOR; if (Math.abs(p.x) > 1.45 && t.state === 'open') this.alight1(t, p);
      if (p.in === 'tr') { const c = ((p.z + 36) % 18 + 18) % 18 - 9, near = Math.min(...CD.map((q) => Math.abs(q - c))); if (this.sit) this.ctx = { t: '🧍 일어나기', fn: () => { this.sit = null; p.x = (t.model.hs ? 0.2 : 0.4) * Math.sign(p.x); } }; else if (near > 0.9 && Math.abs(c) < (t.model.hs ? 5.9 : 6.4)) this.ctx = { t: '💺 앉기', fn: () => this.sitDown(t) }; }
    }
    const A = this.u.act; if (this.ctx) { A.classList.remove('hidden'); if (A.textContent !== this.ctx.t) A.textContent = this.ctx.t; } else A.classList.add('hidden');
  }
  sitDown(t) { // 가까운 빈자리에 앉기 (칸마다 손님이 앉은 자리를 알고 있어요)
    const p = this.p, hs = t.model.hs, ci = clamp(Math.round(((t.model.n - 1) * 9 - p.z) / 18), 0, t.model.n - 1), zc = (t.model.n - 1) * 9 - 18 * ci, c = p.z - zc, U = (t.paxU && t.paxU[ci]) || new Set(), s = p.x >= 0 ? 1 : -1; let b = null;
    if (hs) { const rev = ci === 3 ? -1 : 1, r0 = clamp(Math.round((rev * c + 5.55) / 0.98), 0, 11);
      for (let d = 0; d < 12 && !b; d++) for (const r of d ? [r0 - d, r0 + d] : [r0]) { if (r < 0 || r > 11 || b) continue; for (const [sd, w] of [[s * rev, 0.575], [s * rev, 1.035], [-s * rev, 0.575], [-s * rev, 1.035]]) if (!U.has(r + ':' + sd + ':' + w)) { b = { r, sd, w }; break; } }
      if (!b) return this.say('빈자리가 없어요 — 다른 칸으로 가 봐요', 1800);
      p.x = rev * b.sd * b.w; p.z = zc + rev * (-5.55 + b.r * 0.98 + 0.06); this.look.y = rev > 0 ? 0 : Math.PI; this.sit = { s: p.x >= 0 ? 1 : -1 };
    } else { let bd = 1e9; for (const sd of [s, -s]) { for (const q of [-4.5, 0, 4.5]) for (let k = 0; k < 6; k++) { const z = q + (k - 2.5) * 0.46; if (U.has(sd + ':' + z.toFixed(1))) continue; const d = Math.abs(z - c) + (sd === s ? 0 : 1.2); if (d < bd) { bd = d; b = { sd, z }; } } }
      if (!b) return this.say('빈자리가 없어요 — 다른 칸으로 가 봐요', 1800);
      p.x = b.sd * 0.95; p.z = zc + b.z; this.look.y = b.sd > 0 ? -Math.PI / 2 : Math.PI / 2; this.sit = { s: b.sd }; }
    this.look.p = 0;
  }
  escDir(p, n) { // 에스컬레이터: 들어선 쪽에서 반대쪽으로 데려다 줘요
    if (p.escN !== n || this.t - (p.escT || 0) > 0.4) { p.escN = n; const mid = (n.z0 + n.z1) / 2; p.escD = p.z < mid ? 1 : -1; } p.escT = this.t; return p.escD * n.esc; }
  tag(g, inn) { const S = this.app.S, hs = this.ML.ktx; if (inn) { if (!hs) { if (S.money < FARE) return this.say('교통비가 모자라요', 1600); S.money -= FARE; this.app.audio.speak('승차입니다', true); } this.app.audio.tag(false); } else { this.app.audio.tag(true); } this.p.paid = inn; this.gateOk = 5; g.want = 5; this.say(inn ? (hs ? '🎫 승차권 확인! 요금은 내릴 때 <b>간 거리만큼</b> 내요 · 타는 곳으로 내려가요' : '💳 삑! 문이 열렸어요. 타는 곳으로 내려가요') : '💳 삑! 안녕히 가세요', hs && inn ? 3400 : 2200); }
  // 역 ↔ 열차 옮겨 타기
  board1(st, p, vx, vz) { if (p.y > 2) return false; for (const t of this.trains) { if (t.state !== 'open' || t.at !== st.i || t.door < 0.7) continue; const T = (st.isl ? TI : T0), px = -t.dir * T, dx = (p.x + vx) - px, near = Math.abs(dx) < 2.1 && Math.abs(dx) < Math.abs(p.x - px); if (!near || !trainDoors(this.ML.ktx).some((k) => Math.abs(k - (p.z + vz)) < 0.62)) continue; p.in = 'tr'; p.tr = t; p.x = t.dir > 0 ? dx : -dx; p.z = ((p.z + vz) - (t.s - st.st.s)) * t.dir; p.x = clamp(p.x, -1.1, 1.1); if (t.dir < 0) this.look.y += Math.PI; this.ride(t); return true; } return false; }
  alight1(t, p) { const st = this.stations.get(t.at); if (!st) return; const T = st.isl ? TI : T0; p.in = 'st'; const x = p.x + Math.sign(p.x) * 0.75; p.x = -t.dir * T + (t.dir > 0 ? x : -x); p.z = p.z * t.dir + (t.s - st.st.s); p.y = FLOOR; if (t.dir < 0) this.look.y -= Math.PI; p.tr = null; this.me = null; this.sti = t.at; this.setFast(0); this.next = { 1: 60 + this.rnd() * 40, [-1]: 50 + this.rnd() * 40 }; let msg = `🚉 <b>${stn(st.st.name)}</b>에 내렸어요`; if (this.ML.ktx && p.hsrFrom != null && p.hsrFrom !== t.at) { const L = this.ML.L, f = hsrFare(L, p.hsrFrom, t.at); this.app.S.money = Math.max(0, this.app.S.money - f); this.app.save && this.app.save(); msg = `🚄 <b>${stn(st.st.name)}</b> 도착 · ${L.svc} ${L.st[p.hsrFrom].name} → ${st.st.name} <b>${won(f)}</b>`; } p.hsrFrom = null; this.navK = null; this.say(msg, 3200); this.app.quest && this.app.quest('metro', 1); }
  ride(t) { this.me = t; t.stay = Math.max(t.stay || 0, 5); if (this.ML.ktx && this.p.hsrFrom == null) this.p.hsrFrom = t.at; this.navK = null; this.sign(); const X = t.stops, nx = (() => { let k = t.at + t.dir; while (X && this.ML.st[k] && !X.has(k)) k += t.dir; return this.ML.st[k]; })(); this.say(`${this.ML.ktx ? '🚄' : '🚇'} <b>${this.hang(t.dir)}${t.exp ? ' ' + expressName(this.ML.L) : ''}</b> 열차에 탔어요${t.exp && nx ? ` · 다음 서는 역 <b>${nx.name}</b>` : ''} · 내릴 역에서 문이 열리면 걸어 나가요`, 4600); this.fillCar(t); this.app.audio.speak(`${this.ML.ktx ? '우리 열차는 ' + this.ML.L.svc + ' ' : '이 열차는 '}${this.hang(t.dir)}${t.exp ? ' ' + expressName(this.ML.L) : ''} 열차입니다.${nx ? ' 다음 역은 ' + stn(nx.name) + '입니다.' : ''}`, true); }

  // ---------- 🔁 갈아타기 · 🧭 길 안내 ----------
  xfList(i) { // 이 역의 갈아타는 곳: 지하철 노선은 하나씩, KTX · SRT 는 묶어서 (통로는 많아야 네 곳)
    const out = [], grp = {};
    for (const t of transfersAt(this.ML.L, i)) {
      if (t.need) { out.push({ ts: [{ color: '#6f8194', no: '＋', label: (CITY_KO[t.need] || '') + ' 지하철', t }] }); continue; }
      const L2 = t.L, it = { color: L2.color, no: lineNo(L2).slice(0, 3), label: t.seam || t.end ? `${L2.name} ${dirName(L2, t.i ? -1 : 1)}` : L2.ktx ? L2.name.replace(/^(KTX|SRT) /, '') : L2.name.replace((L2.cityKo || '') + ' ', ''), t };
      if (L2.ktx) { if (!grp[L2.svc]) out.push(grp[L2.svc] = { ts: [] }); grp[L2.svc].ts.push(it); } else out.push({ ts: [it] });
    }
    while (out.length > 4) { const x = out.pop(); out[3].ts.push(...x.ts); }
    return out;
  }
  xfer(q) { // 갈아타는 곳 통로로 들어섰어요
    if (this.xfBusy) return; const ts = q.ts;
    const go = (t) => {
      if (t.need) { this.xfBusy = true; this.say(`🗺️ ${CITY_KO[t.need] || ''} 지하철 노선을 받는 중…`, 9000); Promise.resolve(this.app.loadCity ? this.app.loadCity(t.need) : false).then(() => { this.xfBusy = false; if (!this.on || this.mode !== 'walk') return; const ok = SUBWAY.lines.some((l) => l.city === t.need); if (!ok) return this.say('노선을 받지 못했어요 — 인터넷을 확인해 주세요', 2800); const st = this.stations.get(this.sti); if (st) { disposeGroup(st.g); this.stations.delete(this.sti); } this.navK = null; this.stream(true); this.say(`✅ ${CITY_KO[t.need] || ''} 지하철 노선을 받았어요 — 갈아타는 곳으로 다시 들어가요`, 3600); }); return; }
      this.goLine(t.L, t.i);
    };
    if (ts.length === 1) return go(ts[0].t);
    const d = document.createElement('div'); d.className = 'm3-menu'; d.style.background = 'rgba(5,9,14,.86)'; d.innerHTML = `<h2>🔁 어느 노선으로 갈아탈까요?</h2><div class="m3-row">${ts.map((t, k) => `<button class="m3-chip" data-k="${k}" style="--lc:${t.color};font-size:17px;padding:13px 18px"><i class="dot" style="background:${t.color}"></i>${t.no} ${t.label}</button>`).join('')}</div><div class="m3-row"><button class="m3-chip" data-n>← 그만두기</button></div>`;
    this.el.appendChild(d); this.paused = true; const end = () => { d.remove(); this.paused = false; }; $('[data-n]', d).onclick = end; d.querySelectorAll('[data-k]').forEach((b) => (b.onclick = () => { end(); go(ts[+b.dataset.k].t); }));
  }
  goLine(L2, j) { // 다른 노선의 같은 역 대합실로 (요금: 지하철끼리는 그대로, 고속철에서 지하철로 갈 땐 지하철 요금)
    const from = this.ML.L; this.xfBusy = true; this.fadeEl.style.opacity = 1; this.joy = { x: 0, y: 0 };
    setTimeout(() => {
      if (!this.on) return; if (from.ktx && !L2.ktx) { this.app.S.money = Math.max(0, this.app.S.money - FARE); this.app.audio.tag(false); }
      this.setLine(L2); this.selL = L2; this.sti = j; this.me = null; this.stream(true);
      const st = this.stations.get(j), pt = st && (st.xfer.find((x) => x.ts.some((t) => t.t.L === from)) || st.xfer.find((x) => x.ts.some((t) => t.t.L && !!t.t.L.ktx === !!from.ktx)) || st.xfer[0]);
      this.p = { in: 'st', x: pt ? pt.sd * (st.WW - 1.4) : 0, z: pt ? pt.z : 0, y: CONC, paid: true }; this.look = { y: pt ? (pt.sd > 0 ? -Math.PI / 2 : Math.PI / 2) : 0, p: 0 }; this.sit = null; this.fast = false; if (this.u.fast) this.u.fast.classList.remove('on');
      this.next = { 1: 14 + this.rnd() * 16, [-1]: 22 + this.rnd() * 22 }; this.expCool = {}; this.sign(); this.navK = null; this.fadeEl.style.opacity = 0; this.xfBusy = false; this.el.style.setProperty('--lc', L2.color);
      this.say(`🔁 <b>${lineLabel(L2)}</b> · ${stn(L2.st[j].name)} 갈아타는 곳${from.ktx && !L2.ktx ? ` · 지하철 요금 ${won(FARE)}` : L2.ktx ? ' · 요금은 내릴 때 간 거리만큼' : ''}`, 4200);
    }, 420);
  }
  xfNames(i) { // 이 역에서 갈아타는 노선 이름들 (방송 · 화면용)
    const L = this.ML.L, o = [], seen = new Set(); for (const t of transfersAt(L, i)) { if (!t.L || t.seam) continue; const n = t.L.ktx ? t.L.svc : t.L.name.replace((t.L.cityKo || '') + ' ', ''); if (seen.has(n)) continue; seen.add(n); o.push({ n, c: t.L.color, no: t.L.ktx ? t.L.svc : lineNo(t.L) }); } return o; }
  xfSay(i) { const x = this.xfNames(i); return x.length ? ` ${x.slice(0, 4).map((q) => q.n).join(', ')}${/[가-힣]$/.test(x[x.length - 1].n) && (x[x.length - 1].n.charCodeAt(x[x.length - 1].n.length - 1) - 44032) % 28 && (x[x.length - 1].n.charCodeAt(x[x.length - 1].n.length - 1) - 44032) % 28 !== 8 ? '으로' : '로'} 갈아타실 분은 이번 역에서 내리시기 바랍니다.` : ''; }
  curNode() { // 지금 있는 역 (달리는 열차 안이면 다음에 서는 역)
    const L = this.ML.L, p = this.p; if (p && p.in === 'tr' && p.tr) { const t = p.tr; return { L, i: clamp(t.state === 'run' ? t.st : t.at >= 0 ? t.at : t.st, 0, L.st.length - 1) }; } return { L, i: this.sti };
  }
  navPlan() { const to = this.navTo; if (!to) { this.navP = null; return; } const c = this.curNode(), k = c.L.id + ':' + c.i + '>' + to.city + to.name + railLines().length; if (this.navK === k) return; this.navK = k; this.navP = planTrip(c, to); }
  guide() { // 지금 할 일 한마디 + 걸어갈 곳 → { t, s, alert, mk: [x, y, z] (역 안 자리) }
    const g = this.guide0(), p = this.p; if (!g || !p || p.in !== 'st') return g; const st = this.stations.get(this.sti); if (!st) return g;
    const near = (A, f) => A.reduce((b, q) => (!b || f(q) < f(b) ? q : b), null), dn = p.y < 3, stB = () => { const s = near(st.stairs.filter((q) => st.isl || Math.sign(q.x) === Math.sign(p.x)), (q) => Math.abs(q.z - p.z)); return s ? [s.x, FLOOR + 2.3, s.z] : null; }, gate = () => { const q = near(st.gates, (o) => Math.abs(o.z - p.z)); return q ? [0, CONC + 2.1, q.z] : null; };
    if (g.go === 'xfer') g.mk = dn ? stB() : g.xp ? [g.xp.sd * (st.WW - 0.8), CONC + 2.1, g.xp.z] : null;
    else if (g.go === 'board') { if (dn) g.mk = g.wrong ? stB() : null; else if (!p.paid) g.mk = gate(); else { const s = near(st.stairs.filter((q) => st.isl || Math.sign(q.x) === -g.dir), (q) => Math.abs(q.zt - p.z)); g.mk = s ? [s.x, CONC + 2.1, s.zt - s.zd * 0.5] : null; } }
    else if (g.go === 'out') { if (dn) g.mk = stB(); else if (p.paid) g.mk = gate(); else { const e = near(st.exits, (q) => Math.hypot(q.z - p.z, q.sd * st.WW - p.x)); g.mk = e ? [e.sd * (st.WW + 0.6), CONC + 2.3, e.z] : null; } }
    return g;
  }
  guide0() {
    const to = this.navTo, p = this.p; if (!to || !p || this.mode !== 'walk') return null; this.navPlan();
    const P = this.navP, L = this.ML.L, tr = p.in === 'tr' ? p.tr : null, run = tr && tr.state === 'run', c = this.curNode(), Y = (x) => `<b style="display:inline;font-size:inherit;color:#ffd84a">${x}</b>`;
    const nm = (q) => (q.ktx ? q.name.replace(/^(KTX|SRT) /, '') : q.city === L.city ? q.name : lineLabel(q)), dot = (q) => `<i class="dot" style="background:${q.color}">${lineNo(q)}</i>`;
    if (!P) return { t: `${stn(to.name)}까지 가는 길을 못 찾았어요`, s: '다른 도시 노선은 🧭 길 안내에서 먼저 받아 주세요' };
    if (!P.legs.length) return tr ? (run ? { t: `🚪 다음 역 ${Y(stn(to.name))}에서 내려요`, s: '목적지예요', alert: 1 } : { t: `🎉 ${stn(to.name)} 도착! 지금 내려요`, s: '열린 문으로 걸어 나가요', alert: 1 }) : { t: `🎉 ${stn(to.name)}에 도착했어요`, s: p.y > 3 ? '나가는 곳(노란 표지)으로 올라가면 밖이에요' : '계단으로 올라가 나가는 곳으로', go: 'out' };
    const g = P.legs[0], way = dirLabel(g.L, g.dir, g.a), tgt = g.L.st[g.b].name, nx = P.legs[1], after = nx ? `${tgt}에서 내려 ${dot(nx.L)}${nm(nx.L)} 갈아타기` : `${tgt}에서 내리면 도착`;
    if (g.L !== L || g.a !== c.i) { // 갈아타야 해요 (다른 노선, 또는 순환선이 끝나는 역)
      const lab = `${dot(g.L)}${nm(g.L)}${g.L === L ? ' ' + dirName(g.L, g.dir) : ''}`;
      const stX = this.stations.get(c.i), xp = stX && stX.xfer.find((x) => x.ts.some((q) => q.t.L === g.L && q.t.i === g.a)); return tr ? { t: `🔁 ${run ? '다음 역에서' : '지금'} 내려서 ${lab}`, s: `대합실의 ${Y('갈아타는 곳')}으로 가요`, alert: 1 } : { t: `🔁 ${lab} 갈아타는 곳으로`, s: p.y > 3 ? `대합실 벽의 ${Y('갈아타는 곳')} 통로로 들어가요 (노란 화살표)` : `계단으로 대합실에 올라가 ${Y('갈아타는 곳')}으로`, go: 'xfer', xp };
    }
    const skip = (t) => !!(t.stops && !t.stops.has(g.b)); // 이 열차는 내릴 역에 서지 않아요
    if (tr) {
      if (tr.dir !== g.dir) return { t: '⚠️ 반대 방향 열차예요', s: `${run ? '다음 역에서' : '여기서'} 내려 ${Y(way)} 열차로 갈아타요`, alert: 1 };
      if (!run && tr.at === g.b) return { t: `🚪 ${stn(tgt)}! 지금 내려요`, s: nx ? `${dot(nx.L)}${nm(nx.L)}으로 갈아타요` : '목적지예요', alert: 1 };
      if (skip(tr)) return { t: `⚠️ 이 ${expressName(L)} 열차는 ${tgt}에 서지 않아요`, s: `${run ? '다음에 서는 역' : '여기'}에서 내려 일반 열차로 갈아타요`, alert: 1 };
      let left = 0; for (let k = run ? tr.st : tr.at + tr.dir; g.L.st[k]; k += tr.dir) { if (!tr.stops || tr.stops.has(k)) left++; if (k === g.b) break; }
      return { t: `${dot(g.L)}${tgt}까지 ${left}정거장${tr.exp ? ` · ${expressName(L)}` : ''}`, s: after, alert: 0 };
    }
    const st = this.stations.get(c.i), down = p.y < 3;
    if (down && st && !st.isl && Math.sign(p.x) === g.dir) return { t: '⚠️ 반대편 타는 곳이에요', s: `계단으로 올라가 ${Y(way)} 표지가 있는 계단으로 내려가요`, alert: 1, go: 'board', wrong: 1, dir: g.dir };
    const cm = down ? this.trains.find((t) => t.dir === g.dir && ((t.at === c.i && t.state !== 'run') || (t.state === 'run' && t.st === c.i))) : null; // 지금 들어오는 · 서 있는 열차
    if (cm && cm.exp && skip(cm)) return { t: `⚠️ 이번 ${expressName(L)} 열차는 타지 마요`, s: `${tgt}에 서지 않아요 · 다음 열차를 기다려요`, alert: 1 };
    return { t: `${dot(g.L)}${Y(way)} 열차 타기`, s: `${cm && cm.exp ? `⚡ 이번 열차는 ${expressName(L)} — 더 빨리 가요 · ` : `${g.stops}정거장 · `}${after}${down ? '' : p.paid ? ` · ${st && !st.isl ? '‘' + dirName(g.L, g.dir) + '’ 쪽 ' : ''}계단으로 타는 곳에 내려가요` : L.ktx ? ' · 표를 확인하고 들어가요' : ' · 먼저 카드를 찍고 들어가요'}`, go: 'board', dir: g.dir };
  }
  pickDest(done) { // 🧭 목적지 고르기 (받아 둔 도시의 모든 역 + KTX · SRT 역)
    const d = document.createElement('div'); d.className = 'm3-menu'; d.style.background = 'rgba(5,9,14,.94)'; d.style.zIndex = 6; this.el.appendChild(d); const was = this.paused; this.paused = true;
    let city = this.navTo ? this.navTo.city : this.ML ? (this.ML.ktx ? 'ktx' : this.ML.city) : this.selCity || 'gwangju', find = '', sel = this.navTo || null, view = this.navView || 'map';
    const end = () => { d.remove(); this.paused = was; this.navK = null; if (done) done(); };
    // 🗺️ 노선도: 실제 역 자리대로 그린 그림. 역을 누르면 목적지로 골라요
    const mapDraw = (cv, all, plan) => {
      const LS = railLines().filter((l) => (city === 'ktx' ? l.ktx : !l.ktx && l.city === city)), hs = city === 'ktx', XY = (q) => (hs ? [-q.rx, -q.rz] : [-q.x, -q.z]); if (!LS.length) return [];
      const r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1), W = Math.max(300, r.width), H = Math.max(200, r.height); cv.width = W * dpr; cv.height = H * dpr; const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      let x0 = 1e18, x1 = -1e18, y0 = 1e18, y1 = -1e18; for (const l of LS) for (const q of l.st) { const [x, y] = XY(q); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      const pad = 34; let sx = (W - pad * 2) / Math.max(1, x1 - x0), sy = (H - pad * 2) / Math.max(1, y1 - y0); sx = Math.min(sx, sy * 2.1); sy = Math.min(sy, sx * 2.1); const ox = (W - (x1 - x0) * sx) / 2, oy = (H - (y1 - y0) * sy) / 2, T = (q) => { const [x, y] = XY(q); return [ox + (x - x0) * sx, oy + (y - y0) * sy]; }; /* 화면에 맞춰 조금 늘여 그려요 (노선도라서 괜찮아요) */
      g.fillStyle = '#0d1620'; g.fillRect(0, 0, W, H); g.lineJoin = g.lineCap = 'round';
      const off = new Map(); LS.forEach((l, k) => off.set(l, hs ? (k - (LS.length - 1) / 2) * 1.7 : 0)); // 고속철은 같은 길을 여러 노선이 지나서 조금씩 비켜 그려요
      const path = (l, a, b) => { g.beginPath(); const o = off.get(l) || 0; for (let i = Math.min(a, b); i <= Math.max(a, b); i++) { const [x, y] = T(l.st[i]); if (i === Math.min(a, b)) g.moveTo(x + o, y + o * 0.6); else g.lineTo(x + o, y + o * 0.6); } };
      for (const l of LS) { path(l, 0, l.st.length - 1); g.strokeStyle = l.color; g.lineWidth = hs ? 3 : 4.5; g.globalAlpha = plan && plan.legs.length ? 0.45 : 0.95; g.stroke(); } g.globalAlpha = 1;
      if (plan) for (const leg of plan.legs) if (LS.includes(leg.L)) { path(leg.L, leg.a, leg.b); g.strokeStyle = '#fff'; g.lineWidth = 11; g.stroke(); path(leg.L, leg.a, leg.b); g.strokeStyle = leg.L.color; g.lineWidth = 6.5; g.stroke(); }
      const cur = this.mode === 'walk' && this.p ? this.curNode() : null, pts = [], used = [];
      const label = (t, x, y, col, big) => { g.font = `${big ? 900 : 700} ${big ? 14 : 11.5}px ${F}`; const w = g.measureText(t).width; let lx = x + 8, ly = y - 7; for (const [dx, dy] of [[8, -7], [8, 13], [-8 - w, -7], [-8 - w, 13], [-w / 2, -13], [-w / 2, 20]]) { const bx = x + dx, by = y + dy; if (bx < 2 || bx + w > W - 2 || by < 12 || by > H - 3) continue; if (!used.some((u) => bx < u[2] && bx + w > u[0] && by - 12 < u[3] && by + 2 > u[1])) { lx = bx; ly = by; break; } if (!big) { lx = null; } } if (lx === null) return; used.push([lx - 2, ly - 12, lx + w + 2, ly + 3]); g.lineWidth = 3.5; g.strokeStyle = 'rgba(6,10,15,.92)'; g.strokeText(t, lx, ly); g.fillStyle = col; g.fillText(t, lx, ly); };
      for (const o of all) { const n0 = o.nodes[0], [x, y] = T(n0.L.st[n0.i]), xf = o.nodes.length > 1, isSel = sel && sel.name === o.name && sel.city === o.city, isCur = cur && o.nodes.some((q) => q.L === cur.L && q.i === cur.i), endSt = o.nodes.some((q) => q.i === 0 || q.i === q.L.st.length - 1), hit = find && o.name.includes(find);
        pts.push({ o, x, y }); g.beginPath(); g.arc(x, y, isSel || isCur ? 8 : xf ? 5.5 : 3.4, 0, 7); g.fillStyle = isSel ? '#ffd84a' : isCur ? '#4fe08a' : '#fff'; g.fill(); g.lineWidth = xf || isSel || isCur ? 2.5 : 1.6; g.strokeStyle = isSel || isCur ? '#0d1620' : xf ? '#1b2632' : n0.L.color; g.stroke();
        o._lab = isSel || isCur ? 2 : hit ? 2 : xf || endSt || hs ? 1 : all.length < 40 ? 1 : 0; }
      for (const lv of [2, 1]) for (const q of pts) if (q.o._lab === lv) { const isSel = sel && sel.name === q.o.name && sel.city === q.o.city, isCur = cur && q.o.nodes.some((n) => n.L === cur.L && n.i === cur.i); label((isCur && !isSel ? '📍 ' : isSel ? '🏁 ' : '') + q.o.name, q.x, q.y, isSel ? '#ffd84a' : isCur ? '#7dffb0' : '#e6eef6', lv === 2); }
      return pts;
    };
    const draw = () => {
      const LS = railLines(), cities = [...new Set(LS.map((l) => (l.ktx ? 'ktx' : l.city)))]; if (!cities.includes(city)) city = cities[0];
      const all = stationList().filter((o) => o.city === city), dots = (o) => o.nodes.map((q) => `<i class="dot" style="background:${q.L.color}"></i>`).join(''), chips = () => all.filter((o) => !find || o.name.includes(find)).map((o) => `<button class="m3-chip ${sel && o.name === sel.name && o.city === sel.city ? 'on' : ''}" data-s="${all.indexOf(o)}" style="--lc:#58c7ff">${dots(o)}${o.name}</button>`).join('') || '<span style="color:#9fb2c4">그런 역이 없어요</span>';
      const more = [['seoul', '서울'], ['busan', '부산'], ['daegu', '대구'], ['daejeon', '대전'], ['incheon', '인천']].filter(([c]) => this.app.loadCity && !LS.some((l) => l.city === c)).map(([c, k]) => `<button class="m3-chip" data-c="${c}" style="opacity:.75">＋ ${k} 받기</button>`).join('');
      let pv = ''; if (sel && this.mode === 'walk' && this.p) { const pl = planTrip(this.curNode(), sel); pv = pl ? (pl.legs.length ? `<div class="m3-plan">${pl.legs.map((g, n) => `${n ? '🔁 ' : '🚉 '}<span style="color:${g.L.color}">●</span> ${lineLabel(g.L)} <b>${dirLabel(g.L, g.dir, g.a)}</b> · ${g.L.st[g.a].name} → ${g.L.st[g.b].name} (${g.stops}정거장)`).join('<br>')}<br>⏱️ 약 ${dur(pl.secs)} · 💳 ${won(pl.fare)}쯤</div>` : '<div class="m3-plan">이미 그 역에 있어요</div>') : '<div class="m3-plan">갈 수 있는 길을 못 찾았어요 (이어진 노선이 없어요)</div>'; }
      d.innerHTML = `<h2 style="font-size:24px">🧭 어디까지 갈까요? <small style="font-size:13px;color:#a9bccd;font-weight:700">역을 고르면 타는 방면 · 갈아타는 곳을 알려 드려요</small></h2><div class="m3-row">${cities.map((c) => `<button class="m3-chip ${c === city ? 'on' : ''}" data-ct="${c}" style="--lc:#58c7ff">${c === 'ktx' ? '🚄 KTX · SRT' : CITY_KO[c] || c}</button>`).join('')}${more}<input class="m3-in" placeholder="🔎 역 이름 찾기" value="${find.replace(/"/g, '')}"></div>
      <div class="m3-row"><button class="m3-chip ${view === 'map' ? 'on' : ''}" data-v="map" style="--lc:#58c7ff">🗺️ 노선도</button><button class="m3-chip ${view !== 'map' ? 'on' : ''}" data-v="list" style="--lc:#58c7ff">☰ 역 이름</button></div>
      ${view === 'map' ? '<canvas data-map style="width:min(940px,94vw);height:max(56vh,250px);border-radius:14px;border:1px solid rgba(255,255,255,.12);flex-shrink:0;touch-action:manipulation"></canvas>' : `<div class="m3-row" data-list style="max-height:max(30vh,130px);overflow:auto">${chips()}</div>`}${pv}<div class="m3-row"><button class="m3-chip" data-n>← 닫기</button>${this.navTo ? '<button class="m3-chip" data-off>안내 끄기</button>' : ''}<button class="m3-big" data-ok ${sel ? '' : 'disabled style="opacity:.45"'}>${sel ? `${stn(sel.name)}까지 안내 시작` : '역을 골라 주세요'}</button></div>`;
      const bindS = () => d.querySelectorAll('[data-s]').forEach((b) => (b.onclick = () => { sel = all[+b.dataset.s]; draw(); }));
      bindS(); d.querySelectorAll('[data-ct]').forEach((b) => (b.onclick = () => { city = b.dataset.ct; find = ''; draw(); }));
      d.querySelectorAll('[data-c]').forEach((b) => (b.onclick = () => { const c = b.dataset.c; b.textContent = '받는 중…'; b.disabled = true; this.app.loadCity(c).then(() => { if (!d.parentNode) return; if (SUBWAY.lines.some((l) => l.city === c)) city = c; draw(); }); }));
      d.querySelectorAll('[data-v]').forEach((b) => (b.onclick = () => { view = this.navView = b.dataset.v; draw(); }));
      const cv = $('[data-map]', d), redraw = () => { if (!cv) return []; const pl = sel && this.mode === 'walk' && this.p ? planTrip(this.curNode(), sel) : null; return mapDraw(cv, all, pl); }; let pts = redraw();
      if (cv) cv.onclick = (e) => { const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let b = null, bd = 30; for (const q of pts) { const dd = Math.hypot(q.x - x, q.y - y); if (dd < bd) { bd = dd; b = q; } } if (b) { sel = b.o; draw(); } };
      { const inp = $('.m3-in', d); inp.oninput = () => { find = inp.value.trim(); if (cv) pts = redraw(); else { $('[data-list]', d).innerHTML = chips(); bindS(); } }; }
      $('[data-n]', d).onclick = end; const off = $('[data-off]', d); if (off) off.onclick = () => { this.navTo = null; end(); };
      $('[data-ok]', d).onclick = () => { if (!sel) return; this.navTo = sel; end(); if (this.mode === 'walk') this.say(`🧭 <b>${sel.name}</b>까지 길 안내를 시작해요`, 2600); };
    }; draw();
  }

  // ---------- 자동으로 다니는 열차 (맞은편 · 기다리는 열차) ----------
  auto(t, dt) {
    const M = this.ML, S = M.st, q = S[t.st];
    if (t.state === 'open') { t.dwell += dt; if (t.dwell > (t.stay || 18)) { t.state = 'closing'; if (this.near(t)) { this.app.audio.speak('출입문 닫습니다.', true); this.app.audio.chime(); } } return; }
    if (t.state === 'closing') { if (t.door <= 0.001) { t.state = 'run'; t.at = -1; do { t.st += t.dir; } while (t.stops && S[t.st] && !t.stops.has(t.st)); t.said = 0; if (!S[t.st]) { if (t === this.me) { this.say('🏁 종착역이에요. 여기서 내려요!', 4000); t.state = 'open'; t.at = t.st - t.dir; t.st -= t.dir; t.dwell = 0; t.stay = 600; } else t.dead = true; } } return; }
    if (!q) { t.dead = true; return; } const rem = (q.s - t.s) * t.dir; let v0 = this.vAim(t.s, q.s, t.dir, t.v);
    if (t.stops) v0 = Math.min(v0, this.passV(t)); // 서지 않는 역은 속도를 줄여 지나가요
    const c = clamp((v0 - t.v) / 0.7, M.ktx ? -1.2 : -BMAX, this.aMax(t.v)); if (!this.landing(t, rem)) t.a += clamp(c - t.a, -1.4 * dt, 1.3 * dt); t.v = Math.max(0, t.v + t.a * dt); t.s += t.v * t.dir * dt;
    if (rem < 0.5 && t.v < 0.05) { t.v = 0; t.a = 0; t.state = 'open'; t.dwell = 0; t.stay = M.ktx ? (M.L.real ? (t === this.me ? 55 : 60) : 22) : t === this.me ? 20 : 25; /* 서 있는 시간도 실제처럼: 지하철 20~25초 · 고속열차 1분 */ t.side = q.island ? 1 : -1; t.at = t.st; if (this.near(t)) { this.app.audio.airBrake(); this.app.audio.chime(); this.crowd(t, 4 + (this.rnd() * 7 | 0), -1); } }
    if (t === this.me && !t.said) { const D = Math.abs(q.s - (S[t.st - t.dir] || q).s); if (D - rem > Math.min(160, D * 0.3)) { t.said = 1; this.app.audio.speak(`${t.exp ? '이 열차는 ' + expressName(M.L) + ' 열차입니다. ' : ''}이번 역은 ${q.name}, ${stn(q.name)}입니다. 내리실 문은 ${q.island ? '왼쪽' : '오른쪽'}입니다.${this.xfSay(t.st)}${S[t.st + t.dir] ? '' : ' 이 역은 종착역입니다.'}`, true); } }
  }
  landing(t, rem) { // 자동운전 마지막 몇 미터: 남은 거리에 딱 맞는 제동으로 사뿐히
    if (rem > 5 || t.v > 3.2) return false; if (rem < 0.04) { t.v = 0; t.a = 0; return true; } t.a = t.v < 0.16 ? 0.05 : -(t.v * t.v) / (2 * Math.max(0.03, rem - 0.02)); return true; }
  near(t) { const f = this.focus(); return Math.abs(t.s - f) < 130; }
  focus() { if (this.me && (this.mode !== 'walk' || (this.p && this.p.in === 'tr'))) return this.me.s; const q = this.ML.st[this.sti]; return q ? q.s : this.me ? this.me.s : 0; }
  sched(dt) { // 걸어 다닐 때: 이 역에 열차가 때맞춰 들어와요
    if (this.p.in === 'tr') { // 맞은편 열차 하나
      if (!this.trains.some((t) => t !== this.me) && (this.opT = (this.opT || 0) - dt) < 0) { const m = this.me, s = m.s + m.dir * (this.ML.ktx ? 2400 : 700); this.opT = 50; if (s > 60 && s < this.ML.len - 60) { const o = this.addTrain(-m.dir, s, false); if (this.ML.ktx) o.v = 60; } } return; }
    const M = this.ML, st = M.st[this.sti], X = expressSet(M.L), far = M.ktx ? 1500 : 560; this.expCool = this.expCool || {};
    for (const d of [1, -1]) {
      if (!M.st[this.sti + d]) { this.next[d] = 1e9; continue; }
      const t = this.trains.find((q) => q.dir === d);
      if (t) { const pass = !!(t.stops && !t.stops.has(this.sti)); this.next[d] = t.state === 'run' && t.st === this.sti ? Math.max(1, (st.s - t.s) * d / Math.max(9, t.v * 0.8)) : pass ? Math.max(20, this.next[d]) : 0; continue; }
      this.next[d] -= dt;
      if (this.next[d] < 34) {
        // 급행이 다니는 노선: 세 번에 한 번쯤은 급행 (이 역에 서지 않는 급행은 그냥 지나가요)
        const s = st.s - d * far, s1 = clamp(s, 45, M.len - 45), ex = !!X && !this.expCool[d] && (this.rnd() < 0.5 || (this.expN && this.expN[d] >= 2)), q = this.addTrain(d, s1, false, ex); this.expN = this.expN || {}; this.expN[d] = ex ? 0 : (this.expN[d] || 0) + 1;
        q.v = Math.abs(s1 - s) < 1 ? (M.ktx ? 42 : 15) : 3; q.st = this.sti;
        if (ex && !X.has(this.sti)) { let k = this.sti + d; while (M.st[k] && !X.has(k)) k += d; q.st = M.st[k] ? k : (d > 0 ? M.st.length - 1 : 0); this.next[d] = 36 + this.rnd() * 14; if (this.p.y < 3) this.app.audio.speak(`지금 ${expressName(M.L)} 열차가 통과합니다. 한 걸음 물러서 주시기 바랍니다.`, true); }
        this.expCool[d] = ex ? 1 : 0;
        if (!(ex && !X.has(this.sti)) && this.p.y < 3 && this.t - (this.annT || -99) > 9) { this.annT = this.t; this.app.audio.chime && this.app.audio.chime(); this.app.audio.speak(`지금 ${this.hang(d)}${ex ? ' ' + expressName(M.L) : ''} 열차가 들어오고 있습니다. 안전선 뒤로 한 걸음 물러서 주시기 바랍니다.`, true); }
      }
    }
  }

  // ---------- 승객 ----------
  // 문 앞 줄: 문 양옆에 한 줄씩 (가운데는 내리는 길). q = 이미 걸어온 사람(있으면 그 사람이 줄에 서요)
  addWait(st, d, q) {
    const DL = trainDoors(this.ML.ktx), e = st.isl ? -d * (TI - 1.5) : -d * (T0 + 1.5), inn = st.isl ? -Math.sign(e) : Math.sign(e); st.q = st.q || {};
    let b = null; for (let k = 0; k < 5; k++) { const zd = DL[(this.rnd() * DL.length) | 0], sz = this.rnd() < 0.5 ? 1 : -1, key = d + ':' + zd + ':' + sz, c = st.q[key] || 0; if (!b || c < b.c) b = { zd, sz, key, c }; }
    if (b.c >= 3) return null; st.q[b.key] = b.c + 1;
    const x = e + inn * (1.02 + b.c * 0.55 + this.rnd() * 0.08), z = b.zd + b.sz * (0.88 + this.rnd() * 0.14), face = (inn > 0 ? -Math.PI / 2 : Math.PI / 2) + (this.rnd() - 0.5) * 0.5;
    if (q) { const lane = e + inn * 1.15; q.dir = d; q.zd = b.zd; q.key = b.key; q.m = 'join'; q.face = face; q.path = [[lane, q.o.position.z], [lane, z], [x, z]]; return q; } // 계단 옆 통로로 돌아서 줄로
    const m = pedMesh((this.rnd() * 12) | 0); m.position.set(x, FLOOR, z); m.rotation.y = face; st.g.add(m); const o = { o: m, dir: d, m: 'wait', zd: b.zd, key: b.key, face, sp: 1.15 + this.rnd() * 0.4, ph: this.rnd() * 9 }; st.peds.push(o); return o;
  }
  // 열차가 문을 열면: 기다리던 사람이 타고, 내린 사람은 계단 → 개찰구 → 나가는 곳(또는 갈아타는 곳)으로 걸어가요
  crowd(t, off, on) {
    const st = this.stations.get(t.st >= 0 && t.at === undefined ? t.st : t.at ?? t.st) || this.stations.get(t.st); if (!st) return; const P = st.peds.filter((p) => p.dir === t.dir && p.m === 'wait'), T = st.isl ? TI : T0, ex = -t.dir * T, DL = trainDoors(this.ML.ktx); let k = 0; if (on < 0) on = Math.ceil(P.length * (0.45 + this.rnd() * 0.3)); // 기다리던 사람의 절반쯤이 타요
    for (const p of P) if (k < on) { k++; p.m = 'in'; p.w = 2.2 + this.rnd() * 3.5; p.tx = ex; if (st.q && p.key) st.q[p.key] = Math.max(0, (st.q[p.key] || 1) - 1); }
    const cap = this.app.lite ? 7 : 13, e = st.isl ? -t.dir * (TI - 1.5) : -t.dir * (T0 + 1.5), inn = st.isl ? -Math.sign(e) : Math.sign(e), full = st.i === this.sti && this.mode === 'walk';
    for (let i = 0; i < Math.min(off, cap); i++) {
      const zd = DL[(this.rnd() * DL.length) | 0], m = pedMesh((this.rnd() * 12) | 0), good = st.stairs.filter((q) => st.isl || Math.sign(q.x) === -t.dir), s = good[(this.rnd() * good.length) | 0] || st.stairs[0]; m.position.set(ex, FLOOR, zd + (this.rnd() - 0.5) * 0.5); st.g.add(m);
      const sx = s.x + (this.rnd() - 0.5) * 0.6, path = [[e + inn * (0.7 + this.rnd() * 0.8), zd], [e + inn * (st.isl ? 1.35 : 1.25), s.z - s.zd * 1.6], [sx, s.z], [sx, s.zt]];
      if (full) this.wayOut(st, s.zd, path); // 대합실까지 이어서
      st.peds.push({ o: m, dir: 0, m: 'out', w: 0.7 + i * 0.35 + this.rnd(), path, sp: 1.25 + this.rnd() * 0.35, ph: this.rnd() * 9 });
    }
  }
  wayOut(st, zd, path) { // 계단 위 → 갈아타는 곳, 또는 개찰구 → 나가는 곳
    const X = st.xfer; if (X.length && this.rnd() < Math.min(0.6, 0.22 * X.length)) { const q = X[(this.rnd() * X.length) | 0]; path.push([q.sd * (st.WW - 2.2), q.z + (this.rnd() - 0.5) * 0.8], [q.sd * (st.WW + 4.0), q.z + (this.rnd() - 0.5) * 0.8]); return; }
    const gx = [-2.08, -1.04, 0, 1.04, 2.08][(this.rnd() * 5) | 0], E = st.exits.filter((q) => Math.sign(q.z) === zd), ex = E[(this.rnd() * E.length) | 0]; if (!ex) return; const ez = ex.z + (this.rnd() - 0.5) * 1.4;
    path.push([gx, zd * 19.8], [gx, zd * 22.8], [ex.sd * (st.WW - 1.4), ez], [ex.x - ex.sd * 0.5, ez]);
  }
  walkIn(st) { // 나가는 곳에서 들어오는 사람: 개찰구 → 계단 → 타는 곳 줄
    const ex = st.exits[(this.rnd() * st.exits.length) | 0]; if (!ex) return; let d = this.rnd() < 0.5 ? 1 : -1; if (!this.ML.st[st.i + d]) d = -d; const zd = Math.sign(ex.z), s = st.stairs.find((q) => q.zd === zd && (st.isl || Math.sign(q.x) === -d)); if (!s) return;
    const gx = [-2.08, -1.04, 0, 1.04, 2.08][(this.rnd() * 5) | 0], ez = ex.z + (this.rnd() - 0.5) * 1.4, sx = s.x + (this.rnd() - 0.5) * 0.5, m = pedMesh((this.rnd() * 12) | 0, 'walk'); m.position.set(ex.x - ex.sd * 0.5, ex.y - 0.3, ez); st.g.add(m);
    st.peds.push({ o: m, dir: d, m: 'walkin', w: 0, path: [[ex.sd * (st.WW - 1.4), ez], [gx, zd * 22.8], [gx, zd * 19.8], [sx, s.zt], [sx, s.z], [sx + (st.isl ? 0 : Math.sign(s.x) * -0.9), s.z - zd * 1.4]], sp: 1.2 + this.rnd() * 0.4, ph: this.rnd() * 9 });
  }
  thinOut() { // 느린 기기: 걸어 다니는 사람을 절반으로, 새로 들어오는 사람은 멈춤
    this.thin = 1; for (const st of this.stations.values()) { if (!st.peds) continue; let k = 0; for (let i = st.peds.length - 1; i >= 0; i--) { const p = st.peds[i]; if ((p.m === 'wait' || p.m === 'roam' || p.m === 'walkin') && (k++ & 1)) { if (p.key && st.q) st.q[p.key] = Math.max(0, (st.q[p.key] || 1) - 1); st.g.remove(p.o); st.peds.splice(i, 1); } } }
  }
  fillPeds(st) {
    st.peds = []; st.q = {}; const busy = Math.min(1.6, 1 + st.xfer.length * 0.2), n = Math.round((this.app.lite ? 9 : 17) * busy * (this.ML.ktx ? 0.75 : 1) * (this.thin ? 0.5 : 1));
    for (const d of [1, -1]) { if (!this.ML.st[st.i + d]) continue; const k = Math.round(n * (0.55 + this.rnd() * 0.45)); for (let i = 0; i < k; i++) this.addWait(st, d); }
    // 승강장을 오가는 사람 (서성이기)
    for (let i = 0, k = this.app.lite ? 2 : 4; i < k; i++) { const d = i & 1 ? 1 : -1, e = st.isl ? -d * (TI - 1.5) : -d * (T0 + 1.5), inn = st.isl ? -Math.sign(e) : Math.sign(e), x = e + inn * (st.isl ? 1.9 + this.rnd() * 0.35 : 2.7 + this.rnd() * 0.5), zn = [[-37, -20], [-7, 7], [20, 37]][(this.rnd() * 3) | 0], z = zn[0] + this.rnd() * (zn[1] - zn[0]), m = pedMesh((this.rnd() * 12) | 0, 'walk'); m.position.set(x, FLOOR, z); st.g.add(m); st.peds.push({ o: m, dir: 0, m: 'roam', w: this.rnd() * 5, lane: x, zn, path: [], sp: 0.9 + this.rnd() * 0.35, ph: this.rnd() * 9 }); }
  }
  peds(dt) {
    for (const st of this.stations.values()) { if (!st.peds) continue;
      if (st.i === this.sti && this.mode === 'walk' && this.p && this.p.in === 'st') { // 이 역에 있을 때: 사람들이 조금씩 들어와요
        st.fl = (st.fl ?? 1.5) - dt; if (st.fl < 0) { st.fl = (this.app.lite ? 6.5 : 3.6) * (0.5 + this.rnd()); let n = 0; for (const p of st.peds) if (p.m === 'walkin' || p.m === 'join') n++; if (n < (this.app.lite ? 5 : 9) && !this.thin) this.walkIn(st); } }
      for (let i = st.peds.length - 1; i >= 0; i--) {
        const p = st.peds[i], o = p.o; if (p.m === 'wait') continue; if (p.w > 0) { p.w -= dt; continue; } let tx, tz;
        if (p.m === 'in') { if (!p.a) { tx = o.position.x; tz = p.zd; if (Math.abs(o.position.z - p.zd) < 0.12) p.a = 1; } if (p.a) { tx = p.tx; tz = p.zd; } }
        else { const q = p.path[0]; if (!q) { // 길 끝
            if (p.m === 'join') { p.m = 'wait'; o.rotation.y = p.face; pedPose(o, 'stand'); }
            else if (p.m === 'walkin') { if (!this.addWait(st, p.dir, p)) { p.m = 'roam'; p.lane = o.position.x; p.zn = [-6.5, 6.5]; } }
            else if (p.m === 'roam') { pedPose(o, 'stand'); p.w = 2 + this.rnd() * 7; p.path = [[p.lane, p.zn[0] + this.rnd() * (p.zn[1] - p.zn[0])]]; }
            else { st.g.remove(o); st.peds.splice(i, 1); }
            continue; } [tx, tz] = q; }
        const dx = tx - o.position.x, dz = tz - o.position.z, d = Math.hypot(dx, dz), sp = p.sp * dt;
        if (d <= sp + 0.03) { if (p.m === 'in') { if (p.a) { st.g.remove(o); st.peds.splice(i, 1); } } else p.path.shift(); continue; }
        o.position.x += dx / d * sp; o.position.z += dz / d * sp; o.rotation.y = Math.atan2(dx, dz); p.ph += dt; pedPose(o, 'walk', p.ph);
        if (p.m === 'out' || p.m === 'walkin') { const f = this.floor(st, o.position.x, o.position.z, o.position.y); if (f) o.position.y = f.y; if (o.position.y > CONC - 0.5) for (const g of st.gates) if (Math.abs(o.position.z - g.z) < 0.9 && Math.abs(o.position.x) < 2.7) g.want = Math.max(g.want || 0, 0.7); }
      }
    }
  }
  // 열차 안 승객: 한 칸을 한 덩어리로 (그림 한 번). 몇 가지 꼴을 만들어 두고 돌려 써요
  paxGeo(hs, rev, v) {
    const C = this._pax || (this._pax = {}), key = (hs || 'm') + rev + v; if (C[key]) return C[key];
    const R = mulberry(v * 7717 + (hs ? 131 : 17) + (rev < 0 ? 5 : 0)), B = new GB(), lite = this.app.lite, used = new Set(), busy = 0.45 + 0.55 * R(), put = (pose, x, y, z, ry) => { const q = person((R() * 12) | 0); B.put(lodGeo(q[pose], lite ? 0.1 : 0.06), x * rev, pose === 'sit' ? y + 0.07 - 0.88 * q.scale : y, z * rev, ry + (rev < 0 ? Math.PI : 0)); };
    if (hs) { for (let i = 0, n = Math.round((lite ? 10 : 26) * busy); i < n; i++) { const r = (R() * 12) | 0, sd = R() < 0.5 ? 1 : -1, w = R() < 0.6 ? 1.035 : 0.575, k = r + ':' + sd + ':' + w; if (used.has(k)) continue; used.add(k); put('sit', sd * w, FLOOR + 0.48, -5.55 + r * 0.98 + 0.02, 0); } }
    else { for (let i = 0, n = Math.round((lite ? 9 : 18) * busy); i < n; i++) { const sd = R() < 0.5 ? 1 : -1, b = [-4.5, 0, 4.5][(R() * 3) | 0], z = b + ((R() * 6 | 0) - 2.5) * 0.46, k = sd + ':' + z.toFixed(1); if (used.has(k)) continue; used.add(k); put('sit', sd * 0.98, FLOOR + 0.45, z, sd > 0 ? -Math.PI / 2 : Math.PI / 2); }
      for (let i = 0, n = Math.round((lite ? 3 : 6) * busy); i < n; i++) { const sd = R() < 0.5 ? 1 : -1, z = [-4.5, 0, 4.5][(R() * 3) | 0] + (R() - 0.5) * 2.6; put('hold', sd * 0.42, FLOOR, z, sd > 0 ? Math.PI / 2 : -Math.PI / 2); } }
    const g = B.geo(); g.userData.keep = true; g.userData.used = used; return (C[key] = g);
  }
  fillCar(t) { if (t.pax) return; t.pax = []; t.paxU = []; const hs = t.model.hs; for (let c = 0; c < t.model.n; c++) { const g = this.paxGeo(hs, c === t.model.n - 1 && hs ? -1 : 1, (this.rnd() * 4) | 0), m = new THREE.Mesh(g, matV()); m.matrixAutoUpdate = false; m.updateMatrix(); t.model.cars[c].add(m); t.model.cars[c].pax = m; t.model.cars[c].lodOn = null; t.pax.push(m); t.paxU.push(g.userData.used); } }

  // ---------- 길 · 역 불러오기 ----------
  stream(all) {
    const M = this.ML, f = this.focus(), dr = this.mode === 'drive' ? this.dir : this.p && this.p.in === 'tr' ? this.me.dir : 0, FW = M.ktx ? 700 : 520, a = f - (dr >= 0 ? 170 : FW), b = f + (dr <= 0 ? 170 : FW), C = 100; let n = 0; const far = this.mode !== 'drive' && !(this.p && this.p.in === 'tr') ? 200 : 0;
    const k0 = Math.floor(Math.max(0, far ? f - far : a) / C), k1 = Math.floor(Math.min(M.len - 1, far ? f + far : b) / C);
    for (const [k, g] of this.chunks) if (k < k0 - 1 || k > k1 + 1) { disposeGroup(g); this.chunks.delete(k); }
    const PH = M.ktx ? (globalThis.__hsN === 18 ? 150 : 60) : 0; M.st.forEach((s, i) => { const near = Math.abs(s.s - f) < 60 + PH || (s.s > (far ? f - far : a) - 40 - PH && s.s < (far ? f + far : b) + 60 + PH), q = this.stations.get(i); if (near && !q && (all || !n)) { const o = buildStation(M, i, this.scene, (d) => this.boards[d].mat, this.xfList(i), { lite: this.app.lite, hour: this.app.hour ? this.app.hour() : 10 }); this.fillPeds(o); this.stations.set(i, o); n++; } else if (q && !near && Math.abs(s.s - f) > 260 + PH) { disposeGroup(q.g); this.stations.delete(i); } });
    const order = []; for (let k = k0; k <= k1; k++) if (!this.chunks.has(k)) order.push(k); order.sort((p, q) => Math.abs(p * C + 50 - f) - Math.abs(q * C + 50 - f)); for (const k of order) { if (!all && n) break; this.chunks.set(k, buildTrack(M, k * C, Math.min(M.len, (k + 1) * C), this.scene)); n++; }
  }
  // 운전실 화면 (속도계 · 문 상태)
  cabin() { const t = this.me, g = this.cabG = new THREE.Group(); this.adu = this.dyn(512, 320); this.tcm = this.dyn(512, 320); for (const [d, x, w] of [[this.adu, 0.62, 0.42], [this.tcm, 0.12, 0.42]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.625), signMat(d.tex)); m.position.set(x, 2.02, 9.06); m.rotation.y = Math.PI; m.rotation.order = 'YXZ'; m.rotation.x = -0.42; g.add(m); const b = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, w * 0.625 + 0.04, 0.05), new THREE.MeshBasicMaterial({ color: 0x15191d })); b.material.userData.noWarp = true; b.position.copy(m.position); b.position.z += 0.032; b.position.y -= 0.012; b.rotation.copy(m.rotation); g.add(b); }
    const lv = this.levM = new THREE.Group(), mk = (w, h, d, c, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: c })); m.material.userData.noWarp = true; m.position.set(x, y, z); lv.add(m); }; mk(0.03, 0.2, 0.03, 0x9aa4ad, 0, 0.1, 0); mk(0.17, 0.045, 0.05, 0x22272c, 0, 0.21, 0); lv.position.set(0.95, 1.86, 8.98); g.add(lv); t.model.cars[0].add(g); this.fillCar(t); }
  drawCab() {
    const t = this.me, v = Math.round(Math.abs(t.v * KMH)), lim = this.limNow(t), q = this.ML.st[t.st], rem = q ? (q.s - t.s) * t.dir : 0, k = [v, lim, this.notch, t.state, t.door > 0.5, Math.round(rem / 5), this.atc, this.ato].join(); if (this.adu.k === k) return; this.adu.k = k;
    { const { g, w, h } = this.adu; g.fillStyle = '#05080c'; g.fillRect(0, 0, w, h); const cx = 190, cy = 178, R = 138, A0 = Math.PI * 0.8, SW = Math.PI * 1.4, VM = this.ML.ktx ? 330 : 100, TK = VM / (this.ML.ktx ? 11 : 10), a = (x) => A0 + SW * clamp(x / VM, 0, 1); g.lineWidth = 16; g.strokeStyle = '#1b2631'; g.beginPath(); g.arc(cx, cy, R, A0, A0 + SW); g.stroke(); g.strokeStyle = v > lim ? '#ff4438' : '#35d9a0'; g.beginPath(); g.arc(cx, cy, R, A0, a(v)); g.stroke(); for (let i = 0; i <= Math.round(VM / TK); i++) { const u = a(i * TK); g.strokeStyle = '#cfdbe6'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx + Math.cos(u) * 118, cy + Math.sin(u) * 118); g.lineTo(cx + Math.cos(u) * 104, cy + Math.sin(u) * 104); g.stroke(); if (i % 2 === 0) { g.fillStyle = '#9fb2c4'; g.font = `700 19px ${F}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(i * TK, cx + Math.cos(u) * 82, cy + Math.sin(u) * 82); } }
      const u = a(lim); g.fillStyle = '#ff4438'; g.beginPath(); g.moveTo(cx + Math.cos(u) * 148, cy + Math.sin(u) * 148); g.lineTo(cx + Math.cos(u - 0.06) * 170, cy + Math.sin(u - 0.06) * 170); g.lineTo(cx + Math.cos(u + 0.06) * 170, cy + Math.sin(u + 0.06) * 170); g.fill(); g.fillStyle = '#fff'; g.font = `900 78px ${F}`; g.fillText(v, cx, cy + 4); g.font = `700 20px ${F}`; g.fillStyle = '#8fa3b6'; g.fillText('km/h', cx, cy + 56);
      g.textAlign = 'left'; g.fillStyle = '#8fa3b6'; g.font = `700 20px ${F}`; g.fillText('ATC 신호', 368, 52); g.fillStyle = '#ff5a4d'; g.font = `900 58px ${F}`; g.fillText(lim, 368, 98); g.fillStyle = '#8fa3b6'; g.font = `700 20px ${F}`; g.fillText('제어기', 368, 154); g.fillStyle = this.notch < 4 ? '#58c7ff' : this.notch > 4 ? '#ffb357' : '#fff'; g.font = `900 46px ${F}`; g.fillText(NOTCH[this.notch], 368, 194); g.fillStyle = this.atc ? '#ff4438' : this.ato ? '#35d9a0' : '#2a3947'; g.fillRect(366, 236, 128, 46); g.fillStyle = '#fff'; g.font = `800 22px ${F}`; g.fillText(this.atc ? '자동제동' : this.ato ? '자동운전' : '수동운전', 384, 260); this.adu.tex.needsUpdate = true; }
    { const { g, w, h } = this.tcm; g.fillStyle = '#0b1420'; g.fillRect(0, 0, w, h); g.fillStyle = this.ML.color; g.fillRect(0, 0, w, 48); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.font = `800 25px ${F}`; g.fillText(`${this.hang(t.dir)}`, 16, 25); g.textAlign = 'right'; g.fillText(`승객 ${t.load}`, w - 16, 25); g.textAlign = 'left'; g.fillStyle = '#8fa3b6'; g.font = `700 21px ${F}`; g.fillText(t.state === 'open' ? '정차 중' : '다음 역', 18, 80); g.fillStyle = '#fff'; g.font = `900 44px ${F}`; g.fillText(q ? q.name.slice(0, 9) : '', 18, 124); if (t.state !== 'open') { g.fillStyle = '#ffd84a'; g.font = `800 30px ${F}`; g.textAlign = 'right'; g.fillText(`${Math.max(0, Math.round(rem / 5) * 5)} m`, w - 18, 80); g.textAlign = 'left'; } const op = t.door > 0.5; const NC = t.model.n, kx = 4 / NC; for (let c = 0; c < NC; c++) { const x = 18 + c * 121 * kx; g.fillStyle = '#1d2c3c'; g.fillRect(x, 190, 112 * kx, 56); g.fillStyle = '#c9d6e2'; g.font = `700 20px ${F}`; g.textAlign = 'center'; g.fillText(NC - c, x + 56 * kx, 218); for (let d = 0; d < 4; d++) { g.fillStyle = op ? '#ffb33a' : '#35d977'; g.fillRect(x + (8 + d * 26) * kx, t.side > 0 ? 180 : 248, 18 * kx, 8); } } g.fillStyle = op ? '#ffb33a' : '#35d977'; g.font = `800 24px ${F}`; g.textAlign = 'left'; g.fillText(op ? '출입문 열림' : '출입문 닫힘 · 출발 가능', 18, 288); this.tcm.tex.needsUpdate = true; }
    if (this.levM) this.levM.rotation.x = -(this.notch - 4) * 0.075;
  }
  board(d) { // 승강장 도착 안내판
    const b = this.boards[d], M = this.ML, i = this.mode === 'drive' ? -1 : this.sti, n = this.next ? this.next[d] : 60, t = this.trains.find((q) => q.dir === d), here = t && t.at === i && (t.state === 'open' || t.state === 'closing'), ex = t && t.exp ? expressName(M.L) : '', pass = !!(t && t.stops && i >= 0 && !t.stops.has(i) && t.state === 'run');
    const m = !M.st[(i < 0 ? 0 : i) + d] && i >= 0 ? '여기는 종착역이에요' : pass ? `${ex} 열차가 통과합니다` : here ? '열차가 도착했습니다' : n < 26 && t ? '열차가 들어오고 있습니다' : i < 0 ? `${this.bang(d)}` : `${Math.max(1, Math.ceil(n / 60))}분 뒤 도착`, now = new Date(), clk = `${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}`, k = m + this.endName(d) + ex + clk; if (b.k === k) return; b.k = k; const { g, w, h } = b; g.fillStyle = '#07090b'; g.fillRect(0, 0, w, h); g.textBaseline = 'middle'; g.textAlign = 'right'; g.fillStyle = '#e9edf0'; g.font = `800 30px ${F}`; g.fillText(clk, w - 16, 31); /* 🕒 지금 시각 */ g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = '#4fe08a'; g.font = `800 34px ${F}`; g.fillText(`${this.hang(d)}`, 18, 31);
    if (ex) { const x = 18 + g.measureText(`${this.hang(d)}`).width + 14; g.fillStyle = '#e0352b'; g.fillRect(x, 10, 148, 42); g.fillStyle = '#fff'; g.font = `900 25px ${F}`; g.fillText(`${ex} EXP`, x + 9, 32); }
    g.fillStyle = pass ? '#ff6a4d' : '#ffb33a'; const z = g.measureText(m).width > 400 ? 30 : 38; g.font = `900 ${z}px ${F}`; g.fillText(m, 18, 82); b.tex.needsUpdate = true;
  }
  sign() { const d = this.mode === 'drive' ? this.dir : this.me ? this.me.dir : 1, ex = this.me && this.me.exp ? expressName(this.ML.L) + ' ' : '', { g, w, h } = this.signD; g.fillStyle = '#0a0c0e'; g.fillRect(0, 0, w, h); g.fillStyle = ex ? '#ff5a4d' : '#ffae2a'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `900 ${ex ? 50 : 58}px ${F}`; g.fillText((ex + this.endName(d)).slice(0, 10), w / 2, h / 2 + 3); this.signD.tex.needsUpdate = true; }
  drawScr(t, q, op) { const near = t.state !== 'run' || Math.abs(q.s - t.s) < 2500, m = `${near ? '이번' : '다음'} 정차 역은 ${q.name}입니다`, k = m; if (this.scr.k === k) return; this.scr.k = k; const { g, w, h } = this.scr; g.fillStyle = '#06080a'; g.fillRect(0, 0, w, h); g.fillStyle = '#f2f4f5'; g.textAlign = 'center'; g.textBaseline = 'middle'; let z = 44; g.font = `800 ${z}px ${F}`; while (g.measureText(m).width > w - 24 && z > 22) { z -= 2; g.font = `800 ${z}px ${F}`; } g.fillText(m, w / 2, h / 2 + 2); this.scr.tex.needsUpdate = true; }
  drawLcd() { const t = this.me; if (!t) return; const M = this.ML, q = M.st[t.st] || M.st[M.st.length - 1], op = t.state === 'open'; if (M.ktx) this.drawScr(t, q, op); const ex = t.exp ? expressName(M.L) : '', k = q.name + op + ex + Math.floor(this.t / 3) % 2; if (this.lcd.k === k) return; this.lcd.k = k; const { g, w, h } = this.lcd; g.fillStyle = '#f7fafb'; g.fillRect(0, 0, w, h); g.fillStyle = M.color; g.fillRect(0, 0, w, 40); g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = `800 24px ${F}`; g.fillText(op ? '문이 열렸습니다' : ex ? `${ex} EXPRESS · 이번 역` : '이번 역', 14, 21); g.textAlign = 'right'; g.fillText(this.hang(t.dir), w - 14, 21); g.fillStyle = '#14202c'; g.textAlign = 'center'; g.font = `900 ${q.name.length > 7 ? 44 : 62}px ${F}`; g.fillText(q.name, w / 2, 84); g.fillStyle = '#e0352b'; g.font = `700 21px ${F}`; g.fillText(op ? '발 빠짐에 주의하세요' : `내리실 문은 ${q.island ? '왼쪽' : '오른쪽'}입니다`, w / 2, 130); { const X = this.xfNames(M.st.indexOf(q)).slice(0, 4); let x = w - 16; g.font = `900 17px ${F}`; for (const o of X.reverse()) { const tw = Math.max(30, g.measureText(o.no).width + 16); g.fillStyle = o.c; g.beginPath(); if (g.roundRect) g.roundRect(x - tw, 100, tw, 30, 15); else g.rect(x - tw, 100, tw, 30); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(o.no, x - tw / 2, 116); x -= tw + 5; } if (X.length) { g.fillStyle = '#5d6b78'; g.textAlign = 'right'; g.font = `700 15px ${F}`; g.fillText('갈아타는 곳', x - 2, 116); } } this.lcd.tex.needsUpdate = true; }

  // ---------- 매 프레임 ----------
  frame(dt) {
    if (!this.on || this.mode === 'menu' || this.mode === 'end') return false; if (this.paused) return true; const k = [1, 3, 8][+this.fast || 0] || 1; dt = Math.min(0.1, dt); this.t += dt; this.ft = (this.ft ?? 0.02) * 0.985 + dt * 0.015; if (!this.thin && this.ft > 0.055 && (this.thinT = (this.thinT || 0) + dt) > 4) this.thinOut(); else if (this.ft <= 0.055) this.thinT = 0; /* 초당 18장 아래로 4초쯤 이어지면 사람을 줄여요 */
    for (let i = 0; i < k; i++) { if (!this.on) return false; let left = dt; while (left > 1e-5 && this.on && this.mode !== 'end') { const h = Math.min(0.034, left); left -= h; this.sim(h, i === 0); } } if (!this.on || this.mode === 'end') return false;
    if ((this.sT = (this.sT || 0) - 1) < 0) { const tv = this.me ? this.me.v * k : 0; this.sT = tv > 110 ? 1 : 3; this.stream(false); }
    this.visual(dt); this.hud(); return true;
  }
  sim(dt, first) {
    if (this.mode === 'drive') this.drive(dt); if (this.mode === 'end' || !this.on) return;
    for (let i = this.trains.length - 1; i >= 0; i--) { const t = this.trains[i]; if (!(this.mode === 'drive' && t === this.me)) this.auto(t, dt); const want = t.state === 'open' ? 1 : 0; t.door = clamp(t.door + (want ? 1 : -1) * dt / 2.1, 0, 1); if (t.state === 'closing' && this.mode === 'drive' && t.at === undefined) { /* 문 닫는 중 */ } const f = this.focus(); if (t !== this.me && (t.dead || Math.abs(t.s - f) > (this.ML.ktx ? 3200 : 760))) { t.model.remove(); this.trains.splice(i, 1); } }
    if (this.mode === 'drive') { const m = this.me; if (!this.trains.some((t) => t !== m) && (this.opT = (this.opT || 0) - dt) < 0) { this.opT = 40; const s = m.s + m.dir * 640; if (s > 60 && s < this.ML.len - 60) this.addTrain(-m.dir, s, false); } } else { this.sched(dt); if (first) this.walk(dt); }
    if (this.on) this.peds(dt);
  }
  visual(dt) {
    const M = this.ML, C = this.cam; for (const t of this.trains) { t.model.place(M, t.s, t.dir); if (t.model.hs) t.model.lod(C.position); const e = t.door * t.door * (3 - 2 * t.door); t.model.doorSet(t.side || -1, e); }
    for (const st of this.stations.values()) { for (const p of st.psd) { const t = this.trains.find((q) => q.dir === p.dir && Math.abs(q.s - st.st.s) < 1.2 && q.v < 0.05), o = t ? t.door : 0; if (o !== p.open) { p.open = o; const e = o * o * (3 - 2 * o); p.a.position.z = -0.98 * e; p.b.position.z = 0.98 * e; } const cl = t && t.state === 'closing', inc = this.trains.some((q) => q.dir === p.dir && q.state === 'run' && (st.st.s - q.s) * q.dir > 0 && (st.st.s - q.s) * q.dir < 260); p.lamp.color.set(cl ? (Math.floor(this.t * 5) & 1 ? 0xff5a30 : 0x552211) : o > 0.1 ? 0x35e07a : inc ? (Math.floor(this.t * 2.5) & 1 ? 0xffc030 : 0x554011) : 0x2a5a44); } for (const g of st.gates) { g.want = Math.max(0, (g.want || 0) - dt); if (g.flap) { const o = g.want > 0 ? 1 : 0; g.open += clamp(o - g.open, -dt * 3, dt * 3); g.flap.position.y = -0.62 * g.open; g.flap.updateMatrix(); } } }
    this.app.renderer.toneMappingExposure = 0.92;
    // 카메라
    const P = new THREE.Vector3(), v = new THREE.Vector3(); let hl = 0; this.shake = Math.max(0, (this.shake || 0) - dt * 2.4);
    if (this.mode === 'drive') {
      const t = this.me, car = t.model.cars[0]; for (const c of t.model.cars) c.updateMatrixWorld(true); const L = this.look; if (this.t - (this.lookT || -9) > 3.5 && t.v > 2) { L.y *= 1 - dt * 1.5; L.p *= 1 - dt * 1.5; }
      const bob = Math.sin(this.t * 7.3) * 0.0035 * Math.min(1, t.v / 12) + Math.sin(this.t * 23) * 0.002 * Math.min(1, t.v / 15); if (this.view === 0) { P.set(0.36, 2.66 + bob, 8.3); car.localToWorld(P); C.position.copy(P); C.rotation.set(-0.165 + L.p + car.rotation.x * -1 - this.shake * 0.02, car.rotation.y + Math.PI + L.y, 0); C.fov = 68; hl = M.kind(t.s + t.dir * 30) === 'tun' ? 1 : 0.25; }
      else if (this.view === 1 || this.view === 4) { const up = this.view === 4, s = clamp(t.s + t.dir * (up ? 50 : 62), 5, M.len - 5), hd = M.hd(s), r = (M.off(s) + (up ? -0.7 : 0.35)) * t.dir; C.position.set(M.x(s) - Math.cos(hd) * r, M.y(s) + (up ? 3.95 : 2.1), M.z(s) + Math.sin(hd) * r); P.set(0, up ? 1.6 : 2.2, up ? 2 : 8); car.localToWorld(P); C.lookAt(P); C.fov = up ? 60 : 46; hl = 0.35; }
      else if (this.view === 2) { P.set(0, 2.62, 6.8); t.model.cars[1].localToWorld(P); C.position.copy(P); C.rotation.set(-0.1 + L.p, t.model.cars[1].rotation.y + L.y, 0); C.fov = 74; }
      else if (this.view === 3) { const sd = M.st[t.st] && M.st[t.st].island ? 1 : -1; P.set(sd * 3.3, 3.75, 13.5); car.localToWorld(P); C.position.copy(P); C.rotation.set(-0.13, car.rotation.y - sd * 0.1, 0); C.fov = 46; hl = 0.2; }
    } else {
      const p = this.p, L = this.look; if (p.in === 'st') { const st = this.stations.get(this.sti); if (st) { P.set(p.x, p.y + 1.58, p.z); st.g.localToWorld(P); C.position.copy(P); C.rotation.set(L.p, st.g.rotation.y + L.y + Math.PI, 0); } } else { const t = p.tr, c = clamp(Math.floor((t.model.n * 9 - p.z) / 18), 0, t.model.n - 1), car = t.model.cars[c]; car.updateMatrixWorld(true); const b = Math.sin(this.t * 6.1) * 0.004 * Math.min(1, t.v / 12); P.set(p.x, FLOOR + (this.sit ? 1.14 : 1.56) + b, p.z - ((t.model.n - 1) * 9 - c * 18)); car.localToWorld(P); C.position.copy(P); C.rotation.set(L.p + b, car.rotation.y + L.y + Math.PI, Math.sin(this.t * 1.3) * 0.002 * Math.min(1, t.v / 10)); } C.fov = 70; }
    C.aspect = innerWidth / innerHeight; C.updateProjectionMatrix(); HL.value += clamp(hl - HL.value, -dt * 2, dt * 2);
    // 바깥(하늘) ↔ 터널(어둠)
    { const s = this.focus(), d = this.mode === 'drive' ? this.me.dir : 1; let o = 0; for (const q of [0, 60, 130]) if (M.kind(s + d * q) !== 'tun') o = Math.max(o, 1 - q / 170); if (this.mode === 'walk' && this.p.in === 'st' && M.kind(s) === 'tun') o = 0; this.sky = (this.sky ?? o) + clamp(o - (this.sky ?? o), -dt * 0.9, dt * 0.9); const h = this.app.hour ? this.app.hour() : 12, day = clamp(1 - Math.abs(h - 13) / 7.5, 0, 1) ** 0.5, k = this.sky, F0 = this.scene.fog; F0.color.setRGB(0.018 + k * (0.05 + 0.56 * day), 0.024 + k * (0.07 + 0.72 * day), 0.032 + k * (0.13 + 0.86 * day)); this.scene.background.copy(F0.color); { const q = 0.16 + 0.84 * day; outLight(q * (0.9 + 0.1 * day), q * (0.94 + 0.06 * day), q * (1.12 - 0.12 * day)); } F0.near = 25 + 90 * k; F0.far = 430 + 330 * k; }
    this.drawLcd(); if (this.mode === 'drive') this.drawCab(); this.board(1); this.board(-1);
    { // 🧭 걸어갈 곳을 가리키는 노란 화살표 (벽 너머로도 보여요)
      const gd = this.mode === 'walk' ? this.navG : null, st = gd && gd.mk && this.p.in === 'st' ? this.stations.get(this.sti) : null;
      if (st) { if (!this.navM) { const m = this.navM = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.85, 4), new THREE.MeshBasicMaterial({ color: 0xffd23a, depthTest: false, transparent: true, opacity: 0.92, fog: false })); m.material.userData.noWarp = true; m.renderOrder = 20; m.rotation.x = Math.PI; this.scene.add(m); }
        P.set(gd.mk[0], gd.mk[1] + Math.sin(this.t * 4) * 0.13, gd.mk[2]); st.g.localToWorld(P); this.navM.position.copy(P); this.navM.rotation.y = this.t * 1.6; this.navM.visible = true; }
      else if (this.navM) this.navM.visible = false;
    }
    const t = this.mode === 'drive' ? this.me : this.p.in === 'tr' ? this.p.tr : null, nt = t || this.trains.reduce((b, q) => (!b || Math.abs(q.s - this.focus()) < Math.abs(b.s - this.focus()) ? q : b), null), far = t ? 1 : nt ? clamp(1 - Math.abs(nt.s - this.focus()) / 260, 0, 1) * (this.p.y > 3 ? 0.35 : 1) : 0; this.snd(nt ? nt.v : 0, nt ? nt.a : 0, far, t && M.kind(t.s) === 'tun' ? 1 : 0.6);
  }
  hud() {
    const u = this.u, M = this.ML; const set = (e, t) => { if (e && e._t !== t) { e._t = t; e.innerHTML = t; } };
    if (this.mode === 'drive') {
      const t = this.me, q = M.st[t.st], rem = q ? (q.s - t.s) * t.dir : 0, op = t.state === 'open', lim = this.limNow(t), sk = t.stops && !op ? Math.max(0, Math.abs(t.st - this.leg) - 1) : 0; set(u.nx, op ? (t.exp ? `지금 역 · <b style="display:inline;font-size:inherit;color:#ffd84a">⚡ ${expressName(M.L)}</b>` : '지금 역') : sk ? `다음 정차 역 · <b style="display:inline;font-size:inherit;color:#ffd84a">⚡ ${sk}역 통과</b>` : '다음 역'); set(u.nb, q ? q.name : '-'); const late = Math.round(this.clock - this.due); set(u.ne, op ? (this.offN > 0 ? `내리는 중 ${this.offN}명` : this.boardN > 0 ? `타는 중 ${this.boardN}명` : this.endT ? '종착역 · 수고했어요!' : '✅ 다 탔어요 · 문을 닫아요') : `${rem > 1000 ? (rem / 1000).toFixed(1) + 'km' : Math.max(0, Math.round(rem)) + 'm'} · 도착까지 ${late < 0 ? -late + '초' : '<span style="color:#ff9a6a">' + late + '초 늦음</span>'}`);
      const D = q ? Math.abs(q.s - (t.stops && M.st[this.leg] ? M.st[this.leg] : M.st[t.st - t.dir] || q).s) || 1 : 1; u.bar.style.width = (op ? 100 : clamp(100 * (1 - rem / D), 0, 100)).toFixed(1) + '%'; set(u.sp, String(Math.round(Math.abs(t.v) * KMH))); u.sp.style.color = t.v * KMH > lim + 1.5 ? '#ff5a4d' : '#fff'; set(u.lim, String(lim)); if (u.lim._z !== (lim >= 100)) { u.lim._z = lim >= 100; u.lim.style.fontSize = lim >= 100 ? '15px' : ''; } set(u.nt, this.atc ? 'ATC' : NOTCH[this.notch]); u.ato.classList.toggle('on', !!this.ato);
      const show = q && !op && t.state !== 'closing' && rem < 130 && rem > -26; u.gg.classList.toggle('hidden', !show); if (show) { const e = rem, x = e > 1 ? 72 - 72 * Math.sqrt(Math.min(1, (e - 1) / 129)) : e > -1 ? 76 - e * 4 : 80 + Math.min(20, (-e - 1) * 0.8); u.gi.style.left = clamp(x, 0, 100) + '%'; set(u.gb, e > 1 ? `정지 위치까지 ${e < 20 ? e.toFixed(1) : Math.round(e)}m` : e > -1 ? `🎯 멈추세요! ${Math.round(Math.abs(e) * 100)}cm` : `${(-e).toFixed(1)}m 지나쳤어요`); }
      const okS = t.v < 0.05 && q && Math.abs(rem) <= 1 && !op && t.state !== 'closing' && t.state !== 'ready'; u.dl.classList.toggle('go', !!(okS && q.island)); u.dr.classList.toggle('go', !!(okS && !q.island)); u.dl.disabled = u.dr.disabled = !(t.v < 0.05 && !op); u.dc.disabled = !op; u.dc.classList.toggle('cl', op && this.boardN <= 0 && !(this.offN > 0) && !this.endT); u.rev.disabled = !(t.v < 0.1 && this.over > 0.35 && !op);
    } else {
      const p = this.p; if (p.in === 'tr') { const t = p.tr, q = M.st[t.st] || M.st[t.at], op = t.state === 'open'; set(u.nx, `${M.name} · ${this.hang(t.dir)}${t.exp ? ` <b style="display:inline;font-size:12px;color:#fff;background:#e0352b;border-radius:6px;padding:1px 6px">${expressName(M.L)} EXPRESS</b>` : ''}`); const rem = Math.max(0, (q.s - t.s) * t.dir), far = rem > 1600; set(u.nb, op ? `${q.name} — 문 열림` : `${far ? '다음 역' : '이번 역'} ${q.name}`); set(u.ne, op ? '내리려면 문으로 걸어 나가요' : far ? `${Math.round(t.v * KMH)}km/h · ${rem > 9950 ? Math.round(rem / 1000) : (rem / 1000).toFixed(1)}km 남음 · 약 ${dur(rem / Math.max(t.v, M.ktx ? 62 : 11) + 40)}` : `${Math.round(t.v * KMH)}km/h · 내리실 문 ${q.island ? '왼쪽' : '오른쪽'}`); } /* 먼 역은 남은 거리 · 시간을 알려 줘요 */
      else { const i = this.sti, f = (d) => { if (!M.st[i + d]) return ''; const n = this.next[d], t = this.trains.find((q) => q.dir === d && q.at === i); return `${this.hang(d)} ${t ? '<b style="display:inline;font-size:13px;color:#4fe08a">타는 중</b>' : n < 25 ? '곧 도착' : Math.ceil(n / 60) + '분 뒤'}`; }; set(u.nx, `${lineLabel(M.L)} · ${p.y > 3 ? '대합실' : '타는 곳'}`); set(u.nb, stn(M.st[i].name)); set(u.ne, [f(1), f(-1)].filter(Boolean).join(' · ')); }
      const gd = this.navG = this.guide(), nv = u.nav; if (nv) { if (gd) { nv.classList.remove('hidden'); nv.classList.toggle('alert', !!gd.alert); set(u.nvs, `🧭 ${stn(this.navTo.name)}까지 길 안내`); set(u.nvb, gd.t); set(u.nve, gd.s); if (gd.alert && this.navA !== gd.t) { this.navA = gd.t; this.app.audio.chime && this.app.audio.chime(); this.say(gd.t + (gd.s ? ' · ' + gd.s : ''), 4200); const plain = (x) => String(x).replace(/<i class="dot"[^>]*>[^<]*<\/i>/g, '').replace(/<[^>]+>/g, '').replace(/[^\uAC00-\uD7A3a-zA-Z0-9 ,.!?·()‘’-]/g, ' ').replace(/\s+/g, ' ').trim(); this.app.audio.speak(`길 안내. ${plain(gd.t)}. ${plain(gd.s)}`, true); } if (!gd.alert) this.navA = null; } else nv.classList.add('hidden'); }
    }
  }
  say(t, ms = 2000) { const m = this.u && this.u.msg; if (!m) return; m.innerHTML = t; m.style.opacity = 1; clearTimeout(this.msgT); this.msgT = setTimeout(() => { m.style.opacity = 0; }, ms); }
  key(e, down) {
    if (!this.on || !$('#modal')?.classList.contains('hidden') && $('#modal')) return; const c = e.code; if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName || '')) { e.stopPropagation(); return; } if (!/^(Key|Arrow|Space|Escape|Digit|Enter|Shift)/.test(c)) return; e.stopPropagation(); if (/Arrow|Space/.test(c)) e.preventDefault(); this.keys[c] = down; if (!down || (e.repeat && !/Arrow|KeyW|KeyS/.test(c))) return;
    if (this.mode === 'drive') { if (c === 'KeyW' || c === 'ArrowUp') this.setNotch(Math.max(0, this.notch - 1)); else if (c === 'KeyS' || c === 'ArrowDown') this.setNotch(Math.min(12, this.notch + 1)); else if (c === 'Space') this.setNotch(12); else if (c === 'KeyN') this.setNotch(4); const a = { KeyQ: 'dl', KeyE: 'dr', KeyF: 'dc', KeyH: 'horn', KeyC: 'view', KeyT: 'ato', KeyG: 'say', KeyB: 'rev', Escape: 'quit' }[c]; if (a) this.act(a); }
    else if (this.mode === 'walk' && !this.paused) { if (c === 'KeyE' || c === 'Enter') this.use(); if (c === 'KeyN') this.pickDest(); if (c === 'KeyF') this.setFast(); }
  }
  // ---------- 소리: 구르는 소리 · 인버터(VVVF) 소리 · 이음매 ----------
  sndInit() { const A = this.app.audio; if (this.s1 || !A.ctx) return; try { const c = A.ctx; this.s1 = A.loopNoise(170, 'lowpass', 0.7); this.s2 = A.loopNoise(900, 'bandpass', 0.8); const o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter(); o.type = 'sawtooth'; o2.type = 'triangle'; f.type = 'lowpass'; f.frequency.value = 1900; g.gain.value = 0; o.connect(f); o2.connect(f); f.connect(g); g.connect(A.master); o.start(); o2.start(); this.inv = { o, o2, g }; } catch (e) { /* 소리 없음 */ } }
  snd(v, a, k, tun = 1) { const A = this.app.audio; if (!this.s1) { this.sndInit(); if (!this.s1) return; } const r = Math.min(1, v / 22); A.set(this.s1.g.gain, k * r * 0.5 * tun, 0.15); A.set(this.s2.g.gain, k * r * r * 0.12 * tun, 0.15); A.set(this.s2.f.frequency, 500 + v * 42, 0.2); // 인버터: 속도에 따라 음이 계단처럼 올라갔다 내려와요
    const h = v * KMH, st = h < 8 ? 420 : h < 16 ? 260 + (h - 8) * 26 : h < 28 ? 300 + (h - 16) * 21 : h < 45 ? 270 + (h - 28) * 13 : 330 + (h - 45) * (this.ML && this.ML.ktx ? 2.2 : 6), on = Math.abs(a) > 0.06 && v > 0.15 ? Math.min(1, Math.abs(a) / 0.6) * (h > 60 ? 0.45 : 1) : 0; A.set(this.inv.o.frequency, st, 0.03); A.set(this.inv.o2.frequency, st * 1.5, 0.03); A.set(this.inv.g.gain, k * on * 0.035, 0.09);
    if (v > 3 && k > 0.3 && !(this.ML && this.ML.ktx && v > 30)) { this.jt = (this.jt || 0) + v * 0.016; if (this.jt > 25) { this.jt = 0; A.burst(0.05, 210, 'lowpass', 0.16 * k); setTimeout(() => A.burst(0.05, 190, 'lowpass', 0.13 * k), 2300 / Math.max(6, v)); } }
  }
}
export { CEIL, PLAT };
