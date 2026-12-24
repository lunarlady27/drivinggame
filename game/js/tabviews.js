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
// 🎨 태블릿 화면 색: [이름, 위, 가운데, 아래, 빛, 강조]
export const SKINS = {
  navy: ['남색', '#0d1b2a', '#081320', '#050b13', '70,150,220', '#ffdb5c'], black: ['검정', '#16181c', '#0c0d10', '#050506', '160,170,185', '#ffffff'], blue: ['파랑', '#123a86', '#0b2459', '#061433', '110,180,255', '#8fe3ff'],
  teal: ['청록', '#0d3f42', '#072a2d', '#03171a', '80,230,210', '#7dffe0'], forest: ['초록', '#14402a', '#0b2a1b', '#05160e', '130,235,140', '#d8ff8a'], purple: ['보라', '#33215c', '#20133f', '#0f0821', '190,130,255', '#f0c2ff'],
  wine: ['와인', '#5a1d2c', '#39111c', '#1b070d', '255,130,140', '#ffc9a8'], gold: ['골드', '#40321a', '#291f0f', '#130e06', '255,200,110', '#ffd98a'],
};
let SK = SKINS.navy, skId = 'navy'; export const skin = () => SK;
export function setSkin(k) { k = SKINS[k] ? k : 'navy'; if (k === skId) return false; skId = k; SK = SKINS[k]; return true; }
const bg = (g, x, y, w, h) => { const b = g.createLinearGradient(x, y, x + w * 0.4, y + h); b.addColorStop(0, SK[1]); b.addColorStop(1, SK[3]); g.fillStyle = b; g.fillRect(x, y, w, h); };
const card = (g, x, y, w, h, c) => { const b = g.createLinearGradient(0, y, 0, y + h); b.addColorStop(0, 'rgba(255,255,255,.10)'); b.addColorStop(1, 'rgba(255,255,255,.04)'); g.fillStyle = b; rr(g, x, y, w, h, 22); g.fill(); g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 2; rr(g, x + 1, y + 1, w - 2, h - 2, 21); g.stroke(); if (c) { g.fillStyle = c; rr(g, x + 12, y + 20, 7, h - 40, 3.5); g.fill(); } };
const head = (g, x, y, w, ico, t, right) => { txt(g, ico, x, y + 46, 34, '#fff'); txt(g, T(t), x + 50, y + 46, 34, '#eaf3fa', 'left', 900); if (right) txt(g, right, x + w, y + 46, 32, '#9fd4ff', 'right', 900); };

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
    const cx = x + w / 2; txt(g, d.date, cx, y + 92, 30, '#9fd4ff', 'center');
    const s = Math.min(150, w * 0.36); txt(g, d.clock, cx, y + 92 + s * 1.05, s, '#fff', 'center', 900);
    card(g, x, y + h * 0.56, w, h * 0.36, null); const [ic, ...nm] = (d.sky || '☀️ 맑음').split(' ');
    txt(g, ic, x + w * 0.24, y + h * 0.56 + h * 0.23, 82, '#fff', 'center'); txt(g, `${d.temp}°C`, x + w * 0.66, y + h * 0.56 + h * 0.17, 62, '#fff', 'center', 900); txt(g, T(nm.join(' ')), x + w * 0.66, y + h * 0.56 + h * 0.27, 32, '#cfdde8', 'center');
  },
  stops(g, x, y, w, h, d) {
    const S = d.stops; if (!S || !S.list.length) { head(g, x, y, w, '🚏', '정류장 목록'); card(g, x, y + 90, w, 130); txt(g, T('운행 노선 없음'), x + w / 2, y + 166, 34, '#cfdde8', 'center'); return; }
    head(g, x, y, w, '🚏', S.no, `${S.at}/${S.all}`);
    g.fillStyle = 'rgba(255,255,255,.12)'; rr(g, x, y + 62, w, 8, 4); g.fill(); g.fillStyle = S.color || '#36d1c4'; rr(g, x, y + 62, Math.max(10, w * S.at / Math.max(1, S.all)), 8, 4); g.fill();
    const n = S.list.length, y0 = y + 84, rh = (h - 84) / 6, lx = x + 18;
    g.strokeStyle = S.color || '#36d1c4'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(lx, y0 + rh * 0.5); g.lineTo(lx, y0 + rh * (n - 0.5)); g.stroke();
    S.list.forEach((s, i) => {
      const cy = y0 + rh * (i + 0.5), nx = i === 0;
      if (nx) { g.fillStyle = 'rgba(255,219,92,.14)'; rr(g, x + 40, cy - rh * 0.46, w - 40, rh * 0.92, 18); g.fill(); }
      g.fillStyle = nx ? '#ffdb5c' : '#0b1724'; g.strokeStyle = nx ? '#fff' : S.color || '#36d1c4'; g.lineWidth = 5; g.beginPath(); g.arc(lx, cy, nx ? 13 : 10, 0, 7); g.fill(); g.stroke();
      const dist = s.dist || '', dw = dist ? txt(g, dist, x + w - 12, cy + 11, nx ? 32 : 26, nx ? '#fff' : '#9fb4c5', 'right', 900) + 22 : 10;
      txt(g, cut(g, s.n, w - 62 - dw, nx ? 38 : 31, nx ? 900 : 700), x + 54, cy + (s.sub ? 0 : 12), nx ? 38 : 31, nx ? '#ffdb5c' : s.last ? '#8db4ff' : '#dfeaf2', 'left', nx ? 900 : 700);
      if (s.sub) txt(g, T(s.sub), x + 54, cy + 30, 22, '#ffcf8a');
    });
  },
  car(g, x, y, w, h, d) {
    const c = d.car; head(g, x, y, w, '⚙️', '차 상태', d.clock); if (!c) return;
    const cw = (w - 14) / 2, bh = (h - 74 - 42) / 4; // 2칸 × 4줄
    const cell = (i, lab, val, unit, col = '#fff', bar = null) => {
      const cx = x + (i % 2) * (cw + 14), cy = y + 74 + Math.floor(i / 2) * (bh + 14); card(g, cx, cy, cw, bh); txt(g, T(lab), cx + 18, cy + 34, 24, '#a9bdcd');
      const vw = txt(g, val, cx + 18, cy + bh - (bar === null ? 18 : 28), Math.min(48, bh * 0.44), col, 'left', 900); if (unit) txt(g, unit, cx + 24 + vw, cy + bh - (bar === null ? 18 : 28), 24, '#cfdde8');
      if (bar !== null) { g.fillStyle = 'rgba(255,255,255,.14)'; rr(g, cx + 18, cy + bh - 18, cw - 36, 8, 4); g.fill(); g.fillStyle = col; rr(g, cx + 18, cy + bh - 18, Math.max(8, (cw - 36) * bar), 8, 4); g.fill(); }
    };
    cell(0, '속도', String(c.kmh), 'km/h'); cell(1, c.ev ? '배터리' : '연료', String(c.fuel), '%', c.fuel < 15 ? '#ff7a66' : c.fuel < 30 ? '#ffc14d' : '#4be38a', c.fuel / 100);
    cell(2, '앞문', T(c.d0 ? '열림' : '닫힘'), '', c.d0 ? '#ffc14d' : '#4be38a'); cell(3, '뒷문', T(c.d1 === null ? '없음' : c.d1 ? '열림' : '닫힘'), '', c.d1 ? '#ffc14d' : c.d1 === null ? '#7f93a6' : '#4be38a');
    cell(4, '승객', String(c.pax), T('명')); cell(5, '기어', c.gear, ''); cell(6, '브레이크', T(c.park ? '주차' : c.brake > 0.05 ? '밟는 중' : '풀림'), '', c.park ? '#ff7a66' : c.brake > 0.05 ? '#ffc14d' : '#4be38a'); cell(7, '오늘 달린 거리', c.km, 'km');
  },
  drive(g, x, y, w, h, d) {
    const a = d.ad || {}, c = d.car || {}; head(g, x, y, w, '🤖', a.mode === 1 ? '스마트 크루즈' : '자율주행', d.clock);
    // 속도 · 목표 속도
    card(g, x, y + 66, w, 142, a.on ? '#43e58c' : '#6d8294'); const vw = txt(g, String(c.kmh ?? 0), x + 38, y + 170, 104, '#fff', 'left', 900); txt(g, 'km/h', x + 46 + vw, y + 170, 28, '#cfdde8');
    const r = 48, cx = x + w - 66, cy = y + 137; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fillStyle = a.on ? 'rgba(67,229,140,.16)' : 'rgba(255,255,255,.06)'; g.fill(); g.lineWidth = 6; g.strokeStyle = a.on ? '#43e58c' : '#6d8294'; g.stroke(); txt(g, a.on ? String(a.set) : '–', cx, cy + 15, a.set > 99 ? 38 : 44, '#fff', 'center', 900);
    // 지금 하는 일
    const why = a.on ? a.why || a.status || '' : '꺼져 있어요'; card(g, x, y + 222, w, 100, a.why ? '#ffb13d' : a.on ? '#36d1c4' : '#6d8294'); txt(g, T(a.why ? '왜 줄이나요?' : '지금'), x + 36, y + 260, 25, '#a9bdcd'); txt(g, cut(g, T(why), w - 56, 38, 900), x + 36, y + 304, 38, a.why ? '#ffdf9e' : '#fff', 'left', 900);
    // 고른 것들
    const rows = [['운전 방식', T(a.style || '보통')], ['속도 맞춤', a.own ? T('내 속도') : a.ofs ? `${T('제한속도')} ${a.ofs > 0 ? '+' : ''}${a.ofs}` : T('제한속도')], ['앞차와 거리', null], ['앞차 추월', T(a.pass ? '해요' : '안 해요')]];
    const y0 = y + 338, rh = (h - 340) / 4;
    rows.forEach(([k, v], i) => { const yy = y0 + rh * i; if (i) { g.fillStyle = 'rgba(255,255,255,.09)'; g.fillRect(x + 6, yy, w - 12, 2); } txt(g, T(k), x + 8, yy + rh * 0.66, 27, '#a9bdcd'); if (v !== null) txt(g, v, x + w - 8, yy + rh * 0.68, 30, '#fff', 'right', 900); else for (let q = 0; q < 4; q++) { g.fillStyle = q <= (a.gap || 0) ? '#43e58c' : 'rgba(255,255,255,.18)'; rr(g, x + w - 8 - (4 - q) * 34, yy + rh * 0.28, 26, rh * 0.44, 6); g.fill(); } });
  },
  // 🛰️ 주변 보기: 내 차 둘레의 길 · 차 · 사람 · 갈 길. 멈추거나 줄이는 까닭이 되는 것은 빨갛게
  around(g, _x, _y, _w, _h, d, x, y, w, h) {
    const A = d.around; g.fillStyle = '#0a141f'; g.fillRect(x, y, w, h); if (!A) return;
    const k = h / (A.v > 14 ? 84 : 54), cx = x + w / 2, cy = y + h * 0.7, sn = Math.sin(A.h), cs = Math.cos(A.h); // 위가 앞. k: 1m 가 몇 칸
    const tx = (px, pz) => { const dx = px - A.x, dz = pz - A.z; return [cx - (dx * cs - dz * sn) * k, cy - (dx * sn + dz * cs) * k]; };
    const poly = (pts, col, lw, dash) => { g.strokeStyle = col; g.lineWidth = lw; g.setLineDash(dash || []); g.beginPath(); pts.forEach((p, i) => { const [a, b] = tx(p.x, p.z); if (i) g.lineTo(a, b); else g.moveTo(a, b); }); g.stroke(); g.setLineDash([]); };
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const e of A.edges) poly([e.a, e.b], '#33485c', (e.hw * 2 + 0.7) * k); for (const e of A.edges) poly([e.a, e.b], '#1b2937', e.hw * 2 * k);
    g.lineCap = 'butt';
    for (const e of A.edges) for (const L of [e.fwd, e.bwd]) { if (!L || L.s1 - L.s0 < 6) continue; for (let i = 0; i < L.n; i++) { if (i === 0 && !(L.rev && e.median < 2)) continue; const p = lanePos(L, i - 0.5, L.s0, {}), q = lanePos(L, i - 0.5, L.s1, {}); poly([p, q], i ? 'rgba(255,255,255,.34)' : 'rgba(255,200,60,.8)', i ? 2.2 : 3, i ? [k * 3, k * 4] : null); } }
    g.lineCap = 'round';
    if (A.path && A.path.length > 1) { poly(A.path, A.slow ? 'rgba(255,177,61,.30)' : 'rgba(54,160,255,.28)', A.wid * k); poly(A.path, A.slow ? '#ffb13d' : '#4db1ff', 5); }
    const box = (o, col, line) => { const [a, b] = tx(o.x, o.z), fx = o.fx ?? Math.sin(o.heading || 0), fz = o.fz ?? Math.cos(o.heading || 0), an = Math.atan2(fx * cs - fz * sn, fx * sn + fz * cs), L = (o.len || 4.5) * k, B = Math.max(9, (o.wid || 1.8) * k); g.save(); g.translate(a, b); g.rotate(-an); g.fillStyle = col; rr(g, -B / 2, -L / 2, B, L, Math.min(B, L) * 0.28); g.fill(); if (line) { g.strokeStyle = line; g.lineWidth = 4; g.stroke(); } g.fillStyle = 'rgba(8,16,26,.55)'; rr(g, -B * 0.36, -L * 0.34, B * 0.72, Math.min(L * 0.18, B * 0.8), 3); g.fill(); g.restore(); };
    for (const o of A.cars) box(o, o === A.who ? '#ff5a48' : o.isBus ? '#8db4ff' : '#c6d2dc', o === A.who ? '#fff' : null);
    for (const p of A.peds) { const [a, b] = tx(p.x, p.z), hot = p === A.who; if (hot) { g.fillStyle = 'rgba(255,80,60,.3)'; g.beginPath(); g.arc(a, b, 24, 0, 7); g.fill(); } g.fillStyle = hot ? '#ff5a48' : p.mode === 'crossing' ? '#ffcf4a' : '#7f93a6'; g.beginPath(); g.arc(a, b, hot ? 11 : p.mode === 'crossing' ? 8 : 5.5, 0, 7); g.fill(); }
    box({ x: A.x, z: A.z, fx: sn, fz: cs, len: A.len, wid: A.wid }, '#36d1c4', '#fff');
    // 위: 지금 하는 일 · 신호
    const gr = g.createLinearGradient(0, y, 0, y + 130); gr.addColorStop(0, 'rgba(5,11,19,.92)'); gr.addColorStop(1, 'rgba(5,11,19,0)'); g.fillStyle = gr; g.fillRect(x, y, w, 130);
    const col = A.slow ? '#ffcf8a' : A.on ? '#7dffb8' : '#cfdde8'; txt(g, (A.on ? '🤖 ' : '🧑‍✈️ ') + cut(g, T(A.msg), w - 230, 34, 900), x + 20, y + 52, 34, col, 'left', 900);
    if (A.sig) { const sx = x + w - 138; g.fillStyle = 'rgba(0,0,0,.6)'; rr(g, sx, y + 16, 120, 48, 24); g.fill(); [['R', '#ff4a38'], ['Y', '#ffc93c'], ['G', '#43e58c']].forEach(([s, c], i) => { g.fillStyle = A.sig === s ? c : 'rgba(255,255,255,.14)'; g.beginPath(); g.arc(sx + 26 + i * 34, y + 40, 13, 0, 7); g.fill(); }); }
    // 아래: 속도
    const vw = txt(g, String(Math.round(A.v * 3.6)), x + 22, y + h - 24, 72, '#fff', 'left', 900); txt(g, 'km/h', x + 30 + vw, y + h - 24, 26, '#cfdde8'); if (A.gap != null) txt(g, `${T('앞')} ${A.gap}m`, x + w - 22, y + h - 26, 34, A.slow ? '#ffcf8a' : '#cfe7f7', 'right', 900);
  },
};
