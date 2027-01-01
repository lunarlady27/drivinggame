// 📟 요즘 버스 계기판 (통 액정): neo 두 고리 · wing 날개 · mini 간단히 · lane 앞길 그림
// 그림 칸은 1024 × 400. 안 바뀌는 바탕은 한 번만 그려 두고(base), 값만 매번 그려요(draw)
const F = '"Noto Sans KR", sans-serif', TAU = Math.PI * 2;
export const NEO = ['neo', 'wing', 'lane', 'mini'];
// 색 테마 → [빛나는 색, 짝꿍 색, 바탕 위, 바탕 아래, 글씨, 흐린 글씨, 판, 빈 막대]
const PAL = {
  neo: ['#35d6ff', '#3f7bff', '#111a29', '#05080e', '#ffffff', '#8ea3ba', 'rgba(255,255,255,.055)', 'rgba(255,255,255,.10)'],
  analog: ['#ffffff', '#ff7a2a', '#17191d', '#07080a', '#ffffff', '#9aa1a9', 'rgba(255,255,255,.05)', 'rgba(255,255,255,.11)'],
  classic: ['#3fbf6a', '#1f8f4a', '#f7f5ee', '#e2ddcd', '#1c1f1a', '#6f6d62', 'rgba(0,0,0,.05)', 'rgba(0,0,0,.11)'],
  night: ['#7fdcff', '#5a8cff', '#0f2038', '#050c18', '#eef8ff', '#86a9c9', 'rgba(140,200,255,.07)', 'rgba(140,200,255,.13)'],
  digital: ['#36d1ff', '#7a5cff', '#0c1118', '#030508', '#ffffff', '#8b9bab', 'rgba(255,255,255,.05)', 'rgba(255,255,255,.10)'],
  evlcd: ['#2ee0b8', '#24a0ff', '#0a1f1d', '#030a0a', '#eafffa', '#7db5aa', 'rgba(120,255,225,.06)', 'rgba(120,255,225,.12)'],
  amber: ['#ffb84a', '#ff7a1a', '#1c1409', '#080502', '#fff1da', '#b9935c', 'rgba(255,190,90,.07)', 'rgba(255,190,90,.13)'],
  sport: ['#ff4a3a', '#ff9a2a', '#1a0f10', '#070405', '#ffffff', '#b09a9a', 'rgba(255,120,110,.07)', 'rgba(255,255,255,.10)'],
  pearl: ['#2f7bff', '#19b8c9', '#ffffff', '#e6ebf1', '#182437', '#6d7c91', 'rgba(20,50,90,.055)', 'rgba(20,50,90,.11)'],
  neon: ['#ff5ad0', '#8a5cff', '#190a30', '#07020f', '#fff0fb', '#b58ad8', 'rgba(255,120,220,.07)', 'rgba(190,130,255,.15)'],
  forest: ['#8fe07a', '#e2c46a', '#10261a', '#040c08', '#f2ffe9', '#93b394', 'rgba(170,255,170,.06)', 'rgba(170,255,170,.12)'],
  carbon: ['#ffd23a', '#ff8a2a', '#1d1f23', '#090a0c', '#ffffff', '#a0a7af', 'rgba(255,255,255,.06)', 'rgba(255,255,255,.12)'],
};
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const rr = (g, x, y, w, h, r) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); else g.rect(x, y, w, h); };
const mix = (h, k) => { const c = parseInt(h.slice(1, 7), 16), f = (v) => cl(Math.round(v * k), 0, 255); return `rgb(${f(c >> 16)},${f((c >> 8) & 255)},${f(c & 255)})`; };

export function makeNeo(kind, ev, cfg, face, SC, max, T) {
  const p = (PAL[cfg.style] || PAL.neo).slice(); if (cfg.accent) { p[0] = cfg.accent; p[1] = cfg.accent; }
  if (/^#/.test(cfg.face || '')) { p[2] = cfg.face; p[3] = mix(cfg.face, 0.4); } if (/^#/.test(cfg.tick || '')) p[4] = cfg.tick;
  const [A, B, BG0, BG1, FG, DIM, CARD, TRK] = p, W = 1024, H = 400, light = cfg.style === 'pearl' || cfg.style === 'classic', RED = '#ff4438', AMB = '#ffae2b', GRN = '#35d977';
  const t = (g, s, x, y, z, c = FG, al = 'center', w = 800) => { g.fillStyle = c; g.font = `${w} ${z}px ${cfg.font === 'mono' ? '"Courier New", monospace' : F}`; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(s, x, y); return g.measureText(s).width; };
  const fit = (g, s, m, z, w = 800) => { let q = z; for (;;) { g.font = `${w} ${q}px ${F}`; if (g.measureText(s).width <= m || q <= z * 0.68) break; q -= 1; } while (s.length > 2 && g.measureText(s).width > m) s = s.slice(0, -2) + '…'; return [s, q]; };
  const A0 = Math.PI * 0.78, SW = Math.PI * 1.44;
  // 빛나는 고리: 바탕 고리는 base 에, 값은 매번
  const ringBase = (g, cx, cy, r, mx, step, lab) => {
    const gl = g.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * 1.12); gl.addColorStop(0, light ? 'rgba(255,255,255,.95)' : 'rgba(255,255,255,.05)'); gl.addColorStop(0.8, light ? 'rgba(255,255,255,.5)' : 'rgba(255,255,255,.015)'); gl.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gl; g.beginPath(); g.arc(cx, cy, r * 1.12, 0, TAU); g.fill();
    g.lineCap = 'round'; g.strokeStyle = TRK; g.lineWidth = 15; g.beginPath(); g.arc(cx, cy, r, A0, A0 + SW); g.stroke();
    for (let v = 0; v <= mx + 1e-6; v += step / 4) { const a = A0 + SW * v / mx, big = Math.abs(v / step - Math.round(v / step)) < 1e-6, r1 = r - 14, r2 = r1 - (big ? 11 : 5); g.lineCap = 'butt'; g.strokeStyle = big ? FG : DIM; g.globalAlpha = big ? 0.85 : 0.45; g.lineWidth = big ? 2.6 : 1.4; g.beginPath(); g.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); g.stroke(); g.globalAlpha = 1; if (big) t(g, String(Math.round(v)), cx + Math.cos(a) * (r - 42), cy + Math.sin(a) * (r - 44), 21, DIM, 'center', 700); }
    if (lab) t(g, lab, cx, cy + r * 0.44, 17, DIM, 'center', 700);
  };
  const ring = (g, cx, cy, r, k, c1 = A, c2 = B) => {
    k = cl(k, 0, 1.01); if (k < 0.004) return; const a = A0 + SW * k, q = g.createLinearGradient(cx - r, cy + r * 0.5, cx + r, cy - r * 0.6); q.addColorStop(0, c2); q.addColorStop(1, c1); g.lineCap = 'round';
    g.globalAlpha = 0.2; g.strokeStyle = c1; g.lineWidth = 30; g.beginPath(); g.arc(cx, cy, r, A0, a); g.stroke(); g.globalAlpha = 1; // 번지는 빛 (그림자 효과보다 훨씬 가벼움)
    g.strokeStyle = q; g.lineWidth = 15; g.beginPath(); g.arc(cx, cy, r, A0, a); g.stroke();
    const hx = cx + Math.cos(a) * r, hy = cy + Math.sin(a) * r; g.fillStyle = '#fff'; g.beginPath(); g.arc(hx, hy, 6.5, 0, TAU); g.fill();
  };
  const bar = (g, x, y, w, h, k, c) => { g.fillStyle = TRK; rr(g, x, y, w, h, h / 2); g.fill(); k = cl(k); if (k > 0.004) { g.fillStyle = c; rr(g, x, y, Math.max(h, w * k), h, h / 2); g.fill(); } };
  // 작은 그림들 (24 칸): 연료 · 배터리 · 수온 · 공기 · 전조등 · 주차 · 문 · 정차벨 · 벨트 · 정속 · 리타더 · 닐링
  const P2 = (s) => new Path2D(s), IC = {
    fuel: P2('M5 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h14M7 7h6v4H7zM15 12h2a2 2 0 0 1 2 2v3a1.5 1.5 0 0 0 3 0V9l-3-3'), bat: P2('M3 8h16v9H3zM19 11h2v3h-2M12 9l-3 4h4l-2 3'), temp: P2('M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0M12 9v8M17 6h3M17 10h3'), air: P2('M4 8h10a3 3 0 1 0-3-3M4 12h14a3 3 0 1 1-3 3M4 16h7'),
    lamp: P2('M10 5c5 0 8 3 8 7s-3 7-8 7c-2 0-3-3-3-7s1-7 3-7M2 7h3M2 12h3M2 17h3'), park: P2('M12 3a9 9 0 1 0 .01 0M9.5 17V7h3.2a3 3 0 0 1 0 6H9.5'), door: P2('M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17M4 21h16M12 3v18M10 12v2M14 12v2'), bell: P2('M6 17V11a6 6 0 0 1 12 0v6l2 2H4zM10 21h4'), belt: P2('M12 3a3 3 0 1 0 .01 0M7 21c0-7 1-11 5-11s5 4 5 11M8 12l9 8'), cruise: P2('M4 17a9 9 0 1 1 16 0M12 14l4-6M19 20h-4M17 18v4'), ret: P2('M12 4a8 8 0 1 0 .01 0M8 12h8M12 8l-4 4 4 4'), kneel: P2('M3 6h18v9H3zM3 20h18M8 15v2M16 15v2M12 10v7M9.5 15l2.5 3 2.5-3'),
  };
  const ic = (g, k, x, y, z, c) => { g.save(); g.translate(x - z / 2, y - z / 2); g.scale(z / 24, z / 24); g.strokeStyle = c; g.lineWidth = 2; g.lineCap = g.lineJoin = 'round'; g.stroke(IC[k]); g.restore(); };
  const arrow = (g, x, y, d, on) => { g.fillStyle = on ? GRN : TRK; g.beginPath(); g.moveTo(x + d * 17, y); g.lineTo(x, y - 14); g.lineTo(x, y - 6); g.lineTo(x - d * 15, y - 6); g.lineTo(x - d * 15, y + 6); g.lineTo(x, y + 6); g.lineTo(x, y + 14); g.closePath(); g.fill(); if (on) { g.globalAlpha = 0.25; g.beginPath(); g.arc(x, y, 27, 0, TAU); g.fill(); g.globalAlpha = 1; } };
  const card = (g, x, y, w, h) => { g.fillStyle = CARD; rr(g, x, y, w, h, 16); g.fill(); };
  const limitSign = (g, x, y, r, n, over) => { g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.strokeStyle = '#e02f2f'; g.lineWidth = r * 0.24; g.beginPath(); g.arc(x, y, r * 0.88, 0, TAU); g.stroke(); t(g, String(n), x, y + 1, r * (n > 99 ? 0.7 : 0.9), over ? '#e02f2f' : '#14202c', 'center', 900); };
  const G4 = (y) => [['fuel', 362, y], ['temp', 516, y], ['air', 362, y + 50], ['air', 516, y + 50]]; // 작은 막대 네 개 자리
  const base = (g) => {
    const b = g.createLinearGradient(0, 0, 0, H); b.addColorStop(0, BG0); b.addColorStop(1, BG1); g.fillStyle = b; g.fillRect(0, 0, W, H);
    if (!light) { const q = g.createRadialGradient(W / 2, H * 1.15, 30, W / 2, H * 1.15, 620); q.addColorStop(0, A + '2e'); q.addColorStop(1, A + '00'); g.fillStyle = q; g.fillRect(0, 0, W, H); }
    if (kind === 'neo') { ringBase(g, 192, 196, 156, max, max > 150 ? 40 : 20, 'km/h'); if (ev) ringBase(g, 832, 196, 156, 100, 20, 'POWER %'); else ringBase(g, 832, 196, 156, 30, 5, 'x100 rpm'); card(g, 364, 62, 296, 148); }
    if (kind === 'wing') { for (const d of [-1, 1]) for (let i = 0; i < 26; i++) { g.fillStyle = TRK; wingSeg(g, d, i); } card(g, 352, 262, 320, 78); }
    if (kind === 'lane') { card(g, 22, 58, 286, 284); card(g, 716, 58, 286, 284); }
    if (kind === 'mini') { g.fillStyle = TRK; g.fillRect(512, 66, 2, 270); }
    if (cfg.label) t(g, String(cfg.label).slice(0, 14), W / 2, kind === 'lane' ? 326 : 350, 15, DIM);
  };
  // 날개 막대 한 칸 (d: -1 왼쪽 회전/출력 · 1 오른쪽 연료): 아래에서 위로 휘어 올라가요
  const wingSeg = (g, d, i) => { const k = i / 25, y = 336 - k * 262, x = 512 + d * (300 + Math.sin(k * Math.PI) * 120), w = 74 - k * 16; g.beginPath(); g.moveTo(x, y); g.lineTo(x + d * w, y - 5); g.lineTo(x + d * w, y + 1.6); g.lineTo(x, y + 6.6); g.closePath(); g.fill(); };
  { const g = face.getContext('2d'); g.setTransform(SC, 0, 0, SC, 0, 0); g.clearRect(0, 0, W, H); base(g); }

  // 다음 정류장 칸
  const stopCard = (g, s, x, y, w, big = 30) => { t(g, T(s.stop ? '다음 정류장' : '자유 운행'), x, y, 15, DIM, 'left', 700); if (s.bell) { g.fillStyle = RED; rr(g, x + w - 62, y - 14, 62, 28, 14); g.fill(); t(g, T('정차'), x + w - 31, y + 1, 16, '#fff', 'center', 900); } const [q, z] = fit(g, s.stop || T('노선 없음'), w, big, 900); t(g, q, x, y + 22 + big * 0.55, z, FG, 'left', 900); };
  // 다음 정류장 (두 줄까지 아주 크게)
  const stop2 = (g, s, x, y, w) => { t(g, T(s.stop ? '다음 정류장' : '자유 운행'), x, y, 20, DIM, 'left', 700); if (s.bell) { g.fillStyle = RED; rr(g, x + w - 74, y - 17, 74, 34, 17); g.fill(); t(g, T('정차'), x + w - 37, y + 1, 21, '#fff', 'center', 900); }
    const n = s.stop || T('노선 없음'); g.font = `900 40px ${F}`; if (g.measureText(n).width <= w * 1.12) { const [q, z] = fit(g, n, w, 44, 900); t(g, q, x, y + 66, z, FG, 'left', 900); return; }
    let k = n.length; g.font = `900 36px ${F}`; while (k > 1 && g.measureText(n.slice(0, k)).width > w) k--; const br = n.slice(0, k).search(/[.(/][^.(/]*$/); if (br > 2) k = br; t(g, n.slice(0, k), x, y + 48, 36, FG, 'left', 900); const [q, z] = fit(g, n.slice(k).replace(/^[./]/, ''), w, 36, 900); t(g, q, x, y + 91, z, FG, 'left', 900); };
  const small = (g, st, s, y) => { // 연료 · 수온 · 공기 1 · 2
    const V = [[ev ? 'bat' : 'fuel', st.fN / 100, st.fN < 15 ? AMB : A, Math.round(st.fN) + '%'], ['temp', (st.tN - 40) / 80, st.tN > 108 ? RED : B, Math.round(st.tN) + '°'], ['air', st.a1N / 10, st.a1N < 6.5 ? RED : GRN, st.a1N.toFixed(1)], ['air', st.a2N / 10, st.a2N < 6.5 ? RED : GRN, st.a2N.toFixed(1)]];
    G4(y).forEach(([, x, yy], i) => { ic(g, V[i][0], x + 14, yy, 27, DIM); t(g, V[i][3], x + 36, yy - 4, 24, FG, 'left', 900); bar(g, x + 36, yy + 14, 104, 8, V[i][1], V[i][2]); });
  };
  const lamps = (g, st, s) => { // 아래 경고등 줄: 켜진 것은 또렷하게, 꺼진 것은 흐리게
    const L = [['belt', s.kmh > 2 && !s.belt, RED], ['park', s.park, RED], ['air', st.air1 < 6.5 || st.air2 < 6.5, RED], ['door', s.doorF || s.doorR, AMB], ['bell', s.bell, RED], ['lamp', s.lights, '#4b9bff'], [ev ? 'bat' : 'fuel', s.fuel < 15, AMB], ['kneel', !!s.kneel, AMB], ['ret', !!s.ret || ((s.brake || 0) > 0.15 && Math.abs(s.kmh) > 8), GRN], ['cruise', !!s.cruise, GRN]];
    L.forEach(([k, on, c], i) => { const x = W / 2 + (i - (L.length - 1) / 2) * 52; if (on) { g.globalAlpha = 0.17; g.fillStyle = c; g.beginPath(); g.arc(x, 374, 22, 0, TAU); g.fill(); g.globalAlpha = 1; } ic(g, k, x, 374, 29, on ? c : TRK); });
  };
  const clockOf = (s) => { const h = s.hour ?? new Date().getHours() + new Date().getMinutes() / 60; return `${String(Math.floor(h) % 24).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`; };
  const top = (g, s) => { arrow(g, 404, 32, -1, s.blinkL); arrow(g, 620, 32, 1, s.blinkR); t(g, clockOf(s), 490, 33, 30, FG, 'center', 800); t(g, `${Math.round(s.outTemp ?? 18)}°`, 562, 34, 23, DIM, 'center', 700); };
  const prnd = (g, s, x, y, gap = 30, z = 22) => { const G0 = String(s.gear || 'N'), one = s.park ? 'P' : /^\d/.test(G0) ? 'D' : G0[0]; ['P', 'R', 'N', 'D'].forEach((k, i) => { const on = k === one; if (on) { g.fillStyle = k === 'R' ? RED : A; rr(g, x + i * gap - gap * 0.46, y - z * 0.72, gap * 0.92, z * 1.44, 7); g.fill(); } t(g, k, x + i * gap, y + 1, z, on ? (light || k === 'R' ? '#fff' : '#06101a') : DIM, 'center', 900); }); };
  return (g, st, s, clean) => {
    const v = Math.round(st.spdN), over = s.limit && Math.abs(s.kmh) > s.limit + 3, vc = over ? RED : FG, gear = String(s.gear || 'N'), rk = ev ? Math.abs(st.rpmN) / 100 : st.rpmN / 30, regen = ev && st.rpmN < -1, rc = regen ? [GRN, GRN] : !ev && st.rpmN > 24 ? [RED, B] : [A, B];
    if (kind === 'neo') {
      top(g, s); ring(g, 192, 196, 156, st.spdN / max, over ? RED : A, over ? AMB : B); t(g, String(v), 192, 190, v > 99 ? 92 : 104, vc, 'center', 900);
      ring(g, 832, 196, 156, rk, ...rc); t(g, gear, 832, 186, gear.length > 1 ? 88 : 104, gear[0] === 'R' ? RED : FG, 'center', 900); t(g, ev ? (regen ? T('충전 중') : Math.round(st.rpmN) + '%') : Math.round(st.rpmN * 100) + ' rpm', 832, 296, 22, regen ? GRN : FG, 'center', 800);
      if (s.limit) limitSign(g, 192, 302, 25, s.limit, over);
      stop2(g, s, 382, 90, 260);
      small(g, st, s, 246); lamps(g, st, s);
    } else if (kind === 'wing') {
      const n1 = Math.round(cl(rk) * 26), n2 = Math.round(cl(st.fN / 100) * 26);
      for (let i = 0; i < n1; i++) { g.fillStyle = !ev && i > 20 ? RED : regen ? GRN : A; g.globalAlpha = 0.55 + 0.45 * i / 26; wingSeg(g, -1, i); } for (let i = 0; i < n2; i++) { g.fillStyle = st.fN < 15 ? AMB : B; g.globalAlpha = 0.55 + 0.45 * i / 26; wingSeg(g, 1, i); } g.globalAlpha = 1;
      top(g, s); t(g, String(v), 512, 142, 168, vc, 'center', 900); t(g, 'km/h', 512, 226, 20, DIM, 'center', 700);
      if (s.limit) limitSign(g, 698, 100, 27, s.limit, over); t(g, gear, 326, 100, 54, gear[0] === 'R' ? RED : A, 'center', 900);
      t(g, ev ? 'POWER' : 'RPM', 92, 50, 17, DIM, 'center', 700); t(g, ev ? Math.round(st.rpmN) + '%' : String(Math.round(st.rpmN * 100)), 92, 80, 28, FG, 'center', 900); ic(g, ev ? 'bat' : 'fuel', 932, 48, 24, DIM); t(g, Math.round(st.fN) + '%', 932, 80, 28, st.fN < 15 ? AMB : FG, 'center', 900);
      stopCard(g, s, 370, 286, 284, 27); t(g, `AIR ${st.a1N.toFixed(1)}`, 244, 200, 18, st.a1N < 6.5 ? RED : DIM, 'center', 700); t(g, `AIR ${st.a2N.toFixed(1)}`, 244, 226, 18, st.a2N < 6.5 ? RED : DIM, 'center', 700); t(g, `${Math.round(st.tN)}°C`, 780, 200, 18, DIM, 'center', 700); t(g, `${st.trip.toFixed(1)} km`, 780, 226, 18, DIM, 'center', 700); lamps(g, st, s);
    } else if (kind === 'lane') { // 가운데 앞길: 달리는 만큼 차선이 흘러오고, 둘레 차(앞 · 옆 · 뒤)가 실제 자리 · 실제 색으로 보여요
      // 길이 방향 u (m, 화면 맨 아래가 0 · 내 차 가운데가 u0), 옆 방향 m (m, 오른쪽이 +). 멀수록 위로 · 작게
      const vy = 82, by = 352, U = 16, u0 = 13, LW = 3.3, K = (u) => 1 / (1 + Math.max(0, u) / U), Y = (k) => vy + (by - vy) * k, S = (k) => 6 + 35 * k;
      const ln = s.lanes || [1, 1, 0], nl = Math.min(3, ln[0]), nr = Math.min(3, ln[1]), mL = -(nl + 0.5) * LW, mR = (nr + 0.5) * LW, WH = light ? '#ffffff' : '#e6eef7';
      const pan = Math.max(-1, Math.min(1, (nl - nr) / 2)) * LW * 0.6, X = (m, k) => 512 + (m + pan) * S(k); // 차로가 한쪽에 더 많으면 그쪽이 보이게 살짝 옮겨요
      const quad = (m0, m1, ua, ub) => { const ka = K(ua), kb = K(ub); g.beginPath(); g.moveTo(X(m0, kb), Y(kb)); g.lineTo(X(m1, kb), Y(kb)); g.lineTo(X(m1, ka), Y(ka)); g.lineTo(X(m0, ka), Y(ka)); g.closePath(); };
      const mix = (n, w, f) => { const r = (n >> 16) & 255, gg = (n >> 8) & 255, b = n & 255, q = (c) => Math.round(c + (w - c) * f); return `rgb(${q(r)},${q(gg)},${q(b)})`; };
      g.save(); g.beginPath(); g.rect(312, 58, 400, 296); g.clip(); // (양옆 칸을 덮지 않게 가운데 칸 안에만)
      g.fillStyle = light ? '#dfe7ee' : 'rgba(255,255,255,.035)'; quad(-60, 60, 0, 1e6); g.fill(); // 길 밖 땅
      if (!ln[2]) { g.fillStyle = light ? '#c3ccd6' : 'rgba(255,255,255,.075)'; quad(mL - LW * 2, mL, 0, 1e6); g.fill(); } // 가운데 선 너머 맞은편 찻길
      else { g.fillStyle = light ? '#eef2f5' : 'rgba(255,255,255,.085)'; quad(mL - 1.7, mL, 0, 1e6); g.fill(); } // 왼쪽 길가
      g.fillStyle = light ? '#eef2f5' : 'rgba(255,255,255,.085)'; quad(mR, mR + 1.9, 0, 1e6); g.fill(); // 오른쪽 인도
      g.fillStyle = light ? '#cbd4de' : 'rgba(255,255,255,.115)'; quad(mL, mR, 0, 1e6); g.fill(); // 내 쪽 찻길
      const q = g.createLinearGradient(0, vy, 0, by); q.addColorStop(0, A + '00'); q.addColorStop(1, A + (s.cruise ? 'a8' : '46')); g.fillStyle = q; quad(-LW / 2, LW / 2, 0, 1e6); g.fill(); // 내 차로
      const line = (m, ua, ub, c, wd = 0.17) => { const ka = K(ua), kb = K(ub); g.strokeStyle = c; g.lineWidth = Math.max(1, wd * S((ka + kb) / 2)); g.beginPath(); g.moveTo(X(m, ka), Y(ka)); g.lineTo(X(m, kb), Y(kb)); g.stroke(); };
      const off = (st.odo * 1000) % 12;
      for (let b = -nl; b <= nr + 1; b++) { const m = (b - 0.5) * LW; // 차로 사이는 점선, 길 끝은 실선 (왼쪽 끝은 노란 가운데 선)
        if (b === -nl) { if (ln[2]) line(m, 0, 1e6, WH); else { line(m - 0.14, 0, 1e6, '#f6c531', 0.13); line(m + 0.14, 0, 1e6, '#f6c531', 0.13); } }
        else if (b === nr + 1) line(m, 0, 1e6, WH); else for (let j = 0; j < 11; j++) { const ua = j * 12 - off, ub = ua + 5; if (ub > 0.3 && ua < 118) line(m, Math.max(0, ua), ub, WH); } }
      // 차 한 대: 뒤에서 내려다본 모습 (바퀴 · 몸 · 지붕 · 뒷유리 · 등). glow 를 주면 바닥에 그 색 빛
      const veh = (lat, uc, len, wid, tall, col, o = {}) => {
        const ur = Math.max(0.15, uc - len / 2), uf = uc + len / 2; if (uf < 1.2 || ur > 104) return null;
        const hgt = tall ? 3.0 : 1.45, kr = K(ur), kf = K(uf), sr = S(kr), sf = S(kf), xr = X(lat, kr), xf = X(lat, kf), yr = Y(kr), yf = Y(kf), hr = hgt * sr * 0.36, hf = hgt * sf * 0.36, wr = (wid * sr) / 2, wf = (wid * sf) / 2, sd = lat + pan < -0.4 ? 1 : lat + pan > 0.4 ? -1 : 0, R = Math.min(tall ? 6 : 9, wr * 0.3);
        const body = mix(col, 0, 0), roof = mix(col, 255, 0.3), side = mix(col, 0, 0.3), dark = mix(col, 0, 0.55);
        if (o.glow) { g.fillStyle = o.glow; g.globalAlpha = 0.45; g.beginPath(); g.ellipse(xr, yr - 1, wr * 1.32, Math.max(5, wr * 0.34), 0, 0, TAU); g.fill(); g.globalAlpha = 1; }
        g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(xr, yr + 1, wr * 1.1, Math.max(2, wr * 0.17), 0, 0, TAU); g.fill();
        g.fillStyle = '#15181d'; const ww = Math.max(2, wr * 0.3), wh = Math.max(2, hr * 0.3); rr(g, xr - wr * 0.96, yr - wh * 0.8, ww, wh, 2); g.fill(); rr(g, xr + wr * 0.96 - ww, yr - wh * 0.8, ww, wh, 2); g.fill(); // 바퀴
        if (sd) { g.fillStyle = side; g.beginPath(); g.moveTo(xr + sd * wr, yr - hr * 0.1); g.lineTo(xr + sd * wr, yr - hr); g.lineTo(xf + sd * wf, yf - hf); g.lineTo(xf + sd * wf, yf - hf * 0.1); g.closePath(); g.fill(); }
        g.fillStyle = roof; g.beginPath(); g.moveTo(xr - wr, yr - hr); g.lineTo(xr + wr, yr - hr); g.lineTo(xf + wf, yf - hf); g.lineTo(xf - wf, yf - hf); g.closePath(); g.fill();
        if (tall && yr - yf > 14) { g.fillStyle = mix(col, 255, 0.55); const m1 = 0.3, m2 = 0.62, lx = (f) => xr + (xf - xr) * f, ly = (f) => yr - hr + (yf - hf - yr + hr) * f, lw = (f) => wr + (wf - wr) * f; g.beginPath(); g.moveTo(lx(m1) - lw(m1) * 0.4, ly(m1)); g.lineTo(lx(m1) + lw(m1) * 0.4, ly(m1)); g.lineTo(lx(m2) + lw(m2) * 0.4, ly(m2)); g.lineTo(lx(m2) - lw(m2) * 0.4, ly(m2)); g.closePath(); g.fill(); } // 버스 지붕 에어컨
        g.fillStyle = body; rr(g, xr - wr, yr - hr, wr * 2, hr * 0.94, R); g.fill();
        g.fillStyle = dark; rr(g, xr - wr, yr - hr * 0.2, wr * 2, hr * 0.14, 2); g.fill(); // 범퍼
        g.fillStyle = o.glass || (light ? '#33475c' : '#0f1a27'); rr(g, xr - wr * 0.8, yr - hr * 0.9, wr * 1.6, hr * (tall ? 0.42 : 0.36), Math.min(5, wr * 0.16)); g.fill(); g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(xr - wr * 0.72, yr - hr * 0.86, wr * 0.5, Math.max(1, hr * 0.06));
        const lw = Math.max(2, wr * 0.3), lh = Math.max(2, hr * 0.16), ly2 = yr - hr * 0.42; g.fillStyle = o.lamp || '#a3382f'; rr(g, xr - wr * 0.94, ly2, lw, lh, 1.5); g.fill(); rr(g, xr + wr * 0.94 - lw, ly2, lw, lh, 1.5); g.fill();
        if (o.bl) { g.fillStyle = AMB; rr(g, xr - wr * 1.04, ly2 - lh * 1.6, lw, lh * 1.3, 2); g.fill(); } if (o.br) { g.fillStyle = AMB; rr(g, xr + wr * 1.04 - lw, ly2 - lh * 1.6, lw, lh * 1.3, 2); g.fill(); }
        if (o.ring) { g.strokeStyle = o.ring; g.lineWidth = 2.5; rr(g, xr - wr - 2, yr - hr - 2, wr * 2 + 4, hr * 0.94 + 4, R + 2); g.stroke(); }
        return [xr, yr - hr, wr, yr, xf, yf - hf];
      };
      const me = { lat: 0, u: u0, len: s.len || 11, wid: s.wid || 2.5 }, vm = Math.abs(s.kmh || 0) / 3.6, A_ = s.around || [], cars = []; let sideL = 0, sideR = 0, lead = null;
      for (let i = 0; i + 6 < A_.length; i += 7) {
        const f = A_[i + 5], cross = f & 4, c = { lat: A_[i], al: A_[i + 1], len: cross ? A_[i + 3] : A_[i + 2], wid: cross ? A_[i + 2] : A_[i + 3], v: A_[i + 4], tall: f & 1, on: f & 2, brk: f & 8, col: A_[i + 6] >= 0 ? A_[i + 6] : f & 1 ? 0x4f8fd6 : 0xaeb8c4, lv: 0 };
        c.u = u0 + c.al; const gap = Math.abs(c.al) - (c.len + me.len) / 2, same = Math.abs(c.lat) < 1.75, adj = !same && Math.abs(c.lat) < 5.2;
        if (same && !c.on && c.al > 0) { const cl2 = vm - c.v, ttc = cl2 > 0.4 ? gap / cl2 : 99; c.lv = gap < 1.2 + vm * 0.25 || ttc < 1.6 ? 2 : (gap < 3 + vm * 0.9 && (cl2 > 0.4 || vm > 2)) || ttc < 3.4 ? 1 : 0; c.gap = gap; if (!lead || gap < lead.gap) lead = c; } // 앞차: 가까울수록 주황 → 빨강
        else if (same && !c.on) { const cl2 = c.v - vm, ttc = cl2 > 0.4 ? gap / cl2 : 99; c.lv = ttc < 1.6 ? 2 : ttc < 3.6 || (gap < 2.5 && vm > 2) ? 1 : 0; } // 뒤차: 빠르게 붙으면
        else if (adj && !c.on) { const d = c.lat < 0 ? -1 : 1, bl = d < 0 ? s.blinkL : s.blinkR, cl2 = c.v - vm, near = gap < 2.5, come = c.al < 0 && cl2 > 0.6 && gap / cl2 < 3.2; c.lv = near || come ? (bl ? 2 : near ? 1 : 0) : 0; if (c.lv) { if (d < 0) sideL = Math.max(sideL, c.lv); else sideR = Math.max(sideR, c.lv); } } // 옆차: 나란히 있으면 주황, 그쪽 깜빡이를 켰으면 빨강
        cars.push(c);
      }
      // 옆 차로 사각지대 띠: 차가 있으면 그 차로 내 옆자리가 주황 · 빨강으로 물들어요. 깜빡이를 켰는데 비어 있으면 초록 갈매기표
      for (const [d, lv, bl, has] of [[-1, sideL, s.blinkL, nl > 0], [1, sideR, s.blinkR, nr > 0]]) {
        if (lv) { g.fillStyle = lv > 1 ? RED : AMB; g.globalAlpha = 0.34; quad(d * LW * 0.5, d * LW * 1.5, u0 - me.len / 2 - 3, u0 + me.len / 2 + 3); g.fill(); g.globalAlpha = 1; }
        else if (bl && has) { g.strokeStyle = GRN; g.lineCap = 'round'; g.lineJoin = 'round'; for (let j = 0; j < 3; j++) { const u = u0 + 1 + j * 5.5, ka = K(u), kb = K(u + 3.2); g.lineWidth = Math.max(2, 0.34 * S(ka)); g.globalAlpha = 0.9 - j * 0.22; g.beginPath(); g.moveTo(X(d * LW * 0.55, ka), Y(ka)); g.lineTo(X(d * LW, kb), Y(kb)); g.lineTo(X(d * LW * 1.45, ka), Y(ka)); g.stroke(); } g.globalAlpha = 1; }
      }
      if (s.stopD > 0) { // 🚏 다가오는 정류장: 오른쪽 길가에 표지판이 서서 다가와요
        const k = K(u0 + s.stopD + me.len / 2), x = X(mR + 1.0, k), y = Y(k), sc = S(k) / 20; g.fillStyle = light ? '#6c7d8f' : '#b9c6d4'; g.fillRect(x - 1.5 * sc, y - 40 * sc, 3 * sc, 40 * sc);
        g.fillStyle = A; rr(g, x - 11 * sc, y - 58 * sc, 22 * sc, 22 * sc, 6 * sc); g.fill(); g.fillStyle = '#fff'; rr(g, x - 6 * sc, y - 53 * sc, 12 * sc, 9 * sc, 2 * sc); g.fill(); g.fillRect(x - 5 * sc, y - 43 * sc, 3 * sc, 3 * sc); g.fillRect(x + 2 * sc, y - 43 * sc, 3 * sc, 3 * sc);
        g.fillStyle = A; g.globalAlpha = 0.45; quad(mR - 0.25, mR + 0.25, u0 + s.stopD - 6 + me.len / 2, u0 + s.stopD + 6 + me.len / 2); g.fill(); g.globalAlpha = 1; }
      me.o = u0; for (const c of cars) c.o = c.u - (c === lead && c.gap < 9 ? 60 : 0); // 바짝 붙은 앞차는 내 차 지붕에 가리지 않게 맨 나중에 그려요
      cars.push(me); cars.sort((a, b) => b.o - a.o);
      const myCol = s.col >= 0 ? s.col : light ? 0x35506e : 0xe6edf5;
      for (const c of cars) {
        if (c === me) veh(0, u0, me.len, me.wid, s.isBus !== false, myCol, { lamp: (s.brake || 0) > 0.05 ? '#ff3b30' : '#a3382f', bl: s.blinkL, br: s.blinkR, ring: A, glass: light ? '#2c4258' : '#0d1722' });
        else {
          const wc = c.lv > 1 ? RED : c.lv ? AMB : null, r = veh(c.lat, c.u, c.len, c.wid, c.tall, c.col, { glow: wc, ring: wc, lamp: c.on ? '#fff3c4' : c.brk ? '#ff3b30' : '#a3382f' });
          if (r && c === lead && c.gap < 90) { const tx = Math.max(0, Math.round(c.gap)) + 'm'; g.fillStyle = c.lv > 1 ? RED : c.lv ? AMB : light ? 'rgba(20,40,70,.78)' : 'rgba(4,10,18,.78)'; rr(g, r[4] - 23, r[5] - 31, 46, 22, 11); g.fill(); t(g, tx, r[4], r[5] - 15, 15, c.lv === 1 ? '#231400' : '#ffffff', 'center', 800); }
        }
      }
      { const fg2 = g.createLinearGradient(0, vy - 2, 0, vy + 46); fg2.addColorStop(0, BG0); fg2.addColorStop(1, BG0 + '00'); g.fillStyle = fg2; g.fillRect(312, 58, 400, vy + 46 - 58); } // 먼 곳은 안개처럼 흐려져요
      g.restore();
      top(g, s); t(g, String(v), 150, 138, v > 99 ? 104 : 122, vc, 'center', 900); t(g, 'km/h', 150, 208, 19, DIM, 'center', 700); if (s.limit) limitSign(g, 268, 98, 25, s.limit, over); prnd(g, s, 104, 250, 34, 24); bar(g, 44, 300, 242, 11, rk, rc[0]); t(g, ev ? 'POWER' : 'RPM', 44, 324, 14, DIM, 'left', 700); t(g, ev ? Math.round(st.rpmN) + '%' : String(Math.round(st.rpmN * 100)), 286, 324, 15, FG, 'right', 800);
      stopCard(g, s, 736, 86, 246, 28); [[ev ? 'bat' : 'fuel', st.fN / 100, st.fN < 15 ? AMB : A, Math.round(st.fN) + '%'], ['temp', (st.tN - 40) / 80, st.tN > 108 ? RED : B, Math.round(st.tN) + '°'], ['air', st.a1N / 10, st.a1N < 6.5 ? RED : GRN, st.a1N.toFixed(1)], ['air', st.a2N / 10, st.a2N < 6.5 ? RED : GRN, st.a2N.toFixed(1)]].forEach((V, i) => { const y = 178 + i * 40; ic(g, V[0], 746, y, 21, DIM); bar(g, 768, y - 5, 150, 10, V[1], V[2]); t(g, V[3], 982, y, 18, FG, 'right', 800); }); lamps(g, st, s);
    } else { // mini
      top(g, s); t(g, String(v), 214, 176, v > 99 ? 170 : 196, vc, 'center', 900); t(g, 'km/h', 420, 226, 22, DIM, 'center', 700); if (s.limit) limitSign(g, 420, 136, 32, s.limit, over); bar(g, 52, 292, 420, 14, st.spdN / max, over ? RED : A); prnd(g, s, 70, 332, 36, 24); t(g, ev ? Math.round(st.rpmN) + '%' : Math.round(st.rpmN * 100) + ' rpm', 472, 334, 19, DIM, 'right', 700);
      stopCard(g, s, 552, 100, 420, 44); [['연료', Math.round(st.fN) + '%', st.fN / 100, st.fN < 15 ? AMB : A], ['수온', Math.round(st.tN) + '°C', (st.tN - 40) / 80, B], ['공기압', st.a1N.toFixed(1), st.a1N / 10, st.a1N < 6.5 ? RED : GRN]].forEach((V, i) => { const x = 552 + i * 146; t(g, T(i || !ev ? V[0] : '배터리'), x, 206, 16, DIM, 'left', 700); t(g, V[1], x, 240, 32, FG, 'left', 900); bar(g, x, 266, 122, 9, V[2], V[3]); });
      t(g, T(s.doorF || s.doorR ? '문 열림' : '문 닫힘'), 552, 316, 19, s.doorF || s.doorR ? AMB : DIM, 'left', 800); t(g, `TRIP ${st.trip.toFixed(1)} km`, 972, 316, 19, DIM, 'right', 700); lamps(g, st, s);
    }
  };
}
export const neoAcc = (cfg) => cfg.accent || (PAL[cfg.style] || PAL.neo)[0];

// 🚗 승용차 액정 계기판 (512 × 256 칸): 속도 고리 · 출력(회전) 고리 · 가운데 기어. 낮에는 밝은 화면, 밤 · 전조등엔 어두운 화면
export function drawCarNeo(g, s, acc, day) {
  const C = day ? { a: '#f7f9fb', b: '#dbe3ea', fg: '#142130', dim: '#66788a', trk: 'rgba(20,45,75,.12)', card: 'rgba(20,45,75,.05)' } : { a: '#101927', b: '#04070c', fg: '#ffffff', dim: '#8a9db3', trk: 'rgba(255,255,255,.11)', card: 'rgba(255,255,255,.05)' };
  const A = day && /^#(..)(..)(..)$/.test(acc) ? mix(acc, 0.72) : acc, RED = '#ff4438', GRN = '#22c96b', AMB = '#ffae2b';
  g.save(); g.scale(0.5, 0.5); const W = 1024, H = 512, b = g.createLinearGradient(0, 0, 0, H); b.addColorStop(0, C.a); b.addColorStop(1, C.b); g.fillStyle = b; g.fillRect(0, 0, W, H);
  if (!day) { const q = g.createRadialGradient(W / 2, H * 1.1, 20, W / 2, H * 1.1, 640); q.addColorStop(0, acc + '30'); q.addColorStop(1, acc + '00'); g.fillStyle = q; g.fillRect(0, 0, W, H); }
  const t = (x, X, Y, z, c = C.fg, al = 'center', w = 800) => { g.fillStyle = c; g.font = `${w} ${z}px ${F}`; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(x, X, Y); };
  const A0 = Math.PI * 0.78, SW = Math.PI * 1.44, R = 178;
  const ring = (cx, cy, k, mx, step, c1, c2, div = 1) => {
    g.lineCap = 'round'; g.strokeStyle = C.trk; g.lineWidth = 20; g.beginPath(); g.arc(cx, cy, R, A0, A0 + SW); g.stroke();
    for (let v = 0; v <= mx + 1e-6; v += step / 2) { const a = A0 + SW * v / mx, big = Math.abs(v / step - Math.round(v / step)) < 1e-6, r1 = R - 18, r2 = r1 - (big ? 13 : 6); g.lineCap = 'butt'; g.strokeStyle = big ? C.fg : C.dim; g.globalAlpha = big ? 0.8 : 0.4; g.lineWidth = big ? 3 : 2; g.beginPath(); g.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); g.stroke(); g.globalAlpha = 1; if (big) t(String(Math.round(v / div)), cx + Math.cos(a) * (R - 52), cy + Math.sin(a) * (R - 52), 22, C.dim, 'center', 700); }
    k = cl(k); if (k > 0.004) { const a = A0 + SW * k, q = g.createLinearGradient(cx - R, cy + R * 0.5, cx + R, cy - R * 0.6); q.addColorStop(0, c2); q.addColorStop(1, c1); g.lineCap = 'round'; g.globalAlpha = 0.2; g.strokeStyle = c1; g.lineWidth = 38; g.beginPath(); g.arc(cx, cy, R, A0, a); g.stroke(); g.globalAlpha = 1; g.strokeStyle = q; g.lineWidth = 20; g.beginPath(); g.arc(cx, cy, R, A0, a); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(cx + Math.cos(a) * R, cy + Math.sin(a) * R, 8, 0, TAU); g.fill(); }
  };
  if (!Number.isFinite(s.fuel)) s = { ...s, fuel: 100 }; const v = Math.round(Math.abs(s.kmh)), over = s.limit && v > s.limit + 3, pw = Math.max(0, s.power || 0) * 100;
  ring(222, 262, v / 240, 240, 40, over ? RED : A, over ? AMB : '#3f7bff'); t(String(v), 222, 258, v > 99 ? 104 : 122, over ? RED : C.fg, 'center', 900); t('km/h', 222, 340, 26, C.dim, 'center', 700);
  if (s.ev) ring(802, 262, pw / 100, 100, 20, A, '#24c9a0'); else ring(802, 262, s.rpm / 8000, 8, 1, s.rpm > 6200 ? RED : A, '#3f7bff');
  t(s.ev ? Math.round(pw) + '%' : (s.rpm / 1000).toFixed(1), 802, 256, 84, C.fg, 'center', 900); t(s.ev ? 'POWER' : 'x1000 rpm', 802, 322, 24, C.dim, 'center', 700);
  const arrow = (x, d, on) => { g.fillStyle = on ? GRN : C.trk; g.beginPath(); g.moveTo(x + d * 22, 52); g.lineTo(x, 33); g.lineTo(x, 44); g.lineTo(x - d * 18, 44); g.lineTo(x - d * 18, 60); g.lineTo(x, 60); g.lineTo(x, 71); g.closePath(); g.fill(); }; arrow(420, -1, s.blinkL); arrow(604, 1, s.blinkR);
  const h = s.hour ?? 12; t(`${String(Math.floor(h) % 24).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`, 512, 54, 38, C.fg, 'center', 800);
  g.fillStyle = C.card; rr(g, 424, 104, 176, 292, 26); g.fill(); const gr = String(s.gear || 'N'), one = s.park ? 'P' : /^\d/.test(gr) ? 'D' : gr[0];
  t(s.park ? 'P' : gr, 512, 172, gr.length > 1 ? 78 : 96, one === 'R' ? RED : A, 'center', 900); ['P', 'R', 'N', 'D'].forEach((k, i) => t(k, 458 + i * 36, 244, 24, k === one ? C.fg : C.dim, 'center', k === one ? 900 : 700));
  if (s.limit) { g.fillStyle = '#fff'; g.beginPath(); g.arc(512, 328, 42, 0, TAU); g.fill(); g.strokeStyle = '#e02f2f'; g.lineWidth = 10; g.beginPath(); g.arc(512, 328, 37, 0, TAU); g.stroke(); t(String(s.limit), 512, 330, s.limit > 99 ? 30 : 38, '#14202c', 'center', 900); }
  const fc = s.fuel < 15 ? RED : A; g.fillStyle = C.trk; rr(g, 412, 424, 200, 14, 7); g.fill(); g.fillStyle = fc; rr(g, 412, 424, Math.max(14, 200 * cl(s.fuel / 100)), 14, 7); g.fill(); t(`${s.ev ? '🔋' : '⛽'} ${Math.round(s.fuel)}%`, 512, 468, 28, s.fuel < 15 ? RED : C.fg, 'center', 800);
  const lamp = (x, on, c, k) => { if (on) t(k, x, 470, 32, c, 'center', 900); }; lamp(222, s.lights, '#4b9bff', '◉ LIGHT'); lamp(802, s.park, RED, 'Ⓟ PARK');
  g.restore();
}
// 🚗 두 고리 + 가운데 주행 정보 계기판 (512 × 256 칸): 왼쪽 속도(아래 연료 · 주행 가능 거리), 오른쪽 회전수(아래 수온), 가운데 이번 주행 거리 · 시간 · 연비, 아래 바깥 기온 · 기어
export function drawCarDuo(g, s, acc, T = (x) => x) {
  if (!Number.isFinite(s.fuel)) s = { ...s, fuel: 100 }; const FG = '#f4f7fa', DIM = '#8c99a7', TRK = 'rgba(255,255,255,.14)', RED = '#ff4438', GRN = '#2fd46f', AMB = '#ffb02e', PI = Math.PI;
  g.save(); g.scale(0.5, 0.5); const W = 1024, H = 512, b = g.createLinearGradient(0, 0, 0, H); b.addColorStop(0, '#0e1217'); b.addColorStop(1, '#030507'); g.fillStyle = b; g.fillRect(0, 0, W, H);
  const t = (x, X, Y, z, c = FG, al = 'center', w = 800) => { g.fillStyle = c; g.font = `${w} ${z}px ${F}`; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(x, X, Y); return g.measureText(x).width; };
  const R = 152, A0 = PI * 0.7, SW = PI * 1.6, LX = 214, RX = 810, CY = 244;
  const ring = (cx, k, col, head) => { // 가는 고리: 아래가 열려 있고, 값만큼 빛나요
    const q = g.createRadialGradient(cx, CY, R * 0.55, cx, CY, R * 1.12); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(1, col + '1c'); g.fillStyle = q; g.beginPath(); g.arc(cx, CY, R * 1.12, 0, TAU); g.fill();
    g.lineCap = 'round'; g.strokeStyle = TRK; g.lineWidth = 5; g.beginPath(); g.arc(cx, CY, R, A0, A0 + SW); g.stroke();
    for (let i = 0; i <= 12; i++) { const a = A0 + SW * i / 12; g.fillStyle = i % 3 ? 'rgba(255,255,255,.2)' : 'rgba(255,255,255,.5)'; g.beginPath(); g.arc(cx + Math.cos(a) * (R - 15), CY + Math.sin(a) * (R - 15), i % 3 ? 2 : 3, 0, TAU); g.fill(); }
    k = cl(k); const a = A0 + SW * Math.max(k, 0.012); g.globalAlpha = 0.22; g.strokeStyle = head || col; g.lineWidth = 26; g.beginPath(); g.arc(cx, CY, R, Math.max(A0, a - 0.5), a); g.stroke(); g.globalAlpha = 1;
    g.strokeStyle = col; g.lineWidth = 10; g.beginPath(); g.arc(cx, CY, R, A0, a); g.stroke(); if (head) { g.strokeStyle = head; g.beginPath(); g.arc(cx, CY, R, Math.max(A0, a - 0.2), a); g.stroke(); }
  };
  const under = (cx, k, l, r, col) => { // 고리 아래 열린 자리의 작은 눈금: 왼쪽 끝 ~ 오른쪽 끝
    const a1 = PI * 0.635, a2 = PI * 0.365; g.lineCap = 'round'; g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 5; g.beginPath(); g.arc(cx, CY, R, a1, a2, true); g.stroke();
    g.strokeStyle = col; g.lineWidth = 6; g.beginPath(); g.arc(cx, CY, R, a1, a1 - (a1 - a2) * cl(k, 0.03, 1), true); g.stroke();
    t(l, cx + Math.cos(a1) * (R - 27), CY + Math.sin(a1) * (R - 27), 17, DIM, 'center', 800); t(r, cx + Math.cos(a2) * (R - 27), CY + Math.sin(a2) * (R - 27), 17, DIM, 'center', 800);
  };
  const v = Math.round(Math.abs(s.kmh)), over = s.limit && v > s.limit + 3, pw = Math.max(0, s.power || 0) * 100, low = s.fuel < 15;
  ring(LX, v / 220, over ? RED : acc); t(String(v), LX, CY - 18, v > 99 ? 92 : 104, over ? RED : FG, 'center', 800); t('km/h', LX, CY + 42, 21, DIM, 'center', 600);
  under(LX, s.fuel / 100, 'E', 'F', low ? AMB : FG); t(`${s.ev ? '🔋' : '⛽'} ${Math.round(s.fuel * (s.ev ? 4.6 : 6.2))} km`, LX, CY + 84, 20, low ? AMB : FG, 'center', 700);
  if (s.ev) { ring(RX, pw / 100, '#d9dfe5', GRN); t(Math.round(pw) + '%', RX, CY - 18, 84, FG, 'center', 800); t('POWER', RX, CY + 42, 21, DIM, 'center', 600); }
  else { ring(RX, s.rpm / 8000, '#d9dfe5', s.rpm > 6200 ? RED : AMB); t((s.rpm / 1000).toFixed(1), RX, CY - 18, 92, FG, 'center', 800); t('x1000 rpm', RX, CY + 42, 21, DIM, 'center', 600); under(RX, 0.5, 'C', 'H', FG); t('🌡', RX, CY + 86, 20, FG); }
  // 위쪽 알림등
  const ar = (x, d, on) => { g.fillStyle = on ? GRN : 'rgba(255,255,255,.1)'; g.beginPath(); g.moveTo(x + d * 20, 40); g.lineTo(x, 22); g.lineTo(x, 32); g.lineTo(x - d * 16, 32); g.lineTo(x - d * 16, 48); g.lineTo(x, 48); g.lineTo(x, 58); g.closePath(); g.fill(); }; ar(406, -1, s.blinkL); ar(618, 1, s.blinkR);
  if (s.lights) { g.strokeStyle = GRN; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.arc(492, 40, 11, -PI / 2, PI / 2); g.closePath(); g.stroke(); for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(474, 40 + i * 9); g.lineTo(462, 44 + i * 9); g.stroke(); } }
  if (s.park) { g.strokeStyle = RED; g.lineWidth = 3.5; g.beginPath(); g.arc(540, 40, 14, 0, TAU); g.stroke(); t('P', 540, 41, 19, RED, 'center', 900); }
  if (s.limit) { g.fillStyle = '#fff'; g.beginPath(); g.arc(420, 104, 30, 0, TAU); g.fill(); g.strokeStyle = '#e02f2f'; g.lineWidth = 7; g.beginPath(); g.arc(420, 104, 26, 0, TAU); g.stroke(); t(String(s.limit), 420, 106, s.limit > 99 ? 21 : 27, '#14202c', 'center', 900); }
  if (s.cruise) { t('◎', 596, 98, 26, AMB, 'center', 800); t(String(Math.round(s.cruise)), 596, 124, 17, AMB, 'center', 800); }
  g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 2; g.beginPath(); g.moveTo(462, 104); g.lineTo(560, 104); g.stroke();
  // 가운데: 이번 주행 정보
  t(T('현 주행 정보'), 512, 156, 23, FG, 'center', 800);
  const tt = Math.max(0, s.tripT || 0), km = Math.max(0, s.trip || 0), eco = Math.max(0, s.eco || 0);
  [[T('거리'), km.toFixed(1), 'km'], [T('시간'), `${Math.floor(tt / 3600)}:${String(Math.floor(tt / 60) % 60).padStart(2, '0')}`, 'h:m'], [T(s.ev ? '전비' : '연비'), eco.toFixed(1), s.ev ? 'km/kWh' : 'km/L']].forEach(([l, val, u], i) => { const y = 200 + i * 40; t(l, 412, y, 20, DIM, 'left', 600); t(val, 566, y - 1, 28, FG, 'right', 800); t(u, 572, y + 3, 14, DIM, 'left', 600); });
  { const x0 = 408, x1 = 616, mx = s.ev ? 9 : 30, y = 326; g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 3; g.lineCap = 'butt'; g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); for (let i = 0; i <= 3; i++) { const x = x0 + (x1 - x0) * i / 3; g.fillStyle = FG; g.fillRect(x - 1.5, y - 5, 3, 10); t(String(Math.round(mx * i / 3)), x, y + 20, 15, DIM, 'center', 600); } const x = x0 + (x1 - x0) * cl(eco / mx); g.fillStyle = acc; g.beginPath(); g.moveTo(x - 7, y - 19); g.lineTo(x + 7, y - 19); g.lineTo(x, y - 8); g.closePath(); g.fill(); }
  g.fillStyle = 'rgba(255,255,255,.055)'; rr(g, 392, 380, 240, 58, 10); g.fill(); g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 2; rr(g, 392, 380, 240, 58, 10); g.stroke();
  t(`${Math.round(s.outTemp ?? 15)}℃`, 412, 410, 24, FG, 'left', 700); const g0 = String(s.gear || 'N'), gr = s.park ? 'P' : /^D\d/.test(g0) ? 'D' : g0; t(gr, 612, 410, gr.length > 1 ? 32 : 38, gr[0] === 'R' ? RED : FG, 'right', 900);
  const h = s.hour ?? 12; t(`${String(Math.floor(h) % 24).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`, 40, 36, 22, DIM, 'left', 700); t(`${Math.round(s.odo || 0).toLocaleString('en-US')} km`, 984, 478, 20, FG, 'right', 600);
  g.restore();
}
// 운전대 앞 얇은 띠 화면 (512 × 88 칸): 왼쪽 기어 · 가운데 속도 · 오른쪽 남은 연료, 아래 가는 줄은 속도만큼 차올라요
export function drawCarSlim(g, s, acc) {
  if (!Number.isFinite(s.fuel)) s = { ...s, fuel: 100 }; const RED = '#ff4438', DIM = '#8a9db3', TRK = 'rgba(255,255,255,.12)', v = Math.round(Math.abs(s.kmh)), over = s.limit && v > s.limit + 3;
  g.save(); g.scale(0.5, 0.5); const W = 1024, H = 176, b = g.createLinearGradient(0, 0, 0, H); b.addColorStop(0, '#131c29'); b.addColorStop(1, '#05080d'); g.fillStyle = b; g.fillRect(0, 0, W, H);
  const q = g.createRadialGradient(W / 2, H, 10, W / 2, H, 420); q.addColorStop(0, acc + '3a'); q.addColorStop(1, acc + '00'); g.fillStyle = q; g.fillRect(0, 0, W, H);
  const t = (x, X, Y, z, c = '#fff', al = 'center', w = 800) => { g.fillStyle = c; g.font = `${w} ${z}px ${F}`; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(x, X, Y); return g.measureText(x).width; };
  const gr = String(s.gear || 'N'), one = s.park ? 'P' : /^\d/.test(gr) ? 'D' : gr[0]; ['P', 'R', 'N', 'D'].forEach((k, i) => { const x = 58 + i * 56, on = k === one; if (on) { g.fillStyle = k === 'R' ? RED : acc; rr(g, x - 26, 48, 52, 62, 14); g.fill(); } t(k, x, 81, 40, on ? '#05121a' : DIM, 'center', 900); });
  const w = t(String(v), 542, 82, 116, over ? RED : '#fff', 'center', 900); t('km/h', 542 + w / 2 + 16, 106, 26, DIM, 'left', 700);
  if (s.limit) { const x = 372; g.fillStyle = '#fff'; g.beginPath(); g.arc(x, 80, 40, 0, TAU); g.fill(); g.strokeStyle = '#e02f2f'; g.lineWidth = 9; g.beginPath(); g.arc(x, 80, 35.5, 0, TAU); g.stroke(); t(String(s.limit), x, 82, s.limit > 99 ? 29 : 37, '#14202c', 'center', 900); }
  const ar = (x, d, on) => { g.fillStyle = on ? '#35d977' : TRK; g.beginPath(); g.moveTo(x + d * 22, 80); g.lineTo(x, 60); g.lineTo(x, 72); g.lineTo(x - d * 18, 72); g.lineTo(x - d * 18, 88); g.lineTo(x, 88); g.lineTo(x, 100); g.closePath(); g.fill(); }; ar(296, -1, s.blinkL); ar(748, 1, s.blinkR);
  const fc = s.fuel < 15 ? RED : acc; t(Math.round(s.fuel) + '%', 976, 66, 42, s.fuel < 15 ? RED : '#fff', 'right', 900); t(s.ev ? '🔋' : '⛽', 836, 66, 34); g.fillStyle = TRK; rr(g, 814, 100, 162, 12, 6); g.fill(); g.fillStyle = fc; rr(g, 814, 100, Math.max(12, 162 * cl(s.fuel / 100)), 12, 6); g.fill();
  if (s.lights) t('◉', 792, 80, 30, '#4b9bff'); g.fillStyle = TRK; g.fillRect(0, H - 9, W, 9); const lg = g.createLinearGradient(0, 0, W, 0); lg.addColorStop(0, '#3f7bff'); lg.addColorStop(1, over ? RED : acc); g.fillStyle = lg; g.fillRect(0, H - 9, W * cl(v / 200), 9);
  g.restore();
}
// 바늘 계기판 (512 × 256 칸): 깊이가 느껴지는 검은 문자판 · 흰 눈금 · 빛나는 바늘, 가운데는 작은 액정
export function drawCarNeedle(g, s, acc) {
  if (!Number.isFinite(s.fuel)) s = { ...s, fuel: 100 }; const RED = '#ff4438', DIM = '#97a3b0', v = Math.abs(s.kmh); g.save(); g.scale(0.5, 0.5); const W = 1024, H = 512, b = g.createLinearGradient(0, 0, 0, H); b.addColorStop(0, '#0a0c10'); b.addColorStop(1, '#15181d'); g.fillStyle = b; g.fillRect(0, 0, W, H);
  const t = (x, X, Y, z, c = '#fff', al = 'center', w = 800) => { g.fillStyle = c; g.font = `${w} ${z}px ${F}`; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(x, X, Y); };
  const A0 = Math.PI * 0.75, SW = Math.PI * 1.5, R = 214;
  const dial = (cx, cy, k, n, sub, fmt, red, lab) => {
    let q = g.createLinearGradient(cx - R, cy - R, cx + R, cy + R); q.addColorStop(0, '#f2f5f8'); q.addColorStop(0.3, '#7d858e'); q.addColorStop(0.62, '#2a2f35'); q.addColorStop(1, '#b9c0c7'); g.fillStyle = q; g.beginPath(); g.arc(cx, cy, R + 8, 0, TAU); g.fill(); g.fillStyle = '#050607'; g.beginPath(); g.arc(cx, cy, R + 2, 0, TAU); g.fill();
    q = g.createRadialGradient(cx, cy - R * 0.35, R * 0.05, cx, cy, R); q.addColorStop(0, '#262b32'); q.addColorStop(0.7, '#101317'); q.addColorStop(1, '#050608'); g.fillStyle = q; g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.fill(); g.strokeStyle = 'rgba(255,255,255,.05)'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, R * 0.56, 0, TAU); g.stroke();
    if (red != null) { g.strokeStyle = RED; g.lineWidth = 9; g.beginPath(); g.arc(cx, cy, R * 0.94, A0 + SW * red, A0 + SW); g.stroke(); }
    for (let i = 0; i <= n * sub; i++) { const f = i / (n * sub), a = A0 + SW * f, big = i % sub === 0, hot = red != null && f >= red; g.strokeStyle = hot ? RED : big ? '#fff' : '#aab3bd'; g.lineWidth = big ? 5.5 : 2.2; const r1 = R * 0.93, r2 = R * (big ? 0.81 : 0.87); g.beginPath(); g.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); g.stroke(); if (big) t(String(fmt(i / sub)), cx + Math.cos(a) * R * 0.67, cy + Math.sin(a) * R * 0.67, 27, hot ? RED : '#f3f6f9', 'center', 700); }
    t(lab, cx, cy + R * 0.36, 21, DIM, 'center', 700);
    k = cl(k, 0, 1.02); const a = A0 + SW * k, c = Math.cos(a), n2 = Math.sin(a), px = -n2, py = c, L1 = R * 0.86, L0 = R * 0.2; g.globalAlpha = 0.22; g.strokeStyle = acc; g.lineWidth = 16; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + c * L1, cy + n2 * L1); g.stroke(); g.globalAlpha = 1;
    g.fillStyle = acc; g.beginPath(); g.moveTo(cx - c * L0 + px * 7, cy - n2 * L0 + py * 7); g.lineTo(cx + c * L1 + px * 1.5, cy + n2 * L1 + py * 1.5); g.lineTo(cx + c * L1 - px * 1.5, cy + n2 * L1 - py * 1.5); g.lineTo(cx - c * L0 - px * 7, cy - n2 * L0 - py * 7); g.fill(); q = g.createRadialGradient(cx - 8, cy - 10, 2, cx, cy, 30); q.addColorStop(0, '#5b636c'); q.addColorStop(1, '#0c0e11'); g.fillStyle = q; g.beginPath(); g.arc(cx, cy, 29, 0, TAU); g.fill();
  };
  dial(232, 262, v / 240, 12, 4, (i) => i * 20, null, 'km/h'); if (s.ev) dial(792, 262, Math.max(0, s.power || 0), 10, 4, (i) => i * 10, null, 'POWER %'); else dial(792, 262, s.rpm / 8000, 8, 5, (i) => i, 0.81, 'x1000 rpm');
  t(String(Math.round(v)), 232, 412, 46, '#fff', 'center', 900); t(s.ev ? Math.round(Math.max(0, s.power || 0) * 100) + '%' : (s.rpm / 1000).toFixed(1), 792, 412, 40, '#fff', 'center', 900);
  g.fillStyle = 'rgba(255,255,255,.055)'; rr(g, 456, 116, 112, 270, 18); g.fill(); const gr = String(s.gear || 'N'); t(s.park ? 'P' : gr, 512, 168, gr.length > 1 ? 56 : 68, gr[0] === 'R' ? RED : acc, 'center', 900);
  if (s.limit) { g.fillStyle = '#fff'; g.beginPath(); g.arc(512, 254, 34, 0, TAU); g.fill(); g.strokeStyle = '#e02f2f'; g.lineWidth = 8; g.beginPath(); g.arc(512, 254, 30, 0, TAU); g.stroke(); t(String(s.limit), 512, 256, s.limit > 99 ? 25 : 31, '#14202c', 'center', 900); }
  t(s.ev ? '🔋' : '⛽', 512, 318, 25); t(Math.round(s.fuel) + '%', 512, 354, 28, s.fuel < 15 ? RED : '#fff', 'center', 900);
  const ar = (x, d, on) => { g.fillStyle = on ? '#35d977' : 'rgba(255,255,255,.1)'; g.beginPath(); g.moveTo(x + d * 18, 52); g.lineTo(x, 35); g.lineTo(x, 45); g.lineTo(x - d * 15, 45); g.lineTo(x - d * 15, 59); g.lineTo(x, 59); g.lineTo(x, 69); g.closePath(); g.fill(); }; ar(480, -1, s.blinkL); ar(544, 1, s.blinkR);
  if (s.lights) t('◉', 484, 440, 30, '#4b9bff'); if (s.park) t('Ⓟ', 540, 440, 30, RED); g.restore();
}
