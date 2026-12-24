// 🎮 게임패드 · 레이싱 휠(핸들 · 페달 · 기어봉)로 운전하기 — 브라우저의 Gamepad API
//  · 표준 게임패드(엑스박스 · 플레이스테이션 컨트롤러): 꽂으면 바로 — 왼쪽 스틱 조향, 오른쪽 트리거 가속, 왼쪽 트리거 브레이크
//  · 레이싱 휠: 기기마다 축 · 버튼 번호가 달라서 설정의 "맞추기"에서 핸들 · 페달 · 기어봉을 하나씩 움직여 알려 줘요
//  · 다른 사이트 안에 끼워진 화면에서는 브라우저가 컨트롤러 입력을 막을 수 있어요 → blocked
import { S, save } from './state.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const L = (ko, en) => (globalThis.HP_I18N && globalThis.HP_I18N.lang === 'en' ? en : ko); // 화면 글자 (한국어 · 영어)
// 표준 게임패드 기본 배치 (버튼 번호 → 게임 키)
const STD_BTN = { 0: 'KeyE', 1: 'KeyB', 2: 'KeyH', 3: 'KeyC', 4: 'KeyZ', 5: 'KeyX', 8: 'KeyV', 9: 'Escape', 10: 'KeyU', 11: 'KeyI', 12: 'KeyR', 13: 'KeyF', 14: 'Digit1', 15: 'Digit2' };
export const PAD_ACTIONS = [['KeyH', '📯 경적', '📯 Horn'], ['KeyZ', '⬅️ 왼쪽 깜빡이', '⬅️ Left signal'], ['KeyX', '➡️ 오른쪽 깜빡이', '➡️ Right signal'], ['KeyV', '⚠️ 비상등', '⚠️ Hazards'], ['Digit1', '🚪 앞문', '🚪 Front door'], ['Digit2', '🚪 뒷문', '🚪 Rear door'], ['PadRev', '↩️ 후진 ↔ 전진', '↩️ Reverse ↔ forward'], ['KeyC', '🎥 시점 바꾸기', '🎥 Change view'], ['KeyU', '🤖 자율주행', '🤖 Self-driving'], ['KeyB', '🅿️ 주차 브레이크', '🅿️ Parking brake'], ['KeyI', '🔑 시동', '🔑 Engine'], ['KeyL', '💡 전조등', '💡 Headlights'], ['KeyK', '🌧️ 와이퍼', '🌧️ Wipers'], ['KeyQ', '🛑 리타더', '🛑 Retarder'], ['KeyG', '⚙️ 기어 (P·R·N·D)', '⚙️ Gear (P·R·N·D)'], ['KeyR', '⬆️ 한 단 올리기', '⬆️ Shift up'], ['KeyF', '⬇️ 한 단 내리기', '⬇️ Shift down'], ['KeyM', '🪞 거울', '🪞 Mirrors'], ['Tab', '🗺️ 큰 지도', '🗺️ Big map'], ['KeyE', '✋ 타기 · 내리기', '✋ Get in · out'], ['Escape', '⏸️ 잠깐 멈춤', '⏸️ Pause']];
const actName = (code) => { const a = PAD_ACTIONS.find((x) => x[0] === code); return a ? L(a[1], a[2]) : ''; };
const stdCfg = () => ({ kind: 'stick', steer: { a: 0, l: -1, r: 1, c: 0 }, gas: { b: 7 }, brake: { b: 6 }, clutch: null, gears: {}, btn: { ...STD_BTN } });
// 모르는 장치: 0번 축을 핸들로만 쳐 두고 (페달 · 버튼은 맞추기에서)
const rawCfg = () => ({ kind: 'wheel', steer: { a: 0, l: -1, r: 1, c: 0 }, gas: null, brake: null, clutch: null, gears: {}, btn: {}, need: true });
const isDown = (b) => !!b && (typeof b === 'object' ? b.pressed || b.value > 0.5 : b > 0.5);
const bVal = (b) => (b ? (typeof b === 'object' ? b.value || (b.pressed ? 1 : 0) : +b) : 0);

export class PadInput {
  constructor() {
    this.out = { on: false, steer: 0, gas: 0, brake: 0, clutch: 0, ly: 0, held: false, kind: '', gear: null, hasClutch: false };
    this.prevB = []; this.lastSteer = 0; this.moveT = 9; this.id = null; this.seen = new Set();
    this.onConnect = null; this.blocked = false; this.idleT = 9;
    try {
      addEventListener('gamepadconnected', (e) => { this.idleT = 9; if (!this.seen.has(e.gamepad.id)) { this.seen.add(e.gamepad.id); if (this.onConnect) this.onConnect(e.gamepad); } });
      addEventListener('gamepaddisconnected', () => { this.idleT = 9; });
    } catch (e) { /* 지원 안 함 */ }
  }
  supported() { return typeof navigator !== 'undefined' && !!navigator.getGamepads; }
  // 연결된 장치들 (축도 버튼도 없는 가짜 장치는 빼요)
  list() {
    if (this.blocked || !this.supported()) return [];
    try { return [...navigator.getGamepads()].filter((g) => g && g.connected !== false && (g.axes.length > 0 || g.buttons.length > 3)); }
    catch (e) { if (e && (e.name === 'SecurityError' || /permission|policy|disallow/i.test(String(e.message)))) this.blocked = true; return []; }
  }
  // 지금 쓰는 장치: 고른 것 → 맞춰 둔 것 → 표준 게임패드 → 축이 가장 많은 것(휠)
  pick(l) {
    if (!l.length) return null;
    const want = S.settings.padUse, all = S.settings.pad || {};
    return l.find((g) => g.id === want) || l.find((g) => all[g.id]) || l.find((g) => g.mapping === 'standard') || [...l].sort((a, b) => b.axes.length - a.axes.length)[0];
  }
  current() { return this.pick(this.list()); }
  cfg(gp) { const all = S.settings.pad || {}; return all[gp.id] || (gp.mapping === 'standard' ? stdCfg() : rawCfg()); }
  setCfg(gp, c) { S.settings.pad = S.settings.pad || {}; S.settings.pad[gp.id] = c; S.settings.padUse = gp.id; save(); }
  clearCfg(gp) { if (S.settings.pad) delete S.settings.pad[gp.id]; save(); }
  // 축 · 버튼 값 읽기 (0~1)
  static amount(gp, m, live) {
    if (!m) return 0;
    if (m.b !== undefined) return bVal(gp.buttons[m.b]);
    const v = gp.axes[m.a]; if (v === undefined) return 0;
    if (live && !live.has(m.a)) return 0; // 아직 한 번도 안 움직인 페달 축 (처음엔 0으로만 읽히는 기기가 있어요)
    return clamp((v - m.rest) / ((m.full - m.rest) || 1), 0, 1);
  }
  // 축마다 처음 값에서 달라진 적이 있는지
  track(gp) {
    if (this.axId !== gp.id) { this.axId = gp.id; this.ax0 = [...gp.axes]; this.live = new Set(); }
    for (let i = 0; i < gp.axes.length; i++) if (!this.live.has(i) && Math.abs(gp.axes[i] - this.ax0[i]) > 0.02) this.live.add(i);
    return this.live;
  }
  static steer(gp, m, kind, range = 1) {
    const v = gp.axes[m.a]; if (v === undefined) return 0;
    // 왼쪽 끝 l → +1, 가운데 c → 0, 오른쪽 끝 r → -1 (게임은 왼쪽이 +)
    let s = v < m.c === m.l < m.c ? (v - m.c) / ((m.l - m.c) || 1) : -(v - m.c) / ((m.r - m.c) || 1);
    const dz = kind === 'stick' ? 0.09 : 0.006;
    s = Math.abs(s) < dz ? 0 : (s - Math.sign(s) * dz) / (1 - dz);
    if (kind === 'stick') s = Math.sign(s) * Math.abs(s) ** 1.6; // 스틱은 가운데 근처를 둔하게 (살짝 움직여도 휙 꺾이지 않게)
    return clamp(s / range, -1, 1);
  }
  // 기어봉(H 모양)이 지금 들어가 있는 자리: 1~6, -1 = 후진, 0 = 중립 · 기어봉을 안 맞췄으면 null
  static lever(gp, c) {
    const gk = c.gears ? Object.keys(c.gears) : []; if (!gk.length) return null;
    for (const k of gk) if (isDown(gp.buttons[c.gears[k]])) return k === 'R' ? -1 : +k;
    return 0;
  }
  // 프레임마다: 조향 · 페달 · 기어봉 값을 내놓고, 버튼이 눌린 순간 api.press(code) / 떼면 api.release(code)
  poll(dt, api) {
    const o = this.out;
    // 컨트롤러가 없을 때는 0.5초에 한 번만 찾아봐요 (태블릿이 느려지지 않게)
    if (!o.on) { this.idleT += dt; if (this.idleT < 0.5) return o; this.idleT = 0; }
    const gp = S.settings.padOff ? null : this.current();
    if (!gp) { if (o.on) { o.on = false; o.steer = o.gas = o.brake = o.clutch = o.ly = 0; o.held = false; o.gear = null; this.id = null; } return o; }
    const c = this.cfg(gp); o.on = true; o.kind = c.kind; o.need = !!c.need; o.name = gp.id; o.hasClutch = !!c.clutch;
    o.steer = c.steer ? PadInput.steer(gp, c.steer, c.kind, +S.settings.padRange || 1) : 0;
    o.ly = c.kind === 'stick' ? -(gp.axes[1] || 0) : 0; // 왼쪽 스틱 위아래 (걸어 다닐 때 앞 · 뒤)
    const lv = this.track(gp);
    o.gas = PadInput.amount(gp, c.gas, lv); o.brake = PadInput.amount(gp, c.brake, lv); o.clutch = PadInput.amount(gp, c.clutch, lv);
    // 핸들을 지금 잡고 돌리는 중인지 (자율주행 중에는 손을 대야만 넘겨받아요)
    if (Math.abs(o.steer - this.lastSteer) > 0.012) { this.moveT = 0; this.lastSteer = o.steer; } else this.moveT += dt;
    o.held = c.kind === 'stick' ? Math.abs(o.steer) > 0.02 : this.moveT < 0.7;
    // 버튼 (처음 본 순간에 이미 눌려 있던 것은 누른 것으로 치지 않아요)
    const nb = gp.buttons.length; if (this.id !== gp.id) { this.id = gp.id; this.prevB = []; for (let i = 0; i < nb; i++) this.prevB[i] = isDown(gp.buttons[i]); this.lastSteer = o.steer; this.moveT = 9; o.held = c.kind === 'stick' && Math.abs(o.steer) > 0.02; }
    for (let i = 0; i < nb; i++) {
      const d = isDown(gp.buttons[i]), was = !!this.prevB[i]; this.prevB[i] = d; if (d === was) continue;
      const code = c.btn && c.btn[i]; if (!code) continue;
      if (d) api.press(code); else api.release(code);
    }
    o.gear = PadInput.lever(gp, c);
    return o;
  }
  // 부딪히거나 덜컹할 때 손에 떨림 (되는 컨트롤러만)
  rumble(k, ms = 160) {
    if (!this.out.on || S.settings.padRumble === false) return;
    try {
      const gp = this.current(), va = gp && gp.vibrationActuator;
      if (va && va.playEffect) { const p = va.playEffect('dual-rumble', { startDelay: 0, duration: ms, strongMagnitude: clamp(k, 0, 1), weakMagnitude: clamp(k * 0.6, 0, 1) }); if (p && p.catch) p.catch(() => {}); }
    } catch (e) { /* 떨림 없는 기기 */ }
  }
}

// ── 설정 화면: 연결 확인 + 맞추기 ──
// box 안에 그려 넣어요. 화면을 새로 그리거나 닫으면 알아서 멈춰요
export function padPanel(box, pad, toast, pagesUrl) {
  let raf = 0, wiz = null, bind = null, alive = true;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const snap = (gp) => ({ a: [...gp.axes], b: gp.buttons.map(bVal) });
  const STEPS = [
    ['center', L('핸들을 좌우로 한 번 흔들고 페달도 한 번씩 밟았다 뗀 다음, 핸들을 <b>가운데</b>에 두고 [다음]을 눌러요', 'Wiggle the wheel once and tap each pedal, then hold the wheel <b>centred</b> and press [Next]')],
    ['left', L('핸들을 <b>왼쪽 끝까지</b> 돌리고 잠깐 그대로 있어요 (저절로 넘어가요)', 'Turn the wheel <b>all the way left</b> and hold it there (it moves on by itself)')],
    ['right', L('이번엔 <b>오른쪽 끝까지</b> 돌리고 잠깐 그대로 있어요', 'Now turn it <b>all the way right</b> and hold it there')],
    ['gas', L('핸들은 놓고, <b>가속 페달</b>을 끝까지 밟았다가 떼요', 'Let go of the wheel, then press the <b>accelerator</b> all the way and release it')],
    ['brake', L('<b>브레이크 페달</b>을 끝까지 밟았다가 떼요', 'Press the <b>brake pedal</b> all the way and release it')],
    ['clutch', L('<b>클러치 페달</b>을 끝까지 밟았다가 떼요 (없으면 건너뛰기)', 'Press the <b>clutch pedal</b> all the way and release it (Skip if there is none)')],
    ...['1', '2', '3', '4', '5', '6', 'R'].map((g) => ['g' + g, L(`기어봉을 <b>${g === 'R' ? '후진(R)' : g + '단'}</b>에 넣고 잠깐 그대로 있어요 (${g === '1' ? '기어봉이 없으면' : '그 자리가 없으면'} 건너뛰기)`, `Put the shifter in <b>${g === 'R' ? 'reverse (R)' : 'gear ' + g}</b> and hold it there (Skip if ${g === '1' ? 'you have no shifter' : 'it has no such slot'})`)]),
  ];
  const PED = ['gas', 'brake', 'clutch'];
  // 단계가 바뀔 때: 축이 움직인 자취 · 버튼이 눌린 적을 새로 적기 시작
  function stepInit(gp) {
    wiz.h = gp.axes.map((v) => [v]); wiz.sv = [...gp.axes]; wiz.st = gp.axes.map(() => 0);
    wiz.b0 = gp.buttons.map(isDown); wiz.seen = {}; wiz.hb = -1; wiz.ht = 0; wiz.wait = 0.6; wiz.t = 0;
  }
  function wizTick(gp, dt) {
    wiz.t += dt; if (wiz.wait > 0) wiz.wait -= dt;
    gp.axes.forEach((v, i) => {
      const h = wiz.h[i] || (wiz.h[i] = [v]);
      if (Math.abs(v - h[h.length - 1]) > 0.03) { h.push(v); if (h.length > 600) wiz.h[i] = h.filter((x, k) => k % 2 === 0 || k === h.length - 1); }
      if (Math.abs(v - wiz.sv[i]) < 0.03) wiz.st[i] += dt; else { wiz.sv[i] = v; wiz.st[i] = 0; }
    });
    gp.buttons.forEach((b, i) => { if (!isDown(b)) wiz.b0[i] = false; else if (!wiz.b0[i]) wiz.seen[i] = true; }); // 처음부터 눌려 있던 것은 한 번 뗀 뒤부터 쳐요
  }
  // 이미 다른 페달이 같은 축을 같은 쪽으로 쓰고 있으면 겹침 (한 축을 가속 · 브레이크가 반대쪽으로 나눠 쓰는 기기는 괜찮아요)
  const clash = (c, k, a, rest, full) => (c.steer && c.steer.a === a) || PED.some((p) => p !== k && c[p] && c[p].a === a && Math.sign(c[p].full - c[p].rest) === Math.sign(full - rest));
  const usedBtn = (c) => [...PED.map((p) => c[p] && c[p].b), ...Object.values(c.gears)].filter((v) => v !== undefined && v !== null);
  // 지금 단계에서 "이거다" 싶은 입력 (없으면 null). manual = [다음]을 직접 눌렀을 때 (조금 더 너그럽게)
  function candidate(gp, manual) {
    const [k] = STEPS[wiz.i], c = wiz.c, R = wiz.rest, ax = gp.axes;
    if (k === 'center') return null;
    if (k === 'left') {
      // 가운데에서 가장 멀리, 죽 이어서 움직인 축 (한 번에 값이 튄 축은 페달이 깨어난 것일 수 있어요)
      let bi = -1, bd = 0.3;
      ax.forEach((v, i) => { const d = Math.abs(v - R.a[i]); if (d > bd && (manual || wiz.h[i].length >= 6)) { bd = d; bi = i; } });
      return bi < 0 ? null : { a: bi, v: ax[bi], hold: wiz.st[bi], need: 1 };
    }
    if (k === 'right') {
      const a = c.steer && c.steer.a; if (a === undefined || a === null) return null;
      const d = ax[a] - R.a[a]; if (Math.abs(d) < 0.3 || d * (c.steer.l - R.a[a]) > 0) return null;
      if (!manual && Math.abs(d) < 0.6 * Math.abs(c.steer.l - R.a[a])) return null; // 가다가 잠깐 멈춘 것을 끝으로 잡지 않게 (왼쪽 끝의 60%는 넘어야)
      return { a, v: ax[a], hold: wiz.st[a], need: 1 };
    }
    if (PED.includes(k)) {
      // ① 밟았다 뗀 축: 지금 가만히 있는 값(뗀 값)에서 멀리 갔다가 돌아온 자취가 있는 것
      let best = null;
      ax.forEach((v, i) => {
        if (wiz.st[i] < 0.35) return;
        const h = wiz.h[i], i1 = h.findIndex((x) => Math.abs(x - v) < 0.25); if (i1 < 0) return;
        let far = v; for (let q = i1; q < h.length; q++) if (Math.abs(h[q] - v) > Math.abs(far - v)) far = h[q];
        if (Math.abs(far - v) < 0.5 || clash(c, k, i, v, far)) return;
        if (!best || Math.abs(far - v) > Math.abs(best.full - best.rest)) best = { a: i, rest: v, full: far, hold: 1, need: 0 };
      });
      if (best) return best;
      // ② 눌렀다 뗀 버튼 (페달이 버튼으로 잡히는 기기)
      const ub = usedBtn(c), b = Object.keys(wiz.seen).map(Number).find((q) => !isDown(gp.buttons[q]) && !ub.includes(q));
      if (b !== undefined) return { b, hold: 1, need: 0 };
      if (!manual) return null;
      // ③ [다음]을 누른 순간 밟고 있는 것: 이 단계에서 가장 많이 움직인 축 (뗀 값 = 지금 값에서 가장 먼 값)
      ax.forEach((v, i) => {
        const h = wiz.h[i]; let far = v; for (const x of h) if (Math.abs(x - v) > Math.abs(far - v)) far = x;
        if (Math.abs(far - v) < 0.3 || clash(c, k, i, far, v)) return;
        if (!best || Math.abs(far - v) > Math.abs(best.full - best.rest)) best = { a: i, rest: far, full: v };
      });
      if (best) return best;
      const b2 = gp.buttons.findIndex((q, i) => isDown(q) && !wiz.b0[i] && !ub.includes(i));
      if (b2 < 0 && best === null) { const b3 = gp.buttons.findIndex((q, i) => isDown(q) && !ub.includes(i) && !(c.btn && c.btn[i])); if (b3 >= 0) return { b: b3 }; }
      return b2 >= 0 ? { b: b2 } : null;
    }
    // 기어봉: 이 단계에서 새로 눌린 채로 있는 버튼
    const ub = usedBtn(c), b = gp.buttons.findIndex((q, i) => isDown(q) && !ub.includes(i) && !wiz.b0[i]);
    if (b < 0) { wiz.hb = -1; wiz.ht = 0; return null; }
    return { b, hold: wiz.hb === b ? wiz.ht : 0, need: 0.6 };
  }
  function wizNext(skip, auto) {
    const gp = pad.current(); if (!gp || !wiz) return;
    const [k] = STEPS[wiz.i], c = wiz.c, R = wiz.rest;
    if (!skip) {
      const cd = candidate(gp, !auto);
      if (k === 'center') { wiz.rest = snap(gp); c.steer = null; }
      else if (k === 'left') { if (!cd) return msg(L('핸들이 움직인 것이 안 보여요 — 왼쪽 끝까지 돌린 채로 다시 눌러 주세요', 'No wheel movement seen — hold it all the way left and press again')); c.steer = { a: cd.a, l: cd.v, c: R.a[cd.a] }; }
      else if (k === 'right') {
        if (!cd) return msg(L('오른쪽으로 돌린 것이 안 보여요 — 오른쪽 끝까지 돌린 채로 다시 눌러 주세요', 'No turn to the right seen — hold it all the way right and press again'));
        // 가운데: 처음 잡은 값이 양 끝의 한가운데 근처면 그대로, 많이 어긋나 있으면 한가운데로
        const mid = (c.steer.l + cd.v) / 2, half = Math.abs(cd.v - c.steer.l) / 2;
        c.steer.r = cd.v; if (Math.abs(c.steer.c - mid) > 0.15 * half) c.steer.c = mid;
      } else if (PED.includes(k)) {
        if (!cd) return msg(L('페달이 밟힌 것이 안 보여요 — 끝까지 밟았다가 떼 주세요 (없으면 건너뛰기)', 'No pedal press seen — press it all the way and release (or Skip)'));
        c[k] = cd.a !== undefined ? { a: cd.a, rest: cd.rest, full: cd.full } : { b: cd.b };
      } else { if (!cd) return msg(L('기어가 들어간 것이 안 보여요 — 넣은 채로 다시 눌러 주세요 (없으면 건너뛰기)', 'No gear seen — hold the shifter in gear and press again (or Skip)')); c.gears[k.slice(1)] = cd.b; }
    } else if (k === 'center' || k === 'left' || k === 'right') return msg(L('핸들은 건너뛸 수 없어요', 'The wheel steps cannot be skipped'));
    else if (PED.includes(k)) c[k] = null;
    else if (k === 'g1') wiz.i = STEPS.length - 1; // 기어봉 없음: 나머지 단도 건너뜀
    wiz.i++;
    if (wiz.i >= STEPS.length) { delete c.need; c.kind = 'wheel'; if (!c.steer || c.steer.r === undefined) { wiz = null; draw(); return; } pad.setCfg(gp, c); wiz = null; toast(L('🎮 핸들 · 페달을 맞췄어요 — 이제 운전해 보세요', '🎮 Wheel and pedals are set up — go for a drive'), 'good', 2600); }
    else stepInit(gp);
    draw();
  }
  const msg = (t) => { const e = box.querySelector('.pd-msg'); if (e) e.textContent = t; };
  let framed = false; try { framed = self !== top; } catch (e) { framed = true; }
  const HEAD = () => `<p class="muted">${L('컨트롤러를 꽂으면 여기에 이름과 움직임이 보여요. 게임패드는 바로 되고(왼쪽 스틱 = 핸들, 오른쪽 트리거 = 가속, 왼쪽 트리거 = 브레이크), 레이싱 휠은 <b>맞추기</b>에서 핸들 · 페달 · 기어봉을 하나씩 움직여 알려 주세요.', 'Plug in a controller and its name and movements show up here. Gamepads work right away (left stick = steering, right trigger = accelerator, left trigger = brake). For a racing wheel, use <b>Set up</b> and move the wheel, pedals and shifter one at a time.')}</p>`;
  function draw() {
    box.setAttribute('data-noi18n', '');
    if (!pad.supported()) { box.innerHTML = `<p class="muted">${L('이 브라우저는 게임 컨트롤러 입력을 지원하지 않아요.', 'This browser does not support game controllers.')}</p>`; return; }
    const gps = pad.list(), gp = pad.pick(gps);
    if (pad.blocked) {
      box.innerHTML = `<p class="muted">⚠️ ${L('지금 이 화면은 다른 사이트 안에 끼워져 있어서, 브라우저가 컨트롤러 입력을 막고 있어요. 컨트롤러로 운전하려면 게임을 <b>따로 연 주소</b>(게임만 있는 주소)에서 해 주세요.', 'This game is embedded inside another site right now, and the browser is blocking controller input here. To drive with a controller, open the game <b>at its own address</b>.')}</p>${pagesUrl ? `<p><a href="${esc(pagesUrl)}" target="_blank" rel="noopener">🔗 ${L('컨트롤러가 되는 주소로 열기', 'Open the address where controllers work')}</a></p>` : ''}`;
      return;
    }
    const off = !!S.settings.padOff;
    const sw = `<label class="pd-chk"><input type="checkbox" class="pd-on" ${off ? '' : 'checked'}> ${L('컨트롤러로 운전하기', 'Drive with the controller')}</label>`;
    if (!gp) { box.innerHTML = `${HEAD()}<p class="muted">${L('연결된 컨트롤러가 아직 안 보여요. 컨트롤러를 꽂거나(블루투스는 연결한 뒤) <b>아무 버튼이나 한 번 눌러</b> 주세요. 핸들을 꽂았는데도 여기에 안 나오면, 이 기기가 그 핸들을 알아보지 못하는 거예요.', 'No controller seen yet. Plug one in (or pair it over Bluetooth) and <b>press any button once</b>. If a wheel is plugged in but never shows up here, this device does not recognise it.')}${framed ? ' ' + L('이 화면처럼 다른 사이트 안에 끼워진 곳에서는 브라우저가 컨트롤러를 안 보여 줄 수도 있어요 — 그럴 땐 게임을 따로 연 주소에서 해 보세요.', 'When the game is embedded inside another site like this, the browser may hide controllers — if so, open the game at its own address.') : ''}</p>${off ? sw : ''}`; hook(); return; }
    const c = pad.cfg(gp), saved = !!(S.settings.pad || {})[gp.id];
    let h = `${HEAD()}<p><b>${esc(gp.id.replace(/\s*\(.*?Vendor.*?\)\s*/i, '').slice(0, 60))}</b> <span class="muted">· ${L(`축 ${gp.axes.length}개 · 버튼 ${gp.buttons.length}개`, `${gp.axes.length} axes · ${gp.buttons.length} buttons`)} · ${gp.mapping === 'standard' ? L('표준 게임패드', 'standard gamepad') : L('휠 · 기타', 'wheel · other')}${saved ? L(' · 맞춤 저장됨', ' · setup saved') : c.need ? L(' · 아직 안 맞춤', ' · not set up yet') : ''}</span></p>`;
    if (gps.length > 1) h += `<p class="muted">${L(`컨트롤러 ${gps.length}개`, `${gps.length} controllers`)}: ${gps.map((g, i) => `<button type="button" class="pd-use${g === gp ? ' on' : ''}" data-use="${i}">${L(`${i + 1}번`, `#${i + 1}`)}</button>`).join(' ')}</p>`;
    h += '<div class="pd-live"></div>';
    if (wiz) h += `<div class="pd-wiz"><p>${wiz.i + 1} / ${STEPS.length} · ${STEPS[wiz.i][1]}</p><div class="pd-hold"><i></i></div><div class="pd-row"><button type="button" class="primary" data-w="next">${L('다음', 'Next')}</button><button type="button" data-w="skip">${L('건너뛰기', 'Skip')}</button><button type="button" data-w="stop">${L('그만', 'Cancel')}</button></div><small class="pd-msg muted"></small></div>`;
    else {
      h += `<div class="pd-row"><button type="button" class="primary" data-w="start">🎯 ${L('핸들 · 페달 맞추기', 'Set up wheel · pedals')}</button><button type="button" data-w="btn">🔘 ${L('버튼 지정', 'Assign buttons')}</button>${saved ? `<button type="button" data-w="reset">${L('처음으로', 'Reset')}</button>` : ''}</div>`;
      if (gp.mapping === 'standard' && !saved) h += `<p class="muted">${L('A 타기 · 내리기 · B 주차 브레이크 · X 경적 · Y 시점 · LB / RB 깜빡이 · 십자키 ↑↓ 기어, ←→ 앞문 · 뒷문 · START 잠깐 멈춤 · 왼쪽 트리거를 계속 누르면 후진', 'A get in · out · B parking brake · X horn · Y view · LB / RB signals · D-pad ↑↓ gears, ←→ doors · START pause · keep holding the left trigger to reverse')}</p>`;
      h += `<label>${L('핸들을 얼마나 돌리면 끝까지 꺾이나', 'How far to turn for full lock')} <select class="pd-range">${[[1, L('끝까지 돌려야 (기본)', 'All the way (default)')], [0.75, L('4분의 3', 'Three quarters')], [0.5, L('절반만 돌려도', 'Half way')], [0.35, L('조금만 돌려도', 'Just a little')]].map(([v, n]) => `<option value="${v}" ${(+S.settings.padRange || 1) === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`;
      if (saved) h += `<label>${L('조종 방식', 'Controller type')} <select class="pd-kind"><option value="wheel" ${c.kind === 'wheel' ? 'selected' : ''}>${L('레이싱 휠 (돌린 만큼 바로)', 'Racing wheel (direct)')}</option><option value="stick" ${c.kind === 'stick' ? 'selected' : ''}>${L('게임패드 스틱 (부드럽게)', 'Gamepad stick (smoothed)')}</option></select></label>`;
      h += `<label class="pd-chk"><input type="checkbox" class="pd-rumble" ${S.settings.padRumble !== false ? 'checked' : ''}> ${L('부딪히거나 덜컹할 때 떨림 (되는 컨트롤러만)', 'Rumble on bumps and crashes (if the controller can)')}</label>${sw}`;
      if (c.kind === 'wheel' && !c.need) h += `<p class="muted">${L('레이싱 휠로 몰 때는 브레이크를 밟고 있어도 저절로 후진하지 않아요.', 'With a racing wheel the bus never reverses by itself while you hold the brake.')} ${Object.keys(c.gears || {}).length ? L('후진은 기어봉의 R로 해요.', 'Use R on the shifter to reverse.') : L('후진은 <b>버튼 지정</b>에서 "후진 ↔ 전진"을 버튼에 맡기거나, 화면의 기어 단추로 해요.', 'To reverse, give a button "Reverse ↔ forward" in <b>Assign buttons</b>, or use the gear buttons on screen.')}</p>`;
      if (bind) h += `<div class="pd-bind"><p>${L('버튼에 맡길 일을 고른 다음, 컨트롤러에서 그 버튼을 눌러요.', 'Pick a job below, then press the controller button that should do it.')}${bind.code ? ` <b>${L('지금', 'Now')}: ${esc(actName(bind.code))} — ${L('버튼을 누르세요', 'press a button')}</b>` : ''}</p><div class="pd-acts">${PAD_ACTIONS.map(([code]) => { const b = Object.keys(c.btn || {}).filter((k) => c.btn[k] === code); return `<button type="button" data-act="${code}" class="${bind.code === code ? 'on' : ''}">${actName(code)}${b.length ? ` <i>${b.map((x) => L(`${+x + 1}번`, `#${+x + 1}`)).join(',')}</i>` : ''}</button>`; }).join('')}</div><div class="pd-row"><button type="button" data-w="btnend">${L('다 했어요', 'Done')}</button></div></div>`;
    }
    box.innerHTML = h; hook();
  }
  function hook() {
    box.querySelectorAll('[data-w]').forEach((b) => (b.onclick = () => {
      const w = b.dataset.w, g = pad.current(); if (!g) return;
      if (w === 'start') { wiz = { i: 0, c: { kind: 'wheel', steer: null, gas: null, brake: null, clutch: null, gears: {}, btn: { ...(pad.cfg(g).btn || {}) } }, rest: snap(g) }; stepInit(g); bind = null; }
      else if (w === 'next') return wizNext(false); else if (w === 'skip') return wizNext(true);
      else if (w === 'stop') wiz = null;
      else if (w === 'btn') bind = { code: null, rest: snap(g) };
      else if (w === 'btnend') bind = null;
      else if (w === 'reset') { pad.clearCfg(g); toast(L('컨트롤러 맞춤을 지웠어요', 'Controller setup cleared'), 'info', 1500); }
      draw();
    }));
    box.querySelectorAll('[data-act]').forEach((b) => (b.onclick = () => { const g = pad.current(); if (!g || !bind) return; bind.code = b.dataset.act; bind.rest = snap(g); draw(); }));
    box.querySelectorAll('[data-use]').forEach((b) => (b.onclick = () => { S.settings.padUse = pad.list()[+b.dataset.use].id; save(); wiz = null; bind = null; draw(); }));
    const rg = box.querySelector('.pd-range'); if (rg) rg.onchange = () => { S.settings.padRange = +rg.value; save(); };
    const rb = box.querySelector('.pd-rumble'); if (rb) rb.onchange = () => { S.settings.padRumble = rb.checked; save(); if (rb.checked) pad.rumble(0.7, 200); };
    const on = box.querySelector('.pd-on'); if (on) on.onchange = () => { S.settings.padOff = !on.checked; save(); };
    const kd = box.querySelector('.pd-kind'); if (kd) kd.onchange = () => { const g = pad.current(); if (!g) return; pad.setCfg(g, { ...pad.cfg(g), kind: kd.value === 'stick' ? 'stick' : 'wheel' }); draw(); };
  }
  let lastN = -1, lastId = '', lastBlk = false, lastT = 0;
  function live(t) {
    if (!alive) return;
    if (!box.isConnected) { alive = false; return; } // 설정 화면을 새로 그렸으면 끝
    if (box.offsetParent === null) { lastT = 0; setTimeout(() => live(performance.now()), 600); return; } // 설정이 닫혀 있으면 쉬어요
    raf = requestAnimationFrame(live);
    t = t || performance.now(); const dt = lastT ? Math.min(0.1, Math.max(0, (t - lastT) / 1000)) : 0; lastT = t;
    const gps = pad.list(), gp = pad.pick(gps), n = gps.length;
    if (n !== lastN || (gp ? gp.id : '') !== lastId || pad.blocked !== lastBlk) { lastN = n; lastId = gp ? gp.id : ''; lastBlk = pad.blocked; wiz = null; bind = null; draw(); }
    if (!gp) return;
    if (wiz) {
      wizTick(gp, dt);
      // 알맞은 입력이 잠깐 그대로 있으면(페달은 밟았다 떼면) 저절로 다음으로 — 두 손으로 핸들을 잡고 있어도 되게
      const cd = wiz.wait > 0 ? null : candidate(gp, false);
      if (cd && cd.b !== undefined && cd.need) { if (wiz.hb === cd.b) wiz.ht += dt; else { wiz.hb = cd.b; wiz.ht = 0; } cd.hold = wiz.ht; }
      const bar = box.querySelector('.pd-hold i'); if (bar) bar.style.width = (cd && cd.need ? Math.round(clamp(cd.hold / cd.need, 0, 1) * 100) : 0) + '%';
      if (cd && cd.hold >= cd.need) { wizNext(false, true); return; }
    }
    // 버튼 지정: 고른 일에 새로 눌린 버튼을 맡겨요
    if (bind && bind.code) { const now = snap(gp), b = newBtn(bind.rest, now); if (b >= 0) { const c = { ...pad.cfg(gp) }; c.btn = { ...(c.btn || {}) }; for (const k of Object.keys(c.btn)) if (c.btn[k] === bind.code) delete c.btn[k]; c.btn[b] = bind.code; delete c.need; pad.setCfg(gp, c); bind = { code: null, rest: now }; draw(); } else bind.rest = { a: now.a, b: now.b.map((v, i) => Math.min(v, bind.rest.b[i] ?? v)) }; }
    const el = box.querySelector('.pd-live'); if (!el) return;
    const c = wiz ? { ...wiz.c, steer: wiz.c.steer && wiz.c.steer.r !== undefined ? wiz.c.steer : null } : pad.cfg(gp), lv = pad.track(gp);
    const o = { steer: c.steer ? PadInput.steer(gp, c.steer, c.kind, wiz ? 1 : +S.settings.padRange || 1) : 0, gas: PadInput.amount(gp, c.gas, lv), brake: PadInput.amount(gp, c.brake, lv), clutch: PadInput.amount(gp, c.clutch, lv) };
    const lg = PadInput.lever(gp, c);
    const pc = (v) => Math.round(Math.abs(v) * 100);
    const bar = (name, v, two) => `<div class="pd-bar"><span>${name}</span><div><i style="${two ? `left:${50 - Math.max(0, v) * 50}%;width:${Math.abs(v) * 50}%` : `left:0;width:${v * 100}%`}"></i></div><b>${two ? (pc(v) ? (v > 0 ? '◀ ' + pc(v) : pc(v) + ' ▶') : '0') : pc(v)}</b></div>`;
    el.innerHTML = bar(L('핸들', 'Wheel'), o.steer, true) + bar(L('가속', 'Gas'), o.gas) + bar(L('브레이크', 'Brake'), o.brake) + (c.clutch ? bar(L('클러치', 'Clutch'), o.clutch) : '')
      + (lg !== null ? `<div class="pd-gear">${L('기어봉', 'Shifter')} <b>${lg === -1 ? 'R' : lg === 0 ? L('N (중립)', 'N') : L(lg + '단', String(lg))}</b></div>` : '')
      + `<div class="pd-raw">${L('축', 'Axes')} ${gp.axes.map((v, i) => `<em>${i}: ${v.toFixed(2)}</em>`).join('')}</div><div class="pd-raw">${L('버튼', 'Buttons')} ${gp.buttons.map((b, i) => `<em class="${isDown(b) ? 'on' : ''}">${i + 1}</em>`).join('')}</div>`;
  }
  const newBtn = (rest, now, skip = []) => now.b.findIndex((v, i) => v > 0.5 && (rest.b[i] ?? 0) < 0.5 && !skip.includes(i));
  draw(); raf = requestAnimationFrame(live);
  return { stop() { alive = false; cancelAnimationFrame(raf); } };
}
