// 🏆 오늘의 도전: 날마다 바뀌는 버스 운행 목표 3개 (하나에 300만 원 · 셋 다 하면 1,000만 원 더)
import { S, save } from './state.js';
import { modal } from './ui.js';
import { won } from './util.js';

const POOL = [
  { id: 'runs', t: (n) => `버스 운행 ${n}번 끝내기`, n: [1, 2], icon: '🚌' },
  { id: 'pax', t: (n) => `손님 ${n}명 태우기`, n: [20, 35, 50], icon: '🧑‍🤝‍🧑' },
  { id: 'clean', t: () => '벌금 없이 운행 끝내기', n: [1], icon: '😇' },
  { id: 'prec', t: () => '정류장 정차 평균 75점 넘기기', n: [1], icon: '🎯' },
  { id: 'exp', t: () => '⏩ 급행 노선 운행하기', n: [1], icon: '⏩' },
  { id: 'night', t: () => '밤(저녁 8시~새벽 5시)에 운행하기', n: [1], icon: '🌙' },
  { id: 'wet', t: () => '비나 눈 올 때 운행하기', n: [1], icon: '🌧️' },
  { id: 'fresh', t: () => '처음 타 보는 노선 운행하기', n: [1], icon: '🆕' },
];
const REWARD = 3000000, ALL = 10000000;
let app = null;
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
function seedRand(str) { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; }
export function daily() {
  const d = today();
  if (!S.daily || S.daily.date !== d) {
    const r = seedRand('bitgoeul' + d), pool = [...POOL], goals = [];
    while (goals.length < 3) { const g = pool.splice(Math.floor(r() * pool.length), 1)[0]; goals.push({ id: g.id, n: g.n[Math.floor(r() * g.n.length)], got: 0, done: false }); }
    S.daily = { date: d, goals, all: false };
  }
  return S.daily;
}
const def = (id) => POOL.find((p) => p.id === id);
export const dailyCount = () => daily().goals.filter((g) => g.done).length;
function onRun(d) {
  const D = daily(), env = app && app.env ? app.env() : null, h = env ? env.hour : 12, wx = env ? env.weather : 'clear';
  S.ridden = S.ridden || {};
  const fresh = d.rid && !S.ridden[d.rid]; if (d.rid) S.ridden[d.rid] = (S.ridden[d.rid] || 0) + 1;
  for (const g of D.goals) {
    if (g.done) continue;
    const add = { runs: 1, pax: d.board || 0, clean: d.fines ? 0 : 1, prec: d.avg >= 75 ? 1 : 0, exp: d.express ? 1 : 0, night: h >= 20 || h < 5 ? 1 : 0, wet: ['medium', 'storm', 'snow'].includes(wx) ? 1 : 0, fresh: fresh ? 1 : 0 }[g.id] || 0;
    g.got = Math.min(g.n, g.got + add);
    if (g.got >= g.n) { g.done = true; S.money += REWARD; app.toast(`🏆 오늘의 도전 성공! <b>${def(g.id).t(g.n)}</b> +${won(REWARD)}`, 'good', 4200); }
  }
  if (!D.all && D.goals.every((g) => g.done)) { D.all = true; S.money += ALL; setTimeout(() => app.toast(`🎉 오늘의 도전 3개를 다 했어요! 보너스 +${won(ALL)}`, 'good', 5000), 1800); }
  save();
}
export function openDaily() {
  const D = daily();
  modal(`<h3>🏆 오늘의 도전</h3><p class="muted">날마다 바뀌어요 · 하나에 ${won(REWARD)} · 셋 다 하면 ${won(ALL)} 더</p>
    <div class="dl-list">${D.goals.map((g) => { const p = def(g.id); return `<div class="dl-g ${g.done ? 'ok' : ''}"><i>${g.done ? '✅' : p.icon}</i><div><b>${p.t(g.n)}</b><div class="dl-bar"><span style="width:${Math.round(g.got / g.n * 100)}%"></span></div><small>${g.got} / ${g.n}</small></div></div>`; }).join('')}</div>
    ${D.all ? '<p>🎉 오늘 도전 완료! 내일 새 도전이 나와요.</p>' : ''}`);
}
// 🏁 노선별 내 최고 기록
export function bestTime(key, sec) {
  S.best = S.best || {}; const old = S.best[key];
  const better = !old || sec < old; if (better) S.best[key] = Math.round(sec);
  return { old, better };
}
export function initDaily(a) {
  app = a;
  addEventListener('rk-run', (e) => { try { onRun(e.detail || {}); } catch (err) { console.warn('daily', err); } });
  const b = document.getElementById('t-daily');
  const upd = () => { if (b) b.innerHTML = `🏆 오늘의 도전 <b>${dailyCount()}/3</b>`; };
  if (b) b.onclick = openDaily;
  upd(); setInterval(upd, 2000);
}
