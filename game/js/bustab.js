// 🚌 운전석 오른쪽 태블릿 (버스 운행 단말기): 왼쪽은 늘 내비(지도 · 회전 · 제한속도), 오른쪽은 실제 시각 · 다음 정류장 · 앞차 / 뒷차 간격 · 배차실 문자
// 깜빡이를 켜면 오른쪽 칸에 그쪽 뒤 카메라가 떠요 (내비는 안 가려요 · sidecam.js)
import * as THREE from 'three';
import { Merger, GEO, mx } from './util.js';
import { crispTex } from './sharp.js';
import { paint, keyOf, layOf, isCam, skin, theme, mascot, deco, card as vcard } from './tabviews.js';

const F = '"Noto Sans KR", sans-serif', W = 960, H = 560;
export const NAV_W = 560; // 왼쪽 내비 칸 (네모)
// 회전 화살표: [줄기, 촉] (100 칸)
const ARROW = { S: ['M50 88 V28', 'M50 12 L30 36 H70 Z'], L: ['M62 90 V52 Q62 40 50 40 H32', 'M14 40 L36 20 V60 Z'], R: ['M38 90 V52 Q38 40 50 40 H68', 'M86 40 L64 20 V60 Z'], U: ['M66 90 V40 Q66 20 48 20 Q30 20 30 40 V56', 'M30 74 L12 50 H48 Z'], KL: ['M60 90 V60 L40 38', 'M26 20 L56 28 L32 52 Z'], KR: ['M40 90 V60 L60 38', 'M74 20 L44 28 L68 52 Z'], G: ['M50 92 C50 92 22 60 22 40 A28 28 0 0 1 78 40 C78 60 50 92 50 92 Z M50 30 A10 10 0 1 0 50.1 30 Z'] };
const T = (t) => (globalThis.HP_I18N ? globalThis.HP_I18N.tr(t) : t);
const COL = { ok: '#43e58c', close: '#ff6f5e', far: '#ffbe3d', depot: '#8db4ff', none: '#6d8294' };
const rr = (g, x, y, w, h, r) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); };
function fit(g, t, max, size, weight = 800) { let s = size; g.font = `${weight} ${s}px ${F}`; while (g.measureText(t).width > max && s > size * 0.55) { s -= 2; g.font = `${weight} ${s}px ${F}`; } if (g.measureText(t).width > max) { while (t.length > 2 && g.measureText(t + '…').width > max) t = t.slice(0, -1); t += '…'; } return t; }

export function makeBusTablet() {
  const SC = globalThis.__rkLite ? 1.2 : 1.5, cv = document.createElement('canvas'); cv.width = Math.round(W * SC); cv.height = Math.round(H * SC);
  const g = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const mat = crispTex(new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, fog: false }));
  // 🧭 왼쪽 칸: 내비 지도 (자주 바뀌어서 따로 그려요 — 오른쪽 배차 칸은 바뀔 때만 다시)
  const MP = globalThis.__rkLite ? 600 : 840, mcv = document.createElement('canvas'); mcv.width = mcv.height = MP;
  const m2 = mcv.getContext('2d'), mtex = new THREE.CanvasTexture(mcv); mtex.colorSpace = THREE.SRGBColorSpace; mtex.anisotropy = 8;
  const mmat = crispTex(new THREE.MeshBasicMaterial({ map: mtex, toneMapped: false, fog: false }));
  let key = '', lkey = '', NW = NAV_W, lay = layOf(null); // NW: 왼쪽 그림 너비 (전체 화면이면 태블릿 전체)
  const X0 = NAV_W + 16, CW = W - X0 - 18; // 오른쪽 칸 시작 · 너비
  const bg = () => {
    const b = g.createLinearGradient(0, 0, W, H); const Q = skin(); b.addColorStop(0, Q[1]); b.addColorStop(0.55, Q[2]); b.addColorStop(1, Q[3]); g.fillStyle = b; g.fillRect(0, 0, W, H);
    const r = g.createRadialGradient(W * 0.85, -40, 20, W * 0.85, -40, 520); r.addColorStop(0, `rgba(${Q[4]},.30)`); r.addColorStop(1, `rgba(${Q[4]},0)`); g.fillStyle = r; g.fillRect(0, 0, W, H); deco(g, NAV_W, 0, W - NAV_W, H);
  };
  const card = (x, y, w, h, c) => vcard(g, x, y, w, h, c);
  const txt = (t, x, y, size, col, al = 'left', w = 800) => { g.textAlign = al; g.fillStyle = col; g.font = `${w} ${size}px ${F}`; g.fillText(t, x, y); return g.measureText(t).width; };
  // 긴 글을 몇 줄로 나누기
  const wrap = (t, max, size, n) => { g.font = `800 ${size}px ${F}`; const out = []; let l = ''; for (const wd of t.split(' ')) { const q = l ? l + ' ' + wd : wd; if (g.measureText(q).width > max && l) { out.push(l); l = wd; } else l = q; } if (l) out.push(l); if (out.length > n) { out.length = n; out[n - 1] = fit(g, out[n - 1] + '…', max, size); } return out; };
  // 앞차 · 뒷차 칸 하나: 동그란 화살표 방울 · 이름 · 상태 한마디 · 큰 숫자
  const gapCard = (y, up, lab, o) => {
    const TH = theme(), none = !o || o.none, c = none ? TH.none : o.depot ? TH.depot : o.left ? TH.good : { ok: TH.good, close: TH.bad, far: TH.warn }[o.st] || TH.good, hh = 104; card(X0, y, CW, hh, null);
    const bx = X0 + 46, by = y + hh / 2; g.fillStyle = c; g.beginPath(); g.arc(bx, by, 27, 0, 7); g.fill(); g.fillStyle = '#ffffff'; g.beginPath(); const d = up ? -1 : 1; g.moveTo(bx, by + d * 14); g.lineTo(bx - 13, by - d * 8); g.lineTo(bx + 13, by - d * 8); g.closePath(); g.fill();
    const word = none ? '' : o.depot ? '기점 출발' : o.left ? '출발함' : { ok: '정상', close: '간격 좁음', far: '벌어짐' }[o.st] || '';
    txt(T(lab), X0 + 86, y + (word ? 46 : 62), 31, TH.fg, 'left', 900); if (word) txt(T(word), X0 + 86, y + 82, 25, c, 'left', 800);
    const big = none ? '—' : o.depot ? o.at || '-' : o.left ? o.left : o.min < 1 ? T('곧') : String(Math.round(o.min)), num = /^\d+$/.test(big);
    let x = X0 + CW - 22; if (num) x -= txt(T('분'), x, y + 78, 32, TH.soft, 'right') + 6;
    txt(big, x, y + 80, num ? 74 : 54, none ? TH.none : TH.fg, 'right', 900);
  };
  // 🚌 배차 간격 한 줄 그림: 뒷차 ── 나 ── 앞차 (가는 방향 →). 선 색 = 간격 상태, 위 숫자 = 몇 분 차이
  const busIcon = (x, y, col, ghost) => { g.globalAlpha = ghost ? 0.38 : 1; g.fillStyle = col; rr(g, x - 25, y - 17, 50, 30, 9); g.fill(); g.fillStyle = 'rgba(255,255,255,.9)'; rr(g, x - 19, y - 12, 24, 11, 3); g.fill(); rr(g, x + 8, y - 12, 11, 11, 3); g.fill(); g.fillStyle = '#2a2f38'; g.beginPath(); g.arc(x - 13, y + 14, 6, 0, 7); g.arc(x + 13, y + 14, 6, 0, 7); g.fill(); g.globalAlpha = 1; };
  const gapInfo = (o, TH) => {
    if (!o || o.none) return { c: TH.none, big: '', unit: '', word: T('없음'), dash: true };
    if (o.depot) return { c: TH.depot, big: o.at || '-', unit: '', word: T('기점 출발'), dash: true };
    if (o.left) return { c: TH.good, big: String(o.left), unit: '', word: T('출발함') };
    const st = o.st || 'ok', c = { ok: TH.good, close: TH.bad, far: TH.warn }[st] || TH.good;
    return { c, big: o.min < 1 ? T('곧') : String(Math.round(o.min)), unit: o.min < 1 ? '' : T('분'), word: { ok: T('딱 좋아요'), close: T('너무 가까워요'), far: T('벌어졌어요') }[st] || '' };
  };
  const dispLine = (y, h, I, myCol, mood) => {
    const TH = theme(), big = h > 150; card(X0, y, CW, h, null);
    txt('🚌 ' + T('배차 간격'), X0 + 22, y + 34, 22, TH.dim); if (I.interval) txt(`${Math.round(I.interval)}${T('분마다')}`, X0 + CW - 22, y + 34, 21, TH.soft, 'right', 800);
    const ly = big ? y + h - 70 : y + h - 30, xa = X0 + 44, xm = X0 + CW / 2, xb = X0 + CW - 44, R = gapInfo(I.rear, TH), Fr = gapInfo(I.front, TH), NS = big ? 46 : 30;
    const seg = (x0, x1, inf) => { g.strokeStyle = inf.c; g.lineWidth = big ? 8 : 6; g.lineCap = 'round'; if (inf.dash) g.setLineDash([2, 14]); g.beginPath(); g.moveTo(x0, ly); g.lineTo(x1, ly); g.stroke(); g.setLineDash([]);
      const cx2 = (x0 + x1) / 2; if (inf.big) { const ns = inf.unit ? NS : NS * 0.7; g.font = `900 ${ns}px ${F}`; const bw = g.measureText(inf.big).width; g.font = `800 ${big ? 20 : 17}px ${F}`; const uw = inf.unit ? g.measureText(inf.unit).width + 3 : 0, tx = cx2 - (bw + uw) / 2;
        txt(inf.big, tx, ly - 16, ns, TH.fg, 'left', 900); if (inf.unit) txt(inf.unit, tx + bw + 3, ly - 16, big ? 20 : 17, TH.soft, 'left', 800); }
      if (big) txt(inf.word, cx2, ly + 40, 20, inf.c, 'center', 800); };
    seg(xa + 26, xm - 30, R); seg(xm + 30, xb - 26, Fr);
    busIcon(xa, ly, '#8a98a8', !I.rear || I.rear.none); busIcon(xb, ly, '#8a98a8', !I.front || I.front.none);
    txt(T(I.term ? '다음 차' : '뒷차'), xa, ly - 26, 17, TH.dim, 'center', 800); txt(T('앞차'), xb, ly - 26, 17, TH.dim, 'center', 800); if (big) txt(T('내 버스'), xm, ly - 40, 17, TH.acc, 'center', 900);
    g.fillStyle = TH.light ? '#ffffff' : 'rgba(255,255,255,.12)'; g.beginPath(); g.arc(xm, ly - 2, big ? 30 : 25, 0, 7); g.fill(); mascot(g, xm, ly - 4, big ? 34 : 28, mood, myCol);
  };
  // ---- 지도 위 안내 (회전 · 차로 · 제한속도 · 단속) — 단위: 태블릿 칸 560 ----
  const arrow = (t, x, y, s, col = '#fff') => {
    const A = ARROW[t] || ARROW.S; m2.save(); m2.translate(x, y); m2.scale(s / 100, s / 100); m2.fillStyle = m2.strokeStyle = col; m2.lineWidth = 13; m2.lineCap = m2.lineJoin = 'round';
    if (t === 'G') m2.fill(new Path2D(A[0]), 'evenodd'); else { m2.stroke(new Path2D(A[0])); m2.fill(new Path2D(A[1])); } m2.restore();
  };
  const pill = (x, y, w, h, c, r = 18) => { m2.fillStyle = c; rr(m2, x, y, w, h, r); m2.fill(); };
  const mt = (t, x, y, size, col, al = 'left', w = 800) => { m2.textAlign = al; m2.textBaseline = 'alphabetic'; m2.fillStyle = col; m2.font = `${w} ${size}px ${F}`; m2.fillText(t, x, y); return m2.measureText(t).width; };
  const upL = () => { m2.setTransform(1, 0, 0, 1, 0, 0); mtex.needsUpdate = true; };
  return {
    redo() { key = lkey = ''; }, tex, mat, canvas: cv, mtex, mmat, mcv, mg: m2, get lay() { return lay; }, get navW() { return NW; },
    // 화면 고르기: { full } 또는 { l, r }
    setLayout(o, force) {
      this.want = o; let n = layOf(o); if (this.split && n.full) n = { full: '', l: n.full, r: 'disp' }; // 두 칸으로 나뉜 단말기는 전체 화면이 없어요
      if (force) lay = { full: '?', l: '', r: '' };
      if (n.full === lay.full && n.l === lay.l && n.r === lay.r) return false; lay = n; key = lkey = '';
      const w = n.full ? W : NAV_W; if (w !== NW) { NW = w; mcv.width = Math.round(MP * NW / NAV_W); mtex.dispose(); if (this.navFit) this.navFit(); }
      return true;
    },
    // 왼쪽(또는 전체) 칸에 지도 말고 다른 화면
    left(d) {
      const kd = lay.l; if (kd === 'nav') return; const k = isCam(kd) ? 'cam' + kd : kd === 'around' ? null : kd + keyOf(kd, d); if (k !== null && k === lkey) return; lkey = k;
      const q = MP / NAV_W; m2.setTransform(q, 0, 0, q, 0, 0); m2.globalAlpha = 1; if (isCam(kd)) { m2.fillStyle = '#05080c'; m2.fillRect(0, 0, NW, NAV_W); } else paint(kd, m2, 0, 0, NW, NAV_W, d); upL();
    },
    // 지도를 그린 다음 부르면 그 위에 안내를 얹고 화면에 올려요. n: { t 회전, num, unit, word, road, soon, prog, lanes, t2, d2 } | null, o: { limit, over, cam:{limit,d}, road, spd }
    navOver(n, o) {
      const k = MP / NAV_W; m2.setTransform(k, 0, 0, k, 0, 0); m2.globalAlpha = 1;
      const w = NAV_W - 24, TH = theme(), NV = TH.nav, LT = TH.light; lkey = '';
      if (n) {
        const b = m2.createLinearGradient(0, 12, 0, 156); b.addColorStop(0, n.soon ? NV[2] : NV[0]); b.addColorStop(1, n.soon ? NV[3] : NV[1]);
        m2.shadowColor = LT ? `rgba(${skin()[4]},.55)` : 'rgba(5,15,35,.45)'; m2.shadowBlur = 16; m2.shadowOffsetY = 4; pill(12, 12, w, 144, b, LT ? 36 : 24); m2.shadowColor = 'transparent'; m2.shadowBlur = 0; m2.shadowOffsetY = 0;
        arrow(n.t, 24, 24, 120);
        const nw = mt(n.num, 158, 92, 82, '#fff', 'left', 900); mt(n.unit, 164 + nw, 92, 44, '#dfe9ff', 'left', 800);
        const lim = n.t2 ? 280 : 372; m2.fillStyle = '#eaf1ff'; m2.textAlign = 'left'; const nm = fit(m2, n.word + (n.road ? ' · ' + n.road : ''), lim, 38, 800); m2.fillText(nm, 160, 138);
        if (n.t2) { pill(w - 88, 24, 88, 120, LT ? 'rgba(255,255,255,.26)' : 'rgba(0,10,40,.28)', LT ? 26 : 18); arrow(n.t2, w - 74, 30, 60, '#dfe9ff'); mt(n.d2, w - 44, 128, 26, '#dfe9ff', 'center'); }
        if (n.prog > 0) { m2.fillStyle = 'rgba(255,255,255,.95)'; rr(m2, 44, 146, Math.max(6, (w - 64) * n.prog), 6, 3); m2.fill(); }
        if (n.lanes) { // 어느 차로로 가야 하는지
          const c = n.lanes.length, cw = Math.min(64, 480 / c), tw = cw * c + 20, x0 = (NAV_W - tw) / 2; pill(x0, 164, tw, 66, TH.pill, LT ? 24 : 16);
          n.lanes.forEach((l, i) => { const x = x0 + 10 + i * cw; if (l.rec) pill(x + 3, 169, cw - 6, 56, NV[1], LT ? 18 : 12); const a = l.arr.length > 1 ? (l.rec && n.t !== 'S' && l.arr.includes(n.t) ? n.t : l.arr.replace('S', '') || 'S') : l.arr; arrow(ARROW[a] ? a : 'S', x + cw / 2 - 21, 176, 42, l.rec ? '#fff' : LT ? TH.none : '#7f93a6'); });
        }
      }
      let x = 14; const y = NAV_W - 86;
      if (o.limit) { m2.beginPath(); m2.arc(x + 37, y + 36, 37, 0, 7); m2.fillStyle = '#fff'; m2.fill(); m2.lineWidth = 9; m2.strokeStyle = '#e02f2f'; m2.stroke(); mt(String(o.limit), x + 37, y + 50, o.limit > 99 ? 32 : 40, o.over ? '#e02f2f' : '#14202c', 'center', 900); x += 88; }
      if (o.cam) { const s = o.cam.d; m2.font = `900 34px ${F}`; const tw = m2.measureText(s).width + 100; pill(x, y + 6, tw, 60, '#d92d2d', 30); m2.font = `32px ${F}`; m2.textAlign = 'left'; m2.fillStyle = '#fff'; m2.fillText('📷', x + 20, y + 48); mt(s, x + 72, y + 48, 34, '#fff', 'left', 900); x += tw + 10; }
      if (o.road) { const max = Math.min(420, NW - 14 - x - 40); if (max > 90) { const nm = fit(m2, o.road, max, 30, 800), tw = m2.measureText(nm).width + 36; pill(NW - 14 - tw, y + 10, tw, 54, TH.pill, 27); m2.fillStyle = TH.pillFg; m2.textAlign = 'left'; m2.fillText(nm, NW + 4 - tw, y + 48); } }
      if (NW > NAV_W && o.ex) { // 전체 지도: 오른쪽 위에 시각 · 다음 정류장
        const e = o.ex, ww = 350, x0 = NW - ww - 14; pill(x0, 14, ww, e.stop ? 142 : 78, TH.pill, LT ? 30 : 22); mt(e.clock, x0 + ww - 20, 70, 50, TH.pillFg, 'right', 900); if (e.no) { pill(x0 + 16, 28, Math.max(84, m2.measureText(e.no).width * 0.72 + 30), 50, e.color || '#2a63d4', 14); mt(e.no, x0 + 31, 66, 34, '#fff', 'left', 900); }
        if (e.stop) { m2.textAlign = 'left'; m2.fillStyle = LT ? TH.acc : '#ffdb5c'; const nm = fit(m2, e.stop, ww - 40 - (e.dist ? 110 : 0), 34, 900); m2.fillText(nm, x0 + 20, 128); if (e.dist) mt(e.dist, x0 + ww - 20, 128, 28, TH.pillFg, 'right', 900); }
      }
      upL();
    },
    // d: { clock 'HH:MM', date, no, color, info(BusGap.info), stop, msg:{time,text}, sky, temp, dest:{name, rem, eta} }
    draw(d) {
      if (lay.full) return false;
      if (lay.r !== 'disp') { // 오른쪽에 배차 말고 다른 화면
        const kd = lay.r, k2 = isCam(kd) ? kd : kd + keyOf(kd, d); if (k2 === key) return false; key = k2;
        g.setTransform(SC, 0, 0, SC, 0, 0); if (isCam(kd)) { g.fillStyle = '#05080c'; g.fillRect(0, 0, W, H); } else paint(kd, g, NAV_W, 0, W - NAV_W, H, d); tex.needsUpdate = true; return true;
      }
      const I = d.info, D = d.dest, k = [d.clock, d.no, d.stop, d.msg && d.msg.text, d.dist, D && [D.name, D.rem, D.eta].join(), I && [I.interval, I.front, I.rear, I.term, I.adv].map((o) => (o && typeof o === 'object' ? [o.none, o.at, o.left, Math.round(o.min ?? o.left ?? 0), o.stops, o.st, o.dep, o.t].join() : o)).join('|'), d.temp, d.sky].join('~');
      if (k === key) return false; key = k;
      g.setTransform(SC, 0, 0, SC, 0, 0); g.textBaseline = 'alphabetic'; bg(); const cx = X0 + CW / 2, TH = theme(), hr = parseInt(d.clock, 10), night = hr >= 21 || hr < 6;
      if (!I) { // 노선 없이 달릴 때: 부릉이 + 큰 시계 + 목적지
        mascot(g, cx, 58, 78, night ? 'sleep' : D ? 'happy' : 'wink'); txt(d.date, cx, 136, 26, TH.light ? TH.soft : TH.info, 'center'); txt(d.clock, cx, 232, 104, TH.fg, 'center', 900); txt(`${d.sky || ''} ${d.temp}°C`, cx, 276, 29, TH.soft, 'center');
        if (D) {
          card(X0, 298, CW, 244, TH.warn); txt('📍 ' + T('목적지'), X0 + 36, 344, 27, TH.dim); wrap(D.name, CW - 60, 38, 2).forEach((l, i) => txt(l, X0 + 36, 394 + i * 46, 38, TH.acc, 'left', 900));
          txt(D.rem, X0 + 36, 518, 40, TH.fg, 'left', 900); txt(`${D.eta} ${T('도착')}`, X0 + CW - 20, 517, 26, TH.soft, 'right');
        } else if (d.no) { card(X0, 318, CW, 150, null); txt(`${d.no}${T('번 운행 준비 중')}`, cx, 384, 34, TH.fg, 'center', 900); txt(T('배차 정보를 받고 있어요'), cx, 428, 27, TH.dim, 'center'); } /* 운행을 막 시작했을 때: 배차 정보가 오기 전 1~2초 */
        else { card(X0, 318, CW, 150, null); txt(T('운행 노선 없음'), cx, 384, 34, TH.fg, 'center', 900); txt(T('회송 · 자유 운행'), cx, 428, 27, TH.dim, 'center'); }
        tex.needsUpdate = true; return true;
      }
      // 위: 노선 번호 · 실제 시각
      g.font = `900 48px ${F}`; const bw = Math.max(92, Math.min(160, g.measureText(d.no).width + 38));
      if (TH.shadow) { g.fillStyle = TH.shadow; rr(g, X0 + 2, 24, bw - 4, 70, 26); g.fill(); }
      g.fillStyle = d.color || '#2a63d4'; rr(g, X0, 18, bw, 70, TH.light ? 26 : 18); g.fill(); const hl = g.createLinearGradient(0, 18, 0, 88); hl.addColorStop(0, 'rgba(255,255,255,.30)'); hl.addColorStop(0.5, 'rgba(255,255,255,0)'); g.fillStyle = hl; rr(g, X0, 18, bw, 70, TH.light ? 26 : 18); g.fill();
      g.fillStyle = '#fff'; g.textAlign = 'center'; const no = fit(g, d.no, bw - 22, 48, 900); g.fillText(no, X0 + bw / 2, 70);
      txt(d.clock, X0 + CW, 80, 68, TH.fg, 'right', 900);
      // 다음 정류장: 이름 아래 작은 길 위로 부릉이가 정류장까지 달려가요 (500m 앞부터)
      const ok = I.front && !I.front.none && !I.front.depot && !I.front.left ? I.front.st : 'ok', mood = d.msg ? 'wow' : ok === 'close' ? 'wow' : ok === 'far' ? 'sad' : night ? 'sleep' : 'happy';
      card(X0, 104, CW, 146, null); txt('🚏 ' + T('다음 정류장'), X0 + 24, 138, 23, TH.dim); if (d.dist) { g.font = `900 26px ${F}`; const dw = g.measureText(d.dist).width + 28; g.fillStyle = TH.hi || 'rgba(0,0,0,.06)'; rr(g, X0 + CW - 18 - dw, 114, dw, 36, 18); g.fill(); txt(d.dist, X0 + CW - 18 - dw / 2, 141, 26, TH.fg, 'center', 900); }
      g.textAlign = 'left'; g.fillStyle = TH.acc; const nm = fit(g, d.stop || '-', CW - 48, 42, 900); g.fillText(nm, X0 + 24, 194);
      { const m0 = /([\d.]+)\s*(km|m)/.exec(d.dist || ''), mt0 = m0 ? +m0[1] * (m0[2] === 'km' ? 1000 : 1) : null, pr = mt0 === null ? 0 : Math.max(0, Math.min(1, 1 - mt0 / 500)), x0 = X0 + 40, x1 = X0 + CW - 48, ty = 233;
        g.fillStyle = TH.track; for (let q = 0; q <= 12; q++) { g.beginPath(); g.arc(x0 + ((x1 - x0) * q) / 12, ty, 3.6, 0, 7); g.fill(); }
        g.fillStyle = TH.acc; for (let q = 0; q <= 12 * pr; q++) { g.beginPath(); g.arc(x0 + ((x1 - x0) * q) / 12, ty, 3.6, 0, 7); g.fill(); }
        g.fillStyle = TH.soft; g.fillRect(x1 + 17, ty - 22, 3.5, 34); g.fillStyle = TH.acc; rr(g, x1 + 8, ty - 30, 22, 17, 5); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x1 + 19, ty - 21.5, 4, 0, 7); g.fill(); // 정류장 표지
        mascot(g, x0 + (x1 - x0) * pr, ty - 9, 31, mood, d.color || TH.acc); }
      const m = d.msg, gh = m ? 128 : 206;
      dispLine(262, gh, I, d.color || TH.acc, mood);
      if (m) { // 배차실 문자: 말풍선 (긴 글은 글씨를 줄여서 다 보이게)
        const bx = X0, byy = 262 + gh + 14, bh = H - 16 - byy; if (TH.shadow) { g.fillStyle = TH.shadow; rr(g, bx + 2, byy + 6, CW - 4, bh, 24); g.fill(); }
        g.fillStyle = TH.light ? '#fff6d6' : 'rgba(255,190,50,.17)'; rr(g, bx, byy, CW, bh, 24); g.fill(); g.beginPath(); g.moveTo(bx + CW / 2 - 14, byy + 2); g.lineTo(bx + CW / 2, byy - 12); g.lineTo(bx + CW / 2 + 14, byy + 2); g.closePath(); g.fill();
        if (!TH.light) { g.strokeStyle = 'rgba(255,205,90,.5)'; g.lineWidth = 2; rr(g, bx, byy, CW, bh, 24); g.stroke(); }
        txt('📩 ' + T('배차실'), bx + 20, byy + 34, 24, TH.light ? '#d98a00' : '#ffcf6a', 'left', 900); if (m.time) txt(m.time, bx + CW - 20, byy + 34, 22, TH.soft, 'right', 800);
        let fs = 28, ls; for (; fs >= 20; fs -= 2) { ls = wrap(m.text, CW - 40, fs, 9); if (ls.length * (fs + 6) <= bh - 50) break; } ls = wrap(m.text, CW - 40, fs, Math.max(1, Math.floor((bh - 50) / (fs + 6))));
        ls.forEach((l, i) => txt(l, bx + 20, byy + 66 + i * (fs + 6), fs, TH.light ? TH.fg : '#ffedc0'));
      } else {
        const foot = I.term ? [`${I.term.dep} ${T('출발')} · ${I.term.left > 0.5 ? Math.ceil(I.term.left) + T('분 뒤') : I.term.left > -2 ? T('지금 출발') : Math.round(-I.term.left) + T('분 늦음')}`, I.term.left < -2 ? TH.bad : TH.light ? TH.info : '#a9d5ff'] : I.adv ? [I.adv.t.replace(/<[^>]+>/g, ''), I.adv.k === 'slow' ? TH.warn : I.adv.k === 'hurry' ? TH.bad : TH.good] : [`${T('배차 간격')} ${I.interval}${T('분')}`, TH.soft];
        g.fillStyle = TH.light ? 'rgba(255,255,255,.85)' : 'rgba(255,255,255,.07)'; rr(g, X0, 486, CW, 58, 29); g.fill(); g.fillStyle = foot[1]; g.beginPath(); g.arc(X0 + 28, 515, 8, 0, 7); g.fill(); g.textAlign = 'left'; const ft = fit(g, foot[0], CW - 64, 27, 800); g.fillText(ft, X0 + 46, 525);
      }
      tex.needsUpdate = true; return true;
    },
  };
}
// 📍 태블릿 자리 · 모양: 버스마다 달라요 (고르기 판에서 직접 바꿀 수도 있어요)
//  p: 화면 가운데 (운전석 가운데에서 옆 · 바닥에서 위 · 앞 유리에서 뒤), r: [앞뒤 기울기, 운전사 쪽으로 도는 각], w: 화면 너비
export const MOUNTS = {
  arm: { n: '받침대', p: [-0.485, 1.44, -0.8], r: [-0.24, 0.66], w: 0.34, fr: 'alu', stand: 'arm' },
  dash: { n: '계기판 옆 매립', p: [-0.52, 1.335, -0.66], r: [-0.36, 0.5], w: 0.33, fr: 'built', stand: 'box' },
  wide: { n: '큰 화면', p: [-0.55, 1.445, -0.68], r: [-0.24, 0.54], w: 0.42, fr: 'slim', stand: 'fin' },
  hang: { n: '위에서 매달기', p: [-0.4, 1.655, -0.72], r: [0.06, 0.5], w: 0.32, fr: 'black', stand: 'hang' },
  two: { n: '단말기 두 대', p: [-0.54, 1.465, -0.72], r: [-0.2, 0.58], w: 0.36, fr: 'black', stand: 'arm', split: 'side' },
ultra: { n: '아주 큰 화면', p: [-0.57, 1.47, -0.66], r: [-0.22, 0.52], w: 0.47, fr: 'slim', stand: 'fin' },
  float: { n: '떠 있는 얇은 화면', p: [-0.53, 1.41, -0.7], r: [-0.3, 0.52], w: 0.39, fr: 'thin', stand: 'neck' },
  neon: { n: '불빛 테두리', p: [-0.52, 1.45, -0.72], r: [-0.24, 0.6], w: 0.36, fr: 'glow', stand: 'arm' },
  white: { n: '하얀 태블릿', p: [-0.5, 1.45, -0.76], r: [-0.24, 0.62], w: 0.35, fr: 'white', stand: 'neck' },
  retro: { n: '옛날 단말기', p: [-0.5, 1.42, -0.7], r: [-0.28, 0.56], w: 0.31, fr: 'retro', stand: 'cup' },
  hood: { n: '햇빛 가리개', p: [-0.52, 1.44, -0.7], r: [-0.24, 0.58], w: 0.35, fr: 'hood', stand: 'fin' },
  metal: { n: '은색 두 다리', p: [-0.54, 1.46, -0.7], r: [-0.22, 0.56], w: 0.38, fr: 'alu', stand: 'fin' },
  door: { n: '문 쪽 기둥', p: [-0.62, 1.56, -0.72], r: [-0.1, 0.72], w: 0.32, fr: 'rug', stand: 'pole' },
  mini: { n: '작은 단말기', p: [-0.42, 1.4, -0.7], r: [-0.26, 0.56], w: 0.27, fr: 'rug', stand: 'cup' },
};
// 버스 종류마다 다른 자리 (같은 자리라도 높이 · 크기 · 테 색이 조금씩 달라요)
const BY_BUS = {
  hb_super_low: ['arm', {}], hb_super_high: ['dash', { col: 0x3a3630 }], hb_ecity_low: ['wide', {}], hb_ecity_high: ['two', {}], hb_country: ['mini', { col: 0xf2a21a }], hb_country_e: ['mini', { p: [-0.46, 1.5, -0.72], w: 0.29, col: 0x2fb36b }],
  km_low: ['hang', {}], km_high: ['door', { col: 0xf2c21a }], km_ev_low: ['float', {}], km_coach: ['metal', {}], nd_low: ['hood', {}], nd_mid: ['dash', { p: [-0.545, 1.36, -0.67], w: 0.36, col: 0x24384c }], nd_high: ['arm', { p: [-0.53, 1.47, -0.74], w: 0.37, fr: 'black' }],
  nd_ev_low: ['neon', { p: [-0.54, 1.46, -0.7] }], hb_h2_low: ['wide', { p: [-0.55, 1.5, -0.7], w: 0.4, fr: 'alu' }], hb_double: ['hang', { p: [-0.42, 1.64, -0.7], w: 0.33, fr: 'alu' }], hb_coach: ['wide', { p: [-0.57, 1.42, -0.66], w: 0.42, col: 0x6b4a2f }], hb_artic: ['ultra', {}], hb_old: ['door', { p: [-0.6, 1.5, -0.7], w: 0.35, col: 0x2a63d4 }],
};
export const mountOf = (id, pick) => { const b = BY_BUS[id] || ['arm', {}], t = MOUNTS[pick] ? pick : b[0]; return { id: t, ...MOUNTS[t], ...(t === b[0] ? b[1] : {}) }; };
// 🎨 테두리 색
export const TAB_COL = [['', '원래 색', '#8b949e'], ['black', '검정', '#17181b'], ['silver', '은색', '#aeb6be'], ['white', '하양', '#eef0f2'], ['blue', '파랑', '#2a63d4'], ['red', '빨강', '#c8322b'], ['yellow', '노랑', '#f2b21a'], ['green', '초록', '#2f9a5a'], ['pink', '분홍', '#ec7fae'], ['purple', '보라', '#7a55d8'], ['gold', '금색', '#c9a14a']];
export const mountName = (id) => MOUNTS[(BY_BUS[id] || ['arm'])[0]].n;

// 태블릿을 붙여요. o: { dx, y(운전석 바닥), z(앞 유리), top(천장 높이), id(버스) }. 돌려주는 것: { mesh, group, fit, nav, set(자리, 크기) }
export function addBusTablet(body, tab, o) {
  const root = new THREE.Group(); body.add(root); const std = (c, m, r) => new THREE.MeshStandardMaterial({ color: c, metalness: m, roughness: r });
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), tab.mat), nav = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), tab.mmat), grp = new THREE.Group(); scr.add(nav); grp.add(scr);
  const R0 = NAV_W / W, half = new THREE.PlaneGeometry(1, 1), full = scr.geometry; // half: 오른쪽 칸만 (두 대로 나뉜 모양)
  { const a = half.attributes.position, u = half.attributes.uv; for (let i = 0; i < 4; i++) if (a.getX(i) < 0) { a.setX(i, -0.5 + R0); u.setX(i, R0); } }
  let M0 = null, last = ''; const api = { mesh: scr, group: grp, nav };
  const _e = new THREE.Vector3(), rot = new THREE.Quaternion();
  const clear = () => { for (const c of root.children.slice()) { root.remove(c); if (c !== grp) c.traverse((q) => { if (q.isMesh && q.userData.own) q.geometry.dispose(); }); } for (const c of grp.children.slice()) if (c !== scr) { grp.remove(c); if (c.geometry && c.userData.own) c.geometry.dispose(); } };
  // pick: 자리 이름('' = 버스마다 다른 기본), size: 0.85 | 1 | 1.15
  api.set = (pick, size = 1, colr = '') => {
    const m = mountOf(o.id, pick), key = m.id + size + colr, tc = TAB_COL.find((q) => q[0] && q[0] === colr); if (tc) m.col = parseInt(tc[2].slice(1), 16); if (key === M0) return false; M0 = key; last = ''; clear();
    const w = m.w * size, h = w * H / W, x = o.dx + m.p[0], y = o.y + m.p[1], z = o.z + m.p[2], tall = m.split === 'tall', side = m.split === 'side';
    grp.position.set(x, y, z); grp.rotation.set(m.r[0], Math.PI - m.r[1], 0, 'YXZ'); root.add(grp); scr.scale.set(w, h, 1); rot.copy(grp.quaternion);
    // 화면 칸 자리 (scr 안 좌표: 너비 · 높이 1)
    const pw = 1 - R0, gap = side ? 0.075 : 0; let nx = -0.5 + R0 / 2 - gap, ny = 0, sx = R0, sy = 1;
    if (tall) { sx = pw; sy = pw * W / H; nx = 0.5 - pw / 2; ny = 0.5 + 0.02 + sy / 2; }
    scr.geometry = m.split ? half : full; scr.position.set(tall ? -(0.5 - pw / 2) * w : side ? gap / 2 * w : 0, tall ? -(0.02 + sy) / 2 * h : 0, 0);
    api.navBox = { nx, ny, sx, sy }; tab.split = !!m.split; tab.setLayout(tab.want, true); api.navFit();
    // 몸통: 한 판 또는 두 판
    const slab = (cx, cy, ww, hh, d, r, mat, dz) => {
      const s = new THREE.Shape(), a = ww / 2, b = hh / 2; s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r); s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b); s.lineTo(-a + r, b); s.quadraticCurveTo(-a, b, -a, b - r); s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b);
      const q = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 6 }), mat); q.position.set(cx, cy, dz); q.userData.own = true; grp.add(q); return q;
    };
    const fr = m.fr, body2 = fr === 'alu' ? std(m.col ?? 0x8d969e, 0.85, 0.32) : fr === 'slim' ? std(m.col ?? 0x23262a, 0.7, 0.3) : fr === 'rug' ? std(m.col ?? 0xf2a21a, 0.05, 0.75) : fr === 'thin' ? std(m.col ?? 0xb9c0c7, 0.9, 0.22) : fr === 'white' ? std(m.col ?? 0xf1f3f5, 0.05, 0.35) : fr === 'retro' ? std(m.col ?? 0xb9b4a2, 0.05, 0.8) : fr === 'glow' ? std(0x0d0f13, 0.4, 0.4) : std(m.col ?? 0x17181b, 0.25, 0.6), glass = std(0x050608, 0.2, 0.16), dark = std(0x1b1d20, 0.5, 0.5);
    const box = [], sc = (lx, ly, lw, lh) => [scr.position.x + lx * w, scr.position.y + ly * h, lw * w, lh * h];
    if (!m.split) box.push([0, 0, w, h]); else if (side) box.push(sc(nx, ny, sx, sy), sc(0.5 - pw / 2, 0, pw, 1)); else box.push(sc(nx, (ny + sy / 2 - 0.5) / 2, pw, sy + 1.02));
    const ed = fr === 'built' ? 0.05 : fr === 'rug' ? 0.044 : fr === 'slim' ? 0.016 : fr === 'thin' ? 0.01 : fr === 'glow' ? 0.024 : fr === 'white' ? 0.036 : fr === 'retro' ? 0.075 : 0.03, dp = fr === 'built' ? 0.06 : fr === 'rug' ? 0.026 : fr === 'retro' ? 0.07 : fr === 'thin' ? 0.007 : 0.012;
    for (const [cx, cy, bw, bh] of box) {
      slab(cx, cy, bw + ed, bh + ed, dp, fr === 'rug' ? 0.022 : fr === 'built' ? 0.02 : 0.014, body2, -dp - 0.004); slab(cx, cy, bw + Math.min(ed, 0.025), bh + Math.min(ed, 0.025), 0.003, 0.01, glass, -0.0042);
      const cam = new THREE.Mesh(GEO.cyl8, new THREE.MeshBasicMaterial({ color: 0x1d2a38 })); cam.scale.set(0.0026, 0.001, 0.0026); cam.rotation.x = Math.PI / 2; cam.position.set(cx, cy + bh / 2 + 0.0062, 0); grp.add(cam);
      if (fr === 'rug') for (const a of [-1, 1]) for (const b of [-1, 1]) slab(cx + a * (bw / 2 + 0.008), cy + b * (bh / 2 + 0.008), 0.034, 0.034, 0.034, 0.012, dark, -0.032); // 튼튼한 고무 귀퉁이
      if (fr === 'glow') { const lm = new THREE.MeshBasicMaterial({ color: m.col ?? 0x2fd8ff }), e = 0.0045, W1 = bw + ed, H1 = bh + ed; for (const q of [-1, 1]) { slab(cx, cy + q * (H1 / 2 + e / 2), W1 + e * 2, e, 0.006, 0.002, lm, -0.009); slab(cx + q * (W1 / 2 + e / 2), cy, e, H1, 0.006, 0.002, lm, -0.009); } } // 네 둘레 불빛
      if (fr === 'hood') { const hd = (px, py, pw2, ph) => slab(px, py, pw2, ph, 0.085, Math.min(pw2, ph) * 0.4, body2, -0.012); hd(cx, cy + bh / 2 + 0.02, bw + 0.052, 0.01); hd(cx - bw / 2 - 0.02, cy + bh * 0.08, 0.01, bh * 0.84); hd(cx + bw / 2 + 0.02, cy + bh * 0.08, 0.01, bh * 0.84); } // 위 · 양옆 가리개
      if (fr === 'retro') { for (let q = 0; q < 5; q++) slab(cx - bw * 0.36 + q * bw * 0.18, cy - bh / 2 - 0.021, bw * 0.11, 0.015, 0.008, 0.003, q === 4 ? std(0xc8322b, 0, 0.6) : dark, -0.003); slab(cx + bw / 2 - 0.02, cy + bh / 2 + 0.037 + 0.05, 0.009, 0.1, 0.009, 0.003, dark, -0.04); slab(cx - bw * 0.36, cy + bh / 2 + 0.019, 0.05, 0.007, 0.004, 0.002, dark, -0.001); } // 단추 다섯 · 안테나
      if (fr === 'white') slab(cx + bw / 2 + 0.009, cy, 0.011, 0.011, 0.003, 0.0054, std(0xd3d8de, 0.3, 0.3), 0.0002); // 동그란 단추
      if (fr === 'built') { const lip = slab(cx, cy + bh / 2 + ed / 2 + 0.004, bw + ed + 0.02, 0.012, 0.05, 0.005, body2, -0.02); lip.rotation.x = 0.12; } // 햇빛 가리개
      if (fr === 'slim') slab(cx, cy - bh / 2 - ed / 2 - 0.0035, bw * 0.96, 0.0026, 0.004, 0.0012, new THREE.MeshBasicMaterial({ color: 0x39c6ff }), -0.006); // 아래 불빛 줄
    }
    // 받침: 대시보드 · 천장 · 기둥에서 태블릿 뒤로
    const S = new Merger(), rod = (x0, y0, z0, x1, y1, z1, r) => { const g = new THREE.Vector3(x1 - x0, y1 - y0, z1 - z0), l = g.length(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), g.normalize()); S.add(GEO.cyl8, dark, new THREE.Matrix4().compose(new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), q, new THREE.Vector3(r, l, r))); };
    const bx = x + Math.sin(m.r[1]) * -0.03, bz = z + Math.cos(m.r[1]) * 0.035, dY = o.y + 1.03, dZ = o.z - 0.5; // 태블릿 등 쪽
    if (m.stand === 'arm') { rod(x, dY, dZ, bx, y, bz, 0.011); S.add(GEO.cyl, dark, mx(x, dY + 0.006, dZ, 0, 0, 0, 0.04, 0.012, 0.04)); S.add(GEO.sph || GEO.cyl8, dark, mx(bx, y, bz, 0, 0, 0, 0.02, 0.02, 0.02)); }
    else if (m.stand === 'cup') { rod(x, dY, dZ + 0.04, bx, y, bz, 0.016); S.add(GEO.cyl, dark, mx(x, dY + 0.012, dZ + 0.04, 0, 0, 0, 0.055, 0.026, 0.055)); }
    else if (m.stand === 'neck') { S.add(GEO.cyl, dark, mx(x, dY + 0.004, dZ + 0.02, 0, 0, 0, 0.07, 0.01, 0.07)); rod(x, dY, dZ + 0.02, x * 0.35 + bx * 0.65, y - h * 0.12, bz * 0.7 + dZ * 0.3, 0.017); rod(x * 0.35 + bx * 0.65, y - h * 0.12, bz * 0.7 + dZ * 0.3, bx, y, bz, 0.017); }
    else if (m.stand === 'fin') { const c = Math.cos(m.r[1]) * 0.05, q = Math.sin(m.r[1]) * 0.05; for (const g of [-1, 1]) rod(bx + g * c, dY - 0.04, dZ - 0.02, bx + g * c, y - 0.02, bz + g * q + 0.012, 0.012); }
    else if (m.stand === 'box') S.add(GEO.box, body2, mx(bx + Math.sin(m.r[1]) * -0.05, (dY + y) / 2 - 0.09, bz + Math.cos(m.r[1]) * 0.09, 0, -m.r[1], 0, w * 0.7, Math.max(0.12, y - dY + 0.02), 0.08));
    else if (m.stand === 'hang') { const ty = Math.min(o.top - 0.02, y + 0.75); rod(x - 0.06, ty, z + 0.1, bx - 0.05, y + h * 0.3, bz, 0.012); rod(x + 0.06, ty, z + 0.1, bx + 0.05, y + h * 0.3, bz, 0.012); S.add(GEO.box, dark, mx(x, ty, z + 0.1, 0, 0, 0, 0.2, 0.03, 0.09)); }
    else if (m.stand === 'pole') { const px = bx - 0.09, pz = bz + 0.02; rod(px, o.y + 0.5, pz, px, Math.min(o.top - 0.05, y + 0.55), pz, 0.018); rod(px, y, pz, bx, y, bz, 0.013); }
    S.build(root);
    for (const c of root.children) if (c !== grp) c.traverse((q) => { q.userData.own = true; });
    api.w = w; api.h = h; api.x = x; api.yaw = m.r[1]; api.right = side ? w / 2 + gap / 2 * w : tall ? pw * w / 2 : w / 2; api.up = tall ? (1 + 0.02 + sy) / 2 * h : h / 2; tab.mount = m.id; return true;
  };
  // 지도 칸: 전체 지도면 태블릿을 다 덮어요
  api.navFit = () => { const b = api.navBox, f = !tab.split && tab.navW > NAV_W + 1; nav.scale.set(f ? 1 : b.sx, b.sy, 1); nav.position.set(f ? 0 : b.nx, b.ny, 0.0009); };
  // 왼쪽 칸 네모(0~1)를 지금 모양의 자리로
  api.map = (r) => { if (!tab.split || r[2] > 0.6) return r; const b = api.navBox, fx = (u) => b.nx + (u / R0 - 0.5) * b.sx + 0.5, fy = (v) => 0.5 - (b.ny + (0.5 - v) * b.sy); return [fx(r[0]), fy(r[1]), fx(r[2]), fy(r[3])]; };
  // 어떤 화면에서도 오른쪽 끝이 잘리지 않게: 운전석 눈(eye) · 고개 각도(pit) · 화각으로 실제로 보이는 자리를 계산해서 왼쪽 끝을 기준으로 줄여요
  const place = (k) => { grp.scale.setScalar(k); grp.position.x = api.x + (1 - k) * api.right * Math.cos(api.yaw); };
  api.fit = (eye, pit, hx) => {
    const key = pit.toFixed(2) + hx.toFixed(3); if (key === last) return; last = key; let k = 1;
    for (; k > 0.62; k -= 0.02) {
      place(k); let m = 0;
      for (const b of [1.08, -1.08]) { _e.set(1.08 * api.right * k, b * api.up * k, 0).applyQuaternion(rot).add(grp.position).sub(eye); m = Math.max(m, -_e.x / Math.max(0.05, _e.z * Math.cos(pit) + _e.y * Math.sin(pit))); }
      if (m <= hx * 0.985) break;
    }
    place(k);
  };
  tab.fresh = true; tab.navMesh = nav; tab.navFit = api.navFit; api.set('', 1); return api;
}
