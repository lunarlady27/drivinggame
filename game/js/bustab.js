// 🚌 운전석 오른쪽 태블릿 (버스 운행 단말기): 실제 시각 · 다음 정류장 · 앞차 / 뒷차 간격 · 배차실 문자
// 깜빡이를 켜면 이 화면 위에 그쪽 뒤 카메라가 떠요 (sidecam.js)
import * as THREE from 'three';
import { Merger, GEO, mx } from './util.js';

const F = '"Noto Sans KR", sans-serif', W = 960, H = 560;
const T = (t) => (globalThis.HP_I18N ? globalThis.HP_I18N.tr(t) : t);
const COL = { ok: '#43e58c', close: '#ff6f5e', far: '#ffbe3d', depot: '#8db4ff', none: '#6d8294' };
const rr = (g, x, y, w, h, r) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); };
function fit(g, t, max, size, weight = 800) { let s = size; g.font = `${weight} ${s}px ${F}`; while (g.measureText(t).width > max && s > size * 0.55) { s -= 2; g.font = `${weight} ${s}px ${F}`; } if (g.measureText(t).width > max) { while (t.length > 2 && g.measureText(t + '…').width > max) t = t.slice(0, -1); t += '…'; } return t; }

export function makeBusTablet() {
  const SC = globalThis.__rkLite ? 0.8 : 1.35, cv = document.createElement('canvas'); cv.width = Math.round(W * SC); cv.height = Math.round(H * SC);
  const g = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const mat = new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.95, roughness: 0.25 });
  let key = '';
  const bg = () => {
    const b = g.createLinearGradient(0, 0, W, H); b.addColorStop(0, '#0d1b2a'); b.addColorStop(0.55, '#081320'); b.addColorStop(1, '#050b13'); g.fillStyle = b; g.fillRect(0, 0, W, H);
    const r = g.createRadialGradient(W * 0.85, -40, 20, W * 0.85, -40, 620); r.addColorStop(0, 'rgba(70,150,220,.30)'); r.addColorStop(1, 'rgba(70,150,220,0)'); g.fillStyle = r; g.fillRect(0, 0, W, H);
  };
  const card = (x, y, w, h, c) => { const b = g.createLinearGradient(0, y, 0, y + h); b.addColorStop(0, 'rgba(255,255,255,.095)'); b.addColorStop(1, 'rgba(255,255,255,.035)'); g.fillStyle = b; rr(g, x, y, w, h, 26); g.fill(); g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 2; rr(g, x + 1, y + 1, w - 2, h - 2, 25); g.stroke(); if (c) { g.fillStyle = c; rr(g, x + 16, y + 22, 8, h - 44, 4); g.fill(); } };
  // 앞차 · 뒷차 칸 하나
  const gapCard = (x, lab, o) => {
    const none = !o || o.none, c = none ? COL.none : o.depot ? COL.depot : o.left ? COL.ok : COL[o.st] || COL.ok; card(x, 246, 450, 204, c);
    g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = '#a9bdcd'; g.font = `800 38px ${F}`; g.fillText(T(lab), x + 44, 300);
    const word = none ? '' : o.depot ? '기점 출발' : o.left ? '출발함' : { ok: '정상', close: '간격 좁음', far: '벌어짐' }[o.st] || ''; if (word) { g.textAlign = 'right'; g.fillStyle = c; g.font = `800 32px ${F}`; g.fillText(T(word), x + 424, 300); g.textAlign = 'left'; }
    const big = none ? '—' : o.depot ? o.at || '-' : o.left ? o.left : o.min < 1 ? T('곧') : String(Math.round(o.min)), num = /^\d+$/.test(big);
    g.fillStyle = '#ffffff'; g.font = `900 104px ${F}`; g.fillText(big, x + 42, 414); const bw = g.measureText(big).width;
    if (num) { g.fillStyle = '#cfdde8'; g.font = `800 44px ${F}`; g.fillText(T('분'), x + 52 + bw, 414); }
    const sub = none || o.depot || o.left ? '' : `${o.stops}${T('정류장')}`; if (sub) { g.textAlign = 'right'; g.fillStyle = '#a9bdcd'; g.font = `700 36px ${F}`; g.fillText(sub, x + 424, 414); g.textAlign = 'left'; }
  };
  return {
    tex, mat, canvas: cv,
    // d: { clock 'HH:MM', ap '오전', date, no, color, info(BusGap.info), stop, msg:{time,text}, sky, temp }
    draw(d) {
      const I = d.info, k = [d.clock, d.no, d.stop, d.msg && d.msg.text, d.dist, I && [I.interval, I.front, I.rear, I.term, I.adv].map((o) => (o && typeof o === 'object' ? [o.none, o.at, o.left, Math.round(o.min ?? o.left ?? 0), o.stops, o.st, o.dep, o.t].join() : o)).join('|'), d.temp].join('~');
      if (k === key) return false; key = k;
      g.setTransform(SC, 0, 0, SC, 0, 0); g.textBaseline = 'alphabetic'; bg();
      if (!I) { // 노선 없이 달릴 때: 큰 시계
        g.textAlign = 'center'; g.fillStyle = '#9fd4ff'; g.font = `800 40px ${F}`; g.fillText(d.date, W / 2, 112);
        g.fillStyle = '#fff'; g.font = `900 236px ${F}`; g.fillText(d.clock, W / 2, 336);
        g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(180, 388, 600, 2);
        g.fillStyle = '#cfdde8'; g.font = `800 44px ${F}`; g.fillText(`${d.sky || ''}  ${d.temp}°C`, W / 2, 462); g.fillStyle = '#6d8294'; g.font = `700 32px ${F}`; g.fillText(T('운행 노선 없음 · 회송'), W / 2, 522);
        tex.needsUpdate = true; return true;
      }
      // 위: 노선 번호 · 배차 간격 · 실제 시각
      g.font = `900 62px ${F}`; g.textAlign = 'center'; const bw = Math.max(120, Math.min(300, g.measureText(d.no).width + 48));
      g.fillStyle = d.color || '#2a63d4'; rr(g, 26, 22, bw, 84, 22); g.fill(); const hl = g.createLinearGradient(0, 22, 0, 106); hl.addColorStop(0, 'rgba(255,255,255,.28)'); hl.addColorStop(0.5, 'rgba(255,255,255,0)'); g.fillStyle = hl; rr(g, 26, 22, bw, 84, 22); g.fill();
      g.fillStyle = '#fff'; const no = fit(g, d.no, bw - 30, 62, 900); g.fillText(no, 26 + bw / 2, 86);
      g.textAlign = 'left'; g.fillStyle = '#8fa6b8'; g.font = `700 32px ${F}`; g.fillText(T('배차 간격'), 50 + bw, 56); g.fillStyle = '#e8f1f8'; g.font = `800 44px ${F}`; g.fillText(`${I.interval}${T('분')}`, 50 + bw, 102);
      g.textAlign = 'right'; g.fillStyle = '#fff'; g.font = `900 92px ${F}`; g.fillText(d.clock, W - 28, 98); const cw = g.measureText(d.clock).width; g.fillStyle = '#7fd4ff'; g.font = `800 32px ${F}`; g.fillText(d.ap, W - 44 - cw, 62);
      // 다음 정류장
      card(26, 122, 908, 110, null); g.textAlign = 'left'; g.fillStyle = '#8fa6b8'; g.font = `800 34px ${F}`; g.fillText(T('다음'), 52, 190);
      const dw = d.dist ? 190 : 20; g.fillStyle = '#ffdb5c'; const nm = fit(g, d.stop || '-', 908 - 130 - dw, 66, 900); g.fillText(nm, 140, 200);
      if (d.dist) { g.textAlign = 'right'; g.fillStyle = '#fff'; g.font = `800 46px ${F}`; g.fillText(d.dist, 912, 196); }
      gapCard(26, '▲ 앞차', I.front); gapCard(484, I.term ? '▼ 다음 차' : '▼ 뒷차', I.rear);
      // 아래 줄: 배차실 문자 → 출발 시각 → 조언
      const m = d.msg, foot = m ? ['📩 ' + m.text, '#ffe08a', 'rgba(255,200,60,.16)'] : I.term ? [`🕐 ${I.term.dep} ${T('출발')} · ${I.term.left > 0.5 ? Math.ceil(I.term.left) + T('분 뒤') : I.term.left > -2 ? T('지금 출발') : Math.round(-I.term.left) + T('분 늦음')}`, I.term.left < -2 ? '#ff9a8a' : '#9fd0ff', 'rgba(90,150,255,.16)'] : I.adv ? [I.adv.t.replace(/<[^>]+>/g, ''), I.adv.k === 'slow' ? '#ffcf7a' : I.adv.k === 'hurry' ? '#ff9a8a' : '#8ff0c0', 'rgba(255,255,255,.07)'] : [d.date, '#a9bdcd', 'rgba(255,255,255,.05)'];
      g.fillStyle = foot[2]; rr(g, 26, 466, 908, 72, 22); g.fill(); g.textAlign = 'center'; g.fillStyle = foot[1]; const ft = fit(g, foot[0], 860, 40, 800); g.fillText(ft, W / 2, 516);
      tex.needsUpdate = true; return true;
    },
  };
}
// 태블릿 몸통 (알루미늄 테 + 검은 유리) · 팔. 화면 판을 돌려줘요. x,y,z: 화면 가운데
export function addBusTablet(body, tab, x, y, z, footY, footZ) {
  const w = 0.3, h = w * H / W, R = [-0.24, Math.PI - 0.66, 0];
  const grp = new THREE.Group(); grp.position.set(x, y, z); grp.rotation.set(R[0], R[1], 0, 'YXZ'); body.add(grp);
  const slab = (ww, hh, d, r, mat, dz) => {
    const s = new THREE.Shape(), a = ww / 2, b = hh / 2; s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r); s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b); s.lineTo(-a + r, b); s.quadraticCurveTo(-a, b, -a, b - r); s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b);
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 6 }), mat); m.position.z = dz; grp.add(m); return m;
  };
  const alu = new THREE.MeshStandardMaterial({ color: 0x8d969e, metalness: 0.85, roughness: 0.32 }), glass = new THREE.MeshStandardMaterial({ color: 0x050608, metalness: 0.2, roughness: 0.16 });
  slab(w + 0.03, h + 0.03, 0.012, 0.014, alu, -0.016); slab(w + 0.025, h + 0.025, 0.003, 0.012, glass, -0.0042);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), tab.mat); scr.scale.set(w, h, 1); grp.add(scr);
  const cam = new THREE.Mesh(GEO.cyl8, new THREE.MeshBasicMaterial({ color: 0x1d2a38 })); cam.scale.set(0.0026, 0.001, 0.0026); cam.rotation.x = Math.PI / 2; cam.position.set(0, h / 2 + 0.0062, 0); grp.add(cam);
  // 받침 팔: 대시보드에서 태블릿 뒤로
  const M = new Merger(), dy = y - footY, dz = z - footZ, len = Math.hypot(dy, dz), am = new THREE.MeshStandardMaterial({ color: 0x1b1d20, metalness: 0.5, roughness: 0.5 });
  M.add(GEO.cyl8, am, mx(x, footY + dy / 2, footZ + dz / 2 + 0.012, Math.atan2(dz, dy), 0, 0, 0.011, len, 0.011)); M.add(GEO.cyl, am, mx(x, footY + 0.006, footZ, 0, 0, 0, 0.04, 0.012, 0.04)); M.add(GEO.sph || GEO.cyl8, am, mx(x - 0.008, y, z + 0.02, 0, 0, 0, 0.02, 0.02, 0.02)); M.build(body);
  return { mesh: scr, group: grp };
}
