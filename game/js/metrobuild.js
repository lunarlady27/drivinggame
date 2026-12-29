// ===================== 지하철 3D 모형: 터널 · 지상 구간 · 역 · 전동차 · 사람 =====================
// 빛은 미리 계산해서 꼭짓점 색으로 구워 두고(형광등 아래 밝고 멀수록 어둡게), 재질은 가장 가벼운 것만 써서 태블릿에서도 부드럽게.
import * as THREE from 'three';
import { canvasTex, clamp, mulberry } from './util.js';
import { buildPed, animPed, sitPed, holdPed } from './models.js';
import { T0, TI, PLAT, CAR } from './metroline.js';

export const FLOOR = 1.1, CEIL = 5.0, CONC = 6.0, WALL = 8.65; // 승강장 바닥 · 천장 · 대합실 바닥(레일 위 높이) · 바깥벽
export const HL = { value: 0 }; // 전조등 세기
const FONT = '"Noto Sans KR", "Apple SD Gothic Neo", sans-serif';
const DOORZ = [-6.75, -2.25, 2.25, 6.75], DOORZ_HS = [-6.75, 6.75]; // 고속열차는 한 칸에 문이 앞뒤 둘
export const hsN = () => (globalThis.__hsN === 18 ? 18 : 8); // 🚄 고속열차 칸 수: 8칸(기본) 또는 18칸 — 지하철은 4칸
const TDH = {}, doorsHS = () => { const n = hsN(); if (!TDH[n]) { const a = TDH[n] = []; for (let c = 0; c < n; c++) for (const z of DOORZ_HS) a.push(-(n - 1) * 9 + c * 18 + z); } return TDH[n]; };
export const trainDoors = (hs) => (hs ? doorsHS() : TRAIN_DOORS), carDoors = (hs) => (hs ? DOORZ_HS : DOORZ);
export const TRAIN_DOORS = []; for (let c = 0; c < 4; c++) for (const z of DOORZ) TRAIN_DOORS.push(-27 + c * 18 + z); // 열차 가운데 기준 문 16곳

// ---------- 재질 ----------
const patch = (m) => {
  m.userData.noWarp = true;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uHL = HL;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vVP;').replace('#include <project_vertex>', '#include <project_vertex>\nvVP = mvPosition.xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vVP;\nuniform float uHL;')
      .replace('#include <opaque_fragment>', 'float hd = -vVP.z; float cn = hd / max(length(vVP), 0.001); outgoingLight += diffuseColor.rgb * uHL * (1.5 * exp(-hd / 60.0) * smoothstep(0.80, 0.985, cn) + 0.05) ;\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'metroHL';
  return m;
};
const mats = {};
const M = (k, f) => mats[k] || (mats[k] = f());
export const matV = () => M('v', () => patch(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
export const matMap = (k, tex) => M('m' + k, () => patch(new THREE.MeshBasicMaterial({ vertexColors: true, map: tex(), side: THREE.DoubleSide })));
// 땅 위 구간 재질: 낮밤에 따라 어두워져요
const OUTM = []; const outM = (m) => { const k = m.uuid, f = OUTM.find((q) => q.k === k); if (f) return f.m; const c = patch(m.clone()); if (m.map) c.map = m.map; OUTM.push({ k, m: c }); return c; };
export function outLight(r, g, b) { for (const q of OUTM) q.m.color.setRGB(r, g, b); }
const matGlass = () => M('g', () => { const m = new THREE.MeshBasicMaterial({ color: 0xa8c8d0, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }); m.userData.noWarp = true; return m; });
export const signMat = (tex) => { const m = new THREE.MeshBasicMaterial({ map: tex }); m.userData.noWarp = true; return m; };
const noise = (g, w, h, a, n = 1400) => { for (let i = 0; i < n; i++) { const v = Math.random(); g.fillStyle = `rgba(${v < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * a})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 2); } };
const TX = {
  bed: () => canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#6d6b67'; g.fillRect(0, 0, w, h); noise(g, w, h, 0.18); g.fillStyle = '#8b8983'; for (const y of [14, 78]) { g.fillRect(14, y, w - 28, 34); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(14, y + 32, w - 28, 4); g.fillStyle = '#8b8983'; } g.fillStyle = '#4b4a48'; for (const y of [22, 86]) for (const x of [24, 40, 82, 98]) g.fillRect(x, y, 7, 16); }, { repeat: true }),
  ballast: () => canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#7d7770'; g.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { const v = 80 + Math.random() * 90; g.fillStyle = `rgb(${v},${v - 5},${v - 12})`; g.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 4, 2 + Math.random() * 3); } g.fillStyle = '#a9a59b'; for (const y of [12, 76]) g.fillRect(12, y, w - 24, 26); }, { repeat: true }),
  conc: () => canvasTex(256, 128, (g, w, h) => { g.fillStyle = '#b3b0a8'; g.fillRect(0, 0, w, h); noise(g, w, h, 0.1, 2400); g.strokeStyle = 'rgba(0,0,0,.22)'; g.lineWidth = 2; g.strokeRect(1, 1, w - 2, h - 2); for (const x of [40, 128, 214]) for (const y of [30, 98]) { g.fillStyle = 'rgba(0,0,0,.16)'; g.beginPath(); g.arc(x, y, 1.4, 0, 7); g.fill(); } const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, 'rgba(40,34,26,.0)'); s.addColorStop(1, 'rgba(40,34,26,.28)'); g.fillStyle = s; g.fillRect(0, 0, w, h); }, { repeat: true }),
  tile: () => canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#b4b2ac'; g.fillRect(0, 0, w, h); noise(g, w, h, 0.13, 5200); g.strokeStyle = 'rgba(90,88,82,.55)'; g.lineWidth = 1.5; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, h); g.moveTo(0, i * 64); g.lineTo(w, i * 64); g.stroke(); } }, { repeat: true }),
  panel: () => canvasTex(256, 256, (g, w, h) => { const b = g.createLinearGradient(0, 0, 0, h); b.addColorStop(0, '#e6e4de'); b.addColorStop(1, '#c6c4bc'); g.fillStyle = b; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(70,74,78,.4)'; g.lineWidth = 2; g.strokeRect(0, 0, w, h); g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.moveTo(0, h * 0.66); g.lineTo(w, h * 0.66); g.stroke(); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(4, 4, w / 2 - 8, 5); g.fillRect(w / 2 + 4, 4, w / 2 - 8, 5); }, { repeat: true }),
  ceil: () => canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#c4c7c7'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(60,64,68,.35)'; g.lineWidth = 2; g.strokeRect(0, 0, w, h); for (let x = 8; x < w; x += 8) for (let y = 8; y < h; y += 8) { g.fillStyle = 'rgba(40,44,48,.18)'; g.fillRect(x, y, 2, 2); } }, { repeat: true }),
  tac: () => canvasTex(64, 64, (g, w, h) => { g.fillStyle = '#f2c21c'; g.fillRect(0, 0, w, h); g.fillStyle = '#d9a80a'; for (let x = 8; x < w; x += 16) for (let y = 8; y < h; y += 16) { g.beginPath(); g.arc(x, y, 4.6, 0, 7); g.fill(); } g.strokeStyle = 'rgba(0,0,0,.2)'; g.strokeRect(0, 0, w, h); }, { repeat: true }),
  grass: () => canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#7f8f58'; g.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${60 + Math.random() * 90},${80 + Math.random() * 80},${40 + Math.random() * 40},.5)`; g.fillRect(Math.random() * w, Math.random() * h, 2, 3); } }, { repeat: true }),
  bld: () => canvasTex(128, 256, (g, w, h) => { g.fillStyle = '#cfcac0'; g.fillRect(0, 0, w, h); for (let y = 10; y < h; y += 24) for (let x = 8; x < w - 8; x += 20) { g.fillStyle = ['#5d7486', '#6d8496', '#48606f', '#8aa0ae'][(Math.random() * 4) | 0]; g.fillRect(x, y, 13, 14); } }, { repeat: true }),
};
const tx = (k) => TX['_' + k] || (TX['_' + k] = TX[k]());

// ---------- 도형 모으개 ----------
const _c = new THREE.Color();
export class GB {
  constructor() { this.p = []; this.c = []; this.u = []; this.i = []; }
  col(c) { if (Array.isArray(c)) return c; _c.set(c); return [_c.r, _c.g, _c.b]; }
  // 네 꼭짓점 (a b c d 돌아가며), 색 하나, 밝기 넷
  quad(a, b, c, d, col, k = 1, uv = null) {
    const n = this.p.length / 3, q = this.col(col), s = Array.isArray(k) ? k : [k, k, k, k]; let j = 0;
    for (const v of [a, b, c, d]) { this.p.push(v[0], v[1], v[2]); const f = s[j]; this.c.push(q[0] * f, q[1] * f, q[2] * f); if (uv) this.u.push(uv[j][0], uv[j][1]); else this.u.push(0, 0); j++; }
    this.i.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  // 상자 (가운데 x y z, 크기) — 면마다 밝기 다르게
  box(x, y, z, sx, sy, sz, col, k = 1, faces = 63) {
    const a = x - sx / 2, b = x + sx / 2, c = y - sy / 2, d = y + sy / 2, e = z - sz / 2, f = z + sz / 2;
    if (faces & 1) this.quad([a, d, e], [a, d, f], [b, d, f], [b, d, e], col, k); // 위
    if (faces & 2) this.quad([a, c, e], [b, c, e], [b, c, f], [a, c, f], col, k * 0.55); // 아래
    if (faces & 4) this.quad([b, c, e], [b, d, e], [b, d, f], [b, c, f], col, k * 0.84);
    if (faces & 8) this.quad([a, c, f], [a, d, f], [a, d, e], [a, c, e], col, k * 0.84);
    if (faces & 16) this.quad([a, c, f], [b, c, f], [b, d, f], [a, d, f], col, k * 0.74);
    if (faces & 32) this.quad([b, c, e], [a, c, e], [a, d, e], [b, d, e], col, k * 0.74);
  }
  // 바닥 · 천장 판 (그림은 1칸 = t 미터)
  flat(x0, x1, z0, z1, y, col, k = 1, t = 2) { this.quad([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0], col, k, [[x0 / t, z0 / t], [x0 / t, z1 / t], [x1 / t, z1 / t], [x1 / t, z0 / t]]); }
  // 세로 벽: (x0,z0)→(x1,z1), y0..y1
  wall(x0, z0, x1, z1, y0, y1, col, k = 1, t = 2) { const l = Math.hypot(x1 - x0, z1 - z0); this.quad([x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0], col, k, [[0, y0 / t], [l / t, y0 / t], [l / t, y1 / t], [0, y1 / t]]); }
  // 이미 만든 도형(사람 등)을 자리에 놓아 한데 합쳐요 — 여러 사람을 그림 한 번에
  put(geo, x, y, z, ry = 0, k = 1) { const P = geo.attributes.position, C = geo.attributes.color, I = geo.index, n = this.p.length / 3, c = Math.cos(ry), s = Math.sin(ry); for (let i = 0; i < P.count; i++) { const px = P.getX(i), pz = P.getZ(i); this.p.push(x + px * c + pz * s, y + P.getY(i), z - px * s + pz * c); this.c.push(C.getX(i) * k, C.getY(i) * k, C.getZ(i) * k); this.u.push(0, 0); } for (let i = 0; i < I.count; i++) this.i.push(n + I.getX(i)); }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setIndex(this.i); g.computeBoundingSphere(); return g; }
  mesh(mat, par) { if (!this.i.length) return null; const m = new THREE.Mesh(this.geo(), mat); m.matrixAutoUpdate = false; m.updateMatrix(); if (par) par.add(m); return m; }
}
export function disposeGroup(g) { g.traverse((o) => { if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); if (o.material && o.material.userData.own) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); if (g.parent) g.parent.remove(g); }

// ---------- 선로 구간 (100m 한 토막) ----------
const WT = 2.0; // 선로 가운데 ~ 벽
const KTW = 0.7, ARCH = [[1, 0.55], [1, 3.0], [0.87, 4.6], [0.62, 5.75], [0.32, 6.4], [0, 6.62]]; // 고속선 터널: 옆벽에서 둥근 천장 꼭대기까지 (너비 비율 · 높이)
export function buildTrack(ML, s0, s1, scene) {
  const g = new THREE.Group(), ox = ML.x(s0), oz = ML.z(s0), oy = ML.y(s0); g.position.set(ox, oy, oz);
  const V = new GB(), B = new GB(), C = new GB(), Gr = new GB(), Bl = new GB(), ds = 2.5, n = Math.max(1, Math.round((s1 - s0) / ds)), rnd = mulberry((s0 * 7 + 13) | 0);
  const P = (s, r, y) => { const h = ML.hd(s); return [ML.x(s) - ox - Math.cos(h) * r, ML.y(s) - oy + y, ML.z(s) - oz + Math.sin(h) * r]; };
  const inSt = (s) => ML.st.some((q) => Math.abs(q.s - s) < (ML.ktx ? hsN() * 9 + 18 : 50));
  const lamp = (s, sd) => { const L = 12.5, o = sd > 0 ? 0 : L / 2, u = ((s + o) % L + L) % L, d = Math.min(u, L - u); return Math.exp(-(d * d) / 12); };
  // 띠: r 자리들을 s 방향으로 죽 이은 면
  const strip = (gb, sa, sb, pa, pb, col, ka, kb, ua = 0, ub = 1, vt = 4) => gb.quad(P(sa, pa[0], pa[1]), P(sb, pa[0], pa[1]), P(sb, pb[0], pb[1]), P(sa, pb[0], pb[1]), col, [ka(sa), ka(sb), kb(sb), kb(sa)], [[ua, sa / vt], [ua, sb / vt], [ub, sb / vt], [ub, sa / vt]]);
  for (let i = 0; i < n; i++) {
    const a = s0 + i * ds, b = Math.min(s1, a + ds), m = (a + b) / 2, st = inSt(m), kd = ML.kind(m), T = ML.off(m), tun = kd === 'tun';
    const lit = st ? () => (kd === 'tun' ? 0.62 : 0.9) : tun ? (s) => 0.17 + 0.34 * Math.max(lamp(s, 1), lamp(s, -1)) : () => 1;
    const bed = tun || st ? 'conc' : 'bal';
    for (const sd of [1, -1]) {
      // 노반 · 레일
      strip(B, a, b, [sd * T - 1.75, -0.32], [sd * T + 1.75, -0.32], bed === 'conc' ? '#ffffff' : '#f0e8dc', lit, lit, 0, 1, 1.3);
      for (const rr of [-0.7175, 0.7175]) { const r = sd * T + rr; strip(V, a, b, [r - 0.035, 0], [r + 0.035, 0], '#c9ced2', (s) => lit(s) * 1.15 + 0.12, (s) => lit(s) * 1.15 + 0.12); strip(V, a, b, [r - 0.035, -0.3], [r - 0.035, 0], '#5a4a3e', lit, lit); strip(V, a, b, [r + 0.035, -0.3], [r + 0.035, 0], '#5a4a3e', lit, lit); }
      strip(V, a, b, [sd * T - 0.04, 4.42], [sd * T + 0.04, 4.42], tun ? '#8f9498' : '#3a3f44', lit, lit); // 전차선
      strip(V, a, b, [sd * T, 4.42], [sd * T, 4.52], tun ? '#8f9498' : '#3a3f44', lit, lit);
    }
    strip(V, a, b, [-(T - 1.75), -0.32], [T - 1.75, -0.32], '#5c5a56', lit, lit);
    if (st) { if (!tun && i % 2 === 0) for (const sd of [1, -1]) { const e2 = Math.min(s1, a + ds * 2), y = -ML.y(m) - 0.62; Gr.quad(P(a, sd * 8.7, y), P(e2, sd * 8.7, y), P(e2, sd * 140, y), P(a, sd * 140, y), '#ffffff', 1, [[1.4, a / 6], [1.4, e2 / 6], [22, e2 / 6], [22, a / 6]]); } continue; } // 역 안의 벽 · 천장은 역 모형이 그려요
    const W = T + WT;
    if (tun) {
      const wl = (sd) => (s) => 0.13 + 0.62 * lamp(s, sd) , lo = (sd) => (s) => 0.1 + 0.22 * lamp(s, sd), hi = (sd) => (s) => 0.12 + 0.42 * lamp(s, sd);
      if (ML.ktx) { // 🏔️ 고속선 산악 터널: 둥근 천장 하나 아래 두 선로 (가운데 기둥 · 네모 상자 없음)
        const W2 = W + KTW;
        for (const sd of [1, -1]) {
          strip(V, a, b, [sd * (T + 1.75), -0.32], [sd * (W2 - 0.6), -0.32], '#5c5a56', lo(sd), lo(sd));
          strip(V, a, b, [sd * (W2 - 0.6), -0.32], [sd * (W2 - 0.6), 0.55], '#85827b', lo(sd), wl(sd)); strip(V, a, b, [sd * (W2 - 0.6), 0.55], [sd * W2, 0.55], '#9b988f', wl(sd), wl(sd)); // 대피로
          for (let k = 0; k < ARCH.length - 1; k++) strip(C, a, b, [sd * W2 * ARCH[k][0], ARCH[k][1]], [sd * W2 * ARCH[k + 1][0], ARCH[k + 1][1]], '#f4f2ec', k < 2 ? wl(sd) : k < 4 ? hi(sd) : lo(sd), k < 1 ? wl(sd) : k < 3 ? hi(sd) : lo(sd), k / 5, (k + 1) / 5);
          strip(V, a, b, [sd * (W2 - 0.08), 1.55], [sd * (W2 - 0.08), 1.63], '#2a2c2e', wl(sd), wl(sd)); strip(V, a, b, [sd * (W2 - 0.05), 1.18], [sd * (W2 - 0.05), 1.24], '#c8cdd0', wl(sd), wl(sd));
        }
      } else {
      for (const sd of [1, -1]) {
        strip(V, a, b, [sd * (T + 1.75), -0.32], [sd * (W - 0.5), -0.32], '#5c5a56', lo(sd), lo(sd));
        strip(V, a, b, [sd * (W - 0.5), -0.32], [sd * (W - 0.5), 0.55], '#85827b', lo(sd), wl(sd)); strip(V, a, b, [sd * (W - 0.5), 0.55], [sd * W, 0.55], '#9b988f', wl(sd), wl(sd)); // 대피로
        strip(C, a, b, [sd * W, 0.55], [sd * W, 2.9], '#ffffff', wl(sd), wl(sd), 0.05, 0.6); strip(C, a, b, [sd * W, 2.9], [sd * W, 4.9], '#ffffff', wl(sd), lo(sd), 0.6, 1);
        for (const y of [1.55, 1.75, 1.95]) strip(V, a, b, [sd * (W - 0.09), y], [sd * (W - 0.09), y + 0.07], y > 1.9 ? '#a5552a' : '#2a2c2e', wl(sd), wl(sd)); // 전선
        strip(V, a, b, [sd * (W - 0.05), 1.18], [sd * (W - 0.05), 1.24], '#c8cdd0', wl(sd), wl(sd)); // 손잡이
      }
      strip(C, a, b, [-W, 4.9], [0, 4.9], '#e8e6e0', lo(-1), hi(1), 0, 1, 4); strip(C, a, b, [0, 4.9], [W, 4.9], '#e8e6e0', hi(1), lo(1), 0, 1, 4);
      }
    } else {
      const gy = -(ML.y(m)) - 0.62; // 땅 높이(절대 0)까지
      if (kd === 'el') { // 고가: 다리 판 · 난간 · 기둥
        for (const sd of [1, -1]) { strip(C, a, b, [sd * (T + 1.75), -0.34], [sd * (W + 0.6), -0.34], '#d8d5cc', lit, lit); strip(C, a, b, [sd * (W + 0.6), -0.9], [sd * (W + 0.6), 0.85], '#e2dfd6', () => 0.8, () => 1, 0, 0.5); strip(V, a, b, [sd * (W + 0.6), 0.85], [sd * (W + 0.75), 0.85], '#d0cdc4', lit, lit); strip(C, a, b, [sd * (W + 0.75), -1.5], [sd * (W + 0.75), 0.85], '#d8d5cc', () => 0.72, () => 0.9, 0, 0.6); }
        strip(C, a, b, [-(W + 0.75), -1.5], [W + 0.75, -1.5], '#a5a29a', () => 0.45, () => 0.45);
        if (i % 12 === 6) { const h = ML.hd(m); for (const r of [0]) { const q = P(m, r, 0), H = -gy - 1.5; V.box(q[0], q[1] - 1.5 - H / 2, q[2], 1.9, H, 1.9, '#c4c1b8', 0.85, 60); void h; } }
      } else if (kd === 'cut') { // 파인 길 (터널 입구 앞): 옹벽
        if (ML.ktx) for (const sd of [1, -1]) { const top = Math.max(0.6, gy + 0.62); strip(V, a, b, [sd * (T + 1.75), -0.32], [sd * (W + 0.5), -0.32], '#6f6c66', lit, lit); strip(V, a, b, [sd * (W + 0.5), -0.32], [sd * (W + 0.5 + 1.5 * top), top], '#6f9450', () => 0.8, () => 1.02); } // 고속선: 옹벽 대신 풀 덮인 비탈 (산을 깎아 낸 길)
        else
        for (const sd of [1, -1]) { strip(V, a, b, [sd * (T + 1.75), -0.32], [sd * W, -0.32], '#6f6c66', lit, lit); const top = Math.max(0.6, gy + 0.62); strip(C, a, b, [sd * W, -0.32], [sd * W, top], '#e6e3da', () => 0.62, () => 0.98, 0, 1); strip(V, a, b, [sd * W, top], [sd * (W + 0.35), top], '#d8d5cc', lit, lit); }
      } else for (const sd of [1, -1]) { strip(Gr, a, b, [sd * (T + 1.75), -0.34], [sd * (W + 1.2), -0.55], '#e8e2d4', lit, lit); strip(V, a, b, [sd * (W + 0.9), -0.5], [sd * (W + 0.9), 1.3], '#9fb0a8', () => 0.75, () => 0.9); }
      const gin = kd === 'el' ? 0 : W + (kd === 'cut' ? (ML.ktx ? 0.5 + 1.5 * Math.max(0.6, gy + 0.62) : 0.35) : 0.9); // 둘레 땅
      if (i % 2 === 0) for (const sd of [1, -1]) { const e2 = Math.min(s1, a + ds * 2), G0 = (q, h) => -ML.y(q) - 0.62 + h, up = kd === 'cut' ? 0.6 : 0; Gr.quad(P(a, sd * gin, G0(a, up)), P(e2, sd * gin, G0(e2, up)), P(e2, sd * 140, G0(e2, 0)), P(a, sd * 140, G0(a, 0)), '#ffffff', [1, 1, 0.94, 0.94], [[0, a / 6], [0, e2 / 6], [22, e2 / 6], [22, a / 6]]); }
      if (ML.ktx) { // 🌾 고속선: 논밭 · 나무 · 시골집 · 먼 산
        if (i % 16 === 3) for (const sd of [1, -1]) { // 논밭 조각 (40m)
          const r0 = sd * (gin + 5 + rnd() * 6), r1 = sd * (gin + 34 + rnd() * 40), e2 = Math.min(s1, a + 38), c = ['#b9d37a', '#d9cf7a', '#8fbf6a', '#c8b27a', '#9fd0c8', '#a8c96a'][(rnd() * 6) | 0], y0 = 0.05;
          V.quad(P(a, r0, gy + y0), P(e2, r0, gy + y0), P(e2, r1, gy + y0), P(a, r1, gy + y0), c, [1, 1, 0.92, 0.92]); V.quad(P(a, r0, gy + y0 + 0.02), P(a + 0.7, r0, gy + y0 + 0.02), P(a + 0.7, r1, gy + y0 + 0.02), P(a, r1, gy + y0 + 0.02), '#7d6a4a', 0.9); }
        if (i % 4 === 1) for (const sd of [1, -1]) { const u = rnd();
          if (u < 0.5) { const n = 1 + ((rnd() * 3) | 0); for (let k = 0; k < n; k++) { const q = P(m + k * 3.1, sd * (gin + 9 + rnd() * 70), gy), h = 0.8 + rnd() * 0.7; V.box(q[0], q[1] + 1 * h, q[2], 0.35, 2 * h, 0.35, '#6d5238', 0.8); for (const [y, w] of [[3, 3.4], [4.6, 2.5], [5.9, 1.4]]) V.box(q[0], q[1] + y * h, q[2], w * h, 1.5 * h, w * h, rnd() < 0.2 ? '#7f9a4a' : '#5e7f45', 0.95 - y * 0.02); } }
          else if (u < 0.62) { const q = P(m, sd * (gin + 22 + rnd() * 60), gy), w = 7 + rnd() * 4, bh = 3 + rnd() * 1.5, t = ['#f3ece0', '#e6ddd2', '#f6f1ea'][(rnd() * 3) | 0], rc = ['#3f5f8a', '#b5523a', '#5a6b4a', '#8a8f96'][(rnd() * 4) | 0]; V.box(q[0], q[1] + bh / 2, q[2], w, bh, w * 0.7, t, 0.95); V.box(q[0], q[1] + bh + 0.5, q[2], w + 0.8, 1.0, w * 0.7 + 0.8, rc, 0.95); V.box(q[0], q[1] + bh + 1.3, q[2], w * 0.5, 0.7, w * 0.4, rc, 1.0); } // 시골집
          else if (u < 0.68 && kd === 'gnd') { const q = P(m, sd * (gin + 70 + rnd() * 40), gy), bh = 16 + rnd() * 24, w = 12 + rnd() * 8, t = ['#f3ece0', '#dfe6ea', '#e6ddd2'][(rnd() * 3) | 0]; for (const [x0, z0, x1, z1, k] of [[-w, -w * 0.7, w, -w * 0.7, 0.82], [w, -w * 0.7, w, w * 0.7, 0.95], [w, w * 0.7, -w, w * 0.7, 0.82], [-w, w * 0.7, -w, -w * 0.7, 0.95]]) Bl.wall(q[0] + x0 / 2, q[2] + z0 / 2, q[0] + x1 / 2, q[2] + z1 / 2, q[1], q[1] + bh, t, k, 9); V.box(q[0], q[1] + bh + 0.15, q[2], w + 0.4, 0.3, w * 0.7 + 0.4, '#8d8a86', 1); } }
        if (i % 20 === 9) for (const sd of [1, -1]) if (rnd() < 0.8) { // 먼 산 (세모 넷)
          const q = P(m, sd * (112 + rnd() * 22), gy), R = 36 + rnd() * 30, H = 18 + rnd() * 30, c = ['#5f7f52', '#6b8a58', '#557548', '#789462'][(rnd() * 4) | 0], top = [q[0], q[1] + H, q[2]], B4 = [[-R, -R * 0.8], [R, -R * 0.8], [R, R * 0.8], [-R, R * 0.8]].map(([x, z]) => [q[0] + x, q[1] - 1, q[2] + z]);
          for (let k = 0; k < 4; k++) V.quad(B4[k], B4[(k + 1) % 4], top, top, c, [0.78 + (k & 1) * 0.16, 0.78 + (k & 1) * 0.16, 1.08, 1.08]); }
      } else
      if (i % 5 === 1) for (const sd of [1, -1]) if (rnd() < 0.75) { // 집 · 아파트 · 나무
        const r = sd * (W + 16 + rnd() * 46), q = P(m, r, gy); if (kd !== 'gnd' && kd !== 'cut' || rnd() < 0.5) { const bh = kd === 'el' ? 12 + rnd() * 34 : 5 + rnd() * 9, w = 9 + rnd() * 9, t = ['#f3ece0', '#e6ddd2', '#dfe6ea', '#f6f1ea', '#d9c9b8'][(rnd() * 5) | 0]; for (const [x0, z0, x1, z1, k] of [[-w, -w * 0.7, w, -w * 0.7, 0.82], [w, -w * 0.7, w, w * 0.7, 0.95], [w, w * 0.7, -w, w * 0.7, 0.82], [-w, w * 0.7, -w, -w * 0.7, 0.95]]) Bl.wall(q[0] + x0 / 2, q[2] + z0 / 2, q[0] + x1 / 2, q[2] + z1 / 2, q[1], q[1] + bh, t, k, 9); V.box(q[0], q[1] + bh + 0.15, q[2], w + 0.4, 0.3, w * 0.7 + 0.4, '#8d8a86', 1); }
        else { V.box(q[0], q[1] + 1, q[2], 0.35, 2, 0.35, '#6d5238', 0.8); for (const [y, w] of [[3, 3.4], [4.6, 2.5], [5.9, 1.4]]) V.box(q[0], q[1] + y, q[2], w, 1.5, w, '#5e7f45', 0.95 - y * 0.02); } }
    }
  }
  // 기둥 · 전등 · 전봇대 · 거리 표지
  for (let s = Math.ceil(s0 / 6) * 6; s < s1; s += 6) { if (ML.ktx || inSt(s) || ML.kind(s) !== 'tun') continue; const T = ML.off(s); if (T < 2.6) { const q = P(s, 0, 2.29); V.box(q[0], q[1], q[2], 0.42, 5.2, 0.42, '#a8a59c', 0.3 + 0.35 * lamp(s, 1), 60); } }
  for (const sd of [1, -1]) for (let s = Math.ceil((s0 + (sd > 0 ? 0 : 6.25)) / 12.5) * 12.5 - (sd > 0 ? 0 : 6.25); s < s1; s += 12.5) { if (s < s0 || inSt(s) || ML.kind(s) !== 'tun') continue; const W = ML.off(s) + WT + (ML.ktx ? KTW : 0), h = ML.hd(s), a = P(s - 0.6, sd * (W - 0.12), 3.35), b = P(s + 0.6, sd * (W - 0.12), 3.35); void h; V.quad(a, b, [b[0], b[1] + 0.13, b[2]], [a[0], a[1] + 0.13, a[2]], [2.2, 2.1, 1.8]); }
  for (let s = Math.ceil(s0 / 40) * 40; s < s1; s += 40) { const k = ML.kind(s); if (k === 'tun' || inSt(s)) continue; const W = ML.off(s) + WT; for (const sd of [1, -1]) { const q = P(s, sd * (W + 0.3), 2.6); V.box(q[0], q[1], q[2], 0.26, 6.4, 0.26, '#8a9096', 0.9, 60); const u = P(s, sd * (W + 0.3), 5.5), v = P(s, 0, 5.5); V.quad([u[0], u[1], u[2]], [v[0], v[1], v[2]], [v[0], v[1] + 0.22, v[2]], [u[0], u[1] + 0.22, u[2]], '#8a9096', 0.9); } }
  // 터널 입구 벽
  for (let i = 0; i < n; i++) { const a = s0 + i * ds, b = a + ds, ka = ML.kind(a + 0.1), kb = ML.kind(b + 0.1); if ((ka === 'tun') === (kb === 'tun') || inSt(b)) continue; const W = ML.off(b) + WT, top = -ML.y(b) + 1.2;
    if (ML.ktx) { // 🏔️ 산자락에 뚫린 둥근 입구 + 그 뒤로 솟은 산
      const W2 = W + KTW, t2 = Math.max(top, 7.7), d = kb === 'tun' ? 1 : -1, G = (q) => -ML.y(q) - 0.62, uv = (r, y) => [r / 4, y / 4];
      for (const [r0, r1] of [[-W2 - 16, -W2], [W2, W2 + 16]]) C.quad(P(b, r0, -0.3), P(b, r1, -0.3), P(b, r1, t2), P(b, r0, t2), '#e4e0d6', 0.86, [uv(r0, -0.3), uv(r1, -0.3), uv(r1, t2), uv(r0, t2)]);
      for (const sd of [1, -1]) for (let k = 0; k < ARCH.length - 1; k++) { const r0 = sd * W2 * ARCH[k][0], r1 = sd * W2 * ARCH[k + 1][0], y0 = ARCH[k][1], y1 = ARCH[k + 1][1]; C.quad(P(b, r0, y0), P(b, r1, y1), P(b, r1, t2), P(b, r0, t2), '#e4e0d6', 0.86, [uv(r0, y0), uv(r1, y1), uv(r1, t2), uv(r0, t2)]); }
      for (const sd of [1, -1]) for (let k = 1; k < ARCH.length - 1; k++) { const r0 = sd * (W2 + 0.5) * ARCH[k][0], r1 = sd * (W2 + 0.5) * ARCH[k + 1][0]; V.quad(P(b - d * 0.05, sd * W2 * ARCH[k][0], ARCH[k][1]), P(b - d * 0.05, sd * W2 * ARCH[k + 1][0], ARCH[k + 1][1]), P(b - d * 0.05, r1, ARCH[k + 1][1] + 0.45), P(b - d * 0.05, r0, ARCH[k][1] + 0.45), '#b9b5aa', 0.95); } // 입구 테두리
      let tl = 0; while (tl < 330 && ML.kind(b + d * (tl + 10)) === 'tun') tl += 10; /* 짧은 터널: 산이 반대쪽 입구 너머 선로를 덮지 않게 터널 길이까지만 */
      const sA = b + d * Math.min(110 + rnd() * 40, tl * 0.5), sB = b + d * Math.max(6, tl - 2), R = 150 + rnd() * 40, ap = P(sA, (rnd() - 0.5) * 50, G(sA) + 40 + rnd() * 28), fy = Math.max(G(b) + 0.2, 6.95), F1 = P(b + d * 0.4, -R, fy), F2 = P(b + d * 0.4, R, fy), B1 = P(sB, -R, G(sB)), B2 = P(sB, R, G(sB)), c = ['#5f7f52', '#6b8a58', '#557548'][(rnd() * 3) | 0];
      V.quad(F1, F2, ap, ap, c, [0.96, 0.96, 1.1, 1.1]); V.quad(F2, B2, ap, ap, c, [0.8, 0.8, 1.02, 1.02]); V.quad(B2, B1, ap, ap, c, [0.74, 0.74, 0.98, 0.98]); V.quad(B1, F1, ap, ap, c, [0.86, 0.86, 1.05, 1.05]);
      for (let k = 0; k < 14; k++) { const u = 0.12 + rnd() * 0.7, w = (rnd() - 0.5) * 1.5, x = F1[0] + (F2[0] - F1[0]) * (0.5 + w * (1 - u) * 0.5), z = F1[2] + (F2[2] - F1[2]) * (0.5 + w * (1 - u) * 0.5), q = [x + (ap[0] - x) * u, F1[1] + (ap[1] - F1[1]) * u, z + (ap[2] - z) * u], h = 0.9 + rnd() * 0.8; V.box(q[0], q[1] + 1.2 * h, q[2], 0.4, 2.4 * h, 0.4, '#6d5238', 0.8); for (const [y, wd] of [[3.2, 3.8], [5, 2.6], [6.4, 1.4]]) V.box(q[0], q[1] + y * h, q[2], wd * h, 1.7 * h, wd * h, '#4f7040', 0.98 - y * 0.02); } // 산자락 나무
      continue;
    }
    for (const [r0, r1, y0, y1] of [[-W - 9, -W, -0.3, top], [W, W + 9, -0.3, top], [-W, W, 4.9, top]]) C.quad(P(b, r0, y0), P(b, r1, y0), P(b, r1, y1), P(b, r0, y1), '#e4e0d6', 0.86, [[r0 / 4, y0 / 4], [r1 / 4, y0 / 4], [r1 / 4, y1 / 4], [r0 / 4, y1 / 4]]); }
  const tn = ML.kind((s0 + s1) / 2) === 'tun', O = tn ? (m) => m : outM; V.mesh(O(matV()), g); C.mesh(O(matMap('conc', () => tx('conc'))), g); Gr.mesh(outM(matMap('grass', () => tx('grass'))), g); Bl.mesh(outM(matMap('bld', () => tx('bld'))), g);
  B.mesh(tn ? matMap('bed', () => tx('bed')) : outM(matMap('ballast', () => tx('ballast'))), g);
  scene.add(g); return g;
}

// ---------- 역 이름판 · 안내판 그림 ----------
const rr = (g, x, y, w, h, r) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); };
const fit = (g, t, x, y, w, z, wt = 900) => { g.font = `${wt} ${z}px ${FONT}`; const m = g.measureText(t).width; if (m > w) g.font = `${wt} ${(z * w / m) | 0}px ${FONT}`; g.fillText(t, x, y); };
export const EN = { 녹동: 'Nokdong', 소태: 'Sotae', '학동·증심사입구': 'Hakdong·Jeungsimsa', 남광주: 'Namgwangju', 문화전당: 'Culture Complex', 금남로4가: 'Geumnamno 4-ga', 금남로5가: 'Geumnamno 5-ga', 양동시장: 'Yangdong Market', 돌고개: 'Dolgogae', 농성: 'Nongseong', 화정: 'Hwajeong', 쌍촌: 'Ssangchon', 운천: 'Uncheon', 상무: 'Sangmu', 김대중컨벤션센터: 'Kimdaejung Convention Center', 공항: 'Airport', 송정공원: 'Songjeong Park', 광주송정: 'Gwangju Songjeong', 도산: 'Dosan', 평동: 'Pyeongdong' };
export function nameSign(ML, i, dir) { // 승강장 벽 큰 이름판: 이전 역 ◀ 이 역 ▶ 다음 역
  const S = ML.st, pv = S[i - dir], nx = S[i + dir];
  return canvasTex(1024, 192, (g, w, h) => {
    g.fillStyle = '#fbfcfc'; g.fillRect(0, 0, w, h); g.fillStyle = ML.color; g.fillRect(0, h - 46, w, 46); g.fillStyle = '#16202a'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const no = ML.city === 'gwangju' ? String(100 + i) : String(i + 1); g.strokeStyle = ML.color; g.lineWidth = 9; g.fillStyle = '#fff'; g.beginPath(); g.arc(w / 2, h - 46, 38, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#16202a'; fit(g, no, w / 2, h - 44, 60, 34);
    fit(g, S[i].name, w / 2, 56, 430, 74); g.fillStyle = '#5d6b78'; if (EN[S[i].name]) fit(g, EN[S[i].name], w / 2, 108, 330, 24, 700);
    g.fillStyle = '#fff'; g.textAlign = 'left'; if (pv) fit(g, pv.name, 26, h - 22, 330, 30, 800); g.textAlign = 'right'; if (nx) fit(g, nx.name + ' ▶', w - 26, h - 22, 330, 30, 800); else fit(g, '종점', w - 26, h - 22, 200, 30, 800);
  });
}
const plateTex = (draw, w = 512, h = 128) => canvasTex(w, h, draw);
const POSTERS = [['무등산 단풍 여행', '#b5402a', '#f3b13c', '🍁'], ['책 읽는 지하철', '#1f4e79', '#9fd0e8', '📚'], ['맛있는 광주 김치', '#8a1f2a', '#f2d6c0', '🥬'], ['함께 지켜요 안전선', '#1d5b45', '#f2c21c', '🚇'], ['주말엔 자전거', '#2b5c8a', '#bfe3c8', '🚲'], ['따뜻한 겨울 나눔', '#5a2f6d', '#f4c9d6', '🧣']];
const poster = (k) => TX['_ps' + k] || (TX['_ps' + k] = canvasTex(256, 192, (g, w, h) => { const [t, a, b, e] = POSTERS[k % POSTERS.length], q = g.createLinearGradient(0, 0, w, h); q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; g.fillRect(0, 0, w, h); g.textAlign = 'center'; g.font = '78px sans-serif'; g.fillText(e, w / 2, 96); g.fillStyle = '#fff'; fit(g, t, w / 2, 150, 226, 30); }));

const ADS = [['오늘도 좋은 하루', '#ff8a5c', '#ffd27a', '☀️'], ['책 한 권의 여유', '#3d6fb4', '#b9dcf2', '📖'], ['가을 축제에 놀러 와요', '#c2542d', '#f4c95d', '🎪'], ['천천히 · 안전하게', '#1f7a5a', '#c8ecd0', '🚸'], ['우리 동네 빵집', '#8a5a3c', '#f6e2c0', '🥐'], ['봄꽃 나들이', '#d96a9a', '#ffe1ec', '🌸'], ['자전거 타는 주말', '#2f8fb0', '#d5f2f4', '🚴'], ['별 보러 가자', '#2a2f6b', '#8f9fe8', '🌙']];
const adTex = (k) => TX['_ad' + k] || (TX['_ad' + k] = canvasTex(256, 224, (g, w, h) => { const [t, a, b, e] = ADS[k % ADS.length], q = g.createLinearGradient(0, 0, w, h); q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,.22)'; g.beginPath(); g.arc(w * 0.78, h * 0.3, 74, 0, 7); g.fill(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '96px sans-serif'; g.fillText(e, w / 2, 92); g.fillStyle = '#fff'; g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 6; fit(g, t, w / 2, 182, w - 26, 34); }));
const SHOPS = [['편의점 24', '🏪', '#1f8f63', '#ffffff'], ['빵 · 커피', '☕', '#7a4a2c', '#ffe9c9'], ['꽃 · 선물', '💐', '#c2557e', '#fff0f5'], ['분식 · 어묵', '🍢', '#d4622a', '#fff3d6']];
const shopTex = (k) => TX['_sh' + k] || (TX['_sh' + k] = canvasTex(512, 76, (g, w, h) => { const [t, e, a, b] = SHOPS[k % SHOPS.length]; g.fillStyle = a; g.fillRect(0, 0, w, h); g.fillStyle = b; g.fillRect(0, h - 9, w, 9); g.textBaseline = 'middle'; g.textAlign = 'left'; g.font = '46px sans-serif'; g.fillText(e, 18, 36); g.fillStyle = b; fit(g, t, 86, 36, w - 110, 44); }));
// 대합실 벽화: 역마다 다른 그림 (산과 해 · 물결 · 색종이 · 꽃밭)
const muralTex = (seed, col) => canvasTex(512, 92, (g, w, h) => {
  const R = mulberry(seed | 1), kind = (R() * 4) | 0, hue = (R() * 360) | 0, H = (d, s, l) => `hsl(${(hue + d + 360) % 360},${s}%,${l}%)`;
  const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, H(0, 62, 82)); sky.addColorStop(1, H(40, 70, 92)); g.fillStyle = sky; g.fillRect(0, 0, w, h);
  if (kind === 0) { g.fillStyle = H(30, 85, 66); g.beginPath(); g.arc(w * (0.2 + R() * 0.6), 40, 24, 0, 7); g.fill(); for (let k = 0; k < 3; k++) { g.fillStyle = H(150 + k * 14, 34, 62 - k * 12); g.beginPath(); g.moveTo(0, h); let x = 0; while (x < w) { const pw = 60 + R() * 90, ph = 26 + R() * (44 - k * 8); g.lineTo(x + pw / 2, h - ph - k * 4); x += pw; g.lineTo(x, h - 12 - R() * 10); } g.lineTo(w, h); g.fill(); } }
  else if (kind === 1) { for (let k = 0; k < 5; k++) { g.fillStyle = H(170 + k * 10, 55, 78 - k * 9); g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 8) g.lineTo(x, 34 + k * 14 + Math.sin(x / (22 + k * 5) + k * 2 + hue) * (9 - k)); g.lineTo(w, h); g.fill(); } g.fillStyle = '#fff'; for (let k = 0; k < 5; k++) { const x = R() * w, y = 12 + R() * 18; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 7, y - 8, x + 14, y); g.quadraticCurveTo(x + 21, y - 8, x + 28, y); g.lineWidth = 2.5; g.strokeStyle = '#fff'; g.stroke(); } }
  else if (kind === 2) { for (let k = 0; k < 70; k++) { g.fillStyle = H(R() * 360, 70, 62); g.save(); g.translate(R() * w, R() * h); g.rotate(R() * 3); const z = 9 + R() * 16; if (R() < 0.5) g.fillRect(-z / 2, -z / 2, z, z); else { g.beginPath(); g.moveTo(0, -z * 0.6); g.lineTo(z * 0.6, z * 0.5); g.lineTo(-z * 0.6, z * 0.5); g.fill(); } g.restore(); } }
  else { g.fillStyle = H(120, 42, 62); g.fillRect(0, h - 30, w, 30); for (let k = 0; k < 34; k++) { const x = 8 + R() * (w - 16), y = h - 16 - R() * 46, c = H(R() * 360, 78, 66); g.strokeStyle = H(120, 40, 42); g.lineWidth = 2; g.beginPath(); g.moveTo(x, h - 4); g.lineTo(x, y); g.stroke(); g.fillStyle = c; for (let q = 0; q < 5; q++) { g.beginPath(); g.arc(x + Math.cos(q * 1.257) * 6, y + Math.sin(q * 1.257) * 6, 5, 0, 7); g.fill(); } g.fillStyle = '#ffe680'; g.beginPath(); g.arc(x, y, 3.4, 0, 7); g.fill(); } }
  g.fillStyle = col; g.fillRect(0, h - 5, w, 5);
});
const gateTex = (col, way) => TX['_gt' + col + way] || (TX['_gt' + col + way] = canvasTex(448, 112, (g, w, h) => { g.fillStyle = way ? '#f2c21c' : '#16202b'; g.fillRect(0, 0, w, h); g.fillStyle = way ? '#14181c' : col; g.fillRect(0, 0, w, 10); g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = way ? '#14181c' : '#fff'; g.font = `900 60px ${FONT}`; g.fillText('↑', 18, 62); g.font = `900 52px ${FONT}`; g.fillText(way ? '나가는 곳' : '타는 곳', 84, 50); g.font = `700 24px ${FONT}`; g.fillStyle = way ? '#3a3320' : '#9fb2c4'; g.fillText(way ? 'Way Out' : 'To Trains', 86, 92); }));
// 🚄 출발 안내판: 이 역에서 떠나는 열차들 (시각 · 열차 · 가는 곳 · 타는 곳)
const depTex = (ML, i, hour) => canvasTex(1024, 152, (g, w, h) => {
  g.fillStyle = '#080b0f'; g.fillRect(0, 0, w, h); g.fillStyle = '#12202e'; g.fillRect(0, 0, w, 38); g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = '#fff'; g.font = `900 25px ${FONT}`; g.fillText('출발 안내  Departures', 18, 21);
  const X = [18, 150, 330, 640, 800], HD = ['시각', '열차', '가는 곳', '타는 곳', '안내']; g.font = `700 18px ${FONT}`; g.fillStyle = '#8fa6ba'; HD.forEach((t, k) => g.fillText(t, X[k], 53));
  const S = ML.st, svc = ML.L.svc || '', R = mulberry((i + 5) * 977), t0 = Math.floor((hour ?? 10) * 60) + 4; let no = 100 + ((R() * 60) | 0) * 2, row = 0, m = t0;
  for (let k = 0; k < 9 && row < 3; k++) { const d = k % 2 ? -1 : 1; if (!S[i + d]) continue; m += 6 + ((R() * 9) | 0); no += 2; const y = 78 + row * 27, hh = Math.floor(m / 60) % 24, mm = m % 60, ex = R() < 0.4, end = d > 0 ? S[S.length - 1].name : S[0].name;
    g.font = `800 24px ${FONT}`; g.fillStyle = '#ffd84a'; g.fillText(`${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`, X[0], y); g.fillStyle = svc === 'SRT' ? '#c9a2ef' : '#7fc1ff'; g.fillText(`${svc} ${no + (d > 0 ? 1 : 0)}`, X[1], y); g.fillStyle = '#fff'; fit(g, end + (ex ? ' (직통)' : ''), X[2], y, 290, 24, 800); g.fillStyle = '#9be28a'; g.fillText(d > 0 ? '1번' : '2번', X[3], y); g.fillStyle = row ? '#9fb2c4' : '#7dffb0'; g.fillText(row ? '정시' : '곧 개찰', X[4], y); row++; }
});
// 네모들에서 구멍 뚫기
function holes(rects, hs) { let R = rects; for (const [a, b, c, d] of hs) { const o = []; for (const [x0, x1, z0, z1] of R) { if (b <= x0 || a >= x1 || d <= z0 || c >= z1) { o.push([x0, x1, z0, z1]); continue; } if (c > z0) o.push([x0, x1, z0, c]); if (d < z1) o.push([x0, x1, d, z1]); const u = Math.max(z0, c), v = Math.min(z1, d); if (a > x0) o.push([x0, a, u, v]); if (b < x1) o.push([b, x1, u, v]); } R = o; } return R; }

// ---------- 역 ----------
// 역 좌표: x = 왼쪽(+), z = 노선 앞쪽(+). dir +1 열차는 x = -T 선로 (우측통행)
export function buildStation(ML, i, scene, board, xf = [], opt = {}) { // opt: { lite, hour } // xf: 갈아타는 곳 [{ ts: [{ color, no, label }] }] (많아야 네 곳)
  const st = ML.st[i], s = st.s, open = ML.kind(s) !== 'tun', isl = st.island, g = new THREE.Group(); g.position.set(ML.x(s), ML.y(s), ML.z(s)); g.rotation.y = ML.hd(s);
  const V = new GB(), F = new GB(), Wl = new GB(), Ce = new GB(), Tc = new GB(), Gl = new GB(), E = isl ? TI - 1.5 : T0 + 1.5, W = isl ? TI + 2.0 : WALL, H = (ML.ktx ? hsN() * 18 + 16 : PLAT) / 2, HB = H + 10, K = open ? 1.02 : 1, KT = !!ML.ktx && open, TEAL = '#2b8d88', FLC = KT ? '#d1917c' : '#ffffff'; // 🚄 고속열차 지상 역: 청록 철골 지붕 · 붉은 바닥 // 고속열차 역: 8칸(144m)이 다 서게 승강장 160m
  const own = (t) => { const m = signMat(t); m.userData.own = true; return m; }, sign = (t, w, h, x, y, z, ry, keep) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), keep || own(t)); m.position.set(x, y, z); m.rotation.y = ry; g.add(m); m.updateMatrix(); m.matrixAutoUpdate = false; return m; };
  const nav = [], solid = [], out = { g, st, i, isl, E, W, nav, solid, psd: [], exits: [], gates: [], doorsX: [], xfer: [] };
  const sides = isl ? [{ x0: -E, x1: E, isl: 1 }] : [{ sd: 1, x0: E, x1: W }, { sd: -1, x0: -W, x1: -E }];
  const HOLE = [];
  // 계단 + 에스컬레이터: z 9 → 18 (바깥쪽으로 올라가요)
  const stair = (xa, xb, zd) => { // xa..xb 계단 폭, zd ±1
    const z0 = 9, z1 = 18, n = 26, rise = (CONC - FLOOR) / n, run = (z1 - z0) / n, xe = xb - 1.25, wS = xe - xa;
    for (let k = 0; k < n; k++) { const y = FLOOR + rise * (k + 1), z = zd * (z0 + run * (k + 0.5)); F.quad([xa, y, z - run / 2], [xa, y, z + run / 2], [xe - 0.12, y, z + run / 2], [xe - 0.12, y, z - run / 2], '#f0efea', 0.86); const zf = zd * (z0 + run * k); V.quad([xa, y - rise, zf], [xe - 0.12, y - rise, zf], [xe - 0.12, y, zf], [xa, y, zf], k % 1 === 0 ? '#8f8d88' : '#8f8d88', 0.7); V.box((xa + xe) / 2 - 0.06, y + 0.004, zf + zd * 0.03, wS - 0.14, 0.008, 0.045, '#e8c030', 0.95, 1); }
    // 에스컬레이터: 발판 · 난간
    const L = (z) => FLOOR + (CONC - FLOOR) * clamp((Math.abs(z) - z0) / (z1 - z0), 0, 1);
    for (let k = 0; k < 24; k++) { const za = zd * (z0 + (z1 - z0) * k / 24), zb = zd * (z0 + (z1 - z0) * (k + 1) / 24); V.quad([xe + 0.14, L(za) + 0.02, za], [xe + 0.14, L(zb) + 0.02, zb], [xb - 0.16, L(zb) + 0.02, zb], [xb - 0.16, L(za) + 0.02, za], k % 2 ? '#4a4d50' : '#5e6266', 0.9); }
    for (const x of [xa - 0.04, xe, xb - 0.08]) { const a = zd * (z0 - 0.4), b = zd * (z1 + 0.3); V.quad([x, L(a) - 0.3, a], [x, L(b) - 0.3, b], [x, L(b) + 0.35, b], [x, L(a) + 0.35, a], '#c9cdd0', 0.9); Gl.quad([x, L(a) + 0.35, a], [x, L(b) + 0.35, b], [x, L(b) + 0.95, b], [x, L(a) + 0.95, a], '#ffffff'); V.quad([x - 0.05, L(a) + 0.97, a], [x - 0.05, L(b) + 0.97, b], [x + 0.05, L(b) + 0.97, b], [x + 0.05, L(a) + 0.97, a], x === xa - 0.04 ? '#b9bec2' : '#22262a', 1); }
    V.quad([xa - 0.04, FLOOR, zd * z0], [xa - 0.04, FLOOR, zd * z1], [xa - 0.04, CEIL, zd * z1], [xa - 0.04, FLOOR, zd * z0], '#dcdad4', 0.8); V.quad([xb - 0.06, FLOOR, zd * z0], [xb - 0.06, FLOOR, zd * z1], [xb - 0.06, CEIL, zd * z1], [xb - 0.06, FLOOR, zd * z0], '#dcdad4', 0.8); V.box((xa + xb) / 2, (FLOOR + CEIL) / 2, zd * (z1 + 0.05), xb - xa, CEIL - FLOOR, 0.1, '#dcdad4', 0.8);
    HOLE.push([xa - 0.05, xb, Math.min(zd * 11.3, zd * z1), Math.max(zd * 11.3, zd * z1)]);
    nav.push({ x0: xa, x1: xe - 0.1, z0: Math.min(zd * z0, zd * z1), z1: Math.max(zd * z0, zd * z1), ya: zd > 0 ? FLOOR : CONC, yb: zd > 0 ? CONC : FLOOR }); nav.push({ x0: xe + 0.1, x1: xb - 0.1, z0: Math.min(zd * z0, zd * z1), z1: Math.max(zd * z0, zd * z1), ya: zd > 0 ? FLOOR : CONC, yb: zd > 0 ? CONC : FLOOR, esc: zd });
    solid.push([xa - 0.1, xb, Math.min(zd * 9.55, zd * 18.1), Math.max(zd * 9.55, zd * 18.1), FLOOR - 0.5, FLOOR + 0.02]); // 계단 아래로는 못 들어가요
    solid.push([xe - 0.1, xe + 0.1, Math.min(zd * 8.8, zd * 18.2), Math.max(zd * 8.8, zd * 18.2), -1, 20]);
    out.stairs = out.stairs || []; out.stairs.push({ x: (xa + xe) / 2, z: zd * 8.4, zt: zd * 18.8, zd });
  };
  for (const p of sides) {
    const { x0, x1 } = p, inX = p.sd ? p.sd * E : 0;
    for (let z = -H; z < H; z += 10) { const xm = (x0 + x1) / 2; F.flat(x0, xm, z, z + 10, FLOOR, FLC, p.sd > 0 ? [0.8, 0.8, 1, 1] : [0.72, 0.72, 1, 1], 2.4); F.flat(xm, x1, z, z + 10, FLOOR, FLC, p.sd > 0 ? [1, 1, 0.72, 0.72] : [1, 1, 0.8, 0.8], 2.4); }
    nav.push({ x0: x0 + 0.05, x1: x1 - 0.35, z0: -H + 0.3, z1: H - 0.3, ya: FLOOR, yb: FLOOR, plat: 1 });
    const edges = p.isl ? [-E, E] : [inX];
    for (const e of edges) {
      const d = p.isl ? -Math.sign(e) : p.sd; // 승강장 안쪽 방향
      V.quad([e, -0.32, -H], [e, -0.32, H], [e, FLOOR, H], [e, FLOOR, -H], '#8c8a84', 0.55); V.box(e + d * 0.09, FLOOR - 0.03, 0, 0.18, 0.08, H * 2, '#e9e7e0', 0.95, 13);
      Tc.flat(Math.min(e + d * 0.62, e + d * 0.92), Math.max(e + d * 0.62, e + d * 0.92), -H, H, FLOOR + 0.006, '#ffffff', 0.95, 0.3);
      // 승강장 안전문 (PSD)
      const hsr = ML.ktx, px = e + d * 0.16, hy = FLOOR + (hsr ? 1.22 : 2.12), Zs = hsr ? doorsHS() : TRAIN_DOORS, z00 = 1.6 - H, z11 = H - 1.6;
      if (hsr) { V.box(px, hy + 0.03, 0, 0.09, 0.06, z11 - z00, '#aeb5ba', 1.0); V.box(px + d * 0.05, hy - 0.12, 0, 0.012, 0.09, z11 - z00, ML.color, 1.05, 12); } // 손잡이 · 노선 색 띠
      else { V.box(px, hy + 0.24, 0, 0.3, 0.48, z11 - z00, '#dfe3e5', 0.95); V.box(px + d * 0.155, hy + 0.4, 0, 0.012, 0.1, z11 - z00, ML.color, 1.05, 12); V.box(px + d * 0.16, hy + 0.06, 0, 0.01, 0.05, z11 - z00, [1.7, 1.7, 1.6], 1, 12); } // 머리판 · 노선 색 · 불빛 줄
      if (CEIL - hy - 0.5 > 0.2 && !open && !hsr) Gl.quad([px, hy + 0.48, z00], [px, hy + 0.48, z11], [px, CEIL, z11], [px, CEIL, z00], '#ffffff');
      let zp = z00; for (const zd of [...Zs, null]) { const a = zp, b = zd === null ? z11 : zd - 1.0; if (b - a > 0.05) { Gl.quad([px, FLOOR + 0.12, a], [px, FLOOR + 0.12, b], [px, hy, b], [px, hy, a], '#ffffff'); V.box(px, FLOOR + 0.06, (a + b) / 2, 0.1, 0.12, b - a, '#9aa0a5', 0.8); if (hsr) { for (let q = a; q < b + 0.01; q += Math.max(1.2, (b - a) / Math.max(1, Math.round((b - a) / 2.4)))) V.box(px, FLOOR + (hy - FLOOR) / 2, q, 0.07, hy - FLOOR, 0.06, '#b9bfc4', 0.9); V.box(px, FLOOR + (hy - FLOOR) / 2, b, 0.07, hy - FLOOR, 0.06, '#b9bfc4', 0.9); } else for (const q of [a, b]) V.box(px, FLOOR + 1.06, q, 0.09, 2.12, 0.07, '#b9bfc4', 0.9); } if (zd !== null) zp = zd + 1.0; }
      const leaf = hsr ? (sg) => { const D = new GB(), dg = new GB(), H = hy - FLOOR; for (const zd of Zs) { const a = zd + (sg < 0 ? -1.0 : 0), b = a + 1.0, x = px + d * 0.06; for (const q of [a + 0.03, b - 0.03]) D.box(x, FLOOR + H / 2, q, 0.045, H - 0.04, 0.06, '#aeb5ba', 0.95); D.box(x, FLOOR + 0.1, (a + b) / 2, 0.045, 0.1, 1, '#aeb5ba', 0.9); D.box(x, FLOOR + H - 0.07, (a + b) / 2, 0.045, 0.1, 1, '#f0c020', 1); dg.quad([x, FLOOR + 0.15, a], [x, FLOOR + 0.15, b], [x, FLOOR + H - 0.12, b], [x, FLOOR + H - 0.12, a], '#ffffff'); } const q = new THREE.Group(); D.mesh(matV(), q); dg.mesh(matGlass(), q); g.add(q); return q; } : (sg) => { const D = new GB(), dg = new GB(); for (const zd of Zs) { const a = zd + (sg < 0 ? -1.0 : 0), b = a + 1.0, x = px + d * 0.06; for (const q of [a + 0.03, b - 0.03]) D.box(x, FLOOR + 1.06, q, 0.045, 2.08, 0.06, '#aeb5ba', 0.95); D.box(x, FLOOR + 0.07, (a + b) / 2, 0.045, 0.14, 1, '#aeb5ba', 0.9); D.box(x, FLOOR + 2.06, (a + b) / 2, 0.045, 0.1, 1, '#aeb5ba', 0.95); D.box(x + d * 0.026, FLOOR + 1.28, (a + b) / 2, 0.006, 0.12, 0.96, '#f0c020', 1, 12); dg.quad([x, FLOOR + 0.12, a], [x, FLOOR + 0.12, b], [x, FLOOR + 2.02, b], [x, FLOOR + 2.02, a], '#ffffff'); } const q = new THREE.Group(); D.mesh(matV(), q); dg.mesh(matGlass(), q); g.add(q); return q; };
      const lm = new GB(); for (const zd of Zs) lm.box(px + d * (hsr ? 0.06 : 0.165), hy + (hsr ? 0.085 : 0.24), zd, hsr ? 0.06 : 0.02, hsr ? 0.05 : 0.09, hsr ? 1.9 : 0.5, '#ffffff', 1, hsr ? 63 : 12); const lampM = new THREE.MeshBasicMaterial({ color: 0x2fd07a, vertexColors: true }); lampM.userData.noWarp = lampM.userData.own = true; lm.mesh(lampM, g);
      out.psd.push({ dir: p.isl ? (e < 0 ? 1 : -1) : -p.sd, x: px, d, a: leaf(-1), b: leaf(1), lamp: lampM, open: 0 });
      solid.push([Math.min(px - 0.1, e), Math.max(px + 0.12, e), -H, H, FLOOR - 1, FLOOR + 3, 'psd' + (p.isl ? (e < 0 ? 1 : -1) : -p.sd)]);
    }
    // 천장 등 · 이름판 · 벽
    const cx = p.isl ? [-2.6, 2.6] : [p.sd * (E + 1.35), p.sd * (E + 3.6)];
    cx.forEach((x, k) => { for (const [a, b] of !p.isl && k ? [[2 - H, -18.6], [-10.8, 10.8], [18.6, H - 2]] : [[2 - H, H - 2]]) { V.box(x, CEIL - 0.05, (a + b) / 2, 0.34, 0.08, b - a, [2.1, 2.1, 2.0], 1, 62); V.box(x, CEIL - 0.03, (a + b) / 2, 0.5, 0.05, b - a + 0.2, '#b9bec2', 0.8, 60); } });
    if (!p.isl) {
      const x = p.sd * W, tint = '#ffffff', yb = open ? 2.3 : CEIL;
      Wl.wall(x, -H, x, H, FLOOR, yb, tint, [0.82 * K, 0.82 * K, 0.98 * K, 0.98 * K], 2); if (open) { Gl.quad([x, yb, -H], [x, yb, H], [x, 4.4, H], [x, 4.4, -H], '#ffffff'); V.box(x, 4.7, 0, 0.12, 0.6, H * 2, KT ? TEAL : '#dfe2e2', 0.95); for (let z = -H; z <= H; z += 4) V.box(x, 3.3, z, KT ? 0.16 : 0.1, 2.2, KT ? 0.16 : 0.12, KT ? TEAL : '#c2c8cc', 0.9); }
      V.box(x - p.sd * 0.015, 3.62, 0, 0.02, 0.2, H * 2, ML.color, 1, 12); V.box(x - p.sd * 0.02, FLOOR + 0.07, 0, 0.03, 0.14, H * 2, '#5d5f62', 0.8, 12);
      const T = own(nameSign(ML, i, -p.sd)); for (const z of KT ? [-70, -52, -32, -4, 4 + 20, 34, 52, 70] : [-32, -4, 4 + 20, 34]) if (!(Math.abs(z) > 8 && Math.abs(z) < 19)) sign(null, 4.0, 0.75, x - p.sd * 0.04, 2.75, z, p.sd > 0 ? -Math.PI / 2 : Math.PI / 2, T);
      [-36.5, -22.5, 0.4, 28.5].forEach((z, k) => { if (Math.abs(z) > 8 && Math.abs(z) < 19) return; const m = M('ps' + ((k + i) % 6), () => signMat(poster((k + i) % 6))); V.box(x - p.sd * 0.03, 2.55, z, 0.05, 1.42, 1.9, '#3a3e42', 0.9); sign(null, 1.76, 1.3, x - p.sd * 0.065, 2.55, z, p.sd > 0 ? -Math.PI / 2 : Math.PI / 2, m); });
      for (const zd of [1, -1]) stair(p.sd > 0 ? W - 3.3 : -W + 0.1, p.sd > 0 ? W - 0.1 : -W + 3.3, zd);
      for (const z of KT ? [-66, -48, -27, -1.5, 6, 25, 48, 66] : [-27, -1.5, 6, 25]) { V.box(x - p.sd * 0.55, FLOOR + 0.44, z, 0.46, 0.07, 1.9, '#b98a55', 0.95); for (const q of [-0.75, 0.75]) V.box(x - p.sd * 0.55, FLOOR + 0.2, z + q, 0.4, 0.4, 0.06, '#6d7277', 0.8); solid.push([Math.min(x, x - p.sd * 0.85), Math.max(x, x - p.sd * 0.85), z - 1, z + 1, FLOOR - 0.5, FLOOR + 0.5]); } // 긴 의자
      { const vx = x - p.sd * 0.45, z = -30.2; V.box(vx, FLOOR + 0.95, z, 0.8, 1.9, 1.0, '#c43c3c', 0.95); V.box(vx - p.sd * 0.405, FLOOR + 1.15, z - 0.1, 0.02, 1.1, 0.7, [1.4, 1.45, 1.5], 1, 12); solid.push([Math.min(vx - 0.45, vx + 0.45), vx + 0.45, z - 0.55, z + 0.55, FLOOR - 0.5, FLOOR + 2]); }
    } else {
      for (const zd of [1, -1]) stair(-1.75, 1.75, zd);
      const T1 = own(nameSign(ML, i, 1)), T2 = own(nameSign(ML, i, -1)); for (const z of [-32, -4, 4, 32]) { sign(null, 3.4, 0.64, 0.05, CEIL - 0.62, z, Math.PI / 2, T2); sign(null, 3.4, 0.64, -0.05, CEIL - 0.62, z, -Math.PI / 2, T1); }
      for (const z of [-26, 0, 26]) { V.box(0, FLOOR + 0.44, z, 0.9, 0.07, 1.9, '#b98a55', 0.95); V.box(0, FLOOR + 0.2, z, 0.5, 0.4, 1.4, '#6d7277', 0.8); solid.push([-0.5, 0.5, z - 1, z + 1, FLOOR - 0.5, FLOOR + 0.5]); V.box(0, 3.05, z + 3, 0.7, 3.9, 0.7, '#e2e0da', 0.88, 60); solid.push([-0.4, 0.4, z + 2.6, z + 3.4, FLOOR - 0.5, FLOOR + 3]); }
    }
    // 승강장 끝 벽
    for (const z of [-H, H]) { Wl.wall(x0, z, x1, z, FLOOR, CEIL, '#ffffff', 0.7, 2); V.box((x0 + x1) / 2, FLOOR + 1.05, z - Math.sign(z) * 0.03, 0.95, 2.1, 0.05, '#7d8a92', 0.8); }
    // 매달린 안내판 (열차 도착 안내 · 방면)
    for (const z of KT ? [-52, -21.5, 5, 21.5, 52] : [-21.5, 5, 21.5]) for (const e of p.isl ? [-E, E] : [inX]) { const d = p.isl ? -Math.sign(e) : p.sd, x = e + d * 2.1, dirS = p.isl ? (e < 0 ? 1 : -1) : -p.sd; V.box(x, CEIL - 0.62, z, 2.5, 0.62, 0.14, '#1a1e22', 0.9); for (const q of [-1, 1]) V.box(x + q, CEIL - 0.16, z, 0.04, 0.32, 0.04, '#8b9196', 0.8, 60); for (const q of [1, -1]) sign(null, 2.4, 0.54, x, CEIL - 0.62, z + q * 0.08, q > 0 ? 0 : Math.PI, board(dirS)); }
  }
  // 선로 쪽: 가운데 기둥(상대식) / 바깥벽(섬식)
  if (!isl) for (let z = 2 - HB; z <= HB - 2; z += KT ? 8 : 6) V.box(0, 2.35, z, KT ? 0.32 : 0.4, 5.3, KT ? 0.32 : 0.4, KT ? TEAL : '#c9c6be', KT ? 0.85 : 0.72, 60);
  if (KT) { for (let z = 2 - HB; z <= HB - 2; z += 8) V.box(0, CEIL - 0.2, z, W * 2, 0.32, 0.22, TEAL, 0.9, 62); for (const sd of [1, -1]) for (const x of isl ? [sd * 2.2] : [sd * (E + 0.5), sd * (W - 1.2)]) V.box(x, CEIL - 0.44, 0, 0.2, 0.2, HB * 2 - 4, TEAL, 0.82, 62); } // 청록 철골 보 (가로 · 세로)
  else for (const sd of [1, -1]) { Wl.wall(sd * W, -HB, sd * W, HB, -0.32, CEIL, '#ffffff', [0.45, 0.45, 0.72, 0.72], 2); V.box(sd * (W - 0.02), 3.5, 0, 0.02, 0.2, H * 2, ML.color, 0.8, 12); const T = own(nameSign(ML, i, -sd)); for (const z of [-24, 0, 24]) sign(null, 4, 0.75, sd * (W - 0.05), 2.4, z, sd > 0 ? -Math.PI / 2 : Math.PI / 2, T); }
  // 대합실 바닥(=승강장 천장)
  const CZ = 31, WW = Math.max(W, WALL);
  for (const [a, b, c, d] of holes([[-WW, WW, -HB, HB]], HOLE)) Ce.flat(a, b, c, d, CEIL, '#ffffff', 0.8 * K, 1.2);
  for (const [a, b, c, d] of holes([[-WW, WW, -CZ, CZ]], HOLE)) F.flat(a, b, c, d, CONC, '#ffffff', 0.95, 2.4);
  for (const [a, b, c, d] of HOLE) for (const [x0, z0, x1, z1] of [[a, c, a, d], [b, c, b, d], [a, Math.abs(c) < Math.abs(d) ? c : d, b, Math.abs(c) < Math.abs(d) ? c : d]]) { V.quad([x0, CEIL, z0], [x1, CEIL, z1], [x1, CONC, z1], [x0, CONC, z0], '#cfcdc6', 0.75); Gl.quad([x0, CONC, z0], [x1, CONC, z1], [x1, CONC + 1.05, z1], [x0, CONC + 1.05, z0], '#ffffff'); V.quad([x0 - 0.03, CONC + 1.07, z0], [x1 - 0.03, CONC + 1.07, z1], [x1 + 0.03, CONC + 1.07, z1], [x0 + 0.03, CONC + 1.07, z0], '#b9bec2', 1); const nx = 0.12; solid.push([Math.min(x0, x1) - nx, Math.max(x0, x1) + nx, Math.min(z0, z1) - nx, Math.max(z0, z1) + nx, CONC - 0.6, CONC + 1.5]); }
  for (const [a, b, c, d] of holes([[-WW, WW, -CZ, CZ]], HOLE)) nav.push({ x0: a, x1: b, z0: c, z1: d, ya: CONC, yb: CONC });
  const CT = CONC + 3.1; Ce.flat(-WW, WW, -CZ, CZ, CT, '#ffffff', 0.86, 1.2); for (const x of [-6, -2, 2, 6]) for (let z = -28; z <= 28; z += 7) V.box(x, CT - 0.03, z, 0.3, 0.05, 3.2, [2.0, 2.0, 1.95], 1, 62);
  // 대합실 벽 + 출구 네 곳
  const EZ = 26.2, EW = 1.6, HUE = ((i * 47 + 13) * 31 + String(ML.id || '').length * 53) % 360; let no = 0;
  // 🔁 갈아타는 곳: 대합실(표 찍고 들어온 안쪽) 옆벽에 난 통로. 들어가면 다른 노선 역으로 이어져요
  const XP = [[1, -4.6], [-1, -4.6], [1, 4.6], [-1, 4.6]], PW = 1.7, PD = 4.6, PH = 2.72; xf.slice(0, 4).forEach((q, k) => { out.xfer.push({ sd: XP[k][0], z: XP[k][1], x: XP[k][0] * (WW + 2.6), ts: q.ts }); });
  out.WW = WW;
  for (const sd of [1, -1]) {
    const PS = out.xfer.filter((q) => q.sd === sd).sort((a, b) => a.z - b.z), segs = []; { let a = -EZ + EW; for (const q of PS) { segs.push([a, q.z - PW]); a = q.z + PW; } segs.push([a, EZ - EW]); }
    for (const [a, b] of [[-CZ, -EZ - EW], ...segs, [EZ + EW, CZ]]) { Wl.wall(sd * WW, a, sd * WW, b, CONC, CT, '#ffffff', [0.86, 0.86, 1, 1], 2); V.box(sd * (WW - 0.012), CONC + 0.41, (a + b) / 2, 0.02, 0.82, b - a, `hsl(${HUE},44%,80%)`, 1, sd > 0 ? 8 : 4); V.box(sd * (WW - 0.018), CONC + 0.85, (a + b) / 2, 0.03, 0.06, b - a, `hsl(${HUE},52%,58%)`, 1, sd > 0 ? 9 : 5); } // 벽 아랫단: 역마다 다른 색
    for (const q of PS) {
      const x0 = sd * WW, x1 = sd * (WW + PD), za = q.z - PW, zb = q.z + PW, c0 = q.ts[0].color;
      Wl.wall(x0, za, x0, zb, CONC + PH, CT, '#ffffff', [0.86, 0.86, 1, 1], 2); // 문 위 벽
      F.quad([x0, CONC, za], [x0, CONC, zb], [x1, CONC, zb], [x1, CONC, za], '#ffffff', 0.9, [[0, 0], [0, 1.4], [1.9, 1.4], [1.9, 0]]);
      Ce.quad([x0, CONC + PH, za], [x0, CONC + PH, zb], [x1, CONC + PH, zb], [x1, CONC + PH, za], '#ffffff', 0.8);
      for (const z of [za, zb]) Wl.quad([x0, CONC, z], [x1, CONC, z], [x1, CONC + PH, z], [x0, CONC + PH, z], '#ffffff', [0.92, 0.7, 0.7, 0.92], [[0, 0], [2.3, 0], [2.3, 1.36], [0, 1.36]]);
      V.quad([x1, CONC, za], [x1, CONC, zb], [x1, CONC + PH, zb], [x1, CONC + PH, za], '#e9edf0', 0.95); // 통로 끝 벽: 가는 노선 안내
      { const te = plateTex((c, w, h) => { const n = Math.min(3, q.ts.length), bh = h / n; q.ts.slice(0, 3).forEach((t, k) => { c.fillStyle = t.color; c.fillRect(0, k * bh, w, bh - 6); c.fillStyle = '#fff'; c.beginPath(); c.arc(64, k * bh + bh / 2 - 3, Math.min(44, bh * 0.36), 0, 7); c.fill(); c.fillStyle = t.color; c.textAlign = 'center'; c.textBaseline = 'middle'; fit(c, t.no, 64, k * bh + bh / 2 - 1, 70, Math.min(46, bh * 0.4)); c.fillStyle = '#fff'; c.textAlign = 'left'; fit(c, t.label, 128, k * bh + bh / 2 - 3, w - 230, Math.min(60, bh * 0.46)); c.textAlign = 'right'; c.font = `900 ${Math.min(70, bh * 0.5) | 0}px ${FONT}`; c.fillText(sd > 0 ? '→' : '←', w - 22, k * bh + bh / 2 - 3); }); }, 640, 384); sign(te, 2 * PW - 0.5, PH - 0.75, x1 - sd * 0.03, CONC + PH / 2 + 0.1, q.z, sd > 0 ? -Math.PI / 2 : Math.PI / 2); }
      for (const z of [za - 0.13, zb + 0.13]) V.box(sd * (WW - 0.06), CONC + PH / 2, z, 0.12, PH, 0.26, c0, 1.05); V.box(sd * (WW - 0.06), CONC + PH + 0.42, q.z, 0.1, 0.1, 2 * PW + 0.52, c0, 1.05); // 문틀: 가는 노선 색
      for (const z of [za + 0.06, zb - 0.06]) V.box((x0 + x1) / 2, CONC + 1.02, z, PD, 0.07, 0.035, c0, 1.05, 12); // 손잡이 높이 색 띠
      V.box((x0 + x1) / 2, CONC + PH - 0.04, q.z, PD - 0.4, 0.05, 0.3, [2.0, 2.0, 1.95], 1, 62); // 천장 등
      q.ts.slice(0, 3).forEach((t, n, A) => { const zz = q.z + (n - (Math.min(3, A.length) - 1) / 2) * 0.3, xa = sd * 2.9, xb = sd * (WW + PD - 0.2); V.quad([xa, CONC + 0.008, zz - 0.1], [xa, CONC + 0.008, zz + 0.1], [xb, CONC + 0.008, zz + 0.1], [xb, CONC + 0.008, zz - 0.1], t.color, 1.0); }); // 바닥 안내선 (노선 색)
      const tex = plateTex((c, w, h) => { c.fillStyle = '#16202b'; c.fillRect(0, 0, w, h); c.fillStyle = '#f2c21c'; c.fillRect(0, 0, w, 10); c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillStyle = '#fff'; c.font = `900 46px ${FONT}`; c.fillText('갈아타는 곳', 22, 50); c.fillStyle = '#9fb2c4'; c.font = `700 24px ${FONT}`; c.fillText('Transfer', 258, 54); let x = 22; for (const t of q.ts.slice(0, 4)) { const lab = t.label, tw = (() => { c.font = `800 30px ${FONT}`; return c.measureText(lab).width; })(); if (x + 60 + tw > w - 16) break; c.fillStyle = t.color; c.beginPath(); c.arc(x + 24, 118, 24, 0, 7); c.fill(); c.fillStyle = '#fff'; c.textAlign = 'center'; fit(c, t.no, x + 24, 120, 40, 28); c.textAlign = 'left'; c.font = `800 30px ${FONT}`; c.fillText(lab, x + 56, 120); x += 76 + tw; } c.fillStyle = '#fff'; c.textAlign = 'right'; c.font = `900 54px ${FONT}`; c.fillText('→', w - 20, 52); }, 768, 160);
      sign(tex, 3.3, 0.69, sd * (WW - 0.07), CONC + PH + 0.02 + 0.0, q.z, sd > 0 ? -Math.PI / 2 : Math.PI / 2);
      nav.push({ x0: Math.min(x0, x1) + (sd > 0 ? -0.3 : 0.25), x1: Math.max(x0, x1) - (sd > 0 ? 0.25 : -0.3), z0: za + 0.2, z1: zb - 0.2, ya: CONC, yb: CONC, xf: q });
    }
    V.box(sd * (WW - 0.02), CONC + 2.45, 0, 0.02, 0.22, 2 * (EZ - EW), ML.color, 1, 12);
    for (const zd of [1, -1]) { // 출구 계단
      no++; const n = 24, up = 5.4, run = 9; for (let k = 0; k < n; k++) { const x = sd * (WW + run * k / n), x2 = sd * (WW + run * (k + 1) / n), y = CONC + up * (k + 1) / n; F.quad([x, y, zd * EZ - EW], [x, y, zd * EZ + EW], [x2, y, zd * EZ + EW], [x2, y, zd * EZ - EW], '#eeede8', 0.9 + k * 0.02); V.quad([x, y - up / n, zd * EZ - EW], [x, y - up / n, zd * EZ + EW], [x, y, zd * EZ + EW], [x, y, zd * EZ - EW], '#8f8d88', 0.75 + k * 0.015); }
      for (const q of [-EW, EW]) Wl.quad([sd * WW, CONC, zd * EZ + q], [sd * (WW + run), CONC + up, zd * EZ + q], [sd * (WW + run), CONC + up + 3, zd * EZ + q], [sd * WW, CT, zd * EZ + q], '#ffffff', [0.9, 1.15, 1.2, 0.95], [[0, 0], [4.5, 2.7], [4.5, 4.2], [0, 1.5]]);
      Ce.quad([sd * WW, CT, zd * EZ - EW], [sd * WW, CT, zd * EZ + EW], [sd * (WW + run), CONC + up + 3, zd * EZ + EW], [sd * (WW + run), CONC + up + 3, zd * EZ - EW], '#ffffff', [0.86, 0.86, 1.1, 1.1]);
      V.quad([sd * (WW + run), CONC + up, zd * EZ - EW], [sd * (WW + run), CONC + up, zd * EZ + EW], [sd * (WW + run), CONC + up + 3, zd * EZ + EW], [sd * (WW + run), CONC + up + 3, zd * EZ - EW], [1.15, 1.45, 1.8]); // 바깥 하늘빛
      nav.push({ x0: Math.min(sd * WW, sd * (WW + run)), x1: Math.max(sd * WW, sd * (WW + run)), z0: zd * EZ - EW + 0.2, z1: zd * EZ + EW - 0.2, ya: sd > 0 ? CONC : CONC + up, yb: sd > 0 ? CONC + up : CONC, ax: 'x' });
      out.exits.push({ n: no, x: sd * (WW + run), z: zd * EZ, sd, y: CONC + up });
      const t = plateTex((c, w, h) => { c.fillStyle = '#f2c21c'; c.fillRect(0, 0, w, h); c.fillStyle = '#14181c'; c.beginPath(); c.arc(70, 64, 46, 0, 7); c.fill(); c.fillStyle = '#f2c21c'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `900 62px ${FONT}`; c.fillText(String(no), 70, 67); c.fillStyle = '#14181c'; c.textAlign = 'left'; c.font = `900 50px ${FONT}`; c.fillText('나가는 곳', 140, 48); c.font = `700 28px ${FONT}`; c.fillText('Exit ' + no, 142, 96); }); sign(t, 2.6, 0.65, sd * (WW - 0.06), CONC + 2.62, zd * EZ, sd > 0 ? -Math.PI / 2 : Math.PI / 2);
    }
  }
  for (const z of [-CZ, CZ]) Wl.wall(-WW, z, WW, z, CONC, CT, '#ffffff', [0.84, 0.84, 0.98, 0.98], 2);
  // 개집표기
  for (const zd of [1, -1]) {
    const z = zd * 21.2, xs = [-2.6, -1.56, -0.52, 0.52, 1.56, 2.6];
    for (const x of xs) { V.box(x, CONC + 0.5, z, 0.3, 1.0, 1.7, '#d9dde0', 0.95); V.box(x, CONC + 1.01, z, 0.24, 0.03, 1.5, '#2a2f34', 1); V.box(x, CONC + 1.03, z + zd * 0.55, 0.18, 0.02, 0.3, [0.4, 1.3, 0.8], 1); V.box(x, CONC + 0.62, z + zd * 0.852, 0.2, 0.2, 0.012, [0.3, 1.4, 0.6], 1); V.box(x, CONC + 0.62, z - zd * 0.852, 0.2, 0.2, 0.012, [0.3, 1.4, 0.6], 1); solid.push([x - 0.15, x + 0.15, z - 0.85, z + 0.85, CONC - 0.5, CONC + 1.5]); }
    for (let k = 0; k < 5; k++) { const cx = (xs[k] + xs[k + 1]) / 2; solid.push([xs[k], xs[k + 1], z - 0.12, z + 0.12, CONC - 0.5, CONC + 1.5, 'gate']); void cx; }
    for (const [a, b] of [[-WW, -2.75], [2.75, WW]]) { Gl.quad([a, CONC, z], [b, CONC, z], [b, CONC + 1.15, z], [a, CONC + 1.15, z], '#ffffff'); V.box((a + b) / 2, CONC + 1.17, z, b - a, 0.05, 0.06, '#aeb4b8', 1); for (let x = a; x <= b + 0.01; x += (b - a) / 4) V.box(x, CONC + 0.58, z, 0.05, 1.16, 0.05, '#aeb4b8', 0.9); solid.push([a, b, z - 0.12, z + 0.12, CONC - 0.5, CONC + 1.5]); }
    const f = new GB(); for (let k = 0; k < 5; k++) for (const sg of [1, -1]) f.box((xs[k] + xs[k + 1]) / 2 + sg * 0.2, CONC + 0.62, z, 0.3, 0.55, 0.03, '#e8574a', 1); const fm = f.mesh(matV(), g); out.gates.push({ z, zd, flap: fm, open: 0 });
    // 승차권 발매기 · 안내 센터 · 노선도
    for (let k = 0; k < 3; k++) { const x = -4.6 - k * 1.25, zz = zd * (CZ - 0.45); V.box(x, CONC + 0.95, zz, 1.05, 1.9, 0.8, '#3d6f8f', 0.9); V.box(x, CONC + 1.35, zz - zd * 0.41, 0.62, 0.5, 0.02, [0.9, 1.35, 1.6], 1); V.box(x, CONC + 0.8, zz - zd * 0.41, 0.5, 0.12, 0.02, '#14181c', 1); solid.push([x - 0.6, x + 0.6, Math.min(zz - 0.5, zz + 0.5), Math.max(zz - 0.5, zz + 0.5), CONC - 0.5, CONC + 2]); }
    { const lab = (t, bg, w) => M('lb' + t, () => signMat(plateTex((c, a, b) => { c.fillStyle = bg; c.fillRect(0, 0, a, b); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; fit(c, t, a / 2, b / 2 + 2, a - 30, 58); }, w, 96))); sign(null, 3.6, 0.42, -5.85, CONC + 2.18, zd * (CZ - 0.5), zd > 0 ? Math.PI : 0, lab('🎫 승차권 · 교통카드 충전', '#2b5b7a', 820));
      const bx = 7.35, bz = zd * (CZ - 1.15); V.box(bx, CONC + 0.52, bz, 2.4, 1.04, 2.2, '#e9ecee', 0.9); V.box(bx, CONC + 1.07, bz, 2.55, 0.07, 2.35, '#8a6a48', 1); V.box(bx, CONC + 2.62, bz, 2.5, 0.5, 2.3, '#f2f4f5', 0.95); for (const [a, b] of [[-1.2, -1.1], [1.2, -1.1], [-1.2, 1.1], [1.2, 1.1]]) V.box(bx + a, CONC + 1.7, bz + b, 0.08, 1.3, 0.08, '#aab1b6', 0.9); Gl.quad([bx - 1.2, CONC + 1.1, bz - zd * 1.1], [bx + 1.2, CONC + 1.1, bz - zd * 1.1], [bx + 1.2, CONC + 2.4, bz - zd * 1.1], [bx - 1.2, CONC + 2.4, bz - zd * 1.1], '#ffffff'); sign(null, 2.3, 0.4, bx, CONC + 2.62, bz - zd * 1.17, zd > 0 ? Math.PI : 0, lab('고객안내센터', '#1d6b57', 560)); V.put(lodGeo(person(zd > 0 ? 3 : 8).stand, opt.lite ? 0.08 : 0.045), bx + 0.2, CONC, bz + zd * 0.3, zd > 0 ? Math.PI : 0); solid.push([bx - 1.3, bx + 1.3, Math.min(bz - 1.2, bz + 1.2), Math.max(bz - 1.2, bz + 1.2), CONC - 0.5, CONC + 2]); }
    const lt = plateTex((c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = ML.color; c.fillRect(0, 0, w, 44); c.fillStyle = '#fff'; c.font = `900 28px ${FONT}`; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(`🚇 ${ML.org} ${ML.name} 노선도`, 18, 23); const n = ML.st.length, per = Math.ceil(n / 2), X = (k) => 40 + (w - 80) * k / Math.max(1, per - 1); c.strokeStyle = ML.color; c.lineWidth = 8; for (const r of [0, 1]) { c.beginPath(); c.moveTo(X(0), 100 + r * 120); c.lineTo(X((r ? n - per : per) - 1), 100 + r * 120); c.stroke(); } c.beginPath(); c.moveTo(X(per - 1), 100); c.lineTo(X(per - 1) + 22, 160); c.lineTo(X((n - per) - 1), 220); c.stroke(); ML.st.forEach((q, k) => { const r = k < per ? 0 : 1, j = r ? n - 1 - k : k, x = X(j), y = 100 + r * 120; c.fillStyle = k === i ? '#e0352b' : '#fff'; c.strokeStyle = k === i ? '#e0352b' : '#333'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, k === i ? 12 : 8, 0, 7); c.fill(); c.stroke(); c.save(); c.translate(x, y + 16); c.rotate(0.62); c.fillStyle = k === i ? '#e0352b' : '#222'; c.textAlign = 'left'; c.font = `${k === i ? 900 : 700} 17px ${FONT}`; c.fillText(q.name.slice(0, 9), 0, 4); c.restore(); }); }, 1024, 320); V.box(3.6, CONC + 1.6, zd * (CZ - 0.04), 5.0, 1.72, 0.05, '#4a5056', 0.9); sign(lt, 4.8, 1.5, 3.6, CONC + 1.6, zd * (CZ - 0.08), zd > 0 ? Math.PI : 0);
    // 방면 안내 (승강장으로 내려가는 계단 앞)
    if (!isl) for (const sd of [1, -1]) { const d = -sd, end = d > 0 ? ML.st[ML.st.length - 1].name : ML.st[0].name, nx = ML.st[i + d], t = plateTex((c, w, h) => { c.fillStyle = '#1b2430'; c.fillRect(0, 0, w, h); c.fillStyle = ML.color; c.beginPath(); c.arc(62, 64, 42, 0, 7); c.fill(); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `900 46px ${FONT}`; c.fillText((ML.name.match(/\d+/) || [ML.name.slice(0, 1)])[0], 62, 67); c.textAlign = 'left'; fit(c, nx ? `${end} 방면` : '이 역에서 끝나요', 122, 46, w - 200, 44); c.fillStyle = '#b8c6d4'; fit(c, nx ? `다음 역 ${nx.name}` : '종점', 122, 96, w - 200, 28, 700); c.fillStyle = '#fff'; c.textAlign = 'right'; c.font = `900 52px ${FONT}`; c.fillText('↓', w - 24, 64); }); for (const q of [1, -1]) sign(t, 2.9, 0.72, sd * (W - 1.75), CONC + 2.55, zd * 19.2 + q * 0.03, q > 0 ? 0 : Math.PI); }
    else { const t = plateTex((c, w, h) => { c.fillStyle = '#1b2430'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; fit(c, `↓ 타는 곳  ${ML.st[0].name} · ${ML.st[ML.st.length - 1].name} 방면`, w / 2, 66, w - 40, 40); }); for (const q of [1, -1]) sign(t, 3.4, 0.72, 0, CONC + 2.55, zd * 19.2 + q * 0.03, q > 0 ? 0 : Math.PI); }
  }
  // ---------- 🌿 꾸밈 · 사람들: 역마다 조금씩 다르게 (움직이지 않는 사람은 역 그림에 합쳐서 가볍게) ----------
  {
    const R = mulberry(((i + 3) * 7919 + String(ML.id || '').length * 131 + (ML.color || '#000').charCodeAt(2) * 17) | 0), hsr = ML.ktx, lite = !!opt.lite, busy = Math.min(1.7, 1 + xf.length * 0.22 + (hsr ? 0.2 : 0));
    const pk = () => (R() * 12) | 0, LQ = lite ? 0.08 : 0.045, P = (pose, x, y, z, ry, k = pk()) => { const q = person(k); V.put(lodGeo(q[pose], LQ), x, pose === 'sit' ? y + 0.07 - 0.88 * q.scale : y, z, ry); };
    const pot = (x, y, z, sc = 1) => { V.box(x, y + 0.22 * sc, z, 0.46 * sc, 0.44 * sc, 0.46 * sc, '#c9a27a', 0.9); for (const [dy, w, c] of [[0.66, 0.78, '#4f8f4a'], [1.0, 0.6, '#5fa257'], [1.28, 0.38, '#74b56a']]) V.box(x, y + dy * sc, z, w * sc, 0.38 * sc, w * sc, c, 0.95); solid.push([x - 0.3 * sc, x + 0.3 * sc, z - 0.3 * sc, z + 0.3 * sc, y - 0.5, y + 1.2]); };
    const DZ = hsr ? doorsHS() : TRAIN_DOORS, Y0 = FLOOR + 0.007;
    for (const p of sides) {
      for (const e of p.isl ? [-E, E] : [p.sd * E]) { const d = p.isl ? -Math.sign(e) : p.sd, x0 = e + d * 1.04, x1 = e + d * 1.52; // 줄 서는 자리 (노란 발판 둘 · 가운데는 내리는 길)
        for (const zd of DZ) { for (const q of [-0.9, 0.9]) V.quad([x0, Y0, zd + q - 0.21], [x0, Y0, zd + q + 0.21], [x1, Y0, zd + q + 0.21], [x1, Y0, zd + q - 0.21], '#f2c21c', 0.95); V.quad([x0, Y0, zd - 0.32], [x0, Y0, zd + 0.32], [x0 + d * 0.26, Y0, zd + 0.32], [x0 + d * 0.26, Y0, zd - 0.32], '#3fa7d6', 0.92); } }
      if (!p.isl) {
        const x = p.sd * W, ry = p.sd > 0 ? -Math.PI / 2 : Math.PI / 2;
        [[-7.7, 0], [3.5, 1]].forEach(([z, k]) => { const n = (i * 3 + k * 5 + (p.sd > 0 ? 0 : 3)) % ADS.length; V.box(x - p.sd * 0.04, 2.52, z, 0.07, 1.5, 1.72, '#22262b', 0.9); V.box(x - p.sd * 0.06, 3.3, z, 0.05, 0.05, 1.5, [2.0, 2.0, 1.9], 1); sign(null, 1.58, 1.38, x - p.sd * 0.085, 2.52, z, ry, M('ad' + n, () => signMat(adTex(n)))); }); // 빛나는 광고판
        for (const z of [-27, -1.5, 6, 25]) { if (R() < 0.62 * busy) P('sit', x - p.sd * 0.5, FLOOR + 0.475, z - 0.45 + R() * 0.25, ry); if (R() < 0.34 * busy) P('sit', x - p.sd * 0.5, FLOOR + 0.475, z + 0.4 + R() * 0.3, ry); }
        pot(x - p.sd * 0.4, FLOOR, -25.55); pot(x - p.sd * 0.4, FLOOR, 7.45); pot(x - p.sd * 0.4, FLOOR, 23.55, 0.9);
        const nS = Math.round((lite ? 2 : 4) * busy); for (let k = 0; k < nS; k++) { const z = [-34, -21, -13.5, 2.6, 21.2, 31, 36][(R() * 7) | 0] + (R() - 0.5) * 1.6; if (Math.abs(Math.abs(z) - 13.5) < 5.2) continue; P('stand', x - p.sd * (0.55 + R() * 0.5), FLOOR, z, ry + (R() - 0.5) * 1.6); } // 벽 쪽에 서서 기다리는 사람
      } else {
        for (const z of [-26, 0, 26]) for (const sd of [1, -1]) { if (R() < 0.5 * busy) P('sit', sd * 0.22, FLOOR + 0.475, z + (R() - 0.5) * 1.2, sd > 0 ? Math.PI / 2 : -Math.PI / 2); }
        for (const z of [-30.5, 21.4]) pot(0, FLOOR, z);
        const nS = Math.round((lite ? 2 : 4) * busy); for (let k = 0; k < nS; k++) { const z = [-35, -21.5, -6, 6, 22, 34][(R() * 6) | 0] + (R() - 0.5) * 1.8; P('stand', (R() - 0.5) * 1.6, FLOOR, z, R() * 6.28); }
      }
    }
    if (isl) for (const sd of [1, -1]) [-34.5, -12, 12, 34.5].forEach((z, k) => { const n = (i * 3 + k * 2 + (sd > 0 ? 1 : 4)) % ADS.length; V.box(sd * (W - 0.03), 2.35, z, 0.05, 1.82, 2.1, '#22262b', 0.9); sign(null, 1.96, 1.7, sd * (W - 0.07), 2.35, z, sd > 0 ? -Math.PI / 2 : Math.PI / 2, M('ad' + n, () => signMat(adTex(n)))); }); // 선로 건너 벽의 큰 광고
    for (const z of [-25.4, -8.2, 8.2, 25.4]) { const y = CT - 0.3, cols = ['#ff6b6b', '#ffd24a', '#5fc27a', '#4aa8ff', '#c58cf0', '#ff9a4a']; V.box(0, y + 0.01, z, 13.4, 0.015, 0.015, '#d9dde0', 1); for (let k = 0; k < 22; k++) { const x = -6.4 + k * 0.6; V.quad([x, y, z], [x + 0.5, y, z], [x + 0.25, y - 0.42, z], [x + 0.25, y - 0.42, z], cols[(k + ((z + 30) | 0)) % 6], 1.05); } } // 삼각 깃발 줄
    // 대합실 한가운데 화단 + 둘레 의자
    { const y = CONC; V.box(0, y + 0.25, 0, 2.2, 0.5, 2.2, '#8f6f52', 0.95); V.box(0, y + 0.51, 0, 2.0, 0.04, 2.0, '#3f6b3a', 0.9); V.box(0, y + 1.45, 0, 0.24, 1.9, 0.24, '#7a5a3c', 0.85);
      for (const [dy, w, c] of [[2.02, 2.0, '#4a8a45'], [2.4, 1.5, '#5b9f53'], [2.72, 0.95, '#72b468']]) V.box(0, y + dy, 0, w, 0.44, w, c, 0.97);
      for (let k = 0; k < 14; k++) { const a = R() * 6.28, r = 0.45 + R() * 0.5; V.box(Math.cos(a) * r, y + 0.6, Math.sin(a) * r, 0.14, 0.14, 0.14, ['#ff7a9c', '#ffd24a', '#ffffff', '#ff9a4a', '#c58cf0'][(R() * 5) | 0], 1.05); }
      for (const [bx, bz, w, d] of [[0, 1.42, 2.2, 0.46], [0, -1.42, 2.2, 0.46], [1.42, 0, 0.46, 2.2], [-1.42, 0, 0.46, 2.2]]) { V.box(bx, y + 0.43, bz, w, 0.07, d, '#b98a55', 0.97); V.box(bx, y + 0.2, bz, w * 0.86, 0.4, d * 0.7, '#6d7277', 0.8); }
      solid.push([-1.7, 1.7, -1.7, 1.7, CONC - 0.5, CONC + 2.2]);
      for (const [bx, bz, ry] of [[-0.5, 1.5, 0], [0.55, 1.5, 0], [0.2, -1.5, Math.PI], [1.5, 0.4, Math.PI / 2], [-1.5, -0.3, -Math.PI / 2]]) if (R() < 0.5 * busy) P('sit', bx, y + 0.465, bz, ry); }
    V.box(0, CT - 0.02, 0, 0.14, 0.03, 40, ML.color, 1.15, 2); // 천장 가운데 노선 색 줄
    // 대합실 벽화 (표 찍고 들어온 안쪽 옆벽 네 곳)
    { const mm = own(muralTex((i + 1) * 2654435 + String(ML.id || '').length * 97, ML.color)); for (const sd of [1, -1]) for (const zd of [1, -1]) { const z = zd * 14.0; V.box(sd * (WW - 0.03), CONC + 1.48, z, 0.05, 1.66, 8.56, '#3a3e42', 0.9); sign(null, 8.4, 1.5, sd * (WW - 0.07), CONC + 1.48, z, sd > 0 ? -Math.PI / 2 : Math.PI / 2, mm); } }
    for (const zd of [1, -1]) {
      // 개찰구 위 큰 안내 (바깥쪽: 타는 곳 / 안쪽: 나가는 곳) · 고속철 역은 출발 안내판
      const z = zd * 21.2, yy = CT - 0.52, a = M('gt0' + ML.color, () => signMat(gateTex(ML.color, 0))), b = M('gt1', () => signMat(gateTex('#000', 1)));
      for (const sx of [-1, 1]) { const x = sx * 3.35; V.box(x, yy, z, 2.7, 0.72, 0.1, '#1a1e22', 0.9); for (const q of [-1.1, 1.1]) V.box(x + q, CT - 0.08, z, 0.05, 0.16, 0.05, '#8b9196', 0.8); if (!hsr) sign(null, 2.6, 0.65, x, yy, z + zd * 0.06, zd > 0 ? 0 : Math.PI, a); sign(null, 2.6, 0.65, x, yy, z - zd * 0.06, zd > 0 ? Math.PI : 0, b); }
      if (hsr) { V.box(0, yy - 0.02, z + zd * 0.09, 6.5, 1.0, 0.07, '#14181c', 0.9); sign(depTex(ML, i, opt.hour), 6.3, 0.94, 0, yy - 0.02, z + zd * 0.135, zd > 0 ? 0 : Math.PI); }
      // 가게 (끝 벽 가운데): 진열대 · 계산대 · 간판 · 점원과 손님
      { const kind = (i + (zd > 0 ? 0 : 1) + (hsr ? 2 : 0)) % SHOPS.length, cx = -1.3, ry = zd > 0 ? Math.PI : 0, cA = SHOPS[kind][2];
        V.box(cx, CONC + 1.15, zd * (CZ - 0.2), 4.1, 2.3, 0.32, '#efe9dc', 0.95); for (let r = 0; r < 3; r++) { V.box(cx, CONC + 0.5 + r * 0.6, zd * (CZ - 0.42), 4.0, 0.04, 0.3, '#b9ae98', 0.9); for (let k = 0; k < 13; k++) if (R() < 0.9) V.box(cx - 1.86 + k * 0.31, CONC + 0.68 + r * 0.6, zd * (CZ - 0.45), 0.2 + R() * 0.07, 0.24 + R() * 0.1, 0.14, `hsl(${(R() * 360) | 0},${55 + R() * 30}%,${48 + R() * 22}%)`, 1); }
        V.box(cx, CONC + 0.5, zd * (CZ - 1.42), 4.1, 1.0, 0.46, cA, 0.9); V.box(cx, CONC + 1.03, zd * (CZ - 1.42), 4.2, 0.06, 0.56, '#f3efe6', 1); V.box(cx + 1.5, CONC + 1.24, zd * (CZ - 1.42), 0.36, 0.3, 0.3, '#2a2f34', 0.9); V.box(cx - 1.2, CONC + 1.2, zd * (CZ - 1.42), 0.9, 0.26, 0.34, [1.3, 1.25, 1.05], 1);
        V.box(cx, CONC + 2.62, zd * (CZ - 1.5), 4.3, 0.66, 0.14, cA, 0.8); sign(null, 4.2, 0.62, cx, CONC + 2.62, zd * (CZ - 1.58), ry, M('sh' + kind, () => signMat(shopTex(kind)))); for (const x of [cx - 2.1, cx + 2.1]) V.box(x, CONC + 1.5, zd * (CZ - 1.5), 0.08, 3.0, 0.08, '#aab1b6', 0.9);
        P('stand', cx + 0.7, CONC, zd * (CZ - 0.92), ry); if (R() < 0.8 * busy) P('stand', cx - 0.5 + R() * 0.6, CONC, zd * (CZ - 2.08), ry + Math.PI + (R() - 0.5) * 0.5); if (R() < 0.4 * busy) P('stand', cx + 1.3, CONC, zd * (CZ - 2.2 - R() * 0.5), ry + Math.PI);
        solid.push([cx - 2.2, cx + 2.2, Math.min(zd * (CZ - 1.68), zd * CZ), Math.max(zd * (CZ - 1.68), zd * CZ), CONC - 0.5, CONC + 2]); }
      // 물품 보관함 · 자판기 (나가는 곳 옆 구석)
      { const sd = -1, x = sd * (WW - 0.33); // 서쪽 벽 구석 (동쪽 구석은 안내 센터 자리)
        if (zd > 0) { V.box(x, CONC + 1.0, zd * 29.45, 0.6, 2.0, 2.5, '#dfe3e6', 0.95); for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) V.box(x - sd * 0.31, CONC + 0.28 + r * 0.48, zd * (28.45 + c * 0.5), 0.02, 0.42, 0.44, ['#4f8fd0', '#f0b23a', '#e8e9ea', '#5fb38a'][(r + c) % 4], 1, 4); }
        else for (const [zz, c] of [[28.7, '#c43c3c'], [29.85, '#2f6fb0']]) { V.box(x - sd * 0.1, CONC + 0.95, zd * zz, 0.8, 1.9, 1.0, c, 0.95); V.box(x - sd * 0.505, CONC + 1.2, zd * zz, 0.02, 1.1, 0.74, [1.45, 1.5, 1.55], 1, 4); }
        solid.push([x - 0.4, x + 0.9, Math.min(zd * 28.1, zd * 30.8), Math.max(zd * 28.1, zd * 30.8), CONC - 0.5, CONC + 2.2]);
        if (R() < 0.7 * busy) P('stand', x + 1.25, CONC, zd * (28.7 + R() * 0.9), -Math.PI / 2); }
      // 표 사는 사람 · 노선도 보는 사람 · 누군가 기다리는 사람
      if (R() < 0.8 * busy) P('stand', -4.6 - ((R() * 3) | 0) * 1.25, CONC, zd * (CZ - 1.45), zd > 0 ? 0 : Math.PI); if (R() < 0.75 * busy) P('stand', 2.4 + R() * 2.4, CONC, zd * (CZ - 1.3 - R() * 0.5), zd > 0 ? 0 : Math.PI); if (R() < 0.5 * busy) P('stand', 4.2, CONC, zd * (CZ - 1.9), zd > 0 ? 0.3 : Math.PI - 0.3);
      for (let k = 0, n = Math.round((lite ? 1 : 3) * busy); k < n; k++) P('stand', (R() < 0.5 ? -1 : 1) * (3.6 + R() * 3.4), CONC, zd * (22.9 + R() * 1.0), R() * 6.28);
      for (const sd of [1, -1]) pot(sd * (WW - 0.5), CONC, zd * 24.0, 1.1);
    }
    for (const sx of [-1, 1]) { const x = sx * 3.05; V.quad([x - 0.09, CONC + 0.006, -20.2], [x - 0.09, CONC + 0.006, 20.2], [x + 0.09, CONC + 0.006, 20.2], [x + 0.09, CONC + 0.006, -20.2], ML.color, 1.0); } // 바닥 색 줄 (개찰구 ↔ 개찰구)
    for (const sd of [1, -1]) { const x = sd * (WW - 0.42), ry = sd > 0 ? -Math.PI / 2 : Math.PI / 2, free = !out.xfer.some((q) => q.sd === sd); // 옆벽: 의자 · 화분 · 액자
      for (const z of free ? [-5.2, 0, 5.2] : [0]) { V.box(x, CONC + 0.44, z, 0.46, 0.07, 1.9, '#b98a55', 0.95); for (const q of [-0.75, 0.75]) V.box(x, CONC + 0.2, z + q, 0.4, 0.4, 0.06, '#6d7277', 0.8); solid.push([x - 0.4, x + 0.4, z - 1, z + 1, CONC - 0.5, CONC + 0.5]); if (R() < 0.6 * busy) P('sit', x + sd * 0.06, CONC + 0.475, z + (R() - 0.5) * 1.1, ry); if (R() < 0.3 * busy) P('sit', x + sd * 0.06, CONC + 0.475, z + (R() < 0.5 ? -0.62 : 0.62), ry); }
      for (const z of free ? [-2.6, 2.6, -7.9, 7.9] : [-1.6, 1.6, -7.9, 7.9]) pot(x, CONC, z, 1.05);
      for (const [z, k] of free ? [[-5.2, 2], [0, 4], [5.2, 6]] : [[0, 2]]) { const n = (i * 5 + k + (sd > 0 ? 0 : 1)) % ADS.length; V.box(sd * (WW - 0.03), CONC + 1.95, z, 0.05, 1.1, 1.26, '#2a2e33', 0.9); sign(null, 1.16, 1.0, sd * (WW - 0.07), CONC + 1.95, z, ry, M('ad' + n, () => signMat(adTex(n)))); } }
    for (let k = 0, n = Math.round((lite ? 4 : 7) * busy); k < n; k++) { const x = (R() < 0.5 ? -1 : 1) * (2.6 + R() * 2.6), z = (R() < 0.5 ? -1 : 1) * (2.6 + R() * 5.6); P('stand', x, CONC, z, R() * 6.28); } // 안쪽에서 서성이는 사람들
  }
  // 역과 터널이 만나는 벽
  for (const z of [-HB, HB]) { const T = isl ? TI : T0, w = T + WT; if (WW > w + 0.05) for (const sd of [1, -1]) Wl.wall(sd * w, z, sd * WW, z, -0.32, CEIL, '#ffffff', 0.55, 2); if (!isl) for (const sd of [1, -1]) { Wl.wall(sd * E, Math.sign(z) * H, sd * E, z, -0.32, CEIL, '#ffffff', 0.6, 2); Wl.wall(sd * E, z, sd * w, z, -0.32, CEIL, '#ffffff', 0.5, 2); } if (open) { V.box(0, 5.5, z, WW * 2, 1.0, 0.2, '#cfd3d4', 0.9); } }
  if (isl) for (const z of [-H, H]) for (const sd of [1, -1]) Wl.wall(sd * E, z, 0, z + Math.sign(z) * 10, -0.32, CEIL, '#ffffff', 0.6, 2);
  // 지상역: 바깥에서 보이는 역 건물 벽
  if (open) for (const sd of [1, -1]) { Wl.wall(sd * (WW + 0.15), -HB, sd * (WW + 0.15), HB, CEIL, CT + 0.6, '#f4f1ea', 0.95, 3); V.box(0, CT + 0.7, 0, WW * 2 + 1, 0.25, CZ * 2 + 6, '#7d8a92', 0.95); }
  V.mesh(matV(), g); F.mesh(matMap('tile', () => tx('tile')), g); Wl.mesh(matMap('panel', () => tx('panel')), g); Ce.mesh(matMap('ceil', () => tx('ceil')), g); Tc.mesh(matMap('tac', () => tx('tac')), g); const gm = Gl.mesh(matGlass(), g); if (gm) gm.renderOrder = 3;
  scene.add(g); g.updateMatrixWorld(true); return out;
}

// ---------- 전동차 (4칸 · 한 칸 18m · 폭 2.75m · 문 4개씩 양쪽) ----------
const HW = 1.375;
let carGeo = {};
function carGeoms(color, cab, hs, far) { // far: 멀리서 볼 겉모습만 (의자 없음) // cab: 0 가운데 칸, 1 운전실이 앞(+z) · hs: 고속열차('KTX' | 'SRT')
  const key = color + cab + (hs || '') + (far ? 'F' : ''); if (carGeo[key]) return carGeo[key];
  const V = new GB(), Gl = new GB(), zE = 8.82, zC = cab ? 7.52 : zE, body = hs ? '#f5f7f9' : '#eceff0', inn = hs === 'KTX' ? '#ecd9cf' : hs ? '#ecebe6' : '#e6e7e4', B1 = 1.95, B2 = 2.85, TOP = 3.28, RF = 3.62, seat = hs === 'SRT' ? '#6b4a8a' : '#8a8f97', DASH = hs === 'KTX' ? [['#e8c33a', -0.12, 0.99, 0.1], ['#8a5a3c', 0.04, 1.05, 0.08], ['#f4f4f0', 0.08, 0.9, 0.09], ['#8a5a3c', -0.03, 0.8, 0.12], ['#f4f4f0', -0.13, 0.7, 0.08], ['#e8c33a', 0.09, 0.62, 0.1], ['#f4f4f0', -0.02, 0.54, 0.09]] : null; // 🚄 KTX 일반실: 회색 천에 노랑·흰색·갈색 줄무늬
  const D = hs ? DOORZ_HS : DOORZ, segs = []; let a = -zE; for (const d of D) { segs.push([a, d - 0.65]); a = d + 0.65; } segs.push([a, zE]);
  for (const sd of [1, -1]) {
    const xo = sd * HW, xi = sd * (HW - 0.07);
    for (const [z0, z1] of segs) {
      const L = z1 - z0, win = L > 2.2 && !(cab && z1 > zC + 0.4);
      const F = (x, y0, y1, za, zb, c, k) => V.quad([x, y0, za], [x, y0, zb], [x, y1, zb], [x, y1, za], c, k);
      F(xo, 0.95, 1.22, z0, z1, hs ? '#3d444b' : body, 0.72); F(xo, 1.22, 1.5, z0, z1, color, 0.95); F(xo, 1.5, win ? B1 : TOP, z0, z1, body, 0.9); F(xi, FLOOR, win ? B1 : TOP, z0, z1, inn, 0.86);
      if (hs && !win && !(cab && z1 > zC)) F(xo * 1.0005, B1, B2, z0, z1, '#1b2026', 0.9); // 고속열차: 창 높이로 어두운 띠가 죽 이어져요
      if (win) { const wa = z0 + 0.35, wb = z1 - 0.35; for (const [p, q] of [[z0, wa], [wb, z1]]) { F(xo, B1, B2, p, q, hs ? '#1b2026' : body, 0.92); F(xi, B1, B2, p, q, inn, 0.92); } F(xo, B2, TOP, z0, z1, body, 0.95); F(xi, B2, TOP, z0, z1, inn, 0.98); Gl.quad([xo, B1, wa], [xo, B1, wb], [xo, B2, wb], [xo, B2, wa], '#ffffff'); V.box((xo + xi) / 2, B1, (wa + wb) / 2, 0.09, 0.05, wb - wa, '#7a8085', 0.9); V.box((xo + xi) / 2, B2, (wa + wb) / 2, 0.09, 0.05, wb - wa, '#7a8085', 0.9);
        if (hs) { // 앞을 보는 의자 두 개씩 (등받이 · 머리받이 · 팔걸이) + 짐 선반
          if (!far) for (let q = z0 + 0.55; q < z1 - 0.35; q += 0.98) { for (const x of [HW - 0.34, HW - 0.8]) { V.box(sd * x, FLOOR + 0.42, q, 0.42, 0.12, 0.5, seat, 0.85); V.box(sd * x, FLOOR + 0.84, q - 0.25, 0.42, 0.76, 0.1, seat, 0.75); V.box(sd * x, FLOOR + 1.2, q - 0.24, 0.3, 0.2, 0.12, '#e9ecef', 0.95); if (DASH) for (const [c, ox, oy, w] of DASH) V.box(sd * x + ox, FLOOR + oy, q - 0.302, w, 0.03, 0.01, c, 1.25, 32); } V.box(sd * (HW - 0.57), FLOOR + 0.2, q, 0.86, 0.32, 0.4, '#70767c', 0.6); V.box(sd * (HW - 1.04), FLOOR + 0.6, q, 0.05, 0.06, 0.44, '#2b3036', 0.9); }
          V.box(sd * (HW - 0.3), 3.0, (z0 + z1) / 2, 0.42, 0.04, L - 0.3, hs === 'KTX' ? '#e3cfc4' : '#c7cdd1', 0.95); if (hs === 'KTX') V.box(sd * (HW - 0.52), 3.03, (z0 + z1) / 2, 0.03, 0.07, L - 0.3, '#bfa99c', 0.9); // 짐 선반 (연분홍) · 앞 테
        } else {
        // 긴 의자 (7인)
        V.box(sd * (HW - 0.32), FLOOR + 0.4, (z0 + z1) / 2, 0.46, 0.1, L - 0.35, color, 0.8); V.box(sd * (HW - 0.13), FLOOR + 0.68, (z0 + z1) / 2, 0.1, 0.5, L - 0.35, color, 0.72); V.box(sd * (HW - 0.25), FLOOR + 0.17, (z0 + z1) / 2, 0.3, 0.34, L - 0.45, '#8f9499', 0.6); for (const q of [z0 + 0.12, z1 - 0.12]) { V.box(sd * (HW - 0.34), FLOOR + 0.75, q, 0.5, 0.75, 0.03, '#d6dcdf', 0.95); V.box(sd * (HW - 0.58), (FLOOR + 3.2) / 2 + 0.2, q, 0.035, 2.0, 0.035, '#cfd6da', 1.05); } V.box(sd * (HW - 0.32), 3.02, (z0 + z1) / 2, 0.34, 0.03, L - 0.3, '#c7cdd1', 0.95); /* 선반 */
        for (let q = z0 + 0.5; q < z1 - 0.3; q += 0.42) { V.box(sd * 0.62, 2.93, q, 0.022, 0.24, 0.022, '#e6e2d4', 0.9); V.box(sd * 0.62, 2.78, q, 0.12, 0.09, 0.02, '#f0ead6', 1); } } }
      else if (!(cab && z1 > zC)) F(xi, B1, TOP, z0, z1, inn, 0.9);
    }
    for (const d of D) { V.quad([xo, 2.95, d - 0.65], [xo, 2.95, d + 0.65], [xo, TOP, d + 0.65], [xo, TOP, d - 0.65], body, 0.93); V.quad([xi, 2.95, d - 0.65], [xi, 2.95, d + 0.65], [xi, TOP, d + 0.65], [xi, TOP, d - 0.65], '#dfe1df', 0.95); V.box(sd * (HW - 0.09), 3.1, d, 0.05, 0.2, 0.62, '#14181c', 1); V.box((xo + xi) / 2, FLOOR - 0.01, d, 0.12, 0.04, 1.3, '#f0c020', 0.95); for (const q of [d - 0.66, d + 0.66]) V.box((xo + xi) / 2, 2.0, q, 0.11, 1.95, 0.04, '#9aa0a5', 0.85); }
    V.quad([xo, TOP, -zE], [xo, TOP, zE], [sd * 1.0, RF - 0.05, zE], [sd * 1.0, RF - 0.05, -zE], '#c9ced1', 0.92); V.quad([sd * 1.0, RF - 0.05, -zE], [sd * 1.0, RF - 0.05, zE], [0, RF, zE], [0, RF, -zE], '#c2c7ca', 1);
    V.quad([xi, TOP, -zE], [xi, TOP, zC], [sd * 0.75, 3.36, zC], [sd * 0.75, 3.36, -zE], '#eceeec', 1); V.quad([sd * 0.75, 3.36, -zE], [sd * 0.75, 3.36, zC], [0, 3.36, zC], [0, 3.36, -zE], '#eceeec', 1);
    V.box(sd * 0.48, 3.34, (zC - zE) / 2, 0.2, 0.03, zE + zC - 0.6, [1.9, 1.9, 1.85], 1); if (!hs) V.box(sd * 0.62, 3.05, (zC - zE) / 2, 0.03, 0.03, zE + zC - 0.4, '#d3d9dd', 1); // 형광등 · 손잡이 봉
  }
  if (!hs) for (let q = -6; q < 7; q += 4.5) V.box(0, 2.2, q, 0.04, 2.3, 0.04, '#cfd6da', 1.05);
  V.quad([-HW + 0.07, FLOOR, -zE], [-HW + 0.07, FLOOR, zE], [HW - 0.07, FLOOR, zE], [HW - 0.07, FLOOR, -zE], '#a9adb0', 0.82); V.quad([-0.35, FLOOR + 0.004, -zE], [-0.35, FLOOR + 0.004, zC], [0.35, FLOOR + 0.004, zC], [0.35, FLOOR + 0.004, -zE], '#bcc0c2', 0.86);
  V.box(0, 0.98, 0, HW * 2, 0.08, zE * 2, '#5b6065', 0.6); V.box(0, 0.62, 0, 2.2, 0.55, 8.4, '#4a4f54', 0.55); // 바닥 틀 · 기기함
  for (const zb of [-6.3, 6.3]) { V.box(0, 0.52, zb, 2.3, 0.28, 2.9, '#3f4347', 0.55); for (const q of [-1.05, 1.05]) for (const sd of [1, -1]) for (let k = 0; k < 10; k++) { const t0 = k / 10 * 6.2832, t1 = (k + 1) / 10 * 6.2832, x = sd * 0.76, r = 0.43; V.quad([x, 0.43, zb + q], [x, 0.43 + Math.sin(t0) * r, zb + q + Math.cos(t0) * r], [x, 0.43 + Math.sin(t1) * r, zb + q + Math.cos(t1) * r], [x, 0.43, zb + q], '#7d8388', 0.6); } }
  // 끝: 옆 칸으로 가는 문 (통로)
  for (const e of cab ? [-1] : [1, -1]) { const z = e * zE; for (const sd of [1, -1]) V.quad([sd * 0.45, 0.95, z], [sd * HW, 0.95, z], [sd * HW, TOP, z], [sd * 0.45, TOP + 0.25, z], '#dcdfe0', 0.8); V.quad([-0.45, 3.02, z], [0.45, 3.02, z], [0.45, RF - 0.05, z], [-0.45, RF - 0.05, z], '#dcdfe0', 0.8); V.box(0, 1.98, z + e * 0.12, 1.0, 2.1, 0.26, '#3a3f44', 0.6, 12); }
  if (cab && hs) { // 🚄 고속열차 앞머리: 길게 빠진 코 · 누운 앞유리
    const N = (x, y, z) => [x, y, z], w1 = HW, zT = 12.3, tw = 0.42, zG = 10.5, gw = 1.02, zR = 9.05, rw = 0.86;
    V.quad([-HW + 0.07, FLOOR, zC], [HW - 0.07, FLOOR, zC], [HW - 0.07, 3.36, zC], [-HW + 0.07, 3.36, zC], '#dfe2e2', 0.9); V.quad([-HW + 0.07, FLOOR, zC + 0.03], [HW - 0.07, FLOOR, zC + 0.03], [HW - 0.07, 3.36, zC + 0.03], [-HW + 0.07, 3.36, zC + 0.03], '#4a5056', 0.55); V.box(0, 2.1, zC - 0.03, 0.72, 1.9, 0.03, '#b9c0c4', 0.9);
    V.quad(N(-w1, 0.7, zE), N(w1, 0.7, zE), N(tw, 0.85, zT), N(-tw, 0.85, zT), '#33393f', 0.6); // 아래 턱
    V.quad(N(-tw, 0.85, zT), N(tw, 0.85, zT), N(tw, 1.72, zT), N(-tw, 1.72, zT), body, 0.98); V.box(0, 1.2, zT + 0.02, 0.5, 0.2, 0.03, '#20262d', 0.9); // 코끝
    V.quad(N(-tw, 1.72, zT), N(tw, 1.72, zT), N(gw, 2.06, zG), N(-gw, 2.06, zG), body, 1.02); // 보닛
    V.quad(N(-rw, 3.2, zR), N(rw, 3.2, zR), N(1, RF - 0.05, zE), N(-1, RF - 0.05, zE), '#d6dade', 0.95); // 이마 → 지붕
    Gl.quad(N(-gw, 2.06, zG), N(gw, 2.06, zG), N(rw, 3.2, zR), N(-rw, 3.2, zR), '#ffffff'); V.quad(N(-gw, 2.02, zG + 0.03), N(gw, 2.02, zG + 0.03), N(gw, 2.1, zG - 0.02), N(-gw, 2.1, zG - 0.02), '#15191d', 0.9);
    for (const sd of [1, -1]) {
      V.quad(N(sd * w1, 0.7, zE), N(sd * tw, 0.85, zT), N(sd * tw, 1.3, zT), N(sd * w1, 1.22, zE), '#3d444b', 0.7); // 치마
      V.quad(N(sd * w1, 1.22, zE), N(sd * tw, 1.3, zT), N(sd * tw, 1.52, zT), N(sd * w1, 1.5, zE), color, 0.95); // 색 띠가 코끝까지
      V.quad(N(sd * w1, 1.5, zE), N(sd * tw, 1.52, zT), N(sd * tw, 1.72, zT), N(sd * w1, 2.0, zE), body, 0.9);
      V.quad(N(sd * w1, 2.0, zE), N(sd * tw, 1.72, zT), N(sd * gw, 2.06, zG), N(sd * w1, 2.02, zE), body, 0.96);
      { const A = [sd * w1, 2.0, zE], B = [sd * gw, 2.06, zG], C = [sd * rw, 3.2, zR], D = [sd * w1, TOP, zE], L2 = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t], Q = (u, v) => { const o = L2(L2(A, B, u), L2(D, C, u), v); o[0] += sd * 0.014; return o; };
        V.quad(A, B, C, D, body, 0.9); V.quad(Q(0.1, 0.16), Q(0.86, 0.3), Q(0.9, 0.9), Q(0.1, 0.8), '#1b2026', 0.9); } // 옆면 + 운전실 옆 창
      V.quad(N(sd * w1, TOP, zE), N(sd * rw, 3.2, zR), N(sd * 1, RF - 0.05, zE), N(sd * w1, TOP, zE), body, 0.9);
      V.box(sd * 0.3, 1.45, zT + 0.03, 0.2, 0.13, 0.03, [2.7, 2.7, 2.4], 1); V.box(sd * 0.3, 1.02, zT + 0.03, 0.14, 0.09, 0.03, [0.95, 0.13, 0.1], 1); // 전조등 · 꼬리등
    }
    // 운전대
    V.quad([-1.1, 1.72, 8.72], [1.1, 1.72, 8.72], [1.0, 1.98, 9.9], [-1.0, 1.98, 9.9], '#33393f', 0.85); V.quad([-1.1, FLOOR, 8.76], [1.1, FLOOR, 8.76], [1.1, 1.72, 8.72], [-1.1, 1.72, 8.72], '#3e454c', 0.7);
    for (let k = 0; k < 9; k++) V.box(-0.35 - (k % 5) * 0.13, 1.79 + (k > 4 ? 0.055 : 0), 8.86 + (k > 4 ? 0.14 : 0), 0.055, 0.03, 0.055, [[0.2, 1.1, 0.5], [1.3, 0.3, 0.2], [1.3, 1.0, 0.2], '#c9ced2', '#7f868c'][k % 5], 1);
    V.box(0.55, FLOOR + 0.5, 7.98, 0.5, 0.12, 0.46, '#2b3036', 0.8); V.box(0.55, FLOOR + 0.95, 7.76, 0.48, 0.8, 0.1, '#2b3036', 0.75);
  } else if (cab) {
    const zN = 9.42; // 앞 얼굴: 아래 · 유리 · 이마 · 옆 기둥
    V.quad([-HW + 0.07, FLOOR, zC], [HW - 0.07, FLOOR, zC], [HW - 0.07, 3.36, zC], [-HW + 0.07, 3.36, zC], '#dfe2e2', 0.9); V.quad([-HW + 0.07, FLOOR, zC + 0.03], [HW - 0.07, FLOOR, zC + 0.03], [HW - 0.07, 3.36, zC + 0.03], [-HW + 0.07, 3.36, zC + 0.03], '#4a5056', 0.55); // 운전실 칸막이
    V.box(0, 2.1, zC - 0.03, 0.72, 1.9, 0.03, '#b9c0c4', 0.9);
    const N = (x, y, z) => [x, y, z], w1 = HW, w2 = HW - 0.14, yb = 1.98, yt = 3.02;
    V.quad(N(-w1, 0.7, zE), N(w1, 0.7, zE), N(w2, 0.62, zN), N(-w2, 0.62, zN), '#4a4f54', 0.6); V.quad(N(-w2, 0.62, zN), N(w2, 0.62, zN), N(w2, 1.3, zN + 0.05), N(-w2, 1.3, zN + 0.05), '#3b4045', 0.8); V.quad(N(-w2, 1.3, zN + 0.05), N(w2, 1.3, zN + 0.05), N(w2, 1.6, zN + 0.03), N(-w2, 1.6, zN + 0.03), color, 1); V.quad(N(-w2, 1.6, zN + 0.03), N(w2, 1.6, zN + 0.03), N(w2, yb, zN), N(-w2, yb, zN), body, 0.95);
    V.quad(N(-w2, yt, zN - 0.26), N(w2, yt, zN - 0.26), N(w2 - 0.1, 3.5, zN - 0.44), N(-w2 + 0.1, 3.5, zN - 0.44), '#23282d', 0.9); V.quad(N(-w2 + 0.1, 3.5, zN - 0.44), N(w2 - 0.1, 3.5, zN - 0.44), N(1, RF - 0.05, zE), N(-1, RF - 0.05, zE), '#c2c7ca', 0.95);
    for (const sd of [1, -1]) { V.quad(N(sd * w1, 0.7, zE), N(sd * w2, 0.62, zN), N(sd * w2, 1.6, zN + 0.03), N(sd * w1, 1.6, zE), sd ? color : body, 0.8); V.quad(N(sd * w1, 1.6, zE), N(sd * w2, 1.6, zN + 0.03), N(sd * w2, yb, zN), N(sd * w1, yb, zE), body, 0.85); V.quad(N(sd * w1, yb, zE), N(sd * w2, yb, zN), N(sd * w2, yt, zN - 0.26), N(sd * w1, TOP, zE), '#2a2f34', 0.75); V.quad(N(sd * w1, TOP, zE), N(sd * w2, yt, zN - 0.26), N(sd * (w2 - 0.1), 3.5, zN - 0.44), N(sd * 1, RF - 0.05, zE), body, 0.85); V.box(sd * 0.98, 1.44, zN + 0.06, 0.34, 0.17, 0.03, [2.6, 2.6, 2.3], 1); V.box(sd * 0.66, 1.44, zN + 0.06, 0.16, 0.13, 0.03, [0.9, 0.12, 0.1], 1); V.quad(N(sd * w2 - sd * 0.09, yb, zN + 0.005), N(sd * w2, yb, zN + 0.005), N(sd * w2, yt, zN - 0.255), N(sd * w2 - sd * 0.09, yt, zN - 0.255), '#15191d', 0.9); }
    V.quad(N(-0.03, yb, zN + 0.004), N(0.03, yb, zN + 0.004), N(0.03, yt, zN - 0.256), N(-0.03, yt, zN - 0.256), '#15191d', 0.9);
    Gl.quad(N(-w2, yb, zN), N(w2, yb, zN), N(w2, yt, zN - 0.26), N(-w2, yt, zN - 0.26), '#ffffff');
    // 운전대
    V.quad([-w2 + 0.05, 1.72, 8.72], [w2 - 0.05, 1.72, 8.72], [w2 - 0.05, 1.96, 9.3], [-w2 + 0.05, 1.96, 9.3], '#33393f', 0.85); V.quad([-w2 + 0.05, FLOOR, 8.76], [w2 - 0.05, FLOOR, 8.76], [w2 - 0.05, 1.72, 8.72], [-w2 + 0.05, 1.72, 8.72], '#3e454c', 0.7);
    for (let k = 0; k < 9; k++) V.box(-0.35 - (k % 5) * 0.13, 1.79 + (k > 4 ? 0.055 : 0), 8.86 + (k > 4 ? 0.14 : 0), 0.055, 0.03, 0.055, [[0.2, 1.1, 0.5], [1.3, 0.3, 0.2], [1.3, 1.0, 0.2], '#c9ced2', '#7f868c'][k % 5], 1);
    V.box(0.55, FLOOR + 0.5, 7.98, 0.5, 0.12, 0.46, '#2b3036', 0.8); V.box(0.55, FLOOR + 0.95, 7.76, 0.48, 0.8, 0.1, '#2b3036', 0.75);
  }
  const g = V.geo(), gl = Gl.geo(); g.userData.keep = gl.userData.keep = true; return (carGeo[key] = { g, gl });
}
// 멀리 있는 칸: 몸통 + 닫힌 문을 한 덩어리로 (그림 2번이면 한 칸 끝)
function farGeoms(color, cab, hs) { const key = 'far' + color + cab + (hs || ''); if (carGeo[key]) return carGeo[key]; const q = carGeoms(color, cab, hs, 1), V = new GB(), Gl = new GB(); V.put(q.g, 0, 0, 0); Gl.put(q.gl, 0, 0, 0); for (const sg of [-1, 1]) { const l = leafGeo(color, sg, hs); for (const sd of [1, -1]) { V.put(l[sd].g, 0, 0, 0); if (l[sd].gl.index && l[sd].gl.index.count) Gl.put(l[sd].gl, 0, 0, 0); } } const g = V.geo(), gl = Gl.geo(); g.userData.keep = gl.userData.keep = true; return (carGeo[key] = { g, gl }); }
function leafGeo(color, sg, hs) {
  const k = 'leaf' + color + sg + (hs || ''); if (carGeo[k]) return carGeo[k]; const o = {};
  for (const sd of [1, -1]) { const V = new GB(), Gl = new GB(); for (const d of hs ? DOORZ_HS : DOORZ) { const a = d + (sg < 0 ? -0.65 : 0), b = a + 0.65, x = sd * (HW - 0.035); for (const [y0, y1, za, zb] of [[1.1, 1.9, a, b], [2.72, 2.95, a, b], [1.9, 2.72, a, a + 0.09], [1.9, 2.72, b - 0.09, b]]) { V.quad([x + sd * 0.02, y0, za], [x + sd * 0.02, y0, zb], [x + sd * 0.02, y1, zb], [x + sd * 0.02, y1, za], '#d5dadd', 0.88); V.quad([x - sd * 0.02, y0, za], [x - sd * 0.02, y0, zb], [x - sd * 0.02, y1, zb], [x - sd * 0.02, y1, za], '#cfd4d6', 0.86); } V.quad([x + sd * 0.022, 1.22, a], [x + sd * 0.022, 1.22, b], [x + sd * 0.022, 1.5, b], [x + sd * 0.022, 1.5, a], color, 0.95); const e = sg < 0 ? b - 0.02 : a + 0.02; V.box(x, 2.0, e, 0.05, 1.84, 0.03, '#2a2e32', 0.8); Gl.quad([x, 1.9, a], [x, 1.9, b], [x, 2.72, b], [x, 2.72, a], '#ffffff'); } o[sd] = { g: V.geo(), gl: Gl.geo() }; o[sd].g.userData.keep = o[sd].gl.userData.keep = true; }
  return (carGeo[k] = o);
}
export class TrainModel {
  constructor(color, scene, opt = {}) {
    this.g = new THREE.Group(); this.cars = []; this.open = { 1: 0, [-1]: 0 }; this.color = color; const hs = this.hs = opt.ktx || null;
    const N = this.n = hs ? hsN() : 4, LAST = N - 1;
    for (let c = 0; c < N; c++) { // 0 = 맨 앞
      const cab = c === 0 || c === LAST, q = carGeoms(color, cab ? 1 : 0, hs), car = new THREE.Group(), body = new THREE.Group(); if (c === LAST) body.rotation.y = Math.PI; body.add(new THREE.Mesh(q.g, matV())); const gl = new THREE.Mesh(q.gl, matGlass()); gl.renderOrder = 4; body.add(gl); car.add(body);
      const doors = []; for (const sd of [1, -1]) for (const sg of [-1, 1]) { const l = leafGeo(color, sg, hs)[sd], d = new THREE.Group(); d.add(new THREE.Mesh(l.g, matV())); const w = new THREE.Mesh(l.gl, matGlass()); w.renderOrder = 4; d.add(w); car.add(d); doors.push({ d, sd, sg }); }
      car.doors = doors; this.cars.push(car); this.g.add(car); car.det = [];
      if (hs) { const fq = farGeoms(color, cab ? 1 : 0, hs), fg = new THREE.Group(); if (c === LAST) fg.rotation.y = Math.PI; fg.add(new THREE.Mesh(fq.g, matV())); const fgl = new THREE.Mesh(fq.gl, matGlass()); fgl.renderOrder = 4; fg.add(fgl); fg.visible = false; car.add(fg); car.farG = fg; car.nearL = [body, ...doors.map((q) => q.d)]; }
      if (hs) { const nm = M('hsn' + hs, () => signMat(canvasTex(256, 64, (g, w, h) => { g.fillStyle = '#f5f7f9'; g.fillRect(0, 0, w, h); g.fillStyle = hs === 'SRT' ? '#5a2a82' : '#1f5fc4'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `italic 900 50px ${FONT}`; g.fillText(hs, w / 2, h / 2 + 3); }))); for (const sd of [1, -1]) { const pm = new THREE.Mesh(NAMEG, nm); pm.position.set(sd * (HW + 0.006), 1.74, c === 0 ? 6.2 : c === LAST ? -6.2 : 0); pm.rotation.y = sd > 0 ? Math.PI / 2 : -Math.PI / 2; car.add(pm); car.det.push(pm); } }
      if (cab && !hs) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.27), opt.sign || new THREE.MeshBasicMaterial({ color: 0 })); m.position.set(0, 3.27, 9.09); m.rotation.x = -0.37; m.scale.set(1, 1, 1); const h = new THREE.Group(); h.add(m); if (c === LAST) h.rotation.y = Math.PI; car.add(h); }
      if (hs && opt.scr) { const ends = cab ? [[-8.79, 0], [7.49, Math.PI]] : [[-8.79, 0], [8.79, Math.PI]], no = N - c, nm2 = M('hsno' + no, () => signMat(canvasTex(64, 64, (g, w, h) => { g.fillStyle = '#0b0d10'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffb022'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `900 46px ${FONT}`; g.fillText(no, w / 2, h / 2 + 3); }))); // 🚄 칸 끝 위: "이번 정차 역은 ○○입니다" 화면 · 호차 번호
        for (const [z, ry] of ends) { const sm = new THREE.Mesh(SCRG, opt.scr); sm.position.set(0, 3.19, z); sm.rotation.y = ry; body.add(sm); const nn = new THREE.Mesh(NOG, nm2); nn.position.set(ry ? -0.95 : 0.95, 3.19, z); nn.rotation.y = ry; body.add(nn); car.det.push(sm, nn); } }
      if (opt.lcd) for (const sd of [1, -1]) for (const z of hs ? DOORZ_HS : DOORZ) { const m = new THREE.Mesh(LCDG, opt.lcd); m.position.set(sd * (HW - 0.12), 3.1, z); m.rotation.y = sd > 0 ? -Math.PI / 2 : Math.PI / 2; car.add(m); car.det.push(m); }
    }
    scene.add(this.g);
  }
  // 열차 가운데 s, 방향 dir
  place(ML, s, dir) {
    for (let c = 0; c < this.n; c++) { const cs = s + dir * ((this.n - 1) * 9 - c * 18), a = cs + dir * 6.3, b = cs - dir * 6.3, P = (q) => { const h = ML.hd(q), T = ML.off(q) * dir; return [ML.x(q) - Math.cos(h) * T, ML.y(q), ML.z(q) + Math.sin(h) * T]; }, p = P(a), q = P(b), o = this.cars[c]; o.position.set((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2); const dx = p[0] - q[0], dy = p[1] - q[1], dz = p[2] - q[2]; o.rotation.set(-Math.atan2(dy, Math.hypot(dx, dz)), Math.atan2(dx, dz), 0, 'YXZ'); }
  }
  // 멀리 있는 칸은 안쪽 장식(화면 · 손님)을 그리지 않아요
  lod(cam) { for (const c of this.cars) { const dx = c.position.x - cam.x, dz = c.position.z - cam.z, on = dx * dx + dz * dz < 55 * 55; if (c.lodOn === on) continue; c.lodOn = on; for (const m of c.det) m.visible = on; if (c.pax) c.pax.visible = on; if (c.farG) { c.farG.visible = !on; for (const m of c.nearL) m.visible = on; } } }
  doorSet(sd, k) { if (Math.abs(this.open[sd] - k) < 1e-4) return; this.open[sd] = k; for (const c of this.cars) for (const d of c.doors) if (d.sd === sd) d.d.position.z = d.sg * 0.62 * k; }
  remove() { if (this.g.parent) this.g.parent.remove(this.g); }
}
const LCDG = new THREE.PlaneGeometry(0.58, 0.17); LCDG.userData.keep = true; const SCRG = new THREE.PlaneGeometry(1.5, 0.3); SCRG.userData.keep = true; const NOG = new THREE.PlaneGeometry(0.3, 0.3); NOG.userData.keep = true; const NAMEG = new THREE.PlaneGeometry(1.0, 0.25); NAMEG.userData.keep = true;

// ---------- 사람 (한 사람 = 그림 한 번) ----------
const people = [];
function bakePed(p) {
  const pos = [], col = [], idx = [], pid = []; let part = 0; p.updateMatrixWorld(true); const v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();
  p.traverse((o) => { if (!o.isMesh || !o.visible) return; part++; const g = o.geometry, a = g.attributes.position, nn = g.attributes.normal, ca = g.attributes.color, base = pos.length / 3; nm.getNormalMatrix(o.matrixWorld); const mc = o.material.color || new THREE.Color(1, 1, 1);
    for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); pos.push(v.x, v.y, v.z); let k = 0.8; if (nn) { n.fromBufferAttribute(nn, i).applyMatrix3(nm).normalize(); k = 0.62 + 0.3 * Math.max(0, n.y) + 0.14 * Math.max(0, n.z) + 0.05 * n.x; } const cr = ca && o.material.vertexColors ? ca.getX(i) : 1, cg = ca && o.material.vertexColors ? ca.getY(i) : 1, cb = ca && o.material.vertexColors ? ca.getZ(i) : 1; col.push(mc.r * cr * k, mc.g * cg * k, mc.b * cb * k); pid.push(part * 4096 + (Math.min(15, (mc.r * cr * 15.99) | 0) << 8) + (Math.min(15, (mc.g * cg * 15.99) | 0) << 4) + Math.min(15, (mc.b * cb * 15.99) | 0)); } // 부분 + 바탕색 (가볍게 만들 때 색이 섞이지 않게)
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(base + g.index.getX(i)); else for (let i = 0; i < a.count; i++) idx.push(base + i); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); g.computeBoundingSphere(); g.userData.keep = true; g.userData.pid = pid; return g;
}
// 가볍게: 가까운 꼭짓점을 하나로 모아 세모 수를 줄여요 (cell = 모으는 칸 크기 m). 멀리 있는 · 많이 모인 사람들에 써요
const LODS = new Map();
export function lodGeo(geo, cell) {
  const key = geo.uuid + ':' + cell; let o = LODS.get(key); if (o) return o;
  const P = geo.attributes.position, C = geo.attributes.color, I = geo.index, pid = geo.userData.pid || [], map = new Map(), rep = new Int32Array(P.count), acc = [], box = new Map();
  for (let i = 0; i < P.count; i++) { const k = pid[i] | 0; let b = box.get(k); if (!b) box.set(k, b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]); const x = P.getX(i), y = P.getY(i), z = P.getZ(i); if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (z < b[2]) b[2] = z; if (x > b[3]) b[3] = x; if (y > b[4]) b[4] = y; if (z > b[5]) b[5] = z; }
  for (const b of box.values()) b[6] = Math.min(cell, Math.max(0.004, Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]) / 3.2));
  for (let i = 0; i < P.count; i++) { const g = pid[i] | 0, c = box.get(g)[6], x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = g + ':' + Math.round(x / c) + ',' + Math.round(y / c) + ',' + Math.round(z / c); let r = map.get(k); if (r === undefined) { r = acc.length; map.set(k, r); acc.push([0, 0, 0, 0, 0, 0, 0]); } const a = acc[r]; a[0] += x; a[1] += y; a[2] += z; a[3] += C.getX(i); a[4] += C.getY(i); a[5] += C.getZ(i); a[6]++; rep[i] = r; }
  const pos = new Float32Array(acc.length * 3), col = new Float32Array(acc.length * 3); acc.forEach((a, r) => { pos[r * 3] = a[0] / a[6]; pos[r * 3 + 1] = a[1] / a[6]; pos[r * 3 + 2] = a[2] / a[6]; col[r * 3] = a[3] / a[6]; col[r * 3 + 1] = a[4] / a[6]; col[r * 3 + 2] = a[5] / a[6]; });
  const idx = [], seen = new Set(); for (let i = 0; i < I.count; i += 3) { const a = rep[I.getX(i)], b = rep[I.getX(i + 1)], c = rep[I.getX(i + 2)]; if (a === b || b === c || a === c) continue; const lo = Math.min(a, b, c), hi = Math.max(a, b, c), k = lo + ':' + (a + b + c - lo - hi) + ':' + hi; if (seen.has(k)) continue; seen.add(k); idx.push(a, b, c); }
  o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(pos, 3)); o.setAttribute('color', new THREE.BufferAttribute(col, 3)); o.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(acc.length * 2), 2)); o.setIndex(idx); o.computeBoundingSphere(); o.userData.keep = true; LODS.set(key, o); return o;
}
// 걸어 다니는 사람(한 사람씩 그리는)의 꼼꼼함: 0 = 그대로, 태블릿은 조금 가볍게
let PEDQ = 0; export const setPedQ = (c) => { PEDQ = c || 0; };
const pq = (g) => (PEDQ ? lodGeo(g, PEDQ) : g);
export function person(k) { // k번째 사람의 자세들: 서기 · 걷기 넷 · 앉기 · 손잡이 잡기
  k %= 12; if (people[k]) return people[k]; const p = buildPed((k * 0.0787 + 0.031) % 1), o = {}; animPed(p, 0, false); o.stand = bakePed(p); o.walk = [0, 1, 2, 3].map((q) => { animPed(p, q * Math.PI / 2 + 0.4, true); return bakePed(p); }); animPed(p, 0, false); holdPed(p, true); o.hold = bakePed(p); holdPed(p, false); sitPed(p, true); o.sit = bakePed(p); o.scale = p.scale.x; return (people[k] = o);
}
export function pedMesh(k, pose = 'stand') { const q = person(k), m = new THREE.Mesh(pq(pose === 'walk' ? q.walk[0] : q[pose]), matV()); m.userData.k = k; return m; }
export function pedPose(m, pose, t = 0) { const q = person(m.userData.k), g = pq(pose === 'walk' ? q.walk[Math.floor(t * 5.4) & 3] : q[pose]); if (m.geometry !== g) m.geometry = g; }
