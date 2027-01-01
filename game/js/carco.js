// 🏭 내 자동차 회사: 회사를 세우고 차 · 버스를 설계해 출시하면 상점 · 길 위에 내 차가 나오고, 팔린 만큼 돈을 벌어요
// 판매는 실제 시장처럼: 차급마다 찾는 사람 수가 다르고, 값 · 상품성 · 별점 · 신차 효과 · 광고 · 대리점 수 · 요일과 시간에 따라 달라져요
import { S, save } from './state.js';
import { customCarSpec, setCustomBrand, CUSTOM_BODIES } from './data.js';
import { BRAND_W } from './traffic.js';
import { won } from './util.js';

// 목록(상점 · 길 위 차)에 내 회사 차 반영 — 시작할 때 · 차를 만들거나 고칠 때
export function carcoSync() {
  const co = S.carco;
  setCustomBrand(co);
  if (co && co.models && co.models.length) BRAND_W.myco = Math.min(45, 10 + Math.sqrt(co.sold || 0) * 0.6); else delete BRAND_W.myco;
}
// 차급마다 한 시간에 찾는 사람 (대리점 1곳 · 알맞은 값 · 보통 상품성일 때). 우리나라처럼 SUV · 세단이 가장 많이 나가고, 버스는 버스회사가 가끔 여러 대씩 사 가요
const SEG = { hatch: 7, boxy: 6, sedan: 9, sedan_l: 4, coupe: 2.2, roadster: 1.4, suv: 12, suv_l: 6, mpv: 5, pickup: 3, bus_city: 0.9, bus_high: 0.8, bus_mid: 0.7, bus_coach: 0.6, bus_dd: 0.25 };
const TREND = [['suv', 'SUV'], ['sedan', '세단'], ['hatch', '해치백'], ['mpv', '미니밴'], ['suv_l', '큰 SUV'], ['boxy', '박스카'], ['pickup', '픽업트럭'], ['coupe', '스포츠 쿠페'], ['bus_city', '시내버스'], ['sedan_l', '큰 세단']];
// 요즘 인기 차급: 사흘마다 바뀌어요 (그 차급은 1.5배)
export const carcoTrend = (t = Date.now()) => TREND[Math.floor(t / (3 * 864e5)) % TREND.length];
export const SHOPS = [[1, 0], [1.6, 2e8], [2.4, 6e8], [3.4, 15e8], [4.6, 35e8], [6, 80e8]]; // 대리점 단계: [판매 배수, 늘리는 값]
export const SHOP_N = [3, 12, 40, 110, 260, 600];
export const ADS = { web: { ko: '📱 온라인 광고', cost: 5e7, k: 1.4, h: 1 }, tv: { ko: '📺 TV 광고', cost: 3e8, k: 2, h: 2 }, star: { ko: '🌟 인기 스타 모델 광고', cost: 12e8, k: 3, h: 3 } };
const timeK = (d = new Date()) => { const h = d.getHours() + d.getMinutes() / 60, wk = d.getDay() === 0 || d.getDay() === 6; return (h < 7 ? 0.35 : h < 10 ? 0.8 : h < 20 ? 1.2 : h < 23 ? 0.8 : 0.45) * (wk ? 1.3 : 1); }; // 낮 · 주말에 전시장이 붐벼요
// 별점 (1~5): 값에 비해 좋은지 + 상품성 + 힘 · 안전. 사람들이 이걸 보고 사요
export function carcoStars(m) {
  const q = customCarSpec(m), v = q.fair / Math.max(1e6, m.price);
  return Math.max(1, Math.min(5, +(3.1 + (v - 1) * 2.4 + (q.appeal - 1) * 2.2 + (q.isBus ? 0 : q.acc < 5 ? 0.25 : q.acc > 13 ? -0.3 : 0)).toFixed(1)));
}
const ageK = (m, now) => { const h = (now - (m.t0 || now)) / 36e5; return h < 3 ? 1.8 : h < 24 ? 1.8 - (h - 3) / 21 * 0.8 : Math.max(0.75, 1 - (h - 24) / (24 * 14) * 0.25); }; // 신차 효과: 출시 3시간은 1.8배 → 하루 뒤 보통 → 2주 뒤 0.75배 (고쳐서 다시 내면 새로 시작)
// 지금 한 시간에 팔리는 대수
export function carcoRate(m, now = Date.now()) {
  const co = S.carco || {}, q = customCarSpec(m), fame = 1 + Math.log10(1 + (co.sold || 0)) * 0.22, st = carcoStars(m);
  const price = Math.max(0.03, Math.min(5, Math.pow(q.fair / Math.max(1e6, m.price), 2.4)));
  const ad = co.ad && co.ad.until > now ? co.ad.k : 1, shop = (SHOPS[co.shop || 0] || SHOPS[0])[0], tr = carcoTrend(now)[0] === m.body ? 1.5 : 1;
  return (SEG[m.body] || 5) * price * (q.appeal || 1) * (0.55 + st * 0.15) * fame * ageK(m, now) * ad * shop * tr * timeK(new Date(now));
}
// 한 대 팔면 남는 돈: 값 − 만드는 값(알맞은 값의 82%). 너무 싸게 팔아도 값의 2%는 남아요
export const carcoProfit = (m) => { const q = customCarSpec(m); return Math.round(Math.max(m.price * 0.02, m.price - q.fair * (q.isBus ? 0.88 : 0.82)) / 10000) * 10000; };

// 💬 손님 후기: 차의 특징을 보고 재미있게 한마디
const WHO = ['30대 직장인', '40대 아빠', '초등학생 아들', '할머니', '대학생', '택시 기사님', '신혼부부', '캠핑 좋아하는 삼촌', '운전 연수 중인 이모', '자동차 유튜버', '옆집 아저씨', '유치원 선생님'];
const BUSWHO = ['20년 차 버스 기사님', '버스회사 사장님', '정비사 아저씨', '매일 타는 학생', '시장 가는 할머니', '첫 출근한 기사님'];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function carcoReview(m) {
  const q = customCarSpec(m), v = q.fair / Math.max(1e6, m.price), st = carcoStars(m), L = [], has = (id) => (m.opts || []).includes(id);
  if (q.isBus) {
    if (q.isE) L.push('전기라서 너무 조용해요. 손님들이 엔진 소리 대신 제 콧노래를 듣고 있어요.', '충전하는 동안 커피 한 잔! 기름 냄새가 안 나서 좋아요.');
    if (q.fuel === 'cng') L.push('"부우웅" 하는 가스 엔진 소리, 이게 시내버스죠!');
    if (q.fuel === 'diesel') L.push('언덕에서도 힘이 남아요. 만차로 무등산도 올라가겠어요.');
    if (m.body === 'bus_dd') L.push('2층 맨 앞자리는 놀이기구예요. 애들이 내릴 생각을 안 해요.');
    if (m.body === 'bus_coach') L.push('서울까지 자다가 눈 뜨니 도착! 의자가 침대 같아요.');
    if (m.body === 'bus_mid') L.push('골목길도 쏙쏙. 마을버스는 작아야 제맛이죠.');
    if (m.body === 'bus_city') L.push('저상이라 유모차도 휠체어도 그냥 타요. 할머니가 제일 좋아하세요.');
    if (q.hp > q.lo * 1.7) L.push('출발이 너무 빨라서 손님들이 손잡이를 꼭 잡아요. 살살 밟을게요!');
    if (v < 0.85) L.push('좋긴 한데 값이… 버스 한 대 값으로 두 대 사겠어요.');
    if (v > 1.15) L.push('이 값에 이 버스? 열 대 더 주문할게요!');
    L.push('운전석 시야가 넓어서 정류장 대기가 쉬워요.', '뒷문 열리는 소리가 경쾌해요. 삐— 덜컹!');
    return { who: pick(BUSWHO), text: pick(L), st };
  }
  if (q.acc < 4) L.push(`0→100이 ${q.acc}초라니! 장 보러 가다가 이륙할 뻔했어요.`, '신호 바뀌자마자 제가 제일 먼저 사라졌대요.');
  if (q.acc > 13) L.push('느긋해요. 옆에서 자전거가 인사하고 지나갔어요.', '천천히 가니까 풍경이 잘 보여서 좋아요. 정말이에요.');
  if (q.vmax >= 300) L.push(`최고 ${q.vmax}km/h… 쓸 데는 없지만 자랑은 매일 해요.`);
  if (q.isE && q.range >= 500) L.push(`한 번 충전에 ${q.range}km! 광주에서 서울 찍고 돌아와도 남아요.`);
  if (q.isE && q.range < 350) L.push('충전소 위치를 다 외우게 됐어요. 덕분에 길을 잘 알아요.');
  if (q.isE) L.push('너무 조용해서 시동 켠 줄 모르고 또 눌렀어요.');
  if (!q.isE && q.eco >= 18) L.push(`연비 ${q.eco}km/L! 주유소 사장님이 저를 잊으셨어요.`);
  if (!q.isE && q.eco < 8) L.push('주유소 사장님이랑 친구가 됐어요. 매일 만나거든요.');
  if (['v8', 'v10', 'v12', 'w16'].includes(m.eng) && !q.isE) L.push('시동만 걸어도 동네 강아지들이 합창해요. 부르릉!', '엔진 소리 들으려고 창문 열고 터널만 찾아다녀요.');
  if (m.eng === 'rot' && !q.isE) L.push('브랍브랍! 로터리 소리에 지나가던 형들이 엄지를 들어요.');
  if (m.eng === 'i3' && !q.isE) L.push('통통통 귀여운 소리가 나요. 작지만 씩씩해요.');
  if (m.eng === 'h4' && !q.isE) L.push('두두두두 하는 소리가 매력이에요. 멀리서도 제 차인 줄 알아요.');
  if ((m.exhaust === 'race' || m.exhaust === 'sport') && !q.isE) L.push('배기음이 커서 아침에 나갈 땐 옆집 눈치를 봐요. 그래도 좋아요!', '발 떼면 "타닥!" 팝콘 튀는 소리가 나요. 영화관 같아요.');
  if (m.exhaust === 'quiet' && !q.isE) L.push('조용해서 아기가 뒷자리에서 쿨쿨 자요.');
  if (m.aspir === 'turbo' || m.aspir === 'tt') L.push('밟으면 "휘이잉" 하고 등이 시트에 붙어요.');
  if (m.aspir === 'sc') L.push('슈퍼차저 "위이잉" 소리가 중독돼요.');
  if (has('mass')) L.push('마사지 시트 때문에 도착해도 안 내려요.');
  if (has('fridge')) L.push('냉장고에 아이스크림 넣어 두고 다녀요. 차가 편의점이에요.');
  if (has('pano') || has('sun')) L.push('지붕으로 별이 보여요. 아이들이 우주선이래요.');
  if (has('park')) L.push('주차를 차가 해 줘요. 저는 박수만 쳤어요.');
  if (has('audio')) L.push('오디오가 좋아서 노래방 안 가도 돼요.');
  if (m.adas === 'l3' || m.adas === 'l2p') L.push('고속도로에서 차가 알아서 가요. 저는 김밥 담당이에요.');
  if (m.adas === 'l0') L.push('경고음이 하나도 없어요. 조용하긴 한데 좀 무서워요.');
  if (m.warranty === 'y10') L.push('보증이 10년! 우리 아이가 중학생 될 때까지네요.');
  if (m.screen === 'sfull' || m.screen === 'sdual' || m.screen === 's17') L.push('화면이 커서 내비가 영화관 같아요.');
  if (m.screen === 's0') L.push('화면이 없어요! 라디오 사연 듣는 재미를 알게 됐어요.');
  if (m.seat === 'lounge') L.push('뒷자리에 누우면 집에 가기 싫어져요.');
  if (m.seat === 'bucket') L.push('버킷 시트에 앉으면 마트 가는 길도 서킷 같아요.');
  if (m.body === 'pickup') L.push('이사할 때 친구들이 저만 찾아요.');
  if (m.body === 'mpv') L.push('할머니 할아버지까지 온 가족이 다 타요. 소풍 버스예요.');
  if (m.body === 'roadster') L.push('지붕 열고 달리면 머리는 엉망, 기분은 최고!');
  if (m.body === 'boxy') L.push('네모나서 귀여워요. 우산 쓰고도 탈 수 있어요.');
  if (m.body === 'suv' || m.body === 'suv_l') L.push('캠핑 짐이 다 들어가요. 텐트, 의자, 강아지까지!');
  if (v < 0.8) L.push('차는 좋은데 값을 보고 다시 지갑을 닫았어요.', '조금만 싸면 바로 살 텐데요…');
  else if (v > 1.2) L.push('이 값에 이 차라니, 계산 잘못하신 거 아니죠?', '싸고 좋아서 친구한테도 사라고 했어요.');
  if (st >= 4.5) L.push('별 다섯 개! 다음 차도 여기서 살 거예요.');
  if (st <= 2.2) L.push('음… 다음 모델을 기다려 볼게요.');
  L.push('색이 예뻐서 주차장에서 바로 찾아요.', '시승하고 그날 바로 계약했어요.');
  return { who: pick(WHO), text: pick(L), st };
}
export const starStr = (s) => '★'.repeat(Math.round(s)) + '☆'.repeat(5 - Math.round(s));

// 대리점 늘리기 · 광고
export function carcoGrow() { const co = S.carco, n = (co.shop || 0) + 1; if (!co || !SHOPS[n]) return '이미 전국에 대리점이 가득해요'; if (S.money < SHOPS[n][1]) return `돈이 모자라요 (${won(SHOPS[n][1])} 필요)`; S.money -= SHOPS[n][1]; co.shop = n; save(); return null; }
export function carcoAd(k) { const co = S.carco, a = ADS[k]; if (!co || !a) return '?'; if (co.ad && co.ad.until > Date.now()) return '지금 광고가 나가는 중이에요'; if (S.money < a.cost) return `돈이 모자라요 (${won(a.cost)} 필요)`; S.money -= a.cost; co.ad = { k: a.k, until: Date.now() + a.h * 36e5, name: a.ko }; save(); return null; }

// 판매 계산: 실제 시간으로 20초마다 (게임을 꺼 둔 동안은 절반 속도로, 12시간까지)
let lastT = 0, lastToast = 0;
function sell(co, hours, k = 1) {
  let n = 0, inc = 0, best = null; const now = Date.now();
  for (const m of co.models) {
    if (!m.t0) m.t0 = now - 36 * 36e5; // 예전에 만든 차: 신차 효과는 지난 걸로
    const e = hours * carcoRate(m, now) * k + (m.frac || 0), q = Math.floor(e); m.frac = e - q;
    if (q) { m.sold = (m.sold || 0) + q; n += q; inc += q * carcoProfit(m); if (!best || q > best[1]) best = [m, q]; }
  }
  if (n) { co.sold = (co.sold || 0) + n; co.income = (co.income || 0) + inc; S.money += inc; BRAND_W.myco = Math.min(45, 10 + Math.sqrt(co.sold) * 0.6); }
  return { n, inc, best };
}
export function carcoTick(hour, toast) {
  const co = S.carco; if (!co || !co.models || !co.models.length) return;
  const now = Date.now();
  if (!lastT) { // 게임을 켰을 때: 꺼 둔 동안 팔린 차
    lastT = now; lastToast = now;
    const away = Math.min(12, (now - (co.last || now)) / 36e5);
    if (away > 0.05) { const r = sell(co, away, 0.5); if (r.n && toast) setTimeout(() => toast(`🏭 <b>${esc(co.name)}</b>: 자리를 비운 동안 차 <b>${r.n.toLocaleString()}</b>대가 팔렸어요 <b>+${won(r.inc)}</b>`, 'good', 5000), 2500); }
    co.last = now; save(); return;
  }
  const dt = (now - lastT) / 36e5; if (dt < 20 / 3600) return;
  lastT = now; const r = sell(co, Math.min(dt, 0.25)); co.last = now;
  co.pendN = (co.pendN || 0) + r.n; co.pend = (co.pend || 0) + r.inc; if (r.best) co.pendBest = r.best[0].id;
  if (co.pendN > 0 && now - lastToast > 90e3 && toast) { // 1분 30초마다 소식 + 손님 후기 한마디
    lastToast = now; const m = co.models.find((x) => x.id === co.pendBest) || co.models[0], rv = carcoReview(m);
    (m.rv = m.rv || []).unshift(rv); m.rv.length = Math.min(m.rv.length, 4);
    toast(`🏭 <b>${esc(co.name)}</b>: 차 ${co.pendN.toLocaleString()}대 판매 <b>+${won(co.pend)}</b><br><small>💬 ${esc(m.name)} · ${rv.who}: "${rv.text}" ${starStr(rv.st)}</small>`, 'good', 5200);
    co.pendN = 0; co.pend = 0; save();
  }
}
