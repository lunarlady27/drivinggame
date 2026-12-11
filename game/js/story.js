// 📖 처음부터 끝까지 모드: 돈 · 차 · 면허 없이 시작 → 운전면허 → 버스(대형) 면허 → 버스 회사 입사 →
// 매일 출근(차고지 · 운행 전 점검 · 시동 · 노선 · 정비 · 퇴근 정산) → 돈 모아 내 버스 → 내 회사 → 운수왕
// 일반 모드와 지갑 · 차고 · 회사가 따로예요 (바꿀 때 서로 보관)
import { S, save, newOwned } from './state.js';
import { BY_ID, COMPANY_INFO } from './data.js';
import { W } from './world.js';
import { show, modal, confirmBox } from './ui.js';
import { won } from './util.js';
import { isAdmin } from './firebase.js';

const PROF = ['money', 'owned', 'current', 'career'];
const WAGE = 8000000; // 하루 일당 (근무 한 번)
let app = null;
export const storyOn = () => !!(S.story && S.story.on);
const st = () => S.story || (S.story = { on: false });

function stash() { const o = {}; for (const k of PROF) o[k] = JSON.parse(JSON.stringify(S[k] ?? null)); return o; }
function unstash(o) { for (const k of PROF) S[k] = o ? JSON.parse(JSON.stringify(o[k])) : null; if (!Array.isArray(S.owned)) S.owned = []; }
// 모드 바꾸기: 지금 지갑 · 차고 · 회사를 보관하고 다른 쪽을 꺼내요 → 다시 불러오기
export function setPlayMode(mode) {
  const T = st();
  if ((mode === 'story') === !!T.on) return;
  if (mode === 'story') {
    S.normalProf = stash();
    if (T.prof) unstash(T.prof);
    else {
      // 처음: 돈 100만 원과 아빠가 물려준 오래된 경차 한 대뿐
      const o = newOwned('sr_momo', { color: '#d9d4c8', gift: true, opts: [] });
      S.money = 1000000; S.owned = [o]; S.current = o.uid; S.career = null;
      Object.assign(T, { lic: false, blic: false, job: null, shifts: 0, pax: 0, best: 0, day: 1, started: Date.now(), log: [] });
    }
    T.on = true;
  } else {
    T.prof = stash();
    if (S.normalProf) unstash(S.normalProf);
    T.on = false;
  }
  save();
  setTimeout(() => location.reload(), 150);
}

// ---------- 이야기 단계 ----------
const career = () => (S.career && S.career.on ? S.career : null);
const ownsBus = () => (S.owned || []).some((o) => BY_ID[o.id] && BY_ID[o.id].type === 'bus');
export const STEPS = [
  { id: 'lic', icon: '🪪', t: '운전면허 따기', d: '도로주행 시험 70점 이상 (시동 · 깜빡이 · 신호 지키기)', done: (T) => T.lic, go: () => app.startMode('license', {}) },
  { id: 'blic', icon: '🚌', t: '버스(대형) 면허 따기', d: '정류장 5곳에 문 앞을 딱 맞춰 서기 · 평균 55점 이상', done: (T) => T.blic, go: () => startBusTest() },
  { id: 'job', icon: '🏢', t: '버스 회사에 들어가기', d: '일할 회사를 골라요', done: (T) => !!T.job, go: () => pickCompany() },
  { id: 'shift1', icon: '🕐', t: '첫 출근', d: '차고지 → 운행 전 점검 → 시동 → 노선 한 바퀴 → 정비 → 퇴근 정산', done: (T) => T.shifts >= 1, go: () => startShift() },
  { id: 'shift5', icon: '⭐', t: '선임 기사 되기', d: '근무 5번 (일당이 올라요)', done: (T) => T.shifts >= 5, go: () => startShift(), prog: (T) => `${Math.min(5, T.shifts)}/5` },
  { id: 'bus', icon: '🛠️', t: '내 버스 갖기', d: '모은 돈으로 🛠️ 버스 만들기 (중형 버스는 1억 원 안팎)', done: () => ownsBus(), go: () => show('busbuild'), alt: () => startShift() },
  { id: 'co', icon: '🏢', t: '내 버스 회사 세우기', d: '1억 원을 내고 회사를 세워요 (회사 통장에 넣어요)', done: () => !!career(), go: () => foundCompany() },
  { id: 'co5', icon: '🚍', t: '회사 버스 5대 · 노선 2개', d: '내 회사에서 버스를 사고 노선 면허를 받아요', done: () => { const C = career(); return !!C && C.buses.length >= 5 && C.routes.length >= 2; }, go: () => show('career'), prog: () => { const C = career(); return C ? `버스 ${C.buses.length}/5 · 노선 ${C.routes.length}/2` : ''; } },
  { id: 'king', icon: '👑', t: '운수왕', d: '버스 22대 · 평판 82 — 광주 최고의 버스회사!', done: () => { const C = career(); return !!C && C.buses.length >= 22 && C.rep >= 82; }, go: () => show('career'), prog: () => { const C = career(); return C ? `버스 ${C.buses.length}/22 · 평판 ${Math.round(C.rep)}/82` : ''; } },
];
export function curStep() { const T = st(); return STEPS.find((s) => !s.done(T)) || null; }
export const wage = () => (st().shifts >= 5 ? Math.round(WAGE * 1.5) : WAGE);

function startBusTest() {
  const R = pickRoute(); if (!R) return modal('<h3>노선을 못 찾았어요</h3><p>지도가 다 준비된 뒤 다시 눌러 주세요.</p>');
  app.startMode('stopping', { route: R.id, story: true });
}
function pickRoute(co) {
  const L = (W.routes || []).filter((r) => r.stops && r.stops.length >= 4 && !r.oneWayOnly);
  if (!L.length) return null;
  const mine = co ? L.filter((r) => app.companyName && app.companyName(r) === co) : [];
  const pool = mine.length ? mine : L;
  return pool[Math.floor(Math.random() * pool.length)];
}
function pickCompany() {
  const list = COMPANY_INFO.filter((c) => !c.region).slice(0, 8);
  modal(`<h3>🏢 어느 회사에 들어갈까요?</h3><p class="muted">면접 통과! 일할 회사를 골라요. (일당 ${won(WAGE)} · 근무 5번 뒤 선임 기사)</p>
    <div class="st-co">${list.map((c) => `<button data-co="${c.id}" style="border-color:${c.color}"><b style="color:${c.color}">${c.name}</b><small>${c.depot || ''}</small></button>`).join('')}</div>`, [{ label: '나중에' }]);
  setTimeout(() => document.querySelectorAll('.st-co [data-co]').forEach((b) => b.onclick = () => {
    const c = list.find((x) => x.id === b.dataset.co); const T = st(); T.job = c.id; T.jobName = c.name; logT(`🏢 ${c.name} 입사!`); save();
    document.querySelector('.modal-btns button')?.click();
    app.toast(`🎉 <b>${c.name}</b> 버스 기사가 되었어요! 이제 📖 <b>첫 출근</b>을 해 봐요`, 'good', 4200); renderCard();
  }), 50);
}
function startShift() {
  const T = st();
  if (!T.job) return pickCompany();
  const R = pickRoute(T.jobName); if (!R) return modal('<h3>노선을 못 찾았어요</h3>');
  T.day = (T.day || 1);
  app.startMode('bus', { route: R.id, bus: 'company', story: true, forceDepot: true });
}
async function foundCompany() {
  if (S.money < 100000000) return modal(`<h3>돈이 모자라요</h3><p>회사를 세우려면 <b>1억 원</b>이 필요해요. (지금 ${won(S.money)})</p><p>근무를 더 하거나 내 버스로 운행해서 모아요.</p>`);
  show('career');
}
function logT(m) { const T = st(); (T.log = T.log || []).unshift({ d: T.day || 1, m }); T.log = T.log.slice(0, 30); }

// ---------- 게임 사건 받기 ----------
function onEvent(k, d = {}) {
  if (!storyOn()) return;
  const T = st();
  if (k === 'license' && d.pass && !T.lic) { T.lic = true; logT('🪪 운전면허 합격'); save(); app.toast('📖 운전면허를 땄어요! 다음은 🚌 <b>버스(대형) 면허</b>예요', 'good', 4500); }
  if (k === 'busTest') {
    if (d.avg >= 55 && !T.blic) { T.blic = true; logT(`🚌 대형 면허 합격 (${Math.round(d.avg)}점)`); save(); app.toast(`📖 버스 면허 합격! (평균 ${Math.round(d.avg)}점) 이제 버스 회사에 들어가요`, 'good', 4500); }
    else if (!T.blic) app.toast(`📖 버스 면허 불합격 (평균 ${Math.round(d.avg || 0)}점) — 문 앞 표시에 딱 맞춰 서 보세요`, 'warn', 4500);
  }
  if (k === 'shiftStart') preTrip(d);
  if (k === 'shiftEnd') {
    T.shifts = (T.shifts || 0) + 1; T.pax = (T.pax || 0) + (d.board || 0); T.day = (T.day || 1) + 1;
    const w = wage(), bonus = Math.max(0, Math.round((d.sat || 80) - 60) * 50000) - (d.fines || 0) * 0;
    S.money += w + bonus; logT(`🕐 ${T.day - 1}일째 근무 · 손님 ${d.board || 0}명 · 일당 ${won(w)}${bonus ? ' + 친절 수당 ' + won(bonus) : ''}`); save();
    setTimeout(() => modal(`<h3>🏁 퇴근 정산 · ${T.day - 1}일째</h3><table class="st-pay"><tr><td>일당${T.shifts > 5 ? ' (선임 기사)' : ''}</td><td>${won(w)}</td></tr>${bonus ? `<tr><td>친절 수당</td><td>${won(bonus)}</td></tr>` : ''}<tr><td>오늘 태운 손님</td><td>${d.board || 0}명</td></tr><tr><td>모은 돈</td><td><b>${won(S.money)}</b></td></tr></table>
      <p class="muted">${T.shifts === 5 ? '⭐ 선임 기사로 승진! 내일부터 일당이 1.5배예요.' : (curStep() ? '📖 다음 할 일: ' + curStep().icon + ' ' + curStep().t : '')}</p>`), 2600);
    renderCard();
  }
}
// 운행 전 점검: 6가지를 눌러서 확인해야 시동을 걸 수 있어요
function preTrip({ P }) {
  const items = [['🛞', '타이어 공기압 · 바퀴 볼트'], ['💡', '전조등 · 깜빡이 · 브레이크등'], ['🪞', '사이드 · 실내 거울'], ['💳', '교통카드 단말기 켜기'], ['🪧', '행선지 표시판 확인'], ['🧯', '소화기 · 비상 망치']];
  const done = new Set();
  const el = document.createElement('div'); el.id = 'pretrip';
  const draw = () => {
    el.innerHTML = `<div class="pt-card"><h3>🧾 운행 전 점검</h3><p class="muted">하나씩 눌러서 확인해요 — 다 끝내야 시동을 걸 수 있어요</p>
      <div class="pt-grid">${items.map(([i, n], k) => `<button data-k="${k}" class="${done.has(k) ? 'ok' : ''}"><i>${done.has(k) ? '✅' : i}</i><span>${n}</span></button>`).join('')}</div>
      <button class="pt-go" ${done.size < items.length ? 'disabled' : ''}>${done.size < items.length ? `${done.size}/${items.length} 확인` : '✔ 점검 끝! 시동 걸고 출발 (I)'}</button></div>`;
    el.querySelectorAll('[data-k]').forEach((b) => b.onclick = () => { done.add(+b.dataset.k); try { app.audio && app.audio.tone(900 + done.size * 80, 0.08, 'square', 0.05); } catch (e) { /* 무시 */ } draw(); });
    const go = el.querySelector('.pt-go'); go.onclick = () => { if (done.size < items.length) return; el.remove(); if (P) P.preOk = true; app.toast('🔑 점검 끝! 시동(I) → 주차 브레이크 풀기(P) → D로 출발해요', 'good', 4200); };
  };
  if (P) P.preOk = false;
  draw(); document.body.appendChild(el);
}

// ---------- 첫 화면 카드 ----------
export function renderCard() {
  const box = document.getElementById('t-story'); if (!box) return;
  const on = storyOn();
  document.body.classList.toggle('story', on);
  const sw = document.getElementById('t-modesw');
  const swh = `<button data-pm="normal" class="${on ? '' : 'sel'}">🎮 일반 모드</button><button data-pm="story" class="${on ? 'sel' : ''}">📖 처음부터 끝까지</button>`;
  if (sw && sw._h !== swh) { sw._h = swh; sw.innerHTML = swh;
  sw.querySelectorAll('[data-pm]').forEach((b) => b.onclick = async () => {
    const m = b.dataset.pm; if ((m === 'story') === on) return;
    const T = st();
    const msg = m === 'story'
      ? (T.prof ? '<h3>📖 처음부터 끝까지 모드</h3><p>하던 이야기를 이어서 해요. (일반 모드의 돈 · 차 · 회사는 그대로 보관돼요)</p>' : '<h3>📖 처음부터 끝까지 모드</h3><p>돈 100만 원과 오래된 경차 한 대로 시작해요.<br>🪪 운전면허 → 🚌 버스 면허 → 🏢 회사 입사 → 🕐 매일 출근 → 🛠️ 내 버스 → 🏢 내 회사 → 👑 운수왕!</p><p class="muted">일반 모드의 돈 · 차 · 회사는 그대로 보관돼요. 게임을 다시 불러와요.</p>')
      : '<h3>🎮 일반 모드로</h3><p>이야기는 저장해 두고, 일반 모드의 돈 · 차 · 회사로 돌아가요. 게임을 다시 불러와요.</p>';
    if (await confirmBox(msg)) setPlayMode(m);
  }); }
  if (!on) { box.classList.add('hidden'); return; }
  const T = st(), cur = curStep(), k = cur ? STEPS.indexOf(cur) : STEPS.length;
  box.classList.remove('hidden');
  const html = `<div class="st-head"><b>📖 ${T.day || 1}일째</b><span>${T.jobName ? T.jobName + ' 기사' : '취업 준비생'} · 💰 ${won(S.money)}</span></div>
    <div class="st-steps">${STEPS.map((s, i) => `<i class="${i < k ? 'ok' : i === k ? 'cur' : ''}" title="${s.t}">${i < k ? '✅' : s.icon}</i>`).join('')}</div>
    ${cur ? `<div class="st-now"><b>${cur.icon} ${cur.t}</b><small>${cur.d}${cur.prog ? ' · ' + cur.prog(T) : ''}</small></div>
    <div class="st-btns"><button class="st-go">▶ 지금 하기</button>${T.job && k >= 4 ? '<button class="st-shift">🕐 출근하기</button>' : ''}</div>` : '<div class="st-now"><b>👑 운수왕 달성!</b><small>처음부터 끝까지 다 해냈어요. 계속 회사를 키워 보세요</small></div>'}`;
  if (box._h === html) return; box._h = html; box.innerHTML = html;
  const go = box.querySelector('.st-go'); if (go) go.onclick = () => { if (!app.ready) return app.toast('지도를 준비하는 중이에요…', 'info', 1500); cur.go(); };
  const sh = box.querySelector('.st-shift'); if (sh) sh.onclick = () => { if (!app.ready) return app.toast('지도를 준비하는 중이에요…', 'info', 1500); startShift(); };
}
// 버스 운전은 면허가 있어야 (이야기 모드)
export function storyGate(modeId) {
  if (!storyOn() || isAdmin()) return true; // 👑 관리자는 면허 없이도 다 돼요
  const T = st();
  if ((modeId === 'bus' || modeId === 'realbus') && !T.blic) { app.toast('📖 버스를 몰려면 먼저 🪪 운전면허와 🚌 버스(대형) 면허가 필요해요', 'warn', 3800); return false; }
  if (modeId === 'stopping' && !T.lic) { app.toast('📖 먼저 🪪 운전면허를 따요', 'warn', 3000); return false; }
  if (!T.lic && !['license', 'free'].includes(modeId)) { app.toast('📖 먼저 🪪 운전면허를 따요 (자유 운전은 연습으로 할 수 있어요)', 'warn', 3600); return false; }
  return true;
}
export function initStory(a) {
  app = a;
  addEventListener('rk-story', (e) => { try { onEvent(e.detail.k, e.detail); } catch (err) { console.warn('story', err); } });
  renderCard();
  setInterval(() => { const t = document.getElementById('s-title'); if (t && t.classList.contains('show')) renderCard(); }, 1200);
}
