// 🖥 버스 태블릿에 띄울 수 있는 화면들 — 왼쪽 · 오른쪽 칸 어디에나 그 칸 크기에 맞춰 그려요
// paint(kind, g, x, y, w, h, d): kind 'stops' 정류장 목록 · 'drive' 자율주행 상태 · 'car' 차 상태 · 'clock' 시계 날씨 · 'around' 주변 보기
import { lanePos } from './world.js';

const F = '"Noto Sans KR", sans-serif';
const T = (t) => (globalThis.HP_I18N ? globalThis.HP_I18N.tr(t) : t);
// 고를 수 있는 화면 (id, 이름, 그림, 왼쪽에 됨, 오른쪽에 됨, 전체에 됨)
export const VIEWS = [
  ['nav', '내비 지도', '🗺️', 1, 0, 1], ['around', '주변 보기', '🛰️', 1, 0, 1], ['disp', '배차', '🚌', 0, 1, 0], ['stops', '정류장 목록', '🚏', 1, 1, 0], ['drive', '자율주행', '🤖', 1, 1, 0],
  ['car', '차 상태', '⚙️', 1, 1, 0], ['clock', '시계 · 날씨', '🕒', 1, 1, 0], ['rear', '뒤 카메라', '📹', 1, 1, 1], ['top', '위에서 보기', '🔲', 1, 1, 0],
];
export const PRESETS = [
  ['base', '기본', { l: 'nav', r: 'disp' }], ['map', '큰 지도', { full: 'nav' }], ['stop', '정류장', { l: 'nav', r: 'stops' }],
  ['auto', '자율주행', { l: 'around', r: 'drive' }], ['cam', '카메라', { l: 'rear', r: 'top' }], ['calm', '간단히', { l: 'nav', r: 'clock' }],
];
export const layOf = (o) => { o = o || {}; const ok = (k, c) => VIEWS.some((v) => v[0] === k && v[c]); return ok(o.full, 5) ? { full: o.full, l: o.full, r: '' } : { full: '', l: ok(o.l, 3) ? o.l : 'nav', r: ok(o.r, 4) ? o.r : 'disp' }; };
export const isCam = (k) => k === 'rear' || k === 'top';

const rr = (g, x, y, w, h, r) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); };
const txt = (g, t, x, y, s, col, al = 'left', wt = 800) => { g.textAlign = al; g.textBaseline = 'alphabetic'; g.fillStyle = col; g.font = `${wt} ${s}px ${F}`; g.fillText(t, x, y); return g.measureText(t).width; };
const cut = (g, t, max, s, wt = 800) => { g.font = `${wt} ${s}px ${F}`; if (g.measureText(t).width <= max) return t; while (t.length > 2 && g.measureText(t + '…').width > max) t = t.slice(0, -1); return t + '…'; };
// 🎨 태블릿 화면 색: [이름, 위, 가운데, 아래, 빛, 강조, (밝은 화면이면) { fg 글씨, dim 흐린 글씨, soft 덜 흐린 글씨, nav 내비 띠 [보통 위, 아래, 곧 위, 아래] }]
//   앞의 다섯은 밝고 귀여운 화면 (기본: 복숭아), 뒤는 예전 어두운 화면
export const SKINS = {
  cute: ['복숭아', '#fff4e8', '#ffe8ef', '#ffdbe9', '255,150,180', '#ff6f9c', { fg: '#59394a', dim: '#b08f9f', soft: '#86626f', nav: ['#ff93b3', '#ff6c95', '#3fd39f', '#1fb886'] }],
  mint: ['민트', '#effff7', '#dcf8ee', '#cdf0ea', '90,210,170', '#12b886', { fg: '#27483f', dim: '#7fa99c', soft: '#4f7a6d', nav: ['#3fd6a6', '#16b889', '#ffa94d', '#ff8a1f'] }],
  sky: ['하늘', '#eef8ff', '#deeeff', '#d4e4ff', '120,180,255', '#3d8bff', { fg: '#2c3f5e', dim: '#8aa0bf', soft: '#566d92', nav: ['#62a8ff', '#3d83f5', '#3fd39f', '#1fb886'] }],
  lilac: ['라벤더', '#f7f0ff', '#ecdfff', '#e2d5ff', '180,150,255', '#8b62f2', { fg: '#42346b', dim: '#9d8fc4', soft: '#6a5b99', nav: ['#a583ff', '#8460ee', '#3fd39f', '#1fb886'] }],
  lemon: ['레몬', '#fffce6', '#fff5cc', '#ffeab0', '255,200,90', '#f08c00', { fg: '#57431c', dim: '#b39a66', soft: '#806a3a', nav: ['#ffb84d', '#f59312', '#3fd39f', '#1fb886'] }],
  navy: ['남색', '#0d1b2a', '#081320', '#050b13', '70,150,220', '#ffdb5c'], black: ['검정', '#16181c', '#0c0d10', '#050506', '160,170,185', '#ffffff'], blue: ['파랑', '#123a86', '#0b2459', '#061433', '110,180,255', '#8fe3ff'],
  teal: ['청록', '#0d3f42', '#072a2d', '#03171a', '80,230,210', '#7dffe0'], forest: ['초록', '#14402a', '#0b2a1b', '#05160e', '130,235,140', '#d8ff8a'], purple: ['보라', '#33215c', '#20133f', '#0f0821', '190,130,255', '#f0c2ff'],
  wine: ['와인', '#5a1d2c', '#39111c', '#1b070d', '255,130,140', '#ffc9a8'], gold: ['골드', '#40321a', '#291f0f', '#130e06', '255,200,110', '#ffd98a'],
};
// 지금 색에서 뽑은 물감통: 밝은 화면 · 어두운 화면 어디서나 같은 이름으로 써요
const mkTH = (Q) => { const L = Q[6]; return L
  ? { light: true, fg: L.fg, dim: L.dim, soft: L.soft, acc: Q[5], card0: '#ffffff', card1: '#fffafc', line: null, shadow: `rgba(${Q[4]},.30)`, track: `rgba(${Q[4]},.26)`, hi: `rgba(${Q[4]},.22)`, good: '#27c184', warn: '#ff9a26', bad: '#ff5d6c', info: '#4c9cff', depot: '#6f8cff', none: '#c3b3bb', onAcc: '#ffffff', nav: L.nav, pill: 'rgba(255,255,255,.94)', pillFg: L.fg, glass: '#eaf6ff' }
  : { light: false, fg: '#ffffff', dim: '#a9bdcd', soft: '#cfdde8', acc: Q[5], card0: 'rgba(255,255,255,.10)', card1: 'rgba(255,255,255,.04)', line: 'rgba(255,255,255,.12)', shadow: null, track: 'rgba(255,255,255,.14)', hi: 'rgba(255,219,92,.14)', good: '#43e58c', warn: '#ffc14d', bad: '#ff7a66', info: '#9fd4ff', depot: '#8db4ff', none: '#6d8294', onAcc: '#0b1724', nav: ['#2f78ff', '#1a4fd0', '#1fae5e', '#0f8745'], pill: 'rgba(12,24,40,.88)', pillFg: '#eaf3fa', glass: '#dff1ff' }; };
const DEF = 'cute'; let SK = SKINS[DEF], skId = DEF, TH = mkTH(SK); export const skin = () => SK; export const theme = () => TH;
export function setSkin(k) { k = SKINS[k] ? k : DEF; if (k === skId) return false; skId = k; SK = SKINS[k]; TH = mkTH(SK); return true; }
// 바탕: 밝은 화면엔 물방울 · 반짝이 · 하트를 은은하게 뿌려요 (자리는 늘 같아요)
const DOTS = [[0.08, 0.14, 26], [0.9, 0.08, 34], [0.72, 0.3, 14], [0.16, 0.5, 18], [0.94, 0.56, 22], [0.5, 0.07, 12], [0.34, 0.86, 30], [0.84, 0.9, 16], [0.05, 0.9, 12], [0.6, 0.62, 10]];
const spark = (g, x, y, r) => { g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, q = i % 2 ? r * 0.36 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fill(); };
const heart = (g, x, y, r) => { g.beginPath(); g.moveTo(x, y + r * 0.9); g.bezierCurveTo(x - r * 1.5, y - r * 0.1, x - r * 0.7, y - r * 1.1, x, y - r * 0.35); g.bezierCurveTo(x + r * 0.7, y - r * 1.1, x + r * 1.5, y - r * 0.1, x, y + r * 0.9); g.fill(); };
export function deco(g, x, y, w, h) {
  if (!TH.light) return; g.save(); g.fillStyle = 'rgba(255,255,255,.55)'; for (const [u, v, r] of DOTS) { g.beginPath(); g.arc(x + w * u, y + h * v, r, 0, 7); g.fill(); }
  g.fillStyle = TH.acc; g.globalAlpha = 0.2; spark(g, x + w * 0.8, y + h * 0.2, 11); spark(g, x + w * 0.2, y + h * 0.3, 8); spark(g, x + w * 0.55, y + h * 0.93, 9); heart(g, x + w * 0.93, y + h * 0.74, 9); heart(g, x + w * 0.1, y + h * 0.72, 7); g.restore();
}
const bg = (g, x, y, w, h) => { const b = g.createLinearGradient(x, y, x + w * 0.4, y + h); b.addColorStop(0, SK[1]); b.addColorStop(1, SK[3]); g.fillStyle = b; g.fillRect(x, y, w, h); deco(g, x, y, w, h); };
// 칸: 밝은 화면은 폭신한 흰 칸(아래 그림자), 어두운 화면은 유리 칸. c 를 주면 왼쪽에 색 리본
export const card = (g, x, y, w, h, c) => {
  const r = TH.light ? 28 : 22; if (TH.shadow) { g.fillStyle = TH.shadow; rr(g, x + 2, y + 7, w - 4, h, r); g.fill(); }
  const b = g.createLinearGradient(0, y, 0, y + h); b.addColorStop(0, TH.card0); b.addColorStop(1, TH.card1); g.fillStyle = b; rr(g, x, y, w, h, r); g.fill();
  if (TH.line) { g.strokeStyle = TH.line; g.lineWidth = 2; rr(g, x + 1, y + 1, w - 2, h - 2, r - 1); g.stroke(); }
  if (c) { g.fillStyle = c; rr(g, x + 12, y + 22, TH.light ? 9 : 7, h - 44, 4.5); g.fill(); }
};
const head = (g, x, y, w, ico, t, right) => {
  txt(g, ico, x, y + 46, 34, TH.fg); txt(g, T(t), x + 50, y + 46, 34, TH.fg, 'left', 900);
  if (right) { if (TH.light) { g.font = `900 28px ${F}`; const tw = g.measureText(right).width + 30; g.fillStyle = TH.pill; rr(g, x + w - tw, y + 14, tw, 44, 22); g.fill(); txt(g, right, x + w - 15, y + 46, 28, TH.acc, 'right', 900); } else txt(g, right, x + w, y + 46, 32, TH.info, 'right', 900); }
};
// 🚌 부릉이: 앞에서 본 작은 버스 얼굴. mood: 'happy' 웃음 · 'wow' 깜짝(땀) · 'sad' 시무룩 · 'sleep' 쿨쿨 · 'wink' 윙크
export function mascot(g, cx, cy, s, mood = 'happy', col) {
  col = col || TH.acc; g.save(); g.translate(cx, cy); g.lineCap = 'round'; g.lineJoin = 'round';
  g.fillStyle = 'rgba(0,0,0,.13)'; g.beginPath(); g.ellipse(0, s * 0.5, s * 0.46, s * 0.07, 0, 0, 7); g.fill(); // 그림자
  g.fillStyle = '#4a4450'; rr(g, -s * 0.38, s * 0.3, s * 0.2, s * 0.18, s * 0.06); g.fill(); rr(g, s * 0.18, s * 0.3, s * 0.2, s * 0.18, s * 0.06); g.fill(); // 바퀴
  g.fillStyle = col; rr(g, -s * 0.6, -s * 0.2, s * 0.14, s * 0.2, s * 0.05); g.fill(); rr(g, s * 0.46, -s * 0.2, s * 0.14, s * 0.2, s * 0.05); g.fill(); // 거울(귀)
  rr(g, -s * 0.5, -s * 0.44, s, s * 0.86, s * 0.24); g.fill(); // 몸
  g.fillStyle = 'rgba(255,255,255,.28)'; rr(g, -s * 0.5, -s * 0.44, s, s * 0.3, s * 0.24); g.fill(); // 지붕 윤기
  g.fillStyle = TH.glass; rr(g, -s * 0.38, -s * 0.3, s * 0.76, s * 0.3, s * 0.1); g.fill(); g.fillStyle = 'rgba(255,255,255,.75)'; rr(g, -s * 0.33, -s * 0.27, s * 0.2, s * 0.07, s * 0.035); g.fill(); // 앞 유리
  const ey = s * 0.14, ex = s * 0.21, er = s * 0.068; g.fillStyle = g.strokeStyle = '#3a2f3a'; g.lineWidth = Math.max(2, s * 0.045);
  const dot = (x) => { g.beginPath(); g.arc(x, ey, er, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x - er * 0.3, ey - er * 0.35, er * 0.38, 0, 7); g.fill(); g.fillStyle = '#3a2f3a'; }, arc = (x, up) => { g.beginPath(); g.arc(x, ey + (up ? er * 0.5 : -er * 0.2), er, up ? Math.PI * 1.15 : Math.PI * 0.15, up ? Math.PI * 1.85 : Math.PI * 0.85); g.stroke(); };
  if (mood === 'sleep') { arc(-ex, false); arc(ex, false); } else if (mood === 'wink') { dot(-ex); arc(ex, true); } else { dot(-ex); dot(ex); }
  g.fillStyle = 'rgba(255,120,150,.55)'; g.beginPath(); g.ellipse(-s * 0.35, s * 0.25, s * 0.075, s * 0.05, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(s * 0.35, s * 0.25, s * 0.075, s * 0.05, 0, 0, 7); g.fill(); // 볼
  g.strokeStyle = g.fillStyle = '#3a2f3a'; const my = s * 0.24;
  if (mood === 'wow') { g.beginPath(); g.ellipse(0, my + s * 0.01, s * 0.05, s * 0.065, 0, 0, 7); g.fill(); g.fillStyle = '#7cc8ff'; g.beginPath(); g.moveTo(s * 0.5, -s * 0.5); g.quadraticCurveTo(s * 0.62, -s * 0.34, s * 0.5, -s * 0.3); g.quadraticCurveTo(s * 0.38, -s * 0.34, s * 0.5, -s * 0.5); g.fill(); }
  else if (mood === 'sad') { g.beginPath(); g.arc(0, my + s * 0.08, s * 0.08, Math.PI * 1.2, Math.PI * 1.8); g.stroke(); }
  else if (mood === 'sleep') { g.beginPath(); g.arc(0, my, s * 0.035, 0, 7); g.fill(); g.fillStyle = TH.light ? TH.soft : '#cfdde8'; g.font = `900 ${s * 0.26}px ${F}`; g.textAlign = 'left'; g.fillText('z', s * 0.48, -s * 0.42); g.font = `900 ${s * 0.18}px ${F}`; g.fillText('z', s * 0.66, -s * 0.58); }
  else { g.beginPath(); g.arc(0, my - s * 0.02, s * 0.085, Math.PI * 0.12, Math.PI * 0.88); g.stroke(); }
  g.restore();
}

export function paint(kind, g, x, y, w, h, d) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); bg(g, x, y, w, h);
  const P = 18, X = x + P, W = w - P * 2; (DRAW[kind] || DRAW.clock)(g, X, y + 8, W, h - 16, d, x, y, w, h); g.restore();
}
// 바뀔 때만 다시 그리려고: 화면마다 내용 열쇠
export function keyOf(kind, d) {
  if (kind === 'stops') return JSON.stringify(d.stops);
  if (kind === 'drive') return JSON.stringify([d.ad, d.car && d.car.kmh]);
  if (kind === 'car') return JSON.stringify(d.car);
  return [d.clock, d.sky, d.temp, d.date].join();
}

const DRAW = {
  clock(g, x, y, w, h, d) {
    const cx = x + w / 2, hr = parseInt(d.clock, 10), night = hr >= 21 || hr < 6; mascot(g, cx, y + 58, 84, night ? 'sleep' : 'happy');
    txt(g, d.date, cx, y + 144, 27, TH.light ? TH.soft : TH.info, 'center');
    const s = Math.min(128, w * 0.33); txt(g, d.clock, cx, y + 150 + s * 0.98, s, TH.fg, 'center', 900);
    const cy = y + h * 0.62, ch = h * 0.33; card(g, x, cy, w, ch, null); const [ic, ...nm] = (d.sky || '☀️ 맑음').split(' ');
    txt(g, ic, x + w * 0.24, cy + ch * 0.66, 74, TH.fg, 'center'); txt(g, `${d.temp}°C`, x + w * 0.66, cy + ch * 0.5, 58, TH.fg, 'center', 900); txt(g, T(nm.join(' ')), x + w * 0.66, cy + ch * 0.8, 30, TH.soft, 'center');
  },
  stops(g, x, y, w, h, d) {
    const S = d.stops; if (!S || !S.list.length) { head(g, x, y, w, '🚏', '정류장 목록'); card(g, x, y + 90, w, 200); mascot(g, x + w / 2, y + 166, 80, 'wink'); txt(g, T('운행 노선 없음'), x + w / 2, y + 262, 32, TH.soft, 'center'); return; }
    head(g, x, y, w, '🚏', S.no, `${S.at}/${S.all}`); const lc = S.color || '#36d1c4';
    g.fillStyle = TH.track; rr(g, x, y + 62, w, 10, 5); g.fill(); g.fillStyle = lc; rr(g, x, y + 62, Math.max(12, w * S.at / Math.max(1, S.all)), 10, 5); g.fill();
    const n = S.list.length, y0 = y + 86, rh = (h - 86) / 6, lx = x + 20;
    g.strokeStyle = lc; g.lineWidth = 8; g.lineCap = 'round'; g.beginPath(); g.moveTo(lx, y0 + rh * 0.5); g.lineTo(lx, y0 + rh * (n - 0.5)); g.stroke();
    S.list.forEach((s, i) => {
      const cy = y0 + rh * (i + 0.5), nx = i === 0;
      if (nx) { if (TH.light) { g.fillStyle = TH.shadow; rr(g, x + 42, cy - rh * 0.46 + 5, w - 42, rh * 0.92, 22); g.fill(); g.fillStyle = '#ffffff'; } else g.fillStyle = TH.hi; rr(g, x + 40, cy - rh * 0.46, w - 40, rh * 0.92, TH.light ? 22 : 18); g.fill(); }
      if (nx) mascot(g, lx, cy - 2, 34, 'happy', lc); else { g.fillStyle = TH.light ? '#ffffff' : '#0b1724'; g.strokeStyle = lc; g.lineWidth = 5; g.beginPath(); g.arc(lx, cy, 10, 0, 7); g.fill(); g.stroke(); }
      const dist = s.dist || '', dw = dist ? txt(g, dist, x + w - 14, cy + 11, nx ? 30 : 25, nx ? TH.fg : TH.dim, 'right', 900) + 22 : 10;
      txt(g, cut(g, s.n, w - 66 - dw, nx ? 36 : 30, nx ? 900 : 700), x + 58, cy + (s.sub ? 0 : 12), nx ? 36 : 30, nx ? TH.acc : s.last ? TH.depot : TH.light ? TH.soft : '#dfeaf2', 'left', nx ? 900 : 700);
      if (s.sub) txt(g, T(s.sub), x + 58, cy + 30, 22, TH.warn);
    });
  },
  car(g, x, y, w, h, d) {
    const c = d.car; head(g, x, y, w, '⚙️', '차 상태', d.clock); if (!c) return;
    const cw = (w - 14) / 2, bh = (h - 74 - 42) / 4; // 2칸 × 4줄
    const cell = (i, ico, lab, val, unit, col = TH.fg, bar = null) => {
      const cx = x + (i % 2) * (cw + 14), cy = y + 74 + Math.floor(i / 2) * (bh + 14); card(g, cx, cy, cw, bh); txt(g, ico, cx + 16, cy + 36, 24, TH.fg); txt(g, T(lab), cx + 50, cy + 35, 23, TH.dim);
      const vw = txt(g, val, cx + 18, cy + bh - (bar === null ? 18 : 28), Math.min(46, bh * 0.42), col, 'left', 900); if (unit) txt(g, unit, cx + 24 + vw, cy + bh - (bar === null ? 18 : 28), 23, TH.soft);
      if (bar !== null) { g.fillStyle = TH.track; rr(g, cx + 18, cy + bh - 19, cw - 36, 10, 5); g.fill(); g.fillStyle = col; rr(g, cx + 18, cy + bh - 19, Math.max(10, (cw - 36) * bar), 10, 5); g.fill(); }
    };
    cell(0, '💨', '속도', String(c.kmh), 'km/h'); cell(1, c.ev ? '🔋' : '⛽', c.ev ? '배터리' : '연료', String(c.fuel), '%', c.fuel < 15 ? TH.bad : c.fuel < 30 ? TH.warn : TH.good, c.fuel / 100);
    cell(2, '🚪', '앞문', T(c.d0 ? '열림' : '닫힘'), '', c.d0 ? TH.warn : TH.good); cell(3, '🚪', '뒷문', T(c.d1 === null ? '없음' : c.d1 ? '열림' : '닫힘'), '', c.d1 ? TH.warn : c.d1 === null ? TH.none : TH.good);
    cell(4, '🧑‍🤝‍🧑', '승객', String(c.pax), T('명')); cell(5, '🕹️', '기어', c.gear, ''); cell(6, '🛑', '브레이크', T(c.park ? '주차' : c.brake > 0.05 ? '밟는 중' : '풀림'), '', c.park ? TH.bad : c.brake > 0.05 ? TH.warn : TH.good); cell(7, '🛣️', '오늘 달린 거리', c.km, 'km');
  },
  drive(g, x, y, w, h, d) {
    const a = d.ad || {}, c = d.car || {}; head(g, x, y, w, '🤖', a.mode === 1 ? '스마트 크루즈' : '자율주행', d.clock);
    // 속도 · 목표 속도
    card(g, x, y + 66, w, 142, a.on ? TH.good : TH.none); const vw = txt(g, String(c.kmh ?? 0), x + 38, y + 170, 104, TH.fg, 'left', 900); txt(g, 'km/h', x + 46 + vw, y + 170, 28, TH.soft);
    const r = 48, cx = x + w - 66, cy = y + 137; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fillStyle = a.on ? (TH.light ? '#e6faf1' : 'rgba(67,229,140,.16)') : TH.track; g.fill(); g.lineWidth = 7; g.strokeStyle = a.on ? TH.good : TH.none; g.stroke(); txt(g, a.on ? String(a.set) : '–', cx, cy + 15, a.set > 99 ? 38 : 44, TH.fg, 'center', 900);
    // 지금 하는 일
    const why = a.on ? a.why || a.status || '' : '꺼져 있어요'; card(g, x, y + 222, w, 100, a.why ? TH.warn : a.on ? '#36d1c4' : TH.none); mascot(g, x + w - 52, y + 270, 58, a.why ? 'wow' : a.on ? 'happy' : 'sleep'); txt(g, T(a.why ? '왜 줄이나요?' : '지금'), x + 36, y + 260, 25, TH.dim); txt(g, cut(g, T(why), w - 138, 36, 900), x + 36, y + 304, 36, a.why ? (TH.light ? '#d97a00' : '#ffdf9e') : TH.fg, 'left', 900);
    // 고른 것들
    const rows = [['운전 방식', T(a.style || '보통')], ['속도 맞춤', a.own ? T('내 속도') : a.ofs ? `${T('제한속도')} ${a.ofs > 0 ? '+' : ''}${a.ofs}` : T('제한속도')], ['앞차와 거리', null], ['앞차 추월', T(a.pass ? '해요' : '안 해요')]];
    const y0 = y + 338, rh = (h - 340) / 4;
    rows.forEach(([k, v], i) => { const yy = y0 + rh * i; if (i) { g.fillStyle = TH.track; g.fillRect(x + 6, yy, w - 12, 2); } txt(g, T(k), x + 8, yy + rh * 0.66, 27, TH.dim); if (v !== null) txt(g, v, x + w - 8, yy + rh * 0.68, 30, TH.fg, 'right', 900); else for (let q = 0; q < 4; q++) { g.fillStyle = q <= (a.gap || 0) ? TH.good : TH.track; rr(g, x + w - 8 - (4 - q) * 34, yy + rh * 0.28, 26, rh * 0.44, 8); g.fill(); } });
  },
  // 🛰️ 주변 보기: 내 차 둘레의 길 · 차 · 사람 · 갈 길. 멈추거나 줄이는 까닭이 되는 것은 빨갛게
  around(g, _x, _y, _w, _h, d, x, y, w, h) {
    const A = d.around, LT = TH.light; g.fillStyle = LT ? SK[2] : '#0a141f'; g.fillRect(x, y, w, h); if (!A) return;
    const k = h / (A.v > 14 ? 84 : 54), cx = x + w / 2, cy = y + h * 0.7, sn = Math.sin(A.h), cs = Math.cos(A.h); // 위가 앞. k: 1m 가 몇 칸
    const tx = (px, pz) => { const dx = px - A.x, dz = pz - A.z; return [cx - (dx * cs - dz * sn) * k, cy - (dx * sn + dz * cs) * k]; };
    const poly = (pts, col, lw, dash) => { g.strokeStyle = col; g.lineWidth = lw; g.setLineDash(dash || []); g.beginPath(); pts.forEach((p, i) => { const [a, b] = tx(p.x, p.z); if (i) g.lineTo(a, b); else g.moveTo(a, b); }); g.stroke(); g.setLineDash([]); };
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const e of A.edges) poly([e.a, e.b], LT ? `rgba(${SK[4]},.5)` : '#33485c', (e.hw * 2 + 0.7) * k); for (const e of A.edges) poly([e.a, e.b], LT ? '#ffffff' : '#1b2937', e.hw * 2 * k);
    g.lineCap = 'butt';
    for (const e of A.edges) for (const L of [e.fwd, e.bwd]) { if (!L || L.s1 - L.s0 < 6) continue; for (let i = 0; i < L.n; i++) { if (i === 0 && !(L.rev && e.median < 2)) continue; const p = lanePos(L, i - 0.5, L.s0, {}), q = lanePos(L, i - 0.5, L.s1, {}); poly([p, q], i ? (LT ? 'rgba(90,70,90,.28)' : 'rgba(255,255,255,.34)') : (LT ? '#ffb928' : 'rgba(255,200,60,.8)'), i ? 2.2 : 3, i ? [k * 3, k * 4] : null); } }
    g.lineCap = 'round';
    if (A.path && A.path.length > 1) { poly(A.path, A.slow ? 'rgba(255,177,61,.30)' : 'rgba(54,160,255,.28)', A.wid * k); poly(A.path, A.slow ? '#ffb13d' : '#4db1ff', 5); }
    const box = (o, col, line) => { const [a, b] = tx(o.x, o.z), fx = o.fx ?? Math.sin(o.heading || 0), fz = o.fz ?? Math.cos(o.heading || 0), an = Math.atan2(fx * cs - fz * sn, fx * sn + fz * cs), L = (o.len || 4.5) * k, B = Math.max(9, (o.wid || 1.8) * k); g.save(); g.translate(a, b); g.rotate(-an); g.fillStyle = col; rr(g, -B / 2, -L / 2, B, L, Math.min(B, L) * 0.28); g.fill(); if (line) { g.strokeStyle = line; g.lineWidth = 4; g.stroke(); } g.fillStyle = 'rgba(8,16,26,.55)'; rr(g, -B * 0.36, -L * 0.34, B * 0.72, Math.min(L * 0.18, B * 0.8), 3); g.fill(); g.restore(); };
    for (const o of A.cars) box(o, o === A.who ? '#ff5a48' : o.isBus ? '#8db4ff' : LT ? '#b9aab6' : '#c6d2dc', o === A.who ? '#fff' : null);
    for (const p of A.peds) { const [a, b] = tx(p.x, p.z), hot = p === A.who; if (hot) { g.fillStyle = 'rgba(255,80,60,.3)'; g.beginPath(); g.arc(a, b, 24, 0, 7); g.fill(); } g.fillStyle = hot ? '#ff5a48' : p.mode === 'crossing' ? '#ffcf4a' : '#7f93a6'; g.beginPath(); g.arc(a, b, hot ? 11 : p.mode === 'crossing' ? 8 : 5.5, 0, 7); g.fill(); }
    box({ x: A.x, z: A.z, fx: sn, fz: cs, len: A.len, wid: A.wid }, LT ? TH.acc : '#36d1c4', '#fff');
    // 위: 지금 하는 일 · 신호
    const gr = g.createLinearGradient(0, y, 0, y + 130); gr.addColorStop(0, LT ? 'rgba(255,255,255,.94)' : 'rgba(5,11,19,.92)'); gr.addColorStop(1, LT ? 'rgba(255,255,255,0)' : 'rgba(5,11,19,0)'); g.fillStyle = gr; g.fillRect(x, y, w, 130);
    const col = LT ? (A.slow ? '#d97a00' : A.on ? '#12a36f' : TH.soft) : A.slow ? '#ffcf8a' : A.on ? '#7dffb8' : '#cfdde8'; txt(g, (A.on ? '🤖 ' : '🧑‍✈️ ') + cut(g, T(A.msg), w - 230, 34, 900), x + 20, y + 52, 34, col, 'left', 900);
    if (A.sig) { const sx = x + w - 138; g.fillStyle = 'rgba(0,0,0,.6)'; rr(g, sx, y + 16, 120, 48, 24); g.fill(); [['R', '#ff4a38'], ['Y', '#ffc93c'], ['G', '#43e58c']].forEach(([s, c], i) => { g.fillStyle = A.sig === s ? c : 'rgba(255,255,255,.14)'; g.beginPath(); g.arc(sx + 26 + i * 34, y + 40, 13, 0, 7); g.fill(); }); }
    // 아래: 속도
    if (LT) { const g2 = g.createLinearGradient(0, y + h - 110, 0, y + h); g2.addColorStop(0, 'rgba(255,255,255,0)'); g2.addColorStop(1, 'rgba(255,255,255,.9)'); g.fillStyle = g2; g.fillRect(x, y + h - 110, w, 110); }
    const vw = txt(g, String(Math.round(A.v * 3.6)), x + 22, y + h - 24, 72, TH.fg, 'left', 900); txt(g, 'km/h', x + 30 + vw, y + h - 24, 26, TH.soft); if (A.gap != null) txt(g, `${T('앞')} ${A.gap}m`, x + w - 22, y + h - 26, 34, LT ? (A.slow ? '#d97a00' : TH.soft) : A.slow ? '#ffcf8a' : '#cfe7f7', 'right', 900);
  },
};
