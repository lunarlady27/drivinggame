// 도시 시설: 주유소 · 버스 차고지 (광주와 다른 도시 모두, 큰길 옆 빈 땅에 자동 배치)
import * as THREE from 'three';
import { W, addOBox, LANE_W } from './roadnet.js';
import { Merger, mx } from './util.js';

const GAS_BRANDS = [['한빛오일', '#d0322f'], ['누리에너지', '#1f8a4c'], ['빛고을주유소', '#e67e22'], ['푸른에너지', '#1f6fd1'], ['하늘주유소', '#7a4ff0']];
let MATS = null;
function mats() {
  if (MATS) return MATS;
  const S = (c, r = 0.7, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
  MATS = {
    asphalt: S(0x3a3d42, 0.95), concrete: S(0xb9bcc0, 0.9), white: S(0xf3f4f6, 0.5), canopy: S(0xf7f7f7, 0.45),
    metal: S(0x9aa1a8, 0.4, 0.6), glass: S(0x8fb6d2, 0.15, 0.3), dark: S(0x2a2e33, 0.6), fence: S(0x6d757d, 0.6, 0.4),
    line: new THREE.MeshBasicMaterial({ color: 0xf2f2f2, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
    yline: new THREE.MeshBasicMaterial({ color: 0xffc928, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
  };
  return MATS;
}
const BOX = new THREE.BoxGeometry(1, 1, 1);
const PLANE = new THREE.PlaneGeometry(1, 1);
function signTex(lines, bg, w = 512, h = 128) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const T = (t) => (globalThis.HP_I18N && HP_I18N.lang === 'en' ? HP_I18N.tr(t) : t);
  lines.forEach(([t, s], i) => {
    let fs = Math.round(h * s);
    g.font = `900 ${fs}px "Noto Sans KR", sans-serif`;
    while (g.measureText(T(t)).width > w * 0.92 && fs > 10) { fs -= 2; g.font = `900 ${fs}px "Noto Sans KR", sans-serif`; }
    g.fillText(T(t), w / 2, h * (lines.length === 1 ? 0.52 : 0.33 + i * 0.4));
  });
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
}
// 로컬 좌표 (u: 도로 방향, v: 도로에서 멀어지는 쪽) → 월드
function frame(e, s, side) {
  const ox = e.a.x + e.dir.x * s, oz = e.a.z + e.dir.z * s;
  const rx = -e.dir.z * side, rz = e.dir.x * side; // 도로 오른쪽(side=1) 바깥 방향
  return { at: (u, v) => ({ x: ox + e.dir.x * u + rx * v, z: oz + e.dir.z * u + rz * v }), ang: e.heading, rx, rz };
}
// 비스듬한 길가 시설의 자리: 네 귀퉁이를 다 감싸는 상자 + 진짜 네모 안인지 (예전엔 두 귀퉁이만 봐서 비스듬하면 자리가 실처럼 얇아져 '차고지 안'으로 안 보였어요)
function areaOf(F, hu, v0, v1) {
  const c = [F.at(-hu, v0), F.at(hu, v0), F.at(-hu, v1), F.at(hu, v1)], o = F.at(0, 0), d = F.at(1, 0), r = F.at(0, 1), xs = c.map((q) => q.x), zs = c.map((q) => q.z);
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs), has: (x, z, m = 0) => { const a = x - o.x, b = z - o.z, u = a * (d.x - o.x) + b * (d.z - o.z), v = a * (r.x - o.x) + b * (r.z - o.z); return Math.abs(u) < hu + m && v > v0 - m && v < v1 + m; } };
}
// 🅿️ 차고지 마당 길: 주차 자리 ↔ 출입구 ↔ 찻길 (자율주행이 나가고 들어올 때 따라가요)
//  F: 마당 좌표계, ug: 출입구 u, av: 통로 v, su: 출발 자리 u, vmax: 통로에서 갈 수 있는 가장 안쪽 v
function yardOf(F, e, s, side, ug, av, su, vmax) {
  const L = side > 0 ? e.fwd : e.bwd; if (!L) return null;
  const d = side > 0 ? 1 : -1, v0 = L.median / 2 + (L.n - 0.5) * LANE_W, sL = (u) => (d > 0 ? s + u : e.len - s - u); // 가장 바깥 차로 가운데
  return {
    L, gateS: sL(ug), hw: e.hw,
    // R: 차가 돌 수 있는 반지름. out: 나가는 길 / 들어오는 길. 돌려주는 것: { pts, gate(찻길에 닿기 직전 점 번호), s(찻길에 올라타는 지점) }
    path(out, R) {
      const uv = [], arc = (cu, cv, a0, a1) => { const n = Math.max(3, Math.ceil(Math.abs(a1 - a0) / 0.2)); for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; uv.push([cu + R * Math.cos(a), cv + R * Math.sin(a)]); } };
      const U = (d > 0) === out, H = Math.PI / 2; let a = av;
      const okU = (u) => (out ? sL(u) < L.s1 - 1 : sL(u) > L.s0 + 1); // 길이 짧으면(막다른 골목 끝 차고지) 길 끝까지만 — 교차로를 지나쳐 밭으로 가지 않게
      if (U) { // 통로 → 출입구 → 찻길에서 반대쪽으로 크게 돌아 나감 (나갈 때 순서로 만들고, 들어올 땐 뒤집음)
        a = Math.min(vmax, Math.max(av, v0 + 2 * R)); const r2 = Math.min(R, (a - v0) / 2), uc = ug + r2, R0 = R; R = r2;
        uv.push([su, av]); if (a > av + 0.3) uv.push([Math.max(uc + 1, su - 9), a]); arc(uc, a - R, H, 2 * H); arc(uc, v0 + R, 2 * H, 3 * H); R = R0; for (let k = 4; k <= 60 && okU(uc + k); k += 4) uv.push([uc + k, v0]);
      } else { // 통로 → 비스듬히 → 같은 방향 찻길
        const D = av - v0, th = D >= 2 * R ? H : Math.acos(1 - D / (2 * R)), h = R * Math.sin(th);
        uv.push([su, av]); if (su > ug + h + 1) uv.push([ug + h, av]); arc(ug + h, av - R, H, H + th); arc(ug - h, v0 + R, -H + th, -H); for (let k = 4; k <= 60 && okU(ug - h - k); k += 4) uv.push([ug - h - k, v0]);
      }
      let gate = uv.findIndex((q) => q[1] < e.hw + 2.2); const end = uv[uv.length - 1][0]; if (!out) { uv.reverse(); gate = uv.length - gate; }
      return { pts: uv.map(([u, v]) => ({ ...F.at(u, v), y: 0, el: false })), gate, s: sL(end), in: !out, L };
    },
  };
}
function put(group, mat, p, y0, y1, w, l, ang, col) {
  const m = new THREE.Mesh(BOX, mat); m.position.set(p.x, (y0 + y1) / 2, p.z); m.scale.set(w, y1 - y0, l); m.rotation.y = ang;
  if (col !== undefined) { m.material = mat.clone(); m.material.color.set(col); }
  m.castShadow = y1 - y0 > 2; m.receiveShadow = true; group.add(m); return m;
}
function flat(group, mat, p, y, w, l, ang) { const m = new THREE.Mesh(PLANE, mat); m.rotation.set(-Math.PI / 2, ang, 0, 'YXZ'); m.position.set(p.x, y, p.z); m.scale.set(w, l, 1); m.receiveShadow = true; group.add(m); return m; }

// 🅿️ 차고지 꾸미기: 차고지마다 다른 모습 — 0 전기버스 충전소(태양광 지붕) · 1 천연가스 충전소(벽돌 사무실) · 2 세차장(컨테이너 사무실) · 3 오래된 차고지(기와 지붕 · 나무)
//  o: { hl 반 길이, hd 반 깊이, gate [u0,u1] 출입구, of 사무실 { u, v, w 깊이, l 길이 }, bays [[v 가운데, u0, u1, 칸 수]], strip [u0,u1] 앞 화단 }
let VC = null, WIN = null, LAMP = null;
const h32 = (t) => { let h = 2166136261; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); return h >>> 0; };
function dressDepot(g, F, ang, off, hw, name, color, o) {
  if (!VC) { VC = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }); WIN = new THREE.MeshStandardMaterial({ color: 0x86a9c0, roughness: 0.18, metalness: 0.2, emissive: 0xffd9a0, emissiveIntensity: 0 }); LAMP = new THREE.MeshBasicMaterial({ color: 0xfff3da }); if (W.buildingMats) W.buildingMats.push(WIN); }
  const st = h32(name) % 4, M = mats(), G = new Merger(), R = (k) => ((h32(name + k) >>> 7) % 1000) / 1000;
  // 상자: u(길 방향) v(깊이) 바닥 y0 ~ y1, 깊이 w, 길이 l
  const box = (u, v, y0, y1, w, l, col, mat = VC, ry = 0, rz = 0) => { const q = F.at(u, v); G.add(BOX, mat, mx(q.x, (y0 + y1) / 2, q.z, 0, ang + ry, rz, w, y1 - y0, l), col); };
  const cyl = (u, v, y0, y1, r, col, mat = VC) => { const q = F.at(u, v); G.add(CYL, mat, mx(q.x, (y0 + y1) / 2, q.z, 0, 0, 0, r, y1 - y0, r), col); };
  const { hl, hd, of } = o, back = off + hd, front = off - hd;
  // 울타리: 낮은 턱 + 기둥 + 가로대 (초록 · 회색 · 흰색)
  const fc = [0x4c8f63, 0x8b949c, 0xe6e9ec, 0x5d7f9c][Math.floor(R('f') * 4)], run = (u0, v0, u1, v1) => { const L = Math.hypot(u1 - u0, v1 - v0), n = Math.max(1, Math.round(L / 3)), al = Math.abs(u1 - u0) > Math.abs(v1 - v0), cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, W2 = al ? 0.05 : L, L2 = al ? L : 0.05; box(cu, cv, 0, 0.35, al ? 0.2 : L, al ? L : 0.2, 0xb3b6b8); for (const y of [0.75, 1.2, 1.7]) box(cu, cv, y, y + 0.06, W2, L2, fc); for (let k = 0; k <= n; k++) box(u0 + (u1 - u0) * k / n, v0 + (v1 - v0) * k / n, 0.3, 1.85, 0.08, 0.08, fc); };
  run(-hl, back, hl, back); run(-hl, front, -hl, back); run(hl, front, hl, back); run(o.gate[1], front, hl, front); if (o.gate[0] > -hl + 0.5) run(-hl, front, o.gate[0], front);
  // 출입구: 노란 기둥 · 올라간 차단봉 · 경비실 옆 표시
  for (const u of o.gate) { cyl(u, front, 0, 1.1, 0.09, 0xf2c21a); box(u, front, 0.5, 0.62, 0.2, 0.2, 0x222222); }
  box(o.gate[1] + 0.35, front + 0.5, 0, 1.05, 0.4, 0.5, 0xe8ecef); { const q = F.at(o.gate[1] + 0.35, front + 0.5); for (let k = 0; k < 5; k++) G.add(BOX, VC, mx(q.x, 1.3 + k * 0.75, q.z, 0, ang, 0, 0.07, 0.75, 0.1), k % 2 ? 0xffffff : 0xe23b2e); }
  // 바닥 화살표 · 번호 칸 앞 노란 선
  for (const [v, u0, u1] of o.bays) { const vf = v - 6.7; flat(g, M.yline, F.at((u0 + u1) / 2, vf), 0.052, 0.18, u1 - u0, ang); for (let u = u0; u <= u1 + 0.1; u += (u1 - u0) / (o.n || 5)) box(u, v + 6.4, 0, 0.14, 0.25, 1.9, 0xf0c22a); }
  // 사무실: 모양 4가지
  const { u: ou, v: ov, w: ow, l: ol } = of, fv = ov - ow / 2, winRow = (y0, y1, n, m = 0.5) => { const step = (ol - 2 * m) / n; for (let k = 0; k < n; k++) box(ou - ol / 2 + m + step * (k + 0.5), fv - 0.03, y0, y1, 0.08, step - 0.5, 0, WIN); };
  const col = new THREE.Color(color).getHex();
  if (st === 0) { box(ou, ov, 0, 3.9, ow, ol, 0xf4f6f7); box(ou, ov, 3.9, 4.25, ow + 0.5, ol + 0.5, 0x39424a); box(ou, fv - 0.05, 3.2, 3.75, 0.1, ol, col); winRow(1, 2.9, 3); }
  else if (st === 1) { const h2 = o.big ? 8 : 6.6; box(ou, ov, 0, h2, ow, ol, 0xa35a42); box(ou, ov, h2, h2 + 0.35, ow + 0.3, ol + 0.3, 0xd9d4ca); box(ou, fv - 0.04, 3.1, 3.4, 0.14, ol + 0.1, 0xd9d4ca); winRow(1, 2.6, 2, 0.7); winRow(4.1, 5.7, 3); box(ou, fv - 0.7, 2.7, 2.85, 1.4, 2.6, 0xd9d4ca); }
  else if (st === 2) { const c2 = [0x2f6fb0, 0xd9642c, 0x3c8c74][Math.floor(R('c') * 3)]; box(ou, ov - ow * 0.18, 0, 2.7, ow * 0.55, ol, c2); box(ou + ol * 0.06, ov - ow * 0.12, 2.75, 5.4, ow * 0.55, ol * 0.86, 0xe9ebec); for (let k = 0; k < 9; k++) box(ou - ol / 2 + 0.4 + k * (ol - 0.8) / 8, ov - ow * 0.18 - ow * 0.28, 0.1, 2.6, 0.06, 0.08, 0xffffff); { const f2 = ov - ow * 0.18 - ow * 0.275; for (const k of [-0.24, 0.2]) box(ou + ol * k, f2 - 0.05, 1, 2.1, 0.08, ol * 0.24, 0, WIN); for (const k of [-0.2, 0.22]) box(ou + ol * (0.06 + k), f2 + ow * 0.055, 3.6, 4.8, 0.08, ol * 0.26, 0, WIN); } for (let k = 0; k < 8; k++) box(ou - ol / 2 - 0.25 - k * 0.28, f2v(ov, ow), k * 0.34, k * 0.34 + 0.1, 1, 0.3, 0x8a9096); }
  else { box(ou, ov, 0, 3.4, ow, ol, 0xe9e0cc); winRow(1, 2.4, 2, 0.8); const rf = 0x8c4a36; for (const sg of [1, -1]) { const q = F.at(ou, ov + sg * ow * 0.26); G.add(BOX, VC, mx(q.x, 4.05, q.z, 0, ang, sg * 0.42 * (F.rx * Math.cos(ang) - F.rz * Math.sin(ang) > 0 ? -1 : 1), ow * 0.6, 0.18, ol + 0.9), rf); } box(ou, ov, 3.4, 4.4, 0.4, ol - 0.2, 0xe9e0cc); }
  // 특징 시설
  if (st === 0) { // 태양광 지붕 + 충전기
    for (const [v, u0, u1] of o.bays) { const L = u1 - u0, y = 4.9; box((u0 + u1) / 2, v + 0.8, y, y + 0.18, 11.5, L + 1, 0xeef1f3); for (let k = 0; k < Math.round(L / 2.2); k++) for (let j = 0; j < 4; j++) box(u0 + 1.1 + k * 2.2, v - 3.4 + j * 2.8, y + 0.2, y + 0.27, 2.6, 2.05, 0x1c2f55); box((u0 + u1) / 2, v - 4.95, y - 0.12, y + 0.24, 0.12, L + 1.1, col);
      const n = Math.round(L / 6.5); for (let k = 0; k <= n; k++) { const u = u0 + (L * k) / n; box(u, v + 6.1, 0, y, 0.28, 0.28, 0xdfe3e6); box(u, v + 5.6, 0, 1.75, 0.45, 0.6, 0xf4f6f7); box(u, v + 5.35, 1.05, 1.5, 0.05, 0.42, 0x17c06a, LGT()); box(u, v + 5.34, 0.5, 0.95, 0.05, 0.3, 0x222a31); } }
  } else if (st === 1) { // 천연가스 탱크 · 충전기
    const u = o.strip[1] - 4, v = front + 2.2; for (let k = 0; k < 4; k++) for (let j = 0; j < 2; j++) { const q = F.at(u - 1.8 + k * 1.2, v); G.add(CYL, VC, mx(q.x, 0.75 + j * 1.05, q.z, Math.PI / 2, 0, 0, 0.45, 2.6, 0.45, ang), 0xe9edf0); } box(u, v, 0, 0.28, 2.6, 5.4, 0xb3b6b8); for (const a of [-2.5, 2.5]) box(u + a, v, 0, 2.6, 2.3, 0.12, 0x2f6fb0);
    for (const k of [0, 1]) { const d = u - 6.5 - k * 3; box(d, v - 0.3, 0, 0.2, 1.2, 1.4, 0xb3b6b8); box(d, v - 0.3, 0.2, 2, 0.6, 0.9, 0x2f6fb0); box(d, v - 0.62, 1.2, 1.75, 0.06, 0.6, 0, WIN); for (const a of [-0.8, 0.8]) cyl(d + a, v + 0.5, 0, 1, 0.07, 0xf2c21a); }
  } else if (st === 2) { // 자동 세차기 (앞 화단 자리)
    const u = o.strip[1] - 5, v = front + 2.4; for (const a of [-1.75, 1.75]) { box(u, v + a, 0, 4.1, 0.35, 1.6, 0x2f6fb0); cyl(u + 0.2, v + a * 0.72, 0.25, 3.7, 0.34, 0x2aa7e0); } box(u, v, 4.1, 4.75, 3.9, 1.6, 0xf4f6f7); box(u - 0.83, v, 4.2, 4.65, 3.2, 0.06, 0x2aa7e0); box(u + 3, v + 1.7, 0, 1.6, 0.9, 1.4, 0xdfe3e6);
  } else { // 오래된 나무 · 평상
    const u = o.strip[1] - 4, v = front + 2.2; box(u, v, 0.38, 0.5, 1.8, 2.6, 0x9a6b42); for (const a of [-1, 1]) for (const b of [-0.7, 0.7]) box(u + a, v + b, 0, 0.4, 0.12, 0.12, 0x6e4a2c); box(u - 4, v - 0.3, 0, 1.9, 0.5, 1.1, 0xd23b2e); box(u - 4, v - 0.05 - 0.52, 0.7, 1.6, 0.05, 0.8, 0, WIN);
  }
  // 앞 화단 (낮은 나무) · 타이어 더미 · 쓰레기통
  const s0 = o.strip[0], s1 = o.strip[1] - (st === 1 ? 14 : 9); if (s1 > s0 + 2) { box((s0 + s1) / 2, front + 1, 0, 0.3, 1.2, s1 - s0, 0x9b9a92); for (let u = s0 + 0.6; u < s1 - 0.3; u += 1.15) { const q = F.at(u, front + 1); G.add(BALL, VC, mx(q.x, 0.62, q.z, 0, u, 0, 0.62, 0.5 + ((u * 7.3) % 1) * 0.16, 0.6), [0x4d7d3b, 0x5a8a42, 0x44713a][Math.floor(Math.abs(u * 3.1)) % 3]); } }
  { const tu = hl - 1.4, tv = back - 1.3; for (let k = 0; k < 4; k++) cyl(tu, tv, k * 0.3, k * 0.3 + 0.27, 0.5, 0x1b1c1e); cyl(tu - 1.2, tv, 0, 0.27, 0.5, 0x1b1c1e); }
  // 정비동 (큰 차고지): 셔터 문 두 개 · 위 창 · 회사 색 띠
  if (o.big) { for (const a of [-4.2, 4.2]) { box(32 + a, off - 3.12, 0, 5.4, 0.12, 6.6, 0xc9ced3); for (let k = 0; k < 9; k++) box(32 + a, off - 3.2, 0.3 + k * 0.58, 0.36 + k * 0.58, 0.05, 6.5, 0x8d959c); box(32 + a, off - 3.14, 5.4, 5.75, 0.2, 7, 0xf2c21a); } box(32, off - 3.1, 7.2, 8.1, 0.12, 18.2, col); for (let k = 0; k < 6; k++) box(24.8 + k * 2.9, off - 3.12, 6.05, 6.95, 0.1, 2.3, 0, WIN); }
  // 야간 조명탑 2개
  for (const [u, v] of o.poles) { cyl(u, v, 0, 9, 0.1, 0x6f777e); box(u, v - 0.35, 8.8, 9.05, 0.5, 1.5, 0x2a2e33); for (const a of [-0.45, 0.45]) box(u + a, v - 0.4, 8.72, 8.8, 0.36, 0.5, 0, LAMP); if (W.mats && W.mats.lampPool) { const f = flat(g, W.mats.lampPool, F.at(u, v - 5), 0.09, 26, 30, ang); f.renderOrder = 2; } }
  if (W.mats && W.mats.lampPool) { const f = flat(g, W.mats.lampPool, F.at(0, off - hd * 0.25), 0.085, hd * 2.1, hl * 1.9, ang); f.renderOrder = 2; }
  G.build(g, { cast: true, receive: true });
}
const f2v = (ov, ow) => ov - ow * 0.18;
const CYL = new THREE.CylinderGeometry(1, 1, 1, 10), BALL = new THREE.IcosahedronGeometry(1, 0);
let _lgt = null; const LGT = () => _lgt || (_lgt = new THREE.MeshBasicMaterial({ color: 0x25e07f }));

// 빈 땅인지: 사각형 안 점들이 건물 · 도로 · 물에 걸리지 않아야
function rectFree(F, c, ang, hw, hl) {
  const s = Math.sin(ang), co = Math.cos(ang);
  for (let a = -1; a <= 1; a += 0.5) for (let b = -1; b <= 1; b += 0.5) {
    const u = a * hl, v = b * hw;
    const x = c.x + s * u + co * v, z = c.z + co * u - s * v;
    if (!F(x, z)) return false;
  }
  return true;
}

// ---------- 주유소 ----------
function buildGas(scene, e, s, side, name, color) {
  const M = mats(), g = new THREE.Group();
  const F = frame(e, s, side), ang = e.heading;
  const off = e.hw + 3 + 13; // 차도 끝 + 보도 + 마당 반폭
  const C = F.at(0, off);
  flat(g, M.asphalt, C, 0.03, 26, 40, ang);
  // 진입로 2개
  for (const u of [-14, 14]) flat(g, M.concrete, F.at(u, e.hw + 1.6), 0.025, 3.6, 8, ang);
  // 캐노피 + 기둥
  put(g, M.canopy, F.at(0, off - 2), 5.6, 6.4, 14, 24, ang);
  put(g, M.canopy, F.at(0, off - 2), 6.4, 6.7, 14.2, 24.2, ang, color);
  for (const [u, v] of [[-8, -4], [8, -4], [-8, 3], [8, 3]]) { const p = F.at(u, off - 2 + v); put(g, M.metal, p, 0, 5.6, 0.5, 0.5, ang); addOBox(p.x, p.z, 0.4, 0.4, ang, 'pole'); }
  // 주유기
  for (const u of [-4.5, 4.5]) { const p = F.at(u, off - 2); put(g, M.white, p, 0, 1.9, 1.1, 2.0, ang); put(g, M.white, p, 1.9, 2.15, 1.2, 2.1, ang, color); addOBox(p.x, p.z, 0.65, 1.1, ang, 'pump'); }
  // 매장
  const shop = F.at(0, off + 9); put(g, M.white, shop, 0, 4.6, 8, 16, ang); put(g, M.glass, F.at(0, off + 4.95), 0.3, 3.6, 0.1, 12, ang); put(g, M.white, shop, 4.6, 5, 8.4, 16.4, ang, color);
  addOBox(shop.x, shop.z, 4, 8, ang, 'bld');
  // 가격 간판 (기둥)
  const sp = F.at(15, e.hw + 4.5); put(g, M.dark, sp, 0, 7.2, 0.35, 0.35, ang); addOBox(sp.x, sp.z, 0.3, 0.3, ang, 'pole');
  const sm = new THREE.Mesh(PLANE, signTex([[name, 0.34], ['휘발유 1,659  경유 1,529', 0.22]], color, 512, 160));
  sm.position.set(sp.x, 6.1, sp.z); sm.scale.set(4.2, 1.3, 1); sm.rotation.y = ang + Math.PI / 2; g.add(sm);
  scene.add(g);
  return { C, zone: { type: 'fuel', name, ...areaOf(F, 20, off - 13, off + 13) } };
}

// ---------- 버스 차고지 ----------
// 주차된 버스: 부품마다 인스턴스 하나로 (차고지 하나에 그리기 7번) — 흰 아랫면 · 색 윗면 · 창 띠 · 앞유리 · 지붕 · 바퀴 · 행선지판
const PB_PARTS = (() => {
  const B = () => new THREE.BoxGeometry(1, 1, 1);
  const W = new THREE.CylinderGeometry(0.5, 0.5, 0.32, 12).rotateZ(Math.PI / 2);
  return [
    { geo: B(), mat: () => new THREE.MeshStandardMaterial({ color: 0xf2f3f1, roughness: 0.45 }), parts: [[0, 0.82, 0, 2.5, 0.95, 11]] },
    { geo: B(), mat: () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }), color: true, parts: [[0, 2.15, 0, 2.5, 1.7, 11]] },
    { geo: B(), mat: () => new THREE.MeshStandardMaterial({ color: 0x1b2631, roughness: 0.15, metalness: 0.4 }), parts: [[0, 2.05, -0.4, 2.53, 1.05, 9.6], [0, 1.85, 5.49, 2.3, 1.9, 0.06], [0, 2.25, -5.49, 2.0, 0.9, 0.06]] },
    { geo: B(), mat: () => new THREE.MeshStandardMaterial({ color: 0xd9dcdf, roughness: 0.6 }), parts: [[0, 3.07, 0, 2.3, 0.16, 10.2], [0, 3.2, -2, 1.6, 0.25, 3.2]] },
    { geo: W, mat: () => new THREE.MeshStandardMaterial({ color: 0x1a1a1c, roughness: 0.8 }), parts: [[-1.13, 0.5, 3.4, 1, 1, 1], [1.13, 0.5, 3.4, 1, 1, 1], [-1.13, 0.5, -3.1, 1, 1, 1], [1.13, 0.5, -3.1, 1, 1, 1]] },
    { geo: B(), mat: () => new THREE.MeshBasicMaterial({ color: 0xffa324 }), parts: [[0, 2.92, 5.52, 1.6, 0.22, 0.04]] },
    { geo: B(), mat: () => new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.5, metalness: 0.4 }), parts: [[0, 0.42, 5.52, 2.45, 0.28, 0.08], [0, 0.42, -5.52, 2.45, 0.28, 0.08]] },
  ];
})();
function parkedBus(list, p, ang) { list.push({ x: p.x, z: p.z, ang }); addOBox(p.x, p.z, 1.3, 5.6, ang, 'bus'); }
function buildParkedBuses(g, list, color) {
  if (!list.length) return;
  const m4 = new THREE.Matrix4(), part = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color(color);
  for (const P of PB_PARTS) {
    const n = list.length * P.parts.length, im = new THREE.InstancedMesh(P.geo, P.mat(), n);
    let i = 0;
    for (const b of list) {
      q.setFromAxisAngle(up, b.ang); m4.compose(new THREE.Vector3(b.x, 0, b.z), q, new THREE.Vector3(1, 1, 1));
      for (const [x, y, z, sx, sy, sz] of P.parts) { part.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz)); im.setMatrixAt(i, m4.clone().multiply(part)); if (P.color) im.setColorAt(i, col); i++; }
    }
    im.castShadow = P.color || false; im.computeBoundingSphere(); g.add(im);
  }
}
function buildDepot(scene, e, s, side, name, color) {
  const M = mats(), g = new THREE.Group();
  const F = frame(e, s, side), ang = e.heading;
  const off = e.hw + 3 + 30;
  const C = F.at(0, off);
  flat(g, M.asphalt, C, 0.03, 56, 84, ang);
  flat(g, M.concrete, F.at(-28, e.hw + 2), 0.025, 8, 14, ang); // 출입구 (버스가 크게 돌아 나갈 만큼 넓게)
  // 주차 칸 (버스 2줄 × 6대)
  const rows = [off - 10, off + 14];
  let k = 0; const pbl = [];
  for (const v of rows) for (let i = 0; i < 6; i++) {
    const u = -16 + i * 6.5;
    flat(g, M.line, F.at(u - 3.25, v), 0.05, 13, 0.15, ang);
    if ((k++ * 7) % 10 < 7) parkedBus(pbl, F.at(u, v), ang + Math.PI / 2);
  }
  buildParkedBuses(g, pbl, color);
  // 사무실 · 정비동
  const of = F.at(-33, off + 14); addOBox(of.x, of.z, 7, 6, ang, 'bld');
  const gr = F.at(32, off + 8); put(g, M.concrete, gr, 0, 8.5, 22, 18, ang); put(g, M.canopy, F.at(32, off + 8), 8.5, 9, 22.6, 18.6, ang);
  addOBox(gr.x, gr.z, 11, 9, ang, 'bld');
  dressDepot(g, F, ang, off, e.hw, name, color, { big: true, hl: 42, hd: 28, gate: [-36, -21], n: 6, of: { u: -33, v: off + 14, w: 14, l: 12 }, bays: [[off + 14, -19.25, 19.75]], strip: [-18, 40], poles: [[-24, off + 27], [22.5, off + 27]] });
  // 간판
  const sp = F.at(-38.5, e.hw + 4); put(g, M.dark, sp, 0, 6.2, 0.4, 0.4, ang); addOBox(sp.x, sp.z, 0.3, 0.3, ang, 'pole');
  const sm = new THREE.Mesh(PLANE, signTex([[name, 0.36], ['시내버스 차고지 · 관계자 외 출입금지', 0.18]], color, 512, 150));
  sm.position.set(sp.x, 5.4, sp.z); sm.scale.set(5.2, 1.5, 1); sm.rotation.y = ang + Math.PI / 2; g.add(sm);
  scene.add(g);
  // 출발 자리: 두 줄 주차 칸 사이 통로, 출입구(도로 쪽) 방향을 보고
  const sp0 = F.at(14, off + 2), sp1 = F.at(-24, off + 2);
  const spawn = { x: sp0.x, z: sp0.z, h: Math.atan2(sp1.x - sp0.x, sp1.z - sp0.z) };
  return { C, zone: { type: 'depot', name, spawn, yard: yardOf(F, e, s, side, -29, off + 2, 14, off + 2), ...areaOf(F, 42, off - 28, off + 28) } };
}

// ---------- 노선 기점 차고지 (작은 차고지) ----------
// 노선마다 첫 정류장 근처 길가 빈 땅에 세워요: 마당 48×30m · 버스 5칸 · 작은 사무실 · 울타리 · 간판 (모든 버스는 차고지에서 출발)
function buildMiniDepot(scene, e, s, side, name, color) {
  const M = mats(), g = new THREE.Group();
  const F = frame(e, s, side), ang = e.heading;
  const off = e.hw + 3 + 15, C = F.at(0, off);
  flat(g, M.asphalt, C, 0.03, 30, 48, ang);
  flat(g, M.concrete, F.at(-16.4, e.hw + 1.6), 0.025, 4.4, 13, ang); // 출입구 (보도를 가로질러 찻길까지)
  const pbl = [];
  for (let i = 0; i < 5; i++) {
    const u = -8 + i * 6.5;
    flat(g, M.line, F.at(u - 3.25, off + 8), 0.05, 13, 0.15, ang);
    if (i !== 1) parkedBus(pbl, F.at(u, off + 8), ang + Math.PI / 2); // 한 칸은 비워 둠 (내 버스 자리)
  }
  flat(g, M.line, F.at(-8 + 5 * 6.5 - 3.25, off + 8), 0.05, 13, 0.15, ang);
  buildParkedBuses(g, pbl, color);
  const of = F.at(-18.5, off + 9); addOBox(of.x, of.z, 4.5, 4, ang, 'bld');
  dressDepot(g, F, ang, off, e.hw, name, color, { hl: 24, hd: 15, gate: [-22.4, -10], n: 5, of: { u: -18.5, v: off + 9, w: 9, l: 8 }, bays: [[off + 8, -11.25, 21.25]], strip: [-6, 23], poles: [[-13.2, off + 14.4], [22.8, off + 3]] });
  const sp = F.at(-23.4, e.hw + 3.6); put(g, M.dark, sp, 0, 5.2, 0.35, 0.35, ang); addOBox(sp.x, sp.z, 0.3, 0.3, ang, 'pole');
  const sm = new THREE.Mesh(PLANE, signTex([[name, 0.36], ['시내버스 기점 · 회차지', 0.18]], color, 512, 150));
  sm.position.set(sp.x, 4.5, sp.z); sm.scale.set(4.6, 1.35, 1); sm.rotation.y = ang + Math.PI / 2; g.add(sm);
  scene.add(g);
  // 출발 자리: 주차 칸 앞 통로에서 출입구 쪽을 보고
  const sp0 = F.at(10, off - 6), sp1 = F.at(-18, off - 6);
  const spawn = { x: sp0.x, z: sp0.z, h: Math.atan2(sp1.x - sp0.x, sp1.z - sp0.z) };
  return { C, group: g, zone: { type: 'depot', name, spawn, mini: true, yard: yardOf(F, e, s, side, -18, off - 6, 10, e.hw + 17.4), ...areaOf(F, 24, off - 15, off + 15) } };
}
/**
 * 운행을 시작할 때 부름: near(첫 정류장) 가까운 길가 빈 땅에 작은 차고지를 세우고 zone 을 돌려줌 (자리가 없으면 null)
 * o: { scene, near:{x,z}, name, color, edges, free(x,z), mark(cx,cz,hx,hz,ang), stops:[{x,z}], maxD, pref:[[edge, side]] }
 *    pref: 첫 정류장으로 들어오는 노선 길(가는 방향 오른쪽) — 여기부터 찾아서, 차고지를 나오면 바로 노선 위
 */
export function placeTermDepot(o) {
  const P = o.near, maxD = o.maxD || 420;
  // 노선이 실제로 지나는 길(pref)과 멀리까지 찾을 때는 시골 좁은 길가도 괜찮아요
  const cand = [], okE = (e, loose) => !(e.elevated || e.ramp || e.tunnel || e.bridge || e.corr || e.len < 64 || !(e.kind === 'city' || (loose && e.kind === 'alley')));
  for (const [e, side] of o.pref || []) if (okE(e, true)) cand.push([-1, e, side]);
  const gen = [];
  for (const e of o.edges) {
    if (!okE(e, maxD > 1000)) continue;
    const mx = (e.a.x + e.b.x) / 2, mz = (e.a.z + e.b.z) / 2, d = Math.hypot(mx - P.x, mz - P.z);
    if (d < maxD + e.len / 2) gen.push([d, e, 0]);
  }
  gen.sort((p, q) => p[0] - q[0]); cand.push(...gen);
  const dbg = { pos: 0, far: 0, rect: 0, gate: 0 };
  // 여러 자리를 견주어 '차로 실제로 가는 길이'가 가장 짧은 곳에 (직선으론 가깝지만 빙 돌아야 하는 자리는 피함)
  let best = null, tried = 0; const build = (q) => { const b = buildMiniDepot(o.scene, q.e, q.s, q.side, o.name, o.color); if (o.mark) o.mark(q.c.x, q.c.z, 16, 25, q.e.heading); return b.zone; };
  for (const [d0, e, sd] of cand) {
    for (const side of sd ? [sd] : [1, -1]) {
      if (e.oneway && side === -1) continue;
      for (const s of e.len > 150 && d0 < 0 ? [e.len * 0.5, e.len * 0.75, e.len * 0.25, e.len * 0.88, e.len * 0.12] : [e.len / 2, e.len * 0.32, e.len * 0.68]) {
        if (s < (e.ca || 0) + 28 || s > e.len - (e.cb || 0) - 28) { dbg.pos++; continue; }
        const F = frame(e, s, side), c = F.at(0, e.hw + 3 + 15);
        if (Math.hypot(c.x - P.x, c.z - P.z) > (d0 < 0 ? 800 : maxD)) { dbg.far++; continue; }
        if (!rectFree(o.free, c, e.heading, 15, 25) || (o.hit && o.hit(c, e.heading, 15.5, 24.5))) { dbg.rect++; continue; }
        if (!o.free(...Object.values(F.at(-18, e.hw + 2.5)))) { dbg.gate++; continue; }
        // 정류장 바로 앞에는 세우지 않아요 (정류장 지붕 · 손님 자리와 겹침)
        if ((o.stops || []).some((q) => { const du = (q.x - c.x) * e.dir.x + (q.z - c.z) * e.dir.z, dv = (q.x - c.x) * F.rx + (q.z - c.z) * F.rz; return Math.abs(du) < 31 && Math.abs(dv) < 21; })) continue;
        const q = { e, s, side, c, sc: 0 }; if (!o.score) return build(q);
        const L = side > 0 ? e.fwd : e.bwd; if (!L) continue; q.sc = o.score(L, side > 0 ? s : e.len - s);
        if (!best || q.sc < best.sc) best = q; if (q.sc < 500) return build(q); if (++tried > 24) return best.sc < 1e8 ? build(best) : null; break;
      }
    }
  }
  return best && best.sc < 1e8 ? build(best) : null;
}

/**
 * opts: { edges, scene, free(x,z), mark(cx,cz,hx,hz,ang), gasEvery, maxGas, depots: [{name,color}], avoid: [{x,z}], landmark(name,x,z,r,extra) }
 */
export function placeFacilities(o) {
  const out = { gas: 0, depot: 0 };
  const cand = o.edges.filter((e) => !e.elevated && !e.ramp && !e.tunnel && !e.bridge && e.kind === 'city' && e.len > 70 && (e.ca || 0) + (e.cb || 0) < e.len - 60 && (e.n >= 2 || e.osm <= 3));
  // 결정적인 순서 (매번 같은 곳)
  cand.sort((a, b) => (a.a.x * 7.13 + a.a.z * 3.71) % 97 - (b.a.x * 7.13 + b.a.z * 3.71) % 97);
  const used = (o.avoid || []).slice();
  const far = (p, d) => used.every((q) => Math.hypot(q.x - p.x, q.z - p.z) > d);
  const tryPlace = (e, hw, hl, offC, fn) => {
    for (const side of [1, -1]) {
      if (e.oneway && side === -1) continue;
      for (const s of [e.len / 2, e.len * 0.35, e.len * 0.65]) {
        if (s < (e.ca || 0) + hl + 4 || s > e.len - (e.cb || 0) - hl - 4) continue;
        const F = frame(e, s, side), c = F.at(0, e.hw + 3 + offC);
        if (!rectFree(o.free, c, e.heading, hw, hl)) continue;
        // 도로에서 가는 길(보도 쪽)도 건물이 없어야
        if (!o.free(...Object.values(F.at(0, e.hw + 2.5)))) continue;
        return fn(e, s, side, c);
      }
    }
    return null;
  };
  // 차고지 먼저 (큰 땅이 필요)
  for (const D of o.depots || []) {
    for (const e of cand) {
      const mid = { x: (e.a.x + e.b.x) / 2, z: (e.a.z + e.b.z) / 2 };
      if (!far(mid, 900) || (D.near && Math.hypot(mid.x - D.near.x, mid.z - D.near.z) > (D.within || 2500))) continue;
      const r = tryPlace(e, 30, 44, 30, (e2, s, side, c) => {
        const b = buildDepot(o.scene, e2, s, side, D.name, D.color);
        o.mark(c.x, c.z, 30, 44, e2.heading);
        W.zones.push(b.zone); o.landmark(D.name, c.x, c.z, 45, { place: 'depot' });
        return c;
      });
      if (r) { used.push(r); out.depot++; break; }
    }
  }
  // 주유소: 큰길을 따라 gasEvery m 마다
  for (const e of cand) {
    if (out.gas >= (o.maxGas || 12)) break;
    const mid = { x: (e.a.x + e.b.x) / 2, z: (e.a.z + e.b.z) / 2 };
    if (!far(mid, o.gasEvery || 1100)) continue;
    const [brand, color] = GAS_BRANDS[(out.gas + Math.round(Math.abs(mid.x))) % GAS_BRANDS.length];
    const nm = `${brand} ${(e.name || '').replace(/\s*\(.*\)/, '').slice(0, 8)}점`.replace(' 점', '점');
    const r = tryPlace(e, 15, 22, 13, (e2, s, side, c) => {
      const b = buildGas(o.scene, e2, s, side, nm, color);
      o.mark(c.x, c.z, 15, 22, e2.heading);
      W.zones.push(b.zone, { ...b.zone, type: 'ev', name: nm + ' 전기차 충전기' });
      return c;
    });
    if (r) { used.push(r); out.gas++; }
  }
  return out;
}

// 다른 도시용: 지도 자료의 건물 · 물 · 도로로 빈 땅 판정
export function freeTesterForRegion(map, roadAt, waterAt) {
  const BG = new Map(), BC = 40;
  for (const bb of map.blds || []) {
    const n = (bb.length - 1) >> 1; if (n < 3) continue;
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let q = 0; q < n; q++) { const x = bb[1 + q * 2], z = bb[2 + q * 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    const r = [x0 - 1, z0 - 1, x1 + 1, z1 + 1];
    for (let i = Math.floor(r[0] / BC); i <= Math.floor(r[2] / BC); i++) for (let j = Math.floor(r[1] / BC); j <= Math.floor(r[3] / BC); j++) { const k = i + ',' + j; let a = BG.get(k); if (!a) BG.set(k, a = []); a.push(r); }
  }
  const marks = [];
  const free = (x, z) => {
    for (const r of BG.get(Math.floor(x / BC) + ',' + Math.floor(z / BC)) || []) if (x > r[0] && x < r[2] && z > r[1] && z < r[3]) return false;
    for (const m of marks) if (Math.abs(x - m.x) < m.r && Math.abs(z - m.z) < m.r) return false;
    if (roadAt(x, z)) return false;
    if (waterAt(x, z)) return false;
    return true;
  };
  const mark = (cx, cz, hx, hz) => marks.push({ x: cx, z: cz, r: Math.max(hx, hz) + 4 });
  // 건물 겹침 제거용으로 칸 정보도 돌려줌 (지역 건물은 칸을 만들 때 그 자리를 건너뜀)
  return { free, mark, marks };
}

// 막다른 길 끝 회차 공간 (둥근 포장) — 차가 돌아 나올 수 있게
export function addTurnarounds(scene, nodes, mat, groundY) {
  const list = nodes.filter((n) => n.edges.length === 1 && !n.edges[0].corr && !n.edges[0].elevated && !n.edges[0].oneway && (n.edges[0].kind === 'city' || n.edges[0].kind === 'alley'));
  if (!list.length) return 0;
  const geo = new THREE.CircleGeometry(1, 20); geo.rotateX(-Math.PI / 2);
  const m = new THREE.InstancedMesh(geo, mat, list.length);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3();
  list.forEach((n, i) => {
    const e = n.edges[0], r = Math.max(5.5, e.hw + 2.8);
    // 길 끝에서 조금 더 나간 자리 (원 가운데)
    const out = e.a === n ? -1 : 1, dx = e.dir.x * out, dz = e.dir.z * out;
    P.set(n.x + dx * (r - e.hw), groundY(n.x, n.z) + 0.035, n.z + dz * (r - e.hw)); S.set(r, 1, r);
    M.compose(P, Q, S); m.setMatrixAt(i, M);
    n.turnaround = r;
  });
  m.receiveShadow = true; m.frustumCulled = false;
  scene.add(m);
  return list.length;
}
