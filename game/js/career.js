// ===================== 🚌 내 버스회사 키우기 (창업 모드) =====================
// 작은 돈으로 회사를 세우고 → 중고 버스 1대 · 마을버스 노선 1개로 시작 → 돈을 벌어 버스 · 기사 · 노선을 늘려
// 지선 → 간선 → 좌석·광역 → 공항 리무진 회사까지 키워요. 내가 직접 운전하면 요금이 그대로 회사 수입이 돼요.
import { S, save } from './state.js';
import { W } from './world.js';
import { BUSES, BUS_TYPES, LIVERIES, BY_ID, designSpec } from './data.js';
import { registerScreen, show, modal } from './ui.js';
import { ensureAdmin } from './admin.js';
import { isAdmin } from './firebase.js';
import { won } from './util.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let app = null, tab = 'home', crCity = 'gwangju';

export const LEVELS = [
  { n: 1, name: '동네 마을버스', icon: '🚐', rep: 0, buses: 0, types: ['village'] },
  { n: 2, name: '지선버스 회사', icon: '🚌', rep: 40, buses: 3, types: ['village', 'branch'] },
  { n: 3, name: '시내버스 회사', icon: '🏙️', rep: 55, buses: 6, types: ['village', 'branch', 'trunk'] },
  { n: 4, name: '광역·급행 회사', icon: '🛣️', rep: 68, buses: 12, types: ['village', 'branch', 'trunk', 'seat', 'express'] },
  { n: 5, name: '대한민국 대표 운수', icon: '👑', rep: 82, buses: 22, types: ['village', 'branch', 'trunk', 'seat', 'express'] },
];
// 노선 면허 값 · 하루 기본 수입(버스 1대) · 필요 대수
const RT = {
  village: { lic: 20000000, day: 4200000, need: 2 },
  branch: { lic: 50000000, day: 6000000, need: 3 },
  trunk: { lic: 100000000, day: 8200000, need: 5 },
  seat: { lic: 160000000, day: 10000000, need: 3 },
  express: { lic: 200000000, day: 11000000, need: 4 },
};
// 레벨마다 살 수 있는 버스
const busLevel = (sp) => (sp.style === 'country' ? 1 : sp.coach || sp.dd ? 4 : sp.artic || sp.h2 ? 3 : sp.low ? 2 : 3);
const NAMES1 = ['민준', '서연', '도윤', '하은', '지호', '수아', '예준', '지우', '건우', '채원', '현우', '다은', '우진', '서윤'];
const NAMES0 = ['김', '이', '박', '최', '정', '강', '조', '윤', '장', '임', '한', '오'];
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

export function career() { return S.career && S.career.on ? S.career : null; }
function C0() { return S.career; }
const isAdm = () => isAdmin() && !(S.gm && S.gm.unlimited === false) && !(S.story && S.story.on && S.gm && S.gm.storyInf === false);
// 버스 사양 (설계한 버스는 설계도로 계산)
const specOf = (v) => (v.busCfg && v.busCfg.body ? designSpec(BY_ID[v.model], v.busCfg.body) : BY_ID[v.model]);
// 🛠️ 버스 만들기에서 만든 버스를 내 회사로
export function careerAddBuilt({ model, busCfg, name, plate, price }) {
  const C = career(); if (!C) return '🏢 먼저 ‘내 회사’를 세워야 해요 (첫 화면 → 내 회사)';
  if (isAdm()) C.cash = Math.max(C.cash, 1e13);
  if (C.cash < price) return `돈이 모자라요 (${won(price)} 필요)`;
  C.cash -= price;
  const v = { id: Date.now() + Math.floor(Math.random() * 1000), model, busCfg, nick: name || '', no: plate || `광주70${'가나다라마바사'[Math.floor(Math.random() * 7)]}${1000 + Math.floor(Math.random() * 9000)}`, cond: 100, km: 0, route: C.routes.find((r) => !C.buses.some((b) => b.route === r)) || null, built: true };
  C.buses.push(v); log(C, `🛠️ 직접 만든 버스 ${name || specOf(v).name} 회사에 들어옴 (${won(price)})`, 'good'); syncWorld(); save();
  return `🏢 ${C.name}에 새 버스가 들어왔어요! (${C.buses.length}대)`;
}
const levelOf = (C) => { let L = LEVELS[0]; for (const l of LEVELS) if (C.rep >= l.rep && C.buses.length >= l.buses) L = l; return L; };
const routeOk = () => true; // 광주 · 서울 등 불러온 도시의 노선 모두 (내가 만든 노선 포함)
const routeName = (R) => `${R.id}번 ${esc(R.dest || R.name || '')}`;
const myRoutes = (C) => C.routes.map((id) => W.routes.find((r) => r.id === id)).filter(Boolean);
function log(C, msg, kind = 'info') { C.log.unshift({ d: C.day, msg, kind }); C.log = C.log.slice(0, 40); }
function newDriver() {
  const skill = Math.max(1, Math.min(5, Math.round(rnd(1, 5.4))));
  return { id: Date.now() + Math.floor(Math.random() * 1e6), name: pick(NAMES0) + pick(NAMES1), skill, wage: 180000 + skill * 40000, bus: null, mood: 80 };
}

// ---------- 시작 ----------
export function startCareer(name, livery) {
  const storyCash = S.story && S.story.on ? (S.money >= 100000000 ? (S.money -= 100000000, 100000000) : null) : 0;
  if (storyCash === null) return false;
  S.career = { on: true, name: name || '빛고을운수', livery: livery || 'teal', cash: storyCash || 200000000, debt: 0, rep: 30, day: 1, buses: [], drivers: [], routes: [], log: [], hist: [], market: [], drive: { pax: 0, fare: 0 }, founded: Date.now() };
  const C = S.career;
  C.market = Array.from({ length: 4 }, newDriver);
  log(C, `🎉 ${C.name} 창업! 돈 ${won(C.cash)}으로 시작해요. ① 마을버스 노선 면허 → ② 중고 버스 → ③ 기사 고용 순서로 준비해요`, 'good');
  syncWorld();
  save();
}
// 내 회사 노선은 도시 버스(AI)도 내 회사 이름 · 색으로 달려요
function syncWorld() {
  const C = career(); if (!C) return;
  const A = ensureAdmin();
  let co = A.companies.find((c) => c.id === 'career');
  if (!co) { co = { id: 'career', custom: true }; A.companies.push(co); }
  const L = LIVERIES.find((l) => l.id === C.livery) || LIVERIES[0];
  Object.assign(co, { name: C.name, color: L.top, livery: C.livery, depot: '내 차고지', founded: '창업 ' + C.day + '일차' });
  for (const id of C.routes) {
    const c = A.routes[id]; if (!c) continue;
    c.company = 'career';
    const b = C.buses.find((v) => v.route === id); if (b) c.model = b.model;
  }
}

// ---------- 하루 정산 ----------
function settle(C, silent) {
  const L = levelOf(C);
  let rev = 0, cost = 0, pax = 0;
  const lines = [];
  for (const rid of C.routes) {
    const R = W.routes.find((r) => r.id === rid) || { id: rid, type: (C.rtype || {})[rid] || 'branch' }; // 서울처럼 지금 안 불러온 도시 노선도 정산
    const T = RT[R.type] || RT.branch;
    const vs = C.buses.filter((v) => v.route === R.id && v.cond > 18 && C.drivers.some((d) => d.bus === v.id));
    if (!vs.length) { C.rep -= 2.5; lines.push(`❌ ${R.id}번: 운행할 버스·기사가 없어요 (평판 ↓)`); continue; }
    let r = 0;
    vs.forEach((v, i) => {
      const d = C.drivers.find((x) => x.bus === v.id);
      const k = i < T.need ? 1 : 0.35; // 필요 대수보다 많으면 덜 벌어요
      const q = (0.7 + v.cond / 330) * (0.9 + d.skill * 0.04) * (0.75 + C.rep / 200);
      r += T.day * k * q * rnd(0.85, 1.15);
    });
    rev += r; pax += Math.round(r / (BUS_TYPES[R.type]?.fare || 1250));
    const short = T.need - vs.length;
    if (short > 0) { C.rep -= 0.6 * short; lines.push(`⚠️ ${R.id}번: 버스가 ${short}대 모자라요 → 배차 간격이 길어 민원`); }
    else C.rep += 0.9;
  }
  for (const v of C.buses) {
    const sp = specOf(v);
    if (v.route) { cost += sp && sp.ev ? 90000 : 200000; v.cond = Math.max(0, v.cond - rnd(1.5, 4)); v.km += Math.round(rnd(180, 260)); }
    if (v.cond < 20 && v.route) lines.push(`🔧 ${v.no} 고장 직전! 정비가 필요해요`);
  }
  for (const d of C.drivers) cost += d.wage;
  const interest = Math.round(C.debt * 0.003);
  cost += interest;
  // 직접 운전한 요금
  const drv = C.drive.fare || 0;
  rev += drv;
  if (C.drive.pax) { C.rep += Math.min(4, C.drive.pax * 0.05); lines.push(`🧑‍✈️ 사장님이 직접 운전: 승객 ${C.drive.pax}명 · ${won(drv)}`); }
  C.drive = { pax: 0, fare: 0 };
  C.rep = Math.max(0, Math.min(100, C.rep));
  const net = Math.round(rev - cost);
  C.cash += net - drv; // 직접 운전 요금은 탈 때 이미 들어왔어요
  C.hist.push({ day: C.day, rev: Math.round(rev), cost: Math.round(cost), net, pax });
  C.hist = C.hist.slice(-20);
  log(C, `📊 ${C.day}일차: 수입 ${won(rev)} · 비용 ${won(cost)} → ${net >= 0 ? '흑자' : '적자'} ${won(net)}`, net >= 0 ? 'good' : 'bad');
  for (const l of lines) log(C, l, l[0] === '❌' || l[0] === '🔧' ? 'bad' : 'warn');
  const L2 = levelOf(C);
  if (L2.n > L.n) { log(C, `🎊 레벨 업! ${L2.icon} ${L2.name} — 새 노선과 버스를 열 수 있어요`, 'good'); if (!silent) app?.toast?.(`🎊 회사 레벨 업! ${L2.name}`, 'good', 4000); }
  if (C.cash < 0 && C.debt < 300000000) { const need = Math.ceil(-C.cash / 1e7) * 1e7; C.debt += need; C.cash += need; log(C, `🏦 돈이 모자라 은행에서 ${won(need)} 자동 대출`, 'warn'); }
  C.market = Array.from({ length: 4 }, newDriver);
  C.day++;
  syncWorld();
  save();
}
// 게임 시간이 새벽 4시를 지나면 하루 정산
export function careerTick(hour) {
  const C = career(); if (!C) return;
  const h = Math.floor(hour);
  if (C.lastH === undefined) { C.lastH = h; return; }
  if (h !== C.lastH) { if (h === 4) settle(C, false); C.lastH = h; }
}
// 직접 운전한 요금이 회사로
export function careerDriveFare(fare) {
  const C = career(); if (!C || !(fare > 0)) return;
  C.cash += fare; C.drive.fare += fare; C.drive.pax += 1;
}
export const careerOwnsRoute = (rid) => { const C = career(); return !!(C && C.routes.includes(rid)); };
export function careerBusFor(rid) {
  const C = career(); if (!C) return null;
  const v = C.buses.find((b) => b.route === rid) || C.buses[0];
  return v ? { id: v.model, livery: C.livery, company: C.name, plate: v.no, busCfg: v.busCfg } : null;
}

// ---------- 화면 ----------
export function initCareer(a) { app = a; registerScreen('career', render); }
export function openCareer() { show('career'); }
const TABS = [['home', '🏠 우리 회사'], ['routes', '🚏 노선'], ['buses', '🚌 버스'], ['drivers', '👷 기사'], ['bank', '🏦 은행']];
function render() {
  const el = $('#cr-body'); if (!el) return;
  const C = career();
  $('#cr-tabs').innerHTML = C ? TABS.map(([k, n]) => `<button class="${tab === k ? 'sel' : ''}" data-tab="${k}">${n}</button>`).join('') : '';
  $$('#cr-tabs [data-tab]').forEach((b) => b.onclick = () => { tab = b.dataset.tab; render(); });
  if (C && isAdm()) C.cash = Math.max(C.cash, 1e13);
  $('#cr-cash').textContent = C ? (isAdm() ? '♾️ 무제한' : won(C.cash)) : '-';
  if (!C) return renderStart(el);
  ({ home, routes: routesTab, buses: busesTab, drivers: driversTab, bank })[tab](el, C);
}
function renderStart(el) {
  el.innerHTML = `<div class="cr-start">
    <div class="cr-hero">🚌</div>
    <h2>내 버스회사를 처음부터 키워 봐요</h2>
    <p>돈 <b>2억 원</b>으로 시작해요. 마을버스 노선 하나, 중고 버스 한 대, 기사 한 명으로 출발!<br>돈을 벌어 버스와 노선을 늘리면 <b>지선 → 간선 → 광역 → 공항 리무진</b> 회사가 돼요.</p>
    <label>회사 이름 <input id="cr-name" maxlength="12" value="빛고을운수"></label>
    <div class="cr-livs">${LIVERIES.filter((l) => l.id !== 'school').map((l, i) => `<button data-liv="${l.id}" class="${i === 0 ? 'sel' : ''}" title="${esc(l.name)}"><i style="background:linear-gradient(${l.top} 0 35%, ${l.mid} 35% 70%, ${l.low} 70%)"></i></button>`).join('')}</div>
    <button id="cr-go" class="primary big">🏢 회사 세우기</button>
  </div>`;
  let liv = LIVERIES[0].id;
  $$('[data-liv]', el).forEach((b) => b.onclick = () => { liv = b.dataset.liv; $$('[data-liv]', el).forEach((x) => x.classList.toggle('sel', x === b)); });
  $('#cr-go', el).onclick = () => { if (startCareer($('#cr-name', el).value.trim(), liv) === false) return modal(`<h3>📖 돈이 모자라요</h3><p>처음부터 끝까지 모드에서는 내 돈 <b>1억 원</b>을 내고 회사를 세워요. (지금 ${won(S.money)})</p>`); tab = 'home'; render(); };
}
function steps(C) {
  if (!C.routes.length) return ['① <b>🚏 노선</b> 탭에서 마을버스 노선 면허를 받아요', 'routes'];
  if (!C.buses.length) return ['② <b>🚌 버스</b> 탭에서 버스를 사요 (중고도 좋아요)', 'buses'];
  if (C.buses.some((v) => !v.route)) return ['③ <b>🚌 버스</b> 탭에서 버스를 노선에 배치해요', 'buses'];
  if (!C.drivers.length || C.buses.some((v) => v.route && !C.drivers.some((d) => d.bus === v.id))) return ['④ <b>👷 기사</b> 탭에서 기사를 뽑아 버스에 태워요', 'drivers'];
  return null;
}
function home(el, C) {
  const L = levelOf(C), nx = LEVELS[L.n] || null;
  const last = C.hist[C.hist.length - 1];
  const st = steps(C);
  const maxV = Math.max(1, ...C.hist.map((h) => Math.max(h.rev, h.cost)));
  el.innerHTML = `<div class="cr-grid">
    <div class="cr-card cr-co"><div class="cr-lv">${L.icon}<b>Lv.${L.n}</b></div><div><h2>${esc(C.name)}</h2><small>${L.name} · ${C.day}일차</small>
      <div class="cr-rep"><span>평판 ${Math.round(C.rep)}</span><i style="width:${Math.round(C.rep)}%"></i></div>
      ${nx ? `<small class="muted">다음 레벨 <b>${nx.icon} ${nx.name}</b>: 평판 ${nx.rep} · 버스 ${nx.buses}대 (지금 ${C.buses.length}대)</small>` : '<small>최고 레벨 달성! 👑</small>'}</div></div>
    <div class="cr-card cr-kpi"><div><small>회사 돈</small><b>${won(C.cash)}</b></div><div><small>빚</small><b>${won(C.debt)}</b></div><div><small>버스</small><b>${C.buses.length}대</b></div><div><small>노선</small><b>${C.routes.length}개</b></div><div><small>기사</small><b>${C.drivers.length}명</b></div><div><small>어제</small><b class="${last && last.net < 0 ? 'bad' : 'good'}">${last ? won(last.net) : '-'}</b></div></div>
    ${st ? `<div class="cr-card cr-next">👉 ${st[0]} <button data-goto="${st[1]}">바로 가기</button></div>` : ''}
    <div class="cr-card"><h3>📈 수입 · 비용</h3><div class="cr-chart">${C.hist.map((h) => `<div title="${h.day}일차 수입 ${won(h.rev)} / 비용 ${won(h.cost)}"><i class="r" style="height:${Math.round(h.rev / maxV * 100)}%"></i><i class="c" style="height:${Math.round(h.cost / maxV * 100)}%"></i></div>`).join('') || '<small class="muted">하루가 지나면 그래프가 생겨요</small>'}</div></div>
    <div class="cr-card"><h3>📰 회사 소식</h3><div class="cr-log">${C.log.slice(0, 12).map((l) => `<div class="${l.kind}"><small>${l.d}일</small> ${esc(l.msg)}</div>`).join('')}</div></div>
    <div class="cr-card cr-actions">
      <button id="cr-day" class="primary big">⏩ 하루 운행하기 (정산)</button>
      <small class="muted">게임 속 새벽 4시가 지나도 자동으로 정산돼요. 내 노선을 <b>직접 운전</b>하면 요금이 회사 돈이 되고 평판도 올라요!</small>
      <div><b>🎨 우리 회사 버스 색</b><div class="cr-livs">${LIVERIES.filter((l) => l.id !== 'school').map((l) => `<button data-liv="${l.id}" class="${C.livery === l.id ? 'sel' : ''}" title="${esc(l.name)}"><i style="background:linear-gradient(${l.top} 0 35%, ${l.mid} 35% 70%, ${l.low} 70%)"></i></button>`).join('')}</div><small class="muted">바꾸면 내 노선의 시내 버스들도 이 색으로 달려요</small></div>
      <button id="cr-quit" class="ghost">회사 접기 (처음부터 다시)</button>
    </div></div>`;
  $$('[data-goto]', el).forEach((b) => b.onclick = () => { tab = b.dataset.goto; render(); });
  $('#cr-day', el).onclick = () => { settle(C, false); render(); };
  $$('[data-liv]', el).forEach((b) => b.onclick = () => { C.livery = b.dataset.liv; syncWorld(); save(); render(); });
  $('#cr-quit', el).onclick = async () => { if (await modal('<h3>회사를 접을까요?</h3><p>모든 버스·노선·돈이 사라지고 처음부터 다시 시작해요.</p>', [{ label: '취소' }, { label: '접기', primary: true }]) === 1) { S.career = null; save(); render(); } };
}
function routesTab(el, C) {
  const L = levelOf(C);
  // 도시 고르기: 광주 · 서울 (서울은 처음에 지도를 불러와요)
  const defs = W.regionDefs || [];
  const cityOf = (R) => R.region || 'gwangju';
  const sl = defs.find((d) => d.id === 'seoul');
  const cityBar = `<div class="cr-cities">${[['gwangju', '광주'], ['seoul', '서울'], ...defs.filter((d) => d.loaded && d.id !== 'seoul').map((d) => [d.id, d.name])].map(([k, n]) => `<button data-city="${k}" class="${crCity === k ? 'sel' : ''}">${esc(n)}</button>`).join('')}</div>`;
  if (crCity !== 'gwangju' && !(defs.find((d) => d.id === crCity) || {}).loaded) {
    el.innerHTML = cityBar + `<div class="cr-card" style="text-align:center"><p>🗺️ ${crCity === 'seoul' ? '서울' : crCity} 지도를 불러와야 노선이 보여요.</p><button id="cr-load" class="primary big">지도 불러오기</button></div>`;
    $$('[data-city]', el).forEach((b) => b.onclick = () => { crCity = b.dataset.city; render(); });
    $('#cr-load', el).onclick = async (e) => { e.target.disabled = true; e.target.textContent = '불러오는 중…'; await W.ensureRegion(crCity); syncWorld(); render(); };
    void sl; return;
  }
  const all = W.routes.filter(routeOk).filter((R) => cityOf(R) === crCity);
  const mine = myRoutes(C);
  const avail = all.filter((R) => !C.routes.includes(R.id)).sort((a, b) => (L.types.includes(a.type) ? 0 : 1) - (L.types.includes(b.type) ? 0 : 1) || (RT[a.type]?.lic || 0) - (RT[b.type]?.lic || 0));
  const row = (R, own) => {
    const T = BUS_TYPES[R.type] || BUS_TYPES.trunk, rt = RT[R.type] || RT.branch;
    const n = C.buses.filter((v) => v.route === R.id).length;
    const lock = !L.types.includes(R.type);
    return `<div class="cr-row ${lock ? 'lock' : ''}"><span class="tchip" style="background:${T.color}">${T.ko}</span><div class="grow"><b>${routeName(R)}</b><small>${R.stops.length}정류장 · 필요 버스 ${rt.need}대 · 버스 1대 하루 수입 약 ${won(rt.day)}${own ? ` · <b>배치 ${n}대</b>` : ''}</small></div>
      ${own ? `<button data-drive="${R.id}" class="primary">🧑‍✈️ 직접 운전</button><button data-sell="${R.id}" class="ghost">반납</button>` : lock ? `<span class="muted">🔒 Lv.${LEVELS.find((l) => l.types.includes(R.type)).n}부터</span>` : `<button data-buy="${R.id}" ${C.cash < rt.lic ? 'disabled' : ''}>면허 ${won(rt.lic)}</button>`}</div>`;
  };
  el.innerHTML = cityBar + `<h3>내 노선 (${mine.length})</h3>${mine.map((R) => row(R, true)).join('') || '<p class="muted">아직 노선이 없어요. 아래에서 면허를 받아요.</p>'}
    <h3>면허 받을 수 있는 노선</h3><div class="cr-list">${avail.slice(0, 60).map((R) => row(R, false)).join('')}</div>`;
  $$('[data-city]', el).forEach((b) => b.onclick = () => { crCity = b.dataset.city; render(); });
  $$('[data-buy]', el).forEach((b) => b.onclick = () => {
    const R = all.find((r) => r.id === b.dataset.buy), rt = RT[R.type] || RT.branch;
    if (C.cash < rt.lic) return;
    C.cash -= rt.lic; C.routes.push(R.id); (C.rtype || (C.rtype = {}))[R.id] = R.type; log(C, `🚏 ${R.id}번 노선 면허를 받았어요 (${won(rt.lic)})`, 'good'); syncWorld(); save(); render();
  });
  $$('[data-sell]', el).forEach((b) => b.onclick = () => {
    const id = b.dataset.sell, R = all.find((r) => r.id === id), back = Math.round((RT[R?.type]?.lic || 0) * 0.5);
    C.routes = C.routes.filter((x) => x !== id); C.buses.forEach((v) => { if (v.route === id) v.route = null; }); C.cash += back;
    const A = ensureAdmin(); if (A.routes[id] && A.routes[id].company === 'career') A.routes[id].company = R?.company || null;
    log(C, `↩️ ${id}번 노선을 반납했어요 (+${won(back)})`); save(); render();
  });
  $$('[data-drive]', el).forEach((b) => b.onclick = () => {
    const id = b.dataset.drive;
    if (!C.buses.some((v) => v.route === id) && !C.buses.length) return modal('<h3>버스가 없어요</h3><p>🚌 버스 탭에서 버스를 사서 이 노선에 배치해요.</p>');
    (app.startModeUI || app.startMode)('bus', { route: id, bus: 'career' });
  });
}
function busesTab(el, C) {
  const L = levelOf(C);
  const mine = C.buses.map((v) => {
    const sp = specOf(v), d = C.drivers.find((x) => x.bus === v.id);
    const opts = ['<option value="">— 차고지 대기 —</option>', ...C.routes.map((id) => `<option value="${id}" ${v.route === id ? 'selected' : ''}>${id}번</option>`)].join('');
    return `<div class="cr-row"><span class="cr-bus">🚌</span><div class="grow"><b>${v.built ? '🛠️ ' : ''}${esc(v.nick || (sp ? sp.name : v.model))}</b><small>${v.no} · 상태 ${Math.round(v.cond)}% · ${v.km.toLocaleString()}km · 기사 ${d ? esc(d.name) : '<span class="bad">없음</span>'}</small><div class="meter"><i style="width:${Math.round(v.cond)}%;background:${v.cond < 35 ? '#ff4d3d' : '#36d1a0'}"></i></div></div>
      <select data-assign="${v.id}">${opts}</select><button data-fix="${v.id}" ${v.cond > 95 ? 'disabled' : ''}>🔧 정비 ${won(fixCost(v))}</button><button data-sellbus="${v.id}" class="ghost">팔기</button></div>`;
  }).join('');
  const market = BUSES.filter((sp) => !sp.hidden).map((sp) => {
    const lv = busLevel(sp), lock = lv > L.n;
    const used = Math.round(sp.price * 0.55 / 1e6) * 1e6;
    return `<div class="cr-row ${lock ? 'lock' : ''}"><span class="cr-bus">${sp.dd ? '🚍' : sp.coach ? '🚎' : sp.style === 'country' ? '🚐' : '🚌'}</span><div class="grow"><b>${esc(sp.name)}</b><small>${esc(sp.cls)}${sp.ev ? ' · ⚡ 전기 (연료비 적음)' : ''}</small></div>
      ${lock ? `<span class="muted">🔒 Lv.${lv}부터</span>` : `<button data-new="${sp.id}" ${C.cash < sp.price ? 'disabled' : ''}>새 차 ${won(sp.price)}</button><button data-used="${sp.id}" ${C.cash < used ? 'disabled' : ''}>중고 ${won(used)}</button>`}</div>`;
  }).join('');
  el.innerHTML = `<h3>우리 버스 (${C.buses.length}대)</h3>${mine || '<p class="muted">아직 버스가 없어요. 아래에서 사요. 처음엔 <b>중고 컨트리</b>가 싸요!</p>'}<h3>버스 판매점</h3><div class="cr-list">${market}</div>`;
  const buy = (id, used) => {
    const sp = BY_ID[id]; const price = used ? Math.round(sp.price * 0.55 / 1e6) * 1e6 : sp.price;
    if (C.cash < price) return;
    C.cash -= price;
    const v = { id: Date.now() + Math.floor(Math.random() * 1000), model: id, no: `광주70${'가나다라마바사'[Math.floor(Math.random() * 7)]}${1000 + Math.floor(Math.random() * 9000)}`, cond: used ? Math.round(rnd(55, 75)) : 100, km: used ? Math.round(rnd(120000, 380000)) : 0, route: C.routes.find((r) => !C.buses.some((b) => b.route === r)) || null };
    C.buses.push(v); log(C, `🚌 ${used ? '중고 ' : ''}${sp.name} 구입 (${won(price)})`, 'good'); syncWorld(); save(); render();
  };
  $$('[data-new]', el).forEach((b) => b.onclick = () => buy(b.dataset.new, false));
  $$('[data-used]', el).forEach((b) => b.onclick = () => buy(b.dataset.used, true));
  $$('[data-assign]', el).forEach((s) => s.onchange = () => { const v = C.buses.find((x) => String(x.id) === s.dataset.assign); v.route = s.value || null; syncWorld(); save(); render(); });
  $$('[data-fix]', el).forEach((b) => b.onclick = () => { const v = C.buses.find((x) => String(x.id) === b.dataset.fix), c = fixCost(v); if (C.cash < c) return; C.cash -= c; v.cond = 100; log(C, `🔧 ${v.no} 정비 완료`); save(); render(); });
  $$('[data-sellbus]', el).forEach((b) => b.onclick = () => { const v = C.buses.find((x) => String(x.id) === b.dataset.sellbus), sp = specOf(v); const back = Math.round(sp.price * 0.4 * (v.cond / 100) / 1e6) * 1e6; C.cash += back; C.buses = C.buses.filter((x) => x !== v); C.drivers.forEach((d) => { if (d.bus === v.id) d.bus = null; }); log(C, `💰 ${sp.name} 판매 (+${won(back)})`); save(); render(); });
}
const fixCost = (v) => Math.round(((100 - v.cond) * 250000 + 300000) / 1e4) * 1e4;
function driversTab(el, C) {
  const stars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);
  const busOpts = (d) => ['<option value="">— 대기 —</option>', ...C.buses.map((v) => { const sp = specOf(v); const taken = C.drivers.some((x) => x !== d && x.bus === v.id); return `<option value="${v.id}" ${d.bus === v.id ? 'selected' : ''} ${taken ? 'disabled' : ''}>${v.no} ${esc(sp ? sp.name : '')}${v.route ? ' · ' + v.route + '번' : ''}</option>`; })].join('');
  el.innerHTML = `<h3>우리 기사 (${C.drivers.length}명)</h3>${C.drivers.map((d) => `<div class="cr-row"><span class="cr-bus">🧑‍✈️</span><div class="grow"><b>${esc(d.name)} 기사</b><small><span class="stars">${stars(d.skill)}</span> · 하루 월급 ${won(d.wage)}</small></div><select data-dbus="${d.id}">${busOpts(d)}</select><button data-fire="${d.id}" class="ghost">내보내기</button></div>`).join('') || '<p class="muted">아직 기사가 없어요.</p>'}
    <h3>구직자 (매일 바뀌어요)</h3>${C.market.map((d, i) => `<div class="cr-row"><span class="cr-bus">🙋</span><div class="grow"><b>${esc(d.name)}</b><small><span class="stars">${stars(d.skill)}</span> · 하루 월급 ${won(d.wage)} · 별이 많을수록 승객이 좋아해요</small></div><button data-hire="${i}">뽑기</button></div>`).join('')}`;
  $$('[data-hire]', el).forEach((b) => b.onclick = () => {
    const d = C.market.splice(Number(b.dataset.hire), 1)[0];
    const free = C.buses.find((v) => !C.drivers.some((x) => x.bus === v.id));
    d.bus = free ? free.id : null; C.drivers.push(d); log(C, `👷 ${d.name} 기사를 뽑았어요`, 'good'); save(); render();
  });
  $$('[data-dbus]', el).forEach((s) => s.onchange = () => { const d = C.drivers.find((x) => String(x.id) === s.dataset.dbus); d.bus = s.value ? Number(s.value) : null; save(); render(); });
  $$('[data-fire]', el).forEach((b) => b.onclick = () => { C.drivers = C.drivers.filter((x) => String(x.id) !== b.dataset.fire); save(); render(); });
}
function bank(el, C) {
  el.innerHTML = `<div class="cr-card"><h3>🏦 빛고을은행</h3><p>빚 <b>${won(C.debt)}</b> · 하루 이자 0.3%</p>
    <div class="cr-bankbtns"><button data-loan="50000000">5천만 원 빌리기</button><button data-loan="100000000">1억 원 빌리기</button><button data-pay="50000000" ${C.debt <= 0 ? 'disabled' : ''}>5천만 원 갚기</button><button data-pay="all" ${C.debt <= 0 ? 'disabled' : ''}>전부 갚기</button></div>
    <small class="muted">빚은 최대 3억 원까지. 이자는 매일 정산 때 나가요.</small></div>
    <div class="cr-card"><h3>💰 내 지갑 ↔ 회사</h3><p>내 지갑 <b>${won(S.money)}</b></p><div class="cr-bankbtns"><button data-inv="10000000" ${S.money < 1e7 ? 'disabled' : ''}>내 돈 1천만 원 회사에 넣기</button><button data-div="10000000" ${C.cash < 1e7 ? 'disabled' : ''}>회사 돈 1천만 원 월급으로 받기</button></div></div>`;
  $$('[data-loan]', el).forEach((b) => b.onclick = () => { const v = Number(b.dataset.loan); if (C.debt + v > 300000000) return modal('<p>빚은 3억 원까지만 빌릴 수 있어요.</p>'); C.debt += v; C.cash += v; save(); render(); });
  $$('[data-pay]', el).forEach((b) => b.onclick = () => { const v = b.dataset.pay === 'all' ? C.debt : Math.min(C.debt, Number(b.dataset.pay)); if (C.cash < v) return modal('<p>회사 돈이 모자라요.</p>'); C.debt -= v; C.cash -= v; save(); render(); });
  $$('[data-inv]', el).forEach((b) => b.onclick = () => { S.money -= 1e7; C.cash += 1e7; save(); render(); });
  $$('[data-div]', el).forEach((b) => b.onclick = () => { S.money += 1e7; C.cash -= 1e7; save(); render(); });
}
