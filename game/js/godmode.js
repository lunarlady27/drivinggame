// 👑 관리자 마음대로 판: 운전 중에 바로 — 돈 · 시간 · 날씨 · 교통 · 순간이동 · 아무 차나 타기 · 힘 · 무적 · 회사 · 이야기 · 업적
import { S, save, newOwned } from './state.js';
import { BUSES, BY_ID } from './data.js';
import { W } from './world.js';
import { isAdmin } from './firebase.js';
import { ACH } from './achieve.js';
import { won } from './util.js';

let app = null, el = null, tab = 'main';
const gm = () => (S.gm = S.gm || {});
const on = (k, d) => (gm()[k] ?? d);
const WX = [['clear', '☀️ 맑음'], ['low', '⛅ 흐림'], ['medium', '🌧️ 비'], ['storm', '⛈️ 폭풍'], ['snow', '❄️ 눈'], ['fog', '🌫️ 안개']];
const HRS = [[5.5, '🌅 새벽'], [8, '🌄 아침'], [13, '🌞 낮'], [18.2, '🌇 저녁'], [21.5, '🌙 밤'], [0.5, '🌌 한밤']];
const TR = [['off', '🚫 차 없음'], ['low', '적게'], ['normal', '보통'], ['high', '많이'], ['jam', '🚗🚗 꽉 막힘']];
const TS = [[0, '⏸️ 멈춤'], [1, '실제 시간'], [30, '30배'], [120, '120배']];
const BOOST = [[1, '보통'], [2, '💪 2배'], [4, '🚀 4배']];

function row(list, cur, attr) { return `<div class="gm-row">${list.map(([v, n]) => `<button data-${attr}="${v}" class="${String(cur) === String(v) ? 'sel' : ''}">${n}</button>`).join('')}</div>`; }
function sw(k, n, d = false) { return `<label class="gm-sw"><input type="checkbox" data-gk="${k}" ${on(k, d) ? 'checked' : ''}><span>${n}</span></label>`; }

function render() {
  if (!el) return;
  if (!isAdmin()) { el.innerHTML = `<div class="gm-card"><h3>🔒 관리자만</h3><p>로그인 화면에서 관리자를 켜면 쓸 수 있어요.</p><button data-close>닫기</button></div>`; bind(); return; }
  const env = app.env && app.env(), h = env ? env.hour : 12, w = env ? env.weather : 'clear';
  const tabs = [['main', '🌍 세상'], ['car', '🚗 내 차'], ['go', '📍 이동'], ['co', '🏢 회사 · 이야기']];
  let body = '';
  if (tab === 'main') {
    body = `<h4>💰 돈</h4>${sw('unlimited', '♾️ 돈 무제한', true)}${sw('storyInf', '📖 처음부터 끝까지 모드에서도 무제한', true)}
      <h4>⏰ 시간 <small>${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}</small></h4>${row(HRS, '', 'hr')}
      <input type="range" class="gm-range" id="gm-hour" min="0" max="23.9" step="0.1" value="${h.toFixed(1)}">
      <h4>⏩ 시간 흐름</h4>${row(TS, S.settings.timeSpeed, 'ts')}
      <h4>🌦️ 날씨</h4>${row(WX, w, 'wx')}
      <h4>🚗 도로 위 차</h4>${row(TR, on('noTraffic') ? 'off' : S.settings.traffic, 'tr')}
      <div class="gm-row"><button data-act="clear">🧹 내 주변 차 모두 치우기</button></div>`;
  } else if (tab === 'car') {
    body = `${app.vmaxPanelHtml ? app.vmaxPanelHtml('gm') : ''}<h4>💪 힘</h4>${row(BOOST, on('boost', 1), 'bo')}
      ${sw('nofine', '🛡️ 무적 · 벌금 · 사고 감점 없음')}${sw('fuel', '⛽ 연료 · 배터리 줄지 않음')}${sw('noLimit', '🏁 속도 제한 경고 없음')}
      <div class="gm-row"><button data-act="fix">🔧 차 새것처럼 · 기름 가득</button></div>
      <h4>🚌 아무 차나 공짜로 바로 타기</h4><input id="gm-q" class="gm-q" placeholder="찾기: 버스 · 전기 · 트럭 · 이름…">
      <div class="gm-veh" id="gm-veh"></div>`;
  } else if (tab === 'go') {
    const sp = Object.entries(W.spawns || {}).filter(([, v]) => v && v.label);
    body = `<h4>📍 순간이동 (${sp.length}곳)</h4><div class="gm-go">${sp.map(([k, v]) => `<button data-tp="${k}">${v.label}</button>`).join('')}</div>`;
  } else {
    const C = S.career && S.career.on ? S.career : null, T = S.story || {};
    body = `<h4>🏢 내 회사</h4>${C ? `<p>${C.name} · 버스 ${C.buses.length}대 · 노선 ${C.routes.length}개 · 평판 ${Math.round(C.rep)}</p>
      <div class="gm-row"><button data-act="co5">🚌 새 버스 5대 공짜</button><button data-act="corep">⭐ 평판 100</button><button data-act="corts">🗺️ 노선 5개 더</button></div>` : '<p class="muted">아직 회사가 없어요 — 첫 화면 ‘내 회사’에서 세워요</p>'}
      <h4>📖 처음부터 끝까지</h4><p class="muted">${T.on ? '지금 이야기 모드예요' : '지금은 일반 모드예요'}</p>
      <div class="gm-row"><button data-act="stnext">⏭️ 다음 단계 바로 완료</button><button data-act="stall">✅ 면허 · 입사 · 근무 다 완료</button></div>
      <h4>🏆 모으기</h4><div class="gm-row"><button data-act="ach">🏆 업적 모두 열기</button><button data-act="stamp">📮 명소 도장 모두 찍기</button></div>`;
  }
  el.innerHTML = `<div class="gm-card"><div class="gm-head"><b>👑 관리자 마음대로</b><button data-close>✕</button></div>
    <div class="gm-tabs">${tabs.map(([k, n]) => `<button data-tab="${k}" class="${tab === k ? 'sel' : ''}">${n}</button>`).join('')}</div><div class="gm-body">${body}</div></div>`;
  bind();
  if (tab === 'car') vehList('');
}
function vehList(q) {
  const box = el.querySelector('#gm-veh'); if (!box) return;
  q = q.trim().toLowerCase();
  const all = Object.values(BY_ID).filter((s) => s && s.name && !s.hidden && !String(s.id).includes('~'));
  const hit = all.filter((s) => !q || (s.name + ' ' + (s.cls || '') + ' ' + (s.type === 'bus' ? '버스' : '') + (s.ev ? ' 전기' : '') + ' ' + s.id).toLowerCase().includes(q)).slice(0, 60);
  box.innerHTML = hit.map((s) => `<button data-veh="${s.id}"><b>${s.type === 'bus' ? '🚌' : s.type === 'truck' ? '🚚' : '🚗'} ${s.name}</b><small>${s.cls || ''}${s.price ? ' · ' + won(s.price) : ''}</small></button>`).join('') || '<p class="muted">없어요</p>';
  box.querySelectorAll('[data-veh]').forEach((b) => b.onclick = () => takeVeh(b.dataset.veh));
}
function takeVeh(id) {
  let o = S.owned.find((x) => x.id === id);
  if (!o) { o = newOwned(id, { gm: true }); S.owned.push(o); }
  S.current = o.uid; save(); close();
  app.toast(`👑 ${BY_ID[id].name}에 탔어요`, 'good', 2200);
  app.swapVehicle(id);
}
function act(k) {
  const C = S.career && S.career.on ? S.career : null, T = S.story || (S.story = {});
  if (k === 'clear') { app.clearTraffic && app.clearTraffic(); app.toast('🧹 주변 차를 치웠어요', 'info', 1500); }
  if (k === 'fix') { const P = app.G.P; if (P && P.own) { P.own.fuel = 100; P.own.wear = 0; P.own.damage = 0; } if (P && P.sim) P.sim.damage = 0; save(); app.toast('🔧 새것처럼!', 'good', 1500); }
  if (k === 'co5' && C) { const pool = BUSES.filter((b) => b.price && !b.region).slice(0, 12); for (let i = 0; i < 5; i++) { const sp = pool[Math.floor(Math.random() * pool.length)]; C.buses.push({ id: Date.now() + i, model: sp.id, no: `광주70${'가나다라마'[i]}${1000 + Math.floor(Math.random() * 9000)}`, cond: 100, km: 0, route: null }); } save(); app.toast('🚌 회사 버스 5대 들어옴', 'good', 2000); }
  if (k === 'corep' && C) { C.rep = 100; save(); app.toast('⭐ 평판 100', 'good', 1500); }
  if (k === 'corts' && C) { const ids = (W.routes || []).map((r) => r.id).filter((id) => !C.routes.includes(id)); C.routes.push(...ids.slice(0, 5)); save(); app.toast(`🗺️ 노선 ${Math.min(5, ids.length)}개 받았어요`, 'good', 2000); }
  if (k === 'stnext' || k === 'stall') {
    const order = [['lic', () => { T.lic = true; }], ['blic', () => { T.blic = true; }], ['job', () => { if (!T.job) { T.job = 'dh'; T.jobName = T.jobName || '대한교통'; } }], ['shift', () => { T.shifts = Math.max(T.shifts || 0, k === 'stall' ? 5 : (T.shifts || 0) + 1); }]];
    for (const [id, f] of order) { const done = id === 'lic' ? T.lic : id === 'blic' ? T.blic : id === 'job' ? !!T.job : (T.shifts || 0) >= 5; if (!done) { f(); if (k === 'stnext') break; } }
    save(); app.toast('📖 이야기 단계를 넘겼어요', 'good', 1800);
  }
  if (k === 'ach') { S.ach = S.ach || {}; for (const a of ACH) S.ach[a.id] = S.ach[a.id] || Date.now(); save(); app.toast(`🏆 업적 ${ACH.length}개 모두 열었어요`, 'good', 2000); }
  if (k === 'stamp') { const L = app.stampList ? app.stampList() : []; S.visited = [...new Set([...(S.visited || []), ...L.map((s) => s.id)])]; save(); app.toast('📮 명소 도장을 모두 찍었어요', 'good', 2000); }
  render();
}
function bind() {
  el.querySelectorAll('[data-close]').forEach((b) => b.onclick = close);
  el.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => { tab = b.dataset.tab; render(); });
  el.querySelectorAll('[data-gk]').forEach((i) => i.onchange = () => { gm()[i.dataset.gk] = i.checked; save(); app.refreshMoney && app.refreshMoney(); });
  el.querySelectorAll('[data-hr]').forEach((b) => b.onclick = () => { const e = app.env(); if (e) e.hour = +b.dataset.hr; S.world.hour = +b.dataset.hr; save(); render(); });
  const hr = el.querySelector('#gm-hour'); if (hr) hr.oninput = () => { const e = app.env(); if (e) e.hour = +hr.value; S.world.hour = +hr.value; const s = el.querySelector('h4 small'); if (s) s.textContent = `${String(Math.floor(+hr.value)).padStart(2, '0')}:${String(Math.floor((+hr.value % 1) * 60)).padStart(2, '0')}`; };
  el.querySelectorAll('[data-ts]').forEach((b) => b.onclick = () => { S.settings.timeSpeed = +b.dataset.ts; save(); render(); });
  el.querySelectorAll('[data-wx]').forEach((b) => b.onclick = () => { const e = app.env(); if (e) e.setWeather(b.dataset.wx); S.world.weather = b.dataset.wx; save(); render(); });
  el.querySelectorAll('[data-tr]').forEach((b) => b.onclick = () => { const v = b.dataset.tr; gm().noTraffic = v === 'off'; if (v !== 'off') S.settings.traffic = v; save(); if (v === 'off') app.clearTraffic && app.clearTraffic(); render(); });
  el.querySelectorAll('[data-bo]').forEach((b) => b.onclick = () => { gm().boost = +b.dataset.bo; save(); app.applyBoost && app.applyBoost(); app.toast(`💪 힘 ${b.dataset.bo}배`, 'info', 1200); render(); });
  el.querySelectorAll('[data-tp]').forEach((b) => b.onclick = () => { close(); app.teleport(b.dataset.tp); });
  el.querySelectorAll('[data-act]').forEach((b) => b.onclick = () => act(b.dataset.act));
  const q = el.querySelector('#gm-q'); if (q) q.oninput = () => vehList(q.value);
  if (app.bindVmax) app.bindVmax(el);
}
export function openGod() { if (!el) { el = document.createElement('div'); el.id = 'godmode'; document.body.appendChild(el); } el.classList.remove('hidden'); render(); }
function close() { if (el) el.classList.add('hidden'); }
export function initGod(a) { app = a; }
