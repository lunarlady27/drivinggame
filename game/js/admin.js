// ===================== 버스 운영 관리자 모드 =====================
// 운영 자금 · 노선(배차/요금/차종/회사) · 버스회사 설립 · 차량(구매/정비/배차) · 실시간 관제 · 정산
import { S, save, newOwned } from './state.js';
import { W, registerRoute, linksFromPts, nodeAt } from './world.js';
import { BUS_TYPES, COMPANY_INFO, REGION_COMPANIES, OLD_CO, BY_ID, BUSES, DONG, ROUTES, LIVERIES, dongAt } from './data.js';
import { registerScreen, show, modal } from './ui.js';
import { drawCityMap, mapView } from './mapdraw.js';
import { randomPlate } from './models.js';
import { SUBWAY, applyMetroCfg, lineKey, trainsNow } from './subway.js';
import { won, clamp } from './util.js';
import { isAdmin } from './firebase.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DEFAULT_FLEET = { express: 4, trunk: 6, branch: 4, village: 2, seat: 3 };
const capOf = (spec) => (spec.style === 'country' ? 30 : spec.low ? 62 : 52);
let app = null;

// ---------- 상태 ----------
export function ensureAdmin() {
  if (!S.admin || typeof S.admin !== 'object') S.admin = {};
  const A = S.admin;
  A.v = 1;
  if (A.mapv !== 2) { A.mapv = 2; A.custom = []; A.routes = {}; A.fleet = []; A.seeded = false; }
  if (typeof A.cash !== 'number') A.cash = 3000000000;
  if (!A.day) A.day = 1;
  if (!Array.isArray(A.companies)) A.companies = COMPANY_INFO.map((c) => ({ ...c }));
  if (!A.wiped) for (const c of COMPANY_INFO) if (!A.companies.find((x) => x.id === c.id)) A.companies.push({ ...c });
  if (S.infMoney) { A.cash = Math.max(A.cash, 1e15); }
  if (!A.routes || typeof A.routes !== 'object') A.routes = {};
  if (!Array.isArray(A.custom)) A.custom = [];
  if (!Array.isArray(A.fleet)) A.fleet = [];
  if (!Array.isArray(A.history)) A.history = [];
  if (!Array.isArray(A.log)) A.log = [];
  if (!A.today) A.today = { rev: 0, cost: 0, sub: 0, pax: 0, comp: 0 };
  if (!A.subsidy && A.subsidy !== 0) A.subsidy = 0.6;
  if (!A.wage) A.wage = 32000;
  if (!A.metro || !Array.isArray(A.metro.lines)) A.metro = { lines: null };
  if (!A.metroCfg || typeof A.metroCfg !== 'object') A.metroCfg = {};
  if (!A.up || typeof A.up !== 'object') A.up = {};
  if (!A.inv || typeof A.inv !== 'object') A.inv = { principal: 0, paid: 0, payout: 0.3 };
  if (!Array.isArray(A.events)) A.events = [];
  applyMetroCfg(A.metroCfg);
  ensureDrivers();
  migrateCompanies(A);
  return A;
}
// 실제 광주 운수사 10곳으로 다시 채우기 (예전 가상 회사·전부 지운 상태 → 실제 회사, 내가 세운 회사는 그대로)
function migrateCompanies(A) {
  for (const c of REGION_COMPANIES) if (!A.companies.some((x) => x.id === c.id)) A.companies.push({ ...c });
  if (A.cov === 2) return;
  A.cov = 2;
  const mine = A.companies.filter((c) => c.custom);
  A.companies = [...COMPANY_INFO.map((c) => ({ ...c })), ...mine];
  const ok = (id) => A.companies.some((c) => c.id === id);
  const fix = (id) => (id && OLD_CO[id]) || (ok(id) ? id : null);
  const byRoute = Object.fromEntries([...ROUTES, ...(W.routes || [])].map((r) => [r.id, r.company]));
  for (const id in A.routes) {
    const c = A.routes[id];
    c.company = fix(c.company) || byRoute[id] || COMPANY_INFO[0].id;
    c.active = true;
  }
  for (const v of A.fleet) v.company = fix(v.company) || (v.route && A.routes[v.route] ? A.routes[v.route].company : COMPANY_INFO[0].id);
  for (const d of A.drivers || []) if (d.company) d.company = fix(d.company) || COMPANY_INFO[0].id;
  // 버스가 하나도 없는 노선(전부 지웠던 경우)은 기본 대수만큼 다시 배치
  for (const id in A.routes) {
    if (A.fleet.some((v) => v.route === id)) continue;
    const R = ROUTES.find((r) => r.id === id) || (A.custom || []).find((r) => r.id === id);
    const T = BUS_TYPES[R ? R.type : 'trunk'] || BUS_TYPES.trunk, n = DEFAULT_FLEET[R ? R.type : 'trunk'] || 3;
    for (let i = 0; i < n; i++) addVehicle(A.routes[id].model || T.models[i % T.models.length], A.routes[id].company, id, true);
  }
  A.wiped = false;
  if (!A.myCo && mine.length) A.myCo = mine[0].id;
  log('🚌 광주 시내버스 실제 운수사 10곳(대창운수 · 라정버스 · 삼아교통 · 현대교통 · 세영운수 · 을로운수 · 천일버스 · 동화운수 · 대원버스 · 대진운수)으로 다시 채웠어요' + (mine.length ? ' · 내가 세운 회사는 그대로예요' : ''), 'good');
}
// 월드가 만들어진 뒤: 노선 설정 · 차량 기본 배치
export function syncAdminWithWorld() {
  const A = ensureAdmin();
  // 광주는 실제 노선만: 예전 가상 노선 설정 · 차량은 정리 (내가 만든 노선은 그대로)
  if (W.routes.some((r) => r.real)) {
    const known = new Set([...W.routes.map((r) => r.id), ...(W.gjPending || []).map((r) => r.id), ...(W.pendingRoutes || []).map((r) => r.id), ...(A.custom || []).map((r) => r.id)]);
    for (const id in A.routes) if (!known.has(id)) { delete A.routes[id]; A.fleet = A.fleet.filter((v) => v.route !== id); }
  }
  for (const R of W.routes) {
    if (!A.routes[R.id]) {
      const T = BUS_TYPES[R.type] || BUS_TYPES.trunk;
      const wiped = A.wiped || !A.companies.length;
      A.routes[R.id] = { company: wiped ? null : R.company || COMPANY_INFO[0].id, fare: T.fare, model: T.models[0], active: !wiped, pax: 0, sat: 80, ontime: 92, comp: 0, rev: 0, cost: 0 };
      if (!wiped) { const n = DEFAULT_FLEET[R.type] || 3; for (let i = 0; i < n; i++) addVehicle(T.models[i % T.models.length], A.routes[R.id].company, R.id, true); }
    }
  }
  // 처음 시작할 때: 지난 3일 운행 기록을 미리 만들어 둠
  if (!A.seeded) {
    A.seeded = true;
    for (let d = 0; d < 3; d++) for (let h = 5; h <= 28; h++) { hourStep(h % 24); if (h % 24 === 4) rollDay(); }
    const nowH = Math.floor(S.world.hour || 13);
    for (let h = 5; h <= nowH; h++) hourStep(h);
    A.log = A.log.filter((l) => l.msg.startsWith('📊'));
    log('👋 관리자 취임! 노선·차량·요금을 조정해서 시민 만족도와 수지를 함께 챙겨 보세요', 'good');
    A.lastHour = nowH;
  }
  // 회사 없어진 노선 정리
  for (const id in A.routes) if (A.routes[id].company && !A.companies.find((c) => c.id === A.routes[id].company)) { A.routes[id].company = A.companies[0]?.id || null; if (!A.routes[id].company) A.routes[id].active = false; }
}
function addVehicle(model, company, route, init) {
  const A = S.admin;
  const v = { no: randomPlate('bus'), model, company, route: route || null, km: init ? Math.round(20000 + Math.random() * 260000) : 0, cond: init ? Math.round(55 + Math.random() * 45) : 100, year: init ? 2017 + Math.floor(Math.random() * 9) : 2026, id: (A.nextVid = (A.nextVid || 0) + 1) };
  A.fleet.push(v);
  if (init && route) { const d = makeDriver(company); d.vid = v.id; d.wage = Math.max(d.wage, A.wage || 32000); drv().push(d); }
  return v;
}
const NO_CO = { id: null, name: '운영사 없음', color: '#666b70', depot: '-', founded: '-' };
export const companyById = (id) => (id ? (S.admin?.companies || COMPANY_INFO).find((c) => c.id === id) : null) || (S.admin?.wiped || !id ? NO_CO : COMPANY_INFO[0]);
export const routeCfg = (R) => S.admin?.routes?.[R.id];
export const fleetOf = (rid) => (S.admin?.fleet || []).filter((v) => v.route === rid);
export function companyNameOf(R) { const c = routeCfg(R); return companyById(c ? c.company : R.company).name; }
export function routeModelOf(R) { const c = routeCfg(R); if (c) return c.model; if (R && R.gj && R.type !== 'village') return 'hb_super_low'; return (BUS_TYPES[R.type] || BUS_TYPES.trunk).models[0]; } // 광주 실제 노선: 사진처럼 CNG 저상버스
export function routeWeightOf(R) { const c = routeCfg(R); if (!c) return 1; return c.active ? routeStats(R).n : 0; }
export function routeLiveryOf(R) { if (R && R.gj && R.livery) return R.livery; const c = routeCfg(R); const co = c && companyById(c.company); return co && co.livery ? co.livery : null; }
export const customRoutesForWorld = () => (ensureAdmin().custom || []).filter((r) => !r.region).map((r) => ({ ...r }));
export const customRoutesForRegion = (id) => (ensureAdmin().custom || []).filter((r) => r.region === id).map((r) => ({ ...r }));
function log(msg, kind = 'info') {
  const A = S.admin;
  A.log.unshift({ d: A.day, h: Math.floor(S.world.hour || 12), msg, kind });
  A.log = A.log.slice(0, 80);
}

// ---------- 노선 운행 지표 ----------
// ---------- 📈 투자 ----------
const BASE_CAPITAL = 1000000000; // 회사 기본 자본 (지분 계산용)
export const UPGRADES = [
  { id: 'maint', icon: '🔧', name: '정비공장', max: 3, cost: 2.5e8, eff: (l) => `버스 닳는 속도 -${l * 20}% · 고장 -${l * 30}%` },
  { id: 'charge', icon: '⚡', name: '전기버스 충전소', max: 3, cost: 3e8, eff: (l) => `전기버스 충전비 -${l * 15}%` },
  { id: 'lane', icon: '🛣️', name: '버스전용차로 확충', max: 2, cost: 8e8, eff: (l) => `한 바퀴 시간 -${l * 8}% · 정시율 +${l * 2}` },
  { id: 'bis', icon: '🚏', name: '스마트 정류장 (BIS)', max: 3, cost: 2e8, eff: (l) => `승객 +${l * 4}% · 만족도 +${l * 2}` },
  { id: 'wifi', icon: '📶', name: '차내 와이파이 · USB', max: 2, cost: 1.5e8, eff: (l) => `승객 +${l * 3}% · 만족도 +${l * 3}` },
  { id: 'edu', icon: '🎓', name: '기사 교육센터', max: 2, cost: 1.8e8, eff: (l) => `정시율 +${l * 3} · 민원 -${l * 25}%` },
  { id: 'ads', icon: '📢', name: '버스 광고 랩핑', max: 2, cost: 1e8, eff: (l) => `버스 1대 · 1시간마다 광고 수입 ${won(3000 * l)} · 만족도 -${l}` },
];
const EVENTS = [
  { id: 'fest', k: 1.35, days: 1, route: true, msg: '{s} 근처 축제! {r}번 승객이 늘어요 (이틀)' },
  { id: 'fuel', k: 1.25, days: 2, msg: '국제 유가 상승 — 경유 · CNG 버스 연료비가 올라요 (사흘)' },
  { id: 'fuelD', k: 0.85, days: 2, msg: '유가 하락 — 연료비가 내려가요 (사흘)' },
  { id: 'rain', k: 1.15, days: 0, msg: '비 소식 — 버스 타는 사람이 늘어요 (하루)' },
  { id: 'jam', k: 1.1, days: 1, msg: '도로 공사로 시내가 막혀요 — 운행이 느려져요 (이틀)' },
  { id: 'school', k: 1.2, days: 2, msg: '개학 시즌 — 학생 승객이 늘어요 (사흘)' },
];
const UL = (id) => Math.min((S.admin && S.admin.up && S.admin.up[id]) || 0, 3);
function evK(kind, R) {
  let k = 1;
  for (const e of (S.admin && S.admin.events) || []) {
    if (kind === 'demand' && (e.id === 'rain' || e.id === 'school' || (e.id === 'fest' && R && e.route === R.id))) k *= e.k;
    if (kind === 'fuel' && (e.id === 'fuel' || e.id === 'fuelD')) k *= e.k;
    if (kind === 'jam' && e.id === 'jam') k *= e.k;
  }
  return k;
}
const upCost = (u, lv) => Math.round(u.cost * Math.pow(lv + 1, 1.6));
function investTab(body, A) {
  const I = A.inv, share = I.principal / (I.principal + BASE_CAPITAL);
  const hist = A.history.slice(-7), avgNet = hist.length ? hist.reduce((a, h) => a + h.rev + h.sub - h.cost, 0) / hist.length : 0;
  const fleetVal = A.fleet.reduce((a, v) => a + ((BY_ID[v.model] || {}).price || 2.5e8) * Math.max(0.2, v.cond / 100) * Math.max(0.3, 1 - (2026 - v.year) * 0.07), 0);
  const value = Math.max(0, A.cash) + fleetVal + UPGRADES.reduce((a, u) => { let t = 0; for (let l = 0; l < (A.up[u.id] || 0); l++) t += upCost(u, l) * 0.6; return a + t; }, 0);
  const roi = I.principal ? ((I.paid / I.principal) * 100).toFixed(1) : '0.0';
  const ev = (A.events || []).filter((e) => e.until > A.day);
  body.innerHTML = `<div class="kpis">
      <div class="kpi"><i>🏢</i><small>회사 가치 (현금 + 버스 + 시설)</small><b>${won(Math.round(value))}</b></div>
      <div class="kpi ${avgNet >= 0 ? 'good' : 'bad'}"><i>📊</i><small>최근 7일 하루 평균 순이익</small><b>${won(Math.round(avgNet))}</b></div>
      <div class="kpi"><i>💼</i><small>내 투자금 · 지분</small><b>${won(I.principal)} · ${(share * 100).toFixed(1)}%</b></div>
      <div class="kpi good"><i>💹</i><small>받은 배당 (수익률)</small><b>${won(I.paid)} (${roi}%)</b></div>
    </div>
    <div class="ad-cols">
      <div class="card"><h3>💼 내 돈으로 버스회사에 투자하기</h3>
        <p class="muted">내 지갑 돈을 회사에 넣으면 지분이 생겨요. 하루 결산(새벽 4시)에서 <b>흑자</b>가 나면 지분 × 배당 비율만큼 내 지갑으로 배당금이 들어와요. 내 지갑: <b class="money-now">${won(S.money)}</b></p>
        <div class="row">${[1e7, 1e8, 1e9].map((n) => `<button data-inv="${n}">🏦 ${won(n)} 투자</button>`).join('')}<button data-wd="1">↩️ 투자금 회수</button></div>
        <div class="row"><label>배당 비율 (순이익 중) <select id="inv-pay">${[0, 0.1, 0.3, 0.5, 0.7].map((v) => `<option value="${v}" ${I.payout === v ? 'selected' : ''}>${Math.round(v * 100)}%</option>`).join('')}</select></label>
        <span class="muted">어제 배당 ${won(I.last || 0)} · 배당을 적게 하면 회사 돈이 쌓여 시설 투자에 쓸 수 있어요</span></div>
        <h3 style="margin-top:14px">📰 시장 소식</h3>
        <div class="ad-log">${ev.length ? ev.map((e) => `<div class="${e.id === 'fuel' || e.id === 'jam' ? 'warn' : 'good'}"><small>~${e.until}일</small>${esc(e.msg)}</div>`).join('') : '<p class="muted">지금은 특별한 소식이 없어요. 하루가 지날 때마다 새 소식이 와요.</p>'}</div>
      </div>
      <div class="card"><h3>🏗️ 시설 투자 (운영 자금으로)</h3><p class="muted">한 번 지으면 모든 노선에 계속 효과가 있어요. 운영 자금: <b>${won(A.cash)}</b></p>
        <div class="upg">${UPGRADES.map((u) => { const lv = A.up[u.id] || 0, full = lv >= u.max, c = upCost(u, lv);
          return `<div class="upg-i ${full ? 'full' : ''}"><div class="upg-h"><span class="ui">${u.icon}</span><b>${u.name}</b><span class="lv">${'●'.repeat(lv)}${'○'.repeat(u.max - lv)}</span></div>
            <small>${lv ? '지금: ' + u.eff(lv) : '아직 없어요'}${full ? '' : `<br>다음: ${u.eff(lv + 1)}`}</small>
            ${full ? '<em>최고 단계</em>' : `<button data-up="${u.id}" ${A.cash < c ? 'disabled' : ''}>${lv ? '업그레이드' : '짓기'} · ${won(c)}</button>`}</div>`; }).join('')}</div>
      </div>
    </div>`;
  $$('[data-inv]', body).forEach((b) => b.onclick = () => {
    const n = Number(b.dataset.inv);
    if (S.money < n) return modal(`<p>내 지갑에 ${won(n)}이 없어요. 운전해서 돈을 더 벌어 보세요!</p>`);
    S.money -= n; A.cash += n; I.principal += n;
    log(`💼 ${won(n)} 투자 — 지분 ${((I.principal / (I.principal + BASE_CAPITAL)) * 100).toFixed(1)}%`, 'good'); save(); renderAdmin();
  });
  $$('[data-wd]', body).forEach((b) => b.onclick = async () => {
    if (!I.principal) return modal('<p>아직 투자한 돈이 없어요.</p>');
    const back = Math.min(I.principal, Math.max(0, A.cash));
    if ((await modal(`<h3>↩️ 투자금 회수</h3><p>회사 운영 자금에서 <b>${won(back)}</b>을 내 지갑으로 돌려받아요.${back < I.principal ? '<br>운영 자금이 모자라서 일부만 돌려받아요.' : ''}</p>`, [{ label: '취소' }, { label: '회수하기', primary: true }])) !== 1) return;
    A.cash -= back; S.money += back; I.principal -= back;
    log(`↩️ 투자금 ${won(back)} 회수`, 'info'); save(); renderAdmin();
  });
  $('#inv-pay').onchange = (e) => { I.payout = Number(e.target.value); save(); };
  $$('[data-up]', body).forEach((b) => b.onclick = () => {
    const u = UPGRADES.find((x) => x.id === b.dataset.up), lv = A.up[u.id] || 0, c = upCost(u, lv);
    if (A.cash < c || lv >= u.max) return;
    A.cash -= c; A.up[u.id] = lv + 1;
    log(`🏗️ ${u.icon} ${u.name} ${lv + 1}단계 완공 (${won(c)}) — ${u.eff(lv + 1)}`, 'good'); save(); renderAdmin();
  });
}

export function routeStats(R) {
  const c = routeCfg(R) || {};
  const buses = fleetOf(R.id).filter(runnable);
  const n = c.active === false ? 0 : buses.length;
  const T = BUS_TYPES[R.type] || BUS_TYPES.trunk;
  const len = (R.len || 4000) / 1000;
  const cycle = ((len / (T.stopEvery > 1 ? 24 : 18)) * 60 + R.stops.length * 0.45) * (1 - 0.08 * UL('lane')) * evK('jam'); // 분 (버스전용차로 투자 → 빨라짐 · 정체 이벤트 → 느려짐)
  const headway = n ? cycle / n : Infinity;
  const spec = BY_ID[c.model] || BY_ID[T.models[0]];
  return { n, cycle, headway, cap: capOf(spec), spec, T, cond: buses.length ? buses.reduce((a, v) => a + v.cond, 0) / buses.length : 0 };
}
const demandAt = (h) => (h < 5 ? 0.04 : h < 6 ? 0.3 : h < 7 ? 0.7 : h < 9 ? 1.6 : h < 12 ? 0.9 : h < 14 ? 1.0 : h < 17 ? 0.9 : h < 19.5 ? 1.5 : h < 22 ? 0.8 : 0.35);

// 게임 시간 1시간마다 정산
export function adminTick(hour) {
  const A = ensureAdmin();
  const hNow = Math.floor(hour);
  if (A.lastHour === undefined || A.lastHour === null) { A.lastHour = hNow; return; }
  if (hNow === A.lastHour) return;
  let steps = (hNow - A.lastHour + 24) % 24;
  if (steps > 6) steps = 1;
  for (let k = 0; k < steps; k++) { const h = (A.lastHour + 1 + k) % 24; hourStep(h); if (h === 4) rollDay(); }
  A.lastHour = hNow;
}
function hourStep(h) {
  const A = S.admin;
  const dm = demandAt(h);
  for (const R of W.routes) {
    const c = routeCfg(R); if (!c) continue;
    const st = routeStats(R);
    const T = st.T;
    const first = c.first ?? 5, last = c.last ?? 24;
    const inService = c.active !== false && (h >= first && h < last);
    const adj = driverHour(R, c, h, inService && st.n > 0);
    if (!inService) continue;
    const typeK = { express: 1.5, trunk: 1.25, branch: 0.85, village: 0.5, seat: 0.9 }[R.type] || 1;
    const base = R.stops.length * 15 * typeK * dm * (1 + 0.03 * UL('wifi') + 0.04 * UL('bis')) * evK('demand', R);
    const hw = st.headway;
    const fH = st.n ? clamp(1.45 - hw / 28, 0.25, 1.35) : 0;
    const fFare = Math.pow(T.fare / Math.max(300, c.fare), 0.7);
    const capH = st.n ? (60 / st.cycle) * st.n * st.cap * 2.2 : 0;
    let pax = Math.round(Math.min(base * fH * fFare * (0.9 + Math.random() * 0.2), capH));
    const crowd = capH ? pax / capH : 1;
    const busHoursAd = st.n * (h < 5 ? 0.15 : 1);
    const rev = pax * c.fare * 0.86 + busHoursAd * 3000 * UL('ads');
    const busHours = st.n * (h < 5 ? 0.15 : 1);
    const energy = (st.spec.ev ? 9000 * (1 - 0.15 * UL('charge')) : (st.spec.cng ? 14000 : 17000) * evK('fuel'));
    const team = fleetOf(R.id).map(driverOfVehicle).filter(Boolean);
    const wage = team.length ? team.reduce((a, d) => a + d.wage, 0) / team.length : A.wage;
    const cost = busHours * (wage + energy + 6000);
    c.pax = Math.round((c.pax || 0) * 0.6 + pax * 0.4 * (1 / Math.max(0.05, dm)));
    const target = { express: 5, trunk: 4, branch: 6, village: 10, seat: 12 }[R.type] || 6;
    const satNow = 93 - Math.max(0, hw - target) * 4 - Math.max(0, crowd - 0.7) * 90 - Math.max(0, 85 - st.cond) * 0.45 - (c.fare / T.fare - 1) * 45 - (st.spec.low ? 0 : 4) - Math.random() * 6 + adj.sat + 3 * UL('wifi') + 2 * UL('bis') - UL('ads');
    c.sat = Math.round(clamp((c.sat || 80) * 0.8 + 0.2 * satNow, 5, 100));
    c.ontime = Math.round(clamp((c.ontime || 92) * 0.85 + 0.15 * (97 - (dm > 1.3 ? 9 : 2) - Math.max(0, 60 - st.cond) * 0.4 - Math.random() * 5 + adj.ontime + 3 * UL('edu') + 2 * UL('lane')), 40, 100));
    let comp = 0;
    if (dm > 0.5 && (hw > 18 || crowd > 1)) comp = Math.random() < 0.35 * (1 - 0.25 * UL('edu')) ? 1 + Math.floor(Math.random() * 3) : 0;
    c.comp = (c.comp || 0) + comp;
    c.rev = (c.rev || 0) + rev; c.cost = (c.cost || 0) + cost;
    A.today.rev += rev; A.today.cost += cost; A.today.pax += pax; A.today.comp += comp;
    // 차량 마모 · 고장
    for (const v of fleetOf(R.id)) {
      if (c.active === false) continue;
      const km = (R.len / 1000) * (60 / st.cycle) * (h < 5 ? 0.1 : 1);
      v.km += Math.round(km); v.cond = Math.max(0, v.cond - (km * 0.012 + Math.random() * 0.05) * (1 - 0.2 * UL('maint')));
      if (v.cond < 25 && Math.random() < 0.02 * (1 - 0.3 * UL('maint'))) { v.cond = 10; log(`🔧 ${v.no} (${R.id}번) 고장으로 운행 중단 — 정비가 필요해요`, 'bad'); }
    }
    if (comp >= 3) log(`📞 ${R.id}번 배차간격 민원 ${comp}건 (현재 ${hw === Infinity ? '운행 없음' : Math.round(hw) + '분'})`, 'warn');
  }
  // 운영 자금 반영 (시간당)
  const net = A.today.rev - A.today.cost;
  void net;
}
function rollDay() {
  const A = S.admin;
  const t = A.today;
  const deficit = Math.max(0, t.cost - t.rev);
  t.sub = deficit * A.subsidy;
  const net = t.rev + t.sub - t.cost;
  A.cash += net;
  A.history.push({ day: A.day, rev: Math.round(t.rev), cost: Math.round(t.cost), sub: Math.round(t.sub), pax: t.pax, comp: t.comp });
  A.history = A.history.slice(-14);
  log(`📊 ${A.day}일차 정산: 수입 ${won(t.rev)} · 재정지원 ${won(t.sub)} · 비용 ${won(t.cost)} → ${net >= 0 ? '흑자' : '적자'} ${won(net)}`, net >= 0 ? 'good' : 'bad');
  // 💹 내 투자 배당: 흑자인 날, 내 지분만큼 배당 비율에 따라 내 지갑으로
  const I = A.inv;
  if (I && I.principal > 0 && net > 0 && I.payout > 0) {
    const share = I.principal / (I.principal + BASE_CAPITAL);
    const div = Math.round(net * I.payout * share);
    if (div > 0) { A.cash -= div; S.money += div; I.paid += div; I.last = div; log(`💹 배당금 ${won(div)} → 내 지갑 (지분 ${(share * 100).toFixed(1)}%)`, 'good'); }
  } else if (I) I.last = 0;
  // 이벤트: 끝난 것 지우고, 새 소식 하나
  A.events = (A.events || []).filter((e) => e.until > A.day);
  if (Math.random() < 0.55) {
    const E = EVENTS[Math.floor(Math.random() * EVENTS.length)];
    const R0 = W.routes[Math.floor(Math.random() * W.routes.length)];
    const ev = { id: E.id, k: E.k, until: A.day + 1 + E.days, msg: E.msg.replace('{r}', R0 ? R0.id : '').replace('{s}', (R0 && R0.stops && R0.stops[0] && R0.stops[0].name) || '시내'), route: E.route ? R0 && R0.id : null };
    A.events.push(ev); log(`📰 ${ev.msg}`, E.id === 'fuel' || E.id === 'jam' ? 'warn' : 'good');
  }
  driverDay();
  A.day++;
  A.today = { rev: 0, cost: 0, sub: 0, pax: 0, comp: 0 };
  for (const id in A.routes) { const c = A.routes[id]; c.rev = 0; c.cost = 0; c.comp = 0; }
  // 무작위 이벤트
  const r = Math.random();
  const R = W.routes[Math.floor(Math.random() * W.routes.length)];
  if (r < 0.25) log(`🎉 ${R.stops[0]?.name || ''} 근처 행사로 ${R.id}번 승객이 늘 것 같아요`, 'good');
  else if (r < 0.4) log(`🚧 ${R.links[0]?.edge.name || '도로'} 공사로 ${R.id}번 정시율이 떨어질 수 있어요`, 'warn');
  save();
}

// ---------- 공통 ----------
// 탭은 5개만 — 나머지(장부·투자·회사·기사·차량·노선 만들기·지하철)는 🧰 더보기 안에
const TABS = [['gm', '🎮 마스터'], ['events', '🎉 이벤트'], ['ops', '🚌 버스 운영'], ['live', '🛰️ 관제'], ['more', '🧰 더보기']];
const MORE = [['dash', '📊', '회사 장부', '돈 흐름 · 하루 정산'], ['routes', '🚏', '노선 자세히', '요금 · 차종 · 회사 바꾸기'], ['companies', '🏢', '버스회사', '회사 세우기 · 인수'], ['drivers', '👷', '기사', '채용 · 배치'], ['fleet', '🚌', '차량', '버스 사기 · 정비'], ['invest', '📈', '투자', '전용차로 · 정비고'], ['editor', '✏️', '노선 만들기', '내 노선 그리기'], ['metro', '🚇', '지하철 노선', '지하철 배차']];
let drvFilter = 'all', drvSort = 'company', metroEd = null;
let tab = 'gm', opsF = 'all', opsQ = '', routeCity = 'all', metroCity = 'gwangju', routeFilter = 'all', routeQ = '', fleetFilter = 'all', liveSel = null, liveView = null, editor = null, fleetPage = 0;
const typeChip = (t) => { const T = BUS_TYPES[t] || BUS_TYPES.trunk; return `<span class="tchip" style="background:${T.color}">${T.ko}</span>`; };
const coChip = (id) => { const c = companyById(id); return `<span class="cchip"><i style="background:${c.color}"></i>${esc(c.name)}</span>`; };
function hwText(h) { return h === Infinity ? '<span class="bad">운행 없음</span>' : `${Math.round(h)}분`; }

export function initAdmin(a) {
  app = a;
  registerScreen('admin', renderAdmin);
}
function renderAdmin() {
  const A = ensureAdmin();
  $('#ad-cash').textContent = won(A.cash);
  $$('.money-now').forEach((e) => (e.textContent = won(S.money)));
  $('#ad-day').textContent = `${A.day}일차 · ${String(Math.floor(S.world.hour)).padStart(2, '0')}시`;
  if (!amAdmin()) { $('#ad-tabs').innerHTML = ''; $('#ad-body').innerHTML = `<div class="card" style="text-align:center;padding:28px"><h3>🔒 관리자 전용</h3><p>주인 계정으로 로그인해야 열려요.</p><button class="primary" id="ad-login">🔐 로그인하러 가기</button></div>`; $('#ad-login').onclick = () => show('acct'); return; }
  const inMore = MORE.some((m) => m[0] === tab);
  $('#ad-tabs').innerHTML = TABS.map(([k, n]) => `<button class="${tab === k || (k === 'more' && inMore) ? 'sel' : ''}" data-tab="${k}">${n}</button>`).join('');
  $$('#ad-tabs [data-tab]').forEach((b) => b.onclick = () => { tab = b.dataset.tab; renderAdmin(); });
  const body = $('#ad-body');
  cancelAnimationFrame(liveRaf);
  ({ gm: gmTab, ops: opsTab, more: moreTab, dash, events: eventsTab, invest: investTab, routes: routesTab, companies: companiesTab, drivers: driversTab, fleet: fleetTab, live: liveTab, editor: editorTab, metro: metroTab })[tab](body, A);
}
export function openAdmin(t) { if (!amAdmin()) { app.toast && app.toast('🔒 관리자는 주인 계정으로 로그인해야 열려요', 'warn', 3500); show('acct'); return; } if (t) tab = t; show('admin'); }
const amAdmin = () => isAdmin();

// ---------- 🧰 더보기 ----------
function moreTab(body) {
  body.innerHTML = `<div class="ad-more">${MORE.map(([k, i, n, d]) => `<button data-mt="${k}"><span>${i}</span><b>${n}</b><small>${d}</small></button>`).join('')}</div>`;
  $$('[data-mt]', body).forEach((b) => b.onclick = () => { tab = b.dataset.mt; renderAdmin(); });
}

// ---------- 🎮 마스터: 게임 세상을 마음대로 ----------
const GM_TIME = [[7, '🌅 아침'], [13, '☀️ 낮'], [18.5, '🌇 저녁'], [23, '🌙 밤']];
const GM_WX = [['clear', '☀️ 맑음'], ['cloudy', '☁️ 흐림'], ['rain', '🌦️ 비'], ['storm', '⛈️ 폭우'], ['snow', '❄️ 눈'], ['fog', '🌫️ 안개']];
const GM_TR = [['low', '🚗 한산'], ['normal', '🚙 보통'], ['high', '🚕 많이'], ['jam', '🚦 꽉 막힘']];
const GM_GO = [['city', '🏙️ 시내'], ['terminal', '🚌 버스터미널'], ['gjstation', '🚆 광주역'], ['downtown', '🛍️ 충장로'], ['apartment', '🏢 아파트'], ['chumdan', '🔬 첨단'], ['airport', '✈️ 공항'], ['highway', '🛣️ 고속도로'], ['mountain', '⛰️ 무등산'], ['country', '🌾 시골길']];
function gmTab(body, A) {
  const inGame = app.inGame && app.inGame();
  const wx = S.world.weather || 'clear', tr = S.settings.traffic || 'normal';
  const nBus = A.fleet.filter((v) => v.route).length;
  const g = (S.gm = S.gm || {});
  body.innerHTML = `
  <div class="gm-hero"><div><b>👑 게임 마스터</b><small>${inGame ? '지금 게임에 바로 적용돼요' : '게임을 시작하면 적용돼요 — 시간·날씨·차량은 미리 바꿔 둘 수 있어요'}</small></div>
    <div class="gm-stat"><span>💰 ${won(S.money)}</span><span>🏦 ${won(A.cash)}</span><span>🚌 운행 ${nBus}대</span></div></div>
  <div class="gm-grid">
    <div class="card"><h3>⏰ 시간</h3><div class="gm-btns">${GM_TIME.map(([h, n]) => `<button data-gt="${h}" class="${Math.abs(S.world.hour - h) < 2 ? 'sel' : ''}">${n}</button>`).join('')}</div>
      <label class="switch-l"><input type="checkbox" id="gm-real" ${S.settings.realTime ? 'checked' : ''}> 실제 시계 따라가기</label></div>
    <div class="card"><h3>🌤️ 날씨</h3><div class="gm-btns">${GM_WX.map(([k, n]) => `<button data-gw="${k}" class="${wx === k ? 'sel' : ''}">${n}</button>`).join('')}</div></div>
    <div class="card"><h3>🚗 도로 차량</h3><div class="gm-btns">${GM_TR.map(([k, n]) => `<button data-gr="${k}" class="${tr === k ? 'sel' : ''}">${n}</button>`).join('')}</div></div>
    <div class="card"><h3>💰 돈</h3><div class="gm-btns"><button data-gm="m1">+100만원</button><button data-gm="m100">+1억</button><button data-gm="co">회사 자금 +100억</button></div>
      <label class="switch-l"><input type="checkbox" id="gm-inf" ${S.infMoney ? 'checked' : ''}> ♾️ 돈 무제한</label></div>
    <div class="card wide"><h3>📍 순간이동 ${inGame ? '' : '<small class="muted">— 게임 중에만</small>'}</h3><div class="gm-btns">${GM_GO.filter(([k]) => W.spawns && W.spawns[k]).map(([k, n]) => `<button data-gg="${k}" ${inGame ? '' : 'disabled'}>${n}</button>`).join('')}</div></div>
    <div class="card wide"><h3>✨ 재미 스위치</h3><div class="gm-sw">
      <label class="switch-l"><input type="checkbox" data-gs="fuel" ${g.fuel ? 'checked' : ''}> ⛽ 기름 안 닳기</label>
      <label class="switch-l"><input type="checkbox" data-gs="unlimited" ${g.unlimited !== false ? 'checked' : ''}> ♾️ 무제한 머니 (관리자)</label>
      <label class="switch-l"><input type="checkbox" data-gs="nofine" ${g.nofine ? 'checked' : ''}> 🚫 벌금·사고 감점 없음</label>

      <label class="switch-l"><input type="checkbox" data-gs="tip" ${g.tip ? 'checked' : ''}> 🌟 버는 돈 2배</label>
    </div></div>
    <div class="card wide"><h3>🚌 버스 한 번에</h3><div class="gm-btns"><button data-gm="autoall" class="primary">🪄 모든 노선 자동 배차</button><button data-gm="fixall">🔧 모든 버스 정비</button><button data-gm="hire">👷 기사 부족한 만큼 채용</button><button data-gm="allbus">🎁 모든 버스 차종 내 차고에</button></div>
      <p class="muted">광주 노선 ${W.routes.filter((R) => R.gj).length + (W.gjPending || []).length}개 · 회사가 정해진 노선은 배차 간격에 맞게 버스를 넣고, 없는 버스는 회사 자금으로 사요.</p></div>
  </div>`;
  const env = () => app.setTimeWeather && app.setTimeWeather(S.world.hour, S.world.weather);
  $$('[data-gt]', body).forEach((b) => b.onclick = () => { S.settings.realTime = false; S.world.hour = +b.dataset.gt; env(); save(); renderAdmin(); });
  $('#gm-real').onchange = (e) => { S.settings.realTime = e.target.checked; save(); };
  $$('[data-gw]', body).forEach((b) => b.onclick = () => { S.world.weather = b.dataset.gw; env(); save(); renderAdmin(); });
  $$('[data-gr]', body).forEach((b) => b.onclick = () => { S.settings.traffic = b.dataset.gr; save(); app.applySettings && app.applySettings(); app.toast(`🚗 도로 차량: ${b.textContent}`, 'info', 1800); renderAdmin(); });
  $$('[data-gg]', body).forEach((b) => b.onclick = () => { app.teleport(b.dataset.gg); });
  $('#gm-inf').onchange = (e) => { S.infMoney = e.target.checked; if (S.infMoney) { A.cash = Math.max(A.cash, 1e15); S.money = Math.max(S.money, 1e15); } save(); renderAdmin(); };
  $$('[data-gs]', body).forEach((c) => c.onchange = () => { g[c.dataset.gs] = c.checked; save(); });
  $$('[data-gm]', body).forEach((b) => b.onclick = () => {
    const k = b.dataset.gm;
    if (k === 'm1') S.money += 1e6; if (k === 'm100') S.money += 1e8; if (k === 'co') A.cash += 1e10;
    if (k === 'autoall') { const n = autoAll(); app.toast(`🪄 노선 ${n}개 배차를 맞췄어요`, 'good', 3000); }
    if (k === 'fixall') { for (const v of A.fleet) v.cond = 100; log('🔧 모든 버스 정비 완료', 'good'); }
    if (k === 'hire') { hireShort(); }
    if (k === 'allbus') { let n = 0; for (const b of BUSES) if (!S.owned.some((o) => o.id === b.id)) { S.owned.push(newOwned(b.id, { gift: '관리자 선물' })); n++; } app.toast(n ? `🎁 버스 ${n}대를 차고에 넣었어요` : '이미 모든 버스가 있어요', 'good', 2500); }
    save(); renderAdmin();
  });
}
function hireShort() {
  let n = 0;
  for (const v of S.admin.fleet) if (v.route && !driverOfVehicle(v)) { const d = makeDriver(v.company); d.vid = v.id; drv().push(d); n++; }
  log(n ? `👷 기사 ${n}명 채용 · 바로 배치` : '👷 기사가 부족한 버스가 없어요', 'good');
}
function autoAll() {
  const A = S.admin; let n = 0;
  for (const R of W.routes) { const c = routeCfg(R); if (!c || !c.company || c.active === false) continue; c.target = c.target || R.interval || (R.type === 'branch' || R.type === 'village' ? 20 : 12); fitHeadway(R); n++; }
  hireShort(); autoAssignDrivers();
  return n;
}

// ---------- 🚌 버스 운영 (한 화면: 노선 카드 + 버스 넣기/빼기) ----------
const OPS_F = [['all', '전체'], ['trunk', '간선'], ['express', '급행'], ['branch', '지선'], ['seat', '직행'], ['village', '마을']];
function opsTab(body, A) {
  const all = [...W.routes.filter((R) => R.gj || R.custom), ...(W.gjPending || [])];
  const ok = (R) => (opsF === 'all' || R.type === opsF) && (!opsQ || (R.id + (R.dest || '')).includes(opsQ));
  const list = all.filter(ok).sort((a, b) => String(a.id).localeCompare(String(b.id), 'ko', { numeric: true }));
  const run = A.fleet.filter((v) => v.route).length, spare = A.fleet.filter((v) => !v.route).length;
  const noDrv = A.fleet.filter((v) => v.route && !driverOfVehicle(v)).length;
  body.innerHTML = `
  <div class="ops-top"><div><b>${run}</b><small>운행 버스</small></div><div><b>${spare}</b><small>예비 버스</small></div><div><b>${won(A.cash)}</b><small>회사 자금</small></div><div class="${noDrv ? 'bad' : ''}"><b>${noDrv}</b><small>기사 없는 버스</small></div>
    <button id="ops-auto" class="primary">🪄 전부 자동 배차</button></div>
  <div class="ad-toolbar"><div class="tabs">${OPS_F.map(([k, n]) => `<button class="${opsF === k ? 'sel' : ''}" data-of="${k}">${n}</button>`).join('')}</div><input id="ops-q" placeholder="번호 찾기 (예: 66)" value="${esc(opsQ)}"></div>
  <div class="ops-grid">${list.map((R) => {
    const reg = !!R.stops, c = reg ? routeCfg(R) : null, st = reg && c ? routeStats(R) : null, n = reg ? fleetOf(R.id).length : 0;
    const col = R.color || (BUS_TYPES[R.type] || BUS_TYPES.trunk).color;
    const hw = st ? (st.headway === Infinity ? '운행 없음' : `${Math.round(st.headway)}분마다`) : '준비 중';
    return `<div class="ops-c ${n ? '' : 'off'}" data-r="${esc(R.id)}"><span class="rno" style="background:${col}">${esc(R.id)}</span><div class="ops-i"><b>${esc(R.dest || R.name || '')}</b><small>${(BUS_TYPES[R.type] || {}).ko || ''} · ${hw}${c && c.sat ? ` · 만족 ${c.sat}` : ''}</small></div>
      <div class="stepper"><button data-a="minus" ${reg ? '' : 'disabled'}>−</button><b>${n}</b><button data-a="plus">＋</button></div></div>`;
  }).join('')}</div>
  <p class="muted">＋ 를 누르면 예비 버스를 넣고, 없으면 회사 자금으로 새 버스를 사서 넣어요. 기사도 저절로 배치돼요.</p>`;
  $('#ops-auto').onclick = () => { const n = autoAll(); app.toast(`🪄 노선 ${n}개 배차를 맞췄어요`, 'good', 3000); save(); renderAdmin(); };
  $$('[data-of]', body).forEach((b) => b.onclick = () => { opsF = b.dataset.of; renderAdmin(); });
  $('#ops-q').oninput = (e) => { opsQ = e.target.value.trim(); clearTimeout(opsTab.t); opsTab.t = setTimeout(() => { renderAdmin(); const i = $('#ops-q'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 300); };
  $$('.ops-c', body).forEach((el) => {
    const id = el.dataset.r;
    const getR = () => { let R = W.routes.find((x) => x.id === id); if (!R && W.gjRegister) { R = W.gjRegister(id); if (R) syncAdminWithWorld(); } return R; };
    $('[data-a=plus]', el).onclick = async () => {
      const R = getR(); if (!R) return modal('<p>이 노선은 지금 지도에서 길을 못 찾았어요.</p>');
      const c = routeCfg(R); if (!c) return;
      if (!c.company) { c.company = (A.companies[0] || {}).id || null; if (!c.company) return modal('<p>버스회사가 없어요. 🧰 더보기 → 🏢 버스회사에서 먼저 세워 주세요.</p>'); }
      c.active = true;
      let v = A.fleet.find((x) => !x.route && x.cond > 15);
      if (!v) { const spec = BY_ID[c.model] || BUSES[0]; if (A.cash < spec.price) return modal(`<p>회사 자금이 모자라요 (${won(spec.price)} 필요). 🎮 마스터에서 자금을 넣을 수 있어요.</p>`); A.cash -= spec.price; v = addVehicle(spec.id, c.company, null); }
      v.route = R.id; v.company = c.company;
      if (!driverOfVehicle(v)) { const d = drv().filter((x) => !x.vid && x.company === v.company).sort((a, b) => b.skill - a.skill)[0] || (() => { const d2 = makeDriver(v.company); drv().push(d2); return d2; })(); d.vid = v.id; }
      log(`➡️ ${v.no} → ${R.id}번`); save(); renderAdmin();
    };
    $('[data-a=minus]', el).onclick = () => { const v = fleetOf(id).sort((a, b) => a.cond - b.cond)[0]; if (v) { v.route = null; save(); renderAdmin(); } };
  });
}

// ---------- 🎉 이벤트 (관리자가 켜면 게임 전체에 적용 · 정해진 시간 뒤 자동 종료) ----------
export const ADMIN_EVENTS = [
  { id: 'double', icon: '💰', name: '수입 2배', desc: '운전으로 버는 돈이 모두 2배', min: 30 },
  { id: 'festival', icon: '🎆', name: '축제 — 승객 몰림', desc: '정류장마다 기다리는 승객이 2~3배', min: 30 },
  { id: 'free', icon: '🆓', name: '무료 승차의 날', desc: '승객이 더 많이 타요 (요금은 시에서 대신 지원)', min: 60 },
  { id: 'jam', icon: '🚗', name: '출퇴근 정체', desc: '길에 차가 아주 많아져요 (서울처럼)', min: 20 },
  { id: 'rain', icon: '🌧️', name: '폭우', desc: '비가 쏟아져요 — 안전 운전 보너스 +50%', min: 20 },
  { id: 'snow', icon: '❄️', name: '폭설', desc: '눈길이 미끄러워요 — 안전 운전 보너스 +50%', min: 20 },
  { id: 'night', icon: '🌙', name: '심야 버스', desc: '바로 밤으로 — 야간 운행 수당 +30%', min: 30 },
];
export function evOn(id) { const L = S.events || []; const now = Date.now(); return L.some((e) => e.id === id && e.until > now); }
export function evList() { const now = Date.now(); S.events = (S.events || []).filter((e) => e.until > now); return S.events; }
export function evStart(id, min) {
  const E = ADMIN_EVENTS.find((x) => x.id === id); if (!E) return;
  const L = evList().filter((e) => e.id !== id);
  L.push({ id, until: Date.now() + (min || E.min) * 60000 }); S.events = L; save();
  if (id === 'rain' || id === 'snow') app.setTimeWeather && app.setTimeWeather(S.world.hour, id === 'rain' ? 'storm' : 'snow');
  if (id === 'night') { S.settings.realTime = false; S.world.hour = 22; app.setTimeWeather && app.setTimeWeather(22, S.world.weather); }
  app.toast(`${E.icon} 이벤트 시작! <b>${E.name}</b> — ${E.desc} (${min || E.min}분)`, 'good', 5000);
}
export function evStop(id) { S.events = evList().filter((e) => e.id !== id); save(); if (id === 'rain' || id === 'snow') app.setTimeWeather && app.setTimeWeather(S.world.hour, 'clear'); }
function eventsTab(body, A) {
  const L = evList(), now = Date.now();
  // 배차 한눈에: 노선마다 버스 수 · 배차 간격 · 정시율
  const rs = W.routes.filter((R) => R.real || !R.regionName).slice(0, 60);
  body.innerHTML = `
    <div class="card"><h3>🎉 이벤트 열기 <small class="muted">— 누르면 바로 시작, 시간이 지나면 저절로 끝나요</small></h3>
      <div class="ev-grid">${ADMIN_EVENTS.map((E) => { const on = L.find((e) => e.id === E.id); return `<div class="ev ${on ? 'on' : ''}"><b>${E.icon} ${E.name}</b><small>${E.desc}</small>${on ? `<em>진행 중 · ${Math.ceil((on.until - now) / 60000)}분 남음</em><button data-evx="${E.id}">끝내기</button>` : `<span class="ev-t"><select data-evm="${E.id}">${[10, 20, 30, 60, 120].map((m) => `<option value="${m}" ${m === E.min ? 'selected' : ''}>${m}분</option>`).join('')}</select><button class="primary" data-ev="${E.id}">시작</button></span>`}</div>`; }).join('')}</div>
    </div>
    <div class="card"><h3>🚌 배차 확인 <small class="muted">— 노선별 운행 버스 · 배차 간격 · 정시율 (자세히는 🚏 노선 관리 / 🛰️ 실시간 관제)</small></h3>
      <table class="tbl"><tr><th>노선</th><th>구간</th><th>운수사</th><th>버스</th><th>배차 간격</th><th>정시율</th><th></th></tr>
      ${rs.map((R) => { const st = routeStats(R), c = routeCfg(R) || {}; const co = A.companies.find((x) => x.id === c.company); return `<tr><td><span class="rno sm" style="background:${R.color}">${esc(R.id)}</span></td><td>${esc(R.dest || '')}</td><td>${co ? esc(co.name) : '<span class="bad">없음</span>'}</td><td>${st.n}대</td><td>${hwText(st.headway)}</td><td>${c.ontime ?? '-'}%</td><td><button data-cfg="${esc(R.id)}">배차 설정</button></td></tr>`; }).join('')}
      </table></div>`;
  $$('[data-ev]', body).forEach((b) => b.onclick = () => { evStart(b.dataset.ev, +$(`[data-evm="${b.dataset.ev}"]`, body).value); renderAdmin(); });
  $$('[data-evx]', body).forEach((b) => b.onclick = () => { evStop(b.dataset.evx); renderAdmin(); });
  $$('[data-cfg]', body).forEach((b) => b.onclick = () => { tab = 'routes'; routeQ = b.dataset.cfg; renderAdmin(); });
}

// ---------- 대시보드 ----------
function dash(body, A) {
  const tot = W.routes.length, act = W.routes.filter((R) => routeStats(R).n > 0).length;
  const fleet = A.fleet.length, running = A.fleet.filter((v) => v.route && v.cond > 15).length;
  const sats = W.routes.map((R) => routeCfg(R)?.sat || 0), ons = W.routes.map((R) => routeCfg(R)?.ontime || 0);
  const avg = (a) => Math.round(a.reduce((x, y) => x + y, 0) / Math.max(1, a.length));
  const t = A.today;
  const kpi = [
    ['💰', '운영 자금', won(A.cash), A.cash < 0 ? 'bad' : ''],
    ['💵', '오늘 운송수입', won(t.rev), ''],
    ['👥', '오늘 승객', t.pax.toLocaleString() + '명', ''],
    ['🚌', '운행 버스', `${running} / ${fleet}대`, ''],
    ['🚏', '운행 노선', `${act} / ${tot}개`, ''],
    ['😊', '평균 만족도', avg(sats) + '점', avg(sats) < 60 ? 'bad' : avg(sats) > 80 ? 'good' : ''],
    ['⏱️', '평균 정시율', avg(ons) + '%', ''],
    ['📞', '오늘 민원', t.comp + '건', t.comp > 20 ? 'bad' : ''],
  ];
  const byType = Object.keys(BUS_TYPES).map((k) => { const rs = W.routes.filter((R) => R.type === k); return { k, n: rs.length, bus: rs.reduce((a, R) => a + routeStats(R).n, 0), pax: rs.reduce((a, R) => a + (routeCfg(R)?.pax || 0), 0) }; });
  const top = [...W.routes].sort((a, b) => (routeCfg(b)?.pax || 0) - (routeCfg(a)?.pax || 0)).slice(0, 6);
  body.innerHTML = `<div class="kpis">${kpi.map(([i, n, v, c]) => `<div class="kpi ${c}"><i>${i}</i><small>${n}</small><b>${v}</b></div>`).join('')}</div>
    <div class="ad-cols">
      <div class="card"><h3>최근 14일 수입 · 비용</h3><canvas id="ad-chart" width="640" height="240"></canvas><div class="legend"><span><i style="background:#36d1c4"></i>운송수입</span><span><i style="background:#8a5cc6"></i>재정지원</span><span><i style="background:#ff6b5a"></i>운영비용</span></div></div>
      <div class="card"><h3>유형별 운행 현황</h3><table class="tbl"><tr><th>유형</th><th>노선</th><th>버스</th><th>시간당 승객</th></tr>${byType.map((x) => `<tr><td>${typeChip(x.k)}</td><td>${x.n}</td><td>${x.bus}대</td><td>${x.pax.toLocaleString()}명</td></tr>`).join('')}</table>
      <h3 style="margin-top:14px">승객 많은 노선</h3><table class="tbl">${top.map((R) => `<tr><td><span class="rno sm" style="background:${R.color}">${esc(R.id)}</span></td><td>${esc(R.dest)}</td><td>${(routeCfg(R)?.pax || 0).toLocaleString()}명/시</td></tr>`).join('')}</table></div>
    </div>
    <div class="card"><h3>운영 일지</h3><div class="ad-log">${A.log.length ? A.log.slice(0, 18).map((l) => `<div class="${l.kind}"><small>${l.d}일 ${l.h}시</small>${esc(l.msg)}</div>`).join('') : '<p class="muted">아직 기록이 없어요. 게임 속 시간이 흐르면(운전 중) 1시간마다 정산되고, 새벽 4시에 하루 결산을 해요.</p>'}</div>
      <div class="row"><label>재정지원 비율 <select id="ad-sub">${[0, 0.3, 0.5, 0.6, 0.8].map((v) => `<option value="${v}" ${A.subsidy === v ? 'selected' : ''}>${Math.round(v * 100)}%</option>`).join('')}</select></label>
      <label>기사 시급(버스 1대·1시간) <select id="ad-wage">${[26000, 32000, 38000, 45000].map((v) => `<option value="${v}" ${A.wage === v ? 'selected' : ''}>${won(v)}</option>`).join('')}</select></label>
      <button id="ad-wd">💸 운영 자금 1억 → 내 지갑</button><button id="ad-dep">🏦 내 지갑 1억 → 운영 자금</button></div>
      <div class="row"><b style="margin-right:6px">👑 관리자 권한</b><button id="ad-give">💰 돈 지급</button><label class="switch-l"><input type="checkbox" id="ad-inf" ${S.infMoney ? 'checked' : ''}> 돈 무제한 (운영 자금·내 지갑)</label><button id="ad-wipe" class="danger">🧹 버스회사 전부 지우고 처음부터</button></div></div>`;
  drawFinance($('#ad-chart'), A.history.length ? A.history : [{ day: A.day, rev: t.rev, cost: t.cost, sub: 0 }]);
  $('#ad-sub').onchange = (e) => { A.subsidy = Number(e.target.value); save(); };
  $('#ad-wage').onchange = (e) => { A.wage = Number(e.target.value); log(`👷 기사 처우 변경: 시간당 ${won(A.wage)}`); save(); };
  $('#ad-give').onclick = async () => {
    const v = await formModal(`<h3>💰 관리자 돈 지급</h3><div class="form"><label>어디에? <select id="gv-to"><option value="cash">운영 자금</option><option value="wallet">내 지갑</option><option value="both">둘 다</option></select></label>
      <label>금액 <select id="gv-amt">${[1e8, 1e9, 1e10, 1e11, 1e12].map((n) => `<option value="${n}">${won(n)}</option>`).join('')}</select></label></div>`, '지급');
    if (!v) return;
    const n = Number(v['gv-amt']);
    if (v['gv-to'] !== 'wallet') A.cash += n;
    if (v['gv-to'] !== 'cash') S.money += n;
    log(`👑 관리자 지급 ${won(n)} (${{ cash: '운영 자금', wallet: '내 지갑', both: '운영 자금·내 지갑' }[v['gv-to']]})`, 'good'); save(); renderAdmin();
  };
  $('#ad-inf').onchange = (e) => { S.infMoney = e.target.checked; if (S.infMoney) { A.cash = Math.max(A.cash, 1e15); S.money = Math.max(S.money, 1e15); } log(S.infMoney ? '👑 돈 무제한 켜짐' : '돈 무제한 꺼짐'); save(); renderAdmin(); };
  $('#ad-wipe').onclick = async () => {
    if ((await modal('<h3>🧹 버스회사 전부 지우기</h3><p>모든 버스회사·버스·기사가 사라지고, 모든 노선은 <b>운행 중지(운영사 없음)</b> 상태가 돼요.<br>새 회사를 세우고 노선을 맡기면서 처음부터 시작해요. 되돌릴 수 없어요.</p>', [{ label: '취소' }, { label: '전부 지우기', primary: true }])) !== 1) return;
    A.companies = []; A.fleet = []; if (Array.isArray(A.drivers)) A.drivers = [];
    for (const id in A.routes) { A.routes[id].company = null; A.routes[id].active = false; }
    A.wiped = true;
    log('🧹 모든 버스회사를 지우고 새로 시작해요. 버스회사 탭에서 회사를 세워 보세요', 'warn'); save(); renderAdmin();
  };
  $('#ad-wd').onclick = () => { if (A.cash < 1e8) return modal('<p>운영 자금이 부족해요.</p>'); A.cash -= 1e8; S.money += 1e8; save(); renderAdmin(); };
  $('#ad-dep').onclick = () => { if (S.money < 1e8) return modal('<p>내 지갑에 1억이 없어요.</p>'); S.money -= 1e8; A.cash += 1e8; save(); renderAdmin(); };
}
function drawFinance(cv, hist) {
  const g = cv.getContext('2d'), w = cv.width, h = cv.height;
  g.clearRect(0, 0, w, h);
  const max = Math.max(1, ...hist.map((d) => Math.max(d.rev + d.sub, d.cost)));
  const pad = 36, bw = (w - pad - 10) / 14;
  g.strokeStyle = 'rgba(255,255,255,.08)'; g.fillStyle = '#8fa3b1'; g.font = '11px "Noto Sans KR"'; g.textAlign = 'right';
  for (let i = 0; i <= 4; i++) { const y = h - 24 - ((h - 40) * i) / 4; g.beginPath(); g.moveTo(pad, y); g.lineTo(w, y); g.stroke(); g.fillText((max * i / 4 / 1e8).toFixed(1) + '억', pad - 4, y + 4); }
  hist.forEach((d, i) => {
    const x = pad + 6 + i * bw, H = h - 40;
    const r = (d.rev / max) * H, s = (d.sub / max) * H, c = (d.cost / max) * H;
    g.fillStyle = '#36d1c4'; g.fillRect(x, h - 24 - r, bw * 0.38, r);
    g.fillStyle = '#8a5cc6'; g.fillRect(x, h - 24 - r - s, bw * 0.38, s);
    g.fillStyle = '#ff6b5a'; g.fillRect(x + bw * 0.42, h - 24 - c, bw * 0.38, c);
    g.fillStyle = '#8fa3b1'; g.textAlign = 'center'; g.fillText(d.day + '일', x + bw * 0.4, h - 8);
  });
}

// ---------- 노선 관리 ----------
function routesTab(body, A) {
  const types = [['all', '전체'], ...Object.entries(BUS_TYPES).map(([k, v]) => [k, v.ko])];
  const cityOf = (R) => R.region || 'gwangju';
  const cities = [['all', '전체 도시'], ['gwangju', '광주'], ...[...new Set([...W.routes, ...(W.pendingRoutes || [])].map((R) => R.region).filter(Boolean))].map((id) => [id, ([...W.routes, ...(W.pendingRoutes || [])].find((R) => R.region === id) || {}).regionName || id])];
  const okR = (R) => (routeCity === 'all' || cityOf(R) === routeCity) && (routeFilter === 'all' || R.type === routeFilter) && (!routeQ || (R.id + R.name + R.dest + companyNameOf(R)).includes(routeQ));
  const list = W.routes.filter(okR);
  const pend = (W.pendingRoutes || []).filter((R) => !W.routes.some((x) => x.id === R.id) && okR(R));
  const pendRegions = [...new Set(pend.map((R) => R.region))];
  body.innerHTML = `<div class="ad-toolbar"><div class="tabs">${cities.map(([k, n]) => `<button class="${routeCity === k ? 'sel' : ''}" data-city="${k}">${n}</button>`).join('')}</div></div>
  <div class="ad-toolbar"><div class="tabs">${types.map(([k, n]) => `<button class="${routeFilter === k ? 'sel' : ''}" data-f="${k}">${n}</button>`).join('')}</div><input id="ad-rq" placeholder="노선 번호·이름·회사 검색" value="${esc(routeQ)}"><button id="ad-newr" class="primary">＋ 새 노선 만들기</button></div>
  ${pendRegions.map((id) => `<div class="tip">🗺️ <b>${esc(pend.find((R) => R.region === id).regionName)}</b> 노선 ${pend.filter((R) => R.region === id).length}개는 아직 지도를 받지 않았어요. <button data-loadreg="${id}" class="primary sm">지도 받고 관리하기</button> <small class="muted">${pend.filter((R) => R.region === id).map((R) => esc(R.id)).join(' · ')}</small></div>`).join('')}
  <div class="tbl-wrap"><table class="tbl big"><tr><th>노선</th><th>유형</th><th>운행 구간</th><th>운수사</th><th>차종</th><th>배차 대수</th><th>배차간격</th><th>요금</th><th>승객/시</th><th>만족도</th><th>정시율</th><th>운행</th><th>설정</th></tr>
  ${list.map((R) => {
    const c = routeCfg(R), st = routeStats(R), T = st.T;
    return `<tr data-r="${esc(R.id)}"><td><span class="rno sm" style="background:${R.color}">${esc(R.id)}</span></td><td>${typeChip(R.type)}</td><td class="wrap"><b>${esc(R.dest)}</b><small>정류장 ${R.stops.length}곳 · ${(R.len / 1000).toFixed(1)}km · 1회 ${Math.round(st.cycle)}분</small></td>
    <td><select data-k="company">${c.company ? '' : '<option value="" selected>운영사 없음</option>'}${A.companies.map((co) => `<option value="${co.id}" ${c.company === co.id ? 'selected' : ''}>${esc(co.name)}</option>`).join('')}</select></td>
    <td><select data-k="model">${[...new Set([...T.models, ...BUSES.map((b) => b.id)])].map((m) => `<option value="${m}" ${c.model === m ? 'selected' : ''}>${BY_ID[m].name}${T.models.includes(m) ? '' : ' (비추천)'}</option>`).join('')}</select></td>
    <td><div class="stepper"><button data-a="minus">−</button><b>${fleetOf(R.id).length}</b><button data-a="plus">＋</button></div></td>
    <td>${hwText(st.headway)}${c.target ? `<small class="muted"> / 목표 ${c.target}분</small>` : ''}<small class="muted" style="display:block">${String(c.first ?? 5).padStart(2, '0')}~${String(c.last ?? 24).padStart(2, '0')}시 · 기사 ${teamOf(R).length}/${fleetOf(R.id).length}</small></td>
    <td><select data-k="fare">${[800, 1000, 1250, 1500, 1800, 2000, 2500].map((f) => `<option value="${f}" ${c.fare === f ? 'selected' : ''}>${f.toLocaleString()}원</option>`).join('')}</select></td>
    <td>${(c.pax || 0).toLocaleString()}</td><td><div class="meter"><i style="width:${c.sat || 0}%;background:${c.sat < 50 ? '#ff4d3d' : c.sat < 75 ? '#ffb21a' : '#2ee06a'}"></i></div>${c.sat || 0}</td><td>${c.ontime || 0}%</td>
    <td><label class="switch"><input type="checkbox" data-k="active" ${c.active !== false ? 'checked' : ''}><i></i></label>${R.custom ? '<button data-a="del" class="danger sm">삭제</button>' : ''}</td><td><button data-a="cfg" class="sm">⚙️ 배차</button></td></tr>`;
  }).join('')}</table></div>
  <p class="muted">＋ 는 예비 차량에서 배차하고, 예비 차량이 없으면 새 버스를 구매해요(운영 자금). 차종·회사 도색은 거리를 달리는 버스에 <b>다음 실행 때</b> 반영되고, 배차 대수는 바로 반영돼요.</p>`;
  $$('[data-f]', body).forEach((b) => b.onclick = () => { routeFilter = b.dataset.f; renderAdmin(); });
  $$('[data-city]', body).forEach((b) => b.onclick = () => { routeCity = b.dataset.city; renderAdmin(); });
  $$('[data-loadreg]', body).forEach((b) => b.onclick = async () => { b.disabled = true; b.textContent = '받는 중…'; await W.ensureRegion(b.dataset.loadreg); log(`🗺️ ${b.dataset.loadreg} 지도를 받아 노선을 관리할 수 있어요`, 'good'); renderAdmin(); });
  $('#ad-rq').oninput = (e) => { routeQ = e.target.value.trim(); clearTimeout(routesTab.t); routesTab.t = setTimeout(() => { renderAdmin(); const i = $('#ad-rq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 350); };
  $('#ad-newr').onclick = () => { tab = 'editor'; renderAdmin(); };
  $$('tr[data-r]', body).forEach((tr) => {
    const R = W.routes.find((x) => x.id === tr.dataset.r), c = routeCfg(R);
    $$('select[data-k]', tr).forEach((sel) => sel.onchange = () => {
      const k = sel.dataset.k;
      c[k] = k === 'fare' ? Number(sel.value) : sel.value;
      if (k === 'company' && sel.value) c.active = true; if (k === 'company' && !sel.value) { c.company = null; c.active = false; }
      if (k === 'company') { for (const v of fleetOf(R.id)) v.company = sel.value; log(`🏢 ${R.id}번 운수사 변경 → ${companyById(sel.value).name}`); }
      if (k === 'model') log(`🚌 ${R.id}번 투입 차종 변경 → ${BY_ID[sel.value].name}`);
      if (k === 'fare') log(`💳 ${R.id}번 요금 변경 → ${Number(sel.value).toLocaleString()}원`);
      save(); renderAdmin();
    });
    $('input[data-k=active]', tr).onchange = (e) => { c.active = e.target.checked; log(`${c.active ? '▶️' : '⏸️'} ${R.id}번 ${c.active ? '운행 재개' : '운행 중지'}`); save(); renderAdmin(); };
    $('[data-a=plus]', tr).onclick = () => assignOne(R);
    $('[data-a=cfg]', tr).onclick = () => routeCfgForm(R);
    $('[data-a=minus]', tr).onclick = () => { const v = fleetOf(R.id).sort((a, b) => a.cond - b.cond)[0]; if (v) { v.route = null; log(`↩️ ${v.no} ${R.id}번에서 예비 차량으로`); save(); renderAdmin(); } };
    const del = $('[data-a=del]', tr);
    if (del) del.onclick = async () => {
      if ((await modal(`<p><b>${esc(R.id)}번</b> 노선을 삭제할까요? 배차된 버스는 예비 차량이 돼요.</p>`, [{ label: '취소' }, { label: '삭제', primary: true }])) !== 1) return;
      for (const v of fleetOf(R.id)) v.route = null;
      A.custom = A.custom.filter((x) => x.id !== R.id); delete A.routes[R.id];
      const i = W.routes.indexOf(R); if (i >= 0) W.routes.splice(i, 1);
      for (const s of R.stops) s.routes = s.routes.filter((x) => x !== R.id);
      log(`🗑️ ${R.id}번 노선 폐지`); save(); renderAdmin();
    };
  });
}
async function assignOne(R) {
  const A = S.admin, c = routeCfg(R);
  if (!c.company) return modal('<p>이 노선을 맡을 버스회사가 없어요. 운수사 칸에서 회사를 먼저 고르세요 (회사가 없으면 버스회사 탭에서 세워요).</p>');
  if (c.active === false) { c.active = true; }
  let v = A.fleet.find((x) => !x.route && x.company === c.company && x.cond > 15) || A.fleet.find((x) => !x.route && x.cond > 15);
  if (!v) {
    const spec = BY_ID[c.model];
    if (A.cash < spec.price) return modal(`<p>예비 차량이 없고, 새 버스(${spec.name}, ${won(spec.price)})를 살 운영 자금이 부족해요.</p>`);
    if ((await modal(`<p>예비 차량이 없어요. <b>${spec.name}</b> 1대를 <b>${won(spec.price)}</b>에 사서 ${esc(R.id)}번에 배차할까요?</p>`, [{ label: '취소' }, { label: '구매 · 배차', primary: true }])) !== 1) return;
    A.cash -= spec.price; v = addVehicle(c.model, c.company, null);
    log(`🆕 ${spec.name} 구매 (${v.no})`);
  }
  v.route = R.id; v.company = c.company;
  log(`➡️ ${v.no} → ${R.id}번 배차`);
  if (!driverOfVehicle(v)) { const d = drv().filter((x) => !x.vid && x.company === v.company).sort((a, b) => b.skill - a.skill)[0]; if (d) d.vid = v.id; else log(`⚠️ ${v.no}에 탈 ${companyById(v.company).name} 기사가 없어요 — 기사 관리에서 채용하세요`, 'warn'); }
  save(); renderAdmin();
}

// ---------- 버스회사 ----------
function companiesTab(body, A) {
  const order = [...A.companies].sort((a, b) => (b.id === A.myCo) - (a.id === A.myCo) || (b.custom ? 1 : 0) - (a.custom ? 1 : 0));
  const myco = A.companies.find((c) => c.id === A.myCo);
  body.innerHTML = `<div class="ad-toolbar"><h3 style="margin-right:auto">광주 시내버스 운수사 ${A.companies.filter((c) => !c.custom).length}곳${A.companies.some((c) => c.custom) ? ` + 내 회사 ${A.companies.filter((c) => c.custom).length}곳` : ''}</h3>${A.companies.some((c) => !c.custom) ? '' : '<button id="ad-realco">🏙️ 실제 운수사 다시 채우기</button>'}<button id="ad-newco" class="primary">＋ 내 버스회사 세우기 (5억)</button></div>
  ${myco ? '' : '<div class="co-tip">💡 <b>내 버스회사</b>를 세우면 실제 광주 운수사 10곳 사이에서 경쟁해요. 버스를 사고 기사를 뽑고, 다른 회사 노선을 <b>인수</b>해서 회사를 키워 보세요. 기록은 내 계정에 저장돼요.</div>'}
  <div class="cos">${order.map((co) => {
    const rs = W.routes.filter((R) => routeCfg(R)?.company === co.id);
    const fl = A.fleet.filter((v) => v.company === co.id);
    const rev = rs.reduce((a, R) => a + (routeCfg(R).rev || 0), 0), cost = rs.reduce((a, R) => a + (routeCfg(R).cost || 0), 0);
    const sat = rs.length ? Math.round(rs.reduce((a, R) => a + (routeCfg(R).sat || 0), 0) / rs.length) : 0;
    return `<div class="co" data-co="${co.id}"><div class="co-head" style="background:linear-gradient(135deg, ${co.color}, ${co.color}aa)"><b>${co.id === A.myCo ? '⭐ ' : ''}${esc(co.name)}</b><small>${esc(co.depot)} · ${co.founded}년 설립${co.custom ? ' · 내가 세운 회사' : ''}</small></div>
      <div class="co-stats"><span><small>노선</small><b>${rs.length}</b></span><span><small>버스</small><b>${fl.length}</b></span><span><small>예비</small><b>${fl.filter((v) => !v.route).length}</b></span><span><small>만족도</small><b>${sat}</b></span><span><small>기사</small><b>${drv().filter((d) => d.company === co.id).length}</b></span><span><small>기사 사기</small><b>${Math.round(avgOf(drv().filter((d) => d.company === co.id), 'morale', 0))}</b></span></div>
      ${co.slogan ? `<div class="muted">“${esc(co.slogan)}”</div>` : ''}<div class="muted">기본 시급 ${won(co.wageBase || A.wage)} · 복지 ${['보통', '좋음', '아주 좋음', '최고'][co.welfare || 0]}${co.livery ? ' · 회사 도색 ' + esc((LIVERIES.find((l) => l.id === co.livery) || {}).name || '') : ''}</div>
      <div class="co-routes">${rs.map((R) => `<span class="rno sm" style="background:${R.color}">${esc(R.id)}</span>`).join('') || '<span class="muted">운행 노선 없음</span>'}</div>
      <div class="muted">오늘 수입 ${won(rev)} · 비용 ${won(cost)}</div>
      <div class="row"><button data-a="rename">⚙️ 회사 설정</button><button data-a="buy">버스 구매</button><button data-a="give">🍱 배급·상여금</button><button data-a="staff">👷 기사</button>${co.custom ? '<button data-a="take">🤝 노선 인수</button>' : ''}${co.custom && co.id !== A.myCo ? '<button data-a="mine">⭐ 내 회사로</button>' : ''}${co.custom ? '<button data-a="close" class="danger">폐업</button>' : ''}</div></div>`;
  }).join('')}</div>`;
  $('#ad-newco').onclick = () => companyForm();
  const rc = $('#ad-realco'); if (rc) rc.onclick = () => { A.cov = 0; migrateCompanies(A); save(); renderAdmin(); };
  $$('.co', body).forEach((el) => {
    const co = A.companies.find((c) => c.id === el.dataset.co);
    $('[data-a=rename]', el).onclick = () => companyForm(co);
    $('[data-a=buy]', el).onclick = () => buyForm(co.id);
    $('[data-a=give]', el).onclick = () => giveForm(co);
    $('[data-a=staff]', el).onclick = () => { drvFilter = co.id; tab = 'drivers'; renderAdmin(); };
    const tk = $('[data-a=take]', el); if (tk) tk.onclick = () => takeoverForm(co);
    const mn = $('[data-a=mine]', el); if (mn) mn.onclick = () => { A.myCo = co.id; save(); renderAdmin(); };
    if (co.id === A.myCo) el.classList.add('mine');
    const cl = $('[data-a=close]', el);
    if (cl) cl.onclick = async () => {
      const heir = A.companies.find((c) => c !== co && !c.custom) || A.companies.find((c) => c !== co);
      if ((await modal(`<p><b>${esc(co.name)}</b>을(를) 폐업할까요? 노선과 버스는 ${heir ? esc(heir.name) : '운영사 없음'}(으)로 넘어가요.</p>`, [{ label: '취소' }, { label: '폐업', primary: true }])) !== 1) return;
      for (const id in A.routes) if (A.routes[id].company === co.id) { A.routes[id].company = heir ? heir.id : null; if (!heir) A.routes[id].active = false; }
      for (const v of A.fleet) if (v.company === co.id) v.company = heir ? heir.id : null;
      for (const d of drv()) if (d.company === co.id) d.company = heir ? heir.id : null;
      if (A.myCo === co.id) A.myCo = null;
      A.companies = A.companies.filter((c) => c !== co); log(`🏚️ ${co.name} 폐업`); save(); renderAdmin();
    };
  });
}
// 입력 폼 모달: 확인을 누르면 입력값(id → 값)을 돌려줌, 취소는 null
function formModal(html, okLabel) {
  return new Promise((res) => {
    const m = $('#modal');
    m.innerHTML = `<div class="modal-card">${html}<div class="modal-btns"><button data-x="0">취소</button><button data-x="1" class="primary">${okLabel}</button></div></div>`;
    m.classList.remove('hidden');
    $$('.swatches .sw', m).forEach((b) => b.onclick = () => { $$('.swatches .sw', m).forEach((x) => x.classList.remove('sel')); b.classList.add('sel'); });
    $$('button[data-x]', m).forEach((b) => b.onclick = () => {
      let vals = null;
      if (b.dataset.x === '1') {
        vals = {};
        $$('input[id], select[id]', m).forEach((el) => (vals[el.id] = el.value));
        const sw = $('.swatches .sw.sel', m); if (sw) vals.color = sw.dataset.c;
      }
      m.classList.add('hidden'); res(vals);
    });
  });
}
async function companyForm(co) {
  const A = S.admin;
  const dongs = DONG.flat();
  const colors = ['#22bfb0', '#2a63d4', '#d8383a', '#4bb048', '#e0a800', '#8a5cc6', '#ee7d22', '#1f7a8c', '#c2185b', '#555b63'];
  const v = await formModal(`<h3>${co ? '회사 설정' : '새 버스회사 설립'}</h3>
    <div class="form"><label>회사 이름 <input id="cf-name" maxlength="12" value="${co ? esc(co.name) : ''}" placeholder="예: 무지개교통"></label>
    <label>한 줄 소개 (슬로건) <input id="cf-slogan" maxlength="30" value="${co && co.slogan ? esc(co.slogan) : ''}" placeholder="예: 시민의 발, 안전 제일"></label>
    <label>차고지 <select id="cf-depot">${dongs.map((d) => `<option ${co && co.depot === d + ' 차고지' ? 'selected' : ''}>${d}</option>`).join('')}</select></label>
    <div>대표 색 <div class="swatches">${colors.map((c, i) => `<button class="sw ${(co ? co.color === c : i === 8) ? 'sel' : ''}" data-c="${c}" style="background:${c}"></button>`).join('')}</div></div>
    <label>버스 도색 <select id="cf-livery"><option value="">노선 유형 색 그대로 (급행 빨강·간선 파랑…)</option>${LIVERIES.map((l) => `<option value="${l.id}" ${co && co.livery === l.id ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select></label>
    <label>기사 기본 시급 <select id="cf-wage">${[26000, 30000, 32000, 36000, 40000, 45000, 52000].map((w) => `<option value="${w}" ${(co ? co.wageBase || A.wage : 32000) === w ? 'selected' : ''}>${won(w)}</option>`).join('')}</select></label>
    <label>복지 수준 <select id="cf-welfare">${['보통 (추가 비용 없음)', '좋음 (하루 기사 1명당 1만 원)', '아주 좋음 (2만 원)', '최고 (4만 원)'].map((t, i) => `<option value="${i}" ${(co && co.welfare || 0) === i ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    ${co ? '' : `<label>처음 살 버스 <select id="cf-model">${BUSES.map((b) => `<option value="${b.id}" ${b.id === 'hb_ecity_low' ? 'selected' : ''}>${b.name} · ${won(b.price)}</option>`).join('')}</select></label>
    <label>처음 버스 대수 <select id="cf-n">${[2, 3, 5, 8, 10].map((n) => `<option>${n}</option>`).join('')}</select></label>
    <label>처음 채용할 기사 <select id="cf-d">${[0, 2, 3, 5, 8, 10].map((n) => `<option ${n === 3 ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <p class="muted">설립 비용 5억 원 + 버스값 + 기사 채용비(1명 300만 원). 운영 자금: ${won(A.cash)}</p>`}</div>`, co ? '저장' : '설립하기');
  if (!v) return;
  const name = (v['cf-name'] || '').trim().slice(0, 12);
  const depot = v['cf-depot'] + ' 차고지', color = v.color || '#22bfb0';
  if (!name) return modal('<p>회사 이름을 입력해 주세요.</p>');
  if (A.companies.some((c) => c.name === name && c !== co)) return modal('<p>같은 이름의 회사가 이미 있어요.</p>');
  const extra = { slogan: (v['cf-slogan'] || '').trim().slice(0, 30), livery: v['cf-livery'] || null, wageBase: Number(v['cf-wage']), welfare: Number(v['cf-welfare']) };
  if (co) { Object.assign(co, { name, color, depot }, extra); log(`✏️ 회사 정보 변경: ${name}`); }
  else {
    const m = v['cf-model'], n = Number(v['cf-n']), nd = Number(v['cf-d']);
    const cost = 5e8 + BY_ID[m].price * n + nd * 3e6;
    if (A.cash < cost) return modal(`<p>운영 자금이 부족해요 (${won(cost)} 필요).</p>`);
    A.cash -= cost;
    const id = 'c' + Date.now().toString(36);
    A.companies.push({ id, name, color, depot, founded: 2026, custom: true, ...extra });
    if (!A.myCo) A.myCo = id;
    for (let i = 0; i < n; i++) addVehicle(m, id, null);
    for (let i = 0; i < nd; i++) { const d = makeDriver(id); d.wage = Math.max(d.wage, extra.wageBase); drv().push(d); }
    log(`🏢 새 버스회사 ${name} 설립 (${depot}) · 버스 ${n}대 · 기사 ${nd}명`, 'good');
  }
  save(); renderAdmin();
}
// 🤝 다른 회사 노선 인수 (노선 면허 + 그 노선 버스와 기사까지)
async function takeoverForm(co) {
  const A = S.admin;
  const cand = W.routes.filter((R) => routeCfg(R) && routeCfg(R).company !== co.id);
  if (!cand.length) return modal('<p>인수할 수 있는 노선이 없어요.</p>');
  const price = (R) => 1e8 + fleetOf(R.id).length * 6e7;
  const v = await formModal(`<h3>${esc(co.name)} · 노선 인수</h3><div class="form">
    <label>어느 노선? <select id="tk-r">${cand.map((R) => `<option value="${esc(R.id)}">${esc(R.id)}번 (${esc(companyNameOf(R))}) · 버스 ${fleetOf(R.id).length}대 · ${won(price(R))}</option>`).join('')}</select></label>
    <p class="muted">노선 면허와 그 노선을 달리던 버스·기사를 함께 넘겨받아요. 비용은 운영 자금에서 나가요: ${won(A.cash)}</p></div>`, '인수하기');
  if (!v) return;
  const R = cand.find((r) => r.id === v['tk-r']); if (!R) return;
  const cost = price(R);
  if (A.cash < cost) return modal(`<p>운영 자금이 부족해요 (${won(cost)} 필요).</p>`);
  A.cash -= cost;
  const from = companyNameOf(R);
  const c = routeCfg(R); c.company = co.id; c.active = true;
  for (const bus of fleetOf(R.id)) { bus.company = co.id; const d = driverOfVehicle(bus); if (d) d.company = co.id; }
  log(`🤝 ${co.name}이(가) ${from}의 ${R.id}번 노선을 인수 (${won(cost)})`, 'good');
  save(); renderAdmin();
}
// 🍱 배급 · 상여금 · 휴가
async function giveForm(co) {
  const A = S.admin, team = drv().filter((d) => d.company === co.id);
  if (!team.length) return modal('<p>이 회사에는 기사가 없어요.</p>');
  const opts = [
    ['snack', `🍙 간식 배급 (1명 3만 원 · 사기 +5 · 피로 -10)`, 3e4, { morale: 5, fatigue: -10 }],
    ['meal', `🍱 점심 도시락 배급 (1명 1.5만 원 · 사기 +3 · 피로 -5)`, 1.5e4, { morale: 3, fatigue: -5 }],
    ['gift', `🎁 명절 선물 세트 (1명 10만 원 · 사기 +10)`, 1e5, { morale: 10 }],
    ['b1', `💵 상여금 10만 원 (사기 +8)`, 1e5, { morale: 8 }],
    ['b3', `💰 상여금 30만 원 (사기 +15)`, 3e5, { morale: 15 }],
    ['b5', `💎 상여금 50만 원 (사기 +22)`, 5e5, { morale: 22 }],
    ['rest', `🏖️ 단체 휴가 (1명 하루 일당 · 피로 0 · 사기 +6)`, null, { morale: 6, fatigue: -100 }],
    ['uni', `👔 새 유니폼 지급 (1명 8만 원 · 친절 +3 · 사기 +4)`, 8e4, { morale: 4, kind: 3 }],
    ['edu', `📚 안전·친절 교육 (1명 20만 원 · 안전 +5 · 친절 +4 · 피로 +5)`, 2e5, { safety: 5, kind: 4, fatigue: 5 }],
  ];
  const v = await formModal(`<h3>${esc(co.name)} 기사 ${team.length}명에게</h3><div class="form"><label>무엇을 나눠 줄까요? <select id="gv-k">${opts.map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></label>
    <label>누구에게? <select id="gv-who"><option value="all">회사 기사 모두 (${team.length}명)</option><option value="low">사기 낮은 기사만 (60 미만)</option><option value="tired">피곤한 기사만 (피로 60 이상)</option></select></label>
    <p class="muted">비용은 운영 자금에서 나가요: ${won(A.cash)}</p></div>`, '나눠 주기');
  if (!v) return;
  const o = opts.find((x) => x[0] === v['gv-k']);
  const who = team.filter((d) => v['gv-who'] === 'all' || (v['gv-who'] === 'low' ? d.morale < 60 : d.fatigue >= 60));
  if (!who.length) return modal('<p>조건에 맞는 기사가 없어요.</p>');
  const cost = who.reduce((a, d) => a + (o[2] == null ? d.wage * 8 : o[2]), 0);
  if (A.cash < cost) return modal(`<p>운영 자금이 부족해요 (${won(cost)} 필요).</p>`);
  A.cash -= cost;
  for (const d of who) for (const [k, dv] of Object.entries(o[3])) d[k] = clamp(d[k] + dv, 0, k === 'morale' || k === 'fatigue' ? 100 : 99);
  log(`${o[1].split(' (')[0]} → ${co.name} 기사 ${who.length}명 (${won(cost)})`, 'good');
  save(); renderAdmin();
}
// ⚙️ 노선 배차 설정 (목표 배차간격 · 첫차 · 막차)
async function routeCfgForm(R) {
  const c = routeCfg(R), st = routeStats(R);
  const v = await formModal(`<h3><span class="rno sm" style="background:${R.color}">${esc(R.id)}</span> 배차 설정</h3><div class="form">
    <p class="muted">한 바퀴 ${Math.round(st.cycle)}분 · 지금 운행 ${st.n}대 → 배차간격 ${hwText(st.headway)}</p>
    <label>목표 배차간격 <select id="rc-t">${[0, 3, 5, 7, 8, 10, 12, 15, 20, 25, 30, 40, 60].map((m) => `<option value="${m}" ${(c.target || 0) === m ? 'selected' : ''}>${m ? m + '분마다 (필요 ' + Math.ceil(st.cycle / m) + '대)' : '직접 정하기 (자동 안 함)'}</option>`).join('')}</select></label>
    <label>첫차 <select id="rc-f">${[4, 5, 5.5, 6, 6.5, 7, 8].map((h) => `<option value="${h}" ${(c.first ?? 5) === h ? 'selected' : ''}>${Math.floor(h)}시${h % 1 ? ' 30분' : ''}</option>`).join('')}</select></label>
    <label>막차 <select id="rc-l">${[20, 21, 22, 22.5, 23, 23.5, 24].map((h) => `<option value="${h}" ${(c.last ?? 24) === h ? 'selected' : ''}>${h === 24 ? '자정' : Math.floor(h) + '시' + (h % 1 ? ' 30분' : '')}</option>`).join('')}</select></label>
    <label>차종 <select id="rc-m">${BUSES.map((b) => `<option value="${b.id}" ${c.model === b.id ? 'selected' : ''}>${b.name}</option>`).join('')}</select></label>
    <p class="muted">목표 간격을 정하면 저장할 때 예비 버스·기사를 자동으로 배차하고, 남는 버스는 예비로 돌려요. 모자라면 버스를 사요(운영 자금).</p></div>`, '저장 · 배차 맞추기');
  if (!v) return;
  c.target = Number(v['rc-t']); c.first = Number(v['rc-f']); c.last = Number(v['rc-l']); c.model = v['rc-m'];
  if (c.target) fitHeadway(R);
  log(`⚙️ ${R.id}번 배차 설정: ${c.target ? c.target + '분 간격' : '직접'} · ${c.first}~${c.last}시`);
  save(); renderAdmin();
}
function fitHeadway(R) {
  const A = S.admin, c = routeCfg(R);
  const need = Math.max(1, Math.ceil(routeStats(R).cycle / c.target));
  let cur = fleetOf(R.id);
  while (cur.length > need) { const v = cur.sort((a, b) => a.cond - b.cond)[0]; v.route = null; cur = fleetOf(R.id); }
  let bought = 0, noDriver = 0;
  while (fleetOf(R.id).length < need) {
    let v = A.fleet.find((x) => !x.route && x.company === c.company && x.cond > 15) || A.fleet.find((x) => !x.route && x.cond > 15);
    if (!v) { const spec = BY_ID[c.model]; if (A.cash < spec.price) break; A.cash -= spec.price; v = addVehicle(c.model, c.company, null); bought++; }
    v.route = R.id; v.company = c.company;
  }
  for (const v of fleetOf(R.id)) if (!driverOfVehicle(v)) { const d = drv().filter((x) => !x.vid && x.company === v.company).sort((a, b) => b.skill - a.skill)[0]; if (d) d.vid = v.id; else noDriver++; }
  log(`🚌 ${R.id}번 ${c.target}분 간격 맞춤: ${fleetOf(R.id).length}/${need}대${bought ? ` (새 버스 ${bought}대 구매)` : ''}${noDriver ? ` · ⚠️ 기사 ${noDriver}명 부족` : ''}`, noDriver ? 'warn' : 'good');
}
async function buyForm(coId) {
  const A = S.admin;
  if (!A.companies.length) return modal('<p>버스회사가 없어요. 먼저 <b>버스회사</b> 탭에서 회사를 세워 주세요.</p>');
  if (!A.companies.find((c) => c.id === coId)) coId = A.companies[0].id;
  const v = await formModal(`<h3>버스 구매</h3><div class="form"><label>운수사 <select id="bf-co">${A.companies.map((c) => `<option value="${c.id}" ${c.id === coId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
    <label>차종 <select id="bf-m">${BUSES.map((b) => `<option value="${b.id}">${b.name} · ${b.cls} · ${won(b.price)}</option>`).join('')}</select></label>
    <label>대수 <select id="bf-n">${[1, 2, 3, 5, 10].map((n) => `<option>${n}</option>`).join('')}</select></label><p class="muted">운영 자금: ${won(A.cash)} · 산 버스는 예비 차량으로 들어가요. 노선 관리에서 ＋ 로 배차하세요.</p></div>`, '구매');
  if (!v) return;
  const m = v['bf-m'], n = Number(v['bf-n']), co = v['bf-co'];
  const cost = BY_ID[m].price * n;
  if (A.cash < cost) return modal(`<p>운영 자금이 부족해요. (${won(cost)} 필요)</p>`);
  A.cash -= cost;
  for (let i = 0; i < n; i++) addVehicle(m, co, null);
  log(`🆕 ${companyById(co).name}: ${BY_ID[m].name} ${n}대 구매 (${won(cost)})`, 'good');
  save(); renderAdmin();
}

// ---------- 차량 관리 ----------
function fleetTab(body, A) {
  const filters = [['all', '전체'], ['spare', '예비'], ['bad', '정비 필요'], ...A.companies.map((c) => [c.id, c.name])];
  const list = A.fleet.filter((v) => fleetFilter === 'all' || (fleetFilter === 'spare' ? !v.route : fleetFilter === 'bad' ? v.cond < 50 : v.company === fleetFilter));
  const per = 40, pages = Math.max(1, Math.ceil(list.length / per));
  fleetPage = Math.min(fleetPage, pages - 1);
  const rows = list.slice(fleetPage * per, fleetPage * per + per);
  body.innerHTML = `<div class="ad-toolbar"><select id="ad-ff">${filters.map(([k, n]) => `<option value="${k}" ${fleetFilter === k ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select><span class="muted">${list.length}대 · 평균 상태 ${Math.round(list.reduce((a, v) => a + v.cond, 0) / Math.max(1, list.length))}%</span>
    <button id="ad-fixall" style="margin-left:auto">🔧 상태 50% 미만 모두 정비</button><button id="ad-buy" class="primary">＋ 버스 구매</button></div>
  <div class="tbl-wrap"><table class="tbl big"><tr><th>차량번호</th><th>차종</th><th>운수사</th><th>배차 노선</th><th>기사</th><th>상태</th><th>주행거리</th><th>연식</th><th></th></tr>
  ${rows.map((v) => `<tr data-v="${v.id}"><td><b>${esc(v.no)}</b></td><td>${BY_ID[v.model]?.name || v.model}</td><td>${coChip(v.company)}</td>
    <td><select data-k="route"><option value="">예비 (차고지)</option>${W.routes.map((R) => `<option value="${esc(R.id)}" ${v.route === R.id ? 'selected' : ''}>${esc(R.id)} · ${BUS_TYPES[R.type]?.ko}</option>`).join('')}</select></td>
    <td><select data-k="drv"><option value="">— 기사 없음 —</option>${drv().filter((d) => d.company === v.company && (!d.vid || d.vid === v.id)).map((d) => `<option value="${d.id}" ${d.vid === v.id ? 'selected' : ''}>${esc(d.name)} (실력 ${Math.round(d.skill)})</option>`).join('')}</select></td>
    <td><div class="meter"><i style="width:${v.cond}%;background:${v.cond < 30 ? '#ff4d3d' : v.cond < 60 ? '#ffb21a' : '#2ee06a'}"></i></div>${Math.round(v.cond)}%</td>
    <td>${v.km.toLocaleString()}km</td><td>${v.year}</td><td><button data-a="fix" ${v.cond > 95 ? 'disabled' : ''}>정비 ${won(fixCost(v))}</button><button data-a="sell" class="danger">매각</button></td></tr>`).join('')}</table></div>
  <div class="pager">${Array.from({ length: pages }, (_, i) => `<button class="${i === fleetPage ? 'sel' : ''}" data-p="${i}">${i + 1}</button>`).join('')}</div>`;
  $('#ad-ff').onchange = (e) => { fleetFilter = e.target.value; fleetPage = 0; renderAdmin(); };
  $$('[data-p]', body).forEach((b) => b.onclick = () => { fleetPage = Number(b.dataset.p); renderAdmin(); });
  $('#ad-buy').onclick = () => buyForm(fleetFilter);
  $('#ad-fixall').onclick = () => {
    const bad = A.fleet.filter((v) => v.cond < 50); const cost = bad.reduce((a, v) => a + fixCost(v), 0);
    if (!bad.length) return modal('<p>정비가 필요한 차량이 없어요 👍</p>');
    if (A.cash < cost) return modal(`<p>운영 자금이 부족해요 (${won(cost)} 필요).</p>`);
    A.cash -= cost; bad.forEach((v) => (v.cond = 100)); log(`🔧 일괄 정비 ${bad.length}대 (${won(cost)})`); save(); renderAdmin();
  };
  $$('tr[data-v]', body).forEach((tr) => {
    const v = A.fleet.find((x) => x.id === Number(tr.dataset.v));
    $('select[data-k=route]', tr).onchange = (e) => { v.route = e.target.value || null; if (v.route) v.company = routeCfg(W.routes.find((R) => R.id === v.route))?.company || v.company; log(`➡️ ${v.no} → ${v.route ? v.route + '번' : '예비'}`); save(); renderAdmin(); };
    $('select[data-k=drv]', tr).onchange = (e) => { const cur = driverOfVehicle(v); if (cur) cur.vid = null; const d = drv().find((x) => x.id === Number(e.target.value)); if (d) d.vid = v.id; save(); renderAdmin(); };
    $('[data-a=fix]', tr).onclick = () => { const c = fixCost(v); if (A.cash < c) return modal('<p>운영 자금이 부족해요.</p>'); A.cash -= c; v.cond = 100; log(`🔧 ${v.no} 정비 완료`); save(); renderAdmin(); };
    $('[data-a=sell]', tr).onclick = async () => {
      const price = Math.round(BY_ID[v.model].price * clamp(0.75 - (2026 - v.year) * 0.06 - v.km / 2e6, 0.1, 0.8) / 1e5) * 1e5;
      if ((await modal(`<p><b>${esc(v.no)}</b> (${BY_ID[v.model].name})를 <b>${won(price)}</b>에 매각할까요?</p>`, [{ label: '취소' }, { label: '매각', primary: true }])) !== 1) return;
      A.cash += price; const dv = driverOfVehicle(v); if (dv) dv.vid = null; A.fleet = A.fleet.filter((x) => x !== v); log(`💱 ${v.no} 매각 (${won(price)})`); save(); renderAdmin();
    };
  });
}
const fixCost = (v) => Math.round(((100 - v.cond) * 180000 + 500000) / 1e4) * 1e4;

// ---------- 실시간 관제 ----------
let liveRaf = 0;
function routePointAt(R, f) {
  let d = f * R.len;
  for (const L of R.links) {
    if (d <= L.len) { const o = L.median / 2 + L.n * 1.6; return { x: L.from.x + L.dir.x * d + L.right.x * o, z: L.from.z + L.dir.z * d + L.right.z * o }; }
    d -= L.len;
  }
  return { x: R.links[0].from.x, z: R.links[0].from.z };
}
// 관제 화면용 가상 운행표: 실제 속도(약 9m/s)로 달리고 정류장마다 18초 정차
const LIVE_V = 9, LIVE_DWELL = 18;
function routeTimeline(R) {
  if (R._tl && R._tl.len === R.len) return R._tl;
  const stopD = [];
  let d = 0;
  for (const L of R.links) { if (L.stop && R.stopLinks.has(L.id)) stopD.push(d + L.stop.s); d += L.len; }
  stopD.sort((a, b) => a - b);
  const seg = []; let prev = 0, t = 0;
  for (const sd of stopD) { if (sd > prev) { seg.push({ t0: t, t1: t + (sd - prev) / LIVE_V, d0: prev, d1: sd }); t += (sd - prev) / LIVE_V; } seg.push({ t0: t, t1: t + LIVE_DWELL, d0: sd, d1: sd, dwell: true }); t += LIVE_DWELL; prev = sd; }
  seg.push({ t0: t, t1: t + (R.len - prev) / LIVE_V, d0: prev, d1: R.len }); t += (R.len - prev) / LIVE_V;
  R._tl = { seg, T: t, len: R.len };
  return R._tl;
}
function livePos(R, tau) {
  const tl = routeTimeline(R); tau = ((tau % tl.T) + tl.T) % tl.T;
  for (const g of tl.seg) if (tau <= g.t1) { const f = g.t1 > g.t0 ? (tau - g.t0) / (g.t1 - g.t0) : 0; const p = routePointAt(R, (g.d0 + (g.d1 - g.d0) * f) / R.len); p.dwell = !!g.dwell; return p; }
  return routePointAt(R, 0);
}
function liveTab(body, A) {
  const sel = W.routes.find((R) => R.id === liveSel);
  body.innerHTML = `<div class="live"><div class="live-side"><input id="lv-q" placeholder="노선 검색"><div id="lv-list" class="rows"></div></div>
    <div class="live-main"><canvas id="lv-map" width="900" height="700"></canvas><div class="live-tools"><button id="lv-in">＋</button><button id="lv-out">－</button><button id="lv-all">전체 보기</button><span class="muted">🟢 실제 거리를 달리는 버스 · ⚪ 운행 계획상 위치</span></div></div>
    <div class="live-info" id="lv-info">${sel ? '' : '<p class="muted">왼쪽에서 노선을 고르면 노선도와 정류장, 버스 위치를 보여줘요.</p>'}</div></div>`;
  const drawList = (q = '') => {
    $('#lv-list').innerHTML = W.routes.filter((R) => !q || (R.id + R.dest).includes(q)).map((R) => { const st = routeStats(R); return `<button class="route-row ${liveSel === R.id ? 'sel' : ''}" data-r="${esc(R.id)}"><span class="rno sm" style="background:${R.color}">${esc(R.id)}</span><span><b>${esc(R.dest)}</b><small>${st.n}대 · 간격 ${st.headway === Infinity ? '-' : Math.round(st.headway) + '분'} · ${esc(companyNameOf(R))}</small></span></button>`; }).join('');
    $$('#lv-list [data-r]').forEach((b) => b.onclick = () => { liveSel = b.dataset.r; liveView = null; renderAdmin(); });
  };
  drawList();
  $('#lv-q').oninput = (e) => drawList(e.target.value.trim());
  const cv = $('#lv-map');
  if (!liveView) {
    if (sel) { const xs = sel.links.flatMap((L) => [L.from.x, L.to.x]), zs = sel.links.flatMap((L) => [L.from.z, L.to.z]); const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2; const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) + 300; liveView = { cx, cz, sc: Math.min(cv.width, cv.height) / span }; }
    else { const v0 = mapView(cv); liveView = { cx: v0.cx, cz: v0.cz, sc: v0.sc }; }
  }
  $('#lv-in').onclick = () => (liveView.sc *= 1.3); $('#lv-out').onclick = () => (liveView.sc /= 1.3); $('#lv-all').onclick = () => { const v0 = mapView(cv); liveView = { cx: v0.cx, cz: v0.cz, sc: v0.sc }; };
  let drag = null;
  cv.onpointerdown = (e) => { drag = { x: e.clientX, y: e.clientY }; cv.setPointerCapture(e.pointerId); };
  cv.onpointermove = (e) => { if (!drag) return; const k = cv.width / cv.getBoundingClientRect().width; liveView.cx += (e.clientX - drag.x) * k / liveView.sc; liveView.cz += (e.clientY - drag.y) * k / liveView.sc; drag = { x: e.clientX, y: e.clientY }; };
  cv.onpointerup = () => (drag = null);
  cv.onwheel = (e) => { e.preventDefault(); liveView.sc *= e.deltaY > 0 ? 0.88 : 1.14; };
  if (sel) {
    const st = routeStats(sel), c = routeCfg(sel);
    $('#lv-info').innerHTML = `<div class="lv-head" style="border-color:${sel.color}"><span class="rno" style="background:${sel.color}">${esc(sel.id)}</span><div><b>${esc(sel.name)}</b><small>${esc(sel.dest)}</small></div></div>
      <div class="lv-grid"><span><small>운수사</small><b>${esc(companyNameOf(sel))}</b></span><span><small>운행 대수</small><b>${st.n}대</b></span><span><small>배차간격</small><b>${st.headway === Infinity ? '-' : Math.round(st.headway) + '분'}</b></span><span><small>1회 운행</small><b>${Math.round(st.cycle)}분</b></span><span><small>요금</small><b>${c.fare.toLocaleString()}원</b></span><span><small>만족도</small><b>${c.sat}</b></span></div>
      <h4>정류장 ${sel.stops.length}곳</h4><ol class="lv-stops">${sel.stops.map((s) => `<li><i style="border-color:${sel.color}"></i>${esc(s.name)}<small>${s.routes.filter((x) => x !== sel.id).slice(0, 4).map(esc).join(' · ')}</small></li>`).join('')}</ol>`;
  }
  const loop = () => {
    if (!$('#lv-map')) return;
    const v = mapView(cv, liveView.cx, liveView.cz, liveView.sc);
    const t = performance.now() / 1000;
    const buses = [];
    const routes = sel ? [sel] : W.routes;
    for (const R of routes) {
      const st = routeStats(R);
      const T = routeTimeline(R).T;
      for (let k = 0; k < st.n; k++) { const p = livePos(R, t + (k * T) / st.n); buses.push({ ...p, color: p.dwell ? '#ffd23a' : '#fff', r: 3.5 }); }
    }
    for (const a of app.traffic?.cars || []) if (a.active && a.isBus && (!sel || a.R === sel)) buses.push({ x: a.x, z: a.z, color: a.R ? a.R.color : '#4bb048', r: 5.5 });
    const P = app.playerPos?.();
    drawCityMap(cv, v, { routes: routes.map((R) => ({ route: R, color: R.color, width: sel ? 5 : 2 })), routeStops: !!sel, buses, player: P, names: true, stops: false });
    liveRaf = requestAnimationFrame(loop);
  };
  loop();
}

// ---------- 노선 만들기 (지도에서 교차로를 순서대로 클릭) ----------
function editorTab(body, A) {
  if (!editor) editor = { pts: [], type: 'branch', id: '', name: '', dest: '', company: S.admin.myCo || S.admin.companies[0]?.id || null, view: null, loop: false, city: 'gwangju', loading: false, idAuto: true, destAuto: true };
  const E = editor; window.__ed = E;
  // 쉬운 노선 만들기: 번호 · 이름은 알아서 지어 줘요 (고치고 싶으면 직접 적기)
  const taken = (id) => W.routes.some((R) => R.id === id) || (W.pendingRoutes || []).some((R) => R.id === id) || (W.gjPending || []).some((R) => R.id === id) || (A.custom || []).some((R) => R.id === id);
  const nextId = () => { for (let i = 1; i < 500; i++) if (!taken('내' + i)) return '내' + i; return '내' + Date.now() % 10000; };
  const nameAt = (p) => { // 그 자리에서 가장 가까운 정류장 이름 → 없으면 길 이름
    let b = null, bd = 450; for (const st of W.stops) { if (!st.name || !st.curb) continue; const d = Math.hypot(st.curb.x - p[0], st.curb.z - p[1]); if (d < bd) { bd = d; b = st.name; } }
    if (b) return b.replace(/\(.*\)$/, '');
    const n = W.nodes.find((q) => q.x === p[0] && q.z === p[1]), e = n && n.edges.find((q) => q.name && q.name.length > 1 && q.name !== '골목길');
    return e ? e.name : '우리 동네';
  };
  const autoFill = () => {
    if (E.idAuto && (!E.id || taken(E.id))) E.id = nextId();
    if (E.destAuto && E.pts.length >= 2) { const a = nameAt(E.pts[0]), b = nameAt(E.pts[E.pts.length - 1]); E.dest = E.loop || a === b ? `${a} 순환` : `${a} ↔ ${b}`; }
    const i1 = $('#ed-id'), i2 = $('#ed-dest'); if (i1 && document.activeElement !== i1) i1.value = E.id; if (i2 && document.activeElement !== i2) i2.value = E.dest;
  };
  // 📋 실제 노선을 불러와 고치기: 그 노선이 꺾이는 곳 · 900m마다 점을 찍어 줌 (가는 방향 절반)
  const loadBase = (id) => {
    let R = W.routes.find((r) => r.id === id); if (!R && W.gjRegister) { try { R = W.gjRegister(id); } catch (e) { R = null; } }
    if (!R || !R.links || R.links.length < 4) return false;
    const end = R.inLink > 4 ? R.inLink : Math.floor(R.links.length / 2), pts = []; let acc = 1e9;
    for (let k = 0; k < end; k++) {
      const L = R.links[k], n = L.from, nx = R.links[k + 1]; acc += k ? R.links[k - 1].len : 0;
      let d = nx ? nx.heading - L.heading : 0; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      if (!pickable(n)) continue;
      if (k === 0 || acc > 900 || (Math.abs(d) > 0.6 && acc > 150)) { pts.push([n.x, n.z]); acc = 0; }
    }
    const last = R.links[end].from; if (pickable(last) && pts.length && Math.hypot(pts[pts.length - 1][0] - last.x, pts[pts.length - 1][1] - last.z) > 60) pts.push([last.x, last.z]);
    if (pts.length < 2) return false;
    E.pts = pts.slice(0, 60); E.loop = false; E.type = R.type in BUS_TYPES ? R.type : 'branch'; E.cache = null; E.view = null; E.city = 'gwangju';
    return true;
  };
  const defs = W.regionDefs || [];
  const cities = [['gwangju', '광주'], ...defs.map((d) => [d.id, d.name])];
  const srt = (a2) => a2.filter((v, i) => a2.indexOf(v) === i).sort((x, y) => String(x).localeCompare(String(y), 'ko', { numeric: true }));
  const hereIds = srt(W.routes.filter((R) => R.gj).map((R) => R.id)), restIds = srt((W.gjPending || []).map((R) => R.id)).filter((id) => !hereIds.includes(id)), realIds = [...hereIds, ...restIds];
  const baseOpts = hereIds.map((id) => `<option value="${esc(id)}">${esc(id)}번</option>`).join('') + (restIds.length ? `<option disabled>── 다른 동네 노선 ──</option>` + restIds.map((id) => `<option value="${esc(id)}">${esc(id)}번</option>`).join('') : '');
  body.innerHTML = `<div class="live ed"><div class="live-side form">
      <h3>✏️ 노선 만들기</h3>
      <p class="ed-how">지도에서 <b>① 출발할 곳</b> → <b>② 지나갈 곳</b> → <b>③ 끝낼 곳</b>을 차례로 콕콕 누르세요.<br>길은 <b>알아서 이어지고</b>, 번호 · 이름도 알아서 지어져요.</p>
      <div id="ed-status" class="tip"></div>
      <div class="row"><button id="ed-undo">↶ 하나 지우기</button><button id="ed-reset">🗑 처음부터</button></div>
      <button id="ed-save" class="primary big">🚌 노선 개통 (1억)</button>
      ${E.city === 'gwangju' && realIds.length ? `<label>📋 실제 노선을 불러와 고치기 <select id="ed-base"><option value="">— 노선 번호 고르기 —</option>${baseOpts}</select></label>` : ''}
      <div class="row ed-two"><label>번호 <input id="ed-id" maxlength="8" value="${esc(E.id)}" placeholder="내1"></label><label>이름 <input id="ed-dest" maxlength="30" value="${esc(E.dest)}" placeholder="알아서 지어져요"></label></div>
      <details class="ed-adv"${E.adv ? ' open' : ''}><summary>자세히 (도시 · 순환 · 버스 종류 · 회사)</summary>
      <label>도시 <select id="ed-city">${cities.map(([k, n]) => `<option value="${k}" ${E.city === k ? 'selected' : ''}>${esc(n)}${k !== 'gwangju' && !(defs.find((d) => d.id === k) || {}).loaded ? ' (지도 불러오기)' : ''}</option>`).join('')}</select></label>
      <label>운행 방식 <select id="ed-loop"><option value="0" ${!E.loop ? 'selected' : ''}>↔ 왕복 (끝에서 되돌아와요)</option><option value="1" ${E.loop ? 'selected' : ''}>🔁 순환 (마지막 점 → 첫 점)</option></select></label>
      <label>유형 <select id="ed-type">${Object.entries(BUS_TYPES).map(([k, v]) => `<option value="${k}" ${E.type === k ? 'selected' : ''}>${v.ko}</option>`).join('')}</select></label>
      <label>운수사 <select id="ed-co">${A.companies.map((c) => `<option value="${c.id}" ${E.company === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
      <div class="row"><button id="ed-rev">⇄ 방향 뒤집기</button></div></details>
      <p class="muted">개통하면 바로 <b>시운전</b>할 수 있고, 버스 운행에서도 고를 수 있어요.</p>
    </div><div class="live-main" style="position:relative"><canvas id="ed-map" width="900" height="700" style="touch-action:none;cursor:grab"></canvas>
      <div class="ed-zoom"><button id="ed-zin">＋</button><button id="ed-zout">－</button><button id="ed-fit" title="노선 전체 보기">⤢</button></div>
      <div id="ed-load" class="ed-load ${E.loading ? '' : 'hidden'}">🗺️ 지도를 불러오는 중…</div></div></div>`;
  const cv = $('#ed-map');
  const cityView = (id) => {
    if (id === 'gwangju') { const v0 = mapView(cv); return { cx: v0.cx, cz: v0.cz, sc: v0.sc * 1.6 }; }
    const d = defs.find((x) => x.id === id); const B = d && d.B; if (!B) return E.view;
    const v0 = mapView(cv, undefined, undefined, undefined, B); return { cx: v0.cx, cz: v0.cz, sc: v0.sc * 1.3 };
  };
  if (!E.view) E.view = cityView(E.city);
  const bind = (id, k) => { $(id).oninput = (e) => { E[k] = e.target.value; E[k + 'Auto'] = !e.target.value.trim(); status(); }; };
  bind('#ed-id', 'id'); bind('#ed-dest', 'dest');
  $('.ed-adv').ontoggle = (e) => { E.adv = e.target.open; };
  if ($('#ed-base')) $('#ed-base').onchange = (e) => {
    const id = e.target.value; if (!id) return;
    if (!loadBase(id)) { app.toast && app.toast('이 노선은 지금 불러온 동네 밖을 달려서 못 불러와요 — 목록 위쪽(이 동네) 노선을 골라 주세요', 'warn', 3600); e.target.value = ''; return; }
    E.destAuto = true; E.view = cityView(E.city); renderAdmin(); setTimeout(() => $('#ed-fit') && $('#ed-fit').click(), 60);
    app.toast && app.toast(`📋 ${id}번을 불러왔어요 — 점을 지우거나 더 찍어서 고쳐 보세요`, 'good', 3200);
  };
  $('#ed-type').onchange = (e) => { E.type = e.target.value; E.cache = null; status(); };
  $('#ed-loop').onchange = (e) => { E.loop = e.target.value === '1'; E.cache = null; status(); };
  $('#ed-co').onchange = (e) => { E.company = e.target.value; };
  $('#ed-undo').onclick = () => { E.pts.pop(); E.cache = null; status(); };
  $('#ed-rev').onclick = () => { E.pts.reverse(); E.cache = null; status(); };
  $('#ed-reset').onclick = () => { E.pts = []; E.cache = null; status(); };
  $('#ed-zin').onclick = () => { E.view.sc *= 1.3; };
  $('#ed-zout').onclick = () => { E.view.sc /= 1.3; };
  $('#ed-fit').onclick = () => {
    if (E.pts.length < 1) return;
    const xs = E.pts.map((p) => p[0]), zs = E.pts.map((p) => p[1]);
    E.view.cx = (Math.min(...xs) + Math.max(...xs)) / 2; E.view.cz = (Math.min(...zs) + Math.max(...zs)) / 2;
    E.view.sc = Math.min(cv.width / (Math.max(...xs) - Math.min(...xs) + 600), cv.height / (Math.max(...zs) - Math.min(...zs) + 600));
  };
  $('#ed-city').onchange = async (e) => {
    const id = e.target.value; E.city = id; E.pts = []; E.cache = null;
    if (id !== 'gwangju' && !(defs.find((d) => d.id === id) || {}).loaded) {
      E.loading = true; $('#ed-load').classList.remove('hidden');
      await W.ensureRegion(id);
      E.loading = false;
    }
    E.view = cityView(id); renderAdmin();
  };
  // 누를 수 있는 점: 교차로 · 막다른 끝 (지금 보이는 곳만)
  // 일반 도로의 교차로만 (고속도로 · 나들목 · 일방통행만 있는 곳은 빼서 안 이어지는 일을 줄여요)
  const pickable = (n) => n.edges.length >= 3 && n.y < 1 && n.out && n.out.length >= 2 && n.edges.every((e) => e.kind !== 'ic' && e.kind !== 'highway' && !e.ramp && !e.elevated && !(e.osm <= 1 && e.oneway)); // 도시고속화도로(올림픽대로 등) 위 교차로도 빼요
  function valid() {
    if (E.pts.length < 2) return { ok: false, msg: E.pts.length ? '👍 출발점 완료! 이제 <b>지나갈 곳</b>이나 <b>끝낼 곳</b>을 누르세요' : '👆 지도에서 <b>출발할 곳</b>을 누르세요' };
    if (E.loop && E.pts.length < 3) return { ok: false, msg: '순환 노선은 점이 3개 이상 필요해요' };
    const key = E.pts.map((p) => p.join(',')).join('|') + E.loop + E.type;
    if (!E.cache || E.cache.key !== key) E.cache = { key, links: linksFromPts(E.pts, { loop: E.loop, hwy: E.type === 'seat', near: 45 }) };
    const links = E.cache.links;
    if (!links) return { ok: false, msg: '⚠️ 이어지지 않는 구간이 있어요. 다른 교차로를 눌러 보세요.' };
    const km = links.reduce((a, L) => a + L.len, 0) / 1000;
    const T = BUS_TYPES[E.type], gap = (T.stopEvery > 1 ? 430 : E.type === 'village' ? 170 : 210) * 1.9;
    const min = Math.round(km / 22 * 60);
    return { ok: true, links, msg: `✅ ${E.loop ? '순환' : '왕복'} ${km.toFixed(1)}km · 한 바퀴 약 ${min}분 · 정류장 약 ${Math.max(2, Math.round(km * 1000 / gap))}곳` };
  }
  function status() {
    autoFill();
    const v = valid();
    const idOk = E.id.trim() && !W.routes.some((R) => R.id === E.id.trim()) && !(W.pendingRoutes || []).some((R) => R.id === E.id.trim());
    $('#ed-status').innerHTML = v.msg + (E.id && !idOk ? '<br>⚠️ 이미 있는 노선 번호예요' : '') + (v.ok && !E.id.trim() ? '<br>👉 노선 번호를 적어 주세요' : '') + (v.ok && E.id.trim() && !E.dest.trim() ? '<br>👉 노선 설명을 적어 주세요' : '');
    $('#ed-save').disabled = !(v.ok && idOk && E.dest.trim());
  }
  status();
  // 끌어서 옮기기 · 눌러서 점 찍기
  let drag = null;
  cv.onpointerdown = (e) => { cv.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY, cx: E.view.cx, cz: E.view.cz, moved: false }; cv.style.cursor = 'grabbing'; };
  cv.onpointermove = (e) => {
    if (!drag) return;
    const rc = cv.getBoundingClientRect(), k = cv.width / rc.width;
    const dx = (e.clientX - drag.x) * k, dy = (e.clientY - drag.y) * k;
    if (Math.hypot(dx, dy) > 6) drag.moved = true;
    if (drag.moved) { E.view.cx = drag.cx + dx / E.view.sc; E.view.cz = drag.cz + dy / E.view.sc; }
  };
  cv.onpointerup = (e) => {
    const d = drag; drag = null; cv.style.cursor = 'grab';
    if (!d || d.moved) return;
    const rc = cv.getBoundingClientRect(), k = cv.width / rc.width;
    const view = mapView(cv, E.view.cx, E.view.cz, E.view.sc);
    const w = view.toWorld((e.clientX - rc.left) * k, (e.clientY - rc.top) * k);
    let best = null, bd = 60 / E.view.sc; // 손가락으로도 잘 눌리게 넉넉히
    // 출발점은 되도록 양방향 도로 위로 (일방통행 위면 돌아올 때 멀리 돌아가요)
    const first = E.pts.length === 0; const bd0 = bd * (first ? 2 : 1);
    for (const pass of first ? [0, 1] : [1]) { if (best) break; bd = bd0;
    for (const n of W.nodes) { if (Math.abs(n.x - w.x) > bd || Math.abs(n.z - w.z) > bd || !pickable(n) || (pass === 0 && n.edges.some((e) => e.oneway))) continue; const dd = Math.hypot(n.x - w.x, n.z - w.z); if (dd < bd) { bd = dd; best = n; } } }
    if (!best) return;
    const last = E.pts[E.pts.length - 1];
    if (last && last[0] === best.x && last[1] === best.z) return;
    E.pts.push([best.x, best.z]); E.cache = null;
    status();
  };
  cv.onwheel = (e) => { e.preventDefault(); E.view.sc *= e.deltaY > 0 ? 0.88 : 1.14; };
  $('#ed-save').onclick = async () => {
    const v = valid(); if (!v.ok) return;
    if (A.cash < 1e8) return modal('<p>운영 자금이 부족해요 (1억 필요).</p>');
    const T = BUS_TYPES[E.type];
    const def = defs.find((d) => d.id === E.city);
    const R0 = { type: E.type, id: E.id.trim(), name: `${T.ko} ${E.id.trim()}`, dest: E.dest.trim(), company: E.company, pts: E.pts.map((p) => [...p]), livery: T.livery, express: T.stopEvery > 1, custom: true, loop: E.loop, near: 45, ...(def ? { region: def.id, regionName: def.name } : {}) };
    const R = registerRoute(R0);
    if (!R) return modal('<p>노선을 만들 수 없어요.</p>');
    for (const st of R.stops) { if (!st.name) st.name = st.link.edge.stopName || (st.link.edge.name + ' 정류장'); if (!st.sheltered && W.buildShelter) { try { W.buildShelter(st); st.sheltered = true; } catch (err) { /* 무시 */ } } }
    A.cash -= 1e8;
    A.custom.push(R0);
    syncAdminWithWorld();
    log(`🎊 새 노선 ${R0.id}번 개통 — ${R0.dest}`, 'good');
    editor = null; save();
    const go = await modal(`<h3>🎊 ${esc(R0.id)}번 노선 개통!</h3><p>${esc(R0.dest)} · 정류장 ${R.stops.length}곳</p><p>지금 바로 시운전해 볼까요?</p>`, [{ label: '나중에' }, { label: '🚌 시운전', primary: true }]);
    if (go === 1 && app) { (app.startModeUI || app.startMode)('bus', { route: R0.id, bus: 'company' }); return; }
    tab = 'routes'; routeFilter = 'all'; renderAdmin();
  };
  const loop = () => {
    if (!$('#ed-map')) return;
    const view = mapView(cv, E.view.cx, E.view.cz, E.view.sc);
    const v = valid();
    drawCityMap(cv, view, { routes: v.ok ? [{ route: { links: v.links, stops: [], color: BUS_TYPES[E.type].color }, width: 6 }] : [], names: true, pois: true });
    const g = cv.getContext('2d');
    const wx0 = view.toWorld(cv.width, 0).x, wx1 = view.toWorld(0, 0).x, wz1 = view.toWorld(0, 0).z, wz0 = view.toWorld(0, cv.height).z;
    if (E.view.sc > 0.08) {
      g.fillStyle = 'rgba(40,70,120,.55)';
      for (const n of W.nodes) { if (n.x < wx0 || n.x > wx1 || n.z < wz0 || n.z > wz1 || !pickable(n)) continue; g.beginPath(); g.arc(view.X(n.x), view.Y(n.z), 3.5, 0, Math.PI * 2); g.fill(); }
    } else { g.font = '700 14px sans-serif'; g.lineWidth = 4; g.strokeStyle = 'rgba(255,255,255,.9)'; g.strokeText('🔍 확대하면 누를 수 있는 교차로가 보여요', 16, 28); g.fillStyle = '#27323f'; g.fillText('🔍 확대하면 누를 수 있는 교차로가 보여요', 16, 28); }
    if (!v.ok && E.pts.length > 1) { // 아직 못 이은 곳만 점선으로
      g.strokeStyle = 'rgba(40,70,120,.8)'; g.lineWidth = 2.5; g.setLineDash([8, 6]); g.beginPath();
      E.pts.forEach((p, i) => (i ? g.lineTo(view.X(p[0]), view.Y(p[1])) : g.moveTo(view.X(p[0]), view.Y(p[1]))));
      g.stroke(); g.setLineDash([]);
    }
    E.pts.forEach((p, i) => {
      const end = i === 0 || i === E.pts.length - 1;
      g.fillStyle = i === 0 ? '#ffb21a' : i === E.pts.length - 1 && !E.loop ? '#ff4d6d' : '#fff'; g.strokeStyle = '#000'; g.lineWidth = 2;
      g.beginPath(); g.arc(view.X(p[0]), view.Y(p[1]), end ? 11 : 8, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = '#000'; g.font = '800 11px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(i === 0 ? '출' : i === E.pts.length - 1 && !E.loop ? '끝' : String(i + 1), view.X(p[0]), view.Y(p[1]) + 0.5);
    });
    liveRaf = requestAnimationFrame(loop);
  };
  loop();
  void nodeAt; void ROUTES;
}

// =====================================================================
// 👷 버스 기사 (채용 · 급여 · 배정 · 사기 · 피로 · 배급/상여금)
// =====================================================================
const SUR = ['김', '이', '박', '최', '정', '강', '조', '윤', '장', '임', '한', '오', '서', '신', '권', '황', '안', '송', '류', '홍', '문', '양', '손', '배', '백', '노'];
const GIV = ['민수', '영호', '성훈', '정희', '지훈', '현우', '미경', '상철', '동욱', '은정', '준호', '경수', '수진', '태식', '병철', '혜원', '재원', '광호', '선영', '용석', '종민', '하늘', '도윤', '서연', '기범', '순자', '말순', '진호', '창민', '유진'];
const TRAITS = [
  ['🧓 베테랑', { skill: 18, safety: 10 }], ['😊 친절왕', { kind: 22 }], ['🛡️ 안전운전', { safety: 22 }], ['🐣 신입', { skill: -14, wage: -4000 }],
  ['⏰ 지각대장', { skill: -6, morale: -8 }], ['🏎️ 급출발', { safety: -16, skill: 6 }], ['💪 체력왕', { fatigueK: -0.35 }], ['🗣️ 안내방송 잘함', { kind: 12 }], ['', {}], ['', {}], ['', {}],
];
const rint = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
export function makeDriver(company) {
  const [trait, fx] = TRAITS[rint(0, TRAITS.length - 1)];
  const exp = rint(0, 28);
  const d = {
    id: (S.admin.nextDid = (S.admin.nextDid || 0) + 1), name: SUR[rint(0, SUR.length - 1)] + GIV[rint(0, GIV.length - 1)], age: clamp(24 + exp + rint(0, 14), 24, 68), exp,
    skill: clamp(45 + exp * 1.4 + rint(-10, 10) + (fx.skill || 0), 15, 99), kind: clamp(rint(40, 85) + (fx.kind || 0), 10, 99), safety: clamp(rint(45, 85) + exp * 0.5 + (fx.safety || 0), 10, 99),
    morale: clamp(rint(60, 85) + (fx.morale || 0), 10, 100), fatigue: rint(0, 25), trait, fatigueK: 1 + (fx.fatigueK || 0),
    company: company || null, vid: null, day: S.admin.day,
  };
  d.wage = Math.round((26000 + d.skill * 160 + exp * 250 + (fx.wage || 0)) / 500) * 500; // 희망 시급
  return d;
}
const drv = () => (S.admin.drivers = S.admin.drivers || []);
export const driverOfVehicle = (v) => drv().find((d) => d.vid === v.id) || null;
export function ensureDrivers() {
  const A = S.admin;
  if (!Array.isArray(A.drivers)) A.drivers = [];
  if (!A.driversV) {
    A.driversV = 1;
    for (const v of A.fleet) if (v.route) { const d = makeDriver(v.company); d.vid = v.id; d.wage = Math.max(d.wage, A.wage || 32000); A.drivers.push(d); }
    for (const c of A.companies) for (let i = 0; i < 2; i++) A.drivers.push(makeDriver(c.id));
  }
  if (!Array.isArray(A.market) || !A.market.length) refreshMarket();
  for (const c of A.companies) { if (!c.wageBase) c.wageBase = A.wage || 32000; }
}
export function refreshMarket() { S.admin.market = Array.from({ length: 8 }, () => makeDriver(null)); }
// 노선의 운행 가능한 버스 = 배차됨 + 상태 15% 이상 + 기사 배정
export function runnable(v) { return v.cond > 15 && !!driverOfVehicle(v); }
function teamOf(R) { return fleetOf(R.id).map(driverOfVehicle).filter(Boolean); }
const avgOf = (arr, k, dflt) => (arr.length ? arr.reduce((a, d) => a + d[k], 0) / arr.length : dflt);
// 시간마다: 노선 기사들 피로 · 사기 변화 + 노선 지표 보정값
export function driverHour(R, c, h, running) {
  const team = teamOf(R);
  for (const d of team) {
    if (running) { d.fatigue = clamp(d.fatigue + 3.2 * d.fatigueK, 0, 100); if (d.fatigue > 85) d.morale = clamp(d.morale - 0.6, 0, 100); }
    else d.fatigue = clamp(d.fatigue - 6, 0, 100);
  }
  const skill = avgOf(team, 'skill', 60), kind = avgOf(team, 'kind', 60), mor = avgOf(team, 'morale', 70), fat = avgOf(team, 'fatigue', 20), safe = avgOf(team, 'safety', 60);
  // 사고
  if (running && team.length && Math.random() < 0.0025 * (1 + Math.max(0, fat - 60) / 20) * (1.6 - safe / 100)) {
    const d = team[rint(0, team.length - 1)];
    const cost = rint(3, 15) * 1e6; S.admin.cash -= cost; d.morale = clamp(d.morale - 10, 0, 100);
    log(`🚨 ${R.id}번 ${d.name} 기사 접촉 사고 — 수리·보상 ${won(cost)}${d.fatigue > 70 ? ' (피로가 쌓였어요)' : ''}`, 'bad');
  }
  return { sat: (kind - 60) * 0.18 + (mor - 65) * 0.12 - Math.max(0, fat - 70) * 0.25, ontime: (skill - 60) * 0.12 - Math.max(0, fat - 75) * 0.2 };
}
export function driverDay() {
  const A = S.admin;
  for (const d of drv()) {
    d.fatigue = clamp(d.fatigue - 55, 0, 100);
    const co = companyById(d.company);
    const fair = 26000 + d.skill * 160 + d.exp * 250;
    d.morale = clamp(d.morale + (d.wage - fair) / 2500 + (co.welfare || 0) * 0.6 - (d.vid ? 0 : 0.5) + rint(-2, 2), 0, 100);
    if (d.vid && Math.random() < 0.03) d.exp += 1;
  }
  // 사기가 너무 낮으면 그만둠
  for (const d of [...drv()]) if (d.morale < 18 && Math.random() < 0.35) { A.drivers = A.drivers.filter((x) => x !== d); log(`😢 ${companyById(d.company).name} ${d.name} 기사가 회사를 그만뒀어요 (사기 ${Math.round(d.morale)})`, 'bad'); }
  // 하루 급여 (대기 기사 기본급: 하루 4시간분)
  let pay = 0;
  for (const d of drv()) { if (!d.vid) pay += d.wage * 4; pay += [0, 1e4, 2e4, 4e4][companyById(d.company).welfare || 0]; }
  A.cash -= pay; if (pay) A.today.cost += 0;
  if (Math.random() < 0.6) refreshMarket();
}
export function autoAssignDrivers() {
  const A = S.admin; let n = 0;
  for (const v of A.fleet) {
    if (!v.route || driverOfVehicle(v)) continue;
    const d = drv().filter((x) => !x.vid && x.company === v.company).sort((a, b) => b.skill - a.skill)[0];
    if (d) { d.vid = v.id; n++; }
  }
  return n;
}

// ---------- 👷 기사 관리 탭 ----------
const bar = (v, good = true) => `<div class="meter"><i style="width:${Math.round(v)}%;background:${(good ? v : 100 - v) < 35 ? '#ff4d3d' : (good ? v : 100 - v) < 60 ? '#ffb21a' : '#2ee06a'}"></i></div>${Math.round(v)}`;
function driversTab(body, A) {
  const all = drv();
  const list = all.filter((d) => drvFilter === 'all' || (drvFilter === 'idle' ? !d.vid : drvFilter === 'tired' ? d.fatigue >= 60 : drvFilter === 'low' ? d.morale < 50 : d.company === drvFilter));
  const sorters = { company: (a, b) => String(a.company).localeCompare(String(b.company)) || b.skill - a.skill, skill: (a, b) => b.skill - a.skill, morale: (a, b) => a.morale - b.morale, fatigue: (a, b) => b.fatigue - a.fatigue, wage: (a, b) => b.wage - a.wage };
  list.sort(sorters[drvSort] || sorters.company);
  const noDrv = A.fleet.filter((v) => v.route && !driverOfVehicle(v)).length;
  const filters = [['all', '전체'], ['idle', '대기 중'], ['tired', '피곤함'], ['low', '사기 낮음'], ...A.companies.map((c) => [c.id, c.name])];
  body.innerHTML = `<div class="kpis">
      <div class="kpi"><i>👷</i><small>전체 기사</small><b>${all.length}명</b></div>
      <div class="kpi"><i>🚌</i><small>운행 중</small><b>${all.filter((d) => d.vid).length}명</b></div>
      <div class="kpi ${noDrv ? 'bad' : ''}"><i>⚠️</i><small>기사 없는 배차 버스</small><b>${noDrv}대</b></div>
      <div class="kpi"><i>😊</i><small>평균 사기</small><b>${Math.round(avgOf(all, 'morale', 0))}</b></div>
      <div class="kpi"><i>😪</i><small>평균 피로</small><b>${Math.round(avgOf(all, 'fatigue', 0))}</b></div>
      <div class="kpi"><i>💵</i><small>평균 시급</small><b>${won(Math.round(avgOf(all, 'wage', 0)))}</b></div></div>
    <div class="card"><h3>📋 채용 시장 <small class="muted">— 채용비 1명 300만 원 · 하루마다 지원자가 바뀌어요</small></h3>
      <div class="row"><label>입사할 회사 <select id="dv-hireco">${A.companies.map((c) => `<option value="${c.id}" ${drvFilter === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label><button id="dv-ad">📢 구인 광고 (200만 원 · 새 지원자)</button><button id="dv-auto" class="primary">🔄 대기 기사 → 빈 버스 자동 배정</button></div>
      <div class="cands">${(A.market || []).map((d, i) => `<div class="cand"><b>${esc(d.name)}</b> <small>${d.age}세 · 경력 ${d.exp}년</small><div class="muted">${d.trait || '　'}</div>
        <div class="cstat"><span>운전 ${Math.round(d.skill)}</span><span>친절 ${Math.round(d.kind)}</span><span>안전 ${Math.round(d.safety)}</span></div><div>희망 시급 <b>${won(d.wage)}</b></div><button data-hire="${i}" class="primary sm">채용</button></div>`).join('')}</div></div>
    <div class="ad-toolbar"><select id="dv-f">${filters.map(([k, n]) => `<option value="${k}" ${drvFilter === k ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
      <select id="dv-s">${[['company', '회사순'], ['skill', '실력순'], ['morale', '사기 낮은 순'], ['fatigue', '피곤한 순'], ['wage', '시급순']].map(([k, n]) => `<option value="${k}" ${drvSort === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
      <span class="muted">${list.length}명</span>${drvFilter !== 'all' && A.companies.find((c) => c.id === drvFilter) ? '<button id="dv-give" style="margin-left:auto">🍱 이 회사에 배급·상여금</button>' : ''}</div>
    <div class="tbl-wrap"><table class="tbl big"><tr><th>이름</th><th>회사</th><th>담당 버스</th><th>운전 실력</th><th>친절</th><th>안전</th><th>사기</th><th>피로</th><th>시급</th><th></th></tr>
    ${list.slice(0, 120).map((d) => {
      const v = d.vid && A.fleet.find((x) => x.id === d.vid);
      const opts = A.fleet.filter((x) => x.company === d.company && (!driverOfVehicle(x) || x.id === d.vid));
      return `<tr data-d="${d.id}"><td><b>${esc(d.name)}</b><small class="muted" style="display:block">${d.age}세 · ${d.exp}년 ${d.trait || ''}</small></td><td>${coChip(d.company)}</td>
      <td><select data-k="vid"><option value="">대기 (차고지)</option>${opts.map((x) => `<option value="${x.id}" ${x.id === d.vid ? 'selected' : ''}>${esc(x.no)}${x.route ? ' · ' + esc(x.route) + '번' : ' · 예비'}</option>`).join('')}</select>${v && !v.route ? '<small class="muted" style="display:block">예비 버스라 운행 안 함</small>' : ''}</td>
      <td>${bar(d.skill)}</td><td>${bar(d.kind)}</td><td>${bar(d.safety)}</td><td>${bar(d.morale)}</td><td>${bar(d.fatigue, false)}</td>
      <td><div class="stepper"><button data-a="wd">−</button><b>${(d.wage / 1000).toFixed(1)}천</b><button data-a="wu">＋</button></div></td>
      <td><button data-a="bonus" class="sm">💵 상여</button><button data-a="rest" class="sm">🏖️ 휴가</button><button data-a="fire" class="danger sm">해고</button></td></tr>`;
    }).join('')}</table></div>${list.length > 120 ? '<p class="muted">처음 120명만 보여요. 회사로 걸러 보세요.</p>' : ''}`;
  $('#dv-f').onchange = (e) => { drvFilter = e.target.value; renderAdmin(); };
  $('#dv-s').onchange = (e) => { drvSort = e.target.value; renderAdmin(); };
  $('#dv-ad').onclick = () => { if (A.cash < 2e6) return modal('<p>운영 자금이 부족해요.</p>'); A.cash -= 2e6; refreshMarket(); log('📢 구인 광고를 냈어요'); save(); renderAdmin(); };
  $('#dv-auto').onclick = () => { const n = autoAssignDrivers(); log(`🔄 기사 ${n}명 자동 배정`); save(); renderAdmin(); if (!n) modal('<p>배정할 대기 기사나 빈 버스가 없어요. 기사가 모자라면 채용하세요.</p>'); };
  const gb = $('#dv-give'); if (gb) gb.onclick = () => giveForm(A.companies.find((c) => c.id === drvFilter));
  $$('[data-hire]', body).forEach((b) => b.onclick = () => {
    const d = A.market[Number(b.dataset.hire)]; if (!d) return;
    if (A.cash < 3e6) return modal('<p>운영 자금이 부족해요 (300만 원 필요).</p>');
    A.cash -= 3e6; d.company = $('#dv-hireco').value; d.day = A.day;
    const co = companyById(d.company); if (co.wageBase && d.wage < co.wageBase) { d.wage = co.wageBase; d.morale = clamp(d.morale + 5, 0, 100); }
    drv().push(d); A.market.splice(Number(b.dataset.hire), 1);
    const v = A.fleet.find((x) => x.company === d.company && x.route && !driverOfVehicle(x)); if (v) d.vid = v.id;
    log(`🤝 ${co.name}에 ${d.name} 기사 채용${v ? ` → ${v.no} (${v.route}번)` : ''}`, 'good'); save(); renderAdmin();
  });
  $$('tr[data-d]', body).forEach((tr) => {
    const d = drv().find((x) => x.id === Number(tr.dataset.d));
    $('select[data-k=vid]', tr).onchange = (e) => { const id = Number(e.target.value) || null; d.vid = id; save(); renderAdmin(); };
    $('[data-a=wu]', tr).onclick = () => { d.wage += 1000; d.morale = clamp(d.morale + 3, 0, 100); save(); renderAdmin(); };
    $('[data-a=wd]', tr).onclick = () => { d.wage = Math.max(20000, d.wage - 1000); d.morale = clamp(d.morale - 5, 0, 100); save(); renderAdmin(); };
    $('[data-a=bonus]', tr).onclick = () => { if (A.cash < 3e5) return modal('<p>운영 자금이 부족해요.</p>'); A.cash -= 3e5; d.morale = clamp(d.morale + 15, 0, 100); log(`💵 ${d.name} 기사 상여금 30만 원`); save(); renderAdmin(); };
    $('[data-a=rest]', tr).onclick = () => { const c = d.wage * 8; if (A.cash < c) return modal('<p>운영 자금이 부족해요.</p>'); A.cash -= c; d.fatigue = 0; d.morale = clamp(d.morale + 4, 0, 100); log(`🏖️ ${d.name} 기사 하루 휴가`); save(); renderAdmin(); };
    $('[data-a=fire]', tr).onclick = async () => {
      const sev = d.wage * 8 * 20;
      if ((await modal(`<p><b>${esc(d.name)}</b> 기사를 해고할까요? 퇴직금 <b>${won(sev)}</b>이 나가고, 같은 회사 기사들 사기가 조금 떨어져요.</p>`, [{ label: '취소' }, { label: '해고', primary: true }])) !== 1) return;
      A.cash -= sev; A.drivers = A.drivers.filter((x) => x !== d);
      for (const o of drv()) if (o.company === d.company) o.morale = clamp(o.morale - 3, 0, 100);
      log(`📤 ${d.name} 기사 해고 (퇴직금 ${won(sev)})`, 'warn'); save(); renderAdmin();
    };
  });
}

// ---------- 🚇 지하철 노선 편집 ----------
function metroLines() {
  const A = S.admin;
  if (!A.metro.lines) A.metro.lines = (app && app.transit ? app.transit.lines.filter((x) => !x.region) : []).map((L) => ({ id: L.id, name: L.name, color: L.color, stations: L.stations.map((s) => ({ name: s.name, x: Math.round(s.x), z: Math.round(s.z) })) }));
  return A.metro.lines;
}
const HW_OPTS = [120, 150, 180, 240, 300, 360, 480, 600, 900];
function metroCityTab(body, A, city) {
  const ls = SUBWAY.lines.filter((L) => L.city === city);
  const tr = trainsNow(undefined, city);
  const cnt = (L) => tr.filter((t) => t.line === L).length;
  body.innerHTML = `${metroCityBar()}
  <div class="tbl-wrap"><table class="tbl big"><tr><th>노선</th><th>구간</th><th>역</th><th>길이</th><th>배차간격</th><th>지금 달리는 열차</th><th>운행</th></tr>
  ${ls.map((L) => `<tr data-ml="${esc(lineKey(L))}"><td><span class="rno sm" style="background:${L.color}">${esc(L.name)}</span></td><td class="wrap"><b>${esc(L.st[0].name)} ↔ ${esc(L.st[L.st.length - 1].name)}</b><small>${L.st.map((x) => esc(x.name)).join(' · ')}</small></td><td>${L.st.length}</td><td>${(L.len / 1000).toFixed(1)}km</td>
  <td><select data-k="hw">${HW_OPTS.map((v) => `<option value="${v}" ${L.hw === v ? 'selected' : ''}>${v < 60 ? v + '초' : v / 60 + '분'}${v === L.hw0 ? ' (기본)' : ''}</option>`).join('')}</select></td>
  <td><b>${cnt(L)}</b>대</td><td><label class="switch"><input type="checkbox" data-k="on" ${L.off ? '' : 'checked'}><i></i></label></td></tr>`).join('') || `<tr><td colspan="7" class="muted">이 도시 지하철은 지도를 받으면 나와요. <button id="mt-load" class="primary sm">지도 받기</button></td></tr>`}
  </table></div>
  <p class="muted">배차간격을 줄이면 열차가 더 자주 다녀요(지도·역 도착 정보에 바로 반영). 운행을 끄면 그 노선 열차가 멈춰요. 열차 위치는 시간표로 계산해요.</p>`;
  metroCityBind(body);
  const ld = $('#mt-load', body); if (ld) ld.onclick = async () => { ld.disabled = true; ld.textContent = '받는 중…'; await W.ensureRegion(city); renderAdmin(); };
  $$('tr[data-ml]', body).forEach((row) => {
    const key = row.dataset.ml;
    const c = () => (A.metroCfg[key] = A.metroCfg[key] || {});
    $('select[data-k=hw]', row).onchange = (e) => { const L = SUBWAY.lines.find((x) => lineKey(x) === key); c().hw = Number(e.target.value); applyMetroCfg(A.metroCfg); log(`🚇 ${L.cityKo} ${L.name} 배차간격 ${Number(e.target.value) / 60}분`); save(); renderAdmin(); };
    $('input[data-k=on]', row).onchange = (e) => { const L = SUBWAY.lines.find((x) => lineKey(x) === key); c().off = !e.target.checked; applyMetroCfg(A.metroCfg); log(`🚇 ${L.cityKo} ${L.name} ${e.target.checked ? '운행 재개' : '운행 중지'}`, e.target.checked ? 'good' : 'warn'); save(); renderAdmin(); };
  });
}
function metroCityBar() {
  const cities = [['gwangju', '광주 (노선 직접 편집)'], ...[...new Set(SUBWAY.lines.map((L) => L.city).filter((c) => c !== 'gwangju'))].map((c) => [c, SUBWAY.lines.find((L) => L.city === c).cityKo]), ...[['seoul', '서울'], ['daejeon', '대전'], ['busan', '부산'], ['daegu', '대구'], ['incheon', '인천'], ['jeju', '제주']].filter(([c]) => !SUBWAY.lines.some((L) => L.city === c))];
  return `<div class="ad-toolbar"><div class="tabs">${cities.map(([k, n]) => `<button class="${metroCity === k ? 'sel' : ''}" data-mcity="${k}">🚇 ${n}</button>`).join('')}</div></div>`;
}
function metroCityBind(body) { $$('[data-mcity]', body).forEach((b) => b.onclick = () => { metroCity = b.dataset.mcity; renderAdmin(); }); }
function metroTab(body, A) {
  if (metroCity !== 'gwangju') return metroCityTab(body, A, metroCity);
  const lines = metroLines();
  if (!metroEd) metroEd = { li: 0, mode: 'add', view: null, sel: -1, drag: null };
  const E = metroEd; E.li = clamp(E.li, 0, Math.max(0, lines.length - 1));
  const L = lines[E.li];
  const dirty = JSON.stringify(lines) !== JSON.stringify((app && app.transit ? app.transit.lines.filter((x) => !x.region) : []).map((x) => ({ id: x.id, name: x.name, color: x.color, stations: x.stations.map((s) => ({ name: s.name, x: Math.round(s.x), z: Math.round(s.z) })) })));
  body.innerHTML = `${metroCityBar()}<div class="live ed"><div class="live-side form">
    <h3>🚇 지하철 노선 개편</h3>
    <div class="row">${lines.map((x, i) => `<button data-li="${i}" class="${i === E.li ? 'sel' : ''}" style="border-left:6px solid ${x.color}">${esc(x.name)} <small>${x.stations.length}역</small></button>`).join('')}<button id="mt-new">＋ 새 노선</button></div>
    ${L ? `<label>노선 이름 <input id="mt-name" maxlength="10" value="${esc(L.name)}"></label>
    <label>노선 색 <input id="mt-color" type="color" value="${L.color}"></label>
    <div class="tabs">${[['add', '➕ 역 추가 (지도 클릭)'], ['ins', '↔ 사이에 끼우기'], ['move', '✋ 역 옮기기 (끌기)'], ['del', '🗑️ 역 지우기 (클릭)']].map(([k, n]) => `<button data-mode="${k}" class="${E.mode === k ? 'sel' : ''}">${n}</button>`).join('')}</div>
    <div class="mt-list">${L.stations.map((s, i) => `<div class="mt-st ${i === E.sel ? 'sel' : ''}" data-si="${i}"><i style="background:${L.color}">${i + 1}</i><input data-nm="${i}" value="${esc(s.name)}" maxlength="10"><button data-up="${i}" class="sm">▲</button><button data-dn="${i}" class="sm">▼</button><button data-rm="${i}" class="sm danger">✕</button></div>`).join('') || '<p class="muted">역이 없어요. 지도를 눌러 역을 놓으세요.</p>'}</div>
    <div class="row"><button id="mt-rev">⇅ 순서 뒤집기</button><button id="mt-delline" class="danger">노선 없애기</button></div>` : '<p class="muted">노선이 없어요. ＋ 새 노선을 눌러 만들어 보세요.</p>'}
    <div class="tip">역 신설 1곳 1억 · 옮기기·이름 바꾸기는 무료. 바꾼 뒤 <b>적용</b>을 눌러야 거리의 역 입구가 바뀌어요.</div>
    <div class="row"><button id="mt-apply" class="primary big" ${dirty ? '' : 'disabled'}>✅ 개편 적용</button><button id="mt-resetdef">기본(1호선)으로 되돌리기</button></div>
  </div><div class="live-main"><canvas id="mt-map" width="900" height="700"></canvas></div></div>`;
  const cv = $('#mt-map');
  if (!E.view) { const v0 = mapView(cv); E.view = { cx: v0.cx, cz: v0.cz, sc: v0.sc * 1.3 }; }
  const view = () => mapView(cv, E.view.cx, E.view.cz, E.view.sc);
  const toW = (e) => { const rc = cv.getBoundingClientRect(), k = cv.width / rc.width; return view().toWorld((e.clientX - rc.left) * k, (e.clientY - rc.top) * k); };
  const pickSt = (w) => { if (!L) return -1; let bi = -1, bd = 26 / E.view.sc; L.stations.forEach((s, i) => { const d = Math.hypot(s.x - w.x, s.z - w.z); if (d < bd) { bd = d; bi = i; } }); return bi; };
  const nameFor = (w) => { const d = dongAt(w.x, w.z); let n = d ? d.replace(/[0-9·]+동$|동$/, '') : '새역'; let k = 2; const base = n; while (lines.some((x) => x.stations.some((s) => s.name === n))) n = base + k++; return n; };
  const paidNew = () => { if (A.cash < 1e8) { modal('<p>운영 자금이 부족해요 (역 신설 1억).</p>'); return false; } A.cash -= 1e8; return true; };
  metroCityBind(body);
  $$('[data-li]', body).forEach((b) => b.onclick = () => { E.li = Number(b.dataset.li); E.sel = -1; renderAdmin(); });
  $('#mt-new').onclick = () => { const cols = ['#00a54f', '#f08300', '#2a63d4', '#8a5cc6', '#d8383a', '#e0a800']; lines.push({ id: 'L' + Date.now().toString(36), name: (lines.length + 1) + '호선', color: cols[lines.length % cols.length], stations: [] }); E.li = lines.length - 1; E.mode = 'add'; save(); renderAdmin(); };
  if (L) {
    $('#mt-name').onchange = (e) => { L.name = e.target.value.trim() || L.name; save(); renderAdmin(); };
    $('#mt-color').onchange = (e) => { L.color = e.target.value; save(); renderAdmin(); };
    $$('[data-mode]', body).forEach((b) => b.onclick = () => { E.mode = b.dataset.mode; renderAdmin(); });
    $$('[data-nm]', body).forEach((inp) => inp.onchange = () => { L.stations[Number(inp.dataset.nm)].name = inp.value.trim() || '역'; save(); renderAdmin(); });
    $$('[data-up]', body).forEach((b) => b.onclick = () => { const i = Number(b.dataset.up); if (i > 0) { [L.stations[i - 1], L.stations[i]] = [L.stations[i], L.stations[i - 1]]; save(); renderAdmin(); } });
    $$('[data-dn]', body).forEach((b) => b.onclick = () => { const i = Number(b.dataset.dn); if (i < L.stations.length - 1) { [L.stations[i + 1], L.stations[i]] = [L.stations[i], L.stations[i + 1]]; save(); renderAdmin(); } });
    $$('[data-rm]', body).forEach((b) => b.onclick = () => { L.stations.splice(Number(b.dataset.rm), 1); save(); renderAdmin(); });
    $$('[data-si]', body).forEach((el) => el.onclick = (e) => { if (e.target.tagName !== 'DIV' && e.target.tagName !== 'I') return; const s = L.stations[Number(el.dataset.si)]; E.sel = Number(el.dataset.si); E.view.cx = s.x; E.view.cz = s.z; E.view.sc = Math.max(E.view.sc, 0.35); renderAdmin(); });
    $('#mt-rev').onclick = () => { L.stations.reverse(); save(); renderAdmin(); };
    $('#mt-delline').onclick = async () => { if ((await modal(`<p><b>${esc(L.name)}</b> 노선을 없앨까요?</p>`, [{ label: '취소' }, { label: '없애기', primary: true }])) !== 1) return; lines.splice(E.li, 1); E.li = 0; save(); renderAdmin(); };
  }
  $('#mt-apply').onclick = () => {
    const bad = lines.find((x) => x.stations.length === 1);
    if (bad) return modal(`<p>${esc(bad.name)}은 역이 1개뿐이에요. 2개 이상이어야 다닐 수 있어요.</p>`);
    app.transit.build(app.transit.scene, lines.filter((x) => x.stations.length >= 2));
    log(`🚇 지하철 개편 적용 — 노선 ${lines.length}개 · 역 ${lines.reduce((a, x) => a + x.stations.length, 0)}곳`, 'good');
    save(); renderAdmin();
  };
  $('#mt-resetdef').onclick = async () => { if ((await modal('<p>지하철을 처음 1호선으로 되돌릴까요?</p>', [{ label: '취소' }, { label: '되돌리기', primary: true }])) !== 1) return; A.metro.lines = null; app.transit.build(app.transit.scene, null); metroLines(); E.li = 0; save(); renderAdmin(); };
  // 지도 조작: 클릭(추가·삭제), 끌기(역 옮기기 / 지도 이동), 휠(확대)
  let down = null;
  cv.onpointerdown = (e) => { const w = toW(e); const i = pickSt(w); down = { x: e.clientX, y: e.clientY, w, i, cx: E.view.cx, cz: E.view.cz, moved: false }; cv.setPointerCapture(e.pointerId); };
  cv.onpointermove = (e) => {
    if (!down) return;
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4) down.moved = true;
    if (!down.moved) return;
    if (E.mode === 'move' && down.i >= 0 && L) { const w = toW(e); L.stations[down.i].x = Math.round(w.x); L.stations[down.i].z = Math.round(w.z); }
    else { const rc = cv.getBoundingClientRect(), k = cv.width / rc.width; E.view.cx = down.cx + ((e.clientX - down.x) * k) / E.view.sc; E.view.cz = down.cz + ((e.clientY - down.y) * k) / E.view.sc; }
  };
  cv.onpointerup = () => {
    const d = down; down = null; if (!d || !L) return;
    if (d.moved) { if (E.mode === 'move' && d.i >= 0) { save(); renderAdmin(); } return; }
    if (E.mode === 'add') { if (!paidNew()) return; L.stations.push({ name: nameFor(d.w), x: Math.round(d.w.x), z: Math.round(d.w.z) }); log(`🚇 ${L.name} 새 역 계획: ${L.stations[L.stations.length - 1].name}`); }
    else if (E.mode === 'ins') {
      if (L.stations.length < 2) { if (!paidNew()) return; L.stations.push({ name: nameFor(d.w), x: Math.round(d.w.x), z: Math.round(d.w.z) }); }
      else {
        let bi = 0, bd = 1e9;
        for (let i = 0; i < L.stations.length - 1; i++) { const a = L.stations[i], b = L.stations[i + 1]; const dd = segD(d.w.x, d.w.z, a.x, a.z, b.x, b.z); if (dd < bd) { bd = dd; bi = i; } }
        if (!paidNew()) return;
        L.stations.splice(bi + 1, 0, { name: nameFor(d.w), x: Math.round(d.w.x), z: Math.round(d.w.z) });
      }
    } else if (E.mode === 'del' && d.i >= 0) L.stations.splice(d.i, 1);
    else if (d.i >= 0) E.sel = d.i;
    save(); renderAdmin();
  };
  cv.onwheel = (e) => { e.preventDefault(); E.view.sc = clamp(E.view.sc * (e.deltaY > 0 ? 0.88 : 1.14), 0.05, 3); };
  const loop = () => {
    if (!$('#mt-map')) return;
    const v = view();
    drawCityMap(cv, v, { names: true, pois: true });
    const g = cv.getContext('2d');
    lines.forEach((x, li) => {
      g.globalAlpha = li === E.li ? 1 : 0.55;
      g.strokeStyle = x.color; g.lineWidth = li === E.li ? 6 : 4; g.lineJoin = 'round'; g.beginPath();
      x.stations.forEach((s, i) => (i ? g.lineTo(v.X(s.x), v.Y(s.z)) : g.moveTo(v.X(s.x), v.Y(s.z)))); g.stroke();
      x.stations.forEach((s, i) => {
        g.fillStyle = '#fff'; g.strokeStyle = x.color; g.lineWidth = 3; g.beginPath(); g.arc(v.X(s.x), v.Y(s.z), li === E.li && i === E.sel ? 10 : 7, 0, Math.PI * 2); g.fill(); g.stroke();
        if (li === E.li || v.sc > 0.3) { g.fillStyle = '#fff'; g.font = '800 12px "Noto Sans KR", sans-serif'; g.textAlign = 'left'; g.strokeStyle = 'rgba(0,0,0,.75)'; g.lineWidth = 3; g.strokeText(s.name, v.X(s.x) + 10, v.Y(s.z) + 4); g.fillText(s.name, v.X(s.x) + 10, v.Y(s.z) + 4); }
      });
    });
    g.globalAlpha = 1;
    g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(8, 8, 330, 26); g.fillStyle = '#fff'; g.font = '700 13px sans-serif'; g.textAlign = 'left';
    g.fillText({ add: '지도를 누르면 노선 끝에 역이 생겨요', ins: '지도를 누르면 가장 가까운 두 역 사이에 끼워요', move: '역을 끌어서 옮겨요 (빈 곳 끌기 = 지도 이동)', del: '지울 역을 누르세요' }[E.mode] || '', 16, 26);
    liveRaf = requestAnimationFrame(loop);
  };
  loop();
}
const segD = (px, pz, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz || 1; const t = clamp(((px - ax) * dx + (pz - az) * dz) / l, 0, 1); return Math.hypot(px - ax - dx * t, pz - az - dz * t); };
