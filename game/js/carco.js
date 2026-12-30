// 🏭 내 자동차 회사: 회사를 세우고 차를 설계해 출시하면 상점 · 길 위에 내 차가 나오고, 팔린 만큼 돈을 벌어요
import { S, save } from './state.js';
import { customCarSpec, setCustomBrand } from './data.js';
import { BRAND_W } from './traffic.js';
import { won } from './util.js';

// 목록(상점 · 길 위 차)에 내 회사 차 반영 — 시작할 때 · 차를 만들거나 고칠 때
export function carcoSync() {
  const co = S.carco;
  setCustomBrand(co);
  if (co && co.models && co.models.length) BRAND_W.myco = Math.min(45, 10 + Math.sqrt(co.sold || 0) * 1.5); else delete BRAND_W.myco;
}
// 인기 (값이 알맞을수록 · 지금까지 많이 팔았을수록 잘 팔림): 한 시간에 팔리는 대수
export function carcoRate(m) {
  const co = S.carco, q = customCarSpec(m), fame = 1 + Math.log10(1 + ((co && co.sold) || 0)) * 0.35;
  return 0.9 * Math.max(0.05, Math.min(4, Math.pow(q.fair / Math.max(1e6, m.price), 2.2))) * fame * (q.appeal || 1);
}
export const carcoProfit = (m) => { const q = customCarSpec(m); return Math.round(m.price * 0.1 * Math.max(0.2, Math.min(2.2, m.price / q.fair)) / 10000) * 10000; };
let lastH = null;
export function carcoTick(hour, toast) {
  const co = S.carco; if (!co || !co.models || !co.models.length) return;
  if (lastH == null) { lastH = hour; return; }
  let dh = hour - lastH; if (dh < 0) dh += 24;
  if (dh < 0.5) return; // 게임 시간 30분마다 계산
  lastH = hour; if (dh > 6) dh = 6;
  let n = 0, inc = 0;
  for (const m of co.models) {
    const e = dh * carcoRate(m), k = Math.floor(e) + (Math.random() < e % 1 ? 1 : 0);
    if (k) { m.sold = (m.sold || 0) + k; n += k; inc += k * carcoProfit(m); }
  }
  if (!n) return;
  co.sold = (co.sold || 0) + n; co.income = (co.income || 0) + inc; co.pendN = (co.pendN || 0) + n; co.pend = (co.pend || 0) + inc; S.money += inc;
  BRAND_W.myco = Math.min(45, 10 + Math.sqrt(co.sold) * 1.5);
  if (co.pendN >= 20 && toast) { toast(`🏭 <b>${co.name}</b>: 차 ${co.pendN}대가 팔렸어요 <b>+${won(co.pend)}</b>`, 'good', 3200); co.pendN = 0; co.pend = 0; save(); }
}
