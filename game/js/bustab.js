// 🚌 운전석 오른쪽 태블릿 (버스 운행 단말기): 왼쪽은 늘 내비(지도 · 회전 · 제한속도), 오른쪽은 실제 시각 · 다음 정류장 · 앞차 / 뒷차 간격 · 배차실 문자
// 깜빡이를 켜면 오른쪽 칸에 그쪽 뒤 카메라가 떠요 (내비는 안 가려요 · sidecam.js)
import * as THREE from 'three';
import { Merger, GEO, mx } from './util.js';
import { crispTex } from './sharp.js';
import { paint, keyOf, layOf, isCam } from './tabviews.js';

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
    const b = g.createLinearGradient(0, 0, W, H); b.addColorStop(0, '#0d1b2a'); b.addColorStop(0.55, '#081320'); b.addColorStop(1, '#050b13'); g.fillStyle = b; g.fillRect(0, 0, W, H);
    const r = g.createRadialGradient(W * 0.85, -40, 20, W * 0.85, -40, 520); r.addColorStop(0, 'rgba(70,150,220,.30)'); r.addColorStop(1, 'rgba(70,150,220,0)'); g.fillStyle = r; g.fillRect(0, 0, W, H);
  };
  const card = (x, y, w, h, c) => { const b = g.createLinearGradient(0, y, 0, y + h); b.addColorStop(0, 'rgba(255,255,255,.1)'); b.addColorStop(1, 'rgba(255,255,255,.04)'); g.fillStyle = b; rr(g, x, y, w, h, 22); g.fill(); g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 2; rr(g, x + 1, y + 1, w - 2, h - 2, 21); g.stroke(); if (c) { g.fillStyle = c; rr(g, x + 13, y + 18, 8, h - 36, 4); g.fill(); } };
  const txt = (t, x, y, size, col, al = 'left', w = 800) => { g.textAlign = al; g.fillStyle = col; g.font = `${w} ${size}px ${F}`; g.fillText(t, x, y); return g.measureText(t).width; };
  // 긴 글을 몇 줄로 나누기
  const wrap = (t, max, size, n) => { g.font = `800 ${size}px ${F}`; const out = []; let l = ''; for (const wd of t.split(' ')) { const q = l ? l + ' ' + wd : wd; if (g.measureText(q).width > max && l) { out.push(l); l = wd; } else l = q; } if (l) out.push(l); if (out.length > n) { out.length = n; out[n - 1] = fit(g, out[n - 1] + '…', max, size); } return out; };
  // 앞차 · 뒷차 칸 하나
  const gapCard = (y, lab, o) => {
    const none = !o || o.none, c = none ? COL.none : o.depot ? COL.depot : o.left ? COL.ok : COL[o.st] || COL.ok, hh = 104; card(X0, y, CW, hh, c);
    txt(T(lab), X0 + 36, y + 44, 32, '#b4c6d4');
    const word = none ? '' : o.depot ? '기점 출발' : o.left ? '출발함' : { ok: '정상', close: '간격 좁음', far: '벌어짐' }[o.st] || ''; if (word) txt(T(word), X0 + 36, y + 84, 27, c);
    const big = none ? '—' : o.depot ? o.at || '-' : o.left ? o.left : o.min < 1 ? T('곧') : String(Math.round(o.min)), num = /^\d+$/.test(big);
    let x = X0 + CW - 20; if (num) x -= txt(T('분'), x, y + 78, 34, '#cfdde8', 'right') + 6;
    txt(big, x, y + 80, num ? 76 : 58, '#ffffff', 'right', 900);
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
    tex, mat, canvas: cv, mtex, mmat, mcv, mg: m2, get lay() { return lay; }, get navW() { return NW; },
    // 화면 고르기: { full } 또는 { l, r }
    setLayout(o) {
      const n = layOf(o); if (n.full === lay.full && n.l === lay.l && n.r === lay.r) return false; lay = n; key = lkey = '';
      const w = n.full ? W : NAV_W; if (w !== NW) { NW = w; mcv.width = Math.round(MP * NW / NAV_W); mtex.dispose(); if (this.navMesh) { this.navMesh.scale.x = NW / W; this.navMesh.position.x = -0.5 + NW / W / 2; } }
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
      const w = NAV_W - 24; lkey = '';
      if (n) {
        const b = m2.createLinearGradient(0, 12, 0, 156); b.addColorStop(0, n.soon ? '#1fae5e' : '#2f78ff'); b.addColorStop(1, n.soon ? '#0f8745' : '#1a4fd0');
        m2.shadowColor = 'rgba(5,15,35,.45)'; m2.shadowBlur = 16; m2.shadowOffsetY = 4; pill(12, 12, w, 144, b, 24); m2.shadowColor = 'transparent'; m2.shadowBlur = 0; m2.shadowOffsetY = 0;
        arrow(n.t, 24, 24, 120);
        const nw = mt(n.num, 158, 92, 82, '#fff', 'left', 900); mt(n.unit, 164 + nw, 92, 44, '#dfe9ff', 'left', 800);
        const lim = n.t2 ? 280 : 372; m2.fillStyle = '#eaf1ff'; m2.textAlign = 'left'; const nm = fit(m2, n.word + (n.road ? ' · ' + n.road : ''), lim, 38, 800); m2.fillText(nm, 160, 138);
        if (n.t2) { pill(w - 88, 24, 88, 120, 'rgba(0,10,40,.28)', 18); arrow(n.t2, w - 74, 30, 60, '#dfe9ff'); mt(n.d2, w - 44, 128, 26, '#dfe9ff', 'center'); }
        if (n.prog > 0) { m2.fillStyle = 'rgba(255,255,255,.95)'; m2.fillRect(36, 149, (w - 48) * n.prog, 5); }
        if (n.lanes) { // 어느 차로로 가야 하는지
          const c = n.lanes.length, cw = Math.min(64, 480 / c), tw = cw * c + 20, x0 = (NAV_W - tw) / 2; pill(x0, 164, tw, 66, 'rgba(12,24,40,.9)', 16);
          n.lanes.forEach((l, i) => { const x = x0 + 10 + i * cw; if (l.rec) pill(x + 3, 169, cw - 6, 56, '#2f78ff', 12); const a = l.arr.length > 1 ? (l.rec && n.t !== 'S' && l.arr.includes(n.t) ? n.t : l.arr.replace('S', '') || 'S') : l.arr; arrow(ARROW[a] ? a : 'S', x + cw / 2 - 21, 176, 42, l.rec ? '#fff' : '#7f93a6'); });
        }
      }
      let x = 14; const y = NAV_W - 86;
      if (o.limit) { m2.beginPath(); m2.arc(x + 37, y + 36, 37, 0, 7); m2.fillStyle = '#fff'; m2.fill(); m2.lineWidth = 9; m2.strokeStyle = '#e02f2f'; m2.stroke(); mt(String(o.limit), x + 37, y + 50, o.limit > 99 ? 32 : 40, o.over ? '#e02f2f' : '#14202c', 'center', 900); x += 88; }
      if (o.cam) { const s = o.cam.d; m2.font = `900 34px ${F}`; const tw = m2.measureText(s).width + 100; pill(x, y + 6, tw, 60, '#d92d2d', 30); m2.font = `32px ${F}`; m2.textAlign = 'left'; m2.fillStyle = '#fff'; m2.fillText('📷', x + 20, y + 48); mt(s, x + 72, y + 48, 34, '#fff', 'left', 900); x += tw + 10; }
      if (o.road) { const max = Math.min(420, NW - 14 - x - 40); if (max > 90) { const nm = fit(m2, o.road, max, 30, 800), tw = m2.measureText(nm).width + 36; pill(NW - 14 - tw, y + 10, tw, 54, 'rgba(12,24,40,.86)', 27); m2.fillStyle = '#eaf3fa'; m2.textAlign = 'left'; m2.fillText(nm, NW + 4 - tw, y + 48); } }
      if (NW > NAV_W && o.ex) { // 전체 지도: 오른쪽 위에 시각 · 다음 정류장
        const e = o.ex, ww = 350, x0 = NW - ww - 14; pill(x0, 14, ww, e.stop ? 142 : 78, 'rgba(8,18,30,.88)', 22); mt(e.clock, x0 + ww - 20, 70, 50, '#fff', 'right', 900); if (e.no) { pill(x0 + 16, 28, Math.max(84, m2.measureText(e.no).width * 0.72 + 30), 50, e.color || '#2a63d4', 14); mt(e.no, x0 + 31, 66, 34, '#fff', 'left', 900); }
        if (e.stop) { m2.textAlign = 'left'; m2.fillStyle = '#ffdb5c'; const nm = fit(m2, e.stop, ww - 40 - (e.dist ? 110 : 0), 34, 900); m2.fillText(nm, x0 + 20, 128); if (e.dist) mt(e.dist, x0 + ww - 20, 128, 28, '#fff', 'right', 900); }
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
      g.setTransform(SC, 0, 0, SC, 0, 0); g.textBaseline = 'alphabetic'; bg(); const cx = X0 + CW / 2;
      if (!I) { // 노선 없이 달릴 때: 큰 시계 + 목적지
        txt(d.date, cx, 66, 30, '#9fd4ff', 'center'); txt(d.clock, cx, 178, 124, '#fff', 'center', 900); txt(`${d.sky || ''} ${d.temp}°C`, cx, 234, 32, '#cfdde8', 'center');
        if (D) {
          card(X0, 268, CW, 262, '#ff9d0a'); txt(T('목적지'), X0 + 38, 318, 30, '#a9bdcd'); wrap(D.name, CW - 60, 40, 2).forEach((l, i) => txt(l, X0 + 38, 370 + i * 48, 40, '#ffdb5c', 'left', 900));
          txt(D.rem, X0 + 38, 504, 42, '#fff', 'left', 900); txt(`${D.eta} ${T('도착')}`, X0 + CW - 18, 503, 27, '#cfdde8', 'right');
        } else { card(X0, 300, CW, 130, null); txt(T('운행 노선 없음'), cx, 358, 34, '#cfdde8', 'center'); txt(T('회송 · 자유 운행'), cx, 402, 28, '#8fa6b8', 'center'); }
        tex.needsUpdate = true; return true;
      }
      // 위: 노선 번호 · 실제 시각
      g.font = `900 50px ${F}`; const bw = Math.max(92, Math.min(170, g.measureText(d.no).width + 36));
      g.fillStyle = d.color || '#2a63d4'; rr(g, X0, 18, bw, 70, 18); g.fill(); const hl = g.createLinearGradient(0, 18, 0, 88); hl.addColorStop(0, 'rgba(255,255,255,.28)'); hl.addColorStop(0.5, 'rgba(255,255,255,0)'); g.fillStyle = hl; rr(g, X0, 18, bw, 70, 18); g.fill();
      g.fillStyle = '#fff'; g.textAlign = 'center'; const no = fit(g, d.no, bw - 20, 50, 900); g.fillText(no, X0 + bw / 2, 71);
      txt(d.clock, X0 + CW, 80, 70, '#fff', 'right', 900);
      // 다음 정류장
      card(X0, 104, CW, 142, '#ffdb5c'); txt(T('다음 정류장'), X0 + 36, 148, 29, '#a9bdcd'); if (d.dist) txt(d.dist, X0 + CW - 20, 150, 36, '#fff', 'right', 900);
      g.textAlign = 'left'; g.fillStyle = '#ffdb5c'; const nm = fit(g, d.stop || '-', CW - 56, 54, 900); g.fillText(nm, X0 + 36, 218);
      gapCard(258, '▲ 앞차', I.front);
      const m = d.msg;
      if (m) { // 배차실 문자: 뒷차 자리까지 크게
        g.fillStyle = 'rgba(255,190,50,.17)'; rr(g, X0, 374, CW, 168, 22); g.fill(); g.strokeStyle = 'rgba(255,205,90,.5)'; g.lineWidth = 2; g.stroke();
        txt('📩 ' + T('배차실'), X0 + 22, 414, 28, '#ffcf6a'); wrap(m.text, CW - 44, 32, 3).forEach((l, i) => txt(l, X0 + 22, 454 + i * 38, 32, '#ffedc0'));
      } else {
        gapCard(374, I.term ? '▼ 다음 차' : '▼ 뒷차', I.rear);
        const foot = I.term ? [`${I.term.dep} ${T('출발')} · ${I.term.left > 0.5 ? Math.ceil(I.term.left) + T('분 뒤') : I.term.left > -2 ? T('지금 출발') : Math.round(-I.term.left) + T('분 늦음')}`, I.term.left < -2 ? '#ff9a8a' : '#a9d5ff', 'rgba(90,150,255,.2)'] : I.adv ? [I.adv.t.replace(/<[^>]+>/g, ''), I.adv.k === 'slow' ? '#ffcf7a' : I.adv.k === 'hurry' ? '#ff9a8a' : '#8ff0c0', 'rgba(255,255,255,.08)'] : [`${T('배차 간격')} ${I.interval}${T('분')}`, '#b4c6d4', 'rgba(255,255,255,.06)'];
        g.fillStyle = foot[2]; rr(g, X0, 490, CW, 54, 18); g.fill(); g.textAlign = 'center'; g.fillStyle = foot[1]; const ft = fit(g, foot[0], CW - 24, 32, 800); g.fillText(ft, cx, 528);
      }
      tex.needsUpdate = true; return true;
    },
  };
}
// 태블릿 몸통 (알루미늄 테 + 검은 유리) · 팔. 화면 판을 돌려줘요. x,y,z: 화면 가운데
export function addBusTablet(body, tab, x, y, z, footY, footZ) {
  const w = 0.34, h = w * H / W, R = [-0.24, Math.PI - 0.66, 0];
  const grp = new THREE.Group(); grp.position.set(x, y, z); grp.rotation.set(R[0], R[1], 0, 'YXZ'); body.add(grp);
  const slab = (ww, hh, d, r, mat, dz) => {
    const s = new THREE.Shape(), a = ww / 2, b = hh / 2; s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r); s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b); s.lineTo(-a + r, b); s.quadraticCurveTo(-a, b, -a, b - r); s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b);
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 6 }), mat); m.position.z = dz; grp.add(m); return m;
  };
  const alu = new THREE.MeshStandardMaterial({ color: 0x8d969e, metalness: 0.85, roughness: 0.32 }), glass = new THREE.MeshStandardMaterial({ color: 0x050608, metalness: 0.2, roughness: 0.16 });
  slab(w + 0.03, h + 0.03, 0.012, 0.014, alu, -0.016); slab(w + 0.025, h + 0.025, 0.003, 0.012, glass, -0.0042);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), tab.mat); scr.scale.set(w, h, 1); grp.add(scr);
  const nav = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), tab.mmat); nav.scale.set(NAV_W / W, 1, 1); nav.position.set(-0.5 + NAV_W / W / 2, 0, 0.0009); scr.add(nav); // 내비 칸
  const cam = new THREE.Mesh(GEO.cyl8, new THREE.MeshBasicMaterial({ color: 0x1d2a38 })); cam.scale.set(0.0026, 0.001, 0.0026); cam.rotation.x = Math.PI / 2; cam.position.set(0, h / 2 + 0.0062, 0); grp.add(cam);
  // 받침 팔: 대시보드에서 태블릿 뒤로
  const M = new Merger(), dy = y - footY, dz = z - footZ, len = Math.hypot(dy, dz), am = new THREE.MeshStandardMaterial({ color: 0x1b1d20, metalness: 0.5, roughness: 0.5 });
  M.add(GEO.cyl8, am, mx(x, footY + dy / 2, footZ + dz / 2 + 0.012, Math.atan2(dz, dy), 0, 0, 0.011, len, 0.011)); M.add(GEO.cyl, am, mx(x, footY + 0.006, footZ, 0, 0, 0, 0.04, 0.012, 0.04)); M.add(GEO.sph || GEO.cyl8, am, mx(x - 0.008, y, z + 0.02, 0, 0, 0, 0.02, 0.02, 0.02)); M.build(body);
  // 어떤 화면에서도 오른쪽 끝이 잘리지 않게: 운전석 눈(eye) · 고개 각도(pit) · 화각으로 실제로 보이는 자리를 계산해서 왼쪽 끝을 기준으로 줄여요
  const _e = new THREE.Vector3(), rot = grp.quaternion.clone(); let last = '';
  const place = (k) => { grp.scale.setScalar(k); grp.position.x = x + (1 - k) * w / 2 * Math.cos(0.66); };
  const fit = (eye, pit, hx) => {
    const key = pit.toFixed(2) + hx.toFixed(3); if (key === last) return; last = key; let k = 1;
    for (; k > 0.62; k -= 0.02) {
      place(k); let m = 0;
      for (const [a, b] of [[0.55, 0.55], [0.55, -0.55]]) { _e.set(a * w * k, b * h * k, 0).applyQuaternion(rot).add(grp.position).sub(eye); m = Math.max(m, -_e.x / Math.max(0.05, _e.z * Math.cos(pit) + _e.y * Math.sin(pit))); }
      if (m <= hx * 0.985) break;
    }
    place(k);
  };
  tab.navMesh = nav;
  return { mesh: scr, group: grp, fit, nav };
}
