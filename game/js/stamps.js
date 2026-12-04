// 🗺️ 광주 명소 도장 깨기: 명소 가까이 가면 (차로 · 걸어서) 도장 쾅! 다 모으면 특별한 차 선물
import { LANDMARKS, toXZ } from './gwangju.js';
import { S, save, newOwned } from './state.js';

// [명소 이름(지도 자료와 같게), 도장 그림, 짧은 소개, 반경(m)]
const PICK = [
  ['5·18민주광장', '🕊️', '1980년 5월, 민주주의를 지킨 시민들이 모였던 광장', 110],
  ['국립아시아문화전당', '🏛️', '옛 전남도청 자리에 세운 아시아 문화 공간', 140],
  ['광주역', '🚉', '광주의 옛 기차 관문', 120],
  ['광주송정역', '🚄', 'KTX가 서는 광주의 새 기차역', 140],
  ['광주월드컵경기장', '⚽', '2002 월드컵 때 경기가 열린 축구장', 200],
  ['전남대학교', '🎓', '용봉동의 넓은 대학 캠퍼스', 260],
  ['조선대학교', '🏰', '하얀 본관이 멋진 산 아래 대학', 260],
  ['국립광주박물관', '🏺', '옛날 배와 도자기를 볼 수 있는 박물관', 180],
  ['중외공원 · 광주비엔날레', '🎨', '미술 축제 비엔날레가 열리는 공원', 260],
  ['양림동 펭귄마을', '🐧', '골목마다 재미있는 작품이 있는 마을', 140],
  ['사직공원', '🌳', '전망대에서 광주 시내가 보이는 공원', 180],
  ['증심사', '🛕', '무등산 자락의 오래된 절', 220],
  ['무등산 서석대', '⛰️', '광주를 지켜 주는 산 — 꼭대기 바위 기둥', 600],
  ['광주호 호수생태원', '🦆', '물새와 습지를 볼 수 있는 호수 공원', 300],
  ['수완호수공원', '⛲', '음악 분수가 있는 동네 호수 공원', 200],
  ['대인시장', '🏮', '밤에는 야시장이 열리는 전통시장', 120],
  ['5·18기념공원', '🕯️', '오월 정신을 기리는 기념공원', 200],
  ['김대중컨벤션센터', '🏢', '큰 박람회가 열리는 전시장', 180],
  ['광주공항', '✈️', '비행기가 뜨고 내리는 공항', 400],
  ['1913송정역시장', '🍢', '100년 넘은 시장, 맛있는 간식 골목', 120],
];
export const STAMPS = PICK.map(([name, icon, desc, r], i) => {
  const L = LANDMARKS.find((l) => l.name === name);
  if (!L) return null;
  const p = toXZ(L.at[0], L.at[1]);
  return { id: 'st' + i, name, icon, desc, r, x: p.x, z: p.z };
}).filter(Boolean);

export const STAMP_REWARD = 300000; // 도장 하나 300만원
export const GIFT_ID = 'vt_road'; // 다 모으면: 볼타 스카이로드 (금색 도장 에디션)

const book = () => S.stamps || (S.stamps = {});
export const stampCount = () => STAMPS.filter((s) => book()[s.id]).length;

let tickT = 0;
// 매 프레임: 가까이 왔는지 (0.4초마다 확인)
export function stampTick(dt, x, z, ctx) {
  tickT -= dt; if (tickT > 0) return; tickT = 0.4;
  const B = book();
  for (const s of STAMPS) {
    if (B[s.id]) continue;
    if (Math.hypot(x - s.x, z - s.z) > s.r) continue;
    B[s.id] = Date.now();
    const n = stampCount();
    ctx.addMoney(STAMP_REWARD, `${s.icon} 명소 도장: ${s.name}`);
    ctx.audio.coin && ctx.audio.coin();
    ctx.stampFx && ctx.stampFx(s, n, STAMPS.length);
    if (n >= STAMPS.length && !S.stampGift) giveGift(ctx);
    save();
    break;
  }
}
function giveGift(ctx) {
  S.stampGift = Date.now();
  S.owned.push(newOwned(GIFT_ID, { color: '#d4af37', gift: '명소 도장 완성' }));
  ctx.toast('🏆 광주 명소 도장을 다 모았어요! 선물로 <b>금색 볼타 스카이로드</b>가 차고에 들어왔어요!', 'good', 8000);
  ctx.audio.fanfare ? ctx.audio.fanfare() : ctx.audio.coin && ctx.audio.coin();
}

// 도장 책 화면
export function renderStampBook(box, { onGo } = {}) {
  const B = book(), n = stampCount();
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  box.innerHTML = `<div class="stamp-top"><b>${n} / ${STAMPS.length}</b> 모음 <i style="--p:${Math.round((n / STAMPS.length) * 100)}%"></i>
      <small>명소 가까이 가면 도장이 찍혀요 (차로도, 걸어서도) · 하나에 300만원 · <b>다 모으면 금색 볼타 스카이로드 선물!</b>${S.stampGift ? ' — 🏆 받았어요' : ''}</small></div>
    <div class="stamp-grid">${STAMPS.map((s) => {
      const got = B[s.id];
      return `<div class="stamp ${got ? 'got' : ''}"><div class="seal">${got ? s.icon : '?'}</div><b>${esc(s.name)}</b><small>${got ? esc(s.desc) + '<br><em>' + new Date(got).toLocaleDateString('ko-KR') + ' 찍음</em>' : '아직 안 가 봤어요'}</small>${got ? '' : `<button data-go="${s.id}" class="sm">🧭 안내</button>`}</div>`;
    }).join('')}</div>`;
  box.querySelectorAll('[data-go]').forEach((b) => b.onclick = () => { const s = STAMPS.find((q) => q.id === b.dataset.go); if (s && onGo) onGo(s); });
}
